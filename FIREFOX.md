# Catatan Ujianku untuk Firefox

Catatan Ujianku sudah tersedia di [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/). Gunakan popup toolbar untuk URL Drive opsional, Cek koneksi, pilihan rekaman, identitas, mulai/selesai, dan ekspor. Drive aktif mengirim file tanpa unduhan otomatis; tanpa Drive, file diunduh saat selesai. Unduh manual tetap tersedia. Tidak ada tab setting dan tidak ada kode dosen. Lihat [README](README.md) dan [Drive/video](DRIVE-RECORDING.md).

## Pasang dari Mozilla Add-ons

1. Buka [Catatan Ujianku untuk Firefox](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/).
2. Klik **Add to Firefox / Tambahkan ke Firefox**, lalu setujui pemasangan.
3. Pin ikon Catatan Ujianku ke toolbar dan buka popup.

Pemasangan ini tetap tersedia setelah restart Firefox. Rilis publik yang diperiksa pada **4 Desember 2026 adalah 1.4.4**, berlabel **Experimental**. Source produksi saat ini **1.6.0**; membangun paket lokal tidak memperbarui versi di Add-ons secara otomatis.

## Windows, macOS, Linux

Build uji 1.5.4 lulus 13 pemeriksaan Firefox native pada macOS pada 9 Desember 2026, termasuk overlay hitung mundur pada halaman web, penghapusan overlay sebelum sesi dibuat, pencatatan lokal dan ekspor. Hasil historis tersebut bukan pengujian OAuth/upload Google nyata versi 1.6.0 pada Firefox. Gunakan [panduan migrasi drive.file](DRIVE-RECORDING.md#uji-migrasi-drivefile) sebelum distribusi versi baru.

Satu paket untuk Firefox **desktop 140+** pada ketiga OS. Tidak memerlukan aplikasi native atau program pendamping. Android/iOS tidak menjadi target. Log dan ekspor versi 1.4.4 serta build pengembangan 1.4.5 sudah diuji di Firefox 161 headless pada macOS dengan profil sementara: perpindahan tab/URL, sanitasi URL, heartbeat, selesai, unduhan JSON/CSV, serta tidak mencatat setelah selesai. Rekaman layar, OAuth Drive di Firefox, fokus ke aplikasi lain, restart browser versi terbaru, dan Windows/Linux belum diuji langsung. Perbedaan izin/portal layar OS perlu uji penerimaan sebelum ujian. Rincian ada di [catatan pengujian](TESTING.md).

Rekaman background memakai Firefox mediaSource screen jika API tersedia; tidak membuka halaman lain dan tidak fallback ke kamera. Jika browser menolak permintaan background/sumber tidak terverifikasi, tampilkan error; pengguna masih bisa memakai log tanpa video. Tidak ada klaim uji sintetis Chrome membuktikan jalur Firefox bekerja.

Produksi **1.6.0** memakai koneksi link `drive.file` + `drive.appfolder` tanpa pemilih folder dan membersihkan dummy sebelum ujian. ID add-on tetap sama agar pembaruan dan callback Firefox tetap kompatibel. Versi ini lulus 13 pemeriksaan runtime/log/ekspor pada Firefox 161.0.1 headless di macOS arm64. OAuth/video nyata, popup toolbar manual dan Windows/Linux belum diuji pada versi ini. Lihat [paket rilis](RELEASING.md) dan [hasil pengujian](TESTING.md).

## Memasang sementara untuk pengembangan

1. Jalankan `npm run build:firefox` dari source project. Hasilnya ada di `dist/firefox/` dan paket `dist/catatan-ujianku-firefox-1.6.0-unsigned.xpi` / `.zip`. Folder `dist/` tidak disertakan di GitHub.
2. Buka `about:debugging#/runtime/this-firefox`.
3. Pilih **Load Temporary Add-on**, pilih XPI atau manifest.json dari folder ekstrak/dist/firefox.
4. Pin extension ke toolbar, lalu gunakan popup. Temporary add-on hilang saat restart Firefox. Data pengaya sementara juga dapat hilang ketika add-on dihapus; ekspor sebelum mengakhirinya.
5. Sesudah source berubah, build ulang dan gunakan Reload pada about:debugging. Rekaman yang terputus memerlukan pemilihan layar baru.

Untuk penggunaan sehari-hari, gunakan rilis bertanda tangan Mozilla dari listing Add-ons di atas. Paket unsigned hasil build hanya untuk pengembangan atau pengajuan versi baru. Akun developer diperlukan pengelola untuk signing, bukan untuk log lokal mahasiswa.

## Perbedaan implementasi

- Namespace browser.* berbasis Promise dan background scripts berbentuk dokumen (MV3 event page).
- Listener fokus hanya satu argumen; query jendela normal/popup.
- Status/event firefox_active dan firefox_inactive; hanya tab jendela terfokus dianggap digunakan.
- Fallback estimasi byte bila getBytesInUse tidak tersedia; tidak memanggil setAccessLevel jika tidak tersedia.
- Ekspor Blob dan penanganan URL/error/unduh ulang. Video/transfer berjalan dalam konteks background, bukan popup.
- Transmisi data Drive optional: personallyIdentifyingInfo/browsingActivity/websiteActivity/websiteContent. Izin diminta dari klik Cek koneksi di popup. Menolak/cabut izin menonaktifkan upload, bukan log.
- Tidak ada izin offscreen Chrome pada manifest Firefox.

Isi OAuth lewat `.env` (GOOGLE_CLIENT_ID atau GOOGLE_FIREFOX_CLIENT_ID), lalu build ulang dengan `npm run build:firefox`, Node.js 20+, tanpa npm install/Bash/zip sistem. Edit source extension/, bukan dist/firefox/ yang diganti builder.

## Mengajukan ke Mozilla Add-ons

Lihat [panduan pengajuan](FIREFOX-SUBMISSION.md) untuk paket, informasi listing, catatan reviewer, dan hasil validasi. Paket unsigned dipakai untuk pengajuan; Mozilla menandatangani paket yang disetujui. Persetujuan Mozilla dan akses Google OAuth adalah proses terpisah.
