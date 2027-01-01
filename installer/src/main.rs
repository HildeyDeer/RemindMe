#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

static APP_BYTES: &[u8] = include_bytes!("../payload/remindme.exe");
static ICON_BYTES: &[u8] = include_bytes!("../payload/128x128.png");

const PRODUCT_NAME: &str = "RemindMe";
const PUBLISHER: &str = "HildeyDeer";
const UNINSTALL_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\RemindMe";
const VERSION: &str = env!("CARGO_PKG_VERSION");
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

static TEMP_UNINSTALLER: OnceLock<Mutex<Option<PathBuf>>> = OnceLock::new();

fn temp_uninstaller() -> &'static Mutex<Option<PathBuf>> {
    TEMP_UNINSTALLER.get_or_init(|| Mutex::new(None))
}

#[derive(Serialize, Deserialize)]
struct InstallMarker {
    version: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct InstallerState {
    installed: bool,
    version: Option<String>,
    installer_version: String,
    install_dir: String,
    uninstall_mode: bool,
}

fn local_app_data() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(
                std::env::var_os("USERPROFILE")
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
            )
            .join("AppData")
            .join("Local")
        })
}

fn app_data() -> PathBuf {
    std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(
                std::env::var_os("USERPROFILE")
                    .unwrap_or_default()
                    .to_string_lossy()
                    .to_string(),
            )
            .join("AppData")
            .join("Roaming")
        })
}

fn install_dir() -> PathBuf {
    local_app_data().join(PRODUCT_NAME)
}

fn app_data_dir() -> PathBuf {
    app_data().join("com.remindme.desktop")
}

fn same_path(left: &Path, right: &Path) -> bool {
    let normalize = |path: &Path| {
        path.to_string_lossy()
            .trim_start_matches(r"\\?\")
            .trim_end_matches('\\')
            .to_lowercase()
    };
    normalize(left) == normalize(right)
}

fn is_in_install_dir(current: &Path, dir: &Path) -> bool {
    current
        .parent()
        .is_some_and(|parent| same_path(parent, dir))
}

fn is_uninstaller() -> bool {
    if std::env::args().any(|arg| arg == "--uninstall") {
        return true;
    }
    std::env::current_exe()
        .ok()
        .and_then(|path| {
            path.file_stem()
                .map(|stem| stem.to_string_lossy().to_string())
        })
        .is_some_and(|stem| stem.eq_ignore_ascii_case("uninstall"))
}

fn read_marker() -> Option<InstallMarker> {
    let raw = fs::read_to_string(install_dir().join("install.json")).ok()?;
    serde_json::from_str(&raw).ok()
}

fn cleanup_old_temp_uninstallers() {
    let current = std::env::current_exe().unwrap_or_default();
    let Ok(entries) = fs::read_dir(std::env::temp_dir()) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("");
        if name.starts_with("RemindMe-uninstall-") && !same_path(&path, &current) {
            let _ = fs::remove_file(path);
        }
    }
}

#[tauri::command]
fn installer_state() -> InstallerState {
    cleanup_old_temp_uninstallers();
    let dir = install_dir();
    let marker = read_marker();
    InstallerState {
        installed: dir.join("remindme.exe").exists(),
        version: marker.map(|item| item.version),
        installer_version: VERSION.to_string(),
        install_dir: dir.to_string_lossy().to_string(),
        uninstall_mode: is_uninstaller(),
    }
}

fn hidden_command(program: &str) -> Command {
    #[cfg(windows)]
    {
        let mut command = Command::new(program);
        command.creation_flags(CREATE_NO_WINDOW);
        command
    }
    #[cfg(not(windows))]
    {
        Command::new(program)
    }
}

fn stop_app() {
    let _ = hidden_command("taskkill")
        .args(["/IM", "remindme.exe", "/F", "/T"])
        .output();
    thread::sleep(Duration::from_millis(800));
}

fn ps_quote_str(value: &str) -> String {
    format!("'{}'", value.replace('\'', "''"))
}

fn ps_quote(path: &Path) -> String {
    ps_quote_str(&path.to_string_lossy())
}

fn run_powershell(script: &str) -> Result<(), String> {
    let output = hidden_command("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-Command",
            script,
        ])
        .output()
        .map_err(|error| format!("Не удалось запустить PowerShell: {error}"))?;

    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
    }
}

fn create_shortcuts(dir: &Path, desktop: bool) -> Result<(), String> {
    let target = dir.join("remindme.exe");
    let target_ps = ps_quote(&target);
    let dir_ps = ps_quote(dir);
    let icon_ps = ps_quote_str(&format!("{},0", target.to_string_lossy()));
    let desktop_block = if desktop {
        format!(
            r#"
$desktopShortcut = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'RemindMe.lnk'))
$desktopShortcut.TargetPath = {target_ps}
$desktopShortcut.WorkingDirectory = {dir_ps}
$desktopShortcut.IconLocation = {icon_ps}
$desktopShortcut.Description = 'RemindMe — health reminders'
$desktopShortcut.Save()
"#
        )
    } else {
        String::new()
    };

    let script = format!(
        r#"
$ws = New-Object -ComObject WScript.Shell
$shortcut = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'RemindMe.lnk'))
$shortcut.TargetPath = {target_ps}
$shortcut.WorkingDirectory = {dir_ps}
$shortcut.IconLocation = {icon_ps}
$shortcut.Description = 'RemindMe — health reminders'
$shortcut.Save()
{desktop_block}
"#
    );

    run_powershell(&script)
}

fn remove_shortcuts() -> Result<(), String> {
    let script = r#"
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Programs')) 'RemindMe.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'RemindMe.lnk') -Force -ErrorAction SilentlyContinue
"#;
    run_powershell(script)
}

fn run_reg(args: &[&str]) -> Result<(), String> {
    let output = hidden_command("reg")
        .args(args)
        .output()
        .map_err(|error| format!("Не удалось запустить reg.exe: {error}"))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&output.stderr).trim().to_string())
    }
}

fn register_uninstall(dir: &Path) -> Result<(), String> {
    let exe = dir.join("remindme.exe");
    let uninstaller = dir.join("uninstall.exe");
    let display_icon = format!("\"{}\",0", exe.to_string_lossy());
    let uninstall_string = format!("\"{}\" --uninstall", uninstaller.to_string_lossy());
    let install_location = dir.to_string_lossy().to_string();
    let estimated_kb = ((APP_BYTES.len() / 1024) + 600).to_string();

    let values: [(&str, &str, &str); 9] = [
        ("DisplayName", "REG_SZ", PRODUCT_NAME),
        ("DisplayVersion", "REG_SZ", VERSION),
        ("Publisher", "REG_SZ", PUBLISHER),
        ("DisplayIcon", "REG_SZ", &display_icon),
        ("InstallLocation", "REG_SZ", &install_location),
        ("UninstallString", "REG_SZ", &uninstall_string),
        ("EstimatedSize", "REG_DWORD", &estimated_kb),
        ("NoModify", "REG_DWORD", "1"),
        ("NoRepair", "REG_DWORD", "1"),
    ];

    for (name, kind, value) in values {
        run_reg(&[
            "add",
            UNINSTALL_KEY,
            "/v",
            name,
            "/t",
            kind,
            "/d",
            value,
            "/f",
        ])?;
    }
    Ok(())
}

fn remove_registry() -> Result<(), String> {
    hidden_command("reg")
        .args(["delete", UNINSTALL_KEY, "/f"])
        .output()
        .map_err(|error| format!("Не удалось удалить запись программы: {error}"))?;
    // Deleting a missing key is not an error.
    Ok(())
}

fn write_marker(dir: &Path) -> Result<(), String> {
    let marker = serde_json::to_string(&InstallMarker {
        version: VERSION.to_string(),
    })
    .map_err(|error| format!("Не удалось создать маркер установки: {error}"))?;
    fs::write(dir.join("install.json"), marker)
        .map_err(|error| format!("Не удалось записать маркер установки: {error}"))
}

fn write_initial_settings(language: &str) -> Result<(), String> {
    let dir = app_data_dir();
    let settings = dir.join("remindme-settings.json");
    if settings.exists() {
        return Ok(());
    }

    fs::create_dir_all(&dir)
        .map_err(|error| format!("Не удалось создать папку настроек: {error}"))?;
    let language = if language == "en" { "en" } else { "ru" };
    let raw = format!(r#"{{"settings":{{"language":"{language}"}}}}"#);
    fs::write(&settings, raw)
        .map_err(|error| format!("Не удалось записать язык приложения: {error}"))
}

#[tauri::command]
fn install(language: String, desktop_shortcut: bool) -> Result<(), String> {
    let dir = install_dir();
    fs::create_dir_all(&dir)
        .map_err(|error| format!("Не удалось создать папку установки: {error}"))?;

    stop_app();

    let exe = dir.join("remindme.exe");
    fs::write(&exe, APP_BYTES)
        .map_err(|error| format!("Не удалось записать remindme.exe: {error}"))?;

    let icons = dir.join("icons");
    fs::create_dir_all(&icons)
        .map_err(|error| format!("Не удалось создать папку icons: {error}"))?;
    fs::write(icons.join("128x128.png"), ICON_BYTES)
        .map_err(|error| format!("Не удалось записать иконку приложения: {error}"))?;

    let current = std::env::current_exe()
        .map_err(|error| format!("Не удалось определить путь установщика: {error}"))?;
    let uninstaller = dir.join("uninstall.exe");
    if current != uninstaller {
        fs::copy(&current, &uninstaller)
            .map_err(|error| format!("Не удалось создать uninstall.exe: {error}"))?;
    }

    write_marker(&dir)?;
    write_initial_settings(&language)?;
    create_shortcuts(&dir, desktop_shortcut)?;
    register_uninstall(&dir)?;
    Ok(())
}

#[tauri::command]
fn uninstall(delete_data: bool) -> Result<(), String> {
    stop_app();
    remove_shortcuts().ok();
    remove_registry().ok();

    let dir = install_dir();
    let current = std::env::current_exe().unwrap_or_default();
    if dir.exists() {
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path == current {
                    continue;
                }
                if path.is_dir() {
                    let _ = fs::remove_dir_all(&path);
                } else {
                    let _ = fs::remove_file(&path);
                }
            }
        }
    }

    if delete_data {
        let _ = fs::remove_dir_all(app_data_dir());
    }

    if is_in_install_dir(&current, &dir) {
        // Windows allows renaming a running executable. Move it out of the
        // install folder, then the folder itself can be deleted immediately.
        let temp =
            std::env::temp_dir().join(format!("RemindMe-uninstall-{}.exe", std::process::id()));
        if fs::rename(&current, &temp).is_ok() {
            *temp_uninstaller().lock().unwrap() = Some(temp);
            let _ = fs::remove_dir_all(&dir);
        }
    } else {
        let _ = fs::remove_dir_all(&dir);
    }

    Ok(())
}

#[tauri::command]
fn finish_uninstall(app: tauri::AppHandle) {
    let temp = temp_uninstaller().lock().unwrap().take();
    if let Some(path) = temp {
        schedule_delete_file(&path);
    } else {
        let dir = install_dir();
        let current = std::env::current_exe().unwrap_or_default();
        if is_in_install_dir(&current, &dir) {
            schedule_self_delete(&current, &dir);
        }
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.close();
    }
}

fn schedule_delete_file(path: &Path) {
    let script = format!(
        "ping 127.0.0.1 -n 3 > nul & del /f /q \"{}\"",
        path.display()
    );
    let _ = hidden_command("cmd").args(["/C", &script]).spawn();
}

fn schedule_self_delete(current: &Path, dir: &Path) {
    let script = format!(
        "ping 127.0.0.1 -n 3 > nul & del /f /q \"{}\" & rmdir /s /q \"{}\"",
        current.display(),
        dir.display()
    );
    let _ = hidden_command("cmd").args(["/C", &script]).spawn();
}

#[tauri::command]
fn launch_app() -> Result<(), String> {
    let dir = install_dir();
    let exe = dir.join("remindme.exe");
    if !exe.exists() {
        return Err("RemindMe не установлен".into());
    }
    let exe_value = exe.to_string_lossy().to_string();
    hidden_command(&exe_value)
        .current_dir(&dir)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("Не удалось запустить RemindMe: {error}"))
}

fn silent_update() -> i32 {
    if let Err(error) = install("ru".to_string(), false) {
        eprintln!("Silent update failed: {error}");
        return 1;
    }
    let temp = std::env::temp_dir();
    if let Ok(current) = std::env::current_exe() {
        if current.parent().is_some_and(|parent| same_path(parent, &temp)) {
            schedule_delete_file(&current);
        }
    }
    if launch_app().is_err() {
        return 1;
    }
    0
}

fn main() {
    if std::env::args().any(|arg| arg == "--silent-update") {
        std::process::exit(silent_update());
    }
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            installer_state,
            install,
            uninstall,
            launch_app,
            finish_uninstall
        ])
        .run(tauri::generate_context!())
        .expect("error while running RemindMe installer");
}
