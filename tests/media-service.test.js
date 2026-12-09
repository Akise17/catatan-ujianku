import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { MediaService, selectScreen } from "../extension/lib/media-service.js";
import { CONFIG } from "../extension/config.js";
import { fixture, identity, fakeChrome } from "./fake-chrome.js";
import { MemoryMedia, streamOf, FakeMediaRecorder } from "./media-fixture.js";
import { AI_NOTICE_VERSION } from "../extension/lib/ai-services.js";

async function setup(select = () => Promise.resolve(streamOf())) {
  const { recorder } = await fixture();
  const store = new MemoryMedia();
  const service = new MediaService(CONFIG, "chrome", {
    note: (action, item) => recorder.screenEvent(item.session_id, action, item),
    session: async id => { const row = await recorder.session(id); if (row?.status !== "ended") throw new Error("Akhiri sesi"); return row; },
    current: () => recorder.current(), token: async () => { throw new Error("Offline"); },
    disconnect: async () => {}, settings: async () => ({ enabled: false }),
    download: async () => 1, downloadInfo: async () => ({ state: "complete" })
  }, { store, select, screenOptions: { Recorder: FakeMediaRecorder, estimate: async () => ({}) } });
  return { service, store, recorder };
}

test("checkbox menyiapkan izin/stream tanpa mencatat video sebelum Mulai ujian", async () => {
  const stream = streamOf();
  const { service, store, recorder } = await setup(() => Promise.resolve(stream));
  await service.call("prepare");
  assert.equal(service.state().phase, "ready");
  assert.equal((await store.all()).length, 0);
  const id = await recorder.start(identity, true);
  await service.call("start", { session: await recorder.session(id) });
  assert.equal(service.state().phase, "recording");
  service.screen.media.chunk("VISIBLE");
  await service.call("stop", { id });
  assert.equal(stream.track.stopped, true);
  assert.equal(service.state().phase, "idle");
  await recorder.finish();
  const [row] = await store.all();
  assert.equal(row.state, "complete");
  await service.call("download", { id: row.id });
  assert.equal((await store.get(row.id)).download.status, "complete");
  assert.equal(typeof recorder.checkCode, "undefined");
});

test("pemilihan terlambat setelah dibatalkan dihentikan tanpa membuat video", async () => {
  let choose;
  const waiting = new Promise(resolve => { choose = resolve; });
  const { service, store } = await setup(() => waiting);
  const prepared = service.call("prepare");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(service.phase, "selecting");
  await service.call("stop");
  const stream = streamOf(); choose(stream); await prepared;
  assert.equal(stream.track.stopped, true);
  assert.equal(service.phase, "idle");
  assert.equal((await store.all()).length, 0);
});

test("Drive aktif: selesai mengantrekan video tanpa unduhan meski upload offline; unduhan manual tetap tersedia", async () => {
  const { service, store, recorder } = await setup();
  const id = await recorder.start(identity, true); await recorder.finish();
  const folder = { id: "linked-folder", name: "UTS" };
  await store.put({ id: "video-drive", session_id: id, state: "complete", name: "record.webm", bytes: 5, mime: "video/webm" });
  store.chunks.set("video-drive", [new Blob(["VIDEO"])]);
  let downloads = 0; let attempts = 0;
  service.transport.download = async () => ++downloads;
  service.transport.settings = async () => ({ enabled: true, folder });
  service.uploader.send = async (sessionId, target) => { attempts++; assert.equal(sessionId, id); assert.equal(target.id, folder.id); throw new Error("Offline"); };
  await service.call("finish", { id, folder }); await service.pumping;
  assert.equal(downloads, 0); assert.equal(attempts, 1);
  assert.equal((await store.get(id, "tasks")).status, "pending");
  assert.equal((await store.get("video-drive")).download, undefined);
  assert.equal((await store.blob("video-drive")).size, 5);
  assert.equal(service.state().transfer_error, "Offline");
  await service.call("download", { id: "video-drive" });
  assert.equal(downloads, 1); assert.equal((await store.get("video-drive")).download.status, "complete");
});

test("tanpa Drive: selesai tetap mengunduh video otomatis dan tidak membuat task upload", async () => {
  const { service, store, recorder } = await setup();
  const id = await recorder.start(identity, true); await recorder.finish();
  await store.put({ id: "video-local", session_id: id, state: "complete", name: "record.webm", bytes: 5, mime: "video/webm" });
  store.chunks.set("video-local", [new Blob(["VIDEO"])]);
  let downloads = 0; service.transport.download = async () => ++downloads;
  await service.call("finish", { id, folder: null });
  assert.equal(downloads, 1); assert.equal((await store.get("video-local")).download.status, "complete");
  assert.equal((await store.all("tasks")).length, 0);
});

test("host baru menandai rekaman tertinggal sebagai interupsi dengan akhir tidak diketahui", async () => {
  const { service, store, recorder } = await setup();
  const id = await recorder.start(identity, true);
  await store.put({ id: "old", session_id: id, source: "monitor", state: "recording", bytes: 0, chunk_count: 0, mime: "video/webm", started_at: new Date().toISOString() });
  await service.initialize();
  assert.equal((await store.get("old")).state, "interrupted");
  assert.equal((await store.get("old")).ended_at, null);
  assert.equal((await recorder.current()).events.at(-1).type, "screen_recording_interrupted");
  assert.equal(service.phase, "idle");
});

test("sumber window ditolak pada host; checkbox tidak membuat file", async () => {
  const stream = streamOf({ displaySurface: "window" });
  const { service, store } = await setup(() => Promise.resolve(stream));
  await assert.rejects(service.call("prepare"), /Seluruh layar/);
  assert.equal(stream.track.stopped, true);
  assert.equal(service.state().phase, "idle");
  assert.equal((await store.all()).length, 0);
});

test("Firefox hanya meminta mediaSource layar yang didukung; tidak fallback ke kamera", async () => {
  let requested = 0;
  await assert.rejects(selectScreen("firefox", { getSupportedConstraints: () => ({}), getUserMedia: () => { requested++; } }), /tidak mendukung/);
  assert.equal(requested, 0);
  await selectScreen("firefox", { getSupportedConstraints: () => ({ mediaSource: true }), getUserMedia: async options => { requested++; assert.equal(options.video.mediaSource, "screen"); assert.equal(options.audio, false); return streamOf({ mediaSource: "screen" }); } });
  assert.equal(requested, 1);
  await selectScreen("chrome", { getDisplayMedia: async options => { assert.equal(options.video.displaySurface, "monitor"); assert.equal(options.audio, false); return streamOf(); } });
});

test("kegagalan pemulihan storage bisa dicoba lagi pada host yang sama", async () => {
  const { service, store } = await setup();
  const all = store.all.bind(store); let failed = true;
  store.all = async name => { if (failed) throw new Error("Storage unavailable"); return all(name); };
  await assert.rejects(service.initialize(), /Storage unavailable/);
  failed = false;
  await service.initialize();
  assert.equal(service.state().phase, "idle");
});

test("UI dan paket tidak memuat halaman setting/kode dosen; source berlisensi MIT", async () => {
  const html = await readFile(new URL("../extension/popup.html", import.meta.url), "utf8");
  const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
  assert.ok(html.indexOf('id="folder-link"') < html.indexOf('id="record-screen"'));
  assert.ok(html.indexOf('id="kode-ujian"') < html.indexOf('id="record-screen"'));
  assert.doesNotMatch(html, /type="password"|open-tools|tools\.html/);
  assert.doesNotMatch(background, /tabs\.create|windows\.create|lecturerCode|checkCode/);
  const manifest = JSON.parse(await readFile(new URL("../extension/manifest.json", import.meta.url), "utf8"));
  assert.ok(manifest.permissions.includes("offscreen"));
  const ff = JSON.parse(await readFile(new URL("../manifests/firefox.json", import.meta.url), "utf8"));
  assert.ok(!ff.permissions.includes("offscreen"));
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.license, "MIT"); assert.equal(pkg.private, undefined);
  assert.match(await readFile(new URL("../LICENSE", import.meta.url), "utf8"), /Permission is hereby granted/);
  assert.equal(Object.hasOwn(CONFIG, "lecturerCode"), false);
});

test("Drive kosong/config belum tersedia tidak menghentikan sesi lokal dan semua ekspor bebas kode", async () => {
  const api = fakeChrome(); globalThis.chrome = api;
  try {
    await import("../extension/background.js?popup-refactor");
    const request = data => new Promise(resolve => api.runtime.onMessage.listeners[0](data, { id: api.runtime.id, url: api.runtime.getURL("popup.html") }, resolve));
    assert.equal((await request({ type: "DRIVE_CHECK", link: "" })).ok, true);
    const started = await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION });
    assert.equal(started.ok, true);
    assert.equal((await request({ type: "DRIVE_CHECK", link: "https://drive.google.com/drive/folders/test", consent: true })).ok, false);
    assert.equal((await request({ type: "STATUS" })).value.sessions[0].status, "recording");
    assert.equal((await request({ type: "SCREEN_PREPARE", consent: false })).ok, false);
    assert.equal((await request({ type: "FINISH" })).ok, true);
    assert.equal((await request({ type: "EXPORT", id: started.value, format: "json" })).ok, true);
    assert.equal((await request({ type: "SESSION_FOR_UPLOAD", id: started.value })).value.status, "ended");
    assert.equal((await request({ type: "HOST_TOKEN" })).ok, false); // Popup tidak menerima token host.
  } finally { delete globalThis.chrome; }
});
