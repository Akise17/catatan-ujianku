# Website dan kesiapan Google OAuth Production

**Pembaruan 9 Desember 2026:** Branding sudah approved. Console 7 Desember menunjukkan pengajuan data access diterima dan direview; homepage dan branding complete, lima bagian lain masih in progress. Reviewer mengirim permintaan **drive.file** pada 8 Desember. Build uji **1.5.3** sudah menggunakan drive.file dan Google Picker bawaan OAuth. Ini perubahan source/paket lokal; Cloud Console, pengajuan Google dan paket Store belum diperbarui oleh perubahan source. Uji nyata harus dilakukan sebelum balasan “Confirming narrower scopes”. Lihat [panduan uji](DRIVE-RECORDING.md#uji-migrasi-drivefile) dan [bahan reviewer](GOOGLE-REVIEW.md).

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

- Homepage menjelaskan log tab/fokus/request AI, rekaman opsional, Drive opsional, izin terbatas pada build uji 1.5.3 dan izin penuh pada versi lama, serta menautkan instalasi Chrome, panduan Firefox, Privacy, Terms, Support dan Deletion.
- Privacy menjelaskan data yang diakses, penggunaan/penyimpanan/pembagian data Google, token sementara, penerima folder Drive, retensi, Limited Use dan pilihan penghapusan.
- Batas browser/profile dan request background dijelaskan. Stop sharing menghentikan video; akhir ujian menghentikan pencatatan aktivitas.
- Kontak EN/ID memakai email publik yang ditentukan pemilik. GitHub Issues hanya untuk laporan non-sensitif.
- Tidak ada analytics, formulir, backend pengembang atau klaim log kebal manipulasi. Kebijakan hosting GitHub tetap ditautkan.

Kelengkapan halaman dan tersedianya extension di Store tidak menjamin persetujuan Google OAuth. Pemilik tetap meninjau kesesuaian praktik, privasi institusi/peserta dan deklarasi di Console.

## Migrasi scope dan review Production

Versi sebelum 1.5.0 meminta restricted scope `https://www.googleapis.com/auth/drive`. Reviewer meminta izin minimum dan menyatakan preferensi UI/alur link bukan dasar pengecualian. Build uji 1.5.3 meminta hanya `https://www.googleapis.com/auth/drive.file`, membuka Picker Google saat akses folder baru diperlukan, dan memerlukan pilihan folder yang sama dengan link. Koneksi yang valid diperiksa lewat API dan dipakai ulang. Token lama dan respons berizin luas ditolak; tidak ada fallback ke scope lama.

Gunakan project/client **uji terpisah** terlebih dahulu. Aktifkan Google Drive API dan Google Picker API; deklarasikan drive.file, daftarkan callback instalasi uji dan masukkan Client ID publik saat build. Tidak perlu API key tambahan, server, client secret atau remote script untuk implementasi Picker OAuth ini. Konfigurasi private .env tidak masuk paket.

Scope drive.file bukan akses rekursif ke semua isi folder. Google hanya mengekspos item yang diotorisasi untuk aplikasi dan file yang dibuatnya. Folder/file lama serta Shared Drive perlu uji nyata, terutama untuk antrean yang masih menyimpan ID/reservasi lama. Jangan menghapus data atau mengganti ID terkonfirmasi untuk menyembunyikan error.

Setelah uji nyata berhasil, sesuaikan paket aplikasi, disclosure, Data Access Production dan materi demo. Ikuti instruksi reviewer untuk menghapus scope yang belum approved dan tidak lagi digunakan; jangan menghapus scope yang sudah approved tanpa instruksi Google. Balas email reviewer setelah perubahan nyata selesai. Tidak ada balasan atau perubahan Console yang dilakukan otomatis oleh build.

## Checklist berikutnya

- [x] Website memakai domain resmi, Privacy/Terms/Support/Deletion tersedia dan branding approved.
- [x] Full Drive lama dan justifikasi pernah disimpan pada 4 Desember; temuan minimum scope telah diterima melalui email 8 Desember.
- [x] Source/paket uji 1.5.3 menggunakan drive.file, Picker, dan penolakan token lama.
- [x] Callback Chrome Store dan Firefox telah dikonfirmasi sebelumnya. Instalasi uji lain dapat mempunyai callback berbeda; salin dari popup.
- [ ] Siapkan project/client uji dengan kedua API aktif dan drive.file saja; konfigurasi Cloud belum disesuaikan oleh perubahan berkas ini.
- [ ] Uji Google OAuth/Picker/upload/revocation nyata pada Chrome dan Firefox, termasuk folder bersama, retry dan restart.
- [ ] Rekam/perbarui video demo alur baru setelah uji berhasil. Video sebelumnya https://youtu.be/NTOA1Nkm5SA sudah dimasukkan oleh pemilik; isi/alur barunya belum diverifikasi.
- [ ] Perbarui Data Access Production dan distribusikan paket baru setelah uji, lalu balas reviewer. Build lokal tidak memperbarui instalasi Store.

[Scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Picker desktop/mobile](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker), [minimum scope](https://support.google.com/cloud/answer/13807380?hl=en). Status Production, branding, scope dan publikasi Store merupakan proses berbeda.

Referensi tambahan: [OAuth branding](https://support.google.com/cloud/answer/15549049), [OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies), [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies).
