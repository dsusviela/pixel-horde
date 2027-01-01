// The pad against a human thumb: jitter, drift and a slow reaction, sent as real pointer events into the
// built page, and the hero's real steps measured. Same hands, same wishes, every pad.
//   node tools/playtest/test-thumb.mjs page.html [minutes=6]
// "turn": from wanting the opposite way to the hero stepping within 45 degrees of it (the 250 ms of
// reaction are inside). "off": share of time walking more than 30 degrees away from the wanted way.
import {createRequire} from 'node:module';import fs from 'node:fs';import http from 'node:http';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const [,,PAGE,MIN='6']=process.argv,html=fs.readFileSync(PAGE);
const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(html);}).listen(0),br=await chromium.launch();
const HANDS=[['steady hand',{jit:0,drift:0,fix:1}],['jitter, drift, and presses 20 to 90 px out',{jit:8,drift:60,fix:1,reach:1}],['jitter 6-10, drift 60, corrects itself',{jit:8,drift:60,fix:1}],['the same, never corrects',{jit:8,drift:60,fix:0}]];
const TRY=process.env.TRY?JSON.parse(process.env.TRY):null; // '[[slack,home],...]': other settings of the fixed pad
for(const size of TRY?[[390,844]]:[[390,844],[844,390]])for(const [name,h] of HANDS)for(const mode of TRY?['follow',...TRY]:['follow','fixed']){
  const pg=await br.newPage({viewport:{width:size[0],height:size[1]},hasTouch:true});pg.on('pageerror',e=>console.log('PAGEERROR',e.message));
  await pg.goto('http://localhost:'+srv.address().port+'/');
  const r=await pg.evaluate(([mode,h,MIN])=>{if(Array.isArray(mode)){[PT.slack,PT.home]=mode;mode='fixed';}
    window.requestAnimationFrame=()=>0;render=()=>{};ptPadSet('mode',mode);PT.mates=0;ptStart(PT_SCENES[0]);ptShow(null);
    let a=7;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}; // the hand's own dice
    const p=G.players[0],W=innerWidth,H=innerHeight,C=mode==='fixed'?[PT.stick.ox,PT.stick.oy]:[W*0.6,H*0.8],ang=(x,y)=>Math.atan2(y,x),gap=(x,y)=>Math.abs(Math.atan2(Math.sin(x-y),Math.cos(x-y)));
    const send=(type,x,y)=>(type==='pointerdown'?screenC:window).dispatchEvent(new PointerEvent(type,{pointerId:5,clientX:x,clientY:y,bubbles:true}));
    let want=0,mind=0,due=0,next=1,X=C[0]+30,Y=C[1],dr=[0,0],dv=[0,0],dn=0,fix=[0,0],seen=[],turnAt=-1,turns=[],off=0,n=0,still=0,j=[0,0],miss=0,R=40;
    send('pointerdown',X,Y);const dt=1/60,N=MIN*3600;
    for(let i=0;i<N;i++){
      const t=i*dt;
      if(t>=next){const half=rnd()<0.5;if(turnAt>=0)miss++;want+=half?Math.PI:(rnd()-0.5)*4;due=t+0.25;if(h.reach)R=20+rnd()*70;next=t+1+rnd()*1.5;turnAt=half?t:-1;}
      if(t>=due)mind=want;
      if(t>=dn){dn=t+2.5+rnd()*2;const q=rnd()*6.283,m=h.drift*rnd();dv=[(Math.cos(q)*m-dr[0])/2.5,(Math.sin(q)*m-dr[1])/2.5];} // the hand creeps somewhere else
      if(t<dn-0.5){dr[0]+=dv[0]*dt;dr[1]+=dv[1]*dt;}
      if(i%3===0){const q=rnd()*6.283,m=h.jit*(0.75+0.5*rnd());j=[Math.cos(q)*m,Math.sin(q)*m];}
      const tx=C[0]+Math.cos(mind)*R+dr[0]+fix[0]+j[0],ty=C[1]+Math.sin(mind)*R+dr[1]+fix[1]+j[1],k=1-Math.exp(-dt/0.045); // a swipe takes about a tenth of a second
      X+=(tx-X)*k;Y+=(ty-Y)*k;send('pointermove',Math.round(X),Math.round(Y));
      G.enemies.length=G.ebullets.length=G.fx.length=G.pickups.length=G.gems.length=0;G.waveT=0;G.waveState='pre';G.obst&&(G.obst.length=0);p.hp=p.maxhp;p.x=p.y=0;const x0=p.x,y0=p.y;
      update(dt);const vx=p.x-x0,vy=p.y-y0,v=Math.hypot(vx,vy),walk=v>0.15,g=walk?gap(ang(vx,vy),want):9;
      seen.push(walk?ang(vx,vy):null);
      if(h.fix&&i%15===0&&i>15){const s=seen[i-15];if(s!==null&&t>due+0.35&&gap(s,mind)>0.5){const e=40;fix[0]+=(Math.cos(mind)-Math.cos(s))*e*0.5;fix[1]+=(Math.sin(mind)-Math.sin(s))*e*0.5;}} // sees it a quarter second late, and leans against it
      n++;if(!walk)still++;else if(g>Math.PI/6)off++;
      if(turnAt>=0&&walk&&g<Math.PI/4){turns.push(t-turnAt);turnAt=-1;}
    }
    turns.sort((x,y)=>x-y);return {turn:Math.round(turns[turns.length>>1]*1000),p90:Math.round(turns[turns.length*0.9|0]*1000),never:miss,turns:turns.length,off:+(off/n*100).toFixed(1),still:+(still/n*100).toFixed(1)};
  },[mode,h,+MIN]);
  console.log('not where you want',(r.off+r.still).toFixed(1)+'% |',size.join('x'),'|',name,'|',mode,'|','turn',r.turn,'ms, slowest tenth',r.p90,'ms, never made',r.never,'of',r.turns+r.never,'| off',r.off+'%','| standing',r.still+'%');await pg.close();
}
await br.close();srv.close();
