import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { fixture, identity, activeTab } from "./fake-chrome.js";
import { HEARTBEAT, INDEX_KEY, SESSION_PREFIX } from "../extension/lib/recorder.js";

test("validasi identitas/pemberitahuan; start hanya mencatat tab terfokus dan membersihkan URL", async () => {
  const { recorder, chrome } = await fixture();
  await assert.rejects(recorder.start(identity, false), /pemberitahuan/);
  await assert.rejects(recorder.start({ ...identity, nim: " " }, true), /ID/);
  await assert.rejects(recorder.start({ ...identity, nama: "A\nB" }, true), /nama/i);
  await recorder.start(identity, true);
  const s = await recorder.current();
  assert.equal(s.events.length, 1);
  assert.equal(s.events[0].type, "session_started");
  assert.equal(s.events[0].active_tab.url, "https://colab.research.google.com/drive/test");
  assert.doesNotMatch(JSON.stringify(s.events), /chatgpt|secret|#cell/);
  assert.equal(chrome.alarmMap.get(HEARTBEAT).periodInMinutes, 0.5);
  assert.equal(chrome.badge, "REC");
});

test("perpindahan tab, perubahan URL/judul aktif, dan background tidak dianggap digunakan", async () => {
  const { recorder, chrome, clock } = await fixture();
  await recorder.start(identity, true);
  chrome.openWindows[0].tabs[1].url = "https://claude.ai/chat/background";
  await recorder.observe("tab_updated");
  assert.equal((await recorder.current()).events.length, 1);
  clock.tick(1000);
  chrome.openWindows[0].tabs[0].active = false;
  chrome.openWindows[0].tabs[1].active = true;
  await recorder.observe("tab_activated");
  assert.equal((await recorder.current()).events.at(-1).type, "active_tab_changed");
  clock.tick(1000);
  activeTab(chrome).url = "https://chatgpt.com/c/123?token=hide#message";
  await recorder.observe("tab_updated");
  assert.equal((await recorder.current()).events.at(-1).type, "active_url_changed");
  assert.equal((await recorder.current()).events.at(-1).active_tab.url, "https://chatgpt.com/c/123");
  activeTab(chrome).title = "Judul baru";
  await recorder.observe("tab_updated");
  assert.equal((await recorder.current()).events.at(-1).type, "active_title_changed");
});

test("pindah jendela Chrome tetap aktif; jendela terakhir tidak disalahartikan sebagai terfokus", async () => {
  const { recorder, chrome } = await fixture();
  await recorder.start(identity, true);
  chrome.openWindows[0].focused = false;
  chrome.openWindows.push({ id: 2, focused: true, state: "normal", tabs: [{ id: 20, active: true, url: "https://gemini.google.com/app", title: "Gemini" }] });
  await recorder.observe("window_focus_changed");
  assert.equal((await recorder.current()).events.at(-1).type, "active_window_changed");
  assert.equal((await recorder.current()).activity.status, "chrome_active");
  chrome.openWindows[1].focused = false;
  await recorder.observe("window_focus_changed");
  const e = (await recorder.current()).events.at(-1);
  assert.equal(e.type, "chrome_inactive");
  assert.equal(e.active_tab, null);
});

test("perubahan query/fragment aktif tetap punya event tanpa menyimpan bagian URL rahasia", async () => {
  const { recorder, chrome } = await fixture();
  await recorder.start(identity, true);
  activeTab(chrome).url = "https://colab.research.google.com/drive/test?token=new-secret#other-cell";
  await recorder.observe("tab_updated", { tab_id: 10, window_id: 1, url_changed: true });
  const event = (await recorder.current()).events.at(-1);
  assert.equal(event.type, "active_url_changed");
  assert.equal(event.details.sanitized_url_unchanged, true);
  assert.doesNotMatch(JSON.stringify(event), /secret|token=|#other/);
});

test("beralih aplikasi lalu kembali: 90 detik tidak aktif dengan heartbeat, tanpa menebak aplikasi", async () => {
  const { recorder, chrome, clock } = await fixture();
  await recorder.start(identity, true);
  clock.tick(5000);
  chrome.openWindows[0].focused = false;
  await recorder.observe("window_focus_changed");
  const leftAt = new Date(clock.value).toISOString();
  for (let n = 0; n < 3; n++) {
    clock.tick(30000);
    await recorder.observe("heartbeat");
    assert.equal((await recorder.current()).events.at(-1).active_tab, null);
  }
  chrome.openWindows[0].focused = true;
  await recorder.observe("window_focus_changed");
  const e = (await recorder.current()).events.at(-1);
  assert.equal(e.type, "chrome_active");
  assert.equal(e.inactive_duration_ms, 90000);
  assert.equal(e.inactive_started_at, leftAt);
  assert.equal(e.active_tab.title, "Notebook UTS");
  assert.doesNotMatch(JSON.stringify(e), /other_app|safari|firefox/i);
});

test("tab berubah ketika Chrome tidak aktif tidak menghasilkan URL aktif", async () => {
  const { recorder, chrome } = await fixture();
  await recorder.start(identity, true);
  chrome.openWindows[0].focused = false;
  await recorder.observe("window_focus_changed");
  const count = (await recorder.current()).events.length;
  activeTab({ openWindows: [{ ...chrome.openWindows[0], focused: true }] }).url = "https://example.com/background";
  await recorder.observe("tab_updated");
  assert.equal((await recorder.current()).events.length, count);
  await recorder.observe("heartbeat");
  assert.equal((await recorder.current()).events.at(-1).active_tab, null);
});

test("perubahan bersamaan diserialkan, tidak menimpa heartbeat atau nomor urut", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  clock.tick(30000);
  await Promise.all(Array.from({ length: 30 }, () => recorder.observe("heartbeat")));
  const events = (await recorder.current()).events;
  assert.equal(events.length, 31);
  assert.deepEqual(events.map(e => e.sequence), Array.from({ length: 31 }, (_, i) => i + 1));
  assert.equal(new Set(events.map(e => e.event_id)).size, 31);
});

test("worker idle bukan restart: state lokal bertahan dan alarm yang hilang dipulihkan", async () => {
  const { recorder, create, clock, chrome } = await fixture();
  const id = await recorder.start(identity, true);
  clock.tick(30000);
  chrome.alarmMap.clear();
  const resumed = create();
  await resumed.initialize();
  await resumed.observe("heartbeat");
  const s = await resumed.current();
  assert.equal(s.id, id);
  assert.equal(s.events.filter(e => e.type === "interruption").length, 0);
  assert.ok(chrome.alarmMap.has(HEARTBEAT));
});

test("restart browser cepat tetap interupsi tidak pasti berdasarkan heartbeat terakhir", async () => {
  const { recorder, create, clock, chrome } = await fixture();
  const id = await recorder.start(identity, true);
  clock.tick(30000);
  await recorder.observe("heartbeat");
  const heartbeat = (await recorder.current()).last_heartbeat_at;
  clock.tick(10000);
  await chrome.storage.session.clear();
  const resumed = create();
  await resumed.initialize();
  const s = await resumed.current();
  const e = s.events.find(e => e.type === "interruption");
  assert.equal(s.id, id);
  assert.equal(e.interruption.from, heartbeat);
  assert.equal(e.interruption.duration_ms, 10000);
  assert.equal(e.interruption.certainty, "unknown");
  assert.equal(e.interruption.reason, "browser_or_extension_restart");
  assert.equal(e.status, "unknown");
  assert.equal(e.active_tab, null);
});

test("jeda heartbeat saat tidur memutus interval tidak aktif; tidak mengarang durasi keluar", async () => {
  const { recorder, clock, chrome } = await fixture();
  await recorder.start(identity, true);
  chrome.openWindows[0].focused = false;
  await recorder.observe("window_focus_changed");
  clock.tick(5 * 60 * 1000);
  chrome.openWindows[0].focused = true;
  await recorder.observe("heartbeat");
  const s = await recorder.current();
  assert.equal(s.events.find(e => e.type === "interruption").interruption.duration_ms, 300000);
  assert.equal(s.events.findLast(e => e.type === "chrome_active").inactive_duration_ms, undefined);
  assert.equal(s.inactive_since, null);
});

test("jam perangkat mundur menghasilkan interupsi, tanpa durasi negatif", async () => {
  const { recorder, clock } = await fixture();
  await recorder.start(identity, true);
  clock.tick(-60000);
  await recorder.observe("heartbeat");
  const e = (await recorder.current()).events.find(e => e.type === "interruption");
  assert.equal(e.interruption.reason, "clock_changed");
  assert.equal(e.interruption.duration_ms, null);
});

test("akhir sesi tanpa kode menyimpan waktu dan menghentikan pencatatan", async () => {
  const { recorder, chrome, clock } = await fixture();
  await recorder.start(identity, true);
  assert.equal((await recorder.current()).status, "recording");
  clock.tick(30000);
  await recorder.observe("heartbeat");
  await recorder.finish();
  const s = await recorder.current();
  assert.equal(s.status, "ended");
  assert.equal(s.events.at(-1).type, "session_ended");
  assert.equal(s.ended_at, new Date(clock.value).toISOString());
  assert.equal(chrome.alarmMap.has(HEARTBEAT), false);
  const count = s.events.length;
  activeTab(chrome).url = "https://example.com/after-exam";
  await recorder.observe("tab_updated");
  await recorder.observe("heartbeat");
  assert.equal((await recorder.current()).events.length, count);
  await recorder.finish();
  assert.equal((await recorder.current()).events.length, count);
});

test("mengakhiri saat tidak aktif menutup interval hanya sampai waktu akhir sesi", async () => {
  const { recorder, chrome, clock } = await fixture();
  await recorder.start(identity, true);
  chrome.openWindows[0].focused = false;
  await recorder.observe("window_focus_changed");
  clock.tick(20000);
  await recorder.finish();
  const e = (await recorder.current()).events.at(-1);
  assert.equal(e.status, "chrome_inactive");
  assert.equal(e.inactive_duration_ms, 20000);
});

test("pasangan NIM/kode sama tetap punya session ID baru dan arsip tidak tertimpa", async () => {
  const { recorder } = await fixture();
  const first = await recorder.start(identity, true);
  await assert.rejects(recorder.start(identity, true), /Masih ada sesi/);
  await recorder.finish();
  const copy = await recorder.session(first);
  const second = await recorder.start(identity, true);
  assert.notEqual(first, second);
  assert.deepEqual(await recorder.session(first), copy);
  const status = await recorder.status();
  assert.equal(status.sessions.length, 2);
});

test("kuota: log lama dipertahankan, jeda ditandai, notifikasi, dan akhir masih dapat disimpan", async () => {
  const { recorder, chrome, settings } = await fixture();
  await recorder.start(identity, true);
  const original = (await recorder.current()).events[0];
  settings.storageBudgetBytes = await chrome.storage.local.getBytesInUse(null);
  await assert.rejects(recorder.observe("heartbeat"), /batas|Batas/);
  const paused = await recorder.current();
  assert.equal(paused.status, "paused_storage");
  assert.deepEqual(paused.events[0], original);
  assert.equal(paused.events.at(-1).type, "storage_paused");
  assert.equal(chrome.badge, "!");
  assert.ok(chrome.notices.length);
  await recorder.finish();
  assert.equal((await recorder.current()).status, "ended");
  const id = (await recorder.current()).id;
  assert.equal((await recorder.download(id, "json")).status, "in_progress");
});

test("kegagalan write aktual terlihat; retry menyimpan interupsi dan melanjutkan", async () => {
  const { recorder, chrome, clock } = await fixture();
  await recorder.start(identity, true);
  chrome.storage.local.failNext = true;
  await assert.rejects(recorder.observe("heartbeat"), /Disk write failed/);
  assert.equal((await recorder.current()).status, "paused_storage");
  clock.tick(1000);
  await recorder.retryStorage();
  assert.equal((await recorder.current()).status, "recording");
  assert.equal((await recorder.status()).error, null);
  assert.ok((await recorder.current()).events.some(e => e.type === "storage_resumed"));
});

test("gagal menyimpan akhir tidak melaporkan sesi selesai dan dapat dicoba ulang", async () => {
  const { recorder, chrome } = await fixture();
  await recorder.start(identity, true);
  chrome.storage.local.failNext = true;
  await assert.rejects(recorder.finish(), /Log belum tersimpan/);
  assert.equal((await recorder.current()).status, "recording");
  assert.ok(chrome.alarmMap.has(HEARTBEAT));
  await recorder.finish();
  assert.equal((await recorder.current()).status, "ended");
});

test("ekspor JSON/CSV, status unduhan, unduhan gagal lalu retry tanpa menghapus log", async () => {
  const { recorder, chrome } = await fixture();
  const id = await recorder.start(identity, true);
  await assert.rejects(recorder.download(id, "json"), /Akhiri/);
  await recorder.finish();
  const events = (await recorder.current()).events;
  chrome.failDownload = true;
  const failed = await recorder.download(id, "json");
  assert.equal(failed.status, "interrupted");
  assert.deepEqual((await recorder.current()).events, events);
  chrome.failDownload = false;
  const json = await recorder.download(id, "json");
  const csv = await recorder.download(id, "csv");
  const jsonFile = chrome.downloadMap.get(json.download_id).options;
  assert.match(jsonFile.filename, /2026001_UTS-A_2026-11-25T02-00-00-000Z_/);
  const doc = JSON.parse(decodeURIComponent(jsonFile.url.slice(jsonFile.url.indexOf(",") + 1)));
  assert.equal(doc.session_id, id);
  assert.deepEqual(doc.identity, identity);
  assert.equal(doc.events.at(-1).type, "session_ended");
  const csvUrl = chrome.downloadMap.get(csv.download_id).options.url;
  assert.match(decodeURIComponent(csvUrl), /"session_id","nama","nim"/);
  chrome.downloadMap.get(json.download_id).state = "complete";
  await recorder.downloadChanged(json.download_id);
  assert.equal((await recorder.current()).exports.json.status, "complete");
  chrome.downloadMap.get(csv.download_id).state = "interrupted";
  chrome.downloadMap.get(csv.download_id).error = "USER_CANCELED";
  await recorder.downloadChanged(csv.download_id);
  assert.equal((await recorder.current()).exports.csv.error, "USER_CANCELED");
  assert.equal((await recorder.download(id, "csv")).status, "in_progress");
  assert.deepEqual((await recorder.current()).events, events);
  assert.ok((await chrome.storage.local.get(INDEX_KEY))[INDEX_KEY].session_ids.includes(id));
  assert.ok((await chrome.storage.local.get(SESSION_PREFIX + id))[SESSION_PREFIX + id]);
});
