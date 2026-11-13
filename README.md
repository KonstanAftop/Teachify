# Teachify — prototipe lokal

Jalankan `python3 -m http.server 5173 --directory dist`, lalu buka http://localhost:5173.

- Buku grid menyusun blok berurutan; papan bebas mendukung drag blok dan zoom. Kanvas awal 3000 × 2400 dan bertambah ketika blok digeser ke tepi; belum infinite canvas penuh.
- Mode buku: klik tulisan untuk edit langsung, Enter membuat langkah berikutnya, Shift+Enter membuat baris baru, dan perubahan tersimpan otomatis. Ketik `/` lalu pilih template dengan panah dan Enter. Backspace pada langkah kosong kembali ke langkah sebelumnya.
- Mode papan bebas masih menggunakan dialog. Persamaan: `/linear`, `/kuadrat`, `/pecahan`, `/math`. Tab berpindah placeholder, Ctrl/Cmd+Enter menyimpan. Format sederhana: `x^2`, `(a)/(b)`, `sqrt(x)`; belum editor LaTeX lengkap.
- Tempel gambar menggunakan Ctrl/Cmd+V atau tombol Gambar soal (maksimal 5 MB per gambar).
- Grafik linear, kuadrat, sinus dengan koefisien; rentang sumbu tetap −8 sampai 8.
- Bangun datar dan ruang berupa ilustrasi statis.
- Catatan disimpan di localStorage. Simpan salinan mengunduh JSON; impor belum tersedia.
- AI belum terhubung. Tidak ada backend atau publikasi hosting.

Verifikasi: `node --check dist/app.js` lulus. Chrome: pengisian template linear menggunakan Tab, penambahan persamaan, dan penambahan grafik berhasil. Upload/paste gambar, drag, reload persistence, dan tampilan mobile belum diuji end-to-end.

Verifikasi editor langsung: Chrome berhasil menjalankan tiga langkah lanjutan hingga `x = 4` tanpa klik tambahan, serta `/pec` → Enter → isi pembilang → Tab → isi penyebut → Enter.

## Buku berhalaman

Mode buku sekarang memakai halaman 780 × 1050. Klik area kosong untuk membuat kotak pembahasan; Enter menambah langkah dalam kotak yang sama. Geser melalui pegangan di atas kotak, ubah lebar melalui sudut kanan bawah, dan gunakan pilihan halaman pada kotak untuk memindahkannya antarhalaman. Gambar memakai ukuran proporsional terhadap lebar kotak. Tombol Tambah halaman berada setelah halaman terakhir.

Catatan lama dimigrasikan tanpa menghapus isi. Halaman, posisi, dan ukuran disimpan lokal. Jika kotak mencapai batas halaman, tombol lanjut membuat kotak lanjutan; isi lama tidak dibagi otomatis. Kotak yang terlalu panjang tetap bisa digulir.

Verifikasi Chrome: tambah halaman kedua, menulis dua langkah dalam satu kotak, drag posisi, resize lebar, serta refresh mempertahankan isi/posisi/ukuran. Alur paste gambar dan pemindahan antarhalaman belum diuji end-to-end pada versi ini.

## Layout fokus

Header atas dan toolbar mengambang dihapus; judul, mode, alat, zoom, ekspor, dan bantuan Pintasan ditempatkan di sidebar ringkas. Palet netral charcoal/abu-abu. Saat mengedit, hanya teks input yang tampil; setelah blur, notasi dirender. Petunjuk kosong disembunyikan hingga hover/fokus. Buku menyesuaikan zoom awal terhadap lebar ruang yang tersedia.

QA browser: layout baru, kontrol Pintasan buka/tutup, dan pergantian input pecahan ke hasil format tanpa pratinjau ganda telah diperiksa. Penilaian: ruang vertikal dan keterbacaan membaik; klik kertas masih mudah membuat kotak kosong tak sengaja, dan pengaturan posisi tetap manual. Belum merupakan pengujian usability dengan pengguna atau QA mobile lengkap.

## Interaksi objek

Buku: klik dua kali kertas membuat kotak, klik tulisan mengedit, Esc memilih kotak. Ctrl/Cmd+C dan V menyalin/menempel kotak terpilih, Delete/Backspace menghapusnya. Saat fokus di input, shortcut teks tetap native. Ctrl/Cmd+Z dan Shift+Z melakukan undo/redo papan di luar input (riwayat sesi, maksimal 80 perubahan; reset saat refresh). Kotak kosong dibuang saat fokus keluar; kotak berisi tidak dihapus. Posisi/lebar snap ke grid 24px saat drag selesai. Fokus tulisan terakhir dipulihkan setelah memasukkan gambar atau visualisasi. Tombol Duplikat/Edit/Hapus di papan bebas dihapus; double click teks membuka editor.

QA Chrome: salin/tempel kotak, Delete, undo, redo, dan pembersihan kotak kosong saat fokus keluar berhasil. Snap, pemulihan fokus setelah upload, dan shortcut objek mode papan bebas belum diuji end-to-end pada revisi ini.
