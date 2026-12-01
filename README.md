# Catatan Ujianku

<img src="extension/icons/logo.png" alt="Logo Catatan Ujianku" width="120">

Catat sesi ujian, simpan hasilnya, lalu kumpulkan bersama notebook Google Colab.

**Catatan Ujianku** adalah extension Chrome dan Firefox untuk mencatat tab yang sedang digunakan serta waktu meninggalkan browser selama ujian. Kamu juga bisa memilih rekaman layar dan mengirim hasilnya ke Google Drive.

Catatan tetap tersimpan di perangkat. Google Drive dan rekaman layar bersifat **opsional**.

[Website](https://akise17.github.io/catatan-ujianku/) · [Privasi](https://akise17.github.io/catatan-ujianku/id/privacy.html) · [Bantuan](https://akise17.github.io/catatan-ujianku/id/support.html)

## Apa saja yang bisa dicatat?

- **Tab aktif:** alamat dan judul halaman yang sedang digunakan.
- **Waktu keluar dari browser:** kapan browser kehilangan fokus dan kapan kamu kembali.
- **Request ke layanan AI:** metadata koneksi, termasuk dari tab background. Request ini tidak otomatis berarti halaman sedang digunakan.
- **Rekaman layar pilihanmu:** satu monitor penuh, setelah kamu memberikan izin.
- **Hasil sesi:** log JSON/CSV dan video WebM jika rekaman diaktifkan.

## Pasang extension

Untuk penggunaan desktop di Windows, macOS, dan Linux. Panduan Firefox dan catatan pengujian tersedia di bawah.

### Chrome

1. [Unduh source project](https://github.com/Akise17/catatan-ujianku/archive/refs/heads/main.zip), lalu ekstrak ZIP-nya.
2. Buka `chrome://extensions` di Chrome.
3. Aktifkan **Developer mode** di kanan atas.
4. Klik **Load unpacked**, lalu pilih folder **extension** di dalam project yang sudah diekstrak.
5. Pin **Catatan Ujianku** ke toolbar agar mudah dibuka.

Jika kamu menerima paket extension dari pengajar/pengelola, ekstrak paket tersebut lalu pilih folder yang berisi `manifest.json`.

Pemasangan dari source di atas bisa langsung dipakai untuk pencatatan lokal. Untuk Google Drive, gunakan paket yang sudah dikonfigurasi pengelola. [Panduan menyiapkan paket](DEVELOPMENT.md).

### Firefox

Buka `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on**, lalu pilih `manifest.json` dari paket **khusus Firefox**.

Pemasangan sementara perlu diulang setelah Firefox ditutup. Baca [panduan Firefox](FIREFOX.md) untuk menyiapkan paket dan pilihan pemasangannya.

Untuk paket CRX, lihat [cara memasang CRX](DEVELOPMENT.md#paket-crx). Hasil pengujian per browser/OS dapat dilihat di [catatan pengujian](TESTING.md).

## Mulai ujian

Semua pengaturan ada di popup yang terbuka saat kamu menekan ikon extension.

1. **Buka Catatan Ujianku.** Bahasa awalnya English; tekan **id** di samping versi untuk bahasa Indonesia.
2. **Pilih Google Drive jika diperlukan.** Masukkan link folder, lalu tekan **Cek koneksi** dan ikuti login Google. Kamu perlu izin menambahkan file ke folder tersebut. Untuk menyimpan lokal saja, biarkan kosong.
3. **Pilih rekaman layar jika diperlukan.** Mencentang opsi ini belum memulai rekaman.
4. **Isi nama lengkap, ID, dan kode ujian**, lalu baca dan centang persetujuan pencatatan.
5. Tekan **Mulai ujian**. Jika rekaman dipilih, browser akan meminta izin layar sekarang. Pilih **Entire Screen / Seluruh layar**; pilihan tab, jendela aplikasi, atau pembatalan izin membuat ujian belum dimulai.
6. Kembali ke notebook atau halaman ujianmu. **Menutup popup tidak menghentikan pencatatan.**

Sesi baru tidak menimpa sesi sebelumnya, meskipun identitas dan kode ujiannya sama.

## Selesai dan simpan hasilnya

Buka lagi popup extension, lalu tekan tombol selesai.

| Pilihan penyimpanan | Yang terjadi saat selesai |
| --- | --- |
| Tanpa Google Drive | Log JSON/CSV dan video yang tersedia diunduh ke perangkat. |
| Google Drive terhubung | File dikirim ke Drive tanpa unduhan otomatis. |

Di Drive, hasilnya masuk ke subfolder **Nama Lengkap - ID**, misalnya **Budi Santoso - 20260001**. Nama file menyertakan identitas sesi agar mudah dibedakan.

Bagian **File sesi / Session files** menyediakan riwayat sesi, status pengiriman, tombol unduh manual, dan pilihan kirim ulang. Data lokal tetap disimpan setelah diunduh atau dikirim.

Kumpulkan notebook Colab bersama file yang diminta pengajar.

## Kalau ada kendala

- **Upload belum masuk ke Drive:** periksa status pada File sesi. Jika diminta, tekan Cek koneksi untuk menyambungkan Google kembali, lalu **Send / Retry to Drive** pada sesi yang sama. Tidak perlu memulai ujian baru.
- **Internet terputus:** file tetap disimpan lokal untuk dicoba kirim lagi. Saat Drive aktif, kegagalan upload tidak memicu unduhan otomatis; tombol unduh manual tetap tersedia.
- **Rekaman berhenti:** pencatatan aktivitas tetap berjalan. Untuk sesi yang memakai video, gunakan **Lanjutkan rekaman seluruh layar** dan pilih monitor kembali.
- **Browser ditutup atau restart:** jeda dicatat sebagai interupsi dengan waktu yang tidak pasti. Rekaman layar perlu izin ulang.
- **Penyimpanan penuh:** extension menampilkan masalahnya dan mempertahankan data yang sudah ada. Download/upload tidak otomatis mengosongkan ruang. Pastikan file sudah aman sebelum menghapus data extension.

## Pahami batas dan privasinya

Log tab dan request hanya mencakup **browser/profile tempat extension aktif**. Extension tidak mengetahui aplikasi lain yang kamu buka atau request Python yang berjalan di server Colab.

Pencatatan jaringan tidak membaca isi request/respons, prompt, cookie, atau ketikan. Username/password, query string, dan fragment dibuang dari URL yang dicatat.

**Rekaman satu monitor penuh dapat memuat apa pun yang terlihat**, termasuk aplikasi lain, kode, prompt, dokumen pribadi, dan notifikasi. Video tidak disensor. Kamera dan mikrofon tidak direkam.

Log dapat dimodifikasi oleh pemilik perangkat. Kehilangan fokus, koneksi putus, atau request ke layanan AI **bukan bukti kecurangan dengan sendirinya**.

Baca [Kebijakan Privasi](https://akise17.github.io/catatan-ujianku/id/privacy.html) dan [panduan menghapus data](https://akise17.github.io/catatan-ujianku/id/data-deletion.html).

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
