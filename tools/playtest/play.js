'use strict';
// ============================================================
// PLAYTEST OVERLAY — one thumb, computer friends, ready-made starts.
// Runs after the game script in the same page (see build.mjs) and reaches it only
// through its own names: the thumb and the friends are ordinary gamepads returned
// by pollPads(), every start goes through joinPlayer / startRun / nextWave /
// grantLevels / applyOffer. Paths, bosses and spells are read from the game's
// tables, so nothing here changes when more of them land.
// ============================================================
const PT={
  view:{x:0,y:0,w:240,h:400}, zoomK:1, frozen:true, screen:'start', errors:[],
  mates:2, at:0, did:{on:-1}, cutT:-9, muted:false, pulse:0, stick:{x:0,y:0,id:null,ox:0,oy:0}, plan:{}, last:null, feed:[],
  myPath:null, power:0, q:0, idleMs:16.7, gapMs:16.7, busyMs:0
};
const ptL=(en,es)=>LANG==='es'?es:en;
try{if(!localStorage.getItem('ph_lang')&&/^es/i.test(navigator.language||''))LANG='es';}catch(e){}

// ---------- pads: the thumb, the keyboard and any real pad are ONE player ----------
function ptPad(index){return {index,connected:true,mapping:'standard',axes:[0,0],buttons:Array.from({length:21},()=>({pressed:false}))};}
const ptMe=ptPad('me'),ptBots=[0,1,2].map(i=>Object.assign(ptPad('bot'+i),{ai:{t:i*3,dir:i%2?1:-1,lx:0,ly:0,stuck:0,mx:0,my:0,slot:i}}));
let ptMates=[],ptEsc=false;
pollPads=function(){
  const b=ptMe.buttons,k=keyboardPad();let x=PT.stick.x,y=PT.stick.y,start=k.buttons[9].pressed;
  for(let i=0;i<21;i++)b[i].pressed=k.buttons[i].pressed;
  let real=[];try{real=navigator.getGamepads?navigator.getGamepads():[];}catch(e){}
  for(const p of real){
    if(!p||!p.connected)continue;
    for(let i=0;i<p.buttons.length&&i<17;i++)if(p.buttons[i].pressed)b[i].pressed=true;
    if(p.buttons[9]&&p.buttons[9].pressed)start=true;
    if(!x&&!y&&Math.hypot(p.axes[0]||0,p.axes[1]||0)>0.25){x=p.axes[0];y=p.axes[1];}
  }
  b[8].pressed=b[9].pressed=b[20].pressed=false; // pause and language live in the overlay's own menu
  if(PT.pulse>0)b[0].pressed=true;
  if(start&&!ptEsc)ptToggleMenu();
  ptEsc=start;
  ptMe.axes[0]=x;ptMe.axes[1]=y;
  return [ptMe,...ptMates];
};

// ---------- the window on the world ----------
// World units across the short side: open ground, THE ROAD, a boss arena. Upright this is about as
// close as it goes: narrower, and friends and the boss's own body start to fall off the sides.
PT.zoom={tall:[165,180,215],wide:[175,185,215]};PT.lean=0.32;
// The game's own camera stays TV-shaped (SIM_ASPECT): it owns the leash, the spawns and
// the arenas. What the phone shows is a second camera that follows you, and that one is
// put in place only while drawing.
function ptMode(){return isCampaign()&&(G.arena||G.camLock)?'arena':'open';}
function ptViewTick(dt){
  const W=innerWidth,H=innerHeight,v=PT.view,arena=ptMode()==='arena';
  // world units across the short side of the screen
  const road=G.road&&!arena?G.road.goal:null,tz=road&&ptPlace().zoom,want=tz?tz[W<H?'tall':'wide']:PT.zoom[W<H?'tall':'wide'][arena?2:road?1:0];
  PT.zoomK+=(want-PT.zoomK)*Math.min(1,PT.zoomK<100?1:dt*2.5);
  let s=Math.min(W,H)/PT.zoomK; // css px per world unit
  s=Math.min(s,3.4);
  v.w=W/s;v.h=H/s;v.s=s;
  const me=G.players[0];if(!me)return;
  let t=me;if(me.dead){const a=G.players.filter(p=>!p.dead);if(a.length)t=a.reduce((m,p)=>dist2(p.x,p.y,me.x,me.y)<dist2(m.x,m.y,me.x,me.y)?p:m);}
  let x=t.x,y=t.y;
  const A=G.arena||G.camLock,B=G.boss&&!G.boss.dead?G.boss:null;
  if(road){ // look ahead down THE ROAD: the light, or the grave you are walking round
    const dx=road.x-x,dy=road.y-y,d=Math.hypot(dx,dy)||1,k=Math.min(1,d/160);let ax=dx/d*v.w*0.2*k;
    const T=G.road.tide;if(T){const b=me.x-T.x;ax=Math.min(v.w*0.2,Math.max(v.w*0.05,v.w/2-16-b)+v.w*0.13*clamp((b-v.w*0.45-10)/40,0,1));} // the climb: as much ahead as fits with the fire still in the picture
    x+=ax;y+=dy/d*v.h*0.1*k;
  }
  if(arena&&A){
    if(B){ // lean toward the boss, never so far that you leave your own screen
      x+=clamp((B.x-x)*0.5,-v.w*PT.lean,v.w*PT.lean);y+=clamp((B.y-y)*0.45,-v.h*0.2,v.h*0.2);
    }
    const mx=Math.max(0,A.w/2-v.w/2+24),my=Math.max(0,A.h/2-v.h/2+24);
    // the bars at the top cover part of an upright screen: let the view rise past the arena's edge
    const pad=(H>W?150+ptInset.t:64)/s;
    x=clamp(x,A.x-mx,A.x+mx);y=clamp(y-pad*0.4,A.y-my-pad,A.y+my);
  }
  const k=PT.snap?1:Math.min(1,dt*(arena?4:7));PT.snap=false;
  v.x+=(x-v.x)*k;v.y+=(y-v.y)*k;
}
const ptRender0=render;
render=function(){
  if(PT.screen==='start'||PT.screen==='path'||PT.screen==='boss'){if(PT.still++%40)return;} // a still picture behind the menu
  if((PT.screen==='pause'||PT.screen==='end')&&PT.still++%15)return;
  const c=G.cam,all=G.particles,thin=PT.q>0&&all.length>220;G.cam=PT.view;
  if(thin)G.particles=all.filter((p,i)=>i&1);
  const n=G.particles.length;
  for(const t of G.texts)if(t.big&&!t.pt){t.pt=1;t.size=(t.size||7)*0.72;} // the closer camera blows the numbers up too
  try{ptRender0();}finally{G.cam=c;if(thin){for(let i=n;i<G.particles.length;i++)all.push(G.particles[i]);G.particles=all;}}
};
// foes walk in from outside BOTH cameras, or a tall phone would see them appear
const ptSpawn0=spawnPoint;
spawnPoint=function(){
  const c=G.cam,v=PT.view;if(G.arena)return ptSpawn0();
  G.cam={x:c.x,y:c.y,w:2*Math.max(c.w/2,Math.abs(v.x-c.x)+v.w/2-14),h:2*Math.max(c.h/2,Math.abs(v.y-c.y)+v.h/2-14)};
  try{return ptSpawn0();}finally{G.cam=c;}
};
if(typeof roadSpawnPt!=='undefined'){
  const road0=roadSpawnPt;
  roadSpawnPt=function(){
    const q=road0(),v=PT.view;if(!q||Math.abs(q.x-v.x)>v.w/2+12||Math.abs(q.y-v.y)>v.h/2+12)return q;
    const a=Math.atan2(q.y-v.y,q.x-v.x),k=Math.min((v.w/2+20)/Math.max(0.001,Math.abs(Math.cos(a))),(v.h/2+20)/Math.max(0.001,Math.abs(Math.sin(a)))),x=v.x+Math.cos(a)*k,y=v.y+Math.sin(a)*k;
    return solidAt(x,y)||roadMolten(x,y)||G.road.tide&&x<G.road.tide.x+40?null:{x,y};
  };
}
// The game's rule is that spells only reach what is on the screen (0.55 of the TV frame's
// height). A phone held upright is narrower than that, so in the open the reach is cut to about what it shows
const ptNearest0=nearestEnemy;
nearestEnemy=function(x,y,maxR){return ptNearest0(x,y,G.aimScale&&!G.arena?Math.min(maxR,118/G.aimScale):maxR);};
// screen buffer: css px times PT.res, lowered by the frame governor
PT.res=Math.min(window.devicePixelRatio||1,2);
resize=function(){
  screenC.width=Math.max(1,Math.floor(innerWidth*PT.res));screenC.height=Math.max(1,Math.floor(innerHeight*PT.res));PT.still=0;
};
addEventListener('resize',()=>resize());addEventListener('orientationchange',()=>setTimeout(()=>resize(),250));resize();
// If the picture cannot keep up, drop quality in steps: first the halos of the smallest sparks
// (they are stamped last), then the light layer, a quarter to a third of the drawing (cost.mjs). A phone that caps ALL pages at 30 (low power mode)
// shows the same gap on the idle menu, and then there is nothing to win.
const PT_STEPS=[()=>{LIGHT_MAX=160;},()=>{LIGHT_ON=false;},()=>{PT.res=Math.min(PT.res,1.5);resize();},()=>{PT.res=1;DEN=1;autoDropped=true;chunkCanvases.clear();resize();}];
let ptHot=0,ptPrev=0;
function ptGovern(){
  const now=performance.now(),gap=now-ptPrev;ptPrev=now;
  if(gap>200||gap<=0)return;
  if(PT.frozen){PT.idleMs+=(gap-PT.idleMs)*0.05;ptHot=0;return;}
  PT.gapMs+=(gap-PT.gapMs)*0.04;
  ptHot=PT.gapMs>Math.max(24,PT.idleMs*1.35)?ptHot+gap:Math.max(0,ptHot-gap);
  if(ptHot>2200&&PT.q<PT_STEPS.length){PT_STEPS[PT.q++]();ptHot=-1500;}
}

// ---------- HUD in screen pixels (the TV one is 4 px tall on a phone) ----------
let ptInset={t:0,r:0,b:0,l:0};
function ptReadInset(){
  const d=document.createElement('div');d.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(d);const c=getComputedStyle(d);ptInset={t:parseFloat(c.paddingTop)||0,r:parseFloat(c.paddingRight)||0,b:parseFloat(c.paddingBottom)||0,l:parseFloat(c.paddingLeft)||0};d.remove();
}
addEventListener('resize',ptReadInset);ptReadInset();
const ptFeed=(str,col)=>{PT.feed.push({str,col,t:5});if(PT.feed.length>4)PT.feed.shift();};
function ptLine(g,str,x,y,size,col,maxW,align){ // one shadowed line that always fits its width
  str=tr(String(str));let s=size;while(s>9&&uiTextW(str,s)>maxW)s--;
  g.font='bold '+s+'px "Courier New",monospace';g.textAlign=align||'center';g.textBaseline='top';
  g.fillStyle='rgba(0,0,0,0.75)';g.fillText(str,x+1,y+1);g.fillStyle=col;g.fillText(str,x,y);return s;
}
function ptWrap(g,str,x,y,size,col,maxW,lines,back){
  const f=fitText(tr(String(str)),maxW,size,lines||2,10);
  if(back){const w=Math.max(...f.lines.map(l=>uiTextW(l,f.size)))+12;g.fillStyle='rgba(18,12,24,0.55)';g.fillRect(x-w/2,y-2,w,f.lines.length*(f.size+3)+1);}
  f.lines.forEach((l,i)=>ptLine(g,l,x,y+i*(f.size+3),f.size,col,maxW));return f.lines.length*(f.size+3);
}
const ptWhere=()=>G.road?tr(ROAD_PLACES[G.road.pi].name):G.mode==='endless'?ptL('HORDE','HORDA'):tr((G.mode==='rush'?'BOSS ':'WAVE ')+G.wave+'/'+waveCount());
renderHUD=function(){
  const g=sctx,W=innerWidth,H=innerHeight,I=ptInset,tall=H>W;
  g.save();g.setTransform(screenC.width/W,0,0,screenC.height/H,0,0);
  const cx=W/2,barW=Math.min(300,W-124-I.l-I.r);let y=I.t+8;
  g.fillStyle='rgba(18,12,24,0.62)';g.fillRect(cx-barW/2-6,y-2,barW+12,40);
  // wave and clock
  const boss=isBossWave(G.wave);
  const label=ptWhere();
  text(g,label,cx-barW/2,y+1,14,boss?'#ff5a5a':'#ffe94a');text(g,fmtTime(G.time),cx+barW/2,y+1,14,'#fff','right');
  // level bar
  const bk=bankedLevels(),lv=tr('LV '+G.level),lw=uiTextW(lv,12)+6;
  g.fillStyle='#2a1b42';g.fillRect(cx-barW/2,y+22,barW-lw,8);
  g.fillStyle=bk.banked?'#ffd23e':'#a76bff';g.fillRect(cx-barW/2,y+22,(barW-lw)*bk.frac,8);
  text(g,lv,cx+barW/2,y+20,12,'#c9a4ff','right');
  y+=42;
  if(bk.banked>0&&G.mode==='classic')y+=ptWrap(g,ptL('+'+bk.banked+' LEVEL-UP'+(bk.banked>1?'S':'')+' AFTER THE WAVE','+'+bk.banked+' MEJORA'+(bk.banked>1?'S':'')+' TRAS LA OLEADA'),cx,y,12,'#ffd23e',W-24,1,1);
  if(G.road){
    const P=ptPlace(),L=P.list&&G.waveState==='fight'?P.list(G.road):null;
    if(L)y+=ptWrap(g,ptL(...P.count)+L.filter(q=>q.done).length+'/'+L.length,cx,y,12,'#fff2c0',W-24,1,1);
  }else if(isCampaign()&&G.waveState==='fight'){
    if(G.objective)y+=ptWrap(g,G.objective,cx,y,12,G.objectiveCol||'#57e86b',Math.min(420,W-24),2,1);
    y+=ptWrap(g,((G.waveQuota-G.waveSpawned)+G.enemies.length)+' LEFT',cx,y,12,'#d8c9a3',W-24,1,1);
  }else if(G.waveState==='inter'){
    const nd=G.wave<waveCount()?waveDef(G.wave+1):null,ek=nd&&(nd.pattern||nd.event);
    y+=ptWrap(g,tr((G.mode==='rush'?'NEXT BOSS IN ':'NEXT WAVE IN ')+Math.max(0,Math.ceil(G.interLen-G.waveT))),cx,y,13,'#57e86b',W-24,1,1);
    if(ek&&G.mode==='classic')y+=ptWrap(g,PATTERN_NAMES[ek],cx,y,13,'#39d5ff',W-24,1,1);
  }else if(G.waveState==='descent')y+=ptWrap(g,G.descent&&G.descent.dir==='up'?'ASCENDING...':'DESCENDING...',cx,y,13,'#ff9a4a',W-24,1,1);
  const b=G.boss&&!G.boss.dead?G.boss:null;
  if(b){
    const bw=Math.min(420,W-(tall?32:360)),x0=cx-bw/2,col=b.barCol||'#e33';y+=4;
    ptLine(g,b.name||'BOSS',cx,y,13,col,bw);y+=16;
    g.fillStyle='rgba(0,0,0,0.6)';g.fillRect(x0-1,y-1,bw+2,11);g.fillStyle='#4d1220';g.fillRect(x0,y,bw,9);
    g.fillStyle=col;g.fillRect(x0,y,bw*clamp(b.hp/b.maxhp,0,1),9);
    if(b.gates)for(const q of b.gates){g.fillStyle='#fff';g.fillRect(Math.round(x0+bw*q),y,1.5,9);}
    y+=14;
    if(b.castName&&!(b.def&&b.def.silent)){ // silent bosses tell it with their body, exactly as on the TV
      ptLine(g,b.castName,cx,y,12,'#ffe94a',bw);
      g.fillStyle='rgba(0,0,0,0.6)';g.fillRect(cx-60,y+15,120,5);g.fillStyle='#ffe94a';g.fillRect(cx-60,y+15,120*clamp(b.castP,0,1),5);y+=24;
    }
  }
  // the party: you first and largest
  let py=tall?Math.max(I.t+62,y+4):I.t+60;const px=I.l+8;
  G.players.forEach((p,i)=>{
    const me=i===0,w=me?96:62,h=me?11:7;
    g.fillStyle='rgba(18,12,24,0.5)';g.fillRect(px-3,py-3,w+46,me?25:20);
    text(g,me?ptL('YOU','TÚ'):'P'+(p.idx+1),px,py,me?13:12,PCOLORS[p.col]);
    const bx=px+32;
    if(p.dead)text(g,'DOWN',bx,py,12,'#ff6d80');
    else{
      g.fillStyle='#3a1218';g.fillRect(bx,py+1,w,h);
      g.fillStyle=p.hp/p.maxhp<0.3?'#ff2d4d':'#ff4d6d';g.fillRect(bx,py+1,Math.max(0,w*p.hp/p.maxhp),h);
      if(p.shield>0){g.fillStyle='#e8f0ff';g.fillRect(bx,py,Math.min(w,w*p.shield/p.maxhp),2);}
    }
    pathsOf(p).forEach((sid,j)=>{g.fillStyle=SCHOOLS[sid].col;g.fillRect(bx+j*17,py+h+4,14,4);});
    py+=me?29:22;
  });
  for(const f of PT.feed){g.globalAlpha=Math.min(1,f.t);text(g,f.str,px,py+2,11,f.col);py+=14;}
  g.globalAlpha=1;
  // what is off your screen: fallen friends, friends, the boss, the lucky chest
  const v=PT.view,edge=(x,yw,col,r,lab)=>{
    const sx=(x-v.x)*v.s+W/2,sy=(yw-v.y)*v.s+H/2;
    if(sx>0&&sy>0&&sx<W&&sy<H)return;
    const ax=clamp(sx,I.l+20,W-I.r-20),ay=clamp(sy,I.t+(tall?150:64),H-I.b-22),an=Math.atan2(sy-ay,sx-ax);
    g.save();g.translate(ax,ay);g.rotate(an);g.fillStyle=col;g.strokeStyle='rgba(0,0,0,0.7)';g.lineWidth=2;
    g.beginPath();g.moveTo(r,0);g.lineTo(-r*0.7,-r*0.8);g.lineTo(-r*0.7,r*0.8);g.closePath();g.stroke();g.fill();g.restore();
    if(lab)ptLine(g,lab,ax-Math.sign(ax-W/2)*r,ay+r,12,col,90,ax<W/2?'left':'right');
  };
  // the fire of the climb, while it is still off the picture: its light on the edge it comes from
  const td=G.road&&G.road.tide;if(td){const sx=(td.x-v.x)*v.s+W/2,k=clamp(1-(-sx/v.s)/110,0,1);
    if(sx<4&&k>0){const w=26+34*k,q=g.createLinearGradient(0,0,w,0),a=(0.25+0.5*k)*(0.8+0.2*Math.sin(G.time*7));q.addColorStop(0,'rgba(255,110,30,'+a.toFixed(2)+')');q.addColorStop(1,'rgba(255,60,20,0)');g.fillStyle=q;g.fillRect(0,0,w,H);}}
  // a small chevron over your own hero: four bright mages in a crowd look alike at this size
  const me0=G.players[0];if(me0&&!me0.dead){const mx=(me0.x-v.x)*v.s+W/2,my=(me0.y-15-v.y)*v.s+H/2+Math.sin(G.time*5)*1.5;
    g.fillStyle=PCOLORS[me0.col];g.strokeStyle='#0b0910';g.lineWidth=3;g.beginPath();g.moveTo(mx-7,my-8);g.lineTo(mx+7,my-8);g.lineTo(mx,my);g.closePath();g.stroke();g.fill();}
  G.players.forEach((p,i)=>{if(i)edge(p.x,p.y,PCOLORS[p.col],p.dead?11+2*Math.sin(G.time*8):8,p.dead?tr('DOWN'):null);});
  if(b)edge(b.x,b.y,b.barCol||'#e33',14);
  ptPyrHud(g,W,H,edge,cx);
  if(G.slotChest)edge(G.slotChest.x,G.slotChest.y,'#ffd23e',11);
  // banners
  const fy=Math.max(H*0.27,y+8,tall?py+6:0);
  if(isCampaign()&&!G.road&&(G.waveState==='pre'||G.waveState==='clear')){
    const by=fy;
    if(G.waveState==='pre'){
      ptLine(g,(G.mode==='rush'?'BOSS ':'WAVE ')+G.wave+' / '+waveCount(),cx,by,28,boss?'#ff5a5a':'#ffe94a',W-30);
      const wk=boss?bossRoster()[waveDef(G.wave).boss].name+' AWAKENS':PATTERN_NAMES[waveDef(G.wave).pattern||waveDef(G.wave).event];
      if(wk)ptLine(g,wk,cx,by+34,16,boss?'#ff5a5a':'#39d5ff',W-30);
    }else ptLine(g,G.mode==='rush'?'BOSS '+G.wave+' DOWN':'WAVE '+G.wave+' CLEAR',cx,by,26,'#ffd23e',W-30);
  }else if(G.flashT>0&&G.flashMsg){g.globalAlpha=Math.min(1,G.flashT);ptWrap(g,G.flashMsg,cx,fy,18,'#ffe94a',Math.min(520,W-30),2);g.globalAlpha=1;}
  const branded=G.road&&G.road.boss&&G.road.boss.pyr&&(ptBrand()||{}).p===me0;if(G.subFlashT>0&&G.subFlash&&!branded){g.globalAlpha=Math.min(1,G.subFlashT);ptWrap(g,G.subFlash,cx,fy+(G.flashT>0||G.waveState==='pre'?58:0),14,'#57e86b',Math.min(520,W-40),3);g.globalAlpha=1;}
  if(PT.roadTip&&G.state==='play'&&!(me0&&me0.dead))ptWrap(g,PT.roadTip,cx,fy+(G.flashT>0?52:0)+(G.subFlashT>0&&G.subFlash&&!branded?40:0),15,'#ffffff',Math.min(420,W-40),3,1);
  if(me0&&me0.dead&&G.state==='play')ptWrap(g,me0.reviveP>0?ptL('GETTING YOU UP...','TE ESTÁN LEVANTANDO...'):ptL('YOU ARE DOWN. A FRIEND IS COMING.','HAS CAÍDO. UN AMIGO VA HACIA TI.'),cx,H*0.62,16,'#ffffff',Math.min(420,W-40),2,1);
  if(PT.hint>0&&G.state==='play'){g.globalAlpha=Math.min(1,PT.hint);ptWrap(g,PT.hintMsg,cx,H-I.b-120,15,'#ffffff',Math.min(420,W-50),3);g.globalAlpha=1;}
  g.restore();
};
renderPadRoster=renderSoundHint=renderTitle=renderModeSelect=renderLevelup=renderGameover=renderVictory=function(){};
const ptSlot0=renderSlot; // the lucky chest, brought up to phone size
renderSlot=function(w,h){
  const k=Math.max(1,Math.min(2.1,h/w*1.3));
  sctx.fillStyle='rgba(12,7,18,0.82)';sctx.fillRect(0,0,w,h);
  sctx.save();sctx.translate(w/2,h/2);sctx.scale(k,k);sctx.translate(-w/2,-h/2);ptSlot0(w,h);sctx.restore();
};

// ---------- the friends ----------
// Ported from the 'team' policy of the co-op probe: score 17 directions by how much danger
// the next 0.7 s holds there, then lean toward a goal. The goals are about OTHER people:
// raise the fallen, break tombs, share soaks, carry motes, stay near you. They react late
// on purpose (a tell must be 0.25 s old) and leave whatever you are already doing to you.
const PT_BAD={tel:1,met:1,pool:1,line:1,strip:1,cone:1,sweep:1,wander:1,defile:1,edge:1,ring:1,mark:1};
function ptDanger(f,x,y,pr,p){
  const dx=x-f.x,dy=y-f.y,d=Math.hypot(dx,dy);
  switch(f.kind){
    case'tel':case'met':return d<f.r+7?1:0;
    case'pool':return d<f.r+4?0.7:0;
    case'line':{const c=Math.cos(-f.ang),s=Math.sin(-f.ang),lx=dx*c-dy*s,ly=dx*s+dy*c;return lx>-12&&lx<f.len+4&&Math.abs(ly)<f.w*0.5+7?1:0;}
    case'strip':return Math.abs((f.axis==='v'?x:y)-f.coord)<f.w*0.5+7?1:0;
    case'cone':{if(d>f.len+6)return 0;let a=Math.atan2(dy,dx)-f.ang;a=Math.atan2(Math.sin(a),Math.cos(a));return Math.abs(a)<f.half+0.08?1:0;}
    case'sweep':{if(d>f.len)return 0;for(const k of[0,0.3,0.6]){let a=Math.atan2(dy,dx)-(f.a+f.spd*k);a=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(a)<f.half+0.1)return 1;}return 0;}
    case'wander':return d<f.r+pr+16?1:0;
    case'defile':return d<f.r+pr+8?1:0;
    case'edge':return d>f.r-14?1:0;
    case'mark':{ // spread marks: keep the disc off everybody else
      if(f.mode==='stack'||!f.p)return 0;
      if(f.p===p){let v=0;for(const q of G.players)if(q!==p&&!q.dead&&dist2(x,y,q.x,q.y)<(f.r+8)*(f.r+8))v=0.8;return v;}
      return dist2(x,y,f.p.x,f.p.y)<(f.r+8)*(f.r+8)?0.8:0;}
    case'ring':{
      if(f.pct<=0)return 0;const tr=f.spd*(f.dur-f.t),r=f.dir<0?f.rmax-tr:tr,eta=(f.dir<0?r-d:d-r)/f.spd;
      if(eta<-0.15||eta>1.2||d>f.rmax)return 0;
      if(f.gaps>0){const sg=TAU/f.gaps;let a=Math.atan2(dy,dx)-f.gapA;a-=Math.round(a/sg)*sg;return Math.abs(a)<f.gapW*0.5-0.05?0:0.9;}return 0;}
  }return 0;
}
const ptNear=(list,x,y)=>{let b=null,bd=1e18;for(const o of list){const d=dist2(o.x,o.y,x,y);if(d<bd){bd=d;b=o;}}return b;};
// Two-player spells: a couple whose spark is lit meets, holds till the spell goes off, then parts.
// One friend at a time comes to you; the ones left over meet each other. After it they step
// away past the split distance (up and down first: a phone held upright is narrow).
const ptDuo=(p,q)=>{const a=p.idx<q.idx?p:q,b=a===p?q:p;return a.duo&&a.duo[b.idx];};
const ptLit=(p,q)=>{const s=!p.dead&&!q.dead&&p!==q&&ptDuo(p,q);return s&&s.next&&s.split&&s.rest<=0.4&&!(p.duBreath>0.4)&&!(q.duBreath>0.4)?s:null;};
function ptMeet(p,ai,me){
  if(typeof DUETS==='undefined'||!p.school)return null;
  const ford=G.road&&G.road.lava;
  const al=G.players.filter(q=>!q.dead);
  // who is first in line for you: a thread already winding, then whoever sang longest ago
  let first=null,fs=1e18;for(const q of al){const s=q!==me&&ptLit(q,me);if(s){const v=s.k>0?-1:(s.at||0)+q.idx*0.01;if(v<fs){fs=v;first=q;}}}
  if(first===p){const a=Math.atan2(p.y-me.y,p.x-me.x);return [me.x+Math.cos(a)*24,me.y+Math.sin(a)*24,8,1.5];}
  if(p!==me)for(const q of al)if(q!==me&&q!==first&&ptLit(p,q)&&dist2(p.x,p.y,q.x,q.y)<300*300&&!(G.road&&dist2((p.x+q.x)/2,(p.y+q.y)/2,me.x,me.y)>85*85))return [(p.x+q.x)/2,(p.y+q.y)/2,10,1.2];
  if(ford)return null; // on the lava nobody walks off alone
  // part from whoever we have just sung with
  for(const q of al){const s=q!==p&&ptDuo(p,q);if(s&&s.next&&!s.split&&(q===me||p.idx>q.idx)){
    const tall=PT.view.h>PT.view.w,n=Math.max(1,ptMates.length),a=(tall?Math.PI/2:0)+ai.slot*TAU/n+Math.sin(G.time*0.3+ai.slot)*0.35;
    return [me.x+Math.cos(a)*138,me.y+Math.sin(a)*138,6,1.3];}}
  return null;
}
// [x, y, how close is close enough, how badly] for one friend, or null
function ptGoal(p,ai){
  const me=G.players[0],al=G.players.filter(q=>!q.dead),B=G.enemies.find(e=>e.boss&&!e.dead),mine=al.indexOf(p);
  const far=Math.sqrt(dist2(p.x,p.y,me.x,me.y));
  // raise the fallen, unless a living player is already on the body
  let body=null,bd=1e18;
  for(const q of G.players)if(q.dead){
    const helper=ptNear(al.filter(o=>o!==me||dist2(o.x,o.y,q.x,q.y)<45*45),q.x,q.y);
    const d=dist2(p.x,p.y,q.x,q.y);if(helper===p&&d<bd){bd=d;body=q;}
  }
  if(body)return [body.x,body.y,12,2];
  for(const q of G.players)if(q!==p&&q.prison&&!q.prison.dead)return [q.prison.x,q.prison.y,34,1.6];
  if(p.hp<p.maxhp*0.45){const h=ptNear(G.pickups.filter(k=>k.type==='heart'&&!k.dead),p.x,p.y);if(h&&dist2(h.x,h.y,p.x,p.y)<240*240&&!(me.hp<p.hp&&dist2(h.x,h.y,me.x,me.y)<120*120))return [h.x,h.y,3,1.3];}
  if(B){
    const soak=G.fx.filter(f=>f.t>0&&(f.kind==='stack'||(f.kind==='safe'&&(B.castName==='DEADSTAR'||B.castName==='PRISMATIC SPLIT'))||(f.kind==='mark'&&f.mode==='stack')));
    if(soak.length){const f=soak[soak.length>1?mine%soak.length:0],q=f.p||f;return [q.x,q.y,20,1.5];}
    const job=G.enemies.filter(e=>!e.dead&&(e.type==='pylon'||e.type==='channeler'||e.type==='heartcore'||e.type==='valkyr'||e.offering||e.shard));
    if(job.length){const e=job[mine%job.length];return [e.x,e.y,e.offering||e.shard?6:50,1.3];}
    const mote=ptNear(G.pickups.filter(k=>k.type==='spark'&&!k.dead),p.x,p.y);
    if(mote&&ptNear(al,mote.x,mote.y)===p)return [mote.x,mote.y,4,1.3];
    const safe=G.fx.filter(f=>f.kind==='safe'&&f.t>0);
    if(safe.length&&B.castName==='RISING TALLY'){const f=safe[mine%safe.length];return [f.x,f.y,20,1.4];}
    if(B.castName==='BLISTERING COLD')return [B.x,B.y,60,1.4];
    if(safe.length&&B.def&&B.def.id!=='star'){
      const f=ptNear(safe,p.x,p.y);
      if(B.def.id==='prism'||(B.def.id==='tallyman'&&(B.ai.marks[p.idx]||0)>1)||B.ai&&B.ai.cast==='ring')return [f.x,f.y,f.r*0.5,1.5];
    }
    // otherwise circle the boss at spell range, on your side of it when you need company
    let dx=p.x-B.x,dy=p.y-B.y,d=Math.hypot(dx,dy)||1;
    if(dist2(p.x,p.y,ai.lx,ai.ly)<0.3){if(++ai.stuck>4){ai.dir=-ai.dir;ai.stuck=0;}}else ai.stuck=0;ai.lx=p.x;ai.ly=p.y;
    const need=me.dead?false:me.hp<me.maxhp*0.35&&far>90;
    if(need)return [me.x,me.y,40,1.2];
    const duo=ptMeet(p,ai,me);if(duo)return [duo[0],duo[1],duo[2],1.05];
    const R=({hulk:138,star:165,blade:155}[B.def&&B.def.id]||90)+ai.slot*8,rad=(R-d)/40,ux=-dy/d*ai.dir+dx/d*rad,uy=dx/d*ai.dir+dy/d*rad,l=Math.hypot(ux,uy)||1;
    return [p.x+ux/l*60,p.y+uy/l*60,1,1];
  }
  if(G.road&&G.road.lava&&!me.dead&&(roadMolten(me.x,me.y)||G.road.channels.concat(G.road.lakes||[]).some(c=>me.x>c.a-14&&me.x<c.b+14))){
    // on the lava: abreast of you, so the road you choose is a wide one and stays. You steer.
    const l=Math.hypot(me.faceX,me.faceY)||1,s=(ai.slot&1?-1:1)*(ai.slot>1?46:24),still=G.time-(me.stepT||0)>0.3,a=G.time*2.2+ai.slot*2;
    return still?[me.x+Math.cos(a)*24,me.y+Math.sin(a)*24,2,1.6]:[me.x-me.faceY/l*s+me.faceX/l*6,me.y+me.faceX/l*s+me.faceY/l*6,2,1.8];
  }
  const duo=me.dead||far>190?null:ptMeet(p,ai,me);if(duo)return duo;
  const onRoad=G.road&&!me.dead&&G.time-(me.stepT||0)<0.3;
  if(onRoad&&!(far<100&&p.hp<p.maxhp*0.35)){ // you are walking THE ROAD: beside you, half a step ahead, so nobody trails and a hand-over is one touch away
    const l=Math.hypot(me.faceX,me.faceY)||1,s=ai.slot===0?46:ai.slot===1?-46:0,f=ai.slot<2?34:-44;
    return [me.x+(me.faceX*f-me.faceY*s)/l,me.y+(me.faceY*f+me.faceX*s)/l,10,far>70?1.8:1.3];
  }
  if(!me.dead&&far>(me.hp<me.maxhp*0.4?50:100))return [me.x,me.y,44,1.6];
  const prize=ptNear(G.pickups.filter(k=>k.type!=='heart'&&!k.dead&&dist2(k.x,k.y,me.x,me.y)<170*170),p.x,p.y);
  if(prize&&ptNear(al,prize.x,prize.y)===p)return [prize.x,prize.y,3,1.2];
  const job=G.enemies.filter(e=>!e.dead&&(e.forgeTarget&&e.vulnMul!==0||e.augurTarget||e.shed));
  if(job.length){const e=ptNear(job,p.x,p.y);if(dist2(e.x,e.y,me.x,me.y)<260*260)return [e.x,e.y,e.r+44,1.1];}
  // a loose escort: a slot round you, pulled toward gems nobody is standing on.
  const pack=50,a=ai.slot*TAU/Math.max(1,ptMates.length)+G.time*0.12+0.8;
  const gem=ptNear(G.gems.filter((q,i)=>(i&3)===(ai.slot&3)&&dist2(q.x,q.y,me.x,me.y)<120*120),p.x,p.y);
  if(gem)return [gem.x,gem.y,p.magnet*0.7,1];
  return [me.x+Math.cos(a)*pack,me.y+Math.sin(a)*pack,14,1];
}
const ptBox=[];
function ptThink(p,ai){
  const goal=ptGoal(p,ai);let ux=0,uy=0,w=1;
  if(goal){const gx=goal[0]-p.x,gy=goal[1]-p.y,d=Math.hypot(gx,gy);w=goal[3];if(d>goal[2]){ux=gx/d;uy=gy/d;}}
  const wade=G.road&&G.road.lava; // rock forms under every foot here
  const spd=p.speed*p.speedMul,A=G.arena||G.camLock,C=G.cam;
  const fx=G.fx.filter(f=>f.t>0&&PT_BAD[f.kind]&&(f.dur===undefined||f.dur-f.t>0.25||f.kind==='pool'));
  const foes=ptBox;foes.length=0;for(const e of G.enemies)if(!e.dead&&!e.noTouch&&!(e.iceT>0)&&Math.abs(e.x-p.x)<110&&Math.abs(e.y-p.y)<110)foes.push(e);
  const shots=G.ebullets.filter(b=>Math.abs(b.x-p.x)<140&&Math.abs(b.y-p.y)<140);
  let best=-1e9,mx=0,my=0;
  for(let c=0;c<17;c++){
    const an=c*TAU/16,vx=c<16?Math.cos(an):0,vy=c<16?Math.sin(an):0;
    let v=(vx*ux+vy*uy)*w+(vx*ai.mx+vy*ai.my)*0.12;
    for(const T of[0.12,0.35,0.7]){
      const x=p.x+vx*spd*T,y=p.y+vy*spd*T;
      for(const f of fx)v-=3*ptDanger(f,x,y,p.r,p);
      if(A){if(w<1.2&&(Math.abs(x-A.x)>A.w/2-14||Math.abs(y-A.y)>A.h/2-14))v-=1.5;} // no hugging the wall, unless the errand is there
      else if(Math.abs(x-C.x)>C.w/2-12||Math.abs(y-C.y)>C.h/2-14)v-=0.6;
      if(G.road&&G.road.tide&&x<G.road.tide.x+26)v-=3;
      if(T<0.5){const hz=hazardAt(x,y);if(hz&&hz!=='mud')v-=wade?0.15:2;else if(hz)v-=0.4;if(solidAt(x,y))v-=1.2;
        if(G.lava&&G.lava.has(Math.floor(x/TILE)+','+Math.floor(y/TILE)))v-=wade?0.1:G.mode==='endless'?0.4:2;}
      for(const e of foes){const q=e.boss?e.r+22:e.r+13,dx=e.x-x,dy=e.y-y,d2=dx*dx+dy*dy;
        if(d2<q*q)v-=(e.boss?3:1.2)*(1.3-Math.sqrt(d2)/q);
        else if(e.fuse>=0&&d2<56*56)v-=1.5;}
      for(const b of shots){const ex=b.x+b.vx*T-x,ey=b.y+b.vy*T-y;if(ex*ex+ey*ey<15*15)v-=1.4;}
    }
    if(v>best){best=v;mx=vx;my=vy;}
  }
  ai.mx=mx;ai.my=my;
}
// THE ROAD. Everything this page knows about one place sits in one row: adding a place is adding a row
// (a place without one still plays: light to walk to, plain escort friends, no hint, no counter).
//   list(R)       what there is to do there, for the counter        count  its words, [en, es]
//   tip(R,me,T)   one line of help, or null once it has been done (T = PT.did, kept for the run)
//   join(p,ai,me,R)  a friend's stick when you have begun something they can join, or null
//   leave(p,ai,me,R,off)  what friends keep their feet off: it is yours to do. off(x,y,r,push)
// Footwork comes from the shared road bots (road-bots.js); friends join in, they never start.
const ptCirc={g:null,a:0,turn:0};
const ptSame=(p,me,first)=>first?[me,p]:[p,me]; // who walks which way round
const ptAs=(p,ai,verb,players,road)=>ROADBOTS.verbs[verb](Object.assign(Object.create(G),{players,road:Object.assign(Object.create(G.road),road)}),p,ai.mem,{style:'verb'});
const ptRound=(p,ai,me,verb)=>ptCirc.g&&Math.abs(ptCirc.turn)>0.8&&ptNear(G.players.filter(q=>q!==me),ptCirc.g.x,ptCirc.g.y)===p?ptAs(p,ai,verb,ptSame(p,me,ptCirc.turn>0),{targets:[ptCirc.g]}):null;
const ptByMe=(L,me,r)=>L.some(q=>!q.done&&dist2(q.x,q.y,me.x,me.y)<r*r);
const ptSeen=x=>x<PT.view.x+PT.view.w/2-6;
const PT_ROAD={
  lantern:{list:R=>R.lamps.filter(q=>q.big),count:['BEACONS LIT ','ALMENARAS '],
    tip(R,me,T){
      const E=R.ember;if(!E)return null;
      if(E.on>=0&&T.on>=0&&E.on!==T.on)T.pass=1;T.on=E.on;if(R.stats.lamp)T.lamp=1;
      if(E.on<0)return T.lamp?null:ptL('PICK UP THE LIGHT','RECOGE LA LUZ');
      if(!T.lamp)return ptL('TAKE IT TO A DARK LAMP. IT GROWS AS YOU GO, THEN BURNS THEM ALL','LLÉVALA A UN FAROL APAGADO. CRECE Y LUEGO LOS QUEMA A TODOS');
      return !T.pass&&E.on===0&&E.q>0.45?ptL('TOUCH A FRIEND: THE LIGHT BURSTS AND THEY HOLD IT','TOCA A UN AMIGO: LA LUZ ESTALLA Y PASA A SUS MANOS'):null;
    },
    leave(p,ai,me,R,off){ // no light picked up, nobody who holds it touched (you touch them), no lamp lit
      const E=R.ember;if(!E)return;
      if(E.on<0)off(E.x,E.y,32,1);
      else if(E.on!==p.idx){const h=G.players[E.on];off(h.x,h.y,34);}
      else for(const q of R.lamps)if(!q.done)off(q.x,q.y,q.r+16,1);
    }},
  barrow:{list:R=>R.graves,count:['GRAVES SHUT ','TUMBAS CERRADAS '],
    tip:(R,me)=>!R.stats.seal&&ptByMe(R.graves,me,170)?ptL('WALK A FULL CIRCLE AROUND THE GRAVE TO SHUT IT','CAMINA EN CÍRCULO ALREDEDOR DE LA TUMBA PARA CERRARLA'):null,
    join:(p,ai,me)=>ptRound(p,ai,me,'circle')},
  ford:{list:R=>R.piers,count:['ISLANDS BUILT ','ISLAS HECHAS '],
    tip:(R,me)=>!R.stats.pier&&ptByMe(R.piers,me,75)?ptL('WALK ALL OVER THE STONE RING WITH YOUR FRIEND: IT BECOMES AN ISLAND','PISAD TODO EL ANILLO DE PIEDRAS JUNTOS: SERÁ UNA ISLA')
      :R.stats.drown<6&&R.channels.some(k=>me.x>k.a-120&&me.x<k.b)?ptL('WALK ONTO THE LAVA. IT COOLS UNDER YOU AND SINKS BEHIND YOU, WITH THEM ON IT','CAMINA SOBRE LA LAVA. SE ENFRÍA BAJO TUS PIES Y SE HUNDE DETRÁS, CON ELLOS ENCIMA'):null},
  crystal:{list:R=>R.hearts,count:['CRYSTALS SHATTERED ','CRISTALES ROTOS '],
    tip(R,me,T){
      if(R.push[0].n>2||R.stats.heart)T.cut=1;
      if(!T.cut&&R.fields.some(f=>me.x>f.a-110&&me.x<f.b))return ptL('PUSH INTO THE CRYSTAL TO CUT A WAY THROUGH','EMPUJA CONTRA EL CRISTAL PARA ABRIRTE CAMINO');
      return !R.stats.heart&&ptByMe(R.hearts,me,130)?ptL('REACH THE HEART OF THE CRYSTAL AND IT ALL SHATTERS, WITH THEM','LLEGA AL CORAZÓN DEL CRISTAL Y TODO ESTALLA, ELLOS TAMBIÉN'):null;
    },
    join(p,ai,me,R){ // a way beside yours that turns in to meet it, which rings the crystal
      if(me.dead||G.time-PT.cutT>1.5||ai.slot>1||!inField(me.x)||dist2(p.x,p.y,me.x,me.y)>150*150)return null;
      if(R.push[p.idx].solo>=5)return ptCutTo(p,me.x,me.y);
      const l=Math.hypot(me.faceX,me.faceY)||1,s=ai.slot?-1:1;return ptCutTo(p,me.x+(me.faceX*14-me.faceY*s*46)/l,me.y+(me.faceY*14+me.faceX*s*46)/l);
    },
    leave(p,ai,me,R,off){for(const q of R.hearts)if(!q.done)off(q.x,q.y,38,1);}},
  frost:{list:R=>R.wells,count:['WELLS LIT ','POZOS ENCENDIDOS '],
    tip(R,me){
      const q=R.chill[0].q;
      if(!(q>0))return ptByMe(R.springs,me,190)?ptL('STEP INTO THE COLD SPRING','PISA EL MANANTIAL HELADO'):null;
      if(!R.stats.well)return ptL('CARRY THE COLD ACROSS THE LAVA TO A DARK WELL','LLEVA EL FRÍO SOBRE LA LAVA HASTA UN POZO APAGADO');
      if(R.stats.ice<5&&G.enemies.some(e=>e.statue&&!e.dead&&dist2(e.x,e.y,me.x,me.y)<120*120))return ptL('WALK INTO THE FROZEN ONES: THEY SHATTER','CHOCA CON LOS CONGELADOS: SE HACEN AÑICOS');
      return R.stats.lake?null:ptL('LIGHT ALL ITS WELLS AND THE WHOLE LAKE FREEZES','ENCIENDE TODOS SUS POZOS Y SE HELARÁ EL LAGO ENTERO');
    },
    // you carry the cold: one friend at a time comes for a share (it bursts), best with foes about. And once
    // you have lit a well of this lake a friend takes the one furthest from you, never the last: that is yours
    join(p,ai,me,R){
      const C=R.chill;if(me.dead||!(C[0].q>0))return null;
      if(!(C[p.idx].q>0)){
        if(C[0].q<0.4||ptNear(G.players.filter(q=>q!==me&&!(C[q.idx].q>0)),me.x,me.y)!==p||dist2(p.x,p.y,me.x,me.y)>150*150)return null;
        if(C[0].q<0.9&&G.enemies.filter(e=>!e.dead&&!e.statue&&dist2(e.x,e.y,me.x,me.y)<80*80).length<4)return null;
        return ptTo(p,me.x,me.y,0.3);
      }
      const L=R.lakes.find(l=>me.x>l.a-60&&me.x<l.b+20),open=L?L.wells.filter(q=>!q.done):[];
      if(open.length<2||!L.wells.some(q=>q.done&&q.by===0))return null;
      const w=open.slice().sort((a,b)=>dist2(b.x,b.y,me.x,me.y)-dist2(a.x,a.y,me.x,me.y))[0];
      if(ptNear(G.players.filter(q=>q!==me&&C[q.idx].q>0),w.x,w.y)!==p)return null;
      ai.well=w;return ptTo(p,w.x,w.y,0.5);
    },
    leave(p,ai,me,R,off){
      const mine=ai.well;ai.well=null;if(!(R.chill[p.idx].q>0)){for(const q of R.springs)off(q.x,q.y,34,1);for(const q of R.wells)if(q.done)off(q.x,q.y,38,1);} // their cold comes from you
      else for(const q of R.wells)if(!q.done&&q!==mine)off(q.x,q.y,40,1);
    }},
  vale:{list:R=>R.tombs,count:['DEAD FREED ','MUERTOS LIBRES '],
    tip(R,me,T){
      if(R.spirits.length&&R.t>3&&!T.spirit)T.spirit=G.time;
      if(!R.stats.free&&ptByMe(R.tombs,me,170))return ptL('CUT A FULL CIRCLE THROUGH THE CRYSTAL, ALL THE WAY AROUND THE GRAVE','ABRE UN CÍRCULO COMPLETO EN EL CRISTAL, ALREDEDOR DE LA TUMBA');
      return T.spirit&&G.time-T.spirit<5?ptL('THE DEAD YOU SET FREE WALK WITH YOU AND STRIKE FOR YOU','LOS MUERTOS QUE LIBERAS CAMINAN CONTIGO Y ATACAN POR TI'):null;
    },
    join:(p,ai,me)=>ptRound(p,ai,me,'free'),
    leave(p,ai,me,R,off){for(const q of R.tombs)if(!q.done&&q!==(ptCirc.g&&Math.abs(ptCirc.turn)>0.8?ptCirc.g:null))off(q.x,q.y,TOMB_WALL+10,1);}},
  gates:{list:R=>R.locks,count:['GATES PASSED ','PUERTAS CRUZADAS '],
    tip(R,me,T){
      const L=R.locks.find(l=>!l.done&&l.x>me.x-10&&ptSeen(l.x-PLATE_X));if(!L)return null;
      const g=L.gates.find(q=>Math.abs(q.y-me.y)<GATE_H);
      if(g&&g.lean>0)T.lean=g;else if(T.lean&&T.lean.up)T.push=1;
      if(!T.push&&g&&!g.up&&L.x-me.x<34)return ptL('KEEP PUSHING: THE GATE GIVES WAY','SIGUE EMPUJANDO: LA PUERTA CEDE');
      if(!L.plates.some(q=>q.on)&&!L.gates.some(q=>q.up))return R.stats.lock?null:ptL('STAND ON A PLATE: IT LIFTS THE GATE IN THE OTHER LANE','PISA UNA LOSA: LEVANTA LA PUERTA DEL OTRO CARRIL');
      return R.stats.lock?null:L.gates.every(q=>q.up)?ptL('BOTH GATES ARE UP: RUN. THEY FALL ON WHAT FOLLOWS YOU','LAS DOS ABIERTAS: CORRE. CAEN SOBRE LO QUE TE SIGUE'):null;
    },
    // you go for a plate: the nearest friend takes the other lane, then the other plate, and runs when you run
    join(p,ai,me,R){
      ai.plate=null;const L=R.locks.find(l=>l.x>me.x-6&&l.x-me.x<(l.split?330:190)&&p.x<l.x+8);if(!L||me.dead)return null;
      const i=me.y<L.y?0:1,s=L.plates[1-i],m=L.plates[i],near=ptNear(G.players.filter(q=>q!==me),s.x,s.y);
      if((PT.gateBy&&PT.gateL===L&&!PT.gateBy.dead?PT.gateBy:near)!==p)return null;
      if(!(PT.gateL===L)){PT.gateL=L;PT.gateBy=p;}
      const begun=L.gates[1-i].up||dist2(me.x,me.y,m.x,m.y)<46*46; // you are at yours
      if(!L.split&&!begun)return null;
      const wall=L.split&&p.x>L.x-256&&p.x<L.x&&(p.y<L.y)!==(s.y<L.y);
      if(wall)return ptTo(p,L.x-268,p.y<L.y?L.y-20:L.y+20,0.2); // round the end of the long wall
      if(L.split&&p.x<L.x-250&&(p.y<L.y)!==(s.y<L.y))return ptTo(p,L.x-266,s.y,0.3);
      if(me.x>m.x+22&&L.gates[1-i].up&&p.x>s.x-14)return ptTo(p,L.x+56,s.y,0.15); // you are off: now
      if(!begun)return ptTo(p,Math.min(s.x-36,me.x+10),s.y,0.6);
      ai.plate=s;return Math.hypot(p.x-s.x,p.y-s.y)<7?{x:0,y:0}:ptTo(p,s.x,s.y,0.2);
    },
    leave(p,ai,me,R,off){for(const L of R.locks)if(me.x<L.x)for(const q of L.plates)if(q!==ai.plate&&p.x<q.x+10)off(q.x,q.y,30,1);}},
  climb:{list:R=>R.dams,count:['DAMS SHUT ','DIQUES CERRADOS '],zoom:{tall:225,wide:205},
    tip:(R,me)=>R.t<5?ptL('RUN: THE MAGMA RISES BEHIND YOU','CORRE: LA LAVA SUBE DETRÁS DE TI')
      :!R.stats.dam&&R.dams.some(d=>!d.done&&!d.lost&&d.x>me.x-30&&ptSeen(d.x))?ptL('TOUCH BOTH STONES OF THE DAM, YOU ONE, A FRIEND THE OTHER: IT HOLDS THE MAGMA','TOCAD LAS DOS PIEDRAS DEL DIQUE, TÚ UNA Y UN AMIGO OTRA: FRENA LA LAVA'):null,
    join(p,ai,me,R){ // you went for one stone: the nearest friend goes for the other
      ai.stone=null;if(p.x-R.tide.x<34)return ptTo(p,p.x+60,me.y,0.2); // out of the fire first
      const d=R.dams.find(d=>!d.done&&!d.lost&&d.x>me.x-70&&d.x-me.x<90);if(!d||me.dead)return null;
      const y=i=>d.y+(i?DAM_DY:-DAM_DY);for(const i of [0,1])if(dist2(me.x,me.y,d.x,y(i))<48*48)PT.dam={d,i}; // yours is the one you went for
      if(!PT.dam||PT.dam.d!==d)return null;const i=1-PT.dam.i;
      if(ptNear(G.players.filter(q=>q!==me&&!q.dead),d.x,y(i))!==p)return null;
      ai.stone=d;return ptTo(p,d.x,y(i),0.2);
    },
    leave(p,ai,me,R,off){for(const d of R.dams)if(!d.done&&!d.lost&&d!==ai.stone)for(const s of [-1,1])off(d.x,d.y+s*DAM_DY,34,1);}},
  // his fight: `fight` keeps the hint, the friends and their manners on while he stands
  pyraxis:{fight:1,
    tip(R,me,T){
      if(!R.pw||!R.boss||R.boss.end)return null;
      const P=T.pyr||(T.pyr={c0:R.stats.crush,mine:{},theirs:{},was:new Map(),left:R.pw.concat(R.graves,R.pg,R.pd).filter(q=>!q.done).length});
      // who finished what, and who set a pillar falling: a friend may do one of a kind for each one you did
      for(const [k,L,rad] of [['w',R.pw,44],['g',R.graves,110],['p',R.pg,60],['d',R.pd,60]])for(const q of L){
        const v=q.done?q.cd>10?2:1:0,o=P.was.get(q);P.was.set(q,v);if(o==null||v<=o)continue;
        const key=o?'u':k,who=dist2(q.sx||q.x,q.sy||q.y,me.x,me.y)<rad*rad?P.mine:P.theirs;who[key]=(who[key]||0)+1;if(!o)P.fixed=1;}
      const mk=ptBrand(),b=G.boss;
      if(mk&&mk.p===me){T.brand=1;T.hot=1;return ptL('YOU BURN: RUN TO THE COLD','ARDES: CORRE AL FRÍO');}
      if(P.left>8&&!P.fixed)return ptL('WHAT YOU LEFT UNDONE ATTACKS YOU HERE. FINISH IT AND IT STOPS','LO QUE DEJASTE SIN HACER TE ATACA AQUÍ. TERMÍNALO Y PARARÁ');
      return P.left<=8&&!P.mine.u&&b&&R.pg.some((q,i)=>ptOnLine(R,b,i)&&dist2(q.sx,q.sy,me.x,me.y)<150*150)?ptL('STEP ON THE PLATE: THE PILLAR FALLS ON HIM','PISA LA LOSA: EL PILAR CAE SOBRE ÉL'):null;
    },
    // the shared bot reads his fight; it is shown only the jobs you have opened, so it never does yours
    join(p,ai,me,R){
      const P=PT.did.pyr,b=G.boss;if(!P||!b||!R.pw)return null;
      const v=ai.pyr&&ai.pyr.of===R?ai.pyr:(ai.pyr={of:R,road:Object.create(R),g:Object.create(G)}),mk=ptBrand(),busy=ptPyrBusy(p),up=!me.dead&&!busy;
      if(up&&!(mk&&mk.p!==p)){const s=ptRound(p,ai,me,'circle');if(s){ai.mem.job=null;return s;}} // the other half of your ring
      const mates=Math.max(1,ptMates.length),n=k=>up&&(P.mine[k]||0)>(P.theirs[k]||0)&&((P.theirs[k]||0)%mates)===ai.slot,away=q=>dist2(q.x,q.y,me.x,me.y)>70*70;
      let pg=R.pg;
      if(b.ai&&b.ai.cast!=='meltdown'&&!(b.phase===3&&b.ai.meltT<2.6)){
        pg=R.pg.map(q=>q.done?n('u')?q:Object.assign({},q,{cd:9}):n('p')&&away(q)?q:Object.assign({},q,{done:1,cd:9}));
        const d=up&&R.pd.find(d=>!d.done&&dist2(me.x,me.y,d.x,d.y)<64*64); // you are at one stone: the other one is theirs
        if(d&&ptNear(G.players.filter(q=>q!==me&&!q.dead),d.x,d.y)===p)pg.push({x:d.x,y:d.y,sx:d.x,sy:d.y+(me.y<d.y?30:-30),done:0,cd:0,job:d});
      }
      Object.assign(v.road,{pg,pw:n('w')?R.pw.filter(q=>q.done||away(q)):R.pw.filter(q=>q.done),pd:n('d')?R.pd.filter(q=>q.done||away(q)):R.pd.filter(q=>q.done),graves:n('g')?R.graves.filter(q=>q.done||away(q)):R.graves.filter(q=>q.done)});
      v.g.road=v.road;return ROADBOTS.play(v.g,p,ai.mem,{style:'verb'});
    },
    leave(p,ai,me,R,off){
      if(!R.pw||ptPyrBusy(p))return;const j=ai.mem&&ai.mem.job,at=(x,y)=>j&&dist2(x,y,j.sx||j.x,j.sy||j.y)<40*40;
      for(const q of R.pg)if(!(q.cd>0)&&!at(q.sx,q.sy))off(q.sx,q.sy,24);
      for(const d of R.pd)if(!d.done)for(const s of [-30,30])if(!at(d.x,d.y+s))off(d.x,d.y+s,28);
      if(R.chill[p.idx].q>0)for(const w of R.pw)if(!w.done&&!at(w.x,w.y))off(w.x,w.y,34);
    }}
};
const ptBrand=()=>G.fx.find(f=>f.kind==='mark'&&f.mode==='stack'&&f.t>0&&!f.fizzled&&f.p&&!f.p.dead);
const ptPyrBusy=p=>{const a=G.boss&&G.boss.ai,m=ptBrand();return !a||a.cast==='meltdown'||G.boss.phase===3&&a.meltT<2.6||!!a.tide||!!m;};
const ptOnLine=(R,b,i)=>{const q=R.pg[i],t=R.pg[3-i];return q.done&&!(q.cd>0)&&segDist(b.x,b.y,q.x,q.y,t.x,t.y)<b.r+8;};
// while the tide runs the lanes below are drawn whole, so the game's own marks for some of them step aside
if(typeof roadDrawPyr!=='undefined'){const pyr0=roadDrawPyr;roadDrawPyr=function(g,W2V){const a=G.boss&&G.boss.ai;if(!a||!a.tide)return pyr0(g,W2V);const t=a.tide,n=a.tideT;a.tide=null;a.tideT=9;try{pyr0(g,W2V);}finally{a.tide=t;a.tideT=n;}};}
// His arena is wider than an upright phone: what the TV shows at a glance is pointed at here. The rows
// the magma leaves open, the cold when you burn (or have wells to light), a pillar when the heart melts.
function ptPyrHud(g,W,H,edge,cx){
  const R=G.road,b=G.boss,a=b&&b.ai,A=G.arena,v=PT.view,me=G.players[0];if(!R||!R.boss||!R.boss.pyr||!a||b.dead||!A||!me||me.dead)return;
  const X=x=>(x-v.x)*v.s+W/2,Y=y=>(y-v.y)*v.s+H/2,cold=ptNear(G.fx.filter(f=>f.kind==='safe'&&f.t>0.4),me.x,me.y),mk=ptBrand(),td=a.tide,blue='#bfe4ff';
  if(td&&(td.dir>0?me.x>td.x-20:me.x<td.x+20)){
    const x0=Math.max(0,X(A.x-A.w/2)),x1=Math.min(W,X(A.x+A.w/2)),rows=td.gaps.map(q=>({x:me.x,y:q*TILE+8})),best=ptNear(rows,me.x,me.y);
    const lanes=[];for(const q of rows.slice().sort((m,n)=>m.y-n.y)){const l=lanes[lanes.length-1],t=q.y-TILE*1.5,e=q.y+TILE*1.5;if(l&&t<=l.e+1){l.e=Math.max(l.e,e);l.b=l.b||q===best;}else lanes.push({t,e,b:q===best});} // rows that touch are one lane
    for(const l of lanes){const y=Y(l.t),h=(l.e-l.t)*v.s;if(y>H||y+h<0)continue;
      g.globalAlpha=l.b?0.2+0.05*Math.sin(G.time*8):0.1;g.fillStyle=blue;g.fillRect(x0,y,x1-x0,h);
      g.globalAlpha=l.b?1:0.6;g.fillRect(x0,y,x1-x0,2);g.fillRect(x0,y+h-2,x1-x0,2);}
    g.globalAlpha=1;
    const by=Y(best.y);if(Math.abs(best.y-me.y)>TILE)edgeTo(X(me.x),by<Y(me.y)?-1:1);
    function edgeTo(x,d){const y=clamp(Y(me.y)+d*44,H*0.2,H-40)+3*d*Math.sin(G.time*9);g.fillStyle=blue;g.strokeStyle='#0b0910';g.lineWidth=3;g.beginPath();g.moveTo(x-11,y);g.lineTo(x+11,y);g.lineTo(x,y+d*14);g.closePath();g.stroke();g.fill();}
    const fx=X(td.x),off=td.dir>0?-fx:fx-W,k=clamp(1-off/v.s/260,0,1); // the front, before it reaches the picture
    if(off>-6&&k>0){const w=24+30*k,l=td.dir>0?0:W,q=g.createLinearGradient(l,0,l+td.dir*w,0);q.addColorStop(0,'rgba(255,110,30,'+(0.3+0.45*k).toFixed(2)+')');q.addColorStop(1,'rgba(255,60,20,0)');g.fillStyle=q;g.fillRect(td.dir>0?0:W-w,0,w,H);}
  }
  const point=(q,col,lab)=>{const x=X(q.x),y=Y(q.y);if(x>14&&x<W-14&&y>H*0.16&&y<H-14){const rr=26+4*Math.sin(G.time*8);g.strokeStyle=col;g.lineWidth=3;g.beginPath();g.arc(x,y,rr,0,TAU);g.stroke();}else edge(q.x,q.y,col,15,lab);};
  if(mk&&mk.p===me&&cold)point(cold,blue,ptL('COLD','FRÍO'));
  else if(a.cast==='meltdown'||b.phase===3&&a.meltT<1.6)point(ptNear(R.pg,me.x,me.y),'#cfc6cf',ptL('PILLAR','PILAR'));
  else if(R.chill[0].q>0){const w=ptNear(R.pw.filter(q=>!q.done),me.x,me.y);if(w)point(w,blue,ptL('WELL','POZO'));}
  else if(R.pw.some(q=>!q.done)&&a.fontRef&&a.fontRef.t>0)edge(a.fontRef.x,a.fontRef.y,blue,10);
}
// through a wall with gates in it, to whoever is on the other side: into the lane, then shoulder first
function ptGate(p,to){
  const L=G.road.locks.find(l=>(p.x<l.x-8)!==(to.x<l.x-8)&&Math.abs(p.x-l.x)<200);if(!L)return null;
  const g=L.gates[p.y<L.y?0:1],d=to.x>p.x?1:-1;return ptTo(p,Math.abs(p.y-g.y)>13&&Math.abs(p.x-L.x)>24?L.x-d*36:L.x+d*46,g.y,0.1);
}
const ptPlace=()=>G.road&&PT_ROAD[G.road.place]||{};
function ptRoadWatch(){
  const R=G.road,me=G.players[0],c=ptCirc;PT.roadTip=null;if(!R||!me||me.dead)return;
  const L=R.lines?roadPlots().filter(q=>!q.done):[],g=ptNear(L,me.x,me.y),d=g?Math.hypot(me.x-g.x,me.y-g.y):1e9;
  if(!g||d>g.r+60){c.g=null;c.turn=0;}
  else{const a=Math.atan2(me.y-g.y,me.x-g.x);if(c.g!==g){c.g=g;c.turn=0;}else{const q=a-c.a;c.turn=c.turn*(R.place==='vale'?0.9995:0.997)+Math.atan2(Math.sin(q),Math.cos(q));}c.a=a;} // cutting your way round is slower than walking it
  if(R.push[0].n>0)PT.cutT=G.time;
  const P=ptPlace();if(P.tip&&(G.waveState==='fight'||P.fight&&G.waveState==='boss'))PT.roadTip=P.tip(R,me,PT.did);
}
function ptRoad(p,ai){
  const R=G.road,me=G.players[0],down=G.players.find(q=>q.dead),to=down||me;if(!R)return null;
  ai.mem=ai.mem||{};
  if(G.waveState==='boss'&&!down){const P=ptPlace(),s=P.fight&&P.join(p,ai,me,R);if(s)return s;}
  if(G.waveState==='boss'&&!down)return ROADBOTS.play(G,p,ai.mem,{style:R.flood||ai.slot===0?'verb':'kite'});
  if(G.waveState!=='fight')return null;
  const P=ptPlace(),s=!down&&P.join?P.join(p,ai,me,R):null;if(s)return s;
  if(R.place==='gates'){const s=ptGate(p,to);if(s)return s;}
  // left behind walls: straight through them to you, or to whoever has fallen
  const far=Math.hypot(to.x-p.x,to.y-p.y);
  return roadCuts()&&far>(R.place==='vale'&&!down?80:30)&&ptWalled(p,to)?ptCutTo(p,to.x,to.y):null;
}
function ptTo(p,x,y,care){
  const dx=x-p.x,dy=y-p.y,l=Math.hypot(dx,dy)||1,a=ROADBOTS.dodge(G,p,24),ux=dx/l+a.x*care,uy=dy/l+a.y*care,k=Math.max(1,Math.hypot(ux,uy));return {x:ux/k,y:uy/k};
}
function ptCutTo(p,x,y){
  const wall=G.road.push[p.idx].at,dx=x-p.x,dy=y-p.y,a=ROADBOTS.dodge(G,p,22),k=wall?0.15:0.6;
  let ux=Math.abs(dx)>6?Math.sign(dx):0,uy=Math.abs(dy)>6?Math.sign(dy):0;
  if(wall&&ux&&uy){if(Math.abs(dx)>Math.abs(dy))uy=0;else ux=0;} // square to the wall cuts cleaner
  ux+=a.x*k;uy+=a.y*k;const l=Math.max(1,Math.hypot(ux,uy));return {x:ux/l,y:uy/l};
}
function ptWalled(p,q){const n=Math.ceil(Math.hypot(q.x-p.x,q.y-p.y)/10);for(let i=1;i<n;i++)if(solidAt(p.x+(q.x-p.x)*i/n,p.y+(q.y-p.y)*i/n))return true;return false;}
function ptLeave(p,ai){
  const P=ptPlace();if(!P.leave||!(G.waveState==='fight'||P.fight&&G.waveState==='boss')||G.players.some(q=>q.dead))return;
  P.leave(p,ai,G.players[0],G.road,(x,y,r,out)=>{
    const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy)||1;if(d>=r)return;
    const k=ai.mx*dx/d+ai.my*dy/d,c=out?k+0.5:k;if(c>0){ai.mx-=dx/d*c;ai.my-=dy/d*c;}
  });
}
function ptDrive(dt){
  ptRoadWatch();
  for(const b of ptMates){
    const p=G.players.find(q=>q.padIndex===b.index),ai=b.ai;if(!p)continue;
    if(p.dead){b.axes[0]=b.axes[1]=0;continue;}
    ai.t-=dt;
    if(ai.t<=0){ai.t=0.11+ai.slot*0.004;const s=G.road?ptRoad(p,ai):null;if(s){ai.t=0.05;ai.mx=s.x;ai.my=s.y;}else ptThink(p,ai);if(G.road)ptLeave(p,ai);}
    b.axes[0]=ai.mx;b.axes[1]=ai.my;
  }
}
// what a friend (or a ready-made build) takes from an honest hand of cards
function ptScore(p,o){
  const j=Math.random()*14,own=Object.keys(p.weapons).length;
  switch(o.kind){
    case'evo':case'evob':return 100+j;
    case'new':return (WEAPONS[o.id].ult?95:own<4+(p.school2?2:0)?84:62)+j;
    case'up':return (o.id==='blaster'?38:76)+j;
    case'pas':return 72+j;
    case'gheal':return (p.hp<p.maxhp*0.4?60:5)+j;
    case'gdmg':return 34+j;
  }return 20+j;
}
function ptAutoSel(pk){
  const O=pk.offers;
  if(O[0]&&O[0].kind==='school'){const w=ptWish(pk.p),i=O.findIndex(o=>o.id===w);pk.sel=i>=0?i:(Math.random()*O.length)|0;return;}
  let bi=0,bs=-1;O.forEach((o,i)=>{const s=ptScore(pk.p,o);if(s>bs){bs=s;bi=i;}});pk.sel=bi;
}
// friends walk paths nobody in the party has yet, so the mix is worth seeing
function ptWish(p){
  const pl=PT.plan[p.idx]||(PT.plan[p.idx]=[]),i=p.school?1:0;
  if(pl[i]&&pl[i]!==p.school&&SCHOOL_IDS.indexOf(pl[i])>=0)return pl[i];
  const n=id=>G.players.reduce((s,q)=>s+(q.school===id?2:0)+(q.school2===id?1:0),0)+Object.keys(PT.plan).reduce((s,k)=>s+(+k!==p.idx&&PT.plan[k][0]===id&&!(G.players[k]&&G.players[k].school)?2:0),0);
  let ids=SCHOOL_IDS.filter(id=>id!==p.school);
  if(PT.last&&PT.last.sc.id==='duet'){const f=ids.filter(id=>id!==PT.myPath&&DUETS[duetKey(id,PT.myPath)]);if(f.length)ids=f;}
  const open=shuffle(ids);let b=open[0];for(const id of open)if(n(id)<n(b))b=id;
  return pl[i]=b;
}
const ptName=o=>{
  if(o.kind==='school')return SCHOOLS[o.id].name;
  if(o.kind==='pas')return PASSIVES[o.id].name;
  if(o.kind==='evo')return WEAPONS[o.id].evoName;
  if(o.kind==='evob')return WEAPONS[o.id].alt.name;
  if(o.id)return WEAPONS[o.id].name;
  return {gdmg:'GOLDEN SIGIL',gspd:'GOLDEN GREAVES',gmhp:'GOLDEN HEART',gheal:'GOLDEN CHALICE'}[o.kind]||'';
};
let ptBotPick=0;
function ptDraftTick(dt){
  const P=G.levelupPicks;if(!P)return;
  const mine=P.find(k=>k.p.idx===0);
  if(mine&&!mine.done)return; // friends choose after you: nobody starts a clock on your choice
  ptBotPick-=dt;if(ptBotPick>0)return;ptBotPick=0.12;
  const pk=P.find(k=>!k.done);if(!pk)return;
  ptAutoSel(pk);const o=pk.offers[pk.sel];
  ptFeed('P'+(pk.p.idx+1)+' '+tr(ptName(o)),PCOLORS[pk.p.col]);takeOffer(pk,false);
}

// ---------- starts ----------
function ptJoin(n){
  G.state='title';G.players=[];ptMates=ptBots.slice(0,n);
  for(const k in padState)delete padState[k];
  joinPlayer('me',0);for(const b of ptMates)joinPlayer(b.index,0);
}
// play `n` honest hands for one player, the way a level-up would
function ptDeal(p,n){
  while(n-->0){
    const pk={p,offers:buildOffers(p),sel:0};
    if(pk.offers[0]&&pk.offers[0].kind==='school'){
      ptAutoSel(pk);if(applyOffer(p,pk.offers[pk.sel])==='chain')applyOffer(p,{kind:'new',id:shuffle(SCHOOLS[p.school2||p.school].first.slice())[0]});
    }else{ptAutoSel(pk);applyOffer(p,pk.offers[pk.sel]);}
  }
  p.hp=p.maxhp;
}
// the endless horde, entered `t` seconds in: the crowd never stops and level-ups come at once
function ptHorde(t,level,opt){
  startRun('endless');G.time=t;G.level=level;G.bossKills=opt.bossKills||0;G.path2=!!opt.path2;G.spawnT=0;G.surgeT=opt.surge||12;G.bossT=170;
  for(const p of G.players)ptDeal(p,level-1);
  const bt=['speed','regen','maxhp','damage','magnet'];
  for(let i=0;i<(opt.charms||0);i++){const k=bt[i%5];G.buffTally[k]=(G.buffTally[k]||0)+1;for(const p of G.players)applyBuff(p,k);}
  // health a party this deep carries: the game's own rule for a late joiner
  for(const p of G.players){p.maxhp=Math.max(p.maxhp,Math.min(280,100+15*(level-1)));p.hp=p.maxhp;}
  if(opt.volcano)setBiome('volcano');
  ptHands=0;ptWait=t+12;ptQuiet();
}
// Entered this late, the endless horde pays a level every seven seconds and the cards would
// never leave the screen. The xp stays banked; it is dealt two hands at a time.
let ptHands=0,ptWait=0;
const ptLevel0=startLevelup;
startLevelup=function(free){
  if(!free&&G.mode==='endless'){if(G.time<ptWait)return;if(++ptHands>=2){ptHands=0;ptWait=G.time+22;}}
  ptLevel0(free);
};
function ptQuiet(){G.texts.length=0;G.particles.length=0;G.flashMsg=null;G.flashT=0;G.subFlash=null;G.subFlashT=0;G.subQueue=[];}
// a late start drafts at random; its second path would always be the first on the list, so name one each
const PT_SECOND=['blood','storm','grove','dawn'],ptGear0=roadGear;
roadGear=function(levels,school){
  const t0=takeOffer;
  takeOffer=function(pk,f){if(pk.p.school&&pk.offers[0]&&pk.offers[0].kind==='school'){const j=pk.offers.findIndex(o=>o.id===PT_SECOND[pk.p.idx]);if(j>=0)pk.sel=j;}return t0(pk,f);};
  try{ptGear0(levels,school);}finally{takeOffer=t0;}
};
// the acts of THE ROAD: each ends with its boss, the place without a verb of its own
const ptActs=()=>{const A=[[]];ROAD_PLACES.forEach((q,i)=>{A[A.length-1].push(i);if(!q.hint&&i<ROAD_PLACES.length-1)A.push([]);});return A;};
const PT_SCENES=[
  // THE ROAD: connected places from the first one, dressed and ready to walk
  {id:'road',big:1,need:()=>typeof startRoad!=='undefined',name:['The Road','El Camino'],
    d:['Carry a light through the dark, circle graves, cool lava, cut through crystal. What you do is still standing when you reach the boss. After him you take a second path and the road goes on, through ice, crystal, gates and rising fire.','Lleva una luz por la oscuridad, rodea tumbas, enfría lava, corta cristal. Lo que hagas seguirá en pie al llegar al jefe. Tras él tomas una segunda senda y el camino sigue: hielo, cristal, puertas y fuego que sube.'],at:1,soon:['Coming next','Próximamente'],
    // from the first place it opens on your path choice; a later one arrives dressed (from Act 2 on with a second
    // path), and finds about half of what the road before it leaves, unless the button says all or nothing
    go(){
      PT.did={on:-1};PT.cutT=-9;
      const all={beacons:3,graves:5,piers:4,crystals:4,wells:4,spirits:4,gates:4,dams:4},half={beacons:2,graves:3,piers:2,crystals:2,wells:2,spirits:2,gates:2,dams:2};
      startRoad(ROAD_PLACES[PT.at].id,PT.at?{school:['destro','frost','necro','illusion'],keep:PT.keep===0?{}:PT.keep===1?all:PT.keep||half}:{});
    }},
  // Two-player spells: shows itself when the game has a DUETS table. Everyone walks one path, all
  // different, so each couple has one spell of its own and it is plain whose it is.
  {id:'duet',need:()=>typeof DUETS!=='undefined',name:['Two-player spells','Hechizos a dúo'],
    d:['Meet a friend and the two of you cast something bigger together. Then split up and do it again.','Júntate con un amigo y lanzáis algo más grande entre los dos. Luego separaos y repetid.'],soon:['Coming next','Próximamente'],
    ask:'path',askT:['Pick your path','Elige tu camino'],only:id=>DUET_LIST.some(d=>d.of.indexOf(id)>=0),
    tip:['ARROW BESIDE YOU: A FRIEND IS READY. STAND TOGETHER FOR A SECOND, THEN SPLIT UP.','FLECHA A TU LADO: UN AMIGO ESTÁ LISTO. JUNTAOS UN SEGUNDO Y LUEGO SEPARAOS.'],
    go(){ptHorde(300,14,{bossKills:1,charms:3});}},
  {id:'second',name:['Second path','Segundo camino'],d:['The first boss just fell. You have a grown build. Choose a second path and see what the pair does.','El primer jefe acaba de caer. Ya tienes un buen equipo. Elige un segundo camino y mira qué hace la pareja.'],
    ask:'path',askT:['Which path did you walk first?','¿Qué camino llevabas?'],
    go(){
      ptHorde(300,13,{bossKills:1,charms:3});
      G.path2=true;grantLevels(1);  // the draft the first boss pays: a path, then its first spell
      grantLevels(3);               // and the hands of a boss break (the game deals 3)
    }},
  {id:'path',name:['Try a path','Probar un camino'],d:['Pick any path and start with its spells, in the thick of the horde.','Elige un camino y empieza con sus hechizos, en plena horda.'],
    ask:'path',askT:['Pick a path','Elige un camino'],power:1,
    go(){
      if(PT.power)ptHorde(600,26,{bossKills:1,charms:5});
      else ptHorde(160,8,{charms:1,volcano:1});
    }},
  {id:'boss',name:['Boss fight','Contra un jefe'],d:['Pick a boss. You and your friends arrive ready for it.','Elige un jefe. Tú y tus amigos llegáis preparados.'],ask:'boss',
    go(){
      G.rushStart=PT.boss+1;startRun('rush');
      // the run pays a deep start in hands and pods: play them all now, with the game's own clock
      for(let i=0;i<600&&(G.freeLevels>0||G.podDebt>0||G.state==='levelup');i++){
        if(G.state==='levelup'){for(const pk of G.levelupPicks)while(!pk.done){ptAutoSel(pk);takeOffer(pk,false);}finishLevelup();}
        else ptUpdate0(1/60);
      }
      for(const p of G.players)p.hp=p.maxhp;
      ptQuiet();G.waveT=Math.max(G.waveT,0.6);
    }},
  {id:'full',name:['Full run','Partida completa'],d:['The whole game from the first wave: 20 waves, 3 bosses.','El juego entero desde la primera oleada: 20 oleadas, 3 jefes.'],go(){startRun('classic');}}
];
function ptStart(sc){
  PT.last={sc,at:PT.at,keep:PT.keep,path:PT.myPath,boss:PT.boss,power:PT.power};
  PT.plan={0:sc.ask?[PT.myPath]:[]};PT.feed.length=0;PT.err=null;
  resize();ptJoin(PT.mates);sc.go();
  PT.snap=true;PT.zoomK=1;if(!G.road)G.cam.x=G.cam.y=0;ptViewTick(0.016); // a place far down THE ROAD set its own camera, and players are held inside it
  PT.hint=7;PT.hintMsg=ptL('PUT YOUR THUMB ANYWHERE AND SLIDE. SPELLS CAST THEMSELVES.','PON EL PULGAR DONDE QUIERAS Y DESLIZA. LOS HECHIZOS SALTAN SOLOS.');
  PT.tip=sc.tip?ptL(sc.tip[0],sc.tip[1]):null;PT.hold=false;
  ptStickEnd();ptShow(null);
}

// ---------- one tick of the page ----------
const ptUpdate0=update;
update=function(dt){
  const t0=performance.now();ptGovern();
  if(PT.pulse>0)PT.pulse--;
  if(PT.frozen){ptMenuPad(pollPads());return;}
  try{
    if(G.state==='levelup')ptDraftTick(dt);
    else if(G.state==='play')ptDrive(dt);
    ptUpdate0(dt);
  }catch(e){ // one bad frame must not end the session: note it, show it in the menu, go on
    PT.err=String(e&&e.message||e);if(PT.errors.length<50)PT.errors.push(String(e&&e.stack||e).slice(0,400));
  }
  if(PT.hint>0){PT.hint-=dt;if(PT.stick.id!==null&&!PT.hold)PT.hint=Math.min(PT.hint,1.2);}
  else if(PT.tip){PT.hintMsg=PT.tip;PT.tip=null;PT.hold=true;PT.hint=9;}
  for(const f of PT.feed)f.t-=G.state==='play'?dt:0;PT.feed=PT.feed.filter(f=>f.t>0);
  ptViewTick(dt);ptSync();
  PT.busyMs+=(performance.now()-t0-PT.busyMs)*0.05;
};
// in the menus a pad or the arrow keys walk the buttons
let ptNav={};
function ptMenuPad(pads){
  const p=pads[0],st={x:navX(p),y:navY(p),a:pressed(p,0)};storePadStates(pads);
  const step=st.y||st.x;
  if(step){const L=[...ptPanel.querySelectorAll('button:not([disabled])')],i=L.indexOf(document.activeElement);const n=L[i<0?0:(i+step+L.length)%L.length];if(n)n.focus({focusVisible:true});}
  if(st.a&&document.activeElement&&ptPanel.contains(document.activeElement))document.activeElement.click();
}
function ptToggleMenu(){
  if(PT.screen==='pause')ptShow(null);
  else if(!PT.frozen||PT.screen==='draft')ptShow('pause');
}

// ---------- screens ----------
const ptRoot=document.createElement('div');ptRoot.id='pt';
ptRoot.innerHTML='<div id="ptBase"></div><div id="ptKnob"></div>'+
  '<button id="ptMenu" class="hudbtn" aria-label="Menu"><svg viewBox="0 0 22 22" fill="#e8e0d0"><rect x="2" y="4" width="18" height="2.6"/><rect x="2" y="9.7" width="18" height="2.6"/><rect x="2" y="15.4" width="18" height="2.6"/></svg></button>'+
  '<button id="ptSnd" class="hudbtn" aria-label="Sound"></button><div id="ptPanel"></div>';
document.body.appendChild(ptRoot);
const ptPanel=document.getElementById('ptPanel'),ptBase=document.getElementById('ptBase'),ptKnob=document.getElementById('ptKnob');
const ptEl=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
function ptPic(spr,size){ // a sprite as a crisp dom picture, whole multiples where they fit
  const c=document.createElement('canvas');c.width=spr.width;c.height=spr.height;try{c.getContext('2d').drawImage(spr,0,0);}catch(e){}
  const k=size/Math.max(spr.width,spr.height),q=k>=1?Math.floor(k*2)/2:k;c.style.width=spr.width*q+'px';c.style.height=spr.height*q+'px';return c;
}
const ptHero=(sid,col)=>((sid&&HERO_SCHOOL[sid])||playerSprites)[col||0];
const ptTap=(b,fn)=>{b.addEventListener('click',e=>{e.preventDefault();sfx('select');fn();});return b;};
function ptSndIcon(){
  document.getElementById('ptSnd').innerHTML='<svg viewBox="0 0 22 22" fill="none" stroke="#e8e0d0" stroke-width="2"><path d="M3 8h3l5-4v14l-5-4H3z" fill="#e8e0d0"/>'+(PT.muted?'<path d="M14 8l6 6M20 8l-6 6"/>':'<path d="M14 8q2 3 0 6M17 5.5q4 5.5 0 11"/>')+'</svg>';
}
function ptMute(m){PT.muted=m;if(masterGain)masterGain.gain.value=m?0:0.32;ptSndIcon();}
const ptInitAudio0=initAudio;
initAudio=function(){ptInitAudio0();if(masterGain)masterGain.gain.value=PT.muted?0:0.32;};
addEventListener('pointerdown',()=>{try{if(AC&&AC.state!=='running')AC.resume();}catch(e){}}); // iOS calls it 'interrupted' after a phone call

function ptShow(id){
  PT.screen=id;PT.frozen=id!==null&&id!=='draft';PT.still=0;
  ptPanel.className=(id?'on ':'')+(id==='draft'?'draft':id==='pause'?'mid pause':id==='end'?'mid':'');
  ptRoot.classList.toggle('playing',id===null||id==='draft');
  ptPanel.textContent='';ptPanel.scrollTop=0;
  if(id){ptStickEnd();const box=ptEl('div','in');ptPanel.appendChild(box);PT_UI[id](box);}
}
function ptSync(){ // follow the game's own state
  if(G.state==='levelup'){
    const pk=G.levelupPicks&&G.levelupPicks.find(k=>k.p.idx===0);
    if(pk&&!pk.done){if(PT.screen!=='draft'||PT.hand!==pk.offers)ptShow('draft');else ptMark(pk);return;}
  }
  if(G.state==='gameover'||G.state==='victory'){if(PT.screen!=='end')ptShow('end');return;}
  if(PT.screen==='draft'||PT.screen==='end')ptShow(null);
}
function ptMates2(box){ // how many friends
  const r=ptEl('div','row');r.appendChild(ptEl('span',null,ptL('Computer friends with you','Amigos del ordenador contigo')));
  const s=ptEl('div','seg');[1,2,3].forEach(n=>{const b=ptEl('button',PT.mates===n?'on':'',n);b.setAttribute('aria-pressed',PT.mates===n);ptTap(b,()=>{PT.mates=n;[...s.children].forEach((c,i)=>{c.className=i+1===n?'on':'';c.setAttribute('aria-pressed',i+1===n);});});s.appendChild(b);});
  r.appendChild(s);box.appendChild(r);
}
function ptTop(box,title,back){
  const t=ptEl('div','top');t.appendChild(ptEl('h2',null,title));
  if(back)t.appendChild(ptTap(ptEl('button','back',ptL('Back','Atrás')),back));box.appendChild(t);
}
function ptPathCard(sid,col,fn){
  const s=SCHOOLS[sid],b=ptEl('button','card'),pic=ptEl('span','pic'),tx=ptEl('span','tx');
  pic.appendChild(ptPic(ptHero(sid,col),52));b.append(pic,tx);
  const n=ptEl('b',null,tr(s.name));n.style.color=s.col;tx.append(n,ptEl('span','d',ptSentence(tr(s.how))));
  return ptTap(b,fn);
}
const ptTitle=s=>String(s).toLowerCase().replace(/(^| )([a-zà-ÿ])/g,(m,a,c)=>a+c.toUpperCase()).replace(/ (De|Del|La|El) /g,m=>m.toLowerCase());
const ptSentence=s=>String(s).toLowerCase().replace(/(^|[.!?]\s+|: )([a-zà-ÿ¡¿])/g,(m,a,c)=>a+c.toUpperCase());
const PT_UI={
  start(box){
    const top=ptEl('div','top');top.appendChild(ptEl('h1',null,'PIXEL HORDE'));
    const lg=ptEl('div','seg');['en','es'].forEach(l=>lg.appendChild(ptTap(ptEl('button',LANG===l?'on':'',l.toUpperCase()),()=>{setLang(l);ptShow('start');})));top.appendChild(lg);box.appendChild(top);
    box.appendChild(ptEl('p',null,ptL('One thumb moves you. Spells cast themselves. Pick what you want to see:','Un pulgar te mueve. Los hechizos saltan solos. Elige qué quieres ver:')));
    const cs=ptEl('div','cards menu');
    for(const sc of PT_SCENES){
      const ready=!sc.need||sc.need(),b=ptEl('button','card'+(ready&&sc.big?' first big':'')),tx=ptEl('span','tx');
      tx.append(ptEl('b',null,ptL(...sc.name)),ptEl('span','d',ready?ptL(...sc.d):ptL(...sc.soon)));b.appendChild(tx);
      if(ready)ptTap(b,()=>{PT.scene=sc;PT.at=0;PT.keep=null;if(sc.ask)ptShow(sc.ask);else{PT.myPath=null;ptStart(sc);}});else b.disabled=true;
      ready?cs.appendChild(b):PT.late=b;
      if(ready&&sc.at){ // or straight to one of its places
        cs.appendChild(ptEl('span','small at0',ptL('Or start at','O empieza en')));
        ptActs().forEach((A,n)=>{
          const l=ptEl('div','at');l.appendChild(ptEl('span','small',ptL('Act ','Acto ')+(n+1)));
          const go=(t,i,k)=>l.appendChild(ptTap(ptEl('button',null,t),()=>{PT.scene=sc;PT.myPath=null;PT.at=i;PT.keep=k;ptStart(sc);}));
          for(const i of A){const q=ROAD_PLACES[i],nm=ptTitle(tr(q.name)).replace(/^(The|El|La|Los|Las) /,'');
            if(q.hint)go(nm,i,null);else{go(nm+ptL(', all done',', todo hecho'),i,1);go(nm+ptL(', nothing done',', nada hecho'),i,0);}} // a boss twice: what the road was for
          cs.appendChild(l);
        });
      }
    }
    if(PT.late){cs.appendChild(PT.late);PT.late=null;}
    box.appendChild(cs);ptMates2(box);
  },
  path(box){
    const sc=PT.scene;ptTop(box,ptL(...sc.askT),()=>ptShow('start'));
    if(sc.power){
      const s=ptEl('div','seg');s.style.alignSelf='flex-start';
      [ptL('First spells','Primeros hechizos'),ptL('Full power','Todo el poder')].forEach((t,i)=>s.appendChild(ptTap(ptEl('button',PT.power===i?'on':'',t),()=>{PT.power=i;ptShow('path');})));box.appendChild(s);
    }
    const cs=ptEl('div','cards'+(SCHOOL_IDS.length>4?' paths9':''));for(const id of SCHOOL_IDS)if(!sc.only||sc.only(id))cs.appendChild(ptPathCard(id,0,()=>{PT.myPath=id;ptStart(sc);}));
    box.appendChild(cs);
  },
  boss(box){
    ptTop(box,ptL('Pick a boss','Elige un jefe'),()=>ptShow('start'));
    if(SCHOOL_IDS.indexOf(PT.myPath)<0)PT.myPath=SCHOOL_IDS[0];
    box.appendChild(ptEl('span','small',ptL('Your path (a second one is chosen for you after the first boss)','Tu camino (pasado el primer jefe llevas además un segundo)')));
    const ps=ptEl('div','paths');for(const id of SCHOOL_IDS){const b=ptEl('button',PT.myPath===id?'on':'');b.appendChild(ptPic(ptHero(id,0),40));const n=ptEl('span',null,tr(SCHOOLS[id].short));n.style.color=SCHOOLS[id].col;b.appendChild(n);ptTap(b,()=>{PT.myPath=id;[...ps.children].forEach(c=>c.classList.toggle('on',c===b));});ps.appendChild(b);}
    box.appendChild(ps);
    const g=ptEl('div','grid3');
    RUSH_ROSTER.forEach((d,i)=>{const b=ptEl('button','boss'+(d.id==='slagmaw'?' gold':'')),pic=ptEl('span','pic');if(d.spr)pic.appendChild(ptPic(d.spr,54));b.append(pic,ptEl('span',null,(i+1)+'. '+tr(d.name)));if(d.id==='slagmaw')b.append(ptEl('span','k',ptL('Start here','Empieza aquí')));ptTap(b,()=>{PT.boss=i;ptStart(PT.scene);});g.appendChild(b);});
    box.appendChild(g);
  },
  draft(box){
    const pk=G.levelupPicks.find(k=>k.p.idx===0),p=pk.p,O=pk.offers,school=O[0].kind==='school';PT.hand=O;PT.armAt=performance.now()+420;
    box.appendChild(ptEl('h2',null,school?(p.school?ptL('Choose a second path','Elige un segundo camino'):ptL('Choose your path','Elige tu camino')):pk.chain?ptL('Pick its first spell','Elige su primer hechizo'):ptL('Level up: pick one','Subes de nivel: elige una')));
    const mates=G.players.filter(q=>q.idx&&q.school);
    if(school&&mates.length){
      const m=ptEl('div','mates');m.appendChild(ptEl('span','small',ptL('With you:','Contigo:')));
      for(const q of mates){const s=ptEl('span',null,'P'+(q.idx+1)+' '+pathsOf(q).map(id=>tr(SCHOOLS[id].short)).join(' + '));s.style.color=PCOLORS[q.col];m.appendChild(s);}box.appendChild(m);
    }
    const cs=ptEl('div','cards'+(school?(O.length>4?' paths9':''):' three'));
    O.forEach((o,i)=>{const take=()=>{if(performance.now()<PT.armAt||pk.done||G.levelupPicks===null||pk.offers!==O)return;pk.sel=i;sfx('pickup');takeOffer(pk,false);ptSync();};
      cs.appendChild(school?ptPathCard(o.id,p.col,take):ptSpellCard(p,o,take));});
    box.appendChild(cs);
    if(p.school){ // what you already hold, so the choice can be about the mix
      const c=ptEl('div','chips');for(const id in p.weapons){const w=p.weapons[id],s=ptEl('span'),d=ptEl('i');d.style.background=WEAPONS[id].col;s.append(d,document.createTextNode(tr(w.evo?(w.evo===2?WEAPONS[id].alt.name:WEAPONS[id].evoName):WEAPONS[id].name)+' '+w.lv));c.appendChild(s);}
      for(const id in p.pas){const s=ptEl('span'),d=ptEl('i');d.style.background=PASSIVES[id].col;d.style.borderRadius='50%';s.append(d,document.createTextNode(tr(PASSIVES[id].name)+' '+p.pas[id]));c.appendChild(s);}
      if(school||pk.chain||O.length<4)box.appendChild(c);
    }
    ptMark(pk);
  },
  pause(box){
    box.appendChild(ptEl('h2',null,ptL('Paused','En pausa')));
    box.appendChild(ptTap(ptEl('button','btn go',ptL('Keep playing','Seguir jugando')),()=>ptShow(null)));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Try something else','Probar otra cosa')),ptHome));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Start this one again','Empezar de nuevo')),ptAgain));
    if(!G.boss&&!G.road&&!isBossWave(G.wave)&&G.state==='play'){
      box.appendChild(ptTap(ptEl('button','btn',ptL('Give everyone 3 level-ups now','Dar 3 mejoras a todos ahora')),()=>{grantLevels(3);ptShow(null);}));
      box.appendChild(ptEl('p','small',ptL('Test shortcut, not in the real game.','Atajo de prueba, no existe en el juego.')));
    }
    box.appendChild(ptEl('p','small',ptL('Speed on this device: ','Velocidad en este aparato: ')+Math.round(1000/PT.gapMs)+ptL(' pictures a second',' imágenes por segundo')+' · '+(PT.q?ptL('picture simplified, step ','imagen simplificada, paso ')+PT.q+'/'+PT_STEPS.length:ptL('full picture','imagen completa'))));
    if(PT.err)box.appendChild(ptEl('p','small',ptL('Something broke: ','Algo falló: ')+PT.err));
  },
  end(box){
    const win=G.state==='victory',R=G.road,edge=win&&R&&ROAD_PLACES[R.pi].hint; // the road is still being built: its last place may not be a boss
    box.appendChild(ptEl('h2',null,edge?ptL('The road ends here, for now','El camino acaba aquí, por ahora'):win?ptL('You won','Habéis ganado'):ptL('The party fell','El grupo ha caído')));
    box.appendChild(ptEl('p',null,ptWhere()+' · '+ptL('level ','nivel ')+G.level+' · '+fmtTime(G.time)));
    const l=ptEl('div','mates');for(const p of G.players){const s=ptEl('span',null,(p.idx?'P'+(p.idx+1):ptL('You','Tú'))+': '+p.kills+ptL(' kills, ',' bajas, ')+p.revives+ptL(' revives',' reanimaciones'));s.style.color=PCOLORS[p.col];l.appendChild(s);}box.appendChild(l);
    box.appendChild(ptTap(ptEl('button','btn go',ptL('Play it again','Otra vez')),ptAgain));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Try something else','Probar otra cosa')),ptHome));
  }
};
function ptMark(pk){if(PT.sel===pk.sel&&PT.selHand===pk.offers)return;PT.sel=pk.sel;PT.selHand=pk.offers;[...ptPanel.querySelectorAll('.cards .card')].forEach((c,i)=>c.classList.toggle('sel',ptKeys&&i===pk.sel));}
let ptKeys=false;addEventListener('keydown',()=>{ptKeys=true;PT.sel=-1;});
function ptAgain(){const L=PT.last;if(!L)return ptHome();PT.myPath=L.path;PT.boss=L.boss;PT.power=L.power;PT.at=L.at;PT.keep=L.keep;ptStart(L.sc);}
function ptHome(){G.state='title';G.players=[];G.enemies=[];G.fx=[];G.bullets=[];G.ebullets=[];G.particles=[];G.texts=[];G.boss=null;G.arena=null;G.road=null;PT.roadTip=null;ptMates=[];setBiome('surface');ptShow('start');}
// numbers a level buys, from the spell's own formula
function ptGain(p,id){
  const d=spellDef(id),w=p.weapons[id];if(!d||!w)return '';
  const a=w.lv,b=a+1,D=l=>d.a+d.b*l,C=l=>d.c*Math.pow(d.r,l-1),out=[];
  const dp=Math.round((D(b)/D(a)-1)*100),cp=Math.round((C(a)/C(b)-1)*100),h=spellHits(id,b)-spellHits(id,a);
  if(dp>0)out.push('+'+dp+ptL('% damage','% de daño'));if(cp>0)out.push('+'+cp+ptL('% faster','% más rápido'));if(h>0)out.push('+'+h+ptL(h>1?' more hits':' more hit',h>1?' golpes más':' golpe más'));
  return out.join(', ');
}
function ptSpellCard(p,o,fn){
  const gold=o.kind[0]==='g',evo=o.kind==='evo'||o.kind==='evob',wd=o.id&&(o.kind==='pas'?PASSIVES[o.id]:WEAPONS[o.id]);
  const b=ptEl('button','card spell'+(evo||gold||wd&&wd.ult?' gold':'')),tx=ptEl('span','tx');b.appendChild(tx);
  const roman=['I','II','III','IV'];let kind,desc,note='';
  if(o.kind==='new'){kind=wd.ult?ptL('ULTIMATE SPELL','HECHIZO SUPREMO'):ptL('NEW SPELL','HECHIZO NUEVO');desc=tr(wd.desc);}
  else if(o.kind==='up'){kind=ptL('LEVEL ','NIVEL ')+p.weapons[o.id].lv+' → '+(p.weapons[o.id].lv+1);desc=tr(wd.desc);note=ptGain(p,o.id);}
  else if(o.kind==='pas'){const c=p.pas[o.id]||0;kind=ptL('PASSIVE','PASIVA')+(wd.ranks>1?' '+roman[c]:'');desc=tr(wd.desc[c]);}
  else if(evo){kind=ptL('EVOLVES ','EVOLUCIONA ')+tr(wd.name);desc=tr(o.kind==='evob'?wd.alt.desc:wd.evoDesc);}
  else{kind=ptL('BOON','DON');desc=tr({gdmg:'+12% damage',gspd:'+8% speed',gmhp:'+40 max hp',gheal:'full heal'}[o.kind]);}
  const sid=wd&&wd.school,k=ptEl('span','k',kind+(sid&&p.school2?' · '+tr(SCHOOLS[sid].short):''));k.style.color=sid?SCHOOLS[sid].col:'#ffd23e';
  const n=ptEl('b',null,tr(ptName(o)));n.style.color=evo||gold?'#ffd23e':wd.col;
  tx.append(k,n,ptEl('span','d',ptSentence(desc)));if(note)tx.appendChild(ptEl('span','n',note));
  return ptTap(b,fn);
}
ptTap(document.getElementById('ptMenu'),()=>ptToggleMenu());
ptTap(document.getElementById('ptSnd'),()=>ptMute(!PT.muted));
ptSndIcon();

// ---------- the thumb ----------
const PT_R=46; // px of travel for full speed; the base trails a thumb that goes further
function ptStickEnd(){const s=PT.stick;s.id=null;s.x=s.y=0;ptRoot.classList.remove('stick');}
function ptStickDraw(px,py){const s=PT.stick;ptBase.style.transform='translate('+s.ox+'px,'+s.oy+'px)';ptKnob.style.transform='translate('+px+'px,'+py+'px)';}
screenC.addEventListener('pointerdown',e=>{
  if(G.state==='slot'){PT.pulse=3;return;}
  if(PT.stick.id!==null)return;
  const s=PT.stick;s.id=e.pointerId;s.ox=e.clientX;s.oy=e.clientY;s.x=s.y=0;
  try{screenC.setPointerCapture(e.pointerId);}catch(err){}
  ptStickDraw(s.ox,s.oy);ptRoot.classList.add('stick');
});
addEventListener('pointermove',e=>{
  const s=PT.stick;if(s.id!==e.pointerId)return;
  let dx=e.clientX-s.ox,dy=e.clientY-s.oy,d=Math.hypot(dx,dy);
  if(d>PT_R){s.ox+=dx*(1-PT_R/d);s.oy+=dy*(1-PT_R/d);dx*=PT_R/d;dy*=PT_R/d;d=PT_R;}
  s.x=d<5?0:dx/PT_R;s.y=d<5?0:dy/PT_R;ptStickDraw(s.ox+dx,s.oy+dy);
});
for(const n of['pointerup','pointercancel','lostpointercapture'])addEventListener(n,e=>{if(PT.stick.id===e.pointerId)ptStickEnd();});
addEventListener('blur',ptStickEnd);
// no page scroll, pinch, double-tap zoom, selection or callout
screenC.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1||!(e.target.closest&&e.target.closest('#ptPanel')))e.preventDefault();},{passive:false});
for(const n of['gesturestart','gesturechange','contextmenu','selectstart','dragstart'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(!PT.frozen&&(PT.screen===null||PT.screen==='draft'))ptShow('pause');try{if(AC)AC.suspend();}catch(e){}}
  else try{if(AC)AC.resume();}catch(e){}
});
ptShow('start');
