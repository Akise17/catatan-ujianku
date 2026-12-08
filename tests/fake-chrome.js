import { randomUUID } from "node:crypto";
import { Recorder } from "../extension/lib/recorder.js";
import { CONFIG } from "../extension/config.js";
import { setLanguage, LANGUAGE_KEY } from "../extension/lib/i18n.js";

const clone = value => structuredClone(value);
export function signal() {
  const listeners = [];
  const registrations = [];
  return { listeners, registrations, addListener: (fn, ...args) => { listeners.push(fn); registrations.push(args); }, emit: (...args) => Promise.all(listeners.map(fn => fn(...args))) };
}

class Storage {
  constructor() { this.data = {}; this.quota = Infinity; this.failNext = false; }
  async get(keys) {
    if (keys == null) return clone(this.data);
    const list = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
    return clone(Object.fromEntries(list.filter(key => key in this.data).map(key => [key, this.data[key]])));
  }
  async set(values) {
    if (this.failNext) { this.failNext = false; throw new Error("Disk write failed"); }
    const next = { ...this.data, ...clone(values) };
    if (this.size(next) > this.quota) throw new Error("QUOTA_BYTES quota exceeded");
    // Yield to expose lost updates if the application did not serialize them.
    await new Promise(resolve => setImmediate(resolve));
    this.data = next;
  }
  size(data) { return Object.entries(data).reduce((n, [key, val]) => n + Buffer.byteLength(key) + Buffer.byteLength(JSON.stringify(val)), 0); }
  async getBytesInUse() { return this.size(this.data); }
  async setAccessLevel() {}
  async clear() { this.data = {}; }
  async remove(key) { delete this.data[key]; }
}

export function fakeChrome({ language = "id" } = {}) {
  setLanguage(language);
  const alarmMap = new Map();
  const downloads = new Map();
  let downloadId = 0;
  const chrome = {
    storage: { local: new Storage(), session: new Storage(), onChanged: signal() },
    windows: { onFocusChanged: signal(), getAll: async () => clone(chrome.openWindows) },
    tabs: { onActivated: signal(), onUpdated: signal(), query: async () => clone(chrome.openWindows.find(w => w.focused)?.tabs.filter(t => t.active) || []) },
    scripting: { executeScript: async () => [{ frameId: 0, result: true }] },
    webRequest: { onBeforeRequest: signal(), onCompleted: signal(), onErrorOccurred: signal(), onBeforeRedirect: signal() },
    permissions: { contains: async () => chrome.hostPermissionsGranted, onAdded: signal(), onRemoved: signal() },
    alarms: {
      onAlarm: signal(), get: async name => alarmMap.get(name),
      create: async (name, options) => alarmMap.set(name, options),
      clear: async name => alarmMap.delete(name)
    },
    action: {
      setBadgeText: async ({ text }) => { chrome.badge = text; },
      setBadgeBackgroundColor: async () => {}
    },
    notifications: { create: async (_id, options) => { chrome.notices.push(options); } },
    runtime: {
      id: "unit-test-extension", getURL: path => `chrome-extension://unit-test-extension/${path}`,
      onStartup: signal(), onInstalled: signal(), onMessage: signal()
    },
    downloads: {
      onChanged: signal(),
      download: async options => {
        if (chrome.failDownload) throw new Error("Download blocked");
        const id = ++downloadId;
        downloads.set(id, { id, state: "in_progress", options });
        return id;
      },
      search: async ({ id }) => downloads.has(id) ? [clone(downloads.get(id))] : []
    },
    openWindows: [{ id: 1, focused: true, state: "normal", incognito: false, tabs: [
      { id: 10, active: true, url: "https://colab.research.google.com/drive/test?token=secret#cell", title: "Notebook UTS" },
      { id: 11, active: false, url: "https://chatgpt.com/?private=1", title: "Background ChatGPT" }
    ] }],
    badge: "", notices: [], alarmMap, downloadMap: downloads, hostPermissionsGranted: true
  };
  chrome.storage.local.data[LANGUAGE_KEY] = language;
  return chrome;
}

export async function fixture(config = {}) {
  const chrome = fakeChrome();
  const clock = { value: Date.parse("2026-11-25T02:00:00.000Z"), tick(ms) { this.value += ms; } };
  const settings = { ...CONFIG, ...config };
  const create = () => new Recorder(chrome, settings, { now: () => clock.value, uuid: randomUUID });
  const recorder = create();
  await recorder.initialize();
  return { chrome, clock, recorder, create, settings };
}

export const identity = { nama: "Mahasiswa Uji", nim: "2026001", kode_ujian: "UTS-A" };
export const activeTab = chrome => chrome.openWindows.find(w => w.focused).tabs.find(t => t.active);
