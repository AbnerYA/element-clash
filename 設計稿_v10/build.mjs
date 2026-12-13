import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const root=process.cwd(),out=path.join(root,'設計稿_v10');
const profile=fs.mkdtempSync(path.join(out,'.ed-profile-'));
const proc=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0',`--user-data-dir=${profile}`,'--no-first-run','--disable-background-networking','--mute-audio','about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let port;for(let i=0;i<100&&!port;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]}catch{}await sleep(100)}
const tabs=await(await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let seq=0;const pending=new Map();
const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Fetch.requestPaused'){call('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'BlockedByClient'});return}if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}});
const ev=async expression=>{const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
await call('Page.enable');await call('Runtime.enable');
// Never load the sound data file.
await call('Fetch.enable',{patterns:[{urlPattern:'*sfx_data.js',requestStage:'Request'}]});
const rects=`(()=>{const r={};for(const s of ['#app','#view-game','#battle-ring','#row-top','#seat-top','#seat-left','#seat-right','#lower','#center','#bid-board','#bid-cards','#tactic-board','#seat-bottom','#control','#phase-bar','#act-row','#player-hand']){const e=document.querySelector(s),b=e.getBoundingClientRect();r[s]={x:b.x,y:b.y,w:b.width,h:b.height,bottom:b.bottom}}return r})()`;
try {
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
await call('Page.navigate',{url:pathToFileURL(path.join(root,'index-v4交叉分數版.html')).href});
for(let i=0;i<100;i++){if(await ev('!!(window.Game&&window.UI)'))break;await sleep(100)}
await ev(`(()=>{document.querySelector('#chk-test-mode').checked=true;Game.start(20261207);return true})()`);await sleep(2000);
await ev(`UI.closeSheet();UI.setPhase('trade');(()=>{const t=document.querySelector('#trade-board');if(t.classList.contains('collapsed')||!t.classList.contains('tracks'))document.querySelector('#trk-toggle').click()})()`);await sleep(500);
const baseline=await ev(rects);
await call('Emulation.setDeviceMetricsOverride',{width:720,height:900,deviceScaleFactor:1,mobile:false});await sleep(200);
const baseline720=await ev(rects);
fs.writeFileSync(path.join(out,'baseline.json'),JSON.stringify({w390:baseline,w720:baseline720},null,2));
await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(200);
const snapshot=await ev(`(()=>{const d=document.documentElement.cloneNode(true);d.querySelectorAll('script').forEach(e=>e.remove());d.querySelectorAll('*').forEach(e=>{for(const a of [...e.attributes])if(a.name.startsWith('on'))e.removeAttribute(a.name)});d.querySelector('head').insertAdjacentHTML('afterbegin','<base href="../">');d.querySelector('title').textContent='元素爭霸｜v10 靜態設計稿';d.querySelector('body').classList.add('ed-v10');d.querySelector('#coach')?.remove();return '<!DOCTYPE html>'+d.outerHTML})()`);
// Use relative asset URLs instead of base: inline SVG # references must stay in this document.
const portable=snapshot.replace('<base href="../">','').replace(/(\b(?:src|href)=["'])(?![a-z]+:|#|\/)([^"']+)/gi,'$1../$2').replace(/url\((["']?)(?![a-z]+:|#|\/)([^)'"\s]+)\1\)/gi,'url($1../$2$1)');
fs.writeFileSync(path.join(out,'設計稿_v10.html'),portable.replace('</head>','<link rel="stylesheet" href="ed-v10.css"></head>'));
await call('Page.navigate',{url:pathToFileURL(path.join(out,'設計稿_v10.html')).href});await sleep(800);
await ev(`document.querySelectorAll('#view-game *').forEach(e=>{if([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<9)e.classList.add('ed-min-type')})`);
const final=await ev(`'<!DOCTYPE html>'+document.documentElement.outerHTML`);
fs.writeFileSync(path.join(out,'設計稿_v10.html'),final);
const results={};
for(const [key,w,h,mobile,base] of [['w390',390,844,true,baseline],['w720',720,900,false,baseline720]]){
await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});await sleep(250);
const boxes=await ev(rects);
const checks=await ev(`(()=>{const elems=[...document.querySelectorAll('#view-game *')];const texts=elems.filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().height&&getComputedStyle(e).visibility!=='hidden'&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));return {docHeight:document.documentElement.scrollHeight,docWidth:document.documentElement.scrollWidth,minFont:Math.min(...texts.map(e=>parseFloat(getComputedStyle(e).fontSize))),scripts:document.scripts.length,brokenImages:[...document.images].filter(e=>e.getBoundingClientRect().width&&(!e.complete||!e.naturalWidth)).map(e=>e.getAttribute('src')),transparent:['#control','#phase-bar','#act-row','#player-hand'].every(s=>{const c=getComputedStyle(document.querySelector(s));return c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.backgroundImage==='none'&&c.borderTopWidth==='0px'}),ringBackground:getComputedStyle(document.querySelector('#battle-ring')).backgroundImage,seatChildren:[...document.querySelector('#seat-top').children].map(e=>{const r=e.getBoundingClientRect();return {class:e.className,y:r.y,bottom:r.bottom}})}})()`);
results[key]={boxes,checks,ringUnchanged:JSON.stringify(boxes['#battle-ring'])===JSON.stringify(base['#battle-ring']),topGap:boxes['#bid-board'].y-boxes['#seat-top'].bottom};
}
fs.writeFileSync(path.join(out,'驗證結果.json'),JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
} finally {await call('Browser.close').catch(()=>{});ws.close();proc.kill();await sleep(500);if(path.dirname(path.resolve(profile))===path.resolve(out)&&path.basename(profile).startsWith('.ed-profile-'))fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}
