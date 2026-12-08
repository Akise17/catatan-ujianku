import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import { MemoryMedia, streamOf, FakeMediaRecorder } from "./media-fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import { DriveClient, DRIVE_SCOPE, DRIVE_SETTINGS, UPLOAD_CHUNK, parseFolderLink, oauthRedirect } from "../extension/lib/drive.js";
import { requireMonitor } from "../extension/lib/media-store.js";
import { ScreenRecorder } from "../extension/lib/screen-recorder.js";
import { UploadManager } from "../extension/lib/upload-manager.js";
import { fakeChrome, fixture, identity } from "./fake-chrome.js";
import { CONFIG } from "../extension/config.js";
import { AI_NOTICE_VERSION } from "../extension/lib/ai-services.js";

const response = (body = {}, status = 200, headers = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
const folder = { id: "folder123", name: "UTS", link: "https://drive.google.com/drive/folders/folder123" };
const token = api => api.storage.session.set({ "uts:drive-token": { access_token: "TEST-SECRET", expires_at: Date.now() + 3600000, scope: DRIVE_SCOPE } });
const clone = value => structuredClone(value);

test("link Drive divalidasi ketat; folder ID/resource key dipertahankan, link palsu/file ditolak", () => {
  assert.deepEqual(parseFolderLink("https://drive.google.com/drive/u/1/folders/folder123?usp=sharing&resourcekey=key_1"), { id: folder.id, resourceKey: "key_1", link: `${folder.link}?resourcekey=key_1` });
});

test("Drive opsional: tanpa link/OAuth sesi tetap berjalan, berakhir, dan mengekspor lokal", async () => {
  const { recorder, chrome } = await fixture();
  const id = await recorder.start(identity, true);
  assert.equal((await chrome.storage.local.get(DRIVE_SETTINGS))[DRIVE_SETTINGS], undefined);
  await recorder.observe("heartbeat");
  await recorder.finish();
  await recorder.download(id, "json");
  await recorder.download(id, "csv");
  assert.equal(chrome.downloadMap.size, 2);
  assert.equal((await recorder.current()).status, "ended");
});

test("OAuth state/redirect/izin dicek dan token tidak disimpan di local; konfigurasi kosong jelas", async () => {
  const api = fakeChrome();
  api.identity = { getRedirectURL: () => "https://test.chromiumapp.org/", launchWebAuthFlow: async ({ url }) => {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("scope"), DRIVE_SCOPE);
    return `${parsed.searchParams.get("redirect_uri")}#${new URLSearchParams({ access_token: "SECRET", expires_in: "3600", token_type: "Bearer", scope: DRIVE_SCOPE, state: parsed.searchParams.get("state"), picked_file_ids: folder.id })}`;
  } };
  const empty = new DriveClient(api, CONFIG, "chrome");
  await assert.rejects(empty.connect(), /Client ID/);
  const drive = new DriveClient(api, { drive: { chrome: { clientId: "test.apps.googleusercontent.com" } } }, "chrome");
  await drive.connect({ folder });
  assert.equal(await drive.token(), "SECRET");
  assert.doesNotMatch(JSON.stringify(await api.storage.local.get(null)), /SECRET/);
  assert.match(oauthRedirect(api, "firefox", {}), /^http:\/\/127\.0\.0\.1\/mozoauth2\/test$/);
  api.identity.launchWebAuthFlow = async () => "https://test.chromiumapp.org/#state=wrong&access_token=FAKE";
  await assert.rejects(drive.connect({ folder }), /tidak sesuai/);
  await drive.disconnect();
  await assert.rejects(drive.token(), /Hubungkan kembali/);
});

test("cek akses folder memakai canAddChildren, menolak viewer/file/trash, tanpa membuat file uji", async () => {
  const api = fakeChrome(); await token(api);
  const calls = [];
  let metadata = { id: folder.id, name: "UTS", mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: true } };
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async (url, init) => { calls.push([url, init]); return response(metadata); } });
  assert.equal((await drive.checkFolder(folder)).name, "UTS");
  assert.equal(calls[0][1].headers.Authorization, "Bearer TEST-SECRET");
  assert.equal(calls[0][1].method, undefined);
  metadata.capabilities.canAddChildren = false;
  await assert.rejects(drive.checkFolder(folder), /izin menambahkan/);
  metadata.capabilities.canAddChildren = true; metadata.trashed = true;
  await assert.rejects(drive.checkFolder(folder), /bukan folder aktif/);
  assert.throws(() => parseFolderLink("https://drive.google.com.evil.test/drive/folders/folder123"));
  assert.throws(() => parseFolderLink("https://drive.google.com/file/d/file123/view"));
});

test("Disconnect mencabut izin Google dengan POST; token segera dibuang, log/antrean tetap utuh", async () => {
  const api = fakeChrome(); await token(api);
  await api.storage.local.set({ "saved-log": { events: ["session_started"] }, "pending-upload": { file_id: "kept" } });
  const before = clone(await api.storage.local.get(null));
  let calls = 0;
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async (url, init) => {
    calls++;
    assert.equal(url, "https://oauth2.googleapis.com/revoke");
    assert.doesNotMatch(url, /TEST-SECRET/);
    assert.equal(init.method, "POST");
    assert.equal(new URLSearchParams(init.body).get("token"), "TEST-SECRET");
    assert.equal(init.headers.Authorization, undefined);
    assert.equal(init.credentials, "omit"); assert.equal(init.redirect, "error");
    await assert.rejects(drive.token(), /Hubungkan kembali/);
    return new Response(null, { status: 200 });
  } });
  assert.deepEqual(await Promise.all([drive.revokeAccess(), drive.revokeAccess()]), [{ revoked: true }, { revoked: true }]);
  assert.equal(calls, 1);
  assert.deepEqual(await api.storage.local.get(null), before);
  assert.equal((await api.storage.session.get("uts:drive-token"))["uts:drive-token"], undefined);
});

test("revocation offline/HTTP error/no token tidak mengaku berhasil dan tetap menghentikan akses lokal", async () => {
  for (const fetcher of [async () => { throw Error("PRIVATE_SENTINEL TEST-SECRET"); }, async () => response({}, 400), async () => response({}, 503)]) {
    const api = fakeChrome(); await token(api);
    const drive = new DriveClient(api, CONFIG, "chrome", { fetcher });
    const result = await drive.revokeAccess();
    assert.deepEqual(result, { revoked: false });
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_SENTINEL|TEST-SECRET/);
    await assert.rejects(drive.token(), /Hubungkan kembali/);
  }
  const api = fakeChrome(); let calls = 0;
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => { calls++; } });
  assert.deepEqual(await drive.revokeAccess(), { revoked: false });
  assert.equal(calls, 0);
});

test("resumable upload: gagal di tengah, posisi disimpan, restart manager melanjutkan tanpa file duplikat", async () => {
  const api = fakeChrome(); await token(api);
  const blob = new Blob([new Uint8Array(UPLOAD_CHUNK + 100)], { type: "video/webm" });
  const job = { id: "job1", name: "test.webm", folder, size: blob.size, file_id: null, status: "queued" };
  const saved = []; let failed = false; let first = true; let creates = 0; let generated = 0; let completed = false;
  const fetcher = async (url, init = {}) => {
    if (url.includes("generateIds")) { generated++; return response({ ids: ["remote123"] }); }
    if (url.includes("/files/remote123")) return completed ? response({ id: "remote123", size: String(blob.size), parents: [folder.id] }) : response({}, 404);
    if (init.method === "POST") { creates++; return response({}, 200, { Location: "https://www.googleapis.com/upload/drive/v3/files?upload_id=test" }); }
    const range = init.headers["Content-Range"];
    if (range.startsWith("bytes */")) return response({}, 308, { Range: `bytes=0-${UPLOAD_CHUNK - 1}` });
    if (range.startsWith("bytes 0-")) { first = false; return response({}, 308, { Range: `bytes=0-${UPLOAD_CHUNK - 1}` }); }
    if (!failed) { failed = true; throw new Error("Offline"); }
    assert.equal(first, false); completed = true; return response({ id: "remote123" });
  };
  const save = async value => saved.push(clone(value));
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher });
  await assert.rejects(drive.upload(blob, job, save), /Koneksi Google Drive gagal/);
  assert.equal(job.offset, UPLOAD_CHUNK);
  assert.equal(saved[0].file_id, "remote123");
  const fresh = new DriveClient(api, CONFIG, "chrome", { fetcher });
  await fresh.upload(blob, job, save);
  assert.equal(job.status, "complete");
  assert.equal(creates, 1); assert.equal(generated, 1);
  await fresh.upload(blob, job, save);
  assert.equal(creates, 1);
});

test("HTTP 403 API belum aktif dibedakan dari izin folder, tanpa menyimpan respons/token mentah", async () => {
  const api = fakeChrome(); await token(api);
  for (const payload of [
    { error: { errors: [{ reason: "accessNotConfigured" }], message: "PRIVATE_SENTINEL" } },
    { error: { status: "PERMISSION_DENIED", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", metadata: { service: "drive.googleapis.com", consumer: "PRIVATE_SENTINEL" } }] } }
  ]) {
    const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => response(payload, 403) });
    await assert.rejects(drive.checkFolder(folder), error => {
      assert.match(error.message, /HTTP 403/);
      assert.match(error.message, /Google Drive API belum diaktifkan/);
      assert.match(error.message, /Enable/);
      assert.doesNotMatch(error.message, /PRIVATE_SENTINEL|TEST-SECRET|Periksa akun Google dan izin folder/);
      return true;
    });
    assert.equal(await drive.token(), "TEST-SECRET");
  }
  assert.doesNotMatch(JSON.stringify(await api.storage.local.get(null)), /PRIVATE_SENTINEL|TEST-SECRET/);
});

test("HTTP 403 membedakan izin OAuth, izin file, dan kebijakan Workspace", async () => {
  const api = fakeChrome(); await token(api);
  for (const [reason, expected] of [
    ["insufficientPermissions", /Izin OAuth.*Putuskan Google/],
    ["ACCESS_TOKEN_SCOPE_INSUFFICIENT", /Izin OAuth.*Putuskan Google/],
    ["insufficientFilePermissions", /izin Editor folder/],
    ["domainPolicy", /administrator akun/]
  ]) {
    const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => response({ error: { details: [{ reason }] } }, 403) });
    await assert.rejects(drive.checkFolder(folder), expected);
  }
});

test("batas API/Drive penuh dilaporkan tanpa menebak masalah izin folder", async () => {
  const api = fakeChrome(); await token(api);
  for (const [status, reason, expected] of [
    [429, null, /Batas penggunaan.*kuota pulih/],
    [403, "userRateLimitExceeded", /Batas penggunaan/],
    [403, "storageQuotaExceeded", /Penyimpanan akun Google Drive penuh/]
  ]) {
    const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => response({ error: { errors: [{ reason }] } }, status) });
    await assert.rejects(drive.generateId(), expected);
  }
});

test("error Drive non-JSON/tidak dikenal tetap aman dan tidak mengaku tahu penyebab 403", async () => {
  const api = fakeChrome(); await token(api);
  for (const fetcher of [
    async () => new Response("<html>PRIVATE_SENTINEL</html>", { status: 403 }),
    async () => response({ error: { message: "PRIVATE_SENTINEL", errors: [{ reason: "PRIVATE_SENTINEL" }] } }, 403),
    async () => response(null, 403)
  ]) {
    const drive = new DriveClient(api, CONFIG, "chrome", { fetcher });
    await assert.rejects(drive.checkFolder(folder), error => {
      assert.match(error.message, /HTTP 403/);
      assert.match(error.message, /Periksa apakah Google Drive API aktif/);
      assert.doesNotMatch(error.message, /PRIVATE_SENTINEL|belum diaktifkan/);
      return true;
    });
  }
});

test("diagnosis 403 saat melanjutkan upload mempertahankan file ID, URL sesi, dan offset retry", async () => {
  const api = fakeChrome(); await token(api);
  const job = { id: "retry403", file_id: "remote403", folder, size: 4, status: "uploading", offset: 2, upload_url: "https://www.googleapis.com/upload/drive/v3/files?upload_id=retained" };
  const before = clone(job); const saved = [];
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async (_url, init) => init.method === "PUT"
    ? response({ error: { details: [{ reason: "SERVICE_DISABLED" }] } }, 403)
    : response({}, 404) });
  await assert.rejects(drive.upload(new Blob(["DATA"]), job, async value => saved.push(clone(value))), /Google Drive API belum diaktifkan/);
  assert.deepEqual(job, before);
  assert.equal(saved.length, 0);
  assert.equal(await drive.token(), "TEST-SECRET");
});

test("konfirmasi upload yang hilang dipulihkan lewat file ID; token kedaluwarsa tidak menghapus data", async () => {
  const api = fakeChrome(); await token(api);
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => response({ id: "known", size: "3", parents: [folder.id] }) });
  const job = { id: "j", file_id: "known", size: 3, folder, status: "error" };
  await drive.upload(new Blob(["abc"]), job, async () => {});
  assert.equal(job.status, "complete");
  const denied = new DriveClient(api, CONFIG, "chrome", { fetcher: async () => response({}, 401) });
  await assert.rejects(denied.checkFolder(folder), /kedaluwarsa/);
  await assert.rejects(drive.token(), /Hubungkan kembali/);
  assert.equal(job.file_id, "known");
  assert.throws(() => drive.validUploadUrl("https://evil.test/upload/drive/"), /tidak valid/);
});

test("file lengkap tanpa parents dikonfirmasi dari folder tujuan tanpa upload duplikat", async () => {
  const api = fakeChrome(); await token(api); let writes = 0;
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async (address, init = {}) => {
    if (init.method) writes++;
    const url = new URL(address);
    if (url.searchParams.has("q")) {
      assert.ok(url.searchParams.get("q").includes(`'${folder.id}' in parents`));
      return response({ files: [{ id: "known", name: "log.json", size: "3" }] });
    }
    return response({ id: "known", size: "3" });
  } });
  const job = { id: "j", file_id: "known", name: "log.json", size: 3, folder, status: "error" };
  await drive.upload(new Blob(["abc"]), job, async () => {});
  assert.equal(job.status, "complete"); assert.equal(writes, 0);
});

test("seluruh monitor diterima; window/tab/sumber tak diketahui ditolak dan semua track dihentikan", () => {
  const good = streamOf(); assert.equal(requireMonitor(good), good.track);
  const firefox = streamOf({ mediaSource: "screen" }); assert.equal(requireMonitor(firefox), firefox.track);
  for (const settings of [{ displaySurface: "window" }, { displaySurface: "browser" }, {}, { displaySurface: "window", mediaSource: "screen" }]) {
    const bad = streamOf(settings); assert.throws(() => requireMonitor(bad), /Seluruh layar/); assert.equal(bad.track.stopped, true);
  }
});

test("video disimpan bertahap; stop menunggu final chunk dan mengakhiri track, metadata masuk JSON/CSV", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true);
  const store = new MemoryMedia(); const stream = streamOf();
  const screen = new ScreenRecorder(store, CONFIG, { Recorder: FakeMediaRecorder, estimate: async () => ({}), note: (action, item) => recorder.screenEvent(id, action, item) });
  await screen.start(stream, { id }, "test");
  screen.media.chunk("one"); screen.media.chunk("two");
  await screen.stop("session_ended");
  const [row] = await store.all();
  assert.equal(row.state, "complete"); assert.equal(row.chunk_count, 3); assert.equal(await (await store.blob(row.id)).text(), "onetwoEND");
  assert.equal(stream.track.stopped, true); assert.equal(screen.active, false);
  await recorder.finish();
  const session = await recorder.current();
  assert.equal(session.screen_recordings[0].state, "complete");
  assert.ok(session.events.some(event => event.type === "screen_recording_started"));
  assert.ok(session.events.some(event => event.type === "screen_recording_stopped"));
});

test("batas video menghentikan rekaman dengan peringatan, mempertahankan chunk lama dan log tetap aktif", async () => {
  const store = new MemoryMedia(); const notes = []; const warnings = [];
  const screen = new ScreenRecorder(store, { ...CONFIG, videoBudgetBytes: 5 }, { Recorder: FakeMediaRecorder, estimate: async () => ({}), note: async (...args) => notes.push(args), onChange: error => warnings.push(error) });
  await screen.start(streamOf(), { id: "s" }, "test");
  screen.media.chunk("1234"); await screen.pending;
  screen.media.chunk("123456");
  await screen.stopped;
  const [row] = await store.all();
  assert.equal(row.state, "interrupted"); assert.equal(await (await store.blob(row.id)).text(), "1234");
  assert.match(row.error, /Batas penyimpanan/); assert.ok(warnings.some(Boolean));
  assert.equal(notes.at(-1)[0], "interrupted");
});

test("metadata started gagal disimpan: track berhenti dan video tidak tertinggal dengan status recording", async () => {
  const store = new MemoryMedia(); const stream = streamOf();
  const screen = new ScreenRecorder(store, CONFIG, { Recorder: FakeMediaRecorder, estimate: async () => ({}), note: async action => { if (action === "started") throw new Error("Log full"); } });
  await assert.rejects(screen.start(stream, { id: "s" }, "test"), /Log full/);
  assert.equal(stream.track.stopped, true); assert.equal((await store.all())[0].state, "interrupted"); assert.equal(screen.active, false);
});

test("upload manager mengirim JSON/CSV/video, menjaga antrean saat gagal, retry hanya file belum selesai", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia();
  await store.put({ id: "v1", session_id: id, state: "complete", name: "record.webm", bytes: 5, chunk_count: 1, mime: "video/webm" });
  store.chunks.set("v1", [new Blob(["VIDEO"])]);
  let fail = true; const calls = [];
  const drive = { checkFolder: async () => folder, ensureParticipantFolder: async () => ({ ...folder, id: "participant123" }), upload: async (blob, job, save) => {
    calls.push(job.asset); job.file_id ||= `remote-${job.asset}`;
    if (job.asset === "video:v1" && fail) throw new Error("Offline");
    if (job.asset === "json") assert.equal(JSON.parse(await blob.text()).session_id, id);
    job.status = "complete"; await save(job); return job;
  } };
  const manager = new UploadManager(store, drive, { session: () => recorder.session(id) });
  await assert.rejects(manager.send(id, folder), /1 file belum terkirim/);
  assert.equal((await store.get(`${id}:${folder.id}:video:v1`, "uploads")).status, "error");
  assert.equal((await store.blob("v1")).size, 5);
  fail = false; await manager.send(id, folder);
  assert.deepEqual(calls, ["json", "csv", "video:v1", "video:v1"]);
  assert.equal((await store.all("uploads")).every(job => job.status === "complete"), true);
});

test("Firefox: menolak transmisi jika izin opsional dicabut", async () => {
  const api = fakeChrome(); await token(api); api.permissions.contains = async () => false;
  let requested = false;
  const drive = new DriveClient(api, CONFIG, "firefox", { fetcher: async () => { requested = true; return response({}); } });
  await assert.rejects(drive.checkFolder(folder), /Izin pengiriman data Firefox dicabut/);
  assert.equal(requested, false);
});

test("pesan background: Drive opsional, ekspor tanpa kode sesudah akhir, target media disaring", async () => {
  const api = fakeChrome(); globalThis.chrome = api;
  try {
    await import("../extension/background.js?drive-optional");
    const request = data => new Promise(resolve => api.runtime.onMessage.listeners[0](data, { id: api.runtime.id, url: api.runtime.getURL("popup.html") }, resolve));
    const start = await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION });
    assert.equal(start.ok, true);
    assert.equal((await request({ type: "SESSION_FOR_UPLOAD", id: start.value })).ok, false);
    assert.equal((await request({ type: "FINISH" })).ok, true);
    assert.equal((await request({ type: "SESSION_FOR_UPLOAD", id: start.value })).value.status, "ended");
    assert.equal(api.runtime.onMessage.listeners[0]({ target: "media-host", type: "STOP_SCREEN" }, { id: api.runtime.id, url: api.runtime.getURL("offscreen.html") }, () => {}), false);
    assert.equal(api.downloadMap.size, 2);
  } finally { delete globalThis.chrome; }
});


test("offline sebelum upload: semua aset antrean persisten dan task tetap pending, lalu pulih", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia(); let offline = true;
  const drive = { checkFolder: async () => { if (offline) throw new Error("Offline"); return folder; }, ensureParticipantFolder: async () => ({ ...folder, id: "participant123" }), upload: async (_blob, job, save) => { job.status = "complete"; await save(job); } };
  const manager = new UploadManager(store, drive, { session: () => recorder.session(id) });
  await assert.rejects(manager.send(id, folder), /Offline/);
  assert.equal((await store.all("uploads")).length, 2);
  assert.ok((await store.all("uploads")).every(row => row.status === "error"));
  assert.equal((await store.get(id, "tasks")).status, "pending");
  offline = false; await manager.send(id, folder);
  assert.equal((await store.get(id, "tasks")).status, "complete");
});

test("finalisasi metadata video gagal: stream tetap berhenti, log menyatakan interupsi, blob dipertahankan", async () => {
  const store = new MemoryMedia(); const stream = streamOf(); const notes = [];
  const screen = new ScreenRecorder(store, CONFIG, { Recorder: FakeMediaRecorder, estimate: async () => ({}), note: async (action, row) => notes.push([action, row.state]) });
  await screen.start(stream, { id: "s" }, "test");
  screen.media.chunk("SAVED"); await screen.pending;
  const update = store.update.bind(store);
  store.update = async (...args) => { if (screen.media.state === "inactive") throw new Error("Disk full"); return update(...args); };
  await screen.stop();
  assert.equal(stream.track.stopped, true);
  assert.equal(screen.active, false);
  assert.deepEqual(notes.at(-1), ["interrupted", "interrupted"]);
  assert.equal(await (await store.blob((await store.all())[0].id)).text(), "SAVEDEND");
  assert.match(screen.error.message, /Finalisasi video gagal/);
});

test("kegagalan OAuth menunjukkan redirect URI persis yang dikirim, tanpa membocorkan error/token mentah", async () => {
  const api = fakeChrome();
  const redirect = "https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/";
  let requested;
  api.identity = { getRedirectURL: () => redirect, launchWebAuthFlow: async ({ url }) => {
    requested = new URL(url).searchParams.get("redirect_uri");
    throw new Error("Provider error with access_token=PRIVATE_SENTINEL");
  } };
  const settings = { drive: { chrome: { clientId: "test-client.apps.googleusercontent.com", redirectUri: "" } } };
  const drive = new DriveClient(api, settings, "chrome");
  await assert.rejects(drive.connect({ folder }), error => {
    assert.match(error.message, /Authorized redirect URIs/);
    assert.match(error.message, /redirect_uri_mismatch/);
    assert.ok(error.message.includes(redirect));
    assert.doesNotMatch(error.message, /PRIVATE_SENTINEL|access_token=/);
    return true;
  });
  assert.equal(requested, oauthRedirect(api, "chrome", settings));
  assert.equal(requested.endsWith("/"), true);
  assert.equal((await api.storage.session.get("uts:drive-token"))["uts:drive-token"], undefined);
});
