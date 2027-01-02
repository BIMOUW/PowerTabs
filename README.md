<p align="center"><img src="ui/logo.svg" width="110" alt=""></p>
<h1 align="center">PowerTabs</h1>
<p align="center">PowerShell dengan tab seperti browser, dibuat untuk yang membuka banyak folder dan banyak AI agent sekaligus: Claude Code, Codex, Gemini, dan lainnya.<br>
<em>A browser-style tabbed PowerShell for Windows, with session restore and support for Claude Code, Codex, Gemini and other AI agents.</em></p>

<p align="center"><a href="https://github.com/BIMOUW/PowerTabs/releases/latest/download/PowerTabs-Setup.exe"><img src="docs/unduh.svg" width="320" alt="Download untuk Windows"></a><br>
<sub>Langsung mengunduh file setup versi terbaru · Windows 10/11 64-bit · gratis</sub></p>

![Tampilan utama](docs/utama.png)

## Unduh

**[Download PowerTabs-Setup.exe](https://github.com/BIMOUW/PowerTabs/releases/latest/download/PowerTabs-Setup.exe)**, lalu jalankan. Tidak perlu hak admin. Versi lama dan catatan rilis ada di halaman [Releases](../../releases).

- Versi 0.3.0 ke atas memperbarui dirinya sendiri. Dari versi sebelumnya, pasang file setup terbaru satu kali.
- Butuh Windows 10/11 64-bit. WebView2 diunduh otomatis kalau belum ada.
- File setup belum ditandatangani secara digital, jadi SmartScreen bisa memberi peringatan: pilih **More info**, lalu **Run anyway**.
- AI agent opsional. Tanpa itu, PowerTabs tetap jalan sebagai terminal PowerShell.

## Fitur

### Tab seperti browser
- Tab otomatis dikelompokkan per folder, masing-masing dengan warna sendiri.
- Geser untuk mengurutkan, klik nama grup untuk melipat, klik dua kali untuk mengganti nama, klik tengah untuk menutup.
- Sematkan tab penting: tampil kecil di paling kiri dan tidak tertutup karena salah pencet.
- Duplikat tab untuk membuka tab baru di folder yang sama. AI agent dibuka dengan percakapan baru.
- Tab yang telanjur ditutup bisa dibuka lagi.
- Klik kanan pada tab, grup, atau bookmark untuk pilihan lain.

### Address bar dan bookmark
Ketik sebagian nama folder, nama tab, atau path lengkap. **Enter** membuka PowerShell, **Ctrl+Enter** membuka AI agent utamamu, **Tab** melengkapi path. Folder yang pernah dipakai Claude Code langsung muncul sebagai saran.

![Address bar](docs/address-bar.png)

### Layar terbagi
Lihat beberapa tab sekaligus, seperti Snap di Windows 11.

- Seret tab ke sisi atau pojok layar. Bayangan menunjukkan posisinya sebelum dilepas.
- Bagian yang masih kosong menampilkan daftar tab untuk dipilih.
- Geser garis pembatas untuk mengubah ukuran, klik dua kali untuk sama besar.
- Seret judul satu bagian ke tengah bagian lain untuk bertukar tempat.
- Tombol tata letak di toolbar: dua kolom, dua baris, satu besar dua kecil, empat kotak, atau tiga kolom.
- Susunannya ikut dipulihkan saat aplikasi dibuka lagi.

![Layar terbagi](docs/layar-terbagi.png)

### Workspace
Simpan satu set tab beserta tata letaknya, misalnya "Toko Online" berisi Claude, server, dan log, lalu buka semuanya dengan satu klik dari halaman tab baru.

- Simpan semua tab dari menu, satu grup dari klik kanan nama grup, atau satu layar terbagi dari klik kanan tabnya.
- AI agent melanjutkan percakapan terakhirnya. Tab yang masih terbuka tidak dibuka dua kali.
- PowerShell kembali ke foldernya, tetapi perintah seperti `npm run dev` perlu dijalankan lagi.
- Klik kanan workspace untuk mengganti nama, menutup semua tabnya, atau menghapusnya. Simpan dengan nama yang sama untuk memperbarui isinya.

![Workspace di halaman tab baru](docs/tab-baru.png)

### Cari apa saja
- **Ctrl+Shift+P** membuka kotak perintah: semua aksi, tab, workspace, folder, dan tema dalam satu pencarian.
- **Ctrl+Shift+G** mencari teks di semua terminal yang terbuka. Pilih hasilnya untuk langsung ke tab dan barisnya.

| Kotak perintah | Cari di semua tab |
|---|---|
| ![Kotak perintah](docs/kotak-perintah.png) | ![Cari di semua tab](docs/cari-semua-tab.png) |

### Berbagai AI agent
Agent yang terpasang dikenali sendiri dan muncul di halaman tab baru, menu klik kanan, dan layar terbagi, masing-masing dengan ikon dan warnanya. Agent yang diketik langsung di terminal juga dikenali. Kalau punya lebih dari satu, pilih yang dibuka **Ctrl+Enter** dari menu.

| Agent | Percakapan dilanjutkan | Status dan notifikasi | History |
|---|---|---|---|
| Claude Code | Ya | Pasti | Ya |
| Codex | Ya | Pasti | Ya |
| Gemini CLI | Ya | Pasti | Belum |
| GitHub Copilot CLI | Ya | Ditebak dari output | Belum |
| OpenCode | Belum, tab dibuka dengan percakapan baru | Ditebak dari output | Belum |

### Tahu tab mana yang menunggu
Ikon tab berdenyut selama ada pekerjaan berjalan. Saat tab di belakang selesai, tombol kuning **menunggu kamu** muncul; klik untuk langsung ke sana. Ikon di taskbar ikut berkedip kalau jendela sedang tidak dipakai.

Untuk Claude Code, Codex, dan Gemini, statusnya dikirim oleh agent itu sendiri, bukan ditebak dari output:

- **Bekerja**: ikon berdenyut, termasuk saat agent berpikir lama.
- **Minta izin**: tab bertanda seru dan tombolnya berbunyi **minta izin**. Tandanya tetap ada sampai dijawab.
- **Selesai**, atau berhenti karena error untuk Claude: tombol **menunggu kamu**.

Kalau PowerTabs sedang tidak dipakai, muncul juga **notifikasi Windows** dengan nama proyeknya. Klik untuk langsung ke tabnya. Notifikasi hilang sendiri setelah tabnya dilihat, dan bisa dimatikan dari menu.

Claude memakai [hooks](https://code.claude.com/docs/en/hooks), Codex dan Gemini memakai judul terminal. Semuanya hanya berlaku di dalam PowerTabs; file pengaturan agent milikmu tidak diubah.

Selama agent bekerja, komputer juga dijaga supaya tidak tidur sendiri. Layar tetap boleh mati, dan komputer boleh tidur lagi semenit setelah agent selesai atau menunggu jawabanmu. Bisa dimatikan dari menu.

### Sesi kembali, termasuk setelah mati listrik
- Susunan tab ditulis ke disk setiap ada perubahan, dengan file cadangan kalau file utama rusak.
- Tab PowerShell kembali ke folder terakhir, bukan folder awal.
- Tab AI agent melanjutkan percakapan yang sama, termasuk kalau perintahnya diketik sendiri.
- Tab baru menyala saat dibuka, supaya komputer tidak berat di awal.
- Bisa dimatikan dari menu. Sesi lama tetap bisa dipulihkan dengan satu tombol.

### History
Percakapan Claude Code dan Codex dari semua folder dan tab yang pernah ditutup, dikelompokkan per hari dan bisa dicari. Klik untuk melanjutkan.

![History](docs/history.png)

### Tema interaktif
- 11 tema bawaan, gelap dan terang. Klik untuk langsung memakainya di seluruh aplikasi.
- Klik bagian mana pun di contoh terminal untuk mengganti warnanya. Semua 16 warna ANSI bisa diatur.
- Tombol **Acak** membuat tema baru yang tetap terbaca.
- Pilih font, ukuran, bentuk kursor, dan kedipnya.
- Salin dan tempel kode tema untuk berbagi.

| Navy | Terang |
|---|---|
| ![Tema Navy](docs/tema.png) | ![Tema terang](docs/tema-terang.png) |

![Tema Senja](docs/senja.png)

### Splash
Kursor terminal berubah bentuk menjadi logo, lalu membesar menjadi jendela aplikasi. Klik atau tekan tombol apa saja untuk melewati.

![Animasi splash](docs/splash.gif)

### Pembaruan otomatis
PowerTabs mengecek versi baru saat dibuka dan tiap 4 jam, mengunduhnya di belakang, lalu memasangnya tanpa jendela setup saat kamu menutup aplikasi. Kalau tidak mau menunggu, klik **Mulai ulang sekarang** di pojok kanan bawah dan semua tab kembali dalam beberapa detik. Setiap pembaruan bertanda tangan digital dan ditolak kalau tidak cocok. Bisa dimatikan dari menu.

![Notifikasi pembaruan](docs/pembaruan.png)

### Lain-lain
- Pencarian di dalam terminal, link yang bisa dibuka dengan Ctrl+klik, perbesar dan perkecil huruf.
- Seret file atau gambar dari Explorer ke terminal untuk menempelkan path-nya, praktis untuk memberi gambar ke AI agent.
- Salin dan tempel dengan Ctrl+C/Ctrl+V atau klik kanan.
- Opsi buka otomatis saat Windows nyala.

## Shortcut

| Tombol | Fungsi |
|---|---|
| Ctrl+T | Tab baru |
| Ctrl+Shift+W | Tutup tab |
| Ctrl+Shift+T | Buka lagi tab yang ditutup |
| Ctrl+Tab / Ctrl+Shift+Tab | Tab berikutnya / sebelumnya |
| Ctrl+1 sampai Ctrl+8, Ctrl+9 | Tab ke-n, tab terakhir |
| Ctrl+Alt+panah | Pindah antar bagian di layar terbagi |
| Ctrl+Shift+A | Ke address bar |
| Ctrl+Shift+J | Lompat ke tab yang menunggu |
| Ctrl+Shift+H | History |
| Ctrl+Shift+F | Cari di tab ini |
| Ctrl+Shift+G | Cari di semua tab |
| Ctrl+Shift+P | Kotak perintah: cari aksi, tab, workspace, folder, atau tema |
| Ctrl + / Ctrl - / Ctrl 0 | Ukuran huruf |
| F2 | Ganti nama tab |
| Shift+Enter | Baris baru di AI agent |

## Data dan privasi

PowerTabs tidak mengirim data apa pun tentang kamu. Satu-satunya koneksi keluar adalah mengecek dan mengunduh pembaruan dari GitHub, dan itu bisa dimatikan. Yang disimpan hanya susunan tab, workspace, bookmark, dan pengaturan, di `%APPDATA%\id.powertabs.desktop\state.json`. Isi layar terminal sengaja tidak disimpan karena bisa memuat password. Daftar History dibaca langsung dari `%USERPROFILE%\.claude\projects` dan `%USERPROFILE%\.codex`.

## Batasan yang diketahui

- Proses yang sedang berjalan dan teks lama di layar tidak ikut kembali setelah aplikasi ditutup.
- Menutup layar laptop atau memilih Sleep sendiri tetap menidurkan komputer. Di laptop dengan Modern Standby yang memakai baterai, Windows juga bisa tetap tidur beberapa menit setelah batas waktunya.
- Cari di semua tab hanya mencakup tab yang sudah dibuka sejak aplikasi dijalankan.
- Status Claude Code kembali ditebak dari output kalau hooks dimatikan (`disableAllHooks`), `claude` dijalankan dengan `--settings` sendiri, atau versinya belum mendukung.
- Status Codex dan Gemini memakai judul terminal, jadi kembali ditebak kalau judul itu dimatikan di pengaturannya.
- Versi lama Gemini atau Copilot tanpa opsi `--session-id` tetap jalan, tetapi percakapannya tidak dilanjutkan.
- Claude Code selalu bertanya "Do you trust this folder" kalau dijalankan dari folder home (`C:\Users\nama`). Itu [perilaku Claude Code](https://code.claude.com/docs/en/security); jalankan dari folder proyek supaya cukup sekali.
- Ctrl+T dipakai untuk tab baru, jadi tidak sampai ke program di dalam terminal.

## Dukung PowerTabs

PowerTabs gratis untuk siapa saja. Kalau aplikasinya membantu, kamu bisa ikut mendukung pengembangannya lewat donasi sukarela.

**[Dukung lewat Saweria](https://saweria.co/bimouw)**, atau scan QRIS ini dari aplikasi bank atau e-wallet:

<img src="ui/qris.png" width="220" alt="Kode QRIS untuk donasi ke PowerTabs">

## Build sendiri

Butuh [Rust](https://rustup.rs) dan Node.js.

```powershell
cargo run --release                                  # jalankan
.\rilis.ps1                                          # buat file setup bertanda tangan
```

| Bagian | Isi |
|---|---|
| `src/pty.rs` | Proses terminal (ConPTY) dan aliran output |
| `src/agents.rs` | AI agent yang didukung, history Codex |
| `src/folders.rs` | Folder dan history Claude Code |
| `src/hooks.rs` | Status Claude Code |
| `src/toast.rs` | Notifikasi Windows |
| `src/awake.rs` | Cegah komputer tidur |
| `src/shell.ps1` | Pelacak folder dan percakapan di tiap tab |
| `src/main.rs` | Penyimpanan sesi, clipboard, autostart |
| `src/updates.rs` | Pembaruan otomatis |
| `ui/` | Tampilan, tanpa framework dan tanpa langkah build |
| `installer.nsh` | Tambahan untuk installer |
| `tests/` | Tes otomatis: `python tests/run.py` |

`rilis.ps1` butuh kunci tanda tangan. Untuk versi sendiri, buat dengan `npx @tauri-apps/cli@2 signer generate`, lalu ganti `pubkey` dan `endpoints` di `tauri.conf.json`.

Set `POWERTABS_DATA` ke folder lain untuk mencoba tanpa menyentuh sesi asli.

Dibuat dengan [Tauri 2](https://tauri.app), [xterm.js](https://xtermjs.org) (MIT), dan [portable-pty](https://crates.io/crates/portable-pty).

## Lisensi

[MIT](LICENSE). Lisensi xterm.js ada di `ui/vendor/LICENSE-xterm`.
