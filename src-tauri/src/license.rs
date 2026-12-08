use std::time::{SystemTime, UNIX_EPOCH};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const PUBLIC_KEY_HEX: &str = "a883624f7fce1e0fe96507bcfb7d78bc7088d00fe741d75327f2de92f2ee58f6";
const LICENSE_FILE: &str = "remindme-license.json";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatusDto {
    pub active: bool,
    pub plan: Option<String>,
    pub id: Option<String>,
    pub issued: Option<String>,
    pub expires: Option<i64>,
    pub message: Option<String>,
}

#[derive(Debug, Deserialize, Serialize, Default)]
struct StoredLicense {
    key: String,
    #[serde(default)]
    activated_at: i64,
}

pub fn status(app: &AppHandle) -> LicenseStatusDto {
    let Some(stored) = load(app) else {
        return inactive("no-key");
    };
    match verify(&stored.key) {
        Ok(info) => LicenseStatusDto {
            active: true,
            plan: Some(info.plan),
            id: info.id,
            issued: info.issued,
            expires: info.expires,
            message: None,
        },
        Err(message) => inactive(&message),
    }
}

pub fn activate(app: &AppHandle, key: &str) -> Result<LicenseStatusDto, String> {
    let key = key.trim();
    let info = verify(key).map_err(|message| error_text(&message))?;
    let stored = StoredLicense {
        key: key.to_string(),
        activated_at: now_secs(),
    };
    save(app, &stored).map_err(|error| format!("Could not save the license: {error}"))?;
    Ok(LicenseStatusDto {
        active: true,
        plan: Some(info.plan),
        id: info.id,
        issued: info.issued,
        expires: info.expires,
        message: None,
    })
}

pub fn deactivate(app: &AppHandle) -> Result<LicenseStatusDto, String> {
    remove(app).map_err(|error| format!("Could not remove the license: {error}"))?;
    Ok(inactive("no-key"))
}

fn inactive(message: &str) -> LicenseStatusDto {
    LicenseStatusDto {
        active: false,
        plan: None,
        id: None,
        issued: None,
        expires: None,
        message: Some(message.to_string()),
    }
}

fn error_text(message: &str) -> String {
    match message {
        "expired" => "The license has expired".to_string(),
        "invalid" => "The license key is invalid".to_string(),
        "format" => "The license key format is invalid".to_string(),
        _ => message.to_string(),
    }
}

#[derive(Debug)]
struct LicenseInfo {
    plan: String,
    id: Option<String>,
    issued: Option<String>,
    expires: Option<i64>,
}

fn verify(key: &str) -> Result<LicenseInfo, String> {
    let key = key.trim();
    let mut parts = key.split('.');
    let prefix = parts.next().ok_or("format")?;
    let payload_part = parts.next().ok_or("format")?;
    let signature_part = parts.next().ok_or("format")?;
    if prefix != "RM1" || parts.next().is_some() {
        return Err("format".to_string());
    }

    let payload = URL_SAFE_NO_PAD.decode(payload_part).map_err(|_| "format")?;
    let signature = URL_SAFE_NO_PAD
        .decode(signature_part)
        .map_err(|_| "format")?;
    let signature = Signature::from_slice(&signature).map_err(|_| "invalid")?;

    let public_bytes = hex::decode(PUBLIC_KEY_HEX).map_err(|_| "invalid")?;
    let public_array: [u8; 32] = public_bytes.try_into().map_err(|_| "invalid")?;
    let public = VerifyingKey::from_bytes(&public_array).map_err(|_| "invalid")?;
    public
        .verify_strict(&payload, &signature)
        .map_err(|_| "invalid")?;

    let value: serde_json::Value = serde_json::from_slice(&payload).map_err(|_| "format")?;
    let version = value.get("v").and_then(|item| item.as_u64()).unwrap_or(0);
    let plan = value
        .get("plan")
        .and_then(|item| item.as_str())
        .unwrap_or("")
        .to_string();
    if version != 1 || plan != "pro" {
        return Err("invalid".to_string());
    }

    let expires = value.get("expires").and_then(|item| item.as_i64());
    if let Some(expires) = expires {
        if expires <= now_secs() {
            return Err("expired".to_string());
        }
    }

    Ok(LicenseInfo {
        plan,
        id: value
            .get("id")
            .and_then(|item| item.as_str())
            .map(ToString::to_string),
        issued: value
            .get("issued")
            .and_then(|item| item.as_str())
            .map(ToString::to_string),
        expires,
    })
}

fn license_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join(LICENSE_FILE))
}

fn load(app: &AppHandle) -> Option<StoredLicense> {
    let path = license_path(app)?;
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

fn save(app: &AppHandle, stored: &StoredLicense) -> std::io::Result<()> {
    let Some(path) = license_path(app) else {
        return Err(std::io::Error::other("app data directory is unavailable"));
    };
    let text = serde_json::to_string(stored).unwrap_or_default();
    std::fs::write(path, text)
}

fn remove(app: &AppHandle) -> std::io::Result<()> {
    let Some(path) = license_path(app) else {
        return Ok(());
    };
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error),
    }
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    #[test]
    fn demo_pro_key_verifies() {
        let key = "RM1.eyJ2IjoxLCJwbGFuIjoicHJvIiwiaWQiOiJwcm8tZGVtby0yMDI2IiwiaXNzdWVkIjoiMjAyNi0xMi0wOCIsImV4cGlyZXMiOm51bGx9.q3SwnzRK_m6KAauJqZs8xaE8JZP4SzrUA_NMJGC1TperV_yEpubTpVaYe7NaactTK_9tQEGvNxvNkDqxxjY0BQ";
        let info = super::verify(key).expect("demo key should verify");
        assert_eq!(info.plan, "pro");
    }

    #[test]
    fn tampered_key_is_rejected() {
        let key = "RM1.eyJ2IjoxLCJwbGFuIjoicHJvIiwiaWQiOiJwcm8tZGVtby0yMDI2IiwiaXNzdWVkIjoiMjAyNi0xMi0wOCIsImV4cGlyZXMiOm51bGx9.q3SwnzRK_m6KAauJqZs8xaE8JZP4SzrUA_NMJGC1TperV_yEpubTpVaYe7NaactTK_9tQEGvNxvNkDqxxjY0BQx";
        assert!(super::verify(key).is_err());
    }
}

