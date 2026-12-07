use std::process::Command;

const ALLOWED_PREFIX: &str = "https://github.com/HildeyDeer/RemindMe/";

pub fn open_url(url: &str) -> Result<(), String> {
    if !url.starts_with(ALLOWED_PREFIX) {
        return Err("Ссылка не относится к репозиторию RemindMe".into());
    }

    #[cfg(target_os = "windows")]
    let result = Command::new("cmd").args(["/C", "start", "", url]).spawn();

    #[cfg(target_os = "macos")]
    let result = Command::new("open").arg(url).spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let result = Command::new("xdg-open").arg(url).spawn();

    result
        .map(|_| ())
        .map_err(|error| format!("Не удалось открыть ссылку: {error}"))
}
