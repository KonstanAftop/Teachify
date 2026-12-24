<p align="center"><img src="app/favicon.svg" width="72" alt=""></p>
<h1 align="center">Teachify</h1>
<p align="center">Papan tulis matematika untuk guru dan tutor yang mengajar lewat share screen.<br>Cukup keyboard. Tidak perlu stylus.</p>

![Halaman Teachify berisi penyelesaian soal persamaan kuadrat, lengkap dengan grafik dan coretan pena](docs/gambar/halaman.png)

Menulis pecahan, akar, atau integral dengan mouse itu merepotkan. Di Teachify, rumus diketik seperti biasa dan langsung tampil rapi seperti di buku pelajaran, tepat di depan siswa.

- **Gratis dan jalan di komputer sendiri.** Tanpa akun, tanpa langganan.
- **Bisa tanpa internet** setelah terpasang. Hanya fitur AI yang butuh internet, dan itu opsional.
- **Catatan jadi milikmu.** Semuanya tersimpan sebagai folder biasa di komputermu.

**Isi halaman ini:** [Cara memasang](#cara-memasang) · [Pelajaran pertama](#pelajaran-pertama-dalam-2-menit) · [Fitur](#fitur) · [Pintasan](#pintasan-keyboard) · [Tanya jawab](#tanya-jawab)

## Cara memasang

Cukup sekali, sekitar 5 menit. Tidak perlu bisa coding.

### 1. Unduh Teachify

Di bagian atas halaman GitHub ini, klik tombol hijau **Code**, lalu **Download ZIP**. Setelah selesai, **ekstrak dulu** file ZIP-nya (di Windows: klik kanan, lalu **Extract All**). Simpan foldernya di tempat yang mudah dicari, misalnya di Documents.

### 2. Pasang Python

Python adalah program gratis yang menjalankan Teachify. Unduh di [python.org/downloads](https://www.python.org/downloads/), lalu pasang seperti program lain.

> **Windows:** di layar pertama pemasangan, centang **Add python.exe to PATH** sebelum menekan Install.

Linux biasanya sudah punya Python, jadi langkah ini bisa dilewati.

### 3. Buka Teachify

Buka folder Teachify, lalu klik dua kali file sesuai komputermu:

| Komputer | File |
|---|---|
| Windows | `Start Teachify (Windows).bat` |
| Mac | `Start Teachify (Mac).command` |
| Linux | `Start Teachify (Linux).sh` |

Teachify terbuka di browser. Ada juga jendela hitam berisi tulisan: **biarkan terbuka selama mengajar**, karena itulah yang menjalankan Teachify. Kalau sudah selesai, tutup saja jendelanya.

Besok-besok cukup ulangi langkah 3.

<details>
<summary><b>Muncul peringatan keamanan?</b></summary>

Wajar, karena file ini diunduh dari internet dan bukan dari toko aplikasi.

- **Windows** ("Windows protected your PC"): klik **More info**, lalu **Run anyway**.
- **Mac** ("cannot be opened"): buka **System Settings**, **Privacy & Security**, gulir ke bawah, lalu klik **Open Anyway**. Di macOS lama: klik kanan filenya, lalu **Open**.
- **Linux**: kalau yang terbuka malah editor teks, klik kanan filenya lalu pilih **Run as a Program**.
</details>

<details>
<summary><b>Lebih suka lewat terminal?</b></summary>

```
python3 serve.py
```

Lalu buka http://localhost:5173 di browser. Di Windows perintahnya `py serve.py`.
</details>

## Pelajaran pertama dalam 2 menit

1. **Klik di mana saja** di kertas, lalu ketik: `Tentukan nilai dari`
2. Untuk menulis rumus, **ketik garis miring `/`**, lalu rumusnya: `/2x + 3 = 11`
3. Tekan **Enter** untuk pindah ke langkah berikutnya. Garis miringnya hilang dan rumusnya tampil rapi.
4. Tekan **Esc** kalau sudah selesai menulis. Setelah itu tulisannya bisa digeser.
5. Tekan **F** untuk mode mengajar: kertas memenuhi layar, siap dibagikan ke siswa.

Tidak ada tombol simpan. Semua tersimpan otomatis.

## Fitur

### Rumus tanpa ribet

Ketik `/` dan pilih bentuknya: pecahan, akar, limit, integral, sigma, matriks, dan lainnya. Isi kotak-kotaknya sambil menekan **Enter**.

![Menu rumus yang muncul setelah mengetik garis miring](docs/gambar/menu-rumus.png)

Atau ketik langsung. Hasilnya terlihat di bawah baris selama kamu mengetik.

![Limit diketik sebagai teks biasa, dengan hasil rumusnya tampil di bawah](docs/gambar/menulis.png)

| Yang diketik | Yang tampil |
|---|---|
| `/x^2 - 4x + 3 = 0` | $x^2 - 4x + 3 = 0$ |
| `/(x + 1)/(2)` | $\frac{x+1}{2}$ |
| `/sqrt(16) = 4` | $\sqrt{16} = 4$ |
| `/lim(x->0) sin(x)/x` | $\lim_{x \to 0} \frac{\sin x}{x}$ |
| `/int(0,1) x^2 dx` | $\int_0^1 x^2\,dx$ |

Daftar lengkapnya ada di [panduan](docs/panduan.md#menulis-rumus). Kalau kamu biasa memakai LaTeX, itu juga bisa langsung ditempel.

### PDF soal di samping catatan

Jatuhkan file PDF ke jendela Teachify. Soal di kiri, pembahasan di kanan, dan garis tengahnya bisa digeser. Tekan **P** untuk melingkari atau menandai soal langsung di PDF-nya.

![Lembar soal PDF dengan coretan pena dan stabilo di kiri, dan catatan pembahasan di kanan](docs/gambar/pdf-soal.png)

### Mode mengajar dan laser

Tekan **F** supaya hanya kertas yang terlihat, dan **L** untuk laser. Tahan tombol mouse dan geser: jejaknya memudar sendiri, jadi catatan tetap bersih.

![Mode mengajar layar penuh dengan laser merah menggarisbawahi jawaban](docs/gambar/mengajar.png)

### Pena, stabilo, dan penghapus

Tekan **P** untuk mencoret bebas dengan mouse, pen tablet, atau stylus, di kertas maupun di PDF soal. Gambar lingkaran atau garis lalu **tahan sebentar**, dan bentuknya otomatis jadi rapi.

![Panel pena berisi pilihan warna, ukuran, stabilo, dan penghapus](docs/gambar/pena.png)

### Grafik, bangun, dan gambar

Tombol **+** menambahkan grafik fungsi (linear, kuadrat, sinus), bangun datar dan ruang, atau gambar. Tangkapan layar soal bisa langsung ditempel dengan **Ctrl+V**.

### Kertas sesuai selera

Kotak, titik, garis, atau polos. Putih atau jingga pasir. Mendatar atau tegak. Semuanya ada di tombol titik tiga.

![Kertas jingga pasir berpola titik, dengan menu pilihan kertas terbuka](docs/gambar/kertas.png)

### Satu catatan untuk tiap sesi

Buat catatan baru untuk tiap murid atau pertemuan, lalu cari lagi kapan saja. Yang terhapus masih ada di **Trash**.

![Daftar catatan di sisi kiri](docs/gambar/catatan.png)

### Dan lainnya

- **Simpan PDF** untuk dibagikan ke siswa setelah kelas.
- **Kamera**: wajahmu tampil dalam bulatan kecil di atas kertas. Tidak direkam.
- **Mode gelap** untuk mengajar malam hari.
- **Papan bebas**: satu lembar luas tanpa halaman.
- **Rapikan dengan AI** (opsional): merapikan notasi dan menambah penjelasan singkat. Perlu kunci API berbayar, lihat [cara memasangnya](docs/panduan.md#rapikan-dengan-ai).

![Teachify dalam mode gelap](docs/gambar/gelap.png)

## Pintasan keyboard

Di Mac, ganti Ctrl dengan Cmd.

| Tombol | Fungsi |
|---|---|
| `/` | Mulai menulis rumus |
| Enter | Langkah berikutnya |
| Esc | Selesai menulis, atau matikan alat |
| F | Mode mengajar |
| P, E, L | Pena, penghapus, laser |
| Page Up, Page Down | Pindah halaman |
| Ctrl+Z | Urungkan |
| Ctrl+A, lalu Delete | Hapus semua baris tulisan. Ctrl+A dua kali: semua isi halaman |
| Ctrl+B, Ctrl+I, Ctrl+U | Tebal, miring, garis bawah |
| Ctrl+P | Simpan PDF |

Selengkapnya ada di [panduan lengkap](docs/panduan.md).

## Tanya jawab

**Di mana catatan saya disimpan?**
Di folder `Teachify` di dalam `Documents`. Satu catatan, satu folder. Untuk membuat cadangan, salin saja folder itu ke flashdisk atau Google Drive.

**Apakah siswa perlu memasang Teachify?**
Tidak. Siswa cukup melihat layarmu lewat Zoom, Google Meet, atau sejenisnya. Setelah kelas, kirimkan PDF-nya.

**Halamannya tidak terbuka atau tidak bisa dimuat.**
Pastikan jendela hitamnya masih terbuka. Kalau sudah tertutup, klik dua kali lagi file Start Teachify.

**Bisa dipakai di HP atau tablet?**
Teachify dibuat untuk laptop atau komputer, dan paling cocok dengan Chrome atau Edge.

**Apakah data saya dikirim ke internet?**
Tidak. Satu-satunya pengecualian adalah tombol AI: judul catatan dan tulisan yang kamu pilih dikirim ke penyedia AI, dan hanya saat kamu menekannya.

**Bagaimana memperbarui Teachify?**
Unduh ZIP terbaru dan ganti folder aplikasinya. Catatanmu aman karena disimpan di folder lain.

## Untuk pengembang

HTML, CSS, dan JavaScript biasa, ditambah server Python kecil tanpa dependensi dan tanpa proses build. Susunan kode dan cara menjalankan tes ada di [docs/pengembang.md](docs/pengembang.md).

## Lisensi

Teachify berlisensi [MIT](LICENSE): bebas dipakai, diubah, dan dibagikan, asalkan keterangan lisensinya tetap disertakan.

Teachify memakai [KaTeX](https://katex.org) (MIT), [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0), dan font [Geist](https://vercel.com/font) (OFL 1.1). Lisensinya masing-masing ada di `app/vendor`.
