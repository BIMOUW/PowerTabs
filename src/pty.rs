use crate::{err, folders::claude_session_exists};
use portable_pty::{native_pty_system, ChildKiller, CommandBuilder, MasterPty, PtySize};
use std::{
    collections::HashMap,
    io::{Read, Write},
    path::Path,
    sync::{
        atomic::{AtomicU32, Ordering},
        Arc, Condvar, Mutex,
    },
    time::Duration,
};
use tauri::{
    ipc::{Channel, InvokeResponseBody},
    AppHandle, Manager, State,
};

/// Batas output yang belum digambar UI sebelum pembacaan ditahan.
const MAX_IN_FLIGHT: usize = 1 << 20;

#[derive(Default)]
struct Flow {
    state: Mutex<(usize, bool)>, // (byte belum di-ack, sudah ditutup)
    wake: Condvar,
}

impl Flow {
    fn sent(&self, n: usize) {
        let mut s = self.state.lock().unwrap();
        s.0 += n;
        while s.0 > MAX_IN_FLIGHT && !s.1 {
            s = self.wake.wait(s).unwrap();
        }
    }
    fn ack(&self, n: usize) {
        let mut s = self.state.lock().unwrap();
        s.0 = s.0.saturating_sub(n);
        self.wake.notify_all();
    }
    fn close(&self) {
        self.state.lock().unwrap().1 = true;
        self.wake.notify_all();
    }
}

struct Session {
    master: Mutex<Box<dyn MasterPty + Send>>,
    writer: Mutex<Box<dyn Write + Send>>,
    killer: Mutex<Box<dyn ChildKiller + Send + Sync>>,
    flow: Arc<Flow>,
}

#[derive(Default)]
pub struct Sessions {
    map: Mutex<HashMap<u32, Arc<Session>>>,
    next: AtomicU32,
}

impl Sessions {
    fn get(&self, id: u32) -> Option<Arc<Session>> {
        self.map.lock().unwrap().get(&id).cloned()
    }
    fn take(&self, id: u32) -> Option<Arc<Session>> {
        self.map.lock().unwrap().remove(&id)
    }
}

fn size(cols: u16, rows: u16) -> PtySize {
    PtySize { cols: cols.max(2), rows: rows.max(1), pixel_width: 0, pixel_height: 0 }
}

fn command(cwd: &str, claude_id: Option<&str>) -> Result<CommandBuilder, String> {
    let mut cmd = CommandBuilder::new("powershell.exe");
    cmd.env("POWERTABS_INIT", include_str!("shell.ps1"));
    let mut start = String::from("Invoke-Expression $env:POWERTABS_INIT");
    if let Some(id) = claude_id {
        // Masuk ke command line PowerShell, jadi hanya terima bentuk UUID.
        if id.len() != 36 || !id.chars().all(|c| c.is_ascii_hexdigit() || c == '-') {
            return Err("ID sesi Claude tidak valid".into());
        }
        let flag = if claude_session_exists(id) { "--resume" } else { "--session-id" };
        start += &format!("; claude {flag} {id}");
    }
    cmd.args(["-NoLogo", "-NoExit", "-Command", &start]);
    cmd.cwd(cwd);
    cmd.env("COLORTERM", "truecolor");
    match crate::hooks::file() {
        Some(f) => cmd.env("POWERTABS_HOOKS", f),
        None => cmd.env_remove("POWERTABS_HOOKS"),
    }
    // Kalau PowerTabs dibuka dari dalam Claude Code, jangan wariskan penanda sesinya.
    if std::env::var_os("CLAUDECODE").is_some() {
        for (key, _) in std::env::vars_os() {
            let k = key.to_string_lossy();
            if k == "CLAUDECODE" || k.starts_with("CLAUDE_CODE_") {
                cmd.env_remove(&key);
            }
        }
    }
    Ok(cmd)
}

#[tauri::command(async)]
pub fn pty_open(
    app: AppHandle,
    cwd: String,
    claude_id: Option<String>,
    cols: u16,
    rows: u16,
    output: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    if !Path::new(&cwd).is_dir() {
        return Err(format!("Folder tidak ditemukan: {cwd}"));
    }
    let cmd = command(&cwd, claude_id.as_deref())?;
    let pair = native_pty_system().openpty(size(cols, rows)).map_err(err)?;
    let mut reader = pair.master.try_clone_reader().map_err(err)?;
    let writer = pair.master.take_writer().map_err(err)?;
    let mut child = pair.slave.spawn_command(cmd).map_err(err)?;
    drop(pair.slave);

    let flow = Arc::new(Flow::default());
    let sessions = app.state::<Sessions>();
    let id = sessions.next.fetch_add(1, Ordering::Relaxed) + 1;
    sessions.map.lock().unwrap().insert(
        id,
        Arc::new(Session {
            master: Mutex::new(pair.master),
            writer: Mutex::new(writer),
            killer: Mutex::new(child.clone_killer()),
            flow: flow.clone(),
        }),
    );

    let (tx, rx) = std::sync::mpsc::channel::<Vec<u8>>();
    std::thread::spawn(move || {
        let mut buf = vec![0u8; 64 * 1024];
        while let Ok(n) = reader.read(&mut buf) {
            if n == 0 || tx.send(buf[..n].to_vec()).is_err() {
                break;
            }
            flow.sent(n);
        }
    });
    // Gabungkan potongan kecil supaya output deras tidak jadi ribuan pesan ke UI.
    let out = output.clone();
    let sending = std::thread::spawn(move || {
        while let Ok(mut chunk) = rx.recv() {
            std::thread::sleep(Duration::from_millis(4));
            chunk.extend(rx.try_iter().flatten());
            if out.send(InvokeResponseBody::Raw(chunk)).is_err() {
                break;
            }
        }
    });

    std::thread::spawn(move || {
        let code = child.wait().map(|s| s.exit_code()).unwrap_or(1);
        // Beri ConPTY waktu mengirim sisa output sebelum ditutup.
        std::thread::sleep(Duration::from_millis(120));
        if let Some(s) = app.state::<Sessions>().take(id) {
            s.flow.close();
        }
        let _ = sending.join();
        let _ = output.send(InvokeResponseBody::Json(format!("{{\"exit\":{code}}}")));
    });
    Ok(id)
}

#[tauri::command(async)]
pub fn pty_write(sessions: State<'_, Sessions>, id: u32, data: String) -> Result<(), String> {
    let Some(s) = sessions.get(id) else { return Ok(()) };
    let mut w = s.writer.lock().unwrap();
    w.write_all(data.as_bytes()).and_then(|_| w.flush()).map_err(err)
}

#[tauri::command(async)]
pub fn pty_resize(sessions: State<'_, Sessions>, id: u32, cols: u16, rows: u16) -> Result<(), String> {
    let Some(s) = sessions.get(id) else { return Ok(()) };
    let r = s.master.lock().unwrap().resize(size(cols, rows));
    r.map_err(err)
}

#[tauri::command(async)]
pub fn pty_ack(sessions: State<'_, Sessions>, id: u32, bytes: usize) {
    if let Some(s) = sessions.get(id) {
        s.flow.ack(bytes);
    }
}

#[tauri::command(async)]
pub fn pty_close(sessions: State<'_, Sessions>, id: u32) {
    // Melepas ConPTY ikut menutup semua program di dalam tab.
    if let Some(s) = sessions.take(id) {
        s.flow.close();
        let _ = s.killer.lock().unwrap().kill();
    }
}
