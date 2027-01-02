'use strict';
const { invoke, Channel } = window.__TAURI__.core;
const win = window.__TAURI__.window.getCurrentWindow();
const $ = (id) => document.getElementById(id);

const COLORS = ['#7db7ff', '#ffb37a', '#8fe0a8', '#f59ac0', '#c4a7ff', '#7fe0dc', '#ffe08a', '#ff9a90'];
// Yang disimpan ke disk. Grup = satu folder; tab selalu berada di grup foldernya.
let state = { groups: [], active: 'new', favorites: [], recents: [], closed: [], fontSize: 14, restore: true, previous: null,
  themeId: 'navy', themes: [], layouts: [], workspaces: [], autoUpdate: true, notify: true, awake: true, agent: 'claude', font: 'Cascadia Mono', cursorStyle: 'block', cursorBlink: true };
let agentDirs = [];
const live = new Map(); // tab.id -> terminal yang sedang hidup
const PAGES = { new: 'Tab baru', history: 'History', theme: 'Tema' };
const pages = new Set(); // halaman (bukan terminal) yang sedang terbuka
let renaming = null;
let quitting = false;
let focused = true;

const key = (p) => p.replace(/[\\/]+$/, '').toLowerCase();
const base = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
// Tab yang disematkan tetap milik grupnya, tetapi selalu tampil paling kiri. `pin` = urutannya.
const pinned = () => state.groups.flatMap((g) => g.tabs).filter((t) => t.pin).sort((a, b) => a.pin - b.pin);
const allTabs = () => [...pinned(), ...state.groups.flatMap((g) => g.tabs.filter((t) => !t.pin))];
const findTab = (id) => allTabs().find((t) => t.id === id);
const groupOf = (id) => state.groups.find((g) => g.tabs.some((t) => t.id === id));
const current = () => findTab(state.active);

function el(tag, props = {}, ...children) {
  const { data, ...rest } = props;
  const e = Object.assign(document.createElement(tag), rest);
  if (data) Object.assign(e.dataset, data);
  e.append(...children);
  return e;
}

let toastTimer;
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}

// tabs: tab yang terkena akibatnya, bisa dilihat rinciannya. Klik salah satu = batal dan pindah ke tab itu.
function ask(text, yes, tabs = []) {
  const d = $('ask'), more = d.querySelector('details');
  more.hidden = !tabs.length;
  more.open = false;
  more.replaceChildren(el('summary', {}, 'Lihat tab yang bekerja'), ...tabs.map((t) => el('button', {
    className: 'row', title: `${t.now}\nKlik untuk membatalkan dan pindah ke tab ini`, onclick: () => { d.close('no'); activate(t.id); },
  }, kindEl(t.agent), el('b', {}, label(t)), el('span', { className: 'path' }, `${groupOf(t.id).name || base(groupOf(t.id).cwd)} · ${statusText(t) || 'masih ada output'}`))));
  d.querySelector('p').textContent = text;
  d.querySelector('.primary').textContent = yes;
  d.returnValue = 'no';
  d.showModal();
  d.querySelector('.primary').focus();
  return new Promise((done) => { d.onclose = () => done(d.returnValue === 'yes'); });
}
for (const b of $('ask').querySelectorAll('div > button')) b.onclick = () => $('ask').close(b.value);

const SUPPORT_URL = 'https://saweria.co/bimouw';
function openSupport() { $('support').showModal(); $('support').querySelector('.primary').focus(); }
$('support').querySelector('.x').onclick = () => $('support').close();
$('support').querySelector('.primary').onclick = () => { invoke('open_url', { url: SUPPORT_URL }).catch(toast); $('support').close(); };
$('support').onclick = (e) => { if (e.target === $('support')) $('support').close(); }; // klik di luar kotak

/* ---------- Simpan sesi: antre supaya tulisan tidak pernah saling salip ---------- */
let saveTimer, saving = Promise.resolve();
function save() {
  if (quitting) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 250);
}
function saveNow() {
  clearTimeout(saveTimer);
  followChats();
  saving = saving.then(() => invoke('save_state', { state })).catch((e) => toast('Sesi gagal disimpan: ' + e));
  return saving;
}

/* ---------- Tab ---------- */
// run: false = PowerShell, true = agent utama, nama agent, atau { agent, chat } untuk melanjutkan
function createTab(cwd, run) {
  cwd = cwd.length > 3 ? cwd.replace(/[\\/]+$/, '') : cwd;
  let g = state.groups.find((x) => key(x.cwd) === key(cwd));
  if (!g) {
    const used = state.groups.map((x) => x.color);
    const color = COLORS.find((c) => !used.includes(c)) || COLORS[state.groups.length % COLORS.length];
    state.groups.push(g = { cwd, name: '', color, collapsed: false, tabs: [] });
  }
  const agent = !run ? null : run === true ? mainAgent() : run.agent || run;
  // Codex dan OpenCode membuat ID sendiri.
  const chat = run?.chat || (['claude', 'gemini', 'copilot'].includes(agent) ? crypto.randomUUID() : null);
  const t = { id: crypto.randomUUID(), name: '', agent, chat, now: cwd };
  g.tabs.push(t);
  state.recents = [cwd, ...state.recents.filter((p) => key(p) !== key(cwd))].slice(0, 30);
  return t;
}
function openTab(cwd, run) {
  const t = createTab(cwd, run);
  pages.delete('new');
  activate(t.id);
}

function activate(id) {
  closeFind(false);
  state.active = id;
  if (PAGES[id]) pages.add(id);
  const t = findTab(id);
  if (t) groupOf(id).collapsed = false;
  const shown = shownTabs();
  for (const [k, l] of live) {
    if (shown.includes(k)) { l.waiting = false; clearToast(k, l); }
    else if (l.webgl) { l.webgl.dispose(); l.webgl = null; }
  }
  $('newtab').hidden = id !== 'new';
  $('history').hidden = id !== 'history';
  $('theme').hidden = id !== 'theme';
  render();
  renderChrome();
  layoutStage();
  if (t) { for (const k of shown) wake(findTab(k)); live.get(id).term.focus(); }
  else if (id === 'history') openHistory();
  else if (id === 'theme') openTheme();
  else { renderNewTab(); $('address').focus(); }
  save();
}

async function closeTab(id) {
  if (PAGES[id]) {
    const next = allTabs().at(-1)?.id || 'new';
    if (id === next) return;
    pages.delete(id);
    return state.active === id ? activate(next) : render();
  }
  const l = live.get(id);
  if (busy(l) && !(await ask('Tab ini masih bekerja. Tutup sekarang?', 'Tutup tab'))) return;
  const g = groupOf(id);
  if (!g) return;
  const flat = allTabs(), i = flat.findIndex((t) => t.id === id), t = flat[i];
  state.closed = [{ cwd: g.cwd, tab: { ...t, name: t.name || (t.agent && l?.title) || '' }, at: Date.now() }, ...state.closed].slice(0, 100);
  g.tabs = g.tabs.filter((x) => x !== t);
  if (!g.tabs.length) state.groups = state.groups.filter((x) => x !== g);
  const mates = layoutOf(id) ? leaves(layoutOf(id).root).map((x) => x.tab).filter((x) => x && x !== id) : [];
  const wasShown = isShown(id);
  detach(id);
  if (l) { clearToast(id, l); live.delete(id); stop(l); l.term.dispose(); l.pane.remove(); }
  if (state.active === id) activate(mates[0] || (flat[i + 1] || flat[i - 1])?.id || 'new');
  else if (wasShown) activate(state.active);
  else { render(); save(); }
}

// Tombol dan shortcut: tab yang disematkan tidak boleh tertutup karena salah pencet.
async function askClose(id) {
  if (findTab(id)?.pin && !(await ask('Tab ini disematkan. Tetap tutup?', 'Tutup tab'))) return;
  return closeTab(id);
}
function togglePin(id) {
  const t = findTab(id);
  if (t.pin) delete t.pin;
  else t.pin = (pinned().at(-1)?.pin || 0) + 1;
  render.shown = null; // gulir ke tempatnya yang baru
  render(); save();
}
// Agent dibuka dengan percakapan baru: satu percakapan tidak bisa dipakai dua tab.
function duplicate(id) {
  const t = findTab(id), g = groupOf(id), copy = createTab(g.cwd, t.agent || false);
  Object.assign(copy, { now: t.now, name: t.name });
  g.tabs.splice(g.tabs.indexOf(copy), 1);
  g.tabs.splice(g.tabs.indexOf(t) + 1, 0, copy);
  activate(copy.id);
}

function reopenClosed(c = state.closed[0]) {
  if (!c) return toast('Belum ada tab yang ditutup');
  state.closed = state.closed.filter((x) => x !== c);
  let g = state.groups.find((x) => key(x.cwd) === key(c.cwd));
  if (!g) state.groups.push(g = { cwd: c.cwd, name: '', color: COLORS[state.groups.length % COLORS.length], collapsed: false, tabs: [] });
  g.tabs.push(c.tab);
  activate(c.tab.id);
}

function restorePrevious() {
  const first = state.previous[0].tabs[0].id;
  for (const old of state.previous) {
    old.tabs = old.tabs.filter((t) => !findTab(t.id)); // bisa sudah dibuka lewat workspace
    if (!old.tabs.length) continue;
    const g = state.groups.find((x) => key(x.cwd) === key(old.cwd));
    if (g) g.tabs.push(...old.tabs); else state.groups.push(old);
  }
  state.previous = null;
  pages.delete('new');
  activate(first);
}

function step(d) {
  const ids = allTabs().map((t) => t.id);
  ids.push(...pages);
  if (ids.length) activate(ids[(ids.indexOf(state.active) + d + ids.length) % ids.length]);
}

function nextWaiting() {
  const all = allTabs().filter(wantsYou), t = all.find(asking) || all[0];
  if (t) activate(t.id);
}

/* ---------- Terminal ---------- */
function stop(l) {
  l.run++;
  if (l.pty) invoke('pty_close', { id: l.pty });
  l.pty = null;
}

function wake(t) {
  let l = live.get(t.id);
  if (!l) {
    const pane = el('div', { className: 'pane' });
    $('stage').append(pane);
    const term = new Terminal({
      ...termOptions(), fontFamily: fontStack(), fontSize: state.fontSize,
      scrollback: 10000, cursorStyle: state.cursorStyle, cursorBlink: state.cursorBlink, allowProposedApi: true, windowsPty: { backend: 'conpty', buildNumber: 26100 },
    });
    l = { term, pane, run: 0, pty: null, input: '', sending: false, working: false, waiting: false, status: null, burst: 0, last: 0, quietUntil: 0, title: '', sure: false };
    l.fit = new FitAddon.FitAddon();
    l.search = new SearchAddon.SearchAddon();
    term.loadAddon(l.fit);
    term.loadAddon(l.search);
    term.loadAddon(new Unicode11Addon.Unicode11Addon());
    term.unicode.activeVersion = '11';
    term.loadAddon(new WebLinksAddon.WebLinksAddon((e, url) => {
      if (e.ctrlKey) invoke('open_url', { url }).catch(toast);
      else toast('Ctrl+klik untuk membuka link');
    }));
    term.open(pane);
    term.attachCustomKeyEventHandler((e) => terminalKey(e, t, l));
    term.onData((d) => {
      l.quietUntil = Date.now() + 400;
      // Izin dijawab dengan Enter, angka, atau Esc. Tidak ada hook untuk ini, jadi dibaca dari ketikan.
      if (l.status === 'izin' && !l.sure && /^(\r|\d|\x1b)$/.test(d)) setStatus(t, l, 'kerja');
      if (l.dead) { if (d === '\r') start(t, l); return; }
      send(l, d);
    });
    term.onBell(() => { if (!l.status) needsYou(t, l); }); // dengan hooks, status sudah pasti
    term.onTitleChange((s) => {
      const known = readTitle(t.agent, s);
      if (known) useTitle(t, l, known);
      const clean = s.replace(/^[^\p{L}\p{N}]+/u, '');
      const title = known ? known.title : /powershell|cmd\.exe/i.test(clean) ? '' : clean;
      if (title !== l.title) { l.title = title; render(); }
    });
    term.parser.registerOscHandler(7770, (s) => {
      const cut = s.indexOf(';'), what = s.slice(0, cut), value = s.slice(cut + 1);
      if (what === 'cwd') t.now = value;
      if (what === 'agent') { // agent;<nama>;<id>, kosong saat selesai
        const [agent, id] = value.split(';');
        // Codex memberi ID lewat judul; jangan lupakan yang lama sebelum itu.
        const same = agent && agent === t.agent;
        t.agent = agent in AGENTS ? agent : null;
        t.chat = id || (same ? t.chat : null);
        Object.assign(l, { status: null, sure: false, title: '' });
      }
      render(); renderChrome(); save();
      return true;
    });
    // Dari hooks Claude Code (src/hooks.rs): notify;PowerTabs;<status>;<id percakapan>
    term.parser.registerOscHandler(777, (s) => {
      const [, who, status, id] = s.split(';');
      if (who !== 'PowerTabs') return false;
      if (!['diam', 'kerja', 'izin', 'selesai', 'gagal'].includes(status)) return true;
      // ID ikut berubah setelah /clear atau /resume.
      if (t.agent === 'claude' && /^[\da-f-]{36}$/i.test(id) && t.chat !== id) { t.chat = id; renderChrome(); save(); }
      setStatus(t, l, status);
      return true;
    });
    pane.addEventListener('contextmenu', () => {
      if (term.hasSelection()) copy(term);
      else paste(term);
    });
    // Klik di salah satu bagian layar terbagi menjadikannya tab aktif.
    term.textarea.addEventListener('focus', () => {
      if (state.active === t.id || !isShown(t.id)) return;
      closeFind(false);
      state.active = t.id;
      render(); renderChrome(); save();
    });
    live.set(t.id, l);
    layoutStage();
    l.fit.fit();
    start(t, l);
  } else {
    refit(l);
  }
  if (!l.webgl) {
    try {
      l.webgl = new WebglAddon.WebglAddon();
      l.webgl.onContextLoss(() => { l.webgl?.dispose(); l.webgl = null; });
      l.term.loadAddon(l.webgl);
    } catch { l.webgl = null; } // tanpa GPU: xterm memakai renderer DOM
  }
}

async function start(t, l) {
  stop(l);
  const run = l.run;
  Object.assign(l, { dead: false, input: '', working: false, waiting: false, status: null, sure: false, burst: 0, quietUntil: Date.now() + 5000 });
  let unacked = 0;
  const output = new Channel();
  output.onmessage = (m) => {
    if (run !== l.run) return;
    if (m && typeof m.exit === 'number') return exited(t, l, m.exit);
    const bytes = new Uint8Array(m);
    l.term.write(bytes, () => {
      unacked += bytes.length;
      if (unacked > 131072 && l.pty) { invoke('pty_ack', { id: l.pty, bytes: unacked }); unacked = 0; }
    });
    const now = Date.now();
    if (now < l.quietUntil) return;
    if (now - l.last > 2000) l.burst = now;
    l.last = now;
  };
  // t.now = folder pada prompt terakhir, jadi juga folder tempat agent dijalankan.
  // Agent harus dilanjutkan dari sana, bukan dari folder awal tab.
  const home = groupOf(t.id).cwd;
  let cwd = t.now || home;
  if (cwd !== home && !(await invoke('dir_exists', { path: cwd }))) cwd = home;
  if (run !== l.run) return;
  try {
    const id = await invoke('pty_open', { cwd, agent: t.agent, chat: t.chat, cols: l.term.cols, rows: l.term.rows, output });
    if (run !== l.run) return invoke('pty_close', { id });
    l.pty = id;
    invoke('pty_resize', { id, cols: l.term.cols, rows: l.term.rows });
    flush(l);
  } catch (e) {
    l.dead = true;
    l.term.writeln(`\x1b[91m${e}\x1b[0m\r\nTekan Enter untuk mencoba lagi.`);
  }
  render();
}

function exited(t, l, code) {
  l.pty = null;
  l.working = false;
  l.status = null;
  if (code === 0) return closeTab(t.id);
  l.dead = true;
  l.term.writeln(`\r\n\x1b[93mPowerShell berhenti (kode ${code}). Tekan Enter untuk membuka lagi.\x1b[0m`);
  render();
}

// Satu kiriman pada satu waktu, supaya urutan ketikan terjaga.
function send(l, data) { l.input += data; flush(l); }
async function flush(l) {
  if (l.sending || !l.pty) return;
  l.sending = true;
  while (l.input && l.pty) {
    const data = l.input;
    l.input = '';
    try { await invoke('pty_write', { id: l.pty, data }); } catch (e) { toast('Input gagal dikirim: ' + e); }
  }
  l.sending = false;
}

function refit(l) {
  const { cols, rows } = l.term;
  l.fit.fit();
  if (l.pty && (cols !== l.term.cols || rows !== l.term.rows)) {
    l.quietUntil = Date.now() + 1500;
    invoke('pty_resize', { id: l.pty, cols: l.term.cols, rows: l.term.rows });
  }
}
let fitTimer;
function fitSoon() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => { for (const id of shownTabs()) { const l = live.get(id); if (l) refit(l); } }, 60);
}
new ResizeObserver(fitSoon).observe($('stage'));

const copy = (term) => { invoke('clipboard_write', { text: term.getSelection() }).catch(toast); term.clearSelection(); };
const paste = (term) => invoke('clipboard_read').then((s) => { if (s) term.paste(s); }, toast);

function terminalKey(e, t, l) {
  if (e.ctrlKey && !e.altKey && e.code === 'KeyC' && (e.shiftKey || l.term.hasSelection())) {
    if (e.type === 'keydown' && l.term.hasSelection()) copy(l.term);
    e.preventDefault();
    return false;
  }
  if (e.ctrlKey && !e.altKey && e.code === 'KeyV') {
    if (e.type === 'keydown') paste(l.term);
    e.preventDefault();
    return false;
  }
  if (t.agent && e.key === 'Enter' && e.shiftKey) { // baris baru di agent
    if (e.type === 'keydown') send(l, '\x1b\r');
    e.preventDefault();
    return false;
  }
  return true;
}

/* ---------- Status: bekerja (output mengalir) dan menunggu kamu ---------- */
function needsYou(t, l) {
  if (isShown(t.id) && focused) return;
  l.waiting = true;
  if (!focused) { win.requestUserAttention(2); notifyTab(t, l); }
  render();
}
// Hanya untuk status pasti (hooks atau judul terminal): tebakan dari output terlalu sering salah untuk dijadikan notifikasi.
function notifyTab(t, l) {
  if (!state.notify || !l.status) return;
  l.toast = true;
  const g = groupOf(t.id);
  invoke('toast_show', { tab: t.id, title: `${g.name || base(g.cwd)}: ${statusText(t)}`, body: label(t) }).catch(() => {});
}
function clearToast(id, l) {
  if (!l.toast) return;
  l.toast = false;
  invoke('toast_clear', { tab: id }).catch(() => {});
}
window.__TAURI__.event.listen('toast-klik', ({ payload }) => { if (findTab(payload)) activate(payload); });
// Status pasti dari hooks Claude atau judul terminal agent lain (l.sure). Tanpa itu (l.status null) statusnya ditebak dari output, di bawah.
function setStatus(t, l, status) {
  l.status = status;
  l.waiting = false;
  clearToast(t.id, l);
  if (status === 'kerja') l.last = Date.now();
  else l.burst = l.last = 0;
  l.working = status === 'kerja';
  stayAwake();
  if (status !== 'kerja' && status !== 'diam') needsYou(t, l);
  render();
}
// Komputer tidak tidur sendiri selama agent bekerja. Dilepas semenit setelah yang terakhir selesai,
// karena jeda singkat di antara langkah bisa terbaca sebagai selesai.
let awake = false, lastWork = 0;
function stayAwake() {
  const now = Date.now();
  if ([...live].some(([id, l]) => l.working && findTab(id)?.agent)) lastWork = now;
  const want = state.awake && lastWork > 0 && now - lastWork < 60000;
  if (want === awake) return;
  awake = want;
  invoke('keep_awake', { on: want }).catch((e) => console.warn('keep_awake', e));
}
const asking = (t) => live.get(t.id)?.status === 'izin';
// Izin tetap menunggu walaupun tabnya sudah sempat dilihat.
const wantsYou = (t) => live.get(t.id)?.waiting || (asking(t) && !(focused && isShown(t.id)));
const busy = (l) => !!l && (l.working || l.status === 'izin');
const busyTabs = () => allTabs().filter((t) => busy(live.get(t.id)));
const statusText = (t) => {
  const s = { kerja: 'sedang bekerja', izin: 'menunggu jawabanmu', selesai: 'selesai', gagal: 'berhenti karena error' }[live.get(t.id)?.status];
  return s ? `${agentName(t)} ${s}` : '';
};

setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const [id, l] of live) {
    const active = now - l.last < 2000 && l.last - l.burst > 1500;
    // Claude yang bekerja selalu menggambar. Diam 10 detik berarti event berhentinya terlewat.
    const working = !!l.pty && l.status !== 'izin' && (l.sure ? l.status === 'kerja' : active || (l.status === 'kerja' && now - l.last < 10000));
    if (working === l.working) continue;
    l.working = working;
    changed = true;
    if (!working && !l.status && l.last - l.burst > 3000) needsYou(findTab(id), l);
  }
  stayAwake();
  if (changed) render();
}, 500);
win.onFocusChanged(({ payload }) => {
  focused = payload;
  if (!focused) return render();
  for (const id of shownTabs()) { const l = live.get(id); if (l) { l.waiting = false; clearToast(id, l); } }
  render();
});

/* ---------- Gambar tab strip ---------- */
const label = (t) => t.name || live.get(t.id)?.title || (t.agent ? agentName(t) : key(t.now) === key(groupOf(t.id).cwd) ? 'PowerShell' : base(t.now));

function render() {
  if (renaming) return;
  const strip = $('strip');
  const pins = pinned();
  strip.replaceChildren(...(pins.length ? [el('div', { className: 'pins' }, ...pins.map(tabEl))] : []), ...state.groups.filter((g) => g.tabs.some((t) => !t.pin)).map((g) => {
    const tabs = g.tabs.filter((t) => !t.pin);
    const box = el('div', { className: 'group' });
    box.style.setProperty('--g', g.color);
    box.append(el('button', { className: 'chip', title: `${g.cwd}\nKlik untuk lipat/buka`, data: { group: g.cwd } },
      (g.name || base(g.cwd)) + (g.collapsed ? ` (${tabs.length})` : '')));
    if (!g.collapsed) for (const t of tabs) box.append(tabEl(t));
    return box;
  }));
  for (const id of pages) {
    strip.append(el('div', { className: 'tab' + (state.active === id ? ' active' : ''), data: { tab: id } },
      el('span', { className: 'label' }, PAGES[id]), closeBtn()));
  }
  strip.classList.toggle('crowded', (allTabs().length - pins.length) * 180 + pins.length * 40 + state.groups.length * 110 > innerWidth - 260);
  labelTiles();
  const want = allTabs().filter(wantsYou), n = want.length, izin = want.filter(asking).length;
  $('waiting').hidden = !n;
  $('waiting').textContent = !izin ? `${n} menunggu kamu` : `${izin} minta izin` + (n > izin ? `, ${n - izin} menunggu` : '');
  if (render.shown !== state.active) {
    render.shown = state.active;
    strip.querySelector('.active')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  const t = current();
  win.setTitle(t ? `${label(t)} - ${base(groupOf(t.id).cwd)}` : 'PowerTabs');
}
const closeBtn = () => el('button', { className: 'x glyph', ariaLabel: 'Tutup tab', tabIndex: -1 }, '\uE8BB');
function tabEl(t) {
  const l = live.get(t.id);
  const cls = ['tab', t.pin && 'pinned', t.id === state.active && 'active', view() && isShown(t.id) && 'shown', !l && 'asleep', l?.working && 'working', wantsYou(t) && 'waiting', asking(t) && 'asking', drag?.moved && drag.id === t.id && 'dragging'];
  const e = el('div', { className: cls.filter(Boolean).join(' '), title: [label(t), t.now, statusText(t)].filter(Boolean).join('\n'), data: { tab: t.id } },
    kindEl(t.agent),
    el('span', { className: 'label' }, label(t)), ...(t.pin ? [] : [closeBtn()]));
  if (t.pin) e.style.setProperty('--g', groupOf(t.id).color);
  e.setAttribute('role', 'tab');
  e.setAttribute('aria-selected', t.id === state.active);
  return e;
}

function rename(id) {
  const t = findTab(id), box = document.querySelector(`[data-tab="${id}"] .label`);
  if (!t || !box) return;
  const input = el('input', { value: label(t), ariaLabel: 'Nama tab' });
  renaming = id;
  const done = (ok) => {
    if (renaming !== id) return;
    renaming = null;
    if (ok) t.name = input.value.trim();
    render(); save();
    live.get(state.active)?.term.focus();
  };
  input.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
  input.onblur = () => done(true);
  box.replaceWith(input);
  input.focus(); input.select();
}

/* Seret: di strip mengurutkan tab (atau seluruh grup); ke layar menempelkannya di sisi/pojok. */
let drag = null;
const hit = (e, sel) => document.elementFromPoint(e.clientX, e.clientY)?.closest(sel);
function grab(e, id) {
  drag = { id, x: e.clientX, y: e.clientY, moved: false, zone: null };
  e.preventDefault();
}
$('strip').addEventListener('pointerdown', (e) => {
  const tab = e.target.closest('.tab');
  if (tab && !e.target.closest('.x, input') && e.button === 0) grab(e, tab.dataset.tab);
});
$('tiles').addEventListener('pointerdown', (e) => {
  const head = e.target.closest('.head');
  if (head && !e.target.closest('button') && e.button === 0) grab(e, head.dataset.head);
});
addEventListener('pointermove', (e) => {
  if (!drag || PAGES[drag.id] || (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8)) return;
  drag.moved = true;
  const ghost = $('ghost');
  drag.zone = null;
  if (e.clientY > $('stage').getBoundingClientRect().top) {
    ghost.hidden = false;
    ghost.textContent = label(findTab(drag.id));
    ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
    drag.zone = showDrop(e, drag.id);
    return;
  }
  hideDrop();
  const over = hit(e, '.tab');
  if (!over || over.dataset.tab === drag.id || PAGES[over.dataset.tab]) return;
  const me = findTab(drag.id), other = findTab(over.dataset.tab);
  if (!me.pin !== !other.pin) return;
  const a = groupOf(drag.id), b = groupOf(over.dataset.tab), pins = pinned(), r = over.getBoundingClientRect();
  const [list, from, to] = me.pin
    ? [pins, pins.indexOf(me), pins.indexOf(other)]
    : a === b
    ? [a.tabs, a.tabs.findIndex((t) => t.id === drag.id), a.tabs.findIndex((t) => t.id === over.dataset.tab)]
    : [state.groups, state.groups.indexOf(a), state.groups.indexOf(b)];
  const mid = r.left + r.width / 2;
  if (from < to ? e.clientX < mid : e.clientX > mid) return;
  list.splice(to, 0, ...list.splice(from, 1));
  if (me.pin) pins.forEach((t, i) => { t.pin = i + 1; });
  render(); save();
});
function endDrag(ok) {
  if (!drag) return;
  const { id, moved, zone } = drag;
  drag = null;
  hideDrop();
  if (!ok) return render();
  if (zone) dock(id, zone.leaf, zone.where);
  else if (state.active !== id) activate(id);
  else { render(); live.get(id)?.term.focus(); }
}
addEventListener('pointerup', () => endDrag(true));
addEventListener('pointercancel', () => endDrag(false));
$('strip').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip'), x = e.target.closest('.x');
  if (x) closeTab(x.closest('.tab').dataset.tab);
  if (chip) {
    const g = state.groups.find((v) => v.cwd === chip.dataset.group);
    g.collapsed = !g.collapsed;
    render(); save();
  }
});
$('strip').addEventListener('dblclick', (e) => { const tab = hit(e, '.tab'); if (tab && !hit(e, '.x')) rename(tab.dataset.tab); });
$('strip').addEventListener('auxclick', (e) => { const tab = e.target.closest('.tab'); if (tab && e.button === 1 && !findTab(tab.dataset.tab)?.pin) closeTab(tab.dataset.tab); });
$('strip').addEventListener('wheel', (e) => { $('strip').scrollLeft += e.deltaY; }, { passive: true });

/* ---------- Menu ---------- */
function menu(x, y, items) {
  const box = $('ctx');
  box.replaceChildren(...items.map((i) => {
    if (!i) return el('hr');
    const b = el('button', { onclick: () => { box.hidden = true; i[1](); } }, i[0]);
    if (i[2]) b.append(el('kbd', {}, i[2]));
    return b;
  }));
  box.hidden = false;
  box.style.left = Math.min(x, innerWidth - box.offsetWidth - 8) + 'px';
  box.style.top = Math.max(8, Math.min(y, innerHeight - box.offsetHeight - 8)) + 'px';
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctx')) $('ctx').hidden = true; }, true);
const tabItems = (id) => {
  const cwd = groupOf(id).cwd, v = layoutOf(id);
  return [
    ['Ganti nama', () => rename(id), 'F2'],
    [findTab(id).pin ? 'Lepas sematan' : 'Sematkan tab', () => togglePin(id)],
    ['Duplikat tab', () => duplicate(id)],
    ['Mulai ulang', () => restart(id)], null,
    ['Taruh di kiri', () => dockWhole(id, 'left')],
    ['Taruh di kanan', () => dockWhole(id, 'right')],
    ...(v ? [['Keluarkan dari layar terbagi', () => undock(id)],
      ['Simpan layar terbagi ini sebagai workspace', () => saveWorkspace(leaves(v.root).map((x) => x.tab).filter(Boolean))]] : []), null,
    ['PowerShell baru di folder ini', () => openTab(cwd, false)],
    ...agents().map((a) => [`${AGENTS[a].name} baru di folder ini`, () => openTab(cwd, a)]), null,
    ['Tutup tab', () => closeTab(id), 'Ctrl+Shift+W'],
    ['Tutup tab lain di grup ini', () => closeMany(groupOf(id).tabs.filter((t) => t.id !== id))],
  ];
};
addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input')) e.preventDefault();
  const tab = e.target.closest('.tab'), chip = e.target.closest('.chip'), mark = e.target.closest('[data-mark]');
  const space = state.workspaces.find((w) => w.id === e.target.closest('[data-workspace]')?.dataset.workspace);
  if (tab && !PAGES[tab.dataset.tab]) {
    menu(e.clientX, e.clientY, tabItems(tab.dataset.tab));
  } else if (chip) {
    const g = state.groups.find((v) => v.cwd === chip.dataset.group);
    menu(e.clientX, e.clientY, [
      ['PowerShell baru di sini', () => openTab(g.cwd, false)],
      ...agents().map((a) => [`${AGENTS[a].name} baru di sini`, () => openTab(g.cwd, a)]), null,
      ['Ganti warna', () => { g.color = COLORS[(COLORS.indexOf(g.color) + 1) % COLORS.length]; render(); save(); }],
      ['Simpan grup ini sebagai workspace', () => saveWorkspace(g.tabs.map((t) => t.id))],
      ['Tutup semua tab di grup', () => closeMany(g.tabs)],
    ]);
  } else if (space) {
    menu(e.clientX, e.clientY, workspaceItems(space));
  } else if (mark) {
    menu(e.clientX, e.clientY, [
      ['Buka PowerShell', () => openTab(mark.dataset.mark, false)],
      ...agents().map((a) => [`Buka ${AGENTS[a].name}`, () => openTab(mark.dataset.mark, a)]), null,
      ['Hapus bookmark', () => toggleStar(mark.dataset.mark)],
    ]);
  }
});
async function closeMany(tabs) { for (const t of tabs.filter((x) => !x.pin)) await closeTab(t.id); }
async function restart(id) {
  const t = findTab(id), l = live.get(id);
  if (!t) return;
  if (busy(l) && !(await ask('Tab ini masih bekerja. Mulai ulang sekarang?', 'Mulai ulang'))) return;
  if (state.active !== id) activate(id);
  const now = live.get(id);
  if (now === l) { now.term.reset(); start(t, now); }
}
$('menu').onclick = async () => {
  const r = $('menu').getBoundingClientRect();
  menu(r.right - 280, r.bottom + 4, menuItems(await invoke('autostart_get').catch(() => false)));
};
// Dipakai menu dan kotak perintah.
function menuItems(auto) {
  return [
    ...(updateReady ? [[`Mulai ulang untuk memasang ${updateReady}`, installUpdate], null] : []),
    ['Tab baru', () => activate('new'), 'Ctrl+T'],
    ['Cari aksi, tab, atau folder', openCommands, 'Ctrl+Shift+P'],
    ['History', () => activate('history'), 'Ctrl+Shift+H'],
    ['Buka lagi tab yang ditutup', () => reopenClosed(), 'Ctrl+Shift+T'],
    ['Cari di tab ini', openFind, 'Ctrl+Shift+F'],
    ['Cari di semua tab', openEverywhere, 'Ctrl+Shift+G'],
    ['Simpan semua tab sebagai workspace', () => saveWorkspace()], null,
    ['Tema dan warna', () => activate('theme')],
    ['Perbesar huruf', () => zoom(1), 'Ctrl +'],
    ['Perkecil huruf', () => zoom(-1), 'Ctrl -'], null,
    [(state.restore ? '✓ ' : '') + 'Lanjutkan sesi terakhir saat dibuka', () => {
      state.restore = !state.restore;
      saveNow();
      toast(state.restore ? 'Semua tab akan kembali saat PowerTabs dibuka' : 'PowerTabs akan mulai dari tab baru');
    }],
    [(auto ? '✓ ' : '') + 'Buka otomatis saat Windows nyala', () => invoke('autostart_set', { on: !auto })
      .then(() => toast(auto ? 'Buka otomatis dimatikan' : 'PowerTabs akan terbuka saat Windows nyala'), toast)], null,
    ...(agents().length > 1 ? agents().map((a) => [(a === mainAgent() ? '✓ ' : '') + `Ctrl+Enter membuka ${AGENTS[a].name}`, () => {
      state.agent = a;
      renderChrome(); renderNewTab(); save();
    }]).concat([null]) : []),
    [(state.notify ? '✓ ' : '') + 'Notifikasi Windows dari AI agent', () => {
      state.notify = !state.notify;
      save();
      toast(state.notify ? 'Kamu akan diberi tahu saat agent selesai atau butuh jawaban' : 'Notifikasi Windows dimatikan');
    }],
    [(state.awake ? '✓ ' : '') + 'Cegah komputer tidur saat agent bekerja', () => {
      state.awake = !state.awake;
      stayAwake(); save();
      toast(state.awake ? 'Komputer tidak akan tidur sendiri selama agent bekerja' : 'Komputer boleh tidur walaupun agent masih bekerja');
    }],
    [(state.autoUpdate ? '✓ ' : '') + 'Perbarui otomatis', () => {
      state.autoUpdate = !state.autoUpdate;
      save();
      toast(state.autoUpdate ? 'Pembaruan akan diunduh otomatis' : 'Pembaruan otomatis dimatikan');
    }],
    ['Cek pembaruan', () => checkUpdate(true), state.version], null,
    ['Dukung PowerTabs', openSupport],
  ];
}
function zoom(d) {
  state.fontSize = d ? Math.min(28, Math.max(8, state.fontSize + d)) : 14;
  applyFont();
  if (state.active === 'theme') openTheme();
}

/* ---------- Address bar, bookmark, halaman tab baru ---------- */
function folders() {
  const seen = new Set();
  return [...state.favorites, ...state.recents, ...agentDirs].filter((p) => !seen.has(key(p)) && seen.add(key(p)));
}
const starred = (p) => state.favorites.some((f) => key(f) === key(p));
function toggleStar(p) {
  state.favorites = starred(p) ? state.favorites.filter((f) => key(f) !== key(p)) : [...state.favorites, p];
  renderChrome(); renderNewTab(); save();
}
function renderChrome() {
  const t = current();
  if (document.activeElement !== $('address') || t) $('address').value = t ? t.now : '';
  $('star').hidden = !t;
  $('restart').disabled = !t;
  if (t) {
    const on = starred(t.now);
    $('star').classList.toggle('on', on);
    $('star').textContent = on ? '\uE735' : '\uE734';
  }
  $('bookmarks').hidden = !state.favorites.length;
  $('bookmarks').replaceChildren(...state.favorites.map((p) => el('button', {
    title: `${p}\nKlik: PowerShell. Ctrl+klik: ${AGENTS[mainAgent()].name}`, data: { mark: p }, onclick: (e) => openTab(p, e.ctrlKey),
  }, base(p))));
}
function folderRow(p) {
  return el('div', { className: 'row' }, el('b', {}, base(p)), el('span', { className: 'path', title: p }, p),
    el('button', { className: 'go', onclick: () => openTab(p, false) }, 'PowerShell'),
    ...agents().map((a) => el('button', { className: `go agent ${a}`, onclick: () => openTab(p, a) }, AGENTS[a].name)),
    el('button', { className: 'icon glyph', ariaLabel: 'Bookmark', title: 'Bookmark', onclick: () => toggleStar(p) }, starred(p) ? '\uE735' : '\uE734'));
}
function renderNewTab() {
  if ($('newtab').hidden) return;
  const rest = folders().filter((p) => !starred(p)).slice(0, 14);
  const parts = [el('img', { src: 'logo.svg', alt: '', width: 52 }), el('h1', {}, 'Mau kerja di folder mana?'), el('p', {}, `Pilih di bawah, atau ketik nama folder di address bar. Enter membuka PowerShell, Ctrl+Enter membuka ${AGENTS[mainAgent()].name}.`)];
  if (state.previous) {
    const n = state.previous.reduce((sum, g) => sum + g.tabs.length, 0);
    parts.push(el('button', { className: 'go', onclick: restorePrevious }, `Pulihkan sesi terakhir (${n} tab)`));
  }
  if (state.workspaces.length) parts.push(el('h2', {}, 'Workspace'), ...state.workspaces.map(workspaceRow));
  if (state.favorites.length) parts.push(el('h2', {}, 'Bookmark'), ...state.favorites.map(folderRow));
  if (rest.length) parts.push(el('h2', {}, 'Terakhir dipakai'), ...rest.map(folderRow));
  parts.push(el('button', { className: 'support-link', onclick: openSupport }, 'PowerTabs gratis. Dukung pengembangannya'));
  $('newtab').replaceChildren(...parts);
}

/* ---------- History: percakapan Claude dan Codex + tab PowerShell yang ditutup ---------- */
let historyItems = [];
async function openHistory() {
  const box = $('history');
  if (!box.firstChild) {
    const input = el('input', { placeholder: 'Cari judul atau folder', ariaLabel: 'Cari history', oninput: drawHistory });
    box.append(el('h1', {}, 'History'), el('p', {}, 'Klik percakapan Claude atau Codex untuk melanjutkannya, atau tab yang ditutup untuk membukanya lagi.'), input, el('div', { id: 'historyList' }));
  }
  box.querySelector('input').focus();
  const talks = await invoke('agent_history').catch((e) => (toast('History gagal dibaca: ' + e), []));
  const known = new Set(talks.map((c) => c.id));
  historyItems = [
    ...talks.map((c) => ({ ...c, open: () => resume(c) })),
    ...state.closed.filter((c) => !known.has(c.tab.chat)).map((c) => ({
      title: c.tab.name || agentName(c.tab), cwd: c.tab.now || c.cwd, at: c.at || 0,
      agent: c.tab.agent, open: () => reopenClosed(c),
    })),
  ].sort((a, b) => b.at - a.at);
  drawHistory();
}
async function resume(c) {
  const t = allTabs().find((x) => x.chat === c.id);
  if (t) return activate(t.id);
  if (!(await invoke('dir_exists', { path: c.cwd }))) return toast('Folder sudah tidak ada: ' + c.cwd);
  openTab(c.cwd, { agent: c.agent, chat: c.id });
}
function drawHistory() {
  const words = $('history').querySelector('input').value.toLowerCase().split(/\s+/).filter(Boolean);
  const day = (ms) => new Date(ms).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const today = day(Date.now()), yesterday = day(Date.now() - 864e5);
  const out = [];
  let last;
  for (const h of historyItems) {
    if (!words.every((w) => `${h.title} ${h.cwd}`.toLowerCase().includes(w))) continue;
    const d = day(h.at);
    if (d !== last) out.push(el('h2', {}, d === today ? 'Hari ini' : d === yesterday ? 'Kemarin' : d));
    last = d;
    out.push(el('button', { className: 'row', title: `${h.title}\n${h.cwd}`, onclick: h.open },
      el('time', {}, new Date(h.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })),
      kindEl(h.agent),
      el('b', {}, h.title), el('span', { className: 'path' }, base(h.cwd))));
  }
  $('historyList').replaceChildren(...(out.length ? out : [el('p', {}, words.length ? 'Tidak ada yang cocok.' : 'Belum ada history.')]));
}

let picks = [], sel = 0, query = 0;
async function suggest() {
  const mine = ++query, q = $('address').value.trim();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const match = (s) => words.every((w) => s.toLowerCase().includes(w));
  const out = [];
  if (/^([a-z]:|\\\\)/i.test(q)) {
    const [ok, dirs] = await Promise.all([invoke('dir_exists', { path: q }), invoke('list_dirs', { prefix: q })]);
    if (mine !== query) return;
    if (ok) out.push({ path: q });
    out.push(...dirs.filter((d) => key(d) !== key(q)).map((path) => ({ path })));
  } else {
    if (q) out.push(...allTabs().filter((t) => match(`${label(t)} ${t.now}`)).slice(0, 6).map((tab) => ({ tab })));
    const found = folders().filter(match);
    // Cocok di nama folder lebih relevan daripada cocok di induknya.
    found.sort((a, b) => match(base(b)) - match(base(a)));
    const list = found.slice(0, 10).map((path) => ({ path }));
    if (!current()) out.unshift(...list); else out.push(...list);
  }
  picks = out; sel = 0;
  drawPicks();
}
function drawPicks() {
  const box = $('suggest');
  box.hidden = !picks.length && !$('address').value.trim();
  box.replaceChildren(...picks.map((p, i) => {
    const r = el('div', { className: 'row' + (i === sel ? ' sel' : '') }, ...(p.tab
      ? [el('b', {}, label(p.tab)), el('span', { className: 'path' }, p.tab.now), el('span', { className: 'path', style: 'flex:none' }, 'Pindah ke tab')]
      : [el('b', {}, base(p.path)), el('span', { className: 'path' }, p.path)]));
    r.onpointerdown = (e) => { e.preventDefault(); if (e.button === 0) pick(p, e.ctrlKey); };
    return r;
  }), el('div', { className: 'hint' }, picks.length ? `Enter: PowerShell · Ctrl+Enter: ${AGENTS[mainAgent()].name} · Tab: lengkapi path` : 'Folder tidak ditemukan. Ketik path lengkap, misalnya D:\\Project'));
  box.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
function hidePicks() { query++; picks = []; $('suggest').hidden = true; }
function pick(p, agent) {
  hidePicks();
  $('address').blur();
  if (p.tab) activate(p.tab.id); else openTab(p.path, agent);
}
$('address').onfocus = () => $('address').select();
$('address').oninput = suggest;
$('address').onblur = () => { hidePicks(); renderChrome(); };
$('address').onkeydown = (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!picks.length) return suggest();
    sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + picks.length) % picks.length;
    drawPicks();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (picks[sel]) pick(picks[sel], e.ctrlKey);
    else if ($('address').value.trim()) suggest();
  } else if (e.key === 'Tab' && !e.ctrlKey && picks[sel]?.path) {
    e.preventDefault();
    $('address').value = picks[sel].path.replace(/\\?$/, '\\');
    suggest();
  } else if (e.key === 'Escape') {
    $('address').blur();
    live.get(state.active)?.term.focus();
  }
};
$('star').onclick = () => { const t = current(); if (t) toggleStar(t.now); };
$('browse').onclick = async () => {
  const dir = await invoke('plugin:dialog|open', { options: { directory: true, title: 'Pilih folder' } }).catch(toast);
  if (dir) openTab(dir, false);
};
$('new').onclick = () => activate('new');
$('restart').onclick = () => restart(state.active);
$('waiting').onclick = nextWaiting;

/* ---------- Cari di terminal ---------- */
const findInput = $('find').querySelector('input');
function openFind() { if (current()) { $('find').hidden = false; findInput.focus(); findInput.select(); } }
function closeFind(refocus = true) {
  if ($('find').hidden) return;
  $('find').hidden = true;
  const l = live.get(state.active);
  l?.search.clearDecorations();
  if (refocus) l?.term.focus();
}
findInput.oninput = () => live.get(state.active)?.search.findPrevious(findInput.value, { incremental: true });
findInput.onkeydown = (e) => {
  if (e.key === 'Enter') live.get(state.active)?.search[e.shiftKey ? 'findNext' : 'findPrevious'](findInput.value);
  if (e.key === 'Escape') closeFind();
};
$('find').querySelector('.icon').onclick = () => closeFind();

/* ---------- Shortcut ---------- */
// Jangan biarkan webview memuat ulang halaman: itu mematikan semua terminal.
const webviewKey = (e) => e.key === 'F5' || (e.ctrlKey && !e.altKey && ['KeyR', 'KeyP', 'KeyF', 'KeyG', 'KeyS', 'KeyU', 'KeyJ'].includes(e.code));
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) { if (webviewKey(e)) e.preventDefault(); return; }
  const c = e.ctrlKey && !e.altKey, s = e.shiftKey;
  let run;
  if (drag && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return endDrag(false); }
  const arrow = e.ctrlKey && e.altKey && { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (arrow && view()) { e.preventDefault(); e.stopImmediatePropagation(); return focusSide(...arrow); }
  if (c && e.key === 'Tab') run = () => step(s ? -1 : 1);
  else if (c && !s && e.code === 'KeyT') run = () => activate('new');
  else if (c && s) run = {
    KeyT: () => reopenClosed(), KeyH: () => activate('history'), KeyW: () => askClose(state.active), KeyF: openFind, KeyJ: nextWaiting,
    KeyP: openCommands, KeyG: openEverywhere,
    KeyA: () => $('address').focus(), Equal: () => zoom(1), Minus: () => zoom(-1),
  }[e.code];
  else if (c && /^Digit[1-9]$/.test(e.code)) {
    const n = +e.code[5], t = n === 9 ? allTabs().at(-1) : allTabs()[n - 1];
    run = () => t && activate(t.id);
  } else if (c && (e.code === 'Equal' || e.code === 'NumpadAdd')) run = () => zoom(1);
  else if (c && (e.code === 'Minus' || e.code === 'NumpadSubtract')) run = () => zoom(-1);
  else if (c && e.code === 'Digit0') run = () => zoom(0);
  else if (e.key === 'F2' && !c && !s) run = () => rename(state.active);
  else if (e.key === 'Escape' && !$('ctx').hidden) run = () => { $('ctx').hidden = true; };
  if (run) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat || e.key === 'Tab') run(); return; }
  if (!e.target.closest?.('.xterm') && webviewKey(e)) e.preventDefault();
}, true);

/* ---------- Jendela ---------- */
$('min').onclick = () => win.minimize();
$('max').onclick = () => win.toggleMaximize();
$('close').onclick = () => win.close();
win.onCloseRequested(async (e) => {
  e.preventDefault();
  const tabs = busyTabs();
  if (tabs.length && !(await ask(`${tabs.length} tab masih bekerja. Tutup PowerTabs? Semua tab akan kembali saat dibuka lagi.`, 'Tutup', tabs))) return;
  saveNow();
  quitting = true;
  await saving;
  await installOnClose();
  win.destroy();
});

// Dimulai setelah tab aktif siap, supaya animasinya tidak tersendat oleh proses loading.
function playSplash() {
  const s = $('splash');
  const skip = () => s.classList.add('skip');
  s.onanimationend = (e) => {
    if (e.target !== s) return;
    s.remove();
    removeEventListener('keydown', skip, true);
  };
  s.onpointerdown = skip;
  addEventListener('keydown', skip, true);
  requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('go')));
  setTimeout(() => s.remove(), 4000); // jaring pengaman kalau animasi tidak jalan
}

(async () => {
  try { state = { ...state, ...(await invoke('load_state') || {}) }; } catch (e) { toast('Sesi lama gagal dibaca: ' + e); }
  migrate(state);
  installed = await invoke('agents_installed').catch(() => []);
  const resume = state.restore || state.resumeOnce;
  delete state.resumeOnce;
  if (!resume && state.groups.length) {
    state.previous = state.groups;
    state.groups = [];
  }
  checkLayouts();
  if (!PAGES[state.active] && !findTab(state.active)) state.active = 'new';
  applyTheme();
  await document.fonts.ready;
  activate(state.active);
  playSplash();
  startUpdates();
  agentDirs = await invoke('agent_folders').catch(() => []);
  renderNewTab();
})();
