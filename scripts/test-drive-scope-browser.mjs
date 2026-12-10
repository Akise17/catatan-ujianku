// Local isolated Chrome only. Google OAuth/API responses are deliberately mocked.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AI_NOTICE_VERSION } from "../extension/lib/ai-services.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const work = path.join(root, ".build");
await mkdir(work, { recursive: true });
const executable = [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/chromium", process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google/Chrome/Application/chrome.exe")].find(value => value && existsSync(value));
if (!executable) throw Error("Set CHROME_BIN to a Chrome desktop executable.");
const directory = path.join(root, "dist/chrome");
if (JSON.parse(await readFile(path.join(directory, "manifest.json"), "utf8")).version_name) throw Error("Use the regular production build.");
const profile = await mkdtemp(path.join(work, "scope-probe-browser-"));
const processChrome = spawn(executable, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--enable-automation", "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
let browser, page, worker;
const connect = async url => {
  const socket = new WebSocket(url), pending = new Map(), handlers = new Map(); let sequence = 0;
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const value = JSON.parse(event.data), job = pending.get(value.id);
    if (!job) { handlers.get(value.method)?.(value.params); return; }
    pending.delete(value.id); clearTimeout(job.timer);
    if (value.error) job.reject(Error(value.error.message)); else job.resolve(value.result);
  };
  return { on: (method, handler) => handlers.set(method, handler), close: () => socket.close(), call: (method, params = {}) => new Promise((resolve, reject) => {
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
  const base = `http://127.0.0.1:${new URL(debug).port}`;
  const target = await browser.call("Target.createTarget", { url: `chrome-extension://${loaded.id}/popup.html` });
  const tabs = async () => (await (await fetch(`${base}/json/list`)).json());
  page = await connect((await tabs()).find(item => item.id === target.targetId).webSocketDebuggerUrl);
  const evaluateOn = async (connection, expression) => {
    const result = await connection.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || "Page evaluation failed");
    return result.result.value;
  };
  const evaluate = expression => evaluateOn(page, expression);
  const waitFor = async expression => {
    for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await new Promise(resolve => setTimeout(resolve, 50)); }
    throw Error(`Page condition not met: ${expression}`);
  };
  await waitFor("document.querySelector('#status')?.textContent === 'Not started'");
  assert.equal(await evaluate("chrome.runtime.getManifest().action.default_popup"), "popup.html");
  assert.equal(await evaluate("!!document.querySelector('#nama,#nim,#kode-ujian,#record-screen,#start-button')"), true);
  assert.equal(await evaluate("!!document.querySelector('#probe-form,#run,#report')"), false);
  assert.equal(existsSync(path.join(directory, "scope-probe.html")), false);
  assert.equal(existsSync(path.join(directory, "scope-probe-launch.html")), false);
  const beforeTabs = (await tabs()).filter(item => item.type === "page").length;
  const serviceTarget = (await tabs()).find(item => item.type === "service_worker" && item.url.startsWith(`chrome-extension://${loaded.id}/`));
  if (!serviceTarget) throw Error("Extension worker not available");
  worker = await connect(serviceTarget.webSocketDebuggerUrl);
  const requests = [], items = new Map();
  let success = false, releaseTrash, trashStarted;
  const trashPaused = new Promise(resolve => { trashStarted = resolve; });
  worker.on("Fetch.requestPaused", async ({requestId, request}) => {
    const url = new URL(request.url);
    requests.push({url:request.url,method:request.method});
    let code = 404, value = {error:{errors:[{reason:"notFound"}],message:"SECRET-ERROR DUMMY-BROWSER-TOKEN"}};
    if(url.searchParams.has("spaces")){code=200;value={kind:"drive#fileList"};}
    else if(success && url.searchParams.has("q")) {
      const query=url.searchParams.get("q"), parent=query.match(/^'([^']+)' in parents/)?.[1], name=query.match(/name = '([^']+)'/)?.[1];
      code=200;value={files:[...items.values()].filter(item=>item.parent===parent&&(!name||item.name===name)&&!item.trashed).map(({parent,content,...rest})=>rest)};
    } else if(success && request.method==="PATCH" && items.has(url.pathname.split("/").at(-1))){
      const item=items.get(url.pathname.split("/").at(-1));
      if(item.id==="created_file") { trashStarted(); await new Promise(resolve=>{releaseTrash=resolve;}); }
      assert.deepEqual(JSON.parse(request.postData),{trashed:true});
      item.trashed=true;code=200;value={id:item.id,trashed:true};
    } else if(success && request.method==="POST") {
      let metadata, content;
      if(url.searchParams.get("uploadType")==="multipart"){
        const boundary=request.headers["Content-Type"]?.split("boundary=")[1] || request.headers["content-type"]?.split("boundary=")[1];
        const parts=request.postData.split(`\r\n--${boundary}`);
        metadata=JSON.parse(parts[0].split("\r\n\r\n")[1]);content=parts[1].split("\r\n\r\n")[1];
      } else metadata=JSON.parse(request.postData);
      const item={id:content===undefined?"created_folder":"created_file",name:metadata.name,mimeType:metadata.mimeType,parent:metadata.parents[0],content};
      items.set(item.id,item);code=200;value={id:item.id,name:item.name,mimeType:item.mimeType};
    } else if(success && items.has(url.pathname.split("/").at(-1))){
      const item=items.get(url.pathname.split("/").at(-1));code=200;
      value=url.searchParams.get("alt")==="media"?item.content:{id:item.id,name:item.name,mimeType:item.mimeType};
    }
    await worker.call("Fetch.fulfillRequest", {requestId,responseCode:code,responseHeaders:[{name:"Content-Type",value:"application/json"}],body:Buffer.from(typeof value==="string"?value:JSON.stringify(value)).toString("base64")});
  });
  await worker.call("Fetch.enable",{patterns:[{urlPattern:"https://www.googleapis.com/*",requestStage:"Request"}]});
  await evaluateOn(worker, `(async()=>{
    globalThis.probeAuth=[];
    chrome.identity.launchWebAuthFlow=async({url})=>{
      const request=new URL(url);globalThis.probeAuth.push(Object.fromEntries(request.searchParams));
      const callback=new URL(request.searchParams.get('redirect_uri'));
      callback.hash=new URLSearchParams({state:request.searchParams.get('state'),access_token:'DUMMY-BROWSER-TOKEN',expires_in:'3600',token_type:'Bearer',scope:request.searchParams.get('scope')}).toString();return callback.href;
    };
  })()`);
  await evaluate(`(async()=>{
    await chrome.storage.local.set({'test-existing-queue':[{id:'keep',offset:42}]});
    document.querySelector('#folder-link').value='https://drive.google.com/drive/folders/examiner_dummy';
    document.querySelector('#folder-link').dispatchEvent(new Event('input'));
    document.querySelector('#check-drive').click();
  })()`);
  await waitFor("!document.querySelector('#check-drive').disabled");
  const local = await evaluate("chrome.storage.local.get(null)");
  const report = local["uts:drive-scope-probe:last-report"];
  assert.equal(report.conclusion, "destination_not_verified");
  assert.equal(await evaluate("document.querySelector('#download-drive-details').hidden"), false);
  assert.deepEqual(local["test-existing-queue"], [{ id: "keep", offset: 42 }]);
  assert.doesNotMatch(JSON.stringify(local), /DUMMY-BROWSER-TOKEN|SECRET-ERROR/);
  assert.equal(await evaluate("document.querySelector('#drive-indicator').dataset.connected"), "false");
  const authRequests = await evaluateOn(worker, "globalThis.probeAuth");
  assert.equal(authRequests.length, 1);
  assert.equal(authRequests[0].scope, "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appfolder");
  assert.equal("trigger_onepick" in authRequests[0], false);
  assert.equal((await tabs()).filter(item => item.type === "page").length, beforeTabs, "must not open a separate diagnostic tab");
  success = true;
  await evaluate("document.querySelector('#check-drive').click()");
  let cleanupTimer;
  try { await Promise.race([trashPaused,new Promise((_,reject)=>{cleanupTimer=setTimeout(()=>reject(Error('Cleanup did not start')),10000);})]); }
  finally { clearTimeout(cleanupTimer); }
  // Reopen the popup while the worker is cleaning up. Its local `busy` flag
  // starts false; persistent Drive status must still prevent an early exam.
  const reopened = await browser.call("Target.createTarget", {url:`chrome-extension://${loaded.id}/popup.html`});
  const reopenedTarget = (await tabs()).find(item=>item.id===reopened.targetId);
  page.close(); await browser.call("Target.closeTarget", {targetId:target.targetId});
  page = await connect(reopenedTarget.webSocketDebuggerUrl);
  await waitFor("document.querySelector('#status')?.textContent==='Not started'");
  assert.equal(await evaluate("document.querySelector('#start-button').disabled"),true);
  const blocked = await evaluate(`chrome.runtime.sendMessage({target:'background',type:'START',identity:{nama:'Test',nim:'ID',kode_ujian:'EXAM'},consent:true,networkNoticeVersion:${JSON.stringify(AI_NOTICE_VERSION)},recordScreen:false})`);
  assert.equal(blocked.ok,false);
  assert.match(blocked.error,/dummy cleanup to finish/);
  releaseTrash();
  await waitFor("document.querySelector('#drive-indicator').dataset.connected==='true' && !document.querySelector('#check-drive').disabled");
  assert.equal(await evaluate("document.querySelector('#check-drive').textContent"), "Disconnect");
  const successful = await evaluate("chrome.storage.local.get(['uts:drive','uts:drive-scope-probe:last-report'])");
  assert.equal(successful['uts:drive'].folder.verified_by_upload, true);
  assert.equal(successful['uts:drive-scope-probe:last-report'].conclusion, "destination_flow_verified");
  assert.equal(successful['uts:drive-scope-probe:last-report'].created_items.every(item=>item.verified), true);
  assert.equal(successful['uts:drive-scope-probe:last-report'].cleanup.state,"complete");
  assert.equal(await evaluate("document.querySelector('#download-drive-details').hidden"), true);
  assert.equal([...items.values()].every(item=>item.trashed),true);
  assert.equal(requests.some(item=>item.method==="DELETE"),false);
  assert.equal(await evaluate("document.querySelector('#start-button').disabled"),false);
  await evaluate("document.querySelector('#language-id').click()");
  await waitFor("document.querySelector('#check-drive').textContent==='Putuskan' && !document.querySelector('#language-en').disabled");
  assert.match(await evaluate("document.querySelector('#drive-help').textContent"), /Tidak ada pemilih folder/);
  await evaluate("document.querySelector('#language-en').click()");
  await waitFor("document.querySelector('#check-drive').textContent==='Disconnect' && !document.querySelector('#language-en').disabled");
  await page.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 860, deviceScaleFactor: 2, mobile: false });
  const shot = await page.call("Page.captureScreenshot", { format: "png" });
  await writeFile(path.join(work, "drive-scope-popup-browser.png"), Buffer.from(shot.data, "base64"));
  console.log("PASS: normal popup, no diagnostic tab/Picker, background scope pair, EN/ID, report redaction, preserved queue, upload/readback then dummy trash, Start blocked during cleanup (UI and background), ready only after cleanup completes.");
  console.log("OAuth and Google API were MOCKED. No real Google consent/upload was attempted.");
} finally {
  page?.close(); worker?.close(); browser?.close(); processChrome.kill();
  await new Promise(resolve => { if (processChrome.exitCode !== null) resolve(); else { processChrome.once("exit", resolve); setTimeout(resolve, 3000).unref(); } });
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
