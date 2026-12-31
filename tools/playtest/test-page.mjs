// Drives the built page the way it will be used: an iPhone-sized touch browser, the page inside a
// sandboxed iframe under a strict content policy, real touch events for the thumb and the cards.
//   NODE_PATH=/opt/node-tools/node_modules node tools/playtest/test-page.mjs page.html outdir [options]
//   --size 390x844   --scene second|path|power|boss|full|duet   --seconds 60   --same (allow-same-origin)
//   --once (stop at the first end screen and print each place of The Road as it begins: one whole walk is --scene road --once --seconds 1500)
//   --cpu 4          --boss 5   --path frost   --mates 2   --tag name   --fast N (N game steps per frame)
//   --at 0..4 (which button of "Or start at": 0-3 places, 4 Slagmaw all done, 5 nothing done, 6 and on Act 2: Cold Crossing, Quiet Vale, Twin Gates, Burning Climb, 10 Pyraxis all done, 11 nothing done)   --quality 1..4 (force the picture down that many steps)   --lang es
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const [,,PAGE,OUT,...rest]=process.argv,A={size:'390x844',scene:'second',seconds:60,cpu:1,mates:2,fast:1,seed:1};
for(let i=0;i<rest.length;i++){const k=rest[i].slice(2);A[k]=rest[i+1]&&!rest[i+1].startsWith('--')?rest[++i]:true;}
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
const mb=fr.locator('.row .seg button').nth(+A.mates-1);await mb.scrollIntoViewIfNeeded();await tapEl(mb);await ev(()=>{ptPanel.scrollTop=0;});
if(A.lang){await tapEl(fr.locator('.seg button',{hasText:A.lang.toUpperCase()}).first());await pg.waitForTimeout(200);await shot('0-menu');}
const HOME=/Try something else|Probar otra cosa/;let again=0;
{const c=fr.locator('.cards.menu .card').nth(await ev(id=>PT_SCENES.findIndex(s=>s.id===id),A.scene==='power'?'path':A.scene));if(A.at){{const b=fr.locator('.at button').nth(+A.at);await b.scrollIntoViewIfNeeded();await tapEl(b);}}else{await c.scrollIntoViewIfNeeded();await tapEl(c);}}
if(A.scene==='power'){await pg.waitForTimeout(150);await tapEl(fr.locator('.seg button').nth(1));}
if(A.scene!=='full'&&A.scene!=='road'){
  await pg.waitForTimeout(200);await shot('1-pick');
  const ids=await ev(()=>SCHOOL_IDS.slice()),pi=A.path?ids.indexOf(A.path):+A.seed%ids.length;
  if(A.scene==='boss'){await fr.locator('.paths button').nth(pi).scrollIntoViewIfNeeded();await tapEl(fr.locator('.paths button').nth(pi));const b=fr.locator('.boss').nth((+A.boss||6)-1);await b.scrollIntoViewIfNeeded();await tapEl(b);}
  else{const c=fr.locator('.card').nth(pi);await c.scrollIntoViewIfNeeded();await tapEl(c);}
}
// the thumb: CDP touches, so the stick sees what a finger sends
let down=false,drafts=0,moved=0,last=null,ang=0,shots=0,res='ran';const ox=W*0.7,oy=H*0.78,log=[],states={};
const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,force:1}]});
if(+A.fast>1)await ev(n=>{const u=update;update=dt=>{for(let i=0;i<n&&!PT.frozen&&G.state!=='levelup';i++)u(1/60);if(G.state==='levelup'||PT.frozen)u(1/60);};},+A.fast);
const t0=Date.now();let nextShot=2500,perf=[];
let was='',still=false;while(Date.now()-t0<+A.seconds*1000){
  if(A.once){const w=await ev(()=>G.road?G.road.place:'');if(w!==was){was=w;console.log(((Date.now()-t0)/1000|0)+' s',w,await ev(()=>JSON.stringify({game:Math.round(G.time),lv:G.level,down:G.players.filter(p=>p.dead).length,deaths:G.players.map(p=>p.deaths||0),wide:PT.q,paths:G.players.map(p=>p.schools||p.school||0),st:G.road.stats})));}}
  const s=await ev(()=>({st:G.state,scr:PT.screen,wave:G.wave,ws:G.waveState,t:G.time,lv:G.level,gap:PT.gapMs,busy:PT.busyMs,draw:drawEma,q:PT.q,foes:G.enemies.length,
    P:G.players.map(p=>({x:p.x,y:p.y,hp:p.hp/p.maxhp,dead:p.dead,k:p.kills,r:p.revives,s:p.school,s2:p.school2})),near:(()=>{const m=G.players[0];if(!m)return null;const e=nearestEnemy(m.x,m.y,70);const d=G.players.find(q=>q.dead&&q!==m);return d?{x:m.x-d.x,y:m.y-d.y,b:1}:e?{x:e.x-m.x,y:e.y-m.y}:null;})(),err:PT.errors.length}));
  states[s.ws+'/'+s.st]=1;perf.push(s.gap);
  if(s.scr==='draft'){
    if(down){await touch('touchEnd');down=false;}
    await pg.waitForTimeout(500);const deep=await ev(()=>G.road?G.road.pi>=ROAD_PLACES.findIndex(q=>!q.hint):0);if(drafts<6||deep&&(A.deep=(A.deep||0)+1)<5)await shot('draft'+drafts+(deep?'-deep':''));
    const c=fr.locator('.cards .card'),n=await c.count();if(n){await tapEl(c.nth((drafts*7+ +A.seed)%Math.min(n,3))).catch(()=>{});drafts++;}
    await pg.waitForTimeout(200);continue;
  }
  if(s.scr==='end'){res=s.st;if(!again)await shot('end');again++;if(A.once)break;if(Date.now()-t0>+A.seconds*900)break;if(down){await touch('touchEnd');down=false;}await tapEl(fr.locator('.btn.go'));await pg.waitForTimeout(400);continue;}
  if(s.st==='slot'){if(down){await touch('touchEnd');down=false;}if(!log.slot){await shot('slot');log.slot=1;}await pg.touchscreen.tap(W/2,H/2);await pg.waitForTimeout(300);continue;}
  if(A.scene==='duet'&&shots<8){const du=await ev(()=>{const f=G.fx.find(f=>/^du_/.test(f.kind)&&!/ready|flash/.test(f.kind)&&f.dur-f.t>(f.kind==='du_thread'?-1:0.5));return f?f.kind:'';});if(du&&!log[du+shots]&&!log[du]){log[du]=1;await shot('sing-'+du);}}
  // a plain human: run from the closest foe, otherwise wander; go to a fallen friend
  ang=s.near?Math.atan2(-s.near.y,-s.near.x)+(s.near.b?0:0.6):ang+0.12;
  if(A.scene==='road'){ // walk the road the way its bots do, and photograph each of its moments once
    const q=await ev(A_q=>{const R=G.road,p=G.players[0],s=p.dead?{x:0,y:0}:ROADBOTS.play(G,p,window.__m||(window.__m={}),{style:'verb'});
      const g=R.graves.reduce((m,g)=>Math.max(m,g.done?0:g.covN),0),f=R.flashes.map(f=>f.kind).join();
      if(PT.last&&A_q>=0&&PT.q<A_q){while(PT.q<A_q)PT_STEPS[PT.q++]();}
      const E=R.ember,cr=R.place==='crystal',C=R.push[0];window.__st=window.__st||{};if(R.boss&&R.boss.pyr&&G.boss&&!G.boss.dead){const a=G.boss.ai,m=ptBrand(),v=PT.view,cold=ptNear(G.fx.filter(f=>f.kind==='safe'),p.x,p.y),out=cold&&Math.abs(cold.x-v.x)>v.w/2;
        return {s,k:'pyr-'+(p.dead?'down':m&&m.p===p?'brand'+(out?'-cold-outside':'-cold-in-view'):m?'friend-brand':a.tide?'tide'+(a.tide.dir>0)+((a.tide.dir>0?a.tide.x<v.x-v.w/2:a.tide.x>v.x+v.w/2)?'-far':'-near'):a.cast==='meltdown'?'meltdown':f.includes('fall')?'pillar':R.whirl.length?'undertow':R.tells.some(t=>t.kind==='clap')?'bars':R.tells.length?'scald':R.stalk.length?'stalk':PT.roadTip?'tip'+PT.roadTip.slice(0,3):'phase'+G.boss.phase)};}
      if(R.place==='frost'||R.place==='vale'||R.place==='gates'||R.place==='climb')return {s,k:R.place+(PT.roadTip&&__st.tip!==PT.roadTip?'-tip-'+(__st.tip=PT.roadTip).toLowerCase().replace(/[^a-z]+/g,'-').slice(0,18):R.chill.some((c,i)=>i&&c.q>0&&!__st.sh)?(__st.sh=1,'-share'):R.locks.some(l=>l.gates.every(q=>q.up)&&Math.abs(l.x-G.players[0].x)<60)?'-both':G.fx.concat(R.flashes).some(f=>f.kind==='gate')?'-crush':R.tide&&R.tide.held?'-held':R.tide&&G.players[0].x-R.tide.x<60?'-close':R.stats.lake&&G.time-Math.max(...R.lakes.map(l=>l.ice))<0.5?'-lake':f.includes('soul')?'-spirit':R.stats.free&&f.includes('ringing')?'-freed':G.enemies.filter(e=>e.statue).length>6?'-statues':ptCirc.turn>2?'-ring':'')};if(E&&R.stats.lamp)__st.lamp=1;
      return {s,k:E?(f.includes('flare')?(R.lamps.some(l=>l.big&&l.done&&G.time-l.t<0.4)?'beacon':PT.did.pass&&!__st.pass?(__st.pass=1,'pass'):'lamp'):E.on>0?'friend-holds':PT.roadTip?'tip-lantern'+(PT.did.lamp?'2':E.on<0?'0':'1'):G.time>12?'dark':''):cr?(f.includes('ringing')?(R.hearts.some(h=>h.done)?'heart':'meet'):C.n>3?'cutting':PT.roadTip?'tip-crystal'+(PT.did.cut?'2':''):''):G.waveState==='boss'?(R.flood&&G.time-R.flood>5?'flood':G.waveT>6?'boss':''):f.includes('seal')?'sealed':f.includes('pier')?'island':g>=7?'circle':R.lava&&roadMolten(p.x,p.y)&&R.sink.length?'drown':R.lava&&roadMolten(p.x,p.y)?'lava':PT.roadTip?'tip-'+R.place:''};},A.quality!=null?+A.quality:-1);
    still=Math.hypot(q.s.x,q.s.y)<=0.1;if(!still)ang=Math.atan2(q.s.y,q.s.x);
    if(q.k&&!log['r'+q.k]){log['r'+q.k]=1;await shot('road-'+q.k);}
  }
  if(!down){await touch('touchStart',ox,oy);down=true;}
  const lean=A.scene==='road'&&still?0:40;await touch('touchMove',ox+Math.cos(ang)*lean,oy+Math.sin(ang)*lean);
  if(last&&s.P[0]&&!s.P[0].dead&&Math.hypot(s.P[0].x-last.x,s.P[0].y-last.y)>1)moved++;last=s.P[0];
  if(Date.now()-t0>nextShot&&shots<8){await shot('play'+shots++);nextShot=nextShot*1.7+1500;}
  await pg.waitForTimeout(A.scene==='road'?40:110);
}
if(down)await touch('touchEnd');
const f=await ev(()=>({wave:G.wave,ws:G.waveState,t:+G.time.toFixed(0),lv:G.level,kills:G.kills,deaths:G.deaths,gap:+PT.gapMs.toFixed(1),idle:+PT.idleMs.toFixed(1),upd:+PT.busyMs.toFixed(2),draw:+drawEma.toFixed(2),q:PT.q,DEN,duets:G.duetLog||0,road:G.road&&[G.road.place,G.road.stats.seal,G.road.stats.pier,G.road.stats.drown].join(' '),errs:PT.errors,P:G.players.map(p=>[p.school,p.school2,'k'+p.kills,'r'+p.revives,p.dead?'dead':Math.round(p.hp)+'/'+Math.round(p.maxhp),'rng'+Math.round(Math.hypot(p.x-G.players[0].x,p.y-G.players[0].y))].join(' '))}));
// and back to the start screen
let home=false,seen=false;
for(let i=0;i<24&&!home;i++){
  const w=await ev(()=>PT.screen);
  if(w==='draft')await tapEl(fr.locator('.cards .card').first()).catch(()=>{});
  else if(w===null)await tapEl(fr.locator('#ptMenu')).catch(()=>{});
  else{if(w==='pause'&&!seen){seen=true;await shot('pause');}await tapEl(fr.locator('.btn',{hasText:HOME})).catch(()=>{});}
  await pg.waitForTimeout(500);home=await ev(()=>PT.screen==='start'&&G.players.length===0);
}
console.log(JSON.stringify({tag,res,ends:again,same:!!A.same,cpu:+A.cpu,drafts,moved,home,...f,pageErrors:errs,outside:reqs}));
await br.close();srv.close();
