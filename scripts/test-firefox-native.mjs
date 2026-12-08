import {cp, mkdir, mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
// web-ext is an optional developer tool. Never use a real browser profile.
// npm exec --package=web-ext@10 -- web-ext --version
// WEB_EXT_CLI=/path/to/web-ext/bin/web-ext.js npm run test:firefox
if(!process.env.WEB_EXT_CLI)throw Error('Set WEB_EXT_CLI to the installed web-ext/bin/web-ext.js (web-ext 10, Node.js 22+).');
const root=fileURLToPath(new URL('../',import.meta.url));
await mkdir(path.join(root,'.build'),{recursive:true});
const dir=await mkdtemp(path.join(root,'.build/firefox-native-'));
const source=path.join(dir,'extension'), downloads=path.join(dir,'downloads');
await cp(path.join(root,'dist/firefox'),source,{recursive:true});
await mkdir(downloads);
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'none'; script-src 'none'");res.end('<!doctype html><title>Native Firefox fixture '+(req.url.startsWith('/two')?'Two':'One')+'</title><p>Dummy exam fixture</p>');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
await writeFile(path.join(source,'background.js'),(await readFile(path.join(source,'background.js'),'utf8'))+'\nready.then(()=>setTimeout(()=>api.tabs.create({url:api.runtime.getURL("native-probe.html")}),1500));\n');
await writeFile(path.join(source,'native-probe.html'),'<!doctype html><title>Catatan Ujianku native smoke test</title><script type="module" src="native-probe.js"></script>');
await writeFile(path.join(source,'native-probe.js'),`
import { AI_NOTICE_VERSION } from './lib/ai-services.js';
import { oauthRedirect } from './lib/drive.js';
import { CONFIG } from './config.js';
const report={checks:[],browser:await browser.runtime.getBrowserInfo(),os:await browser.runtime.getPlatformInfo(),oauth_redirect:oauthRedirect(browser,'firefox',CONFIG),capabilities:{constraints:navigator.mediaDevices?.getSupportedConstraints(),getDisplayMedia:!!navigator.mediaDevices?.getDisplayMedia},started_at:new Date().toISOString()};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const check=(name,ok)=>{report.checks.push({name,pass:!!ok});if(!ok)throw Error(name);};
const send=async(type,data={})=>{const r=await browser.runtime.sendMessage({type,...data});if(!r?.ok)throw Error(r?.error||type+' failed');return r.value;};
const session=async()=>Object.entries(await browser.storage.local.get(null)).find(([key])=>key.startsWith('uts:session:'))?.[1];
try{
 const page=await browser.tabs.create({url:${JSON.stringify(origin+'/one?token=hidden#cell')},active:true});
 await pause(1200);
 const clickedAt=Date.now();
 const starting=send('START',{identity:{nama:'Firefox Native Test',nim:'DEMO-FF',kode_ujian:'SMOKE'},consent:true,networkNoticeVersion:AI_NOTICE_VERSION,recordScreen:false});
 await pause(500);
 check('countdown precedes native logging',!(await session())&&(await browser.storage.session.get('uts:start-countdown'))['uts:start-countdown']?.remaining===3);
 check('native exam page displays countdown',(await browser.scripting.executeScript({target:{tabId:page.id},func:()=>!!document.querySelector('[data-catatan-ujianku-countdown="3"]')}))[0].result);
 const id=await starting;
 check('three-second countdown completes before session starts',Date.now()-clickedAt>=3000&&!(await browser.storage.session.get('uts:start-countdown'))['uts:start-countdown']);
 check('native exam page removes countdown',(await browser.scripting.executeScript({target:{tabId:page.id},func:()=>!document.querySelector('[data-catatan-ujianku-countdown]')}))[0].result);
 check('session starts',!!id);
 const initial=await session();
 report.initial_activity=initial.activity;
 check('native active URL is sanitized',initial.activity.active_tab?.url===${JSON.stringify(origin+'/one')});
 await browser.tabs.update(page.id,{url:${JSON.stringify(origin+'/two?private=hidden#cell')}});await pause(1200);
 check('active URL changes recorded',(await session()).events.some(e=>e.active_tab?.url===${JSON.stringify(origin+'/two')}));
 const second=await browser.tabs.create({url:${JSON.stringify(origin+'/one')},active:true});await pause(1000);
 await browser.tabs.update(page.id,{active:true});await pause(1000);
 check('tab switching recorded',(await session()).events.some(e=>e.type==='active_tab_changed'));
 await pause(32000);
 check('native heartbeat persists',(await session()).events.some(e=>e.type==='heartbeat'));
 const status=await send('STATUS');check('status reports Firefox',status.sessions[0].activity.status==='firefox_active');
 await send('FINISH');await pause(1500);
 const ended=await session();check('session end saved',ended.status==='ended'&&ended.events.at(-1).type==='session_ended');
 const files=await browser.downloads.search({});report.exports=files.map(x=>({filename:x.filename,state:x.state}));
 check('JSON and CSV actually downloaded',files.length===2&&files.every(x=>x.state==='complete'));
 const count=ended.events.length;await browser.tabs.update(second.id,{active:true});await pause(1000);
 check('tab changes after finish do not append events',(await session()).events.length===count);
 report.event_count=count;report.events=ended.events.map(x=>({type:x.type,reason:x.reason}));
}catch(error){report.error=error.message;}
report.finished_at=new Date().toISOString();
await browser.downloads.download({url:URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),filename:'firefox-native-result.json',saveAs:false});
`);
const cli=path.resolve(process.env.WEB_EXT_CLI);
const binary=process.env.FIREFOX_BIN||(process.platform==='darwin'?'/Applications/Firefox.app/Contents/MacOS/firefox':process.platform==='win32'?'C:\\Program Files\\Mozilla Firefox\\firefox.exe':'firefox');
const child=spawn(process.execPath,[cli,'run','--source-dir',source,'--firefox',binary,'--arg=-headless','--no-input','--no-reload','--no-config-discovery','--pref=browser.download.folderList=2',`--pref=browser.download.dir=${downloads}`,'--pref=browser.download.useDownloadDir=true'],{stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',data=>output+=data);child.stderr.on('data',data=>output+=data);
try{
 const end=Date.now()+70000;let result;
 while(Date.now()<end){try{result=JSON.parse(await readFile(path.join(downloads,'firefox-native-result.json'),'utf8'));break;}catch{}if(child.exitCode!==null)break;await new Promise(resolve=>setTimeout(resolve,500));}
 if(!result)throw Error('No result: '+output.slice(-3000));
 await writeFile(path.join(root,'.build/firefox-native-result.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({directory:dir,...result},null,2));
 if(result.error)process.exitCode=1;
}finally{child.kill('SIGINT');server.close();}
