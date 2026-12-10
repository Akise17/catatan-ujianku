# Hasil verifikasi

## Produksi 1.6.0 — 10 Desember 2026

Alur koneksi yang sebelumnya khusus build uji kini menjadi default source dan kedua paket Store: `drive.file` + `drive.appfolder` tanpa Picker. Flag eksperimen, manifest version_name uji, dan jalur Picker lama tidak masuk paket. Laporan cleanup lama tetap kompatibel. Catatan historis di bawah menjelaskan versi pada tanggalnya, bukan perilaku produksi saat ini.

- **181 unit test lulus**, termasuk OAuth/callback/scope, penolakan token lama, folder bersama/parent tersembunyi, upload/resume, cleanup dan blokir Start selama pemeriksaan. Kasus yang bergantung pada Picker lama diganti dengan alur produksi. Syntax source/scripts dan `git diff --check` lulus.
- **21 pemeriksaan Chrome headless lulus pada macOS**, memakai paket final `dist/chrome`: urutan popup, EN/ID, indikator/Disconnect, IndexedDB/transaksi/migrasi, checkbox flag, penolakan window/tab/cancel, countdown overlay 3-2-1, popup ditutup/dibuka, MediaRecorder canvas sintetis, timer, tiga file antrean/retry, tidak ada unduhan otomatis saat Drive aktif, unduhan JSON/CSV/WebM lokal serta retry unduhan.
- **Uji koneksi produksi Chrome headless lulus dengan OAuth/API Google simulasi**: scope pair tanpa Picker/tab diagnostik, metadata root 404 diikuti create/readback, cleanup file sebelum folder, tidak ada DELETE, Start tetap diblokir setelah popup dibuka kembali ketika cleanup ditahan, hijau setelah cleanup lengkap, antrean tersimpan, laporan tanpa token, dan rincian koneksi disembunyikan setelah berhasil.
- **13 pemeriksaan Firefox native headless lulus** pada macOS arm64, Firefox **161.0.1**: countdown di halaman web sebelum log, overlay terhapus, URL aktif/sanitasi/perubahan URL, pindah tab, heartbeat nyata, status Firefox, akhir sesi, JSON/CSV benar-benar diunduh dan tidak ada log baru setelah selesai. Skrip menyalin paket final ke profil sementara lalu menambahkan fixture pengujian; tidak mengubah profil/extension sehari-hari. Ini bukan uji manual popup toolbar atau izin layar OS.
- **Firefox web-ext lint: 0 error, 1 warning** untuk kompatibilitas deklarasi data Android 140/142. Target pengajuan adalah Firefox desktop 140+; Android tidak menjadi target.
- **Paket Chrome ZIP, Firefox unsigned XPI/ZIP dan source reviewer berhasil dibuat.** Source Mozilla menghasilkan seluruh **31 file identik byte per byte** dengan paket. Arsip valid, checksum SHA-256 cocok, tidak memuat `.env`, PEM, marker eksperimen, profil, log/video ujian. Konfigurasi rilis memakai callback runtime; override pengembangan tidak ikut.

**Belum diverifikasi pada 1.6.0:** consent/login Google nyata, upload/readback/Trash dummy dan file sesi di Drive nyata, Firefox OAuth/video nyata, dialog izin layar OS, fokus ke aplikasi lain/restart browser penuh pada seluruh OS, Windows/Linux native, serta penerimaan/publikasi Store dan persetujuan Google. Hasil mock tidak membuktikan semua akun/folder Google dapat ditulisi. Paket belum diajukan oleh pekerjaan build ini.

Artefak lokal: `.build/production-unit.log`, `production-syntax.log`, `production-chrome-browser.log`, `production-drive-browser.log`, `production-firefox-native.log`, `production-firefox-lint.json`, dan `production-build.log`. Paket di `dist/`; petunjuk [RELEASING.md](RELEASING.md).

## Dummy dibersihkan sebelum Mulai ujian — build uji 1.5.9, 10 Desember 2026

- Urutan koneksi: upload dummy → verifikasi lokasi dan readback → PATCH file dummy ke Sampah → periksa subfolder → PATCH subfolder kosong ke Sampah → koneksi siap. Hanya ID dummy terverifikasi dari run tersebut yang ditargetkan; tidak ada DELETE permanen atau pengosongan Sampah. Jika query memperlihatkan file lain atau hasil tidak lengkap, subfolder tetap dipertahankan. Query `drive.file` hanya mencakup item yang terlihat oleh aplikasi.
- Pembersihan harus terkonfirmasi sebelum koneksi dianggap siap dan sebelum ujian dengan tujuan Drive aktif bisa dimulai. Penundaan diterapkan di popup serta background, termasuk setelah popup dibuka kembali. Sesi lokal tanpa Drive tetap bisa dimulai; tombol Selesai tidak menunggu pemeriksaan koneksi.
- Kegagalan API/jaringan mempertahankan ID dan status pembersihan pending. Cek koneksi berikutnya mencoba pembersihan lama terlebih dahulu; respons cleanup yang hilang dapat dikonfirmasi lewat GET tanpa membuat dummy baru untuk langkah retry tersebut. Pengujian/verifikasi yang gagal tidak memicu penghapusan otomatis.
- **184 unit test, syntax dan diff check lulus.** Uji popup Chrome headless lulus dengan OAuth/API simulasi: file dibuang sebelum folder, Start ditolak saat cleanup ditahan, penutupan/pembukaan ulang popup, koneksi siap setelah kedua item dikonfirmasi trashed, antrean/log lama tetap ada, dan tidak ada DELETE. Unit test juga mencakup cleanup 401/403/offline, cache token revoked dilepas untuk login ulang, parent berisi item lain, hasil PATCH belum terkonfirmasi, root ID/unverified item ditolak, retry serta guard Start untuk laporan sukses lama yang belum dibersihkan. **21 pemeriksaan regresi Chrome biasa lulus**. Paket Firefox dibuat; lint **0 error, 1 warning Android**.
- Pengujian Google Drive nyata untuk fitur cleanup ini, Firefox native, Windows/Linux dan publikasi Store belum dilakukan. Artefak pengujian lokal: `.build/drive-cleanup-1.5.9-tests.log`, `.build/drive-cleanup-1.5.9-popup.log`, `.build/drive-cleanup-1.5.9-chrome-default.log`, `.build/drive-cleanup-1.5.9-firefox-lint.json`.

## Popup biasa tanpa halaman diagnostik — build uji 1.5.8, 9 Desember 2026

- Halaman/launcher diagnostik dihapus. `npm run build:drive-scope-test` sekarang mempertahankan `popup.html`: URL folder → Cek koneksi → login Google → indikator dan Disconnect. Nama, ID/kode ujian, rekaman, countdown, pengiriman dan Session Log tetap berada di popup biasa. Unduhan hasil diagnostik berada di detail Session Log, hanya pada build uji.
- **169 unit test, syntax dan diff check lulus.** **21 pemeriksaan regresi Chrome headless lulus** pada profil sementara macOS. Uji Chrome khusus koneksi popup juga lulus: tidak membuka tab diagnostik, meminta pasangan scope tanpa Picker melalui background, EN/ID, laporan tanpa token, antrean lama tetap ada, serta indikator hijau/Disconnect setelah upload/readback terverifikasi dengan respons simulasi.
- Paket Firefox 1.5.8 berhasil dibuat; lint **0 error, 1 warning dukungan Android**. Tidak ada publikasi ke Store, perubahan Cloud, atau Reload instalasi Chrome utama otomatis. Firefox native dan Windows/Linux belum diuji ulang.

## Validasi subfolder dan hasil API — build uji 1.5.8

- Pemilik memberikan laporan API nyata: grant `drive.file` + alias `drive.appdata`, appDataFolder 200, metadata tujuan 404, create subfolder 200, lalu `write_unconfirmed` sebelum upload. Ini hasil yang dilaporkan pemilik, bukan pengujian Google langsung oleh agent. Respons metadata create tidak ada di laporan; alasan persis validasi yang gagal belum dapat dipastikan.
- Kode kini menyimpan ID yang sudah dibuat, membaca ulang metadata dan memeriksa induk melalui query ID induk/nama jika `parents` tidak disertakan. Parent bertentangan, ID/nama/jenis salah, hasil kosong atau pencarian tidak lengkap tetap ditolak. Diagnostik menyimpan rincian pemeriksaan sebagai boolean.
- Tujuan dengan bukti upload/readback boleh dipakai pengirim background meskipun metadata induknya tetap 404. Pengujian integrasi simulasi membuktikan JSON/CSV/video masuk ke subfolder peserta, retry tidak menulis file lagi, token revoked tetap menghentikan akses, dan tidak ada fallback tujuan root lain.
- **Upload/readback Google nyata sesudah perbaikan 1.5.8 belum dikonfirmasi.** Keberhasilan HTTP create sebelumnya tidak diklaim sebagai keberhasilan pengiriman seluruh sesi.

Artefak lokal: `.build/drive-popup-1.5.8-tests.log`, `.build/drive-popup-1.5.8-chrome-default.log`, `.build/drive-scope-popup-browser.log`, `.build/drive-scope-popup-browser.png`, `.build/drive-popup-1.5.8-firefox-lint.json`.

## Tombol Drive berganti fungsi — build uji 1.5.7, 9 Desember 2026

- Saat indikator hijau, tombol di samping URL berubah menjadi **Disconnect / Putuskan**. Klik menjalankan DRIVE_DISCONNECT yang sudah tersedia, sebelum jalur login/permintaan izin Firefox. Sesudah token lokal dilepas, indikator merah dan tombol kembali ke **Check connection / Cek koneksi**. Kontrol Drive dinonaktifkan selama aksi berjalan.
- Tombol Putuskan Google di detail Session Log disembunyikan ketika fungsi yang sama sudah ada di tombol utama; tetap tersedia sebagai pemulihan saat status koneksi tidak siap. Pesan revocation berhasil/belum terkonfirmasi tetap digunakan. Pencabutan izin dapat membuat koneksi ulang memerlukan pemilihan folder kembali.
- **149 tes otomatis, syntax check dan git diff --check lulus.** **21 pemeriksaan Chrome headless lulus** pada profil sementara macOS, termasuk label Disconnect/Putuskan, pergantian bahasa, penyembunyian tombol duplikat dan kembalinya Check connection saat token tidak ada/kedaluwarsa. Klik utama diverifikasi mengirim DRIVE_DISCONNECT tanpa DRIVE_CHECK/login baru.
- Aksi disconnect pada uji UI memakai respons fixture dan pelepasan token dummy; pencabutan izin Google nyata tidak dilakukan. Kasus unit revocation tetap menguji POST dan keberlanjutan sesi lokal menggunakan fetch simulasi. Paket Chrome/Firefox serta reviewer source dibuat, **30 file executable** direproduksi identik. Lint Firefox **0 error, 1 warning Android**. UI Firefox native dan Store tidak diuji/diperbarui pada pekerjaan ini.

Artefak lokal: `.build/drive-toggle-1.5.7-tests.log`, `.build/drive-toggle-1.5.7-chrome.log`, `.build/drive-toggle-1.5.7-lint.json`, `.build/popup-1.5.7-drive-tooltip.png`.

## Urutan popup, indikator Drive dan timer rekaman — build uji 1.5.6, 9 Desember 2026

- Popup mengikuti urutan Drive, nama, ID/kode ujian, flag layar, persetujuan, Start, counter file, Send/Retry, Session Log dan footer MIT. Detail akses Google berada di dalam detail Session Log. Catatan Drive dipendekkan; petunjuk lengkap tersedia lewat ikon informasi pada hover/fokus keyboard.
- Status Drive berupa titik merah/hijau dengan label aksesibel dan tooltip detail. Hijau mensyaratkan folder input cocok dengan tujuan terverifikasi, pemeriksaan terakhir berhasil dan token valid. Token kedaluwarsa, error pemeriksaan dan pergantian folder menghasilkan merah dengan alasan yang sesuai. Tidak melakukan ping jaringan terus-menerus atau meminta scope baru. Hasil Cek koneksi tidak lagi menambahkan banner detail di alur formulir.
- Timer HH:MM:SS muncul pada Session Log saat video benar-benar aktif. Timer memakai waktu mulai video yang tersimpan, memperbarui tampilan setiap detik dan tidak reset saat popup dibuka kembali. Timer disembunyikan setelah rekaman selesai dan pada sesi tanpa video. Rekaman yang dilanjutkan menjadi segmen baru dengan timer baru.
- **149 tes otomatis, syntax check dan git diff --check lulus.** Satu ekspektasi tes lama diperbarui agar flag layar berada setelah identitas sesuai permintaan. **20 pemeriksaan Chrome headless lulus** pada profil sementara macOS, termasuk urutan DOM, dua kolom ID/kode, warna aktual indikator, tooltip lewat hover/fokus, token valid/kedaluwarsa, error folder, folder baru, Send/Retry, serta timer yang terus berjalan setelah dokumen popup ditutup dan dibuka kembali.
- Pengujian indikator menggunakan status/token dummy yang disimpan di fixture; Google API dan pemilih layar disimulasikan. Paket Chrome/Firefox dan reviewer source berhasil dibuat, **30 file executable** direproduksi identik. Lint Firefox **0 error, 1 warning Android**. UI Firefox native, Windows/Linux, login/upload Google nyata dan aset Store belum diuji ulang. Instalasi utama tidak di-reload dan paket belum diterbitkan ke Store.

Artefak lokal: `.build/ordered-popup-1.5.6-tests.log`, `.build/ordered-popup-1.5.6-chrome.log`, `.build/ordered-popup-1.5.6-lint.json`, `.build/popup-1.5.6-start.png`, `.build/popup-1.5.6-drive-tooltip.png`.

## Popup ringkas — build uji 1.5.5, 9 Desember 2026

- Panel Session files dihapus dari popup: tidak ada pilihan sesi, nama/link file, rincian video, tautan folder peserta atau daftar ekspor. Status Drive mengikuti sesi selesai terbaru dan hanya menampilkan jumlah seperti **0/3 files sent** / **3/3 file terkirim**. Penyebut mengikuti jumlah file log/video, bukan angka tiga yang dipaksakan.
- Field This installation's redirect URI beserta tombol salin dan petunjuk teknis dihapus. Helper dan validasi OAuth tetap digunakan di background; panduan pengelola menjelaskan diagnostik di DevTools. Putuskan Google tetap tersedia pada bagian Drive.
- **149 tes otomatis lulus**, syntax check dan git diff --check lulus. **18 pemeriksaan Chrome headless lulus** pada profil sementara macOS: kontrol lama tidak ada, progres 0/3 saat API gagal, progres 3/3 setelah retry, terjemahan EN/ID, tombol retry tersembunyi setelah berhasil, serta data/video/tujuan subfolder tetap dipertahankan. Google API dan pemilih layar disimulasikan.
- Tanpa Drive, unduhan JSON/CSV/WebM otomatis tetap lulus. Satu status unduhan JSON yang terputus disuntikkan ke fixture tersimpan; tombol pemulihan membuat unduhan JSON baru tanpa daftar file. Data fixture bukan catatan mahasiswa sungguhan.
- Paket Chrome, Firefox dan reviewer source dibuat; **30 file executable** direproduksi identik. Lint Firefox **0 error, 1 warning Android**. UI native Firefox, Windows/Linux, login/upload Google nyata dan pipeline aset Store belum diuji ulang untuk perubahan ini. Paket belum dipublikasikan ke Store; instalasi utama tidak di-reload oleh agen.

Artefak lokal: `.build/compact-popup-1.5.5-tests.log`, `.build/compact-popup-1.5.5-chrome.log`, `.build/compact-popup-1.5.5-lint.json`, `.build/popup-1.5.5-transfer.png`.

## Countdown di tengah halaman ujian — build uji 1.5.4, 9 Desember 2026

- Countdown dipindahkan dari popup ke overlay di tengah viewport tab web aktif. Izin layar tetap diselesaikan dahulu bila rekaman dipilih; angka **3, 2, 1** muncul sebelum log/video dibuat. Popup meminta menutup dirinya setelah overlay tampil. Scripting hanya menambah/menghapus elemen tampilan miliknya melalui isolated world pada frame utama, tanpa membaca isi halaman atau mengirim isi halaman ke background.
- **149 tes otomatis lulus** dan syntax check lulus. Halaman internal browser atau penolakan injeksi membatalkan mulai ujian dengan pesan EN/ID, tanpa membuat sesi, membocorkan error browser mentah, atau meninggalkan sharing yang sudah disiapkan.
- **17 pemeriksaan Chrome headless lulus** pada profil sementara macOS. Overlay muncul berurutan di halaman dummy, hilang sebelum pencatatan dimulai, dan countdown tetap lanjut saat dokumen popup ditutup. Permintaan window.close diverifikasi dengan pengganti pada dokumen popup uji; tombol action popup Chrome utama tidak dioperasikan. Teks Indonesia dan pembersihan mandiri tanpa pembaruan background juga diverifikasi. Halaman fixture memakai CSP ketat dengan script-src/style-src none; tampilan diperiksa pada screenshot `.build/page-1.5.4-countdown.png`. Google API serta pemilih layar disimulasikan.
- **13 pemeriksaan Firefox native headless lulus** pada Firefox 161.0.1/macOS arm64, termasuk overlay pada tab web dengan CSP ketat, timer tiga detik, penghapusan overlay, serta regresi tab/heartbeat/ekspor. Tampilan popup dan izin layar native Firefox tidak diuji.
- Lint Firefox: **0 error, 1 warning Android**. Paket Chrome ZIP, Firefox unsigned XPI/ZIP dan reviewer source berhasil dibuat; **30 file executable** direproduksi identik. Paket belum diterbitkan ke Store dan instalasi utama tidak di-reload oleh agen. Belum diuji pada notebook Colab nyata atau Windows/Linux. Fitur ini tampil di dalam tab browser; tidak menggambar di atas desktop atau aplikasi lain.

Artefak lokal: `.build/page-countdown-1.5.4-tests.log`, `.build/page-countdown-1.5.4-chrome.log`, `.build/page-countdown-1.5.4-firefox.log`, `.build/page-countdown-1.5.4-lint.json`.

## Hitung mundur sebelum ujian — build uji 1.5.3, 9 Desember 2026

- Setelah Start exam dan validasi identitas/persetujuan, izin Entire Screen diminta bila checkbox rekaman aktif. Sesudah izin valid, popup dan badge menampilkan **3, 2, 1**, masing-masing sekitar satu detik. Log dan video baru dibuat setelah hitung mundur selesai. Alur login drive.file tetap mengikuti 1.5.2.
- **148 tes otomatis lulus** dan syntax check lulus. Kasus baru memverifikasi belum ada sesi/log/video pada setiap langkah hitung mundur, pembatalan layar/identitas tidak valid tidak memulai timer, penghentian sharing atau kegagalan timer tidak meninggalkan sesi/stream, dan state countdown tertinggal dibersihkan pada simulasi inisialisasi worker baru.
- **16 pemeriksaan Chrome headless lulus** dengan profil sementara macOS. Urutan angka 3, 2, 1 diperiksa pada popup nyata; setiap langkah belum memiliki sesi/video baru. Countdown tanpa video bertahan saat dokumen popup ditutup dan dibuka kembali, lalu membuat tepat satu sesi. Pemilih layar memakai stream canvas simulasi; Google API disimulasikan. Screenshot lokal: `.build/popup-1.5.3-countdown.png`.
- **11 pemeriksaan Firefox native headless lulus** pada Firefox 161.0.1/macOS arm64. Timer tiga detik berjalan sebelum log pertama; perpindahan tab, navigasi, heartbeat, akhir sesi, dan unduhan JSON/CSV tetap lulus. Tampilan popup dan izin layar native Firefox tidak diuji dalam pemeriksaan ini.
- Lint Firefox: **0 error, 1 warning Android**. Paket Chrome ZIP, Firefox unsigned XPI/ZIP, serta reviewer source berhasil dibuat; **30 file executable** direproduksi identik. Paket belum diterbitkan ke Store; instalasi utama pengguna tidak di-reload oleh agen. Windows/Linux dan restart browser saat countdown belum diuji secara native.

Artefak lokal: `.build/countdown-1.5.3-tests.log`, `.build/countdown-1.5.3-chrome.log`, `.build/countdown-1.5.3-firefox.log`, `.build/countdown-1.5.3-lint.json`.

## Login dahulu, Picker bila diperlukan — build uji 1.5.2, 9 Desember 2026

- Mempertahankan `drive.file`. Tanpa token valid, login Google biasa dijalankan dahulu, kemudian Drive API memeriksa folder. Hanya folder yang belum tersedia untuk aplikasi memicu Picker satu kali. Error jaringan/API/Viewer tidak memicu loop login. Pesan identity API yang dikenal diterjemahkan ke kode aman EN/ID; error mentah, URL OAuth, token dan akun tidak ditampilkan.
- **144 tes otomatis lulus**, termasuk login sebelum pemilihan folder, pemakaian ulang akses yang dikonfirmasi Google, penolakan scope luas, validasi callback/pilihan folder, klasifikasi kegagalan browser dan pencegahan kebocoran pesan provider. `npm run check` lulus.
- **14 pemeriksaan Chrome headless** dan **9 pemeriksaan Firefox native headless** lulus pada profil sementara macOS. Tes Chrome memakai API Google dan pemilih layar simulasi; Firefox memeriksa log/tab/heartbeat serta unduhan JSON/CSV lokal. Hasil ini tidak membuktikan OAuth atau upload Google nyata berhasil.
- Lint Firefox: **0 error, 1 warning Android** untuk deklarasi data collection pada minimum versi Android. Target distribusi adalah desktop. Paket Chrome ZIP, Firefox unsigned XPI/ZIP dan reviewer source berhasil dibuat; **29 file executable** direproduksi identik.
- Melalui Chrome pengguna, Client ID hasil build cocok dengan Web client yang diperiksa dan callback unpacked terdaftar. Permintaan OAuth yang sama membuka pemilih akun Google pada tab biasa. Tidak memilih akun atau memberi consent; pembukaan tab biasa bukan uji `identity.launchWebAuthFlow` native.
- Akses otomatis ke `chrome://extensions` ditolak kebijakan alat browser. Instalasi aktif belum di-reload oleh agen, sehingga penyebab pasti kegagalan login langsung dan perbaikannya pada akun pengguna masih perlu dikonfirmasi setelah reload manual. Google Cloud, Store dan izin akun tidak diubah untuk uji ini.

Artefak lokal: `.build/oauth-1.5.2-tests.log`, `.build/oauth-1.5.2-chrome.log`, `.build/oauth-1.5.2-firefox.log`, `.build/oauth-1.5.2-lint.json`. Paket belum diterbitkan ke Store.

## Folder dosen dan Picker kosong — build uji 1.5.1, 9 Desember 2026

- Diperiksa langsung pada UI Google Picker milik pengguna: `file_ids=<folder>` membuka isi folder yang kosong tanpa tombol memilih folder tersebut. Saat parameter itu dihilangkan, Picker menyediakan **Dibagikan kepada saya** dan pencarian URL. Menempel link tujuan pada pencarian menampilkan folder bersama `test ext` sebagai item terpilih dengan tombol **Sisipkan 1 item**. Tidak menekan tombol pemberian akses dan tidak mengunggah file. Pemeriksaan ini membuktikan pilihan folder bersama tersedia, bukan keberhasilan callback OAuth/upload.
- Source 1.5.1 menghapus `file_ids`, menjelaskan pemilihan folder dosen di EN/ID, mempertahankan validasi ID pilihan sesuai link, dan memakai ulang akses drive.file yang masih valid. Folder terkonfirmasi dapat login ulang tanpa Picker; Google tetap harus mengonfirmasi akses tulis. Folder yang tidak diotorisasi meminta Picker satu kali, tanpa loop pada error jaringan/API/Viewer.
- **141 tes otomatis lulus**, termasuk delapan kasus tambahan untuk penggunaan ulang token, login tanpa Picker, destination lama tanpa marker, akses folder dicabut, offline, API nonaktif, Viewer dan kegagalan setelah pemilihan. Log/antrean tetap tersimpan.
- **14 pemeriksaan Chrome headless** dan **9 pemeriksaan Firefox native headless** lulus pada build 1.5.1 dan profil sementara macOS. API Google serta pemilih layar pada tes Chrome disimulasikan; Firefox menguji log/tab/heartbeat/ekspor lokal. `web-ext` 10.9.0: **0 error, 1 warning Android**. Paket Chrome, Firefox dan reviewer source berhasil dibuat; **29 file executable** direproduksi identik.
- `npm run check` dan `git diff --check` lulus. Belum dikonfirmasi: pemberian akses Google, callback/token nyata, upload Google nyata, uji antar-akun dosen/mahasiswa sampai file tersimpan, Shared Drive, serta Windows/Linux.

Artefak lokal: `.build/drive-picker-shared-folder-selected.jpg`, `.build/drive-file-empty-folder-tests.log`, `.build/drive-file-1.5.1-chrome.log`, `.build/drive-file-1.5.1-firefox.log`, `.build/drive-file-1.5.1-lint.json`. Tidak menyimpan URL callback/token Google dalam bukti uji.

## Migrasi drive.file — build uji 1.5.0, 9 Desember 2026

- **133 tes otomatis lulus**. Kasus baru memeriksa request drive.file saja, parameter Google Picker untuk folder pada Chrome/Firefox, callback query+fragment, state/redirect, pembatalan, folder berbeda, pilihan kosong/multipel, token berizin penuh, token lama, serta pemeliharaan log/antrean setelah kegagalan. Token lama tidak boleh mencapai API; revocation eksplisit masih tersedia.
- `npm run check`, `git diff --check`: lulus. **10 halaman HTML dan 172 tautan/aset/anchor lokal** tervalidasi.
- **14 pemeriksaan Chrome headless lulus**, memakai profil sementara dan build `dist/chrome/` 1.5.0. Popup EN/ID dan versi benar; IndexedDB, MediaRecorder, ekspor JSON/CSV/WebM nyata; sumber layar canvas dan API Drive simulasi. Drive aktif tetap tanpa unduhan otomatis; antrean tiga aset gagal/offline dapat di-retry ke satu subfolder peserta.
- **9 pemeriksaan Firefox native headless lulus**, Firefox 161.0.1 macOS arm64, profil sementara dan build Firefox 1.5.0. Tab/URL, heartbeat, akhir sesi, unduhan JSON/CSV nyata, serta berhenti mencatat setelah selesai. Tes ini tidak menjalankan OAuth atau Picker Google.
- `web-ext` 10.9.0: **0 error, 1 warning** khusus Android 140; Android bukan target. Pemeriksaan update tool tidak dapat menulis direktori konfigurasi sandbox, tanpa menggagalkan lint.
- Paket Chrome ZIP, Firefox XPI/ZIP dan source reviewer 1.5.0 berhasil dibuat; **29 file executable** source reviewer identik byte per byte. Tidak mengirim paket ke store.
- Belum diuji: layanan OAuth/Google Picker dengan response_type=token pada client sebenarnya; pemilihan dan upload ke folder Google nyata (termasuk folder bersama/resource key/Shared Drive), pemulihan file lama di bawah drive.file, revocation nyata, pemilih monitor native, serta Windows/Linux. Unit test callback Google memakai provider simulasi, bukan bukti kompatibilitas layanan Google.
- Konfigurasi `.env` produksi tidak diubah, project/client uji belum dibuat oleh implementasi ini, Data Access Google belum diganti, dan email reviewer belum dibalas. Pengujian nyata serta distribusi versi baru harus mendahului klaim “Confirming narrower scopes”. Ikuti [langkah uji migrasi](DRIVE-RECORDING.md#uji-migrasi-drivefile).

Artefak lokal: `.build/drive-file-chrome-test.log`, `.build/drive-file-firefox-test.log`, `.build/drive-file-firefox-lint.json`, `.build/browser-popup-result.json`, `.build/popup-1.5.0-start.png`. Arsip hasil tes tidak dikirim ke situs publik.

## Rilis publik Firefox — 4 Desember 2026

[Listing Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/) tersedia untuk umum. Pemeriksaan tanpa akun melalui [API publik resmi Mozilla](https://addons.mozilla.org/api/v5/addons/addon/catatan-ujianku/) mengonfirmasi `is_disabled: false`, `is_experimental: true`, current version **1.4.4**, minimum Firefox **140.0**, dan file berstatus **public**. Halaman HTML dari pemeriksaan HTTP otomatis menampilkan Client Challenge, sehingga status diverifikasi melalui API tersebut.

README, panduan Firefox, status pengajuan, dokumentasi pengelola/reviewer, serta tombol instalasi dan footer website EN/ID diperbarui ke listing resmi. Source/build **1.4.5** tetap dibedakan dari rilis publik **1.4.4**. Riwayat review/pengujian bertanggal di bawah dipertahankan. Perubahan ini hanya dokumentasi dan tautan; tidak mengulang tes runtime, instalasi Store atau OAuth Google.

Parser HTML memeriksa **10 halaman** dan **172 tautan/aset/anchor lokal**, canonical URL, bahasa EN/ID, link Add-ons pada seluruh footer, dan tombol instalasi Firefox pada kedua homepage. Tautan file relatif pada dokumen pemasangan yang diperbarui serta `git diff --check` lulus.

## OAuth dan paket 1.4.5 — 4 Desember 2026

- `npm test`: **114 lulus**, termasuk revocation POST, kegagalan jaringan/HTTP, token segera dibuang, log/antrean dipertahankan, larangan popup mengakses perintah token host, serta koneksi Google yang tertunda tidak menahan akhir ujian.
- `npm run check` dan `git diff --check`: lulus.
- Chrome headless macOS, profil terisolasi: **14 pemeriksaan lulus**. IndexedDB/MediaRecorder serta unduhan JSON/CSV/WebM nyata; sumber video canvas dan pemilih layar disimulasikan; API Drive dimock. Tidak ada akun Google yang dihubungkan.
- Firefox native headless macOS: **9 pemeriksaan lulus**, meliputi perpindahan tab, URL bersih, heartbeat, akhir sesi dan unduhan JSON/CSV nyata. Peluncuran debugger pertama ditolak; pengulangan berhasil. Callback dari API browser: `http://127.0.0.1/mozoauth2/8bfa639658ca0678db73868dd0ef535d5785abf6`.
- Paket Chrome ZIP, Firefox XPI/ZIP dan reviewer source dibangun ulang; **29 file executable** source reviewer identik byte per byte. Tautan Privacy pada paket memakai domain resmi.
- Google Cloud: branding verified; full Drive, kategori Drive productivity, justifikasi tersimpan. Prepare for verification masih memblokir dengan **missing demo video**. Formulir juga membawa temuan homepage lama meski branding disetujui; penjelasan sudah disiapkan.
- Setelah persetujuan pemilik, callback Firefox loopback di atas dikonfirmasi terdaftar pada Authorized redirect URIs Web client 1 setelah halaman dimuat ulang pada 4 Desember 2026. Pemeriksaan konfigurasi ini tidak mengulangi login atau upload Google nyata.
- Belum diverifikasi: endpoint revocation Google dengan token nyata, OAuth/upload Google nyata pada 1.4.5, pemilih monitor native, Windows/Linux, persetujuan restricted scope/CASA. Paket 1.4.5 belum merupakan rilis store. Lihat [bahan reviewer](GOOGLE-REVIEW.md).


## Domain resmi dan Chrome Web Store — 3 Desember 2026

Website resmi berpindah ke **https://catatan-ujianku.jagaiot.com/**. Perubahan `docs/CNAME` milik pengguna diambil dari `main` melalui fast-forward ke `a795ab1`, lalu dokumentasi, canonical URL seluruh halaman EN/ID, tautan Privacy pada source popup, dan tombol instalasi diperbarui. README kini mengutamakan [Chrome Web Store](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk); Developer mode/Load unpacked tetap dijelaskan di DEVELOPMENT.md.

Pemeriksaan HTTP publik tanpa login mengonfirmasi listing Chrome merespons **200**, berjudul **Catatan Ujianku - Chrome Web Store**, dan menyertakan **Add to Chrome**. Ini memverifikasi tersedianya listing, bukan pengujian instalasi atau OAuth dari paket Store. Status Firefox tidak diperiksa ulang pada perubahan dokumentasi ini.

Parser HTML memeriksa **10 halaman** dan **182 tautan/aset/anchor lokal**, bahasa EN/ID, canonical URL domain resmi, serta link Chrome pada setiap halaman. Tidak ada alamat website lama pada source teks terlacak. Tag Google tambahan dari pemilik terpasang satu kali di `<head>` homepage; tag sebelumnya dipertahankan. `npm run check` dan `git diff --check` lulus. Pemeriksaan ini tidak menjalankan ulang suite runtime atau perekaman browser karena perubahan hanya dokumentasi, metadata dan tautan.

Sebelum publikasi revisi ini, **13 URL** pada domain baru (10 HTML, CSS, logo dan alias `/id/`) sudah merespons HTTP 200. Pemeriksaan tersebut membuktikan domain dan halaman dapat diakses, sedangkan tag/canonical/CTA baru diperiksa di source sampai deployment selesai.

Tag yang dipublikasikan tetap perlu diverifikasi melalui Search Console. Pembaruan source tidak mengubah konfigurasi Google Cloud, isian listing store atau paket extension yang sudah terpasang. Hasil audit lama di bawah tetap merupakan riwayat pada tanggalnya.

## Firefox Add-ons — 1 Desember 2026

Paket Firefox 1.4.4 berhasil dibangun; nama tetap Catatan Ujianku dan ikon manifest berukuran 16/32/48/128 piksel. `npm test`: **110 lulus**, `npm run check`: lulus. `web-ext` 10 dan validator upload AMO: **0 error, 1 warning** untuk Android 140. Pengajuan hanya menargetkan Firefox desktop.

Arsip source reviewer berhasil dibangun ulang tanpa `.env` asli: **29 file extension identik byte per byte** dengan paket unggahan. Source disertakan pada pengajuan; halaman AMO menampilkan **Version Submitted** untuk 1.4.4. Belum ada klaim persetujuan/publikasi.

Smoke test pada **Firefox 161.0 headless, macOS arm64**, profil sementara, identitas dummy dan server fixture localhost: **9 pemeriksaan lulus** — mulai sesi, URL disanitasi, perubahan URL, perpindahan tab, heartbeat alarm sekitar 30 detik, status Firefox, akhir sesi tersimpan, JSON/CSV benar-benar terunduh, serta tidak menambah event setelah selesai. Laporan lokal: `.build/firefox-native-result.json`. `mediaSource` dan `getDisplayMedia` tersedia, tetapi pemeriksaan ketersediaan API bukan bukti rekaman berhasil. Peluncuran pertama gagal terhubung ke debugger; percobaan berikutnya berhasil. Assertion skrip awal diperbaiki agar membaca `type`, bukan `reason`; tidak ada perubahan runtime untuk meluluskan test.

**Belum diuji pada versi Firefox ini:** picker/rekaman layar asli, izin layar OS, OAuth/upload Drive, interaksi manual toolbar, berpindah aplikasi/kembali, restart dan pemulihan sesi, Windows/Linux native. Pengujian lama di bawah adalah riwayat, bukan bukti fitur terbaru. Cara mengulang dan catatan reviewer ada di [panduan pengajuan](FIREFOX-SUBMISSION.md).

## Aset Chrome Web Store — 1 Desember 2026

`npm run assets:store` / `node scripts/create-store-assets.mjs` berhasil memakai Chrome headless dengan profile sementara dan source extension 1.4.4. UI popup asli dimuat dalam iframe pada bingkai presentasi HTML/CSS. Identitas contoh `Peserta Demo / DEMO-001 / UTS-DEMO` diisi lewat formulir; sesi benar-benar dimulai, perpindahan tab diamati, lalu sesi diakhiri dan JSON/CSV selesai diunduh ke folder sementara. Tidak mengganti teks/status UI atau menyisipkan log buatan. Tidak merekam layar pengguna atau menghubungkan akun Google untuk aset ini.

Hasil: empat screenshot 1280×800 per bahasa EN/ID; promo kecil 440×280 dan marquee 1400×560 untuk kedua pilihan bahasa; serta satu ikon PNG transparan 128×128. Total 13 gambar. Kedua belas JPEG diperiksa sebagai 8-bit/3 komponen tanpa alpha dan dimensinya sesuai manifest aset. PNG diperiksa sebagai RGBA 128×128, sudut transparan, dan artwork tetap terlihat. Gambar diperiksa secara visual, termasuk formulir/persetujuan, status aktif, hasil ekspor, logo, serta teks promo. ZIP dibandingkan dengan seluruh file output dan integritas CRC valid.

`npm run check` lulus. Tidak ada perubahan logika runtime extension dan tidak menambah unit test untuk aset ini. Aset belum diunggah/diajukan ke Chrome Web Store oleh script; penerimaan/review Store belum diverifikasi. Lihat `store-assets/README.md` untuk pemetaan file ke kolom upload.

## Audit GitHub Pages dan Google Production — 1 Desember 2026

`git pull --ff-only origin main` berhasil dari `0d675fb` ke `ee10a74`, tanpa konflik atau perubahan lokal sebelumnya. Source website hasil merge berada di `docs/`. Pembacaan konfigurasi GitHub Pages terautentikasi menunjukkan `main` + `/docs`, HTTPS aktif, public, status `built`. Build/deployment `46489346327` berakhir `success`.

Pemeriksaan HTTP langsung tanpa kredensial pada 1 Desember 2026 mengonfirmasi homepage project di alamat GitHub Pages sebelum migrasi domain, Privacy, Terms, Support, Deletion, kelima halaman ID, CSS, dan logo semuanya HTTP 200. Root user site saat itu HTTP 404. Hasil historis ini tidak menjadi pemeriksaan domain baru; lihat bagian migrasi domain di atas untuk pemeriksaan terbaru.

Pemilik memilih `ahmad.fauzan1603@gmail.com` untuk kontak publik. Source Privacy/Support/Deletion EN/ID diperbarui dengan enam tautan mailto. Disclosure stop sharing diperbaiki agar tidak mengklaim log ikut berhenti, dan batas browser/profile serta request background diperjelas. Parser HTML memverifikasi 10 halaman, 172 tautan/aset/anchor lokal, bahasa EN/ID, enam kontak, kesesuaian logo, serta tidak adanya script/form. `npm test`: **110 test lulus**; `npm run check` lulus.

Hasil HTTP 200 pada audit di atas berasal dari website sebelum revisi email/disclosure dipublikasikan; hasil tersebut perlu dibedakan dari pemeriksaan deployment revisi berikutnya. Riwayat publikasi tersedia di GitHub Actions → pages build and deployment. Tidak ada perubahan pada Google Cloud, Search Console, scope atau status Production. Verifikasi authorized domain, penerimaan GitHub Pages oleh reviewer Google, demo reviewer, serta persetujuan brand/restricted scope belum terverifikasi. Lihat GOOGLE-PRODUCTION.md untuk URL dan checklist yang diperbarui.

## 1.4.4 — logo dengan latar transparan

Latar kotak hijau/putih dihapus menggunakan imagegen; karakter, buku, nameplate, dan tulisan Catatan Ujianku dipertahankan. `extension/icons/logo.png` sekarang PNG RGBA 1254×1254 dengan transparansi nyata, termasuk keempat sudut. Alpha hasil imagegen dipertahankan saat disalin ke project dan paket. Border-radius pada elemen gambar popup dihapus agar siluetnya ditampilkan langsung.

`npm run check` dan `EXTENSION_TEST_DIR=dist/chrome npm run test:browser` lulus. Screenshot `.build/popup-1.4.4-start.png` diperiksa secara visual: tidak ada bidang kotak di belakang logo dan header tetap rapi. Alur EN/ID, izin layar simulasi, IndexedDB, perekaman canvas, ekspor lokal, serta antrean upload Drive simulasi juga tetap lulus pada harness yang sama. Tidak menambah unit test untuk perubahan aset/CSS ini; 110 unit test terakhir lulus pada 1.4.3.

Chrome ZIP/CRX dan Firefox unsigned XPI/ZIP 1.4.4 dibangun ulang. Integritas ZIP/CRC, kesesuaian 25 file dengan folder build, versi manifest, logo dengan alpha yang sama, serta pengecualian `.env`/PEM diperiksa. Firefox native, picker layar asli, dan upload Google asli tidak diuji ulang untuk perubahan logo ini.

## 1.4.3 — tujuan akhir sesi, validasi folder, dan logo

`npm test`: **110 test lulus**. `npm run check`: sintaks source dan script valid. Delapan kasus tambahan memeriksa akhir sesi dengan Drive aktif tanpa token atau saat upload/penyimpanan antrean gagal tidak mengunduh otomatis, data lokal tetap ada, unduhan manual tetap bekerja, akhir sesi tanpa Drive mengunduh video, metadata folder tanpa `parents` dikonfirmasi lewat pencarian dalam induk, respons create minimal dikonfirmasi lewat GET, folder pindah/nama salah tetap ditolak, dan file remote tanpa `parents` dikonfirmasi tanpa upload duplikat.

`EXTENSION_TEST_DIR=dist/chrome npm run test:browser` lulus pada Chrome headless macOS dengan profile sementara. Drive aktif menghasilkan **0 unduhan otomatis** dan tiga aset antre lokal; retry melalui API Drive simulasi menyelesaikan **3/3** tanpa unduhan. Sesi berikutnya tanpa Drive benar-benar mengunduh **3 file JSON/CSV/WebM**, dengan isi JSON dan header/ukuran WebM diperiksa. EN/ID, posisi header, checkbox sebagai flag, penolakan window/tab/izin batal sebelum sesi dibuat, MediaRecorder asli dari canvas, penutupan popup, serta IndexedDB/migrasi tetap lulus. Picker layar dan API Google disimulasikan; tidak merekam desktop pribadi.

Logo PNG asli pengguna disalin tanpa perubahan pixel ke `extension/icons/logo.png` dan dipakai oleh manifest Chrome/Firefox, notifikasi, dan header popup. Screenshot EN/ID `.build/popup-1.4.3-start.png` dan `.build/popup-1.4.3-id.png` diperiksa secara visual: logo, judul, tautan bahasa, dan versi tidak bertabrakan pada popup 390px.

Diagnosis pada popup pengguna menemukan sesi selesai dengan tiga file lokal tetapi **0/3** terkirim karena validasi folder peserta gagal. Pembacaan Drive menunjukkan folder peserta bernama sesuai berada di dalam folder tujuan; metadata yang dinormalisasi konektor tidak menyertakan induknya. Ini tidak membuktikan bentuk respons mentah API extension. Perbaikan mempertahankan pemeriksaan ID/nama/tipe/akses dan memverifikasi keanggotaan lewat pencarian yang dibatasi induk ketika metadata tidak lengkap. Popup asli kemudian teramati menjalankan **v1.4.3**, tetapi token telah kedaluwarsa/hilang dan perlu koneksi ulang. Pemilihan akun dan percobaan kirim selanjutnya diserahkan kepada pengguna. Sesudahnya, pembacaan langsung folder peserta di Google Drive mengonfirmasi **ketiga file sesi yang sama telah ada**: JSON 5.962 byte, CSV 4.029 byte, dan WebM 928.296 byte, dengan waktu pembuatan sesudah perbaikan. Keberadaan dan ukuran file pada Drive asli terverifikasi; isi log dan pemutaran video pengguna tidak dibuka. Retry jaringan terputus/resumable ke Google asli dan jaminan tidak duplikat saat request bersamaan tetap hanya diuji dengan API simulasi.

Build Chrome ZIP/CRX dan Firefox unsigned XPI/ZIP 1.4.3 berhasil. Masing-masing berisi 25 file; integritas ZIP/CRC, kesesuaian seluruh file dengan folder build, versi manifest/katalog EN/ID, logo persis dengan lampiran asli, dan pengecualian `.env`/PEM diperiksa. Pengujian otomatis tidak mencakup Firefox native terbaru, Windows/Linux native, picker/izin layar asli, atau rekaman panjang selama ujian.

## 1.4.2 — posisi judul dan nama produk

Judul dan subjudul dinaikkan: judul sejajar dengan en/id dan versi pada baris pertama, subjudul pada baris kedua. Nama **Catatan Ujianku** dipertahankan pada kedua bahasa di popup, metadata browser, dan judul notifikasi; subjudul/teks lain tetap diterjemahkan. Screenshot EN/ID .build/popup-1.4.2-start.png dan .build/popup-1.4.2-id.png diperiksa secara visual; judul tidak bertabrakan dengan kontrol bahasa/versi pada popup 390px.

`npm test`: **102 test lulus**. Uji Chrome headless pada hasil build lulus, termasuk EN/ID, alur izin rekaman, penyimpanan, unduhan, dan upload folder peserta simulasi. Picker layar dan Google Drive disimulasikan; tidak ada uji Firefox/Windows/Linux native atau upload Google nyata pada versi ini.

## 1.4.1 — tautan bahasa ringkas dan label ID

`npm test`: **102 test lulus**; pemeriksaan sintaks valid. Chrome headless pada hasil build memeriksa bahwa en/id berfungsi dan tersimpan, posisinya di kiri badge versi pada baris yang sama, dropdown/slogan tidak ada, dan label identitas tampil **ID**. Screenshot EN/ID diperiksa secara visual pada .build/popup-1.4.1-start.png dan .build/popup-1.4.1-id.png. Alur izin layar, penolakan window/tab/pembatalan sebelum sesi dibuat, MediaRecorder dari canvas, akhir sesi, download, serta upload folder peserta simulasi tetap lulus. Key data `nim` dipertahankan untuk kompatibilitas arsip.

Chrome ZIP/CRX dan Firefox XPI/ZIP 1.4.1 berhasil dibangun memakai .env yang ada. Integritas ZIP/CRC, kesesuaian file dengan folder build, manifest default_locale en, katalog metadata EN/ID, dan pengecualian .env/PEM diperiksa. Picker layar dan Drive disimulasikan; Firefox/Windows/Linux native dan Google Drive nyata tidak diuji pada versi ini.

## 1.4.0 — EN/ID dan izin layar saat mulai

`npm test`: **102 test lulus**. `npm run check`: sintaks source dan script valid. Sebelas kasus tambahan memeriksa default EN/fallback, key dan placeholder EN/ID, persistensi pergantian bahasa, terjemahan pesan tersimpan, label HTML/metadata manifest, ekspor stabil mengikuti bahasa sesi, validasi sebelum picker, penolakan window/tab/unknown, pembatalan/retry, mulai tanpa video tanpa picker, monitor diterima, start duplikat, dan penutupan percobaan sesi jika encoder gagal. Kasus regresi lama dijalankan dengan locale ID secara eksplisit; pengujian baru mencakup kedua locale dan default EN.

Uji Chrome headless macOS pada profile sementara dan hasil build memeriksa: default English; penggantian EN → ID → EN; label, pesan, pilihan bahasa setelah popup ditutup/dibuka; checkbox menyimpan flag tanpa memanggil getDisplayMedia atau membuat stream/file; Start exam menolak window/tab dan izin batal tanpa sesi baru; monitor memulai MediaRecorder asli dari canvas; popup ditutup tidak menghentikan rekaman; akhir dan download JSON/CSV/WebM; migrasi IDB; upload ke folder peserta dan tautan popup memakai API Drive simulasi. Screenshot .build/popup-1.4.0-start.png (EN), .build/popup-1.4.0-id.png (ID), dan .build/popup-1.4.0.png. Hasil di .build/browser-popup-result.json.

**Picker layar asli/browser/OS dan Google Drive nyata tidak diuji pada versi ini.** Pemilih layar disimulasikan dengan canvas dan settings monitor/window/tab; Google API disimulasikan tanpa memakai akun pengguna. Firefox native, Windows/Linux native, dan rekaman panjang masih memerlukan uji penerimaan. Tidak ada izin browser baru atau perubahan Google Cloud/billing pada versi ini.

## 1.3.3 — subfolder nama dan NIM

`npm test`: **91 test lulus**. `npm run check`: sintaks source dan script valid. Tambahan 13 kasus menguji nama Unicode/sanitasi, pembuatan di induk yang benar, escape query/pencarian terbatas parent/Shared Drive/resource key, pemakaian folder yang sudah ada, pagination, respons create hilang dan restart, gagal persist sebelum create, HTTP 409, folder dipindah/renamed/read-only/trashed/hilang, JSON/CSV/video dengan tujuan sama, retry/offline, sesi berikutnya/NIM berbeda, dua pengiriman bersamaan, dan kompatibilitas antrean lama. Respons Drive disimulasikan; tidak memakai akun/isi Drive pengguna.

`EXTENSION_TEST_DIR=dist/chrome npm run test:browser` lulus pada Chrome headless macOS dengan profile sementara. **IndexedDB asli** memverifikasi migrasi schema 2 → 3 mempertahankan rekaman dan antrean lama serta menyimpan reservasi folder. Alur popup, MediaRecorder dari canvas, penutupan popup, finalisasi/unduhan JSON/CSV/WebM, retry API Drive simulasi, tiga aset dalam satu subfolder, persistensi cache folder, dan tautan folder peserta pada popup lulus. Hasil di .build/browser-popup-result.json; screenshot popup .build/popup-1.3.3-start.png dan .build/popup-1.3.3.png. Picker layar dan Google API disimulasikan.

Pengguna mengonfirmasi koneksi Drive sudah berhasil sebelum perubahan folder peserta ini. **Pembuatan subfolder/upload nyata versi 1.3.3 belum diverifikasi ke Google Drive**; demikian pula Firefox native, Windows/Linux, dan pengiriman bersamaan dari instalasi berbeda. Tidak ada perubahan Google Cloud, sharing, atau billing oleh agen pada pengerjaan ini.

Build Chrome ZIP/CRX dan Firefox XPI/ZIP 1.3.3 berhasil memakai .env yang ada. Manifest, integritas ZIP/CRC, kesesuaian seluruh 20 file dengan folder build, serta pengecualian .env/PEM diperiksa pada keempat paket. Tidak ada izin browser baru untuk fitur ini.

## 1.3.2 — diagnosis HTTP 403 Drive

`npm test`: **78 test lulus**. `npm run check`: sintaks source dan script valid. Lima test tambahan memeriksa kode legacy `accessNotConfigured` dan ErrorInfo `SERVICE_DISABLED`, izin OAuth/file/Workspace, batas API/Drive penuh, respons non-JSON/tidak dikenal, serta upload gagal yang mempertahankan file ID/URL sesi/offset. Respons Google disimulasikan. Token dan detail mentah tidak disalin ke pesan atau storage lokal.

Pemeriksaan read-only Google Cloud pada project pengguna menemukan tombol **Enable** untuk Google Drive API. Pengguna kemudian melaporkan sudah mengaktifkannya. Aktivasi dilakukan pengguna; keberhasilan Cek koneksi dan upload ke Google sesudah aktivasi **belum diverifikasi**. Tidak ada perubahan izin folder, status Production, atau billing oleh agen.

Build Chrome ZIP/CRX dan Firefox XPI/ZIP 1.3.2 berhasil dengan konfigurasi .env yang ada. Manifest, integritas ZIP/CRC, kesesuaian seluruh 20 file dengan folder build, serta pengecualian .env/PEM diperiksa pada keempat paket. Tidak menjalankan ulang uji browser sintetis karena perubahan hanya diagnosis respons HTTP; belum menguji upload Google nyata sesudah aktivasi.

## 1.3.1 — versi popup dan diagnosis redirect OAuth

`npm test`: **73 test lulus**. Tambahan menguji kegagalan OAuth yang menampilkan URI persis yang dikirim dan panduan Authorized redirect URIs tanpa menyalin error/token mentah. Versi popup dibaca dari runtime.getManifest(), sehingga tidak mengikuti versi source yang belum di-Reload.

Uji Chrome headless memeriksa badge versi sesuai manifest, URI tampilan/copy sama dengan helper OAuth, serta fallback pemilihan teks saat clipboard ditolak. Clipboard dan API Google disimulasikan; tidak membaca clipboard pengguna atau melakukan login Google. Uji build dapat memakai `EXTENSION_TEST_DIR=dist/chrome` untuk memverifikasi konfigurasi hasil .env.

Diagnosis read-only pada browser pengguna mengonfirmasi client Web application hanya memiliki callback OAuth Playground, sedangkan popup memakai callback chromiumapp.org milik ID instalasinya. Pengguna kemudian melaporkan telah menambahkan URI tersebut. Pengguna memperbarui .env sesudah itu; Chrome/Firefox/CRX telah dibangun ulang dan konfigurasi paket dibandingkan dengan .env terbaru tanpa mencatat nilainya. Perubahan Google Cloud dilakukan pengguna; login/upload nyata setelah perubahan belum diverifikasi oleh pengujian otomatis.

## 1.3.0 — refactor popup, 30 November–1 Desember 2026 (Asia/Jakarta)

`npm test`: **72 test lulus**, mencakup log/fokus/AI/URL/export/quota sebelumnya dan refactor popup/background. `npm run check` memeriksa sintaks seluruh source dan script.

Kasus baru mencakup:

- Urutan URL Drive → checkbox layar → Nama lengkap, tanpa input password/halaman setting/tab perekam.
- Mulai/akhir sesi dan unduh ulang tanpa kode dosen, termasuk endpoint internal sesi berakhir.
- Drive kosong atau konfigurasi OAuth tidak tersedia tetap mengizinkan log dan ekspor lokal.
- Checkbox menyiapkan izin/stream tanpa menyimpan video sebelum Mulai ujian.
- Pemilihan layar terlambat setelah dibatalkan dihentikan tanpa file/stream tertinggal.
- Host baru memulihkan rekaman tertinggal sebagai interrupted dengan akhir tidak diketahui.
- Firefox hanya meminta mediaSource screen yang didukung; tidak fallback ke kamera.
- Pemulihan storage host dapat dicoba lagi, serta pemisahan error transfer dari rekaman.
- Lisensi MIT dan manifest offscreen khusus Chrome.

`npm run test:browser` memakai **Chrome 158.0.8127.88 headless di macOS**, profile baru, bukan profile utama:

- UI popup benar-benar dimuat. Tidak membuat tab pengaturan/perekam.
- IndexedDB asli mempertahankan 20 chunk bersamaan, urutan/byte, dan penolakan anggaran secara atomik.
- getDisplayMedia/picker **disimulasikan** dengan canvas: window ditolak; monitor siap tanpa file sebelum sesi.
- **MediaRecorder asli** pada **offscreen document asli** menghasilkan WebM dari canvas. Menutup popup dan membukanya lagi tidak menghentikan stream/rekaman.
- Selesai tanpa kode menghentikan video/final chunk dan log. JSON, CSV, WebM benar-benar diunduh ke folder test; isi JSON dan byte WebM diperiksa.
- Google belum terhubung: tiga file antrean persisten dengan error dan data lokal dipertahankan. Coba ulang melalui popup menyelesaikan antrean memakai **Drive API simulasi**, bukan Google asli.
- Screenshot popup tersedia di .build/popup-1.3.0-start.png dan .build/popup-1.3.0.png. Hasil JSON di .build/browser-popup-result.json.

**Belum diverifikasi:** picker layar asli pada offscreen Chrome, background screen capture Firefox asli, izin Screen Recording OS, OAuth/redirect/folder Google nyata, upload/resume ke Google sebenarnya, Windows/Linux native, dan rekaman panjang selama ujian. Source default tetap kosong; Client ID pengguna dari .env diterapkan pada hasil build tanpa dimasukkan ke catatan pengujian. Uji sintetis tidak menggantikan pengujian ini. Headless/CDP dapat memakai nama download generik; parameter nama file pada source tetap menyertakan NIM/kode ujian/waktu/session ID, perlu uji manual browser normal.

Build akhir Chrome ZIP/CRX dan Firefox XPI/ZIP 1.3.0 berhasil. Setiap paket memiliki 20 file yang cocok dengan source (config.js hasil build memuat OAuth dari .env), termasuk LICENSE MIT, tanpa tools.html/password ekspor atau kunci privat. Integritas ZIP serta tanda tangan CRX3 RSA/SHA-256 diperiksa; ID kunci tetap pkagicmpbcaigniclildmlbkiceabjic. XPI belum ditandatangani Mozilla. Instalasi CRX/XPI versi baru melalui UI browser belum diuji.

## Menjalankan

```sh
npm test
npm run check
npm run test:browser
```

Unit test/build membutuhkan Node.js 20+ tanpa dependency npm. Test browser membutuhkan Node.js 22+, Chrome desktop terbaru dan izin menjalankan browser/localhost; CHROME_BIN dapat diatur. Profile/hasil dummy di .build/. API Google dan picker disimulasikan; tidak memakai akun atau merekam desktop pengguna.

## Uji penerimaan sebelum ujian

1. Load unpacked/temporary add-on pada setiap OS/browser target. Pastikan semua pengaturan hanya di popup dan tidak ada permintaan kode dosen.
2. Tanpa Drive/video: isi identitas, mulai, pindah tab/URL, keluar aplikasi/kembali, tutup popup >30 detik, selesai dan ekspor ulang. Log lokal harus tetap ada.
3. Centang video: belum boleh ada picker/rekaman. Klik Mulai ujian; batalkan picker atau pilih window/tab (harus ditolak tanpa sesi baru), lalu coba lagi dan pilih seluruh monitor. Sesi/video baru dimulai setelah sumber diterima. Tutup popup selama beberapa menit, lalu cek rekaman masih berjalan.
4. Selama sesi, checkbox dikunci. Stop sharing dari browser: video berhenti, log tetap aktif. Gunakan Lanjutkan rekaman seluruh layar dan pilih monitor lagi untuk file baru. Selesai menghentikan semua stream dan menunggu final chunk; periksa WebM dapat diputar.
5. Konfigurasikan OAuth test client. Cek link viewer (ditolak), writable (berhasil), folder dicabut/trashed (gagal). Popup yang tertutup saat login Google tidak boleh menghilangkan status hasil.
6. Dengan Drive aktif, Selesai dan Kirim ke Drive tidak boleh memulai unduhan. Tutup popup saat upload; periksa seluruh file akhirnya di subfolder peserta. Putus koneksi di tengah upload besar, autentikasi ulang bila perlu dan retry pada sesi arsip yang sama. Tidak boleh mengunduh otomatis atau menduplikasi file yang sudah dikonfirmasi. Unduh manual tetap dapat dipakai bila diinginkan. Tanpa Drive, akhir sesi mengunduh JSON/CSV/video otomatis.
7. Restart/reload/crash: log/interupsi dipertahankan; rekaman lama tidak dinyatakan berakhir pada waktu buatan. Pilih layar lagi untuk melanjutkan. Tidak menjamin video parsial dapat diputar.
8. Turunkan anggaran pada salinan extension tes, jangan memenuhi disk utama. Error harus terlihat, video berhenti, bagian lama ada, dan log lokal tetap bekerja bila ruangnya tersedia.

## Riwayat verifikasi

Versi 1.2.0 memiliki 59 unit test dan uji headless IDB/MediaRecorder dengan canvas pada tab kontrol lama. Versi 1.1.0 memiliki 44 unit test metadata AI, tanpa uji XHR native. Versi 1.0.0 pernah diuji langsung pada Chrome/Firefox macOS untuk tab/fokus/heartbeat/reload dan unduhan JSON/CSV. Hasil historis itu tidak membuktikan fitur baru 1.3.0 sudah diuji native.


## Konfigurasi .env pada build

Pengujian tambahan memeriksa parsing literal/quote/komentar tanpa eksekusi shell, prioritas client bersama/per-browser/shell, validasi ID/redirect tanpa menampilkan nilai credentials, `.env` opsional, serta staging yang memasukkan OAuth publik saja. `.env`, `.env.local`, dan kunci PEM tidak masuk output; source config.js tidak diubah. Pengujian memakai project sementara dan Client ID dummy, bukan nilai `.env` pengguna. Hasil config.js build sengaja berbeda dari source karena memuat konfigurasi yang diterapkan.

`npm run build:chrome` menghasilkan dist/chrome untuk Load unpacked serta ZIP; builder Firefox/CRX membaca `.env` yang sama. OAuth/login/upload Google nyata tetap belum diverifikasi.

Verifikasi build dengan `.env` pengguna: konfigurasi Chrome/Firefox pada folder unpacked dan ZIP/XPI/CRX cocok dengan konfigurasi build yang diharapkan; integritas ZIP valid, tetap 20 file, dan tidak ada file .env atau PEM dalam paket. Tidak ada nilai Client ID/credentials yang ditulis ke hasil test.
