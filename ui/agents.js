'use strict';
/* AI agent yang dikenal. Cara menjalankannya ada di src/shell.ps1 dan src/agents.rs. */
const AGENTS = {
  claude: { name: 'Claude', icon: '✳' },
  codex: { name: 'Codex', icon: '⬢' },
  gemini: { name: 'Gemini', icon: '✦' },
  copilot: { name: 'Copilot', icon: '◈' },
  opencode: { name: 'OpenCode', icon: '▣' },
};
let installed = [];
// Yang ditawarkan di tombol dan menu. Tab yang sudah ada ikut dihitung, siapa tahu PATH-nya hanya ada di profile.
const agents = () => {
  const found = Object.keys(AGENTS).filter((k) => installed.includes(k) || allTabs().some((t) => t.agent === k));
  return found.length ? found : ['claude'];
};
const mainAgent = () => (agents().includes(state.agent) ? state.agent : agents()[0]);
const agentName = (t) => AGENTS[t.agent]?.name || 'PowerShell';
const kindEl = (agent) => el('span', { className: 'kind' + (agent ? ` agent ${agent}` : '') }, AGENTS[agent]?.icon || '>_');

// Sesi dari versi sebelum 0.5.0 hanya mengenal Claude, lewat field claudeId.
function migrateTab(t) {
  if (!('claudeId' in t)) return;
  t.agent = t.claudeId ? 'claude' : null;
  t.chat = t.claudeId || null;
  delete t.claudeId;
}
function migrate(s) {
  for (const g of [...s.groups, ...(s.previous || [])]) g.tabs.forEach(migrateTab);
  for (const c of s.closed) migrateTab(c.tab);
}

/* Codex dan Gemini menulis statusnya di judul terminal. Hasil null: judul biasa. */
function readTitle(agent, s) {
  if (agent === 'codex') {
    // "⠸ Working | <id> | <nama percakapan>". ID terpotong kalau percakapannya sudah bernama.
    const m = /^(?:\[ [!.] \]|[\u2800-\u28ff])?\s*([A-Z][^|]*?) \| ([\da-f-]{20,36})(?:\.\.\.)?(?: \| (.*))?$/.exec(s);
    if (!m) return /^(\S )?(Ready|Starting|Working)$/.test(s) ? { title: '' } : null;
    const [, run, short, name = ''] = m;
    const full = /^[\da-f-]{36}$/;
    return {
      status: run === 'Action Required' ? 'izin' : run === 'Ready' ? 'siap' : run === 'Starting' ? null : 'kerja',
      id: full.test(name) ? name : short, title: full.test(name) ? '' : name,
    };
  }
  if (agent === 'gemini') {
    const status = { '✋': 'izin', '◇': 'siap', '✦': 'kerja', '⏲': 'kerja' }[s[0]];
    return status ? { status, title: '' } : null;
  }
  return null;
}
async function useTitle(t, l, r) {
  if (r.status) {
    l.sure = true;
    const status = r.status !== 'siap' ? r.status : ['kerja', 'izin'].includes(l.status) ? 'selesai' : l.status || 'diam';
    if (status !== l.status) setStatus(t, l, status);
  }
  if (!r.id || t.chat?.startsWith(r.id)) return;
  const id = r.id.length === 36 ? r.id : await invoke('codex_id', { prefix: r.id });
  if (id && t.agent === 'codex' && id !== t.chat) { t.chat = id; save(); }
}
