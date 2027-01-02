'use strict';
/* Kotak perintah (Ctrl+Shift+P), cari di semua tab (Ctrl+Shift+G), dan isian nama.
   Satu kotak untuk beberapa mode: { placeholder, find(teks) -> { items, hint }, delay }.
   Item: { title, detail, side, agent, head, mark, run(ctrl) }. */
const box = $('palette'), boxInput = box.querySelector('input'), boxList = $('paletteList'), boxHint = box.querySelector('.hint');
const palette = { mode: null, items: [], sel: 0, run: 0, timer: 0 };

function openPalette(mode = COMMANDS, text = '') {
  $('ctx').hidden = true;
  palette.mode = mode;
  boxInput.placeholder = mode.placeholder;
  boxInput.setAttribute('aria-label', mode.placeholder);
  boxInput.value = text;
  showItems([], '');
  if (!box.open) box.showModal();
  boxInput.focus(); boxInput.select();
  mode.open?.();
  fillPalette();
}
async function fillPalette() {
  const mine = ++palette.run;
  clearTimeout(palette.timer);
  if (palette.mode.delay) await new Promise((done) => { palette.timer = setTimeout(done, palette.mode.delay); });
  if (mine !== palette.run) return;
  const found = await palette.mode.find(boxInput.value.trim(), () => mine !== palette.run);
  if (mine === palette.run && found) showItems(found.items, found.hint);
}
function showItems(items, hint) {
  Object.assign(palette, { items, sel: 0 });
  let head;
  boxList.replaceChildren(...items.flatMap((p, i) => {
    const title = p.mark ? [p.title.slice(0, p.mark[0]), el('mark', {}, p.title.slice(...p.mark)), p.title.slice(p.mark[1])] : [p.title];
    const row = el('div', { className: 'row' }, ...('agent' in p ? [kindEl(p.agent)] : []), el('b', {}, ...title),
      ...(p.detail ? [el('span', { className: 'path' }, p.detail)] : []), ...(p.side ? [el('span', { className: 'side' }, p.side)] : []));
    row.setAttribute('role', 'option');
    row.id = 'pal' + i;
    row.onpointerdown = (e) => { e.preventDefault(); if (e.button === 0) choose(p, e.ctrlKey); };
    const out = p.head && p.head !== head ? [el('h2', {}, p.head), row] : [row];
    head = p.head;
    return out;
  }));
  boxHint.textContent = hint;
  mark();
}
function mark() {
  boxList.querySelector('.sel')?.classList.remove('sel');
  const row = $('pal' + palette.sel);
  row?.classList.add('sel');
  row?.scrollIntoView({ block: 'nearest' });
  boxInput.setAttribute('aria-activedescendant', row ? row.id : '');
}
// Tutup dulu: aksinya mungkin memindahkan fokus atau membuka kotak lain.
function choose(p, ctrl) {
  if (!p) return;
  box.close();
  p.run(ctrl);
}
boxInput.oninput = fillPalette;
box.onclose = () => { if (!box.open) { palette.run++; showItems([], ''); } };
box.onpointerdown = (e) => { if (e.target === box) box.close(); }; // klik di luar kotak
box.onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[e.key], n = palette.items.length;
  if (step) {
    e.preventDefault();
    const next = palette.sel + step;
    palette.sel = Math.abs(step) === 1 ? (next + n) % (n || 1) : Math.max(0, Math.min(n - 1, next));
    mark();
  } else if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) choose(palette.items[palette.sel], e.ctrlKey); }
  else if (e.key === 'Tab') e.preventDefault();
  else if (e.ctrlKey && e.shiftKey && (e.code === 'KeyP' || e.code === 'KeyG')) {
    const mode = e.code === 'KeyP' ? COMMANDS : EVERYWHERE;
    if (palette.mode === mode) box.close(); else openPalette(mode);
  }
};

/* ---------- Semua aksi, tab, workspace, folder, dan tema ---------- */
let autostart = false;
const COMMANDS = {
  placeholder: 'Cari aksi, tab, workspace, folder, atau tema',
  open() { invoke('autostart_get').then((on) => { if (on !== autostart) { autostart = on; if (palette.mode === COMMANDS && box.open) fillPalette(); } }, () => {}); },
  find(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), t = current();
    const action = (side) => ([title, run, kbd]) => ({ title, run: () => run(), side: kbd || side });
    const all = [
      ...allTabs().filter((x) => x !== t).map((x) => ({ title: label(x), detail: x.now, agent: x.agent, side: 'Pindah ke tab', run: () => activate(x.id) })),
      ...state.workspaces.map((w) => ({ title: w.name, detail: workspaceText(w), side: 'Buka workspace', run: () => openWorkspace(w) })),
      ...(t ? tabItems(t.id).filter(Boolean).map(action('Tab ini')) : []),
      ...menuItems(autostart).filter((i) => i && i[1] !== openCommands).map(action('Aksi')),
      ...TEMPLATES.map(([name, make]) => ({ title: `Tata letak: ${name}`, side: 'Layar terbagi', run: () => applyTemplate(make) })),
      ...[...PRESETS, ...state.themes].map((x) => ({ title: `Tema: ${x.name}`, side: x.id === theme().id ? 'Dipakai' : 'Tema', run: () => useTheme(x.id) })),
      ...folders().map((p) => ({ title: base(p), detail: p, side: 'Folder', run: (ctrl) => openTab(p, ctrl) })),
    ];
    // Cocok di awal judul, lalu awal kata, lalu di mana pun di judul, baru di path-nya.
    const rank = (p) => {
      const s = p.title.replace('✓ ', '').toLowerCase();
      return !words.length || s.startsWith(words.join(' ')) ? 0 : words.every((w) => ` ${s}`.includes(` ${w}`)) ? 1 : words.every((w) => s.includes(w)) ? 2 : 3;
    };
    const items = all.filter((p) => words.every((w) => `${p.title} ${p.detail || ''}`.toLowerCase().includes(w)))
      .map((p) => [rank(p), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 80);
    return { items, hint: items.length ? `Enter: pilih · Ctrl+Enter pada folder: ${AGENTS[mainAgent()].name}` : 'Tidak ada yang cocok.' };
  },
};
function openCommands() { openPalette(COMMANDS); }

/* ---------- Cari di semua tab ---------- */
// Baris yang terlipat karena lebar layar digabung lagi, supaya kata yang terpotong tetap ketemu.
function bufferLines(term) {
  const b = term.buffer.active, out = [];
  for (let i = 0; i < b.length; i++) {
    const line = b.getLine(i), text = line.translateToString(false);
    if (line.isWrapped && out.length) out.at(-1).text += text; else out.push({ row: i, text });
  }
  return out;
}
// Posisi huruf ke-n di layar: satu huruf bisa selebar dua kolom, atau terdiri dari beberapa kode.
function cellAt(term, row, n) {
  const b = term.buffer.active;
  for (;; row++) {
    const line = b.getLine(row);
    for (let x = 0; x < line.length; x++) {
      const c = line.getCell(x);
      if (!c.getWidth()) continue;
      const size = c.getChars().length || 1;
      if (n < size) return row * term.cols + x;
      n -= size;
    }
    if (!b.getLine(row + 1)?.isWrapped) return row * term.cols + term.cols;
  }
}
const EVERYWHERE = {
  placeholder: 'Cari teks di semua tab yang terbuka', delay: 120,
  async find(q, stale) {
    const asleep = allTabs().filter((t) => !live.has(t.id)).length;
    const note = asleep ? ` · ${asleep} tab belum dibuka, jadi belum ada isinya` : '';
    if (q.length < 2) return { items: [], hint: 'Ketik minimal 2 huruf' + note };
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu'), items = [];
    let total = 0, tabs = 0;
    for (const t of allTabs()) {
      const l = live.get(t.id);
      if (!l) continue;
      const hits = [];
      bufferLines(l.term).forEach(({ text }, n) => { const m = [...text.matchAll(re)].at(-1); if (m) hits.push({ n, text, at: m.index, size: m[0].length }); });
      if (hits.length) {
        tabs++; total += hits.length;
        // Terbaru dulu, dan satu tab yang ramai tidak boleh menenggelamkan yang lain.
        for (const h of hits.reverse().slice(0, 30)) {
          const from = h.at > 60 ? h.at - 40 : h.text.search(/\S/), lead = from && h.at > 60 ? '…' : '', start = lead.length + h.at - from;
          items.push({ title: lead + h.text.slice(from, from + 240).trimEnd(), mark: [start, start + h.size], head: `${label(t)} · ${t.now} · ${hits.length} baris`, run: () => jumpTo(t.id, h) });
        }
      }
      await new Promise((done) => { setTimeout(done); }); // layar tetap lancar di antara tab
      if (stale()) return null;
    }
    return { items, hint: (total ? `${total} baris di ${tabs} tab` + (items.length < total ? ', ditampilkan 30 terbaru per tab' : '') : 'Tidak ditemukan') + note };
  },
};
function jumpTo(id, hit) {
  if (!findTab(id) || !live.has(id)) return;
  activate(id);
  // Sejak dicari, output bisa bertambah dan ukuran terminal bisa berubah: cari lagi barisnya.
  const { term } = live.get(id), lines = bufferLines(term);
  let best = null;
  const same = hit.text.trimEnd();
  lines.forEach((x, n) => { if (x.text.trimEnd() === same && (best === null || Math.abs(n - hit.n) < Math.abs(best - hit.n))) best = n; });
  if (best === null) return toast('Baris itu sudah tidak ada di layar');
  const { row } = lines[best], from = cellAt(term, row, hit.at), to = cellAt(term, row, hit.at + hit.size);
  term.select(from % term.cols, Math.floor(from / term.cols), to - from);
  term.scrollToLine(Math.max(0, Math.floor(from / term.cols) - Math.floor(term.rows / 2)));
}
function openEverywhere() { openPalette(EVERYWHERE, $('find').hidden ? '' : findInput.value); closeFind(false); }
$('findAll').onclick = openEverywhere;
