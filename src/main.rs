#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agents;
mod awake;
mod folders;
mod hooks;
mod pty;
mod toast;
mod updates;

use std::{fs, io::Write, os::windows::process::CommandExt, path::PathBuf};
use tauri::{AppHandle, Manager};

type Res<T> = Result<T, String>;

pub fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// `POWERTABS_DATA` mengganti lokasi data (dipakai untuk testing).
fn state_file(app: &AppHandle) -> Res<PathBuf> {
    let dir = match std::env::var_os("POWERTABS_DATA") {
        Some(d) => PathBuf::from(d),
        None => app.path().app_config_dir().map_err(err)?,
    };
    fs::create_dir_all(&dir).map_err(err)?;
    Ok(dir.join("state.json"))
}

/// Baca sesi terakhir; kalau file utama rusak, pakai cadangannya.
#[tauri::command]
fn load_state(app: AppHandle) -> Res<Option<serde_json::Value>> {
    let file = state_file(&app)?;
    for f in [file.clone(), file.with_extension("bak.json")] {
        let Ok(bytes) = fs::read(&f) else { continue };
        match serde_json::from_slice(&bytes) {
            Ok(v) => return Ok(Some(v)),
            Err(_) => {
                let _ = fs::copy(&f, f.with_extension("rusak"));
            }
        }
    }
    Ok(None)
}

/// Tahan mati listrik: tulis file baru, paksa sampai ke disk, baru gantikan yang lama.
#[tauri::command]
fn save_state(app: AppHandle, state: serde_json::Value) -> Res<()> {
    let file = state_file(&app)?;
    let tmp = file.with_extension("tmp");
    let mut out = fs::File::create(&tmp).map_err(err)?;
    out.write_all(&serde_json::to_vec_pretty(&state).map_err(err)?).map_err(err)?;
    out.sync_all().map_err(err)?;
    drop(out);
    // Cadangan hanya diisi dari file yang masih terbaca.
    if fs::read(&file).is_ok_and(|b| serde_json::from_slice::<serde_json::Value>(&b).is_ok()) {
        let _ = fs::rename(&file, file.with_extension("bak.json"));
    }
    fs::rename(&tmp, &file).map_err(err)
}

const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";

fn reg(args: &[&str]) -> Res<bool> {
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    std::process::Command::new("reg.exe")
        .args(args)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| o.status.success())
        .map_err(err)
}

#[tauri::command(async)]
fn autostart_get() -> Res<bool> {
    reg(&["query", RUN_KEY, "/v", "PowerTabs"])
}

#[tauri::command(async)]
fn autostart_set(on: bool) -> Res<()> {
    let exe = format!("\"{}\"", std::env::current_exe().map_err(err)?.display());
    let ok = if on {
        reg(&["add", RUN_KEY, "/v", "PowerTabs", "/t", "REG_SZ", "/d", &exe, "/f"])?
    } else {
        reg(&["delete", RUN_KEY, "/v", "PowerTabs", "/f"])?
    };
    if ok { Ok(()) } else { Err("Gagal mengubah pengaturan startup Windows".into()) }
}

#[tauri::command]
fn clipboard_read() -> Res<String> {
    match arboard::Clipboard::new().map_err(err)?.get_text() {
        Ok(t) => Ok(t),
        Err(arboard::Error::ContentNotAvailable) => Ok(String::new()),
        Err(e) => Err(err(e)),
    }
}

#[tauri::command]
fn clipboard_write(text: String) -> Res<()> {
    arboard::Clipboard::new().map_err(err)?.set_text(text).map_err(err)
}

#[tauri::command]
fn open_url(url: String) -> Res<()> {
    if !(url.starts_with("https://") || url.starts_with("http://")) {
        return Err("Hanya link http/https yang bisa dibuka".into());
    }
    std::process::Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", &url])
        .spawn()
        .map(|_| ())
        .map_err(err)
}

fn main() {
    if std::env::args().nth(1).as_deref() == Some("--hook") {
        return hooks::run();
    }
    let mut app = tauri::Builder::default();
    // Data terpisah berarti instance terpisah; selain itu cukup satu jendela.
    if std::env::var_os("POWERTABS_DATA").is_none() {
        app = app.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }));
    }
    app.plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            // Tanpa file ini Claude tetap jalan, hanya statusnya kembali ditebak dari output.
            if let Err(e) = state_file(app.handle()).and_then(|f| hooks::install(f.parent().unwrap())) {
                eprintln!("Hooks Claude gagal ditulis: {e}");
            }
            Ok(())
        })
        .manage(updates::Pending::default())
        .manage(pty::Sessions::default())
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            autostart_get,
            autostart_set,
            clipboard_read,
            clipboard_write,
            open_url,
            agents::agents_installed,
            agents::codex_id,
            awake::keep_awake,
            folders::agent_folders,
            folders::agent_history,
            folders::dir_exists,
            folders::list_dirs,
            pty::pty_open,
            pty::pty_write,
            pty::pty_resize,
            pty::pty_ack,
            pty::pty_close,
            toast::toast_show,
            toast::toast_clear,
            updates::update_fetch,
            updates::update_install,
        ])
        .run(tauri::generate_context!())
        .expect("PowerTabs gagal dijalankan");
}
