import { t } from "./i18n.js";
import { makeExport } from "./export.js";
import { participantFolderName } from "./drive.js";

export class UploadManager {
  constructor(store, drive, { session, onChange = () => {} }) { Object.assign(this, { store, drive, session, onChange }); }
  send(sessionId, folder) {
    // Serialisasi juga melindungi reservasi folder/file dari dua klik retry.
    const result = (this.pending || Promise.resolve()).then(() => this.sendSession(sessionId, folder));
    this.pending = result.catch(() => {});
    return result;
  }
  async sendSession(sessionId, folder) {
    // Satu background media host mengirim antrean tanpa menahan penulisan log.
    const session = await this.session(sessionId);
    if (!session || session.status !== "ended") throw new Error(t("upload.endFirst"));
    const videos = (await this.store.all()).filter(row => row.session_id === sessionId);
    if (videos.some(row => row.state === "recording")) throw new Error(t("upload.waitVideo"));
    const assets = ["json", "csv"].map(format => {
      const file = makeExport(session, format);
      return { key: format, name: file.filename.split("/").at(-1), blob: () => new Blob([file.content], { type: file.mime }), size: new Blob([file.content]).size };
    });
    for (const item of videos.filter(row => row.bytes > 0)) assets.push({ key: `video:${item.id}`, name: item.name, size: item.bytes, blob: () => this.store.blob(item.id) });
    const prepared = new Map();
    for (const asset of assets) {
      const id = `${sessionId}:${folder.id}:${asset.key}`;
      const job = await this.store.get(id, "uploads") || { id, session_id: sessionId, root_folder: folder, folder, name: asset.name, size: asset.size, file_id: null, offset: 0, status: "queued", error: null, asset: asset.key };
      await this.store.put(job, "uploads");
      prepared.set(asset.key, job);
    }
    if ([...prepared.values()].every(job => job.status === "complete")) {
      await this.store.update(sessionId, row => { row.status = "complete"; }, "tasks");
      return assets.length;
    }
    await this.store.put({ id: sessionId, folder, status: "pending" }, "tasks");
    try {
      const parent = await this.drive.checkFolder(folder, { forUpload: true });
      // Sesi lama yang sudah mulai terkirim ke root diteruskan ke tujuan lama
      // agar file/URL resumable yang sudah ada tidak diduplikasi atau dipindah.
      const legacy = [...prepared.values()].some(job => !job.root_folder && (job.file_id || job.upload_url || job.status === "complete"));
      if (!legacy) {
        const name = participantFolderName(session.identity);
        const key = JSON.stringify([folder.id, name]);
        const saved = await this.store.get(key, "participant_folders");
        const destination = await this.drive.ensureParticipantFolder(parent, name, saved, value => this.store.put({ id: key, parent_id: folder.id, name, ...value }, "participant_folders"));
        for (const job of prepared.values()) {
          if (job.file_id && job.folder.id !== destination.id) throw new Error(t("upload.destinationMismatch"));
          job.root_folder = folder; job.folder = destination;
          await this.store.put(job, "uploads");
        }
      }
    }
    catch (error) {
      for (const job of prepared.values()) if (job.status !== "complete") {
        job.status = "error"; job.error = error.message; await this.store.put(job, "uploads");
      }
      this.onChange();
      throw error;
    }
    let failures = 0;
    for (const asset of assets) {
      const job = prepared.get(asset.key);
      if (job?.status === "complete") continue;
      const save = async value => { await this.store.put(value, "uploads"); this.onChange(); };
      await save(job);
      try {
        const blob = await asset.blob();
        if (blob.size !== job.size) throw new Error(t("upload.sizeChanged"));
        await this.drive.upload(blob, job, save);
      } catch (error) {
        job.status = "error"; job.error = error.message; failures++;
        await save(job);
      }
    }
    if (failures) throw new Error(t("upload.incomplete", failures));
    await this.store.update(sessionId, row => { row.status = "complete"; }, "tasks");
    return assets.length;
  }
}
