import { CONFIG } from "./config.js";
import { parseFolderLink, oauthRedirect } from "./lib/drive.js";
import { authorize, runProbe } from "./scope-probe-core.js";

const KEY = "uts:drive-scope-probe:last-report";
const messages = {
  en: {
    title: "Drive scopes: isolated diagnostic", intro: "Test whether an examiner's folder link works without Google Picker. This does not start an exam or send real logs/video.",
    warning: "Use a dummy folder and an account that has never authorized this destination for the app. Existing folder grants can make a repeat test pass without proving first-use access. Do not run during an exam.",
    folder: "Dummy destination folder URL", consent: "I allow this test to create one uniquely named dummy folder and JSON file in this exact destination. Test files stay there for inspection; existing files are untouched.",
    run: "Sign in and test", redirect: "Test installation callback (only if Google reports a redirect mismatch)",
    artifacts: "A successful test leaves a folder/file named catatan-ujianku-scope-test-… in the destination. Remove these manually after inspection. The hidden appDataFolder is only checked for access; no files are written there.",
    download: "Download diagnostic JSON", result: "Actual API results", docs: "Google's minimum scopes guidance", ready: "Ready. No Google API requests yet.",
    oauth: "Waiting for Google sign-in/consent…", testing: "Testing real Google API responses…", done: "Finished. Check conclusion and individual HTTP results below.",
    client_missing: "Missing OAuth Web client ID. Build with .env configured first.", oauth_not_completed: "Sign-in was not completed. Check Google's error and the exact callback below.",
    callback_mismatch: "Google returned an unexpected callback/state. No API test was run.", oauth_denied: "Google access was denied. No API test was run.",
    scope_mismatch: "Google did not return exactly drive.file and drive.appfolder/appdata. A broader or incomplete token was rejected.",
    token_invalid: "Google did not return a valid, sufficiently long-lived token.", folder_invalid: "Enter a valid Google Drive folder link.",
    probe_failed: "The test could not finish. No raw OAuth errors/tokens are included in this report."
  },
  id: {
    title: "Uji terpisah izin Drive", intro: "Uji apakah link folder dosen bisa dipakai tanpa Google Picker. Tidak memulai ujian atau mengirim log/video asli.",
    warning: "Gunakan folder dummy dan akun yang belum pernah memberi aplikasi izin ke folder ini. Izin folder yang sudah ada bisa membuat uji ulang berhasil tanpa membuktikan akses pertama kali. Jangan jalankan saat ujian.",
    folder: "URL folder tujuan dummy", consent: "Saya mengizinkan pembuatan satu folder dan file JSON dummy dengan nama unik di tujuan ini. File uji tetap ada untuk diperiksa; file lama tidak diubah.",
    run: "Login dan uji", redirect: "Callback instalasi uji (hanya jika Google melaporkan redirect mismatch)",
    artifacts: "Jika berhasil, folder/file bernama catatan-ujianku-scope-test-… tertinggal di tujuan. Hapus manual sesudah diperiksa. appDataFolder tersembunyi hanya diperiksa aksesnya; tidak ditulisi file.",
    download: "Unduh JSON diagnostik", result: "Hasil API sebenarnya", docs: "Panduan minimum scope Google", ready: "Siap. Belum ada request ke Google API.",
    oauth: "Menunggu login/persetujuan Google…", testing: "Menguji respons Google API sebenarnya…", done: "Selesai. Periksa conclusion dan hasil HTTP tiap langkah di bawah.",
    client_missing: "OAuth Web client ID belum diisi. Build dengan konfigurasi .env dahulu.", oauth_not_completed: "Login belum selesai. Periksa pesan Google dan callback persis di bawah.",
    callback_mismatch: "Callback/state dari Google tidak sesuai. Uji API tidak dijalankan.", oauth_denied: "Akses Google ditolak. Uji API tidak dijalankan.",
    scope_mismatch: "Google tidak mengembalikan tepat drive.file dan drive.appfolder/appdata. Token yang lebih luas atau tidak lengkap ditolak.",
    token_invalid: "Google tidak mengembalikan token valid dengan masa berlaku cukup.", folder_invalid: "Masukkan link folder Google Drive yang valid.",
    probe_failed: "Uji belum dapat diselesaikan. Error OAuth mentah/token tidak dimasukkan ke laporan."
  }
};
let language = "en", report = null, statusKey = "ready", busy = false;
const $ = id => document.getElementById(id);
const t = key => messages[language][key] || messages[language].probe_failed;
function render() {
  document.documentElement.lang = language;
  document.title = `Catatan Ujianku · ${t("title")}`;
  for (const element of document.querySelectorAll("[data-t]")) element.textContent = t(element.dataset.t);
  $("status").textContent = t(statusKey);
  $("run").disabled = busy;
  $("folder").disabled = busy;
  $("consent").disabled = busy;
  $("download").disabled = !report;
  $("report").textContent = report ? JSON.stringify(report, null, 2) : "";
}
for (const locale of ["en", "id"]) $(locale).addEventListener("click", () => { language = locale; render(); });
const redirectUri = oauthRedirect(chrome, "chrome", CONFIG);
$("redirect").textContent = redirectUri;
report = (await chrome.storage.local.get(KEY))[KEY] || null;
$("probe-form").addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !$("probe-form").reportValidity()) return;
  let folder;
  try { folder = parseFolderLink($("folder").value); }
  catch { statusKey = "folder_invalid"; render(); return; }
  busy = true; report = null; statusKey = "oauth"; render();
  try {
    const token = await authorize({ clientId: CONFIG.drive.chrome.clientId, redirectUri,
      launch: options => chrome.identity.launchWebAuthFlow(options) });
    statusKey = "testing"; render();
    report = await runProbe({ token, folder, onProgress: async value => {
      report = value; render(); await chrome.storage.local.set({ [KEY]: value });
    } });
    statusKey = "done";
  } catch (error) {
    statusKey = Object.hasOwn(messages.en, error.code) ? error.code : "probe_failed";
    report = { format: "catatan-ujianku-drive-scope-probe-v1", finished_at: new Date().toISOString(), error: statusKey, api_test_run: false };
    await chrome.storage.local.set({ [KEY]: report });
  } finally { busy = false; render(); }
});
$("download").addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a"); link.href = url; link.download = "catatan-ujianku-drive-scope-test.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
});
render();
