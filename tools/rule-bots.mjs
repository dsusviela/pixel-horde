// Do the paths play differently? Three walkers, each keeping ONE path's rule,
// on each of those paths, against a crowd the size of a real wave.
//   node tools/rule-bots.mjs [--foes 14] [--seconds 90] [--seeds 1-3] [--level 8] [--lv 3] [--hp 90] [--paths a,b] [--spell id] [--file index.html]
//     stand  holds a spot and moves on only when nobody is left near it (Stone)
//     run    gathers way round the outside, then goes straight through (Storm)
//     herd   walks ahead of them until they bunch up behind, then turns (Destruction)
//     clumsy a beginner: wanders, steps back late, stops often
// The hero cannot die here; `hits` is how often it would have been hurt.
// A path passes when its own walker deals at least twice what either other does.
import {boot} from './headless.mjs';
const A=process.argv.slice(2),arg=(k,d)=>{const i=A.indexOf('--'+k);return i<0?d:A[i+1];};
const N=+arg('foes',14),SEC=+arg('seconds',90),LEVEL=+arg('level',8),LV=+arg('lv',3),HP=+arg('hp',90),FILE=arg('file','index.html'),ONE=arg('spell','');
const [s0,s1]=arg('seeds','1-3').split('-').map(Number),SEEDS=Array.from({length:(s1||s0)-s0+1},(_,i)=>s0+i);
const PATHS=arg('paths','stone,storm,destro').split(','),WALKS=['stand','run','herd','clumsy'],OWN={stone:'stand',storm:'run',destro:'herd'};
console.log=(o=>(...a)=>{if(!String(a[0]).startsWith('PIXEL'))o(...a);})(console.log);
const DT=1/60,hyp=Math.hypot;
function walker(kind,g,p,s,rnd){
  const E=g.G.enemies.filter(e=>!e.dead);let mx=0,my=0,n=0,cx=0,cy=0,near=null,nd=1e9;
  for(const e of E){const d=hyp(e.x-p.x,e.y-p.y);if(d<nd){nd=d;near=e;}if(d<170){n++;cx+=e.x;cy+=e.y;}}
  if(n){cx/=n;cy/=n;}else if(near){cx=near.x;cy=near.y;}
  const dx=cx-p.x,dy=cy-p.y,d=hyp(dx,dy)||1,t=s.t+=DT;
  if(kind==='stand'){ // moves on for a second when the ground is empty
    if(nd>150){s.idle=(s.idle||0)+DT;}else s.idle=0;
    if(s.idle>1.5||s.go>0){s.go=s.go>0?s.go-DT:0.8;mx=dx/d;my=dy/d;}
  }else if(kind==='run'){
    const full=p.school==='storm'?p.chg>=0.98||p.pv.surge>g.G.time:(s.c=(s.c||0)+DT)>2.2;
    if(s.dive){mx=s.dive[0];my=s.dive[1];if((s.dt-=DT)<=0){s.dive=null;s.c=0;}}
    else if(full&&near){const q=d>20?[dx/d,dy/d]:[(near.x-p.x)/nd,(near.y-p.y)/nd];s.dive=q;s.dt=(d+95)/100;mx=q[0];my=q[1];}
    else{ // round the outside, at a run
      const r=(95-d)/45,w=s.dir||(s.dir=rnd()<0.5?1:-1);mx=-dy/d*w-dx/d*r;my=dx/d*w-dy/d*r;
      for(const e of E){const q=hyp(p.x-e.x,p.y-e.y)||1;if(q<42){mx+=(p.x-e.x)/q*(42-q)/14;my+=(p.y-e.y)/q*(42-q)/14;}}
    }
  }else if(kind==='herd'){
    const ready=p.school==='destro'?!!p.pv.hot:(s.c=(s.c||0)+DT)>3.2;
    if(s.turn>0){s.turn-=DT;mx=dx/d;my=dy/d;if(s.turn<=0){s.c=0;s.out=0.3;}}
    else if(ready&&n>2&&nd<75){s.turn=0.3;mx=dx/d;my=dy/d;}
    else{ // ahead of them, bending, never so fast that they lose you
      const w=s.dir||(s.dir=rnd()<0.5?1:-1),k=nd>62?0.35:1;mx=(-dx/d+dy/d*0.55*w)*k;my=(-dy/d-dx/d*0.55*w)*k;
    }
  }else{ // clumsy: a heading held too long, a late step back, pauses
    if((s.h=(s.h||0)-DT)<=0){s.h=0.5+rnd()*1.1;const a=rnd()*6.283;s.v=rnd()<0.3?[0,0]:nd<60&&rnd()<0.6?[-(near.x-p.x)/nd+Math.cos(a)*0.5,-(near.y-p.y)/nd+Math.sin(a)*0.5]:[Math.cos(a),Math.sin(a)];}
    mx=s.v[0];my=s.v[1];
  }
  const l=hyp(mx,my);if(l>1){mx/=l;my/=l;}
  return [mx,my];
}
function play(path,kind,seed){
  const g=boot(seed,FILE),ev=g.ev,G=g.G;g.addPad();G.state='title';ev('joinPlayer')(0,0);ev('startRun')('classic');
  const p=G.players[0];let r=seed*7919+13;const rnd=()=>{r=(r*1103515245+12345)&0x7fffffff;return r/0x7fffffff;};
  Object.assign(G,{box:1,level:LEVEL,state:'play',waveState:'fight',wave:5,yard:null});G.enemies.length=0;
  ev('applyOffer')(p,{kind:'school',id:path});
  const basic=Object.keys(p.weapons)[0];p.weapons[basic].lv=LV;
  if(ONE){p.weapons={[ONE]:{lv:LV,t:0,ang:0}};}else for(const id of ev('SCHOOLS')[path].first)p.weapons[id]={lv:LV,t:0,ang:0};
  const HPX=p.maxhp,ty=['chaser','chaser','chaser','runner','chaser','tank'];
  const st={stand:0,near:0,nn:0,clump:0,kills:0,hits:0,worst:0},seen=new Set();let t=0,i=0,side=rnd()*6.283,run=0;
  const add=()=>{if(i%7===0)side=rnd()*6.283;const a=side+(rnd()-0.5)*1.6,d=150+rnd()*40,e=ev('spawnEnemy')(ty[i%6]in ev('ETYPES')?ty[i%6]:'chaser',p.x+Math.cos(a)*d,p.y+Math.sin(a)*d);i++;if(e){e.hp=e.maxhp=HP*(e.type==='tank'?2.5:e.type==='runner'?0.6:1);e.dmg=Math.max(4,e.dmg);e.xp=0;}};
  const s={t:0};
  while(t<SEC){
    let n=0;for(const e of G.enemies)if(!e.dead)n++;if(n<N)add();
    const [mx,my]=walker(kind,g,p,s,rnd);g.pads[0].axes[0]=mx;g.pads[0].axes[1]=my;
    p.hp=HPX;p.maxhp=HPX;G.xp=0;G.gems.length=G.pickups.length=G.crates.length=0;
    const live=G.enemies.filter(e=>!e.dead);
    g.step(DT);t+=DT;if(G.state!=='play')G.state='play';
    if(p.hp<HPX-0.01)st.hits++;
    if(hyp(mx,my)<0.1)st.stand+=DT;
    let nd=1e9;for(const e of G.enemies)if(!e.dead)nd=Math.min(nd,hyp(e.x-p.x,e.y-p.y));if(nd<400){st.near+=nd;st.nn++;}
    for(const e of live)if(e.dead&&!seen.has(e)){seen.add(e);st.kills++;for(const o of live)if(o!==e&&hyp(o.x-e.x,o.y-e.y)<34)st.clump++;}
    if(t>SEC)break;
  }
  const by=p.bySrc,sum=Object.values(by).reduce((a,b)=>a+b,0);
  return {dps:sum/SEC,stand:st.stand/SEC,near:st.near/Math.max(1,st.nn),clump:st.clump/Math.max(1,st.kills),kills:st.kills/SEC*60,hits:st.hits/SEC*60,by};
}
let fail=0;
for(const path of PATHS){
  const rows=WALKS.map(kind=>{const L=SEEDS.map(s=>play(path,kind,s)),m=k=>L.reduce((a,o)=>a+o[k],0)/L.length,by={};for(const o of L)for(const k in o.by)by[k]=(by[k]||0)+o.by[k]/L.length/SEC;
    return {kind,dps:m('dps'),stand:m('stand'),near:m('near'),clump:m('clump'),kills:m('kills'),hits:m('hits'),by};});
  const own=rows.find(r=>r.kind===OWN[path]),oth=rows.filter(r=>r!==own&&r.kind!=='clumsy'),best=Math.max(...oth.map(r=>r.dps)),ok=own?own.dps/best:0;if(!(ok>=2))fail=1;
  console.log('\n'+path.toUpperCase()+(own?'  own walk '+own.kind+': x'+ok.toFixed(2)+' the better of the others':''));
  for(const r of rows)console.log((r===own?'* ':'  ')+r.kind.padEnd(7)+String(Math.round(r.dps)).padStart(5)+' dmg/s '+r.kills.toFixed(0).padStart(4)+' kills/min  stands '+(100*r.stand).toFixed(0).padStart(3)+'%  nearest '+r.near.toFixed(0).padStart(3)+' px  '+r.clump.toFixed(1)+' neighbours at death  '+r.hits.toFixed(0).padStart(3)+' hits/min   '+Object.entries(r.by).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>k+' '+Math.round(v)).join(', '));
}
process.exit(fail);
