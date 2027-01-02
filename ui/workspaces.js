'use strict';
/* Workspace: satu set tab beserta tata letaknya, { id, name, active, groups: [{ cwd, name, color, tabs }], layouts }.
   Tab di workspace memakai ID tab aslinya, jadi yang masih terbuka tidak dibuka dua kali. */
const workspaceTabs = (w) => w.groups.flatMap((g) => g.tabs);
const isOpen = (w) => workspaceTabs(w).every((t) => findTab(t.id));
const workspaceText = (w) => `${workspaceTabs(w).length} tab · ${w.groups.map((g) => g.name || base(g.cwd)).join(', ')}`;

function snapshot(ids) {
  const has = (t) => ids.includes(t.id);
  const layouts = structuredClone(state.layouts);
  for (const l of layouts) for (const x of leaves(l.root)) if (x.tab && !ids.includes(x.tab)) l.root = dropLeaf(l.root, x);
  return {
    active: ids.includes(state.active) ? state.active : ids[0],
    groups: structuredClone(state.groups.filter((g) => g.tabs.some(has)).map((g) => ({ cwd: g.cwd, name: g.name, color: g.color, tabs: g.tabs.filter(has) }))),
    layouts: layouts.filter((l) => l.root?.dir && leaves(l.root).some((x) => x.tab)),
  };
}
// Dipanggil tiap sesi disimpan: percakapan agent bisa berganti (/clear), workspace harus melanjutkan yang terakhir.
function followChats() {
  for (const w of state.workspaces) for (const s of workspaceTabs(w)) {
    const t = s.agent && findTab(s.id);
    if (t && t.agent === s.agent && t.chat) Object.assign(s, { chat: t.chat, now: t.now });
  }
}

const nameMode = (placeholder, verb, done, own) => ({
  placeholder,
  find(q) {
    const same = state.workspaces.find((w) => w.name.toLowerCase() === q.toLowerCase() && w !== own);
    if (!q) return { items: [], hint: 'Ketik namanya, misalnya Toko Online' };
    if (same && own) return { items: [], hint: `Nama "${same.name}" sudah dipakai` };
    return { items: [{ title: same ? `Timpa workspace "${same.name}"` : `${verb} "${q}"`, run: () => done(q.slice(0, 60), same) }], hint: 'Enter: simpan · Esc: batal' };
  },
});
function saveWorkspace(ids = allTabs().map((t) => t.id)) {
  if (!ids.length) return toast('Buka tab terminal dulu');
  openPalette(nameMode(`Nama workspace untuk ${ids.length} tab ini`, 'Simpan sebagai', (name, same) => {
    ids = ids.filter(findTab);
    if (!ids.length) return;
    if (same) Object.assign(same, snapshot(ids));
    else state.workspaces.push({ id: crypto.randomUUID(), name, ...snapshot(ids) });
    renderNewTab(); save();
    toast(`Workspace "${same?.name || name}" disimpan. Buka dari halaman tab baru atau Ctrl+Shift+P.`);
  }));
}

async function openWorkspace(w) {
  if (isOpen(w)) return activate(w.active);
  const ok = await Promise.all(w.groups.map((g) => invoke('dir_exists', { path: g.cwd })));
  const lost = w.groups.filter((g, i) => !ok[i]);
  if (lost.length) toast('Folder sudah tidak ada: ' + lost.map((g) => g.cwd).join(', '));
  for (const g of w.groups) {
    if (lost.includes(g)) continue;
    const fresh = !state.groups.some((x) => key(x.cwd) === key(g.cwd));
    for (const s of g.tabs) {
      if (findTab(s.id)) continue;
      const taken = s.chat && allTabs().some((t) => t.chat === s.chat); // satu percakapan tidak bisa dipakai dua tab
      const t = createTab(g.cwd, s.agent || false);
      Object.assign(t, { id: s.id, name: s.name, now: s.now }, s.chat && !taken ? { chat: s.chat } : {});
      if (s.pin) t.pin = (pinned().filter((x) => x !== t).at(-1)?.pin || 0) + 1;
      state.closed = state.closed.filter((c) => c.tab.id !== s.id);
    }
    if (fresh) {
      const mine = groupOf(g.tabs[0].id);
      if (!state.groups.some((x) => x !== mine && x.color === g.color)) mine.color = g.color;
      mine.name = g.name;
    }
  }
  const mine = workspaceTabs(w).filter((t) => findTab(t.id));
  if (!mine.length) return;
  for (const l of structuredClone(w.layouts)) {
    for (const x of leaves(l.root)) {
      if (x.tab && !findTab(x.tab)) x.tab = null;
      if (x.tab) detach(x.tab);
    }
    state.layouts.push(l);
  }
  pruneLayouts();
  pages.delete('new');
  activate(findTab(w.active) ? w.active : mine[0].id);
}

const workspaceItems = (w) => [
  [isOpen(w) ? 'Pindah ke workspace ini' : 'Buka', () => openWorkspace(w)],
  ['Ganti nama', () => openPalette(nameMode('Nama baru workspace', 'Ganti nama menjadi', (name) => { w.name = name; renderNewTab(); save(); }, w), w.name)],
  ...(workspaceTabs(w).some((t) => findTab(t.id)) ? [['Tutup semua tabnya', async () => { for (const t of workspaceTabs(w)) if (findTab(t.id)) await closeTab(t.id); }]] : []), null,
  ['Hapus workspace', async () => {
    if (!(await ask(`Hapus workspace "${w.name}"? Tab dan percakapannya tidak ikut terhapus.`, 'Hapus'))) return;
    state.workspaces = state.workspaces.filter((x) => x !== w);
    renderNewTab(); save();
  }],
];
const workspaceRow = (w) => el('div', { className: 'row', data: { workspace: w.id } }, el('b', {}, w.name),
  el('span', { className: 'path', title: w.groups.map((g) => g.cwd).join('\n') }, workspaceText(w)),
  el('button', { className: 'go', onclick: () => openWorkspace(w) }, isOpen(w) ? 'Pindah ke sana' : 'Buka semua tab'),
  el('button', { className: 'icon glyph', ariaLabel: `Pilihan workspace ${w.name}`, title: 'Pilihan lain', onclick: (e) => { const r = e.currentTarget.getBoundingClientRect(); menu(r.right - 220, r.bottom + 4, workspaceItems(w)); } }, '\uE712'));
