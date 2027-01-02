# Changelog

## 0.6.2 - 2027-01-02

### Diubah
- Pembaruan dipasang seperti di browser: tanpa jendela setup, otomatis saat PowerTabs ditutup, atau langsung lewat **Mulai ulang sekarang**.

## 0.6.1 - 2027-01-02

### Ditambahkan
- Konfirmasi saat menutup PowerTabs atau memasang pembaruan bisa menampilkan tab mana yang masih bekerja. Klik salah satu untuk membatalkan dan pindah ke tab itu.

### Diubah
- Di semua kotak konfirmasi, tombol utama kini di kiri dan **Batal** di kanan.

## 0.6.0 - 2027-01-02

### Ditambahkan
- Kotak perintah (Ctrl+Shift+P): cari semua aksi, tab, workspace, folder, dan tema dari satu tempat.
- Cari di semua tab (Ctrl+Shift+G): hasil dari semua terminal yang terbuka, pilih satu untuk langsung ke barisnya.
- Workspace: simpan satu set tab beserta tata letaknya, lalu buka semuanya dengan satu klik. Percakapan AI agent dilanjutkan.
- Komputer tidak tidur sendiri selama AI agent bekerja. Layar tetap boleh mati, dan bisa dimatikan dari menu.

### Diperbaiki
- F5 dan Ctrl+R saat kotak dialog terbuka tidak lagi memuat ulang aplikasi dan mematikan semua tab.
- Menu tetap bisa digulir kalau jendelanya pendek.

## 0.5.0 - 2026-12-26

### Ditambahkan
- Dukungan untuk Codex, Gemini CLI, GitHub Copilot CLI, dan OpenCode, dengan ikon dan warna sendiri. Agent yang terpasang dikenali otomatis.
- Percakapan Codex, Gemini, dan Copilot dilanjutkan saat tab dipulihkan. Percakapan Codex juga ada di History.
- Status pasti untuk Codex dan Gemini: bekerja, minta izin, atau selesai.
- Pilihan agent yang dibuka Ctrl+Enter.
- Status Claude Code kini dikirim oleh Claude sendiri lewat hooks: bekerja, minta izin, selesai, atau berhenti karena error.
- Tab yang minta izin bertanda seru sampai dijawab, dan didahulukan saat melompat ke tab yang menunggu.
- Sematkan tab: tampil kecil di paling kiri dan tidak tertutup karena salah pencet.
- Duplikat tab.
- Seret file atau gambar ke terminal untuk menempelkan path-nya.
- Notifikasi Windows saat AI agent selesai, butuh jawaban, atau berhenti karena error. Klik untuk langsung ke tabnya. Bisa dimatikan dari menu.

### Diubah
- Tema berganti hanya saat diklik, tidak lagi saat mouse lewat di atasnya.

### Diperbaiki
- Jeda di tengah pekerjaan Claude tidak lagi dianggap selesai.
- Setelah `/clear` atau `/resume`, tab dipulihkan ke percakapan yang baru, bukan yang lama.

## 0.4.0 - 2026-12-23

### Ditambahkan
- Menu **Dukung PowerTabs**: donasi sukarela lewat Saweria atau QRIS. Tidak ada pop-up yang muncul sendiri.

## 0.3.0 - 2026-12-23

### Ditambahkan
- Pembaruan otomatis: versi baru diunduh di belakang, lalu muncul notifikasi untuk memasangnya. Semua tab kembali setelah diperbarui.
- Pembaruan diperiksa tanda tangan digitalnya sebelum dipasang.
- Menu **Cek pembaruan** dan saklar **Perbarui otomatis**.
- Pemberitahuan dengan tautan daftar perubahan setelah aplikasi diperbarui.

Versi 0.2.0 dan sebelumnya belum punya fitur ini, jadi perlu memasang 0.3.0 secara manual satu kali.

## 0.2.0 - 2026-12-23

### Ditambahkan
- Layar terbagi: seret tab ke sisi atau pojok untuk menampilkan beberapa terminal sekaligus.
- Pemilih tab untuk bagian yang masih kosong.
- Tombol tata letak dengan enam susunan siap pakai.
- Ctrl+Alt+panah untuk pindah antar bagian.

### Diubah
- Tab menjadi aktif saat klik dilepas, bukan saat ditekan, supaya bisa diseret ke layar.

## 0.1.1 - 2026-12-23

### Ditambahkan
- File setup Windows dengan uninstaller, shortcut Desktop dan Start Menu.

### Diperbaiki
- Claude Code dipulihkan dari folder awal tab, bukan dari folder tempat ia dijalankan. Akibatnya pertanyaan "Do you trust this folder" muncul lagi untuk folder yang sudah dipercaya.
- History untuk tab Claude yang ditutup kini memakai folder yang benar.

## 0.1.0 - 2026-12-23

Versi pertama.

### Ditambahkan
- Tab bergaya browser: grup otomatis per folder, geser, lipat, ganti nama, buka lagi tab yang ditutup.
- Address bar untuk mencari folder dan tab, pelengkap path, serta bookmark.
- Halaman tab baru dengan folder yang terakhir dipakai.
- Penanda tab yang sedang bekerja dan yang menunggu.
- Pemulihan sesi yang tahan mati listrik, dengan file cadangan dan saklar on/off.
- Pelacakan percakapan Claude Code, termasuk yang dijalankan manual.
- History percakapan Claude Code dan tab yang ditutup.
- Tema interaktif: 11 tema bawaan, editor warna, tema acak, font dan kursor, salin/tempel kode tema.
- Logo dan splash dengan animasi morph.
- Opsi buka otomatis saat Windows nyala.
