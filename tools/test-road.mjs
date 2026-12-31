// THE ROAD, end to end and verb by verb, with the shared bots (tools/playtest/road-bots.js).
//   node tools/test-road.mjs            (NP=1,2,4 by default; NP=2 node tools/test-road.mjs for one party)
import {boot} from './headless.mjs';
import {runRoad} from './road-lab.mjs';
let fail=0;const say=(ok,m)=>{console.log((ok?'ok   ':'FAIL ')+m);if(!ok)fail=1;};
const near=(a,b,d)=>Math.hypot(a.x-b.x,a.y-b.y)<d;

function start(place,np,opt){
  const g=boot(5);g.ev('recordRun=()=>{}');g.G.state='title';for(let i=0;i<(np||1);i++){g.addPad();g.ev('joinPlayer')(i,0);}
  g.ev('startRoad')(place,Object.assign({level:4},opt||{}));return g;
}
// run dt steps with every player walked along a path of points, no enemies unless asked
function walk(g,paths,secs,each){
  const at=paths.map(()=>0);
  for(let i=0;i<secs*60;i++){
    paths.forEach((P,k)=>{const p=g.G.players[k],t=P[Math.min(at[k],P.length-1)];if(near(p,t,5)&&at[k]<P.length)at[k]++;
      const l=Math.hypot(t.x-p.x,t.y-p.y)||1,go=at[k]<P.length;g.pads[k].axes[0]=go?(t.x-p.x)/l:0;g.pads[k].axes[1]=go?(t.y-p.y)/l:0;});
    if(each&&each(i)===false)break;
    g.step(1/60);g.ev('updateCamera')(1/60);
  }
}
const put=(g,k,x,y)=>{const p=g.G.players[k];p.x=x;p.y=y;p.invuln=1e9;g.G.cam.x=x;g.G.cam.y=y;};
const ring=(q,r,n,a0,a1)=>Array.from({length:n+1},(_,i)=>{const a=a0+(a1-a0)*i/n;return {x:q.x+Math.cos(a)*r,y:q.y+Math.sin(a)*r};});

{ // CIRCLE: one walker closes a ring; what stands inside dies, what stands outside does not
  const g=start('barrow'),G=g.G,q=G.road.graves[0];put(g,0,q.x+48,q.y);
  let t=0,inn=null,out=null;
  walk(g,[ring(q,48,20,0,Math.PI*2.1)],8,i=>{t=i/60;if(i===60){inn=g.ev('spawnEnemy')('tank',q.x+6,q.y);inn.sp=0;inn.hp=1e9;out=g.ev('spawnEnemy')('tank',q.x+130,q.y);out.sp=0;out.hp=1e9;}return !q.done;});
  say(q.done&&t<5,'one walker seals a grave ('+t.toFixed(1)+' s)');
  say(inn&&inn.dead&&!out.dead,'the ring destroys what is inside and spares what is outside');
}
{ // two walkers, half each
  const g=start('barrow',2),G=g.G,q=G.road.graves[0];put(g,0,q.x-48,q.y-3);put(g,1,q.x-48,q.y+3);let t=0;
  walk(g,[ring(q,48,14,Math.PI,Math.PI*2.05),ring(q,48,14,Math.PI,-Math.PI*0.05)],8,i=>{t=i/60;return !q.done;});
  say(q.done&&t<2.6,'two walkers finish each other\'s line ('+t.toFixed(1)+' s)');
}
{ // an empty ring still kills: a pack circled in the open
  const g=start('barrow'),G=g.G,q={x:G.road.graves[0].x+128,y:G.road.graves[0].y-200};put(g,0,q.x+40,q.y);let e=null;
  walk(g,[ring(q,40,20,0,Math.PI*2.1)],6,i=>{if(i===30){e=g.ev('spawnEnemy')('tank',q.x,q.y);e.sp=0;e.hp=1e9;}return !(e&&e.dead);});
  say(e&&e.dead,'a closed line kills with no grave in it');
}
{ // COOL: alone, the road sinks behind you; standing still on it burns
  const g=start('ford'),G=g.G,c=G.road.channels[0],y=G.road.piers[0].y-90;put(g,0,c.a-20,y);const p=G.players[0];
  walk(g,[[{x:c.a+110,y}]],2.2);const L=g.ev('roadRock'),M=g.ev('roadMolten');
  say(M(p.x,p.y)&&L(p.x,p.y),'rock forms under a walker');say(G.road.rock.size>30,'a road stands behind ('+G.road.rock.size+' cells)');
  p.invuln=0;p.hp=p.maxhp=1000;walk(g,[[{x:p.x,y:p.y}]],5);
  say(G.road.rock.size===0,'it sinks a few seconds later');say(p.hp<1000,'standing still on lava burns ('+Math.round(1000-p.hp)/10+'%)');
}
{ // two abreast leave a road that stays
  const g=start('ford',2),G=g.G,c=G.road.channels[0],y=G.road.piers[0].y-90;put(g,0,c.a-20,y-14);put(g,1,c.a-20,y+14);
  walk(g,[[{x:c.b+30,y:y-14}],[{x:c.b+30,y:y+14}]],12);
  const L=[...G.road.rock.values()].filter(r=>r.set);say(L.length>120,'two walkers leave a lasting road ('+L.length+' cells after 12 s)');
}
{ // foes led out on the rock go under; foes on the bank wait
  const g=start('ford'),G=g.G,c=G.road.channels[1],y=g.ev('roadY')(c.a);put(g,0,c.a-40,y);const E=[];
  walk(g,[[{x:c.b+60,y}]],9,i=>{if(i===20)for(let k=0;k<8;k++){const e=g.ev('spawnEnemy')('chaser',G.players[0].x-26-k*5,y+(k%3-1)*7);e.hp=1e9;E.push(e);}});
  const n=E.filter(e=>e.dead).length;say(n>=5&&G.road.stats.drown>=n,'a pack led onto the rock drowns ('+n+' of 8)');
}
{ // a pier set alone, by walking the same rock twice
  const g=start('ford'),G=g.G,q=G.road.piers[0];put(g,0,q.x-q.r,q.y);G.road.rock.set(-1,{x:0,y:0,b:1e9,lt:0,n:0,by:0,set:0});let t=0;
  walk(g,[ring(q,19,60,Math.PI,Math.PI*9)],12,i=>{t=i/60;return !q.done;});say(q.done,'one walker sets a pier by going round twice ('+t.toFixed(1)+' s)');
}
for(const NP of (process.env.NP||'1,2,4').split(',').map(Number)){
  const A=[1,2].map(seed=>runRoad({seed,np:NP,style:'verb'}));
  const best=A.find(r=>r.state==='victory')||A[0];
  say(A.some(r=>r.state==='victory'),NP+'p: the verb bots walk the whole road ('+A.map(r=>r.state+' '+r.time+' s').join(', ')+')');
  say(best.boss&&best.boss.kept.graves>=4&&best.boss.kept.piers>=3,NP+'p: what they did stands in the arena '+JSON.stringify(best.boss&&best.boss.kept));
}
{ // nothing of it leaks into the other modes, and every place starts on its own
  const g=start('ford');g.ev('startRun')('classic');say(!g.G.road&&g.G.terrain===null,'classic starts clean after a road run');
  for(const P of g.ev('ROAD_PLACES')){const h=start(P.id,2);for(let i=0;i<120;i++){h.step(1/60);h.ev('updateCamera')(1/60);if(i%20===0)h.render();}
    const R=h.G.road;say(R.place===P.id&&isFinite(R.goal.x)&&Array.isArray(R.targets),P.id+': starts by name, renders, exposes goal and targets');}
}
console.log(fail?'\nROAD: FAIL':'\nROAD: ALL PASS');process.exit(fail);
