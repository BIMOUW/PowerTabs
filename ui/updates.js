'use strict';
/* Pembaruan otomatis: unduh diam-diam, lalu pasang saat aplikasi ditutup atau lewat tombol di notifikasi. */
const REPO = 'https://github.com/BIMOUW/PowerTabs';
const releaseNotes = (v) => invoke('open_url', { url: `${REPO}/releases/tag/v${v}` }).catch(toast);
let updateReady = null, updateSeen = null, updateBusy = null;

function notice(title, text, actions) {
  const box = $('notice');
  box.replaceChildren(
    el('button', { className: 'x glyph', title: 'Tutup', ariaLabel: 'Tutup notifikasi', onclick: () => { box.hidden = true; } }, '\uE8BB'),
    el('img', { src: 'logo.svg', alt: '', width: 30 }),
    el('div', {}, el('b', {}, title), el('p', {}, text), el('div', { className: 'bar' },
      ...actions.map(([name, run, primary]) => el('button', { className: 'go' + (primary ? ' primary' : ''), onclick: () => { box.hidden = true; run(); } }, name)))));
  box.hidden = false;
}

async function checkUpdate(manual) {
  if (manual) toast('Mengecek pembaruan…');
  try {
    // Cek manual saat cek otomatis masih berjalan cukup menunggu hasil yang sama.
    updateBusy ||= invoke('update_fetch').finally(() => { updateBusy = null; });
    updateReady = await updateBusy;
  } catch (e) {
    if (manual) toast('Gagal mengecek pembaruan: ' + e);
    return;
  }
  $('menu').classList.toggle('badge', !!updateReady);
  if (!updateReady) { if (manual) toast('PowerTabs sudah versi terbaru'); return; }
  if (!manual && updateSeen === updateReady) return; // "Nanti" berlaku sampai aplikasi dibuka lagi
  updateSeen = updateReady;
  $('toast').hidden = true;
  const v = updateReady;
  const later = state.autoUpdate ? 'Terpasang sendiri saat kamu menutup PowerTabs. ' : '';
  notice(`PowerTabs ${v} siap dipasang`, `${later}Kalau dimulai ulang sekarang, semua tab kembali dalam beberapa detik.`, [
    ['Mulai ulang sekarang', installUpdate, true], ['Nanti', () => {}], ['Lihat perubahan', () => releaseNotes(v)],
  ]);
}

async function installUpdate() {
  const tabs = busyTabs();
  if (tabs.length && !(await ask(`${tabs.length} tab masih bekerja dan akan terhenti. Mulai ulang PowerTabs sekarang?`, 'Mulai ulang', tabs))) return;
  state.resumeOnce = true; // tab kembali walaupun "Lanjutkan sesi terakhir" dimatikan
  saveNow();
  quitting = true;
  await saving;
  try { await invoke('update_install', { restart: true }); } catch (e) {
    quitting = false;
    delete state.resumeOnce;
    save();
    toast('Pembaruan gagal dipasang: ' + e);
  }
}

// Saat aplikasi ditutup: pasang tanpa membukanya lagi. Kalau berhasil, prosesnya berakhir di sini.
async function installOnClose() {
  if (updateReady && state.autoUpdate) await invoke('update_install', { restart: false }).catch(() => {});
}

async function startUpdates() {
  const version = await window.__TAURI__.app.getVersion();
  if (state.version && state.version !== version) {
    notice(`PowerTabs diperbarui ke ${version}`, 'Lihat apa saja yang baru di versi ini.', [['Lihat perubahan', () => releaseNotes(version), true]]);
  }
  state.version = version;
  save();
  const auto = () => { if (state.autoUpdate) checkUpdate(false); };
  setTimeout(auto, 8000);
  setInterval(auto, 4 * 3600e3);
}
