//! Status Claude Code lewat hooks. Claude menjalankan `powertabs.exe --hook` pada saat tertentu;
//! jawabannya berisi `terminalSequence`, yang ditulis Claude ke terminalnya sendiri. Status jadi
//! sampai ke tab yang tepat lewat aliran output biasa, tanpa server atau pipe.
use crate::err;
use serde_json::{json, Value};
use std::{fs, io::Read, path::Path, path::PathBuf, sync::OnceLock};

static FILE: OnceLock<PathBuf> = OnceLock::new();

/// File pengaturan untuk `claude --settings`. Kosong kalau gagal ditulis: Claude tetap jalan tanpa status.
pub fn file() -> Option<&'static PathBuf> {
    FILE.get()
}

/// Ditulis ulang tiap aplikasi dibuka, karena lokasi exe bisa berubah.
pub fn install(dir: &Path) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(err)?;
    let hook = |matcher: &str| {
        json!([{ "matcher": matcher, "hooks": [{ "type": "command", "command": exe, "args": ["--hook"], "timeout": 5 }] }])
    };
    let settings = json!({ "hooks": {
        "SessionStart": hook("clear|resume"),
        "UserPromptSubmit": hook(""),
        "Notification": hook("permission_prompt|elicitation_dialog|elicitation_url_dialog|agent_needs_input"),
        "Stop": hook(""),
        "StopFailure": hook(""),
        "Interrupt": hook(""),
    }});
    let file = dir.join("claude-hooks.json");
    fs::write(&file, serde_json::to_vec_pretty(&settings).map_err(err)?).map_err(err)?;
    let _ = FILE.set(file);
    Ok(())
}

fn status(input: &Value) -> Option<&'static str> {
    Some(match input["hook_event_name"].as_str()? {
        "SessionStart" | "Interrupt" => "diam",
        "UserPromptSubmit" => "kerja",
        "Notification" => "izin",
        // Subagent di latar belakang akan membangunkan Claude lagi, jadi belum selesai.
        "Stop" if input["background_tasks"].as_array().is_some_and(|tasks| {
            tasks.iter().any(|t| matches!(t["type"].as_str(), Some("subagent" | "workflow")))
        }) => "kerja",
        "Stop" => "selesai",
        "StopFailure" => "gagal",
        _ => return None,
    })
}

fn answer(input: &Value) -> Option<String> {
    let status = status(input)?;
    // Masuk ke escape sequence, jadi hanya terima bentuk UUID.
    let id = input["session_id"].as_str().filter(|s| s.chars().all(|c| c.is_ascii_hexdigit() || c == '-')).unwrap_or("");
    Some(json!({ "terminalSequence": format!("\x1b]777;notify;PowerTabs;{status};{id}\x07") }).to_string())
}

/// Isi `powertabs.exe --hook`. Diam kalau ada yang aneh, supaya Claude tidak pernah terganggu.
pub fn run() {
    let mut text = String::new();
    if std::io::stdin().read_to_string(&mut text).is_err() {
        return;
    }
    if let Some(out) = serde_json::from_str(&text).ok().and_then(|v| answer(&v)) {
        use std::io::Write;
        let _ = std::io::stdout().write_all(out.as_bytes());
    }
}
