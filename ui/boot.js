// Pasang warna tema terakhir sebelum gambar pertama, supaya splash tidak berkedip ganti warna.
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.themeVars || '{}'))) document.documentElement.style.setProperty(k, v);
} catch { /* pakai warna bawaan */ }
