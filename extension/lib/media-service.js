import { t } from "./i18n.js";
import { MediaStore, requireMonitor } from "./media-store.js";
import { ScreenRecorder } from "./screen-recorder.js";
import { UploadManager } from "./upload-manager.js";
import { DriveClient } from "./drive.js";

// Pemilik stream adalah background/offscreen, bukan popup yang berumur pendek.
export async function selectScreen(family, devices = navigator.mediaDevices) {
  if (family === "firefox") {
    if (!devices?.getSupportedConstraints?.().mediaSource) throw new Error(t("media.firefoxUnsupported"));
    // Jangan fallback ke video:true: dapat meminta kamera, bukan layar.
    return devices.getUserMedia({ video: { mediaSource: "screen", frameRate: { ideal: 5, max: 10 } }, audio: false });
  }
  if (!devices?.getDisplayMedia) throw new Error(t("media.unsupported"));
  return devices.getDisplayMedia({ video: { displaySurface: "monitor", frameRate: { ideal: 5, max: 10 } }, audio: false, surfaceSwitching: "exclude", selfBrowserSurface: "exclude" });
}

export class MediaService {
  constructor(config, family, transport, { store = new MediaStore(), select = () => selectScreen(family), screenOptions = {} } = {}) {
    Object.assign(this, { config, family, transport, store, select });
    this.phase = "idle"; this.error = null; this.transferError = null; this.selection = 0;
    this.downloadUrls = new Map(); this.attempted = new Set();
    this.screen = new ScreenRecorder(store, config, {
      note: (action, item) => transport.note(action, item),
      onChange: error => { if (error) this.warn(error); if (!this.screen.active && this.phase === "recording") this.phase = "idle"; },
      ...screenOptions
    });
    const drive = new DriveClient(transport.driveApi || {}, config, family);
    drive.token = async () => {
      const settings = await transport.settings();
      if (!settings?.enabled || settings.folder?.id !== this.uploadFolder) throw new Error(t("media.destinationChanged"));
      return transport.token();
    };
    drive.disconnect = () => transport.disconnect();
    this.uploader = new UploadManager(store, drive, { session: id => transport.session(id) });
  }
  initialize() {
    this.initialized ||= this.recover().catch(error => { this.initialized = null; throw error; });
    return this.initialized;
  }
  async recover() {
    for (const row of (await this.store.all()).filter(row => row.state === "recording")) {
      const item = await this.store.update(row.id, value => {
        value.state = "interrupted"; value.ended_at = null; value.reason = "media_host_restarted";
        value.error = t("media.interrupted");
      });
      await this.transport.note("interrupted", item);
    }
    for (const row of await this.store.all()) if (row.download?.id && row.download.status === "in_progress") await this.downloadChanged(row.download.id);
  }
  state() { return { phase: this.phase, error: this.error, transfer_error: this.transferError, session_id: this.screen.item?.session_id || null, uploading: !!this.pumping }; }
  warn(error, kind = "media") {
    if (kind === "transfer") this.transferError = String(error);
    else this.error = String(error);
    this.transport.notify?.(String(error)).catch(() => {});
  }
  async prepare() {
    await this.initialize();
    if (["ready", "recording"].includes(this.phase)) return this.state();
    if (this.phase === "selecting") throw new Error(t("media.pickerOpen"));
    const generation = ++this.selection;
    this.phase = "selecting"; this.error = null;
    let stream;
    try {
      stream = await this.select();
      if (generation !== this.selection) { stream.getTracks().forEach(track => track.stop()); return this.state(); }
      const track = requireMonitor(stream);
      this.stream = stream; this.phase = "ready";
      track.onended = () => { this.stream = null; this.phase = "idle"; };
      return this.state();
    } catch (error) {
      stream?.getTracks().forEach(track => track.stop());
      if (generation === this.selection) {
        this.phase = "idle"; this.warn(error.name === "NotAllowedError" ? t("media.permissionDenied") : error.message);
      }
      throw new Error(this.error || t("media.cancelled"));
    }
  }
  async start(session) {
    if (this.phase !== "ready" || !this.stream || this.stream.getVideoTracks()[0]?.readyState === "ended") throw new Error(t("media.selectFirst"));
    const stream = this.stream; this.stream = null;
    const safe = value => String(value).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    const name = `${safe(session.identity.nim)}_${safe(session.identity.kode_ujian)}_${session.started_at.replace(/[:.]/g, "-")}_${session.id}`;
    this.phase = "starting";
    try { await this.screen.start(stream, session, name); this.phase = "recording"; }
    catch (error) { this.phase = "idle"; this.warn(error.message); throw error; }
    return this.state();
  }
  async stop(sessionId = null) {
    ++this.selection;
    if (this.screen.active && (!sessionId || this.screen.item.session_id === sessionId)) await this.screen.stop("user_or_session_ended");
    this.stream?.getTracks().forEach(track => track.stop()); this.stream = null;
    this.phase = "idle";
    return this.state();
  }
  async downloadVideo(id, automatic = false) {
    const row = await this.store.get(id);
    if (!row || row.state === "recording" || !row.bytes) throw new Error(t("media.videoNotReady"));
    const session = await this.transport.session(row.session_id);
    if (session.status !== "ended") throw new Error(t("media.endBeforeVideo"));
    if (automatic && row.download) return row.download;
    const url = URL.createObjectURL(await this.store.blob(id));
    try {
      const downloadId = await this.transport.download(url, `UTS/${row.name}`);
      this.downloadUrls.set(downloadId, url);
      await this.store.update(id, item => { item.download = { id: downloadId, status: "in_progress", error: null }; });
      await this.downloadChanged(downloadId);
    } catch {
      URL.revokeObjectURL(url);
      await this.store.update(id, item => { item.download = { status: "interrupted", error: t("media.downloadPreserved") }; });
      throw new Error(t("media.downloadRetry"));
    }
    return (await this.store.get(id)).download;
  }
  async downloadChanged(downloadId) {
    const row = (await this.store.all()).find(item => item.download?.id === downloadId);
    if (!row) return;
    const result = await this.transport.downloadInfo(downloadId);
    await this.store.update(row.id, item => { item.download = { id: downloadId, status: result?.state || "interrupted", error: result?.error || (result ? null : t("media.downloadMissing")) }; });
    if (result?.state !== "in_progress") {
      const url = this.downloadUrls.get(downloadId); if (url) URL.revokeObjectURL(url);
      this.downloadUrls.delete(downloadId);
    }
  }
  async finishSession(id, folder) {
    if (!folder) for (const item of (await this.store.all()).filter(row => row.session_id === id && row.bytes && row.state !== "recording")) {
      await this.downloadVideo(item.id, true).catch(error => this.warn(error.message, "transfer"));
    }
    if (folder) {
      await this.store.put({ id, folder, status: "pending" }, "tasks");
      this.attempted.delete(id);
      this.pump();
    }
  }
  pump(retry = false) {
    if (retry) this.attempted.clear();
    if (this.pumping) return this.pumping;
    this.transferError = null;
    this.pumping = (async () => {
      const settings = await this.transport.settings();
      if (!settings?.enabled || !settings.folder) return;
      for (const task of (await this.store.all("tasks")).filter(row => row.status !== "complete" && row.folder.id === settings.folder.id)) {
        if (this.attempted.has(task.id)) continue;
        this.attempted.add(task.id);
        this.uploadFolder = task.folder.id;
        try { await this.uploader.send(task.id, task.folder); }
        catch (error) { this.warn(error.message, "transfer"); }
        finally { this.uploadFolder = null; }
      }
    })().catch(error => this.warn(error.message, "transfer")).finally(() => { this.pumping = null; });
    return this.pumping;
  }
  async retryUpload(id, folder) {
    await this.transport.session(id);
    await this.store.put({ id, folder, status: "pending" }, "tasks");
    this.attempted.delete(id); this.pump();
    return { queued: true };
  }
  async tick() {
    if (this.screen.active) {
      const item = this.screen.item;
      const session = await this.transport.current();
      if (session?.id !== item.session_id || session.status === "ended") await this.stop();
      else await this.store.update(item.id, row => { row.last_alive_at = new Date().toISOString(); });
    }
    if (this.screen.active || this.phase === "ready" || this.pumping || this.downloadUrls.size) await this.transport.keepAlive?.();
  }
  async call(action, data = {}) {
    await this.initialize();
    switch (action) {
      case "language": return this.state();
      case "state": return this.state();
      case "prepare": return this.prepare();
      case "start": return this.start(data.session);
      case "stop": return this.stop(data.id);
      case "finish": return this.finishSession(data.id, data.folder);
      case "download": return this.downloadVideo(data.id);
      case "downloadChanged": return this.downloadChanged(data.id);
      case "retry": return this.retryUpload(data.id, data.folder);
      case "pump": this.pump(data.retry); return { queued: true };
      default: throw new Error(t("media.unknown"));
    }
  }
}
