// Drives the built page the way it will be used: an iPhone-sized touch browser, the page inside a
// sandboxed iframe under a strict content policy, real touch events for the thumb and the cards.
//   NODE_PATH=/opt/node-tools/node_modules node tools/playtest/test-page.mjs page.html outdir [options]
//   --size 390x844   --scene second|path|power|boss|full|duet|yard   --seconds 60   --same (allow-same-origin)
//   --once (stop at the first end screen and print each wave as it begins: one whole run is --scene full --once --seconds 1500)
//   --scene full --once --to 5 --path destro|stone|storm   walks the waves and prints one line for each
//   --scene full --thumb clumsy --to 5 --path destro --seed 1 --turbo   a person's hands (clumsy.mjs) instead of the pace bot:
//       deaths per wave and what killed. --turbo: no pictures, many times faster; without it, real time and screenshots.
//       --power with it: how strong the hero is, per wave (power.mjs)
//       --turbo --runs 10 --path destro,stone,storm   ten seeds of each path, one summary for each
//   --cpu 4          --boss 5   --path frost   --mates 2   --tag name   --fast N (N game steps per frame)
//   --quality 1..4 (force the picture down that many steps)   --lang es   --pad fixed:left|fixed:right|follow
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {clumsy,wire,report,table} from './clumsy.mjs';
import {power,powerTable} from './power.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const [,,PAGE,OUT,...rest]=process.argv,A={size:'390x844',scene:'second',seconds:60,cpu:1,mates:0,fast:1,seed:1};
for(let i=0;i<rest.length;i++){const k=rest[i].slice(2);A[k]=rest[i+1]&&!rest[i+1].startsWith('--')?rest[++i]:true;}
// The Waves are walked by the pace bot of tools/wave-pace.mjs (gems, chests and altars pull, bodies push), through the thumb
const DRIVE=(fs.readFileSync(new URL('../wave-pace.mjs',import.meta.url),'utf8').match(/export (function drive[\s\S]*?\n\})\n/)||[])[1],PACE=A.scene==='full'&&DRIVE;
const rows=[];let row=null;
const [W,H]=A.size.split('x').map(Number),tag=A.tag||A.scene+'-'+A.size,html=fs.readFileSync(PAGE);
fs.mkdirSync(OUT,{recursive:true});
const CSP="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'";
const srv=http.createServer((q,r)=>{
  r.setHeader('content-type','text/html');
  if(q.url.startsWith('/page')){r.setHeader('content-security-policy',CSP);r.end(html);}
  else r.end('<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%;display:block}</style><iframe src="/page" sandbox="allow-scripts'+(A.same?' allow-same-origin':'')+'"></iframe>');
}).listen(0);
const port=srv.address().port,br=await chromium.launch();
const cx=await br.newContext({viewport:{width:W,height:H},deviceScaleFactor:3,isMobile:!A.desktop,hasTouch:!A.desktop,
  userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'});
const pg=await cx.newPage(),errs=[],reqs=[];
pg.on('pageerror',e=>errs.push(String(e.stack||e).slice(0,300)));
pg.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text().slice(0,200));});
pg.on('request',r=>{if(!/^(data|blob):/.test(r.url())&&!r.url().includes(':'+port+'/'))reqs.push(r.url());});
await pg.goto('http://localhost:'+port+'/');
const fr=pg.frames().find(f=>f.url().includes('/page')),ev=(f,a)=>fr.evaluate(f,a);
await fr.waitForSelector('#ptPanel .card');
const cdp=await cx.newCDPSession(pg);if(+A.cpu>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:+A.cpu});
const shot=n=>pg.screenshot({path:path.join(OUT,tag+'-'+n+'.png')});
const tapEl=async l=>{const b=await l.boundingBox();if(!b)throw new Error('nothing to tap');await pg.touchscreen.tap(b.x+b.width/2,b.y+Math.min(b.height/2,40));};
await pg.waitForTimeout(400);await shot('0-menu');
const mb=fr.locator('.row .seg button').nth(+A.mates);await mb.scrollIntoViewIfNeeded();await tapEl(mb);await ev(()=>{ptPanel.scrollTop=0;});
if(A.lang){await tapEl(fr.locator('.seg button',{hasText:A.lang.toUpperCase()}).first());await pg.waitForTimeout(200);await shot('0-menu');}
const HOME=/Try something else|Probar otra cosa/;let again=0;
{if(A.scene==='second'||A.scene==='duet')await tapEl(fr.locator('.more'));const c=fr.locator('.cards.menu .card[data-sc='+(A.scene==='power'?'path':A.scene)+']');await c.scrollIntoViewIfNeeded();await tapEl(c);}
if(A.scene==='power'){await pg.waitForTimeout(150);await tapEl(fr.locator('.seg button').nth(1));}
if(A.scene!=='full'&&A.scene!=='yard'){
  await pg.waitForTimeout(200);await shot('1-pick');
  const ids=await ev(()=>SCHOOL_IDS.slice()),pi=A.path?ids.indexOf(A.path):+A.seed%ids.length;
  if(A.scene==='boss'){await fr.locator('.paths button').nth(pi).scrollIntoViewIfNeeded();await tapEl(fr.locator('.paths button').nth(pi));const b=fr.locator('.boss').nth((+A.boss||6)-1);await b.scrollIntoViewIfNeeded();await tapEl(b);}
  else{const c=fr.locator('.card').nth(pi);await c.scrollIntoViewIfNeeded();await tapEl(c);}
}
// the thumb: CDP touches, so the stick sees what a finger sends
// the game's own cards, by finger: MORE and the tabs first when the path asked for is behind them
const spot=(i,take)=>ev(([i,take])=>{const s=(PT.spots||[]).find(s=>s.i===i&&!!s.take===take);return s?[s.x+s.w/2+ptInset.l,s.y+s.h/2+ptInset.t]:null;},[i,take]);
async function pickCard(i,pic){
  for(let n=0;n<4;n++){
    let q=await spot(i,true);if(q){await pg.touchscreen.tap(...q);return;}
    q=await spot(i,false)||await spot(3,false);if(!q)return;await pg.touchscreen.tap(...q);await pg.waitForTimeout(250);if(pic)await shot('more'+n);
  }
}
let down=false,drafts=0,moved=0,last=null,ang=0,shots=0,res='ran';await pg.waitForTimeout(250);if(A.pad)await ev(p=>{const [m,l]=p.split(':');ptPadSet('mode',m);if(l)ptPadSet('place',l);},A.pad);
let [ox,oy]=await ev(()=>PT.pad.mode==='fixed'?[PT.stick.ox,PT.stick.oy]:[innerWidth*0.7,innerHeight*0.78]);const log=[],states={};
const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,force:1}]});
if(+A.fast>1)await ev(n=>{const u=update;update=dt=>{for(let i=0;i<n&&!PT.frozen&&G.state!=='levelup';i++)u(1/60);if(G.state==='levelup'||PT.frozen)u(1/60);};},+A.fast);
if(A.guard){ // a thumb that is steering when the cards open must choose nothing, nor a tap in the first 0.4 s
  const hold=()=>ev(()=>{const k=G.levelupPicks&&G.levelupPicks.find(q=>q.p.idx===0);return k&&!k.done?(k.chain?'spell':k.offers[0].kind)+' '+PT.sel0:'none';}),out=[];
  await pg.waitForFunction(()=>1);while(await ev(()=>PT.screen)!=='draft')await pg.waitForTimeout(30);await pg.waitForTimeout(500);await pickCard(0);
  while(await ev(()=>PT.screen)==='draft'){await pg.waitForTimeout(500);if(await ev(()=>PT.screen)==='draft')await pickCard(0);}
  await touch('touchStart',ox,oy);await touch('touchMove',ox,oy-40);await ev(()=>grantLevels(1));
  while(await ev(()=>PT.screen)!=='draft'){await touch('touchMove',ox,oy-40+Math.random());await pg.waitForTimeout(16);}
  const q=await spot(0,true);await touch('touchMove',q[0],q[1]);await touch('touchEnd');out.push('steering thumb let go on a card: '+await hold());
  await pg.touchscreen.tap(...q);out.push('tap at once: '+await hold());await pg.waitForTimeout(450);out.push('later, untouched: '+await hold());
  await pg.touchscreen.tap(...q);await pg.waitForTimeout(60);out.push('tap after 0.4 s: '+await hold());console.log(out.join('\n').replace(/ undefined/g,''));
}
const t0=Date.now();let nextShot=2500,perf=[];
if(A.thumb==='clumsy'){
  await fr.evaluate(new Function('a','const CLUMSY='+clumsy+',draw=render;('+wire+')(a);'+(A.power&&A.turbo?'('+power+')(draw);':'')),[+A.seed,A.path,!!A.turbo]);
  if(A.turbo){
    const to=+A.to||5,n=+A.runs||1,seed0=+A.seed;
    for(const way of String(A.path||'destro').split(',')){
      const all=[];
      for(let i=0;i<n;i++){
        await ev(([s,w])=>window.__start(s,w),[seed0+i,way]);const t1=Date.now();let on=true;
        while(on&&Date.now()-t1<+A.seconds*1000)on=await ev(to=>window.__run(1800,to),to);
        if(on)console.log('seed',seed0+i,way,'not finished in --seconds',A.seconds,'at wave',await ev(()=>G.wave));
        all.push(await ev(()=>window.__c));if(n===1)console.log(way,'seed',seed0+'\n'+report(all[0]));
      }
      if(n>1)console.log(table(way,all,to));
      if(A.power)console.log(powerTable(way,all,to));
    }
    console.log('errors:',JSON.stringify([...await ev(()=>PT.errors),...errs]));
    await br.close();srv.close();process.exit(0);}
}
let was=0;while(Date.now()-t0<+A.seconds*1000){
  if(A.once){const w=await ev(()=>G.wave);if(w!==was){was=w;console.log(((Date.now()-t0)/1000|0)+' s',w,await ev(()=>JSON.stringify({game:Math.round(G.time),lv:G.level,down:G.players.filter(p=>p.dead).length,deaths:G.players.map(p=>p.deaths||0),wide:PT.q,paths:G.players.map(p=>p.schools||p.school||0),kills:G.kills})));}}
  const s=await ev(()=>({st:G.state,scr:PT.screen,wave:G.wave,ws:G.waveState,t:G.time,lv:G.level,gap:PT.gapMs,busy:PT.busyMs,draw:drawEma,q:PT.q,foes:G.enemies.length,
    P:G.players.map(p=>({x:p.x,y:p.y,hp:p.hp/p.maxhp,dead:p.dead,k:p.kills,r:p.revives,s:p.school,s2:p.school2})),near:(()=>{const m=G.players[0];if(!m)return null;const e=nearestEnemy(m.x,m.y,70);const d=G.players.find(q=>q.dead&&q!==m);return d?{x:m.x-d.x,y:m.y-d.y,b:1}:e?{x:e.x-m.x,y:e.y-m.y}:null;})(),err:PT.errors.length}));
  states[s.ws+'/'+s.st]=1;perf.push(s.gap);
  if(s.scr==='draft'){
    if(down){await touch('touchEnd');down=false;}
    await pg.waitForTimeout(500);if(drafts<6)await shot('draft'+drafts);
    const want=await ev(([pace,path,k7])=>{const k=G.levelupPicks&&G.levelupPicks.find(q=>q.p.idx===0);if(!k||k.done)return -1;
      if(k.offers[0].kind==='school'&&pace)return Math.max(0,k.offers.findIndex(o=>o.id===(k.p.school?'frost':path)));
      if(!pace)return k7%k.offers.length;const was=k.sel;ptAutoSel(k);const w=k.sel;k.sel=was;return w;},[!!PACE,A.path,drafts*7+ +A.seed]);
    if(want>=0){if(row)row.cards++;await pickCard(want,drafts<6);drafts++;}
    await pg.waitForTimeout(200);continue;
  }
  if(s.scr==='end'){res=s.st;if(!again)await shot('end');again++;if(A.once)break;if(Date.now()-t0>+A.seconds*900)break;if(down){await touch('touchEnd');down=false;}await tapEl(fr.locator('.btn.go'));await pg.waitForTimeout(400);continue;}
  if(s.st==='slot'){if(down){await touch('touchEnd');down=false;}if(!log.slot){await shot('slot');log.slot=1;}await pg.touchscreen.tap(W/2,H/2);await pg.waitForTimeout(300);continue;}
  if(A.scene==='duet'&&shots<8){const du=await ev(()=>{const f=G.fx.find(f=>/^du_/.test(f.kind)&&!/ready|flash/.test(f.kind)&&f.dur-f.t>(f.kind==='du_thread'?-1:0.5));return f?f.kind:'';});if(du&&!log[du+shots]&&!log[du]){log[du]=1;await shot('sing-'+du);}}
  // a plain human: run from the closest foe, otherwise wander; go to a fallen friend
  ang=s.near?Math.atan2(-s.near.y,-s.near.x)+(s.near.b?0:0.6):ang+0.12;
  let lean=40;
  if(PACE){
    const q=await ev(src=>{let f=window.__d||(window.__d=(0,eval)('('+src+')')),p=G.players[0],v=PT.view,on=(c,m)=>G.enemies.filter(e=>!e.dead&&Math.abs(e.x-c.x)<c.w/2+m&&Math.abs(e.y-c.y)<c.h/2+m).length,m=p.dead?[0,0]:f({G},p,0,G.time),L=G.enemies.filter(e=>!e.dead);
      // what a person does and the pace bot does not: follow the grey arrows when only a few are left
      if(G.waveState==='fight'&&G.waveSpawned>=G.waveQuota&&L.length&&L.length<=12&&!G.slotChest&&!G.yard.spots.some(s=>s.price!=null&&G.souls>=s.price)){const e=L.sort((a,b)=>dist2(a.x,a.y,p.x,p.y)-dist2(b.x,b.y,p.x,p.y))[0],d=Math.hypot(e.x-p.x,e.y-p.y)||1;if(d>70)m=[(e.x-p.x)/d,(e.y-p.y)/d];}
      return {x:m[0],y:m[1],on:on(v,0),cam:on(G.cam,0),hp:p.hp/p.maxhp,souls:G.souls,buys:G.yard?G.yard.buys:0,life:G.yard?G.yard.used:0,left:G.waveQuota-G.waveSpawned+G.enemies.length,few:G.lastFew,all:G.waveSpawned>=G.waveQuota,wt:G.waveT,chest:!!G.slotChest,keep:G.enemies.some(e=>e.keeper),boss:G.boss?G.boss.hp/G.boss.maxhp:0,cast:G.boss&&G.boss.castName};},DRIVE).catch(()=>null);
    if(q){
      if(Math.hypot(q.x,q.y)<0.1)lean=0;else ang=Math.atan2(q.y,q.x);
      if(!row||row.w!==s.wave){row={w:s.wave,t0:s.t,lv0:s.lv,n:0,on:0,cam:0,thin:0,max:0,hpMin:1,cards:0,buys0:q.buys,ph:0};rows.push(row);}
      Object.assign(row,{t1:s.t,lv:s.lv,souls:q.souls,buys:q.buys-row.buys0,life:q.life});row.hpMin=Math.min(row.hpMin,q.hp);
      if((s.ws==='fight'||s.ws==='boss')&&s.t-row.t0>4){row.n++;row.on+=q.on;row.cam+=q.cam;row.max=Math.max(row.max,q.on);if(q.on<6)row.thin++;if(q.few)row.few=(row.few||0)+1;if(!q.all){row.mn=(row.mn||0)+1;row.mon=(row.mon||0)+q.on;}else if(s.ws==='fight')row.tail=(row.tail||0)+s.t-(row.lt||s.t);}row.lt=s.t;
      const pic=async(k)=>{if(!row['p'+k]){row['p'+k]=1;await shot('w'+s.wave+'-'+k);}},wt=s.t-row.t0;
      if(s.ws==='fight'){if(wt>8)await pic('a');if(wt>22)await pic('b');if(wt>38)await pic('c');if(q.few)await pic('few');if(q.keep)await pic('keeper');}
      if(q.chest)await pic('chest');if(q.buys>row.buys0)await pic('buy');if(s.ws==='inter')await pic('inter');if(s.ws==='pre')await pic('pre');
      if(s.ws==='boss')for(const h of [0.95,0.6,0.3,0.08])if(q.boss&&q.boss<h)await pic('boss'+h*100);
    }
  }
  if(A.quality!=null)await ev(q=>{while(PT.q<q)PT_STEPS[PT.q++]();},+A.quality);
  if(A.thumb!=='clumsy'){if(!down){await touch('touchStart',ox,oy);down=true;}
  await touch('touchMove',ox+Math.cos(ang)*lean,oy+Math.sin(ang)*lean);}
  if(last&&s.P[0]&&!s.P[0].dead&&Math.hypot(s.P[0].x-last.x,s.P[0].y-last.y)>1)moved++;last=s.P[0];
  if(Date.now()-t0>nextShot&&shots<8){await shot('play'+shots++);nextShot=nextShot*1.7+1500;}
  await pg.waitForTimeout(PACE?50:110);if(PACE&&A.to&&s.wave>+A.to)break;
}
for(const q of rows)console.log(`wave ${q.w}: ${(q.t1-q.t0).toFixed(0)} s, level ${q.lv0}>${q.lv}, cards ${q.cards}, foes in the picture ${(q.on/(q.n||1)).toFixed(0)} (most ${q.max}; ${q.mn?(q.mon/q.mn).toFixed(0):0} while they still arrive; TV window ${(q.cam/(q.n||1)).toFixed(0)}), mopping up the last ones ${(q.tail||0).toFixed(0)} s, under 6 for ${Math.round(q.thin/(q.n||1)*100)}% (last few ${Math.round((q.few||0)/(q.n||1)*100)}%), lowest health ${Math.round(q.hpMin*100)}%, altars ${q.buys}, souls left ${q.souls}, second lives used ${q.life}`);
if(A.thumb==='clumsy')console.log(report(await ev(()=>window.__c)));
if(down)await touch('touchEnd');
const f=await ev(()=>({wave:G.wave,ws:G.waveState,t:+G.time.toFixed(0),lv:G.level,kills:G.kills,deaths:G.deaths,gap:+PT.gapMs.toFixed(1),idle:+PT.idleMs.toFixed(1),upd:+PT.busyMs.toFixed(2),draw:+drawEma.toFixed(2),q:PT.q,DEN,duets:G.duetLog||0,errs:PT.errors,P:G.players.map(p=>[p.school,p.school2,'k'+p.kills,'r'+p.revives,p.dead?'dead':Math.round(p.hp)+'/'+Math.round(p.maxhp),'rng'+Math.round(Math.hypot(p.x-G.players[0].x,p.y-G.players[0].y))].join(' '))}));
// and back to the start screen
let home=false,seen=false;
for(let i=0;i<24&&!home;i++){
  const w=await ev(()=>PT.screen);
  if(w==='draft'){await pg.waitForTimeout(500);await pickCard(0);}
  else if(w===null)await tapEl(fr.locator('#ptMenu')).catch(()=>{});
  else{if(w==='pause'&&!seen){seen=true;await shot('pause');}await tapEl(fr.locator('.btn',{hasText:HOME})).catch(()=>{});}
  await pg.waitForTimeout(500);home=await ev(()=>PT.screen==='start'&&G.players.length===0);
}
console.log(JSON.stringify({tag,res,ends:again,same:!!A.same,cpu:+A.cpu,drafts,moved,home,...f,pageErrors:errs,outside:reqs}));
await br.close();srv.close();
