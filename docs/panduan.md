# Panduan lengkap Teachify

Baru pertama kali? Mulai dari [README](../README.md). Tombol di aplikasi berbahasa Inggris, jadi namanya ditulis apa adanya di sini. Di Mac, ganti Ctrl dengan Cmd.

- [Mengenal layar](#mengenal-layar)
- [Menulis](#menulis)
- [Menulis rumus](#menulis-rumus)
- [Warna, stabilo, dan format](#warna-stabilo-dan-format)
- [Memindahkan dan menyalin](#memindahkan-dan-menyalin)
- [Pena](#pena)
- [Laser, kamera, dan mode mengajar](#laser-kamera-dan-mode-mengajar)
- [PDF soal](#pdf-soal)
- [Grafik, bangun, dan gambar](#grafik-bangun-dan-gambar)
- [Kertas dan halaman](#kertas-dan-halaman)
- [Catatan dan cadangan](#catatan-dan-cadangan)
- [Simpan PDF](#simpan-pdf)
- [Rapikan dengan AI](#rapikan-dengan-ai)

## Mengenal layar

Tombol di sisi kiri, dari atas ke bawah. Diamkan kursor di atasnya untuk melihat namanya.

| Tombol | Fungsi |
|---|---|
| Notes | Daftar catatan |
| Write | Mulai menulis di tempat kosong |
| Pen (P) | Coretan bebas, stabilo, penghapus |
| Laser (L) | Penunjuk yang jejaknya memudar |
| Insert | Gambar, grafik, bangun |
| Problem PDF | PDF soal di samping catatan |
| Teaching mode (F) | Layar penuh, hanya kertas |
| More | Judul, jenis kertas, zoom, kamera, mode gelap, Save PDF, Clear |

Panah di kanan bawah untuk pindah halaman. Di halaman terakhir, panahnya berubah menjadi **+** untuk menambah halaman.

## Menulis

- **Klik di tempat kosong**, lalu ketik. **Enter** membuat langkah baru, **Shift+Enter** membuat baris baru di langkah yang sama.
- **Klik tulisan** untuk mengubahnya.
- **Backspace** di langkah kosong kembali ke langkah sebelumnya.
- **Esc** selesai menulis. Tulisannya terpilih dan bisa digeser.

## Menulis rumus

Ketik `/` di awal baris atau setelah spasi, lalu rumusnya. Contoh: `Jadi /x = (8)/(2) = 4`. Satu `/` berlaku sampai akhir baris, dan kata biasa di belakangnya tetap jadi teks: `/x = 4 karena 2x = 8`.

Begitu mengetik `/`, muncul pilihan bentuk rumus. Pilih dengan panah lalu Enter, atau ketik namanya. Isi bagian kosongnya satu per satu dengan **Enter** atau **Tab**.

| Notasi | Ketik | Nama di menu |
|---|---|---|
| Pecahan | `(x + 1)/(2)` | `/pecahan` |
| Pangkat, indeks | `x^2`, `x^(n+1)`, `x_1` | `/pangkat` |
| Akar, akar pangkat n | `sqrt(x)`, `root(3, 8)` | `/akar`, `/akar-n` |
| Limit | `lim(x->0) sin(x)/x`, `x->inf` | `/limit` |
| Integral | `int x^2 dx`, `int(0,1) x^2 dx` | `/integral`, `/integral-tentu` |
| Turunan | `d/dx (x^2)`, `dy/dx`, `f'(x)` | `/turunan`, `/turunan-kedua` |
| Turunan parsial | `partial f/partial x` | `/parsial` |
| Sigma | `sum(i=1,n) i^2` | `/sigma` |
| Trigonometri, logaritma | `sin^2 x`, `log_2(8)`, `ln(x)` | `/log` |
| Nilai mutlak | `\|x\|` | `/mutlak` |
| Matriks | `[[1, 2], [3, 4]]` | `/matriks` |
| Vektor | `vec(AB)` | `/vektor` |
| Persamaan | `ax + b = c` | `/linear`, `/kuadrat` |

Nama Inggrisnya, misalnya `/fraction`, juga bisa.

**Simbol:** `*` jadi ×, `<=` jadi ≤, `>=` jadi ≥, `!=` jadi ≠, `+-` jadi ±, `->` jadi →, `pi` jadi π, `inf` jadi ∞. Huruf Yunani ditulis namanya, misalnya `alpha` atau `theta`.

**LaTeX** seperti `\frac{1}{2}` atau `$x^2$` langsung dikenali, tanpa `/`.

## Warna, stabilo, dan format

Blok sebagian teks atau rumus. Muncul bilah kecil berisi warna, stabilo, dan tebal. Pilihan lengkapnya ada di **klik kanan**.

| Tombol | Fungsi |
|---|---|
| Ctrl+B, Ctrl+I, Ctrl+U | Tebal, miring, garis bawah |
| Alt+Shift+1 sampai 5 | Merah, biru, hijau, oranye, ungu |
| Alt+Shift+0 | Kembali ke warna biasa |
| Alt+Shift+H | Stabilo |

Saat baris diedit, format terlihat sebagai penanda seperti `**tebal**` atau `{red:x = 4}`. Penandanya hilang begitu selesai menulis.

## Memindahkan dan menyalin

- **Tulisan:** tekan Esc, lalu geser. Tombol panah menggeser satu kotak, Shift+panah empat kotak.
- **Grafik dan gambar:** geser lewat pegangan di kirinya, ubah ukuran dari sudut kanan bawah.
- **Beberapa sekaligus:** Shift+klik. Saat menulis, Ctrl+A memilih semua baris tulisan itu; tekan sekali lagi untuk memilih semuanya di halaman.
- **Ctrl+C, Ctrl+X, Ctrl+V** menyalin, memotong, dan menempel di posisi kursor, juga ke halaman lain.
- **Delete** menghapus. **Ctrl+Z** mengurungkan, **Ctrl+Shift+Z** mengulangi.

## Pena

Tekan **P**. Coretan di kertas menjadi bagian dari catatan dan ikut ke Save PDF. Pena juga bisa dipakai [di PDF soal](#pdf-soal).

- Panah di bawah panel membuka pilihan lain: warna tambahan, garis tebal, penghalus goresan, perapi bentuk, dan hapus semua coretan.
- **Bentuk rapi:** gambar garis, lingkaran, segitiga, atau kotak, lalu tahan sekitar setengah detik sebelum diangkat.
- **Undo** dan **Redo** ada di panel, atau tekan Ctrl+Z dan Ctrl+Shift+Z. Berlaku juga untuk coretan di PDF.
- **E** untuk penghapus. Ujung penghapus di stylus juga berfungsi.
- Panelnya bisa digeser lewat garis kecil di atasnya. Klik dua kali garis itu untuk mengembalikan.
- **Esc** atau **P** mematikan pena.

## Laser, kamera, dan mode mengajar

- **Laser (L):** titik mengikuti kursor. Tahan dan geser untuk meninggalkan jejak yang memudar dalam satu detik. Bisa dipakai di atas PDF.
- **Mode mengajar (F):** layar penuh. Pindah halaman dengan panah kiri dan kanan. Dekatkan kursor ke tepi kiri untuk memunculkan tombol. **Esc** atau **F** untuk keluar.
- **Kamera:** ada di More. Geser bulatannya untuk memindah, tarik sudutnya untuk mengubah ukuran. Browser akan meminta izin kamera. Tidak ada yang direkam.

## PDF soal

Klik **Problem PDF** atau jatuhkan file PDF ke jendela.

- Geser garis tengah untuk mengatur lebar, klik dua kali untuk membagi rata.
- Perbesar dengan tombolnya, atau Ctrl+scroll.
- PDF disimpan bersama catatannya, jadi terbuka lagi di sesi berikutnya.
- **Mencoret PDF:** tekan **P**, lalu coret langsung di soal. Pena, stabilo, penghapus, dan perapi bentuk bekerja sama seperti di kertas. Selama pena aktif, geser halaman PDF dengan scroll, atau tahan Spasi lalu geser.
- Coretan tersimpan di catatan. File PDF aslinya tidak berubah, dan coretan di PDF tidak ikut ke Save PDF.
- Kalau PDF diganti, coretannya disembunyikan dan muncul lagi saat PDF yang sama dibuka.
- Untuk menghapus semua coretan di satu halaman PDF, buka panah di bawah panel pena, lalu pilih **Clear pen strokes on this PDF page**.

## Grafik, bangun, dan gambar

Klik **Insert**.

- **Graph:** linear, kuadrat, atau sinus. Isi koefisien a, b, dan c.
- **Shape:** persegi, segitiga, lingkaran, kubus, bola, tabung.
- **Picture:** pilih file, atau tempel dengan Ctrl+V. Maksimal 25 MB per gambar.

## Kertas dan halaman

Semua ada di **More**, dan berlaku untuk satu catatan. Catatan baru mengikuti pilihan terakhir.

- **Arah:** mendatar (pas untuk share screen) atau tegak (seperti A4).
- **Pola:** kotak, titik, garis, polos. **Warna:** putih atau pasir.
- **Book** berhalaman, **Board** satu lembar luas. Isinya terpisah.
- **Zoom:** Ctrl+scroll atau cubit di touchpad. Tahan Spasi lalu geser untuk memindah pandangan. Klik angka persen untuk kembali pas di layar.

## Catatan dan cadangan

Klik **Notes**. Tombol **+** membuat catatan baru. Titik tiga di tiap catatan berisi Rename, Duplicate, dan Delete.

Catatan tersimpan otomatis di `Documents/Teachify`. Lokasi pastinya tertulis di jendela hitam, di baris `Notes:`.

```
Documents/Teachify/
  2026-12-23 Persamaan kuadrat/
    note.json       isi catatan
    problem.pdf     PDF soalnya
    images/         gambar
    history/        versi lama
  Trash/            yang dihapus
```

- **Cadangan:** salin folder `Teachify` ke tempat lain. **Pindah komputer:** salin ke `Documents` di komputer baru.
- **Mengosongkan Trash:** hapus sendiri isi folder `Trash`. Teachify tidak pernah menghapusnya.
- **Mengembalikan versi lama:** buka catatan lain dulu di Teachify, lalu salin satu file dari `history` menimpa `note.json`. Versi lama disimpan sekitar tiap 10 menit, paling banyak 40.
- **Kalau jendela hitam tertutup saat mengajar:** tulisanmu tetap aman di browser, dan masuk ke folder begitu Teachify dibuka lagi.
- **Kalau catatan yang sama berubah di dua browser:** tidak ada yang ditimpa. Versi di layar menjadi catatan baru berakhiran "copy".

## Simpan PDF

Klik **Save PDF** di More, atau Ctrl+P. Di jendela cetak, pilih **Save as PDF**. PDF selalu terang walau kamu memakai mode gelap. Warna dan pola kertas ikut kalau **Background graphics** dicentang.

## Rapikan dengan AI

Opsional. Klik kanan sebuah tulisan setelah menekan Esc, lalu pilih **Tidy up with AI**. AI merapikan notasi dan menambah penjelasan singkat, tanpa melanjutkan hitungan. Periksa lagi hasilnya; Ctrl+Z mengembalikan tulisan semula.

Fitur ini butuh kunci API dari penyedia AI, dan biasanya berbayar sesuai pemakaian. Jalankan dari terminal, di folder Teachify:

**Mac dan Linux**

```
pip install anthropic
export ANTHROPIC_API_KEY=isi-dengan-kuncimu
python3 serve.py --open
```

**Windows (Command Prompt)**

```
py -m pip install anthropic
set ANTHROPIC_API_KEY=isi-dengan-kuncimu
py serve.py --open
```

Penyedia lain dengan format OpenAI juga bisa, tanpa memasang apa pun. Isi `TEACHIFY_AI_URL` (alamat dasarnya, misalnya berakhiran `/v1`), `TEACHIFY_AI_KEY`, dan `TEACHIFY_MODEL`.

Kunci API hanya dibaca oleh program di komputermu dan tidak pernah masuk ke browser. Jangan pernah membagikannya.
