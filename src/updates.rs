use crate::err;
use std::sync::Mutex;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Pembaruan yang sudah diunduh dan tanda tangannya sudah dicek, menunggu dipasang.
#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Vec<u8>)>>);

/// Cek rilis terbaru dan unduh di belakang. Mengembalikan versinya kalau siap dipasang.
#[tauri::command]
pub async fn update_fetch(app: AppHandle, pending: State<'_, Pending>) -> Result<Option<String>, String> {
    if std::env::var_os("POWERTABS_DATA").is_some() {
        return Ok(None); // mode tes
    }
    let Some(update) = app.updater().map_err(err)?.check().await.map_err(err)? else {
        return Ok(None);
    };
    let version = update.version.clone();
    let ready = pending.0.lock().unwrap().as_ref().is_some_and(|(u, _)| u.version == version);
    if !ready {
        let bytes = update.download(|_, _| {}, || {}).await.map_err(err)?;
        *pending.0.lock().unwrap() = Some((update, bytes));
    }
    Ok(Some(version))
}

/// Jalankan installer tanpa jendela. Kalau berhasil, aplikasi keluar; `restart` membukanya lagi setelah terpasang.
#[tauri::command(async)]
pub fn update_install(pending: State<'_, Pending>, restart: bool) -> Result<(), String> {
    let guard = pending.0.lock().unwrap();
    let (update, bytes) = guard.as_ref().ok_or("Belum ada pembaruan yang diunduh")?;
    update.clone().restart_after_install(restart).install(bytes).map_err(err)
}
