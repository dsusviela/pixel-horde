// Walking somewhere against running in circles: how far a player gets from where
// they stood ten seconds ago, as a share of the steps taken. The old waves are
// played by a bot that keeps away from the horde and picks up gems.
//   node tools/road-walk.mjs [np] [seconds]
import {boot} from './headless.mjs';
import './playtest/road-bots.js';
const np=+(process.argv[2]||1),secs=+(process.argv[3]||180);
function run(road,seed){
  const g=boot(seed),G=g.G;g.ev('recordRun=()=>{}');G.state='title';for(let i=0;i<np;i++){g.addPad();g.ev('joinPlayer')(i,0);}
  if(road)g.ev('startRoad')(0,{});else g.ev('startRun')('classic');globalThis.roadLineY=g.ev('roadY');
  const mem=G.players.map(()=>({})),P=[],B=globalThis.ROADBOTS;let path=0,net=0,walk=0,lx=null,ly=0;
  while(G.time<secs){
    if(G.state==='levelup'){for(const pk of G.levelupPicks)if(!pk.done){pk.sel=(seed+pk.p.idx+G.level)%pk.offers.length;g.ev('takeOffer')(pk,true);}g.ev('finishLevelup')();continue;}
    if(G.state!=='play'||G.waveState==='boss')break;
    G.players.forEach((p,k)=>{let s;p.invuln=1; // the question is where feet go, not who survives
      if(road)s=B.play(G,p,mem[k],{style:'verb'});
      else{const a=B.dodge(G,p,60),q=G.gems.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<140).sort((m,n)=>Math.hypot(m.x-p.x,m.y-p.y)-Math.hypot(n.x-p.x,n.y-p.y))[0];let x=a.x*1.4,y=a.y*1.4;if(q){const d=Math.hypot(q.x-p.x,q.y-p.y)||1;x+=(q.x-p.x)/d;y+=(q.y-p.y)/d;}else{x+=-Math.sin(G.time*1.2+k*2)*0.8;y+=Math.cos(G.time*1.2+k*2)*0.8;}const l=Math.hypot(x,y);s=l>1?{x:x/l,y:y/l}:{x,y};}
      g.pads[k].axes[0]=s.x;g.pads[k].axes[1]=s.y;});
    g.step(1/60);g.ev('updateCamera')(1/60);
    const p=G.players[0];if(lx!=null){const d=Math.hypot(p.x-lx,p.y-ly);if(d<20)path+=d;}lx=p.x;ly=p.y;P.push([p.x,p.y]);
    if(P.length%600===0){const a=P[P.length-600];net+=Math.hypot(p.x-a[0],p.y-a[1]);walk+=path;path=0;}
  }
  return {share:net/walk,px:net,t:G.time};
}
for(const [name,road] of [['old waves',0],['the road',1]]){const R=[1,2,3].map(s=>run(road,s));
  console.log(np+'p '+name.padEnd(10)+' gets '+R.map(r=>Math.round(r.share*100)+'%').join(' ')+' of its steps from where it stood 10 s before; '+R.map(r=>Math.round(r.px/r.t)).join(' ')+' px/s of ground');}
