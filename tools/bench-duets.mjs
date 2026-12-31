// Duet bench: what are the two-player spells worth, and to whom?
// Bots on a fixture (24 immortal bodies round the party, or one boss-sized
// body) that MEET AND PART, HUDDLE, or IGNORE each other. The same team is run
// with the duets switched off for the "before" figure.
//
//   node tools/bench-duets.mjs [teams] [--picks 12]   teams x habits, crowd and single
//   node tools/bench-duets.mjs pairs [--picks 12]     every duet alone, with its share of the median
//   node tools/bench-duets.mjs curve                  what a kit deals by pick count (the damage curve is fitted to this)
//   --stub    paths that are not ready yet walk with generic kits
//
// Real waves and real bosses live in tools/bench-duets-real.mjs.
import {boot} from './headless.mjs';
import {draftBuild,benchTeam,benchHorde,teamOf,mean,median} from './duet-bots.mjs';

const argv=process.argv.slice(2);
const opt=(n,d)=>{const i=argv.indexOf('--'+n);return i<0?d:argv[i+1];};
const MODE=['teams','pairs','curve'].indexOf(argv[0])>=0?argv[0]:'teams';
const PICKS=+opt('picks',12),SEC=+opt('sec',30);
const pad=(v,n)=>String(v).padStart(n),pct=(a,b)=>((a/b-1)*100>=0?'+':'')+((a/b-1)*100).toFixed(0)+'%';
const g0=boot(1),IDS=[...g0.ev('SCHOOL_IDS')];

if(MODE==='curve'){
  console.log('picks  level   mean crowd dps per player   mean single   (mixed trio, duets off)');
  for(const n of [3,6,10,14,18,24,30]){
    const c=[],s=[];
    for(let i=0;i<4;i++){const t=IDS.slice(0,3).map((id,j)=>draftBuild(id,n,50+i*7+j));
      c.push(benchTeam(t,{habit:'ignore',duets:false,seconds:16,level:n+1}).dps/3);s.push(benchTeam(t,{habit:'ignore',duets:false,seconds:16,single:true,level:n+1}).dps/3);}
    console.log(pad(n,5),pad(n+1,6),pad(mean(c).toFixed(0),20),pad(mean(s).toFixed(0),20));
  }
}

// one duet alone in the hands of the two who sing it: damage it adds a second
// (a live wave-11 horde of 70, one boss-sized body), as a share of what the couple deals without it
if(MODE==='pairs'){
  const only=opt('only',''),list=g0.ev('DUET_LIST').map(d=>d.key).filter(k=>!only||k.indexOf(only)>=0).filter(k=>argv.indexOf('--stub')>=0||k.split('+').every(i=>IDS.indexOf(i)>=0));
  // --tune: print the w and boss that would land each duet on its behaviour's share
  // (T = added crowd dps, boss dps at 12 picks; SHARE = what the shape is good at)
  const T=[1000,270],SHARE={rain:[1,1],giant:[0.85,1.25],shock:[1.25,0.7],cord:[1,1],prism:[0.95,1.15],march:[1.2,0.75],trail:[1.15,0.8],well:[1.1,0.9],hunt:[0.9,1.15],arc:[1,1],garden:[1.05,0.9],wall:[1,0.9],mark:[1,1],mantle:[1,0.95]};
  const R=[];
  for(const key of list){
    const c=[],s=[];let n=0;
    for(const seed of [100,207,311]){const t=key.split('+').map((id,i)=>draftBuild(IDS.indexOf(id)>=0?id:IDS[i],PICKS,seed+i*13));key.split('+').forEach((id,i)=>{t[i]={...t[i],school:id};});
      for(const [single,out] of [[false,c],[true,s]]){const B=single?benchTeam:benchHorde,o={only:key,single,seconds:SEC,seed,level:PICKS+1},a=B(t,{...o,duets:true}),b=B(t,{...o,duets:false});out.push([a.dps-b.dps,b.dps]);n=a.fired;}}
    R.push({key,n,c:mean(c.map(x=>x[0])),cb:mean(c.map(x=>x[1])),s:mean(s.map(x=>x[0])),sb:mean(s.map(x=>x[1]))});
  }
  const mc=median(R.map(r=>r.c)),ms=median(R.map(r=>r.s));
  console.log('duet                    fired   crowd dps  gain  x median   single dps  gain  x median   both');
  for(const r of R)console.log(r.key.padEnd(18),g0.ev('DUETS')[r.key].does.padEnd(7),pad(r.n,3),pad(r.c.toFixed(0),10),pad(pct(r.c+r.cb,r.cb),6),pad((r.c/mc).toFixed(2),8),pad(r.s.toFixed(0),11),pad(pct(r.s+r.sb,r.sb),6),pad((r.s/ms).toFixed(2),8),pad(((r.c/mc+r.s/ms)/2).toFixed(2),7));
  if(argv.indexOf('--tune')>=0)for(const r of R){const d=g0.ev('DUETS')[r.key],S=SHARE[d.does],w=d.w*T[0]*S[0]/r.c,b=(d.boss||1)*(d.w/w)*T[1]*S[1]/r.s;console.log(r.key,'w:'+w.toFixed(2)+',boss:'+b.toFixed(2));}
}
