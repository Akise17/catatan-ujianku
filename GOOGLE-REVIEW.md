# Catatan untuk reviewer Google

## Paket produksi 1.6.0 — 10 Desember 2026

Source dan build Chrome/Firefox kini meminta **drive.file + drive.appfolder** (Google dapat mengembalikan alias drive.appdata), tanpa Picker atau fallback Drive penuh. User memasukkan link folder dan login dari popup. Perubahan ini **tidak** mengubah Data Access di Cloud Console, mengirim email, atau memperbarui paket Store otomatis.

Riwayat: branding telah approved; reviewer meminta narrower scopes pada 8 Desember. Pemilik memilih Option 2 dan appeal Full Drive dikirim 9 Desember. Belum ada balasan/keputusan baru yang diperiksa pada pekerjaan paket ini. Jangan menyebut permintaan full Drive atau pasangan izin baru sudah approved.

## Yang dilakukan paket

- Periksa metadata dan kemampuan upload folder pada link yang diberikan. Link dapat milik dosen; akun mahasiswa tetap perlu izin upload.
- Bila root metadata tidak tersedia, cek akses appDataFolder tanpa membaca nama/isi atau menyimpan data ujian di sana, buat subfolder/JSON dummy pada ID tujuan, verifikasi induk dan baca kembali JSON, lalu pindahkan dummy ke Sampah sebelum status siap. Izin appfolder tidak memberikan akses root dosen.
- Hanya gunakan file buatan aplikasi/item yang tersedia baginya. Tidak memindai Drive lain, meminta profile/password, atau mengirim token/data ke backend pengembang.
- Setelah ujian selesai, kirim JSON/CSV/WebM yang tersedia ke Nama - ID. Simpan data lokal dan progres upload untuk retry. Antrean lama tidak dihapus.
- Token sementara hanya storage.session. Disconnect menghapus token lokal lalu meminta revocation; tautan Google Account tersedia jika perlu tindakan manual.

## Sebelum meminta konfirmasi Google

1. Cocokkan scope Data Access dan consent dengan paket ini, mengikuti instruksi reviewer tentang scope yang sebelumnya approved. appfolder hanya dipakai untuk pemeriksaan ruang internal; kebutuhan kombinasi ini tidak terbukti terpisah dari drive.file. Jangan mengklaim appfolder membuka semua folder atau diperlukan untuk izin folder dosen.
2. Uji Google OAuth, folder dosen dari akun lain, cleanup dummy, JSON/CSV/WebM, retry/restart dan revocation nyata di Chrome serta Firefox. Lihat [TESTING.md](TESTING.md); Google API pada pengujian otomatis disimulasikan.
3. Update kedua Store dan website/privacy sesuai perilaku aktual. Kode dan paket saja tidak mengubah konfigurasi Google atau versi publik.
4. Jika reviewer memerlukan video baru, rekam alur consent berbahasa Inggris, link folder, dummy dan cleanup, sesi dummy, file berhasil diterima. Video sebelumnya https://youtu.be/NTOA1Nkm5SA belum diaudit ulang untuk alur ini.
5. Balas reviewer dengan fakta versi yang benar-benar terbit dan hasil uji nyata; jangan mengirim draf yang menjanjikan migrasi/config sudah selesai sebelum itu terjadi.

Publikasi Store, status OAuth Production, branding dan persetujuan scope adalah proses terpisah. Build tidak menjanjikan persetujuan atau hilangnya peringatan unverified.

Referensi: [Scope Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [minimum scope](https://support.google.com/cloud/answer/13807380), [website dan Google Production](GOOGLE-PRODUCTION.md), [panduan koneksi](DRIVE-RECORDING.md), [paket rilis](RELEASING.md).
