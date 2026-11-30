import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getPlatform } from "../extension/lib/platform.js";
import { Recorder, HEARTBEAT } from "../extension/lib/recorder.js";
import { CONFIG } from "../extension/config.js";
import { fixture, fakeChrome, identity, activeTab } from "./fake-chrome.js";
import { zipDirectory } from "../scripts/lib/zip.mjs";
import { AI_NOTICE_VERSION } from "../extension/lib/ai-services.js";

const firefoxConfig = { browserFamily: "firefox", browserLabel: "Firefox" };

test("platform Firefox memilih browser Promise API dan label/status Firefox", () => {
  const native = { runtime: { getBrowserInfo() {} } };
  const callbackAlias = { runtime: {} };
  const platform = getPlatform({ browser: native, chrome: callbackAlias });
  assert.equal(platform.api, native);
  assert.equal(platform.label, "Firefox");
  assert.equal(platform.activeStatus, "firefox_active");
  assert.equal(platform.inactiveStatus, "firefox_inactive");
  assert.equal(getPlatform({ chrome: callbackAlias }).family, "chrome");
});

test("Firefox: tab/fokus, 90 detik tidak aktif, lalu ekspor menyebut Firefox", async () => {
  const { recorder, chrome, clock } = await fixture(firefoxConfig);
  await recorder.start(identity, true);
  assert.equal((await recorder.current()).activity.status, "firefox_active");
  activeTab(chrome).url = "https://user:password@example.com/exam?token=hidden#cell";
  await recorder.observe("tab_updated");
  chrome.openWindows[0].focused = false;
  await recorder.observe("window_focus_changed");
  for (let n = 0; n < 3; n++) { clock.tick(30000); await recorder.observe("heartbeat"); }
  chrome.openWindows[0].focused = true;
  await recorder.observe("window_focus_changed");
  const returned = (await recorder.current()).events.at(-1);
  assert.equal(returned.type, "firefox_active");
  assert.equal(returned.inactive_duration_ms, 90000);
  assert.equal(returned.active_tab.url, "https://example.com/exam");
  const id = await recorder.finish();
  const json = await recorder.download(id, "json");
  await recorder.download(id, "csv");
  const url = chrome.downloadMap.get(json.download_id).options.url;
  assert.match(url, /^blob:/);
  const doc = await (await fetch(url)).json();
  assert.equal(doc.browser.family, "firefox");
  assert.match(doc.timing_note, /Firefox/);
  assert.doesNotMatch(JSON.stringify(doc), /chrome_active|chrome_inactive|password|token=hidden/);
  assert.ok(doc.events.some(e => e.type === "firefox_inactive" && e.active_tab === null));
  const count = doc.events.length;
  await recorder.observe("heartbeat");
  assert.equal((await recorder.current()).events.length, count);
  chrome.downloadMap.get(json.download_id).state = "complete";
  await recorder.downloadChanged(json.download_id);
  await assert.rejects(fetch(url), /fetch failed/);
});

test("Firefox tanpa setAccessLevel/getBytesInUse tetap menghitung anggaran dan menangani kuota", async () => {
  const native = fakeChrome();
  native.storage.local.setAccessLevel = undefined;
  native.storage.local.getBytesInUse = undefined;
  const settings = { ...CONFIG, ...firefoxConfig };
  const recorder = new Recorder(native, settings);
  await recorder.initialize();
  await recorder.start(identity, true);
  const status = await recorder.status();
  assert.ok(status.storage_bytes > 100);
  assert.equal(status.storage_bytes, native.storage.local.size(native.storage.local.data));
  settings.storageBudgetBytes = status.storage_bytes;
  await assert.rejects(recorder.observe("heartbeat"), /Batas penyimpanan/);
  assert.equal((await recorder.current()).status, "paused_storage");
  assert.equal(native.badge, "!");
  await recorder.finish();
  assert.equal((await recorder.current()).events.at(-1).type, "session_ended");
});

test("Firefox: error unduhan tidak menyimpan isi URL dan Blob dapat diunduh ulang setelah gagal", async () => {
  const { recorder, chrome } = await fixture(firefoxConfig);
  const id = await recorder.start(identity, true);
  await recorder.finish();
  const before = (await recorder.current()).events;
  const download = chrome.downloads.download;
  chrome.downloads.download = async () => { throw new Error("Access denied for URL data:application/json,PRIVATE_LOG_CONTENT"); };
  const failed = await recorder.download(id, "json");
  assert.equal(failed.status, "interrupted");
  assert.doesNotMatch(failed.error, /PRIVATE_LOG_CONTENT|data:/);
  chrome.downloads.download = download;
  const retry = await recorder.download(id, "json");
  assert.equal(retry.status, "in_progress");
  assert.deepEqual((await recorder.current()).events, before);
  const url = chrome.downloadMap.get(retry.download_id).options.url;
  assert.equal((await (await fetch(url)).json()).session_id, id);
  chrome.downloadMap.get(retry.download_id).state = "interrupted";
  chrome.downloadMap.get(retry.download_id).error = "USER_CANCELED";
  await recorder.downloadChanged(retry.download_id);
  await assert.rejects(fetch(url), /fetch failed/);
});

test("Firefox: event page idle bukan restart; restart menghasilkan interupsi tidak pasti", async () => {
  const { recorder, chrome, clock, create } = await fixture(firefoxConfig);
  const id = await recorder.start(identity, true);
  clock.tick(30000);
  chrome.alarmMap.clear();
  const idle = create();
  await idle.initialize();
  assert.equal((await idle.current()).events.filter(e => e.type === "interruption").length, 0);
  assert.ok(chrome.alarmMap.has(HEARTBEAT));
  await chrome.storage.session.clear();
  clock.tick(10000);
  const restarted = create();
  await restarted.initialize();
  const s = await restarted.current();
  assert.equal(s.id, id);
  assert.equal(s.activity.status, "firefox_active");
  assert.equal(s.events.find(e => e.type === "interruption").interruption.certainty, "unknown");
});

test("listener Firefox memakai satu argumen, native Promise API, dan filter jendela yang didukung", async () => {
  const native = fakeChrome();
  native.runtime.getBrowserInfo = async () => ({ name: "Firefox", version: "140" });
  native.runtime.getURL = file => `moz-extension://firefox-test/${file}`;
  native.storage.local.setAccessLevel = undefined;
  native.storage.local.getBytesInUse = undefined;
  native.windows.getAll = async options => {
    assert.deepEqual(options.windowTypes, ["normal", "popup"]);
    return structuredClone(native.openWindows);
  };
  const originalListener = native.windows.onFocusChanged.addListener;
  native.windows.onFocusChanged.addListener = (...args) => {
    assert.equal(args.length, 1, "Firefox menolak argumen filters pada listener fokus");
    originalListener(...args);
  };
  globalThis.browser = native;
  globalThis.chrome = { runtime: {}, storage: {} }; // Alias callback tidak dipakai.
  try {
    await import("../extension/background.js?firefox-native");
    const request = message => new Promise(resolve => native.runtime.onMessage.listeners[0](message, { id: native.runtime.id, url: native.runtime.getURL("popup.html") }, resolve));
    assert.equal((await request({ type: "START", identity, consent: true, networkNoticeVersion: AI_NOTICE_VERSION })).ok, true);
    native.openWindows[0].focused = false;
    await native.windows.onFocusChanged.emit(-1);
    await native.alarms.onAlarm.emit({ name: HEARTBEAT });
    const status = await request({ type: "STATUS" });
    assert.equal(status.value.sessions[0].activity.status, "firefox_inactive");
    assert.equal(status.value.sessions[0].activity.active_tab, null);
    const network = { requestId: "firefox-ai-1", type: "xmlhttprequest", url: "https://generativelanguage.googleapis.com/private?key=secret", method: "POST", tabId: 10, timeStamp: Date.now() };
    await native.webRequest.onBeforeRequest.emit(network);
    await native.webRequest.onErrorOccurred.emit({ ...network, error: "NS_ERROR_NET_RESET", timeStamp: Date.now() });
    const networkStatus = (await request({ type: "STATUS" })).value.sessions[0];
    assert.equal(networkStatus.ai_request_count, 1);
    assert.equal(networkStatus.ai_services[0].service_id, "google_gemini");
    assert.equal((await request({ type: "FINISH" })).ok, true);
    assert.equal(native.downloadMap.size, 2);
  } finally {
    delete globalThis.browser;
    delete globalThis.chrome;
  }
});

test("manifest Firefox lintas OS dan ZIP memakai path portabel serta checksum ZIP standar", async () => {
  const manifest = JSON.parse(await readFile(new URL("../manifests/firefox.json", import.meta.url), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.background.scripts, ["background.js"]);
  assert.equal(manifest.background.service_worker, undefined);
  assert.equal(manifest.browser_specific_settings.gecko.strict_min_version, "140.0");
  assert.equal(manifest.browser_specific_settings.gecko.strict_max_version, undefined);
  assert.equal(manifest.applications, undefined);
  assert.deepEqual(manifest.host_permissions, ["http://*/*", "https://*/*"]);
  assert.equal(manifest.content_scripts, undefined);
  const dir = await mkdtemp(path.join(os.tmpdir(), "uts-zip-test-"));
  try {
    await mkdir(path.join(dir, "lib"));
    await writeFile(path.join(dir, "lib", "data.txt"), "123456789");
    const archive = await zipDirectory(dir);
    assert.equal(archive.readUInt32LE(0), 0x04034b50);
    assert.equal(archive.readUInt32LE(14), 0xcbf43926); // CRC32 vector standar.
    const nameLength = archive.readUInt16LE(26);
    assert.equal(archive.subarray(30, 30 + nameLength).toString(), "lib/data.txt");
    assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50);
    assert.equal(archive.readUInt16LE(archive.length - 12), 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
