# Catatan Ujianku untuk Firefox

Versi **1.4.4** memakai popup toolbar yang sama dengan Chrome: URL Drive opsional, Cek koneksi, checkbox rekaman, identitas, mulai/selesai, dan ekspor. Drive aktif mengirim file tanpa unduhan otomatis; tanpa Drive, file diunduh saat selesai. Unduh manual tetap tersedia. Tidak ada tab setting dan tidak ada kode dosen. Source berlisensi MIT. Lihat [README](README.md) dan [Drive/video](DRIVE-RECORDING.md).

## Windows, macOS, Linux

Satu paket untuk Firefox **desktop 140+** pada ketiga OS. Tidak memerlukan aplikasi native atau program pendamping. Android/iOS tidak menjadi target. Log dan ekspor versi 1.4.4 sudah diuji di Firefox 161 headless pada macOS dengan profil sementara: perpindahan tab/URL, sanitasi URL, heartbeat, selesai, unduhan JSON/CSV, serta tidak mencatat setelah selesai. Rekaman layar, OAuth Drive di Firefox, fokus ke aplikasi lain, restart browser versi terbaru, dan Windows/Linux belum diuji langsung. Perbedaan izin/portal layar OS perlu uji penerimaan sebelum ujian.

Rekaman background memakai Firefox mediaSource screen jika API tersedia; tidak membuka halaman lain dan tidak fallback ke kamera. Jika browser menolak permintaan background/sumber tidak terverifikasi, tampilkan error; pengguna masih bisa memakai log tanpa video. Tidak ada klaim uji sintetis Chrome membuktikan jalur Firefox bekerja.

## Memasang sementara

1. Unduh [XPI unsigned](dist/catatan-ujianku-firefox-1.4.4-unsigned.xpi) atau ekstrak [ZIP](dist/catatan-ujianku-firefox-1.4.4-unsigned.zip).
2. Buka `about:debugging#/runtime/this-firefox`.
3. Pilih **Load Temporary Add-on**, pilih XPI atau manifest.json dari folder ekstrak/dist/firefox.
4. Pin extension ke toolbar, lalu gunakan popup. Temporary add-on hilang saat restart Firefox. Data pengaya sementara juga dapat hilang ketika add-on dihapus; ekspor sebelum mengakhirinya.
5. Sesudah source berubah, build ulang dan gunakan Reload pada about:debugging. Rekaman yang terputus memerlukan pemilihan layar baru.

Untuk pemasangan permanen pada Firefox Release/Beta diperlukan **XPI bertanda tangan Mozilla**. Bisa distribusi listed atau unlisted sesuai review Mozilla. Signing/publikasi belum dilakukan. Jangan menonaktifkan pemeriksaan tanda tangan. Akun developer diperlukan pengelola untuk signing, bukan untuk log lokal mahasiswa.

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
