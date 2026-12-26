'use strict';
/* Layar terbagi. Satu layout = pohon: cabang { dir, ratio, a, b } dan daun { tab } (tab null = kosong).
   Satu tab paling banyak ada di satu layout; tab di luar layout tampil penuh. */
const EMPTY = () => ({ tab: null });
const split = (dir, a, b, ratio = 0.5) => ({ dir, ratio, a, b });
const leaves = (n) => (n.dir ? [...leaves(n.a), ...leaves(n.b)] : [n]);
const replaceNode = (n, old, next) => {
  if (n === old) return next;
  if (n.dir) { n.a = replaceNode(n.a, old, next); n.b = replaceNode(n.b, old, next); }
  return n;
};
const dropLeaf = (n, leaf) => {
  if (n === leaf) return null;
  if (!n.dir) return n;
  const a = dropLeaf(n.a, leaf), b = dropLeaf(n.b, leaf);
  return a && b ? Object.assign(n, { a, b }) : a || b;
};
const layoutOf = (id) => state.layouts.find((l) => leaves(l.root).some((x) => x.tab === id));
const leafOf = (id) => leaves(layoutOf(id).root).find((x) => x.tab === id);
const axis = (n) => (n.dir === 'row' ? 'lr' : 'tb');
const view = () => layoutOf(state.active);
const shownTabs = () => { const v = view(); return v ? leaves(v.root).map((x) => x.tab).filter(Boolean) : findTab(state.active) ? [state.active] : []; };
const isShown = (id) => shownTabs().includes(id);

function pruneLayouts() {
  state.layouts = state.layouts.filter((l) => l.root?.dir && leaves(l.root).some((x) => x.tab));
}
function detach(id) {
  const l = layoutOf(id);
  if (l) l.root = dropLeaf(l.root, leafOf(id));
  pruneLayouts();
}
// Buang isi yang tabnya sudah tidak ada (dipakai saat sesi dibaca).
function checkLayouts() {
  const seen = new Set();
  for (const l of state.layouts) for (const x of leaves(l.root)) {
    if (x.tab && (!findTab(x.tab) || seen.has(x.tab))) x.tab = null;
    seen.add(x.tab);
  }
  pruneLayouts();
}

/* ---------- Menaruh tab ---------- */
function dock(id, leaf, where) {
  let l = view();
  if (!l) {
    if (where === 'center' || !leaf) return activate(id);
    if (leaf.tab === id) leaf = EMPTY(); // tab yang sedang tampil: sisanya jadi bagian kosong
    l = { root: leaf };
    const old = layoutOf(id);
    if (old) detach(id);
    state.layouts.push(l);
  } else if (leaf.tab === id) return;
  else if (layoutOf(id) === l) {
    const mine = leafOf(id);
    if (where === 'center') { mine.tab = leaf.tab; leaf.tab = id; return activate(id); }
    l.root = dropLeaf(l.root, mine);
  } else detach(id);
  if (where === 'center') { leaf.tab = id; return activate(id); }
  const me = { tab: id };
  const node = {
    left: () => split('row', me, leaf), right: () => split('row', leaf, me),
    top: () => split('col', me, leaf), bottom: () => split('col', leaf, me),
    tl: () => split('row', split('col', me, EMPTY()), leaf), bl: () => split('row', split('col', EMPTY(), me), leaf),
    tr: () => split('row', leaf, split('col', me, EMPTY())), br: () => split('row', leaf, split('col', EMPTY(), me)),
  }[where]();
  l.root = replaceNode(l.root, leaf, node);
  pruneLayouts();
  activate(id);
}
function dockWhole(id, where) { // dari menu: terhadap seluruh layar, bukan satu bagian
  const v = view();
  if (!v || layoutOf(id) === v) return dock(id, v ? leaves(v.root).find((x) => x.tab !== id) : { tab: findTab(state.active) ? state.active : id }, where);
  detach(id);
  const me = { tab: id };
  v.root = where === 'left' ? split('row', me, v.root) : split('row', v.root, me);
  activate(id);
}
function undock(id) { detach(id); activate(id); }

const TEMPLATES = [
  ['Satu layar', () => EMPTY()],
  ['Kiri dan kanan', () => split('row', EMPTY(), EMPTY())],
  ['Atas dan bawah', () => split('col', EMPTY(), EMPTY())],
  ['Satu besar, dua kecil', () => split('row', EMPTY(), split('col', EMPTY(), EMPTY()), 0.6)],
  ['Empat kotak', () => split('row', split('col', EMPTY(), EMPTY()), split('col', EMPTY(), EMPTY()))],
  ['Tiga kolom', () => split('row', EMPTY(), split('row', EMPTY(), EMPTY()), 1 / 3)],
];
function applyTemplate(make) {
  if (!current()) return toast('Buka tab terminal dulu');
  const root = make(), slots = leaves(root), tabs = shownTabs(), v = view();
  if (tabs.length > slots.length) { // tab aktif jangan sampai tersingkir
    tabs.splice(tabs.indexOf(state.active), 1);
    tabs.unshift(state.active);
  }
  slots.forEach((s, i) => { s.tab = tabs[i] || null; });
  state.layouts = state.layouts.filter((l) => l !== v);
  state.layouts.push({ root });
  pruneLayouts();
  activate(state.active);
}

/* ---------- Posisi di layar (pecahan 0..1 dari #stage) ---------- */
function rects(root) {
  const out = [], bars = [];
  (function walk(n, x, y, w, h) {
    if (!n.dir) return out.push({ leaf: n, x, y, w, h });
    const r = n.ratio;
    if (n.dir === 'row') { walk(n.a, x, y, w * r, h); walk(n.b, x + w * r, y, w * (1 - r), h); bars.push({ node: n, x: x + w * r, y, w: 0, h, from: x, size: w }); }
    else { walk(n.a, x, y, w, h * r); walk(n.b, x, y + h * r, w, h * (1 - r)); bars.push({ node: n, x, y: y + h * r, w, h: 0, from: y, size: h }); }
  })(root, 0, 0, 1, 1);
  return { out, bars };
}
const HEAD = 27;
const pct = (v) => `${v * 100}%`;
const inset = (r, t, rt, b, l) => `calc(${pct(r.y)} + ${t}px) calc(${pct(1 - r.x - r.w)} + ${rt}px) calc(${pct(1 - r.y - r.h)} + ${b}px) calc(${pct(r.x)} + ${l}px)`;

function layoutStage() {
  const v = view(), tiles = $('tiles'), pos = v && rects(v.root);
  for (const [id, l] of live) {
    const r = pos?.out.find((o) => o.leaf.tab === id);
    l.pane.hidden = !isShown(id);
    l.pane.style.inset = r ? inset(r, HEAD + 5, 5, 4, 10) : '';
  }
  tiles.replaceChildren();
  if (!pos) return;
  for (const r of pos.out) {
    const box = el('div', { className: r.leaf.tab ? 'head' : 'slot' });
    if (r.leaf.tab) {
      box.dataset.head = r.leaf.tab;
      box.style.cssText = `left:${pct(r.x)};top:${pct(r.y)};width:${pct(r.w)};height:${HEAD}px`;
      box.append(el('span', { className: 'kind' }), el('span', { className: 'label' }),
        el('button', { className: 'glyph', title: 'Tampilkan sendiri (keluar dari layar terbagi)', ariaLabel: 'Keluarkan dari layar terbagi', onclick: () => undock(r.leaf.tab) }, '\uE740'),
        el('button', { className: 'glyph', title: 'Tutup tab', ariaLabel: 'Tutup tab', onclick: () => closeTab(r.leaf.tab) }, '\uE8BB'));
    } else {
      box.style.inset = inset(r, 4, 4, 4, 4);
      fillSlot(box, r.leaf, v);
    }
    tiles.append(box);
  }
  for (const b of pos.bars) {
    const bar = el('div', { className: 'divider ' + axis(b.node), title: 'Geser untuk mengubah ukuran, klik dua kali untuk sama besar' });
    bar.style.cssText = b.node.dir === 'row' ? `left:${pct(b.x)};top:${pct(b.y)};height:${pct(b.h)}` : `left:${pct(b.x)};top:${pct(b.y)};width:${pct(b.w)}`;
    bar.onpointerdown = (e) => { e.preventDefault(); resizing = { ...b, el: bar }; $('dock').hidden = false; };
    bar.ondblclick = () => { b.node.ratio = 0.5; layoutStage(); fitSoon(); save(); };
    tiles.append(bar);
  }
  labelTiles();
}
// Dipanggil tiap status berubah: hanya mengganti teks, supaya klik tidak terputus.
function labelTiles() {
  for (const h of $('tiles').querySelectorAll('.head')) {
    const t = findTab(h.dataset.head), l = live.get(h.dataset.head);
    if (!t) continue;
    h.style.setProperty('--g', groupOf(t.id).color);
    h.classList.toggle('active', t.id === state.active);
    h.classList.toggle('working', !!l?.working);
    h.classList.toggle('asking', asking(t));
    h.title = statusText(t);
    h.children[0].className = 'kind' + (t.claudeId ? ' claude' : '');
    h.children[0].textContent = t.claudeId ? '✳' : '>_';
    h.children[1].textContent = `${label(t)} · ${base(t.now)}`;
  }
}
function fillSlot(box, leaf, v) {
  const put = (id) => { detach(id); if (!state.layouts.includes(v)) state.layouts.push(v); leaf.tab = id; activate(id); };
  const cwd = current().now, others = allTabs().filter((t) => layoutOf(t.id) !== v);
  box.append(el('div', { className: 'slotTop' }, el('b', {}, 'Pilih tab untuk bagian ini'),
    el('button', { className: 'icon glyph', title: 'Hapus bagian ini', ariaLabel: 'Hapus bagian ini', onclick: () => { v.root = dropLeaf(v.root, leaf); pruneLayouts(); activate(state.active); } }, '\uE711')));
  for (const t of others) {
    const b = el('button', { className: 'row', onclick: () => put(t.id) },
      el('span', { className: 'kind' + (t.claudeId ? ' claude' : '') }, t.claudeId ? '✳' : '>_'), el('b', {}, label(t)), el('span', { className: 'path' }, base(t.now)));
    box.append(b);
  }
  box.append(el('div', { className: 'bar' },
    el('button', { className: 'go', onclick: () => put(createTab(cwd, false).id) }, 'PowerShell baru'),
    el('button', { className: 'go claude', onclick: () => put(createTab(cwd, true).id) }, 'Claude baru'),
    el('span', { className: 'path' }, `di ${base(cwd)}`)));
}

/* ---------- Geser pembatas ---------- */
let resizing = null;
addEventListener('pointermove', (e) => {
  if (!resizing) return;
  const s = $('stage').getBoundingClientRect(), { node, from, size } = resizing;
  const at = node.dir === 'row' ? (e.clientX - s.left) / s.width : (e.clientY - s.top) / s.height;
  node.ratio = Math.min(0.85, Math.max(0.15, (at - from) / size));
  if (Math.abs(node.ratio - 0.5) < 0.015) node.ratio = 0.5; // menempel di tengah
  layoutStage(); fitSoon();
});
addEventListener('pointerup', () => { if (resizing) { resizing = null; $('dock').hidden = true; save(); } });

/* ---------- Seret tab ke layar ---------- */
function dropZone(e) {
  const s = $('stage').getBoundingClientRect(), px = (e.clientX - s.left) / s.width, py = (e.clientY - s.top) / s.height;
  if (px < 0 || py < 0 || px > 1 || py > 1) return null;
  const v = view();
  const full = { x: 0, y: 0, w: 1, h: 1 };
  if (!current()) return { leaf: null, where: 'center', r: full };
  const p = v ? rects(v.root).out.find((o) => px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h) : { leaf: { tab: state.active }, ...full };
  if (!p) return null;
  if (!p.leaf.tab) return { leaf: p.leaf, where: 'center', r: p };
  const fx = (px - p.x) / p.w, fy = (py - p.y) / p.h;
  const h = fx < 0.25 ? 'l' : fx > 0.75 ? 'r' : '', w = fy < 0.28 ? 't' : fy > 0.72 ? 'b' : '';
  let where = 'center';
  if (h && w) {
    // Pojok pada bagian yang sudah sempit cukup dibelah dua.
    if (p.w < 0.6) where = w === 't' ? 'top' : 'bottom';
    else if (p.h < 0.6) where = h === 'l' ? 'left' : 'right';
    else where = w + h;
  } else if (h) where = h === 'l' ? 'left' : 'right';
  else if (w) where = w === 't' ? 'top' : 'bottom';
  const half = { x: p.x, y: p.y, w: p.w, h: p.h };
  if (/left|right|^.[lr]$/.test(where)) { half.w /= 2; if (where === 'right' || /^.r$/.test(where)) half.x += half.w; }
  if (/top|bottom|^[tb][lr]$/.test(where)) { half.h /= 2; if (where === 'bottom' || /^b.$/.test(where)) half.y += half.h; }
  return { leaf: p.leaf, where, r: half };
}
function showDrop(e, id) {
  const z = dropZone(e), box = $('dropbox');
  $('dock').hidden = false;
  box.hidden = !z || (view() && z.leaf?.tab === id);
  if (box.hidden) return null;
  box.style.inset = inset(z.r, 5, 5, 5, 5);
  return z;
}
function hideDrop() { $('dock').hidden = true; $('dropbox').hidden = true; $('ghost').hidden = true; }

/* ---------- Pindah fokus antar bagian: Ctrl+Alt+panah ---------- */
function focusSide(dx, dy) {
  const v = view();
  if (!v) return;
  const all = rects(v.root).out.map((o) => ({ ...o, cx: o.x + o.w / 2, cy: o.y + o.h / 2 }));
  const me = all.find((o) => o.leaf.tab === state.active);
  const next = all.filter((o) => o.leaf.tab && (dx ? (o.cx - me.cx) * dx > 0.01 : (o.cy - me.cy) * dy > 0.01))
    .sort((a, b) => Math.hypot(a.cx - me.cx, a.cy - me.cy) - Math.hypot(b.cx - me.cx, b.cy - me.cy))[0];
  if (next) live.get(next.leaf.tab)?.term.focus();
}

$('layouts').onclick = () => {
  const box = $('ctx'), r = $('layouts').getBoundingClientRect();
  const mini = (n) => (n.dir ? el('span', { className: 'mini ' + axis(n) }, mini(n.a), mini(n.b)) : el('i'));
  menu(r.right - 236, r.bottom + 4, []);
  box.append(el('div', { className: 'templates' }, ...TEMPLATES.map(([name, make]) => {
    const tree = make(), b = el('button', { title: name, ariaLabel: name, onclick: () => { box.hidden = true; applyTemplate(make); } }, tree.dir ? mini(tree) : el('span', { className: 'mini' }, el('i')));
    if (tree.dir) b.firstChild.style.setProperty('--r', tree.ratio);
    return b;
  })), el('p', {}, 'Atau seret tab ke sisi atau pojok layar.'));
};
