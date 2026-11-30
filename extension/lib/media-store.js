import { t } from "./i18n.js";
const DATABASE = "uts-media-v1";
const requestResult = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
const completed = transaction => new Promise((resolve, reject) => { transaction.oncomplete = resolve; transaction.onabort = () => reject(transaction.error || new Error(t("media.storeAborted"))); transaction.onerror = () => {}; });

export class MediaStore {
  constructor(factory = globalThis.indexedDB) { this.factory = factory; }
  async open() {
    if (this.db) return this.db;
    if (!this.factory) throw new Error(t("media.idbMissing"));
    const request = this.factory.open(DATABASE, 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("recordings")) db.createObjectStore("recordings", { keyPath: "id" });
      if (!db.objectStoreNames.contains("chunks")) {
        const chunks = db.createObjectStore("chunks", { keyPath: ["recording_id", "sequence"] });
        chunks.createIndex("recording_id", "recording_id");
      }
      if (!db.objectStoreNames.contains("uploads")) db.createObjectStore("uploads", { keyPath: "id" });
      if (!db.objectStoreNames.contains("tasks")) db.createObjectStore("tasks", { keyPath: "id" });
      if (!db.objectStoreNames.contains("participant_folders")) db.createObjectStore("participant_folders", { keyPath: "id" });
    };
    this.db = await requestResult(request);
    this.db.onversionchange = () => { this.db.close(); this.db = null; };
    return this.db;
  }
  async all(store = "recordings") {
    const db = await this.open();
    const tx = db.transaction(store, "readonly");
    return requestResult(tx.objectStore(store).getAll());
  }
  async get(id, store = "recordings") {
    const db = await this.open();
    return requestResult(db.transaction(store, "readonly").objectStore(store).get(id));
  }
  async put(value, store = "recordings") {
    const db = await this.open();
    const tx = db.transaction(store, "readwrite");
    const done = completed(tx);
    tx.objectStore(store).put(value);
    await done;
    return value;
  }
  async update(id, change, store = "recordings") {
    const db = await this.open();
    const tx = db.transaction(store, "readwrite");
    const done = completed(tx);
    const request = tx.objectStore(store).get(id);
    let value;
    request.onsuccess = () => {
      value = request.result;
      if (value) { change(value); tx.objectStore(store).put(value); }
    };
    await done;
    return value;
  }
  async append(id, blob, at, budget) {
    const db = await this.open();
    const tx = db.transaction(["recordings", "chunks"], "readwrite");
    const done = completed(tx);
    let issue = null;
    const rows = tx.objectStore("recordings").getAll();
    rows.onsuccess = () => {
      const item = rows.result.find(r => r.id === id);
      if (!item || item.state !== "recording") { issue = new Error(t("media.notRecording")); tx.abort(); return; }
      const total = rows.result.reduce((sum, r) => sum + r.bytes, 0);
      if (total + blob.size > budget) { issue = new Error(t("media.budgetReached")); tx.abort(); return; }
      tx.objectStore("chunks").add({ recording_id: id, sequence: item.chunk_count, blob });
      item.chunk_count++; item.bytes += blob.size; item.last_chunk_at = at; item.last_alive_at = at;
      tx.objectStore("recordings").put(item);
    };
    try { await done; } catch (error) { throw issue || error; }
  }
  async blob(id) {
    const item = await this.get(id);
    if (!item) throw new Error(t("media.notFound"));
    const db = await this.open();
    const rows = await requestResult(db.transaction("chunks", "readonly").objectStore("chunks").index("recording_id").getAll(id));
    rows.sort((a, b) => a.sequence - b.sequence);
    if (rows.length !== item.chunk_count || rows.some((row, i) => row.sequence !== i)) throw new Error(t("media.missingChunks"));
    return new Blob(rows.map(row => row.blob), { type: item.mime });
  }
}

export function requireMonitor(stream) {
  const video = stream.getVideoTracks();
  const settings = video[0]?.getSettings() || {};
  // Firefox lama dapat melaporkan mediaSource. Jangan menebak dari judul/ukuran.
  const monitor = settings.displaySurface === "monitor" || (!settings.displaySurface && settings.mediaSource === "screen");
  if (video.length !== 1 || !monitor) {
    stream.getTracks().forEach(track => track.stop());
    throw new Error(settings.displaySurface ? t("media.entireScreenOnly") : t("media.unknownSource"));
  }
  stream.getAudioTracks().forEach(track => { stream.removeTrack(track); track.stop(); });
  return video[0];
}
