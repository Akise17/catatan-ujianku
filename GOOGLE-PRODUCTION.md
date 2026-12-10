# Website dan kesiapan Google OAuth Production

**Pembaruan paket 10 Desember 2026:** produksi **1.6.0** memakai `drive.file` + `drive.appfolder` tanpa Picker, dengan dummy diverifikasi dan dibersihkan sebelum ujian. Branding sebelumnya approved; pengajuan scope belum dikonfirmasi approved. Appeal Full Drive dikirim 9 Desember, tetapi belum ada balasan baru yang diperiksa pada pekerjaan ini. Build tidak mengubah Google Cloud/Store atau mengirim konfirmasi reviewer. Lihat [status dan bukti reviewer](GOOGLE-REVIEW.md).

Website resmi Catatan Ujianku sekarang **https://catatan-ujianku.jagaiot.com/**. Source statis ada di `docs/`, dengan bahasa EN sebagai default dan ID di `docs/id/`. Hosting tetap menggunakan GitHub Pages; tidak memerlukan server atau backend.

Chrome sudah tersedia di [Chrome Web Store](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk), dan Firefox 1.4.4 sudah tersedia di [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/) saat diperiksa 4 Desember 2026. Publikasi extension, verifikasi branding Google, dan persetujuan scope Drive adalah proses yang terpisah.

## Alamat resmi

| Halaman | URL |
| --- | --- |
| Homepage EN | https://catatan-ujianku.jagaiot.com/ |
| Homepage ID | https://catatan-ujianku.jagaiot.com/id/ |
| Privacy policy | https://catatan-ujianku.jagaiot.com/privacy.html |
| Terms of service | https://catatan-ujianku.jagaiot.com/terms.html |
| Support | https://catatan-ujianku.jagaiot.com/support.html |
| Data deletion | https://catatan-ujianku.jagaiot.com/data-deletion.html |

Versi ID halaman pendukung memakai path `/id/`, misalnya https://catatan-ujianku.jagaiot.com/id/privacy.html. Tautan relatif di website tetap berada pada domain resmi. Setiap halaman HTML menetapkan canonical URL pada domain baru.

## Penerbitan GitHub Pages

1. Publikasikan perubahan website ke branch `main`.
2. Settings → Pages → Deploy from a branch → **main → /docs**.
3. Custom domain: **catatan-ujianku.jagaiot.com**. File `docs/CNAME` menyimpan hostname tersebut; jangan menambahkan `https://` atau path.
4. DNS untuk subdomain: record **CNAME**, nama `catatan-ujianku`, tujuan `akise17.github.io`. Tujuan DNS tidak menyertakan nama repository atau path. Atur custom domain di GitHub sebelum mengarahkan DNS.
5. Sesudah DNS dan sertifikat siap, aktifkan **Enforce HTTPS**. GitHub menyediakan sertifikat untuk konfigurasi yang valid.
6. Tunggu deployment selesai di Actions, lalu periksa homepage, seluruh halaman EN/ID, CSS dan logo tanpa login.

Domain resmi disajikan pada root `/`; nama repository tidak perlu ditambahkan ke URL. Alamat GitHub Pages lama tidak dipakai lagi untuk konfigurasi branding atau tautan dokumentasi. Jangan upload `.env`, token, client secret, kunci PEM, atau catatan/video ujian ke website.

Referensi: [custom domain GitHub Pages](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site), [HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https).

## Nilai untuk Google Auth Platform → Branding

| Isian | Nilai |
| --- | --- |
| App name | Catatan Ujianku |
| Home page | https://catatan-ujianku.jagaiot.com/ |
| Privacy policy | https://catatan-ujianku.jagaiot.com/privacy.html |
| Terms of service | https://catatan-ujianku.jagaiot.com/terms.html |
| Authorized domain untuk website | `jagaiot.com`, setelah diverifikasi dengan akun pemilik project |
| User support email | `ahmad.fauzan1603@gmail.com` |
| Developer contact | `ahmad.fauzan1603@gmail.com` |

Authorized domain memakai top private domain **jagaiot.com**, sedangkan URL website memakai subdomain **catatan-ujianku.jagaiot.com**. Pertahankan domain callback yang diperlukan client extension. Homepage dan redirect OAuth memiliki fungsi berbeda; jangan mengganti redirect extension dengan alamat website.

Perbarui juga URL homepage/privacy/support pada listing Chrome Web Store dan Mozilla Add-ons. Perubahan source dokumentasi tidak otomatis mengubah isian pada kedua store atau Google Cloud.

Untuk perubahan website saja tidak perlu mengganti Client ID, scope, atau menaikkan versi extension. Tautan Privacy pada source popup sudah memakai domain baru; instalasi/paket yang sudah dipublikasikan mengikuti versi yang didistribusikan dan memerlukan rilis baru untuk menerima perubahan source.

## Verifikasi kepemilikan domain

1. Masuk Search Console dengan akun yang juga menjadi Owner project Google Cloud.
2. Tambahkan/periksa **Domain Property `jagaiot.com`**.
3. Pasang TXT verifikasi yang diberikan Google pada DNS domain, lalu tekan Verify. Gunakan token asli dari Search Console; jangan memakai token contoh atau menganggap tag HTML lama memverifikasi domain baru.
4. Pastikan akun pemilik terverifikasi sama dengan akun pemilik project, lalu ajukan ulang branding menggunakan URL resmi di atas.

Panduan penanganan domain Google meminta verifikasi DNS-level Domain Property. Verifikasi HTML untuk sebuah URL-prefix bukan bukti bahwa domain baru sudah diverifikasi. Tag `google-site-verification` lama tetap ada di homepage. Tag HTML tambahan yang diberikan pemilik pada **3 Desember 2026** juga dipasang di `<head>` homepage untuk pemeriksaan properti yang memberikan token tersebut. Setelah deployment, tekan Verify pada Search Console; pemasangan tag bukan bukti persetujuan Google. Domain baru tetap harus diperiksa dengan properti dan metode yang tepat.

Pemeriksaan ulang pada 2 Desember 2026 masih menolak kepemilikan alamat GitHub Pages lama meskipun URL-prefix terverifikasi. Pada hari itu formulir banding diisi dengan bukti akun/properti yang teramati. Riwayat itu tidak menjadi bukti bahwa `jagaiot.com`, branding, atau scope Drive sudah disetujui. Perubahan dokumentasi ini tidak mengubah konfigurasi akun Google atau mengirim pengajuan verifikasi baru.

Referensi: [persyaratan brand](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification), [penanganan verifikasi domain](https://support.google.com/cloud/answer/13804266?hl=en), [Search Console](https://support.google.com/webmasters/answer/9008080).

## Isi website dan privasi

- Homepage menjelaskan log tab/fokus/request AI, rekaman opsional, Drive opsional, izin terbatas pada 1.6.0, pembersihan dummy dan izin penuh pada versi lama, serta menautkan instalasi Chrome, panduan Firefox, Privacy, Terms, Support dan Deletion.
- Privacy menjelaskan data yang diakses, penggunaan/penyimpanan/pembagian data Google, token sementara, penerima folder Drive, retensi, Limited Use dan pilihan penghapusan.
- Batas browser/profile dan request background dijelaskan. Stop sharing menghentikan video; akhir ujian menghentikan pencatatan aktivitas.
- Kontak EN/ID memakai email publik yang ditentukan pemilik. GitHub Issues hanya untuk laporan non-sensitif.
- Tidak ada analytics, formulir, backend pengembang atau klaim log kebal manipulasi. Kebijakan hosting GitHub tetap ditautkan.

Kelengkapan halaman dan tersedianya extension di Store tidak menjamin persetujuan Google OAuth. Pemilik tetap meninjau kesesuaian praktik, privasi institusi/peserta dan deklarasi di Console.

## Scope dan review Production

Versi sebelum 1.5.0 meminta Full Drive. Produksi 1.6.0 meminta `drive.file` + `drive.appfolder` (alias `drive.appdata`). Tidak ada Picker atau fallback full Drive. Token lama/broader ditolak; grant lama Google tidak otomatis dicabut oleh update.

Aktifkan Google Drive API, cocokkan Data Access dengan kedua scope dan daftarkan callback instalasi Store pada Web client yang dipakai paket. Tidak memerlukan Picker API, API key atau client secret. `build:release` memakai callback runtime, bukan override pengembangan. Lihat [setup OAuth](DRIVE-RECORDING.md#konfigurasi-oauth-pengelola).

Scope appfolder adalah ruang konfigurasi internal aplikasi, bukan akses folder dosen. Fallback hanya mengecek akses internal tanpa isi/nama file atau data ujian; izin tersebut tidak boleh dijustifikasi sebagai pembuka semua folder. Drive.file tidak menjamin seluruh folder/file lama terlihat. Google/Workspace dan peran pengguna tetap menentukan apakah create, upload dan Trash dapat dilakukan.

Sebelum mengabarkan migrasi selesai, lakukan uji Google nyata dan cocokkan konfigurasi serta listing/privacy. Hasil otomatis, keterbatasan dan bukti yang masih diperlukan ada di [TESTING.md](TESTING.md) serta [GOOGLE-REVIEW.md](GOOGLE-REVIEW.md). Kesiapan paket bukan persetujuan OAuth; tidak ada pengajuan/email yang dikirim oleh build.

Referensi: [scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [minimum scope](https://support.google.com/cloud/answer/13807380?hl=en).
