// Shared fixture and bots for the duet benches and tests (not a script).
import {boot} from './headless.mjs';
export const DT=1/60;
export const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
export const median=v=>[...v].sort((a,b)=>a-b)[v.length>>1];

// a kit a sensible player drafts in `picks` cards (same rule as bench-schools drafts)
const cache=new Map();
export function draftBuild(school,picks,seed,school2){
  const key=[school,picks,seed,school2].join();if(cache.has(key))return cache.get(key);
  const g=boot(seed);g.addPad();const G=g.G;
  G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  const p=G.players[0],score={evo:100,evob:100,up:80,pas:70,new:60};
  if(g.ev('SCHOOL_IDS').indexOf(school)<0){g.ev('SCHOOLS')[school].ready=1;g.ev('refreshPaths')();}
  for(let i=0;i<picks;i++){
    G.freeLevels=0;G.state='play';
    g.ev('startLevelup')(true);
    const pk=G.levelupPicks[0];
    while(!pk.done){
      const sc=o=>o.kind==='school'?(o.id===school?1:0):o.kind==='up'&&o.id==='blaster'?40:score[o.kind]||10;
      pk.sel=pk.offers.reduce((b,o,j)=>sc(o)>sc(pk.offers[b])?j:b,0);
      g.ev('takeOffer')(pk,false);
    }
    g.ev('finishLevelup')();
  }
  const w={};for(const id in p.weapons){const q=p.weapons[id];w[id]={lv:q.lv,evo:q.evo||false};}
  const k={school,school2:school2||null,w,pas:{...p.pas},dmgMul:p.dmgMul};
  cache.set(key,k);return k;
}
export const teamOf=(ids,picks,seed)=>ids.map((id,i)=>draftBuild(id,picks,seed+i*13));

// a party standing in a run, wearing the given kits
export function party(g,kits,mode='classic',level=13){
  for(let i=0;i<kits.length;i++)g.addPad();
  const G=g.G;G.state='title';for(let i=0;i<kits.length;i++)g.ev('joinPlayer')(i,0);
  g.ev('startRun')(mode);
  if(kits.some(k=>k.school&&!g.ev('SCHOOLS')[k.school]))stubPaths(g);
  kits.forEach((k,i)=>dress(G.players[i],k));
  G.level=level;G.freeLevels=0;
  return G;
}
// a path nobody has written yet still has a colour and a name, so its duets can be tried
export function stubPaths(g){const S=g.ev('SCHOOLS'),P=g.ev('DUET_PAL');for(const id in P)if(!S[id])S[id]={...S.destro,name:id,short:id,col:P[id][1],actives:[],first:[]};}
export function dress(p,k){
  p.weapons={};p.pas={...(k.pas||{})};p.school=k.school||null;p.school2=k.school2||null;p.dmgMul=k.dmgMul||1;
  for(const id in k.w)p.weapons[id]={lv:k.w[id].lv,t:0,ang:0,evo:k.w[id].evo};
}

// Where player i of n wants to stand at time t, relative to the party's anchor.
//   ignore  everybody keeps to their own corner, about 150 apart
//   huddle  everybody within a few steps, for ever
//   dance   corners, but a couple whose sparks are lit runs in, meets, and runs
//           out again: what the screen tells two people to do
// the corners turn slowly: nobody stands still in this game
let turn=0;
export const corner=(i,n,R=n>3?100:80)=>n===1?[0,0]:[Math.cos(i*Math.PI*2/n+0.4+turn)*R,Math.sin(i*Math.PI*2/n+0.4+turn)*R];
export const setTurn=t=>{turn=t*0.45;};
export function makeDance(n){
  let live=[];
  return (P,G)=>{ // -> spot per player, or null = stay in your corner
    const at=Array(n).fill(null),gr=G&&G.grand;
    if(gr&&gr.split&&gr.rest<=0.5&&gr.th&&gr.th.t>0)return at.map((_,i)=>corner(i,n,16)); // the star is up: all in
    live=live.filter(([i,j])=>{const s=P[i].duo&&P[i].duo[j];return !P[i].dead&&!P[j].dead&&s&&s.split&&s.rest<=0.5;});
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      if(P[i].dead||P[j].dead||live.some(c=>c.indexOf(i)>=0||c.indexOf(j)>=0))continue;
      const s=P[i].duo&&P[i].duo[j];if(s&&s.next&&s.split&&s.rest<=0.5&&(P[i].duBreath||0)<=0.5&&(P[j].duBreath||0)<=0.5)live.push([i,j]);
    }
    for(const [i,j] of live){const a=corner(i,n),b=corner(j,n),x=(a[0]+b[0])*0.35,y=(a[1]+b[1])*0.35;at[i]=[x-9,y];at[j]=[x+9,y];}
    return at;
  };
}
export function spot(habit,i,n,R=n>3?100:80){ // a huddle keeps the same distance from the foe as everyone else does, only together
  if(habit!=='huddle')return corner(i,n,R);const c=corner(0,n,R),d=corner(i,n,14);return [c[0]+d[0],c[1]+d[1]];}
export function steer(pad,p,tx,ty){
  const dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy);
  if(d<3){pad.axes[0]=pad.axes[1]=0;return;}
  pad.axes[0]=dx/d;pad.axes[1]=dy/d;
}

// The horde fixture: `alive` ordinary mobs of `wave`, with that wave's hit points and
// their own legs; whoever dies is replaced at the edge at once. Overkill counts for
// nothing here, so it is the honest crowd figure: hit points removed a second.
export function benchHorde(kits,{habit='dance',duets=true,seconds=30,seed=7,level=13,wave=11,alive=70,only=null,file,stat}={}){
  const g=boot(seed,file),G=party(g,kits,'classic',level),n=kits.length;
  const cfg=g.ev('typeof DUET_CFG==="undefined"?null:DUET_CFG');if(cfg){cfg.on=true;cfg.only=only;cfg.mute=!duets;}
  G.bossKills=1;for(let i=0;i<6;i++)g.step(DT);
  const ax=G.players[0].x,ay=G.players[0].y,spawn=g.ev('spawnEnemy'),MIX=['chaser','swarm','chaser','spitter','swarm','chaser','tank','chaser'];
  G.wave=wave;G.enemies.length=0;const last=new Map();let made=0,dealt=0,t=0,kills=0,hurt=0;
  const add=()=>{const a=made*2.39996,r=190+(made*37)%60,e=spawn(MIX[made++%8],ax+Math.cos(a)*r,ay+Math.sin(a)*r);last.set(e,e.hp);};
  for(let i=0;i<alive;i++)add();
  const dance=makeDance(n);
  for(let f=0;f<seconds/DT;f++){
    t+=DT;setTurn(t);
    const meet=habit==='dance'?dance(G.players,G):[];
    G.players.forEach((p,i)=>{if(p.hp<p.maxhp)hurt+=p.maxhp-p.hp;p.hp=p.maxhp;const s=meet[i]||spot(habit,i,n);steer(g.pads[i],p,ax+s[0],ay+s[1]);});
    G.xp=0;G.waveT=0;G.waveState='fight';G.freeLevels=0;G.state='play';G.wave=wave;G.wavePat=null;G.waveSpawned=G.waveQuota;
    G.gems.length=0;G.pickups.length=0;G.crates.length=0;
    g.step(DT);
    for(const [e,h] of last){if(e.dead||e.hp<=0){dealt+=h;last.delete(e);kills++;}else{dealt+=Math.max(0,h-e.hp);last.set(e,e.hp);}}
    G.enemies=G.enemies.filter(e=>last.has(e));
    while(last.size<alive)add();
  }
  return {dps:dealt/seconds,kills:kills/seconds,hurt:hurt/seconds/n,fired:Object.values(G.duetLog||{}).reduce((a,b)=>a+b,0),cast:G.duetLog||{}};
}

// The fixture: `bodies` immortal foes spread round the anchor (or one, wearing a
// boss's rights: no freezing, no shoving) and a party that moves by `habit`.
export function benchTeam(kits,{habit='dance',duets=true,single=false,seconds=30,seed=7,level=13,bodies=24,only=null,file}={}){
  const g=boot(seed,file),G=party(g,kits,'classic',level),n=kits.length;
  const cfg=g.ev('typeof DUET_CFG==="undefined"?null:DUET_CFG');
  if(cfg){cfg.on=true;cfg.only=only;cfg.mute=!duets;} // muted, the bots still dance: same steps, no duets
  G.bossKills=1;
  for(let i=0;i<6;i++)g.step(DT);
  const ax=G.players[0].x,ay=G.players[0].y,spawn=g.ev('spawnEnemy'),HP=4e7,foes=[],last=[],N=single?1:bodies;
  const at=i=>{if(single)return [ax,ay];const a=i*2.39996,r=26+128*Math.sqrt((i+0.5)/N);return [ax+Math.cos(a)*r,ay+Math.sin(a)*r];};
  const place=i=>{const q=at(i),e=spawn('chaser',q[0],q[1]);e.hp=e.maxhp=HP;e.sp=0;e.dmg=0;
    if(single){e.boss=true;e.r=16;e.gates=[];e.casts=0;e.phase=1;e.name='DUMMY';e.barCol='#ffffff';e.vulnMul=1;e.noTouch=1;e.ai={mode:'active',t:0,castT:0};e.def={id:'dummy',minCasts:0,tick(){},pick(){},resolve(){},onPhase(){}};G.boss=e;}
    foes[i]=e;last[i]=HP;};
  G.enemies.length=0;for(let i=0;i<N;i++)place(i);
  const dance=makeDance(n);let dealt=0,t=0,fired=0;const cast={};
  for(let f=0;f<seconds/DT;f++){
    t+=DT;setTurn(t);
    const meet=habit==='dance'?dance(G.players,G):[];
    G.players.forEach((p,i)=>{p.hp=p.maxhp*0.8;p.invuln=1;const s=meet[i]||spot(habit,i,n);steer(g.pads[i],p,ax+s[0],ay+s[1]);});
    G.xp=0;G.waveT=0;G.waveState='fight';G.freeLevels=0;G.state='play';
    for(let i=0;i<N;i++){const e=foes[i],q=at(i);e.x=q[0];e.y=q[1];}
    G.enemies=G.enemies.filter(e=>foes.indexOf(e)>=0);G.ebullets.length=0;
    g.step(DT);
    for(let i=0;i<N;i++){const e=foes[i];if(e.dead||e.hp<=0){dealt+=Math.min(last[i],300);place(i);continue;}dealt+=last[i]-e.hp;last[i]=e.hp;}
  }
  if(cfg&&G.duetLog)for(const k in G.duetLog){cast[k]=G.duetLog[k];fired+=G.duetLog[k];}
  return {dps:dealt/seconds,fired,cast};
}
