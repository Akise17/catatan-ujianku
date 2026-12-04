import { t, setLanguage } from "./lib/i18n.js";
import { CONFIG } from "./config.js";
import { MediaService } from "./lib/media-service.js";

async function rpc(type, data = {}) {
  const result = await chrome.runtime.sendMessage({ target: "background", type, ...data });
  if (!result?.ok) throw new Error(result?.error || t("common.backgroundMissing"));
  return result.value;
}
const service = new MediaService(CONFIG, "chrome", {
  note: (action, item) => rpc("SCREEN_EVENT", { action, item, id: item.session_id }),
  session: id => rpc("SESSION_FOR_UPLOAD", { id }),
  current: () => rpc("HOST_CURRENT"),
  token: () => rpc("HOST_TOKEN"),
  disconnect: () => rpc("HOST_FORGET_TOKEN"),
  settings: () => rpc("DRIVE_STATUS"),
  download: (url, filename) => rpc("HOST_DOWNLOAD", { url, filename }),
  downloadInfo: id => rpc("HOST_DOWNLOAD_INFO", { id }),
  notify: message => rpc("HOST_NOTIFY", { message }),
  keepAlive: () => rpc("HOST_ALIVE")
});
function applyLanguage(language) { document.documentElement.lang = setLanguage(language); document.title = t("common.backgroundTitle"); }
const languageReady = rpc("HOST_LANGUAGE").then(applyLanguage);
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target !== "media-host" || sender.id !== chrome.runtime.id) return false;
  languageReady.then(() => { applyLanguage(message.language); return service.call(message.action, message.data); }).then(value => respond({ ok: true, value })).catch(error => respond({ ok: false, error: error.message }));
  return true;
});
setInterval(() => service.tick().catch(error => service.warn(error.message)), 20000);
