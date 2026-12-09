import test from "node:test";
import assert from "node:assert/strict";
import { authorize, runProbe, REQUESTED_SCOPES, FILE_SCOPE, APPFOLDER_SCOPE } from "../experiments/drive-scope-probe/core.js";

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
  let content;
  return async (url, init) => {
    if (url.includes("spaces=appDataFolder")) return json({ kind: "drive#fileList" });
    if (url.includes(`/files/${folder.id}?`)) return metadata();
    if (init.method === "POST" && !url.includes("uploadType")) {
      if (folderStatus !== 200) return json({}, folderStatus);
      const value = JSON.parse(init.body); return json({ ...value, id: "created_folder" });
    }
    if (url.includes("uploadType=multipart")) {
      const parts = init.body.split(/\r\n--probe_[^\r]+/);
      const info = JSON.parse(parts[0].split("\r\n\r\n")[1]);
      content = parts[1].split("\r\n\r\n")[1];
      return json({ ...info, id: "created_file" });
    }
    if (url.includes("/files/created_file?alt=media")) return new Response(content);
    throw new Error("Unexpected request");
  };
}

test("metadata 404 does not skip testing actual folder creation/upload/readback", async () => {
  const result = await invoke(successFlow(() => json({}, 404)));
  assert.equal(result.conclusion, "destination_flow_verified");
  assert.equal(result.created_items.length, 2);
  assert.equal(result.created_items[0].parent_id, folder.id);
  assert.equal(result.created_items[1].parent_id, "created_folder");
  assert.equal(result.steps.at(-1).verified, true);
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
});
