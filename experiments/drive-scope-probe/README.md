# Uji izin Drive langsung dari popup

Build lokal 1.5.9 mencoba `drive.file` + `drive.appfolder` melalui **popup Catatan Ujianku yang biasa**. Tidak ada halaman diagnostik atau tombol Open test. Klik Cek koneksi tetap berjalan di background sehingga menutup popup tidak membatalkan login atau pembersihan dummy.

## Mencoba

1. Gunakan folder dummy yang boleh diunggahi akun penguji. Untuk menguji akses pertama kali, gunakan akun/folder yang belum pernah dipilih untuk aplikasi.
2. Jalankan `npm run build:drive-scope-test`. Jika tersedia project Google khusus pengujian, isi Client ID publik melalui `GOOGLE_SCOPE_TEST_CLIENT_ID` saat build. Tanpa override, build memakai konfigurasi `.env` yang sekarang. Script tidak mengubah Google Cloud.
3. Setelah tidak ada ujian aktif, Reload instalasi unpacked dari `dist/chrome` di `chrome://extensions`.
4. Klik ikon extension. Versi popup **1.5.9**; masukkan URL folder dummy lalu **Check connection / Cek koneksi**. Pilih akun dan tinjau izin Google. Tidak ada pemilih folder pada build uji ini.
5. Bila metadata folder tidak terbaca, pemeriksaan membuat subfolder/file JSON dummy lalu membacanya kembali. Setelah terverifikasi, file dipindahkan ke Sampah terlebih dahulu, kemudian subfolder uji diperiksa dan dipindahkan ke Sampah. Folder dengan item lain yang terlihat atau hasil pencarian tidak lengkap tidak dibuang. Pemeriksaan ini memakai scope terbatas, sehingga hasil pencarian bukan pemindaian seluruh Drive.
6. Indikator hijau dan tombol **Disconnect / Putuskan** muncul setelah verifikasi **dan pembersihan** berhasil. Mulai ujian menunggu keduanya, termasuk ketika popup ditutup/dibuka kembali. Jika pembersihan gagal, indikator tetap merah dan ID dummy dipertahankan; **Cek koneksi** mencoba pembersihan tertunda lebih dahulu. **Unduh hasil uji koneksi** tersedia di detail Session Log. Drive tetap opsional untuk sesi lokal tanpa tujuan Drive aktif.

Nama, ID, kode ujian, rekaman opsional, countdown, penyimpanan lokal, dan tombol selesai/kirim tetap memakai alur extension biasa. Gunakan data dummy sampai upload Google nyata berhasil diverifikasi. Tidak ada rilis Store atau perubahan scope produksi otomatis dari script build ini.

## Yang diperiksa

- Login hanya meminta `drive.file` dan `drive.appfolder`; alias respons `drive.appdata` diterima. Token dengan scope lebih luas atau tidak lengkap ditolak. Token sementara ada di `chrome.storage.session`, tidak masuk laporan atau ekspor.
- Link folder tujuan diperiksa melalui metadata. **404 metadata bukan bukti otomatis bahwa folder tidak bisa menerima file.**
- Pada metadata yang tidak tersedia, aplikasi menguji pembuatan subfolder dan upload/readback JSON dummy pada ID tujuan persis. `appDataFolder` hanya diperiksa aksesnya; tidak ditulisi dan tidak dijadikan tujuan pengganti.
- Jika respons file/folder baru tidak menyertakan `parents`, aplikasi membaca ulang metadata lalu melakukan pencarian berdasarkan **ID induk dan nama unik**, dengan ID hasil yang harus cocok. Parent yang bertentangan, hasil kosong, atau hasil tidak lengkap tetap gagal.
- ID item yang sudah dibuat disimpan di laporan walaupun verifikasi berikutnya gagal, agar dapat diperiksa sebelum retry. Setelah upload/readback sukses, hanya ID dummy terverifikasi dari run tersebut yang dipindahkan ke Sampah memakai PATCH `trashed: true`; tidak ada DELETE permanen, pencarian nama untuk memilih target penghapusan, pengosongan Sampah, atau fallback upload ke root. Verifikasi gagal tidak memicu pembersihan otomatis.
- Tujuan yang sudah terbukti menerima upload boleh dipakai pengirim background saat metadata induknya tetap tidak terbaca. Pembuatan subfolder peserta dan upload aktual tetap harus berhasil pada ID yang sama; token kedaluwarsa/revoked dan respons error tetap menghentikan pengiriman.

Laporan terakhir tanpa token berada pada `uts:drive-scope-probe:last-report`. Unduhan laporan dilakukan dari popup; tidak diperlukan halaman tambahan.

## Hasil yang sudah diketahui

Pemilik melaporkan hasil API nyata 9 Desember 2026: grant `drive.file` + `drive.appdata`, akses appDataFolder 200, metadata tujuan 404, dan create subfolder 200. Build lama berhenti dengan `write_unconfirmed` sebelum mencoba upload file. Laporan itu tidak menyertakan metadata respons create, sehingga alasan validasi yang gagal belum diketahui pasti. Itu **belum** bukti upload atau readback berhasil.

Build 1.5.8 menambahkan pembacaan ulang dan verifikasi induk melalui pencarian. Build 1.5.9 menambahkan pembersihan otomatis setelah uji berhasil dan menahan Mulai ujian selama pemeriksaan/pembersihan tujuan Drive belum selesai. Laporan sukses dari build sebelumnya yang belum dibersihkan dicoba kembali saat Cek koneksi; data dari run yang tidak terverifikasi tidak dihapus otomatis.

Pengujian otomatis memakai OAuth/API simulasi; hasil dan batas verifikasi lengkap di [TESTING.md](../../TESTING.md). Windows/Linux, Firefox native, dan pembersihan Google Drive nyata belum diverifikasi oleh agent.

## Kembali ke build biasa

`npm run build:chrome`, lalu Reload instalasi unpacked yang sama. Build biasa tetap memakai default `drive.file`; flag kombinasi scope hanya dinyalakan oleh build uji. Log, video dan antrean tidak dihapus. ZIP rilis tidak ditimpa oleh build uji.

Referensi: [Google minimum scopes](https://support.google.com/cloud/answer/13807380), [scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).
