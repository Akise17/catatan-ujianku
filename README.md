# Catatan Ujianku

Website production Google: [homepage](https://akise17.github.io/catatan-ujianku/) · [Privacy Policy](https://akise17.github.io/catatan-ujianku/privacy.html) · [Terms of Use](https://akise17.github.io/catatan-ujianku/terms.html) · [Panduan verifikasi](GOOGLE-PRODUCTION.md). GitHub Pages memakai `main` / `docs`. Gunakan URL dengan `/catatan-ujianku/`; root `https://akise17.github.io/` adalah user site terpisah. Pemeriksaan 1 Desember 2026 mengonfirmasi seluruh halaman EN/ID HTTP 200; persetujuan Google dan verifikasi domain masih merupakan langkah terpisah.

Extension Chrome/Firefox untuk mencatat tab yang digunakan, fokus browser, dan metadata request ke layanan AI selama ujian. Versi **1.4.4** menempatkan **seluruh pengaturan pengguna di popup toolbar extension**. Tidak ada tab pengaturan/perekam. Tidak ada kode dosen, password ekspor, backend, database, dashboard, atau akun extension. Bebas digunakan dan dimodifikasi dengan [lisensi MIT](LICENSE).

Log tetap tersimpan lokal tanpa Drive atau video. Rekaman **satu monitor penuh** opsional dan membutuhkan izin pemilih layar browser/OS. Drive opsional untuk mengirim JSON, CSV, dan video WebM setelah selesai. [Panduan Drive/video](DRIVE-RECORDING.md), [versi Firefox](FIREFOX.md), [metadata request AI](AI-REQUESTS.md), dan [hasil pengujian](TESTING.md).

## Bahasa EN / ID

Nama produk **Catatan Ujianku** tetap sama pada kedua bahasa. Logo di `extension/icons/logo.png` memakai latar transparan yang mengikuti siluet karakter/buku/tulisan, tanpa bidang kotak. Hasil edit imagegen ini dipakai untuk ikon browser, notifikasi, dan header popup. Judul berada sejajar dengan en/id dan versi, dengan subjudul tepat di bawahnya.

Bahasa popup default **English**, termasuk pada browser dengan bahasa Indonesia. Ganti lewat tautan teks **en/id** tepat di kiri versi pada header popup; pilihan disimpan di `chrome.storage.local` dan dipakai kembali setelah popup/browser dibuka ulang. Semua label, status, pesan extension, notifikasi, validasi, dan catatan ekspor mengambil teks dari `extension/lib/translations.js` melalui `lib/i18n.js`. Metadata nama/deskripsi extension memakai `extension/_locales/en/messages.json` dan `_locales/id/messages.json`, dengan `default_locale: en` di manifest.

Untuk menambah/mengubah terjemahan, sediakan key dan placeholder bernomor yang sama pada kedua katalog. Teks dimasukkan sebagai textContent, bukan HTML. Label identitas tampil sebagai **ID** pada kedua bahasa. Key internal `nim` pada JSON/CSV dan arsip tetap dipertahankan agar data lama kompatibel. Identitas, nama folder/file, URL, nama resmi layanan, key JSON/header CSV, dan nilai enum teknis tidak diterjemahkan. Catatan ekspor mengikuti bahasa saat sesi dimulai agar pergantian bahasa UI tidak mengubah isi/ukuran file yang sedang di-retry. Sesi lama tanpa metadata bahasa memakai catatan Indonesia semula. Pesan error tersimpan dapat diterjemahkan saat ditampilkan tanpa mengubah data arsip; pesan eksternal yang tidak dikenal dipertahankan. Dialog izin milik browser/OS mengikuti bahasa browser/OS.

## Mengisi OAuth lewat .env

Isi file **`.env` di root project** (salin `.env.example` jika belum ada). Untuk satu OAuth client yang dipakai bersama:

```dotenv
GOOGLE_CLIENT_ID=client-id-anda.apps.googleusercontent.com
```

Opsional `GOOGLE_CHROME_CLIENT_ID` dan `GOOGLE_FIREFOX_CLIENT_ID` mengoverride client bersama. `GOOGLE_CHROME_REDIRECT_URI` / `GOOGLE_FIREFOX_REDIRECT_URI` boleh kosong agar memakai default identity API. Variabel shell yang diset mengoverride nilai file. Nilai literal satu baris, boleh memakai quote/komentar; tidak ada interpolasi shell.

Setelah menyimpan `.env`, jalankan:

```sh
npm run build:chrome
npm run build:firefox
# Opsional untuk paket CRX:
npm run build:crx
```

Untuk Chrome **Load unpacked folder `dist/chrome/`**; Firefox memuat `dist/firefox/manifest.json` atau paket XPI hasil build. Semua builder membaca `.env` otomatis. Build Chrome juga menghasilkan ZIP. Tidak perlu `npm install`. Setelah mengubah `.env`, build ulang lalu Reload extension hasil build.

Source `extension/config.js` tetap berisi default dan tidak ditulis ulang. Memuat `extension/` langsung tidak membaca `.env`. Output `dist/chrome/` dan `dist/firefox/` akan diganti saat build; edit source/config input, bukan file hasil build. ID Chrome Load unpacked dapat berubah saat beralih dari folder source ke dist; gunakan redirect URI yang ditampilkan **popup hasil build tersebut** di konfigurasi Google. Arsip data antar-ID extension tidak otomatis berpindah.

`.env` diabaikan Git dan tidak dimasukkan ke paket. Hanya Client ID dan redirect URI dari allowlist yang diterapkan ke `config.js` hasil build. Client ID tetap publik di paket extension; `.env` bukan cara menyembunyikannya. Tidak menggunakan atau membundel client secret/private key. Konfigurasi kosong tetap mendukung penggunaan lokal tanpa Drive.

## Memasang Chrome

1. Gunakan Chrome desktop 120+ pada profile ujian.
2. Buka `chrome://extensions` dan aktifkan **Developer mode**.
3. Pilih **Load unpacked**, lalu pilih **dist/chrome/** setelah build jika memakai `.env`. Untuk source/default tanpa konfigurasi `.env`, folder **extension/** juga bisa dimuat.
4. Pin Catatan Ujianku di toolbar. Buka popup dengan menekan ikonnya.
5. Sesudah update source/config, pilih **Reload** pada kartu extension dan buka ulang popup. Akhiri sesi/unduh data sebelum update bila memungkinkan. Reload tidak menghapus log; rekaman yang terhenti ditandai interupsi, tanpa mengarang waktu akhir.

Tidak perlu `npm install` atau aplikasi pendamping. Node.js hanya digunakan untuk test/build.

## Memasang ZIP atau CRX

Paket terbaru:

- [Chrome ZIP 1.4.4](dist/catatan-ujianku-chrome-1.4.4.zip): ekstrak, lalu Load unpacked folder berisi manifest.json.
- [Chrome CRX 1.4.4](dist/catatan-ujianku-1.4.4.crx).
- [Firefox unsigned XPI 1.4.4](dist/catatan-ujianku-firefox-1.4.4-unsigned.xpi): ikuti [FIREFOX.md](FIREFOX.md).

| Chrome desktop | Instalasi CRX lokal |
| --- | --- |
| Linux | Buka `chrome://extensions`, aktifkan Developer mode, lalu drag-and-drop `.crx` ke halaman tersebut dan setujui instalasi jika diizinkan browser. |
| Windows/macOS biasa | CRX di luar Web Store tidak didukung untuk pemasangan biasa. Gunakan ZIP/folder dengan Load unpacked. |
| Perangkat dikelola organisasi | Ikuti kebijakan distribusi extension organisasi. |

File `.pem` adalah kunci privat penandatanganan, bukan installer. Kunci berada di `.build/keys/` dan tidak masuk paket. ID CRX tetap `pkagicmpbcaigniclildmlbkiceabjic`; ID Load unpacked dapat berbeda sehingga data antarinstalasi tidak otomatis berpindah. Menghapus extension menghapus storage lokalnya. Paket belum dipublikasikan ke store atau ditandatangani Mozilla.

## Alur popup

Versi yang benar-benar terpasang ditampilkan di pojok atas popup, dibaca dari manifest browser. Versi terbaru adalah 1.4.4. Pada **Informasi koneksi Google**, tombol **Salin redirect URI** menyalin URI persis yang dipakai OAuth, termasuk slash terakhir.

1. Di atas **Full name / Nama lengkap** tersedia **Google Drive folder URL (optional)** dan **Check connection / Cek koneksi**. Biarkan kosong untuk penggunaan lokal. Jika diisi, tombol meminta koneksi Google bila diperlukan, memeriksa akses menambahkan file, lalu menyimpan folder. OAuth memerlukan konfigurasi pengelola terlebih dahulu; link saja tidak memberi izin upload.
2. **Record entire screen / Rekam seluruh layar** hanya menyimpan flag. Mencentang/menghapus centang tidak membuka picker atau memulai/menyetop rekaman. Pilihan tersimpan bersama draft; tidak ditimpa status stream saat popup dibuka lagi.
3. Isi nama lengkap, ID, kode ujian, dan persetujuan, lalu klik **Start exam / Mulai ujian**. Jika flag rekaman dicentang, izin/pilihan satu monitor diminta saat ini. Window, tab, sumber yang tidak dapat diverifikasi, atau izin yang dibatalkan **menolak mulai ujian sebelum record sesi dibuat**. Hanya **Entire Screen / Seluruh layar** yang diterima. Tanpa flag, langsung mulai log saja. Jika encoder gagal setelah monitor disetujui, percobaan sesi ditutup dengan `end_reason: screen_start_failed`; pencatatan tidak dibiarkan aktif tanpa video.
4. Kembali ke Colab. Menutup popup tidak menghentikan log. Chrome memakai dokumen offscreen tanpa UI; Firefox memakai konteks background. Tetap ada indikator berbagi layar bawaan browser/OS.
5. Jika Drive aktif, tombol menjadi **Finish and upload / Selesai dan Kirim ke Drive**: hentikan video, simpan akhir sesi, lalu antrekan JSON/CSV dan WebM ke subfolder **Nama Lengkap - ID** tanpa unduhan otomatis. Token kedaluwarsa, offline, atau upload gagal tetap memakai antrean Drive; tidak memicu unduhan otomatis. Tanpa Drive, **Finish and download logs / Selesai dan Unduh Log** mengunduh JSON/CSV dan WebM jika tersedia. Tidak ada kode/password yang diminta.
6. Pilih sesi pada **Session files / File sesi** untuk unduh manual atau coba kirim ulang. Status tiap file dan tautan folder peserta tersedia pada popup. Koneksi gagal tidak menghapus data lokal. Flag rekaman dikunci selama sesi aktif. Jika pengguna menghentikan sharing dari browser atau perekam terinterupsi, log tetap berjalan dan **Resume entire screen recording / Lanjutkan rekaman seluruh layar** meminta izin kembali secara eksplisit untuk sesi yang memang dimulai dengan flag video.

Identitas menggunakan ID + kode ujian + UUID sesi. Menggunakan identitas sama lagi membuat sesi baru; arsip sebelumnya tetap ada. Hanya satu sesi aktif dalam satu extension/profile. Tidak ada batas waktu ujian otomatis.

Contoh susunan Google Drive:

```text
Folder ujian yang dipilih/
└── Budi Santoso - 20260001/
    ├── log-sesi.json
    ├── log-sesi.csv
    └── rekaman.webm
```

Nama file sebenarnya tetap menyertakan ID, kode ujian, waktu mulai, dan session ID. Sesi berikutnya dengan nama dan ID sama memakai folder peserta yang sama. Reservasi ID folder disimpan sebelum pembuatan agar retry/restart pada instalasi ini tidak membuat folder baru ketika respons Google hilang. Jika folder gagal disiapkan, file tetap antre lokal. File/antrean lama yang sudah mulai terkirim sebelum versi 1.3.3 diteruskan pada tujuan lamanya; tidak dipindahkan otomatis. Rincian ada di [panduan folder peserta](DRIVE-RECORDING.md#folder-peserta-otomatis).

## Data dan batas pengamatan

Chrome/Firefox aktif berarti jendela browser pada profile tersebut mendapat fokus dan tidak diminimalkan. Hanya tab aktif pada jendela terfokus yang dianggap sedang digunakan. Tab background tidak dianggap URL aktif. Perpindahan tab, navigasi URL/judul, perubahan fokus, dan heartbeat sekitar 30 detik dicatat. Saat keluar browser, URL aktif `null`; saat kembali, durasi tidak aktif dihitung selama intervalnya teramati. Tidak menebak aplikasi lain atau menandai kehilangan fokus/koneksi sebagai penggunaan AI.

Metadata request XHR/Fetch ke host katalog AI termasuk request background, diberi konteks yang jelas. Tidak membaca body, response, cookie, header, atau prompt melalui API jaringan. Lihat [AI-REQUESTS.md](AI-REQUESTS.md). Request notebook yang dijalankan Python di VM Colab tidak terpantau oleh API browser.

Credentials, query string, dan fragment URL dibuang secara default. Tidak membaca keystroke, clipboard, DOM halaman, webcam, atau mikrofon. **Video seluruh monitor dapat memuat isi yang terlihat di aplikasi mana pun**, termasuk kode, prompt, URL bertoken, dan notifikasi. Isi video tidak disensor. Batas browser/profile berlaku pada log tab/request; video mencakup tampilan monitor yang dipilih. Monitor lain tidak otomatis ikut terekam.

Waktu berasal dari perangkat. Restart/reload/gap heartbeat dicatat sebagai interval tidak teramati dengan ketidakpastian; tidak mengarang waktu Chrome ditutup atau durasi meninggalkan browser. Rekaman tidak dilanjutkan otomatis setelah restart: pengguna perlu memilih layar lagi. Bagian video terakhir yang belum tersimpan dapat hilang atau tidak dapat diputar.

## Penyimpanan dan keandalan

Log/identitas di `storage.local`, token Google sementara di `storage.session`, video dan antrean transfer di IndexedDB. Semua perubahan log diserialkan; transaksi IndexedDB mempertahankan urutan bagian video. Popup mengirim perintah kepada background dan tidak menjadi pemilik rekaman/transfer.

Anggaran default log **8 MiB** + cadangan akhir sesi **128 KiB**, video **512 MiB seluruh arsip** + pemeriksaan cadangan disk **32 MiB**. Jika anggaran/disk gagal, tampilkan error dan pertahankan data lama. Video dan log memiliki penyimpanan terpisah; video terhenti tidak otomatis menghentikan log. Tidak ada penghapusan otomatis setelah download/upload. Menyimpan file tidak mengosongkan kuota; pastikan data aman sebelum menghapus storage/extension sendiri.

Unduhan dan transfer dapat dicoba ulang. Upload memakai resumable upload dan ID file yang disimpan sebelum pengiriman agar retry tidak membuat duplikat. Tidak ada jaminan integritas anti-manipulasi: pemilik perangkat bisa mengubah extension, jam, storage, log, dan video. Metadata request/fokus bukan bukti kecurangan.

## Konfigurasi pengelola

`extension/config.js` berisi default katalog/batas storage, bitrate/chunk video, heartbeat, dan sanitasi. OAuth Client ID publik/redirect dapat diisi melalui `.env` dan diterapkan saat build. **Tidak ada lecturerCode**. Jangan menyimpan client secret, private key, token dosen, atau password Google dalam source. OAuth Client ID kosong secara default; fitur lokal tetap berjalan. Langkah Google Cloud tersedia di [DRIVE-RECORDING.md](DRIVE-RECORDING.md).

## Test dan build

Node.js 20+ untuk unit test/build; Node.js 22+ dan Chrome desktop terbaru untuk uji headless opsional:

```sh
npm test
npm run check
npm run test:browser
npm run build:chrome:zip
npm run build:firefox
npm run build:crx
```

Build ZIP/Firefox portabel menggunakan Node.js, tanpa `zip` sistem. Script CRX memakai Bash dan executable Chrome (`CHROME_BIN` jika perlu); pada Windows dapat memakai Git Bash/WSL atau fasilitas Pack extension Chrome. Runtime extension tidak membutuhkan Bash/Node atau program lain.

Source utama: `popup.html/css/js` untuk seluruh UI; `background.js` untuk log/pesan/OAuth; `offscreen.html/js` untuk host Chrome tanpa UI; `lib/media-service.js` untuk perekaman/transfer latar; `lib/recorder.js`, `media-store.js`, `screen-recorder.js`, `upload-manager.js`, `drive.js`, `export.js`, `privacy.js`, dan `ai-services.js` untuk fungsi terkait. Firefox memakai background document dan source bersama.

Izin: tabs/storage/alarms/downloads/notifications/webRequest/identity/unlimitedStorage serta offscreen khusus Chrome. Host HTTP/HTTPS diperlukan untuk pengamatan request AI; listener dibatasi domain katalog. CSP membatasi koneksi aplikasi ke Google Drive API. Tidak ada content script, remote code, debugger, atau izin kamera/mikrofon/clipboard.
