import { t, getLanguage, setLanguage, initializeI18n, LANGUAGE_KEY, translateDocument, translateStored } from "./lib/i18n.js";
import { getPlatform } from "./lib/platform.js";
import { CONFIG } from "./config.js";
import { DRIVE_DATA, oauthRedirect } from "./lib/drive.js";
import { AI_NOTICE_VERSION } from "./lib/ai-services.js";
import { COUNTDOWN_KEY } from "./lib/countdown.js";

const { api, family, label, activeStatus } = getPlatform();
const $ = id => document.getElementById(id);
const stateLabel = state => t(({ complete: "ui.complete", in_progress: "ui.downloading", interrupted: "ui.interrupted", recording: "ui.recording" })[state] || "ui.notYet");
$("extension-version").textContent = `v${api.runtime.getManifest().version}`;
translateDocument(document, label);
let latest = null;
let refreshing = false;
let busy = false;
let lastMessage = null;
let archiveSignature = "";
let countingDown = false;
const mb = value => `${((value || 0) / 1024 / 1024).toFixed(1)} MiB`;
const when = iso => iso ? new Date(iso).toLocaleString(getLanguage() === "id" ? "id-ID" : "en-US") : "—";
async function send(type, data = {}) {
  const result = await api.runtime.sendMessage({ target: "background", type, ...data });
  if (!result?.ok) throw new Error(result?.error || t("ui.noResponse"));
  return result.value;
}
function message(text, error = false) { lastMessage = { text, error }; $("message").hidden = false; $("message").textContent = translateStored(text); $("message").dataset.error = String(error); }
async function action(task) {
  if (busy || countingDown) return;
  busy = true;
  renderLanguage();
  $("record-screen").disabled = true;
  $("start-button").disabled = true;
  try { await task(); } catch (error) { message(error.message, true); }
  finally { busy = false; await refresh(); }
}
const identity = () => ({ nama: $("nama").value, nim: $("nim").value, kode_ujian: $("kode-ujian").value });
function saveDraft() { return api.storage.local.set({ "uts:identity-draft": { identity: identity(), consent: $("consent").checked, recordScreen: $("record-screen").checked } }); }
for (const id of ["nama", "nim", "kode-ujian", "consent"]) $(id).addEventListener("input", () => saveDraft().catch(() => {}));

$("drive-form").addEventListener("submit", event => {
  event.preventDefault();
  if (busy) return;
  const link = $("folder-link").value.trim();
  // Firefox memerlukan permintaan ini langsung dalam handler klik.
  const permission = link && family === "firefox" ? api.permissions.request({ data_collection: DRIVE_DATA }) : Promise.resolve(true);
  action(async () => {
    if (!await permission) throw new Error(t("ui.dataDenied"));
    await send("DRIVE_CHECK", { link, consent: true });
    message(link ? t("ui.connected") : t("ui.driveDisabled"));
  });
});
$("disconnect-google").addEventListener("click", () => action(async () => {
  const result = await send("DRIVE_DISCONNECT");
  message(t(result?.revoked ? "ui.disconnected" : "ui.revokeUnconfirmed"), !result?.revoked);
}));
$("copy-redirect").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("oauth-redirect").value);
    message(t("ui.redirectCopied"));
  } catch {
    $("oauth-redirect").focus();
    $("oauth-redirect").select();
    message(t("ui.manualCopy"));
  }
});
$("record-screen").addEventListener("change", () => {
  saveDraft().then(() => message(t($("record-screen").checked ? "ui.screenFlag" : "ui.screenFlagOff"))).catch(error => message(error.message, true));
});
$("resume-screen").addEventListener("click", () => action(() => send("SCREEN_PREPARE", { consent: true })));
function renderLanguage() {
  for (const language of ["en", "id"]) {
    $("language-" + language).setAttribute("aria-pressed", String(getLanguage() === language));
    $("language-" + language).disabled = busy || countingDown;
  }
}
function renderCountdown(value) {
  countingDown = [3, 2, 1].includes(value?.remaining);
  $("countdown").hidden = !countingDown;
  $("countdown-number").textContent = countingDown ? String(value.remaining) : "";
  for (const element of document.querySelectorAll("header, main, footer")) element.inert = countingDown;
  renderLanguage();
}
for (const language of ["en", "id"]) $("language-" + language).addEventListener("click", () => {
  if (getLanguage() === language) return;
  action(async () => {
  await send("LANGUAGE_SET", { language });
  setLanguage(language); translateDocument(document, label); renderLanguage();
  if (lastMessage) message(lastMessage.text, lastMessage.error);
  archiveSignature = ""; $("session-select").dataset.signature = "";
  });
});
$("start-form").addEventListener("submit", event => {
  event.preventDefault();
  action(async () => {
    await saveDraft();
    if ($("record-screen").checked) message(t("ui.starting"));
    await send("START", { identity: identity(), consent: $("consent").checked, networkNoticeVersion: AI_NOTICE_VERSION, recordScreen: $("record-screen").checked });
    message(t("ui.started"));
  });
});
$("finish-button").addEventListener("click", () => action(async () => {
  const result = await send("FINISH");
  const drive = result.destination === "drive";
  message(result.mediaError ? t(drive ? "ui.finishedDriveWarning" : "ui.finishedWarning", translateStored(result.mediaError)) : t(drive ? "ui.finishedDrive" : "ui.finished"), !!result.mediaError);
}));
for (const format of ["json", "csv"]) $("export-" + format).addEventListener("click", () => action(async () => {
  const info = await send("EXPORT", { id: $("session-select").value, format });
  message(info.status === "interrupted" ? info.error : t("ui.downloadStarted", format.toUpperCase()), info.status === "interrupted");
}));
$("retry-upload").addEventListener("click", () => action(async () => { await send("RETRY_UPLOAD", { id: $("session-select").value }); message(t("ui.uploadQueued")); }));
$("retry-storage").addEventListener("click", () => action(() => send("RETRY_STORAGE")));
$("session-select").addEventListener("change", renderArchive);

function renderArchive() {
  if (!latest) return;
  const id = $("session-select").value;
  const session = latest.sessions.find(row => row.id === id);
  $("export-status").textContent = ["json", "csv"].map(format => `${format.toUpperCase()}: ${{ complete: t("ui.complete"), in_progress: t("ui.downloading"), interrupted: t("ui.failedRetry") }[session?.exports[format]?.status] || t("ui.notDownloaded")}`).join(" · ");
  const jobs = latest.uploads.filter(row => row.session_id === id && row.folder_id === latest.drive.folder?.id);
  $("upload-status").textContent = jobs.length ? t("ui.sentCount", jobs.filter(row => row.status === "complete").length, jobs.length) : latest.media.uploading ? t("ui.uploading") : translateStored(latest.media.transfer_error) || t("ui.noUploads");
  const destination = jobs.find(row => row.destination_folder_id);
  $("upload-destination").hidden = !destination;
  $("upload-destination").replaceChildren();
  if (destination) {
    const link = document.createElement("a");
    link.href = `https://drive.google.com/drive/folders/${encodeURIComponent(destination.destination_folder_id)}`;
    link.target = "_blank"; link.rel = "noopener noreferrer"; link.textContent = destination.destination_folder_name;
    $("upload-destination").append(t("ui.participantFolder"), link);
  }
  $("retry-upload").disabled = busy || !latest.drive.enabled || !id;
  $("upload-list").replaceChildren(...jobs.map(row => {
    const li = document.createElement("li");
    if (row.status === "complete") { const a = document.createElement("a"); a.href = `https://drive.google.com/file/d/${encodeURIComponent(row.file_id)}/view`; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = t("ui.sentFile", row.name); li.append(a); }
    else li.textContent = `${row.name}: ${translateStored(row.error) || `${mb(row.offset)} / ${mb(row.size)}`}`;
    return li;
  }));
  const videos = latest.videos.filter(row => row.session_id === id);
  const signature = JSON.stringify([id, getLanguage(), videos]);
  if (archiveSignature !== signature) {
    archiveSignature = signature;
    $("recordings").replaceChildren(...videos.map(row => {
      const div = document.createElement("div"); div.className = "recording";
      const text = document.createElement("p"); text.className = "small"; text.textContent = t("ui.videoSummary", row.name, mb(row.bytes), stateLabel(row.state), row.error ? ` · ${translateStored(row.error)}` : "", stateLabel(row.download?.status));
      const button = document.createElement("button"); button.className = "secondary"; button.textContent = t("ui.downloadVideo"); button.disabled = row.state === "recording" || !row.bytes;
      button.addEventListener("click", () => action(async () => { await send("VIDEO_EXPORT", { id: row.id }); message(t("ui.videoDownloadStarted")); }));
      div.append(text, button); return div;
    }));
  }
}
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    latest = await send("STATUS");
    const current = latest.sessions.find(row => row.id === latest.current_session_id);
    const active = current && current.status !== "ended";
    $("status").textContent = !current ? t("ui.notStarted") : active && (latest.error || current.status === "paused_storage") ? t("ui.paused") : active ? t("ui.active") : t("ui.ended");
    $("event-count").textContent = current ? t("ui.events", current.event_count) : "";
    $("identity-summary").textContent = current ? `${current.identity.nama} · ${current.identity.nim} · ${current.identity.kode_ujian}` : t("ui.allSettings");
    $("activity-summary").textContent = !active ? "" : current.activity.status === activeStatus ? current.activity.active_tab?.url || t("ui.browserActive", label) : t("ui.browserInactive", label);
    $("heartbeat").textContent = when(current?.last_heartbeat_at);
    $("network-count").textContent = String(current?.ai_request_count || 0);
    $("network-services").textContent = (current?.ai_services || []).map(row => `${row.service_name}: ${row.requests}`).join(" · ");
    $("network-warning").hidden = !(active && (!current.network_enabled || !current.network_permission_available));
    $("network-warning").textContent = t("ui.networkWarning");
    $("storage").textContent = `${mb(latest.storage_bytes)} / ${mb(latest.storage_budget_bytes)}`;
    $("video-storage").textContent = `${mb(latest.videos.reduce((sum, row) => sum + row.bytes, 0))} / ${mb(latest.video_budget_bytes)}`;
    $("screen-status").hidden = latest.media.phase === "idle" && !current;
    $("screen-status").textContent = { idle: t("ui.screenIdle"), selecting: t("ui.screenSelecting"), ready: t("ui.screenReady"), starting: t("ui.screenStarting"), recording: t("ui.screenRecording") }[latest.media.phase] || t("ui.screenIdle");
    if (active) $("record-screen").checked = !!current.record_screen_requested;
    const preparing = ["selecting", "ready", "starting"].includes(latest.media.phase);
    $("record-screen").disabled = busy || active || preparing;
    $("start-button").disabled = busy || preparing;
    $("resume-screen").hidden = !active || !current.record_screen_requested || latest.media.phase !== "idle";
    $("resume-screen").disabled = busy;
    $("screen-error").hidden = !latest.media.error;
    $("screen-error").textContent = translateStored(latest.media.error);
    $("drive-status").textContent = translateStored(latest.drive.health?.message) || (latest.drive.enabled ? t("ui.folderName", latest.drive.folder.name) : t("drive.disabled"));
    if (latest.drive.enabled && !latest.drive.connected) $("drive-status").textContent += ` ${t("ui.reconnectHelp")}`;
    $("check-drive").disabled = busy;
    renderLanguage();
    $("start-form").hidden = !!active; $("finish-panel").hidden = !active;
    const driveEnabled = !!(latest.drive.enabled && latest.drive.folder);
    $("finish-button").textContent = t(driveEnabled ? "ui.finishDrive" : "ui.finish");
    $("finish-help").textContent = t(driveEnabled ? "ui.finishDriveHelp" : "ui.finishHelp");
    $("finish-button").disabled = busy;
    $("retry-storage").hidden = !(latest.error || current?.status === "paused_storage");
    $("warning").hidden = !(latest.error || latest.storage_warning || current?.status === "paused_storage");
    $("warning").textContent = translateStored(latest.error) || t("ui.storageWarning");
    const ended = latest.sessions.filter(row => row.status === "ended");
    const previous = $("session-select").value;
    if ($("session-select").dataset.signature !== ended.map(row => row.id).join()) {
      $("session-select").replaceChildren(...ended.map(row => { const option = document.createElement("option"); option.value = row.id; option.textContent = `${row.identity.nim} · ${row.identity.kode_ujian} · ${when(row.started_at)}`; return option; }));
      if (ended.some(row => row.id === previous)) $("session-select").value = previous;
      $("session-select").dataset.signature = ended.map(row => row.id).join();
    }
    $("archive-panel").hidden = !ended.length;
    renderArchive();
  } catch (error) { message(error.message, true); }
  finally { refreshing = false; }
}
(async () => {
  await initializeI18n(api); translateDocument(document, label); renderLanguage();
  renderCountdown((await api.storage.session.get(COUNTDOWN_KEY))[COUNTDOWN_KEY]);
  const saved = await api.storage.local.get(["uts:drive", "uts:drive-draft", "uts:identity-draft"]);
  $("folder-link").value = saved["uts:drive-draft"] || saved["uts:drive"]?.folder?.link || "";
  const draft = saved["uts:identity-draft"];
  if (draft) { $("nama").value = draft.identity?.nama || ""; $("nim").value = draft.identity?.nim || ""; $("kode-ujian").value = draft.identity?.kode_ujian || ""; $("consent").checked = !!draft.consent; $("record-screen").checked = !!draft.recordScreen; }
  $("oauth-redirect").value = oauthRedirect(api, family, CONFIG);
  await refresh();
})().catch(error => message(error.message, true));
api.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes[COUNTDOWN_KEY]) renderCountdown(changes[COUNTDOWN_KEY].newValue);
  if (area === "local" && changes[LANGUAGE_KEY]) {
    setLanguage(changes[LANGUAGE_KEY].newValue); translateDocument(document, label); renderLanguage();
    if (lastMessage) message(lastMessage.text, lastMessage.error);
    archiveSignature = ""; $("session-select").dataset.signature = "";
  }
  if (area === "local" || area === "session") refresh();
});
setInterval(refresh, 2000);
