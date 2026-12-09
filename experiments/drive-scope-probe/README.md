# Uji `drive.file` + `drive.appfolder`

Diagnostik terpisah untuk menguji saran [Google minimum scopes](https://support.google.com/cloud/answer/13807380). Ini bukan perubahan izin pada source utama atau rilis Store. Jangan unggah build ini ke Store dan jangan jalankan saat ujian aktif.

## Menyiapkan

1. Gunakan folder Drive dummy yang menerima upload dari akun penguji. Untuk membuktikan akses pertama kali, gunakan akun/folder yang **belum pernah dipilih untuk aplikasi**. Grant folder lama dapat membuat hasil berhasil tanpa membuktikan bahwa Picker tidak diperlukan pada akun baru.
2. Disarankan memakai OAuth Web client dari project uji terpisah dengan Drive API aktif. Isi Client ID publik melalui `GOOGLE_SCOPE_TEST_CLIENT_ID` saat build; tanpa override, build memakai Client ID di `.env` yang sekarang. Build tidak membuat project atau mengubah Data Access Google Cloud. Tidak ada client secret yang diperlukan.
3. Jalankan `npm run build:drive-scope-test`. Build diagnostik ditempatkan di `dist/chrome` agar extension unpacked yang sudah memakai path itu mempertahankan ID/callback. Source utama dan ZIP rilis tidak berubah. Folder unpacked yang dipindah akan mempunyai callback lain yang harus didaftarkan pada Web client terkait.
4. Di `chrome://extensions`, **Reload** instalasi unpacked dari `dist/chrome`. Klik ikon **Catatan Ujianku (Drive scope test)**, lalu **Open test / Buka pengujian**. Login dibuka dari tab pengujian supaya popup yang tertutup tidak memutus proses.
5. Tempel URL folder dummy, centang izin membuat data dummy, lalu **Sign in and test**. Pilih akun penguji dan tinjau izin Google. Permintaan hanya `drive.file` dan `drive.appfolder`, tanpa parameter Picker. Respons dengan alias resmi `drive.appdata` diterima; token Full Drive, scope tambahan, callback/state tidak cocok ditolak.

## Yang diuji

- Akses `appDataFolder` dengan list bertipe `kind` saja: tidak membaca nama/isi file, tidak menulis ke folder tersembunyi.
- GET metadata dan `canAddChildren` folder dari link.
- Pembuatan satu subfolder dummy pada **ID tujuan persis**. GET 404 tidak langsung dianggap bukti bahwa create juga gagal.
- Upload satu JSON dummy dan pembacaan kembali konten untuk verifikasi. Jika create subfolder ditolak 403/404, upload langsung ke ID tujuan juga dicoba untuk membedakan dua kemampuan tersebut.
- Tidak menggunakan Picker, menaikkan scope ke Full Drive, mengunggah ke root sebagai pengganti, mengirim catatan/video asli, atau mencabut grant akun. Tidak mengubah sesi/antrean extension utama.

Token hanya berada di memori tab pengujian. Laporan tanpa token disimpan pada key `uts:drive-scope-probe:last-report`, ditampilkan di tab dan dapat diunduh. Menutup tab menghapus token dari memori. Respons error mentah/provider URL tidak diekspor. File dummy tetap ada untuk diperiksa dan dihapus manual; jika koneksi putus saat menulis, periksa tujuan sebelum mencoba lagi karena hasil penulisan bisa tidak pasti.

## Membaca hasil

- `destination_flow_verified`: create subfolder, upload dan baca ulang dummy berhasil pada akun/folder itu. Tetap cek apakah folder sudah pernah diotorisasi sebelum menyimpulkan akses pertama kali berhasil.
- `direct_upload_only`: file bisa diunggah langsung, tetapi alur subfolder belum berhasil.
- `destination_not_verified`: ada bukti HTTP kegagalan tujuan; lihat hasil metadata/create/upload satu per satu.
- `appdata_access: 200` **bukan** bukti folder dosen dapat diakses.
- `unknown_check_destination_before_retry`: hasil penulisan belum pasti; bukan sukses atau bukti penolakan Google.

`drive.appfolder` adalah alias akses konfigurasi internal aplikasi; folder tersebut tersembunyi dan tidak bisa dibagikan seperti folder dosen. Eksperimen ini menguji perilaku sebenarnya tanpa menganggap tambahan scope otomatis menyelesaikan masalah.

## Kembali ke build biasa

Jalankan `npm run build:chrome`, lalu Reload manual instalasi yang sama. Default popup kembali normal. Sesi/log/antrean tidak dihapus. Build biasa tidak menyertakan halaman diagnostik ini. Build tidak otomatis me-reload browser, mengubah Console, mengirim email reviewer, atau merilis paket.

## Status pengujian

9 Desember 2026: 163 unit test project lulus, termasuk 14 pengujian diagnostik ini. Uji UI pada Chrome headless dengan profil sementara juga lulus: EN/ID, permintaan kedua scope tanpa Picker, pemisahan hasil API, laporan tanpa token, antrean lama tetap ada, dan token Full Drive ditolak. OAuth/API pada uji tersebut **disimulasikan**. Windows/Linux dan OAuth/upload Google nyata belum diverifikasi.

Hasil tersebut bukan bukti perilaku API Google nyata. Hasil OAuth/upload nyata baru dicatat setelah akun penguji memberi persetujuan dan menjalankan diagnostik ini.
