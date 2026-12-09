# Bahan review migrasi Google Drive

**9 Desember 2026 — build lokal 1.5.8.** Pemilik memilih Option 2 dan balasan “Unable to use narrower scopes” telah dikirim untuk meminta pertimbangan Full Drive; keputusan masih menunggu reviewer. Ini bukan persetujuan Full Drive atau konfirmasi migrasi.

Build biasa tetap meminta `drive.file`. Sambil menunggu, `npm run build:drive-scope-test` menyalakan kombinasi `drive.file` + `drive.appfolder` pada popup biasa, tanpa halaman diagnostik atau Picker. Pemilik melaporkan grant kedua scope, appDataFolder 200, metadata tujuan 404, create subfolder 200, lalu validasi lokal berhenti sebelum upload. Build 1.5.8 menambahkan pembacaan ulang dan verifikasi induk via pencarian. Upload/readback Google nyata sesudah perbaikan belum dikonfirmasi. Lihat [panduan uji popup](experiments/drive-scope-probe/README.md). Paket Store dan Google Cloud tidak diperbarui oleh perubahan source.

Branding telah disetujui. Homepage dan branding berstatus complete pada pemeriksaan Console 7 Desember; privacy, fungsi, kesesuaian data, minimum scope dan persyaratan tambahan masih direview. Persetujuan branding bukan persetujuan full Drive.

## Alur baru yang harus diuji

1. Masukkan link folder writable pada popup dan tekan Check connection.
2. Google login biasa meminta hanya `drive.file`. Extension memeriksa akses tulis folder dengan token itu. Jika folder belum diotorisasi untuk aplikasi, Google Picker baru dibuka. Pengguna menempel URL folder dosen pada pencarian Picker atau membuka Shared with me, lalu memilih folder yang sama dan menekan Insert; pembatalan atau pilihan lain tidak mengaktifkan tujuan baru.
3. Pada pemilihan baru, extension memvalidasi state, callback, scope yang dikembalikan dan `picked_file_ids`. Token lama/luas tidak dipakai oleh build baru. Google tidak mengembalikan pilihan yang cocok berarti koneksi gagal, tanpa fallback full Drive.
4. Drive API memeriksa metadata folder dan `canAddChildren`.
5. Saat sesi dummy berakhir, file JSON/CSV/WebM masuk antrean lokal lalu dikirim ke subfolder Nama - ID. File app-created dapat dipakai untuk verifikasi dan retry; file/folder lain yang belum diotorisasi tidak diasumsikan terlihat dengan drive.file.

Panduan konfigurasi project uji, pencabutan grant lama dan langkah uji Google nyata: [DRIVE-RECORDING.md](DRIVE-RECORDING.md#uji-migrasi-drivefile). Jangan menguji menggunakan catatan mahasiswa sungguhan.

## Arsitektur dan data

```mermaid
flowchart LR
  U[Persetujuan dan link folder] --> E[Extension Chrome atau Firefox]
  E --> O[OAuth Google dengan drive.file]
  O --> P[Google Picker: pengguna memilih folder]
  P --> T[Token sementara di storage.session]
  E --> L[Log lokal dan video opsional]
  T --> D[Drive API lewat HTTPS]
  L --> Q[Antrean lokal di IndexedDB]
  Q --> D
  D --> F[Subfolder Nama - ID]
```

Picker dibuka melalui parameter OAuth resmi `trigger_onepick`, filter MIME folder dan `allow_folder_selection`. Tidak ada JavaScript remote yang dimuat oleh extension, halaman relay token, API key baru, backend pengembang atau client secret. Callback tetap milik identity API Chrome/Firefox. Pada pemeriksaan UI 9 Desember, file_ids mengarahkan Picker ke isi folder kosong. Tanpa parameter itu, menempel URL pada pencarian menampilkan folder bersama yang terpilih dan tombol Sisipkan. Tombol pemberian akses belum ditekan; callback/token dan upload Google nyata belum dikonfirmasi. Koneksi valid diperiksa ulang lewat API tanpa Picker; login untuk folder terkonfirmasi hanya membuka Picker kembali bila akses item tidak tersedia.

Metadata yang dibaca: ID/nama/jenis/status folder, kemampuan menambahkan file, parent, ID/ukuran file dan progres upload. Tidak memindai isi Drive lain atau membaca dokumen lain. Token sementara tidak diekspor, tidak ada refresh token. Catatan/video hanya dikirim setelah ujian berakhir jika Drive diaktifkan. Anggota folder tujuan dapat mengakses file.

Disconnect membuang token lokal lalu meminta revocation melalui POST. Hanya HTTP 200 diklaim sebagai konfirmasi; kegagalan menyediakan tautan Google Account untuk tindakan manual. Log/video/antrean/file Drive tidak dihapus. Grant lama Google tidak otomatis dicabut oleh update.

## Bukti sebelum membalas reviewer

- Uji login dan pemilihan folder asli pada project uji dengan Drive API dan Google Picker API aktif, hanya drive.file.
- Periksa consent tidak lagi meminta seluruh Drive dan token lama telah dicabut pada akun dummy.
- Uji akun Editor/Viewer, folder bersama, pembatalan Picker dan link berbeda.
- Buktikan upload JSON/CSV/WebM, subfolder peserta, isi/ukuran file, offline/retry tanpa duplikat dan restart.
- Uji Chrome dan Firefox, serta OS target sebelum penggunaan kelas.
- Rekam demo baru yang menunjukkan alur sebenarnya, bila diperlukan reviewer. Video yang dimasukkan sebelumnya pada Console adalah https://youtu.be/NTOA1Nkm5SA; isi video belum diaudit ulang dan bukan bukti alur baru 1.5.0.

## Draf balasan setelah uji nyata lulus

Jangan kirim atau mengklaim selesai sebelum implementasi, konfigurasi dan uji nyata berhasil. Tambahkan hasil dan versi rilis yang benar.

```text
Confirming narrower scopes.

We have migrated Catatan Ujianku from https://www.googleapis.com/auth/drive to https://www.googleapis.com/auth/drive.file. Users enter a folder link and explicitly select that folder in Google's Picker before we check its write capability and enable exam exports. The app uploads locally generated JSON, CSV and optional WebM files, then verifies and retries only files available to the app under drive.file. It does not request full Drive access.

[Insert the actual test results, deployed version and updated demonstration link after testing and deployment.]

We have updated the application and Cloud Console as instructed. Please continue the review using the narrower scope.
```

Instruksi reviewer: jangan menghapus scope yang sebelumnya sudah approved. Full Drive pada pengajuan ini belum approved. Kode, Data Access dan consent harus sesuai; perubahan berkas saja tidak mengubah Console atau Store. Jangan membalas “Confirming narrower scopes” saat masih menggunakan paket publik lama dengan full Drive.

## Referensi dan tautan

- [Google Picker untuk desktop/mobile](https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker)
- [Scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Ketentuan minimum scope](https://support.google.com/cloud/answer/13807380?hl=en)
- [Homepage](https://catatan-ujianku.jagaiot.com/), [Privacy](https://catatan-ujianku.jagaiot.com/privacy.html), [Terms](https://catatan-ujianku.jagaiot.com/terms.html), [Deletion](https://catatan-ujianku.jagaiot.com/data-deletion.html)
- [Source](https://github.com/Akise17/catatan-ujianku), [Chrome](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk), [Firefox](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/)
- [Hasil uji dan batas verifikasi](TESTING.md)
