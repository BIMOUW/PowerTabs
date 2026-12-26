//! AI agent yang didukung: mana yang terpasang, cara melanjutkan percakapan, dan
//! riwayat Codex. Daftar nama dan ikonnya ada di `ui/agents.js`.
use crate::folders::{claude_session_exists, Conversation};
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{BufRead, BufReader, Read},
    path::{Path, PathBuf},
    time::SystemTime,
};

const AGENTS: [&str; 5] = ["claude", "codex", "gemini", "copilot", "opencode"];

fn home() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").map(PathBuf::from)
}

/// Agent yang perintahnya ada di PATH.
#[tauri::command(async)]
pub fn agents_installed() -> Vec<&'static str> {
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    dirs.extend(home().map(|h| h.join(".local").join("bin")));
    AGENTS
        .into_iter()
        .filter(|a| dirs.iter().any(|d| ["exe", "cmd", "ps1"].iter().any(|x| d.join(format!("{a}.{x}")).is_file())))
        .collect()
}

pub fn is_uuid(id: &str) -> bool {
    id.len() == 36 && id.chars().all(|c| c.is_ascii_hexdigit() || c == '-')
}

/// Perintah PowerShell untuk membuka agent, melanjutkan percakapan `chat` kalau sudah tersimpan.
/// Hasilnya masuk ke command line, jadi nama dan ID diperiksa ketat.
pub fn start(agent: &str, chat: Option<&str>) -> Result<String, String> {
    let agent = *AGENTS.iter().find(|a| **a == agent).ok_or("Agent tidak dikenal")?;
    if chat.is_some_and(|id| !is_uuid(id)) {
        return Err("ID percakapan tidak valid".into());
    }
    Ok(match (agent, chat) {
        ("claude", Some(id)) if claude_session_exists(id) => format!("claude --resume {id}"),
        ("gemini", Some(id)) if gemini_session_exists(id) => format!("gemini --resume {id}"),
        // Copilot memakai --session-id untuk percakapan baru maupun lama.
        ("claude" | "gemini" | "copilot", Some(id)) => format!("{agent} --session-id {id}"),
        ("codex", Some(id)) if codex_file(id).is_some() => format!("codex resume {id}"),
        _ => agent.to_owned(),
    })
}

/// Gemini menamai file sesinya `session-<waktu>-<8 huruf pertama ID>.jsonl`.
fn gemini_session_exists(id: &str) -> bool {
    let Some(dirs) = home().and_then(|h| fs::read_dir(h.join(".gemini").join("tmp")).ok()) else { return false };
    dirs.flatten()
        .filter_map(|d| fs::read_dir(d.path().join("chats")).ok())
        .flat_map(|d| d.flatten())
        .any(|f| f.file_name().to_string_lossy().contains(&id[..8]))
}

fn codex_home() -> Option<PathBuf> {
    std::env::var_os("CODEX_HOME").map(PathBuf::from).or_else(|| Some(home()?.join(".codex")))
}

/// Semua file percakapan Codex: `sessions/<tahun>/<bulan>/<hari>/rollout-<waktu>-<id>.jsonl`,
/// atau `.jsonl.zst` untuk yang sudah lama.
fn codex_files() -> Vec<(String, PathBuf)> {
    let mut level: Vec<PathBuf> = codex_home().map(|h| h.join("sessions")).into_iter().collect();
    for _ in 0..4 {
        level = level.iter().filter_map(|d| fs::read_dir(d).ok()).flat_map(|d| d.flatten()).map(|f| f.path()).collect();
    }
    level
        .into_iter()
        .filter_map(|p| {
            let name = p.file_name()?.to_str()?;
            let stem = name.strip_suffix(".jsonl.zst").or_else(|| name.strip_suffix(".jsonl"))?;
            let id = stem.get(stem.len().checked_sub(36)?..).filter(|id| is_uuid(id))?;
            Some((id.to_owned(), p))
        })
        .collect()
}

fn codex_file(id: &str) -> Option<PathBuf> {
    codex_files().into_iter().find(|(x, _)| x == id).map(|(_, p)| p)
}

/// Judul terminal Codex memotong ID percakapan; cari ID lengkapnya.
#[tauri::command(async)]
pub fn codex_id(prefix: String) -> Option<String> {
    (prefix.len() >= 13).then(codex_files)?.into_iter().map(|(id, _)| id).find(|id| id.starts_with(&prefix))
}

/// Folder percakapan dari baris pertama. Percakapan subagent dan `codex exec` dilewati.
fn codex_cwd(path: &Path) -> Option<String> {
    let file = File::open(path).ok()?;
    let reader: Box<dyn Read> = if path.extension().is_some_and(|x| x == "zst") {
        Box::new(ruzstd::decoding::StreamingDecoder::new(BufReader::new(file)).ok()?)
    } else {
        Box::new(file)
    };
    let mut line = String::new();
    BufReader::new(reader.take(4 << 20)).read_line(&mut line).ok()?;
    let v: serde_json::Value = serde_json::from_str(&line).ok()?;
    let meta = &v["payload"];
    matches!(meta["source"].as_str(), Some("cli" | "vscode")).then(|| meta["cwd"].as_str().map(str::to_owned))?
}

/// Nama percakapan; baris terakhir untuk satu ID yang berlaku.
fn codex_names() -> HashMap<String, String> {
    let Some(file) = codex_home().and_then(|h| File::open(h.join("session_index.jsonl")).ok()) else { return HashMap::new() };
    BufReader::new(file)
        .lines()
        .map_while(Result::ok)
        .filter_map(|l| {
            let v: serde_json::Value = serde_json::from_str(&l).ok()?;
            Some((v["id"].as_str()?.to_owned(), v["thread_name"].as_str()?.chars().take(140).collect()))
        })
        .collect()
}

pub fn codex_history() -> Vec<Conversation> {
    let mut files: Vec<(SystemTime, String, PathBuf)> = codex_files()
        .into_iter()
        .filter_map(|(id, p)| Some((fs::metadata(&p).ok()?.modified().ok()?, id, p)))
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    let names = codex_names();
    files
        .into_iter()
        .take(300)
        .filter_map(|(at, id, path)| {
            Some(Conversation {
                agent: "codex",
                title: names.get(&id).cloned().unwrap_or_else(|| "Percakapan Codex".into()),
                cwd: codex_cwd(&path)?,
                at: at.duration_since(SystemTime::UNIX_EPOCH).ok()?.as_millis() as u64,
                id,
            })
        })
        .collect()
}
