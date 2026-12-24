# Untuk pengembang

Tanpa build dan tanpa dependensi. Butuh Python 3.9 atau lebih baru.

```
python3 serve.py          # http://localhost:5173
python3 -m unittest       # tes server dan folder catatan, di folder sementara
```

Browser tidak menyimpan cache, jadi perubahan di `app/` terlihat setelah refresh. Perubahan di `server/` perlu dijalankan ulang.

**Saat mencoba-coba, pakai folder catatan terpisah** supaya catatan asli tidak tersentuh:

```
TEACHIFY_PORT=5180 TEACHIFY_NOTES=/tmp/catatan-uji python3 serve.py
```

## Susunan

```
serve.py            menjalankan server
server/
  web.py            file aplikasi, rute /api/notes dan /api/ai
  notes.py          folder catatan: simpan, versi lama, Trash
  ai.py             "Tidy up with AI"
app/
  index.html
  css/base.css      kertas, tulisan, dialog, cetak
  css/shell.css     tombol, panel, warna, pola kertas, layar pembuka
  js/               lihat di bawah
  vendor/           KaTeX, PDF.js, font Geist
tests/              tes server
docs/               panduan dan gambar
```

## JavaScript

Skrip biasa yang berbagi variabel global. **Urutannya di `index.html` penting.**

| Bagian | File |
|---|---|
| Data | `state` (catatan yang terbuka, simpan di browser), `notes` (folder catatan), `tabs` (beberapa tab), `images` |
| Rumus dan teks | `math` (sintaks ke LaTeX), `inline-marks` (warna dan format per huruf), `text-format`, `line-editor` (baris tulis dan menu `/`) |
| Kertas | `pages` (halaman, migrasi catatan lama), `auto-width` (lebar tulisan), `boxes` (menggambar dan memindahkan isi), `figures`, `selection` (pilihan, undo, salin) |
| Pena | `pen`, `pen-strokes`, `pen-shapes`, `pdf-ink` (coretan di PDF soal) |
| Mengajar | `laser`, `camera`, `tool-panels`, `problem-pdf` |
| Tampilan | `shell` (tombol, menu, mode mengajar, pesan), `context-menu`, `navigation` (zoom, geser), `theme`, `clear`, `pdf-export`, `splash` |
| Mulai | `start` (gambar pertama kali), `startup` (muat gambar dan folder catatan) |

## Yang perlu diketahui

- **Dua tempat simpan.** Catatan yang terbuka ada di localStorage (`teachify-prototype-v1`), gambar dan PDF di IndexedDB. `notes.js` menyalin semuanya ke folder lewat server. Nama kunci itu jangan diubah, supaya catatan lama tetap terbaca.
- **Konflik.** Setiap simpan menyertakan nomor versi (`base`). Kalau tidak cocok, server menjawab 409 dan catatan di layar menjadi salinan baru.
- **Coretan di PDF** ada di `docs.pdf.ink`, dalam satuan titik PDF. Setiap goresan menyimpan sidik jari PDF-nya (`pdf`), jadi hanya tampil di PDF yang sama.
- **Kertas** memakai kisi 24 px dan huruf 21 px. Halaman 1280 × 720 atau 768 × 1080.
- **Penanda** `{merah:...}` dan `{stabilo-kuning:...}` dari versi lama masih dibaca; yang ditulis sekarang versi Inggrisnya.
- **Keamanan.** Server hanya mendengarkan di 127.0.0.1 serta memeriksa Host dan Origin. Isi catatan harus lewat `escapeHtml` sebelum masuk ke `innerHTML`, karena catatan bisa berasal dari orang lain.
- **Teks antarmuka** berbahasa Inggris: satu kalimat pendek, tanpa emoji.

## Pengaturan

| Variabel | Fungsi |
|---|---|
| `TEACHIFY_PORT` | Port selain 5173 |
| `TEACHIFY_NOTES` | Lokasi folder catatan |
| `ANTHROPIC_API_KEY` | AI lewat Anthropic API (`pip install anthropic`) |
| `TEACHIFY_AI_URL`, `TEACHIFY_AI_KEY` | AI lewat gateway berformat OpenAI |
| `TEACHIFY_MODEL` | Nama model |

## Belum diuji

Stylus dan webcam asli, Firefox dan Safari, layar sentuh, serta file pembuka di Windows dan Mac.
