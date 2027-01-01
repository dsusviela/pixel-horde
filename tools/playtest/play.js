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
  mates:0, muted:false, pulse:0, stick:{x:0,y:0,id:null,ox:0,oy:0}, plan:{}, last:null, feed:[],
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
// World units across the short side: open ground, a boss arena. Upright this is about as
// close as it goes: narrower, and friends and the boss's own body start to fall off the sides.
PT.zoom={tall:[165,215],wide:[175,215]};PT.lean=0.32;
// The game's own camera stays TV-shaped (SIM_ASPECT): it owns the leash, the spawns and
// the arenas. What the phone shows is a second camera that follows you, and that one is
// put in place only while drawing.
function ptMode(){return G.arena||G.camLock?'arena':'open';}
function ptViewTick(dt){
  const W=innerWidth,H=innerHeight,v=PT.view,arena=ptMode()==='arena';
  // world units across the short side of the screen
  let want=PT.zoom[W<H?'tall':'wide'][arena?1:0];
  const far=arena&&W<H&&G.boss&&!G.boss.dead&&G.players[0]&&!G.players[0].dead?G.boss:null;
  // an upright picture is narrow: step back until you and the boss both fit, up to a limit
  if(far)want=clamp(Math.max(want,Math.abs(far.x-G.players[0].x)+far.r+70,(Math.abs(far.y-G.players[0].y)+far.r+150)*W/H),want,310);
  PT.zoomK+=(want-PT.zoomK)*Math.min(1,PT.zoomK<100?1:dt*2.5);
  let s=Math.min(W,H)/PT.zoomK; // css px per world unit
  s=Math.min(s,3.4);
  v.w=W/s;v.h=H/s;v.s=s;
  const me=G.players[0];if(!me)return;
  let t=me;if(me.dead){const a=G.players.filter(p=>!p.dead);if(a.length)t=a.reduce((m,p)=>dist2(p.x,p.y,me.x,me.y)<dist2(m.x,m.y,me.x,me.y)?p:m);}
  let x=t.x,y=t.y;
  // the hand and the pad cover the bottom of an upright phone: you stand a little above the middle
  const A=G.arena||G.camLock,B=G.boss&&!G.boss.dead?G.boss:null,hand=H>W?H*0.06/s:0;
  if(arena&&A){
    if(B){ // lean toward the boss, never so far that you leave your own screen
      {const ln=H>W?0.42:PT.lean;x+=clamp((B.x-x)*0.5,-v.w*ln,v.w*ln);}y+=clamp((B.y-y)*0.45,-v.h*0.2,v.h*0.2);
    }
    const mx=Math.max(0,A.w/2-v.w/2+24),my=Math.max(0,A.h/2-v.h/2+24);
    // the bars at the top cover part of an upright screen: let the view rise past the arena's edge
    const pad=(H>W?150+ptInset.t:64)/s;
    x=clamp(x,A.x-mx,A.x+mx);y=clamp(y+(hand?hand:-pad*0.4),A.y-my-pad,A.y+my+(hand?190/s:0));
  }else y+=hand;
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
// foes are counted and spawned by this window (seen() in index.html), not by the TV frame
G.view=PT.view;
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
// a line that never leaves the window: centred on x, pushed in from the edges
function ptAt(g,str,x,y,size,col){str=tr(String(str));const h=uiTextW(str,size)/2+7,q=clamp(x,h+ptInset.l,innerWidth-h-ptInset.r);g.fillStyle='rgba(18,12,24,0.5)';g.fillRect(q-h+3,y-1,h*2-6,size+2);ptLine(g,str,q,y,size,col,innerWidth-16);}
// the game writes the altars' names and prices at TV size and lets the edge cut them: write them here
renderYardWords=function(){};
renderYardPointers=function(g,W2V){ // the chest on its carrier's back stays; the arrows are drawn with the HUD, clear of the thumb
  const k=G.yard&&!G.arena&&!G.descent&&G.enemies.find(e=>e.keeper&&!e.dead);if(!k)return;
  const q=W2V(k.x,k.y);drawSpriteC(g,crateSprite,q[0],q[1]-24+Math.sin(G.time*5));glow(q[0],q[1]-24,12,'#ffd23e',0.3);
};
function ptAltars(g,W,H,top){
  const Y=G.yard,v=PT.view;if(!Y||G.arena||G.descent)return;
  for(const s of Y.spots){
    const x=(s.x-v.x)*v.s+W/2,y=(s.y-v.y)*v.s+H/2;if(x<-20||y<top||x>W+20||y>H-20)continue;
    const B=SPOTS[s.id],can=s.price!=null&&G.souls>=s.price,near=G.players.some(p=>!p.dead&&dist2(p.x,p.y,s.x,s.y)<90*90),f=s.r*v.s+6;
    ptAt(g,B.name,x,y+f,13,s.on?'#e0ccff':'#8d8399');
    ptAt(g,!s.on?(B.wake%5?'WAKES AFTER WAVE '+B.wake:'WAKES WHEN BOSS '+(B.wake/5)+' FALLS'):s.spin>0?(s.show?RELICS[s.show].name:'...'):s.full?(s.id==='life'?'READY':'FULL'):can?'STAND HERE: '+s.price+' SOULS':(s.price-G.souls)+' MORE SOULS',x,y+f+15,12,can?'#ffffff':'#c9bfae');
    if(near)ptAt(g,B.desc,x,y+f+29,12,'#c9a4ff');
  }
}
// the purse and what it is for, at the top right: the bottom belongs to the thumb
function ptPurse(g,x,y,w){
  const n=goalSpot(),pop=clamp(G.soulPop/0.25,0,1),brief=!!G.arena||!n;
  g.fillStyle='rgba(18,12,24,0.62)';g.fillRect(x,y-3,w,brief?22:42);
  const cx=x+11,cy=y+8,r=6+2*pop;g.fillStyle='#c9a4ff';g.beginPath();g.moveTo(cx,cy-r);g.lineTo(cx+r*0.7,cy);g.lineTo(cx,cy+r);g.lineTo(cx-r*0.7,cy);g.closePath();g.fill();
  const nm=String(G.souls);text(g,nm,x+21,y,16,pop>0.5?'#ffffff':'#e0ccff');text(g,'SOULS',x+25+uiTextW(nm,16),y+3,12,'#b9ad98');
  if(brief)return y+22;
  const can=G.souls>=n.price,more=tr(can?'READY':(n.price-G.souls)+' MORE'),mw=uiTextW(more,12);
  ptLine(g,SPOTS[n.id].name,x+6,y+19,12,can?'#ffffff':'#c9a4ff',w-mw-20,'left');text(g,more,x+w-6,y+19,12,can?'#ffd23e':'#d8c9a3','right');
  g.fillStyle='#2a1b42';g.fillRect(x+6,y+33,w-12,4);g.fillStyle=can?'#ffd23e':'#a76bff';g.fillRect(x+6,y+33,(w-12)*clamp(G.souls/n.price,0,1),4);
  return y+42;
}
// five steps to the boss, the chests on the way, and how many are left of this one
function ptTrack(g,x,y,w){
  const b0=Math.floor((G.wave-1)/5)*5,left=G.waveState==='fight'?tr(Math.max(0,G.waveQuota-G.waveSpawned)+G.enemies.length+' LEFT'):'',lw=left?uiTextW(left,13)+10:0,gap=Math.min(32,(w-lw-22)/4),x0=x+7;
  g.fillStyle='rgba(18,12,24,0.62)';g.fillRect(x-6,y-3,w+12,20);
  for(let i=1;i<=5;i++){
    const n=b0+i,px=x0+(i-1)*gap,done=n<G.wave||n===G.wave&&(G.waveState==='clear'||G.waveState==='inter'),now=n===G.wave&&!done;
    if(i<5){g.fillStyle=done?'#8a5cff':'#4a3f58';g.fillRect(px+5,y+6,gap-10,2);}
    if(i===5){drawSpriteC(g,bannerSkullSprite,px+2,y+7,now?1.7+0.15*Math.sin(G.time*6):1.4);continue;}
    g.fillStyle=done?'#8a5cff':now?'#ffffff':'#6a5a7c';g.beginPath();g.arc(px,y+7,now?5.5+Math.sin(G.time*5)*0.7:4,0,TAU);g.fill();
    if(waveDef(n).keep&&!done)drawSpriteC(g,crateSprite,px+gap/2,y+6,Math.min(1.3,gap/22));
  }
  if(left)text(g,left,x+w,y,13,'#f0e6d2','right');
}
const ptWhere=()=>tr((G.mode==='rush'?'BOSS ':'WAVE ')+G.wave+'/'+waveCount());
renderHUD=function(){
  if(G.state==='levelup')return;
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
  if(bk.banked>0)text(g,'+'+bk.banked,cx+barW/2-lw-3,y-23,12,'#ffffff','right'); // paid for, the cards are on their way
  if(G.yard&&!G.arena){ptTrack(g,cx-barW/2,y,barW);y+=22;}
  if(G.waveState==='fight'){
    if(G.objective)y+=ptWrap(g,G.objective,cx,y,12,G.objectiveCol||'#57e86b',Math.min(420,W-24),2,1);
    if(!G.yard)y+=ptWrap(g,((G.waveQuota-G.waveSpawned)+G.enemies.length)+' LEFT',cx,y,12,'#d8c9a3',W-24,1,1);
  }else if(G.waveState==='inter'){
    const nd=G.wave<waveCount()?waveDef(G.wave+1):null,ek=nd&&(nd.boss!==undefined?bossRoster()[nd.boss].name:nd.name||PATTERN_NAMES[nd.pattern||nd.event]);
    y+=ptWrap(g,tr((G.mode==='rush'?'NEXT BOSS IN ':'NEXT WAVE IN ')+Math.max(0,Math.ceil(G.interLen-G.waveT))),cx,y,13,'#57e86b',W-24,1,1);
    if(ek&&G.mode==='classic')y+=ptWrap(g,ek,cx,y,13,'#39d5ff',W-24,1,1);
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
  let py=tall?Math.max(I.t+62,y+4):I.t+60;const px=I.l+8,pTop=py;let hud=py;
  if(G.yard){const w=Math.min(176,W-I.l-I.r-168);hud=ptPurse(g,W-I.r-8-w,py,w);if(G.yard.life){ptLine(g,'SECOND LIFE READY',W-I.r-8,hud+2,12,'#c9a4ff',w,'right');hud+=16;}
    if(G.x2T>0||G.oneT>0)ptAt(g,G.x2T>0?'DOUBLE SOULS '+Math.ceil(G.x2T):'DEATH IN ONE HIT '+Math.ceil(G.oneT),cx,hud+6,14,'#e0ccff');}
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
    if(me){let ix=px;for(const id in p.weapons){paintIcon(g,id,ix,py+25,15,p.weapons[id]);ix+=18;}}
    py+=me?47:22;
  });
  for(const f of PT.feed){g.globalAlpha=Math.min(1,f.t);text(g,f.str,px,py+2,11,f.col);py+=14;}
  g.globalAlpha=1;
  // what is off your screen: fallen friends, friends, the boss, the lucky chest
  const v=PT.view,taken=[],edge=(x,yw,col,r,lab)=>{
    const sx=(x-v.x)*v.s+W/2,sy=(yw-v.y)*v.s+H/2;
    if(sx>0&&sy>0&&sx<W&&sy<H)return;
    const ax=clamp(sx,I.l+20,W-I.r-20),low=(PT.stick.id!==null||PT.pad.mode==='fixed')&&Math.abs(ax-PT.stick.ox)<96?Math.max(H*0.5,Math.min(H-I.b-22,PT.stick.oy-74)):H-I.b-22,up=sy>H/2?-1:1;let ay=clamp(sy,hud+16,low);
    for(let n=0;n<4&&taken.some(t=>Math.abs(t[0]-ax)<90&&Math.abs(t[1]-ay)<(lab&&t[2]?34:16));n++)ay+=up*18; // two arrows for one corner stand apart
    taken.push([ax,ay,lab]);const an=Math.atan2(sy-ay,sx-ax);
    g.save();g.translate(ax,ay);g.rotate(an);g.fillStyle=col;g.strokeStyle='rgba(0,0,0,0.7)';g.lineWidth=2;
    g.beginPath();g.moveTo(r,0);g.lineTo(-r*0.7,-r*0.8);g.lineTo(-r*0.7,r*0.8);g.closePath();g.stroke();g.fill();g.restore();
    if(lab)ptLine(g,lab,ax-Math.sign(ax-W/2)*r,ay+r+14>H-I.b?ay-r-14:ay+r,13,col==='#a76bff'?'#e6d6ff':col,110,ax<W/2?'left':'right');
  };
  // a small chevron over your own hero: four bright mages in a crowd look alike at this size
  const me0=G.players[0];if(me0&&!me0.dead){const mx=(me0.x-v.x)*v.s+W/2,my=(me0.y-15-v.y)*v.s+H/2+Math.sin(G.time*5)*1.5;
    g.fillStyle=PCOLORS[me0.col];g.strokeStyle='#0b0910';g.lineWidth=3;g.beginPath();g.moveTo(mx-7,my-8);g.lineTo(mx+7,my-8);g.lineTo(mx,my);g.closePath();g.stroke();g.fill();}
  G.players.forEach((p,i)=>{if(i)edge(p.x,p.y,PCOLORS[p.col],p.dead?11+2*Math.sin(G.time*8):8,p.dead?tr('DOWN'):null);});
  if(b)edge(b.x,b.y,b.barCol||'#e33',14);
  if(G.yard&&!G.arena&&!G.descent){ // the two most useful arrows (guides() in index.html)
    for(const q of guides())edge(q.x,q.y,q.col,q.kind==='foe'?9:13,q.kind==='spot'?tr(SPOTS[q.id].name):q.kind==='chest'||q.kind==='keeper'?ptL('CHEST','COFRE'):null);
    ptAltars(g,W,H,hud+10);
  }
  // banners
  const fy=Math.max(H*0.27,y+8,tall?py+6:0,hud+10+(tall?0:34));
  if((G.waveState==='pre'||G.waveState==='clear')){
    const by=fy;
    if(G.waveState==='pre'){
      ptLine(g,(G.mode==='rush'?'BOSS ':'WAVE ')+G.wave+' / '+waveCount(),cx,by,28,boss?'#ff5a5a':'#ffe94a',W-30);
      const wk=boss?bossRoster()[waveDef(G.wave).boss].name+' AWAKENS':waveDef(G.wave).name||PATTERN_NAMES[waveDef(G.wave).pattern||waveDef(G.wave).event];
      if(wk)ptLine(g,wk,cx,by+34,16,boss?'#ff5a5a':'#39d5ff',W-30);
    }else ptLine(g,G.mode==='rush'?'BOSS '+G.wave+' DOWN':'WAVE '+G.wave+' CLEAR',cx,by,26,'#ffd23e',W-30);
  }else if(G.flashT>0&&G.flashMsg){g.globalAlpha=Math.min(1,G.flashT);ptWrap(g,G.flashMsg,cx,fy,18,'#ffe94a',Math.min(520,W-30),2);g.globalAlpha=1;}
  if(G.subFlashT>0&&G.subFlash){g.globalAlpha=Math.min(1,G.subFlashT);ptWrap(g,G.subFlash,cx,fy+(G.flashT>0||G.waveState==='pre'?58:0),14,'#57e86b',Math.min(520,W-40),3);g.globalAlpha=1;}
  if(me0&&me0.dead&&G.state==='play')ptWrap(g,me0.reviveP>0?ptL('GETTING YOU UP...','TE ESTÁN LEVANTANDO...'):ptL('YOU ARE DOWN. A FRIEND IS COMING.','HAS CAÍDO. UN AMIGO VA HACIA TI.'),cx,H*0.62,16,'#ffffff',Math.min(420,W-40),2,1);
  // what the souls are for, said once: until the first altar is paid
  const pay=G.yard&&!G.arena&&!G.yard.buys&&nextSpot();
  if(pay&&G.souls>=pay.price&&G.state==='play'&&!(G.flashT>0)&&!(G.subFlashT>0)&&G.waveState==='fight')ptWrap(g,ptL('YOUR SOULS CAN BUY: FOLLOW THE VIOLET ARROW, STAND ON THE ALTAR','TUS ALMAS YA COMPRAN: SIGUE LA FLECHA VIOLETA Y PÁRATE EN EL ALTAR'),cx,fy,14,'#ffffff',Math.min(420,W-40),3,1);
  if(me0)renderTally(g,W,H-I.b,tall?W/330:W/680,[me0]);
  if(PT.hint>0&&G.state==='play'){g.globalAlpha=Math.min(1,PT.hint);ptWrap(g,PT.hintMsg,cx,PT.pad.mode==='fixed'&&tall?PT.stick.oy-130:H-I.b-120,15,'#ffffff',Math.min(420,W-50),3);g.globalAlpha=1;}
  g.restore();
};
// ---------- the cards ----------
// The game draws its own path and level-up cards; the page only gives them the window (clear of
// the notch), one player's row, and a finger. PT.spots: where each card, tab and MORE was drawn.
const ptCards0=renderLevelup,ptCard0=drawCard,ptRow0=renderPathRow,ptText0=text;let ptCarding=null;
renderLevelup=function(){
  const pk=G.levelupPicks&&G.levelupPicks.find(q=>q.p.idx===0);if(!pk)return;
  const g=sctx,I=ptInset,W=innerWidth,H=innerHeight,all=G.levelupPicks,q=screenC.width/W;
  g.save();g.setTransform(q,0,0,q,0,0);g.fillStyle='rgba(12,7,18,0.86)';g.fillRect(0,0,W,H);
  g.translate(I.l,I.t);PT.spots=[];ptCarding=pk;G.levelupPicks=[pk];
  try{ptCards0(W-I.l-I.r,H-I.t-I.b);}finally{G.levelupPicks=all;ptCarding=null;g.restore();}
};
drawCard=function(g,C,x,y,w,h,k,o,S){
  if(!ptCarding)return ptCard0(g,C,x,y,w,h,k,o,S);
  const i=ptCarding.offers.findIndex(f=>f.card===C);PT.spots.push({x,y,w,h,i,take:1});
  // a finger has no cursor: nothing is lit until it is touched
  ptCard0(g,C,x,y,w,h,k,ptKeys||ptCarding.done?o:Object.assign({},o,{play:false,sel:PT.press&&PT.press.i===i&&PT.press.take}),S);
};
renderPathRow=function(g,pick,x,y,W,H,k,stack){ // the same sums as the game's, for MORE and the tabs
  const n=pick.offers.length-3;
  if(ptCarding&&n>0){
    if(pick.sel<3)PT.spots.push(stack?{x,y:y+H-20*k,w:W,h:20*k,i:3}:{x:x+W-44*k,y,w:44*k,h:H,i:3});
    else{const th=15*k,cols=stack?3:n+1,tw=W/cols;for(let i=0;i<=n;i++)PT.spots.push({x:x+(i%cols)*tw,y:y+((i/cols)|0)*(th+2*k),w:tw,h:th+2*k,i:i?i+2:0});}
  }
  ptRow0(g,pick,x,y,W,H,k,stack);
};
text=function(g,str,x,y,size,col,align){
  if(ptCarding&&!ptKeys&&(str==='(A): TAKE IT'||str==='LEFT / RIGHT: CHOOSE      (A) OR SPACE: TAKE IT'))str=ptL('TAP THE ONE YOU WANT','TOCA LA QUE QUIERAS');
  ptText0(g,str,x,y,size,col,align);
};
// the nearest thing under a finger; tabs and MORE are thin, so they reach a little further out
function ptSpot(px,py){
  px-=ptInset.l;py-=ptInset.t;let best=null,bd=1e9;
  for(const s of PT.spots||[]){const dx=Math.max(s.x-px,0,px-s.x-s.w),dy=Math.max(s.y-py,0,py-s.y-s.h),d=Math.hypot(dx,dy);if(d<=(s.take?0:10)&&d<bd){bd=d;best=s;}}
  return best;
}
// only a touch that begins and ends on the same card counts, and only one that began at least
// 0.4 s after the cards opened: the thumb that was steering chooses nothing
function ptCardDown(e){
  if(performance.now()<PT.armAt||PT.press)return;
  const s=ptSpot(e.clientX,e.clientY);if(s)PT.press={id:e.pointerId,i:s.i,take:s.take,hand:PT.hand};
}
function ptCardUp(e){
  const q=PT.press;if(!q||q.id!==e.pointerId)return;PT.press=null;
  const pk=G.state==='levelup'&&G.levelupPicks.find(k=>k.p.idx===0),s=ptSpot(e.clientX,e.clientY);
  if(e.type!=='pointerup'||PT.screen!=='draft'||!pk||pk.done||pk.offers!==q.hand||!s||s.i!==q.i||s.take!==q.take)return;
  pk.sel=q.i;if(q.take){sfx('pickup');takeOffer(pk,false);ptSync();}else sfx('select');
}
renderPadRoster=renderSoundHint=renderTitle=renderModeSelect=renderGameover=renderVictory=function(){};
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
  const al=G.players.filter(q=>!q.dead);
  // who is first in line for you: a thread already winding, then whoever sang longest ago
  let first=null,fs=1e18;for(const q of al){const s=q!==me&&ptLit(q,me);if(s){const v=s.k>0?-1:(s.at||0)+q.idx*0.01;if(v<fs){fs=v;first=q;}}}
  if(first===p){const a=Math.atan2(p.y-me.y,p.x-me.x);return [me.x+Math.cos(a)*24,me.y+Math.sin(a)*24,8,1.5];}
  if(p!==me)for(const q of al)if(q!==me&&q!==first&&ptLit(p,q)&&dist2(p.x,p.y,q.x,q.y)<300*300)return [(p.x+q.x)/2,(p.y+q.y)/2,10,1.2];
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
  const duo=me.dead||far>190?null:ptMeet(p,ai,me);if(duo)return duo;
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
      if(G.yard&&!A)for(const q of G.yard.spots)if(dist2(x,y,q.x,q.y)<30*30)v-=0.7; // the souls are yours to spend
      if(T<0.5){const hz=hazardAt(x,y);if(hz&&hz!=='mud')v-=2;else if(hz)v-=0.4;if(solidAt(x,y))v-=1.2;
        if(G.lava&&G.lava.has(Math.floor(x/TILE)+','+Math.floor(y/TILE)))v-=2;}
      for(const e of foes){const q=e.boss?e.r+22:e.r+13,dx=e.x-x,dy=e.y-y,d2=dx*dx+dy*dy;
        if(d2<q*q)v-=(e.boss?3:1.2)*(1.3-Math.sqrt(d2)/q);
        else if(e.fuse>=0&&d2<56*56)v-=1.5;}
      for(const b of shots){const ex=b.x+b.vx*T-x,ey=b.y+b.vy*T-y;if(ex*ex+ey*ey<15*15)v-=1.4;}
    }
    if(v>best){best=v;mx=vx;my=vy;}
  }
  ai.mx=mx;ai.my=my;
}
function ptDrive(dt){
  for(const b of ptMates){
    const p=G.players.find(q=>q.padIndex===b.index),ai=b.ai;if(!p)continue;
    if(p.dead){b.axes[0]=b.axes[1]=0;continue;}
    ai.t-=dt;
    if(ai.t<=0){ai.t=0.11+ai.slot*0.004;ptThink(p,ai);}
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
// a run entered at wave `w` with a grown build, so the crowd is there at once
function ptHorde(w,level,opt){
  startRun('classic');G.wave=w-1;nextWave();G.level=level;G.bossKills=opt.bossKills||0;G.path2=!!opt.path2;
  for(const p of G.players)ptDeal(p,level-1);
  const bt=['speed','regen','maxhp','damage','magnet'];
  for(let i=0;i<(opt.charms||0);i++){const k=bt[i%5];G.buffTally[k]=(G.buffTally[k]||0)+1;for(const p of G.players)applyBuff(p,k);}
  // health a party this deep carries: the game's own rule for a late joiner
  for(const p of G.players){p.maxhp=Math.max(p.maxhp,Math.min(280,100+15*(level-1)));p.hp=p.maxhp;}
  if(opt.volcano)setBiome('volcano');
  ptQuiet();
}
function ptQuiet(){G.texts.length=0;G.particles.length=0;G.flashMsg=null;G.flashT=0;G.subFlash=null;G.subFlashT=0;G.subQueue=[];}
const PT_SCENES=[
  // THE WAVES, the game itself. Every way back to a menu and every restart lands here first
  {id:'full',big:1,name:['Waves','Oleadas'],d:['A growing horde, souls to spend, a boss every five waves.','Una horda que crece, almas que gastar, un jefe cada cinco oleadas.'],go(){startRun('classic');}},
  {id:'yard',name:['Practice yard','Patio de prácticas'],d:['Any path, any spell, any level, against a crowd that cannot hurt you. See what each spell does.','Cualquier senda, hechizo y nivel contra una horda que no hace daño. Mira qué hace cada hechizo.'],
    go(){ptMates=[];prStart('me');PT.hint=3;}},
  {id:'boss',name:['Boss fight','Contra un jefe'],d:['Pick a boss. You arrive ready for it.','Elige un jefe. Llegas preparado.'],ask:'boss',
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
  {id:'path',name:['Try a path','Probar una senda'],d:['Pick any path and start with its spells, in the thick of the horde.','Elige una senda y empieza con sus hechizos, en plena horda.'],
    ask:'path',askT:['Pick a path','Elige una senda'],power:1,
    go(){
      // the crowd of the new waves: thin foes by the dozen for a young build, runners for a grown one
      if(PT.power)ptHorde(4,16,{charms:2});
      else ptHorde(2,5,{});
    }},
  {id:'second',more:1,name:['Second path','Segunda senda'],d:['The first boss just fell. You have a grown build. Choose a second path and see what the pair does.','El primer jefe acaba de caer. Ya tienes un buen equipo. Elige un segundo camino y mira qué hace la pareja.'],
    ask:'path',askT:['Which path did you walk first?','¿Qué senda llevabas?'],
    go(){
      ptHorde(4,13,{bossKills:1,charms:3});
      G.path2=true;grantLevels(1);  // the draft the first boss pays: a path, then its first spell
      grantLevels(3);               // and the hands of a boss break (the game deals 3)
    }},
  // Two-player spells: shows itself when the game has a DUETS table. Everyone walks one path, all
  // different, so each couple has one spell of its own and it is plain whose it is.
  {id:'duet',more:1,need:()=>typeof DUETS!=='undefined',name:['Two-player spells','Hechizos a dúo'],
    d:['Meet a friend and the two of you cast something bigger together. Then split up and do it again.','Júntate con un amigo y lanzáis algo más grande entre los dos. Luego separaos y repetid.'],soon:['Coming next','Próximamente'],
    ask:'path',askT:['Pick your path','Elige tu senda'],only:id=>DUET_LIST.some(d=>d.of.indexOf(id)>=0),
    tip:['ARROW BESIDE YOU: A FRIEND IS READY. STAND TOGETHER FOR A SECOND, THEN SPLIT UP.','FLECHA A TU LADO: UN AMIGO ESTÁ LISTO. JUNTAOS UN SEGUNDO Y LUEGO SEPARAOS.'],
    mates:1,go(){ptHorde(4,12,{bossKills:1,charms:3});}}
];
function ptStart(sc){
  PT.last={sc,path:PT.myPath,boss:PT.boss,power:PT.power};
  PT.plan={0:sc.ask?[PT.myPath]:[]};PT.feed.length=0;PT.err=null;
  resize();ptJoin(Math.max(PT.mates,sc.mates||0));sc.go();
  PT.snap=true;PT.zoomK=1;G.cam.x=G.cam.y=0;ptViewTick(0.016);
  PT.hint=7;PT.hintMsg=PT.pad.mode==='fixed'?ptL('THUMB ON THE PAD TO MOVE. SPELLS CAST THEMSELVES.','PULGAR EN EL MANDO PARA MOVERTE. LOS HECHIZOS SALTAN SOLOS.'):ptL('PUT YOUR THUMB ANYWHERE AND SLIDE. SPELLS CAST THEMSELVES.','PON EL PULGAR DONDE QUIERAS Y DESLIZA. LOS HECHIZOS SALTAN SOLOS.');
  PT.tip=sc.tip?ptL(sc.tip[0],sc.tip[1]):null;PT.hold=false;
  ptPadLay();ptStickEnd();ptShow(null);
}

// ---------- one tick of the page ----------
const ptUpdate0=update;
update=function(dt){
  const t0=performance.now();ptGovern();ptStickTick(dt);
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
  ptViewTick(dt);ptSync();ptRoot.classList.toggle('bare',!!(G.prac&&G.prac.open)); // the yard's sheet needs the corners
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
  ptPanel.className=(id&&id!=='draft'?'on ':'')+(id==='pause'?'mid pause':id==='end'?'mid':'');
  ptRoot.classList.toggle('playing',id===null);
  ptPanel.textContent='';ptPanel.scrollTop=0;
  if(id)ptStickEnd();
  PT.press=null;if(id==='draft'){PT.hand=G.levelupPicks.find(k=>k.p.idx===0).offers;PT.armAt=performance.now()+400;}
  else if(id){const box=ptEl('div','in');ptPanel.appendChild(box);PT_UI[id](box);}
}
function ptSync(){ // follow the game's own state
  if(G.state==='levelup'){
    const pk=G.levelupPicks&&G.levelupPicks.find(k=>k.p.idx===0);
    if(pk&&!pk.done){if(PT.screen!=='draft'||PT.hand!==pk.offers)ptShow('draft');return;}
  }
  if(G.state==='gameover'||G.state==='victory'){if(PT.screen!=='end')ptShow('end');return;}
  if(PT.screen==='draft'||PT.screen==='end')ptShow(null);
}
function ptMates2(box){ // 0 is the real thing alone: one player, no pads but yours
  const r=ptEl('div','row');r.appendChild(ptEl('span',null,ptL('Friends played by the computer','Amigos que juega el ordenador')));
  const s=ptEl('div','seg');[0,1,2,3].forEach(n=>{const b=ptEl('button',PT.mates===n?'on':'',n);b.setAttribute('aria-pressed',PT.mates===n);ptTap(b,()=>{PT.mates=n;[...s.children].forEach((c,i)=>{c.className=i===n?'on':'';c.setAttribute('aria-pressed',i===n);});});s.appendChild(b);});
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
const ptSentence=s=>String(s).toLowerCase().replace(/(^|[.!?]\s+|: )([a-zà-ÿ¡¿])/g,(m,a,c)=>a+c.toUpperCase());
const PT_UI={
  start(box){
    const top=ptEl('div','top');top.appendChild(ptEl('h1',null,'PIXEL HORDE'));
    const lg=ptEl('div','seg');['en','es'].forEach(l=>lg.appendChild(ptTap(ptEl('button',LANG===l?'on':'',l.toUpperCase()),()=>{setLang(l);ptShow('start');})));top.appendChild(lg);box.appendChild(top);
    box.appendChild(ptEl('p',null,ptL('One thumb moves you. Spells cast themselves. Pick what you want to see:','Un pulgar te mueve. Los hechizos saltan solos. Elige qué quieres ver:')));
    const cs=ptEl('div','cards menu');
    for(const sc of PT_SCENES){
      if(sc.more&&!PT.more)continue;
      const ready=!sc.need||sc.need(),b=ptEl('button','card'+(ready&&sc.big?' first big':'')),tx=ptEl('span','tx');b.dataset.sc=sc.id;
      tx.append(ptEl('b',null,ptL(...sc.name)),ptEl('span','d',ready?ptL(...sc.d):ptL(...sc.soon)));b.appendChild(tx);
      if(ready)ptTap(b,()=>{PT.scene=sc;if(sc.ask)ptShow(sc.ask);else{PT.myPath=null;ptStart(sc);}});else b.disabled=true;
      ready?cs.appendChild(b):PT.late=b;
    }
    if(PT.late){cs.appendChild(PT.late);PT.late=null;}
    box.appendChild(cs);ptMates2(box);
    if(!PT.more&&PT_SCENES.some(q=>q.more))box.appendChild(ptTap(ptEl('button','more',ptL('More','Más')),()=>{PT.more=1;ptShow('start');}));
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
    box.appendChild(ptEl('span','small',ptL('Your path (a second one is chosen for you after the first boss)','Tu senda (pasado el primer jefe llevas además una segunda)')));
    const ps=ptEl('div','paths');for(const id of SCHOOL_IDS){const b=ptEl('button',PT.myPath===id?'on':'');b.appendChild(ptPic(ptHero(id,0),40));const n=ptEl('span',null,tr(SCHOOLS[id].short));n.style.color=SCHOOLS[id].col;b.appendChild(n);ptTap(b,()=>{PT.myPath=id;[...ps.children].forEach(c=>c.classList.toggle('on',c===b));});ps.appendChild(b);}
    box.appendChild(ps);
    const g=ptEl('div','grid3');
    RUSH_ROSTER.forEach((d,i)=>{const b=ptEl('button','boss'+(i===0?' gold':'')),pic=ptEl('span','pic');if(d.spr)pic.appendChild(ptPic(d.spr,54));b.append(pic,ptEl('span',null,(i+1)+'. '+tr(d.name)));if(i===0)b.append(ptEl('span','k',ptL('Ends wave 5','Cierra la oleada 5')));ptTap(b,()=>{PT.boss=i;ptStart(PT.scene);});g.appendChild(b);});
    box.appendChild(g);
  },
  pause(box){
    box.appendChild(ptEl('h2',null,ptL('Paused','En pausa')));
    box.appendChild(ptTap(ptEl('button','btn go',ptL('Keep playing','Seguir jugando')),()=>ptShow(null)));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Try something else','Probar otra cosa')),ptHome));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Start this one again','Empezar de nuevo')),ptAgain));
    const seg=(label,k,L)=>{
      const q=ptEl('div','row');q.appendChild(ptEl('span',null,label));const g=ptEl('div','seg');
      for(const [v,t] of L)g.appendChild(ptTap(ptEl('button',PT.pad[k]===v?'on':'',t),()=>{ptPadSet(k,v);ptShow('pause');}));
      q.appendChild(g);box.appendChild(q);
    };
    seg(ptL('Pad','Mando'),'mode',[['fixed',ptL('Stays put','Fijo')],['follow',ptL('Follows thumb','Sigue al pulgar')]]);
    if(PT.pad.mode==='fixed')seg(ptL('Pad place','Lugar del mando'),'place',[['left',ptL('Left','Izq.')],['centre',ptL('Centre','Centro')],['right',ptL('Right','Der.')]]);
    if(!G.prac&&!G.boss&&!isBossWave(G.wave)&&G.state==='play'){
      box.appendChild(ptTap(ptEl('button','btn',ptL('Give 3 level-ups now','Dar 3 mejoras ahora')),()=>{grantLevels(3);ptShow(null);}));
      box.appendChild(ptEl('p','small',ptL('Test shortcut, not in the real game.','Atajo de prueba, no existe en el juego.')));
    }
    box.appendChild(ptEl('p','small',ptL('Speed on this device: ','Velocidad en este aparato: ')+Math.round(1000/PT.gapMs)+ptL(' pictures a second',' imágenes por segundo')+' · '+(PT.q?ptL('picture simplified, step ','imagen simplificada, paso ')+PT.q+'/'+PT_STEPS.length:ptL('full picture','imagen completa'))));
    if(PT.err)box.appendChild(ptEl('p','small',ptL('Something broke: ','Algo falló: ')+PT.err));
  },
  end(box){
    const win=G.state==='victory';
    box.appendChild(ptEl('h2',null,win?ptL('You won','Victoria'):G.players.length>1?ptL('The party fell','El grupo ha caído'):ptL('You fell','Has caído')));
    box.appendChild(ptEl('p',null,ptWhere()+' · '+ptL('level ','nivel ')+G.level+' · '+fmtTime(G.time)));
    const l=ptEl('div','mates');for(const p of G.players){const s=ptEl('span',null,(p.idx?'P'+(p.idx+1):ptL('You','Tú'))+': '+p.kills+ptL(' kills',' bajas')+(G.players.length>1?', '+p.revives+ptL(' revives',' reanimaciones'):G.yard?', '+G.soulsTotal+ptL(' souls',' almas'):''));s.style.color=PCOLORS[p.col];l.appendChild(s);}box.appendChild(l);
    {const me=G.players[0],n=Math.min(7,damageRows(me,me.bySrc).length);if(n){ // which of your spells did it
      box.appendChild(ptEl('span','small',ptL('What your spells did','Lo que hicieron tus hechizos')));
      const c=ptEl('canvas'),w=Math.min(innerWidth-32,500),k=w/314;c.style.width=w+'px';c.style.height=n*11*k+'px';c.width=w*PT.res;c.height=n*11*k*PT.res;
      paintRunTally(c.getContext('2d'),me,0,0,c.width,c.height+1,k*PT.res);box.appendChild(c);}}
    box.appendChild(ptTap(ptEl('button','btn go',ptL('Play it again','Otra vez')),ptAgain));
    box.appendChild(ptTap(ptEl('button','btn',ptL('Try something else','Probar otra cosa')),ptHome));
  }
};
let ptKeys=false;addEventListener('keydown',()=>{ptKeys=true;});
function ptAgain(){const L=PT.last;if(!L)return ptHome();PT.myPath=L.path;PT.boss=L.boss;PT.power=L.power;ptStart(L.sc);}
function ptHome(){G.state='title';G.players=[];G.enemies=[];G.fx=[];G.bullets=[];G.ebullets=[];G.particles=[];G.texts=[];G.boss=null;G.arena=null;ptMates=[];setBiome('surface');ptShow('start');}
const ptYardEnd0=prEnd;prEnd=function(){ptYardEnd0();ptHome();};
ptTap(document.getElementById('ptMenu'),()=>ptToggleMenu());
ptTap(document.getElementById('ptSnd'),()=>ptMute(!PT.muted));
ptSndIcon();

// ---------- the thumb ----------
// THE PAD stands still: one place on the glass, and the direction is simply where the thumb is from
// its middle, wherever in the lower part of the screen the thumb came down. 'follow' is the old pad,
// whose base appears under the thumb and trails it.
// Nobody looks at the pad, and hands creep. So the middle that counts (cx, cy) never lags more than
// PT.slack px behind the thumb: turning back takes a short swipe from wherever the thumb has got to,
// and it slides home to the painted middle by itself. Settings measured with test-thumb.mjs.
const PT_R=46,PT_RUN=24,PT_DEAD=7; // the knob's reach; px from the middle for full speed; below this it stands
PT.pad={place:'centre',mode:'fixed'};
try{const q=JSON.parse(localStorage.getItem('ph_pad')||'{}');if(/^(left|centre|right)$/.test(q.place))PT.pad.place=q.place;if(/^(fixed|follow)$/.test(q.mode))PT.pad.mode=q.mode;}catch(e){}
function ptPadSet(k,v){PT.pad[k]=v;try{localStorage.setItem('ph_pad',JSON.stringify(PT.pad));}catch(e){}ptStickEnd();ptPadLay();}
// sideways there is no thumb in the middle: 'centre' stands at the left there
function ptPadLay(){
  const W=innerWidth,H=innerHeight,I=ptInset,tall=H>W,p=PT.pad.place,s=PT.stick,m=tall?Math.max(78,W*0.25):118;
  ptRoot.classList.toggle('fixed',PT.pad.mode==='fixed');if(PT.pad.mode!=='fixed')return;
  s.ox=p==='right'?W-I.r-m:p==='left'||!tall?I.l+m:W/2;s.oy=H-I.b-(G.prac&&tall?72:0)-(tall?clamp(H*0.155,92,136):clamp(H*0.27,84,110));
  ptStickDraw(s.ox,s.oy);
}
function ptStickEnd(){const s=PT.stick;s.id=null;s.x=s.y=0;ptRoot.classList.remove('stick');if(PT.pad.mode==='fixed')ptStickDraw(s.ox,s.oy);}
function ptStickDraw(px,py){const s=PT.stick;ptBase.style.transform='translate('+s.ox+'px,'+s.oy+'px)';ptKnob.style.transform='translate('+px+'px,'+py+'px)';}
function ptStickTick(dt){const s=PT.stick;if(s.id===null||PT.pad.mode!=='fixed')return;const k=1-Math.exp(-dt*PT.home);s.cx+=(s.ox-s.cx)*k;s.cy+=(s.oy-s.cy)*k;ptStickAt(s.X,s.Y);}
PT.slack=36;PT.home=1;
function ptStickAt(X,Y){
  const s=PT.stick;let dx=X-s.ox,dy=Y-s.oy,d=Math.hypot(dx,dy);
  if(PT.pad.mode==='fixed'){
    s.X=X;s.Y=Y;dx=X-s.cx;dy=Y-s.cy;d=Math.hypot(dx,dy);
    if(d>PT.slack){const q=1-PT.slack/d;s.cx+=dx*q;s.cy+=dy*q;dx-=dx*q;dy-=dy*q;d=PT.slack;}
    const k=d<PT_DEAD?0:Math.min(1,0.35+0.65*(d-PT_DEAD)/(PT_RUN-PT_DEAD))/d,c=PT_R/Math.max(PT_RUN,d);
    s.x=dx*k;s.y=dy*k;ptStickDraw(s.ox+dx*c,s.oy+dy*c);return;
  }
  if(d>PT_R){s.ox+=dx*(1-PT_R/d);s.oy+=dy*(1-PT_R/d);dx*=PT_R/d;dy*=PT_R/d;d=PT_R;}
  s.x=d<5?0:dx/PT_R;s.y=d<5?0:dy/PT_R;ptStickDraw(s.ox+dx,s.oy+dy);
}
// where a thumb may come down: the lower part, and sideways the pad's own half
function ptPadTakes(X,Y){
  const W=innerWidth,H=innerHeight,s=PT.stick;if(PT.pad.mode!=='fixed')return true;
  return H>W?Y>H*0.45:Y>H*0.3&&Math.abs(X-s.ox)<W*0.45;
}
screenC.addEventListener('pointerdown',e=>{
  ptKeys=false;
  if(PT.screen==='draft'){ptCardDown(e);return;}
  if(G.state==='slot'){PT.pulse=3;return;}
  if(PT.stick.id!==null)return;
  if(!ptPadTakes(e.clientX,e.clientY)){ptRoot.classList.remove('ping');void ptBase.offsetWidth;ptRoot.classList.add('ping');return;} // show where the pad is
  const s=PT.stick;s.id=e.pointerId;if(PT.pad.mode!=='fixed'){s.ox=e.clientX;s.oy=e.clientY;}s.cx=s.ox;s.cy=s.oy;
  try{screenC.setPointerCapture(e.pointerId);}catch(err){}
  ptRoot.classList.add('stick');ptStickAt(e.clientX,e.clientY);
});
addEventListener('pointermove',e=>{if(PT.stick.id===e.pointerId)ptStickAt(e.clientX,e.clientY);});
for(const n of['pointerup','pointercancel','lostpointercapture'])addEventListener(n,e=>{if(PT.stick.id===e.pointerId)ptStickEnd();ptCardUp(e);});
addEventListener('blur',ptStickEnd);
const ptResize0=resize;resize=function(){ptResize0();ptPadLay();};addEventListener('resize',ptPadLay);
// no page scroll, pinch, double-tap zoom, selection or callout
screenC.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
document.addEventListener('touchmove',e=>{if(e.touches.length>1||!(e.target.closest&&e.target.closest('#ptPanel')))e.preventDefault();},{passive:false});
for(const n of['gesturestart','gesturechange','contextmenu','selectstart','dragstart'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(!PT.frozen&&(PT.screen===null||PT.screen==='draft'))ptShow('pause');try{if(AC)AC.suspend();}catch(e){}}
  else try{if(AC)AC.resume();}catch(e){}
});
ptPadLay();
ptShow('start');
