// What is a level worth? Every spell beside a level 1 first weapon, its path's rule kept, against 14 foes (or --foes n)
// that come after you and cannot die: damage a second, as the player reads it, at levels 1, 3,
// 5, 6 and evolved (two forms), and the evolution as a multiple of level 1.
//   node tools/spell-growth.mjs [--paths destro,stone,storm] [--foes 14] [--seconds 30] [--seeds 1-2]
import {boot} from './headless.mjs';
import {walker,OWN} from './rule-walks.mjs';
const A=process.argv.slice(2),arg=(k,d)=>{const i=A.indexOf('--'+k);return i<0?d:A[i+1];};
const SEC=+arg('seconds',30),N=+arg('foes',14),[a0,a1=a0]=arg('seeds','1-2').split('-').map(Number);
console.log=(o=>(...a)=>{if(!String(a[0]).startsWith('PIXEL'))o(...a);})(console.log);
const W0=boot(1),all=JSON.parse(W0.ev('JSON.stringify(Object.fromEntries(SCHOOL_IDS.map(s=>[s,[SCHOOLS[s].basic].concat(SCHOOLS[s].actives).filter(Boolean)])))')),UNIT=W0.ev("typeof UNIT==='undefined'?1:UNIT");
function play(path,id,lv,evo,seed){
  const g=boot(seed),ev=g.ev,G=g.G;g.addPad();G.state='title';ev('joinPlayer')(0,0);ev('startRun')('classic');
  const p=G.players[0];let r=seed*7919+13;const rnd=()=>{r=(r*1103515245+12345)&0x7fffffff;return r/0x7fffffff;};
  Object.assign(G,{box:1,level:1,state:'play',waveState:'fight',wave:5,yard:null});G.enemies.length=0;ev('applyOffer')(p,{kind:'school',id:path});const b=Object.keys(p.weapons)[0];p.weapons={[b]:{lv:1,t:0,ang:0}};p.weapons[id]={lv,evo,t:0,ang:0}; // the first weapon carries the rule, its own damage is not counted
  const s={t:0};
  for(let i=0;i<N;i++){const a=rnd()*6.28,d=60+rnd()*60,e=ev('spawnEnemy')('chaser',p.x+Math.cos(a)*d,p.y+Math.sin(a)*d);e.hp=e.maxhp=1e9;e.dmg=0;}
  for(let t=0;t<SEC;t+=1/60){
    const a=walker(OWN[path]||'clumsy',g,p,s,rnd);g.pads[0].axes[0]=a[0];g.pads[0].axes[1]=a[1];p.hp=p.maxhp;G.xp=0;G.gems.length=G.pickups.length=0;
    g.step(1/60);if(G.state!=='play')G.state='play';
    for(const e of G.enemies){const dx=e.x-p.x,dy=e.y-p.y,d=Math.hypot(dx,dy)||1;if(d<e.r+9){e.x=p.x+dx/d*(e.r+9);e.y=p.y+dy/d*(e.r+9);}else if(d>200){e.x=p.x+dx/d*150;e.y=p.y+dy/d*150;}}
  }
  return (p.bySrc[id]||0)/SEC/UNIT;
}
console.log(N+' foes'.padEnd(18)+'  lv1   lv3   lv5   lv6   evo  evo B');
for(const path of arg('paths','destro,stone,storm').split(','))for(const id of all[path]){
  const m=W0.ev('WEAPONS')[id].max,L=[[1,0],[3,0],[5,0],[m,0],[m,true],[m,2]].map(([l,e])=>{let s=0;for(let k=a0;k<=a1;k++)s+=play(path,id,l,e||false,k);return s/(a1-a0+1);});
  console.log(path.padEnd(8)+id.padEnd(11)+L.map(v=>v.toFixed(v<10?1:0).padStart(6)).join('')+'   evolved x'+(L[4]/L[0]).toFixed(1)+' / x'+(L[5]/L[0]).toFixed(1));
}
