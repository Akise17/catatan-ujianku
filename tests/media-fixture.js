const clone = value => structuredClone(value);
export class MemoryMedia {
  constructor() { this.rows = new Map(); this.jobs = new Map(); this.tasks = new Map(); this.folders = new Map(); this.chunks = new Map(); }
  async all(name) { return clone([...this.map(name).values()]); }
  map(name) { return name === "uploads" ? this.jobs : name === "tasks" ? this.tasks : name === "participant_folders" ? this.folders : this.rows; }
  async get(id, name) { return clone(this.map(name).get(id)); }
  async put(row, name) { this.map(name).set(row.id, clone(row)); return row; }
  async update(id, change, name) { const row = await this.get(id, name); if (row) { change(row); await this.put(row, name); } return row; }
  async append(id, blob, at, budget) {
    const total = [...this.rows.values()].reduce((sum, row) => sum + row.bytes, 0);
    if (total + blob.size > budget) throw new Error("Batas penyimpanan video tercapai");
    this.chunks.set(id, [...(this.chunks.get(id) || []), blob]);
    const row = await this.get(id); row.bytes += blob.size; row.chunk_count++; row.last_chunk_at = at; this.rows.set(id, row);
  }
  async blob(id) { return new Blob(this.chunks.get(id) || [], { type: "video/webm" }); }
}
export function streamOf(settings = { displaySurface: "monitor" }) {
  const track = { stopped: false, getSettings: () => settings, stop() { this.stopped = true; } };
  return { track, getTracks: () => [track], getVideoTracks: () => [track], getAudioTracks: () => [], removeTrack() {} };
}
export class FakeMediaRecorder {
  static isTypeSupported = () => true;
  constructor(stream, options) { this.stream = stream; this.mimeType = options.mimeType; this.state = "inactive"; }
  start() { this.state = "recording"; }
  chunk(text) { this.ondataavailable({ data: new Blob([text], { type: this.mimeType }) }); }
  stop() { if (this.state === "inactive") return; this.state = "inactive"; this.chunk("END"); queueMicrotask(() => this.onstop()); }
}

