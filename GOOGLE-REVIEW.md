# Bahan review Google OAuth

Disiapkan 4 Desember 2026 untuk versi **1.4.5**, dengan alur **tempel link folder** dan scope penuh `https://www.googleapis.com/auth/drive` tetap dipertahankan. Dokumen ini menjelaskan aplikasi yang benar-benar ada; bukan bukti persetujuan scope oleh Google.

Branding sudah verified. Deklarasi full Drive, kategori **Drive productivity**, dan justifikasi di bawah sudah disimpan di Data Access pada 4 Desember 2026. Video belum dibuat oleh pemilik saat dokumen ini disiapkan. Pengajuan akhir perlu video yang valid dan pemeriksaan formulir Console. Keputusan izin minimum dan kewajiban CASA tetap milik Google.

Callback Firefox `http://127.0.0.1/mozoauth2/8bfa639658ca0678db73868dd0ef535d5785abf6` telah disetujui pemilik dan dikonfirmasi terdaftar pada Web client 1 setelah pemuatan ulang halaman pada 4 Desember 2026. Konfirmasi konfigurasi ini tidak membuktikan OAuth/upload Google nyata sudah berhasil di Firefox.

## Justifikasi yang disimpan di Console

945 karakter, batas isian 1.000 karakter:

```text
Catatan Ujianku documents exam sessions with explicit student consent. Users paste an existing writable Drive folder URL supplied by an examiner. We read that folder metadata and canAddChildren, search only within it for a Name - ID subfolder, create the subfolder, and upload locally generated JSON/CSV/WebM files. File IDs, parent membership, size and resumable offsets support reliable retry. We do not read unrelated file contents or scan the rest of Drive. HTTPS calls go directly from the extension to Google; tokens are temporary in browser session storage, with no developer backend. drive.file alone does not authorize an arbitrary pre-existing folder merely from its pasted URL; our current workflow does not use Picker authorization. We request review of this existing link-based educational workflow, acknowledging that full Drive permission is broader than the operations performed. Data is used only for user-selected exam exports.
```

Pilihan UX tempel link tidak membuktikan bahwa izin penuh wajib disetujui. Bila Google meminta alasan tambahan, berikan bukti fungsi yang terhambat oleh per-file authorization secara jujur; jangan menambah fitur fiktif atau mengklaim sudah menguji scope lain. [Ketentuan minimum scope](https://support.google.com/cloud/answer/13807380?hl=en).

## Data flow untuk reviewer

```mermaid
flowchart LR
  U[Participant consent and settings] --> E[Chrome / Firefox extension]
  E --> L[Local logs: chrome.storage.local]
  E --> V[Optional video and upload queue: IndexedDB]
  E --> O[Google OAuth consent]
  O --> T[Temporary access token: storage.session]
  T --> D[Google Drive API over HTTPS]
  L --> D
  V --> D
  D --> F[Chosen folder / Name - ID subfolder]
  F --> R[People authorized on destination folder]
```

Log/video baru dikirim setelah sesi berakhir dan Drive diaktifkan. Metadata respons Drive mencakup nama/ID folder, kemampuan menambahkan file, keanggotaan parent, ID/ukuran file dan progres transfer. Queue dan metadata tujuan disimpan lokal untuk retry. Token tidak masuk log/ekspor. Tidak ada refresh token atau backend pengembang. Tidak ada pembacaan isi file Drive lain, isi request/response AI, kamera, mikrofon, ketikan atau clipboard. Video monitor dapat memperlihatkan informasi pribadi yang terlihat di layar; video tidak disensor.

Versi 1.4.5 menghapus token lokal terlebih dahulu saat Disconnect, lalu mengirim POST revocation ke Google. Hanya HTTP 200 diklaim sebagai konfirmasi. Jika offline, server menolak, atau token tidak tersedia, popup menjelaskan bahwa pencabutan belum terkonfirmasi dan menyediakan tautan Google Account untuk mencabut secara manual. Log, video, queue dan file remote tidak dihapus oleh Disconnect.

## Naskah video demo asli

Gunakan akun dan folder uji yang disetujui pemilik, identitas dummy, serta desktop bersih dari data ujian nyata. Ini naskah rekaman, bukan video yang sudah dibuat. Jangan mengganti consent Google dengan mock atau mengunggah video smoke test sebagai bukti OAuth nyata.

1. **Perkenalan, 15 detik.** Tampilkan website resmi, nama Catatan Ujianku, versi 1.4.5, dan popup EN. Narasi: “This extension documents exam activity with explicit consent. Google Drive and whole-screen recording are optional.”
2. **Disclosure dan folder, 20 detik.** Tampilkan peringatan akses penuh dan penerima folder. Tempel link folder uji yang writable. Tekan Check connection.
3. **OAuth, 30–60 detik.** Tampilkan seluruh alur Google dalam bahasa Inggris, nama aplikasi, scope Drive yang diminta, dan address bar dengan Client ID. Jangan menampilkan password, OTP, token callback atau client secret. Jika muncul peringatan unverified, pemilik akun yang memutuskan dan melanjutkan; jangan menyembunyikan statusnya pada reviewer.
4. **Cek akses, 15 detik.** Tampilkan Connected dan nama folder. Narasi: “The app checks folder metadata and write capability. It does not scan unrelated Drive files.”
5. **Sesi dummy, 30 detik.** Masukkan nama “OAuth Review Demo”, ID “DEMO-2026”, kode “REVIEW”. Setujui pencatatan, opsional centang video dan pilih Entire Screen saat Start exam. Tunjukkan perubahan tab ke situs dummy. Jangan memakai data mahasiswa sebenarnya.
6. **Selesai dan upload, 30–60 detik.** Akhiri sesi, tampilkan progres. Buka Drive dan perlihatkan subfolder peserta serta file JSON/CSV/WebM yang sudah terkonfirmasi. Drive aktif berarti tidak ada download otomatis; salinan lokal tetap tersedia.
7. **Kontrol data, 20 detik.** Jelaskan Disconnect/revocation, tautan Google Account, dan penghapusan salinan secara terpisah. Jika mendemonstrasikan revocation nyata, lakukan pada akun uji; pencabutan dapat memengaruhi seluruh client project untuk akun itu.
8. **Browser lain.** Bila Firefox juga termasuk distribusi yang diajukan, rekam alur OAuth/upload Firefox setelah callback dan koneksinya berfungsi. Jangan mengklaim alur Firefox telah berhasil hanya dari tes lokal tanpa Google.

Publikasikan rekaman yang asli sebagai **YouTube Unlisted** dan masukkan URL video ke Data Access. Pastikan reviewer dapat membukanya. [Persyaratan video Google](https://support.google.com/cloud/answer/13804565?hl=en).

## Penjelasan keamanan tambahan

Teks yang dapat dipakai ketika diminta reviewer:

```text
The distributed app is an installed browser extension. It makes HTTPS requests directly to Google OAuth and Google Drive APIs. The developer operates no backend and does not receive Drive access tokens or routine copies of exam files. Access tokens are temporary in browser session storage; exam data and Drive destination/transfer metadata remain in local browser storage and IndexedDB until the user removes them. Exports are uploaded only to the user-selected destination, whose authorized members can access them. Please advise which restricted-scope security-assessment requirements apply to this architecture. We do not claim an assessment exemption without your confirmation.
```

Jangan mengisi sertifikasi/Letter of Validation atau persetujuan assessor yang belum diperoleh. Jika Google mewajibkan assessment, tunggu instruksi reviewer sebelum memilih assessor atau menyetujui biaya. [Security assessment](https://support.google.com/cloud/answer/13465431?hl=en).

## Tautan untuk reviewer

- Homepage: https://catatan-ujianku.jagaiot.com/
- Privacy: https://catatan-ujianku.jagaiot.com/privacy.html
- Terms: https://catatan-ujianku.jagaiot.com/terms.html
- Deletion: https://catatan-ujianku.jagaiot.com/data-deletion.html
- Source dan penjelasan fitur: https://github.com/Akise17/catatan-ujianku
- Chrome Store: https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk
- Firefox Add-ons: https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/ — rilis publik 1.4.4 saat diperiksa 4 Desember 2026; source/build 1.4.5 merupakan pembaruan terpisah.

## Batas verifikasi saat menyiapkan bahan

Tes otomatis menggunakan fake API; smoke test browser memakai profil sementara dan data dummy. Tes tersebut tidak membuktikan persetujuan Google, koneksi akun nyata, atau keberhasilan rekaman OAuth. Paket 1.4.5 harus diajukan ke store untuk memperbarui instalasi yang didistribusikan. Rilis store, branding dan persetujuan restricted scope merupakan proses terpisah.
