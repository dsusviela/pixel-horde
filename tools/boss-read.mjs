// Can you see the boss? Full builds, two paths each, in a real browser: at the moment a tell
// appears, how much of the boss, of the heroes and of the tell's ground still looks the way it
// would with no spells on screen.
//   node tools/boss-read.mjs [--bosses wave:slagmaw,wave:pyraxis,geminox,...] [--np 1,4] [--size 1360x800|390x844]
//        [--shots 10] [--sec 45] [--file other.html] [--sheet out.png [--crop 620x440] [--cols 3] [--every 1]] [--picks 26] [--teams a+b,c+d,..] [--each 1]
//   wave:<boss> is that boss at his place in the waves, a bare name is the rush's. horde:<n> is ordinary wave n:
//   there it looks every 3 s at the hero and at every foe within 90 units ("lost" = more than half of a body hidden).
//   --each: the teams one after the other instead of one per player (--teams frost,storm --each 1 --np 1: solo, one path). An upright --size shows the test page's phone window.
//   --sheet: one picture per tell (every other one), so two builds of the game give the same frames.
// A pixel counts as seen when it is within SEEN of the same frame without spells (0-255, worst channel).
import {createRequire} from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const o={};for(let a=process.argv.slice(2),i=0;i<a.length;i+=2)o[a[i].slice(2)]=a[i+1];
const [W,H]=(o.size||'1360x800').split('x').map(Number),phone=H>W,SEEN=48,CROP=o.crop&&!phone,[SW,SH]=CROP?o.crop.split('x').map(Number):[W,H]; // --crop 640x440: only the ground round the boss
const BOSSES=(o.bosses||'wave:hulk,wave:slagmaw,wave:pyraxis,geminox,worldeater,arcano,hive').split(','),NPS=(o.np||'1,4').split(',').map(Number);
const TEAMS=(o.teams||'destro+frost,illusion+dawn,necro+grove,storm+blood').split(',').map(s=>s.split('+'));
let html=fs.readFileSync(o.file||path.join(ROOT,'index.html'),'utf8');
if(phone){ // the same two changes tools/playtest/build.mjs makes for a phone
  const at=html.indexOf('\nfunction render(){'),A='screenC.width/screenC.height||1.7';
  html=html.slice(0,at).split(A).join('16/9')+html.slice(at).replace('Math.max(320,c.w)','c.w');
}
const srv=http.createServer((q,r)=>{if(q.url.startsWith('/g')){r.writeHead(200,{'content-type':'text/html'});r.end(html);}else{r.writeHead(404);r.end();}}).listen(0);
await new Promise(r=>srv.on('listening',r));
const br=await chromium.launch(),sheet=[],all={};
// ---- runs inside the page ----
const lab=()=>{(0,eval)(`
var SIMR=Math.random,cv=document.createElement('canvas'),cg=cv.getContext('2d',{willReadFrequently:true}),phone=innerHeight>innerWidth;
function setup(id,np,teams,picks){
  G.state='title';for(let i=0;i<np;i++)joinPlayer(i,0);
  const [kind,nm]=id.indexOf(':')<0?['rush',id]:id.split(':');startRun(kind==='rush'?'rush':'classic');
  G.players.forEach(p=>{p.school=p.school2=null;p.weapons={};p.pas={};});G.path2=false;
  for(let i=0;i<picks;i++){ // a sensible draft: both paths, then depth
    if(i===10)G.path2=teams.some(t=>t.length>1);G.freeLevels=0;G.state='play';startLevelup(true);
    for(const pk of G.levelupPicks){const T=teams[pk.p.idx%teams.length],sc=q=>q.kind==='school'?(T.indexOf(q.id)>=0?200:1):({evo:100,evob:100,up:80,pas:70,new:85})[q.kind]||10;
      while(!pk.done){pk.sel=pk.offers.reduce((b,q,j)=>sc(q)>sc(pk.offers[b])?j:b,0);takeOffer(pk,false);}}
    finishLevelup();}
  G.level=Math.round(picks*0.77);G.freeLevels=0;G.xp=0;G.enemies.length=0;HORDE=kind==='horde';
  if(HORDE){G.wave=+nm-1;nextWave();}
  else{const slot=bossRoster().findIndex(d=>d.id===nm);G.wave=kind==="wave"&&!slot?5:slot+1;if(kind==='wave')for(let w=1;w<60;w++)if(waveDef(w).boss===slot){G.wave=w;break;}
    G.bossKills=slot;setBiome(bossRoster()[slot].biome||'volcano');openArena();spawnClassicBoss(slot);G.waveState='boss';}
  G.cam.w=G.cam.tw;return JSON.stringify(G.players.map(p=>[p.school,p.school2,Object.keys(p.weapons).length]));
}
var FOE=f=>f.ground&&!f.own&&(f.boss||['tel','met','line','cone','sweep','mark','stack','ring','wander','edge','safe'].indexOf(f.kind)>=0),KNOWN=new WeakSet(),lastShot=0,wait=-1,T=0,BHP=0,HORDE=false;
function tick(){ // one step; true when a new tell has been up for a quarter of a second
  T+=1/60;G.state='play';G.xp=0;G.freeLevels=0;const b=G.boss;
  if(HORDE){const m=G.players[0];if(G.waveState==='clear')return false; // a plain walker: round and round, off the nearest foe
    G.players.forEach((p,i)=>{p.hp=p.maxhp;const q=nearestEnemy(p.x,p.y,60),a=T*0.45+i*1.6;let x=Math.cos(a),y=Math.sin(a);if(q){const d=Math.hypot(p.x-q.x,p.y-q.y)||1,k=1.1*(1-d/60);x+=(p.x-q.x)/d*k;y+=(p.y-q.y)/d*k;}__pads[i].axes[0]=x*0.9;__pads[i].axes[1]=y*0.9;});
    update(1/60);updateCamera(1/60);if(T-lastShot>3&&T>8&&G.enemies.some(e=>Math.hypot(e.x-m.x,e.y-m.y)<90)){lastShot=T;return true;}return false;}
  if(!b||b.dead)return false;
  if(!BHP){BHP=b.maxhp;b.hp=b.maxhp=BHP*400;}b.hp=Math.max(b.hp,b.maxhp*0.62);
  G.players.forEach((p,i)=>{p.hp=p.maxhp;const n=G.players.length,a=i*TAU/n+T*0.5,A=G.arena||b,r=75+45*Math.sin(T*0.9),ax=b.x+(A.x-b.x)*0.45,ay=b.y+(A.y-b.y)*0.45,tx=ax+Math.cos(a)*r*1.25,ty=ay+20+Math.sin(a)*r,dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy)||1,q=__pads[i];q.axes[0]=d>4?dx/d:0;q.axes[1]=d>4?dy/d:0;});
  update(1/60);updateCamera(1/60);
  let fresh=false;for(const f of G.fx)if(FOE(f)&&!KNOWN.has(f)){KNOWN.add(f);fresh=true;}
  if(wait>=0){if(--wait<0){lastShot=T;return G.boss&&!G.boss.dead;}}else if(fresh&&T-lastShot>2.2&&T>5)wait=14;
  return false;
}
function frame(){ // the picture, without disturbing the run: its random draws and state are given back
  const R=Math.random,s=G.shake,ps=G.particles,c=G.cam;G.particles=ps.slice();G.shake=0;Math.random=()=>0.99;
  if(phone&&frame.cam)G.cam=frame.cam;else if(phone){const w=215,h=w*innerHeight/innerWidth,m=G.players[0],b=G.boss||m,A=G.arena,cl=(v,a,z)=>a>z?(a+z)/2:Math.min(z,Math.max(a,v));let x=m.x+cl((b.x-m.x)*0.5,-w*0.32,w*0.32),y=m.y+cl((b.y-m.y)*0.45,-h*0.2,h*0.2);
    if(A){x=cl(x,A.x-A.w/2+w/2-24,A.x+A.w/2-w/2+24);y=cl(y-40,A.y-A.h/2+h/2-120,A.y+A.h/2-h/2+24);}G.cam=frame.cam={x,y,w,h};}
  try{render();}finally{Math.random=R;G.shake=s;G.particles=ps;G.cam=c;}
}
function grab(){frame();const c=screenC,k=c.width>900?2:1;cv.width=c.width/k;cv.height=c.height/k;cg.drawImage(c,0,0,cv.width,cv.height);return cg.getImageData(0,0,cv.width,cv.height).data;}
function without(what,fn){ // draw with some of the world left out
  const K={fx:G.fx,bullets:G.bullets,particles:G.particles,texts:G.texts,enemies:G.enemies,players:G.players},worn=[];
  if(what.spells){G.fx=G.fx.filter(f=>!mine(f));G.bullets=[];G.particles=[];G.texts=G.texts.filter(t=>t.big>2);
    G.players=G.players.map(p=>Object.assign(Object.create(Object.getPrototypeOf(p)),p,{weapons:{},pas:{},shield:0}));for(const k in PATHS)if(PATHS[k].draw){worn.push([PATHS[k],PATHS[k].draw]);PATHS[k].draw=null;}}
  if(what.tells)G.fx=G.fx.filter(f=>!FOE(f));if(what.foes)G.enemies=G.enemies.filter(e=>e.boss);if(what.boss)G.enemies=G.enemies.filter(e=>!e.boss);if(what.heroes)G.players=[];
  try{return fn();}finally{Object.assign(G,K);for(const w of worn)w[0].draw=w[1];}
}
var PLAIN=new Set(['boom','zap','scorch','rot','crack','lance','nerve','sbloom','sring','constel','mzone','soulvoid','phantom']);
var mine=f=>!!f.own||!f.boss&&(!!PATH_FX[f.kind]||PLAIN.has(f.kind));
function spots(){const v=G.cam;const w=phone?frame.cam.w:Math.max(320,v.w),s=cv.width/w,k=phone?frame.cam:v;return G.players.filter(p=>!p.dead).map(p=>[(p.x-k.x)*s+cv.width/2,(p.y-2-k.y)*s+cv.height/2,8*s,10*s]);}
function measure(seen){
  G.players.forEach(p=>{p.invuln=0;p.flash=0;});G.enemies.forEach(e=>{if(e.boss)e.flash=0;});G.pflash=0;frame.cam=null;
  const A=grab(),R=without({spells:1},grab),out={},P=spots(),W=cv.width,at=i=>{const x=(i>>2)%W,y=(i>>2)/W|0;return P.some(q=>Math.abs(x-q[0])<q[2]&&Math.abs(y-q[1])<q[3]);}; // heroes: the box of each body, not their panels on the HUD
  const d=(a,b,i)=>Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
  for(const k of HORDE?['heroes']:['boss','heroes','tells']){const w={spells:1};w[k]=1;const N=without(w,grab);let n=0,ok=0,off=0;
    for(let i=0;i<R.length;i+=4)if(d(R,N,i)>(k==='tells'?7:20)&&(k!=='heroes'||at(i))){n++;const q=d(A,R,i);off+=q;if(q<=seen)ok++;}
    out[k]=n>40?[ok/n,off/n]:null;}
  if(HORDE){const N=without({spells:1,foes:1},grab),v=phone?frame.cam:G.cam,w=phone?v.w:Math.max(320,v.w),s=W/w,h=G.players[0];let tot=0,okAll=0,off=0,near=0,lost=0,box=0; // each foe on its own
    for(const e of G.enemies){if(e.dead||e.boss||Math.hypot(e.x-h.x,e.y-h.y)>90)continue;const X=(e.x-v.x)*s+W/2,Y=(e.y-v.y)*s+cv.height/2,r=(e.r+3)*s;let n=0,ok=0;
      for(let y=Math.max(0,Y-r|0);y<Math.min(cv.height,Y+r);y++)for(let x=Math.max(0,X-r|0);x<Math.min(W,X+r);x++){const i=(y*W+x)*4;if(d(R,N,i)>20){n++;const q=d(A,R,i);off+=q;if(q<=seen)ok++;}}
      if(n>12){near++;if(e.flash>0)box++;tot+=n;okAll+=ok;if(ok<n*0.5)lost++;}}
    if(near){out.foes=[okAll/tot,off/tot];out.lost=[lost/near,near];out.boxed=[box/near,0];}}
  frame();return out;
}`);};
for(const id of BOSSES)for(const np of NPS)for(const TM of o.each?TEAMS.map(t=>[t]):[TEAMS]){
  const pg=await br.newPage({viewport:{width:W,height:H}});pg.on('pageerror',e=>console.log('ERR',id,e.message));
  await pg.addInitScript(n=>{window.requestAnimationFrame=()=>0;window.__pads=Array.from({length:n},(_,i)=>({index:i,id:'bot',connected:true,buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],mapping:'standard'}));
    navigator.getGamepads=()=>__pads;performance.now=Date.now=()=>1e6;window.AudioContext=window.webkitAudioContext=undefined;let s=11; // no clocks, no sound: a run repeats to the last draw
     window.__rn=0;Math.random=()=>{window.__rn++;s=s*16807%2147483647;return s/2147483647;};},np);
  await pg.goto('http://127.0.0.1:'+srv.address().port+'/g');await pg.waitForTimeout(400);await pg.evaluate(lab);
  const kit=await pg.evaluate(([id,np,t,p])=>(0,eval)('setup')(id,np,t,p),[id,np,TM,+(o.picks||26)]);if(o.v)console.log(kit);
  const S={boss:[],heroes:[],tells:[],foes:[],lost:[],boxed:[]};let t=0,got=0;
  while(t<+(o.sec||45)&&got<+(o.shots||10)){
    const [hit,steps]=await pg.evaluate(()=>(0,eval)('(()=>{let i=0;for(;i<300;i++)if(tick())return [true,i];return [false,i];})()'));t+=steps/60;if(!hit)continue;
    const m=await pg.evaluate(s=>(0,eval)('measure')(s),SEEN);got++;for(const k in S)if(m[k])S[k].push(m[k]);
    if(o.v)console.log('   ',got,JSON.stringify(m));if(o.sheet&&(o.every?got%o.every===0:got%2)){const q=CROP&&await pg.evaluate(()=>(0,eval)('(()=>{const c=G.cam,w=Math.max(320,c.w),s=innerWidth/w;return [((G.boss||G.players[0]).x-c.x+w/2)*s,((G.boss||G.players[0]).y-c.y)*s+innerHeight/2];})()'));
      sheet.push((await pg.screenshot({type:'jpeg',quality:88,clip:CROP?{x:Math.round(Math.max(0,Math.min(W-SW,q[0]-SW/2))),y:Math.round(Math.max(0,Math.min(H-SH,q[1]-SH/2))),width:SW,height:SH}:undefined})).toString('base64'));}
  }
  const st=await pg.evaluate(()=>(0,eval)('JSON.stringify([G.time.toFixed(2),Math.round(G.players[0].x*10),G.boss&&Math.round(G.boss.x*10),G.fx.reduce((a,f)=>a+(f.x||0)+(f.y||0),0).toFixed(2),__rn])'));await pg.close();
  const c=k=>{const v=S[k];if(!v.length)return '      --      ';const m=j=>v.reduce((a,b)=>a+b[j],0)/v.length,lo=Math.min(...v.map(x=>x[0]));for(const x of v)(all[k+np]=all[k+np]||[]).push(x[0]);if(k==='lost')return (m(0)*100).toFixed(0)+'% of '+m(1).toFixed(0)+' near foes';
    return ((m(0)*100).toFixed(0)+'%').padStart(5)+(' ('+(lo*100).toFixed(0)+')').padEnd(6)+('d'+m(1).toFixed(0)).padEnd(5);};
  console.log((id+' '+np+'p'+(o.each?' '+TM[0].join('+'):'')).padEnd(o.each?30:18),'heroes',c('heroes'),...(id.startsWith('horde')?['foes',c('foes'),'lost',c('lost'),'in a white hit box',S.boxed.length?(S.boxed.reduce((a,b)=>a+b[0],0)/S.boxed.length*100).toFixed(0)+'%':'--']:['boss',c('boss'),'tells',c('tells')]),'  looks '+got+(o.v?' end '+st:''));
}
for(const np of NPS)console.log((np+' players, all').padEnd(16),['boss','tells','heroes','foes'].filter(k=>all[k+np]).map(k=>{const v=all[k+np]||[0];return k+' '+(v.reduce((a,b)=>a+b,0)/v.length*100).toFixed(0)+'% seen, worst tenth '+([...v].sort((a,b)=>a-b)[Math.floor(v.length/10)]*100).toFixed(0)+'%';}).join('   '));
if(o.sheet){const cols=+(o.cols||(phone?5:3)),sw=SW,sh=SH;const p=await br.newPage({viewport:{width:(sw+4)*cols,height:Math.ceil(sheet.length/cols)*(sh+4)}});
  await p.setContent('<body style="margin:0;background:#444;display:grid;grid-template-columns:repeat('+cols+',1fr);gap:4px">'+sheet.map(s=>'<img style="width:'+sw+'px;display:block" src="data:image/jpeg;base64,'+s+'">').join(''));await p.screenshot({path:o.sheet});}
await br.close();srv.close();
