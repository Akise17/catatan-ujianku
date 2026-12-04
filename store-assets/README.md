# Gambar Chrome Web Store

Listing publik: [Chrome Web Store](https://chromewebstore.google.com/detail/ichapodaekaabhehfbiddldjnikiddbk) dan [Mozilla Add-ons](https://addons.mozilla.org/en-US/firefox/addon/catatan-ujianku/). Website resmi: <https://catatan-ujianku.jagaiot.com/>. Aset pada folder ini tetap berasal dari UI Chrome seperti dijelaskan di bawah.

Gambar siap unggah untuk **Catatan Ujianku 1.4.4**. Screenshot dan promo memakai **JPEG RGB tanpa alpha/transparansi**. Ikon Store memakai **PNG 128×128 transparan** dari logo yang sama. Ukuran disesuaikan dengan kolom Developer Dashboard.

## File yang dipakai

| Kolom di Store | Pilih file |
| --- | --- |
| Ikon Store / Store icon | `icon-128.png` — 128×128 PNG, dengan ruang transparan di sekeliling siluet |
| Screenshot global / English | `en/1-setup-1280x800.jpg`, `en/2-identity-1280x800.jpg`, `en/3-active-1280x800.jpg`, `en/4-finished-1280x800.jpg` |
| Screenshot yang dilokalkan / Indonesia | `id/1-setup-1280x800.jpg`, `id/2-identity-1280x800.jpg`, `id/3-active-1280x800.jpg`, `id/4-finished-1280x800.jpg` |
| Gambar promo kecil | `en/promo-small-440x280.jpg` atau salinannya pada folder `id/` |
| Kartu promo marquee (opsional) | Pilih `en/promo-marquee-1400x560.jpg` atau versi folder `id/` sesuai bahasa utama audiens |

Urutan screenshot: **pilihan penyimpanan/rekaman → identitas dan persetujuan → pencatatan aktif → hasil sesi**. Masing-masing bahasa memiliki empat screenshot, masih di bawah batas lima gambar per bahasa. Promo kecil memakai logo tanpa teks tambahan sehingga dapat digunakan untuk kedua bahasa. Promo bersifat global: pilih satu versi marquee untuk seluruh listing, bukan mengunggah keduanya ke satu kolom.

Isi kolom screenshot memakai screenshot 1280×800, bukan gambar promo. Gambar 440×280 masuk ke kolom promo kecil; 1400×560 masuk ke marquee. File `manifest.json`, README, dan gambar preview bukan untuk kolom upload gambar Store.

## Sumber gambar

Screenshot diambil dari **UI extension asli yang dirender Chrome headless**, dalam profile sementara yang terpisah dari browser sehari-hari. Identitas `Peserta Demo / DEMO-001 / UTS-DEMO` adalah contoh. Mulai/akhir sesi dan ekspor JSON/CSV memakai fungsi extension yang sebenarnya. Sesi contoh memakai log lokal tanpa koneksi Google atau rekaman layar.

UI extension ditampilkan dalam bingkai presentasi dengan keterangan EN/ID. Tidak ada penggantian label/status UI untuk membuat hasil palsu. Gambar promo memakai logo project dan layout HTML/CSS. Metadata pembuatan dan daftar dimensi ada pada `manifest.json`.

## Membuat ulang

Memerlukan Node.js 22+ dan Chrome desktop:

```sh
npm run assets:store
```

Atur `CHROME_BIN` ke executable Chrome jika tidak ditemukan otomatis. Script membaca source `extension/`, membuat profile demo di `.build/`, dan menulis gambar ke folder ini. ZIP siap dibagikan tersedia di `dist/catatan-ujianku-store-assets-<versi>.zip` setelah proses selesai. Source extension dan data profile pengguna tidak diubah.

Pilih aset yang sesuai versi source terbaru sebelum mengunggah. Panduan ukuran resmi: [Chrome Web Store — gambar listing](https://developer.chrome.com/docs/webstore/images).
