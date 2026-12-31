// THE ROAD, measured: runs the road headless with the shared bot policies
// (tools/playtest/road-bots.js) and prints what each style of play is worth.
//   node tools/road-lab.mjs [--place 0] [--np 1,2] [--style verb,solo,kite,walk] [--seeds 1,2,3]
//                           [--until place|end] [--keep graves=5,piers=4] [--level N] [--max 400]
import {pathToFileURL} from 'node:url';
import {boot} from './headless.mjs';
import './playtest/road-bots.js';

export function runRoad(o){
  const g=boot(o.seed||1),NP=o.np||1;
  g.ev('recordRun=()=>{}');g.G.state='title';for(let i=0;i<NP;i++){g.addPad();g.ev('joinPlayer')(i,0);}
  g.ev('startRoad')(o.place||0,{keep:o.keep,level:o.level,school:o.school});
  const G=g.G,cam=g.ev('updateCamera'),step=g.ev('update'),dt=1/60,mem=G.players.map(()=>({}));
  globalThis.roadLineY=g.ev('roadY');
  const out={np:NP,seed:o.seed||1,style:o.style,places:[],hits:0,hurt:0,state:'',time:0};
  // health a school pays for its own magic is a price, not damage taken
  const paid=g.ev('(()=>{const o=payHealth,P={};payHealth=function(p){const c=o.apply(this,arguments);P[p.idx]=(P[p.idx]||0)+(c||0);return c;};return P;})()');
  let cur=null,walked=0,toward=0,last=G.players.map(p=>({x:p.x,y:p.y})),hp=G.players.map(p=>p.hp),prev={};
  const open=()=>{prev={k:G.kills,t:G.time,x:lv(),hurt:out.hurt,deaths:G.deaths,s:Object.assign({},G.road.stats)};walked=0;toward=0;cur=G.road.place;};
  const lv=()=>{const b=g.ev('bankedLevels')();return G.level+b.banked+b.frac;};
  const close=()=>{const s=G.road.stats;out.places.push({id:cur,t:+(G.time-prev.t).toFixed(1),kills:G.kills-prev.k,lv:+(lv()-prev.x).toFixed(2),hurt:+(out.hurt-prev.hurt).toFixed(2),deaths:G.deaths-prev.deaths,
    ...Object.fromEntries(['ice','well','lake','share','free','spirit','crush','gate','both','tide','dam','burnt'].map(k=>[k,(s[k]||0)-(prev.s[k]||0)])),flare:s.flare-prev.s.flare,lamp:s.lamp-prev.s.lamp,shard:s.shard-prev.s.shard,heart:s.heart-prev.s.heart,meet:s.meet-prev.s.meet,drown:s.drown-prev.s.drown,ring:s.ring-prev.s.ring,seal:s.seal-prev.s.seal,pier:s.pier-prev.s.pier,toward:walked?+(toward/walked).toFixed(2):0});};
  open();
  for(let i=0;i<60*(o.max||400);i++){
    if(G.state==='levelup'){
      for(const pk of G.levelupPicks)if(!pk.done){if(!(pk.offers[0]&&pk.offers[0].kind==='school'))pk.sel=(i+pk.p.idx)%pk.offers.length;else if(o.school)pk.sel=Math.max(0,pk.offers.findIndex(q=>q.id===o.school));g.ev('takeOffer')(pk,true);}
      g.ev('finishLevelup')();continue;}
    if(G.state!=='play')break;
    G.players.forEach((p,k)=>{const s=globalThis.ROADBOTS.play(G,p,mem[k],{style:Array.isArray(o.style)?o.style[k]:o.style,slow:o.slow});g.pads[k].axes[0]=s.x;g.pads[k].axes[1]=s.y;});
    const goal=G.road.goal;
    step(dt);cam(dt);if(o.each)o.each(g,i);
    G.players.forEach((p,k)=>{
      const mx=p.x-last[k].x,my=p.y-last[k].y,l=Math.hypot(mx,my);
      if(l<20&&!p.dead){walked+=l;const d0=Math.hypot(goal.x-last[k].x,goal.y-last[k].y),d1=Math.hypot(goal.x-p.x,goal.y-p.y);
        // walking somewhere: closing on the light, or working round the target it stands on
        if(d0-d1>l*0.35||d0<75)toward+=l;}
      last[k]={x:p.x,y:p.y};
      {const h=hp[k]-(paid[k]||0);paid[k]=0;if(p.hp<h)out.hurt+=(h-p.hp)/p.maxhp;}hp[k]=p.hp;});
    if(G.road.place!==cur){close();if(o.until==='place')break;open();}
    if(G.waveState==='boss'&&!out.boss){out.boss={lv:G.level,hp0:G.boss.maxhp,t0:G.time,hurt0:out.hurt,kept:G.road.kept,phase:[]};}
    if(out.boss&&G.boss&&out.boss.phase.length<G.boss.phase)out.boss.phase.push(+(G.time-out.boss.t0).toFixed(0));
    if(out.boss&&!out.boss.t&&(G.waveState==='clear'||G.state!=='play')){const B=out.boss;B.t=+(G.time-B.t0).toFixed(1);B.hurt=+(out.hurt-B.hurt0).toFixed(2);B.win=G.waveState==='clear';B.left=G.boss?+(G.boss.hp/B.hp0).toFixed(2):0;}
  }
  if(out.places.length===0||out.places[out.places.length-1].id!==cur)close();
  if(out.boss&&!out.boss.t){out.boss.t=G.time-out.boss.t0;out.boss.win=false;out.boss.left=G.boss?+(G.boss.hp/out.boss.hp0).toFixed(2):0;out.boss.hurt=+(out.hurt-out.boss.hurt0).toFixed(2);}
  out.state=G.state==='play'&&G.waveState==='clear'?'victory':G.state;out.time=+G.time.toFixed(1);out.level=G.level;out.deaths=G.deaths;out.g=g;
  return out;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const a=process.argv.slice(2),o={};for(let i=0;i<a.length;i+=2)o[a[i].slice(2)]=a[i+1];
  const L=(v,d)=>String(v||d).split(','),keep=o.keep?Object.fromEntries(o.keep.split(',').map(s=>{const [k,v]=s.split('=');return [k,+v];})):undefined;
  const avg=(X,f)=>{const v=X.map(f);return +(v.reduce((s,x)=>s+x,0)/v.length).toFixed(2);};
  for(const np of L(o.np,'1').map(Number))for(const style of L(o.style,'verb,kite')){
    const runs=L(o.seeds,'1,2,3').map(s=>runRoad({seed:+s,np,style,place:/^\d+$/.test(o.place||'0')?+(o.place||0):o.place,until:o.until||'end',keep,level:o.level?+o.level:undefined,max:+(o.max||400)}));
    console.log('\n'+np+'p '+style.padEnd(5)+' '+runs.map(r=>r.state+'@'+r.time+'s L'+r.level).join('  '));
    const ids=[...new Set(runs.flatMap(r=>r.places.map(p=>p.id)))];
    for(const id of ids){const X=runs.flatMap(r=>r.places.filter(p=>p.id===id));
      console.log('  '+id.padEnd(8),['t','kills','lv','hurt','deaths'].concat({lantern:['flare','lamp'],barrow:['ring','seal'],ford:['drown','pier'],crystal:['shard','heart','meet'],frost:['ice','well','lake','share'],vale:['free','spirit'],gates:['crush','gate','both'],climb:['tide','dam','burnt'],pyraxis:['free','well','gate','dam'],slagmaw:['seal','pier']}[id],'toward').map(k=>k+' '+avg(X,p=>p[k])).join('  '));}
    const B=runs.filter(r=>r.boss).map(r=>r.boss);if(B.length)console.log('  boss     win '+B.filter(b=>b.win).length+'/'+B.length+'  t '+avg(B,b=>b.t)+'  hurt '+avg(B,b=>b.hurt)+'  lv '+avg(B,b=>b.lv)+'  hp '+avg(B,b=>b.hp0)+'  left '+B.map(b=>b.left).join('/')+'  phases '+B.map(b=>b.phase.join('-')).join(' ')+'  kept '+JSON.stringify(B[0].kept));
  }
}
