import { t, getLanguage, setLanguage, initializeI18n, LANGUAGE_KEY, translateDocument, translateStored } from "./lib/i18n.js";
import { getPlatform } from "./lib/platform.js";
import { DRIVE_DATA, parseFolderLink } from "./lib/drive.js";
import { AI_NOTICE_VERSION } from "./lib/ai-services.js";
import { COUNTDOWN_KEY } from "./lib/countdown.js";
import { needsProbeCleanup } from "./lib/drive-scope-probe.js";

const { api, family, label, activeStatus } = getPlatform();
const $ = id => document.getElementById(id);
$("extension-version").textContent = `v${api.runtime.getManifest().version}`;
translateDocument(document, label);
let latest = null;
let refreshing = false;
let busy = false;
let lastMessage = null;
let transferSession = null;
let countingDown = false;
let driveCheckError = null;
let driveStartBlocked = false;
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
  $("check-drive").disabled = true;
  $("disconnect-google").disabled = true;
  try { await task(); } catch (error) { message(error.message, true); }
  finally { busy = false; await refresh(); }
}
const identity = () => ({ nama: $("nama").value, nim: $("nim").value, kode_ujian: $("kode-ujian").value });
function saveDraft() { return api.storage.local.set({ "uts:identity-draft": { identity: identity(), consent: $("consent").checked, recordScreen: $("record-screen").checked } }); }
for (const id of ["nama", "nim", "kode-ujian", "consent"]) $(id).addEventListener("input", () => saveDraft().catch(() => {}));

$("drive-form").addEventListener("submit", event => {
  event.preventDefault();
  if (busy || countingDown) return;
  if ($("check-drive").dataset.action === "disconnect") {
    action(disconnectGoogle);
    return;
  }
  const link = $("folder-link").value.trim();
  // Firefox memerlukan permintaan ini langsung dalam handler klik.
  const permission = link && family === "firefox" ? api.permissions.request({ data_collection: DRIVE_DATA }) : Promise.resolve(true);
  action(async () => {
    driveCheckError = null;
    try {
      if (!await permission) throw new Error(t("ui.dataDenied"));
      await send("DRIVE_CHECK", { link, consent: true });
    } catch (error) { driveCheckError = error.message; }
  });
});
$("folder-link").addEventListener("input", () => { driveCheckError = null; renderDriveStatus(); });
async function disconnectGoogle() {
  driveCheckError = null;
  const result = await send("DRIVE_DISCONNECT");
  message(t(result?.revoked ? "ui.disconnected" : "ui.revokeUnconfirmed"), !result?.revoked);
}
$("disconnect-google").addEventListener("click", () => action(disconnectGoogle));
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
  renderLanguage();
  if (countingDown) window.close();
}
for (const language of ["en", "id"]) $("language-" + language).addEventListener("click", () => {
  if (getLanguage() === language) return;
  action(async () => {
  await send("LANGUAGE_SET", { language });
  setLanguage(language); translateDocument(document, label); renderLanguage();
  if (lastMessage) message(lastMessage.text, lastMessage.error);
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
$("retry-upload").addEventListener("click", () => action(async () => { await send("RETRY_UPLOAD", { id: transferSession.id }); message(t("ui.uploadQueued")); }));
$("retry-download").addEventListener("click", () => action(async () => {
  const session = transferSession;
  for (const format of ["json", "csv"]) if (session.exports[format]?.status === "interrupted") {
    const info = await send("EXPORT", { id: session.id, format });
    if (info.status === "interrupted") throw new Error(info.error);
  }
  for (const video of latest.videos.filter(row => row.session_id === session.id && row.download?.status === "interrupted")) await send("VIDEO_EXPORT", { id: video.id });
  message(t("ui.downloadRetryStarted"));
}));
$("retry-storage").addEventListener("click", () => action(() => send("RETRY_STORAGE")));
$("download-drive-details").addEventListener("click", () => action(async () => {
  const report = latest?.drive.connectionReport;
  if (!report) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2) + "\n"], { type: "application/json" }));
  try { await api.downloads.download({ url, filename: "catatan-ujianku-drive-connection-details.json", saveAs: true }); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 10000); }
}));

function renderTransfers() {
  if (!latest) return;
  // status.sessions is newest first. Keep the UI focused on one finished session.
  transferSession = latest.sessions.find(row => row.status === "ended") || null;
  const id = transferSession?.id;
  const videos = latest.videos.filter(row => row.session_id === id && row.bytes);
  const drive = !!(latest.drive.enabled && latest.drive.folder);
  const jobs = latest.uploads.filter(row => row.session_id === id && row.folder_id === latest.drive.folder?.id);
  const total = Math.max(2 + videos.length, jobs.length);
  const sent = jobs.filter(row => row.status === "complete").length;
  const failedUpload = jobs.some(row => row.status === "error") || (!jobs.length && !!latest.media.transfer_error);
  const failedDownload = ["json", "csv"].some(format => transferSession?.exports[format]?.status === "interrupted") || videos.some(row => row.download?.status === "interrupted");
  $("upload-status").hidden = !id || !drive;
  $("upload-status").textContent = id && drive ? t("ui.sentCount", sent, total) : "";
  $("retry-upload").hidden = !id || !drive;
  const sendLabel = failedUpload ? "ui.retry" : "ui.send";
  $("retry-upload").dataset.i18n = sendLabel;
  $("retry-upload").textContent = t(sendLabel);
  $("retry-upload").disabled = busy || latest.media.uploading || sent >= total;
  $("retry-download").hidden = !id || !failedDownload;
  $("retry-download").disabled = busy;
  $("transfer-panel").hidden = !id || (!drive && !failedDownload);
}
function renderDriveStatus() {
  if (!latest) return;
  const drive = latest.drive;
  const help = "ui.driveHelp";
  $("drive-help").dataset.i18n = help;
  $("drive-help").textContent = t(help);
  $("download-drive-details").hidden = !drive.connectionReport || (drive.health?.state === "ready" && !needsProbeCleanup(drive.connectionReport));
  $("download-drive-details").disabled = busy;
  const link = $("folder-link").value.trim();
  let matches = false, relevantHealth = !drive.draft;
  try {
    const requested = parseFolderLink(link).id;
    matches = requested === drive.folder?.id;
    if (drive.draft) relevantHealth = requested === parseFolderLink(drive.draft).id;
  } catch {}
  const cleanupPending = needsProbeCleanup(drive.connectionReport);
  const connected = !!(matches && relevantHealth && drive.enabled && drive.connected && drive.health?.state === "ready" && !driveCheckError && !cleanupPending);
  driveStartBlocked = !!((link || drive.enabled || drive.draft) && !connected);
  $("start-button").disabled = busy || driveStartBlocked || ["selecting", "ready", "starting"].includes(latest.media.phase);
  $("start-button").title = driveStartBlocked ? t("drive.waitForCleanup") : "";
  let detail;
  if (!link) detail = t("drive.disabled");
  else if (driveCheckError) detail = translateStored(driveCheckError);
  else if (relevantHealth && drive.health?.state === "checking") detail = translateStored(drive.health.message);
  else if (cleanupPending) detail = t("drive.cleanupPending");
  else if (relevantHealth && drive.health?.state === "error") detail = translateStored(drive.health.message);
  else if (!matches || !relevantHealth) detail = t("ui.driveCheckNeeded");
  else if (!drive.connected) detail = t("drive.reconnect");
  else detail = translateStored(drive.health?.message) || t("ui.driveNotConnected");
  $("drive-indicator").dataset.connected = String(connected);
  const statusLabel = connected ? "ui.driveConnectedLabel" : "ui.driveNotConnectedLabel";
  $("drive-indicator").setAttribute("data-i18n-aria-label", statusLabel);
  $("drive-indicator").setAttribute("aria-label", t(statusLabel));
  $("drive-status").textContent = detail;
  const buttonLabel = connected ? "ui.disconnectShort" : "ui.checkConnection";
  $("check-drive").dataset.action = connected ? "disconnect" : "connect";
  $("check-drive").dataset.i18n = buttonLabel;
  $("check-drive").textContent = t(buttonLabel);
  $("disconnect-google").hidden = connected || (!drive.enabled && !drive.connected);
}
function renderRecordingTimer() {
  const video = latest?.media.phase === "recording" && latest.videos.find(row => row.state === "recording" && row.session_id === latest.media.session_id);
  const started = Date.parse(video?.started_at);
  const visible = !!video && Number.isFinite(started);
  $("recording-timer").hidden = !visible;
  if (!visible) return;
  // Use the saved video start, so reopening the popup never resets the clock.
  const seconds = Math.max(0, Math.floor((Date.now() - started) / 1000));
  $("recording-elapsed").textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  $("recording-elapsed").setAttribute("datetime", `PT${seconds}S`);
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
    renderRecordingTimer();
    if (active) $("record-screen").checked = !!current.record_screen_requested;
    const preparing = ["selecting", "ready", "starting"].includes(latest.media.phase);
    $("record-screen").disabled = busy || active || preparing;
    $("start-button").disabled = busy || preparing || driveStartBlocked;
    $("resume-screen").hidden = !active || !current.record_screen_requested || latest.media.phase !== "idle";
    $("resume-screen").disabled = busy;
    $("screen-error").hidden = !latest.media.error;
    $("screen-error").textContent = translateStored(latest.media.error);
    renderDriveStatus();
    $("check-drive").disabled = busy;
    $("disconnect-google").disabled = busy;
    renderLanguage();
    $("start-form").hidden = !!active; $("finish-panel").hidden = !active;
    const driveEnabled = !!(latest.drive.enabled && latest.drive.folder);
    $("finish-button").textContent = t(driveEnabled ? "ui.finishDrive" : "ui.finish");
    $("finish-help").textContent = t(driveEnabled ? "ui.finishDriveHelp" : "ui.finishHelp");
    $("finish-button").disabled = busy;
    $("retry-storage").hidden = !(latest.error || current?.status === "paused_storage");
    $("warning").hidden = !(latest.error || latest.storage_warning || current?.status === "paused_storage");
    $("warning").textContent = translateStored(latest.error) || t("ui.storageWarning");
    renderTransfers();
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
  await refresh();
})().catch(error => message(error.message, true));
api.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes[COUNTDOWN_KEY]) renderCountdown(changes[COUNTDOWN_KEY].newValue);
  if (area === "local" && changes[LANGUAGE_KEY]) {
    setLanguage(changes[LANGUAGE_KEY].newValue); translateDocument(document, label); renderLanguage();
    if (lastMessage) message(lastMessage.text, lastMessage.error);
  }
  if (area === "local" || area === "session") refresh();
});
setInterval(refresh, 2000);
setInterval(renderRecordingTimer, 1000);
