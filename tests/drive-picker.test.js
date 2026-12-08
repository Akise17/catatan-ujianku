import test from "node:test";
import assert from "node:assert/strict";
import { DriveClient, DRIVE_SCOPE, DRIVE_SETTINGS, oauthRedirect, oauthLaunchFailure, parseFolderLink } from "../extension/lib/drive.js";
import { setLanguage } from "../extension/lib/i18n.js";
import { fakeChrome } from "./fake-chrome.js";

const folder = parseFolderLink("https://drive.google.com/drive/folders/exam_folder?resourcekey=resource_key");
const settings = { drive: { chrome: { clientId: "dummy.apps.googleusercontent.com" }, firefox: { clientId: "dummy.apps.googleusercontent.com" } } };
const tokenKey = "uts:drive-token";
function fixture(family = "chrome", reply = value => value) {
  const api = fakeChrome({ language: "en" });
  let requested;
  api.identity = {
    getRedirectURL: () => "https://dummy.chromiumapp.org/",
    launchWebAuthFlow: async ({ url, interactive }) => {
      assert.equal(interactive, true);
      requested = new URL(url);
      const result = new URL(requested.searchParams.get("redirect_uri"));
      const params = new URLSearchParams({ state: requested.searchParams.get("state"), access_token: "DUMMY-TOKEN", expires_in: "3600", token_type: "Bearer", scope: DRIVE_SCOPE });
      if (requested.searchParams.get("trigger_onepick") === "true") params.set("picked_file_ids", folder.id);
      result.hash = params.toString();
      return reply(result).href;
    }
  };
  return { api, drive: new DriveClient(api, settings, family), request: () => requested };
}

for (const family of ["chrome", "firefox"]) {
  test(`${family}: link folder opens Google's OAuth Picker using only drive.file`, async () => {
    const { api, drive, request } = fixture(family);
    await drive.connect({ folder, requestConsent: false });
    const url = request();
    assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
    assert.equal(url.searchParams.get("scope"), "https://www.googleapis.com/auth/drive.file");
    assert.equal(url.searchParams.get("include_granted_scopes"), "false");
    assert.equal(url.searchParams.get("trigger_onepick"), "true");
    assert.ok(url.searchParams.get("prompt").split(" ").includes("consent"));
    assert.equal(url.searchParams.has("file_ids"), false, "must select the folder itself, not open its empty contents");
    assert.equal(url.searchParams.get("allow_folder_selection"), "true");
    assert.equal(url.searchParams.get("allow_multiple"), "false");
    assert.equal(url.searchParams.get("mimetypes"), "application/vnd.google-apps.folder");
    assert.equal(url.searchParams.get("redirect_uri"), oauthRedirect(api, family, settings));
    assert.equal(url.searchParams.get("response_type"), "token");
    assert.equal(await drive.token(), "DUMMY-TOKEN");
    const stored = (await api.storage.session.get(tokenKey))[tokenKey];
    assert.equal(stored.scope, DRIVE_SCOPE);
    assert.doesNotMatch(JSON.stringify(await api.storage.local.get(null)), /DUMMY-TOKEN/);
  });
}

test("Picker query metadata and implicit-token fragment can be returned together", async () => {
  const { drive } = fixture("chrome", url => {
    const hash = new URLSearchParams(url.hash.slice(1));
    url.searchParams.set("picked_file_ids", hash.get("picked_file_ids"));
    hash.delete("picked_file_ids"); url.hash = hash.toString();
    return url;
  });
  await drive.connect({ folder });
  assert.equal(await drive.token(), "DUMMY-TOKEN");
});

for (const [name, change] of [
  ["selection missing", hash => hash.delete("picked_file_ids")],
  ["different folder", hash => hash.set("picked_file_ids", "another_folder")],
  ["multiple items", hash => hash.set("picked_file_ids", `${folder.id},another_folder`)],
  ["full Drive returned", hash => hash.set("scope", "https://www.googleapis.com/auth/drive")],
  ["old broad permission combined", hash => hash.set("scope", `${DRIVE_SCOPE} https://www.googleapis.com/auth/drive`)],
  ["OAuth state mismatch", hash => hash.set("state", "wrong")],
  ["consent denied", hash => hash.set("error", "access_denied")],
  ["short-lived token", hash => hash.set("expires_in", "30")],
  ["code instead of implicit token", hash => { hash.delete("access_token"); hash.set("code", "DUMMY-CODE"); }]
]) {
  test(`Google response rejected when ${name}; logs and queue preserved`, async () => {
    const { api, drive } = fixture("chrome", url => {
      const hash = new URLSearchParams(url.hash.slice(1)); change(hash); url.hash = hash.toString(); return url;
    });
    await api.storage.local.set({ logs: ["session_ended"], queue: [{ id: "pending", offset: 1024 }] });
    const local = await api.storage.local.get(null);
    await assert.rejects(drive.connect({ folder }));
    assert.equal((await api.storage.session.get(tokenKey))[tokenKey], undefined);
    assert.deepEqual(await api.storage.local.get(null), local);
  });
}

for (const name of ["state", "scope", "picked_file_ids", "access_token"]) {
  test(`duplicate ${name} in query and fragment is rejected`, async () => {
    const { api, drive } = fixture("chrome", url => {
      url.searchParams.set(name, new URLSearchParams(url.hash.slice(1)).get(name)); return url;
    });
    await assert.rejects(drive.connect({ folder }), /does not match/);
    assert.equal((await api.storage.session.get(tokenKey))[tokenKey], undefined);
  });
}

test("foreign callback cannot authorize or overwrite a valid narrow connection", async () => {
  const { api, drive } = fixture("chrome", url => { url.hostname = "other.chromiumapp.org"; return url; });
  const before = { access_token: "PREVIOUS-NARROW", scope: DRIVE_SCOPE, expires_at: Date.now() + 3600000 };
  await api.storage.session.set({ [tokenKey]: before });
  await assert.rejects(drive.connect({ folder }), /does not match/);
  assert.deepEqual((await api.storage.session.get(tokenKey))[tokenKey], before);
});

test("legacy or broad cached token cannot issue API requests, but explicit revocation remains available", async () => {
  for (const scope of [undefined, "https://www.googleapis.com/auth/drive", `${DRIVE_SCOPE} https://www.googleapis.com/auth/drive`]) {
    const { api, drive } = fixture();
    await api.storage.session.set({ [tokenKey]: { access_token: "OLD-BROAD-TOKEN", expires_at: Date.now() + 3600000, scope } });
    const calls = [];
    drive.fetcher = async (url, options) => { calls.push({ url, options }); return new Response(null, { status: 200 }); };
    await assert.rejects(drive.checkFolder(folder), /limited Drive permission/);
    assert.equal(calls.length, 0);
    assert.deepEqual(await drive.revokeAccess(), { revoked: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, "https://oauth2.googleapis.com/revoke");
    assert.equal(new URLSearchParams(calls[0].options.body).get("token"), "OLD-BROAD-TOKEN");
  }
});

test("Picker cancellation or unsupported provider preserves the previous queued files without fallback to full Drive", async () => {
  const { api, drive } = fixture();
  let calls = 0;
  api.identity.launchWebAuthFlow = async () => { calls++; throw Error("PRIVATE-SENTINEL"); };
  await api.storage.local.set({ queue: [{ id: "keep", file_id: "same-file", upload_url: "saved-locally", offset: 8192 }] });
  const before = await api.storage.local.get(null);
  await assert.rejects(drive.connect({ folder }), error => !error.message.includes("PRIVATE-SENTINEL"));
  assert.equal(calls, 1);
  assert.deepEqual(await api.storage.local.get(null), before);
  assert.equal((await api.storage.session.get(tokenKey))[tokenKey], undefined);
});

const folderResponse = () => new Response(JSON.stringify({ id: folder.id, name: "Shared examiner folder", mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: true } }));

test("an authorized shared folder is checked and reused without reopening Google Picker", async () => {
  const { api, drive, request } = fixture();
  await api.storage.session.set({ [tokenKey]: { access_token: "CURRENT-NARROW", scope: DRIVE_SCOPE, expires_at: Date.now() + 3600000 } });
  let requests = 0;
  drive.fetcher = async (url, init) => {
    requests++; assert.equal(init.headers.Authorization, "Bearer CURRENT-NARROW");
    assert.equal(new URL(url).pathname, `/drive/v3/files/${folder.id}`);
    assert.equal(init.headers["X-Goog-Drive-Resource-Keys"], `${folder.id}/${folder.resourceKey}`);
    return folderResponse();
  };
  assert.equal((await drive.connectFolder(folder)).name, "Shared examiner folder");
  assert.equal(requests, 1); assert.equal(request(), undefined);
});

test("expired token for a previously confirmed folder requests only a new narrow token, without Picker", async () => {
  const { api, drive, request } = fixture("chrome", url => {
    const hash = new URLSearchParams(url.hash.slice(1)); hash.delete("picked_file_ids"); url.hash = hash.toString(); return url;
  });
  await api.storage.local.set({ [DRIVE_SETTINGS]: { enabled: true, scope: DRIVE_SCOPE, folder } });
  drive.fetcher = async () => folderResponse();
  assert.equal((await drive.connectFolder(folder)).id, folder.id);
  assert.equal(request().searchParams.get("scope"), DRIVE_SCOPE);
  assert.equal(request().searchParams.has("trigger_onepick"), false);
  assert.equal(request().searchParams.has("file_ids"), false);
});

test("sign-in comes before folder authorization; a previously ungranted folder then requires Picker", async () => {
  const { api, drive, request } = fixture();
  await api.storage.local.set({ [DRIVE_SETTINGS]: { enabled: true, folder } });
  let reads = 0;
  const modes = [], launch = api.identity.launchWebAuthFlow;
  api.identity.launchWebAuthFlow = options => {
    const params = new URL(options.url).searchParams;
    modes.push(params.get("trigger_onepick") === "true");
    assert.equal(params.get("scope"), DRIVE_SCOPE);
    if (modes.length === 1) {
      assert.equal(params.get("prompt"), "select_account");
      assert.equal(params.get("response_type"), "token");
      for (const name of ["file_ids", "mimetypes", "allow_folder_selection", "allow_multiple"]) assert.equal(params.has(name), false);
    }
    return launch(options);
  };
  drive.fetcher = async () => ++reads === 1 ? new Response("{}", { status: 404 }) : folderResponse();
  assert.equal((await drive.connectFolder(folder)).id, folder.id);
  assert.deepEqual(modes, [false, true]);
  assert.equal(request().searchParams.get("trigger_onepick"), "true");
  assert.equal(request().searchParams.has("file_ids"), false);
});

test("normal sign-in can reuse a Google-authorized shared folder even without a local destination marker", async () => {
  const { drive, request } = fixture();
  drive.fetcher = async () => folderResponse();
  assert.equal((await drive.connectFolder(folder)).id, folder.id);
  assert.equal(request().searchParams.get("prompt"), "select_account");
  assert.equal(request().searchParams.has("trigger_onepick"), false);
  assert.equal(request().searchParams.get("scope"), DRIVE_SCOPE);
});

test("a revoked or unavailable folder prompts once for selection before rechecking API access", async () => {
  const { api, drive } = fixture();
  await api.storage.session.set({ [tokenKey]: { access_token: "CURRENT-NARROW", scope: DRIVE_SCOPE, expires_at: Date.now() + 3600000 } });
  let reads = 0, pickerCalls = 0;
  const launch = api.identity.launchWebAuthFlow;
  api.identity.launchWebAuthFlow = options => { pickerCalls++; return launch(options); };
  drive.fetcher = async () => ++reads === 1 ? new Response("{}", { status: 404 }) : folderResponse();
  assert.equal((await drive.connectFolder(folder)).id, folder.id);
  assert.equal(pickerCalls, 1); assert.equal(reads, 2);
});

for (const kind of ["offline", "disabled API", "viewer", "still unavailable"]) {
  test(`${kind} is reported without repeatedly opening Picker or altering saved queues`, async () => {
    const { api, drive } = fixture();
    await api.storage.session.set({ [tokenKey]: { access_token: "CURRENT-NARROW", scope: DRIVE_SCOPE, expires_at: Date.now() + 3600000 } });
    await api.storage.local.set({ queue: [{ id: "keep", offset: 10 }] });
    const before = await api.storage.local.get(null);
    let pickerCalls = 0;
    const launch = api.identity.launchWebAuthFlow;
    api.identity.launchWebAuthFlow = options => { pickerCalls++; return launch(options); };
    drive.fetcher = async () => {
      if (kind === "offline") throw Error("Offline");
      if (kind === "disabled API") return new Response(JSON.stringify({ error: { details: [{ reason: "SERVICE_DISABLED" }] } }), { status: 403 });
      if (kind === "viewer") return new Response(JSON.stringify({ id: folder.id, mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: false } }));
      return new Response("{}", { status: 404 });
    };
    await assert.rejects(drive.connectFolder(folder));
    assert.equal(pickerCalls, kind === "still unavailable" ? 1 : 0);
    assert.deepEqual(await api.storage.local.get(null), before);
  });
}

test("browser OAuth failures distinguish cancellation, loading, window and callback errors without inventing a redirect problem", () => {
  setLanguage("en");
  const redirect = "https://dummy.chromiumapp.org/";
  for (const [message, code] of [
    ["The user did not approve access.", "OAUTH_NOT_COMPLETED"],
    ["Only one web auth flow is allowed at a time.", "OAUTH_IN_PROGRESS"],
    ["Authorization page could not be loaded.", "OAUTH_PAGE_LOAD_FAILED"],
    ["Authorization page load timed out.", "OAUTH_TIMED_OUT"],
    ["Couldn't create a browser window to display an authorization page.", "OAUTH_WINDOW_FAILED"],
    ["Did not redirect to the right URL.", "OAUTH_CALLBACK_MISMATCH"],
    ["Identity API is disabled in incognito windows.", "OAUTH_PRIVATE_WINDOW"],
    ["The browser context has been shut down", "OAUTH_BROWSER_RESTARTED"]
  ]) {
    const error = oauthLaunchFailure(new Error(message), redirect);
    assert.equal(error.code, code); assert.ok(error.message.endsWith(`[${code}]`));
    assert.equal(error.message.includes(redirect), code === "OAUTH_CALLBACK_MISMATCH");
    assert.doesNotMatch(error.message, /redirect_uri_mismatch/);
  }
});

test("unrecognized OAuth exceptions never expose provider text, tokens, URLs or account data", async () => {
  const { api, drive } = fixture();
  api.identity.launchWebAuthFlow = async () => { throw Error("PRIVATE-SENTINEL access_token=SECRET https://private.invalid/ user@private.invalid"); };
  await assert.rejects(drive.connect({ folder }), error => {
    assert.equal(error.code, "OAUTH_FAILED");
    assert.doesNotMatch(error.message, /PRIVATE-SENTINEL|SECRET|private.invalid|redirect_uri_mismatch|Authorized redirect URIs/);
    return true;
  });
  assert.equal((await api.storage.session.get(tokenKey))[tokenKey], undefined);
  setLanguage("id");
  assert.match(oauthLaunchFailure(Error("Only one web auth flow is allowed at a time.")).message, /Masih ada login Google lain/);
  setLanguage("en");
});
