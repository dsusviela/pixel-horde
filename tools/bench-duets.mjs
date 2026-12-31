// Duet bench: what are the two-player spells worth, and to whom?
// Bots on a fixture (24 immortal bodies round the party, or one boss-sized
// body) that MEET AND PART, HUDDLE, or IGNORE each other. The same team is run
// with the duets switched off for the "before" figure.
//
//   node tools/bench-duets.mjs [teams] [--picks 12]   teams x habits, crowd and single
//   node tools/bench-duets.mjs pairs [--picks 12]     every duet alone, with its share of the median
//   node tools/bench-duets.mjs grand                 the four grand spells, each alone, 3 or 4 players
//   node tools/bench-duets.mjs curve                  what a kit deals by pick count (the damage curve is fitted to this)
//   --clones / --np 3 / --seeds 2 narrow the team bench; paths not written yet borrow drafted kits
//
// Real waves and real bosses live in tools/bench-duets-real.mjs.
import {boot} from './headless.mjs';
import {draftBuild,benchTeam,benchHorde,teamOf,mean,median} from './duet-bots.mjs';

const argv=process.argv.slice(2);
const opt=(n,d)=>{const i=argv.indexOf('--'+n);return i<0?d:argv[i+1];};
const MODE=['teams','pairs','grand','curve'].indexOf(argv[0])>=0?argv[0]:'teams';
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

// one duet alone: damage it adds a second, dancing, against the same steps with the
// duet muted. Everybody carries the same two drafted kits, so the figures compare
// duets and nothing else (and paths not written yet can be measured).
//   node tools/bench-duets.mjs pairs [part of a key, or a behaviour] [--tune] [--real]
// --real: each couple with its own two drafted kits instead (gain as a share of THEIR damage)
if(MODE==='pairs'&&argv.indexOf('--real')>=0){
  const want=argv.slice(1).filter((a,i)=>a.slice(0,2)!=='--'&&(argv[i]||'').slice(0,2)!=='--'),R=[];
  for(const d of g0.ev('DUET_LIST').filter(d=>!want.length||want.some(w=>d.key.indexOf(w)>=0||d.does===w))){
    const v=[100,207].slice(0,+opt('seeds',1)).map(seed=>{const k=d.of.map((id,i)=>draftBuild(id,PICKS,seed+i*13)),o={seconds:SEC,level:PICKS+1,seed,only:d.key};
      return [benchHorde(k,{...o,duets:false}).dps,benchHorde(k,o).dps,benchTeam(k,{...o,single:true,duets:false}).dps,benchTeam(k,{...o,single:true}).dps];}),m=[0,1,2,3].map(j=>mean(v.map(x=>x[j])));
    R.push({d,m,c:m[1]/m[0]-1,s:m[3]/m[2]-1,cd:m[1]-m[0],sd:m[3]-m[2]});}
  const mc=median(R.map(r=>r.cd)),ms=median(R.map(r=>r.sd)),P=x=>(x>=0?'+':'')+(x*100).toFixed(0)+'%';
  console.log('duet                       horde alone  with   gain  x median | one body alone  with   gain  x median | both');
  for(const r of R)console.log(r.d.key.padEnd(17),r.d.does.padEnd(7),pad(r.m[0].toFixed(0),12),pad(r.m[1].toFixed(0),6),pad(P(r.c),6),pad((r.cd/mc).toFixed(2),8),pad(r.m[2].toFixed(0),14),pad(r.m[3].toFixed(0),7),pad(P(r.s),6),pad((r.sd/ms).toFixed(2),8),pad(((r.cd/mc+r.sd/ms)/2).toFixed(2),8));
  console.log('median gain: horde '+P(median(R.map(r=>r.c)))+', one body '+P(median(R.map(r=>r.s))));process.exit(0);
}
if(MODE==='pairs'){
  const want=argv.slice(1).filter((a,i)=>a.slice(0,2)!=='--'&&(argv[i]||'').slice(0,2)!=='--'),list=g0.ev('DUET_LIST').filter(d=>d.of.length===2&&(!want.length||want.some(w=>d.key.indexOf(w)>=0||d.does===w)));
  const SEEDS=[100,207,311],LV=PICKS+1,o={seconds:SEC,level:LV},base=[[],[]],R=[];
  const kits=(key,seed)=>key.split('+').map((id,i)=>({...draftBuild(['destro','necro'][i],PICKS,seed+i*13),school:id}));
  for(const seed of SEEDS)for(const s of [0,1])base[s].push((s?benchTeam:benchHorde)(kits('destro+necro',seed),{...o,seed,single:!!s,only:'none',duets:false}).dps);
  const cb=mean(base[0]),sb=mean(base[1]);
  for(const d of list){const v=[[],[]];let n=0;
    SEEDS.forEach((seed,k)=>{for(const s of [0,1]){const a=(s?benchTeam:benchHorde)(kits(d.key,seed),{...o,seed,single:!!s,only:d.key});v[s].push(a.dps-base[s][k]);n=a.fired;}});
    R.push({d,n,c:mean(v[0]),s:mean(v[1])});}
  // where a duet should land: the couple's own damage x 0.6 in a crowd, x 0.45 on one body,
  // tilted by what its shape is good at
  const T=[cb*0.6,sb*0.45],SHARE={rain:[0.95,1.1],giant:[1,1.1],shock:[1.25,0.7],cord:[0.95,1.05],prism:[0.95,1.15],march:[1.2,0.75],trail:[1.15,0.8],well:[1.15,0.85],hunt:[0.9,1.15],arc:[1,1],garden:[1,0.9],wall:[1,0.85],mark:[1,1.05],mantle:[0.95,0.95]};
  console.log('couple alone: crowd '+cb.toFixed(0)+', one body '+sb.toFixed(0)+'\nduet                    fired  crowd+  one body+  against target');
  for(const r of R)console.log(r.d.key.padEnd(18),r.d.does.padEnd(7),pad(r.n,2),pad(pct(r.c+cb,cb),7),pad(pct(r.s+sb,sb),8),pad((r.c/T[0]).toFixed(2),8),pad((r.s/T[1]).toFixed(2),6),
    argv.indexOf('--tune')<0?'':(()=>{const S=SHARE[r.d.does],w=r.d.w*T[0]*S[0]/r.c,b=(r.d.boss||1)*(r.d.w/w)*T[1]*S[1]/r.s;return '   w:'+w.toFixed(2)+',boss:'+b.toFixed(2);})());
}

// teams: mixed ones that dance (duets on / the same steps with duets muted), huddle and
// ignore each other, beside three or four of the same path
if(MODE==='teams'){
  const NP=+opt('np',3),NS=+opt('seeds',3),MIX=IDS.slice(0,Math.max(4,NP)),teams=[];
  for(let i=0;i<MIX.length&&teams.length<4;i++){const t=MIX.filter((_,j)=>NP===MIX.length||j!==i).slice(0,NP).join('+');if(teams.indexOf(t)<0)teams.push(t);}
  for(const id of MIX)teams.push(Array(NP).fill(id).join('+'));
  const row=(ids,o)=>mean([100,207,311].slice(0,NS).map(seed=>(o.single?benchTeam:benchHorde)(ids.map((id,i)=>draftBuild(id,PICKS,seed+i*13)),{seconds:SEC,level:PICKS+1,seed,...o}).dps));
  console.log(NP+' players, '+PICKS+' picks   horde (hp/s): ignore  huddle  dance(muted)  dance  gain | one body: ignore  huddle  muted  dance  gain');
  for(const t of teams){const ids=t.split('+'),same=new Set(ids).size===1,out=[];
    for(const single of [false,true]){const a=row(ids,{single,habit:'ignore'});if(same){out.push([a]);continue;}
      const h=row(ids,{single,habit:'huddle'}),m=row(ids,{single,habit:'dance',duets:false}),d=row(ids,{single,habit:'dance'});out.push([a,h,m,d,pct(d,Math.max(m,a))]);}
    console.log(t.replace(/illusion/g,'illus').padEnd(28),out.map(r=>r.map(v=>pad(typeof v==='number'?v.toFixed(0):v,7)).join('')).join('   |  '));}
}

if(MODE==='grand'){
  const NP=+opt('np',3),ids=['destro','necro','frost','illusion'].slice(0,NP),o={seconds:41,level:PICKS+1,seed:100},kits=ids.map((id,i)=>draftBuild(id,PICKS,100+i*13));
  const b=[benchHorde(kits,{...o,only:'none',duets:false}).dps,benchTeam(kits,{...o,single:true,only:'none',duets:false}).dps];
  console.log(NP+' players, one cast in 41 s; party alone '+b.map(v=>v.toFixed(0)).join(' / ')+'\ngrand spell      cast  crowd+   one body+');
  for(const d of g0.ev('GRANDS')){const c=benchHorde(kits,{...o,only:d.key}),s=benchTeam(kits,{...o,single:true,only:d.key});
    console.log(d.key.padEnd(16),pad(c.fired+'/'+s.fired,5),pad(pct(c.dps,b[0]),7),pad(pct(s.dps,b[1]),9));}
}
