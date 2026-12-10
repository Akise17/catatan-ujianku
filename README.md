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

Pemasangan dari Add-ons tetap tersedia setelah Firefox ditutup. Source produksi **1.6.0** disiapkan untuk pembaruan di kedua Store; versi yang terpasang mengikuti rilis yang sudah diterbitkan. Untuk pemasangan sementara dan pengembangan, lihat [panduan Firefox](FIREFOX.md).

Untuk paket CRX, lihat [cara memasang CRX](DEVELOPMENT.md#paket-crx). Hasil pengujian per browser/OS dapat dilihat di [catatan pengujian](TESTING.md).

## Mulai ujian

Semua pengaturan ada di popup yang terbuka saat kamu menekan ikon extension.

1. **Buka Catatan Ujianku.** Bahasa awalnya English; tekan **id** di samping versi untuk bahasa Indonesia.
2. **Pilih Google Drive jika diperlukan.** Masukkan link folder, tekan **Cek koneksi**, lalu login Google. Tidak perlu memilih folder lagi. Akunmu harus punya izin upload, termasuk jika folder milik dosen. Jika diperlukan, extension menguji upload dummy kecil lalu memindahkannya beserta subfolder ujinya ke Sampah sebelum ujian bisa dimulai. Titik hijau berarti siap; arahkan kursor ke titik merah untuk melihat kendala. Untuk menyimpan lokal saja, biarkan URL kosong.
3. **Isi nama lengkap, ID, dan kode ujian.**
4. **Pilih rekaman layar jika diperlukan**, lalu baca dan centang persetujuan pencatatan. Mencentang rekaman belum meminta izin atau memulai video.
5. Buka tab ujianmu, lalu tekan **Mulai ujian** di popup. Jika rekaman dipilih, browser akan meminta izin layar sekarang. Pilih **Entire Screen / Seluruh layar**; pilihan tab, jendela aplikasi, atau pembatalan izin membuat ujian belum dimulai. Popup menutup dan hitung mundur **3, 2, 1** tampil besar di tengah halaman ujian. Pencatatan dan video baru dimulai setelahnya. Halaman internal browser dan halaman yang melarang overlay meminta kamu membuka tab web biasa terlebih dahulu.
6. Kembali ke notebook atau halaman ujianmu. **Menutup popup tidak menghentikan pencatatan.**

Sesi baru tidak menimpa sesi sebelumnya, meskipun identitas dan kode ujiannya sama. Bagian **Session Log / Log Sesi** berada di bawah status pengiriman. Saat video berjalan, timer **HH:MM:SS** menunjukkan waktu rekaman yang sedang aktif dan tetap berlanjut setelah popup dibuka kembali.

Versi **1.6.0** memakai izin terbatas `drive.file` + `drive.appfolder` (Google dapat menampilkan alias `drive.appdata`), tanpa meminta akses seluruh Drive. Orang yang memiliki akses folder tujuan dapat melihat file yang dikirim. Saat terhubung, tombol di samping URL menjadi **Disconnect / Putuskan** untuk memutus akses Google. Log dan antrean lokal tetap tersimpan. Jika pembersihan dummy gagal, tekan Cek koneksi lagi; ujian dengan Drive menunggu sampai pemeriksaan selesai. [Rincian koneksi dan migrasi](DRIVE-RECORDING.md#uji-migrasi-drivefile).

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

- [Paket untuk diterbitkan](RELEASING.md) — build produksi dan file yang diunggah ke setiap Store.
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
