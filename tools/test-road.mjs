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
{ // CARRY: the ember is picked up, its light grows, and a lamp spends it on what followed
  const g=start('lantern',1,{level:2}),G=g.G,R=G.road,E=R.ember,q=R.lamps[0];put(g,0,E.x-30,E.y);
  walk(g,[[{x:E.x,y:E.y}]],2);say(E.on===0&&E.q>0,'walking over the ember picks it up and it grows');
  for(let i=0;i<300;i++)g.step(1/60);say(E.q>=1,'full light after a few seconds');
  put(g,0,q.x-40,q.y);const a=g.ev('spawnEnemy')('tank',q.x-60,q.y),b=g.ev('spawnEnemy')('tank',q.x+230,q.y);a.sp=b.sp=0;a.hp=b.hp=1e9;
  walk(g,[[{x:q.x,y:q.y}]],2,()=>!q.done);say(q.done&&a.dead&&!b.dead,'lighting a lamp burns what stands in the light, not beyond it');
  say(g.ev('roadLit')(q.x+20,q.y)&&!g.ev('roadLit')(q.x+230,q.y),'the lamp stays lit; the dark is not aimed into');
}
{ // passed by touch, and dropped by the fallen
  const g=start('lantern',2,{level:2}),G=g.G,E=G.road.ember;put(g,0,E.x,E.y);put(g,1,E.x+60,E.y);for(let i=0;i<290;i++)g.step(1/60);
  const e=g.ev('spawnEnemy')('tank',E.x+60,E.y);e.sp=0;e.hp=1e9;put(g,1,E.x+10,E.y);for(let i=0;i<5;i++)g.step(1/60);
  say(E.on===1&&e.dead,'a friend\'s touch takes the ember, and the hand-over burns');
  G.players[1].dead=true;g.step(1/60);g.step(1/60);say(E.on===-1||E.on===0,'the fallen drop it');
}
{ // CUT: the owner's crystal rules, and the walls themselves
  const g=start('crystal',1,{level:6}),G=g.G,R=G.road,f=R.fields[0],A=g.ev('tileAt'),B=g.ev('roadChip');
  let solid=0,open=0,at=null;for(let ty=-20;ty<20;ty++)for(let tx=Math.floor(f.a/16)+2;tx<Math.floor(f.b/16)-2;tx++){if(A(tx,ty)===1){solid++;if(!at&&ty>4&&A(tx+1,ty)===1)at=[tx,ty];}else open++;}
  say(solid>200&&open>15,'walls with thin ways already open ('+solid+' shards, '+open+' open)');
  let h=0;while(A(at[0],at[1])===1&&h<9){B(at[0],at[1],1,G.players[0]);h++;}say(h===3,'the weakest shot needs three hits');
  h=0;while(A(at[0]+1,at[1])===1&&h<9){B(at[0]+1,at[1],28*1.75*0.6,G.players[0]);h++;}say(h===2,'an ordinary shot needs two');
  let row=0;for(let ty=6;ty<22&&!row;ty++){let ok=1;for(let k=0;k<6;k++)if(A(Math.floor(f.a/16)+4+k,ty)!==1)ok=0;if(ok)row=ty;}
  const x0=(Math.floor(f.a/16)+4)*16;R.cut.set((x0/16-1)+','+row,{by:-1,t:0});g.ev('tileCache').clear();put(g,0,x0-8,row*16+8);const p=G.players[0],gems=G.gems.length;let aimed=0,t=0;
  walk(g,[[{x:x0+90,y:row*16+8}]],6,i=>{t=i/60;if(p.wallT)aimed++;return p.x<x0+80;});
  say(aimed>5,'pushing into a shard aims at it');say(p.x>=x0+80,'five shards cut in '+t.toFixed(1)+' s');
  say(R.gemAcc>0||G.gems.length>gems,'broken shards drop xp');
  const w=g.ev('spawnEnemy')('swarm',x0+60,(row+3)*16+8);w.flow=1;w.wraith=1;w.hp=1e9;p.weapons={};g.pads[0].axes[0]=g.pads[0].axes[1]=0;const d0=Math.hypot(w.x-p.x,w.y-p.y);for(let i=0;i<40;i++)g.step(1/60);
  say(Math.hypot(w.x-p.x,w.y-p.y)<d0-8,'ghosts come through the walls');
}
{ // spells that copy what they aim at must survive aiming at a wall
  const g=start('crystal',1,{level:6,school:'illusion'}),G=g.G,f=G.road.fields[0],p=G.players[0];
  p.school='illusion';for(const id of g.ev('SCHOOLS').illusion.actives.concat(g.ev('SCHOOLS').illusion.ult))p.weapons[id]={lv:4,t:0,ang:0};
  let err='',copies=0,aimed=0;put(g,0,f.a-14,g.ev('roadY')(f.a));g.pads[0].axes[0]=1;
  try{for(let i=0;i<60*12;i++){G.enemies.length=0;G.xp=0;g.step(1/60);g.ev('updateCamera')(1/60);if(p.wallT)aimed++;if(G.fx.some(q=>q.kind==='phantom'))copies++;if(i%2===0)g.render();}}catch(e){err=String(e.message||e);}
  say(!err&&aimed>30&&copies>0,'a spell that copies its target draws a copied wall ('+aimed+' frames aimed, '+copies+' with a copy) '+err);
}
{ // reaching a heart rings the crystal: near and far down the way you cut
  const g=start('crystal',1,{level:6}),G=g.G,R=G.road,q=R.hearts[1];put(g,0,q.x-30,q.y);
  const e=g.ev('spawnEnemy')('tank',q.x+70,q.y);e.sp=0;e.hp=1e9;for(let i=8;i<12;i++)g.ev('roadBreak')(Math.floor(q.x/16)-i,Math.floor(q.y/16),0);
  const u=g.ev('spawnEnemy')('tank',(Math.floor(q.x/16)-9)*16+8,Math.floor(q.y/16)*16+8);u.sp=0;u.hp=1e9;
  walk(g,[[{x:q.x,y:q.y}]],2);say(q.done&&e.dead&&u.dead,'a heart reached shatters what is near, and rings down the tunnel');
}
{ // SLAGMAW: a lit brazier drinks the brand, a cold one is lit by it; his crystals stand until the hammer
  const g=start('slagmaw',1,{level:7,keep:{beacons:1,crystals:4,graves:5,piers:4}}),G=g.G,R=G.road;put(g,0,R.arenaX,g.ev('roadY')(R.arenaX));for(let i=0;i<5;i++){g.step(1/60);g.ev('updateCamera')(1/60);}
  say(G.waveState==='boss'&&R.kept.beacons===1&&R.kept.crystals===4&&R.stand.size===16,'one brazier burns, four crystals stand '+JSON.stringify(R.kept));
  const lit=R.braz.find(b=>b.done),cold=R.braz.find(b=>!b.done),n=G.fx.length,P=g.ev('pushPool');P(G.boss,lit.x+50,lit.y,42,22,0.05,'#ff3b1e','circle');P(G.boss,cold.x+10,cold.y,42,22,0.05,'#ff3b1e','circle');P(G.boss,G.arena.x,G.arena.y,42,22,0.05,'#ff3b1e','circle');
  g.ev('roadBrand')(n);say(G.fx[n].t<1&&G.fx[n+1].t<1&&cold.done&&G.fx[n+2].t>20,'brands burn out at a brazier, light a cold one, and burn on elsewhere');
  const k=[...R.stand.keys()][0].split(','),X=+k[0]*16+16,Y=+k[1]*16+16;
  G.ebullets.push({x:X-40,y:Y,vx:90,vy:0,r:3,dmg:1,life:9,col:'#fff',boss:1});const b=G.ebullets[G.ebullets.length-1];for(let i=0;i<40;i++)g.step(1/60);say(b.dead||!G.ebullets.includes(b),'a crystal stops his shot');
  g.ev('roadSlam')(X,Y,40);say(R.stand.size===12&&g.ev('tileAt')(+k[0],+k[1])!==1,'the hammer breaks it');
}
{ // each place skipped adds its own threat and no other; each place done takes exactly that one away
  const full={beacons:3,graves:5,piers:4,crystals:4},want={beacons:'shade',graves:'risen',piers:'geyser',crystals:'spire'};
  const seen=(keep,np)=>{const g=start('slagmaw',np,{level:9,keep}),G=g.G,R=G.road,S={};let fought=0;G.players.forEach((p,k)=>put(g,k,R.arenaX+k*20,g.ev('roadY')(R.arenaX)));
    for(let i=0;i<60*34;i++){G.players.forEach((p,k)=>{p.hp=p.maxhp;const t=G.time*0.8+k*2;g.pads[k].axes[0]=Math.cos(t);g.pads[k].axes[1]=Math.sin(t);});
      if(G.boss&&G.arena){fought=G.boss.phase;if(i===60*14)G.boss.hp=G.boss.maxhp*0.6;if(i===60*22)G.boss.hp=G.boss.maxhp*0.3;}
      g.step(1/60);g.ev('updateCamera')(1/60);
      if(R.tells.length)S.shade=1;if(G.enemies.some(e=>e.risen&&!e.dead))S.risen=1;if(R.flashes.some(f=>f.kind==='glob'))S.geyser=1;if(R.spires.some(q=>!q.done&&q.aim>0))S.spire=1;}
    if(fought<3)S['no fight']=1;return Object.keys(S).sort().join(' ');};
  const all=seen(full,1);say(all==='','everything done: he fights alone ['+all+']');
  for(const k in full){const keep=Object.assign({},full);delete keep[k];const s=seen(keep,k==='graves'?2:1);say(s===want[k],k+' skipped adds ['+s+'] and nothing else');}
}
{ // a threat ends with its source, even in the fight
  const g=start('slagmaw',1,{level:9,keep:{beacons:3,graves:5,piers:4}}),G=g.G,R=G.road;put(g,0,R.arenaX,g.ev('roadY')(R.arenaX));for(let i=0;i<5;i++){g.step(1/60);g.ev('updateCamera')(1/60);}
  const q=R.spires[0],h=G.pickups.length;G.boss.x=G.arena.x+260;put(g,0,q.x+28,q.y);walk(g,[[{x:q.x,y:q.y}]],4,()=>!q.done);
  say(q.done&&G.pickups.length>h&&g.ev('tileAt')(Math.floor(q.x/16),Math.floor(q.y/16))!==1,'leaning on a spire brings it down and pays a heart');
}
{ // alone in the dark: a slower start, an ember that comes to you, and one blow it takes for you
  const g=start('lantern',1,{level:1}),G=g.G,E=G.road.ember,p=G.players[0];put(g,0,E.x-120,E.y);for(let i=0;i<60*7&&E.on<0;i++)g.step(1/60);
  say(E.on===0,'left lying, the ember drifts to a lone player');
  const e=g.ev('spawnEnemy')('tank',p.x+30,p.y);e.sp=0;e.hp=1e9;g.ev('killPlayer')(p);say(!p.dead&&e.dead&&p.hp>0,'it bursts instead of letting the first blow kill');
  g.ev('killPlayer')(p);say(p.dead,'once');
}
for(const NP of (process.env.NP||'1,2,4').split(',').map(Number)){
  const A=[1,2].map(seed=>runRoad({seed,np:NP,style:'verb',max:500}));
  const best=A.find(r=>r.state==='victory')||A[0];
  say(A.some(r=>r.state==='victory'),NP+'p: the verb bots walk the whole road ('+A.map(r=>r.state+' '+r.time+' s').join(', ')+')');
  say(best.boss&&best.boss.kept.graves>=4&&best.boss.kept.piers>=3&&best.boss.kept.beacons===3&&best.boss.kept.crystals>=3,NP+'p: what they did stands in the arena '+JSON.stringify(best.boss&&best.boss.kept));
}
{ // nothing of it leaks into the other modes, and every place starts on its own
  const g=start('ford');g.ev('startRun')('classic');say(!g.G.road&&g.G.terrain===null,'classic starts clean after a road run');
  for(const P of g.ev('ROAD_PLACES')){const h=start(P.id,2);for(let i=0;i<120;i++){h.step(1/60);h.ev('updateCamera')(1/60);if(i%20===0)h.render();}
    const R=h.G.road;say(R.place===P.id&&isFinite(R.goal.x)&&Array.isArray(R.targets),P.id+': starts by name, renders, exposes goal and targets');}
}
console.log(fail?'\nROAD: FAIL':'\nROAD: ALL PASS');process.exit(fail);
