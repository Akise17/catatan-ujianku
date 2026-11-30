import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { fakeChrome, fixture, identity } from "./fake-chrome.js";
import { CONFIG } from "../extension/config.js";
import { HEARTBEAT } from "../extension/lib/recorder.js";
import { AI_NOTICE_VERSION, NETWORK_ORIGINS } from "../extension/lib/ai-services.js";

test("listener MV3: pesan popup, tab aktif, navigasi teredaksi, fokus, alarm, selesai dan download", async () => {
  const chrome = fakeChrome();
  globalThis.chrome = chrome;
  await import("../extension/background.js?integration");
  const request = message => new Promise(resolve => {
    const keepOpen = chrome.runtime.onMessage.listeners[0](message, { id: chrome.runtime.id, url: chrome.runtime.getURL("popup.html") }, resolve);
    assert.equal(keepOpen, true);
  });
  assert.equal((await request({ type: "START", identity, consent: true })).ok, false);
  assert.equal((await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION })).ok, true);
  chrome.openWindows[0].tabs[0].active = false;
  const tab = chrome.openWindows[0].tabs[1];
  tab.active = true;
  tab.windowId = 1;
  await chrome.tabs.onActivated.emit({ tabId: tab.id, windowId: 1 });
  await chrome.tabs.onUpdated.emit(tab.id, { url: "https://chatgpt.com/?changed=1" }, tab);
  let status = (await request({ type: "STATUS" })).value;
  const current = () => status.sessions[0];
  assert.equal(current().activity.active_tab.tab_id, tab.id);
  assert.equal(current().activity.active_tab.url, "https://chatgpt.com/");
  assert.equal(current().event_count, 3);
  // URL berubah pada tab aktif jendela BACKGROUND tidak boleh dicatat.
  await chrome.tabs.onUpdated.emit(99, { url: "https://other.example" }, { active: true, id: 99, windowId: 2 });
  status = (await request({ type: "STATUS" })).value;
  assert.equal(current().event_count, 3);
  chrome.openWindows[0].focused = false;
  await chrome.windows.onFocusChanged.emit(-1);
  await chrome.alarms.onAlarm.emit({ name: HEARTBEAT });
  status = (await request({ type: "STATUS" })).value;
  assert.equal(current().activity.status, "chrome_inactive");
  assert.equal(current().activity.active_tab, null);
  assert.equal((await request({ type: "STATUS" })).value.sessions[0].status, "recording");
  const ended = await request({ type: "FINISH" });
  assert.equal(ended.ok, true);
  assert.equal(chrome.downloadMap.size, 2);
  status = (await request({ type: "STATUS" })).value;
  assert.equal(current().status, "ended");
  const count = current().event_count;
  await chrome.tabs.onActivated.emit({ tabId: tab.id, windowId: 1 });
  await chrome.alarms.onAlarm.emit({ name: HEARTBEAT });
  status = (await request({ type: "STATUS" })).value;
  assert.equal(current().event_count, count);
  assert.equal(chrome.runtime.onMessage.listeners[0]({ type: "STATUS" }, { id: "foreign", url: "https://example.com" }, () => {}), false);
  delete globalThis.chrome;
});

test("pemulihan awal gagal tetap mengizinkan status, akhir sesi, dan ekspor log tersimpan", async () => {
  const { recorder, chrome } = await fixture();
  const id = await recorder.start(identity, true);
  chrome.windows.getAll = async () => { throw new Error("Window API temporarily unavailable"); };
  globalThis.chrome = chrome;
  await import("../extension/background.js?startup-failure");
  const request = message => new Promise(resolve => {
    chrome.runtime.onMessage.listeners[0](message, { id: chrome.runtime.id, url: chrome.runtime.getURL("popup.html") }, resolve);
  });
  const status = await request({ type: "STATUS" });
  assert.equal(status.ok, true);
  assert.equal(status.value.current_session_id, id);
  assert.match(status.value.error, /Pemulihan pencatatan gagal/);
  const ended = await request({ type: "FINISH" });
  assert.equal(ended.ok, true);
  assert.equal(chrome.downloadMap.size, 2);
  const saved = await recorder.session(id);
  assert.equal(saved.status, "ended");
  assert.equal(saved.events.at(-1).type, "session_ended");
  assert.ok(saved.events.some(e => e.type === "interruption" && e.interruption.certainty === "unknown"));
  delete globalThis.chrome;
});

test("Drive tertaut tanpa token: akhir sesi tidak mengunduh JSON/CSV, termasuk jika antrean gagal disimpan", async () => {
  const chrome = fakeChrome(); globalThis.chrome = chrome;
  try {
    await chrome.storage.local.set({ "uts:drive": { enabled: true, folder: { id: "linked-folder", name: "UTS" } } });
    await import("../extension/background.js?drive-no-auto-download");
    const request = message => new Promise(resolve => chrome.runtime.onMessage.listeners[0](message, { id: chrome.runtime.id, url: chrome.runtime.getURL("popup.html") }, resolve));
    const started = await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION });
    assert.equal(started.ok, true);
    const ended = await request({ type: "FINISH" });
    assert.equal(ended.ok, true); assert.equal(ended.value.destination, "drive");
    assert.equal(ended.value.json, null); assert.equal(ended.value.csv, null);
    // Node fixture has no IndexedDB: queue failure must not trigger downloads.
    assert.match(ended.value.mediaError, /IndexedDB/);
    assert.equal(chrome.downloadMap.size, 0);
    const saved = (await request({ type: "SESSION_FOR_UPLOAD", id: started.value })).value;
    assert.equal(saved.status, "ended"); assert.equal(saved.events.at(-1).type, "session_ended");
    assert.equal((await request({ type: "EXPORT", id: started.value, format: "json" })).ok, true);
    assert.equal(chrome.downloadMap.size, 1);
  } finally { delete globalThis.chrome; }
});

test("listener jaringan Chrome menerima start/completion dan menanggapi perubahan izin", async () => {
  const chrome = fakeChrome();
  globalThis.chrome = chrome;
  await import("../extension/background.js?ai-network-integration");
  const request = message => new Promise(resolve => chrome.runtime.onMessage.listeners[0](message, { id: chrome.runtime.id, url: chrome.runtime.getURL("popup.html") }, resolve));
  assert.equal((await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION })).ok, true);
  for (const signal of Object.values(chrome.webRequest)) {
    const args = signal.registrations[0];
    assert.equal(args.length, 1); // Filter saja; tanpa requestBody/header/blocking.
    assert.deepEqual(args[0].types, ["xmlhttprequest"]);
    assert.ok(!args[0].urls.includes("<all_urls>"));
  }
  const native = { requestId: "native-1", url: "https://api.openai.com/secret?token=private", type: "xmlhttprequest", method: "POST", tabId: 10, timeStamp: Date.now() };
  await chrome.webRequest.onBeforeRequest.emit(native);
  await chrome.webRequest.onCompleted.emit({ ...native, timeStamp: Date.now(), statusCode: 200 });
  let status = (await request({ type: "STATUS" })).value.sessions[0];
  assert.equal(status.ai_request_count, 1);
  assert.equal(status.ai_services[0].service_id, "openai");
  chrome.hostPermissionsGranted = false;
  await chrome.permissions.onRemoved.emit({ origins: NETWORK_ORIGINS });
  status = (await request({ type: "STATUS" })).value.sessions[0];
  assert.equal(status.network_permission_available, false);
  assert.equal((await request({ type: "FINISH" })).ok, true);
  delete globalThis.chrome;
});
