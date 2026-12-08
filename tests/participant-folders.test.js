import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { DriveClient, participantFolderName } from "../extension/lib/drive.js";
import { UploadManager } from "../extension/lib/upload-manager.js";
import { CONFIG } from "../extension/config.js";
import { fakeChrome, fixture, identity } from "./fake-chrome.js";
import { MemoryMedia } from "./media-fixture.js";

const MIME = "application/vnd.google-apps.folder";
const root = { id: "root123", name: "UTS", link: "https://drive.google.com/drive/folders/root123" };
const name = participantFolderName(identity);
const metadata = (id, folderName = name, parent = root.id) => ({ id, name: folderName, parents: [parent], mimeType: MIME, trashed: false, capabilities: { canAddChildren: true } });
const reply = (value, status = 200) => new Response(JSON.stringify(value), { status });

async function server() {
  const api = fakeChrome();
  await api.storage.session.set({ "uts:drive-token": { access_token: "TEST-ONLY", expires_at: Date.now() + 3600000, scope: "https://www.googleapis.com/auth/drive.file" } });
  const remote = new Map([[root.id, metadata(root.id, root.name, "myDrive")]]);
  const calls = [], uploaded = [];
  const state = { generated: 0, creates: 0, searches: 0, offline: false, loseAck: false, conflict: false, uploadFail: null, listPages: null };
  const drive = new DriveClient(api, CONFIG, "chrome", { fetcher: async (address, init = {}) => {
    const url = new URL(address); const method = init.method || "GET";
    calls.push({ url, method, headers: init.headers, body: init.body && JSON.parse(init.body) });
    if (state.offline) throw new Error("Offline");
    if (url.pathname.endsWith("/generateIds")) return reply({ ids: [`generated${++state.generated}`] });
    if (url.pathname === "/drive/v3/files" && method === "GET") {
      state.searches++;
      if (state.listPages) return reply(state.listPages.shift());
      const literal = url.searchParams.get("q").match(/ and name = '((?:\\.|[^'\\])*)'/)[1];
      const requestedName = literal.replace(/\\(['\\])/g, "$1");
      return reply({ files: [...remote.values()].filter(file => file.parents.includes(root.id) && file.name === requestedName && !file.trashed) });
    }
    if (url.pathname === "/drive/v3/files" && method === "POST") {
      const body = JSON.parse(init.body);
      assert.equal(body.mimeType, MIME); assert.deepEqual(body.parents, [root.id]);
      if (remote.has(body.id)) return reply({}, 409);
      state.creates++; remote.set(body.id, metadata(body.id, body.name, body.parents[0]));
      if (state.loseAck) { state.loseAck = false; throw new Error("Response lost after server committed"); }
      if (state.conflict) return reply({}, 409);
      return reply(remote.get(body.id));
    }
    const id = url.pathname.split("/").at(-1);
    return remote.has(id) ? reply(remote.get(id)) : reply({}, 404);
  } });
  // Hanya transport isi file disimulasikan; penentuan folder memakai DriveClient asli.
  drive.upload = async (blob, job, save) => {
    if (state.uploadFail === job.asset) throw new Error("File upload offline");
    assert.ok(remote.has(job.folder.id), "folder harus terkonfirmasi sebelum isi dikirim");
    job.file_id ||= `file-${job.id}`; job.offset = blob.size; job.status = "complete"; job.error = null;
    uploaded.push({ asset: job.asset, folder: job.folder.id, name: job.name, file_id: job.file_id });
    await save(job);
  };
  return { drive, state, remote, calls, uploaded };
}

test("nama folder berasal dari nama dan NIM sesi, mempertahankan Unicode dan membersihkan pemisah/kontrol", () => {
  assert.equal(participantFolderName({ nama: "  Éka\n Putri / Dewi ", nim: " 2026\\01 " }), "Éka Putri - Dewi - 2026-01");
  assert.equal(participantFolderName({ nama: "D'Angelo", nim: "001" }), "D'Angelo - 001");
  assert.throws(() => participantFolderName({ nama: "A", nim: "\n" }), /Nama lengkap dan ID/);
});

test("folder dibuat di bawah parent dengan ID dipersistenkan sebelum request create", async () => {
  const { drive, state, calls } = await server(); const saved = [];
  const result = await drive.ensureParticipantFolder(root, name, null, async item => { saved.push(structuredClone(item)); assert.equal(state.creates, item.state === "reserved" ? 0 : 1); });
  assert.equal(result.parent_id, root.id); assert.equal(result.name, name);
  assert.equal(result.id, saved[0].file_id); assert.equal(saved[0].state, "reserved"); assert.equal(saved[1].state, "ready");
  assert.equal(state.creates, 1);
  const create = calls.find(call => call.method === "POST");
  assert.deepEqual(create.body.parents, [root.id]); assert.equal(create.body.id, saved[0].file_id);
});

test("folder yang sudah ada dipakai tanpa create; pencarian dibatasi parent dan nama di-escape", async () => {
  const { drive, state, remote, calls } = await server();
  const label = "D'Angelo - 001"; remote.set("existing123", metadata("existing123", label));
  const result = await drive.ensureParticipantFolder({ ...root, resourceKey: "parent-key", driveId: "shared-drive123" }, label, null, async () => {});
  assert.equal(result.id, "existing123"); assert.equal(state.creates, 0); assert.equal(state.generated, 0);
  const search = calls.find(call => call.url.searchParams.has("q"));
  assert.match(search.url.searchParams.get("q"), /'root123' in parents/);
  assert.ok(search.url.searchParams.get("q").includes("name = 'D\\'Angelo - 001'"));
  assert.match(search.url.searchParams.get("q"), /trashed = false/);
  assert.equal(search.url.searchParams.get("corpora"), "drive"); assert.equal(search.url.searchParams.get("driveId"), "shared-drive123");
  assert.equal(search.headers["X-Goog-Drive-Resource-Keys"], "root123/parent-key");
});

test("pagination kosong dilanjutkan; hasil pencarian tidak lengkap tidak membuat folder baru", async () => {
  const { drive, state } = await server();
  state.listPages = [{ files: [], nextPageToken: "next" }, { files: [metadata("found123")] }];
  assert.equal((await drive.ensureParticipantFolder(root, name, null, async () => {})).id, "found123");
  assert.equal(state.searches, 2); assert.equal(state.creates, 0);
  state.listPages = [{ files: [], incompleteSearch: true }];
  await assert.rejects(drive.ensureParticipantFolder(root, name, null, async () => {}), /belum lengkap/);
  assert.equal(state.generated, 0);
});

test("respons create hilang: restart memakai ID reservasi dan tidak membuat folder ganda", async () => {
  const { drive, state } = await server(); let saved;
  const save = async value => { saved = structuredClone(value); };
  state.loseAck = true;
  await assert.rejects(drive.ensureParticipantFolder(root, name, null, save), /Koneksi Google Drive gagal/);
  assert.equal(saved.state, "reserved"); const id = saved.file_id;
  const next = new DriveClient(drive.api, CONFIG, "chrome", { fetcher: drive.fetcher });
  assert.equal((await next.ensureParticipantFolder(root, name, saved, save)).id, id);
  assert.equal(saved.state, "ready"); assert.equal(state.creates, 1); assert.equal(state.generated, 1);
});

test("gagal menyimpan reservasi tidak membuat folder; reservasi sebelum create dapat dilanjutkan", async () => {
  const { drive, state } = await server();
  await assert.rejects(drive.ensureParticipantFolder(root, name, null, async () => { throw new Error("Disk full"); }), /Disk full/);
  assert.equal(state.creates, 0);
  const result = await drive.ensureParticipantFolder(root, name, { file_id: "reserved123", state: "reserved" }, async () => {});
  assert.equal(result.id, "reserved123"); assert.equal(state.creates, 1); assert.equal(state.generated, 1);
});

test("409 create dikonfirmasi melalui ID yang sama sebelum upload", async () => {
  const { drive, state } = await server(); state.conflict = true;
  const result = await drive.ensureParticipantFolder(root, name, null, async () => {});
  assert.equal(result.id, "generated1"); assert.equal(state.creates, 1);
});

test("folder dipindah/read-only/trashed atau hilang tidak diganti dengan folder baru", async () => {
  for (const changed of [
    { parents: ["other-root"] }, { name: "Different person" }, { capabilities: { canAddChildren: false } }, { trashed: true }, null
  ]) {
    const { drive, state, remote } = await server();
    if (changed) remote.set("saved123", { ...metadata("saved123"), ...changed });
    await assert.rejects(drive.ensureParticipantFolder(root, name, { file_id: "saved123", state: "ready" }, async () => {}));
    assert.equal(state.creates, 0); assert.equal(state.generated, 0);
  }
});

test("parents yang dihilangkan provider diverifikasi lewat query induk, termasuk reservasi lama yang membuat folder kosong", async () => {
  const { drive, remote, state, calls } = await server();
  remote.set("saved123", metadata("saved123"));
  const original = drive.fetcher;
  drive.fetcher = async (url, init) => {
    const response = await original(url, init); const payload = await response.json();
    if (payload.id) delete payload.parents;
    for (const file of payload.files || []) delete file.parents;
    return reply(payload, response.status);
  };
  let saved;
  const destination = await drive.ensureParticipantFolder(root, name, { file_id: "saved123", state: "reserved" }, async value => { saved = value; });
  assert.equal(destination.id, "saved123"); assert.equal(saved.state, "ready"); assert.equal(state.creates, 0);
  assert.ok(calls.some(call => call.url.searchParams.get("q")?.includes("'root123' in parents")));
  assert.equal((await drive.ensureParticipantFolder(root, name, null, async () => {})).id, "saved123");
});

test("respons create hanya ID: folder dikonfirmasi via GET dan membership sebelum dipakai", async () => {
  const { drive, state } = await server(); const original = drive.fetcher;
  drive.fetcher = async (url, init) => {
    const response = await original(url, init); const payload = await response.json();
    if (init?.method === "POST") return reply({ id: payload.id });
    if (payload.id) delete payload.parents;
    for (const file of payload.files || []) delete file.parents;
    return reply(payload, response.status);
  };
  const destination = await drive.ensureParticipantFolder(root, name, null, async () => {});
  assert.equal(destination.id, "generated1"); assert.equal(state.creates, 1);
});

test("metadata induk hilang tidak menerima folder yang hanya ada pada induk lain", async () => {
  const { drive, remote, state } = await server();
  remote.set("saved123", metadata("saved123", name, "other-root"));
  const original = drive.fetcher;
  drive.fetcher = async (url, init) => {
    const response = await original(url, init); const payload = await response.json();
    if (payload.id) delete payload.parents;
    return reply(payload, response.status);
  };
  await assert.rejects(drive.ensureParticipantFolder(root, name, { file_id: "saved123", state: "ready" }, async () => {}), /parent/);
  assert.equal(state.creates, 0);
});

test("metadata nama/ID/type yang salah tetap ditolak meski parents tidak disertakan", async () => {
  const { drive, remote } = await server(); remote.set("saved123", metadata("saved123", "OTHER"));
  const original = drive.fetcher;
  drive.fetcher = async (url, init) => { const response = await original(url, init); const payload = await response.json(); if (payload.id) delete payload.parents; return reply(payload, response.status); };
  await assert.rejects(drive.ensureParticipantFolder(root, name, { file_id: "saved123", state: "ready" }, async () => {}), /name/);
});

test("JSON/CSV/video diarahkan ke satu folder peserta; retry dan sesi berikutnya memakai folder sama", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia(); const { drive, state, uploaded } = await server();
  await store.put({ id: "video1", session_id: id, state: "complete", name: "video.webm", bytes: 5 }); store.chunks.set("video1", [new Blob(["VIDEO"])]);
  state.uploadFail = "video:video1";
  const manager = new UploadManager(store, drive, { session: value => recorder.session(value) });
  await assert.rejects(manager.send(id, root), /1 file belum terkirim/);
  const [cache] = await store.all("participant_folders");
  assert.equal(cache.state, "ready"); assert.equal(state.creates, 1);
  assert.ok((await store.all("uploads")).every(job => job.folder.id === cache.file_id && job.root_folder.id === root.id));
  state.uploadFail = null;
  const restarted = new UploadManager(store, drive, { session: value => recorder.session(value) });
  await restarted.send(id, root);
  assert.deepEqual(uploaded.map(file => file.asset), ["json", "csv", "video:video1"]);
  const second = await recorder.start({ ...identity, kode_ujian: "UTS-OTHER" }, true); await recorder.finish();
  await restarted.send(second, root);
  assert.ok(uploaded.every(file => file.folder === cache.file_id)); assert.equal(state.creates, 1); assert.equal(state.searches, 1);
  assert.equal(new Set(uploaded.map(file => file.name)).size, 5);
});

test("folder gagal dibuat: seluruh aset tetap antre dan tidak ada upload ke root", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia(); const { drive, state, uploaded } = await server();
  state.loseAck = true;
  await assert.rejects(new UploadManager(store, drive, { session: value => recorder.session(value) }).send(id, root));
  assert.equal(uploaded.length, 0); assert.equal((await store.all("uploads")).length, 2);
  assert.ok((await store.all("uploads")).every(job => job.status === "error"));
  assert.equal((await store.get(id, "tasks")).status, "pending");
  await new UploadManager(store, drive, { session: value => recorder.session(value) }).send(id, root);
  assert.equal(state.creates, 1); assert.equal(uploaded.length, 2);
});

test("dua pengiriman bersamaan diserialkan sehingga folder dan file tidak ganda", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia(); const { drive, state, uploaded } = await server();
  const manager = new UploadManager(store, drive, { session: value => recorder.session(value) });
  await Promise.all([manager.send(id, root), manager.send(id, root)]);
  assert.equal(state.creates, 1); assert.equal(uploaded.length, 2);
});

test("NIM berbeda menghasilkan folder terpisah meskipun nama sama", async () => {
  const { recorder } = await fixture(); const first = await recorder.start(identity, true); await recorder.finish();
  const second = await recorder.start({ ...identity, nim: "NIM-OTHER" }, true); await recorder.finish();
  const store = new MemoryMedia(); const { drive, state } = await server();
  const manager = new UploadManager(store, drive, { session: value => recorder.session(value) });
  await manager.send(first, root);
  await manager.send(second, root);
  const folders = await store.all("participant_folders");
  assert.equal(folders.length, 2); assert.notEqual(folders[0].file_id, folders[1].file_id); assert.equal(state.creates, 2);
});

test("antrean versi lama yang sudah punya file remote tetap melanjutkan tujuan semula", async () => {
  const { recorder } = await fixture(); const id = await recorder.start(identity, true); await recorder.finish();
  const store = new MemoryMedia(); const { drive, state, uploaded } = await server();
  await store.put({ id: `${id}:${root.id}:json`, session_id: id, folder: root, asset: "json", file_id: "old-file", status: "complete" }, "uploads");
  await new UploadManager(store, drive, { session: value => recorder.session(value) }).send(id, root);
  assert.equal(state.creates, 0); assert.equal(uploaded.length, 1); assert.equal(uploaded[0].folder, root.id);
});
