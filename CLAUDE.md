# PowerTabs

Aplikasi desktop Windows: PowerShell dengan tab seperti browser, dengan dukungan khusus untuk AI agent (Claude Code, Codex, Gemini, Copilot, OpenCode). Rust + Tauri 2, UI JavaScript polos, xterm.js, ConPTY lewat portable-pty.

Untuk fitur baru, ikuti kebiasaan browser (Chrome) dulu. Teks UI, komentar kode, README, CHANGELOG, dan pesan commit berbahasa Indonesia.

## Perintah

```powershell
cargo run --release      # jalankan (lihat "Mencoba perubahan" dulu)
cargo check              # cek cepat sisi Rust
node --check ui/app.js   # cek sintaks UI, ulangi untuk file lain yang diubah
.\rilis.ps1              # build setup bertanda tangan ke dist/ (butuh kunci)
.\rilis.ps1 -Publish     # build, lalu terbitkan ke GitHub Releases
```

File `ui/` ditanam ke dalam exe saat build, jadi perubahan UI juga perlu build ulang.

Toolchain yang dipakai `stable-x86_64-pc-windows-gnu`. Karena itu `WebView2Loader.dll` harus ada di sebelah exe; ikut disalin kalau exe dipindah.

## Mencoba perubahan

Selalu set `POWERTABS_DATA` ke folder sementara:

```powershell
$env:POWERTABS_DATA = "$env:TEMP\pt-coba"; cargo run --release
```

Ini memisahkan data dari sesi asli pengguna (`%APPDATA%\id.powertabs.desktop\state.json`), mematikan single-instance, dan mematikan cek pembaruan. Tanpa ini, exe baru hanya memunculkan PowerTabs yang sudah terbuka.

- Jangan hentikan proses PowerTabs yang tidak kamu jalankan sendiri. Claude Code mungkin sedang berjalan di dalamnya, dan semua tab pengguna ikut mati.
- Tes yang menyangkut Claude Code perlu folder yang sudah dipercaya. Jangan menyetujui "Do you trust this folder" atas nama pengguna.

## Tes

Tes menjalankan exe asli lewat Chrome DevTools Protocol, dengan data dan folder buatan sendiri di `tests/hasil/` (tidak masuk git, berisi juga log dan screenshot). Butuh Python.

```powershell
pip install -r tests/requirements.txt
cargo build --release
python tests/run.py            # tab, sesi, sematan, tema, layar terbagi, status, AI agent, kotak perintah, workspace; berjalan bersamaan, 1-2 menit
python tests/split_test.py     # satu bagian saja
python tests/update_test.py    # auto update, build dua installer uji dulu (lama)
```

- `PT_EXE` memilih exe lain. Tanpa itu dipakai build terbaru di `target/`.
- `PT_CLAUDE_DIR` (folder yang sudah dipercaya) mengikutkan `claude_test.py`. Tes ini memakai akun Claude pengguna dan mengirim dua pesan pendek.
- `codex_test.py` menjalankan Codex CLI asli dengan server tiruan (`codex_mock.py`), jadi tanpa akun. Set `PT_CODEX_BIN` kalau `codex` tidak ada di PATH. Jalankan kalau mengubah dukungan Codex.
- PATH di dalam tab disusun ulang dari registry oleh portable-pty. Perintah tiruan untuk tes harus ditambahkan ke PATH dari dalam tab.
- `update_test.py` memasang dan mencopot aplikasi terpisah bernama PowerTabsUji, dengan kunci sementara. Jalankan kalau mengubah `updates.rs`, `ui/updates.js`, atau installer.
- Fitur baru atau perbaikan bug perlu pengecekan di file tes yang sesuai. Variabel global UI (`state`, `live`, `openTab()`) bisa dipanggil langsung lewat `a.js(...)`.

## Peta kode

| File | Isi |
|---|---|
| `src/main.rs` | Simpan/baca sesi, clipboard, buka URL, autostart, pendaftaran command dan plugin |
| `src/pty.rs` | Satu proses `powershell.exe` per tab, aliran output, resume Claude |
| `src/shell.ps1` | Disuntikkan ke tiap tab: melaporkan folder aktif, serta agent dan ID percakapannya |
| `src/agents.rs` | Agent yang terpasang, perintah melanjutkan percakapan, riwayat Codex |
| `src/hooks.rs` | Status Claude lewat hooks: file `--settings` dan `powertabs.exe --hook` |
| `src/toast.rs` | Notifikasi Windows per tab |
| `src/awake.rs` | Cegah komputer tidur selama agent bekerja |
| `src/folders.rs` | Membaca `~/.claude/projects` untuk daftar folder dan History, saran folder |
| `src/updates.rs` | Unduh, verifikasi, dan pasang pembaruan |
| `ui/agents.js` | Daftar agent, baca status dari judul terminal, migrasi sesi lama |
| `ui/app.js` | State, tab, terminal, address bar, History, menu, shortcut, startup |
| `ui/split.js` | Layar terbagi |
| `ui/files.js` | Seret file dari Explorer ke terminal |
| `ui/palette.js` | Kotak perintah, cari di semua tab, isian nama |
| `ui/workspaces.js` | Simpan dan buka workspace |
| `ui/themes.js` | Tema bawaan dan editor tema |
| `ui/updates.js` | Notifikasi dan alur pembaruan |
| `ui/boot.js`, `ui/splash.css` | Splash screen |
| `tests/` | Tes otomatis, `drive.py` berisi pengendali aplikasinya |
| `installer.nsh` | Hook NSIS: bersihkan pemasangan lama, autostart |

UI tidak memakai framework, npm, atau bundler. Semua file dimuat sebagai `<script>` biasa di `index.html` dan berbagi satu scope global: hindari nama kembar, dan perhatikan urutan muat (`themes` → `agents` → `app` → `split` → `files` → `palette` → `workspaces` → `updates`). Pustaka pihak ketiga ada di `ui/vendor/`.

Command Tauri baru harus didaftarkan di `src/main.rs`. API jendela atau plugin yang dipanggil dari JS perlu izin di `capabilities/default.json`. CSP melarang script inline dan sumber dari luar.

## Cara kerja yang perlu dijaga

**Sesi.** `state` di `app.js` adalah semua yang disimpan ke disk; `live` hanya berisi terminal yang sedang hidup. Ubah `state`, lalu panggil `save()`. Field baru diberi nilai awal di deklarasi `state`, supaya file sesi lama tetap terbaca. `save_state` tahan mati listrik (tulis file sementara, `sync_all`, lalu rename, dengan cadangan `state.bak.json`); jangan disederhanakan.

**Folder tab.** `group.cwd` adalah folder awal, `tab.now` folder pada prompt terakhir. Agent harus dilanjutkan dari `tab.now`. Memakai folder awal pernah memunculkan lagi pertanyaan trust folder (diperbaiki di 0.1.1).

**OSC 7770.** `shell.ps1` mengirim `ESC]7770;cwd;<path>` tiap prompt dan `ESC]7770;agent;<nama>;<id>` saat agent mulai (keduanya kosong saat selesai). `__ptAgent` di sana membungkus tiap agent dan memberi `--session-id` supaya percakapan bisa dilanjutkan; disimpan di `tab.agent` dan `tab.chat`. Kalau formatnya diubah, ubah juga handler di `wake()`.

**Status Claude.** `claude` di `shell.ps1` diberi `--settings claude-hooks.json`. Hook-nya menjalankan `powertabs.exe --hook`, yang membalas `terminalSequence` berisi `ESC]777;notify;PowerTabs;<status>;<id>`; Claude menulisnya ke terminal, lalu `setStatus()` di `app.js` memakainya. OSC 777 dipakai karena Claude menolak nomor lain seperti 7770. Hook harus sinkron: `terminalSequence` diabaikan untuk hook `async`. `l.status` null berarti tidak ada hooks, dan status ditebak dari output seperti untuk PowerShell.

**Status Codex dan Gemini.** Dibaca dari judul terminal oleh `readTitle()`. Codex dijalankan dengan `-c tui.terminal_title=[...]` supaya judulnya memuat status, ID, dan nama percakapan; ID-nya terpotong setelah percakapan bernama, jadi dilengkapi lewat `codex_id`. `l.sure` berarti judul selalu mencerminkan status, tanpa perlu tebakan. Hooks Codex tidak dipakai karena pengguna harus menyetujuinya manual.

**Agent baru.** Tambahkan di `AGENTS` (`ui/agents.js` dan `src/agents.rs`) dan daftar di akhir `shell.ps1`.

**Notifikasi.** Hanya dari status pasti dan hanya saat jendela tidak dipakai. Dengan `POWERTABS_DATA`, notifikasi tidak dikirim kecuali `POWERTABS_TOAST` juga diset, supaya tes tidak mengganggu pengguna. Windows menampilkannya hanya kalau `identifier` terdaftar lewat shortcut dari installer.

**Output.** Rust menahan pembacaan kalau lebih dari 1 MB belum di-ack UI (`pty_ack`), dan menggabungkan potongan kecil tiap 4 ms. Keduanya menjaga UI tetap lancar saat output deras.

**Terminal.** Dibuat saat tab pertama kali ditampilkan, bukan semuanya saat startup. WebGL hanya dipakai tab yang terlihat. Halaman tidak boleh dimuat ulang (F5, Ctrl+R): semua terminal akan mati.

**Layar terbagi.** Pohon berisi cabang `{ dir, ratio, a, b }` dan daun `{ tab }`, `tab: null` berarti kosong. Satu tab paling banyak ada di satu layout.

**Kotak perintah.** Aksinya diambil dari `menuItems()` dan `tabItems()`, jadi menu baru otomatis ikut bisa dicari. Mode lain cukup objek `{ placeholder, find }`.

**Workspace.** Tab di `state.workspaces` memakai ID tab aslinya: yang masih terbuka tidak dibuka lagi, dan `followChats()` menjaga percakapannya tetap yang terakhir. ID tab karena itu tidak boleh dobel; jalur baru yang membuka tab lama harus mengeceknya dulu dengan `findTab()`.

**Cegah tidur.** `stayAwake()` memegang power request Windows selama ada agent bekerja, dan melepasnya semenit setelah yang terakhir selesai.

**Pembaruan.** Installer berjalan tanpa jendela (`installMode: quiet`) saat aplikasi ditutup (`installOnClose()`) atau lewat **Mulai ulang sekarang**. Installer menghentikan semua proses `powertabs.exe`, jadi tidak bisa dijalankan selagi aplikasi dipakai. `resumeOnce` membuat tab kembali setelah update walaupun pengguna mematikan "Lanjutkan sesi terakhir".

## Rilis

Commit, push, dan rilis hanya kalau pengguna memintanya.

1. Naikkan versi di `Cargo.toml` dan `tauri.conf.json`, jalankan `cargo check` supaya `Cargo.lock` ikut, lalu tambah bagian `## x.y.z - YYYY-MM-DD` di `CHANGELOG.md`. Bagian ini menjadi catatan rilis.
2. Perbarui README dan screenshot kalau fitur atau tampilannya berubah.
3. Jalankan tes, commit, dan push ke `main`.
4. Jalankan `.\rilis.ps1 -Publish`. Skrip menolak kalau versinya tidak sama, ada perubahan yang belum di-commit, atau commit belum di-push.

- Rilis harus lewat skrip ini. Aplikasi yang terpasang membaca `latest.json` dari rilis terbaru; tanpa file itu auto update berhenti untuk semua pengguna.
- Nama file `PowerTabs-Setup.exe` harus tetap: tombol download di README mengarah ke nama itu di rilis terbaru.
- Kunci tanda tangan ada di `%USERPROFILE%\.tauri\powertabs.key`. Jangan tampilkan isinya, jangan masukkan ke repo, dan jangan membuat kunci baru: aplikasi yang sudah terpasang hanya menerima kunci lama.
- Jangan ubah `identifier`, `pubkey`, atau `endpoints` di `tauri.conf.json`. Pemasangan lama akan kehilangan sesi atau tidak bisa diperbarui.

## Repo ini publik

Jangan masukkan path pribadi, nama proyek lain, email, atau isi percakapan ke kode, commit, dan dokumentasi. Screenshot di `docs/` hanya memakai data demo.
