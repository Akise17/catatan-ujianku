# Pencatatan request ke layanan AI — versi 1.1.0

Versi 1.3.0 memakai popup untuk seluruh pengaturan, video seluruh monitor, dan upload Drive opsional; lihat [DRIVE-RECORDING.md](DRIVE-RECORDING.md). Batas metadata jaringan di bawah tidak menyensor isi yang tampak dalam video.

Selama **sesi ujian aktif yang dimulai pada versi ini**, extension Chrome dan Firefox mencatat metadata **XHR/Fetch** menuju host layanan dalam katalog. Data tetap di `storage.local` dan masuk ekspor JSON/CSV yang sama dengan log aktivitas tab. Pengiriman ke Drive hanya terjadi jika fitur opsional itu diaktifkan dan diizinkan pengguna.

Request yang cocok berarti browser melakukan request ke domain layanan tersebut. **Ini bukan bukti bahwa mahasiswa mengirim prompt, menerima jawaban AI, atau melakukan kecurangan.** Request dapat berupa pemuatan konfigurasi, daftar percakapan, polling, request otomatis, atau hasil cache.

## Paket dan pemasangan versi baru

- Chrome: [`dist/catatan-ujianku-1.3.1.crx`](dist/catatan-ujianku-1.3.1.crx). Pada Chrome biasa Windows/macOS gunakan [`dist/catatan-ujianku-chrome-1.3.1.zip`](dist/catatan-ujianku-chrome-1.3.1.zip), ekstrak ke folder, lalu **Load unpacked** folder yang berisi `manifest.json`. Batas instalasi CRX dijelaskan di [`README.md`](README.md).
- Firefox: [`dist/catatan-ujianku-firefox-1.3.1-unsigned.xpi`](dist/catatan-ujianku-firefox-1.3.1-unsigned.xpi), dengan prosedur temporary/signed untuk Windows/macOS/Linux di [`FIREFOX.md`](FIREFOX.md).

Akhiri dan unduh sesi lama sebelum mengganti instalasi. Sesi yang dimulai sebelum fitur ini tidak otomatis diperluas untuk mencatat jaringan. Setelah update/Reload, baca pemberitahuan baru dan mulai sesi baru. Popup lama yang belum membawa versi pemberitahuan jaringan akan diminta dibuka ulang.

## Katalog awal

Pencocokan menggunakan hostname dengan batas domain, termasuk subdomain; bukan pencarian kata di URL. `api.openai.com.evil.example` atau `example.com/?service=chatgpt.com` tidak diklasifikasikan sebagai OpenAI.

| Label layanan | Host/domain dalam katalog | Rujukan penyedia |
| --- | --- | --- |
| ChatGPT / OpenAI | `chatgpt.com`, `chat.openai.com`, `api.openai.com`, `platform.openai.com` | [OpenAI](https://help.openai.com/en/articles/9247338-network-recommendations-for-chatgpt-errors-on-web-and-apps) |
| Claude / Anthropic | `claude.ai`, `api.anthropic.com`, `platform.claude.com`, `console.anthropic.com` | [Claude API](https://platform.claude.com/docs/en/api/overview) |
| Gemini / Google AI | `gemini.google.com`, `aistudio.google.com`, `generativelanguage.googleapis.com`, `aiplatform.googleapis.com` | [Gemini API](https://ai.google.dev/api) |
| Microsoft Copilot | `copilot.microsoft.com` | [Copilot](https://copilot.microsoft.com/) |
| GitHub Copilot | `githubcopilot.com` dan subdomain routing API-nya | [GitHub allowlist](https://docs.github.com/en/copilot/reference/copilot-allowlist-reference) |
| Perplexity | `perplexity.ai` | [Perplexity API](https://docs.perplexity.ai/) |
| DeepSeek | `chat.deepseek.com`, `api.deepseek.com` | [DeepSeek API](https://api-docs.deepseek.com/) |
| Grok / xAI | `grok.com`, `api.x.ai` | [xAI](https://docs.x.ai/) |
| Mistral / Le Chat | `chat.mistral.ai`, `lechat.mistral.ai`, `api.mistral.ai` | [Mistral](https://docs.mistral.ai/) |
| OpenRouter | `openrouter.ai` | [OpenRouter](https://openrouter.ai/docs/quickstart) |
| Poe | `poe.com` | [Poe](https://creator.poe.com/docs/) |
| Qwen | `qwen.ai`, `dashscope.aliyuncs.com`, `dashscope-intl.aliyuncs.com`, `dashscope-us.aliyuncs.com` | [Qwen](https://qwen.ai/) |
| Meta AI | `meta.ai` | [Meta AI](https://www.meta.ai/) |

Katalog berada di [`extension/lib/ai-services.js`](extension/lib/ai-services.js), versi `2026-11-26`. Ini daftar konfigurasi awal, **bukan daftar lengkap semua layanan/endpoint AI**. Pemilik project dapat memperbaruinya dan build ulang. Tidak ada pengunduhan daftar atau pembaruan katalog lewat jaringan saat extension berjalan. Host baru/berubah dan proxy lain yang belum terdaftar dapat tidak terdeteksi.

OpenRouter/Poe dan layanan proxy hanya dilabeli sebagai host yang terlihat. Extension tidak menebak model/provider di baliknya. Domain umum seperti seluruh `google.com`, `bing.com`, `github.com`, atau seluruh cloud AWS tidak dilabeli sebagai AI.

## Metadata yang disimpan

Kejadian jaringan tersedia di `events[].network`:

- `request_id`: UUID lokal untuk menghubungkan kejadian mulai dan hasilnya; ID native browser juga disimpan sebagai `browser_request_id`.
- `service_id`, `service_name`, dan `catalog_version`.
- `destination_origin` dan `destination_host`: hanya skema + hostname/port. **Path, credentials, query, dan fragment tidak disimpan untuk request jaringan**, bahkan bila sanitasi query tab diubah di konfigurasi.
- `method` dan `resource_type` (`xmlhttprequest`, yang mencakup XHR dan Fetch).
- `initiator_origin`, bila tersedia, tanpa path/credentials/query/fragment.
- `tab_id`, `tab_context`, serta `browser_focused_at_start`.
- Waktu mulai/selesai dari event browser, durasi dalam milidetik jika dapat dihitung, kode HTTP bila tersedia, status cache, dan kode error jaringan.
- `outcome`: `started`, `completed`, `failed`, `redirected`, atau `unknown` pada interupsi. Request berhasil diproses browser dengan HTTP 401/403 tetap bisa menjadi `completed`; baca juga kode HTTP.

Tidak ada request body, response body, isi prompt, output AI, notebook, cookie, header autentikasi, atau header lain yang diminta dari API. `webRequestBlocking` tidak digunakan; extension tidak membatalkan atau mengubah request.

Contoh metadata (ilustrasi, bukan bukti request nyata):

```json
{
  "service_name": "ChatGPT / OpenAI",
  "destination_origin": "https://api.openai.com",
  "method": "POST",
  "tab_id": 123,
  "tab_context": "focused_active_tab",
  "outcome": "completed",
  "status_code": 200,
  "duration_ms": 420
}
```

Tab background tidak dianggap sebagai halaman yang sedang digunakan. `tab_context` membedakan:

| Nilai | Arti |
| --- | --- |
| `focused_active_tab` | Request berasal dari tab aktif pada jendela terfokus saat pengamatan request dimulai. |
| `background_tab` | Browser sedang fokus, tetapi request berasal dari tab lain. |
| `browser_inactive` | Ada tab asal, tetapi browser sedang tidak mendapat fokus. |
| `unattributed` | Browser tidak memberikan ID tab yang dapat dihubungkan. Jangan mengaitkannya dengan tab aktif. |

Field `active_tab` pada kejadian tetap merujuk tab yang terfokus/teramati saat itu, dan dapat bernilai `null`. Gunakan `network.tab_id` serta `network.tab_context` untuk asal request; keduanya tidak selalu sama dengan `active_tab`.

## Izin tambahan dan celah pengamatan

Versi ini menambahkan **`webRequest`** dan host permissions **`http://*/*` serta `https://*/*`**. Browser dapat meminta persetujuan akses situs setelah instalasi/update. Izin host luas diperlukan agar request lintas origin dapat terlihat dari berbagai situs: Chrome memeriksa izin untuk URL tujuan dan origin pembuat request. Listener jaringan sendiri memakai filter URL host katalog dan tipe XHR/Fetch. [Ketentuan API Chrome](https://developer.chrome.com/docs/extensions/reference/api/webRequest).

Pencatatan metadata request hanya berjalan selama sesi aktif dengan pemberitahuan yang disetujui. Pada versi 1.2.0, CSP mengizinkan koneksi ke Google Drive API untuk upload opsional; pengiriman file membutuhkan persetujuan folder dan koneksi Google seperti dijelaskan di [DRIVE-RECORDING.md](DRIVE-RECORDING.md). Tanpa aktivasi Drive, log tetap lokal.

Jika izin tidak tersedia, sesi baru dengan fitur jaringan aktif tidak dapat dimulai. Jika izin dicabut saat sesi berjalan, popup menampilkan keterbatasannya dan log mencatat `ai_network_permission_changed`; request yang masih terbuka ditandai tidak pasti. Penghitungan adalah **request yang teramati**, bukan jaminan jumlah request sebenarnya.

Perubahan izin saat pencatatan terjeda, request yang disembunyikan browser, atau pembatasan akses situs tertentu dapat membatasi pengamatan. Tidak adanya log request tidak membuktikan tidak adanya aktivitas AI.

## Hasil, interupsi, dan batas penyimpanan

- Setiap request memiliki kejadian mulai dan hasil yang berkorelasi. Callback duplikat tidak menambah hitungan request yang sama.
- Redirect menutup hop sebelumnya dan dapat membuka hop baru dengan UUID lokal lain. Hitungan adalah hop request yang teramati ke domain katalog, bukan jumlah prompt.
- Pending request disimpan lokal. Service worker/event page yang idle dapat melanjutkan korelasi setelah bangun.
- Pada restart/reload, heartbeat terputus, izin dicabut, penyimpanan terjeda, atau akhir sesi, request yang belum memiliki hasil menjadi `ai_request_interrupted` dengan hasil `unknown`. Extension tidak mengarang status sukses/gagal atau waktu selesai.
- Maksimal 100 pending request secara default. Bila batas tercapai, pending tertua diberi penanda `pending_limit`. Kejadian mulainya tetap ada; tidak ada penghapusan riwayat diam-diam.
- Log jaringan memakai anggaran storage yang sama dengan log tab. Jika penuh/gagal, pencatatan terjeda dengan peringatan. Ruang cadangan tetap disediakan untuk menjelaskan celah dan mengakhiri sesi.

## Cara membaca JSON/CSV

JSON memiliki `network_policy` serta `ai_request_summary.total_requests` dan daftar `services`. Riwayat detail berada di array `events` dengan `sequence` yang sama dengan aktivitas tab.

CSV menambahkan kolom `ai_service`, `request_id`, `request_origin`, `request_domain`, `request_method`, `request_outcome`, waktu/durasi/status/error, `request_tab_id`, `request_tab_context`, `request_initiator_origin`, `request_from_cache`, dan alasan interupsi.

Untuk melihat layanan tujuan, filter baris **`type = ai_request_started`**, kemudian baca `ai_service` dan `request_origin`. Jangan menjumlah semua baris mulai/selesai sebagai request terpisah; gunakan `request_id` untuk memasangkan hasilnya. Nol request pada sesi tanpa izin/pencatatan jaringan bukan bukti tidak memakai AI.

## Batas teknis

- Hanya XHR/Fetch yang diekspos browser pada browser/profile tempat extension aktif. Tidak merekam WebSocket messages/handshake atau WebTransport pada versi ini.
- Tidak mengamati browser/profile lain, aplikasi native, mode private, atau request internal yang disembunyikan browser/extension lain.
- Request dari kode Python pada **hosted runtime Colab** dibuat di VM runtime. Request tersebut tidak melewati browser sebagai XHR, sehingga extension tidak dapat melihat tujuan HTTP-nya. [Lokasi eksekusi kode Colab](https://research.google.com/colaboratory/faq.html).
- Integrasi AI yang memakai domain/proxy umum di luar katalog dapat terlewat. URL tujuan tidak cukup untuk memastikan model, isi percakapan, tindakan manusia, atau tingkat kecurangan.
- Penyimpanan lokal/file masih dapat dimodifikasi pemilik perangkat. Tidak ada jaminan integritas kriptografis atau pembatasan ekspor dengan kode.

## Konfigurasi dan pengujian

`extension/config.js` memuat `aiRequestLogging: true` dan `maxPendingAiRequests: 100`. Mematikan fitur ini pada konfigurasi membuat sesi berikutnya tidak mencatat request; akses domain yang telah diminta manifest tidak otomatis diubah. Mulai versi 1.3.0 tidak ada kode dosen atau pembatasan ekspor.

`npm test` menguji pencocokan domain, sanitasi, korelasi start/hasil, background/unattributed, redirect, request gagal, persaingan penulisan, idle/restart, pencabutan izin, akhir sesi, serta kuota. API jaringan Chrome/Firefox pada tes ini disimulasikan. **Pencatatan XHR jaringan nyata pada versi 1.1.0 belum diverifikasi langsung di browser.** Uji browser versi terdahulu di `TESTING.md` bukan bukti pengujian fitur jaringan baru ini.

Untuk uji penerimaan pada profile tes, pasang/Reload versi 1.1.0, setujui izin situs yang diminta browser, mulai sesi dummy dari popup baru, lalu gunakan layanan dalam katalog. Setelah selesai, periksa baris `ai_request_started` dan hasilnya pada JSON/CSV, pastikan path/query/body tidak masuk metadata, serta uji request tab background, pencabutan izin, dan berhentinya log sesudah akhir sesi. Gunakan identitas dummy; tidak perlu mengirim prompt atau token rahasia untuk menguji metadata request.
