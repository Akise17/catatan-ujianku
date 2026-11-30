import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { AI_SERVICES, AI_REQUEST_TYPES, NETWORK_ORIGINS, aiRequestMetadata, aiRequestFilter, classifyAiUrl } from "../extension/lib/ai-services.js";
import { fixture, identity } from "./fake-chrome.js";
import { SESSION_PREFIX } from "../extension/lib/recorder.js";
import { exportDocument, toCsv } from "../extension/lib/export.js";

function request(clock, changes = {}) {
  return {
    requestId: "browser-1", type: "xmlhttprequest", timeStamp: clock.value,
    url: "https://user:password@api.openai.com/private-secret-path?token=hidden#secret-fragment",
    method: "POST", tabId: 10, initiator: "https://colab.research.google.com/drive/private-notebook?secret=1",
    ...changes
  };
}

test("katalog AI mencocokkan host/subdomain dengan batas domain dan tidak menebak dari URL palsu", () => {
  for (const service of AI_SERVICES) {
    for (const domain of service.domains) {
      assert.equal(classifyAiUrl(`https://${domain}/v1`)?.service_id, service.id);
      assert.equal(classifyAiUrl(`https://sub.${domain}/v1`)?.service_id, service.id);
      assert.equal(classifyAiUrl(`https://${domain}.evil.example/v1`), null);
      assert.equal(classifyAiUrl(`https://not${domain}/v1`), null);
    }
  }
  assert.equal(classifyAiUrl("https://CHATGPT.COM./api")?.service_id, "openai");
  for (const url of ["https://example.com/?service=chatgpt.com", "https://chatgpt.com@evil.example", "https://google.com/", "https://bing.com/search", "https://api.github.com/repos/a/b", "data:text/plain,https://chatgpt.com", "invalid"]) {
    assert.equal(classifyAiUrl(url), null, url);
  }
  assert.equal(classifyAiUrl("https://api.business.githubcopilot.com/x")?.service_id, "github_copilot");
  assert.equal(classifyAiUrl("https://us-central1.aiplatform.googleapis.com/x")?.service_id, "google_gemini");
});

test("metadata jaringan hanya origin: body, header, credentials, path, query, fragment tidak tersimpan", async () => {
  const { clock } = await fixture();
  const meta = aiRequestMetadata(request(clock, {
    requestBody: { raw: "BODY_SECRET" }, requestHeaders: [{ name: "Authorization", value: "Bearer AUTH_SECRET" }],
    responseHeaders: [{ name: "Set-Cookie", value: "COOKIE_SECRET" }], arbitrary: "EXTRA_SECRET",
    redirectUrl: "https://user:pass@files.example/signed-secret?token=1#frag"
  }));
  assert.equal(meta.destination_origin, "https://api.openai.com");
  assert.equal(meta.initiator_origin, "https://colab.research.google.com");
  assert.equal(meta.redirect_origin, "https://files.example");
  assert.doesNotMatch(JSON.stringify(meta), /password|private-secret|token=|fragment|BODY_SECRET|AUTH_SECRET|COOKIE_SECRET|EXTRA_SECRET|signed-secret|private-notebook/);
  for (const changes of [{ incognito: true }, { type: "image" }, { type: "websocket" }, { timeStamp: NaN }, { requestId: "" }, { initiator: "moz-extension://other/id" }, { initiator: "chrome-extension://other/id" }]) {
    assert.equal(aiRequestMetadata(request(clock, changes)), null);
  }
  assert.equal(aiRequestMetadata(request(clock, { error: "Failed https://private.example/token" })).error, "NETWORK_ERROR");
  assert.deepEqual(aiRequestFilter().types, AI_REQUEST_TYPES);
  assert.ok(aiRequestFilter().urls.length > 10);
  assert.ok(!aiRequestFilter().urls.includes("<all_urls>"));
});

test("request diabaikan sebelum mulai, setelah selesai, dan ketika fitur nonaktif", async () => {
  const { recorder, clock } = await fixture();
  await recorder.aiRequestStarted(request(clock));
  assert.equal(await recorder.current(), null);
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock, { timeStamp: clock.value - 1000 }));
  assert.equal((await recorder.current()).ai_request_count, 0);
  await recorder.finish();
  const before = await recorder.current();
  await recorder.aiRequestStarted(request(clock));
  await recorder.aiRequestFinished(request(clock), "completed");
  assert.deepEqual(await recorder.current(), before);
  const disabled = await fixture({ aiRequestLogging: false });
  disabled.chrome.hostPermissionsGranted = false;
  await disabled.recorder.start(identity, true);
  await disabled.recorder.aiRequestStarted(request(disabled.clock));
  assert.equal((await disabled.recorder.current()).ai_request_count, 0);
});

test("start memerlukan izin jaringan; sesi lama tidak otomatis mengaktifkan ruang pencatatan baru", async () => {
  const { recorder, chrome, clock, create } = await fixture();
  chrome.hostPermissionsGranted = false;
  await assert.rejects(recorder.start(identity, true), /Izin pencatatan request AI/);
  assert.equal(await recorder.current(), null);
  chrome.hostPermissionsGranted = true;
  const id = await recorder.start(identity, true);
  const saved = await recorder.current();
  delete saved.network_policy;
  delete saved.ai_pending;
  await chrome.storage.local.set({ [SESSION_PREFIX + id]: saved });
  const upgraded = create();
  await upgraded.initialize();
  const before = (await upgraded.current()).events.length;
  await upgraded.aiRequestStarted(request(clock));
  assert.equal((await upgraded.current()).events.length, before);
  assert.equal((await upgraded.status()).sessions[0].network_enabled, false);
});

test("request aktif: start/complete berkorelasi, retry event tidak menggandakan hitungan, ekspor JSON/CSV", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  const native = request(clock);
  await recorder.aiRequestStarted(native);
  await recorder.aiRequestStarted(native);
  clock.tick(250);
  await recorder.aiRequestFinished(request(clock, { statusCode: 200, fromCache: false }), "completed");
  await recorder.aiRequestFinished(request(clock, { statusCode: 200 }), "completed");
  const s = await recorder.current();
  const started = s.events.find(e => e.type === "ai_request_started");
  const completed = s.events.find(e => e.type === "ai_request_completed");
  assert.equal(s.ai_request_count, 1);
  assert.equal(started.network.tab_context, "focused_active_tab");
  assert.equal(completed.network.request_id, started.network.request_id);
  assert.equal(completed.network.duration_ms, 250);
  assert.equal(completed.network.status_code, 200);
  assert.equal(completed.network.from_cache, false);
  assert.deepEqual(s.ai_pending, {});
  assert.equal(s.ai_services.openai.requests, 1);
  await recorder.finish();
  const final = await recorder.current();
  const json = exportDocument(final);
  assert.equal(json.ai_request_summary.total_requests, 1);
  assert.equal(json.network_policy.destination_scope, "origin_only");
  assert.doesNotMatch(JSON.stringify(json), /private-secret|password|token=hidden|private-notebook|ai_pending/);
  assert.match(toCsv(final), /"ai_service","request_id","request_origin"/);
  assert.match(toCsv(final), /"ChatGPT \/ OpenAI"/);
});

test("request background, browser tidak fokus, dan tanpa tab ditandai tanpa menganggap halaman dipakai", async () => {
  const { recorder, clock, chrome } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock, { tabId: 11 }));
  let event = (await recorder.current()).events.at(-1);
  assert.equal(event.network.tab_context, "background_tab");
  assert.equal(event.active_tab.tab_id, 10);
  assert.match(event.active_tab.url, /colab/);
  chrome.openWindows[0].focused = false;
  await recorder.aiRequestStarted(request(clock, { requestId: "other-1", tabId: 11 }));
  event = (await recorder.current()).events.at(-1);
  assert.equal(event.network.tab_context, "browser_inactive");
  assert.equal(event.status, "chrome_inactive");
  assert.equal(event.active_tab, null);
  await recorder.aiRequestStarted(request(clock, { requestId: "no-tab", tabId: -1 }));
  assert.equal((await recorder.current()).events.at(-1).network.tab_context, "unattributed");
});

test("redirect dan request gagal tercatat; host bukan AI tidak disimpan sebagai layanan yang ditebak", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock));
  clock.tick(20);
  await recorder.aiRequestFinished(request(clock, { statusCode: 307, redirectUrl: "https://api.anthropic.com/v1/private?secret=1" }), "redirected");
  const redirected = (await recorder.current()).events.at(-1);
  assert.equal(redirected.network.redirect_origin, "https://api.anthropic.com");
  await recorder.aiRequestStarted(request(clock, { url: "https://api.anthropic.com/v1/private?secret=1" }));
  clock.tick(10);
  await recorder.aiRequestFinished(request(clock, { url: "https://api.anthropic.com/v1/private", error: "net::ERR_CONNECTION_RESET" }), "failed");
  const s = await recorder.current();
  assert.equal(s.ai_request_count, 2);
  assert.equal(s.ai_services.anthropic.requests, 1);
  assert.equal(s.events.at(-1).network.error, "net::ERR_CONNECTION_RESET");
  assert.equal(s.events.at(-1).network.status_code, null);
  await recorder.aiRequestStarted(request(clock, { requestId: "unknown", url: "https://my-proxy.example/v1/openai" }));
  assert.equal((await recorder.current()).ai_request_count, 2);
});

test("pending request bertahan ketika worker idle lalu completion menyelesaikan ID yang sama", async () => {
  const { recorder, clock, create } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock));
  const logicalId = (await recorder.current()).events.at(-1).network.request_id;
  clock.tick(1000);
  const resumed = create();
  await resumed.initialize();
  await resumed.aiRequestFinished(request(clock, { statusCode: 204 }), "completed");
  const completed = (await resumed.current()).events.at(-1);
  assert.equal(completed.network.request_id, logicalId);
  assert.equal(completed.network.duration_ms, 1000);
});

test("reload/restart menutup pending sebagai tidak pasti, bukan gagal atau sukses palsu", async () => {
  const { recorder, clock, chrome, create } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock));
  clock.tick(1000);
  await chrome.storage.session.clear();
  const restarted = create();
  await restarted.initialize();
  const interrupted = (await restarted.current()).events.find(e => e.type === "ai_request_interrupted");
  assert.equal(interrupted.network.outcome, "unknown");
  assert.equal(interrupted.network.finished_at, null);
  assert.equal(interrupted.network.duration_ms, null);
  assert.equal(interrupted.network.interruption_reason, "browser_or_extension_restart");
  assert.equal(interrupted.certainty, "unknown");
  const count = (await restarted.current()).events.length;
  await restarted.aiRequestFinished(request(clock, { statusCode: 200 }), "completed");
  assert.equal((await restarted.current()).events.length, count);
});

test("pencabutan/pemberian izin membuat penanda celah; tidak menyamarkan celah menjadi nol request", async () => {
  const { recorder, clock, chrome } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock));
  chrome.hostPermissionsGranted = false;
  await recorder.networkPermissionChanged();
  assert.equal((await recorder.current()).network_permission_available, false);
  assert.equal((await recorder.current()).events.at(-1).type, "ai_network_permission_changed");
  await recorder.aiRequestStarted(request(clock, { requestId: "hidden" }));
  assert.equal((await recorder.current()).ai_request_count, 1);
  chrome.hostPermissionsGranted = true;
  await recorder.networkPermissionChanged();
  await recorder.aiRequestStarted(request(clock, { requestId: "back" }));
  assert.equal((await recorder.current()).ai_request_count, 2);
  assert.equal((await recorder.current()).network_permission_available, true);
});

test("request bersamaan tidak saling menimpa; batas pending tetap mempertahankan riwayat", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  await Promise.all(Array.from({ length: 20 }, (_, n) => recorder.aiRequestStarted(request(clock, { requestId: `r-${n}` }))));
  clock.tick(100);
  await Promise.all(Array.from({ length: 20 }, (_, n) => recorder.aiRequestFinished(request(clock, { requestId: `r-${n}`, statusCode: 200 }), "completed")));
  const s = await recorder.current();
  assert.equal(s.ai_request_count, 20);
  assert.equal(s.events.filter(e => e.type === "ai_request_started").length, 20);
  assert.equal(s.events.filter(e => e.type === "ai_request_completed").length, 20);
  assert.deepEqual(s.ai_pending, {});
  assert.equal(new Set(s.events.map(e => e.sequence)).size, s.events.length);
  const limited = await fixture({ maxPendingAiRequests: 1 });
  await limited.recorder.start(identity, true);
  await limited.recorder.aiRequestStarted(request(limited.clock));
  await limited.recorder.aiRequestStarted(request(limited.clock, { requestId: "next" }));
  const limitedSession = await limited.recorder.current();
  assert.equal(limitedSession.ai_request_count, 2);
  assert.equal(limitedSession.events.filter(e => e.type === "ai_request_started").length, 2);
  assert.equal(limitedSession.events.find(e => e.type === "ai_request_interrupted").network.interruption_reason, "pending_limit");
});

test("akhir sesi menutup request terbuka sebagai unknown; kuota berhenti dengan log lama dipertahankan", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  await recorder.aiRequestStarted(request(clock));
  await recorder.finish();
  const s = await recorder.current();
  assert.deepEqual(s.ai_pending, {});
  assert.equal(s.events.at(-2).type, "ai_request_interrupted");
  assert.equal(s.events.at(-2).network.interruption_reason, "session_ended");
  assert.equal(s.events.at(-1).type, "session_ended");
  const full = await fixture();
  await full.recorder.start(identity, true);
  await full.recorder.aiRequestStarted(request(full.clock));
  full.settings.storageBudgetBytes = await full.recorder.storageBytes();
  await assert.rejects(full.recorder.aiRequestStarted(request(full.clock, { requestId: "exceeds-limit" })), /Batas penyimpanan/);
  const paused = await full.recorder.current();
  assert.equal(paused.status, "paused_storage");
  assert.equal(paused.ai_request_count, 1);
  assert.ok(paused.events.some(e => e.type === "ai_request_interrupted" && e.network.interruption_reason === "storage_paused"));
});
