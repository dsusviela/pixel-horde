// Balance of the ready-made starts: the page's own scenes played by the friends' policy in every
// seat (you included), no drawing (RENDER=1 draws 5 frames a second). Prints wins, falls, revives and how crowded it is.
//   node tools/playtest/sim.mjs page.html '<scene>:<arg>:<friends>' ... [seconds]
import {createRequire} from 'node:module';import fs from 'node:fs';import http from 'node:http';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const [,,PAGE,...jobs]=process.argv;const secs=/^\d+$/.test(jobs[jobs.length-1])?+jobs.pop():120;
const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(fs.readFileSync(PAGE));}).listen(0);
const br=await chromium.launch();
for(const j of jobs){
  const [id,arg,n]=j.split(':'),pg=await br.newPage({viewport:{width:390,height:844}});pg.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await pg.goto('http://localhost:'+srv.address().port+'/');
  const r=await pg.evaluate(([id,arg,n,secs,rend])=>{
    PT.mates=+n;PT.power=id==='power'?1:0;PT.myPath=SCHOOL_IDS[(+arg||0)%SCHOOL_IDS.length];PT.boss=(+arg||1)-1;if(id==='boss')PT.myPath=SCHOOL_IDS[(Math.random()*SCHOOL_IDS.length)|0];
    window.requestAnimationFrame=()=>0;const draw=render;let rn=0;render=()=>{};if(id==='horde'){const [T,L,C,K]=String(arg).split('/').map(Number);PT_SCENES.push({id:'horde',ask:1,go(){ptHorde(T,L,{charms:C,bossKills:K});}});PT.myPath=SCHOOL_IDS[(Math.random()*SCHOOL_IDS.length)|0];}
    ptStart(PT_SCENES.find(s=>s.id===(id==='power'?'path':id)));const lv0=G.level;
    const ai={t:0,dir:1,lx:0,ly:0,stuck:0,mx:0,my:0,slot:3};let foes=0,near=0,k=0,cpu=0,down=0,drafts=0,firstKill=0,bossT=0;const b0=G.wave;
    for(let i=0;i<secs*60;i++){
      const me=G.players[0];if(G.road){const q=PT.marks||(PT.marks={});if(q[G.road.place]==null)q[G.road.place]=Math.round(G.time);}
      if(G.state==='gameover'||G.state==='victory')break;
      if(id==='boss'&&(G.wave>b0||G.waveState==='clear')){bossT=G.time;break;}
      if(G.state==='levelup'){const m=G.levelupPicks.find(q=>q.p.idx===0);if(m&&!m.done){ptAutoSel(m);takeOffer(m,false);drafts++;}update(1/60);if(PT.frozen)PT.frozen=false;continue;}
      if(G.state==='slot')PT.pulse=3;
      ai.t-=1/60;if(ai.t<=0&&!me.dead){ai.t=0.12;if(G.road){const q=ROADBOTS.play(G,me,ai.mem||(ai.mem={}),{style:arg&&arg!=='0'?arg:'verb'});ai.t=0.04;ai.mx=q.x;ai.my=q.y;}else ptThink(me,ai);PT.stick.x=ai.mx;PT.stick.y=ai.my;}
      update(1/60);updateCamera(1/60);if(rend&&i%12===0){PT.screen=null;draw();rn++;}if(G.state==='play'){k++;foes+=G.enemies.length;const v=PT.view;near+=G.enemies.filter(e=>Math.abs(e.x-v.x)<v.w/2&&Math.abs(e.y-v.y)<v.h/2).length;down+=G.players.filter(p=>p.dead).length;}
    }
    const B=G.enemies.find(e=>e.boss);
    return {state:G.state,mode:G.mode,wave:G.wave,ws:G.waveState,t:Math.round(G.time),bossT:Math.round(bossT),hpLeft:B?+(B.hp/B.maxhp).toFixed(2):null,drafts,lv:lv0+'>'+G.level,foes:+(foes/k).toFixed(1),onScreen:+(near/k).toFixed(1),downShare:+(down/k/G.players.length).toFixed(2),deaths:G.players.map(p=>p.revives).join('/')+' rev, '+G.deaths+' falls',kills:G.players.map(p=>p.kills).join('/'),paths:G.players.map(p=>p.school+(p.school2?'+'+p.school2:'')).join(' '),duets:G.duetLog||0,road:G.road&&{place:G.road.place,st:G.road.stats,kept:G.road.kept,marks:PT.marks},frames:rn,err:PT.errors.slice(0,3)};
  },[id,arg,n,secs,!!process.env.RENDER]);
  console.log(j,JSON.stringify(r));await pg.close();
}
await br.close();srv.close();
