# Pengajuan Firefox Add-ons

Paket Mozilla Add-ons (AMO) memakai **Firefox XPI**, bukan ZIP Chrome/CRX. Penandatanganan Mozilla terpisah dari verifikasi Google OAuth.

**Status 4 Desember 2026:** versi **1.4.4 sudah tersedia untuk umum** di [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/), dengan label **Experimental**. API publik Mozilla mengembalikan file berstatus `public`, minimum Firefox 140.0, dan add-on tidak dinonaktifkan. Pengguna dapat memasang dari listing tersebut tanpa Load Temporary Add-on.

Riwayat: versi 1.4.4 diajukan bersama source reviewer pada 1 Desember 2026. Untuk pembaruan selanjutnya gunakan [listing developer](https://addons.mozilla.org/en-US/developers/addon/catatan-ujianku/edit); pengajuan versi baru tidak memerlukan pembuatan add-on baru.

## Paket siap unggah

```sh
npm run build:release
```

Paket produksi yang disiapkan: **1.6.0**, `dist/catatan-ujianku-firefox-1.6.0-unsigned.xpi`. Paket ini belum diajukan sebagai versi baru pada AMO. Builder membaca `.env` untuk konfigurasi OAuth publik. File `.env`, client secret dan kunci privat tidak masuk paket. XPI ini belum ditandatangani Mozilla.

Untuk arsip source reviewer:

```sh
npm run build:firefox:source
```

Hasilnya `dist/catatan-ujianku-firefox-1.6.0-reviewer-source.zip`. Di dalamnya ada source asli, `BUILD-FOR-REVIEW.md`, skrip `reviewer-build.mjs`, dan identifier/redirect OAuth publik yang sudah ada di XPI. Builder memverifikasi **seluruh file extension identik byte per byte** setelah source dibangun ulang. Tidak menyertakan `.env`, token, profil browser, log atau rekaman ujian. Pada formulir source AMO pilih **Yes**, karena build memproses konfigurasi dan manifest, lalu unggah arsip ini.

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

## Notes to Reviewer 1.6.0 (English)

```text
Desktop update 1.6.0. All settings remain in the toolbar popup; no remote code, backend, login to our own service or companion application.

For local testing, leave Drive blank and screen recording unchecked. Enter dummy identity, accept the notice, open a regular web page and Start exam. The 3-2-1 overlay precedes logging. Switch tabs/URLs, wait for heartbeat, then finish; JSON/CSV download. Closing the popup does not stop logging.

Optional Google Drive now uses drive.file + drive.appfolder (Google may return drive.appdata as the alias). Users paste a writable folder URL and authenticate; no folder picker or full-Drive fallback. If root metadata is unavailable, the connection check creates a unique dummy subfolder/file, verifies their parent and JSON readback, then moves only these verified artifacts to Trash before enabling Start. Pending cleanup survives popup closure and retries. appDataFolder access is checked without reading names/content or writing exam data there. Actual exam exports upload only after finish, into Full Name - ID. Access tokens are session-only; local files/queues persist.

Firefox optional data-transmission permissions are requested only for Drive. Monitor recording is separately opt-in; Start requests permission, window/tab/cancel is rejected, no mic/camera. Screen content is not censored. Stop sharing stops video while activity logging continues.

See TESTING.md for actual validation and remaining native/Google service limitations. Mocked Chrome tests do not establish Firefox real OAuth/upload/OS capture success. This package has not been submitted or signed by the build process.

The reviewer source includes BUILD-FOR-REVIEW.md and reviewer-build.mjs. With Node.js 20+, run node reviewer-build.mjs; no dependencies, network or secrets required. The build verifies all output files byte for byte against the submitted package.
```

Lihat [RELEASING.md](RELEASING.md) untuk file unggahan dan [TESTING.md](TESTING.md) untuk hasil terbaru. Perbarui deklarasi data serta catatan reviewer berdasarkan perilaku paket, bukan berdasarkan contoh versi lama.
