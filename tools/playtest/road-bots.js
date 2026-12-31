// Bot policies for THE ROAD: one small function per verb, each returning a stick {x,y}.
// They read plain game data only (G.road = {place,goal,hint,targets,lava,...}, G.players,
// G.enemies, G.fx, G.ebullets), so the headless tests and the phone page share them:
//   node:  import './playtest/road-bots.js'        browser:  <script src="road-bots.js">
//   const s=ROADBOTS.play(G,p,mem,{style:'verb'})  // mem = one {} per bot, kept between calls
// styles: 'verb' uses the place's verb and works with friends; 'solo' uses it but ignores
// friends; 'kite' circles the horde and drifts along the road; 'walk' heads for the light.
(function(root){
const TAU=Math.PI*2,hyp=Math.hypot;
const clampLen=(x,y,m)=>{const l=hyp(x,y);return l>m?{x:x/l*m,y:y/l*m}:{x,y};};
const alive=G=>G.players.filter(p=>!p.dead);
const rank=(G,p)=>alive(G).indexOf(p);

// a push away from bodies, shots and marked ground; the verbs add it to where they want to go
function dodge(G,p,far){
  let x=0,y=0;const R=far||34;
  for(const e of G.enemies){
    if(e.dead||e.noTouch||e.frozen&&!e.boss)continue;
    const dx=p.x-e.x,dy=p.y-e.y,d=hyp(dx,dy)-(e.r||5);
    if(d<R){const k=(1-Math.max(0,d)/R)*(e.boss?1.6:1.1),l=hyp(dx,dy)||1;x+=dx/l*k;y+=dy/l*k;}
  }
  for(const b of G.ebullets){
    const dx=p.x-b.x,dy=p.y-b.y,d=hyp(dx,dy);if(d>46)continue;
    const v=hyp(b.vx,b.vy)||1,ux=b.vx/v,uy=b.vy/v,al=dx*ux+dy*uy;if(al<-4)continue;
    const sx=dx-ux*al,sy=dy-uy*al,s=hyp(sx,sy);if(s<13){const k=1.3*(1-d/60),l=s||1;x+=(s?sx/l:-uy)*k;y+=(s?sy/l:ux)*k;}
  }
  for(const f of G.fx){
    if(f.t<=0||!f.ground||f.own!=null)continue;
    if(f.kind==='tel'||f.kind==='met'||(f.kind==='pool'&&f.r<90)){const dx=p.x-f.x,dy=p.y-f.y,d=hyp(dx,dy)||1;if(d<f.r+10){const k=f.kind==='pool'?1.2:2.4;x+=dx/d*k;y+=dy/d*k;}}
  }
  return {x,y};
}
function go(G,p,tx,ty,care){
  const dx=tx-p.x,dy=ty-p.y,l=hyp(dx,dy)||1,m=l<4?l/4:1,a=dodge(G,p),c=care==null?1:care;
  return clampLen(dx/l*m+a.x*c,dy/l*m+a.y*c,1);
}
// nearest unfinished target still ahead (or beside) the walker
function pick(G,p,skip){
  const L=(G.road.targets||[]).filter(t=>!t.done&&t.x>p.x-90).sort((a,b)=>hyp(a.x-p.x,a.y-p.y)-hyp(b.x-p.x,b.y-p.y));
  return L.length?L[Math.min(skip||0,L.length-1)]:null;
}

const V={};
// CARRY: pick the ember up, let the light grow while they gather, spend it on the next lamp or beacon.
// Friends stay beside the holder and take it when it has grown: every hand-over burns what followed.
V.carry=function(G,p,m,o){
  const R=G.road,E=R.ember,L=alive(G);if(!E)return go(G,p,R.goal.x,R.goal.y);
  const pairUp=o.style==='verb'&&L.length>1;
  if(E.on<0){const n=L.slice().sort((a,b)=>hyp(a.x-E.x,a.y-E.y)-hyp(b.x-E.x,b.y-E.y))[0];return n===p?go(G,p,E.x,E.y,0.5):go(G,p,E.x-24,E.y+(rank(G,p)&1?26:-26));}
  if(E.on===p.idx){
    const T=(R.targets||[]).filter(t=>!t.done&&t.x>p.x-70).sort((a,b)=>hyp(a.x-p.x,a.y-p.y)-hyp(b.x-p.x,b.y-p.y))[0]||{x:R.goal.x,y:R.goal.y};
    const near=G.enemies.filter(e=>!e.dead&&hyp(e.x-p.x,e.y-p.y)<100).length,d=hyp(T.x-p.x,T.y-p.y);
    if(d<70&&E.q<0.75&&near>1&&T.r){const a=Math.atan2(p.y-T.y,p.x-T.x)+0.6;return go(G,p,T.x+Math.cos(a)*52,T.y+Math.sin(a)*52);} // round it until the light has grown
    return go(G,p,T.x,T.y,d<40?0.3:0.8);
  }
  const h=G.players[E.on];if(!pairUp)return V.kite(G,p,m);
  const near=G.enemies.filter(e=>!e.dead&&hyp(e.x-h.x,e.y-h.y)<95).length,first=L.filter(q=>q!==h).sort((a,b)=>hyp(a.x-h.x,a.y-h.y)-hyp(b.x-h.x,b.y-h.y))[0];
  if(first===p&&E.q>0.8&&near>=4)return go(G,p,h.x,h.y,0.2);
  const s=rank(G,p)&1?1:-1;return go(G,p,h.x+30,h.y+s*36);
};
// CUT: straight for the next heart; friends cut their own way in from the other side and meet there
V.cut=function(G,p,m,o){
  const R=G.road,t=pick(G,p,0),wx=t?t.x:R.goal.x,wy=t?t.y:R.goal.y,L=alive(G),d=hyp(wx-p.x,wy-p.y);
  let y=wy;if(o.style==='verb'&&L.length>1&&d>105)y+=(rank(G,p)&1?1:-1)*42;
  const a=dodge(G,p,22),dx=wx-p.x,dy=y-p.y,wall=(R.push&&R.push[p.idx].at)?1:0;
  // keep the stick square to the wall: one axis at a time cuts cleaner
  let ux=Math.abs(dx)>6?Math.sign(dx):0,uy=Math.abs(dy)>6?Math.sign(dy)*(Math.abs(dx)<60||!wall?Math.min(1,Math.abs(dy)/40):0):0;
  return clampLen(ux+a.x*(wall?0.15:0.6),uy+a.y*(wall?0.15:0.6),1);
};
// CIRCLE: get to the ring of stones and walk round it. With a friend, go the other way round and meet.
V.circle=function(G,p,m,o){
  const n=alive(G).length,r=rank(G,p),pairUp=o.style==='verb';
  const t=pick(G,p,pairUp?r>>1:r);
  if(!t)return go(G,p,G.road.goal.x,G.road.goal.y);
  const a=Math.atan2(p.y-t.y,p.x-t.x),d=hyp(p.x-t.x,p.y-t.y),dir=pairUp&&n>1&&(r&1)?-1:1,want=t.r+7;
  if(d>want+34)return go(G,p,t.x+Math.cos(a)*want,t.y+Math.sin(a)*want);
  const b=a+dir*0.55;return go(G,p,t.x+Math.cos(b)*want,t.y+Math.sin(b)*want,0.55);
};
// COOL: gather them on the bank, lead them out on your road, and set the pier: two abreast, or twice round alone
V.cool=function(G,p,m,o){
  const R=G.road,L=alive(G),r=rank(G,p),pairUp=o.style==='verb'&&L.length>1,t=pick(G,p,pairUp?r>>1:r);
  const wx=t?t.x:R.goal.x,wy=t?t.y:R.goal.y;
  const ch=(R.channels||[]).find(c=>p.x>c.a-120&&p.x<c.a-8);
  const near=G.enemies.filter(e=>!e.dead&&!e.boss&&hyp(e.x-p.x,e.y-p.y)<130).length;
  if(ch&&(!t||t.x>ch.a)){
    if(m.bank!==ch.a){m.bank=ch.a;m.bankT=G.time;}
    if(near<8&&G.time-m.bankT<6){const c=G.time*1.5+p.idx*2;return go(G,p,ch.a-44+Math.cos(c)*22,wy+Math.sin(c)*34);}
  }
  if(!t)return go(G,p,wx,wy);
  const mate=pairUp?L[r^1]:null,d=hyp(p.x-t.x,p.y-t.y);
  if(mate&&hyp(mate.x-p.x,mate.y-p.y)<150){
    // abreast, 26 px apart, through the middle and out the other side
    const side=(r&1)?1:-1;
    if(!m.pass||m.passT!==t.x){m.pass=1;m.passT=t.x;}
    const end=t.x+m.pass*(t.r+4);if((p.x-end)*m.pass>0)m.pass=-m.pass;
    const lag=(p.x-mate.x)*m.pass;
    if(lag>14&&d<120&&Math.abs(lag)<90)return go(G,p,p.x+m.pass*3,t.y+side*13,0.7);
    return go(G,p,t.x+m.pass*(t.r+10),t.y+side*13,0.6);
  }
  if(d>t.r+6)return go(G,p,t.x,t.y,0.6);
  const a=Math.atan2(p.y-t.y,p.x-t.x)+0.8;return go(G,p,t.x+Math.cos(a)*19,t.y+Math.sin(a)*19,0.35);
};
// CHILL: take the cold at a spring (or off a friend), let the raft grow while they gather on the bank,
// and carry it to a dark well; friends take a well each. Then walk through what froze.
V.chill=function(G,p,m,o){
  const R=G.road,L=alive(G),n=L.length,r=rank(G,p),q=R.chill[p.idx].q,by=(a,b)=>hyp(a.x-p.x,a.y-p.y)-hyp(b.x-p.x,b.y-p.y);
  const ice=G.enemies.filter(e=>e.statue&&!e.dead&&hyp(e.x-p.x,e.y-p.y)<150).sort(by)[0];
  if(ice&&(!m.iceT||G.time-m.iceT<5)){m.iceT=m.iceT||G.time;return go(G,p,ice.x,ice.y,0.5);}
  if(!ice)m.iceT=0;
  const T=R.wells.filter(w=>!w.done&&w.x>p.x-260).sort((a,b)=>a.x-b.x);
  if(!T.length)return go(G,p,R.goal.x,R.goal.y);
  const lake=R.lakes[T[0].lake],mine=T.filter(w=>w.lake===T[0].lake),t=o.style==='verb'?mine[r%mine.length]:mine.slice().sort(by)[0];
  if(!(q>0)){
    const S=R.springs.filter(s=>s.x<t.x&&s.x>t.x-560).concat(R.wells.filter(w=>w.done&&w.lake===t.lake)).concat(o.style==='verb'?L.filter(f=>f!==p&&R.chill[f.idx].q>0.15):[]).sort(by)[0];
    return S?go(G,p,S.x,S.y,0.5):go(G,p,t.x,t.y,0.6);
  }
  const near=G.enemies.filter(e=>!e.dead&&!e.statue&&!e.boss&&hyp(e.x-p.x,e.y-p.y)<140).length;
  if(p.x<lake.a-8&&p.x>lake.a-140){ // on the bank: let the raft grow and the pack close in
    if(m.bank!==lake.a){m.bank=lake.a;m.bankT=G.time;}
    if((near<8||q<0.7)&&G.time-m.bankT<5){const c=G.time*1.5+p.idx*2;return go(G,p,lake.a-46+Math.cos(c)*24,t.y*0.4+(root.roadLineY?root.roadLineY(lake.a):t.y)*0.6+Math.sin(c)*36);}
  }
  return go(G,p,t.x,t.y,0.5);
};
// FREE: cut a ring through the crystal round a grave; a friend cuts it from the other side
V.free=function(G,p,m,o){
  const R=G.road,L=alive(G),n=L.length,r=rank(G,p),pairUp=o.style==='verb',T=(R.targets||[]).filter(t=>!t.done&&t.x>p.x-140).sort((a,b)=>hyp(a.x-p.x,a.y-p.y)-hyp(b.x-p.x,b.y-p.y));
  if(!T.length)return go(G,p,R.goal.x,R.goal.y);
  if(m.free&&T.every(t=>t.x!==m.free))m.free=null;
  let t=m.free&&T.find(t=>t.x===m.free);if(!t){t=T[Math.min(pairUp?r>>1:r,T.length-1)];if(hyp(t.x-p.x,t.y-p.y)<150)m.free=t.x;}
  const a=Math.atan2(p.y-t.y,p.x-t.x),d=hyp(p.x-t.x,p.y-t.y),dir=pairUp&&n>1&&(r&1)?-1:1,wall=R.push[p.idx].at?1:0,k=dodge(G,p,22),c=wall?0.12:0.55;
  const want=t.r+3,b=d>want+12?a:a+dir*0.5,x=t.x+Math.cos(b)*want-p.x,y=t.y+Math.sin(b)*want-p.y,l=hyp(x,y)||1;
  return clampLen(x/l+k.x*c,y/l+k.y*c,1);
};
// GATE: hold the plate while the pack comes in, then run the other lane's gate and let it fall on them.
// With a friend: a plate each, both gates up, both run.
V.gate=function(G,p,m,o){
  const R=G.road,L=R.locks.find(l=>l.x>p.x-4),r=rank(G,p),n=alive(G).length;
  const old=R.locks.find(l=>p.x>l.x&&p.x<l.x+70&&l.gates.some(g=>g.up&&Math.abs(g.y-p.y)<50));
  if(old)return go(G,p,old.x+62,p.y,0.8); // wait for it to come down on them
  if(!L||L.x-p.x>330){const x=L?L.x:R.goal.x;return go(G,p,x,root.roadLineY?root.roadLineY(p.x+80):R.goal.y);}
  if(m.lock!==L.x){m.lock=L.x;m.t0=0;m.run=0;}
  const i=n>1&&o.style==='verb'?r&1:(m.side==null?(m.side=p.y<L.y?0:1):m.side),s=L.plates[i],near=G.enemies.filter(e=>!e.dead&&hyp(e.x-p.x,e.y-p.y)<120).length;
  const both=n>1&&o.style==='verb',g=L.gates[both?i:1-i];
  if(m.run){if(!g.up&&p.x<L.x-18){m.run=0;m.t0=G.time;}else return go(G,p,Math.abs(p.y-g.y)>14?L.x-40:L.x+50,g.y,0.25);}
  if(both&&p.x>s.x-20&&G.players.some(q=>q!==p&&!q.dead&&q.x>s.x+24)){if(g.up){m.run=1;return go(G,p,L.x+50,s.y,0.25);}return go(G,p,Math.abs(p.y-s.y)>12&&p.x<L.x-30?L.x-34:L.x+40,s.y,0.1);} // they are off: now, or shoulder it open
  if(hyp(p.x-s.x,p.y-s.y)>12)return go(G,p,p.x<L.x-250&&Math.abs(p.y-s.y)>14?p.x+30:s.x,s.y,0.4);
  if(!m.t0)m.t0=G.time;
  const ready=both?L.plates.every(q=>q.on):true;
  if(ready&&!m.rdy)m.rdy=G.time;if(!ready)m.rdy=0;
  if(both?m.rdy&&(near>=6||G.time-m.rdy>3):(near>=7||G.time-m.t0>4)){m.run=1;m.rdy=0;}
  return go(G,p,s.x,s.y,0.15);
};
// RUN: ahead of the magma: both stones of a dam (one each, or one after the other), then on
V.run=function(G,p,m,o){
  const R=G.road,L=alive(G),r=rank(G,p),d=R.dams.find(d=>!d.done&&!d.lost&&d.x>p.x-60),wall=R.push[p.idx].at?1:0,a=dodge(G,p,22);
  let x=R.goal.x,y=root.roadLineY?root.roadLineY(p.x+60):p.y;
  if(d&&d.x-p.x<200&&R.tide&&d.x-R.tide.x>34){
    const k=L.length>1&&o.style==='verb'?r&1:d.s[0]>0?1:d.s[1]>0?0:(p.y<d.y?0:1);
    if(!(d.s[k]>1.5)||L.length>1){x=d.x;y=d.y+(k?58:-58);}
  }else x=p.x+80;
  const dx=x-p.x,dy=y-p.y,l=hyp(dx,dy)||1,c=wall?0.1:0.7;return clampLen((wall?Math.sign(dx):dx/l)+a.x*c,(wall?dy/l*0.4:dy/l)+a.y*c,1);
};
// KITE: the old way, for comparison: circle, drift along the road, ignore every place's verb
V.kite=function(G,p,m){
  const R=G.road,L=alive(G);
  if(m.kx==null||Math.abs(m.kx-p.x)>260){m.kx=p.x;}
  const lead=L[0]===p?m:null;if(lead)R._kiteX=m.kx=m.kx+0.36;const ax=(lead?m.kx:(R._kiteX||m.kx));
  const c=G.time*1.25+p.idx*TAU/Math.max(1,L.length);
  return go(G,p,ax+Math.cos(c)*62,(R.goal?R.goal.y:p.y)*0+(root.roadLineY?root.roadLineY(ax):0)+Math.sin(c)*52,1);
};
V.walk=function(G,p){return go(G,p,G.road.goal.x,G.road.goal.y);};
// SLAGMAW: out of the orange disc, into the pale one, round him the rest of the time; the verb bot also
// shuts graves while they feed him and rests on the islands when the floor goes
V.boss=function(G,p,m,o){
  const b=G.boss,R=G.road;if(!b||!G.arena)return {x:0,y:0};
  const w=V.bossWant(G,p,m,o);return steer(G,p,w.x,w.y,w.k);
};
// where he wants to be; steer() finds the way there
V.bossWant=function(G,p,m,o){
  if(G.road.boss&&G.road.boss.pyr)return V.pyrWant(G,p,m,o);
  const b=G.boss,R=G.road,A=G.arena,verb=o.style!=='kite'&&o.style!=='walk',W=(x,y,k)=>({x,y,k:k||1}),a=b.ai||{};
  const safe=G.fx.find(f=>f.kind==='safe'&&f.t>0&&f.boss===b);
  if(safe)return W(safe.x+(p.x-safe.x)*0.3,safe.y+(p.y-safe.y)*0.3,2.5); // the pale disc: go in
  if(a.cast==='ring'&&a.ringDir<0){const t=Math.atan2(p.y-b.y,p.x-b.x),r=(a.ringR||72)+26;return W(b.x+Math.cos(t)*r,b.y+Math.sin(t)*r,2);} // the wall comes in: be outside it
  if(G.fx.some(f=>f.kind==='mark'&&f.p===p&&f.t>0)){
    const z=(R.braz||[]).slice().sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0];if(verb&&z)return W(z.x+(p.idx&1?14:-14),z.y+10,1.2); // to a brazier: lit, it drinks the brand; cold, the brand lights it
    const t=Math.atan2(p.y-A.y,p.x-A.x);return W(A.x+Math.cos(t)*A.w*0.42,A.y+Math.sin(t)*A.h*0.40);} // carry the brand to the rim
  if(verb&&R.lines&&b.phase>1){
    const L=R.graves.filter(g=>!g.done).sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y));
    if(L.length){const t=L[o.style==='verb'?0:Math.min(rank(G,p),L.length-1)],g=Math.atan2(p.y-t.y,p.x-t.x),D=hyp(p.x-t.x,p.y-t.y),dir=(rank(G,p)&1)?-1:1;
      if(D>84)return W(t.x,t.y);return W(t.x+Math.cos(g+dir*0.6)*(t.r+5),t.y+Math.sin(g+dir*0.6)*(t.r+5),1.3);}}
  if(verb&&R.flood){
    const L=R.piers.filter(q=>q.done).sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y)),q=L.find(q=>hyp(q.x-b.x,q.y-b.y)>95);
    if(q)return W(q.x,q.y,0.8);
    const u=R.piers.filter(q=>!q.done).sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0];
    if(u&&hyp(u.x-b.x,u.y-b.y)>70){if(hyp(p.x-u.x,p.y-u.y)>u.r)return W(u.x,u.y);const g=Math.atan2(p.y-u.y,p.x-u.x)+0.8;return W(u.x+Math.cos(g)*19,u.y+Math.sin(g)*19,1.2);}}
  // a spire is brought down by leaning on it
  if(verb&&(b.phase>1||hyp(p.x-b.x,p.y-b.y)>120)){const q=(R.spires||[]).filter(s=>!s.done&&hyp(s.x-b.x,s.y-b.y)>70).sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0];if(q&&hyp(q.x-p.x,q.y-p.y)<190)return W(q.x,q.y,1.4);}
  const t=Math.atan2(p.y-b.y,p.x-b.x)+0.4*(p.idx&1?-1:1),r=o.range||(b.phase===1?100:125);
  return W(Math.max(A.x-A.w/2+30,Math.min(A.x+A.w/2-30,b.x+Math.cos(t)*r)),Math.max(A.y-A.h/2+30,Math.min(A.y+A.h/2-30,b.y+Math.sin(t)*r)));
};
// PYRAXIS: behind a pillar when the heart melts, to a cold spot with the brand, into a gap of the tide;
// the verb bot also finishes what was skipped and steps on the plates when he stands on their line
V.pyrWant=function(G,p,m,o){
  const b=G.boss,R=G.road,A=G.arena,verb=o.style!=='kite'&&o.style!=='walk',W=(x,y,k)=>({x,y,k:k||1}),a=b.ai||{},near=L=>L.slice().sort((q,c)=>hyp(q.x-p.x,q.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0],r=rank(G,p);
  if(a.cast==='meltdown'||b.phase===3&&a.meltT<2.6){
    const q=near(R.pg),d=hyp(q.x-b.x,q.y-b.y)||1,ux=(q.x-b.x)/d,uy=(q.y-b.y)/d,al=(p.x-q.x)*ux+(p.y-q.y)*uy,ac=-(p.x-q.x)*uy+(p.y-q.y)*ux; // round its shoulder, then into the shadow
    if(al<14&&Math.abs(ac)<34){const c=ac<0?-38:38;return W(q.x-uy*c,q.y+ux*c,4);}
    return al<14?W(q.x+ux*26-uy*(ac<0?-32:32),q.y+uy*26+ux*(ac<0?-32:32),4):W(q.x+ux*34,q.y+uy*34,4);}
  const cold=G.fx.filter(f=>f.kind==='safe'&&f.t>1),mk=G.fx.find(f=>f.kind==='mark'&&f.t>0&&!f.fizzled);
  if(mk&&mk.p===p&&cold.length){const s=near(cold);return W(s.x,s.y,2.5);}
  if(mk&&mk.p!==p&&!mk.p.dead&&mk.t<2.2&&!cold.some(f=>hyp(f.x-mk.p.x,f.y-mk.p.y)<f.r+60))return W(mk.p.x+(r&1?16:-16),mk.p.y+8,1.6);
  if(a.tide&&(a.tide.dir>0?p.x>a.tide.x-20:p.x<a.tide.x+20)){const g=a.tide.gaps.map(y=>({x:p.x,y:y*16+8})).sort((q,c)=>Math.abs(q.y-p.y)-Math.abs(c.y-p.y))[0],s=near(cold);
    if(s&&hyp(s.x-p.x,s.y-p.y)<Math.abs(g.y-p.y))return W(s.x,s.y,2.5);return W(p.x,g.y,2.5);}
  const far=q=>hyp(q.x-b.x,q.y-b.y)>58;
  if(verb){
    const T=[];
    for(const q of R.pw)if(!q.done)T.push({k:'w',q,x:q.x,y:q.y,c:40});
    for(const q of R.graves)if(!q.done)T.push({k:'g',q,x:q.x,y:q.y,c:60});
    for(const q of R.pg)if(!q.done)T.push({k:'p',q,x:q.sx,y:q.sy,c:0});
    for(const q of R.pd)if(!q.done)T.push({k:"d",q,x:q.x,y:q.y,c:20});
    let j=m.job&&T.find(t=>t.q===m.job);
    if(!j&&T.length){const taken=(R._jobs||(R._jobs=[]));T.sort((u,v)=>hyp(u.x-p.x,u.y-p.y)+u.c-hyp(v.x-p.x,v.y-p.y)-v.c);j=T.find(t=>far(t)&&!taken.some((q,i)=>i!==p.idx&&q===t.q))||T[0];m.job=taken[p.idx]=j.q;}
    if(!j&&R._jobs)R._jobs[p.idx]=null;
    if(j){const q=j.q;
      if(j.k==='p')return W(j.x,j.y,1.1);
      if(j.k==='w'){if(R.chill[p.idx].q>0)return W(q.x,q.y,1.1);const s=a.fontRef&&a.fontRef.t>1?a.fontRef:null;if(s)return W(s.x,s.y,1.1);}
      if(j.k==='d'){const i=q.s[0]>0?1:q.s[1]>0?0:p.y<q.y?0:1;return W(q.x,q.y+(i?30:-30),1.1);}
      if(j.k==='g'){const g=Math.atan2(p.y-q.y,p.x-q.x),D=hyp(p.x-q.x,p.y-q.y),dir=r&1?-1:1;if(D>84)return W(q.x,q.y);return W(q.x+Math.cos(g+dir*0.6)*(q.r+5),q.y+Math.sin(g+dir*0.6)*(q.r+5),1.3);}
    }
    // plates: only when he stands on the line
    const L=R.pg.filter((q,i)=>{if(!q.done||q.cd>0||q.on)return false;const t=R.pg[3-i],dx=t.x-q.x,dy=t.y-q.y,u=((b.x-q.x)*dx+(b.y-q.y)*dy)/(dx*dx+dy*dy);return u>0&&u<1&&hyp(b.x-q.x-dx*u,b.y-q.y-dy*u)<b.r+6;}).map(q=>({x:q.sx,y:q.sy}));
    const s=near(L);if(s&&hyp(s.x-p.x,s.y-p.y)<240)return W(s.x,s.y,1);
  }
  const t=Math.atan2(p.y-b.y,p.x-b.x)+0.4*(p.idx&1?-1:1),R0=o.range||110;
  return W(Math.max(A.x-A.w/2+30,Math.min(A.x+A.w/2-30,b.x+Math.cos(t)*R0)),Math.max(A.y-A.h/2+30,Math.min(A.y+A.h/2-30,b.y+Math.sin(t)*R0*0.8)));
};
// one step of looking ahead: try sixteen ways and standing still, price what each runs into over half a second
function steer(G,p,tx,ty,k){
  const A=G.arena,R=G.road,cx=Math.floor,lava=G.lava,sp=80;let best=null,bs=1e9;
  const pools=G.fx.filter(f=>f.t>0&&f.ground&&f.own==null&&(f.kind==='pool'||f.kind==='tel'||f.kind==='met'||f.kind==='vent')),rings=G.fx.filter(f=>f.kind==='ring'&&f.t>0&&f.pct>0);
  // his hammer remembers where people stood when he raised it: three blows, half a second apart
  const bo=G.boss,bm=bo&&bo.ai&&bo.ai.smashMarks;if(bm&&bm!==R._sm){R._sm=bm;R._smT=G.time;}
  const SM=R._sm&&G.time-R._smT<3.4?R._sm.map((q,i)=>({x:q.x,y:q.y,at:R._smT+1.5+i*0.5+0.35})).filter(q=>q.at>G.time):[];
  const E=G.enemies.filter(e=>!e.dead&&!e.noTouch&&hyp(e.x-p.x,e.y-p.y)<90),S=G.ebullets.filter(b=>hyp(b.x-p.x,b.y-p.y)<110);
  const d0=hyp(tx-p.x,ty-p.y);
  for(let i=0;i<=16;i++){
    const ux=i<16?Math.cos(i*TAU/16):0,uy=i<16?Math.sin(i*TAU/16):0;let c=0;
    for(const t of [0.12,0.28,0.5]){
      const x=p.x+ux*sp*t,y=p.y+uy*sp*t,w=1.4-t;
      if(A&&(Math.abs(x-A.x)>A.w/2-14||Math.abs(y-A.y)>A.h/2-14))c+=3*w;
      for(const f of pools){const d=hyp(x-f.x,y-f.y);if(d<f.r+7)c+=w*(f.kind==='pool'?2.2:3)*(1.2-0.5*d/f.r);}
      for(const e of E){const ex=e.x+(e.vx||0)*0,d=hyp(x-ex,y-e.y)-(e.r||5)-5;if(d<14)c+=w*(e.boss?4:1.6)*(1-Math.max(0,d)/14);}
      for(const b of S){const d=hyp(x-b.x-b.vx*t,y-b.y-b.vy*t);if(d<13)c+=w*1.8*(1-d/16);}
      for(const L of R.tells||[]){const dx=L.x2-L.x1,dy=L.y2-L.y1,q=Math.max(0,Math.min(1,((x-L.x1)*dx+(y-L.y1)*dy)/(dx*dx+dy*dy||1))),d=hyp(x-L.x1-dx*q,y-L.y1-dy*q);if(d<L.w+9)c+=w*2.6*(1.3-0.6*d/(L.w+9));}
      for(const q of SM){const d=hyp(x-q.x,y-q.y);if(d<70)c+=w*2.2*(1.2-0.5*d/62);}
      for(const s of R.stalk||[]){const d=hyp(x-s.x,y-s.y);if(d<44)c+=w*2.4*(1-d/50);}
      for(const f of R.whirl||[]){const d=hyp(x-f.x,y-f.y);if(d<70)c+=w*1.6*(1-d/80);}
      if(G.creep&&G.creep.has(cx(x/16)+','+cx(y/16)))c+=1.6*w;
      if(R.stone&&R.stone.size&&[-6,6].some(a=>[-6,6].some(b=>R.stone.has(cx((x+a)/16)+','+cx((y+b)/16)))))c+=3.5*w;
      for(const f of rings){const r=f.dir<0?f.rmax-(f.dur-f.t+t)*f.spd:(f.dur-f.t+t)*f.spd,d=Math.abs(hyp(x-f.x,y-f.y)-r);if(r>0&&d<f.w+5)c+=w*2.5;}
      if(lava&&i===16&&lava.has(cx(x/16)+','+cx(y/16))&&!R.piers.some(q=>q.done&&hyp(q.x-x,q.y-y)<q.r-6))c+=1.5*w;
    }
    c+=(hyp(tx-p.x-ux*20,ty-p.y-uy*20)-d0)/20*0.7*(k||1);
    if(c<bs){bs=c;best=[ux,uy];}
  }
  return d0<5&&bs>-0.2&&best&&!(best[0]||best[1])?{x:0,y:0}:{x:best[0],y:best[1]};
}
function play(G,p,m,o){
  o=o||{style:'verb'};const R=G.road;if(!R||p.dead)return {x:0,y:0};
  const down=G.players.find(q=>q.dead);
  if(down&&!p.dead&&alive(G).sort((a,b)=>hyp(a.x-down.x,a.y-down.y)-hyp(b.x-down.x,b.y-down.y))[0]===p&&hyp(down.x-p.x,down.y-p.y)<220)return go(G,p,down.x,down.y,0.35);
  // an ordinary player: decides three times a second, and holds the stick until then
  if(o.slow&&G.waveState==='boss'){if(!m.held||G.time>=m.heldT){m.held=V.boss(G,p,m,o);m.heldT=G.time+0.33;}return m.held;}
  if(G.waveState==='boss')return V.boss(G,p,m,o);
  // somebody who has not seen what the plates are for: a gate in the way gets leaned on
  if(R.place==='gates'&&(o.style==='kite'||o.style==='walk')){const l=R.locks.find(l=>l.x>p.x-24&&l.x-p.x<100);if(l){const g=Math.abs(p.y-l.gates[0].y)<Math.abs(p.y-l.gates[1].y)?l.gates[0]:l.gates[1];return go(G,p,Math.abs(p.y-g.y)>12&&p.x<l.x-20?l.x-34:l.x+40,g.y,0.15);}}
  if(o.style==='kite'&&R.place!=='slagmaw'&&R.place!=='pyraxis')return V.kite(G,p,m);
  if(o.style==='walk'||!R.hint||!V[R.hint])return V.walk(G,p,m);
  return V[R.hint](G,p,m,o);
}
root.ROADBOTS={play,verbs:V,dodge};
})(typeof globalThis!=='undefined'?globalThis:this);
