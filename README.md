# Kuis Seru IPAS Kelas 4 🎮

Lima game kuis interaktif bergaya kuis langsung untuk IPAS Kelas 4 SD Semester 1. Guru menayangkan soal di proyektor, siswa menjawab dari HP dengan PIN atau QR code.

| Game | Bab | Maskot |
|---|---|---|
| 👀 **Petualangan Pancaindra** | Bab 1 · Pancaindra Manusia | Si Indra |
| 🦋 **Kebun Siklus Hidup** | Bab 2 · Siklus Hidup Makhluk Hidup | Si Kupi |
| ⭐ **Sahabat Sekolah** | Bab 3 · Interaksi Sosial di Sekolah | Si Bintang |
| ⛰️ **Jelajah Bentang Alam** | Bab 4 · Bentang Alam dan Pekerjaan | Si Gugu |
| 🧭 **Misi Detektif Peta** | Bab 5 · Peta | Si Kompi |

Setiap game berisi **20 soal** (± 10 menit): pilihan ganda, benar/salah, dan soal bergambar (mata, telinga, kulit, kupu-kupu, belalang, bunga, bentang alam, peta, kompas). Tiga soal terakhir adalah **soal bonus (poin ×2)**. Setelah setiap soal, maskot memberi penjelasan singkat, lalu muncul klasemen. Permainan ditutup dengan podium juara dan konfeti.

## Server TURN sudah aktif

Kredensial TURN Metered milik Anda sudah diisi di `assets/js/turn-config.js`. Saat halaman guru atau siswa dibuka, game langsung mengambil daftar server TURN, jadi HP di wifi sekolah yang ketat tetap bisa terhubung. Anda tidak perlu mengatur apa pun lagi.

- Di layar guru, status lobi akan menampilkan **"● Siap! … (TURN aktif ✓)"**.
- Di HP siswa, layar "Menghubungkan…" juga menampilkan **TURN aktif ✓**.
- Jika pengambilan TURN sempat gagal, game mencoba lagi sampai 3 kali. Jika tetap gagal, game memakai daftar TURN yang tersimpan dari kunjungan sebelumnya (**TURN aktif (cadangan) ✓**).

## Fitur lain

- **Tanpa server sendiri.** Cukup di-hosting gratis di GitHub Pages.
- **Skor:** jawaban benar bernilai 500–1.000 poin tergantung kecepatan, ditambah bonus beruntun 🔥.
- **Mode Tim (tanpa HP):** kelas dibagi 2–6 tim, lalu guru menandai tim yang menjawab benar.
- **Unduh hasil (CSV)** untuk dibuka di Excel.
- **Suara dan musik** tanpa file audio. Tekan **M** untuk mematikannya.
- **Menyambung ulang otomatis** jika HP siswa terputus, dengan skor tetap.
- Pintasan keyboard layar guru: **Spasi/Enter** = lanjut, **F** = layar penuh, **M** = suara.

---

## 🚀 Cara deploy ke GitHub Pages (langkah demi langkah)

> **Penting:** unggah **semua isi folder** `kuis-ipas4`, bukan hanya satu file. Masalah sebelumnya terjadi karena hanya `turn-config.js` yang diunggah, sementara file lain di situs masih versi lama.

### Cara A: lewat situs GitHub (tanpa perintah, paling mudah)

1. Buka <https://github.com> dan masuk ke akun Anda.
2. Klik tombol **+** di kanan atas, lalu pilih **New repository**.
3. Isi **Repository name** dengan `kuis-ipas4`. Pilih **Public**. Jangan centang pilihan apa pun. Klik **Create repository**.
4. Di halaman repositori yang masih kosong, klik tautan **uploading an existing file**.
5. Buka folder `es/kuis-ipas4` di Finder. Tekan **⌘ + A** untuk memilih semua isinya, lalu **seret ke halaman GitHub**. Isinya:
   - `index.html`, `host.html`, `play.html`, `README.md`, `.nojekyll`
   - folder `assets` (berisi `css`, `js`, `img`, `vendor`)
   - folder `data` (berisi `bab1.js` sampai `bab5.js`)

   Catatan:
   - File `.nojekyll` tersembunyi di Finder. Tekan **⌘ + Shift + .** agar terlihat. File ini boleh terlewat, game tetap jalan.
   - Yang diunggah adalah *isi* folder, bukan folder `kuis-ipas4` itu sendiri.
6. Tunggu sampai semua file selesai terunggah. Daftar di bawah kotak unggah harus memuat file dari folder `assets/js`, `assets/img`, dan `data`. Tulis pesan `Upload kuis IPAS kelas 4`, lalu klik **Commit changes**.
7. Buka tab **Settings**, lalu pilih menu **Pages** di sebelah kiri.
8. Pada **Build and deployment**:
   - **Source:** pilih **Deploy from a branch**.
   - **Branch:** pilih **main** dan folder **/ (root)**, lalu klik **Save**.
9. Tunggu 1–3 menit, lalu muat ulang halaman Pages. Alamat situs akan muncul:
   `https://ahmadgoahead1.github.io/kuis-ipas4/`
10. Periksa hasilnya:
    - Buka alamat itu, pilih satu game, lalu klik **Mulai sebagai guru**.
    - Status lobi harus menampilkan **TURN aktif ✓**.
    - Pindai QR code dengan HP yang memakai **data seluler** (bukan wifi yang sama). Jika nama Anda muncul di lobi, koneksi TURN berhasil.

### Cara B: lewat Terminal (Git)

1. Buat repositori kosong `kuis-ipas4` di GitHub seperti langkah 1–3 Cara A.
2. Jalankan perintah berikut:
   ```bash
   cd /Users/macb/ai/mentoring/socionest/es/kuis-ipas4
   git init -b main
   git add .
   git commit -m "Kuis Seru IPAS Kelas 4: 5 game Bab 1-5 dengan TURN Metered"
   git remote add origin https://github.com/ahmadgoahead1/kuis-ipas4.git
   git push -u origin main
   ```
3. Jika diminta kata sandi, GitHub tidak menerima kata sandi akun. Pakai salah satu cara ini:
   - **Personal Access Token:** buka GitHub → Settings → Developer settings → Personal access tokens.
   - **GitHub CLI:** jalankan `gh auth login` jika `gh` terpasang.
4. Aktifkan Pages seperti langkah 7–10 Cara A.

### Jika situs tidak berubah setelah diperbarui

- Tunggu 1–2 menit, lalu tekan **⌘ + Shift + R** (Mac) atau **Ctrl + F5** (Windows) agar browser memuat ulang tanpa cache.
- Buka tab **Actions** di repositori. Tanda ✅ hijau berarti situs sudah terbit.
- Pastikan semua file ikut diperbarui, bukan hanya satu.

## Memperbarui soal

Soal ada di `data/bab1.js` sampai `data/bab5.js`.

- **Opsi pertama selalu jawaban benar**, karena urutan opsi diacak otomatis saat bermain.
- Soal benar/salah ditulis dengan `tf: true` dan `a: 0` (Benar) atau `a: 1` (Salah).
- Untuk soal bergambar, tulis `pic: "nama"` dengan file gambar di `assets/img/nama.png`.
- Untuk soal bonus, tulis `bonus: true`.

Setelah file diubah:
- **Cara A:** buka file di GitHub, klik ikon pensil ✏️, sunting, lalu klik **Commit changes**.
- **Cara B:** jalankan `git add . && git commit -m "Perbarui soal" && git push`.

## Mengganti kredensial TURN

Jika kuota Metered habis atau kredensial perlu diganti:
1. Di <https://dashboard.metered.ca>, buka **TURN Server → Credentials** dan buat credential baru.
2. Buka `assets/js/turn-config.js`. Ganti `apiKey` dengan **apiKey** credential baru. Jangan pakai Secret Key.
3. Unggah ulang file tersebut (✏️ → tempel → **Commit changes**).

Catatan tentang kredensial:
- `apiKey` bisa dilihat siapa pun yang membuka situs, karena memang harus dikirim ke browser. Metered menyebutnya aman untuk front-end.
- Pantau pemakaian di dashboard Metered. Jika ada pemakaian aneh, hapus credential lama dan buat yang baru.
- TURN tidak menolong jika jaringan memblokir server PeerJS itu sendiri (pesan "Gagal terhubung ke server"). Untuk kasus itu, pakai hotspot HP atau **Mode Tim**.

## Catatan teknis

- File statis saja (HTML, CSS, JS), tanpa *build*. Pustaka [PeerJS](https://peerjs.com) dan [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) disertakan di `assets/vendor/`.
- Maskot dan dekorasi dibuat dengan SVG. Gambar soal diambil dari gambar buku materi IPAS Kelas 4.
- ID PeerJS memakai awalan `kuis-ipas4-socionest-`, jadi tidak bentrok dengan kuis IPA Kelas VII.
