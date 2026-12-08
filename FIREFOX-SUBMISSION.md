# Pengajuan Firefox Add-ons

Paket Mozilla Add-ons (AMO) memakai **Firefox XPI**, bukan ZIP Chrome/CRX. Penandatanganan Mozilla terpisah dari verifikasi Google OAuth.

**Status 4 Desember 2026:** versi **1.4.4 sudah tersedia untuk umum** di [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/), dengan label **Experimental**. API publik Mozilla mengembalikan file berstatus `public`, minimum Firefox 140.0, dan add-on tidak dinonaktifkan. Pengguna dapat memasang dari listing tersebut tanpa Load Temporary Add-on.

Riwayat: versi 1.4.4 diajukan bersama source reviewer pada 1 Desember 2026. Untuk pembaruan selanjutnya gunakan [listing developer](https://addons.mozilla.org/en-US/developers/addon/catatan-ujianku/edit); pengajuan versi baru tidak memerlukan pembuatan add-on baru.

## Paket siap unggah

```sh
npm run build:firefox
```

Paket uji terbaru yang disiapkan: **1.5.0**, `dist/catatan-ujianku-firefox-1.5.0-unsigned.xpi`. Paket ini belum diajukan sebagai versi baru pada AMO. Builder membaca `.env` untuk konfigurasi OAuth publik. File `.env`, client secret dan kunci privat tidak masuk paket. XPI ini belum ditandatangani Mozilla.

Untuk arsip source reviewer:

```sh
npm run build:firefox:source
```

Hasilnya `dist/catatan-ujianku-firefox-1.5.0-reviewer-source.zip`. Di dalamnya ada source asli, `BUILD-FOR-REVIEW.md`, skrip `reviewer-build.mjs`, dan identifier/redirect OAuth publik yang sudah ada di XPI. Builder memverifikasi **29 file extension identik byte per byte** setelah source dibangun ulang. Tidak menyertakan `.env`, token, profil browser, log atau rekaman ujian. Pada formulir source AMO pilih **Yes**, karena build memproses konfigurasi dan manifest, lalu unggah arsip ini.

Buka [halaman versi add-on yang sudah ada](https://addons.mozilla.org/en-US/developers/addon/catatan-ujianku/versions), pilih pengajuan versi baru, lalu unggah XPI dan source reviewer. Pilih **Firefox desktop**, tanpa Android. Target Windows, macOS dan Linux memakai paket sama, Firefox 140+.

Validasi 1 Desember 2026, baik `web-ext lint` 10 maupun validator upload AMO: **0 error, 1 warning**. Warning menyangkut consent pada Android 140; Android tidak dipilih sebagai target. Ikon manifest memakai PNG berukuran sebenarnya: 16, 32, 48 dan 128 piksel. Nama tetap **Catatan Ujianku**.

## Informasi listing

- Nama: **Catatan Ujianku**; kategori: **Tabs**; lisensi: **MIT**.
- Listing publik: <https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/> — versi 1.4.4 saat diperiksa 4 Desember 2026.
- Email bantuan: **ahmad.fauzan1603@gmail.com**.
- Bantuan: <https://catatan-ujianku.jagaiot.com/support.html>.
- Privasi: <https://catatan-ujianku.jagaiot.com/privacy.html>.
- Homepage: <https://catatan-ujianku.jagaiot.com/>.
- Source: <https://github.com/Akise17/catatan-ujianku>.
- Rilis awal **experimental**, karena beberapa alur native belum diverifikasi.

Ringkasan English:

> Document exam activity locally with JSON/CSV exports, optional entire-screen recording, and optional Google Drive uploads.

Deskripsi menjelaskan persetujuan sebelum mulai; tab aktif berbeda dari request background; video/Drive opsional; video dapat berisi seluruh isi monitor; sanitasi URL; tidak ada backend/akun berbayar; serta log tidak kebal manipulasi dan bukan bukti kecurangan. Cantumkan batas pengujian dan bahwa akses Drive tergantung status proyek OAuth Google.

Isi Privacy Policy dengan kebijakan pada website. Required data collection adalah `none`; empat jenis data opsional diminta ketika memilih Drive. Jangan menyatakan bahwa extension tidak memproses data sama sekali.

## Riwayat Notes to Reviewer 1.4.4 (English)

Catatan berikut merupakan materi pengajuan awal. Untuk paket 1.5.0 setelah uji Google nyata, sesuaikan catatan dengan perubahan dan [hasil pengujian terbaru](TESTING.md).

```text
Initial experimental Firefox desktop release 1.4.4. Local logging/export needs no Catatan Ujianku account, backend or payment.

Local test: leave Drive blank and video unchecked. Enter dummy name, ID and exam code, accept the notice, Start exam. Switch tabs/URLs; wait about 30 seconds for heartbeat; finish. JSON/CSV download locally; logs remain stored. Logging stops after finish. All settings are in the toolbar popup; EN/ID links beside version.

Optional recording: checkbox sets a flag; Start exam requests a screen. Only a verified entire monitor is accepted. Window/tab/cancel must not create a recording session. No webcam/audio. Stop sharing stops video, not activity logging. Current Firefox native recording/picker/OS permissions are not yet acceptance-tested.

Optional Drive: Check connection requests optional data-transmission permissions and Google OAuth; verifies a writable folder; uploads completed JSON/CSV/WebM into Full Name - ID. Drive mode suppresses automatic downloads; local files persist for retry. Google access depends on the OAuth project's testing/production permissions; no Google test credentials supplied. Firefox OAuth/upload is not verified end to end. Local mode requires no Google login.

Permissions: tabs reads active URL/title; storage persists logs/settings; unlimitedStorage supports local video; alarms heartbeat/retry; downloads exports; notifications reports failures; identity optional Google OAuth; webRequest AI catalog metadata. HTTP/HTTPS host permissions cover both initiator and destination for cross-origin/background requests. Listeners filter the AI catalog; recording requires an agreed active session. No network bodies, headers, cookies, keystrokes or clipboard. Screen video can contain anything visible and is disclosed separately.

Readable JavaScript: no bundling/transpilation/obfuscation/remote code/eval/runtime dependencies. XPI contains executable source. Build copies extension/ with manifests/firefox.json and injects only public OAuth config.js values (also included in XPI). Source: https://github.com/Akise17/catatan-ujianku. Build: Node.js 20+; npm run build:firefox. No companion program.

Validation: 0 errors, 1 Android-only warning; desktop only. 110 automated tests passed. Native Firefox 161 headless/macOS arm64 temporary profile: 9 checks passed for start, sanitized URL, URL/tab changes, real heartbeat, Firefox status, finish, actual JSON/CSV downloads, no events after finish. Screen selection, Firefox Drive OAuth, cross-app focus/restart, Windows/Linux native remain unverified.
```

## Mengulang pemeriksaan

```sh
npm test
npm run check
npm run build:firefox
npx --yes web-ext@10 lint --source-dir dist/firefox
```

`web-ext` 10 membutuhkan Node.js 22+ dan hanya dipakai pengembang. Untuk smoke test native, pasang tool dari npm di direktori alat pengembang, lalu arahkan `WEB_EXT_CLI` ke file `node_modules/web-ext/bin/web-ext.js`:

```sh
WEB_EXT_CLI=/absolute/path/to/node_modules/web-ext/bin/web-ext.js npm run test:firefox
```

Atur `FIREFOX_BIN` jika lokasi browser berbeda. Pada Windows gunakan pengaturan environment variable sesuai shell. Skrip memakai profil sementara, server localhost, identitas dummy dan ekspor ke `.build/`; tidak memakai profil utama, meminta layar, atau menghubungkan Google. Tunggu sampai 70 detik. Hasil: `.build/firefox-native-result.json`. Test ini memeriksa runtime latar/unduhan, bukan interaksi manual toolbar atau picker layar.

Jangan gunakan screenshot Chrome sebagai bukti Firefox. Ikon yang sama boleh dipakai. Sesudah Submit Version, periksa status review pada AMO; lolos validasi upload bukan persetujuan publikasi.
