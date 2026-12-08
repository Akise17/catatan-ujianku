import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { TRANSLATIONS } from "../extension/lib/translations.js";
import { t, getLanguage, setLanguage, initializeI18n, LANGUAGE_KEY, translateStored } from "../extension/lib/i18n.js";
import { startExam } from "../extension/lib/start-exam.js";
import { COUNTDOWN_KEY, startCountdown } from "../extension/lib/countdown.js";
import { MediaService } from "../extension/lib/media-service.js";
import { makeExport } from "../extension/lib/export.js";
import { CONFIG } from "../extension/config.js";
import { fakeChrome, fixture, identity } from "./fake-chrome.js";
import { MemoryMedia, streamOf, FakeMediaRecorder } from "./media-fixture.js";

test("English is the default; invalid/unset preferences fall back to English", async () => {
  assert.equal(getLanguage(), "en");
  const api = fakeChrome({ language: "id" });
  delete api.storage.local.data[LANGUAGE_KEY];
  api.i18n = { getUILanguage: () => "id" };
  await initializeI18n(api);
  assert.equal(getLanguage(), "en"); assert.equal(t("ui.start"), "Start exam");
  assert.equal(setLanguage("unknown"), "en");
});

test("both catalogs contain matching keys/placeholders and preserve user values", () => {
  assert.deepEqual(Object.keys(TRANSLATIONS.en).sort(), Object.keys(TRANSLATIONS.id).sort());
  for (const [key, english] of Object.entries(TRANSLATIONS.en)) {
    assert.ok(english && TRANSLATIONS.id[key], key);
    assert.deepEqual((english.match(/\{\d+\}/g) || []).sort(), (TRANSLATIONS.id[key].match(/\{\d+\}/g) || []).sort(), key);
  }
  setLanguage("en");
  assert.equal(t("ui.sentFile", "<b>student.json</b>"), "<b>student.json</b> — sent");
  assert.ok(t("drive.connected", TRANSLATIONS.id["background.unknown"]).includes(TRANSLATIONS.id["background.unknown"]));
});

test("language changes persist and saved app errors can be displayed in either language", async () => {
  const api = fakeChrome({ language: "en" }); await initializeI18n(api);
  await api.storage.local.set({ [LANGUAGE_KEY]: "id" });
  await api.storage.onChanged.emit({ [LANGUAGE_KEY]: { newValue: "id" } }, "local");
  assert.equal(t("ui.start"), "Mulai ujian");
  setLanguage("en");
  const saved = `${TRANSLATIONS.id["drive.folderAccess"]} (HTTP 403). ${TRANSLATIONS.id["drive.apiDisabled"]}`;
  assert.match(translateStored(saved), /^Cannot access the folder \(HTTP 403\).*Google Drive API is not enabled/);
  assert.equal(translateStored("UNRECOGNIZED_PROVIDER_ERROR"), "UNRECOGNIZED_PROVIDER_ERROR");
  await initializeI18n(api); assert.equal(getLanguage(), "id");
});

test("popup has catalog keys for visible labels; manifest localization is bundled with EN fallback", async () => {
  const html = await readFile(new URL("../extension/popup.html", import.meta.url), "utf8");
  for (const match of html.matchAll(/data-i18n(?:-aria-label|-placeholder)?="([^"]+)"/g)) assert.ok(TRANSLATIONS.en[match[1]], match[1]);
  for (const match of html.matchAll(/>([^<>]+)</g)) assert.ok(!match[1].trim() || ["—", "0", "/"].includes(match[1].trim()), `Hardcoded HTML text: ${match[1]}`);
  for (const path of ["../extension/manifest.json", "../manifests/firefox.json"]) {
    const manifest = JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
    assert.equal(manifest.default_locale, "en");
    for (const locale of ["en", "id"]) {
      const catalog = JSON.parse(await readFile(new URL(`../extension/_locales/${locale}/messages.json`, import.meta.url), "utf8"));
      for (const value of [manifest.name, manifest.description, manifest.action.default_title]) assert.ok(catalog[value.match(/^__MSG_(.+)__$/)[1]].message);
    }
  }
  const directory = new URL("../extension/lib/", import.meta.url);
  for (const name of await readdir(directory)) if (name.endsWith(".js") && name !== "translations.js") {
    const source = await readFile(new URL(name, directory), "utf8");
    for (const match of source.matchAll(/\bt\("([^"]+)"/g)) assert.ok(TRANSLATIONS.en[match[1]], `${name}: ${match[1]}`);
  }
});

test("session export notes keep the start language across UI changes and machine fields remain stable", async () => {
  const { recorder } = await fixture(); setLanguage("en");
  const id = await recorder.start(identity, true); await recorder.finish();
  const session = await recorder.session(id); const english = makeExport(session, "json").content;
  assert.match(JSON.parse(english).screen_note, /^A full monitor/);
  setLanguage("id"); assert.equal(makeExport(session, "json").content, english);
  assert.match(makeExport(session, "csv").content, /"nama","nim","kode_ujian"/);
  const id2 = await recorder.start(identity, true); await recorder.finish();
  assert.match(JSON.parse(makeExport(await recorder.session(id2), "json").content).screen_note, /^Video seluruh monitor/);
});

async function starting(select) {
  const { recorder } = await fixture(); setLanguage("en");
  const store = new MemoryMedia(); let selections = 0;
  const service = new MediaService(CONFIG, "chrome", {
    note: (action, item) => recorder.screenEvent(item.session_id, action, item),
    session: id => recorder.session(id), current: () => recorder.current(),
    settings: async () => ({ enabled: false }), token: async () => "TEST", disconnect: async () => {}, notify: async () => {}
  }, { store, select: async () => { selections++; return select(); }, screenOptions: { Recorder: FakeMediaRecorder, estimate: async () => ({}) } });
  return { recorder, service, store, selections: () => selections, start: (recordScreen = true, args = {}, countdown) => startExam(recorder, (action, data) => service.call(action, data), { identity, consent: true, recordScreen, ...args }, countdown) };
}

test("window, tab and unverifiable sources are rejected before creating an exam", async () => {
  for (const settings of [{ displaySurface: "window" }, { displaySurface: "browser" }, {}]) {
    const stream = streamOf(settings); const flow = await starting(() => stream);
    await assert.rejects(flow.start(), /Entire Screen|entire screen source/);
    assert.equal(await flow.recorder.current(), null);
    assert.equal((await flow.recorder.index()).session_ids.length, 0);
    assert.equal((await flow.store.all()).length, 0); assert.equal(stream.track.stopped, true);
  }
});

test("cancelled screen permission leaves no new session and can be retried", async () => {
  let cancelled = true;
  const flow = await starting(() => { if (cancelled) throw Object.assign(new Error("cancelled"), { name: "NotAllowedError" }); return streamOf(); });
  await assert.rejects(flow.start(), /cancelled or denied/); assert.equal(await flow.recorder.current(), null);
  cancelled = false; await flow.start(); assert.equal((await flow.recorder.current()).status, "recording");
  await flow.service.stop(); await flow.recorder.finish();
});

test("no recording flag starts with logs only and never opens a screen picker", async () => {
  const flow = await starting(() => { throw new Error("Picker must not be called"); });
  await flow.start(false); assert.equal(flow.selections(), 0);
  assert.equal((await flow.recorder.current()).record_screen_requested, false);
  await flow.recorder.finish();
});

test("identity and consent are validated before requesting screen permission", async () => {
  const flow = await starting(() => streamOf());
  await assert.rejects(flow.start(true, { consent: false }), /Accept the logging notice/);
  await assert.rejects(flow.start(true, { identity: { ...identity, nim: "" } }), /ID/);
  assert.equal(flow.selections(), 0); assert.equal(await flow.recorder.current(), null);
});

test("an entire monitor starts recording and duplicate starts do not open another picker", async () => {
  const stream = streamOf(); const flow = await starting(() => stream);
  await flow.start();
  const session = await flow.recorder.current();
  assert.equal(session.record_screen_requested, true); assert.equal(flow.service.phase, "recording");
  await assert.rejects(flow.start(), /already active/); assert.equal(flow.selections(), 1);
  await flow.service.stop(); await flow.recorder.finish(); assert.equal(stream.track.stopped, true);
});

test("recorder failure after monitor approval closes the attempted session and stops tracks", async () => {
  const stream = streamOf(); const flow = await starting(() => stream);
  flow.service.screen.Recorder = class extends FakeMediaRecorder { start() { throw new Error("encoder failed"); } };
  await assert.rejects(flow.start(), /exam was cancelled.*encoder failed/);
  assert.equal((await flow.recorder.current()).status, "ended");
  assert.equal((await flow.recorder.current()).end_reason, "screen_start_failed");
  assert.equal(stream.track.stopped, true);
});

test("logs and video wait through 3, 2, 1; screen approval comes before the countdown", async () => {
  for (const recordScreen of [false, true]) {
    const flow = await starting(() => streamOf());
    const api = flow.recorder.chrome, steps = [];
    await flow.start(recordScreen, {}, () => startCountdown(api, { wait: async ms => {
      steps.push((await api.storage.session.get(COUNTDOWN_KEY))[COUNTDOWN_KEY].remaining);
      assert.equal(ms, 1000);
      assert.equal(api.badge, String(steps.at(-1)));
      assert.equal(await flow.recorder.current(), null);
      await flow.recorder.observe("heartbeat");
      assert.equal((await flow.recorder.index()).session_ids.length, 0);
      assert.equal(flow.selections(), recordScreen ? 1 : 0);
      assert.equal(flow.service.phase, recordScreen ? "ready" : "idle");
      assert.equal((await flow.store.all()).length, 0);
    } }));
    assert.deepEqual(steps, [3, 2, 1]);
    assert.equal((await api.storage.session.get(COUNTDOWN_KEY))[COUNTDOWN_KEY], undefined);
    assert.equal((await flow.recorder.current()).status, "recording");
    await flow.service.stop(); await flow.recorder.finish();
  }
});

test("screen cancellation or invalid identity never starts the countdown", async () => {
  const flow = await starting(() => { throw Object.assign(Error("cancelled"), { name: "NotAllowedError" }); });
  let countdowns = 0;
  const countdown = async () => { countdowns++; };
  await assert.rejects(flow.start(true, { consent: false }, countdown));
  await assert.rejects(flow.start(true, {}, countdown));
  assert.equal(countdowns, 0); assert.equal(await flow.recorder.current(), null);
});

test("stopping screen sharing or a countdown failure leaves no exam or running stream", async () => {
  for (const interrupted of [false, true]) {
    const stream = streamOf(); const flow = await starting(() => stream);
    const api = flow.recorder.chrome;
    await assert.rejects(flow.start(true, {}, () => startCountdown(api, { wait: async () => {
      if (interrupted) { await flow.service.stop(); return; }
      throw Error("Countdown interrupted");
    } })));
    assert.equal(await flow.recorder.current(), null);
    assert.equal((await flow.store.all()).length, 0);
    assert.equal(stream.track.stopped, true);
    assert.equal((await api.storage.session.get(COUNTDOWN_KEY))[COUNTDOWN_KEY], undefined);
    assert.equal(api.badge, "");
  }
});

test("restricted pages and rejected page injection prevent starting an exam and stop prepared sharing", async () => {
  for (const restricted of [true, false]) {
    const stream = streamOf(); const flow = await starting(() => stream);
    const api = flow.recorder.chrome;
    if (restricted) api.tabs.query = async () => [{ id: 10, url: "chrome://extensions/" }];
    api.scripting.executeScript = async () => { throw Error("PRIVATE_PAGE_URL_AND_CONTENT"); };
    await assert.rejects(flow.start(true, {}, () => startCountdown(api)), error => {
      assert.match(error.message, /normal web tab/);
      assert.doesNotMatch(error.message, /PRIVATE_PAGE|chrome:\/\//);
      return true;
    });
    assert.equal(await flow.recorder.current(), null);
    assert.equal((await flow.store.all()).length, 0);
    assert.equal(stream.track.stopped, true);
    assert.equal((await api.storage.session.get(COUNTDOWN_KEY))[COUNTDOWN_KEY], undefined);
  }
});
