// SLAGMAW (or, with --place pyraxis, PYRAXIS) against what was done on the road: every place done, none, and each one skipped alone.
//   node tools/road-boss.mjs [--np 1,2,4] [--seeds 1,2,3] [--sets all,none,-beacons,-graves,-piers,-crystals] [--slow 1] [--level 9]
// --slow 1: the bot decides three times a second instead of sixty, closer to a person
import {runRoad} from './road-lab.mjs';
const o={};for(let i=2;i<process.argv.length;i+=2)o[process.argv[i].slice(2)]=process.argv[i+1];
const L=(v,d)=>String(v||d).split(','),pyr=o.place==='pyraxis',full=pyr?{wells:4,spirits:4,gates:4,dams:4}:{beacons:3,graves:5,piers:4,crystals:4};
for(const np of L(o.np,'1,2,4').map(Number))for(const set of L(o.sets,pyr?'all,none,-wells,-spirits,-gates,-dams':'all,none,-beacons,-graves,-piers,-crystals')){
  const keep=set==='none'?{}:Object.assign({},full);if(set[0]==='-')delete keep[set.slice(1)];
  const X=L(o.seeds,'1,2,3').map(s=>{const r=runRoad({seed:+s,np,style:o.style||'verb',slow:+(o.slow||0),place:pyr?'pyraxis':'slagmaw',keep:pyr?Object.assign({graves:3},keep):keep,level:+(o.level||(pyr?19:9)),max:360});return Object.assign({deaths:r.deaths},r.boss);});
  const avg=f=>X.reduce((s,x)=>s+f(x),0)/X.length;
  console.log(np+'p '+set.padEnd(10)+' won '+X.filter(x=>x.win).length+'/'+X.length+'  damage each '+Math.round(avg(x=>x.hurt)/np*100)+'%  downs '+avg(x=>x.deaths).toFixed(1)+'  time '+Math.round(avg(x=>x.t))+' s  left '+X.map(x=>Math.round(x.left*100)+'%').join(' '));
}
