# Google Drive dan rekaman layar — 1.6.0

Semua pengaturan ada di popup toolbar. Drive dan rekaman layar opsional. Tanpa Drive, log tetap tersimpan lokal dan diunduh saat selesai. Tidak ada backend, halaman setting, akun extension, atau kode dosen.

## Koneksi Google Drive

1. Tempel link folder tujuan, termasuk folder dosen yang dibagikan dengan izin upload.
2. Tekan **Cek koneksi**, pilih akun Google dan setujui izin. Tidak ada pemilih folder kedua.
3. Tunggu indikator hijau. Detail tersedia melalui hover/fokus indikator; saat terhubung tombol berubah menjadi **Disconnect / Putuskan**.
4. Jika gagal, periksa akun, link dan izin upload, lalu coba kembali. Kosongkan URL lalu Cek koneksi untuk memilih lokal saja.

Produksi meminta `https://www.googleapis.com/auth/drive.file` dan `https://www.googleapis.com/auth/drive.appfolder`. Google dapat mengembalikan alias `drive.appdata`. Token harus memuat pasangan ini tanpa izin tambahan; token lama Drive penuh atau file-only tidak dipakai untuk request. Update tidak otomatis mencabut grant lama. Putuskan menghapus token lokal lalu meminta pencabutan izin; gunakan Kelola akses Google bila pencabutan gagal.

`drive.file` membatasi akses ke item yang tersedia bagi aplikasi dan file yang dibuatnya. `drive.appfolder` berhubungan dengan ruang konfigurasi internal aplikasi, **bukan** izin membaca folder dosen atau seluruh Drive. Pemeriksaan fallback mengecek akses appDataFolder tanpa nama/isi file dan tanpa menyimpan data ujian di sana. Kombinasi ini tidak menjamin semua folder/akun dapat ditulisi; izin folder dan kebijakan Google/Workspace tetap berlaku.

### Pemeriksaan dummy dan pembersihan

Metadata root yang dapat dibaca diperiksa ID, jenis, status Sampah dan kemampuan menambah file. Bila Google mengembalikan metadata tidak tersedia, extension mencoba alur tulis eksplisit ke **ID pada link yang sama**; GET 404 tidak otomatis dianggap larangan menambah file.

Fallback membuat subfolder dan JSON dummy bernama unik, membaca ulang metadata/induk dan isi JSON. Dummy berisi data uji tetap, bukan identitas, log atau video ujian. Jika `parents` tidak dikembalikan, query dengan induk tersebut harus menemukan ID yang sama. Respons create saja belum cukup untuk status terhubung. Tidak ada fallback upload ujian ke My Drive atau root lain.

Setelah upload/readback berhasil, file dummy dipindahkan ke **Sampah**, lalu subfolder dummy yang tidak memiliki anak terlihat lain. Hanya ID dummy terverifikasi yang ditargetkan; folder dosen tidak dihapus, dan tidak ada permanent DELETE. Query `drive.file` hanya menampilkan item yang tersedia bagi aplikasi. Status hijau dan Mulai ujian dengan Drive menunggu cleanup terkonfirmasi. Jika jaringan/izin menolak pembersihan, ID dan progres tetap lokal; Cek koneksi berikutnya melanjutkannya sebelum membuat dummy baru. Artefak percobaan yang belum terverifikasi tidak dihapus otomatis.

Menutup popup tidak menghentikan pemeriksaan. Setelah restart/token kedaluwarsa, hubungkan Google kembali. Laporan koneksi tanpa token tersedia pada Log Sesi ketika ada kegagalan; jangan mempublikasikan ID folder pribadi tanpa meninjau isinya.

### Folder peserta dan upload

File ujian baru dikirim **setelah sesi berakhir**, ke subfolder **Nama Lengkap - ID**. Extension memverifikasi folder app-visible yang namanya sama, atau membuatnya dengan ID yang sudah direservasi lokal. Pencarian tidak menjamin semua folder lama terlihat. Folder dengan nama sama yang tidak tersedia bagi aplikasi dapat tetap terpisah.

JSON, CSV dan WebM yang tersedia masuk antrean IndexedDB. ID file/reservasi, offset resumable, respons dan error disimpan untuk retry. Upload 8 MiB per chunk; hanya konfirmasi server yang menandai terkirim. Respons hilang tidak langsung membuat file baru. Antrean versi lama dipertahankan; error akses ditampilkan, bukan disembunyikan dengan menghapus antrean atau mengganti ID file yang sudah terkonfirmasi.

Drive aktif menonaktifkan unduhan otomatis. Kegagalan upload tidak memicu unduhan diam-diam; tekan **Send / Retry** pada sesi yang sama setelah tersambung lagi. Pengiriman/unduhan tidak menghapus data lokal. Anggota folder tujuan dapat melihat file yang dikirim.

## Konfigurasi OAuth pengelola

- Gunakan OAuth client **Web application** dengan Google Drive API aktif. Tidak perlu Picker API, API key, client secret, server atau program pendamping.
- Isi Client ID publik dalam `.env`; lihat [.env.example](.env.example). Client ID boleh sama untuk kedua browser bila semua callback terdaftar pada client tersebut.
- Authorized redirect URIs harus cocok persis. Chrome Store memakai `https://ichapodaekaabhehfbiddldjnikiddbk.chromiumapp.org/`. Instalasi unpacked dapat mempunyai ID lain.
- Firefox menggunakan `http://127.0.0.1/mozoauth2/...` yang ditangkap identity API tanpa server localhost. ID add-on tetap dipertahankan. Ambil nilai efektif dengan [helper diagnostik](DEVELOPMENT.md).
- `build:release` mengabaikan override callback pengembangan dalam `.env` dan memakai runtime identity. Build per browser tetap mendukung override untuk pengujian.
- Token hanya ada di storage.session, tidak diekspor; tidak ada refresh token. Browser restart atau expiry memerlukan koneksi ulang. Request langsung lewat HTTPS ke Google.
- Firefox meminta persetujuan transmisi empat kategori data opsional sebelum Drive. Menolak atau mencabutnya tidak menghentikan log lokal.

Scope dan deklarasi Data Access/consent harus sesuai paket yang diterbitkan. Menyiapkan paket produksi tidak berarti Google menyetujui pengajuan OAuth. Riwayat review dan hal yang masih perlu diperiksa ada di [GOOGLE-REVIEW.md](GOOGLE-REVIEW.md).

### Uji migrasi drive.file

1. Gunakan akun dan folder dummy; akhiri sesi aktif dan amankan log lama sebelum mengganti instalasi.
2. Build/pasang versi 1.6.0. Pastikan Client ID dan callback instalasinya benar. Grant/token lama mungkin memerlukan koneksi ulang; jangan menghapus data extension untuk memperbaiki OAuth.
3. Cek koneksi ke folder milik sendiri dan folder dosen dengan akun lain yang berwenang. Periksa izin yang diminta hanya pasangan terbatas di atas, tanpa Picker atau Drive penuh.
4. Bila fallback dipakai, pastikan dummy terunggah, terbaca kembali dan masuk Sampah sebelum hijau/Mulai ujian. Uji gagal cleanup dan retry; folder dosen serta file lain harus tetap utuh.
5. Uji Viewer, akun salah, URL salah, pembatalan login, internet putus, API nonaktif dan policy Workspace. Status gagal harus jelas, data lokal tetap ada. Jangan berasumsi folder publik dapat ditulisi tanpa OAuth.
6. Buat sesi pendek, akhiri, periksa JSON/CSV dan video opsional pada Nama - ID; retry sesi sama tidak boleh membuat duplikat. Restart lalu reconnect dan coba antrean yang sama.
7. Ulangi Chrome dan Firefox pada OS sasaran. Hasil uji otomatis dan bagian yang belum diverifikasi tersedia di [TESTING.md](TESTING.md).

### Kendala umum

- **redirect_uri_mismatch**: periksa URI persis pada OAuth client yang sama dengan Client ID paket; bukan sekadar domain homepage. Pesan pembatalan umum bukan bukti mismatch. Popup menampilkan diagnosis aman tanpa teks/token provider.
- **HTTP 403**: dapat berarti Drive API belum aktif, izin kurang, policy Workspace, quota atau penyimpanan penuh. Periksa indikator dan laporan; jangan langsung menebak masalah folder.
- **Cleanup tertunda**: hubungkan kembali dengan akun yang membuat dummy lalu Cek koneksi lagi. Artefak dipindahkan ke Sampah, bukan dihapus permanen. Mode lokal tetap tersedia dengan menonaktifkan tujuan Drive.
- **Antrean lama tidak dapat diakses**: pertahankan data, periksa akun/grant/tujuan dan retry; jangan membuat sesi baru untuk mengganti file yang belum terkirim.

## Rekaman seluruh monitor

Checkbox hanya menyimpan pilihan. Izin baru diminta saat **Mulai ujian**. Sumber harus terverifikasi sebagai satu monitor penuh; tab, jendela aplikasi, sumber tidak diketahui atau pembatalan ditolak sebelum sesi dibuat. Setelah izin, hitung mundur 3, 2, 1 tampil di tengah tab web aktif. Log dan video dimulai sesudahnya. Halaman internal browser atau halaman yang menolak overlay meminta tab web biasa. Overlay bukan jendela di atas desktop/aplikasi lain.

Timer HH:MM:SS di Log Sesi dihitung dari waktu mulai video tersimpan, tetap benar setelah popup dibuka ulang, dan dimulai lagi untuk segmen rekaman baru. Stop sharing bawaan browser menghentikan video, sementara log aktivitas tetap berjalan. Pengguna dapat melanjutkan dengan izin baru. Akhir sesi menghentikan video dan menyimpan final chunk sebelum antrean upload.

Video dapat memuat apa pun yang terlihat pada satu monitor, termasuk aplikasi lain, kode, notifikasi atau data pribadi. Video tidak disensor; sanitasi URL hanya berlaku untuk metadata log. Tidak merekam kamera, mikrofon atau audio. Monitor lain tidak otomatis digabung. macOS memerlukan izin OS; Linux/Wayland tergantung portal; browser tetap mengendalikan persetujuan dan penghentian sharing.

Log/identitas ada di storage.local, video/antrean di IndexedDB. Batas default log 8 MiB dengan cadangan akhir 128 KiB; video 512 MiB total arsip dengan cadangan disk 32 MiB. Penuh/gagal tulis menampilkan error dan mempertahankan data lama. Browser restart ditandai sebagai interupsi waktu tidak pasti, bukan mengarang kejadian; rekaman memerlukan izin ulang.

Referensi: [scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Sampah Drive](https://developers.google.com/workspace/drive/api/guides/delete), [error Drive](https://developers.google.com/workspace/drive/api/guides/handle-errors), [identity Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/identity).
