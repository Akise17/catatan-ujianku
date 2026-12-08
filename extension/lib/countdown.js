import { t } from "./i18n.js";

export const COUNTDOWN_KEY = "uts:start-countdown";

// Serialized by scripting.executeScript into the extension's isolated world.
// Only our own nodes are created/updated; no page content or input is read.
export function paintPageCountdown(remaining, heading, help) {
  const key = "__catatanUjiankuCountdown";
  let view = globalThis[key];
  if (view) clearTimeout(view.timeout);
  if (!remaining) {
    view?.host.remove();
    delete globalThis[key];
    return true;
  }
  if (!view?.host.isConnected) {
    const host = document.createElement("div");
    host.setAttribute("popover", "manual");
    host.setAttribute("role", "status");
    host.setAttribute("aria-live", "assertive");
    host.setAttribute("aria-atomic", "true");
    host.style.cssText = "all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;margin:0!important;padding:0!important;border:0!important;z-index:2147483647!important;background:rgba(13,32,27,.72)!important;display:flex!important;align-items:center!important;justify-content:center!important;";
    const shadow = host.attachShadow({ mode: "closed" });
    // CSSOM styles keep our UI independent of site CSS and inline-style CSP.
    const card = document.createElement("div");
    card.style.cssText = "box-sizing:border-box;width:min(420px,90vw);padding:36px 28px;text-align:center;border-radius:24px;background:#e7efe5;color:#17624d;font:16px/1.5 system-ui,sans-serif;box-shadow:0 20px 80px #0003";
    const title = document.createElement("p"); title.style.cssText = "font-size:26px;font-weight:650;margin:0";
    const number = document.createElement("strong"); number.style.cssText = "display:block;font-size:128px;line-height:1.3;font-variant-numeric:tabular-nums";
    const note = document.createElement("p"); note.style.cssText = "font-size:16px;color:#52675d;margin:8px 0 0";
    card.append(title, number, note); shadow.append(card);
    document.documentElement.append(host);
    view = globalThis[key] = { host, title, number, note };
    // Top layer keeps page menus and sticky headers below the countdown.
    try { host.showPopover(); } catch { /* Fixed-position overlay still works. */ }
  }
  view.host.dataset.catatanUjiankuCountdown = String(remaining);
  view.host.setAttribute("aria-label", `${heading}. ${remaining}. ${help}`);
  view.title.textContent = heading; view.number.textContent = String(remaining); view.note.textContent = help;
  // Also remove it if the worker stops or the final cleanup cannot run.
  view.timeout = setTimeout(() => { view.host.remove(); delete globalThis[key]; }, 2000);
  return true;
}

async function display(api, tabId, remaining) {
  const result = await api.scripting.executeScript({
    target: { tabId, frameIds: [0] }, world: "ISOLATED", func: paintPageCountdown,
    args: [remaining, t("ui.countdownTitle"), t("ui.countdownHelp")]
  });
  if (!result?.some(frame => frame.frameId === 0 && frame.result === true)) throw new Error(t("ui.countdownPageRequired"));
}

// The background owns the timer, so closing the popup does not skip the delay.
// Session storage lets a reopened popup see that it should close. It is cleared
// on worker initialization; an interrupted countdown never creates an exam.
export async function startCountdown(api, { wait = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  let tabId;
  try {
    const [tab] = await api.tabs.query({ active: true, lastFocusedWindow: true });
    if (!Number.isInteger(tab?.id) || tab.incognito || !/^https?:\/\//i.test(tab.url || "")) throw new Error(t("ui.countdownPageRequired"));
    tabId = tab.id;
    for (const remaining of [3, 2, 1]) {
      try { await display(api, tabId, remaining); }
      catch { throw new Error(t("ui.countdownPageRequired")); }
      await api.storage.session.set({ [COUNTDOWN_KEY]: { remaining, tabId } });
      await api.action.setBadgeBackgroundColor({ color: "#17624d" }).catch(() => {});
      await api.action.setBadgeText({ text: String(remaining) }).catch(() => {});
      await wait(1000);
    }
  } finally {
    if (tabId !== undefined) await display(api, tabId, 0).catch(() => {});
    await api.storage.session.remove(COUNTDOWN_KEY);
    await api.action.setBadgeText({ text: "" }).catch(() => {});
  }
}
