use tauri::AppHandle;

const ALLOWED_URL_PREFIX: &str = "https://github.com/HildeyDeer/RemindMe/releases/download/";

fn validate(url: &str, sha256: &str) -> Result<String, String> {
    if !url.starts_with(ALLOWED_URL_PREFIX) {
        return Err("Update URL is not allowed".to_string());
    }
    let sha256 = sha256.trim().to_ascii_lowercase();
    if sha256.len() != 64 || !sha256.chars().all(|ch| ch.is_ascii_hexdigit()) {
        return Err("Update checksum is invalid".to_string());
    }
    Ok(sha256)
}

fn safe_version(version: &str) -> String {
    let value: String = version
        .chars()
        .filter(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_'))
        .collect();
    if value.is_empty() {
        "update".to_string()
    } else {
        value
    }
}

#[cfg(not(target_os = "android"))]
pub async fn install_update(
    app: AppHandle,
    url: String,
    sha256: String,
    version: String,
) -> Result<(), String> {
    use sha2::{Digest, Sha256};

    let expected = validate(&url, &sha256)?;
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .map_err(|error| format!("Could not create the HTTP client: {error}"))?;
    let response = client
        .get(&url)
        .header("User-Agent", "RemindMe-Updater")
        .send()
        .await
        .map_err(|error| format!("Could not download the update: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "Update download failed with HTTP {}",
            response.status()
        ));
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("Could not read the update: {error}"))?;
    let actual = hex::encode(Sha256::digest(&bytes));
    if actual != expected {
        return Err("Update checksum mismatch".to_string());
    }

    install_downloaded(&app, &bytes, &safe_version(&version))
}

#[cfg(target_os = "windows")]
fn install_downloaded(app: &AppHandle, bytes: &[u8], version: &str) -> Result<(), String> {
    use std::process::Command;

    let path = std::env::temp_dir().join(format!("RemindMe-update-{version}.exe"));
    std::fs::write(&path, bytes)
        .map_err(|error| format!("Could not save the installer: {error}"))?;
    Command::new(&path)
        .arg("--silent-update")
        .spawn()
        .map_err(|error| format!("Could not start the installer: {error}"))?;
    app.exit(0);
    Ok(())
}

#[cfg(target_os = "linux")]
fn install_downloaded(app: &AppHandle, bytes: &[u8], _version: &str) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;

    let current = std::env::var_os("APPIMAGE")
        .map(std::path::PathBuf::from)
        .ok_or_else(|| "Automatic update is available only for AppImage builds".to_string())?;
    let new_path = std::path::PathBuf::from(format!("{}.new", current.display()));
    let old_path = std::path::PathBuf::from(format!("{}.old", current.display()));
    std::fs::write(&new_path, bytes)
        .map_err(|error| format!("Could not save the new AppImage: {error}"))?;
    std::fs::set_permissions(&new_path, std::fs::Permissions::from_mode(0o755))
        .map_err(|error| format!("Could not make the AppImage executable: {error}"))?;
    let _ = std::fs::remove_file(&old_path);
    std::fs::rename(&current, &old_path)
        .map_err(|error| format!("Could not replace the AppImage: {error}"))?;
    if let Err(error) = std::fs::rename(&new_path, &current) {
        let _ = std::fs::rename(&old_path, &current);
        let _ = std::fs::remove_file(&new_path);
        return Err(format!("Could not replace the AppImage: {error}"));
    }
    let _ = std::fs::remove_file(&old_path);
    Command::new(&current)
        .args(std::env::args_os().skip(1))
        .spawn()
        .map_err(|error| format!("Could not restart the app: {error}"))?;
    app.exit(0);
    Ok(())
}

#[cfg(all(
    not(target_os = "android"),
    not(target_os = "windows"),
    not(target_os = "linux")
))]
fn install_downloaded(_app: &AppHandle, _bytes: &[u8], _version: &str) -> Result<(), String> {
    Err("Automatic update is not supported on this platform".to_string())
}

#[cfg(target_os = "android")]
pub async fn install_update(
    app: AppHandle,
    url: String,
    sha256: String,
    version: String,
) -> Result<(), String> {
    let expected = validate(&url, &sha256)?;
    tauri::async_runtime::spawn_blocking(move || {
        crate::android::install_update(&app, &url, &expected, &version)
    })
    .await
    .map_err(|error| format!("Update task failed: {error}"))?
}
