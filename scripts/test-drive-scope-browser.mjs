// Local isolated Chrome only. Google OAuth/API responses are deliberately mocked.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const work = path.join(root, ".build");
await mkdir(work, { recursive: true });
const executable = [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe")].find(value => value && existsSync(value));
if (!executable) throw Error("Set CHROME_BIN to a Chrome desktop executable.");
const directory = path.join(root, "dist/chrome");
if (!JSON.parse(await readFile(path.join(directory, "scope-probe-build.json"), "utf8")).experiment) throw Error("Run npm run build:drive-scope-test first.");
const profile = await mkdtemp(path.join(work, "scope-probe-browser-"));
const processChrome = spawn(executable, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--enable-automation", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
let browser, page;
const connect = async url => {
  const socket = new WebSocket(url), pending = new Map(); let sequence = 0;
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const value = JSON.parse(event.data), job = pending.get(value.id);
    if (!job) return;
    pending.delete(value.id); clearTimeout(job.timer);
    if (value.error) job.reject(Error(value.error.message)); else job.resolve(value.result);
  };
  return { close: () => socket.close(), call: (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence, timer = setTimeout(() => { pending.delete(id); reject(Error(`Timed out: ${method}`)); }, 15000);
    pending.set(id, { resolve, reject, timer }); socket.send(JSON.stringify({ id, method, params }));
  }) };
};
try {
  const debug = await new Promise((resolve, reject) => {
    let stderr = ""; const timeout = setTimeout(() => reject(Error("Chrome not ready")), 15000);
    processChrome.once("error", error => { clearTimeout(timeout); reject(error); });
    processChrome.once("exit", code => { clearTimeout(timeout); reject(Error(`Chrome exited: ${code}`)); });
    processChrome.stderr.on("data", chunk => { stderr += chunk; const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (match) { clearTimeout(timeout); resolve(match[1]); } });
  });
  browser = await connect(debug);
  const loaded = await browser.call("Extensions.loadUnpacked", { path: directory });
  const target = await browser.call("Target.createTarget", { url: `chrome-extension://${loaded.id}/scope-probe.html` });
  const base = `http://127.0.0.1:${new URL(debug).port}`;
  const tab = (await (await fetch(`${base}/json/list`)).json()).find(item => item.id === target.targetId);
  page = await connect(tab.webSocketDebuggerUrl);
  const evaluate = async expression => {
    const result = await page.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || "Page evaluation failed");
    return result.result.value;
  };
  const waitFor = async expression => {
    for (let i = 0; i < 100; i++) { if (await evaluate(expression)) return; await new Promise(resolve => setTimeout(resolve, 50)); }
    throw Error(`Page condition not met: ${expression}`);
  };
  await waitFor("document.querySelector('#status')?.textContent.includes('Ready.')");
  assert.equal((await evaluate("chrome.runtime.getManifest().action.default_popup")), "scope-probe-launch.html");
  assert.equal(JSON.parse(await readFile(path.join(root, "extension/manifest.json"), "utf8")).action.default_popup, "popup.html");
  await evaluate("document.querySelector('#id').click()");
  assert.match(await evaluate("document.querySelector('#run').textContent"), /Login dan uji/);
  await evaluate("document.querySelector('#en').click()");
  await evaluate(`(async()=>{
    globalThis.probeRequests=[];
    await chrome.storage.local.set({'test-existing-queue':[{id:'keep',offset:42}]});
    chrome.identity.launchWebAuthFlow=async({url})=>{
      const request=new URL(url);globalThis.probeAuthParams=Object.fromEntries(request.searchParams);
      const callback=new URL(request.searchParams.get('redirect_uri'));
      callback.hash=new URLSearchParams({state:request.searchParams.get('state'),access_token:'DUMMY-BROWSER-TOKEN',expires_in:'3600',token_type:'Bearer',scope:request.searchParams.get('scope')}).toString();
      return callback.href;
    };
    globalThis.fetch=async(url,options)=>{
      globalThis.probeRequests.push({url,method:options.method||'GET'});
      if(url.includes('spaces=appDataFolder'))return new Response(JSON.stringify({kind:'drive#fileList'}));
      return new Response(JSON.stringify({error:{errors:[{reason:'notFound'}],message:'SECRET-ERROR DUMMY-BROWSER-TOKEN'}}),{status:404});
    };
    document.querySelector('#folder').value='https://drive.google.com/drive/folders/examiner_dummy';
    document.querySelector('#consent').checked=true;
    document.querySelector('#run').click();
  })()`);
  await waitFor("document.querySelector('#status').textContent.startsWith('Finished.')");
  const result = await evaluate("JSON.parse(document.querySelector('#report').textContent)");
  assert.equal(result.conclusion, "destination_not_verified");
  assert.equal(result.steps.length, 4);
  assert.equal(await evaluate("globalThis.probeAuthParams.scope"), "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appfolder");
  assert.equal(await evaluate("'trigger_onepick' in globalThis.probeAuthParams"), false);
  assert.equal(await evaluate("document.querySelector('#download').disabled"), false);
  const local = await evaluate("chrome.storage.local.get(null)");
  assert.deepEqual(local["test-existing-queue"], [{ id: "keep", offset: 42 }]);
  assert.deepEqual(local["uts:drive-scope-probe:last-report"], result);
  assert.doesNotMatch(JSON.stringify(local), /DUMMY-BROWSER-TOKEN|SECRET-ERROR/);
  await page.call("Emulation.setDeviceMetricsOverride", { width: 1180, height: 1050, deviceScaleFactor: 1, mobile: false });
  const shot = await page.call("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(work, "drive-scope-probe-browser.png"), Buffer.from(shot.data, "base64"));
  await evaluate(`(()=>{
    globalThis.probeRequests=[];
    chrome.identity.launchWebAuthFlow=async({url})=>{
      const request=new URL(url), callback=new URL(request.searchParams.get('redirect_uri'));
      callback.hash=new URLSearchParams({state:request.searchParams.get('state'),access_token:'DUMMY-BROAD-TOKEN',expires_in:'3600',token_type:'Bearer',scope:'https://www.googleapis.com/auth/drive'}).toString();return callback.href;
    };
    document.querySelector('#run').click();
  })()`);
  await waitFor("document.querySelector('#status').textContent.includes('broader or incomplete token')");
  assert.equal(await evaluate("globalThis.probeRequests.length"), 0);
  console.log("PASS: isolated Chrome diagnostic UI, EN/ID, exact scope pair/no Picker, separate API outcomes, redacted persistent report, existing queue preservation, broad-token rejection.");
  console.log("OAuth and Google API were MOCKED. No real Google consent/upload was attempted.");
} finally {
  page?.close(); browser?.close(); processChrome.kill();
  await new Promise(resolve => { if (processChrome.exitCode !== null) resolve(); else { processChrome.once("exit", resolve); setTimeout(resolve, 3000).unref(); } });
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
