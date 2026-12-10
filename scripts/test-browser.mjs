import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
await mkdir('.build', {recursive:true});
if (typeof WebSocket !== 'function') throw new Error('test:browser memerlukan Node.js 22 atau lebih baru.');
const candidates = [process.env.CHROME_BIN,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe'),
  process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'],'Google/Chrome/Application/chrome.exe'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe')];
const executable = candidates.find(value=>value&&existsSync(value));
if(!executable) throw new Error('Atur CHROME_BIN ke executable Chrome desktop terbaru untuk pengujian headless.');
const profile = await mkdtemp(path.join(root,'.build/browser-test-'));
const chromeProcess = spawn(executable,['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-automation','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{stdio:['ignore','ignore','pipe']});
let stderr='';
const debugUrl = await new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>reject(new Error('Chrome belum siap: '+stderr.slice(-1000))),15000);
 chromeProcess.once('error',error=>{clearTimeout(timeout);reject(error);});
 chromeProcess.stderr.on('data',chunk=>{stderr+=chunk;const match=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timeout);resolve(match[1]);}});
 chromeProcess.once('exit',code=>{clearTimeout(timeout);reject(new Error('Chrome berhenti: '+code+' '+stderr.slice(-1000)));});
});
const base = `http://127.0.0.1:${new URL(debugUrl).port}`;
let browser;
let page;
let examPage;
let examServer;
try {
async function connect(url) {
 const ws = new WebSocket(url); const pending = new Map(); let id=0;
 await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 ws.onmessage = message => {const r=JSON.parse(message.data); if(pending.has(r.id)){const p=pending.get(r.id); pending.delete(r.id); r.error?p.reject(new Error(JSON.stringify(r.error))):p.resolve(r.result);}};
 return {call(method,params={}){return new Promise((resolve,reject)=>{const next=++id;const timer=setTimeout(()=>{pending.delete(next);reject(new Error("CDP timeout: "+method));},20000);pending.set(next,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});ws.send(JSON.stringify({id:next,method,params}));});},close:()=>ws.close()};
}
const version = await (await fetch(`${base}/json/version`)).json();
browser = await connect(version.webSocketDebuggerUrl);
const testDirectory = process.env.EXTENSION_TEST_DIR ? path.resolve(root, process.env.EXTENSION_TEST_DIR) : path.join(root,'extension');
const loaded = await browser.call('Extensions.loadUnpacked',{path:testDirectory});
const extensionUrl = `chrome-extension://${loaded.id}/popup.html`;
const downloadPath = await mkdtemp(path.join(root,'.build/browser-downloads-'));
await mkdir(downloadPath,{recursive:true});
await browser.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath});
const {targetId} = await browser.call('Target.createTarget',{url:extensionUrl});
let pageTarget;
for(let i=0;i<50;i++){pageTarget=(await(await fetch(`${base}/json/list`)).json()).find(t=>t.id===targetId);if(pageTarget)break; await new Promise(r=>setTimeout(r,100));}
page = await connect(pageTarget.webSocketDebuggerUrl);
async function evaluate(expression){const result=await page.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));return result.result.value;}
async function onExam(expression){const result=await examPage.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||JSON.stringify(result.exceptionDetails));return result.result.value;}
async function waitFor(test, expression, timeout=10000) {
 for(let i=0;i<timeout/100;i++){try{if(await test(expression))return;}catch{}await new Promise(r=>setTimeout(r,100));}
 throw new Error('Timeout: '+expression);
}
await waitFor(evaluate, `document.querySelector('#status') && document.querySelector('#status').textContent === 'Not started'`);
const extensionVersion = await evaluate(`chrome.runtime.getManifest().version`);
assert.equal(extensionVersion,JSON.parse(await readFile(path.join(root,'extension/manifest.json'),'utf8')).version);
assert.equal(await evaluate(`document.querySelector('#extension-version').textContent`),`v${extensionVersion}`);
assert.equal(await evaluate(`!!document.querySelector('#oauth-redirect, #copy-redirect, #archive-panel, #session-select, #upload-list, #recordings')`),false);
assert.equal(await evaluate(`document.body.textContent.includes("This installation's redirect URI")`),false);
const redirectDiagnostic = await evaluate(`(async()=>{const {CONFIG}=await import('./config.js');const {oauthRedirect}=await import('./lib/drive.js');return {expected:oauthRedirect(chrome,'chrome',CONFIG),version:chrome.runtime.getManifest().version,id:chrome.runtime.id};})()`);
console.log('manifest version displayed; session file lists and redirect controls absent PASS');
await page.call('Emulation.setDeviceMetricsOverride',{width:390,height:600,deviceScaleFactor:2,mobile:false});
await evaluate(`window.scrollTo(0,0);document.body.scrollTop=0;document.documentElement.scrollTop=0;`);
const initialShot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
await writeFile(`.build/popup-${extensionVersion}-start.png`,Buffer.from(initialShot.data,'base64'));
assert.equal(await evaluate(`document.documentElement.lang`),'en');
assert.equal(await evaluate(`document.querySelector('#language-en').getAttribute('aria-pressed')`),'true');
assert.equal(await evaluate(`document.querySelector('#start-button').textContent`),'Start exam');
await evaluate(`document.querySelector('#language-id').click();`);
await waitFor(evaluate, `document.documentElement.lang==='id' && document.querySelector('#start-button').textContent==='Mulai ujian' && !document.querySelector('#check-drive').disabled`);
assert.equal(await evaluate(`document.querySelector('#check-drive').textContent`),'Cek koneksi');
const idShot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
await writeFile(`.build/popup-${extensionVersion}-id.png`,Buffer.from(idShot.data,'base64'));
await evaluate(`document.querySelector('#language-en').click();`);
await waitFor(evaluate, `document.documentElement.lang==='en' && document.querySelector('#check-drive').textContent==='Check connection' && !document.querySelector('#check-drive').disabled`);
console.log('English default; EN/ID switch updates labels and persists language PASS');
assert.equal(await evaluate(`document.querySelector('label[for=nim]').textContent`),'ID');
assert.equal(await evaluate(`!!document.querySelector('.eyebrow, #language, .language-row')`),false);
const headerLayout=await evaluate(`(()=>{const language=document.querySelector('.language-switch').getBoundingClientRect();const version=document.querySelector('#extension-version').getBoundingClientRect();return{languageRight:language.right,versionLeft:version.left,languageMiddle:language.top+language.height/2,versionMiddle:version.top+version.height/2};})()`);
assert.ok(headerLayout.languageRight<headerLayout.versionLeft);
assert.ok(Math.abs(headerLayout.languageMiddle-headerLayout.versionMiddle)<2);
console.log('compact en/id links sit left of version; banner removed; ID label PASS');


assert.equal(await evaluate(`!!document.querySelector('input[type=password]')`),false);
assert.equal(await evaluate(`(()=>{const selectors=['#folder-link','#nama','#nim','#record-screen','#consent','#start-button','#upload-status','#retry-upload','#session-log','footer'];return selectors.every((selector,index)=>!index||(document.querySelector(selectors[index-1]).compareDocumentPosition(document.querySelector(selector))&Node.DOCUMENT_POSITION_FOLLOWING));})()`),true);
assert.equal(await evaluate(`Math.abs(document.querySelector('#nim').getBoundingClientRect().top-document.querySelector('#kode-ujian').getBoundingClientRect().top)<2`),true);
assert.equal(await evaluate(`document.querySelector('#session-log h2').textContent`),'Session Log');
console.log('popup follows Drive, identity, screen, consent, start, transfer, Session Log and license order PASS');
assert.equal(await evaluate(`document.querySelector('#drive-indicator').dataset.connected`),'false');
assert.equal(await evaluate(`(()=>{const rgb=getComputedStyle(document.querySelector('.connection-dot')).backgroundColor.match(/[0-9]+/g).map(Number);return rgb[0]>rgb[1];})()`),true);
assert.equal(await evaluate(`getComputedStyle(document.querySelector('#drive-status')).visibility`),'hidden');
const indicatorPoint=await evaluate(`(()=>{const rect=document.querySelector('#drive-indicator').getBoundingClientRect();return{x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()`);
await page.call('Input.dispatchMouseEvent',{type:'mouseMoved',...indicatorPoint});
assert.equal(await evaluate(`getComputedStyle(document.querySelector('#drive-status')).visibility`),'visible');
await evaluate(`document.querySelector('#drive-help-trigger').focus()`);
assert.equal(await evaluate(`getComputedStyle(document.querySelector('#drive-help')).visibility`),'visible');
assert.equal(await evaluate(`document.querySelector('#drive-help').textContent.includes('No folder picker')`),true);
await evaluate(`(async()=>{const link='https://drive.google.com/drive/folders/INDICATOR-TEST';document.querySelector('#folder-link').value=link;document.querySelector('#folder-link').dispatchEvent(new Event('input'));await chrome.storage.local.set({'uts:drive':{enabled:true,folder:{id:'INDICATOR-TEST',name:'Indicator test',link}},'uts:drive-draft':link,'uts:drive-status':{state:'ready',message:'Connected: Indicator test.'}});await chrome.storage.session.set({'uts:drive-token':{access_token:'DUMMY-INDICATOR-TOKEN',scope:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appfolder',expires_at:Date.now()+3600000}});})()`);
await waitFor(evaluate, `document.querySelector('#drive-indicator').dataset.connected==='true'`);
assert.equal(await evaluate(`document.querySelector('#check-drive').textContent`),'Disconnect');
assert.equal(await evaluate(`document.querySelector('#disconnect-google').hidden`),true);
await evaluate(`document.querySelector('#language-id').click()`);
await waitFor(evaluate, `document.querySelector('#check-drive').textContent==='Putuskan' && !document.querySelector('#language-en').disabled`);
await evaluate(`document.querySelector('#language-en').click()`);
await waitFor(evaluate, `document.querySelector('#check-drive').textContent==='Disconnect' && !document.querySelector('#language-id').disabled`);
assert.equal(await evaluate(`(()=>{const rgb=getComputedStyle(document.querySelector('.connection-dot')).backgroundColor.match(/[0-9]+/g).map(Number);return rgb[1]>rgb[0];})()`),true);
assert.equal(await evaluate(`document.querySelector('#drive-status').textContent.includes('Indicator test')`),true);
await evaluate(`document.querySelector('#drive-indicator').focus()`);
const indicatorShot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
await writeFile(`.build/popup-${extensionVersion}-drive-tooltip.png`,Buffer.from(indicatorShot.data,'base64'));
await evaluate(`(()=>{const original=chrome.runtime.sendMessage.bind(chrome.runtime);window.driveCommands=[];window.restoreDriveSend=()=>{chrome.runtime.sendMessage=original;};chrome.runtime.sendMessage=async message=>{if(message.type==='DRIVE_DISCONNECT'){window.driveCommands.push(message.type);await chrome.storage.session.remove('uts:drive-token');return{ok:true,value:{revoked:true}};}if(message.type==='DRIVE_CHECK'){window.driveCommands.push(message.type);return{ok:false,error:'Unexpected connection request'};}return original(message);};document.querySelector('#check-drive').click();})()`);
await waitFor(evaluate, `document.querySelector('#check-drive').textContent==='Check connection' && document.querySelector('#drive-indicator').dataset.connected==='false' && !document.querySelector('#check-drive').disabled`);
assert.deepEqual(await evaluate(`window.driveCommands`),['DRIVE_DISCONNECT']);
assert.equal(await evaluate(`(async()=>!!(await chrome.storage.session.get('uts:drive-token'))['uts:drive-token'])()`),false);
await evaluate(`window.restoreDriveSend()`);
console.log('connected Drive button toggles Disconnect in EN/ID and disconnects without opening sign-in PASS');
await evaluate(`chrome.storage.session.set({'uts:drive-token':{access_token:'DUMMY-INDICATOR-TOKEN',scope:'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appfolder',expires_at:Date.now()-1000}})`);
await waitFor(evaluate, `document.querySelector('#drive-indicator').dataset.connected==='false' && document.querySelector('#drive-status').textContent.includes('expired')`);
assert.equal(await evaluate(`document.querySelector('#check-drive').textContent`),'Check connection');
await evaluate(`chrome.storage.local.set({'uts:drive-status':{state:'error',message:'TEST folder access denied (HTTP 403).'}})`);
await waitFor(evaluate, `document.querySelector('#drive-status').textContent.includes('403')`);
assert.equal(await evaluate(`document.querySelector('#drive-indicator').dataset.connected`),'false');
await evaluate(`document.querySelector('#folder-link').value='https://drive.google.com/drive/folders/DIFFERENT-TEST';document.querySelector('#folder-link').dispatchEvent(new Event('input'));`);
assert.equal(await evaluate(`document.querySelector('#drive-status').textContent.includes('verify this folder')`),true);
await evaluate(`(async()=>{document.querySelector('#folder-link').value='';document.querySelector('#folder-link').dispatchEvent(new Event('input'));document.activeElement.blur();await chrome.storage.local.remove(['uts:drive','uts:drive-draft','uts:drive-status']);await chrome.storage.session.remove('uts:drive-token');})()`);
await page.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
console.log('Drive red/green indicator and hover/focus tooltips handle verification, expiry, errors and changed folders PASS');
await evaluate(`chrome.offscreen.createDocument({url:'offscreen.html',reasons:['DISPLAY_MEDIA','USER_MEDIA','BLOBS'],justification:'Synthetic test recording owner'})`);
const hostTarget=(await(await fetch(base+'/json/list')).json()).find(t=>t.url===extensionUrl.replace('popup.html','offscreen.html'));
assert.ok(hostTarget,'offscreen document exists');
const host=await connect(hostTarget.webSocketDebuggerUrl);
async function inHost(expression){const r=await host.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||JSON.stringify(r.exceptionDetails));return r.result.value;}
const idb=await inHost(`(async()=>{
 const {MediaStore}=await import('./lib/media-store.js');const store=new MediaStore();const id='TEST-IDB-'+crypto.randomUUID();
 await store.put({id,session_id:'TEST',name:'TEST-IDB',state:'recording',bytes:0,chunk_count:0,mime:'video/webm'});
 await Promise.all(Array.from({length:20},(_,i)=>store.append(id,new Blob([i+',']),new Date().toISOString(),100000)));
 const row=await store.get(id);let quota=false;try{await store.append(id,new Blob(['big']),new Date().toISOString(),row.bytes);}catch{quota=true;}
 await store.update(id,r=>{r.state='complete';});return{count:row.chunk_count,quota,content:await(await store.blob(id)).text()};
})()`);
assert.equal(idb.count,20);assert.equal(idb.quota,true);assert.equal(idb.content,Array.from({length:20},(_,i)=>i+',').join(''));console.log('real IndexedDB concurrent chunks and atomic quota abort PASS');
const migration = await inHost(`(async()=>{
 const name='TEST-MIGRATION-'+crypto.randomUUID();
 const old=await new Promise((resolve,reject)=>{const r=indexedDB.open(name,2);r.onupgradeneeded=()=>{for(const s of ['recordings','uploads','tasks'])r.result.createObjectStore(s,{keyPath:'id'});const chunks=r.result.createObjectStore('chunks',{keyPath:['recording_id','sequence']});chunks.createIndex('recording_id','recording_id');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 await new Promise((resolve,reject)=>{const tx=old.transaction(['recordings','uploads'],'readwrite');tx.objectStore('recordings').put({id:'old-video',bytes:5});tx.objectStore('uploads').put({id:'old-job',file_id:'remote-existing'});tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});old.close();
 const {MediaStore}=await import('./lib/media-store.js');const store=new MediaStore({open:(_database,version)=>indexedDB.open(name,version)});const db=await store.open();
 await store.put({id:'folder-key',file_id:'participant123',state:'reserved'},'participant_folders');
 const result={version:db.version,video:await store.get('old-video'),job:await store.get('old-job','uploads'),folder:await store.get('folder-key','participant_folders')};db.close();return result;
})()`);
assert.equal(migration.version,3);assert.equal(migration.video.bytes,5);assert.equal(migration.job.file_id,'remote-existing');assert.equal(migration.folder.file_id,'participant123');
console.log('real IndexedDB v2 to v3 migration preserves old video/uploads and persists folder reservations PASS');
await inHost(`window.testPickerCalls=0;window.fakeCapture=(surface)=>{const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d');let n=0;setInterval(()=>{ctx.fillStyle=n++%2?'#17624d':'#28624d';ctx.fillRect(0,0,640,360);},100);const stream=c.captureStream(5);const track=stream.getVideoTracks()[0];const real=track.getSettings.bind(track);track.getSettings=()=>({...real(),displaySurface:surface});window.testTrack=track;return stream;};navigator.mediaDevices.getDisplayMedia=async()=>{window.testPickerCalls++;return window.fakeCapture('window');};`);
await evaluate(`document.querySelector('#record-screen').checked=true;document.querySelector('#record-screen').dispatchEvent(new Event('change'));`);
await waitFor(evaluate, `document.querySelector('#message').textContent.includes('preference saved')`);
assert.equal(await inHost(`window.testPickerCalls`),0);
assert.equal(await inHost(`(async()=>{const {MediaStore}=await import('./lib/media-store.js');return(await new MediaStore().all()).filter(r=>r.session_id!=='TEST').length;})()`),0);
console.log('checking recording stores only a flag; no picker, stream, or video is created PASS');
await evaluate(`document.querySelector('#nama').value='Browser Test';document.querySelector('#nim').value='TEST-POPUP';document.querySelector('#kode-ujian').value='UTS-LOCAL';document.querySelector('#consent').checked=true;`);
for(const source of ['window','browser']) {
 await inHost(`navigator.mediaDevices.getDisplayMedia=async()=>{window.testPickerCalls++;return window.fakeCapture(${JSON.stringify(source)});};`);
 await evaluate(`document.querySelector('#start-form').requestSubmit();`);
 await waitFor(evaluate, `document.querySelector('#message').dataset.error==='true' && document.querySelector('#screen-error').textContent.includes('Entire Screen') && !document.querySelector('#start-button').disabled`);
 assert.equal(await inHost(`window.testTrack.readyState`),'ended');
 assert.equal(await evaluate(`(async()=>{return(await chrome.runtime.sendMessage({type:'STATUS'})).value.sessions.length;})()`),0);
}
console.log('Start exam rejects window/tab choices and creates no session PASS (picker simulated)');
await inHost(`navigator.mediaDevices.getDisplayMedia=async()=>{window.testPickerCalls++;throw new DOMException('cancelled','NotAllowedError');};`);
await evaluate(`document.querySelector('#start-form').requestSubmit();`);
await waitFor(evaluate, `document.querySelector('#message').dataset.error==='true' && document.querySelector('#screen-error').textContent.includes('cancelled or denied') && !document.querySelector('#start-button').disabled`);
assert.equal(await evaluate(`(async()=>{return(await chrome.runtime.sendMessage({type:'STATUS'})).value.sessions.length;})()`),0);
console.log('cancelled screen permission blocks exam start PASS (picker simulated)');
examServer=http.createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'none'; script-src 'none'");res.end('<!doctype html><title>Dummy exam</title><h1>Exam notebook</h1><p>Local fixture for the countdown overlay.</p>');});
await new Promise(resolve=>examServer.listen(0,'127.0.0.1',resolve));
const examUrl=`http://127.0.0.1:${examServer.address().port}/exam`;
const exam=await browser.call('Target.createTarget',{url:examUrl});
const examTarget=(await(await fetch(base+'/json/list')).json()).find(t=>t.id===exam.targetId);
examPage=await connect(examTarget.webSocketDebuggerUrl);
await examPage.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
await waitFor(onExam, `document.querySelector('h1')?.textContent==='Exam notebook'`);
await evaluate(`window.close=()=>{window.pageCountdownCloseRequested=true;};`);
await inHost(`navigator.mediaDevices.getDisplayMedia=async()=>{window.testPickerCalls++;return window.fakeCapture('monitor');};`);
await evaluate(`document.querySelector('#start-form').requestSubmit();`);
for (const remaining of [3,2,1]) {
 await waitFor(onExam, `!!document.querySelector('[data-catatan-ujianku-countdown="${remaining}"]')`);
 assert.equal(await evaluate(`(async()=>{return(await chrome.runtime.sendMessage({type:'STATUS'})).value.sessions.length;})()`),0,'countdown must precede the first log');
 assert.equal(await inHost(`(async()=>{const {MediaStore}=await import('./lib/media-store.js');return(await new MediaStore().all()).filter(r=>r.session_id!=='TEST').length;})()`),0,'countdown must precede video recording');
 if (remaining===3) {
  const countdownShot=await examPage.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(`.build/page-${extensionVersion}-countdown.png`,Buffer.from(countdownShot.data,'base64'));
 }
}
await waitFor(evaluate, `document.querySelector('#status').textContent.includes('Logging active') && document.querySelector('#screen-status').textContent.includes('recording in the background')`);
await waitFor(evaluate, `!document.querySelector('#recording-timer').hidden && document.querySelector('#recording-elapsed').textContent!=='00:00:00'`);
const elapsedBeforeClose=await evaluate(`Number(document.querySelector('#recording-elapsed').getAttribute('datetime').slice(2,-1))`);
assert.equal(await onExam(`!!document.querySelector('[data-catatan-ujianku-countdown]')`),false);
assert.equal(await evaluate(`window.pageCountdownCloseRequested`),true);
assert.equal(await evaluate(`!!document.querySelector('#countdown')`),false);
console.log('3, 2, 1 appears on the exam page before logs/video; popup requests closure and overlay is removed PASS');
assert.equal(await inHost(`window.testPickerCalls`),4);
assert.equal(await evaluate(`document.querySelector('#record-screen').disabled`),true);
const sessionId=await evaluate(`(async()=>{const r=await chrome.runtime.sendMessage({type:'STATUS'});return r.value.current_session_id;})()`);
await browser.call('Target.closeTarget',{targetId});page.close();
await new Promise(r=>setTimeout(r,2500));
assert.equal(await inHost(`window.testTrack.readyState`),'live');console.log('closing popup preserves real MediaRecorder in offscreen PASS');
const reopened=await browser.call('Target.createTarget',{url:extensionUrl});
const reopenedTarget=(await(await fetch(base+'/json/list')).json()).find(t=>t.id===reopened.targetId);
page=await connect(reopenedTarget.webSocketDebuggerUrl);
await evaluate(`window.close=()=>{window.pageCountdownCloseRequested=true;};`);
await waitFor(evaluate, `document.querySelector('#status')?.textContent.includes('Logging active')`);
await waitFor(evaluate, `!document.querySelector('#recording-timer').hidden`);
assert.ok(await evaluate(`Number(document.querySelector('#recording-elapsed').getAttribute('datetime').slice(2,-1))`)>=elapsedBeforeClose+2);
console.log('recording timer ticks from saved video start and survives popup reopening PASS');
assert.equal(await evaluate(`document.querySelector('#record-screen').checked`),true);
assert.equal(await evaluate(`document.querySelector('#language-en').getAttribute('aria-pressed')`),'true');
assert.equal(await evaluate(`document.documentElement.lang`),'en');
const extensionPages=(await(await fetch(base+'/json/list')).json()).filter(t=>t.type==='page'&&t.url.startsWith(extensionUrl.replace('popup.html','')));
assert.ok(extensionPages.every(t=>t.url===extensionUrl),'no settings/recorder tab created');
await evaluate(`chrome.storage.local.set({'uts:drive':{enabled:true,folder:{id:'TEST-FOLDER',name:'Offline test',link:'https://drive.google.com/drive/folders/TEST-FOLDER'}}})`);
await waitFor(evaluate, `document.querySelector('#finish-button').textContent==='Finish and upload'`);
await evaluate(`document.querySelector('#finish-button').click()`);
await waitFor(evaluate, `document.querySelector('#status').textContent==='Session finished'`);
assert.equal(await inHost(`window.testTrack.readyState`),'ended');
assert.equal(await evaluate(`document.querySelector('#recording-timer').hidden`),true);
await new Promise(r=>setTimeout(r,2500));
const driveResult=await evaluate(`(async()=>{const status=(await chrome.runtime.sendMessage({type:'STATUS'})).value;const session=status.sessions.find(s=>s.id===${JSON.stringify(sessionId)});return {session,row:status.videos.find(r=>r.session_id===session.id),downloads:await chrome.downloads.search({}),jobs:status.uploads};})()`);
assert.equal(driveResult.downloads.length,0,'Drive-enabled finish must not start JSON/CSV/video downloads');
assert.equal(driveResult.row.state,'complete');assert.ok(driveResult.row.bytes>0);assert.equal(driveResult.jobs.length,3);
assert.equal(driveResult.row.download,undefined);assert.ok(driveResult.jobs.every(r=>r.status==='error'));
assert.equal(driveResult.session.exports.json,undefined);assert.equal(driveResult.session.exports.csv,undefined);
assert.equal(await evaluate(`document.querySelector('#screen-error').hidden`),true,'Drive errors must not become capture errors');
assert.equal(await evaluate(`document.querySelector('#upload-status').textContent`),'0/3 files sent');
assert.equal(await evaluate(`document.querySelector('#retry-upload').hidden`),false);
assert.equal(await evaluate(`document.querySelector('#retry-upload').textContent`),'Retry');
console.log('Drive-enabled finish preserves JSON/CSV/video locally and queues three assets with zero automatic downloads, even offline PASS');
await inHost(`(async()=>{
 const {DriveClient}=await import('./lib/drive.js');let n=0;window.testDriveFolders={};window.testFolderCreates=0;window.testUploadParents=[];
 DriveClient.prototype.request=async function(address,init={}){
  const url=new URL(address);const r=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers});
  if(url.pathname==='/drive/v3/files/TEST-FOLDER')return r({id:'TEST-FOLDER',name:'Test',mimeType:'application/vnd.google-apps.folder',capabilities:{canAddChildren:true}});
  if(url.pathname.endsWith('/generateIds'))return r({ids:['TEST-REMOTE-'+(++n)]});
  if(url.pathname==='/drive/v3/files'){
   if(init.method!=='POST')return r({files:Object.values(window.testDriveFolders)});
   const file=JSON.parse(init.body);if(file.parents[0]!=='TEST-FOLDER'||file.mimeType!=='application/vnd.google-apps.folder')throw Error('Wrong folder destination');
   window.testFolderCreates++;window.testDriveFolders[file.id]={...file,capabilities:{canAddChildren:true}};return r(window.testDriveFolders[file.id]);
  }
  if(url.pathname.startsWith('/drive/v3/files/'))return window.testDriveFolders[url.pathname.split('/').at(-1)]?r(window.testDriveFolders[url.pathname.split('/').at(-1)]):r({},404);
  if(init.method==='POST'){const file=JSON.parse(init.body);if(!window.testDriveFolders[file.parents[0]])throw Error('Upload before participant folder');window.testUploadParents.push(file.parents[0]);return r({},200,{Location:'https://www.googleapis.com/upload/drive/v3/files?upload_id=TEST-'+n});}
  if(init.method==='PUT')return r({id:'TEST-REMOTE-'+n});throw Error('Unexpected mock request');
 };
})()`);
await evaluate(`document.querySelector('#retry-upload').click()`);
await waitFor(evaluate, `document.querySelector('#upload-status').textContent.includes('3/3')`);
console.log('popup Drive retry with mocked API completes persisted three-file queue PASS');
const participantFolder = await inHost(`(async()=>{const {MediaStore}=await import('./lib/media-store.js');return{folders:Object.values(window.testDriveFolders),creates:window.testFolderCreates,parents:window.testUploadParents,cache:await new MediaStore().all('participant_folders')};})()`);
assert.equal(participantFolder.creates,1);assert.equal(participantFolder.folders[0].name,'Browser Test - TEST-POPUP');assert.equal(participantFolder.folders[0].parents[0],'TEST-FOLDER');
assert.equal(participantFolder.parents.length,3);assert.ok(participantFolder.parents.every(id=>id===participantFolder.folders[0].id));assert.equal(participantFolder.cache[0].state,'ready');
assert.equal(await evaluate(`!!document.querySelector('#upload-destination')`),false);
assert.equal(await evaluate(`document.querySelector('#upload-status').textContent`),'3/3 files sent');
assert.equal(await evaluate(`document.querySelector('#retry-upload').hidden`),false);
assert.equal(await evaluate(`document.querySelector('#retry-upload').disabled`),true);
assert.equal(await evaluate(`document.querySelector('#retry-upload').textContent`),'Send');
await evaluate(`document.querySelector('#language-id').click()`);
await waitFor(evaluate, `document.querySelector('#upload-status').textContent==='3/3 file terkirim' && !document.querySelector('#check-drive').disabled`);
await evaluate(`document.querySelector('#language-en').click()`);
await waitFor(evaluate, `document.querySelector('#upload-status').textContent==='3/3 files sent' && !document.querySelector('#check-drive').disabled`);
await evaluate(`document.querySelector('#transfer-panel').scrollIntoView({block:'center'})`);
const transferShot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
await writeFile(`.build/popup-${extensionVersion}-transfer.png`,Buffer.from(transferShot.data,'base64'));
console.log('participant folder persists without file/folder details; compact counts and retry visibility work in EN/ID PASS');
assert.equal(await evaluate(`(async()=>{return(await chrome.downloads.search({})).length;})()`),0,'Drive upload/retry must not trigger downloads');
await evaluate(`chrome.storage.local.set({'uts:drive':{enabled:false,folder:null}})`);
await waitFor(evaluate, `(async()=>{return !(await chrome.runtime.sendMessage({type:'STATUS'})).value.drive.enabled;})()`);
await browser.call('Target.activateTarget',{targetId:exam.targetId});
await evaluate(`document.querySelector('#kode-ujian').value='UTS-LOCAL-DOWNLOAD';document.querySelector('#start-form').requestSubmit();`);
await waitFor(evaluate, `document.querySelector('#status').textContent.includes('Logging active') && document.querySelector('#screen-status').textContent.includes('recording in the background')`);
assert.equal(await evaluate(`document.querySelector('#finish-button').textContent`),'Finish and download logs');
const localSessionId=await evaluate(`(async()=>{return(await chrome.runtime.sendMessage({type:'STATUS'})).value.current_session_id;})()`);
await new Promise(r=>setTimeout(r,1000));
await evaluate(`document.querySelector('#finish-button').click()`);
await waitFor(evaluate, `document.querySelector('#status').textContent==='Session finished'`);
await waitFor(evaluate, `(async()=>{const files=await chrome.downloads.search({});return files.length===3&&files.every(f=>f.state==='complete');})()`);
const result=await evaluate(`(async()=>{const status=(await chrome.runtime.sendMessage({type:'STATUS'})).value;const session=status.sessions.find(s=>s.id===${JSON.stringify(localSessionId)});const row=status.videos.find(r=>r.session_id===session.id);const downloads=await Promise.all([session.exports.json.download_id,session.exports.csv.download_id,row.download.id].map(async id=>(await chrome.downloads.search({id}))[0]));return {session,row,downloads:downloads.map(r=>({state:r.state,filename:r.filename}))};})()`);
const doc=JSON.parse(await readFile(result.downloads[0].filename,'utf8'));assert.equal(doc.status,'ended');assert.equal(doc.screen_recordings[0].state,'complete');assert.equal(doc.events.at(-1).type,'session_ended');
const video=await readFile(result.downloads[2].filename);assert.equal(video.length,result.row.bytes);assert.deepEqual([...video.subarray(0,4)],[26,69,223,163]);
assert.equal(await inHost(`window.testTrack.readyState`),'ended');
console.log('Drive-disabled finish automatically downloads real JSON/CSV/WebM PASS');

await waitFor(evaluate, `!document.querySelector('#start-button').disabled`);
await browser.call('Target.activateTarget',{targetId:exam.targetId});
await evaluate(`document.querySelector('#record-screen').checked=false;document.querySelector('#kode-ujian').value='COUNTDOWN-POPUP-CLOSE';document.querySelector('#start-form').requestSubmit();`);
await waitFor(onExam, `!!document.querySelector('[data-catatan-ujianku-countdown="3"]')`);
const closingPopup=await evaluate(`(async()=>({count:(await chrome.runtime.sendMessage({type:'STATUS'})).value.sessions.length}))()`);
await browser.call('Target.closeTarget',{targetId:reopened.targetId});page.close();
for(const remaining of [2,1]) await waitFor(onExam, `!!document.querySelector('[data-catatan-ujianku-countdown="${remaining}"]')`);
await waitFor(onExam, `!document.querySelector('[data-catatan-ujianku-countdown]')`);
await waitFor(inHost, `(async()=>{return(await chrome.runtime.sendMessage({target:'background',type:'STATUS'})).value.sessions.length===${closingPopup.count+1};})()`);
const countdownReopened=await browser.call('Target.createTarget',{url:extensionUrl});
const countdownTarget=(await(await fetch(base+'/json/list')).json()).find(t=>t.id===countdownReopened.targetId);
page=await connect(countdownTarget.webSocketDebuggerUrl);
await waitFor(evaluate, `document.querySelector('#status').textContent.includes('Logging active')`);
assert.equal(await evaluate(`document.querySelector('#recording-timer').hidden`),true);
assert.equal(await evaluate(`(async()=>{return(await chrome.runtime.sendMessage({type:'STATUS'})).value.sessions.length;})()`),closingPopup.count+1);
await evaluate(`document.querySelector('#finish-button').click()`);
await waitFor(evaluate, `document.querySelector('#status').textContent==='Session finished'`);
console.log('exam-page countdown survives closing the popup; exactly one logs-only exam starts PASS');
await browser.call('Target.activateTarget',{targetId:exam.targetId});
await evaluate(`(async()=>{const {paintPageCountdown}=await import('./lib/countdown.js');const {TRANSLATIONS}=await import('./lib/translations.js');const tab=(await chrome.tabs.query({})).find(t=>t.url===${JSON.stringify(examUrl)});await chrome.scripting.executeScript({target:{tabId:tab.id},func:paintPageCountdown,args:[3,TRANSLATIONS.id['ui.countdownTitle'],TRANSLATIONS.id['ui.countdownHelp']]});})()`);
assert.equal(await onExam(`document.querySelector('[data-catatan-ujianku-countdown]')?.getAttribute('aria-label')`),'Bersiap. 3. Pencatatan dimulai setelah hitung mundur.');
await waitFor(onExam, `!document.querySelector('[data-catatan-ujianku-countdown]')`,6000);
assert.equal(await onExam(`!!document.querySelector('[data-catatan-ujianku-countdown]')`),false);
console.log('Indonesian overlay uses translated text and self-cleans without background updates PASS');
await waitFor(evaluate, `(async()=>{return(await chrome.downloads.search({})).every(row=>row.state==='complete');})()`);
const beforeRetry=await evaluate(`(async()=>{const status=(await chrome.runtime.sendMessage({type:'STATUS'})).value;const key='uts:session:'+status.current_session_id;const session=(await chrome.storage.local.get(key))[key];session.exports.json.status='interrupted';session.exports.json.error='TEST_DOWNLOAD_INTERRUPTED';await chrome.storage.local.set({[key]:session});return(await chrome.downloads.search({})).length;})()`);
await waitFor(evaluate, `!document.querySelector('#retry-download').hidden`);
assert.equal(await evaluate(`document.querySelector('#upload-status').hidden`),true);
await evaluate(`document.querySelector('#retry-download').click()`);
await waitFor(evaluate, `(async()=>{return document.querySelector('#retry-download').hidden&&(await chrome.downloads.search({})).length===${beforeRetry+1};})()`);
console.log('local interrupted JSON download retries through one recovery button without a file list PASS');

await page.call('Emulation.setDeviceMetricsOverride',{width:390,height:600,deviceScaleFactor:2,mobile:false});
await evaluate(`window.scrollTo(0,0)`);
const shot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
await writeFile(`.build/popup-${extensionVersion}.png`,Buffer.from(shot.data,'base64'));
await writeFile('.build/browser-popup-result.json',JSON.stringify({browser:version.Browser,extensionVersion,redirectDiagnostic,testedAt:new Date().toISOString(),popupOnly:true,i18n:{default:'en',tested:['en','id'],persisted:true},startGate:{checkboxOnly:true,windowBlocked:true,tabBlocked:true,cancelBlocked:true,monitorAccepted:true},idb,migration,participantFolder,finishRouting:{driveAutomaticDownloads:driveResult.downloads.length,localAutomaticDownloads:result.downloads.length},recording:{state:result.row.state,bytes:video.length},downloads:result.downloads,source:'synthetic canvas; native picker not tested',drive:'API simulated; no Google account connected'},null,2));
host.close();
} finally {
page?.close();
examPage?.close();
examServer?.close();
if(browser){try{await browser.call('Browser.close');}catch{}browser.close();}
chromeProcess.kill();
}
