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
  const verb=o.style!=='kite'&&o.style!=='walk',d=hyp(p.x-b.x,p.y-b.y),A=G.arena;
  for(const f of G.fx)if(f.kind==='tel'&&f.t>0&&hyp(p.x-f.x,p.y-f.y)<f.r+14){
    let ux=(p.x-f.x),uy=(p.y-f.y);const l=hyp(ux,uy)||1;ux/=l;uy/=l;
    if(Math.abs(p.x+ux*40-A.x)>A.w/2-12){ux*=0.2;uy=uy||1;}if(Math.abs(p.y+uy*40-A.y)>A.h/2-12){uy*=0.2;ux=ux||1;}
    return clampLen(ux*3,uy*3,1);}
  const s=G.fx.find(f=>f.kind==='safe'&&f.t>0&&f.boss===b);
  if(s&&b.ai&&b.ai.cast==='ring'||s&&b.ai&&b.ai.ringSafeT>0){if(hyp(p.x-s.x,p.y-s.y)>s.r-16)return go(G,p,s.x,s.y,0.2);if(!R.flood)return {x:0,y:0};}
  if(verb&&R.lines){const L=R.graves.filter(g=>!g.done).sort((a,c)=>hyp(a.x-p.x,a.y-p.y)-hyp(c.x-p.x,c.y-p.y));
    if(L.length&&b.phase===2){const t=L[Math.min(rank(G,p)>>1,L.length-1)],a=Math.atan2(p.y-t.y,p.x-t.x),D=hyp(p.x-t.x,p.y-t.y),dir=(rank(G,p)&1)?-1:1;
      if(D>80)return go(G,p,t.x,t.y);return go(G,p,t.x+Math.cos(a+dir*0.5)*(t.r+4),t.y+Math.sin(a+dir*0.5)*(t.r+4),0.5);}}
  if(verb&&R.flood){const L=R.piers.filter(q=>q.done).sort((a,c)=>hyp(a.x-p.x,a.y-p.y)-hyp(c.x-p.x,c.y-p.y));
    const q=L.find(q=>hyp(q.x-b.x,q.y-b.y)>75);if(q){if(hyp(p.x-q.x,p.y-q.y)>q.r-14)return go(G,p,q.x,q.y,0.6);const v=dodge(G,p,26);return clampLen(v.x,v.y,1);}}
  const a=Math.atan2(p.y-b.y,p.x-b.x)+0.4*(p.idx&1?-1:1),r=o.range||96;
  let tx=b.x+Math.cos(a)*r,ty=b.y+Math.sin(a)*r;
  tx=Math.max(A.x-A.w/2+30,Math.min(A.x+A.w/2-30,tx));ty=Math.max(A.y-A.h/2+30,Math.min(A.y+A.h/2-30,ty));
  return go(G,p,tx,ty);
};
function play(G,p,m,o){
  o=o||{style:'verb'};const R=G.road;if(!R||p.dead)return {x:0,y:0};
  const down=G.players.find(q=>q.dead);
  if(down&&!p.dead&&alive(G).sort((a,b)=>hyp(a.x-down.x,a.y-down.y)-hyp(b.x-down.x,b.y-down.y))[0]===p&&hyp(down.x-p.x,down.y-p.y)<220)return go(G,p,down.x,down.y,0.35);
  if(G.waveState==='boss')return V.boss(G,p,m,o);
  if(o.style==='kite'&&R.place!=='slagmaw')return V.kite(G,p,m);
  if(o.style==='walk'||!R.hint||!V[R.hint])return V.walk(G,p,m);
  return V[R.hint](G,p,m,o);
}
root.ROADBOTS={play,verbs:V,dodge};
})(typeof globalThis!=='undefined'?globalThis:this);
