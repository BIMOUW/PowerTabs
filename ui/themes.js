'use strict';
/* Tema: 4 warna dasar + aksen + 16 warna ANSI. Warna jendela diturunkan dari situ. */
const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white', 'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'];
const NAMES = {
  background: 'Latar', foreground: 'Teks', cursor: 'Kursor', selection: 'Seleksi', accent: 'Aksen jendela',
  black: 'Hitam', red: 'Merah', green: 'Hijau', yellow: 'Kuning', blue: 'Biru', magenta: 'Ungu', cyan: 'Sian', white: 'Putih',
  brightBlack: 'Abu-abu', brightRed: 'Merah terang', brightGreen: 'Hijau terang', brightYellow: 'Kuning terang', brightBlue: 'Biru terang', brightMagenta: 'Ungu terang', brightCyan: 'Sian terang', brightWhite: 'Putih terang',
};
const T = (id, name, [background, foreground, cursor, selection, accent], ansi) =>
  ({ id, name, colors: { background, foreground, cursor, selection, accent, ...Object.fromEntries(ansi.split(' ').map((c, i) => [ANSI[i], '#' + c])) } });
const PRESETS = [
  T('navy', 'Navy', ['#0a1a30', '#e3ecf8', '#f2c94c', '#345e9c', '#2f6fc4'], '0a1a30 ff7b72 7ee2a0 f2c94c 6cb0ff d3a4ff 5cd6e8 d5e0ef 7389a8 ffa198 a5f0bd ffe08a 9ccaff e4c7ff 96eaf5 ffffff'),
  T('klasik', 'PowerShell klasik', ['#012456', '#eeedf0', '#fedba9', '#3a68a8', '#3a78d0'], '0c0c0c f0616d 3fd07a f9f1a5 5c9cff d070d8 3fc5e8 cccccc 8a94a8 ff8a94 7ee8a4 fff8c0 8cb8ff ea9cf0 7fe0f8 ffffff'),
  T('malam', 'Dracula', ['#282a36', '#f8f8f2', '#f8f8f2', '#555a78', '#bd93f9'], '21222c ff5555 50fa7b f1fa8c bd93f9 ff79c6 8be9fd f8f8f2 7b88b8 ff6e6e 69ff94 ffffa5 d6acff ff92df a4ffff ffffff'),
  T('nord', 'Nord', ['#2e3440', '#e5e9f0', '#d8dee9', '#546178', '#88c0d0'], '3b4252 d9777f a3be8c ebcb8b 81a1c1 c49abc 88c0d0 e5e9f0 7f8ba3 e08a92 b4cf9d f2d9a0 9ab8d6 d3aecb 9fd3d3 eceff4'),
  T('gruvbox', 'Gruvbox', ['#282828', '#ebdbb2', '#fe8019', '#665c54', '#d79921'], '282828 fb4934 b8bb26 fabd2f 83a598 d3869b 8ec07c d5c4a1 a89984 ff6b57 cfd244 ffd05c 9fc0b2 e3a2b4 a8d69a fbf1c7'),
  T('hutan', 'Hutan', ['#10201a', '#dcebdf', '#ffb454', '#2f5c48', '#3f9a6d'], '10201a f2776b 7fd88f e9c46a 6fb7d6 d59bd0 62d0b8 d3e2d6 7d9a89 ff9a8f a4ecb0 f7da8c 97d0ea e8b9e4 8de6d2 ffffff'),
  T('matrix', 'Matrix', ['#050805', '#4dff7c', '#b6ffc8', '#17602c', '#1f9c45'], '050805 ff6b5e 3dff6e d4ff57 38c9a0 9be37a 5fffc0 b9f7c7 4c8a5d ff9186 86ffa6 e6ff94 6fe8c5 bdf3a4 9cffd9 effff2'),
  T('senja', 'Senja', ['#241726', '#f7e6e4', '#ff9e64', '#69406a', '#d8577a'], '241726 ff6f7d 9fd6a0 ffc777 8fa8ff e58fd6 7fd3dc ecd9d8 9d8199 ff98a2 bfe9bf ffdaa3 b3c4ff f3b5e8 a8e8ee ffffff'),
  T('kopi', 'Kopi', ['#1d1815', '#eadfd3', '#e0a458', '#5a4738', '#a8703d'], '1d1815 e5786d a8b87a e0b25e 8aa9bd c79ab0 86bbb0 dccfc1 96867a f0998f c3d197 f0cd88 aac5d6 ddb8ca a7d5cb fffaf4'),
  T('terang', 'Terang', ['#fbfcfe', '#1f2a3a', '#1f5fc4', '#bcd3f7', '#4a8be0'], '1f2a3a c2293a 1c7a3e 8a5a00 1f5fc4 8b3bb0 0b7285 5b6a7e 66758a a81f30 166533 744b00 184fa6 752e96 085f70 2f3b4c'),
  T('solar', 'Solarized terang', ['#fdf6e3', '#4a5c63', '#cb4b16', '#e2d9b8', '#b58900'], '073642 c4282a 657500 8f6c00 1f74b5 c02d75 1d7d76 586e75 657b83 b03e10 586e00 7d5e00 1a639c 5a5fb5 17695f 002b36'),
];
const FONTS = ['Cascadia Mono', 'Cascadia Code', 'Consolas', 'Lucida Console', 'Courier New'];

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const isLight = (c) => lum(c.background) > 0.4;
const inkOn = (h) => (contrast(h, '#101418') > contrast(h, '#ffffff') ? '#101418' : '#ffffff');

const theme = () => [...PRESETS, ...state.themes].find((t) => t.id === state.themeId) || PRESETS[0];
let previewing = null; // tema yang sedang diintip lewat hover
const shownColors = () => (previewing || theme()).colors;

const fontStack = () => `"${state.font}", "Cascadia Mono", Consolas, monospace`;
function termOptions() {
  const { selection, accent, ...c } = shownColors();
  return {
    theme: { ...c, cursorAccent: c.background, selectionBackground: selection },
    // Program yang memaksa warna gelap/terang tetap terbaca di tema terang.
    minimumContrastRatio: isLight(c) ? 4.5 : 1,
  };
}
function applyTheme() {
  const c = shownColors(), light = isLight(c), bg = c.background, fg = c.foreground;
  const vars = {
    '--term': bg, '--field': bg, '--text': fg,
    '--frame': light ? mix(mix(bg, c.accent, 0.22), '#000000', 0.07) : mix(bg, '#000000', 0.55),
    '--bar': mix(bg, c.accent, light ? 0.13 : 0.24), '--pop': mix(bg, c.accent, light ? 0.05 : 0.12),
    '--lift': mix(bg, c.accent, light ? 0.24 : 0.38), '--line': mix(bg, c.accent, light ? 0.42 : 0.52),
    '--muted': mix(fg, bg, 0.28), '--wait': c.yellow, '--onwait': inkOn(c.yellow), '--work': c.cyan,
    '--claude': light ? '#b0502a' : '#e8946a', '--scheme': light ? 'light' : 'dark',
  };
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
  if (!previewing) localStorage.themeVars = JSON.stringify(vars);
  const o = termOptions();
  for (const l of live.values()) Object.assign(l.term.options, o);
}

/* ---------- Halaman Tema ---------- */
let picking = 'background';
const setPreview = (t) => { previewing = t; applyTheme(); drawSample(); };

function useTheme(id) { state.themeId = id; previewing = null; applyTheme(); openTheme(); save(); }
function addTheme(name, colors) {
  const t = { id: crypto.randomUUID(), name, colors };
  state.themes.push(t);
  useTheme(t.id);
}
function setColor(k, v) {
  previewing = null;
  let t = theme();
  if (!state.themes.includes(t)) { // tema bawaan tidak diubah; edit salinannya
    t = { id: crypto.randomUUID(), name: `${t.name} (ubahan)`, colors: { ...t.colors } };
    state.themes.push(t);
    state.themeId = t.id;
  }
  t.colors[k] = v;
  applyTheme(); drawCards(); drawSample(); drawSwatches(); save();
}
function randomColors() {
  const hsl = (h, s, l) => {
    const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return hex([f(0), f(8), f(4)]);
  };
  const h = Math.random() * 360, light = Math.random() < 0.25, sat = 0.5 + Math.random() * 0.4;
  const l = light ? 0.34 : 0.7, tone = (hue, d = 0) => hsl((hue + (Math.random() - 0.5) * 24 + 360) % 360, sat, l + d);
  const c = {
    background: hsl(h, 0.3, light ? 0.965 : 0.09 + Math.random() * 0.05), foreground: hsl(h, 0.25, light ? 0.17 : 0.91),
    cursor: tone(h + 180), selection: hsl(h, 0.4, light ? 0.82 : 0.34), accent: hsl(h, 0.55, 0.5),
  };
  [null, 0, 135, 45, 215, 295, 185].forEach((hue, i) => {
    if (hue === null) return;
    c[ANSI[i]] = tone(hue); c[ANSI[i + 8]] = tone(hue, light ? -0.07 : 0.1);
  });
  c.black = hsl(h, 0.2, light ? 0.2 : 0.12); c.white = hsl(h, 0.15, light ? 0.38 : 0.84);
  c.brightBlack = hsl(h, 0.15, light ? 0.42 : 0.58); c.brightWhite = light ? hsl(h, 0.2, 0.12) : '#ffffff';
  // Geser warna yang terlalu pudar ke arah warna teks sampai terbaca.
  for (const k of ANSI) if (k !== 'black') while (contrast(c.background, c[k]) < 3.5) c[k] = mix(c[k], c.foreground, 0.15);
  return c;
}
async function importTheme() {
  try {
    const t = JSON.parse(await invoke('clipboard_read'));
    const keys = Object.keys(NAMES);
    if (!keys.every((k) => /^#[0-9a-f]{6}$/i.test(t.colors?.[k]))) throw 0;
    addTheme(String(t.name || 'Tema tempelan').slice(0, 40), Object.fromEntries(keys.map((k) => [k, t.colors[k].toLowerCase()])));
  } catch { toast('Clipboard tidak berisi kode tema PowerTabs'); }
}

function openTheme() {
  const own = state.themes.includes(theme());
  const go = (text, onclick) => el('button', { className: 'go', onclick }, text);
  const pickList = (labelText, options, value, onpick) => {
    const s = el('select', { onchange: () => onpick(s.value) }, ...options.map(([v, n]) => el('option', { value: v }, n)));
    s.value = value;
    return el('label', {}, labelText, s);
  };
  const cursor = (k) => (v) => { state[k] = v; applyFont(); };
  $('theme').replaceChildren(
    el('h1', {}, 'Tema dan warna'),
    el('p', {}, 'Arahkan mouse ke tema untuk mengintip, klik untuk memakai. Klik bagian mana pun di contoh terminal untuk mengganti warnanya.'),
    el('div', { id: 'cards' }),
    el('div', { className: 'bar' }, go('Acak', () => {
      // Acak berulang menimpa hasil acak sebelumnya, bukan menumpuk tema.
      state.themes = state.themes.filter((t) => t.name !== 'Acak');
      addTheme('Acak', randomColors());
    }),
    go('Salin kode tema', () => { const { name, colors } = theme(); invoke('clipboard_write', { text: JSON.stringify({ name, colors }) }).then(() => toast('Kode tema disalin'), toast); }),
    go('Tempel kode tema', importTheme),
    ...(own ? [go('Hapus tema ini', () => { state.themes = state.themes.filter((t) => t !== theme()); useTheme('navy'); })] : [])),
    ...(own ? [el('label', { className: 'name' }, 'Nama tema', el('input', { value: theme().name, maxLength: 40, oninput: (e) => { theme().name = e.target.value; drawCards(); save(); } }))] : []),
    el('div', { id: 'editor' }, el('div', { id: 'sample' }), el('div', { id: 'swatches' })),
    el('h2', {}, 'Huruf dan kursor'),
    el('div', { className: 'bar' },
      pickList('Font', FONTS.map((f) => [f, f]), state.font, cursor('font')),
      pickList('Ukuran', Array.from({ length: 21 }, (_, i) => [i + 8, `${i + 8} px`]), state.fontSize, (v) => cursor('fontSize')(+v)),
      pickList('Kursor', [['block', 'Kotak'], ['bar', 'Garis'], ['underline', 'Garis bawah']], state.cursorStyle, cursor('cursorStyle')),
      pickList('Kedip', [['1', 'Ya'], ['0', 'Tidak']], state.cursorBlink ? '1' : '0', (v) => cursor('cursorBlink')(v === '1'))),
  );
  drawCards(); drawSample(); drawSwatches();
}
function applyFont() {
  const o = { fontFamily: fontStack(), fontSize: state.fontSize, cursorStyle: state.cursorStyle, cursorBlink: state.cursorBlink };
  for (const l of live.values()) Object.assign(l.term.options, o);
  const l = live.get(state.active);
  if (l) refit(l);
  if (!$('theme').hidden) drawSample();
  save();
}
function drawCards() {
  const box = $('cards');
  if (!box) return;
  box.onpointerleave = () => previewing && setPreview(null);
  box.replaceChildren(...[...PRESETS, ...state.themes].map((t) => {
    const c = t.colors;
    const b = el('button', { className: 'card' + (t.id === theme().id ? ' on' : ''), onclick: () => useTheme(t.id), onpointerenter: () => setPreview(t) },
      el('span', { style: `color:${c.foreground}` }, t.name),
      el('i', {}, ...['red', 'yellow', 'green', 'cyan', 'blue', 'magenta'].map((k) => el('u', { style: `background:${c[k]}` }))));
    b.style.background = c.background;
    b.style.borderColor = c.accent;
    b.setAttribute('aria-pressed', t.id === theme().id);
    return b;
  }));
}
const SAMPLE = [
  [['foreground', 'PS D:\\Project> '], ['brightYellow', 'git'], ['foreground', ' status '], ['brightBlack', '--short']],
  [['green', 'A  src/Login.cs']], [['red', ' D src/Lama.cs']], [['yellow', ' M README.md']],
  [['foreground', 'PS D:\\Project> '], ['brightYellow', 'dotnet'], ['foreground', ' build '], ['cyan', '"TokoApi.sln"']],
  [['brightRed', 'error CS1002: '], ['foreground', '; expected']], [['brightGreen', 'Build selesai'], ['white', ' dalam 4,2 detik']],
  [['blue', 'https://localhost:5001'], ['magenta', '  [api]'], ['brightCyan', '  siap']],
  [['foreground', 'PS D:\\Project> '], ['selection', 'teks terpilih'], ['foreground', ' '], ['cursor', ' ']],
];
function drawSample() {
  const box = $('sample');
  if (!box) return;
  const c = shownColors();
  box.style.cssText = `background:${c.background};font-family:${fontStack().replaceAll('"', "'")};font-size:${state.fontSize}px`;
  box.title = 'Klik di area kosong untuk mengganti latar';
  box.onclick = (e) => pickColor(e.target.dataset.k || 'background');
  box.replaceChildren(...SAMPLE.map((line) => el('div', {}, ...line.map(([k, text]) => {
    const block = k === 'cursor' || k === 'selection';
    return el('span', { data: { k }, title: NAMES[k], style: block ? `background:${c[k]};color:${c.foreground}` : `color:${c[k]}` }, text);
  }))));
  const ratio = contrast(c.background, c.foreground);
  if (ratio < 4.5) box.append(el('div', { className: 'warn' }, 'Teks dan latar terlalu mirip, bakal susah dibaca.'));
}
function drawSwatches() {
  const box = $('swatches'), c = theme().colors;
  if (!box) return;
  if (box.childElementCount) { // sedang memilih warna: jangan ganti input-nya, cukup perbarui
    for (const i of box.querySelectorAll('input')) { i.value = c[i.dataset.k]; i.parentElement.classList.toggle('on', i.dataset.k === picking); }
    return;
  }
  box.append(...Object.keys(NAMES).map((k) => el('label', { className: k === picking ? 'on' : '' },
    el('input', { type: 'color', value: c[k], data: { k }, onfocus: () => { picking = k; drawSwatches(); }, oninput: (e) => setColor(k, e.target.value) }), NAMES[k])));
}
function pickColor(k) {
  picking = k;
  drawSwatches();
  const i = document.querySelector(`#swatches [data-k="${k}"]`);
  i.focus();
  i.showPicker();
}
