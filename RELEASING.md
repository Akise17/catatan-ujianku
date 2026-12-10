# Menerbitkan Catatan Ujianku 1.6.0

Paket ini menyiapkan pembaruan listing yang sudah ada. Build tidak mengunggah atau menerbitkan extension otomatis.

## Buat paket

Isi Client ID publik yang sudah Anda gunakan dalam `.env`, lalu jalankan dengan Node.js 20+:

```sh
npm test
npm run check
npm run build:release
```

Tidak perlu npm install, backend atau server. Paket runtime sama untuk Windows, macOS, dan Linux desktop. `build:release` memerlukan Client ID Chrome dan Firefox, memakai callback identity API asli, dan mengabaikan override redirect pengembangan tanpa mengubah `.env` Anda.

| Tujuan | File dalam dist/ |
| --- | --- |
| Chrome Web Store | `catatan-ujianku-chrome-1.6.0.zip` |
| Mozilla Add-ons | `catatan-ujianku-firefox-1.6.0-unsigned.xpi` |
| Source reviewer Mozilla | `catatan-ujianku-firefox-1.6.0-reviewer-source.zip` |
| Integritas paket | `SHA256SUMS-1.6.0.txt` |
| Catatan unggah | `PUBLISH-1.6.0.md` |

File `.env`, private key, token, profil browser, catatan/video ujian dan marker eksperimen tidak disertakan. Client ID bersifat publik dan memang perlu ada di paket. Arsip source Mozilla dibangun ulang dan setiap file hasilnya dibandingkan byte per byte dengan paket.

## Chrome

1. Buka listing **Catatan Ujianku** di Chrome Web Store Developer Dashboard, ID `ichapodaekaabhehfbiddldjnikiddbk`.
2. Unggah ZIP 1.6.0 sebagai paket baru untuk listing itu. Jangan buat listing/ID baru.
3. Periksa deskripsi, Privacy Practices, screenshot dan tautan privasi domain resmi masih sesuai. Tidak ada tambahan permission browser dari versi source 1.5.9; scope Google sekarang mengikuti alur produksi yang dijelaskan di bawah.
4. Isi catatan pembaruan, simpan draf dan ajukan review/publikasi sesuai pilihan Anda.

## Firefox

1. Buka [halaman versi add-on yang sudah ada](https://addons.mozilla.org/en-US/developers/addon/catatan-ujianku/versions).
2. Unggah XPI unsigned 1.6.0 sebagai versi baru, target Firefox desktop 140+.
3. Lampirkan source reviewer jika diminta, serta catatan di [FIREFOX-SUBMISSION.md](FIREFOX-SUBMISSION.md).
4. Periksa deklarasi data opsional dan Privacy Policy, lalu submit. Mozilla melakukan signing; file unsigned bukan installer permanen untuk Firefox biasa.

ID Firefox `catatan-ujianku@local.invalid` dipertahankan untuk kompatibilitas update dan callback. Callback loopback Firefox ditangkap browser; tidak membutuhkan server localhost.

## Perubahan untuk catatan rilis

- Google Drive dapat dihubungkan dari link folder melalui popup tanpa pemilih folder.
- Memakai `drive.file` + `drive.appfolder` (alias `drive.appdata`), tanpa fallback Drive penuh.
- Bila diperlukan, cek koneksi memverifikasi dummy upload/readback, lalu memindahkan file dan subfolder dummy ke Sampah sebelum Mulai ujian diaktifkan. Kegagalan cleanup dapat dicoba ulang.
- Alur yang sama menjadi default Chrome dan Firefox. Log lokal, rekaman opsional, countdown 3-2-1, timer, EN/ID dan antrean retry dipertahankan.

## Sebelum mengunggah

Gunakan [TESTING.md](TESTING.md) untuk hasil aktual dan bagian yang belum diuji. Coba akun lain yang mempunyai izin upload ke folder dosen, pastikan dummy sudah dibersihkan dan JSON/CSV/video benar-benar diterima. Pengujian Google API otomatis menggunakan simulasi; tidak menggantikan penerimaan layanan Google nyata.

Cocokkan Data Access Google Cloud/consent dengan scope paket. Register Chrome callback Store `https://ichapodaekaabhehfbiddldjnikiddbk.chromiumapp.org/` dan callback Firefox pada Web client yang sama dengan konfigurasi paket. Status produksi paket berbeda dari persetujuan OAuth Google; lihat [GOOGLE-REVIEW.md](GOOGLE-REVIEW.md). Pekerjaan build ini tidak mengubah Console atau mengirim email reviewer.

`dist/` diabaikan Git; simpan/unggah paket dari hasil build lokal. Jangan unggah `.env` atau data ujian ke repository/Store.
