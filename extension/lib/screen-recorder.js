import { t } from "./i18n.js";
import { requireMonitor } from "./media-store.js";

export class ScreenRecorder {
  constructor(store, config, { note, onChange = () => {}, now = () => Date.now(), uuid = () => crypto.randomUUID(), Recorder = globalThis.MediaRecorder, estimate = () => navigator.storage.estimate() }) {
    Object.assign(this, { store, config, note, onChange, now, uuid, Recorder, estimate });
    this.pending = Promise.resolve();
    this.item = null;
  }
  get active() { return !!this.item; }
  async start(stream, session, filename) {
    if (this.active) { stream.getTracks().forEach(t => t.stop()); throw new Error(t("media.alreadyRecording")); }
    let track;
    try {
      track = requireMonitor(stream);
      if (!this.Recorder) throw new Error(t("media.recorderUnsupported"));
      const usage = await this.estimate().catch(() => ({}));
      if (usage.quota && usage.quota - usage.usage < this.config.videoReserveBytes) throw new Error(t("media.diskInsufficient"));
      const existing = await this.store.all();
      if (existing.reduce((sum, item) => sum + item.bytes, 0) >= this.config.videoBudgetBytes) throw new Error(t("media.videoLimit"));
      const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(type => this.Recorder.isTypeSupported(type));
      if (!mime) throw new Error(t("media.webmUnsupported"));
      const recorder = new this.Recorder(stream, { mimeType: mime, videoBitsPerSecond: this.config.videoBitsPerSecond });
      const at = new Date(this.now()).toISOString();
      const item = { id: this.uuid(), session_id: session.id, name: `${filename}_screen_${at.replace(/[:.]/g, "-")}.webm`, mime: recorder.mimeType || mime, source: "monitor", started_at: at, ended_at: null, last_chunk_at: null, last_alive_at: at, state: "recording", bytes: 0, chunk_count: 0, reason: null, error: null };
      await this.store.put(item);
      this.item = item;
      this.stream = stream;
      this.media = recorder;
      this.error = null;
      this.pending = Promise.resolve();
      this.queued = 0;
      this.stopping = null;
      this.stopped = new Promise(resolve => { this.resolveStop = resolve; });
      await this.note("started", item);
      recorder.ondataavailable = event => {
        if (!event.data?.size) return;
        this.queued++;
        this.pending = this.pending.then(async () => {
          if (this.error) return;
          const capacity = await this.estimate().catch(() => ({}));
          if (capacity.quota && capacity.quota - capacity.usage < event.data.size + this.config.videoReserveBytes) throw new Error(t("media.diskLow"));
          await this.store.append(item.id, event.data, new Date(this.now()).toISOString(), this.config.videoBudgetBytes);
        }).catch(error => {
          this.error ||= error;
          this.onChange(error.message);
          this.stop("storage_error");
        }).finally(() => { this.queued--; });
        if (this.queued > 8) { this.error ||= new Error(t("media.storeSlow")); this.stop("storage_slow"); }
      };
      recorder.onerror = () => { this.error ||= new Error(t("media.recorderFailed")); this.stop("recorder_error"); };
      recorder.onstop = () => { this.finalize().catch(error => { this.onChange(error.message); this.resolveStop?.(); }); };
      track.onended = () => { this.stop("sharing_stopped"); };
      recorder.start(this.config.videoChunkMs);
      this.onChange();
      return item;
    } catch (error) {
      stream.getTracks().forEach(t => t.stop());
      if (this.item) {
        this.error = error;
        await this.finalize();
      }
      throw error;
    }
  }
  stop(reason = "user_stopped") {
    if (!this.item) return Promise.resolve();
    this.stopping ||= reason;
    if (this.media.state !== "inactive") this.media.stop();
    this.stream.getTracks().forEach(track => track.stop());
    return this.stopped;
  }
  async finalize() {
    if (this.finalizing) return this.finalizing;
    this.finalizing = (async () => {
      await this.pending;
      let item;
      try {
        item = await this.store.update(this.item.id, row => {
          row.state = this.error ? "interrupted" : "complete";
          row.ended_at = new Date(this.now()).toISOString();
          row.reason = this.stopping || "recorder_stopped";
          row.error = this.error?.message || null;
        });
        if (!item) throw new Error(t("media.metadataMissing"));
      } catch {
        this.error ||= new Error(t("media.finalizationFailed"));
        const saved = await this.store.get(this.item.id).catch(() => null);
        item = { ...(saved || this.item), state: "interrupted", ended_at: null, reason: "finalization_failed", error: this.error.message };
      }
      try { await this.note(this.error ? "interrupted" : "stopped", item); }
      catch (error) { this.onChange(t("media.logMetadataFailed", error.message)); }
      this.item = null;
      this.resolveStop?.();
      this.onChange(this.error?.message);
    })().finally(() => { this.finalizing = null; });
    return this.finalizing;
  }
}
