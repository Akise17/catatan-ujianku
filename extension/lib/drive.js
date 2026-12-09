import { t } from "./i18n.js";
import { authorize, cleanupProbe, needsProbeCleanup, REQUESTED_SCOPES, PROBE_REPORT_KEY, runProbe, validateScopes } from "./drive-scope-probe.js";
// OAuth hanya menyimpan access token sementara di storage.session.
export const DRIVE_SETTINGS = "uts:drive";
const TOKEN_KEY = "uts:drive-token";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const DRIVE_DATA = ["personallyIdentifyingInfo", "browsingActivity", "websiteActivity", "websiteContent"];
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_FIELDS = "id,name,mimeType,trashed,parents,resourceKey,capabilities(canAddChildren)";
export const UPLOAD_CHUNK = 8 * 1024 * 1024; // Kelipatan 256 KiB.

// Browser exceptions can contain URLs or credentials. Match only known static
// messages, and expose our own translated explanation + diagnostic code.
const OAUTH_FAILURES = new Map([
  ["The user did not approve access.", ["OAUTH_NOT_COMPLETED", "drive.oauthNotCompleted"]],
  ["Only one web auth flow is allowed at a time.", ["OAUTH_IN_PROGRESS", "drive.oauthInProgress"]],
  ["Authorization page could not be loaded.", ["OAUTH_PAGE_LOAD_FAILED", "drive.oauthPageLoadFailed"]],
  ["Authorization page load timed out.", ["OAUTH_TIMED_OUT", "drive.oauthTimedOut"]],
  ["Couldn't create a browser window to display an authorization page.", ["OAUTH_WINDOW_FAILED", "drive.oauthWindowFailed"]],
  ["Did not redirect to the right URL.", ["OAUTH_CALLBACK_MISMATCH", "drive.oauthCallbackMismatch"]],
  ["Identity API is disabled in incognito windows.", ["OAUTH_PRIVATE_WINDOW", "drive.oauthPrivateWindow"]],
  ["The browser context has been shut down", ["OAUTH_BROWSER_RESTARTED", "drive.oauthBrowserRestarted"]]
]);
export function oauthLaunchFailure(cause, redirect) {
  const message = typeof cause === "string" ? cause : cause?.message;
  const [code, key] = OAUTH_FAILURES.get(message) || ["OAUTH_FAILED", "drive.oauthFailed"];
  const error = new Error(`${t(key, redirect)} [${code}]`);
  error.code = code;
  return error;
}

export function participantFolderName(identity) {
  const clean = value => typeof value === "string" ? value.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[\\/]/g, "-").replace(/\s+/gu, " ").trim() : "";
  const nama = clean(identity?.nama), nim = clean(identity?.nim);
  if (!nama || !nim) throw new Error(t("drive.identityRequired"));
  return `${nama} - ${nim}`;
}
const driveLiteral = value => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

export function parseFolderLink(input) {
  let url;
  try { url = new URL(String(input).trim()); } catch { throw new Error(t("drive.invalidLink")); }
  if (url.protocol !== "https:" || url.hostname !== "drive.google.com" || url.username || url.password) throw new Error(t("drive.httpsLink"));
  const match = url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)\/?$/);
  const id = match?.[1] || (url.pathname === "/folderview" ? url.searchParams.get("id") : null);
  if (!id || !/^[\w-]{3,200}$/.test(id)) throw new Error(t("drive.folderLink"));
  const resourceKey = url.searchParams.get("resourcekey") || null;
  if (resourceKey && !/^[\w-]{1,200}$/.test(resourceKey)) throw new Error(t("drive.invalidResourceKey"));
  return { id, resourceKey, link: `https://drive.google.com/drive/folders/${id}${resourceKey ? `?resourcekey=${encodeURIComponent(resourceKey)}` : ""}` };
}

export function oauthRedirect(api, family, config) {
  const specified = config.drive?.[family]?.redirectUri;
  if (specified) return specified;
  const original = api.identity.getRedirectURL();
  // Firefox menyediakan redirect loopback yang dapat didaftarkan pada Google.
  return family === "firefox" ? `http://127.0.0.1/mozoauth2/${new URL(original).hostname.split(".")[0]}` : original;
}

export class DriveClient {
  constructor(api, config, family, { fetcher = globalThis.fetch.bind(globalThis), now = () => Date.now(), uuid = () => crypto.randomUUID() } = {}) {
    Object.assign(this, { api, config, family, fetcher, now, uuid });
  }
  get scopeTest() { return this.config.drive?.scopeTest === true; }
  get requestedScope() { return this.scopeTest ? REQUESTED_SCOPES.join(" ") : DRIVE_SCOPE; }
  async token() {
    const value = (await this.api.storage.session.get(TOKEN_KEY))[TOKEN_KEY];
    if (!value || value.expires_at <= this.now() + 60000) throw new Error(t("drive.reconnect"));
    // Legacy full-Drive tokens must never reach the API after downscoping.
    // Keep them locally available for the explicit Disconnect/revocation action.
    if (this.scopeTest) {
      try { validateScopes(value.scope); } catch { throw new Error(t("drive.testScopesRequired")); }
    } else if (value.scope !== DRIVE_SCOPE) throw new Error(t("drive.narrowReconnect"));
    return value.access_token;
  }
  async connect({ requestConsent = true, folder, pickFolder = true } = {}) {
    if (this.revoking) await this.revoking;
    const clientId = this.config.drive?.[this.family]?.clientId?.trim();
    if (!clientId || !clientId.endsWith(".apps.googleusercontent.com")) throw new Error(t("drive.clientMissing"));
    if (!folder?.id || !/^[\w-]{3,200}$/.test(folder.id)) throw new Error(t("drive.folderLink"));
    if (requestConsent && this.family === "firefox" && !await this.api.permissions.request({ data_collection: DRIVE_DATA })) throw new Error(t("drive.denied"));
    const redirect = oauthRedirect(this.api, this.family, this.config);
    if (this.scopeTest) {
      let token;
      try {
        token = await authorize({ clientId, redirectUri: redirect, now: this.now, uuid: this.uuid,
          launch: options => this.api.identity.launchWebAuthFlow(options) });
      } catch (error) {
        const key = { scope_mismatch: "drive.testScopesRequired", callback_mismatch: "drive.oauthMismatch", oauth_denied: "drive.noPermission", token_invalid: "drive.noToken" }[error.code];
        throw new Error(t(key || "drive.oauthFailed", redirect));
      }
      await this.api.storage.session.set({ [TOKEN_KEY]: { access_token: token.accessToken, expires_at: token.expiresAt, scope: token.grantedScopes.join(" ") } });
      return;
    }
    const state = this.uuid();
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    // Google's browser-based desktop Picker grants access to the selected item
    // during OAuth. No remote JavaScript or developer-hosted token relay is used.
    // https://developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker
    for (const [key, val] of Object.entries({
      client_id: clientId, redirect_uri: redirect, response_type: "token", scope: DRIVE_SCOPE, state,
      prompt: pickFolder ? "consent select_account" : "select_account", include_granted_scopes: "false"
    })) url.searchParams.set(key, val);
    if (pickFolder) {
      // file_ids=<folder> opens its CONTENTS in Google's OAuth Picker. An
      // empty destination then has nothing to select. Let the user select the
      // folder itself via Shared with me or by pasting its link in search.
      for (const [key, val] of Object.entries({ trigger_onepick: "true", mimetypes: "application/vnd.google-apps.folder", allow_folder_selection: "true", allow_multiple: "false" })) url.searchParams.set(key, val);
    }
    let result;
    try { result = await this.api.identity.launchWebAuthFlow({ url: url.href, interactive: true }); }
    catch (cause) { throw oauthLaunchFailure(cause, redirect); }
    let returned;
    try { returned = new URL(result); } catch { throw new Error(t("drive.oauthMismatch")); }
    const expected = new URL(redirect);
    const fragment = new URLSearchParams(returned.hash.slice(1));
    // Picker metadata may be in the query while the implicit token is in the
    // fragment. Reject duplicate security parameters rather than trusting one.
    const param = name => {
      const values = [...returned.searchParams.getAll(name), ...fragment.getAll(name)];
      if (values.length > 1) throw new Error(t("drive.oauthMismatch"));
      return values[0] || null;
    };
    if (returned.origin !== expected.origin || returned.pathname !== expected.pathname || param("state") !== state) throw new Error(t("drive.oauthMismatch"));
    if (param("error")) throw new Error(t("drive.noPermission"));
    const token = param("access_token");
    const expires = Number(param("expires_in"));
    const scopes = param("scope")?.trim().split(/\s+/);
    if (!scopes?.length || scopes.some(scope => scope !== DRIVE_SCOPE)) throw new Error(t("drive.narrowReconnect"));
    if (!token || !Number.isFinite(expires) || expires <= 60 || param("token_type")?.toLowerCase() !== "bearer") throw new Error(t("drive.noToken"));
    // Failing closed also covers cancellation and a provider ignoring Picker
    // parameters: a token alone is not confirmation of a folder selection.
    if (pickFolder && param("picked_file_ids") !== folder.id) throw new Error(t("drive.pickerRequired"));
    await this.api.storage.session.set({ [TOKEN_KEY]: { access_token: token, expires_at: this.now() + expires * 1000, scope: DRIVE_SCOPE } });
  }
  async connectFolder(folder, { requestConsent = true } = {}) {
    let hasToken = false;
    try { await this.token(); hasToken = true; } catch { /* Authenticate below. */ }
    if (!hasToken) {
      // Keep the sign-in-first sequence; the test build requests its scope pair.
      // Don't mix folder selection into the initial authentication request.
      await this.connect({ folder, requestConsent, pickFolder: false });
    }
    if (this.scopeTest) {
      const previous = (await this.api.storage.local.get(PROBE_REPORT_KEY))[PROBE_REPORT_KEY];
      if (needsProbeCleanup(previous)) {
        const firstStep = previous.steps.length;
        await cleanupProbe({ report: previous, token: await this.probeToken(), fetcher: this.fetcher,
          onProgress: value => this.api.storage.local.set({ [PROBE_REPORT_KEY]: value }) });
        if (previous.steps.slice(firstStep).some(step => step.status === 401)) await this.disconnect();
        if (previous.cleanup.state !== "complete") throw Object.assign(new Error(t("drive.cleanupPending")), { code: "DRIVE_CLEANUP_PENDING" });
      }
    }
    try { return await this.checkFolder(folder); }
    catch (error) {
      if (error.code !== "DRIVE_FOLDER_AUTHORIZATION_REQUIRED") throw error;
      if (this.scopeTest) {
        const report = await runProbe({ folder, fetcher: this.fetcher, now: this.now, uuid: this.uuid,
          token: await this.probeToken(),
          onProgress: value => this.api.storage.local.set({ [PROBE_REPORT_KEY]: value }) });
        if (report.steps.some(step => step.status === 401)) await this.disconnect();
        if (report.conclusion !== "destination_flow_verified") throw new Error(t("drive.testUploadFailed", report.error || report.conclusion));
        if (report.cleanup?.state !== "complete") throw Object.assign(new Error(t("drive.cleanupPending")), { code: "DRIVE_CLEANUP_PENDING" });
        return { ...folder, name: t("drive.linkedFolder"), verified_by_upload: true, checked_at: new Date(this.now()).toISOString() };
      }
      // Permission may have been revoked or this may be a different Google
      // account. Ask once for this folder; never silently widen the scope.
      await this.connect({ folder, requestConsent, pickFolder: true });
      return this.checkFolder(folder);
    }
  }
  async probeToken() {
    const accessToken = await this.token();
    const saved = (await this.api.storage.session.get(TOKEN_KEY))[TOKEN_KEY];
    return { accessToken, expiresAt: saved.expires_at, grantedScopes: saved.scope.split(/\s+/) };
  }
  async disconnect() { await this.api.storage.session.remove(TOKEN_KEY); }
  revokeAccess() {
    // Remove the local token first: queued uploads must stop even when Google
    // cannot be reached. Never put a bearer token in a URL or an error message.
    this.revoking ||= (async () => {
      const value = (await this.api.storage.session.get(TOKEN_KEY))[TOKEN_KEY];
      await this.disconnect();
      if (!value?.access_token) return { revoked: false };
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const response = await this.fetcher("https://oauth2.googleapis.com/revoke", {
          method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: value.access_token }).toString(),
          signal: controller.signal, redirect: "error", credentials: "omit", cache: "no-store"
        });
        return { revoked: response.status === 200 };
      } catch {
        return { revoked: false };
      } finally { clearTimeout(timer); }
    })().finally(() => { this.revoking = null; });
    return this.revoking;
  }
  async request(url, init = {}) {
    if (this.family === "firefox" && !await this.api.permissions.contains({ data_collection: DRIVE_DATA })) throw new Error(t("drive.firefoxRevoked"));
    const token = await this.token();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const response = await this.fetcher(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` }, signal: controller.signal, redirect: "error" });
      if (response.status === 401) {
        await this.disconnect();
        const error = new Error(t("drive.loginExpired")); error.code = "DRIVE_AUTH_EXPIRED"; throw error;
      }
      return response;
    } catch (error) {
      if (error.code === "DRIVE_AUTH_EXPIRED") throw error;
      throw new Error(t("drive.networkFailed"));
    } finally { clearTimeout(timer); }
  }
  resourceHeaders(folder) {
    return folder.resourceKey ? { "X-Goog-Drive-Resource-Keys": `${folder.id}/${folder.resourceKey}` } : {};
  }
  async apiError(response, operation) {
    let error;
    try { error = (await response.json())?.error; } catch { /* Proxy/offline bisa mengembalikan HTML, bukan JSON. */ }
    const reasons = new Set([
      error?.status,
      ...(Array.isArray(error?.errors) ? error.errors.map(item => item?.reason) : []),
      ...(Array.isArray(error?.details) ? error.details.map(item => item?.reason) : [])
    ]);
    const has = (...values) => values.some(value => reasons.has(value));
    let help;
    if (has("SERVICE_DISABLED", "API_DISABLED", "accessNotConfigured")) {
      help = t("drive.apiDisabled");
    } else if (has("ACCESS_TOKEN_SCOPE_INSUFFICIENT", "insufficientPermissions")) {
      help = t("drive.scopeMissing");
    } else if (has("domainPolicy", "ORG_RESTRICTION_VIOLATION")) {
      help = t("drive.workspacePolicy");
    } else if (has("storageQuotaExceeded")) {
      help = t("drive.storageFull");
    } else if (response.status === 429 || has("rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded", "RESOURCE_EXHAUSTED")) {
      help = t("drive.rateLimit");
    } else if (has("insufficientFilePermissions", "appNotAuthorizedToFile")) {
      help = t("drive.filePermission");
    } else if (response.status === 404) {
      help = t("drive.notFound");
    } else {
      help = t("drive.checkPermissions");
    }
    // Jangan salin message/metadata mentah Google: bisa memuat identitas,
    // URL request, atau token. Hanya tampilkan diagnosis dari kode yang dikenal.
    const result = new Error(t("drive.httpError", operation, response.status, help));
    if (response.status === 404 || has("appNotAuthorizedToFile")) result.code = "DRIVE_FOLDER_AUTHORIZATION_REQUIRED";
    return result;
  }
  async checkFolder(folder, { forUpload = false } = {}) {
    const url = new URL(`${API}/files/${folder.id}`);
    url.search = new URLSearchParams({ fields: "id,name,mimeType,trashed,driveId,capabilities(canAddChildren)", supportsAllDrives: "true" });
    const response = await this.request(url.href, { headers: this.resourceHeaders(folder) });
    if (!response.ok) {
      const error = await this.apiError(response, t("drive.folderAccess"));
      // A successful dummy write/readback proves a link destination can accept
      // writes even if drive.file hides its metadata. Actual create/upload must
      // still succeed against this exact ID; never redirect files elsewhere.
      if (forUpload && this.scopeTest && folder.verified_by_upload === true && error.code === "DRIVE_FOLDER_AUTHORIZATION_REQUIRED") return folder;
      throw error;
    }
    const file = await response.json();
    if (file.mimeType !== "application/vnd.google-apps.folder" || file.trashed) throw new Error(t("drive.notFolder"));
    if (!file.capabilities?.canAddChildren) throw new Error(t("drive.cannotAdd"));
    return { ...folder, name: file.name, driveId: file.driveId || null, checked_at: new Date(this.now()).toISOString() };
  }
  participantFolder(file, parent, name, expectedId = file?.id, memberVerified = false) {
    let reason = null;
    if (!file?.id || !/^[\w-]+$/.test(file.id) || file.id !== expectedId) reason = "id";
    else if (file.name !== name) reason = "name";
    else if (file.mimeType !== "application/vnd.google-apps.folder") reason = "type";
    else if (file.trashed) reason = "trashed";
    else if (Array.isArray(file.parents) ? !file.parents.includes(parent.id) : !memberVerified) reason = "parent";
    if (reason) throw new Error(t("drive.participantMismatchDetail", reason));
    if (!file.capabilities?.canAddChildren) throw new Error(t("drive.participantReadOnly"));
    return { id: file.id, name: file.name, resourceKey: file.resourceKey || null, link: `https://drive.google.com/drive/folders/${file.id}`, parent_id: parent.id };
  }
  // The parent-scoped query itself verifies membership even when a shared
  // item's response omits parents. Explicit conflicting parents still fail.
  async findChild(parent, name, { id = null, folderOnly = false } = {}) {
    const url = new URL(`${API}/files`);
    url.search = new URLSearchParams({
      q: `${driveLiteral(parent.id)} in parents and name = ${driveLiteral(name)}${folderOnly ? " and mimeType = 'application/vnd.google-apps.folder'" : ""} and trashed = false`,
      fields: `nextPageToken,incompleteSearch,files(${FOLDER_FIELDS},size)`, pageSize: "100", orderBy: "createdTime", supportsAllDrives: "true", includeItemsFromAllDrives: "true", corpora: parent.driveId ? "drive" : "user"
    });
    if (parent.driveId) url.searchParams.set("driveId", parent.driveId);
    const seen = new Set();
    while (true) {
      const response = await this.request(url.href, { headers: this.resourceHeaders(parent) });
      if (!response.ok) throw await this.apiError(response, t("drive.searchParticipant"));
      const result = await response.json();
      if (result.incompleteSearch) throw new Error(t("drive.incompleteSearch"));
      const match = (result.files || []).find(file => !id || file.id === id);
      if (match) return match;
      if (!result.nextPageToken) return null;
      if (seen.has(result.nextPageToken)) throw new Error(t("drive.searchFailed"));
      seen.add(result.nextPageToken); url.searchParams.set("pageToken", result.nextPageToken);
    }
  }
  async verifiedParticipant(file, parent, name, expectedId) {
    const folder = this.participantFolder(file, parent, name, expectedId, true);
    if (Array.isArray(file.parents)) return folder;
    const member = await this.findChild(parent, name, { id: expectedId, folderOnly: true });
    if (!member) throw new Error(t("drive.participantMismatchDetail", "parent"));
    return this.participantFolder({ ...file, ...member }, parent, name, expectedId, true);
  }
  async ensureParticipantFolder(parent, name, reservation, save) {
    const read = async saved => {
      const url = new URL(`${API}/files/${saved.file_id}`);
      url.search = new URLSearchParams({ fields: FOLDER_FIELDS, supportsAllDrives: "true" });
      return this.request(url.href, { headers: this.resourceHeaders({ id: saved.file_id, resourceKey: saved.resourceKey }) });
    };
    let pending = reservation;
    if (pending) {
      const response = await read(pending);
      if (response.ok) {
        const folder = await this.verifiedParticipant(await response.json(), parent, name, pending.file_id);
        await save({ file_id: folder.id, resourceKey: folder.resourceKey, state: "ready" });
        return folder;
      }
      if (response.status !== 404 || pending.state !== "reserved") throw await this.apiError(response, t("drive.checkParticipant"));
    } else {
      const file = await this.findChild(parent, name, { folderOnly: true });
      if (file) {
        const folder = this.participantFolder(file, parent, name, file.id, true);
        await save({ file_id: folder.id, resourceKey: folder.resourceKey, state: "ready" });
        return folder;
      }
      pending = { file_id: await this.generateId(), state: "reserved" };
      await save(pending); // Persist before create so response loss never allocates a second ID.
    }
    const response = await this.request(`${API}/files?${new URLSearchParams({ supportsAllDrives: "true", fields: FOLDER_FIELDS })}`, {
      method: "POST", headers: { ...this.resourceHeaders(parent), "Content-Type": "application/json" },
      body: JSON.stringify({ id: pending.file_id, name, mimeType: "application/vnd.google-apps.folder", parents: [parent.id] })
    });
    if (!response.ok && response.status !== 409) throw await this.apiError(response, t("drive.createParticipant"));
    if (response.ok) {
      const created = await response.json();
      if (created.id && created.id !== pending.file_id) throw new Error(t("drive.participantMismatchDetail", "id"));
    }
    // Confirm metadata through GET rather than assuming create's response is complete.
    const confirmed = await read(pending);
    if (!confirmed.ok) throw await this.apiError(confirmed, t("drive.confirmParticipant"));
    const folder = await this.verifiedParticipant(await confirmed.json(), parent, name, pending.file_id);
    await save({ file_id: folder.id, resourceKey: folder.resourceKey, state: "ready" });
    return folder;
  }
  async generateId() {
    const response = await this.request(`${API}/files/generateIds?count=1&space=drive&type=files`);
    if (!response.ok) throw await this.apiError(response, t("drive.generateId"));
    const id = (await response.json()).ids?.[0];
    if (!id || !/^[\w-]+$/.test(id)) throw new Error(t("drive.invalidId"));
    return id;
  }
  // File ID dicatat SEBELUM upload agar retry tidak membuat file ganda.
  async existing(job) {
    const response = await this.request(`${API}/files/${job.file_id}?fields=id,size,parents&supportsAllDrives=true`);
    if (response.status === 404) return false;
    if (!response.ok) throw await this.apiError(response, t("drive.checkPrevious"));
    let file = await response.json();
    if (file.id && file.id !== job.file_id) throw new Error(t("drive.existingMismatch"));
    const parentVisible = Array.isArray(file.parents);
    if (!parentVisible) {
      const member = await this.findChild(job.folder, job.name, { id: job.file_id });
      if (!member || (Array.isArray(member.parents) && !member.parents.includes(job.folder.id))) throw new Error(t("drive.existingMismatch"));
      file = { ...file, ...member };
    }
    if ((parentVisible && !file.parents.includes(job.folder.id)) || Number(file.size) !== job.size) throw new Error(t("drive.existingMismatch"));
    return true;
  }
  validUploadUrl(url) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "www.googleapis.com" || !parsed.pathname.startsWith("/upload/drive/")) throw new Error(t("drive.invalidUploadUrl"));
    return parsed.href;
  }
  async upload(blob, job, save) {
    if (job.status === "complete") return job;
    if (!job.file_id) { job.file_id = await this.generateId(); await save(job); }
    if (await this.existing(job)) { job.status = "complete"; job.offset = blob.size; job.error = null; await save(job); return job; }
    let offset = 0;
    if (job.upload_url) {
      const response = await this.request(this.validUploadUrl(job.upload_url), { method: "PUT", headers: { "Content-Range": `bytes */${blob.size}` }, body: new Blob([]) });
      if (response.ok) { job.status = "complete"; job.offset = blob.size; job.error = null; await save(job); return job; }
      if (response.status === 308) offset = this.nextOffset(response, blob.size);
      else if ([404, 410].includes(response.status)) { job.upload_url = null; await save(job); }
      else throw await this.apiError(response, t("drive.resumeUpload"));
    }
    if (!job.upload_url) {
      const response = await this.request(`${UPLOAD}?uploadType=resumable&supportsAllDrives=true&fields=id`, {
        method: "POST", headers: { ...this.resourceHeaders(job.folder), "Content-Type": "application/json", "X-Upload-Content-Type": blob.type, "X-Upload-Content-Length": String(blob.size) },
        body: JSON.stringify({ id: job.file_id, name: job.name, parents: [job.folder.id], mimeType: blob.type })
      });
      if (response.status === 409 && await this.existing(job)) { job.status = "complete"; job.offset = blob.size; job.error = null; await save(job); return job; }
      if (!response.ok) throw await this.apiError(response, t("drive.beginUpload"));
      job.upload_url = this.validUploadUrl(response.headers.get("Location"));
      await save(job);
      offset = 0;
    }
    while (offset < blob.size) {
      const end = Math.min(offset + UPLOAD_CHUNK, blob.size);
      const response = await this.request(this.validUploadUrl(job.upload_url), {
        method: "PUT", headers: { "Content-Type": blob.type, "Content-Range": `bytes ${offset}-${end - 1}/${blob.size}` }, body: blob.slice(offset, end)
      });
      if (response.ok) {
        job.status = "complete"; job.offset = blob.size; job.error = null;
        await save(job); return job;
      }
      if (response.status !== 308) throw await this.apiError(response, t("drive.uploadIncomplete"));
      const next = this.nextOffset(response, blob.size);
      if (next <= offset || next > end) throw new Error(t("drive.offsetMismatch"));
      offset = next;
      job.offset = offset; job.status = "uploading"; job.error = null;
      await save(job);
    }
    throw new Error(t("drive.unconfirmed"));
  }
  nextOffset(response, size) {
    const range = response.headers.get("Range");
    if (!range) return 0;
    const match = /^bytes=0-(\d+)$/i.exec(range);
    const offset = match ? Number(match[1]) + 1 : NaN;
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > size) throw new Error(t("drive.invalidOffset"));
    return offset;
  }
}
