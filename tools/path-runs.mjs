// Whole runs, no player: which paths and pairs win, how fast, and who dies?
//
//   node tools/path-runs.mjs run    [options]      play a slice, append one JSON line per run
//   node tools/path-runs.mjs report [files...]     tables from any number of slices
//   node tools/path-runs.mjs jobs   [options]      only list what `run` would play
//
//   --pairs   matrix            every ready first path x every other as second (default)
//             each              every ready path once as first, seconds rotating
//             frost+storm,dawn+any   a list; `any` = every other ready path
//   --players 1,2               party sizes (default 1)
//   --team    same|mixed|list   who fills the other seats. mixed (default): seat 1 walks
//                               the pair, the others walk pairs drawn from the seed, the
//                               SAME ones for every pair tested on that seed. same: the
//                               whole party walks the pair. list: --pairs is cut into
//                               parties of n, in order (a hand-picked team)
//   --seeds   1,2 or 1-6        (default 1)
//   --mode    classic|rush      (default classic: 20 waves, bosses at 10, 15, 20)
//   --until   15                stop as a win once that wave's boss is dead (10 = Slagmaw,
//                               which ends the run BEFORE anyone takes a second path)
//   --boss    slagmaw           skip to one fight: classic Slagmaw as he is met (12 picks,
//                               level 12), a win when he falls. 20 s a run. No second path.
//             second            start as Slagmaw falls (dressed as above): the second path is
//                               taken, then waves 11-14 and Pyraxis. A win when he falls.
//                               A pair a+none keeps the first path alone: what is a second worth?
//   --pick    greedy|random|keen drafter, as in path-overlap.mjs (default greedy: it hardly touches
//                               a second path). keen takes the second path's cards until it has caught up
//   --guard   0.35              incoming damage x this (default 1). See below.
//   --bosshp  0.6               boss health x this (default 1). See below.
//   --slice   k/N               play every N-th job starting at k (1-based)
//   --budget  50                start no new job after this many seconds (default: all);
//                               what is left is printed and a rerun of the same slice
//                               with the same --out picks it up
//   --out     FILE              JSONL to append to (default tools/.path-runs.jsonl)
//
// A slice for every core, then one table:
//   for k in 1 2 3 4; do node tools/path-runs.mjs run --players 2 --slice $k/4 --out /tmp/r$k.jsonl & done; wait
//   node tools/path-runs.mjs report /tmp/r?.jsonl
//
// The bot is the `team` policy of the co-op probe (dodge what is about to land,
// raise the fallen, soak, break prisons, kill what feeds a boss) plus a farming
// layer for the horde: keep the crowd at arm's length, sweep the gems, stay in
// reach of friends. Stone, Storm and Destruction walk the crowd by their own rule
// (rule-walks.mjs); of the others it knows NOTHING: a path that rewards a clever
// place to stand is under-read here, a path that works from anywhere is not.
// It also takes hits a person would not and feeds Slagmaw more, hence --guard
// and --bosshp: pick the setting where about half the runs win, compare paths
// with each other at that one setting, and never read a win rate as what players
// will get. (All-or-nothing settings say nothing: solo at full boss health no
// path's bot gets past Slagmaw, so no second path is ever seen.)
//
// `damage per path` is measured, not guessed: every cast, bolt, ground effect,
// hook and timer carries the path it came from (see TAGS).
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {boot} from './headless.mjs';
import {walker,OWN} from './rule-walks.mjs';

console.log=(o=>(...a)=>{if(!String(a[0]).startsWith('PIXEL'))o(...a);})(console.log); // the game prints its own run record
const STALL=600; // a boss that has not died in ten minutes out-heals this party
const TAU=Math.PI*2,DT=1/30; // the game's own ceiling for one step is 0.033
const argv=process.argv.slice(2),CMD=argv[0]&&argv[0][0]!=='-'?argv.shift():'run';
const arg=(k,d)=>{const i=argv.indexOf('--'+k);return i<0?d:argv[i+1];};
const OUT=arg('out',fileURLToPath(new URL('./.path-runs.jsonl',import.meta.url)));
const list=s=>s.split(',').flatMap(v=>{const m=v.match(/^(\d+)-(\d+)$/);return m?Array.from({length:m[2]-m[1]+1},(_,i)=>+m[1]+i):[+v];});
const mean=v=>v.length?v.reduce((a,b)=>a+b,0)/v.length:0;

// ------------------------------------------------------------------ jobs --
function jobs(){
  const g=boot(1),ids=[...g.ev('SCHOOL_IDS')],S=g.ev('SCHOOLS');
  const P=arg('pairs','matrix'),team=arg('team','mixed'),n0=list(arg('players','1')),seeds=list(arg('seeds','1'));
  const check=id=>{if(!S[id]||!S[id].ready)throw new Error('path not ready: '+id+' (have '+ids+')');return id;};
  let pairs=[];
  if(P==='matrix')for(const a of ids)for(const b of ids){if(a!==b)pairs.push([a,b]);}
  else if(P==='each')ids.forEach((a,i)=>pairs.push([a,ids[(i+1+i%(ids.length-1))%ids.length]]));
  else for(const s of P.split(',')){const [a,b]=s.split('+');check(a);if(b==='none')pairs.push([a,b]);else if(!b||b==='any')for(const c of ids){if(c!==a)pairs.push([a,c]);}else pairs.push([a,check(b)]);}
  const out=[];
  for(const seed of seeds)for(const n of n0){
    if(team==='list'){for(let i=0;i<pairs.length;i+=n)out.push({n,seed,team:Array.from({length:n},(_,k)=>pairs[(i+k)%pairs.length])});continue;}
    // the friends: distinct first paths, drawn from the seed alone
    let r=seed*7919+n*104729;const rnd=k=>{r=(r*1103515245+12345)&0x7fffffff;return (r>>8)%k;};
    const deck=ids.slice();for(let i=deck.length-1;i>0;i--){const j=rnd(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
    const mates=deck.map((a,i)=>[a,deck[(i+3)%deck.length]===a?deck[(i+1)%deck.length]:deck[(i+3)%deck.length]]);
    for(const pr of pairs)out.push({n,seed,team:Array.from({length:n},(_,k)=>k===0||team==='same'?pr:mates[k-1])});
  }
  const base={mode:arg('mode','classic'),until:+arg('until','0'),pick:arg('pick','greedy'),guard:+arg('guard','1'),bosshp:+arg('bosshp','1'),only:arg('boss',''),kind:team};
  const [k,N]=arg('slice','1/1').split('/').map(Number);
  return out.map(j=>Object.assign(j,base)).filter((_,i)=>i%N===k-1);
}
const keyOf=j=>[j.mode,j.until,j.pick,j.guard,j.bosshp,...(j.only?[j.only]:[]),j.kind,j.n,j.seed,j.team.map(t=>t.join('+')).join('|')].join(' ');

// ------------------------------------------------------------------ TAGS --
// Wraps, inside the game's own scope, everything that can throw a hit, so that
// damageEnemy knows which path it is working for. CUR is that path; '' = none.
const TAGS=guard=>`globalThis.__T={cur:'',by:{},boss:{},fx:{},b:new WeakMap(),hits:{},downs:0};(()=>{
  const T=__T,run=(id,f)=>{const o=T.cur;T.cur=id;try{return f();}finally{T.cur=o;}};
  const cs=castSpell;castSpell=function(p,id,...a){
    const tag=id==='blaster'?'missile':WEAPONS[id].school,b0=G.bullets.length,seen=new Set(G.fx);
    return run(tag,()=>{const r=cs(p,id,...a);
      for(let i=b0;i<G.bullets.length;i++)T.b.set(G.bullets[i],tag);
      for(const f of G.fx)if(!seen.has(f)){f._tag=tag;if(!T.fx[f.kind])T.fx[f.kind]=tag;}
      return r;});};
  const af=after;after=function(s,f){const id=T.cur;af(s,id?()=>run(id,()=>{const b0=G.bullets.length;f();for(let i=b0;i<G.bullets.length;i++)T.b.set(G.bullets[i],id);}):f);};
  for(const id in PATHS){const P=PATHS[id];
    for(const k in P.fx||{}){T.fx[k]=id;const t=P.fx[k].tick;if(t)P.fx[k].tick=(...a)=>run(id,()=>t(...a));}
    for(const h in P.hooks||{}){const t=P.hooks[h];P.hooks[h]=(...a)=>run(id,()=>t(...a));}}
  // what a second path makes of every hit is the second path's work
  if(typeof secondHook==='function'){const sh=secondHook;secondHook=function(p,n,e){const b0=G.bullets.length;run(p.school2,()=>sh(p,n,e));for(let i=b0;i<G.bullets.length;i++)T.b.set(G.bullets[i],p.school2);};}
  // a bolt in flight hits by (owner, damage): remember what each path's bolts carry
  const own=(o,dmg)=>{ // not thrown by anything we wrapped: an old path's bolt or ground effect
    for(const b of G.bullets)if(b.owner===o&&b.dmg===dmg&&T.b.has(b))return T.b.get(b);
    const old=[o.school,o.school2].filter(s=>s&&!PATHS[s]);
    if(old.length===1)return old[0];
    if(old.length>1){for(const f of G.fx)if(f.own===o&&f._tag&&(f.dps||f.dmg))return f._tag;return old[0];}
    return o.school||'missile';};
  const de=damageEnemy;damageEnemy=function(e,dmg,o){
    if(e.dead)return;const h=e.hp;
    const tag=T.cur||(o&&o.pas?own(o,dmg):'other');
    run(tag,()=>de(e,dmg,o));
    const d=Math.max(0,Math.min(h,h-e.hp));if(!(d>0)||!o||o.idx===undefined)return;
    const k=o.idx+':'+tag;T.by[k]=(T.by[k]||0)+d;if(e.boss)T.boss[k]=(T.boss[k]||0)+d;};
  const hp=hurtPlayer,bh=bossHit,led=(p,k,f)=>{const h=p.hp+p.shield,w=p.dead;f();const d=h-p.hp-p.shield;if(d>0&&!w)T.hits[k]=(T.hits[k]||0)+d/p.maxhp;};
  hurtPlayer=function(p,d){led(p,'touch',()=>hp(p,d*${guard}));};
  bossHit=function(p,c){led(p,'boss',()=>bh(p,c*${guard}));};
  const kp=killPlayer;killPlayer=function(p){if(!p.dead)T.downs++;kp(p);};
})()`;

// -------------------------------------------------------------- the pilot --
function danger(f,x,y,pr,T){ // is (x,y) hit by f within the next T seconds?
  const dx=x-f.x,dy=y-f.y,d=Math.hypot(dx,dy);
  switch(f.kind){
    case'tel':case'met':case'slagwarn':case'vent':return d<f.r+6?1:0;
    case'pool':return d<f.r+3?0.6:0;
    case'line':{const c=Math.cos(-f.ang),s=Math.sin(-f.ang),lx=dx*c-dy*s,ly=dx*s+dy*c;return lx>-12&&lx<f.len+4&&Math.abs(ly)<f.w*0.5+6?1:0;}
    case'strip':return Math.abs((f.axis==='v'?x:y)-f.coord)<f.w*.5+6?1:0;
    case'cone':{if(d>f.len+6)return 0;let a=Math.atan2(dy,dx)-f.ang;a=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(a)<f.half+.08?1:0;}
    case'sweep':{if(d>f.len)return 0;for(const k of[0,.3,.6]){let a=Math.atan2(dy,dx)-(f.a+f.spd*k);a=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(a)<f.half+.1)return 1;}return 0;}
    case'wander':return d<f.r+pr+16?1:0;
    case'defile':return d<f.r+pr+8?1:0;
    case'edge':return d>f.r-14?1:0;
    case'ring':{ // when does the front get to this radius?
      if(f.pct<=0)return 0;const tr=f.spd*(f.dur-f.t),r=f.dir<0?f.rmax-tr:tr,eta=(f.dir<0?r-d:d-r)/f.spd;
      if(eta<-.15||eta>1.2||d>f.rmax)return 0;
      if(f.gaps>0){const sg=TAU/f.gaps;let a=Math.atan2(dy,dx)-f.gapA;a-=Math.round(a/sg)*sg;return Math.abs(a)<f.gapW*.5-.05?0:.9;}return 0;}
  }return 0;
}
const TELLS=new Set(['tel','met','slagwarn','vent','pool','line','strip','cone','sweep','wander','defile','edge','ring']);
const SPD=85,near2=(a,x,y)=>(a.x-x)*(a.x-x)+(a.y-y)*(a.y-y);
const closest=(L,x,y,ok,max=1e9)=>{let b=null,bd=max*max;for(const q of L){if(q.dead||(ok&&!ok(q)))continue;const d=near2(q,x,y);if(d<bd){bd=d;b=q;}}return b;};
function pilot(g,p,s,i){
  const G=g.G,al=G.players.filter(q=>!q.dead),me=al.indexOf(p),B=G.enemies.find(e=>e.boss&&!e.dead);
  if(Math.hypot(p.x-s.x,p.y-s.y)<.3){if(++s.stuck>4){s.dir=-s.dir;s.stuck=0;s.det=8;}}else s.stuck=0;s.x=p.x;s.y=p.y;
  let goal=null,ux=0,uy=0;
  // friends first: the fallen, the entombed
  let bd=1e9;for(const q of G.players)if(q.dead){const c=closest(al,q.x,q.y),e=near2(q,p.x,p.y);if(c===p&&e<bd){bd=e;goal=[q.x,q.y,12];}}
  for(const q of al)if(!goal&&q!==p&&q.prison&&!q.prison.dead)goal=[q.prison.x,q.prison.y,34];
  if(!goal&&B){
    const soak=G.fx.filter(f=>f.t>0&&(f.kind==='stack'||(f.kind==='mark'&&f.mode==='stack')||(f.kind==='safe'&&(B.castName==='DEADSTAR'||B.castName==='PRISMATIC SPLIT'))));
    if(soak.length){const f=soak[me%soak.length];goal=[f.p?f.p.x:f.x,f.p?f.p.y:f.y,20];}
    // whatever feeds or shields the boss dies first
    const add=G.enemies.filter(e=>!e.dead&&(e.type==='pylon'||e.type==='channeler'||e.type==='heartcore'));
    if(!goal&&add.length){add.sort((a,b)=>near2(a,p.x,p.y)-near2(b,p.x,p.y));const e=add[0];goal=[e.x,e.y,45];}
    const off=goal?[]:G.enemies.filter(e=>e.offering&&!e.dead);
    if(off.length){ // a feeding boss: meet what is nearest its mouth, on its way in
      off.sort((a,b)=>near2(a,B.x,B.y)-near2(b,B.x,B.y));const e=off[me%off.length],d=Math.sqrt(near2(e,B.x,B.y))||1;
      goal=[e.x+(B.x-e.x)/d*Math.min(24,d*.5),e.y+(B.y-e.y)/d*Math.min(24,d*.5),14];
    }
    if(!goal){const k=closest(G.pickups,p.x,p.y,q=>q.type==='spark');if(k&&closest(al,k.x,k.y)===p)goal=[k.x,k.y,4];}
    if(!goal&&B.castName==='BLISTERING COLD')goal=[B.x,B.y,60];
    if(!goal){const sf=closest(G.fx.filter(f=>f.kind==='safe'&&f.t>0),p.x,p.y);
      if(sf&&B.def.id!=='star'&&(B.def.id==='prism'||B.def.id==='tallyman'||(B.ai&&(B.ai.cast==='ring'||B.ai.ringSafeT>0))||(sf.heal&&p.hp<p.maxhp*.6)))goal=[sf.x,sf.y,sf.r*.5];}
  }
  if(!goal&&p.hp<p.maxhp*.55){const h=closest(G.pickups,p.x,p.y,q=>q.type==='heart',240);if(h)goal=[h.x,h.y,4];}
  if(!goal&&B){ // ring the boss at arm's length
    const dx=p.x-B.x,dy=p.y-B.y,d=Math.hypot(dx,dy)||1,calm=p.school==='stone'&&d<B.r+110,rad=((p.school==='storm'&&(p.chg>=.98||p.pv.surge>G.time)?B.r+20:95)-d)/40; // stone stands while nothing is coming; storm, charged, goes to touch
    if(!calm){    ux=-dy/d*s.dir+dx/d*rad;uy=dx/d*s.dir+dy/d*rad;}
  }else if(!goal){
    // the horde: gems if any are worth the walk, else circle its edge
    const rule=OWN[p.school],many=rule&&G.enemies.filter(e=>!e.dead&&e.vulnMul!==0&&near2(e,p.x,p.y)<200*200).length>2; // a path with a rule is walked by its rule while there is a crowd
    const k=many?null:closest(G.pickups,p.x,p.y,q=>q.type!=='heart'||p.hp<p.maxhp*.8,160);
    let gem=null,gs=0;
    if(many)[ux,uy]=walker(rule,g,p,s.rule||(s.rule={t:0}),s.rnd||(s.rnd=g.ev('Math').random),DT*3);
    if(!many&&!k&&G.gems.length){for(let j=(s.g=(s.g+1)%3);j<G.gems.length;j+=3){const q=G.gems[j];if(q.dead)continue;const d=Math.sqrt(near2(q,p.x,p.y));if(d>260)continue;
      const v=q.v/(30+d)*(closest(al,q.x,q.y)===p?1:.4);if(v>gs){gs=v;gem=q;}}}
    if(many);else if(k)goal=[k.x,k.y,3];else if(gem)goal=[gem.x,gem.y,3];
    else{
      const e=closest(G.enemies,p.x,p.y,q=>q.vulnMul!==0);
      if(e){const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1,rad=(70-d)/40;ux=-dy/d*s.dir+dx/d*rad;uy=dx/d*s.dir+dy/d*rad;}
      else{const a=G.time*.5+i*TAU/G.players.length;goal=[G.cam.x+Math.cos(a)*60,G.cam.y+Math.sin(a)*40,10];}
    }
    if(!goal&&al.length>1){const q=closest(al.filter(o=>o!==p),p.x,p.y);if(near2(q,p.x,p.y)>170*170){const d=Math.sqrt(near2(q,p.x,p.y));ux+=(q.x-p.x)/d*1.2;uy+=(q.y-p.y)/d*1.2;}}
  }
  if(goal){const gx=goal[0]-p.x,gy=goal[1]-p.y,gd=Math.hypot(gx,gy);if(gd>goal[2]){ux=gx/gd;uy=gy/gd;}else ux=uy=0;}
  const ul=Math.hypot(ux,uy);if(ul>1){ux/=ul;uy/=ul;}
  if(s.det>0){s.det--;const t=ux;ux=-uy*s.dir;uy=t*s.dir;} // something solid in the way: go round
  // of sixteen ways to walk (and standing), the one that wants the goal and does not hurt
  const F=G.fx.filter(f=>f.t>0&&TELLS.has(f.kind)&&(f.kind!=='pool'||!f.own)),E=G.enemies.filter(e=>!e.dead&&!e.noTouch&&!(e.iceT>0)&&near2(e,p.x,p.y)<(e.r+130)*(e.r+130)).map(e=>{
    const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1,v=e.boss||e.stunT>0?0:Math.min(60,(e.sp||0)*(e.slow||1))*.8; // where the chase will have it
    return {x:e.x,y:e.y,vx:dx/d*v,vy:dy/d*v,d,r:e.r,boss:e.boss,fuse:e.fuse>=0};});
  const Bl=G.ebullets.filter(b=>near2(b,p.x,p.y)<150*150),A=G.arena,sp=(p.speed||SPD)*(p.speedMul||1),C=G.cam;
  const through=p.pv.surge>G.time||p.school==='storm'&&p.chg>=.98; // charged, a crowd is a road
  let best=-1e9,mx=0,my=0;
  for(let c=0;c<17;c++){
    const an=c*TAU/16,vx=c<16?Math.cos(an):0,vy=c<16?Math.sin(an):0;let v=(vx*ux+vy*uy)*(goal?1.4:1)+.45*(vx*s.mx+vy*s.my); // commit: a bot that dithers with a foe on its heels dies there
    for(const T of[.12,.35,.7,1.2]){
      const x=p.x+vx*sp*T,y=p.y+vy*sp*T;
      if(T<1)for(const f of F)v-=3*danger(f,x,y,p.r,T);
      if(Math.abs(x-C.x)>C.w/2-26||Math.abs(y-C.y)>C.h/2-28)v-=.8; // the screen edge is where a crowd pins you
      const hz=g.haz(x,y);if(hz==='lava'||hz==='acid')v-=1.6;else if(hz==='mud')v-=.3;if(g.solid(x,y))v-=1.2;
      if(A&&(Math.abs(x-A.x)>A.w/2-14||Math.abs(y-A.y)>A.h/2-14))v-=1.5;
      for(const e of E){if(through&&!e.boss)continue;const t=Math.min(T,e.d/60),q=e.r+(e.boss?22:14)+(e.fuse?30:0),ed=Math.hypot(e.x+e.vx*t-x,e.y+e.vy*t-y);if(ed<q)v-=(e.boss?3:1.3)*(1-ed/q+.35);else if(ed<q+36)v-=.12*(1-(ed-q)/36);}
      for(const b of Bl){const ex=b.x+(b.vx||0)*T-x,ey=b.y+(b.vy||0)*T-y;if(ex*ex+ey*ey<15*15)v-=1.4;}
    }
    if(v>best){best=v;mx=vx;my=vy;}
  }
  s.mx=mx;s.my=my;
}

// ---------------------------------------------------------------- one run --
// dressed as a real run is when it meets him: the picks, the health, two charms
function arrive(g,job,draft){
  const G=g.G,n=12;
  for(let i=0;i<n;i++){G.state='play';g.ev('startLevelup')(true);if(G.levelupPicks)draft();}
  G.level=12;G.xp=0;G.freeLevels=0;G.state='play';
  for(const p of G.players){for(const c of ['damage','speed','maxhp'])g.ev('applyBuff')(p,c);p.hp=p.maxhp;}
  G.wave=9;g.ev('nextWave')();
  if(job.only!=='second')return;
  for(let i=0;i<2000&&!G.boss;i++){g.step(DT);if(G.state==='levelup')draft();}
  const lone=job.team.map(t=>t[1]==='none');if(lone.some(v=>v)&&!lone.every(v=>v))throw new Error('+none is for a whole party');
  for(const e of G.enemies)if(!e.boss)e.dead=true;
  G.ebullets.length=0;G.boss.hp=1;G.boss.phase=G.boss.def.phaseCount||1;G.boss.vulnMul=1;g.ev('damageEnemy')(G.boss,1e6,G.players[0]);
  if(!G.bossKills)throw new Error('Slagmaw would not fall');
  if(lone[0]){G.path2=false;}
}
const SCORE={evo:100,evob:100,up:80,pas:70,new:60,gdmg:30}; // greedy, as path-overlap: tidy up what you own first
function play(job){
  const g=boot(job.seed*1000+job.n),G0=g.G,n=job.n,rnd=g.ev('Math').random;
  for(let i=0;i<n;i++)g.addPad();
  G0.state='title';for(let i=0;i<n;i++)g.ev('joinPlayer')(i,0);
  g.ev(TAGS(job.guard));
  g.ev('startRun')(job.mode);
  const G=g.G,T=g.ev('__T'),take=g.ev('takeOffer'),fin=g.ev('finishLevelup'),t0=process.cpuUsage().user;
  g.haz=g.ev('hazardAt');g.solid=g.ev('solidAt');
  const st=G.players.map((_,i)=>({dir:i%2?1:-1,x:0,y:0,stuck:0,det:0,mx:0,my:0,g:0}));
  const picks=G.players.map(()=>[]),bosses=[];let fight=null,res='timeout',firstDown=null,wave1=null;
  const W=g.ev('WEAPONS'),Q=g.ev('PASSIVES'),of2=(p,id)=>((W[id]||Q[id]||{}).school)===p.school2;
  const cards=(p,s)=>Object.keys(p.weapons).reduce((n,k)=>n+(W[k]&&W[k].school===s?p.weapons[k].lv:0),0)+Object.keys(p.pas).reduce((n,k)=>n+(Q[k]&&Q[k].school===s?p.pas[k]:0),0);
  const fresh=(p,o)=>p.school2&&o.id&&of2(p,o.id)&&cards(p,p.school2)<cards(p,p.school);
  const draft=()=>{
    let q=0;
    while(G.levelupPicks&&G.levelupPicks.some(p=>!p.done)&&q++<10)for(const pk of G.levelupPicks)if(!pk.done){
      const pr=job.team[pk.p.idx],of=pk.offers;
      if(of[0].kind==='school'){
        const i=of.findIndex(o=>o.id===(pk.p.school?pr[1]:pr[0]));if(i<0)throw new Error('path not on the board: '+pr);pk.sel=i;
        if(pk.p.school&&!wave1)wave1=Object.assign({},T.by,{time:G.time});
      }else if(job.pick==='random')pk.sel=(rnd()*of.length)|0;
      else{let b=0,bs=-1;of.forEach((o,i)=>{const v=(o.kind==='up'&&o.id==='blaster'?40:SCORE[o.kind]||10)+(job.pick==='keen'&&fresh(pk.p,o)?50:0)+rnd();if(v>bs){bs=v;b=i;}});pk.sel=b;}
      const o=of[pk.sel];if(o.id&&o.kind!=='school')picks[pk.p.idx].push(o.id+(o.kind==='evo'?'*A':o.kind==='evob'?'*B':''));
      take(pk,false);
    }
    fin();
  };
  if(job.only)arrive(g,job,draft);
  const bk0=G.bossKills;if(job.only==='second')T.by={},T.boss={},T.hits={};let at2=null,min1=null,wt={};
  for(let k=0;G.time<(job.mode==='rush'?12000:4000);k++){
    if(G.state==='levelup'){
      draft();continue;
    }
    if(G.state==='gameover'){res='wipe';break;}
    if(G.state==='victory'){res='win';break;}
    if(G.state==='play'){
      if(k%3===0)G.players.forEach((p,i)=>{if(p.dead)return;pilot(g,p,st[i],i);});
      G.players.forEach((p,i)=>{g.pads[i].axes[0]=p.dead?0:st[i].mx;g.pads[i].axes[1]=p.dead?0:st[i].my;});
    }
    g.step(DT);
    // the first minute with the second path in hand: how much of the work is already its own?
    if(at2===null&&(G.players[0].school2||job.team[0][1]==='none')&&G.waveState!=='clear'&&G.waveState!=='descent'){at2=G.time;min1=Object.assign({},T.by);}
    if(at2&&min1&&!min1._&&G.time>at2+60){for(const k in T.by)min1[k]=T.by[k]-(min1[k]||0);min1._=1;}
    wt[G.wave]=(wt[G.wave]||0)+DT;
    if(T.downs&&firstDown===null)firstDown=Math.round(G.time);
    const live=G.enemies.filter(e=>e.boss&&!e.dead);
    if(fight&&G.time-fight.t0>STALL){res='stall';break;}
    if(job.bosshp!==1)for(const e of live)if(!e._bh){e._bh=1;e.hp*=job.bosshp;e.maxhp*=job.bosshp;}
    if(!fight&&live.length)fight={id:live[0].def?live[0].def.id:'boss',w:G.wave,t0:G.time,d0:T.downs,lv:G.level,hp:Math.round(live[0].maxhp),wd:Math.round(G.waveDPS)};
    else if(fight&&!live.length&&G.bossKills-bk0>bosses.length){
      bosses.push({id:fight.id,w:fight.w,lv:fight.lv,hp:fight.hp,wd:fight.wd,t:+(G.time-fight.t0).toFixed(1),downs:T.downs-fight.d0});fight=null;
      if(job.only){res='win';break;}
      if(job.until&&G.wave>=job.until){res='win';break;}
    }
  }
  const last=fight&&{id:fight.id,hp:fight.hp,wd:fight.wd,t:+(G.time-fight.t0).toFixed(0),left:+(G.enemies.filter(e=>e.boss&&!e.dead).reduce((s,e)=>s+e.hp/e.maxhp,0)).toFixed(2)};
  const round=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Math.round(v)]));
  return Object.assign({key:keyOf(job)},job,{res,wave:G.wave,level:G.level,time:Math.round(G.time),bosses,last,downs:T.downs,firstDown,kills:G.kills,
    by:round(T.by),boss:round(T.boss),early:wave1?round(wave1):Object.assign(round(T.by),{time:Math.round(G.time)}),hits:Object.fromEntries(Object.entries(T.hits).map(([k,v])=>[k,+v.toFixed(1)])),
    ...(job.only==='second'?{min1:min1&&min1._?round(min1):null,waves:round(wt)}:{}),
    picks,cpu:+((process.cpuUsage().user-t0)/1e6).toFixed(1)});
}

// ----------------------------------------------------------------- report --
function report(files){
  const seen=new Map();let bad=0;
  for(const f of files)for(const l of fs.readFileSync(f,'utf8').split('\n')){if(!l)continue;const r=JSON.parse(l);if(r.err){bad++;console.log('ERROR',r.key,r.err);continue;}seen.set(r.key,r);}
  const R=[...seen.values()];if(!R.length){console.log('no runs');return;}
  const pct=v=>(100*v).toFixed(0)+'%',P=(s,n)=>String(s).padStart(n),K=v=>v>=1e6?(v/1e6).toFixed(1)+'M':v>=1000?(v/1000).toFixed(0)+'k':v.toFixed(0);
  for(const [cfg,rs] of Object.entries(R.reduce((m,r)=>{const c=(r.only?r.only+' only':r.mode)+(r.until?' until '+r.until:'')+', '+r.n+'p '+r.kind+', '+r.pick+', guard '+r.guard+(r.bosshp!==1?', boss hp '+r.bosshp:'');(m[c]=m[c]||[]).push(r);return m;},{}))){
    console.log('\n== '+cfg+': '+rs.length+' runs, '+pct(mean(rs.map(r=>+(r.res==='win'))))+' won ==');
    const bossIds=[...new Set(rs.flatMap(r=>r.bosses.map(b=>b.id)))].slice(0,8);
    // in `mixed` only seat 1 was chosen; every other table counts whoever walked the path
    const seats=r=>r.kind==='mixed'?[0]:r.team.map((_,i)=>i);
    const row=(name,sel)=>{
      const S=sel;if(!S.length)return;
      const dps=S.map(({r,i})=>Object.entries(r.by).filter(([k])=>k.startsWith(i+':')).reduce((s,e)=>s+e[1],0)/r.time);
      const share=S.map(({r,i})=>{const t=Object.values(r.by).reduce((a,b)=>a+b,0)||1;return r.n*Object.entries(r.by).filter(([k])=>k.startsWith(i+':')).reduce((s,e)=>s+e[1],0)/t;});
      console.log(name.padEnd(20),P(S.length,4),P(pct(mean(S.map(({r})=>+(r.res==='win')))),5),P(mean(S.map(({r})=>r.wave)).toFixed(1),6),P(mean(S.map(({r})=>r.downs/r.n)).toFixed(1),7),P(K(mean(dps)),8),P(mean(share).toFixed(2),6),
        ...bossIds.map(id=>{const t=S.flatMap(({r})=>r.bosses.filter(b=>b.id===id).map(b=>b.t));return P(t.length?mean(t).toFixed(0)+'s/'+t.length:'-',10);}));
    };
    console.log(''.padEnd(20),'runs   won   wave downs/p  dmg/sec  share',...bossIds.map(b=>P(b.slice(0,9),10)),'  (kill time / kills)');
    const who=(f)=>rs.flatMap(r=>seats(r).filter(i=>f(r.team[i])).map(i=>({r,i})));
    const ids=[...new Set(rs.flatMap(r=>seats(r).flatMap(i=>r.team[i])))];
    for(const id of ids)row(id+' first',who(t=>t[0]===id));
    for(const id of ids)row(id+' second',who(t=>t[1]===id));
    const pairs=[...new Set(rs.flatMap(r=>seats(r).map(i=>r.team[i].join('+'))))];
    if(pairs.length>1){console.log('-- pairs');for(const p of pairs.sort())row(p,who(t=>t.join('+')===p));}
    // what each path itself dealt, whoever carried it
    console.log('-- damage by path      all runs/s    on bosses   before the 2nd path/s   (missile and relics apart)');
    const every=[...new Set(rs.flatMap(r=>r.team.flat()))];
    for(const id of [...every,'missile']){
      const c=rs.flatMap(r=>r.team.map((t,i)=>({r,i,t}))).filter(q=>id==='missile'||q.t.includes(id)),f=c.filter(q=>id==='missile'||q.t[0]===id);
      console.log('  '+id.padEnd(18),P(K(mean(c.map(({r,i})=>(r.by[i+':'+id]||0)/r.time))),10),P(K(mean(c.map(({r,i})=>r.boss[i+':'+id]||0))),12),P(f.length?K(mean(f.map(({r,i})=>(r.early[i+':'+id]||0)/Math.max(1,r.early.time)))):'-',14));
    }
    console.log('-- picks per player who walks the path (cards by times taken, *A / *B = the two evolutions)');
    const W=globalThis.__own||(globalThis.__own=(()=>{const g=boot(1),W=g.ev('WEAPONS'),Q=g.ev('PASSIVES'),o={};for(const k in W)o[k]=W[k].school;for(const k in Q)o[k]=Q[k].school;return o;})());
    for(const id of every){
      const c=rs.flatMap(r=>r.team.map((t,i)=>({r,i,t}))).filter(q=>q.t.includes(id)),m={};
      for(const {r,i} of c)for(const x of r.picks[i])if(W[x.replace(/\*.$/,'')]===id)m[x]=(m[x]||0)+1/c.length;
      console.log('  '+id.padEnd(10),Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v.toFixed(1)).join('  '));
    }
  }
  if(bad)console.log('\n'+bad+' runs threw');
}

// -------------------------------------------------------------------- cli --
if(CMD==='report')report(argv.filter(a=>a[0]!=='-').length?argv.filter(a=>a[0]!=='-'):[OUT]);
else{
  const J=jobs();
  if(CMD==='jobs'){J.forEach(j=>console.log(keyOf(j)));console.log(J.length+' runs');process.exit(0);}
  const have=new Set(fs.existsSync(OUT)?fs.readFileSync(OUT,'utf8').split('\n').filter(Boolean).map(l=>{const r=JSON.parse(l);return r.err?'':r.key;}):[]);
  const t0=Date.now(),B=+arg('budget','1e9');let done=0,left=0,threw=0;
  for(const j of J){
    if(have.has(keyOf(j)))continue;
    if((Date.now()-t0)/1000>B){left++;continue;}
    let r;try{r=play(j);}catch(e){r=Object.assign({key:keyOf(j)},j,{err:String(e.stack).slice(0,300)});threw++;}
    fs.appendFileSync(OUT,JSON.stringify(r)+'\n');done++;
    console.log(r.err?'ERROR '+r.key+' '+r.err:r.key+' -> '+r.res+' wave '+r.wave+' lv '+r.level+' t '+r.time+'s downs '+r.downs+' bosses '+r.bosses.map(b=>b.id+' '+b.t+'s').join(', ')+(r.last?' stopped by '+r.last.id+' at '+Math.round(100*r.last.left)+'%':'')+' ['+r.cpu+'s cpu]');
  }
  console.log(done+' played, '+left+' left in this slice, '+((Date.now()-t0)/1000).toFixed(0)+'s, '+OUT+(threw?', '+threw+' THREW':''));
  if(threw)process.exitCode=1;
}
