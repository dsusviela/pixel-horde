// Frames of THE WAVES in a real browser, played by the bot of wave-pace.mjs.
//   NODE_PATH=/opt/node-tools/node_modules node tools/wave-shots.mjs OUTDIR --at 5,20,60 [--np 1] [--seed 1]
//        [--wave 5] [--w 1280 --h 720] [--lang es] [--path destro] [--js "G.souls=500"] [--when "G.waveState==='inter'"]
import {createRequire} from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {drive} from './wave-pace.mjs';
const {chromium}=createRequire('/opt/node-tools/node_modules/')('playwright');
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const a=process.argv.slice(2),out=a[0],o={};for(let i=1;i<a.length;i+=2)o[a[i].slice(2)]=a[i+1];
fs.mkdirSync(out,{recursive:true});
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':'text/javascript'});r.end(fs.readFileSync(f));}).listen(0);
await new Promise(r=>srv.on('listening',r));
const b=await chromium.launch(),page=await b.newPage({viewport:{width:+(o.w||1280),height:+(o.h||720)}});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
await page.addInitScript(seed=>{window.requestAnimationFrame=()=>0;window.__pads=[];navigator.getGamepads=()=>window.__pads;
  let s=seed;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};},+(o.seed||1));
await page.goto('http://127.0.0.1:'+srv.address().port+'/index.html');await page.waitForTimeout(300);
await page.addScriptTag({content:'window.__drive='+drive.toString()});
await page.evaluate(({np,wave,lang,js})=>{
  if(lang)setLang(lang);recordRun=()=>{};
  for(let i=0;i<np;i++)window.__pads.push({index:i,id:'bot',connected:true,mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]});
  G.state='title';for(let i=0;i<np;i++)joinPlayer(i,0);startRun('classic');
  if(wave){G.wave=wave-1;nextWave();}
  if(js)(0,eval)(js);
},{np:+(o.np||1),wave:o.wave?+o.wave:0,lang:o.lang,js:o.js});
let t=0,k=0;
for(const at of (o.at||'5,15,40').split(',').map(Number)){
  await page.evaluate(({n,when,school,t0})=>{const ok=when?new Function('return '+when):null;
    for(let i=0;i<n+(ok?6000:0);i++){
      if(ok&&i>=n&&ok())break;
      if(G.state==='levelup'){for(const pk of G.levelupPicks)if(!pk.done){const j=pk.offers.findIndex(x=>x.id===school);pk.sel=j>=0?j:i%pk.offers.length;takeOffer(pk,true);}if(G.levelupPicks.every(q=>q.done))finishLevelup();continue;}
      if(G.state!=='play'&&G.state!=='slot')break;
      G.players.forEach((p,j)=>{const v=p.dead?[0,0]:window.__drive({G},p,j,t0+i/60);window.__pads[j].axes[0]=v[0];window.__pads[j].axes[1]=v[1];});
      update(1/60);updateCamera(1/60);}
    render();},{n:Math.round((at-t)*60),when:o.when,school:o.path||'destro',t0:t});
  t=at;const f=path.join(out,String(k++).padStart(2,'0')+'.png');await page.screenshot({path:f});
  console.log(f,await page.evaluate(()=>JSON.stringify({s:G.state,ws:G.waveState,wave:G.wave,t:+G.time.toFixed(1),lv:G.level,foes:G.enemies.length,souls:G.souls,hp:G.players.map(p=>Math.round(p.hp))})));
}
await b.close();srv.close();
