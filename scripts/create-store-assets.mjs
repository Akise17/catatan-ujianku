import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { zipDirectory } from './lib/zip.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'store-assets');
await mkdir(path.join(root, '.build'), {recursive:true});
const stage = await mkdtemp(path.join(root, '.build/store-assets-'));
const extension = path.join(stage, 'extension');
await cp(path.join(root, 'extension'), extension, {recursive:true});
for (const ext of ['html','css','js']) await cp(path.join(root, `scripts/store-assets/capture.${ext}`), path.join(extension, `store-capture.${ext}`));
const version = JSON.parse(await readFile(path.join(extension, 'manifest.json'), 'utf8')).version;
const executable = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES,'Google/Chrome/Application/chrome.exe')].find(value => value && existsSync(value));
if (!executable || typeof WebSocket !== 'function') throw Error('Memerlukan Chrome desktop dan Node.js 22+. Atur CHROME_BIN bila perlu.');
const chromeProcess = spawn(executable, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-automation','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',`--user-data-dir=${path.join(stage,'profile')}`,'about:blank'], {stdio:['ignore','ignore','pipe']});
let stderr='', browser, page;
const connections = [];
async function connect(url) {
  const socket = new WebSocket(url), pending = new Map(); let id=0;
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage = message => {const data=JSON.parse(message.data), request=pending.get(data.id);if(request){pending.delete(data.id);data.error?request.reject(Error(JSON.stringify(data.error))):request.resolve(data.result);}};
  const connection = {call(method,params={}) {return new Promise((resolve,reject)=>{const next=++id,timer=setTimeout(()=>{pending.delete(next);reject(Error('CDP timeout: '+method));},20000);pending.set(next,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});socket.send(JSON.stringify({id:next,method,params}));});},close:()=>socket.close()};
  connections.push(connection); return connection;
}
async function evaluate(expression) {
  const result=await page.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
  if(result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function waitFor(expression) {
  for(let i=0;i<100;i++){try{if(await evaluate(expression))return;}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
  throw Error('Timeout: '+expression);
}
const files=[];
async function shot(language, phase, kind='screenshot') {
  const [width,height] = kind==='small' ? [440,280] : kind==='marquee' ? [1400,560] : [1280,800];
  await page.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await evaluate(`storePoster(${JSON.stringify(language)},${JSON.stringify(phase)},${JSON.stringify(kind)});`);
  if(kind==='screenshot') {
    await evaluate(`document.querySelector('#app').contentDocument.querySelector('#language-${language}').click()`);
    await waitFor(`document.querySelector('#app').contentDocument.documentElement.lang===${JSON.stringify(language)} && !document.querySelector('#app').contentDocument.querySelector('#language-${language}').disabled`);
    const selector = {identity:'#start-form',active:'.panel',finished:'#archive-panel'}[phase];
    await evaluate(`(()=>{const doc=document.querySelector('#app').contentDocument;doc.activeElement?.blur();doc.defaultView.scrollTo(0,${selector ? `doc.querySelector(${JSON.stringify(selector)}).offsetTop-12` : '0'});})()`);
  }
  await evaluate(`Promise.all([...document.images].map(image=>image.decode().catch(()=>{}))).then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))`);
  const image=await page.call('Page.captureScreenshot',{format:'jpeg',quality:100,captureBeyondViewport:false});
  const name=kind==='screenshot'?`${['setup','identity','active','finished'].indexOf(phase)+1}-${phase}-1280x800.jpg`:`${kind==='small'?'promo-small-440x280':'promo-marquee-1400x560'}.jpg`;
  await mkdir(path.join(output,language),{recursive:true});
  await writeFile(path.join(output,language,name),Buffer.from(image.data,'base64'));
  files.push({file:`${language}/${name}`,width,height,format:'JPEG',alpha:false,kind});
  console.log(`Captured ${language}/${name}`);
}
try {
  const address = await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Chrome belum siap: '+stderr.slice(-500))),15000);
    chromeProcess.once('error',error=>{clearTimeout(timer);reject(error);});
    chromeProcess.stderr.on('data',chunk=>{stderr+=chunk;const match=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
    chromeProcess.once('exit',code=>{clearTimeout(timer);reject(Error(`Chrome berhenti: ${code}`));});
  });
  const base=`http://127.0.0.1:${new URL(address).port}`;
  browser=await connect(address);
  const loaded=await browser.call('Extensions.loadUnpacked',{path:extension});
  const downloads=path.join(stage,'downloads');await mkdir(downloads);
  await browser.call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads});
  const {targetId}=await browser.call('Target.createTarget',{url:`chrome-extension://${loaded.id}/store-capture.html`});
  let target;
  for(let i=0;i<50;i++){target=(await(await fetch(base+'/json/list')).json()).find(value=>value.id===targetId);if(target)break;await new Promise(resolve=>setTimeout(resolve,100));}
  assert(target);page=await connect(target.webSocketDebuggerUrl);
  await waitFor(`window.storePoster && document.querySelector('#app')?.contentDocument?.querySelector('#status')?.textContent==='Not started'`);
  await evaluate(`(()=>{const doc=document.querySelector('#app').contentDocument;for(const [id,value] of Object.entries({nama:'Peserta Demo',nim:'DEMO-001','kode-ujian':'UTS-DEMO'})){const input=doc.getElementById(id);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));}doc.querySelector('#consent').checked=true;doc.querySelector('#consent').dispatchEvent(new Event('input',{bubbles:true}));})()`);
  for(const language of ['en','id']) await shot(language,'setup');
  for(const language of ['en','id']) await shot(language,'identity');
  await evaluate(`document.querySelector('#app').contentDocument.querySelector('#start-form').requestSubmit()`);
  await waitFor(`document.querySelector('#app').contentDocument.querySelector('#finish-panel').hidden===false`);
  // Exercise actual tab activation so the demo includes observed browser events.
  const demoTab=await browser.call('Target.createTarget',{url:'about:blank'});
  await page.call('Page.bringToFront');
  await browser.call('Target.closeTarget',{targetId:demoTab.targetId});
  await waitFor(`chrome.runtime.sendMessage({type:'STATUS'}).then(result=>result.value.sessions.some(session=>session.status!=='ended'&&session.event_count>=2))`);
  for(const language of ['en','id']) await shot(language,'active');
  await evaluate(`document.querySelector('#app').contentDocument.querySelector('#finish-button').click()`);
  await waitFor(`document.querySelector('#app').contentDocument.querySelector('#archive-panel').hidden===false`);
  await waitFor(`document.querySelector('#app').contentDocument.querySelector('#export-status').textContent.includes('JSON:') && document.querySelector('#app').contentDocument.querySelector('#finish-panel').hidden`);
  await waitFor(`chrome.downloads.search({}).then(files=>files.length===2&&files.every(file=>file.state==='complete'))`);
  for(const language of ['en','id']) await shot(language,'finished');
  for(const language of ['en','id']) {await shot(language,'setup','small');await shot(language,'setup','marquee');}
  await page.call('Emulation.setDeviceMetricsOverride',{width:128,height:128,deviceScaleFactor:1,mobile:false});
  await page.call('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}});
  await evaluate(`storePoster('en','setup','icon');Promise.all([...document.images].map(image=>image.decode().catch(()=>{}))).then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))`);
  const icon=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
  await writeFile(path.join(output,'icon-128.png'),Buffer.from(icon.data,'base64'));
  files.push({file:'icon-128.png',width:128,height:128,format:'PNG',alpha:true,kind:'icon'});
  console.log('Captured icon-128.png');
  const metadata={extension:'Catatan Ujianku',version,created_at:new Date().toISOString(),source:'Actual Chrome-rendered extension UI in an isolated temporary profile; sample identity; local-only session, no video capture or Google account connected. Captions and promotional layouts are HTML/CSS.',files};
  await writeFile(path.join(output,'manifest.json'),JSON.stringify(metadata,null,2)+'\n');
  await mkdir(path.join(root,'dist'),{recursive:true});
  await writeFile(path.join(root,`dist/catatan-ujianku-store-assets-${version}.zip`),await zipDirectory(output));
  console.log(`Saved ${files.length} image assets to ${output}`);
} finally {
  if(browser){try{await browser.call('Browser.close');}catch{}}
  for(const connection of connections) connection.close();
  chromeProcess.kill();
}
