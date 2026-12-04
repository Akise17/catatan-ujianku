# Drive opsional dan rekaman dari popup — 1.4.5

Seluruh pengaturan pengguna ada di popup toolbar. URL folder Drive dan **Cek koneksi** berada di atas Nama lengkap; checkbox rekaman di bawah URL. Tidak ada halaman setting/tab perekam. Semua ekspor/akhir sesi bebas kode. Lihat [README](README.md) untuk instalasi dan alur lengkap.

## Google Drive

Biarkan URL kosong untuk lokal. Mengisi link dan menekan **Cek koneksi** menyatakan persetujuan mengirim identitas, log tab/fokus/request AI, dan video yang dipilih ke folder itu setelah selesai. Google dapat menampilkan dialog login/OAuth resmi. Popup dapat tertutup saat dialog muncul; proses koneksi dijalankan background dan hasil tersimpan untuk dilihat saat popup dibuka lagi. Jika pemeriksaan gagal, folder sebelumnya tidak diganti; periksa status/tujuan aktif. Kosongkan lalu Cek koneksi untuk menonaktifkan tujuan; gunakan **Informasi koneksi Google → Putuskan Google** untuk menghapus token lokal dan meminta pencabutan izin ke Google.

Extension memeriksa folder benar, tidak di-trash, dan `capabilities.canAddChildren`. Akun Viewer ditolak. Folder tidak perlu publik dan tab Drive tidak perlu terbuka. Folder peserta mewarisi akses induk; pembagian subfolder tidak otomatis membatasi akses Editor folder bersama. Link folder bukan credentials dan tidak memungkinkan upload anonim.

Jika tujuan Drive aktif, **Selesai dan Kirim ke Drive** mengantrekan JSON/CSV/WebM tanpa mengunduh otomatis. Ini tetap berlaku saat offline, token kedaluwarsa, atau transfer gagal. Sambungkan kembali lalu gunakan **Send / Retry to Drive** pada sesi yang sama. Tanpa Drive, tombol selesai mengunduh file otomatis. Data lokal tetap dipertahankan pada kedua alur; tombol unduh manual tetap tersedia.

### Folder peserta otomatis

Versi 1.3.3 mengunggah JSON, CSV, dan seluruh video sesi ke **subfolder `Nama Lengkap - ID`** di dalam folder yang diisi pada popup. Identitas diambil dari sesi tersimpan, bukan isian popup yang mungkin telah berubah. Spasi berlebih/kontrol dibersihkan, slash/backslash pada nama diganti tanda minus, dan Unicode dipertahankan. Nama/ID sama pada sesi/kode ujian lain memakai subfolder sama; nama file tetap memuat kode ujian, waktu, dan UUID sesi.

**Cek koneksi** hanya memeriksa folder induk; subfolder baru disiapkan ketika sesi selesai/dikirim. Pencarian dibatasi nama tepat, folder aktif, dan induk tersebut. Folder yang cocok dipakai kembali; jika ada beberapa dengan nama sama, hasil tertua dipilih. Untuk Shared Drive, pencarian memakai driveId yang didapat dari induk.

Cache folder disimpan di IndexedDB `participant_folders` (schema versi 3; rekaman/antrean lama dipertahankan). ID untuk pembuatan folder diambil dan disimpan **sebelum** request create. Retry/restart memeriksa ID tersebut, termasuk saat Google telah membuat folder tetapi responsnya hilang. Dua pengiriman di host yang sama diserialkan. Sesi baru dapat menemukan folder yang sama meskipun cache belum ada. Google Drive tidak menjamin nama folder unik; dua instalasi berbeda yang membuat folder bersamaan masih dapat menghasilkan dua folder bernama sama.

Seluruh aset antre lokal sebelum jaringan digunakan. Jika folder peserta tidak dapat disiapkan, tidak ada upload baru ke folder induk sebagai fallback. Folder yang sudah dikonfirmasi tetapi kemudian dipindah, diganti nama, dihapus, atau dicabut aksesnya menimbulkan error; pulihkan folder/akses sebelum retry. Popup **File sesi** menampilkan status serta tautan folder peserta setelah tujuan tersimpan.

Pada 1.4.3, hasil create dikonfirmasi lewat pembacaan metadata baru. Jika respons metadata tidak menyertakan `parents`, extension memverifikasi ID folder yang sama lewat pencarian yang dibatasi induk dan nama tepat. Parent yang bertentangan, nama berubah, folder terhapus, atau akses baca saja tetap ditolak. Folder kosong yang sudah dibuat oleh percobaan sebelumnya dapat dipakai kembali; tidak perlu memulai ujian baru. Setelah update, Reload extension lalu coba kirim ulang sesi arsip. Pesan ketidakcocokan menyertakan jenis pemeriksaan yang gagal (`id`, `name`, `type`, `trashed`, atau `parent`).

File yang telah terkirim sebelum perubahan ini tidak dipindahkan. Antrean lama yang sudah memiliki file ID/URL upload di induk diteruskan ke tujuan semula agar file/transfer tidak ganda; antrean lama yang belum memulai file remote mengikuti subfolder baru. Mengubah folder induk lewat popup membuat tujuan pengiriman baru sesuai pilihan pengguna.

Referensi: [Membuat folder dan menetapkan parents](https://developers.google.com/workspace/drive/api/guides/folder), [pencarian Drive](https://developers.google.com/workspace/drive/api/guides/search-files), [retry dengan ID yang disiapkan lebih dahulu](https://developers.google.com/workspace/drive/api/guides/manage-uploads#use_a_pre-generated_id_to_upload_files).

### Konfigurasi OAuth pengelola

1. Buat project Google Cloud milik pengelola, aktifkan **Google Drive API**.
2. Konfigurasikan Google Auth Platform/OAuth consent screen. Untuk pengembangan, status Testing dan daftar Test users sesuai akun penguji. Workspace kampus dapat membatasi persetujuan.
3. Buat OAuth client **Web application** untuk `identity.launchWebAuthFlow`, `response_type=token`, tanpa client secret. Bukan jalur `identity.getAuthToken`/client Chrome Extension.
4. Di popup **hasil build yang dipasang** buka **Informasi koneksi Google**, salin redirect URI, daftarkan persis di **Authorized redirect URIs**. Chrome memakai URI dari `identity.getRedirectURL()` yang terikat ID instalasi. Firefox memakai loopback yang ditangani identity API, `http://127.0.0.1/mozoauth2/<subdomain-identitas>`, tanpa server localhost pendamping.
5. Isi **`GOOGLE_CLIENT_ID` pada `.env` di root project** untuk kedua browser. Bila berbeda, gunakan `GOOGLE_CHROME_CLIENT_ID` / `GOOGLE_FIREFOX_CLIENT_ID`. Redirect opsional `GOOGLE_CHROME_REDIRECT_URI` / `GOOGLE_FIREFOX_REDIRECT_URI`; kosong memakai default yang ditampilkan. Lalu `npm run build:chrome` dan/atau `npm run build:firefox`. Pasang/Reload folder **dist/chrome/** atau **dist/firefox/** yang sudah dikonfigurasi, lalu Cek koneksi. Source extension/ tidak membaca `.env` langsung. Jika berpindah folder Load unpacked, ID/redirect Chrome dapat berubah; daftarkan URI hasil build yang benar. Client ID publik ikut dalam config.js paket, sedangkan `.env`/variabel selain allowlist tidak disertakan. Jangan memasukkan client secret, service-account key, token akun, atau password.
6. Tangani `redirect_uri_mismatch`, `invalid_client`, akun bukan test user, atau persetujuan diblokir dengan memperbaiki konfigurasi Cloud Console. Tanpa konfigurasi ini, lokal/log/video tetap tersedia.

Paste link arbitrary folder memakai scope **https://www.googleapis.com/auth/drive**. Scope luas/restricted ini diperlukan untuk alur yang ada; implementasi tidak memindai seluruh Drive. Alternatif `drive.file` memerlukan alur otorisasi folder seperti Picker dan belum diimplementasikan. Distribusi publik membutuhkan penilaian/verifikasi OAuth sesuai Google; lisensi open source tidak menggantikan verifikasi/persetujuan tersebut.

Untuk Firefox, callback `http://127.0.0.1/mozoauth2/...` adalah loopback khusus yang ditangkap API identity Firefox sebelum respons dimuat. Tidak perlu server localhost atau program pendamping. ID add-on tetap membuat URI ini stabil. [Dokumentasi Mozilla](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/identity#getting_the_redirect_url).

Token hanya di storage.session, tidak diekspor, hilang setelah restart dan dapat kedaluwarsa. Tidak ada refresh token. Cek koneksi kembali untuk autentikasi ulang. Putuskan Google menghapus token lokal lalu meminta pencabutan izin ke Google. Jika koneksi gagal atau token sudah tidak tersedia, popup mengarahkan ke Kelola akses Google untuk pencabutan manual. Log, video dan antrean tidak dihapus. Firefox meminta izin transmisi data opsional melalui UI bawaan browser dan memeriksanya sebelum request Drive. Menolak/cabut izin tidak menghentikan log lokal.

Upload baru dimulai setelah sesi selesai. Task, ID file, offset resumable, dan error disimpan di IndexedDB. Host latar memprosesnya walau popup ditutup. Resumable URL hanya lokal, tidak diekspor. File berstatus terkirim hanya setelah konfirmasi Google; retry memeriksa ID dan offset server. Kegagalan menunggu Cek koneksi/kirim ulang, bukan loop login atau retry tanpa batas. Data lokal tidak dihapus.

### Memperbaiki Error 400: redirect_uri_mismatch

Error ini berarti nilai redirect_uri permintaan tidak cocok persis dengan salah satu **Authorized redirect URIs pada OAuth client yang sama dengan Client ID di .env**. Ini bukan masalah akses Editor folder Drive. Halaman error Google sering tidak mengembalikan detail ke extension; setelah ditutup, popup akan menunjukkan URI yang dipakai untuk diperiksa.

1. Pastikan popup menampilkan versi **1.4.5**. Build dan Reload instalasi yang benar bila masih versi lama.
2. Di popup buka **Informasi koneksi Google → Salin redirect URI**. URI berasal dari instalasi yang sedang dipakai; jangan menebak atau menyalin milik folder/CRX lain.
3. Buka Google Cloud → Google Auth Platform → Clients → pilih OAuth client **Web application** yang sesuai .env.
4. Pada **Authorized redirect URIs**, klik Add URI dan tempel URI dari popup persis, termasuk https, hostname, path, dan `/` terakhir. Jangan menaruh callback pada **Authorized JavaScript origins**. Simpan dengan Save. URI OAuth Playground tidak menggantikan URI callback extension; pertahankan URI lain jika masih diperlukan aplikasi lain.
5. Coba Cek koneksi lagi setelah perubahan berlaku. Console Google menyatakan propagasi dapat memerlukan beberapa menit hingga beberapa jam. Tidak perlu mengubah .env jika client/URI yang dipakai sudah benar dan hanya registrasi Google yang kurang.

Referensi: [Aturan redirect Google](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow#redirect-uri-mismatch).

### Memperbaiki HTTP 403 saat Cek koneksi/upload

403 bukan selalu masalah izin folder. Versi 1.3.2 membaca kode error Google yang dikenal, membedakan API belum aktif, izin OAuth, izin file, kebijakan Workspace, batas API, dan penyimpanan Drive penuh. Respons mentah, token, dan metadata akun tidak ditampilkan/disimpan. Jika detail tidak tersedia, penyebab tidak ditebak.

- **Google Drive API belum diaktifkan** (`SERVICE_DISABLED` / `accessNotConfigured`): pilih project **pemilik Client ID di .env**, buka APIs & Services → Library → Google Drive API → **Enable**. Mengaktifkan API pada project lain tidak membantu. Setelah perubahan berlaku, Cek koneksi lagi; tidak perlu build jika Client ID tetap sama.
- **Izin OAuth belum mencukupi**: Informasi koneksi Google → Putuskan Google, lalu Cek koneksi dan setujui izin Drive kembali.
- **Izin file/folder**: pastikan link benar dan akun yang dipilih mempunyai izin menambahkan file (misalnya Editor). Status folder publik tidak menggantikan OAuth.
- **Kebijakan Workspace**: administrator kampus/organisasi mungkin harus mengizinkan akses aplikasi.
- **Batas API / Drive penuh**: antrean dan file lokal dipertahankan; coba ulang setelah kuota/ruang tersedia.

Referensi: [Diagnosis error Drive](https://developers.google.com/workspace/drive/api/guides/handle-errors).

## Rekaman seluruh monitor

Checkbox **hanya flag persisten**; mengubahnya tidak meminta izin, membuat stream, atau mengubah rekaman. Setelah identitas/persetujuan valid, klik **Start exam / Mulai ujian** membuka picker bila flag aktif. Window, tab, sumber tak terverifikasi, dan pembatalan izin ditolak **sebelum sesi baru dibuat**. Setelah seluruh monitor disetujui, sesi dan video dimulai. Jika encoder gagal setelah monitor disetujui, percobaan sesi ditutup dengan `screen_start_failed` dan semua track dihentikan.

Flag dikunci selama sesi aktif. Tombol stop sharing bawaan browser menghentikan video, sementara log tetap aktif. Untuk sesi yang dimulai dengan video, tombol **Resume entire screen recording / Lanjutkan rekaman seluruh layar** dapat meminta izin lagi setelah interupsi/restart. Selesai menghentikan video/final chunk sebelum mengakhiri log. Popup boleh tertutup saat picker terbuka; proses mulai tetap berjalan di background. Bahasa popup default EN dan dapat diganti ID pada header; bahasa picker bawaan dikendalikan browser/OS.

Chrome memakai dokumen offscreen dengan DISPLAY_MEDIA/USER_MEDIA/BLOBS; tidak memiliki UI pengaturan. Firefox memakai background document dan permintaan layar `getUserMedia` dengan `mediaSource: screen` **hanya jika constraint itu didukung**. Tidak fallback ke video:true/kamera. Permintaan ini tetap melalui izin browser/OS; jika browser tidak mendukung jalur background atau melarangnya, tampilkan error dan log lokal tetap dapat digunakan. Jalur Firefox ini belum diverifikasi native pada versi 1.3.0.

Jenis sumber selalu diperiksa: displaySurface monitor atau Firefox mediaSource screen diterima. Window/browser/tab/sumber tidak diketahui dihentikan dan ditolak. Browser mengendalikan picker; extension tidak memaksa persetujuan pengguna. Satu monitor dipilih; monitor fisik lain tidak otomatis digabung. macOS dapat membutuhkan izin Screen Recording browser; Linux/Wayland bergantung portal OS. Tidak merekam webcam/audio/mikrofon. Video merekam semua yang terlihat, tanpa sanitasi teks/URL; metadata URL di JSON/CSV tetap disanitasi.

Blob video sekitar setiap 5 detik disimpan dalam transaksi IDB. Semua bagian satu rekaman digabung sebagai WebM; bagian belum tentu bisa diputar sendiri. Anggaran total 512 MiB, target 750 kbit/detik sekitar 5 fps, pemeriksaan cadangan disk 32 MiB. Ukuran/bitrate aktual bergantung browser. Disk tidak dijamin selalu tersedia meski memakai unlimitedStorage. Kegagalan ditampilkan, stream dihentikan, bagian lama dipertahankan, dan log dapat tetap berjalan.

Jika host/browser/extension terhenti, host berikutnya menandai rekaman tertinggal sebagai interrupted dengan ended_at null dan batas pengamatan last_chunk_at/last_alive_at. Tidak merekayasa rekaman/jam kejadian. Memilih layar kembali membuat rekaman baru di sesi yang sama. Video parsial dapat kehilangan bagian terakhir atau gagal diputar. Menghapus extension/storage menghapus semua arsip lokal; unduh dahulu.

## Referensi

- [Chrome: screen capture/offscreen](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture)
- [Mozilla: pengaturan mediaSource](https://searchfox.org/firefox-main/source/dom/webidl/MediaTrackSettings.webidl)
- [Google Drive resumable upload](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
- [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Google client-side OAuth](https://developers.google.com/identity/protocols/oauth2/javascript-implicit-flow)
- [Firefox identity/loopback](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/identity)
