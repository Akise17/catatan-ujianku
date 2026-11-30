export function cleanUrl(raw, config) {
  try {
    const url = new URL(raw);
    // data:, blob:, javascript:, file:, dll dapat berisi isi dokumen atau
    // path lokal. Simpan skemanya saja, tanpa payload/path tersebut.
    if (!["http:", "https:", "ftp:", "chrome:", "chrome-extension:", "moz-extension:", "about:"].includes(url.protocol)) {
      return url.protocol;
    }
    if (url.protocol === "about:") return ["blank", "newtab"].includes(url.pathname) ? `about:${url.pathname}` : "about:";
    url.username = "";
    url.password = "";
    if (config.stripQueryAndFragment) {
      url.search = "";
      url.hash = "";
    }
    return url.href.slice(0, config.maxUrlLength);
  } catch {
    return "";
  }
}

export const WINDOW_TYPES = ["normal", "popup", "devtools"];
export const windowTypesFor = config => config.browserFamily === "firefox" ? ["normal", "popup"] : WINDOW_TYPES;
export const activityStatuses = config => config.browserFamily === "firefox"
  ? { active: "firefox_active", inactive: "firefox_inactive" }
  : { active: "chrome_active", inactive: "chrome_inactive" };

export async function readActivity(chrome, config) {
  // getLastFocused() tidak cukup: ia bisa mengembalikan jendela yang SUDAH
  // tidak mendapat fokus. Hanya properti focused saat ini yang digunakan.
  const windows = await chrome.windows.getAll({ populate: true, windowTypes: windowTypesFor(config) });
  const states = activityStatuses(config);
  const focused = windows.find(w => w.focused && !w.incognito && w.state !== "minimized");
  if (!focused) return { status: states.inactive, active_tab: null };
  const tab = focused.tabs?.find(t => t.active);
  return {
    status: states.active,
    active_tab: tab ? {
      tab_id: tab.id,
      window_id: focused.id,
      url: cleanUrl(tab.url || tab.pendingUrl || "", config),
      title: String(tab.title || "").slice(0, config.maxTitleLength)
    } : null
  };
}
