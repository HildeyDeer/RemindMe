use std::process::Command;

use crate::settings::Language;

const ALLOWED_PREFIX: &str = "https://github.com/HildeyDeer/RemindMe/";

pub fn open_url(url: &str, language: Language) -> Result<(), String> {
    if !url.starts_with(ALLOWED_PREFIX) {
        return Err(if language.is_en() {
            "The link does not belong to the RemindMe repository".into()
        } else {
            "Ссылка не относится к репозиторию RemindMe".into()
        });
    }

    #[cfg(target_os = "windows")]
    let result = Command::new("cmd").args(["/C", "start", "", url]).spawn();

    #[cfg(target_os = "macos")]
    let result = Command::new("open").arg(url).spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let result = Command::new("xdg-open").arg(url).spawn();

    result.map(|_| ()).map_err(|error| {
        if language.is_en() {
            format!("Could not open the link: {error}")
        } else {
            format!("Не удалось открыть ссылку: {error}")
        }
    })
}
