// Duets: spells that need two players (index.html, "DUETS" block).
//   node tools/test-duets.mjs            every pair in the table, stub kits for paths not ready
//   node tools/test-duets.mjs destro+frost   one pair
// Players only ever MOVE here: nothing calls a duet by name.
import {boot} from './headless.mjs';
import {DT,party,steer} from './duet-bots.mjs';
let fail=0;const say=(ok,m)=>{console.log((ok?'PASS ':'FAIL ')+m);if(!ok)fail=1;};
const only=process.argv.slice(2);
const T=boot(1),LIST=T.ev('DUET_LIST').map(d=>({key:d.key,of:[...d.of],name:d.name,es:d.es,does:d.does})),ORDER=[...T.ev('PATH_ORDER')];
const N=T.ev('DUET_NEAR'),PART=T.ev('DUET_PART');

// n players at given spots, standing in a quiet fight with some sturdy foes
function scene(kits,{seed=3,foes=16,hp=1e6}={}){
  const g=boot(seed),G=party(g,kits.map(k=>typeof k==='string'?{school:k,w:{}}:k));
  for(let i=0;i<5;i++)g.step(DT);
  G.enemies.length=0;const A={x:G.players[0].x,y:G.players[0].y};
  for(let i=0;i<foes;i++){const a=i*2.4,r=50+i*8,e=g.ev('spawnEnemy')('chaser',A.x+Math.cos(a)*r,A.y+Math.sin(a)*r);e.hp=e.maxhp=hp;e.sp=0;e.dmg=0;}
  G.players.forEach(p=>{p.duo={};p.duBreath=0;});G.duetLog={};G.fx.length=0;
  const s={g,G,A,put(i,x,y){const p=G.players[i];p.x=A.x+x;p.y=A.y+y;},
    // walk everyone to their spots for `sec`; f(t) may change them
    run(sec,f,render){for(let k=0;k<sec/DT;k++){const S=f(k*DT);
      G.players.forEach((p,i)=>{if(!p.dead){p.hp=p.maxhp;p.invuln=1;}steer(g.pads[i],p,A.x+S[i][0],A.y+S[i][1]);});
      for(const e of G.enemies)if(!e.boss&&Math.hypot(e.x-A.x,e.y-A.y)>190){e.x=A.x+60;e.y=A.y+40;} // the game moves idlers to the edge: fetch them back
      G.xp=0;G.freeLevels=0;G.state='play';G.waveState='fight';G.waveT=0;G.cleanT=0;G.wavePat=null;G.waveSpawned=G.waveQuota;
      g.step(DT);if(render&&k%7===0)g.render();}},
    log:()=>({...G.duetLog}),n:()=>Object.values(G.duetLog).reduce((a,b)=>a+b,0)};
  return s;
}
const MEET=[[-12,0],[12,0],[-160,120],[160,120]],SPLIT=[[-80,0],[80,0],[-160,120],[160,120]];

// ---- the table ----
const want=[];for(let i=0;i<9;i++)for(let j=i+1;j<9;j++)want.push(ORDER[i]+'+'+ORDER[j]);
if(!only.length){
  const have=LIST.filter(d=>d.of.length===2).map(d=>d.key);
  const ready=T.ev('SCHOOL_IDS'),need=want.filter(k=>k.split('+').every(i=>ready.indexOf(i)>=0));
  say(need.every(k=>have.indexOf(k)>=0),'every pair of ready paths has its duet ('+need.length+' pairs, '+have.length+' in the table)');
  say(have.every(k=>want.indexOf(k)>=0),'keys follow the path order');
  say(new Set(LIST.map(d=>d.name)).size===LIST.length,'every name is its own');
  const ES=T.ev('ES');say(T.ev('GRANDS').length===4&&T.ev('GRANDS').every(d=>ES[d.name]===d.es)&&LIST.every(d=>d.es&&ES[d.name]===d.es),'every name has its Spanish');
}
// ---- every pair, by movement alone, drawn all the way through ----
for(const d of LIST.filter(d=>d.of.length===2&&(!only.length||only.indexOf(d.key)>=0))){
  const s=scene(d.of),{G}=s;let err=null,hurt=0,worst=0;
  s.put(0,-80,0);s.put(1,80,0);
  try{
    const hp0=G.enemies.reduce((a,e)=>a+e.hp,0);
    s.run(9,t=>{worst=Math.max(worst,G.fx.length);return t<2.6?MEET:[[-90+t*3,-20+t*8],[90,20-t*8]];},true);
    hurt=hp0-G.enemies.reduce((a,e)=>a+e.hp,0);
  }catch(e){err=e;}
  say(!err&&s.log()[d.key]===1&&hurt>0&&worst<40,d.key+' '+d.name+' ('+d.does+'): fires once on meeting, deals '+Math.round(hurt)+', '+worst+' fx at most'+(err?' :: '+err.stack.split('\n').slice(0,3).join(' '):''));
}
if(!only.length){
  // ---- meet, release, part ----
  {const s=scene(['destro','frost']);s.put(0,-80,0);s.put(1,80,0);
    s.run(20,()=>MEET);say(s.n()===1,'a huddle sings once: '+s.n()+' in 20 s');
    s.run(2,()=>[[-45,0],[45,0],[0,0],[0,0]]);s.run(4,()=>MEET);say(s.n()===1,'stepping '+90+' apart is not parting');
    s.run(3,()=>SPLIT);s.run(4,()=>MEET);say(s.n()===2,'past '+PART+' apart and back: it sings again');
    s.run(1.2,()=>SPLIT);s.run(1.2,()=>MEET);say(s.n()===2,'too soon: the couple is still resting');}
  // ---- a thread can be broken ----
  {const s=scene(['destro','frost']);s.put(0,-80,0);s.put(1,80,0);s.run(1.2,()=>MEET);const th=s.G.fx.some(f=>f.kind==='du_thread');s.run(3,()=>SPLIT);
    say(th&&s.n()===0,'walking off before a second is up breaks the thread');}
  // ---- same path, one player, nobody to hit ----
  {const s=scene(['destro','destro']);s.put(0,-80,0);s.put(1,80,0);s.run(5,()=>MEET);say(s.n()===0&&!s.G.fx.some(f=>/^du_/.test(f.kind)),'two of the same path have no duet');}
  {const s=scene(['frost']);s.run(5,()=>MEET);say(s.n()===0&&!s.G.fx.some(f=>/^du_/.test(f.kind)),'alone, nothing changes');}
  {const s=scene(['destro','frost'],{foes:0});s.put(0,-80,0);s.put(1,80,0);s.run(5,()=>MEET);const held=s.n()===0&&s.G.fx.some(f=>f.kind==='du_thread');
    const e=s.g.ev('spawnEnemy')('chaser',s.A.x+90,s.A.y);e.hp=e.maxhp=1e6;s.run(0.3,()=>MEET);say(held&&s.n()===1,'with nobody to hit the note is held, and let go when a foe comes');}
  // ---- grand spells: a full party ----
  const RING=(n,r)=>[0,1,2,3].map(i=>[Math.cos(i*6.283/n)*r,Math.sin(i*6.283/n)*r]);
  for(const d of T.ev('GRANDS'))for(const n of [3,4]){
    const kit=[...d.of,...ORDER.filter(o=>d.of.indexOf(o)<0)].slice(0,n),s=scene(kit);let err=null,worst=0;
    const cfg=s.g.ev('DUET_CFG');cfg.only=d.key;RING(n,130).forEach((q,i)=>{if(i<n)s.put(i,q[0],q[1]);});const h0=s.G.enemies.reduce((a,e)=>a+e.hp,0);
    try{s.run(14.5,()=>RING(n,130));const none=s.n();s.run(3.5,()=>RING(n,20),true);const one=s.n();s.run(9,()=>{worst=Math.max(worst,s.G.fx.length);return RING(n,130);},true);s.run(4,()=>RING(n,20));
      const hurt=h0-s.G.enemies.reduce((a,e)=>a+e.hp,0);say(none===0&&one===1&&s.log()[d.key]===1&&hurt>0&&worst<40,d.key+' '+d.name+', '+n+' players: once on meeting, not again within its rest, deals '+Math.round(hurt)+', '+worst+' fx at most');}
    catch(e){say(false,d.key+' '+e.stack.split('\n').slice(0,3).join(' '));}
  }
  {const s=scene(['destro','destro','frost']);s.run(14,()=>RING(3,130));s.run(5,()=>RING(3,15));say(!Object.keys(s.log()).some(k=>/^grand/.test(k)),'two paths among three players: no grand spell');}
  {const s=scene(['destro','necro','frost']);s.run(14,()=>RING(3,130));s.g.ev('killPlayer')(s.G.players[2]);s.run(5,()=>RING(3,15));say(!Object.keys(s.log()).some(k=>/^grand/.test(k)),'nor with one of the three down');}
  {const s=scene(['destro','necro','frost']);s.run(14,()=>RING(3,130));s.run(2.6,()=>RING(3,15));say(Object.keys(s.log())[0]&&/^grand/.test(Object.keys(s.log())[0]),'three who arrive together: the grand spell goes before the duets ('+Object.keys(s.log()).join(' ')+')');}
  // ---- the fallen ----
  {const s=scene(['destro','frost','necro']);s.put(0,-80,0);s.put(1,80,0);s.g.ev('killPlayer')(s.G.players[1]);s.run(0.1,()=>MEET);
    s.G.players[1].x=s.A.x+40;s.run(2.5,()=>[[0,0],[40,0],[-160,120]]);say(s.n()===0,'a downed player does not sing');
    s.run(3,()=>[[0,0],[40,0],[-10,10]]);say(Object.keys(s.log())[0]==='destro+necro','the two still standing do');}
  // ---- parties ----
  for(const n of [3,4]){const s=scene(['destro','illusion','necro','frost'].slice(0,n));for(let i=0;i<n;i++)s.put(i,Math.cos(i*6.28/n)*90,Math.sin(i*6.28/n)*90);
    let most=0;s.run(30,t=>{most=Math.max(most,s.G.fx.filter(f=>f.kind==='du_thread').length);const inn=t%7<2.4;return [0,1,2,3].map(i=>{const r=inn?12:100,a=i*6.28/n;return [Math.cos(a)*r,Math.sin(a)*r];});},true);
    say(most===Math.floor(n/2)&&s.n()<=Math.floor(n/2)*6&&Object.keys(s.log()).length>=3,n+' players: one thread each at a time ('+most+'), '+s.n()+' duets in 30 s, '+Object.keys(s.log()).length+' different');}
  // ---- two paths each: rotate to the one not seen longest ----
  {const s=scene([{school:'destro',school2:'illusion',w:{}},{school:'necro',school2:'frost',w:{}}]);s.put(0,-80,0);s.put(1,80,0);
    const seen=[];for(let k=0;k<5;k++){const b=s.log();s.run(3.5,()=>MEET);s.run(5,()=>SPLIT);const a=s.log();seen.push(Object.keys(a).find(q=>a[q]!==(b[q]||0)));}
    say(new Set(seen.slice(0,4)).size===4&&seen[4]===seen[0],'two paths each: four duets, in turn ('+seen.join(', ')+')');}
  // ---- power, mirrors, price tags ----
  {const hit=(lv,mul,kit)=>{const s=scene(['destro','frost'],{foes:1});Object.assign(s.G.players[0].weapons,kit||{});s.G.level=lv;s.G.players.forEach(p=>{p.dmgMul=mul;});return s.g.ev('duetPow')(s.G.players[0],s.G.players[1]);};
    say(hit(20,1)>hit(10,1)*2&&Math.abs(hit(10,2)/hit(10,1)-2)<0.01&&hit(10,1)===hit(10,1,{meteor:{lv:6,t:9,ang:0}}),'damage follows level and dmgMul, not the number of spells');}
  {const s=scene([{school:'illusion',w:{},pas:{mirror:4}},'frost']);s.put(0,-80,0);s.put(1,80,0);s.run(4,()=>MEET);say(s.n()===1,'a mirror neither sings nor echoes');}
  {const s=scene(['necro','frost'],{foes:1});const e=s.G.enemies[0];Object.assign(e,{boss:true,r:16,gates:[],casts:0,phase:1,name:'X',barCol:'#ffffff',vulnMul:0,noTouch:1,ai:{mode:'active',t:0,castT:0},def:{id:'x',minCasts:0,tick(){},pick(){},resolve(){},onPhase(){}}});s.G.boss=e;
    s.put(0,-80,0);s.put(1,80,0);const run=()=>{const b=s.G.bossDmgAcc,h=e.hp;s.run(2.5,()=>MEET);s.run(6,()=>SPLIT);return [h-e.hp,s.G.bossDmgAcc-b];};
    let low=0,high=0;const flat=s.g.ev('DU_FLAT'),stp=s.g.step;s.g.step=dt=>{stp(dt);for(const f of s.G.fx)if(flat.has(f.kind))f.ground||f.t===f.dur?low++:high++;};
    const a=run();e.vulnMul=1;const b=run();s.g.step=stp;say(low>20&&high===0,'with a boss up every duet is painted under its tells ('+low+' frames)');say(a[0]===0,'an untouchable boss is untouched');say(b[0]>0&&b[1]===0&&!(e.iceT>0)&&!(e.stunT>0)&&!(e.slowT>0),'an open one is hurt ('+Math.round(b[0])+'), never frozen, stunned or slowed, and its successor is not priced on it');}
  // ---- a boss is up: every spell is laid down before every tell, on the layer that goes under him ----
  {const s=scene(['destro','frost'],{foes:1}),ev=s.g.ev,e=s.G.enemies[0];Object.assign(e,{boss:true,r:16,name:'X',barCol:'#ffffff',ai:{},def:{id:'x'}});
    const seen=[];ev('PATH_FX').zz={draw:g=>seen.push(g===ev('spctx')?'spell':'over')};ev('FOE_KINDS').add('zztell');ev('PATH_FX').zztell={draw:g=>seen.push(g===ev('ctx')?'tell':'hole')};
    s.G.fx=[{kind:'zztell',ground:1,x:e.x,y:e.y,r:20,t:1,dur:1},{kind:'zz',ground:1,own:s.G.players[0],x:e.x,y:e.y,t:1,dur:1},{kind:'zz',x:e.x,y:e.y,t:1,dur:1}];
    s.G.boss=e;ev('render')();const boss=seen.splice(0).join();s.G.boss=null;ev('render')();
    say(boss==='spell,spell,hole,tell'&&seen.join()==='over,tell,over','spells go under the tells at a boss, over them only against the horde ('+boss+' | '+seen.join()+')');}
}
process.exit(fail);
