import test from "node:test";
import assert from "node:assert/strict";
import { DriveClient } from "../extension/lib/drive.js";
import { fakeChrome, fixture, identity } from "./fake-chrome.js";
import { MemoryMedia } from "./media-fixture.js";
import { UploadManager } from "../extension/lib/upload-manager.js";
import { authorize, cleanupProbe, runProbe, needsProbeCleanup, REQUESTED_SCOPES, FILE_SCOPE, APPFOLDER_SCOPE } from "../extension/lib/drive-scope-probe.js";

const folder = { id: "examiner_folder", resourceKey: "resource_key" };
const token = { accessToken: "DUMMY-TOKEN-DO-NOT-EXPORT", expiresAt: 10000000, grantedScopes: REQUESTED_SCOPES };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
function auth(reply = value => value) {
  let requested;
  const launch = async options => {
    requested = new URL(options.url);
    const returned = new URL(requested.searchParams.get("redirect_uri"));
    returned.hash = new URLSearchParams({ state: requested.searchParams.get("state"), access_token: token.accessToken, token_type: "Bearer", expires_in: "3600", scope: REQUESTED_SCOPES.join(" ") }).toString();
    return reply(returned).href;
  };
  return { launch, request: () => requested, options: { clientId: "123-dummy.apps.googleusercontent.com", redirectUri: "https://test.chromiumapp.org/", now: () => 1000, uuid: () => "state" } };
}

test("probe requests file + appfolder, no full Drive, Picker, old grants, or token persistence", async () => {
  const fixture = auth();
  const result = await authorize({ ...fixture.options, launch: fixture.launch });
  assert.deepEqual(result.grantedScopes, REQUESTED_SCOPES);
  assert.equal(fixture.request().searchParams.get("scope"), REQUESTED_SCOPES.join(" "));
  assert.equal(fixture.request().searchParams.get("include_granted_scopes"), "false");
  assert.equal(fixture.request().searchParams.has("trigger_onepick"), false);
  assert.equal(fixture.request().searchParams.has("file_ids"), false);
  assert.equal(fixture.request().searchParams.get("prompt"), "consent select_account");
});

test("Google's appdata alias is accepted for appfolder", async () => {
  const fixture = auth(url => {
    const params = new URLSearchParams(url.hash.slice(1));
    params.set("scope", `https://www.googleapis.com/auth/drive.appdata ${FILE_SCOPE}`); url.hash = params.toString(); return url;
  });
  assert.equal((await authorize({ ...fixture.options, launch: fixture.launch })).grantedScopes.length, 2);
});

for (const scopes of [FILE_SCOPE, APPFOLDER_SCOPE, "https://www.googleapis.com/auth/drive", `${REQUESTED_SCOPES.join(" ")} https://www.googleapis.com/auth/drive`]) {
  test(`probe rejects a token with incomplete or broader scopes: ${scopes}`, async () => {
    const fixture = auth(url => { const params = new URLSearchParams(url.hash.slice(1)); params.set("scope", scopes); url.hash = params.toString(); return url; });
    await assert.rejects(authorize({ ...fixture.options, launch: fixture.launch }), { code: "scope_mismatch" });
  });
}

for (const change of [url => { url.hostname = "foreign.chromiumapp.org"; }, url => { url.searchParams.set("state", "duplicate"); }]) {
  test("foreign or ambiguous OAuth callbacks fail closed", async () => {
    const fixture = auth(url => { change(url); return url; });
    await assert.rejects(authorize({ ...fixture.options, launch: fixture.launch }), { code: "callback_mismatch" });
  });
}

const invoke = (fetcher, extra = {}) => runProbe({ token, folder, fetcher, now: () => 1000, uuid: () => "unique-run", ...extra });
const readable = canAdd => json({ id: folder.id, mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: canAdd } });
test("appdata access succeeding does not claim access to the examiner's destination", async () => {
  const calls = [];
  const result = await invoke(async (url, init) => {
    calls.push({ url: new URL(url), init });
    assert.equal(init.headers.Authorization, `Bearer ${token.accessToken}`);
    if (url.includes("spaces=appDataFolder")) return json({ kind: "drive#fileList" });
    return json({ error: { errors: [{ reason: "notFound" }, { reason: "PRIVATE" }], message: token.accessToken } }, 404);
  });
  assert.equal(result.steps.find(step => step.step === "appdata_access").ok, true);
  assert.equal(result.steps.find(step => step.step === "destination_metadata").status, 404);
  assert.deepEqual(result.steps.find(step => step.step === "destination_metadata").reasons, ["notFound"]);
  assert.equal(result.steps.find(step => step.step === "destination_create_folder").status, 404);
  assert.equal(result.steps.find(step => step.step === "destination_upload").status, 404);
  assert.equal(result.conclusion, "destination_not_verified");
  assert.equal(result.picker_used, false);
  assert.doesNotMatch(JSON.stringify(result), /DUMMY-TOKEN|access_token|Authorization/);
  for (const { url, init } of calls.filter(call => call.init.method === "POST")) {
    assert.match(init.body, /examiner_folder/);
    assert.doesNotMatch(init.body, /appDataFolder|"root"/);
    assert.ok(url.hostname === "www.googleapis.com");
  }
});

function successFlow(metadata, folderStatus = 200) {
  let content, fileInfo, folderInfo;
  return async (url, init) => {
    if (url.includes("spaces=appDataFolder")) return json({ kind: "drive#fileList" });
    if (url.includes(`/files/${folder.id}?`)) return metadata();
    if (init.method === "PATCH") {
      const item = url.includes("/created_folder?") ? folderInfo : fileInfo;
      item.trashed = true; return json({ id: item.id, trashed: true });
    }
    if (new URL(url).searchParams.has("q")) return json({ files: fileInfo && !fileInfo.trashed ? [fileInfo] : [] });
    if (init.method === "POST" && !url.includes("uploadType")) {
      if (folderStatus !== 200) return json({}, folderStatus);
      const value = JSON.parse(init.body); folderInfo = { ...value, id: "created_folder" }; return json(folderInfo);
    }
    if (url.includes("uploadType=multipart")) {
      const parts = init.body.split(/\r\n--probe_[^\r]+/);
      const info = JSON.parse(parts[0].split("\r\n\r\n")[1]);
      content = parts[1].split("\r\n\r\n")[1];
      fileInfo = { ...info, id: "created_file" }; return json(fileInfo);
    }
    if (url.includes("/files/created_file?alt=media")) return new Response(content);
    if (url.includes("/files/created_file?")) return json(fileInfo);
    if (url.includes("/files/created_folder?")) return json(folderInfo);
    throw new Error("Unexpected request");
  };
}

test("metadata 404 does not skip testing actual folder creation/upload/readback", async () => {
  const result = await invoke(successFlow(() => json({}, 404)));
  assert.equal(result.conclusion, "destination_flow_verified");
  assert.equal(result.created_items.length, 2);
  assert.equal(result.created_items[0].parent_id, folder.id);
  assert.equal(result.created_items[1].parent_id, "created_folder");
  assert.equal(result.steps.find(step => step.step === "dummy_readback").verified, true);
  assert.equal(result.cleanup.state, "complete");
});

test("direct-upload-only success is distinguished from complete subfolder support", async () => {
  const result = await invoke(successFlow(() => json({}, 404), 403));
  assert.equal(result.conclusion, "direct_upload_only");
  assert.equal(result.created_items.length, 1);
  assert.equal(result.created_items[0].parent_id, folder.id);
});

test("known Viewer/nonfolder prevents mutation and still finalizes report", async () => {
  let calls = 0;
  const result = await invoke(async url => { calls++; return url.includes("spaces=") ? json({}) : readable(false); });
  assert.equal(result.conclusion, "destination_not_writable");
  assert.equal(calls, 2); assert.ok(result.finished_at);
});

test("network failure during create does not retry or fall back to another destination", async () => {
  let calls = 0;
  const result = await invoke(async url => {
    calls++; if (url.includes("spaces=")) return json({});
    if (url.includes(`/files/${folder.id}?`)) return json({}, 404);
    throw Error(`PRIVATE-SENTINEL ${token.accessToken}`);
  });
  assert.equal(calls, 3);
  assert.equal(result.conclusion, "unknown_check_destination_before_retry");
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE-SENTINEL|DUMMY-TOKEN/);
});

test("wrong returned parent after write is inconclusive, never a successful submission", async () => {
  const result = await invoke(async url => {
    if (url.includes("spaces=")) return json({});
    if (url.includes(`/files/${folder.id}?`)) return readable(true);
    return json({ id: "created_folder", name: "catatan-ujianku-scope-test-unique-run-folder", mimeType: "application/vnd.google-apps.folder", parents: ["wrong_folder"] });
  });
  assert.equal(result.error, "write_unconfirmed");
  assert.equal(result.conclusion, "unknown_check_destination_before_retry");
  assert.equal(result.created_items[0].id, "created_folder");
  assert.equal(result.created_items[0].verified, false);
});

function hiddenParentFlow() {
  let folderInfo, fileInfo, content;
  return async (url, init) => {
    const parsed = new URL(url);
    if (parsed.searchParams.has("spaces")) return json({ kind: "drive#fileList" });
    if (parsed.pathname.endsWith(`/files/${folder.id}`)) return json({}, 404);
    if (init.method === "PATCH") {
      const item = parsed.pathname.endsWith("created_folder") ? folderInfo : fileInfo;
      item.trashed = true; return json({ id: item.id, trashed: true });
    }
    if (parsed.searchParams.has("q")) {
      const q = parsed.searchParams.get("q");
      if (!q.includes("name =")) return json({ files: fileInfo && !fileInfo.trashed ? [fileInfo] : [] });
      const item = q.includes("created_folder") ? fileInfo : folderInfo;
      return json({ files: item ? [item] : [] });
    }
    if (parsed.pathname.endsWith("/files/created_folder")) return json(folderInfo);
    if (parsed.pathname.endsWith("/files/created_file")) return parsed.searchParams.get("alt") === "media" ? new Response(content) : json(fileInfo);
    if (parsed.searchParams.get("uploadType") === "multipart") {
      const parts = init.body.split(/\r\n--probe_[^\r]+/);
      const info = JSON.parse(parts[0].split("\r\n\r\n")[1]);
      content = parts[1].split("\r\n\r\n")[1];
      fileInfo = { id: "created_file", name: info.name, mimeType: info.mimeType };
      return json(fileInfo);
    }
    if (init.method === "POST") {
      const info = JSON.parse(init.body);
      folderInfo = { id: "created_folder", name: info.name, mimeType: info.mimeType };
      return json(folderInfo);
    }
    throw Error("Unexpected test request");
  };
}

test("missing parents is verified by reading created items and querying the exact destination", async () => {
  const result = await invoke(hiddenParentFlow());
  assert.equal(result.conclusion, "destination_flow_verified");
  assert.ok(result.steps.some(step => step.step === "folder_parent_query" && step.ok));
  assert.ok(result.steps.some(step => step.step === "file_parent_query" && step.ok));
  assert.equal(result.created_items.length, 2);
  assert.ok(result.created_items.every(item => item.verified));
  assert.ok(result.created_items.every(item => item.cleanup?.state === "trashed"));
});

test("empty parent query does not confirm a created folder with hidden parents", async () => {
  const success = hiddenParentFlow();
  const result = await invoke((url, init) => new URL(url).searchParams.has("q") ? json({ files: [] }) : success(url, init));
  assert.equal(result.error, "write_unconfirmed");
  assert.equal(result.created_items[0].id, "created_folder");
  assert.equal(result.created_items[0].verified, false);
  assert.equal(result.steps.some(step => step.step === "destination_upload"), false);
});

for (const family of ["chrome", "firefox"]) test(`${family}: popup connection uses the scope pair, no Picker, and verifies the shared folder by upload`, async () => {
  const api = fakeChrome({ language: "en" });
  const fixture = auth(); api.identity = { getRedirectURL: () => "https://test.chromiumapp.org/", launchWebAuthFlow: fixture.launch };
  const config = { drive: { scopeTest: true, [family]: { clientId: "123-dummy.apps.googleusercontent.com" } } };
  const drive = new DriveClient(api, config, family, { fetcher: hiddenParentFlow() });
  const checked = await drive.connectFolder(folder, { requestConsent: false });
  assert.equal(checked.id, folder.id);
  assert.equal(checked.verified_by_upload, true);
  assert.equal(fixture.request().searchParams.get("scope"), REQUESTED_SCOPES.join(" "));
  assert.equal(fixture.request().searchParams.has("trigger_onepick"), false);
  const report = (await api.storage.local.get("uts:drive-scope-probe:last-report"))["uts:drive-scope-probe:last-report"];
  assert.equal(report.conclusion, "destination_flow_verified");
  assert.doesNotMatch(JSON.stringify(report), /DUMMY-TOKEN/);
  assert.equal((await drive.checkFolder(checked, { forUpload: true })).id, folder.id);
  await assert.rejects(drive.checkFolder({ ...checked, verified_by_upload: false }, { forUpload: true }));
  await assert.rejects(drive.checkFolder(checked));
});

test("background uploader cannot bypass an expired/revoked token using old write proof", async () => {
  const api = fakeChrome();
  await api.storage.session.set({ "uts:drive-token": { access_token: "DUMMY", scope: REQUESTED_SCOPES.join(" "), expires_at: Date.now() + 3600000 } });
  const drive = new DriveClient(api, { drive: { scopeTest: true } }, "chrome", { fetcher: async () => json({}, 401) });
  await assert.rejects(drive.checkFolder({ ...folder, verified_by_upload: true }, { forUpload: true }), { code: "DRIVE_AUTH_EXPIRED" });
  await assert.rejects(drive.token());
});

test("exam JSON/CSV/video can use a write-verified parent with unreadable metadata, without duplicate retry", async () => {
  const { recorder } = await fixture();
  const sessionId = await recorder.start(identity, true); await recorder.finish();
  const api = fakeChrome();
  await api.storage.session.set({ "uts:drive-token": { access_token: "DUMMY", scope: REQUESTED_SCOPES.join(" "), expires_at: Date.now() + 3600000 } });
  const remote = new Map(), contents = new Map(), parentIds = new Map();
  let sequence = 0, writes = 0;
  const fetcher = async (raw, init) => {
    const url = new URL(raw), q = url.searchParams.get("q");
    if (url.pathname.endsWith("/files/generateIds")) return json({ ids: [`remote_${++sequence}`] });
    if (q) {
      const parent = q.match(/^'([^']+)' in parents/)?.[1], name = q.match(/name = '([^']+)'/)?.[1];
      return json({ files: [...remote.values()].filter(item => parentIds.get(item.id) === parent && item.name === name) });
    }
    if (url.pathname.includes("/resumable/")) {
      const id = url.pathname.split("/").at(-1); writes++;
      contents.set(id, await init.body.text());
      return json({ id });
    }
    if (init.method === "POST") {
      const body = JSON.parse(init.body);
      assert.ok([folder.id, "remote_1"].includes(body.parents[0]));
      parentIds.set(body.id, body.parents[0]); writes++;
      remote.set(body.id, { id: body.id, name: body.name, mimeType: body.mimeType,
        capabilities: { canAddChildren: body.mimeType === "application/vnd.google-apps.folder" }, size: init.headers["X-Upload-Content-Length"] });
      return url.searchParams.get("uploadType") === "resumable"
        ? new Response(null, { status: 200, headers: { Location: `https://www.googleapis.com/upload/drive/v3/resumable/${body.id}` } }) : json({ id: body.id });
    }
    const id = url.pathname.split("/").at(-1);
    return remote.has(id) ? json(remote.get(id)) : json({}, 404);
  };
  const drive = new DriveClient(api, { drive: { scopeTest: true } }, "chrome", { fetcher });
  const store = new MemoryMedia();
  await store.put({ id: "video1", session_id: sessionId, state: "complete", name: "dummy.webm", bytes: 5 });
  store.chunks.set("video1", [new Blob(["VIDEO"])]);
  const manager = new UploadManager(store, drive, { session: id => recorder.session(id) });
  const destination = { ...folder, verified_by_upload: true };
  assert.equal(await manager.send(sessionId, destination), 3);
  assert.equal((await store.all("uploads")).every(job => job.status === "complete" && job.root_folder.id === folder.id && job.folder.id === "remote_1"), true);
  const jsonAsset = [...remote.values()].find(item => item.name.endsWith(".json"));
  assert.equal(JSON.parse(contents.get(jsonAsset.id)).session_id, sessionId);
  assert.ok([...contents.values()].includes("VIDEO"));
  const previousWrites = writes;
  assert.equal(await manager.send(sessionId, destination), 3);
  assert.equal(writes, previousWrites);
});

const pendingProof = async () => {
  const report = await invoke(hiddenParentFlow());
  delete report.cleanup;
  for (const item of report.created_items) delete item.cleanup;
  return report;
};
const cleanupResponse = (url, init) => init.method === "PATCH"
  ? json({ id: new URL(url).pathname.split("/").at(-1), trashed: true }) : json({ files: [] });

test("dummy cleanup happens after verified readback, file before folder, with PATCH only", async () => {
  const flow = hiddenParentFlow(), calls = [];
  const result = await invoke(async (url, init) => { calls.push({ url, init }); return flow(url, init); });
  const changes = calls.filter(call => call.init.method === "PATCH");
  assert.deepEqual(changes.map(call => new URL(call.url).pathname.split("/").at(-1)), ["created_file", "created_folder"]);
  assert.ok(changes.every(call => JSON.parse(call.init.body).trashed === true));
  assert.ok(calls.findIndex(call => call.url.includes("alt=media")) < calls.findIndex(call => call.init.method === "PATCH"));
  assert.equal(calls.some(call => call.init.method === "DELETE" || (call.init.method === "PATCH" && call.url.includes(`/files/${folder.id}?`))), false);
  assert.equal(result.cleanup.state, "complete");
  assert.equal(needsProbeCleanup(result), false);
});

test("failed readback never cleans up or claims the connection is ready", async () => {
  const flow = hiddenParentFlow(), writes = [];
  const report = await invoke((url, init) => {
    if (init.method === "PATCH") writes.push(url);
    return url.includes("alt=media") ? new Response("WRONG CONTENT") : flow(url, init);
  });
  assert.equal(report.conclusion, "destination_not_verified");
  assert.equal(report.cleanup, undefined);
  assert.deepEqual(writes, []);
});

test("cleanup denied or offline stays pending, preserves IDs, and does not trash the parent folder", async () => {
  for (const network of [false, true]) {
    const report = await pendingProof(), calls = [];
    await cleanupProbe({ report, token, fetcher: async (url, init) => {
      calls.push({ url, init });
      if (network) throw Error("PRIVATE-SENTINEL DUMMY-TOKEN");
      return json({ error: { errors: [{ reason: "insufficientFilePermissions" }], message: "PRIVATE-SENTINEL" } }, 403);
    } });
    assert.equal(report.conclusion, "destination_flow_verified");
    assert.equal(report.cleanup.state, "pending");
    assert.equal(calls.length, 1);
    assert.ok(calls[0].url.includes("created_file"));
    assert.equal(report.created_items.length, 2);
    assert.doesNotMatch(JSON.stringify(report), /PRIVATE-SENTINEL|DUMMY-TOKEN/);
  }
});

test("retry cleans the same recorded IDs without creating or uploading more dummy files", async () => {
  const report = await pendingProof(), changes = [];
  await cleanupProbe({ report, token, fetcher: async () => json({}, 503) });
  assert.equal(needsProbeCleanup(report), true);
  await cleanupProbe({ report, token, fetcher: async (url, init) => {
    if (init.method) { assert.equal(init.method, "PATCH"); changes.push(new URL(url).pathname.split("/").at(-1)); }
    return cleanupResponse(url, init);
  } });
  assert.equal(report.cleanup.state, "complete");
  assert.deepEqual(changes, ["created_file", "created_folder"]);
});

test("retry confirms a folder already trashed after a lost cleanup response", async () => {
  const report = await pendingProof();
  report.created_items.find(item => item.kind === "file").cleanup = { state: "trashed" };
  report.created_items.find(item => item.kind === "folder").cleanup = { state: "pending", error: "network_unknown" };
  const calls = [];
  await cleanupProbe({ report, token, fetcher: async (url, init) => {
    calls.push({ url, init }); return json({ id: "created_folder", trashed: true });
  } });
  assert.equal(report.cleanup.state, "complete");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, undefined);
});

test("a folder containing another visible file is retained", async () => {
  const report = await pendingProof(), patches = [];
  await cleanupProbe({ report, token, fetcher: async (url, init) => {
    if (init.method === "PATCH") { patches.push(url); return cleanupResponse(url, init); }
    return json({ files: [{ id: "unrelated_exam_file" }] });
  } });
  assert.equal(report.cleanup.state, "pending");
  assert.equal(patches.length, 1);
  assert.ok(patches[0].includes("created_file"));
  assert.equal(report.created_items.find(item => item.kind === "folder").cleanup.error, "cleanup_folder_not_empty");
});

test("HTTP 200 without trashed confirmation is checked again and never assumed clean", async () => {
  const report = await pendingProof(); let checks = 0;
  await cleanupProbe({ report, token, fetcher: async (url, init) => {
    if (!init.method) checks++;
    return json({ id: "created_file", trashed: false });
  } });
  assert.equal(checks, 1);
  assert.equal(report.cleanup.state, "pending");
  assert.equal(report.created_items.find(item => item.kind === "file").cleanup.error, "cleanup_unconfirmed");
});

test("cleanup rejects root IDs and unverified items without making requests", async () => {
  for (const alter of [report => { report.created_items[0].id = report.destination_id; }, report => { report.created_items[0].verified = false; }]) {
    const report = await pendingProof(); alter(report); let requests = 0;
    await assert.rejects(cleanupProbe({ report, token, fetcher: async () => { requests++; return json({}); } }), { code: "cleanup_invalid_proof" });
    assert.equal(requests, 0);
  }
});

test("connection remains unready if dummy trash is denied", async () => {
  const api = fakeChrome(), authFixture = auth();
  api.identity = { getRedirectURL: () => "https://test.chromiumapp.org/", launchWebAuthFlow: authFixture.launch };
  const config = { drive: { scopeTest: true, chrome: { clientId: "123-dummy.apps.googleusercontent.com" } } };
  const flow = hiddenParentFlow();
  const drive = new DriveClient(api, config, "chrome", { fetcher: (url, init) => init.method === "PATCH" ? json({}, 403) : flow(url, init) });
  await assert.rejects(drive.connectFolder(folder), { code: "DRIVE_CLEANUP_PENDING" });
  const report = (await api.storage.local.get("uts:drive-scope-probe:last-report"))["uts:drive-scope-probe:last-report"];
  assert.equal(report.cleanup.state, "pending");
});

test("a connection retry resumes persisted cleanup before attempting a new upload", async () => {
  const api = fakeChrome(), report = await pendingProof();
  await api.storage.local.set({ "uts:drive-scope-probe:last-report": report });
  await api.storage.session.set({ "uts:drive-token": { access_token: "DUMMY", expires_at: Date.now() + 3600000, scope: REQUESTED_SCOPES.join(" ") } });
  const calls = [];
  const drive = new DriveClient(api, { drive: { scopeTest: true } }, "chrome", { fetcher: async (url, init) => {
    calls.push({ url, init }); return json({}, 503);
  } });
  await assert.rejects(drive.connectFolder(folder), { code: "DRIVE_CLEANUP_PENDING" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, "PATCH");
  assert.ok(calls[0].url.includes("created_file"));
  assert.equal((await api.storage.local.get("uts:drive-scope-probe:last-report"))["uts:drive-scope-probe:last-report"].run_id, report.run_id);
});

test("cleanup 401 forgets the revoked token so the next connection can sign in again", async () => {
  const api = fakeChrome(), report = await pendingProof();
  await api.storage.local.set({ "uts:drive-scope-probe:last-report": report });
  await api.storage.session.set({ "uts:drive-token": { access_token: "DUMMY", expires_at: Date.now() + 3600000, scope: REQUESTED_SCOPES.join(" ") } });
  const drive = new DriveClient(api, { drive: { scopeTest: true } }, "chrome", { fetcher: async () => json({}, 401) });
  await assert.rejects(drive.connectFolder(folder), { code: "DRIVE_CLEANUP_PENDING" });
  assert.equal((await api.storage.session.get("uts:drive-token"))["uts:drive-token"], undefined);
});
