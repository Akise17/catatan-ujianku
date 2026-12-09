// Connection diagnostic. Reports never contain tokens or exam data.
export const FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const APPFOLDER_SCOPE = "https://www.googleapis.com/auth/drive.appfolder";
const APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
export const REQUESTED_SCOPES = [FILE_SCOPE, APPFOLDER_SCOPE];
export const PROBE_REPORT_KEY = "uts:drive-scope-probe:last-report";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const idPattern = /^[\w-]{3,200}$/;
const knownReasons = new Set(["notFound", "NOT_FOUND", "appNotAuthorizedToFile", "insufficientFilePermissions", "insufficientPermissions",
  "ACCESS_TOKEN_SCOPE_INSUFFICIENT", "PERMISSION_DENIED", "UNAUTHENTICATED", "SERVICE_DISABLED", "API_DISABLED", "accessNotConfigured",
  "rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded", "RESOURCE_EXHAUSTED", "domainPolicy", "ORG_RESTRICTION_VIOLATION", "storageQuotaExceeded"]);
const failure = code => Object.assign(new Error(code), { code });

export function validateScopes(value) {
  const scopes = typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean) : [];
  const canonical = new Set(scopes.map(scope => scope === APPDATA_SCOPE ? APPFOLDER_SCOPE : scope));
  if (canonical.size !== 2 || !REQUESTED_SCOPES.every(scope => canonical.has(scope))) throw failure("scope_mismatch");
  return [...new Set(scopes)];
}

export async function authorize({ clientId, redirectUri, launch, now = Date.now, uuid = () => crypto.randomUUID() }) {
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId || "")) throw failure("client_missing");
  const expected = new URL(redirectUri);
  const state = uuid();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "token",
    scope: REQUESTED_SCOPES.join(" "), state, prompt: "consent select_account", include_granted_scopes: "false" });
  let returned;
  try { returned = new URL(await launch({ url: url.href, interactive: true })); }
  catch { throw failure("oauth_not_completed"); }
  const fragment = new URLSearchParams(returned.hash.slice(1));
  const param = name => {
    const values = [...returned.searchParams.getAll(name), ...fragment.getAll(name)];
    if (values.length > 1) throw failure("callback_mismatch");
    return values[0] || "";
  };
  if (returned.origin !== expected.origin || returned.pathname !== expected.pathname || param("state") !== state) throw failure("callback_mismatch");
  if (param("error")) throw failure("oauth_denied");
  const grantedScopes = validateScopes(param("scope"));
  const expires = Number(param("expires_in")), accessToken = param("access_token");
  if (!accessToken || !Number.isFinite(expires) || expires <= 60 || param("token_type").toLowerCase() !== "bearer") throw failure("token_invalid");
  // The token remains only in the test tab's memory, never in its report/storage.
  return { accessToken, expiresAt: now() + expires * 1000, grantedScopes };
}

async function request(fetcher, token, url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    return await fetcher(url, { ...options, headers: { ...options.headers, Authorization: `Bearer ${token.accessToken}` },
      signal: controller.signal, credentials: "omit", redirect: "error", cache: "no-store" });
  } catch { throw failure("network_unknown"); }
  finally { clearTimeout(timer); }
}

async function outcome(response) {
  if (response.ok) return { status: response.status, ok: true };
  let error;
  try { error = (await response.json()).error; } catch { /* Never expose raw provider HTML/messages. */ }
  const candidates = [error?.status, ...(Array.isArray(error?.errors) ? error.errors.map(item => item?.reason) : []),
    ...(Array.isArray(error?.details) ? error.details.map(item => item?.reason) : [])];
  return { status: response.status, ok: false, reasons: [...new Set(candidates.filter(value => knownReasons.has(value)))] };
}

export async function runProbe({ token, folder, fetcher = globalThis.fetch.bind(globalThis), now = Date.now,
  uuid = () => crypto.randomUUID(), onProgress = async () => {} }) {
  validateScopes(token?.grantedScopes?.join(" "));
  if (!token?.accessToken || !Number.isFinite(token.expiresAt) || token.expiresAt <= now() + 60000) throw failure("token_expired");
  if (!idPattern.test(folder?.id || "") || (folder.resourceKey && !/^[\w-]{1,200}$/.test(folder.resourceKey))) throw failure("folder_invalid");
  const report = { format: "catatan-ujianku-drive-scope-probe-v1", run_id: uuid(), started_at: new Date(now()).toISOString(),
    requested_scopes: [...REQUESTED_SCOPES], granted_scopes: [...token.grantedScopes], destination_id: folder.id,
    picker_used: false, steps: [], created_items: [], finished_at: null, conclusion: "incomplete" };
  const record = async (step, result) => { report.steps.push({ step, ...result }); await onProgress(structuredClone(report)); };
  const headers = folder.resourceKey ? { "X-Goog-Drive-Resource-Keys": `${folder.id}/${folder.resourceKey}` } : {};
  const fields = "id,name,mimeType,parents,size";
  const dummyName = `catatan-ujianku-scope-test-${report.run_id}`;
  const content = JSON.stringify({ dummy: true, purpose: "Google Drive scope test; no exam data", run_id: report.run_id }, null, 2);
  const literal = value => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
  const confirm = async (created, name, parentId, kind) => {
    if (!idPattern.test(created?.id || "")) throw failure("write_unconfirmed");
    const item = { id: created.id, name, requested_parent_id: parentId, kind, verified: false };
    // Keep the created ID even if later validation fails, so a retry can be
    // inspected rather than leaving an unidentified duplicate in Drive.
    report.created_items.push(item);
    const response = await request(fetcher, token, `${API}/files/${created.id}?${new URLSearchParams({ fields, supportsAllDrives: "true" })}`);
    const result = await outcome(response);
    await record(`${kind}_metadata`, result);
    if (!result.ok) throw failure("write_unconfirmed");
    const file = await response.json();
    const expectedType = kind === "folder" ? "application/vnd.google-apps.folder" : "application/json";
    const checks = { id_matches: file.id === created.id, name_matches: file.name === name, type_matches: file.mimeType === expectedType,
      parents_present: Array.isArray(file.parents), parent_matches: Array.isArray(file.parents) ? file.parents.includes(parentId) : null };
    await record(`${kind}_validation`, checks);
    if (!checks.id_matches || !checks.name_matches || !checks.type_matches || checks.parent_matches === false) throw failure("write_unconfirmed");
    if (!checks.parents_present) {
      // With drive.file, Google may omit a parent that is not readable by the
      // app. Verify membership through a parent-constrained query instead.
      let pageToken;
      const seen = new Set();
      let found = false;
      do {
        const query = new URLSearchParams({ q: `${literal(parentId)} in parents and name = ${literal(name)} and trashed = false`,
          fields: `nextPageToken,incompleteSearch,files(${fields})`, pageSize: "100", supportsAllDrives: "true", includeItemsFromAllDrives: "true" });
        if (pageToken) query.set("pageToken", pageToken);
        const listing = await request(fetcher, token, `${API}/files?${query}`, { headers });
        const listed = await outcome(listing);
        await record(`${kind}_parent_query`, listed);
        if (!listed.ok) throw failure("write_unconfirmed");
        const data = await listing.json();
        if (data.incompleteSearch) throw failure("write_unconfirmed");
        const member = data.files?.find(value => value.id === created.id && value.name === name && value.mimeType === expectedType);
        if (member) {
          if (Array.isArray(member.parents) && !member.parents.includes(parentId)) throw failure("write_unconfirmed");
          found = true; break;
        }
        pageToken = data.nextPageToken;
        if (pageToken && seen.has(pageToken)) throw failure("write_unconfirmed");
        seen.add(pageToken);
      } while (pageToken);
      if (!found) throw failure("write_unconfirmed");
    }
    item.verified = true; item.parent_id = parentId;
    return file;
  };
  const upload = async parentId => {
    const boundary = `probe_${uuid().replace(/[^\w]/g, "")}`;
    const metadata = { name: `${dummyName}.json`, parents: [parentId], mimeType: "application/json" };
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--\r\n`;
    const response = await request(fetcher, token, `${UPLOAD}?${new URLSearchParams({ uploadType: "multipart", supportsAllDrives: "true", fields })}`,
      { method: "POST", headers: { ...headers, "Content-Type": `multipart/related; boundary=${boundary}` }, body });
    const result = await outcome(response);
    await record("destination_upload", result);
    if (!result.ok) return false;
    let file;
    try { file = await response.json(); } catch { throw failure("write_unconfirmed"); }
    await confirm(file, metadata.name, parentId, "file");
    const read = await request(fetcher, token, `${API}/files/${file.id}?alt=media&supportsAllDrives=true`);
    const readResult = await outcome(read);
    const verified = readResult.ok && await read.text() === content;
    await record("dummy_readback", { ...readResult, verified });
    return verified;
  };
  try {
    // Positive control for the internal app folder: list result type only, no
    // names/content and no writes to the hidden, unshareable appDataFolder.
    const appdata = await request(fetcher, token, `${API}/files?spaces=appDataFolder&pageSize=1&fields=kind`);
    await record("appdata_access", await outcome(appdata));
    if (appdata.status === 401) throw failure("token_expired");
    const metadata = await request(fetcher, token, `${API}/files/${folder.id}?${new URLSearchParams({ fields: "id,mimeType,trashed,capabilities(canAddChildren)", supportsAllDrives: "true" })}`, { headers });
    const readable = await outcome(metadata);
    await record("destination_metadata", readable);
    if (readable.ok) {
      const file = await metadata.json();
      if (file.id !== folder.id || file.mimeType !== "application/vnd.google-apps.folder" || file.trashed || file.capabilities?.canAddChildren === false) {
        report.conclusion = "destination_not_writable"; return report;
      }
    } else if (![403, 404].includes(metadata.status) || readable.reasons?.some(reason => ["SERVICE_DISABLED", "accessNotConfigured", "API_DISABLED", "rateLimitExceeded", "userRateLimitExceeded", "domainPolicy"].includes(reason))) {
      report.conclusion = "preflight_failed"; return report;
    }
    // A failed metadata read is not proof that files.create will fail. Test
    // creation explicitly, with a dummy parent/name, never a root fallback.
    const name = `${dummyName}-folder`;
    const response = await request(fetcher, token, `${API}/files?${new URLSearchParams({ supportsAllDrives: "true", fields })}`, {
      method: "POST", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [folder.id] })
    });
    const created = await outcome(response);
    await record("destination_create_folder", created);
    let parentId = folder.id;
    if (created.ok) {
      let child;
      try { child = await response.json(); } catch { throw failure("write_unconfirmed"); }
      await confirm(child, name, folder.id, "folder");
      parentId = child.id;
    } else if (![403, 404].includes(response.status)) {
      report.conclusion = "create_failed"; return report;
    }
    // Also test direct upload when folder creation was denied. This distinguishes
    // inability to create a subfolder from inability to upload any file at all.
    const verified = await upload(parentId);
    report.conclusion = verified ? (created.ok ? "destination_flow_verified" : "direct_upload_only") : "destination_not_verified";
  } catch (error) {
    report.error = error.code || "probe_failed";
    report.conclusion = error.code === "network_unknown" || error.code === "write_unconfirmed" ? "unknown_check_destination_before_retry" : "probe_failed";
  } finally {
    report.finished_at = new Date(now()).toISOString();
    await onProgress(structuredClone(report));
  }
  return report;
}
