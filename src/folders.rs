use std::{
    fs::{self, File},
    io::{BufRead, BufReader, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::SystemTime,
};

fn claude_projects() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE")?;
    Some(Path::new(&home).join(".claude").join("projects"))
}

fn cwd_of(session: &Path) -> Option<String> {
    let reader = BufReader::new(File::open(session).ok()?);
    reader.lines().take(60).map_while(Result::ok).find_map(|line| {
        let v: serde_json::Value = serde_json::from_str(&line).ok()?;
        Some(v.get("cwd")?.as_str()?.to_owned())
    })
}

/// Folder yang pernah dipakai Claude Code, terbaru dulu.
fn claude_folders() -> Vec<String> {
    let Some(dirs) = claude_projects().and_then(|p| fs::read_dir(p).ok()) else {
        return vec![];
    };
    let mut found: Vec<(SystemTime, String)> = dirs
        .flatten()
        .filter_map(|dir| {
            let mut sessions: Vec<_> = fs::read_dir(dir.path())
                .ok()?
                .flatten()
                .filter(|f| f.path().extension().is_some_and(|x| x == "jsonl"))
                .filter_map(|f| Some((f.metadata().ok()?.modified().ok()?, f.path())))
                .collect();
            sessions.sort_by(|a, b| b.0.cmp(&a.0));
            let newest = sessions.first()?.0;
            let cwd = sessions.iter().take(3).find_map(|(_, p)| cwd_of(p))?;
            Path::new(&cwd).is_dir().then_some((newest, cwd))
        })
        .collect();
    found.sort_by(|a, b| b.0.cmp(&a.0));
    found.into_iter().map(|(_, p)| p).collect()
}

/// Apakah percakapan ini sudah tersimpan di disk (jadi bisa di-resume)?
pub fn claude_session_exists(id: &str) -> bool {
    let file = format!("{id}.jsonl");
    claude_projects()
        .and_then(|p| fs::read_dir(p).ok())
        .is_some_and(|dirs| dirs.flatten().any(|d| d.path().join(&file).is_file()))
}

#[tauri::command(async)]
pub fn dir_exists(path: String) -> bool {
    Path::new(&path).is_dir()
}

/// Lengkapi path yang sedang diketik di address bar.
#[tauri::command(async)]
pub fn list_dirs(prefix: String) -> Vec<String> {
    let prefix = prefix.replace('/', "\\");
    let Some(cut) = prefix.rfind('\\') else {
        return vec![];
    };
    let (parent, name) = prefix.split_at(cut + 1);
    let name = name.to_lowercase();
    let Ok(entries) = fs::read_dir(parent) else {
        return vec![];
    };
    let mut out: Vec<String> = entries
        .flatten()
        .filter(|e| e.path().is_dir())
        .filter(|e| {
            let n = e.file_name().to_string_lossy().to_lowercase();
            n.starts_with(&name) && !n.starts_with('$')
        })
        .map(|e| e.path().to_string_lossy().into_owned())
        .collect();
    out.sort_by_key(|p| p.to_lowercase());
    out.truncate(12);
    out
}

#[derive(serde::Serialize)]
pub struct Conversation {
    pub agent: &'static str,
    pub id: String,
    pub title: String,
    pub cwd: String,
    pub at: u64,
}

/// Judul ditulis ulang berkala oleh Claude Code, jadi cukup baca ujung file.
fn title_of(session: &Path) -> Option<String> {
    let mut f = File::open(session).ok()?;
    let len = f.metadata().ok()?.len();
    f.seek(SeekFrom::Start(len.saturating_sub(256 * 1024))).ok()?;
    let mut tail = Vec::new();
    f.read_to_end(&mut tail).ok()?;
    let (mut custom, mut ai, mut prompt) = (None, None, None);
    for line in String::from_utf8_lossy(&tail).lines() {
        if !["\"custom-title\"", "\"ai-title\"", "\"last-prompt\""].iter().any(|k| line.contains(k)) {
            continue;
        }
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else { continue };
        let text = |k: &str| v[k].as_str().map(|s| s.chars().take(140).collect::<String>());
        match v["type"].as_str() {
            Some("custom-title") => custom = text("customTitle").or(custom),
            Some("ai-title") => ai = text("aiTitle").or(ai),
            Some("last-prompt") => prompt = text("lastPrompt").or(prompt),
            _ => {}
        }
    }
    custom.or(ai).or(prompt).filter(|t| !t.trim().is_empty())
}

/// Folder yang pernah dipakai Claude Code atau Codex.
#[tauri::command(async)]
pub fn agent_folders() -> Vec<String> {
    let mut out = claude_folders();
    out.extend(crate::agents::codex_history().into_iter().map(|c| c.cwd).filter(|p| Path::new(p).is_dir()));
    out
}

/// Percakapan Claude Code dan Codex dari semua folder. Diurutkan oleh UI.
#[tauri::command(async)]
pub fn agent_history() -> Vec<Conversation> {
    let mut out = claude_history();
    out.extend(crate::agents::codex_history());
    out
}

/// Percakapan Claude dari semua folder, terbaru dulu.
fn claude_history() -> Vec<Conversation> {
    let Some(dirs) = claude_projects().and_then(|p| fs::read_dir(p).ok()) else {
        return vec![];
    };
    let mut files: Vec<(SystemTime, PathBuf)> = dirs
        .flatten()
        .filter_map(|d| fs::read_dir(d.path()).ok())
        .flat_map(|d| d.flatten())
        .filter(|f| f.path().extension().is_some_and(|x| x == "jsonl"))
        .filter_map(|f| Some((f.metadata().ok()?.modified().ok()?, f.path())))
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    files
        .into_iter()
        .take(300)
        .filter_map(|(at, path)| {
            Some(Conversation {
                agent: "claude",
                id: path.file_stem()?.to_str().filter(|s| s.len() == 36)?.to_owned(),
                title: title_of(&path)?,
                cwd: cwd_of(&path)?,
                at: at.duration_since(SystemTime::UNIX_EPOCH).ok()?.as_millis() as u64,
            })
        })
        .collect()
}
