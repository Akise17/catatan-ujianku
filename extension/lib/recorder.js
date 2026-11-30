import { t, getLanguage } from "./i18n.js";
import { activityStatuses, readActivity } from "./privacy.js";
import { makeExport } from "./export.js";
import { AI_CATALOG_VERSION, AI_NOTICE_VERSION, NETWORK_ORIGINS, aiRequestMetadata } from "./ai-services.js";

export const INDEX_KEY = "uts:index";
export const SESSION_PREFIX = "uts:session:";
export const HEARTBEAT = "uts:heartbeat";
const BOOT_KEY = "uts:boot";
const HEALTH_KEY = "uts:health";
const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length;
const entryBytes = (key, value) => value == null ? 0 : new TextEncoder().encode(key).length + bytes(value);
const safeDownloadError = error => String(error?.message || error || t("recorder.downloadFailed"))
  .replace(/(?:data|blob|https?|moz-extension|chrome-extension):\S+/giu, t("recorder.urlHidden")).slice(0, 300);

export class Recorder {
  constructor(chrome, config, { now = () => Date.now(), uuid = () => crypto.randomUUID() } = {}) {
    this.chrome = chrome;
    this.config = config;
    this.states = activityStatuses(config);
    this.now = now;
    this.uuid = uuid;
    this.tail = Promise.resolve();
    this.fault = null;
    this.downloadUrls = new Map();
  }

  // Semua read-modify-write, termasuk pesan popup dan callback download,
  // berjalan berurutan di satu service worker. Popup tidak menulis log.
  serial(task) {
    const result = this.tail.then(task);
    this.tail = result.catch(() => {});
    return result;
  }

  async index() {
    return (await this.chrome.storage.local.get(INDEX_KEY))[INDEX_KEY] || { session_ids: [], current_session_id: null };
  }

  async session(id) {
    if (!id) return null;
    return (await this.chrome.storage.local.get(SESSION_PREFIX + id))[SESSION_PREFIX + id] || null;
  }

  async current() {
    return this.session((await this.index()).current_session_id);
  }

  async storageBytes() {
    const area = this.chrome.storage.local;
    if (typeof area.getBytesInUse === "function") return area.getBytesInUse(null);
    // Firefox belum menyediakan getBytesInUse pada semua versi. Hitung
    // estimasi JSON untuk anggaran aplikasi; jangan menganggap kuota nol.
    const data = await area.get(null);
    return Object.entries(data).reduce((total, [key, value]) => total + entryBytes(key, value), 0);
  }

  async networkPermissionAvailable() {
    if (!this.chrome.webRequest?.onBeforeRequest || !this.chrome.permissions?.contains) return false;
    return this.chrome.permissions.contains({ permissions: ["webRequest"], origins: NETWORK_ORIGINS }).catch(() => false);
  }

  closeAiRequests(session, reason, at) {
    for (const request of Object.values(session.ai_pending || {})) {
      this.event(session, "ai_request_interrupted", at, {
        network: { ...request, outcome: "unknown", finished_at: null, duration_ms: null, status_code: null, interruption_reason: reason },
        certainty: "unknown"
      });
    }
    session.ai_pending = {};
  }

  async updateNetworkPermission(session, at, source) {
    if (!session.network_policy?.enabled) return false;
    const available = await this.networkPermissionAvailable();
    if (session.network_permission_available === available) return false;
    session.network_permission_available = available;
    if (!available) this.closeAiRequests(session, "permission_removed", at);
    this.event(session, "ai_network_permission_changed", at, { details: { available, source, visibility: available ? "known_domains_only" : "unavailable" } });
    return true;
  }

  networkPermissionChanged() {
    return this.serial(async () => {
      const session = await this.current();
      if (!session || session.status !== "recording" || this.fault) return;
      if (await this.updateNetworkPermission(session, this.now(), "permissions_changed")) await this.commit(session);
    });
  }

  aiRequestStarted(raw) {
    const metadata = aiRequestMetadata(raw);
    if (!metadata) return Promise.resolve();
    return this.serial(async () => {
      const session = await this.current();
      if (!session?.network_policy?.enabled || session.status !== "recording" || this.fault) return;
      if (Date.parse(metadata.occurred_at) < Date.parse(session.started_at)) return;
      const at = this.now();
      const permissionChanged = await this.updateNetworkPermission(session, at, "request_started");
      if (!session.network_permission_available) {
        if (permissionChanged) await this.commit(session);
        return;
      }
      const observation = await readActivity(this.chrome, this.config);
      const recovered = this.recover(session, at);
      const changed = this.applyObservation(session, observation, at, "ai_request");
      session.ai_pending ||= {};
      const key = `r:${metadata.browser_request_id}`;
      if (session.ai_pending[key]) {
        if (permissionChanged || recovered || changed) await this.commit(session);
        return;
      }
      const pending = Object.entries(session.ai_pending);
      if (pending.length >= (this.config.maxPendingAiRequests || 100)) {
        const [oldKey, old] = pending[0];
        this.event(session, "ai_request_interrupted", at, { network: { ...old, outcome: "unknown", finished_at: null, duration_ms: null, status_code: null, interruption_reason: "pending_limit" }, certainty: "unknown" });
        delete session.ai_pending[oldKey];
      }
      const request = {
        ...metadata,
        request_id: this.uuid(),
        started_at: metadata.occurred_at,
        tab_context: metadata.tab_id === null ? "unattributed"
          : observation.status === this.states.inactive ? "browser_inactive"
          : observation.active_tab?.tab_id === metadata.tab_id ? "focused_active_tab" : "background_tab",
        browser_focused_at_start: observation.status === this.states.active,
        outcome: "started", finished_at: null, duration_ms: null
      };
      session.ai_pending[key] = request;
      session.ai_request_count = (session.ai_request_count || 0) + 1;
      session.ai_services ||= {};
      const summary = session.ai_services[request.service_id] ||= { service_id: request.service_id, service_name: request.service_name, requests: 0 };
      summary.requests++;
      this.event(session, "ai_request_started", at, { network: request });
      await this.commit(session);
    });
  }

  aiRequestFinished(raw, outcome) {
    const metadata = aiRequestMetadata(raw);
    if (!metadata || !["completed", "failed", "redirected"].includes(outcome)) return Promise.resolve();
    return this.serial(async () => {
      const session = await this.current();
      if (!session?.network_policy?.enabled || session.status !== "recording" || this.fault) return;
      const at = this.now();
      const permissionChanged = await this.updateNetworkPermission(session, at, "request_finished");
      if (!session.network_permission_available) {
        if (permissionChanged) await this.commit(session);
        return;
      }
      const recovered = this.recover(session, at);
      const key = `r:${metadata.browser_request_id}`;
      const pending = session.ai_pending?.[key];
      if (!pending) {
        if (permissionChanged || recovered) await this.commit(session);
        return;
      }
      const elapsed = Date.parse(metadata.occurred_at) - Date.parse(pending.started_at);
      this.event(session, `ai_request_${outcome}`, at, {
        network: {
          ...pending, outcome, finished_at: metadata.occurred_at,
          duration_ms: elapsed >= 0 ? elapsed : null,
          status_code: metadata.status_code, error: metadata.error, from_cache: metadata.from_cache,
          redirect_origin: outcome === "redirected" ? metadata.redirect_origin : null
        },
        ...(elapsed < 0 ? { certainty: "unknown" } : {})
      });
      delete session.ai_pending[key];
      await this.commit(session);
    });
  }

  event(session, type, at, extra = {}) {
    session.events.push({
      sequence: session.events.length + 1,
      event_id: this.uuid(),
      at: new Date(at).toISOString(),
      type,
      status: session.activity.status,
      active_tab: session.activity.active_tab,
      ...extra
    });
    session.last_observed_at = new Date(at).toISOString();
  }

  async alert(message) {
    this.fault = message;
    // session storage tidak memakai kuota local, sehingga peringatan tetap
    // dapat muncul jika kuota local benar-benar habis.
    await this.chrome.storage.session.set({ [HEALTH_KEY]: message }).catch(() => {});
    await this.chrome.action.setBadgeText({ text: "!" }).catch(() => {});
    await this.chrome.action.setBadgeBackgroundColor({ color: "#b42318" }).catch(() => {});
    await this.chrome.notifications.create("uts-storage-warning", {
      type: "basic", iconUrl: this.chrome.runtime.getURL("icons/logo.png"), title: t("recorder.attentionTitle"), message
    }).catch(() => {});
  }

  async commit(session, { terminal = false, extra = {} } = {}) {
    const key = SESSION_PREFIX + session.id;
    const original = await this.session(session.id);
    const used = await this.storageBytes();
    const previousExtra = await this.chrome.storage.local.get(Object.keys(extra));
    const additional = Object.entries(extra).reduce((sum, [k, v]) => sum + entryBytes(k, v) - entryBytes(k, previousExtra[k]), 0);
    const projected = used - entryBytes(key, original) + entryBytes(key, session) + additional;
    const limit = this.config.storageBudgetBytes + (terminal ? this.config.storageReserveBytes : 0);
    try {
      if (projected > limit) throw new Error(t("recorder.limitReached"));
      await this.chrome.storage.local.set({ [key]: session, ...extra });
    } catch (error) {
      if (original && original.status !== "ended" && !terminal) {
        this.closeAiRequests(original, "storage_paused", this.now());
        original.status = "paused_storage";
        original.activity = { status: "unknown", active_tab: null };
        original.inactive_since = null;
        this.event(original, "storage_paused", this.now(), {
          certainty: "unknown",
          details: { message: t("recorder.limitPaused"), attempted_event_at: session.last_observed_at }
        });
        // Gunakan cadangan untuk menjelaskan celah, tanpa menghapus log.
        await this.chrome.storage.local.set({ [key]: original }).catch(() => {});
      }
      await this.alert(t("recorder.storageFailed"));
      throw new Error(t("recorder.unsaved", error.message));
    }
    return session;
  }

  async badge(session) {
    const fault = this.fault || (session?.status === "paused_storage");
    const text = fault ? "!" : session?.status === "recording" ? t("common.recordingBadge") : "";
    await this.chrome.action.setBadgeText({ text });
    await this.chrome.action.setBadgeBackgroundColor({ color: fault ? "#b42318" : "#17624d" });
  }

  async alarms(session) {
    if (session && session.status !== "ended") {
      // Alarm dapat hilang saat restart/reload; periksa setiap worker hidup.
      if (!await this.chrome.alarms.get(HEARTBEAT)) {
        await this.chrome.alarms.create(HEARTBEAT, { periodInMinutes: this.config.heartbeatMinutes });
      }
    } else {
      await this.chrome.alarms.clear(HEARTBEAT);
    }
  }

  recover(session, at, bootChanged = false, forcedReason = null) {
    const previous = Date.parse(session.last_heartbeat_at || session.started_at);
    const backwards = at < Date.parse(session.last_observed_at);
    if (!bootChanged && !backwards && at - previous <= this.config.interruptionAfterMs) return false;
    const reason = backwards ? "clock_changed" : forcedReason || (bootChanged ? "browser_or_extension_restart" : "heartbeat_gap");
    this.closeAiRequests(session, reason, at);
    this.event(session, "interruption", at, {
      status: "unknown", active_tab: null,
      interruption: {
        from: session.last_heartbeat_at || session.started_at,
        to: new Date(at).toISOString(),
        duration_ms: backwards ? null : Math.max(0, at - previous),
        certainty: "unknown", reason
      },
      details: { previous_status: session.activity.status, last_observed_at: session.last_observed_at, open_inactive_interval_is_uncertain: !!session.inactive_since }
    });
    session.activity = { status: "unknown", active_tab: null };
    session.inactive_since = null;
    session.last_heartbeat_at = new Date(at).toISOString();
    return true;
  }

  applyObservation(session, observed, at, source) {
    const previous = session.activity;
    const changed = JSON.stringify(previous) !== JSON.stringify(observed);
    session.activity = observed;
    if (observed.status === this.states.inactive) {
      if (previous.status !== this.states.inactive) {
        session.inactive_since = new Date(at).toISOString();
        this.event(session, this.states.inactive, at, { inactive_started_at: session.inactive_since, details: { source } });
      }
    } else if (previous.status !== this.states.active) {
      const start = session.inactive_since;
      this.event(session, this.states.active, at, {
        ...(start ? { inactive_started_at: start, inactive_ended_at: new Date(at).toISOString(), inactive_duration_ms: Math.max(0, at - Date.parse(start)) } : {}),
        details: { source }
      });
      session.inactive_since = null;
    } else if (changed) {
      const before = previous.active_tab;
      const after = observed.active_tab;
      const type = before?.window_id !== after?.window_id ? "active_window_changed"
        : before?.tab_id !== after?.tab_id ? "active_tab_changed"
        : before?.url !== after?.url ? "active_url_changed" : "active_title_changed";
      this.event(session, type, at, { details: { source } });
    }
    return changed;
  }

  initialize() {
    return this.serial(async () => {
      // Firefox tidak menyediakan setAccessLevel untuk storage.local.
      // Tidak ada content script yang memperoleh akses data sesi.
      if (typeof this.chrome.storage.local.setAccessLevel === "function") {
        await this.chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
      }
      const runtime = await this.chrome.storage.session.get([BOOT_KEY, HEALTH_KEY]);
      this.fault = runtime[HEALTH_KEY] || null;
      this.bootId = runtime[BOOT_KEY] || this.uuid();
      await this.chrome.storage.session.set({ [BOOT_KEY]: this.bootId });
      const session = await this.current();
      if (session?.status === "recording") {
        const observed = await readActivity(this.chrome, this.config);
        const at = this.now();
        const recovered = this.recover(session, at, session.boot_id !== this.bootId);
        session.boot_id = this.bootId;
        const changed = this.applyObservation(session, observed, at, "worker_resumed");
        const permissionChanged = await this.updateNetworkPermission(session, at, "worker_resumed");
        if (recovered || changed || permissionChanged) await this.commit(session);
      }
      await this.alarms(session);
      await this.badge(session);
      await this.reconcileDownloads();
    });
  }

  async validateStart(identity, consent) {
    if (consent !== true) throw new Error(t("recorder.consent"));
    const clean = {};
    for (const [key, max] of [["nama", 120], ["nim", 64], ["kode_ujian", 64]]) {
      const value = typeof identity?.[key] === "string" ? identity[key].trim() : "";
      if (!value || value.length > max || /[\u0000-\u001f\u007f]/u.test(value)) throw new Error(t("recorder.invalidIdentity", t({ nama: "ui.fullName", nim: "ui.studentId", kode_ujian: "ui.examCode" }[key]), max));
      clean[key] = value;
    }
    const index = await this.index();
    const old = await this.session(index.current_session_id);
    if (old && old.status !== "ended") throw new Error(t("recorder.alreadyActive"));
    const networkEnabled = this.config.aiRequestLogging === true;
    if (networkEnabled && !await this.networkPermissionAvailable()) {
      throw new Error(t("recorder.networkPermission"));
    }
    return { clean, index };
  }

  start(identity, consent, { recordScreen = false } = {}) {
    return this.serial(async () => {
      const { clean, index } = await this.validateStart(identity, consent);
      const networkEnabled = this.config.aiRequestLogging === true;
      const observed = await readActivity(this.chrome, this.config);
      const at = this.now();
      const id = this.uuid();
      const session = {
        schema_version: 1, id, identity: clean, language: getLanguage(), record_screen_requested: recordScreen,
        browser: { family: this.config.browserFamily || "chrome", name: this.config.browserLabel || "Chrome" },
        started_at: new Date(at).toISOString(), ended_at: null, status: "recording",
        time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        url_policy: { strip_credentials: true, strip_query_and_fragment: this.config.stripQueryAndFragment, other_schemes_redacted: true, max_url_length: this.config.maxUrlLength, max_title_length: this.config.maxTitleLength },
        boot_id: this.bootId, last_heartbeat_at: new Date(at).toISOString(),
        last_observed_at: new Date(at).toISOString(),
        activity: observed,
        inactive_since: observed.status === this.states.inactive ? new Date(at).toISOString() : null,
        events: [], exports: {}
      };
      session.network_policy = { enabled: networkEnabled, notice_accepted: true, notice_version: AI_NOTICE_VERSION, catalog_version: AI_CATALOG_VERSION, resource_types: ["xmlhttprequest"], destination_scope: "origin_only", includes_background: true };
      session.network_permission_available = networkEnabled;
      session.ai_pending = {};
      session.ai_request_count = 0;
      session.ai_services = {};
      this.event(session, "session_started", at, { details: { notice_accepted: true } });
      index.session_ids.push(id);
      index.current_session_id = id;
      await this.commit(session, { extra: { [INDEX_KEY]: index } });
      this.fault = null;
      await this.chrome.storage.session.remove(HEALTH_KEY);
      await this.alarms(session);
      await this.badge(session);
      return id;
    });
  }

  observe(source, hint = null) {
    return this.serial(async () => {
      const session = await this.current();
      if (!session || session.status !== "recording" || this.fault) return;
      const observation = await readActivity(this.chrome, this.config);
      const at = this.now();
      const recovered = this.recover(session, at);
      const permissionChanged = await this.updateNetworkPermission(session, at, source);
      const changed = this.applyObservation(session, observation, at, source);
      // Navigasi yang hanya mengubah query/fragment tetap dicatat, meskipun
      // URL yang AMAN untuk disimpan identik dengan sebelumnya.
      const redactedNavigation = !changed && hint?.url_changed && observation.status === this.states.active
        && observation.active_tab?.tab_id === hint.tab_id && observation.active_tab?.window_id === hint.window_id;
      if (redactedNavigation) {
        this.event(session, "active_url_changed", at, { details: { source, sanitized_url_unchanged: true } });
      }
      if (source === "heartbeat") {
        session.last_heartbeat_at = new Date(at).toISOString();
        this.event(session, "heartbeat", at);
      }
      if (recovered || changed || permissionChanged || redactedNavigation || source === "heartbeat") await this.commit(session);
    });
  }

  retryStorage() {
    return this.serial(async () => {
      const session = await this.current();
      if (!session || session.status === "ended") return;
      if (session.status !== "paused_storage" && !this.fault) return;
      const observation = await readActivity(this.chrome, this.config);
      const at = this.now();
      this.recover(session, at, true, "storage_gap");
      session.status = "recording";
      this.event(session, "storage_resumed", at);
      this.applyObservation(session, observation, at, "storage_resumed");
      await this.updateNetworkPermission(session, at, "storage_resumed");
      await this.commit(session);
      this.fault = null;
      await this.chrome.storage.session.remove(HEALTH_KEY);
      await this.alarms(session);
      await this.badge(session);
    });
  }

  finish(reason = "user_finished") {
    return this.serial(async () => {
      const session = await this.current();
      if (!session) throw new Error(t("recorder.noSession"));
      if (session.status === "ended") return session.id;
      const at = this.now();
      if (session.status === "recording" && !this.fault) {
        try {
          const observed = await readActivity(this.chrome, this.config);
          this.recover(session, at);
          this.applyObservation(session, observed, at, "session_ending");
        } catch {
          this.event(session, "observation_unavailable", at, { status: "unknown", active_tab: null, certainty: "unknown" });
          session.activity = { status: "unknown", active_tab: null };
          session.inactive_since = null;
        }
      } else {
        this.recover(session, at, true, "recording_gap");
      }
      const inactive = session.inactive_since;
      await this.updateNetworkPermission(session, at, "session_ending");
      this.closeAiRequests(session, "session_ended", at);
      session.ended_at = new Date(at).toISOString();
      session.end_reason = reason;
      this.event(session, "session_ended", at, { details: { reason }, ...(inactive ? {
        inactive_started_at: inactive, inactive_ended_at: session.ended_at,
        inactive_duration_ms: Math.max(0, at - Date.parse(inactive))
      } : {}) });
      session.inactive_since = null;
      session.status = "ended";
      await this.commit(session, { terminal: true });
      this.fault = null;
      await this.chrome.storage.session.remove(HEALTH_KEY);
      await this.alarms(session);
      await this.badge(session);
      return session.id;
    });
  }

  screenEvent(id, action, item) {
    return this.serial(async () => {
      if (!["started", "stopped", "interrupted"].includes(action)) throw new Error(t("recorder.invalidScreenEvent"));
      const session = await this.session(id);
      if (!session || (action === "started" && session.status !== "recording")) throw new Error(t("recorder.inactive"));
      if (!item || typeof item.id !== "string" || item.id.length > 100 || item.source !== "monitor") throw new Error(t("recorder.invalidScreenMetadata"));
      const metadata = {};
      for (const key of ["id", "name", "mime", "source", "started_at", "ended_at", "last_chunk_at", "state", "bytes", "chunk_count", "reason", "error"]) {
        const value = item[key];
        metadata[key] = typeof value === "string" ? value.slice(0, 500) : typeof value === "number" && Number.isFinite(value) ? value : null;
      }
      session.screen_recordings ||= [];
      const index = session.screen_recordings.findIndex(row => row.id === metadata.id);
      if (index >= 0) session.screen_recordings[index] = metadata;
      else session.screen_recordings.push(metadata);
      this.event(session, `screen_recording_${action}`, this.now(), { details: { recording: metadata, timing: action === "interrupted" ? "end_time_may_be_unknown" : "observed" } });
      await this.commit(session, { terminal: session.status === "ended" });
    });
  }

  download(id, format) {
    return this.serial(async () => {
      const session = await this.session(id);
      if (!session || session.status !== "ended") throw new Error(t("recorder.endBeforeExport"));
      const file = makeExport(session, format);
      let objectUrl = null;
      try {
        // Firefox tidak mengizinkan data: pada jalur ini. Background Firefox
        // adalah dokumen, sehingga dapat membuat Blob URL tanpa jaringan.
        objectUrl = this.config.browserFamily === "firefox"
          ? URL.createObjectURL(new Blob([file.content], { type: `${file.mime};charset=utf-8` })) : null;
        const downloadId = await this.chrome.downloads.download({
          url: objectUrl || `data:${file.mime};charset=utf-8,${encodeURIComponent(file.content)}`,
          filename: file.filename, conflictAction: "uniquify", saveAs: false
        });
        if (objectUrl) this.downloadUrls.set(downloadId, objectUrl);
        session.exports[format] = { download_id: downloadId, status: "in_progress", error: null };
        const [item] = await this.chrome.downloads.search({ id: downloadId });
        if (item) session.exports[format] = { download_id: downloadId, status: item.state, error: item.error || null };
        if (session.exports[format].status !== "in_progress") this.releaseDownloadUrl(downloadId);
      } catch (error) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        session.exports[format] = { status: "interrupted", error: safeDownloadError(error) };
      }
      await this.commit(session, { terminal: true });
      return session.exports[format];
    });
  }

  releaseDownloadUrl(id) {
    const url = this.downloadUrls.get(id);
    if (url) { URL.revokeObjectURL(url); this.downloadUrls.delete(id); }
  }

  async reconcileDownloads(downloadId = null) {
    const index = await this.index();
    for (const id of index.session_ids) {
      const session = await this.session(id);
      let changed = false;
      for (const info of Object.values(session?.exports || {})) {
        if (!info.download_id || (downloadId !== null ? info.download_id !== downloadId : info.status !== "in_progress")) continue;
        const [item] = await this.chrome.downloads.search({ id: info.download_id });
        info.status = item?.state || "interrupted";
        info.error = item?.error || (item ? null : t("recorder.downloadMissing"));
        if (info.status !== "in_progress") this.releaseDownloadUrl(info.download_id);
        changed = true;
      }
      if (changed) await this.commit(session, { terminal: true });
    }
  }

  downloadChanged(id) {
    return this.serial(() => this.reconcileDownloads(id));
  }

  status() {
    return this.serial(async () => {
      const index = await this.index();
      const sessions = [];
      for (const id of index.session_ids.slice().reverse()) {
        const s = await this.session(id);
        if (s) sessions.push({ id: s.id, record_screen_requested: !!s.record_screen_requested, language: s.language, identity: s.identity, status: s.status, started_at: s.started_at, ended_at: s.ended_at, last_heartbeat_at: s.last_heartbeat_at, event_count: s.events.length, activity: s.activity, exports: s.exports, screen_recordings: s.screen_recordings || [], network_enabled: !!s.network_policy?.enabled, network_permission_available: !!s.network_permission_available, ai_request_count: s.ai_request_count || 0, ai_services: Object.values(s.ai_services || {}) });
      }
      const used = await this.storageBytes();
      return {
        current_session_id: index.current_session_id, sessions,
        storage_bytes: used, storage_budget_bytes: this.config.storageBudgetBytes,
        storage_warning: used >= this.config.storageBudgetBytes * this.config.storageWarningRatio,
        error: this.fault
      };
    });
  }
}
