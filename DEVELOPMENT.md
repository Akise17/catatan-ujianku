# Setup dan pengembangan

Panduan ini untuk pengajar/pengelola yang menyiapkan paket dan pengembang yang mengubah source. Untuk pemasangan dan penggunaan sehari-hari, mulai dari [README](README.md).

Website resmi: <https://catatan-ujianku.jagaiot.com/>. Untuk penggunaan biasa, pasang dari [Chrome Web Store](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk) atau [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/). Pemasangan manual di bawah ditujukan untuk pengembangan atau paket khusus.

## Memasang manual di Chrome

1. [Unduh source project](https://github.com/Akise17/catatan-ujianku/archive/refs/heads/main.zip), lalu ekstrak ZIP-nya.
2. Buka `chrome://extensions` dan aktifkan **Developer mode**.
3. Klik **Load unpacked**, lalu pilih folder `extension/` yang berisi `manifest.json`.
4. Pin Catatan Ujianku ke toolbar.

Untuk paket yang sudah menerapkan `.env`, pilih folder hasil build `dist/chrome/`. Jika menerima ZIP hasil build dari pengajar, ekstrak dahulu dan pilih folder yang berisi `manifest.json`. Data instalasi manual terpisah dari instalasi Chrome Web Store; mengganti instalasi dapat mengubah ID extension dan redirect OAuth.

## Persiapan

Source menggunakan JavaScript dan Manifest V3. Tidak ada backend, database, atau akun extension. Node.js **20+** diperlukan untuk build/unit test; uji browser opsional memerlukan Node.js **22+** dan Chrome desktop. Tidak perlu `npm install`.

Target runtime adalah Chrome desktop 120+ dan Firefox desktop 140+. Source ditujukan untuk Windows, macOS, dan Linux; cakupan pengujian native terbaru tetap mengikuti [TESTING.md](TESTING.md). Rekaman layar bergantung pada izin dan kemampuan browser/OS.

## Menyiapkan Google Drive

Build uji 1.5.0 memakai drive.file dan Google Picker bawaan alur OAuth. Gunakan project/client uji dengan Google Drive API dan Google Picker API aktif; deklarasikan hanya drive.file. Setelah login, pengguna memilih folder sesuai link. Tidak ada API key Picker, backend atau remote script di extension. Lakukan [uji migrasi](DRIVE-RECORDING.md#uji-migrasi-drivefile) sebelum perubahan Production.

Untuk eksperimen `drive.file` + `drive.appfolder` tanpa Picker, jalankan `npm run build:drive-scope-test` dan ikuti [panduan uji popup](experiments/drive-scope-probe/README.md). Build lokal `dist/chrome` tetap memakai popup biasa: URL → Cek koneksi → login Google → indikator. Tidak ada halaman uji terpisah. Jika metadata tujuan tidak tersedia, pemeriksaan memverifikasi upload/readback dummy lalu memindahkan file dan subfolder ujinya ke Sampah sebelum koneksi siap dan ujian bisa dimulai. Default scope source dan ZIP rilis tetap sama. Pulihkan dengan `npm run build:chrome` dan Reload manual.

Tanpa konfigurasi OAuth, fitur lokal tetap dapat digunakan. Untuk paket dengan Drive, ikuti [setup OAuth](DRIVE-RECORDING.md#konfigurasi-oauth-pengelola), lalu salin `.env.example` menjadi `.env` di root project.

```dotenv
GOOGLE_CLIENT_ID=client-id-anda.apps.googleusercontent.com
```

Client ID bersama dapat diganti per browser dengan `GOOGLE_CHROME_CLIENT_ID` atau `GOOGLE_FIREFOX_CLIENT_ID`. `GOOGLE_CHROME_REDIRECT_URI` dan `GOOGLE_FIREFOX_REDIRECT_URI` opsional; kosong memakai default identity API. Variabel shell mengoverride file. Nilai literal satu baris, boleh memakai quote/komentar; tidak ada interpolasi shell.

`.env` diabaikan Git dan tidak masuk paket. Builder hanya menerapkan Client ID dan redirect URI dari allowlist. Client ID tetap publik di paket; jangan masukkan client secret, private key, token akun, atau password Google. Source `extension/config.js` tidak ditulis ulang oleh build.

## Membuat paket

```sh
npm run build:chrome
npm run build:firefox
# Opsional:
npm run build:crx
```

| Hasil build | Kegunaan |
| --- | --- |
| `dist/chrome/` | Chrome → Load unpacked. |
| `dist/catatan-ujianku-chrome-<versi>.zip` | Ekstrak untuk pemasangan manual, atau unggah ke Chrome Web Store. |
| `dist/firefox/` | Firefox → Load Temporary Add-on → manifest.json. |
| `dist/catatan-ujianku-firefox-<versi>-unsigned.xpi` / `.zip` | Paket Firefox sementara; belum ditandatangani Mozilla. |
| `dist/catatan-ujianku-<versi>.crx` | Paket Chrome dengan kunci lokal; pemasangan mengikuti batas browser/OS. |

Folder `dist/` adalah hasil build lokal dan diabaikan Git. Tautan file di folder ini tidak tersedia otomatis bagi pengunjung repository. Distribusikan paket hasil build secara terpisah bila diperlukan.

Builder membaca `.env` otomatis. Jika nilainya berubah, build ulang dan Reload extension hasil build. Memuat folder `extension/` langsung tidak membaca `.env`. Edit source/input konfigurasi, bukan `dist/chrome/` atau `dist/firefox/` yang akan diganti saat build.

ID extension dapat berubah saat beralih folder pemasangan atau memakai paket Store. Redirect URI disembunyikan dari popup pengguna. Untuk Chrome default, gunakan `https://<ID-extension>.chromiumapp.org/` dengan ID instalasi yang benar dari pengelola extension, lalu daftarkan persis di Google Cloud. Jika memakai override pada .env, periksa config.js hasil build. Untuk nilai efektif Chrome/Firefox, gunakan helper di console background extension seperti contoh berikut. Data lokal antar-ID tidak otomatis berpindah. Akhiri sesi dan pastikan data tersimpan sebelum mengganti instalasi.

Contoh diagnostik di DevTools background/service worker extension (bukan console halaman ujian):

```js
const auditApi = globalThis.browser || globalThis.chrome;
const auditConfig = (await import(auditApi.runtime.getURL("config.js"))).CONFIG;
const auditDrive = await import(auditApi.runtime.getURL("lib/drive.js"));
auditDrive.oauthRedirect(auditApi, typeof auditApi.runtime.getBrowserInfo === "function" ? "firefox" : "chrome", auditConfig);
```

Build Chrome/Firefox ZIP memakai Node.js tanpa perintah `zip` sistem. CRX memakai Bash dan executable Chrome; atur `CHROME_BIN` bila perlu. Pada Windows dapat memakai Git Bash/WSL atau fasilitas Pack extension Chrome. Runtime extension tidak memerlukan Node.js atau program pendamping.

## Paket CRX

Pada Linux, buka `chrome://extensions`, aktifkan Developer mode, lalu drag-and-drop CRX ke halaman tersebut dan ikuti konfirmasi bila browser mengizinkan.

Chrome Windows/macOS biasa tidak mendukung pemasangan CRX di luar Web Store untuk alur pemasangan biasa. Gunakan folder/ZIP melalui Load unpacked. Perangkat yang dikelola organisasi mengikuti kebijakan distribusi organisasinya.

Kunci penandatanganan disimpan di `.build/keys/catatan-ujianku.pem` dan tidak masuk paket. Simpan kunci ini untuk mempertahankan ID CRX `pkagicmpbcaigniclildmlbkiceabjic`. PEM adalah kunci privat, bukan installer. ID Load unpacked/Store dapat berbeda; menghapus extension menghapus data lokalnya. Lihat [panduan Firefox](FIREFOX.md) untuk persyaratan tanda tangan Mozilla.

## Menjalankan pemeriksaan

Untuk menyiapkan screenshot dan gambar listing Chrome Web Store, jalankan `npm run assets:store` dengan Node.js 22+ dan Chrome. File serta panduan penempatannya ada di [store-assets](store-assets/README.md). Proses ini memakai profile demo terpisah dan tidak mengubah data extension pada browser sehari-hari.

```sh
npm test
npm run check
# Opsional: Chrome headless dengan profile sementara
EXTENSION_TEST_DIR=dist/chrome npm run test:browser
```

Perintah terakhir memakai sintaks environment variable shell Unix; sesuaikan dengan shell Windows bila digunakan. Uji headless memakai profile sementara, canvas untuk sumber video, dan API Google simulasi. Hasil tersebut tidak membuktikan picker/izin OS, Firefox native, semua OS, atau Google OAuth Production sudah teruji. Lihat [TESTING.md](TESTING.md) untuk hasil dan batasnya.

## Konfigurasi dan penyimpanan

Default berada di `extension/config.js`: katalog layanan AI, heartbeat, sanitasi URL, bitrate/chunk video, dan batas penyimpanan. Tidak ada kode dosen/password ekspor atau batas waktu ujian otomatis.

Log/identitas/pengaturan berada di `storage.local`; token Google sementara di `storage.session`; video dan antrean transfer di IndexedDB. Perubahan log diserialkan dan penyimpanan bagian video memakai transaksi. Popup mengirim perintah ke background; penutupan popup tidak menghentikan pekerjaan latar.

Anggaran default log 8 MiB + cadangan akhir sesi 128 KiB. Video dibatasi 512 MiB untuk seluruh arsip, dengan pemeriksaan cadangan disk 32 MiB. Gagal menulis atau mencapai batas harus menampilkan error dan mempertahankan data lama. Download/upload tidak menghapus data atau mengosongkan kuota secara otomatis.

Setiap sesi memiliki ID unik. Key internal `nim` pada JSON/CSV tetap dipertahankan untuk kompatibilitas, meski label popup adalah **ID**. Snapshot waktu bergantung pada jam perangkat; restart/gap heartbeat ditandai sebagai interval tidak teramati. Rekaman setelah restart perlu izin baru, dan bagian terakhir yang belum tersimpan mungkin hilang atau tidak dapat diputar.

Folder peserta, reservasi ID sebelum create/upload, resumable transfer, kompatibilitas antrean lama, serta penanganan token dijelaskan di [DRIVE-RECORDING.md](DRIVE-RECORDING.md).

## Bahasa dan terjemahan

Popup default English. Pilihan en/id tersimpan untuk pemakaian berikutnya; nama **Catatan Ujianku** tetap sama pada kedua bahasa.

- Teks UI, validasi, notifikasi dan catatan ekspor: `extension/lib/translations.js` melalui `lib/i18n.js`.
- Metadata browser: `extension/_locales/en/messages.json` dan `_locales/id/messages.json`, dengan `default_locale: en`.
- Setiap key/placeholder bernomor harus tersedia pada kedua katalog. Teks dimasukkan sebagai `textContent`.
- Identitas, nama file/folder, URL, nama layanan, key JSON/header CSV, dan enum teknis tidak diterjemahkan.
- Catatan ekspor memakai bahasa saat sesi dimulai agar pergantian bahasa UI tidak mengubah file yang sedang dikirim ulang. Sesi lama tanpa metadata bahasa memakai catatan Indonesia semula.
- Dialog izin browser/OS mengikuti bahasa browser/OS. Pesan eksternal yang tidak dikenal dapat dipertahankan dalam bahasa asal.

## Struktur source

| Bagian | File utama |
| --- | --- |
| Popup dan seluruh pengaturan pengguna | `extension/popup.html`, `popup.css`, `popup.js` |
| Log, pesan dan OAuth | `extension/background.js`, `lib/recorder.js`, `lib/drive.js` |
| Host rekaman Chrome tanpa UI | `extension/offscreen.html`, `offscreen.js` |
| Video dan transfer latar | `extension/lib/media-service.js`, `screen-recorder.js`, `media-store.js`, `upload-manager.js` |
| Ekspor dan privasi URL | `extension/lib/export.js`, `privacy.js` |
| Katalog request AI | `extension/lib/ai-services.js` |
| Manifest Firefox | `manifests/firefox.json`; source bersama dengan background document |
| Website publik | `docs/`; setup dan verifikasi di [GOOGLE-PRODUCTION.md](GOOGLE-PRODUCTION.md) |

Izin yang digunakan: tabs, scripting, storage, alarms, downloads, notifications, webRequest, identity, unlimitedStorage, serta offscreen khusus Chrome. Host HTTP/HTTPS diperlukan untuk metadata jaringan; listener request AI dibatasi katalog layanan. Scripting menampilkan countdown hanya setelah Start exam, pada frame utama tab web aktif, melalui isolated world. Skrip hanya membuat/menghapus elemen overlay miliknya, tanpa membaca isi halaman, kode, input atau mengirim pesan ke background. Overlay dibersihkan setelah countdown dan memiliki timer pembersihan bila worker terputus. Tidak ada content script yang dipasang otomatis ke semua halaman. CSP membatasi koneksi aplikasi ke Google Drive API. Tidak ada remote code, debugger, atau izin kamera/mikrofon/clipboard.
