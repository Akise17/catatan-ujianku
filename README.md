# Catatan Ujianku

<img src="extension/icons/logo.png" alt="Logo Catatan Ujianku" width="120">

Catat sesi ujian, simpan hasilnya, lalu kumpulkan bersama notebook Google Colab.

**Catatan Ujianku** adalah extension Chrome dan Firefox untuk mencatat tab yang sedang digunakan serta waktu meninggalkan browser selama ujian. Kamu juga bisa memilih rekaman layar dan mengirim hasilnya ke Google Drive.

Catatan tetap tersimpan di perangkat. Google Drive dan rekaman layar bersifat **opsional**.

[Pasang di Chrome](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk) · [Pasang di Firefox](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/) · [Website](https://catatan-ujianku.jagaiot.com/) · [Privasi](https://catatan-ujianku.jagaiot.com/id/privacy.html) · [Bantuan](https://catatan-ujianku.jagaiot.com/id/support.html)

## Apa saja yang bisa dicatat?

- **Tab aktif:** alamat dan judul halaman yang sedang digunakan.
- **Waktu keluar dari browser:** kapan browser kehilangan fokus dan kapan kamu kembali.
- **Request ke layanan AI:** metadata koneksi, termasuk dari tab background. Request ini tidak otomatis berarti halaman sedang digunakan.
- **Rekaman layar pilihanmu:** satu monitor penuh, setelah kamu memberikan izin.
- **Hasil sesi:** log JSON/CSV dan video WebM jika rekaman diaktifkan.

## Pasang extension

Untuk penggunaan desktop di Windows, macOS, dan Linux. Panduan Firefox dan catatan pengujian tersedia di bawah.

### Chrome

Catatan Ujianku sudah tersedia di **Chrome Web Store**.

1. Buka [Catatan Ujianku di Chrome Web Store](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk).
2. Klik **Tambahkan ke Chrome / Add to Chrome**, lalu konfirmasi pemasangan.
3. Pin **Catatan Ujianku** ke toolbar agar mudah dibuka.

Untuk pengembangan atau paket manual dari pengajar, gunakan [panduan Developer mode dan Load unpacked](DEVELOPMENT.md#memasang-manual-di-chrome). Pemasangan dari source bisa langsung dipakai untuk log lokal; Google Drive memerlukan konfigurasi OAuth pada paket tersebut.

### Firefox

Catatan Ujianku sudah tersedia di **Mozilla Add-ons**.

1. Buka [Catatan Ujianku di Firefox Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/).
2. Klik **Tambahkan ke Firefox / Add to Firefox**, lalu konfirmasi pemasangan.
3. Pin **Catatan Ujianku** ke toolbar, lalu buka popup untuk mulai.

Pemasangan dari Add-ons tetap tersedia setelah Firefox ditutup. Rilis publik yang diperiksa pada 4 Desember 2026 adalah **1.4.4**, dengan label **Experimental**. Build uji pengembangan **1.5.7** disiapkan terpisah dan belum diterbitkan ke Store. Untuk pemasangan sementara dan pengembangan, lihat [panduan Firefox](FIREFOX.md).

Untuk paket CRX, lihat [cara memasang CRX](DEVELOPMENT.md#paket-crx). Hasil pengujian per browser/OS dapat dilihat di [catatan pengujian](TESTING.md).

## Mulai ujian

Semua pengaturan ada di popup yang terbuka saat kamu menekan ikon extension.

1. **Buka Catatan Ujianku.** Bahasa awalnya English; tekan **id** di samping versi untuk bahasa Indonesia.
2. **Pilih Google Drive jika diperlukan.** Masukkan link folder, lalu tekan **Cek koneksi** dan login dengan akun Google sendiri. Pada build uji 1.5.7, pemilih folder hanya muncul jika Google masih memerlukan izin untuk folder itu. Salin link sebelum Cek koneksi; jika diminta memilih, tempel link di pencarian Google atau buka **Dibagikan kepada saya**, pilih foldernya, lalu **Sisipkan**. Folder boleh milik dosen, asalkan akunmu punya izin upload. Koneksi yang masih valid dipakai ulang. Untuk menyimpan lokal saja, biarkan kosong. Titik hijau menunjukkan folder terhubung; titik merah berarti belum siap. Arahkan kursor atau fokuskan titik untuk melihat detail. Petunjuk lengkap tersedia pada ikon informasi di bawah URL.
3. **Isi nama lengkap, ID, dan kode ujian.**
4. **Pilih rekaman layar jika diperlukan**, lalu baca dan centang persetujuan pencatatan. Mencentang rekaman belum meminta izin atau memulai video.
5. Buka tab ujianmu, lalu tekan **Mulai ujian** di popup. Jika rekaman dipilih, browser akan meminta izin layar sekarang. Pilih **Entire Screen / Seluruh layar**; pilihan tab, jendela aplikasi, atau pembatalan izin membuat ujian belum dimulai. Popup menutup dan hitung mundur **3, 2, 1** tampil besar di tengah halaman ujian. Pencatatan dan video baru dimulai setelahnya. Halaman internal browser dan halaman yang melarang overlay meminta kamu membuka tab web biasa terlebih dahulu.
6. Kembali ke notebook atau halaman ujianmu. **Menutup popup tidak menghentikan pencatatan.**

Sesi baru tidak menimpa sesi sebelumnya, meskipun identitas dan kode ujiannya sama. Bagian **Session Log / Log Sesi** berada di bawah status pengiriman. Saat video berjalan, timer **HH:MM:SS** menunjukkan waktu rekaman yang sedang aktif dan tetap berlanjut setelah popup dibuka kembali.

Build biasa **1.5.9** memakai izin terbatas `drive.file`: akses ke item yang dipilih untuk aplikasi dan file yang dibuatnya. Versi sebelum 1.5.0 masih meminta Drive penuh; izin lama perlu dicabut saat menguji migrasi. Orang yang memiliki akses folder tujuan dapat melihat file yang dikirim. Saat terhubung, tombol di samping URL menjadi **Disconnect / Putuskan**. Tekan untuk memutus akses Google, atau gunakan tautan **Kelola akses Google**. Log dan file yang sudah tersimpan tetap ada. Ikuti [uji migrasi Drive](DRIVE-RECORDING.md#uji-migrasi-drivefile) sebelum memakai build baru untuk ujian sungguhan. Tersedia juga [build eksperimen koneksi dari popup](experiments/drive-scope-probe/README.md) dengan pembersihan file uji otomatis sebelum ujian dimulai.

## Selesai dan simpan hasilnya

Buka lagi popup extension, lalu tekan tombol selesai.

| Pilihan penyimpanan | Yang terjadi saat selesai |
| --- | --- |
| Tanpa Google Drive | Log JSON/CSV dan video yang tersedia diunduh ke perangkat. |
| Google Drive terhubung | File dikirim ke Drive tanpa unduhan otomatis. |

Di Drive, hasilnya masuk ke subfolder **Nama Lengkap - ID**, misalnya **Budi Santoso - 20260001**. Nama file menyertakan identitas sesi agar mudah dibedakan.

Status Drive sesi terakhir cukup menampilkan **0/3 files sent**, lalu bertambah sampai selesai. Jumlah file mengikuti log dan video yang tersedia. Daftar sesi, nama file, dan rincian video tidak ditampilkan. Tombol **Send / Retry** berada tepat di bawah jumlah file, dan nonaktif setelah semua file terkirim. Coba ulang unduhan hanya muncul bila unduhan gagal. Data lokal tetap disimpan setelah diunduh atau dikirim.

Kumpulkan notebook Colab bersama file yang diminta pengajar.

## Kalau ada kendala

- **Upload belum masuk ke Drive:** periksa jumlah file terkirim. Jika diminta, tekan Cek koneksi untuk menyambungkan Google kembali, lalu **Send / Retry to Drive** pada sesi yang sama. Tidak perlu memulai ujian baru.
- **Internet terputus:** file tetap disimpan lokal untuk dicoba kirim lagi. Saat Drive aktif, kegagalan upload tidak memicu unduhan otomatis; coba ulang pengiriman setelah tersambung kembali.
- **Rekaman berhenti:** pencatatan aktivitas tetap berjalan. Untuk sesi yang memakai video, gunakan **Lanjutkan rekaman seluruh layar** dan pilih monitor kembali.
- **Browser ditutup atau restart:** jeda dicatat sebagai interupsi dengan waktu yang tidak pasti. Rekaman layar perlu izin ulang.
- **Penyimpanan penuh:** extension menampilkan masalahnya dan mempertahankan data yang sudah ada. Download/upload tidak otomatis mengosongkan ruang. Pastikan file sudah aman sebelum menghapus data extension.

## Pahami batas dan privasinya

Log tab dan request hanya mencakup **browser/profile tempat extension aktif**. Extension tidak mengetahui aplikasi lain yang kamu buka atau request Python yang berjalan di server Colab.

Pencatatan jaringan tidak membaca isi request/respons, prompt, cookie, atau ketikan. Username/password, query string, dan fragment dibuang dari URL yang dicatat.

**Rekaman satu monitor penuh dapat memuat apa pun yang terlihat**, termasuk aplikasi lain, kode, prompt, dokumen pribadi, dan notifikasi. Video tidak disensor. Kamera dan mikrofon tidak direkam.

Log dapat dimodifikasi oleh pemilik perangkat. Kehilangan fokus, koneksi putus, atau request ke layanan AI **bukan bukti kecurangan dengan sendirinya**.

Baca [Kebijakan Privasi](https://catatan-ujianku.jagaiot.com/id/privacy.html) dan [panduan menghapus data](https://catatan-ujianku.jagaiot.com/id/data-deletion.html).

## Untuk pengajar dan pengembang

Ingin mengatur Google Drive, membuat paket, atau ikut mengembangkan project? Mulai dari panduan berikut:

- [Setup dan pengembangan](DEVELOPMENT.md) — konfigurasi, build, pengujian, dan struktur source.
- [Google Drive dan rekaman layar](DRIVE-RECORDING.md) — koneksi Google, folder peserta, dan penanganan error.
- [Firefox](FIREFOX.md) — paket dan pemasangan Firefox.
- [Pengajuan Mozilla Add-ons](FIREFOX-SUBMISSION.md) — paket Firefox, informasi listing, dan catatan pengujian.
- [Pencatatan request AI](AI-REQUESTS.md) — layanan yang dipantau dan batas pengamatan.
- [Google OAuth Production](GOOGLE-PRODUCTION.md) — website, branding, dan langkah verifikasi.
- [Gambar Chrome Web Store](store-assets/README.md) — screenshot EN/ID, ikon 128×128, dan gambar promo siap unggah.
- [Hasil pengujian](TESTING.md) — bagian yang sudah diuji dan yang belum.

Untuk bug, gunakan [GitHub Issues](https://github.com/Akise17/catatan-ujianku/issues) dengan contoh data dummy. Untuk bantuan privat atau pertanyaan privasi, email [ahmad.fauzan1603@gmail.com](mailto:ahmad.fauzan1603@gmail.com).

Project ini **open source** dan boleh digunakan atau dimodifikasi sesuai [lisensi MIT](LICENSE).
