import { t, initializeI18n, getLanguage, setLanguage, LANGUAGE_KEY } from "./lib/i18n.js";
import { CONFIG } from "./config.js";
import { HEARTBEAT, Recorder } from "./lib/recorder.js";
import { windowTypesFor } from "./lib/privacy.js";
import { getPlatform } from "./lib/platform.js";
import { AI_NOTICE_VERSION, aiRequestFilter } from "./lib/ai-services.js";
import { DriveClient, DRIVE_SETTINGS, DRIVE_DATA, parseFolderLink } from "./lib/drive.js";
import { PROBE_REPORT_KEY, needsProbeCleanup } from "./lib/drive-scope-probe.js";
import { MediaService } from "./lib/media-service.js";
import { MediaStore } from "./lib/media-store.js";
import { startExam } from "./lib/start-exam.js";
import { COUNTDOWN_KEY, startCountdown } from "./lib/countdown.js";

const platform = getPlatform();
const api = platform.api;
const config = { ...CONFIG, browserFamily: platform.family, browserLabel: platform.label };
const recorder = new Recorder(api, config);
const mediaStore = new MediaStore();
const drive = new DriveClient(api, config, platform.family);
const DRIVE_HEALTH = "uts:drive-status";
let firefoxHost = null;
let firefoxTimer = null;
let creatingHost = null;
let controls = Promise.resolve();
const control = task => {
  const result = controls.then(task);
  controls = result.catch(() => {});
  return result;
};
let googleControls = Promise.resolve();
const driveControl = task => {
  // Waiting for Google consent must not block finishing the exam.
  const result = googleControls.then(task);
  googleControls = result.catch(() => {});
  return result;
};
async function endedSession(id) {
  const session = await recorder.session(id);
  if (session?.status !== "ended") throw new Error(t("common.endFirst"));
  return session;
}
async function notify(message) {
  await api.notifications.create("uts-media-warning", { type: "basic", iconUrl: api.runtime.getURL("icons/logo.png"), title: t("common.notificationTitle"), message: String(message).slice(0, 500) });
}
const download = (url, filename) => api.downloads.download({ url, filename, conflictAction: "uniquify", saveAs: false });
const downloadInfo = async id => (await api.downloads.search({ id }))[0] || null;
async function mediaCall(action, data = {}, create = true) {
  if (platform.family === "firefox") {
    if (!firefoxHost && !create) return { phase: "idle", error: null };
    firefoxHost ||= new MediaService(config, "firefox", {
      note: (action, item) => recorder.screenEvent(item.session_id, action, item),
      session: endedSession, current: () => recorder.current(),
      token: () => drive.token(), disconnect: () => drive.disconnect(),
      settings: async () => (await api.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS],
      driveApi: api, download, downloadInfo, notify,
      keepAlive: () => api.runtime.getBrowserInfo()
    });
    firefoxTimer ||= setInterval(() => firefoxHost.tick().catch(error => firefoxHost.warn(error.message)), 20000);
    return firefoxHost.call(action, data);
  }
  const url = api.runtime.getURL("offscreen.html");
  if (!api.offscreen || !api.runtime.getContexts) {
    if (!create) return { phase: "idle", error: null };
    throw new Error(t("background.unsupported"));
  }
  if (creatingHost) await creatingHost;
  const contexts = await api.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
  if (!contexts.length) {
    if (!create) return { phase: "idle", error: null };
    creatingHost ||= api.offscreen.createDocument({ url: "offscreen.html", reasons: ["DISPLAY_MEDIA", "USER_MEDIA", "BLOBS"], justification: t("background.justification") });
    try { await creatingHost; } finally { creatingHost = null; }
  }
  const response = await api.runtime.sendMessage({ target: "media-host", action, data, language: getLanguage() });
  if (!response?.ok) throw new Error(response?.error || t("background.hostMissing"));
  return response.value;
}
async function driveCheck(message) {
  if (!String(message.link || "").trim()) {
    await api.storage.local.set({ [DRIVE_SETTINGS]: { enabled: false, folder: null }, [DRIVE_HEALTH]: { state: "disabled", message: t("drive.disabled") }, "uts:drive-draft": "" });
    return;
  }
  if (message.consent !== true) throw new Error(t("drive.consent"));
  const folder = parseFolderLink(message.link);
  await api.storage.local.set({ "uts:drive-draft": folder.link, [DRIVE_HEALTH]: { state: "checking", message: t("drive.checking") } });
  try {
    if (platform.family === "firefox" && !await api.permissions.contains({ data_collection: DRIVE_DATA })) throw new Error(t("drive.firefoxConsent"));
    const checked = await drive.connectFolder(folder, { requestConsent: false });
    await api.storage.local.set({ [DRIVE_SETTINGS]: { enabled: true, folder: checked, scope: drive.requestedScope, consent_at: new Date().toISOString() }, [DRIVE_HEALTH]: { state: "ready", message: t(checked.verified_by_upload ? "drive.connectedByUpload" : "drive.connected", checked.name) } });
    await mediaCall("pump", { retry: true });
  } catch (error) {
    await api.storage.local.set({ [DRIVE_HEALTH]: { state: "error", message: error.message } });
    throw error;
  }
}
async function fullStatus() {
  const status = await recorder.status();
  const settings = await api.storage.local.get([DRIVE_SETTINGS, DRIVE_HEALTH, "uts:drive-draft", PROBE_REPORT_KEY]);
  let connected = false;
  try { await drive.token(); connected = true; } catch {}
  const media = await mediaCall("state", {}, false).catch(error => ({ phase: "idle", error: error.message }));
  const videos = await mediaStore.all().catch(() => []);
  const jobs = await mediaStore.all("uploads").catch(() => []);
  return { ...status, media, videos, video_budget_bytes: config.videoBudgetBytes,
    drive: { ...(settings[DRIVE_SETTINGS] || { enabled: false }), connected, health: settings[DRIVE_HEALTH], draft: settings["uts:drive-draft"] || "",
      scopeTest: drive.scopeTest, testReport: drive.scopeTest ? settings[PROBE_REPORT_KEY] : undefined },
    uploads: jobs.map(row => ({ id: row.id, session_id: row.session_id, folder_id: (row.root_folder || row.folder).id,
      destination_folder_id: row.root_folder && row.folder.id !== row.root_folder.id ? row.folder.id : null,
      destination_folder_name: row.root_folder && row.folder.id !== row.root_folder.id ? row.folder.name : null,
      name: row.name, size: row.size, offset: row.offset || 0, status: row.status, error: row.error, file_id: row.file_id }))
  };
}
// Daftarkan semua listener secara sinkron agar MV3 dapat membangunkan worker.
const run = promise => promise.catch(error => {
  console.error(t("common.consolePrefix"), error.message);
  return recorder.alert(t("background.attention", error.message)).catch(() => {});
});

const focusChanged = () => run(recorder.observe("window_focus_changed"));
if (platform.family === "firefox") {
  // Firefox menolak argumen filter milik listener Chrome. Seleksi jendela
  // tetap dilakukan pada windows.getAll() ketika membaca aktivitas.
  api.windows.onFocusChanged.addListener(focusChanged);
} else {
  api.windows.onFocusChanged.addListener(focusChanged, { windowTypes: windowTypesFor(config) });
}
api.tabs.onActivated.addListener(() => run(recorder.observe("tab_activated")));
api.tabs.onUpdated.addListener((_id, change, tab) => {
  // Tab aktif pada jendela lain tetap disaring ulang oleh readActivity().
  if (tab.active && (Object.hasOwn(change, "url") || Object.hasOwn(change, "title"))) {
    run(recorder.observe("tab_updated", {
      tab_id: tab.id, window_id: tab.windowId,
      url_changed: Object.hasOwn(change, "url")
    }));
  }
});
api.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === HEARTBEAT) run(recorder.observe("heartbeat"));
});
api.runtime.onStartup.addListener(() => run(recorder.observe("browser_startup")));
api.runtime.onInstalled.addListener(() => run(recorder.observe("extension_installed_or_updated")));
api.downloads.onChanged.addListener(delta => {
  run(recorder.downloadChanged(delta.id));
  mediaCall("downloadChanged", { id: delta.id }, false).catch(() => {});
});
if (api.webRequest) {
  const filter = aiRequestFilter();
  // Tidak meminta requestBody/requestHeaders/responseHeaders dan tidak
  // menggunakan blocking: hanya metadata request ke domain katalog.
  api.webRequest.onBeforeRequest.addListener(details => run(recorder.aiRequestStarted(details)), filter);
  api.webRequest.onCompleted.addListener(details => run(recorder.aiRequestFinished(details, "completed")), filter);
  api.webRequest.onErrorOccurred.addListener(details => run(recorder.aiRequestFinished(details, "failed")), filter);
  api.webRequest.onBeforeRedirect.addListener(details => run(recorder.aiRequestFinished(details, "redirected")), filter);
}
api.permissions?.onAdded?.addListener(() => run(recorder.networkPermissionChanged()));
api.permissions?.onRemoved?.addListener(() => run(recorder.networkPermissionChanged()));

api.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target && message.target !== "background") return false;
  // Only extension pages send commands; the page countdown sends no messages.
  if (sender.id !== api.runtime.id || !sender.url?.startsWith(api.runtime.getURL(""))) return false;
  const handle = async () => {
    await ready;
    const fromHost = sender.url === api.runtime.getURL("offscreen.html");
    if (message?.type?.startsWith("HOST_") && !fromHost) throw new Error(t("background.hostOnly"));
    switch (message?.type) {
      case "STATUS": return fullStatus();
      case "LANGUAGE_SET":
        await api.storage.local.set({ [LANGUAGE_KEY]: message.language === "id" ? "id" : "en" });
        setLanguage(message.language);
        await mediaCall("language", {}, false).catch(() => {});
        return getLanguage();
      case "START": return control(async () => {
        if (config.aiRequestLogging && message.networkNoticeVersion !== AI_NOTICE_VERSION) throw new Error(t("background.notice"));
        if (drive.scopeTest) {
          const state = await api.storage.local.get([DRIVE_SETTINGS, DRIVE_HEALTH, "uts:drive-draft", PROBE_REPORT_KEY]);
          if (state[DRIVE_SETTINGS]?.enabled || state["uts:drive-draft"]) {
            if (state[DRIVE_HEALTH]?.state === "checking" || needsProbeCleanup(state[PROBE_REPORT_KEY])) throw new Error(t("drive.waitForCleanup"));
            if (state[DRIVE_HEALTH]?.state !== "ready" || !state[DRIVE_SETTINGS]?.enabled || !state[DRIVE_SETTINGS]?.folder) throw new Error(t("drive.checkFirst"));
          }
        }
        return startExam(recorder, mediaCall, message, () => startCountdown(api));
      });
      case "RETRY_STORAGE": return recorder.retryStorage();
      case "DRIVE_CHECK": return driveControl(() => driveCheck(message));
      case "DRIVE_STATUS": return (await api.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS] || { enabled: false };
      case "DRIVE_DISCONNECT": return driveControl(() => drive.revokeAccess());
      case "SCREEN_PREPARE": {
        if (message.consent !== true) throw new Error(t("media.consent"));
        const before = await recorder.current();
        if (!before || before.status !== "recording" || !before.record_screen_requested) throw new Error(t("media.startOnly"));
        await mediaCall("prepare");
        return control(async () => {
          const session = await recorder.current();
          if (before?.status !== "ended" && before?.id && session?.id === before.id && session.status === "recording") return mediaCall("start", { session });
          if (before?.id && before.status !== "ended" && session?.status === "ended") return mediaCall("stop");
          return mediaCall("state");
        });
      }
      case "SCREEN_STOP": return control(() => mediaCall("stop"));
      case "SCREEN_EVENT": return recorder.screenEvent(message.id, message.action, message.item);
      case "SESSION_FOR_UPLOAD": return endedSession(message.id);
      case "RETRY_UPLOAD": {
        await endedSession(message.id);
        const settings = (await api.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS];
        if (!settings?.enabled || !settings.folder) throw new Error(t("drive.checkFirst"));
        return mediaCall("retry", { id: message.id, folder: settings.folder });
      }
      case "VIDEO_EXPORT": return mediaCall("download", { id: message.id });
      case "FINISH": return control(async () => {
        const current = await recorder.current();
        let mediaError = null;
        if (current?.screen_recordings?.some(row => row.state === "recording")) await mediaCall("stop", { id: current.id });
        else await mediaCall("stop", {}, false);
        const id = await recorder.finish();
        const settings = (await api.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS];
        const folder = settings?.enabled && settings.folder ? settings.folder : null;
        // Drive tetap menjadi tujuan meski token/koneksi kedaluwarsa. Antrean
        // menunggu retry; jangan memulai download otomatis sebagai fallback.
        const json = folder ? null : await recorder.download(id, "json");
        const csv = folder ? null : await recorder.download(id, "csv");
        const videos = current?.screen_recordings?.length;
        if (folder || videos) {
          try {
            if (folder) await mediaStore.put({ id, folder, status: "pending" }, "tasks");
            await mediaCall("finish", { id, folder });
          } catch (error) { mediaError = error.message; }
        }
        return { id, json, csv, mediaError, destination: folder ? "drive" : "local" };
      });
      case "EXPORT": return recorder.download(message.id, message.format);
      case "HOST_CURRENT": return recorder.current();
      case "HOST_LANGUAGE": return getLanguage();
      case "HOST_TOKEN": return drive.token();
      case "HOST_FORGET_TOKEN": await drive.disconnect(); return;
      case "HOST_DOWNLOAD": {
        if (!message.url?.startsWith(`blob:${api.runtime.getURL("").slice(0, -1)}/`) || !message.filename?.startsWith("UTS/")) throw new Error(t("background.invalidDownload"));
        return download(message.url, message.filename);
      }
      case "HOST_DOWNLOAD_INFO": return downloadInfo(message.id);
      case "HOST_NOTIFY": return notify(message.message);
      case "HOST_ALIVE": return true;
      default: throw new Error(t("background.unknown"));
    }
  };
  handle().then(value => respond({ ok: true, value })).catch(error => respond({ ok: false, error: error.message }));
  return true;
});

// initialize() masuk antrean SEBELUM event pertama diproses. Idle worker
// bukan restart browser: boot marker berada di storage.session.
const ready = initializeI18n(api).then(async () => {
  await api.storage.session.remove(COUNTDOWN_KEY);
  await recorder.initialize();
}).catch(error => recorder.alert(t("background.recoveryFailed", error.message)));

// Bangunkan transfer yang tertunda tanpa membuat tab pengguna.
ready.then(async () => {
  const settings = (await api.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS];
  if (settings?.enabled && (await mediaStore.all("tasks").catch(() => [])).some(row => row.status !== "complete")) await mediaCall("pump");
}).catch(error => notify(error.message).catch(() => {}));
