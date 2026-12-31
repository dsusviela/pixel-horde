// Frame sequences of THE ROAD in a real browser, played by the shared bots.
//   NODE_PATH=/opt/node-tools/node_modules node tools/road-shots.mjs OUTDIR --place 1 --np 2 --style verb
//        --at 2,4,6 (seconds) [--seed 1] [--keep graves=3] [--level 8] [--w 1280 --h 720] [--lang es] [--boss phase]
//        [--when "G.road.tells.length"] after each --at, play on until this is true (20 s at most)
import {createRequire} from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire('/opt/node-tools/node_modules/');const {chromium}=require('playwright');
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const a=process.argv.slice(2),out=a[0],o={};for(let i=1;i<a.length;i+=2)o[a[i].slice(2)]=a[i+1];
fs.mkdirSync(out,{recursive:true});
const srv=http.createServer((q,r)=>{const f=path.join(ROOT,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':'text/javascript'});r.end(fs.readFileSync(f));}).listen(0);
await new Promise(r=>srv.on('listening',r));
const b=await chromium.launch();const page=await b.newPage({viewport:{width:+(o.w||1280),height:+(o.h||720)}});
page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
await page.addInitScript(seed=>{window.__raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;
  window.__pads=[];navigator.getGamepads=()=>window.__pads;
  let s=seed;Math.random=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};},+(o.seed||1));
await page.goto('http://127.0.0.1:'+srv.address().port+'/index.html');
await page.addScriptTag({path:path.join(ROOT,'tools/playtest/road-bots.js')});
await page.waitForTimeout(300);
const keep=o.keep?Object.fromEntries(o.keep.split(',').map(s=>{const [k,v]=s.split('=');return [k,+v];})):undefined;
await page.evaluate(({place,np,keep,level,lang,school})=>{
  if(lang)setLang(lang);window.roadLineY=roadY;
  for(let i=0;i<np;i++){window.__pads.push({index:i,id:'bot',connected:true,mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]});}
  G.state='title';for(let i=0;i<np;i++)joinPlayer(i,0);
  startRoad(/^\d+$/.test(place)?+place:place,{keep,level,school});window.__mem=G.players.map(()=>({}));
},{place:o.place||'0',np:+(o.np||1),keep,level:o.level?+o.level:undefined,lang:o.lang,school:o.school});
let t=0,k=0;
for(const at of (o.at||'3,6,9').split(',').map(Number)){
  await page.evaluate(({n,style,when})=>{const ok=when?new Function('return G.boss&&G.arena&&('+when+')'):null;for(let i=0;i<n+(ok?1200:0);i++){
    if(ok&&i>=n&&ok())break;
    if(G.state==='levelup'){for(const pk of G.levelupPicks)if(!pk.done){pk.sel=pk.offers[0]&&pk.offers[0].kind==='school'?pk.p.idx%pk.offers.length:i%pk.offers.length;takeOffer(pk,true);}finishLevelup();continue;}
    if(G.state!=='play')break;
    G.players.forEach((p,j)=>{const s=ROADBOTS.play(G,p,window.__mem[j],{style});window.__pads[j].axes[0]=s.x;window.__pads[j].axes[1]=s.y;});
    update(1/60);updateCamera(1/60);}
    render();},{n:Math.round((at-t)*60),style:o.style||'verb',when:o.when});
  t=at;const f=path.join(out,String(k++).padStart(2,'0')+'.png');await page.screenshot({path:f});
  console.log(f,await page.evaluate(()=>JSON.stringify({s:G.state,ws:G.waveState,place:G.road.place,t:+G.time.toFixed(1),lv:G.level,foes:G.enemies.length,hp:G.players.map(p=>Math.round(p.hp)),st:G.road.stats.drown+'/'+G.road.stats.ring+'/'+G.road.stats.seal+'/'+G.road.stats.pier})));
}
await b.close();srv.close();
