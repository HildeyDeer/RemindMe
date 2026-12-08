use tauri_plugin_opener::OpenerExt;

use crate::settings::Language;

const ALLOWED_PREFIX: &str = "https://github.com/HildeyDeer/RemindMe/";

pub fn open_url(app: &tauri::AppHandle, url: &str, language: Language) -> Result<(), String> {
    if !url.starts_with(ALLOWED_PREFIX) {
        return Err(if language.is_en() {
            "The link does not belong to the RemindMe repository".into()
        } else {
            "Ссылка не относится к репозиторию RemindMe".into()
        });
    }

    app.opener().open_url(url, None::<&str>).map_err(|error| {
        if language.is_en() {
            format!("Could not open the link: {error}")
        } else {
            format!("Не удалось открыть ссылку: {error}")
        }
    })
}
