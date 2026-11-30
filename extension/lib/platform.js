import { t } from "./i18n.js";
// Firefox menyediakan browser.* berbasis Promise. Jangan memakai alias
// chrome.* Firefox: tidak semua metodenya mengembalikan Promise.
export function getPlatform(scope = globalThis) {
  const firefox = typeof scope.browser?.runtime?.getBrowserInfo === "function";
  const api = firefox ? scope.browser : scope.chrome || scope.browser;
  if (!api?.runtime) throw new Error(t("platform.missing"));
  return {
    api,
    family: firefox ? "firefox" : "chrome",
    label: firefox ? "Firefox" : "Chrome",
    activeStatus: firefox ? "firefox_active" : "chrome_active",
    inactiveStatus: firefox ? "firefox_inactive" : "chrome_inactive"
  };
}
