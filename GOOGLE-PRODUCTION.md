# Website dan kesiapan Google OAuth Production

**Pembaruan 4 Desember 2026:** Branding sudah verified dan dipublikasikan. Full Drive scope, kategori Drive productivity, dan justifikasi sudah disimpan di Data Access. Restricted scope belum approved; video demo asli belum tersedia dan pengajuan akhir belum selesai. Source/paket 1.4.5 memperjelas disclosure dan menambahkan revocation. Bahan review, data flow, serta naskah video tersedia di [GOOGLE-REVIEW.md](GOOGLE-REVIEW.md).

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

- Homepage menjelaskan log tab/fokus/request AI, rekaman opsional, Drive opsional dan izin Drive penuh, serta menautkan instalasi Chrome, panduan Firefox, Privacy, Terms, Support dan Deletion.
- Privacy menjelaskan data yang diakses, penggunaan/penyimpanan/pembagian data Google, token sementara, penerima folder Drive, retensi, Limited Use dan pilihan penghapusan.
- Batas browser/profile dan request background dijelaskan. Stop sharing menghentikan video; akhir ujian menghentikan pencatatan aktivitas.
- Kontak EN/ID memakai email publik yang ditentukan pemilik. GitHub Issues hanya untuk laporan non-sensitif.
- Tidak ada analytics, formulir, backend pengembang atau klaim log kebal manipulasi. Kebijakan hosting GitHub tetap ditautkan.

Kelengkapan halaman dan tersedianya extension di Store tidak menjamin persetujuan Google OAuth. Pemilik tetap meninjau kesesuaian praktik, privasi institusi/peserta dan deklarasi di Console.

## Scope Drive dan review Production

Extension meminta `https://www.googleapis.com/auth/drive`, yaitu **restricted scope**. Alur menerima link folder writable yang sudah ada, memeriksa metadata, mencari/membuat subfolder peserta, mereservasi ID, mengunggah JSON/CSV/WebM setelah ujian, dan memverifikasi/melanjutkan transfer. Request langsung ke Google tanpa backend pengembang atau scope profil Google; token sementara tidak diekspor.

Justifikasi harus menjelaskan alur tersebut. Jangan menyatakan izin penuh hanya berlaku untuk satu folder. Alternatif `drive.file` dengan pemilihan yang diotorisasi pengguna, misalnya Google Picker, memerlukan perubahan kode dan pengujian; tidak cukup mengganti scope di Console. [Scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

Status Production, branding dan persetujuan restricted scope berbeda. Google dapat meminta justifikasi, demo atau menolak scope. Persyaratan security assessment bergantung pada penanganan restricted data; belum ada penetapan pengecualian/biaya oleh Google untuk aplikasi ini. [Verifikasi restricted scope](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).

## Checklist pengajuan Google

- [x] Domain website resmi dan tautan dokumentasi memakai `catatan-ujianku.jagaiot.com`.
- [x] Source GitHub Pages menyimpan hostname baru dalam `docs/CNAME`.
- [x] Chrome tersedia melalui link Chrome Web Store resmi.
- [x] Halaman EN/ID menyediakan disclosure, tautan privasi dan kontak bantuan.
- [x] Branding domain resmi disetujui dan dipublikasikan; tidak perlu mengulang verifikasi domain untuk branding yang sama. Metode DNS tidak diperiksa ulang dalam audit 4 Desember.
- [x] Drive API aktif, Client ID konfigurasi build sesuai, callback Chrome Store terdaftar, full Drive dan justifikasi disimpan di Data Access.
- [x] Bahan review, data flow, naskah video dan penjelasan keamanan disiapkan; source/paket 1.4.5 memperbarui Privacy dan revocation. **114 tes otomatis**, **14 pemeriksaan Chrome**, **9 pemeriksaan Firefox native** lulus; Drive dimock pada tes browser.
- [x] Pemilik menyetujui callback Firefox pada 4 Desember 2026. URI `http://127.0.0.1/mozoauth2/8bfa639658ca0678db73868dd0ef535d5785abf6` dikonfirmasi terdaftar pada Web client 1 setelah halaman client dimuat ulang. Login/upload Google nyata di Firefox tetap perlu diuji.
- [ ] Rekam video OAuth/upload Google asli dengan identitas dummy dan masukkan link YouTube pada Data Access. Prepare for verification menampilkan **missing demo video**; jangan mengisi video pengganti yang tidak menunjukkan OAuth sebenarnya.
- [ ] Uji OAuth/upload/revocation nyata pada build dan akun yang diajukan. Windows/Linux dan pemilih layar native belum diverifikasi oleh tes macOS tersebut. Lihat [TESTING.md](TESTING.md).
- [ ] Distribusikan pembaruan paket 1.4.5 melalui proses review store; membangun paket lokal tidak memperbarui instalasi Store secara otomatis.
- [ ] Kirim pengajuan restricted scope setelah lengkap, tanggapi reviewer, dan selesaikan assessment bila diwajibkan. Persetujuan scope bukan kelanjutan otomatis dari branding yang sudah disetujui.

Referensi tambahan: [OAuth branding](https://support.google.com/cloud/answer/15549049), [OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies), [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies).
