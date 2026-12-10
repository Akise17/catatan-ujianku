# Alur koneksi dipromosikan ke produksi

Sejak **1.6.0**, `drive.file` + `drive.appfolder` tanpa pemilih folder menjadi default source, Chrome, dan Firefox. Tidak ada mode eksperimen atau halaman diagnostik terpisah.

Gunakan `npm run build:release` untuk paket Store atau `npm run build:chrome` untuk pengembangan. Perintah lama `build:drive-scope-test` menjadi alias build Chrome biasa. Lihat [alur koneksi](../../DRIVE-RECORDING.md), [rilis](../../RELEASING.md), dan [hasil pengujian](../../TESTING.md).

Key dan format laporan lama dipertahankan agar pembersihan dummy yang tertunda dapat dilanjutkan; laporan tidak memuat token atau data ujian.
