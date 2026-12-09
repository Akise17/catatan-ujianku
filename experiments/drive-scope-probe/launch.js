document.querySelector("button").addEventListener("click", async () => {
  await chrome.tabs.create({ url: chrome.runtime.getURL("scope-probe.html") });
  window.close();
});
