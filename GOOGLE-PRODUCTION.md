# Website dan kesiapan Google OAuth Production

Situs statis ada di `docs/`. Bahasa default EN; versi ID di `docs/id/`. Tidak memerlukan server, akun situs, atau build. Dokumen ini tidak mengubah scope Drive atau konfigurasi OAuth extension.

## URL dan diagnosis GitHub Pages

Repository `Akise17/catatan-ujianku` adalah **project site**, sehingga alamatnya **https://akise17.github.io/catatan-ujianku/**. Alamat https://akise17.github.io/ adalah alamat user site yang berbeda; 404 di alamat root tidak berarti project site gagal.

Pada **1 Desember 2026 (Asia/Jakarta)**, pemeriksaan langsung menunjukkan:

- Pages memakai `Deploy from a branch`, branch `main`, folder `/docs`, HTTPS aktif, status `built`.
- Homepage, Privacy, Terms, Support, Data Deletion dan kelima halaman ID memberi HTTP **200** tanpa autentikasi. CSS dan logo juga HTTP 200.
- Build Pages untuk commit `ee10a74` selesai dengan hasil `success`.
- Alamat root `https://akise17.github.io/` memberi HTTP 404. Gunakan alamat project site di seluruh konfigurasi Google dan tautan extension.

Jika ingin situs di root juga, diperlukan repository user site bernama `Akise17/akise17.github.io` dengan Pages-nya sendiri. Mengganti source `/docs` menjadi `/ (root)` pada repository extension ini tidak mengubahnya menjadi user site. Repository user site belum dibuat oleh perubahan ini.

Referensi: [jenis situs GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [diagnosis 404](https://docs.github.com/en/pages/getting-started-with-github-pages/troubleshooting-404-errors-for-github-pages-sites).

## Penerbitan

1. Publikasikan perubahan website yang telah diperiksa ke `main` melalui alur Git project.
2. Settings → Pages → Deploy from a branch → **main → /docs** → Save. Konfigurasi ini sudah teramati benar pada pemeriksaan di atas.
3. Tunggu build/deployment Pages di Actions selesai, kemudian periksa URL project site dan seluruh tautan EN/ID tanpa login.
4. Situs hanya berisi HTML/CSS/logo statis. Jangan upload `.env`, token, client secret, kunci PEM, atau file ujian.
5. Untuk perbaikan website saja tidak perlu mengubah redirect OAuth, membangun ulang extension, atau menaikkan versinya.

## Nilai untuk Google Auth Platform → Branding

| Isian | Nilai |
| --- | --- |
| App name | Catatan Ujianku |
| Home page | https://akise17.github.io/catatan-ujianku/ |
| Privacy policy | https://akise17.github.io/catatan-ujianku/privacy.html |
| Terms of service | https://akise17.github.io/catatan-ujianku/terms.html |
| Authorized domain | `akise17.github.io`, setelah verifikasi kepemilikan/diterima Google |
| User support email | `ahmad.fauzan1603@gmail.com` |
| Developer contact | `ahmad.fauzan1603@gmail.com` |

Pemilik mengonfirmasi email tersebut untuk publikasi pada **1 Desember 2026**. Halaman Privacy, Support dan Data Deletion EN/ID menyediakan kontak `mailto:` yang sama. Email di Cloud Console tetap perlu dikonfigurasi pemilik; tidak diubah otomatis oleh source website.

URL tambahan: https://akise17.github.io/catatan-ujianku/support.html dan https://akise17.github.io/catatan-ujianku/data-deletion.html.

## Pemeriksaan isi halaman

- Homepage menjelaskan fungsi extension, identitas, pencatatan tab/fokus/request AI, video opsional, Drive opsional dan akses Drive penuh; menautkan Privacy/Terms/Support/Deletion serta source.
- Privacy menjelaskan akses/penggunaan/penyimpanan/pembagian data Google, token sementara, penerima folder Drive, retensi, Limited Use, pilihan pengguna dan penghapusan.
- Batas pengamatan browser/profile dijelaskan. Request background bukan bukti tab sedang dipakai. Stop sharing menghentikan **video saja**; akhir ujian menghentikan log.
- Support dan Deletion menyediakan email privat. GitHub Issues tetap untuk bug non-sensitif; pengguna tidak diminta mengunggah catatan ujian atau token ke issue publik.
- Tidak ada analytics, formulir, backend pengembang, atau klaim log anti-manipulasi. Kebijakan hosting GitHub tetap ditautkan.

Kelengkapan halaman bukan jaminan persetujuan Google. Pemilik tetap perlu meninjau kesesuaian praktik, kebijakan pendidikan, dan deklarasi di Cloud Console.

## Verifikasi domain

Google meminta verifikasi kepemilikan domain yang dipakai pada homepage/kebijakan dan kredensial OAuth melalui Search Console, dengan akun yang terkait sebagai Owner/Editor project Google Cloud. Halaman HTTP 200 dan kepemilikan repository GitHub **belum membuktikan** verifikasi tersebut. [Persyaratan brand Google](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).

Untuk URL-prefix property, Search Console menyediakan metode file HTML atau meta tag bila tersedia untuk property tersebut. Tempel token/file yang diberikan Google persis; jangan memakai nilai contoh. Verifikasi sebuah prefix/path belum otomatis membuktikan seluruh authorized domain. Ikuti domain/property yang diminta Google. Bila perlu menyajikan verifikasi pada root host `akise17.github.io`, project site `/catatan-ujianku/` saja tidak menyediakan root itu; user site terpisah dapat diperlukan. Penerimaan domain GitHub Pages oleh pemeriksa Google belum diverifikasi. [Panduan Search Console](https://support.google.com/webmasters/answer/9008080).

Tag `google-site-verification` yang diberikan pemilik pada 1 Desember 2026 dipasang dalam `<head>` homepage `docs/index.html`. Setelah deployment, pemilik perlu menekan **Verify** di Search Console untuk property yang memberikan token tersebut. Pemasangan tag belum membuktikan verifikasi Google berhasil. Pertahankan tag setelah berhasil agar kepemilikan tetap dapat diperiksa. Ikuti pesan Google untuk menunggu 24 jam sebelum mengajukan ulang verifikasi branding. Jika domain/property yang diperlukan tidak dapat diverifikasi atau tidak diterima Google, pilih domain yang dapat Anda verifikasi lalu perbarui URL website dan tautan kebijakan extension.

## Scope Drive dan review Production

Extension saat ini meminta `https://www.googleapis.com/auth/drive`, yaitu **restricted scope**. Alur menerima link folder yang sudah ada, memeriksa metadata/kemampuan menambahkan file, mencari/membuat subfolder peserta, mereservasi ID, mengunggah JSON/CSV/WebM setelah ujian, serta memverifikasi/melanjutkan transfer. Request langsung dari extension ke Google; tidak ada backend pengembang atau scope profil Google. Token sementara tidak diekspor.

Untuk justifikasi review, jelaskan alur tersebut dan mengapa akses per-file belum mencukupi untuk implementasi sekarang. Jangan mengklaim izin penuh hanya mencakup satu folder. Google merekomendasikan `drive.file` dengan pemilihan file/folder yang diotorisasi pengguna, misalnya Google Picker. Migrasi membutuhkan perubahan kode/alur dan pengujian; bukan sekadar mengganti scope di console. [Scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

Status Production, verifikasi brand, dan persetujuan restricted scope adalah hal yang berbeda. Google dapat meminta justifikasi, demo reviewer, atau menolak penggunaan scope. Persyaratan security assessment bergantung pada penanganan restricted data, termasuk akses dari/melalui server pihak ketiga; belum ada penetapan pengecualian/biaya oleh Google untuk aplikasi ini. [Verifikasi restricted scope](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification).

## Checklist sebelum pengajuan

- [x] Website HTTPS publik dan 10 halaman EN/ID dapat diakses tanpa login pada pemeriksaan 1 Desember 2026.
- [x] Homepage menautkan Privacy/Terms/Support/Deletion dengan disclosure sesuai fitur yang ada.
- [x] Pemilik menentukan email bantuan/privasi; source EN/ID memakai email tersebut.
- [x] Perubahan email/disclosure dipublikasikan melalui commit `46386eb`; seluruh 10 halaman live cocok dengan source dan HTTP 200.
- [ ] Pemilik meninjau kebijakan, identitas pengelola, dan kebutuhan privasi institusi/peserta.
- [ ] Verifikasi authorized domain/property yang diminta di Search Console.
- [ ] Isi Branding dan email kontak di Google Auth Platform dengan URL project site yang benar.
- [ ] Konfigurasikan OAuth client Production, callback persis dari build yang didistribusikan, Drive API, dan scope yang benar. Client ID/redirect tidak diubah oleh website.
- [ ] Siapkan demo reviewer tanpa edit dengan identitas dummy: consent, mode lokal, scope OAuth, folder writable, mulai/akhir ujian, upload, putuskan token, serta instruksi penghapusan/pencabutan akses. Jangan tampilkan token atau data ujian nyata.
- [ ] Uji OAuth/upload pada build dan akun yang diajukan. Upload JSON/CSV/WebM asli pernah dikonfirmasi pada instalasi pengujian; ini belum membuktikan client Production atau seluruh OS/browser teruji. Lihat TESTING.md.
- [ ] Ajukan verifikasi brand/scope dan tunggu hasil Google. Status Production/Console belum diubah oleh pengerjaan ini.
- [ ] Jika masuk Chrome Web Store, samakan URL kebijakan, disclosure dan deklarasi izin dengan implementasi sebenarnya.

Referensi tambahan: [OAuth branding](https://support.google.com/cloud/answer/15549049), [OAuth policies](https://developers.google.com/identity/protocols/oauth2/policies), [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies).
