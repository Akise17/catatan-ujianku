import { setLanguage } from "../extension/lib/i18n.js";
setLanguage("id"); // Existing regression cases use Indonesian; EN/default is tested separately.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanUrl, readActivity } from "../extension/lib/privacy.js";
import { CONFIG } from "../extension/config.js";
import { makeExport } from "../extension/lib/export.js";
import { fixture, fakeChrome, identity } from "./fake-chrome.js";

test("URL: credentials/query/fragment dibuang; payload skema khusus tidak dicatat", () => {
  assert.equal(cleanUrl("https://alice:secret@example.com/path?token=hidden#hidden", CONFIG), "https://example.com/path");
  assert.equal(cleanUrl("ftp://u:p@example.com/file?q=hidden#hidden", CONFIG), "ftp://example.com/file");
  assert.equal(cleanUrl("data:text/html,TOP_SECRET", CONFIG), "data:");
  assert.equal(cleanUrl("blob:https://example.com/secret-uuid", CONFIG), "blob:");
  assert.equal(cleanUrl("file:///Users/private/note.txt", CONFIG), "file:");
  assert.equal(cleanUrl("javascript:alert('secret')", CONFIG), "javascript:");
  assert.equal(cleanUrl("about:blank", CONFIG), "about:blank");
  assert.equal(cleanUrl("not a url", CONFIG), "");
  assert.equal(cleanUrl("https://u:p@example.com/a?q=1#b", { ...CONFIG, stripQueryAndFragment: false }), "https://example.com/a?q=1#b");
});

test("jendela minimized/incognito tidak dibaca; tab terpilih di jendela background tidak ikut", async () => {
  const chrome = fakeChrome();
  chrome.openWindows[0].state = "minimized";
  assert.equal((await readActivity(chrome, CONFIG)).status, "chrome_inactive");
  chrome.openWindows[0].state = "normal";
  chrome.openWindows[0].incognito = true;
  assert.equal((await readActivity(chrome, CONFIG)).status, "chrome_inactive");
  chrome.openWindows[0].incognito = false;
  chrome.openWindows.push({ id: 2, focused: false, tabs: [{ id: 30, active: true, url: "https://background.example", title: "Background" }] });
  const observation = await readActivity(chrome, CONFIG);
  assert.equal(observation.active_tab.window_id, 1);
  assert.doesNotMatch(JSON.stringify(observation), /background.example/);
});

test("JSON rapi, CSV Unicode/quote/newline aman dan formula spreadsheet dinetralkan", async () => {
  const { recorder, chrome } = await fixture();
  chrome.openWindows[0].tabs[0].title = '=HYPERLINK("https://malicious")\nJudul é';
  await recorder.start({ ...identity, nama: "=1+1" }, true);
  await recorder.finish();
  const session = await recorder.current();
  const json = makeExport(session, "json");
  const csv = makeExport(session, "csv");
  assert.ok(csv.content.startsWith("\uFEFF"));
  assert.match(csv.content, /"'=1\+1"/);
  assert.match(csv.content, /"'=HYPERLINK\(""https:\/\/malicious""\)\nJudul é"/);
  assert.equal(JSON.parse(json.content).events[0].active_tab.title, chrome.openWindows[0].tabs[0].title);
  assert.match(json.content, /\n  "schema_version"/);
  assert.doesNotMatch(json.content, /boot_id|download_id/);
  assert.throws(() => makeExport(session, "exe"), /Format/);
});

test("nama file aman dari traversal dan masih menyertakan session ID", async () => {
  const { recorder } = await fixture();
  await recorder.start({ ...identity, nim: "../../123", kode_ujian: "A/B" }, true);
  await recorder.finish();
  const session = await recorder.current();
  const file = makeExport(session, "json");
  assert.doesNotMatch(file.filename, /\.\./);
  assert.equal(file.filename.split("/").length, 2);
  assert.ok(file.filename.includes(session.id));
});
