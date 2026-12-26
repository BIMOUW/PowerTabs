//! Notifikasi Windows. Satu tab punya paling banyak satu notifikasi, dihapus saat tabnya dilihat.
//! Windows hanya menampilkannya kalau `identifier` terdaftar, dan itu dilakukan oleh installer.
use crate::err;
use tauri::{AppHandle, Emitter, Manager};
use windows::{
    core::HSTRING,
    Data::Xml::Dom::XmlDocument,
    Foundation::TypedEventHandler,
    UI::Notifications::{ToastNotification, ToastNotificationManager},
};

const GROUP: &str = "tab";

/// Data terpisah berarti tes atau percobaan: jangan kirim notifikasi ke pengguna kecuali diminta.
fn enabled() -> bool {
    std::env::var_os("POWERTABS_DATA").is_none() || std::env::var_os("POWERTABS_TOAST").is_some()
}

fn escape(text: &str) -> String {
    let clean: String = text.chars().filter(|c| !c.is_control()).take(120).collect();
    clean.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

#[tauri::command(async)]
pub fn toast_show(app: AppHandle, tab: String, title: String, body: String) -> Result<(), String> {
    if !enabled() {
        return Ok(());
    }
    let xml = XmlDocument::new().map_err(err)?;
    xml.LoadXml(&HSTRING::from(format!(
        "<toast><visual><binding template=\"ToastGeneric\"><text>{}</text><text>{}</text></binding></visual></toast>",
        escape(&title),
        escape(&body)
    )))
    .map_err(err)?;
    let toast = ToastNotification::CreateToastNotification(&xml).map_err(err)?;
    toast.SetTag(&HSTRING::from(&tab)).map_err(err)?;
    toast.SetGroup(&HSTRING::from(GROUP)).map_err(err)?;
    let id = HSTRING::from(&app.config().identifier);
    toast
        .Activated(&TypedEventHandler::new(move |_, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            let _ = app.emit("toast-klik", &tab);
            Ok(())
        }))
        .map_err(err)?;
    ToastNotificationManager::CreateToastNotifierWithId(&id).and_then(|n| n.Show(&toast)).map_err(err)
}

#[tauri::command(async)]
pub fn toast_clear(app: AppHandle, tab: String) -> Result<(), String> {
    if !enabled() {
        return Ok(());
    }
    let id = HSTRING::from(&app.config().identifier);
    ToastNotificationManager::History()
        .and_then(|h| h.RemoveGroupedTagWithId(&HSTRING::from(&tab), &HSTRING::from(GROUP), &id))
        .map_err(err)
}
