// ============================================================
// Phones as controllers: the TV side. play-tv.mjs adds this script to the game
// page it serves; opened any other way the game never loads it.
//
// Every phone is one more virtual gamepad (pollPads in index.html), so each
// screen that reads pads works unchanged. This file moves thumbs into those
// pads, tells every phone what to show, draws the QR code, and looks after
// the hero of a phone that went away.
// ============================================================
var PHONES=(function(){
'use strict';
var W=window;
var STALE_MS=450;    // a thumb this old is let go (the phone repeats itself every 100 ms)
var GONE_MS=1300;    // a phone this silent is away
var LOBBY_MS=30000;  // away this long in a menu: the place in the party is free again
var CLAIM_MS=10000;  // away this long in a run: another phone may take the hero over
var ARM_S=[1.5,3,6]; // seconds a hero stands unprotected before the ward closes; longer each time in one wave
var PICK_MS=8000,PATH_MS=20000; // a draft waits this long for a phone that is away, if somebody else is here

var seats=new Map(),seatSeq=0,out=null,link=null,addr='',session=null,down=true,downAt=0,heldSig='',handResumed=false,draftSeq=0,lock=null;
var clock=function(){return performance.now();};

// ---------- the words this file adds to the game's own table ----------
Object.assign(ES,{
  'SCAN TO PLAY':'ESCANEA PARA JUGAR',
  'YOUR PHONE IS THE CONTROLLER':'TU MÓVIL ES EL MANDO',
  'OR TYPE THIS IN ITS BROWSER':'O ESCRIBE ESTO EN SU NAVEGADOR',
  'SAME WI-FI AS THIS COMPUTER':'MISMO WI-FI QUE ESTE ORDENADOR',
  'PHONES: PAUSE TO SHOW THE CODE':'MÓVILES: PAUSA PARA VER EL CÓDIGO',
  'THE PHONE PROGRAM IS CLOSED':'EL PROGRAMA DE MÓVILES ESTÁ CERRADO',
  'START PLAY-TV AGAIN TO USE PHONES':'ABRE PLAY-TV OTRA VEZ PARA USAR MÓVILES',
  'THIS COMPUTER HAS NO NETWORK':'ESTE ORDENADOR NO TIENE RED',
  'CONNECT IT TO YOUR WI-FI':'CONÉCTALO A TU WI-FI',
  'PHONE AWAY':'MÓVIL AUSENTE',
  'WAITING FOR THE PHONE':'ESPERANDO AL MÓVIL'
});
ES_RX.unshift([/^PHONE (\d) — \(A\) TO JOIN$/,function(m){return 'MÓVIL '+m[1]+' — CONECTADO';}],
  [/^PHONE (\d) — JOINED AS P(\d)$/,function(m){return 'MÓVIL '+m[1]+' — ERES P'+m[2];}],
  [/^P(\d) — PHONE AWAY$/,function(m){return 'P'+m[1]+' — MÓVIL AUSENTE';}]);
// each phone may read another language than the TV
function tl(s,lang){var k=LANG;LANG=lang;try{return tr(String(s));}finally{LANG=k;}}

// ---------- seats ----------
function seat(id){
  var s=seats.get(id);
  if(!s){
    var b=[];for(var i=0;i<21;i++)b.push({pressed:false});
    s={id:id,on:false,hidden:false,last:0,x:0,y:0,q:[],down:-1,lang:'en',want:false,lost:false,goneAt:0,goneT:0,drops:0,wave:-1,pick:null,sent:'',spr:'',
      pad:{index:'phone'+id,label:'PHONE '+id,connected:true,mapping:'standard',buttons:b,axes:[0,0]}};
    seats.set(id,s);
  }
  return s;
}
function heroOf(s){for(var i=0;i<G.players.length;i++)if(G.players[i].padIndex===s.pad.index)return G.players[i];return null;}
function seatOf(p){var r=null;seats.forEach(function(s){if(s.pad.index===p.padIndex)r=s;});return r;}
// a hero nobody holds: its phone left, or was forgotten. It waits for a phone to take it over
function orphan(p){p.padIndex='gone'+(++seatSeq);}
function isPhone(p){return /^(phone|gone)/.test(String(p.padIndex));}
function awayMs(p){ // 0: somebody is holding this hero (pads and the keyboard always count as held)
  if(!isPhone(p))return 0;
  var s=seatOf(p);
  if(!s)return 1e9;
  return s.goneAt?Math.max(1,clock()-s.goneAt):0;
}
function press(s,b){if(s.q.length<6)s.q.push(b);}

// what pollPads() adds to its list
function virtualPads(){
  var a=[],menu=G.state!=='play'&&G.state!=='levelup'&&G.state!=='slot'&&G.state!=='paused';
  seats.forEach(function(s){
    var gone=s.goneAt?clock()-s.goneAt:0;
    if(!s.on&&!heroOf(s))return;
    if(menu&&gone>LOBBY_MS)return; // a new run starts without the ones who went home
    a.push(s.pad);
  });
  return a;
}

// ---------- from the program ----------
function receive(str){
  var m=/^(\d)m(-?\d+),(-?\d+)$/.exec(str),s,t=clock();
  if(m){ // the newest thumb wins: it simply replaces the one before
    s=seats.get(+m[1]);if(!s)return;
    s.x=+m[2]/100;s.y=+m[3]/100;s.last=t;s.hidden=false;
    return;
  }
  m=/^(\d)h$/.exec(str);
  if(m){s=seats.get(+m[1]);if(s){s.hidden=true;s.x=s.y=0;}return;}
  try{m=JSON.parse(str);}catch(e){return;}
  if(m.t==='hi'){
    if(session&&session!==m.session){ // the program was restarted: its seats are new people until they say otherwise
      seats.forEach(function(s){var p=heroOf(s);if(p)orphan(p);});seats.clear();
    }
    session=m.session;link=m.link;addr=m.addr;qr=null;down=false;
    seats.forEach(function(s){s.on=false;s.sent='';s.spr='';});
    heldSig='';
  }
  else if(m.t==='on'){
    s=seat(m.id);s.on=true;s.hidden=false;s.last=t;s.x=s.y=0;s.q.length=0;s.sent='';s.spr='';s.lang=m.l==='es'?'es':'en';
    if(m.c>=0&&!heroOf(s))try{localStorage.setItem('ph_col_'+s.pad.index,m.c);}catch(e){}
    stayAwake();
  }
  else if(m.t==='off'){s=seats.get(m.id);if(s){s.on=false;s.x=s.y=0;s.q.length=0;s.want=false;}}
  else if(m.t==='free'){s=seats.get(m.id);if(s){var p=heroOf(s);if(p)orphan(p);seats.delete(m.id);}}
  else if(m.t==='a'){s=seats.get(m.id);if(s)act(s,m);}
}
function act(s,m){
  var p=heroOf(s),st=G.state,over=st==='gameover'||st==='victory',pk;
  s.last=clock();s.hidden=false;
  switch(m.a){
    case 'lang':s.lang=m.i?'es':'en';break;
    case 'join':if(!p){s.want=true;s.lost=false;}break;
    case 'claim':
      var q=G.players[m.i];
      if(!p&&q&&claimable(q)){
        var o=seatOf(q);if(o)o.lost=true;
        q.padIndex=s.pad.index;q.away=false;s.want=false;s.lost=false;s.goneT=0;
      }
      break;
    case 'leave':if(p){if(st==='modesel')unjoin(p);else orphan(p);}s.want=false;break;
    case 'start':if(p&&st==='modesel')press(s,0);break;
    case 'mode':if(p&&st==='modesel')press(s,m.d>0?15:14);break;
    case 'boss':if(p&&st==='modesel')press(s,m.d>0?5:4);break;
    case 'col':
      if(p&&st==='modesel'&&m.i<PCOLORS.length&&!G.players.some(function(q){return q!==p&&q.col===m.i;})){
        p.col=m.i;try{localStorage.setItem('ph_col_'+p.padIndex,m.i);}catch(e){}
        sfx('select');
      }
      break;
    case 'pause':if(p&&st==='play')press(s,9);break;
    case 'resume':if(st==='paused')press(s,9);break;
    case 'again':if(p&&over)press(s,9);break;
    case 'title':if(p&&over)press(s,8);break;
    case 'skip':if(p&&st==='slot')press(s,0);break;
    case 'sel':
      pk=p&&pickOf(p);
      if(pk&&!pk.done&&draftId(pk)===m.d&&m.i<pk.offers.length&&pk.sel!==m.i){pk.sel=m.i;sfx('select');}
      break;
    case 'pick':s.pick={d:m.d,i:m.i};break;
  }
}
function pickOf(p){var l=G.state==='levelup'&&G.levelupPicks;if(l)for(var i=0;i<l.length;i++)if(l[i].p===p)return l[i];return null;}
// new cards, new number: a tap meant for the last draft can never take a card from this one
function draftId(pk){if(pk._of!==pk.offers){pk._of=pk.offers;pk._id=++draftSeq;pk._at=clock();}return pk._id;}
function claimable(p){return awayMs(p)>CLAIM_MS;}
function unjoin(p){
  G.players=G.players.filter(function(q){return q!==p;});
  G.players.forEach(function(q,i){q.idx=i;});
  if(!G.players.length)G.state='title';
}

// ---------- once per update, before the game reads its pads ----------
function before(dt){
  var t=clock(),st=G.state;
  seats.forEach(function(s){
    var p=heroOf(s),quiet=t-s.last,gone=!s.on||s.hidden||quiet>GONE_MS;
    if(gone){if(!s.goneAt)s.goneAt=t;}
    else if(s.goneAt){
      s.goneAt=0;s.goneT=0;
      if(p&&p.away){p.away=false;p.invuln=Math.max(p.invuln,1);s.drops++;}
    }
    var live=!gone&&quiet<STALE_MS&&st==='play';
    s.pad.axes[0]=live?s.x:0;s.pad.axes[1]=live?s.y:0;
    // a press lasts exactly one update, then is let go for one: none is ever lost
    // between frames and none is ever read twice
    if(s.down>=0){s.pad.buttons[s.down].pressed=false;s.down=-1;return;}
    if(s.pick){
      var pk=p&&pickOf(p);
      if(!pk||pk.done||draftId(pk)!==s.pick.d||!pk.offers[s.pick.i])s.pick=null;
      else if(pk.openT+dt>=DRAFT_ARM){pk.sel=s.pick.i;s.pick=null;s.q.length=0;s.q.push(0);}
    }
    if(!s.q.length&&s.want){
      if(p||G.players.length>=4)s.want=false;
      else if(st==='title'||st==='modesel'||st==='play')s.q.push(0);
    }
    if(s.q.length){s.down=s.q.shift();s.pad.buttons[s.down].pressed=true;}
  });
  if(st==='modesel')G.players.slice().forEach(function(p){if(isPhone(p)&&awayMs(p)>LOBBY_MS)unjoin(p);});
  else if(st==='play')ward(dt);
  else if(st==='levelup')draft(t);
}
// A hero whose phone is away. It stands still at once and can be hurt like
// anybody who stands still; only after ARM_S does a ward close around it: no
// harm, but no spells either, no target, no hold on the camera, and it cannot
// raise the fallen. Letting go is therefore never better than playing on, and
// each time in one wave the ward takes longer. When every hero still standing
// has lost its phone the game pauses instead.
function ward(dt){
  var up=G.players.filter(function(p){return !p.dead;}),here=up.filter(function(p){return !awayMs(p);});
  if(here.length)handResumed=false;
  if(up.length&&!here.length){
    if(!handResumed){G.state='paused';handResumed=true;return;}
    // somebody chose to go on without them: then they fight like everyone else
    up.forEach(function(p){p.away=false;});
    return;
  }
  up.forEach(function(p){
    var s=seatOf(p);
    if(!awayMs(p)){p.away=false;return;}
    var o=s||p; // an orphan keeps its own clock
    if(o.wave!==G.wave){o.wave=G.wave;o.drops=0;}
    o.goneT=(o.goneT||0)+dt;
    p.away=o.goneT>=ARM_S[Math.min(ARM_S.length-1,o.drops||0)];
    if(p.away)p.invuln=Math.max(p.invuln,0.3); // the wipes that ignore every other protection ignore this one too
  });
}
function draft(t){
  if(!G.levelupPicks||!G.players.some(function(p){return !awayMs(p);}))return; // nobody is waiting
  G.levelupPicks.forEach(function(pk){
    draftId(pk);
    if(pk.done)return;
    var a=Math.min(awayMs(pk.p),t-pk._at),o=pk.offers[0];
    if(a>(o&&o.kind==='school'?PATH_MS:PICK_MS))takeOffer(pk,true);
  });
}

// ---------- what each phone shows ----------
function tell(){
  if(!out)return;
  var ids=[];
  seats.forEach(function(s){
    var p=heroOf(s);if(p)ids.push(s.id);
    if(!s.on)return;
    if(p){
      var key=p.col+'/'+(p.school||'');
      if(s.spr!==key){s.spr=key;var u=portrait(p);if(u)send({t:'v',id:s.id,v:{v:'spr',u:u}});}
    }
    var v=viewFor(s,p);if(!v)return;
    var j=JSON.stringify(v);
    if(j!==s.sent){s.sent=j;send({t:'v',id:s.id,v:v});}
  });
  var sig=ids.join();
  if(sig!==heldSig){heldSig=sig;send({t:'held',ids:ids});}
}
function send(m){try{out(JSON.stringify(m));}catch(e){}}
function portrait(p){
  try{
    var f=heroFrame({col:p.col,school:p.school,faceX:0,faceY:1,moving:0,anim:0}),c=document.createElement('canvas');
    c.width=f.width;c.height=f.height;c.getContext('2d').drawImage(f,0,0);
    var u=c.toDataURL('image/png');return u.length<20000?u:null;
  }catch(e){return null;}
}
function viewFor(s,p){
  var L=s.lang,st=G.state;
  if(!p){
    var claims=G.players.filter(claimable).map(function(q){return {i:q.idx,c:PCOLORS[q.col]};});
    return {v:'join',full:G.players.length>=4?1:0,want:s.want?1:0,lost:s.lost?1:0,run:st==='title'||st==='modesel'?0:1,claims:claims,l:L};
  }
  var me={p:p.idx+1,c:PCOLORS[p.col],i:p.col,l:L};
  if(st==='modesel'){
    var S=G.modeSel===2?(G.rushStart||1):0;
    me.v='menu';me.mode=G.modeSel;
    me.name=tl(['CLASSIC','ENDLESS','BOSS RUSH'][G.modeSel],L);
    me.sub=tl(['20 WAVES / 3 BOSSES','SURVIVE FOREVER','24 BOSSES, BACK TO BACK'][G.modeSel],L);
    if(S){me.boss=S;me.bossOf=RUSH_WAVES.length;me.bossName=tl(RUSH_ROSTER[S-1].name,L);}
    me.cols=PCOLORS;me.used=G.players.filter(function(q){return q!==p;}).map(function(q){return q.col;});
    me.n=G.players.length;
  }else if(st==='levelup'){
    var pk=pickOf(p),wait=G.levelupPicks.filter(function(x){return !x.done;}).map(function(x){return x.p.idx+1;});
    if(!pk||pk.done){
      me.v='wait';me.wait=wait;
      if(pk){var g=pk.got||cardOf(pk.offers[pk.sel]);if(g){me.got=tl(g.name,L);me.gc=g.col;}}
      return me;
    }
    var cards=pk.offers.map(cardOf);
    if(cards.some(function(c){return !c;}))return null; // the TV draws them first (this very frame)
    me.v='draft';me.d=draftId(pk);
    me.title=tl(pk.offers[0].kind==='school'?(p.school?'CHOOSE A SECOND PATH':'CHOOSE YOUR PATH'):pk.chain?'PICK YOUR FIRST SPELL':'LEVEL UP!  CHOOSE A BOON',L);
    me.cards=cards.map(function(c){
      var o={n:tl(c.name,L),t:tl(c.desc,L),c:c.col};
      if(c.tag)o.g=tl(c.tag,L);
      if(c.first)o.f=c.first.map(function(f){return [tl(f[0],L),f[1]];});
      return o;
    });
  }else if(st==='slot')me.v='slot';
  else if(st==='paused')me.v='paused';
  else if(st==='gameover'||st==='victory'){me.v='over';me.win=st==='victory'?1:0;}
  else if(p.dead){me.v='down';me.r=Math.round((p.reviveP||0)*10);}
  else me.v='play';
  return me;
}
// The words on a card are the ones renderLevelup puts on the TV (it leaves
// them on the offer as o.card); a path card reads its own table entry.
function cardOf(o){
  if(o.kind==='school'){
    var d=SCHOOLS[o.id];
    return {name:d.name,desc:(o.second&&d.second)||d.how||d.desc,col:d.col,tag:d.tag,first:(d.first||[]).map(function(id){return [WEAPONS[id].name,WEAPONS[id].col];})};
  }
  return o.card||null;
}

// ---------- drawn over the finished frame ----------
var qr=null;
function qrCanvas(){
  if(!qr&&link){
    var q=PHQR.encode(link,'M'),m=4,n=q.size+m*2;
    qr=document.createElement('canvas');qr.width=qr.height=n;
    var g=qr.getContext('2d');g.fillStyle='#fffaf0';g.fillRect(0,0,n,n);g.fillStyle='#0b0710';
    for(var y=0;y<q.size;y++)for(var x=0;x<q.size;x++)if(q.get(x,y))g.fillRect(x+m,y+m,1,1);
  }
  return qr;
}
function overlay(){
  var g=sctx,w=screenC.width,h=screenC.height,st=G.state,k=w/680,F=function(s){return Math.max(5,Math.round(s*k));};
  g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.imageSmoothingEnabled=false;
  if(st==='title')panel(g,w,h,w*0.018,h*0.255,Math.min(w*0.285,h*0.55),F,k);
  else if(st==='modesel')panel(g,w,h,w*0.018,h*0.58,Math.min(w*0.185,h*0.32),F,k);
  else if(st==='paused')panel(g,w,h,w*0.018,h*0.24,Math.min(w*0.28,h*0.50),F,k);
  if(st==='play'||st==='paused'||st==='levelup')awayMarks(g,w,h,F,k);
  if(st==='play'&&!down&&G.players.length<4)text(g,'PHONES: PAUSE TO SHOW THE CODE',w-6*k,h-19*k,F(6),'rgba(255,255,255,0.4)','right');
  g.restore();
}
function panel(g,w,h,x,y,s,F,k){
  x=Math.round(x);y=Math.round(y);
  var small=s<w*0.2,pad=Math.round(4*k),top=Math.round((small?11:15)*k),foot=Math.round((small?18:33)*k);
  var c=down||/^127\./.test(addr)?null:qrCanvas();
  // whole pixels per module: a blurred edge is what phones fail to read
  if(c)s=Math.max(1,Math.floor(s/c.width))*c.width;else s=Math.round(s);
  var W2=s+pad*2,H2=top+s+foot,cx=x+W2/2;
  g.fillStyle='rgba(10,6,14,0.92)';g.fillRect(x,y,W2,H2);
  g.fillStyle='#6b4a1e';g.fillRect(x,y,W2,k);g.fillRect(x,y+H2-k,W2,k);g.fillRect(x,y,k,H2);g.fillRect(x+W2-k,y,k,H2);
  g.fillStyle='#ffd23e';[[x,y],[x+W2-2*k,y],[x,y+H2-2*k],[x+W2-2*k,y+H2-2*k]].forEach(function(q){g.fillRect(q[0],q[1],2*k,2*k);});
  if(!c){
    text(g,down?'THE PHONE PROGRAM IS CLOSED':'THIS COMPUTER HAS NO NETWORK',cx,y+H2*0.42,fit(down?'THE PHONE PROGRAM IS CLOSED':'THIS COMPUTER HAS NO NETWORK',W2-pad*2,F(8)),'#ff9040','center');
    text(g,down?'START PLAY-TV AGAIN TO USE PHONES':'CONNECT IT TO YOUR WI-FI',cx,y+H2*0.42+12*k,fit(down?'START PLAY-TV AGAIN TO USE PHONES':'CONNECT IT TO YOUR WI-FI',W2-pad*2,F(6)),'#b3a184','center');
    return;
  }
  text(g,'SCAN TO PLAY',cx,y+(small?3:4)*k,fit('SCAN TO PLAY',W2-pad*2,F(small?7:10)),'#ffd23e','center');
  g.drawImage(c,x+pad,y+top,s,s);
  var a=link.replace(/^http:\/\//,''),yy=y+top+s+3*k;
  if(!small){text(g,'OR TYPE THIS IN ITS BROWSER',cx,yy,F(5.5),'#8a7f6c','center');yy+=8*k;}
  text(g,a,cx,yy,fit(a,W2-pad*2,F(small?7:10)),'#f5e9c8','center');yy+=(small?8:12)*k;
  text(g,'SAME WI-FI AS THIS COMPUTER',cx,yy,fit('SAME WI-FI AS THIS COMPUTER',W2-pad*2,F(small?5:5.5)),'#8a7f6c','center');
}
function fit(str,maxW,size){while(size>5&&uiTextW(tr(str),size)>maxW)size--;return size;}
// the hero of a phone that is away: a grey stone figure once the ward has
// closed, and a small phone over its head from the first moment
function awayMarks(g,w,h,F,k){
  var c=G.cam,z=w/c.w;
  G.players.forEach(function(p){
    if(p.dead||!awayMs(p))return;
    var x=(p.x-c.x+c.w/2)*z,y=(p.y-c.y+c.h/2)*z,b=Math.floor(clock()/450)%2;
    if(p.away){
      var f=heroFrame(p),fw=(f.uw||f.width)*z,fh=(f.uh||f.height)*z;
      g.filter='grayscale(1) brightness(1.05)';g.drawImage(f,Math.round(x-fw/2),Math.round(y-2*z-fh/2),Math.round(fw),Math.round(fh));g.filter='none';
      g.strokeStyle='rgba(200,205,220,0.55)';g.lineWidth=Math.max(1,z*0.5);g.beginPath();g.ellipse(x,y+5*z,8*z,3.5*z,0,0,TAU);g.stroke();
    }
    var py=y-17*z,u=Math.max(1,Math.round(k*0.9));
    g.fillStyle='#0b0710';g.fillRect(x-4*u,py-7*u,8*u,13*u);
    g.fillStyle=PCOLORS[p.col];g.fillRect(x-3*u,py-6*u,6*u,11*u);
    g.fillStyle='#0b0710';g.fillRect(x-2*u,py-5*u,4*u,7*u);
    if(b){g.fillStyle='#ff4d4d';g.fillRect(x-u,py-3*u,2*u,3*u);}
  });
}

// ---------- hooks: top-level functions of a classic script are writable ----------
var oUpdate=W.update,oRender=W.render,oFire=W.fireWeapon,oRelic=W.fireRelic,oTake=W.takeOffer,oldState='';
W.update=function(dt){before(dt);oUpdate(dt);};
W.render=function(){
  oRender();
  try{overlay();}catch(e){}
  tell();
};
// behind the ward a hero does not fight
W.fireWeapon=function(p,id,w,dt){if(!p.away)return oFire(p,id,w,dt);};
W.fireRelic=function(p,id,r,dt){if(!p.away)return oRelic(p,id,r,dt);};
// remember what was taken before a path card swaps the row for its spells
W.takeOffer=function(pick,forced){pick.got=cardOf(pick.offers[pick.sel]);return oTake(pick,forced);};

// ---------- the line to the program ----------
function stayAwake(){ // nobody touches this computer any more: keep the TV from going dark
  if(lock||!navigator.wakeLock||document.visibilityState!=='visible')return;
  lock=true;
  navigator.wakeLock.request('screen').then(function(l){lock=l;l.addEventListener('release',function(){lock=null;});},function(){lock=null;});
}
function connect(){
  fetch('/tv-key',{cache:'no-store'}).then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(key){
    var ws=new WebSocket('ws://'+location.host+'/tv?k='+encodeURIComponent(key));
    ws.onopen=function(){out=function(s){ws.send(s);};};
    ws.onmessage=function(e){receive(e.data);};
    ws.onclose=function(e){
      out=null;down=true;
      seats.forEach(function(s){s.on=false;s.x=s.y=0;});
      if(e.code===4409){console.warn('[phones] the game was opened in another tab; phones play there');return;}
      setTimeout(connect,1000);
    };
  }).catch(function(){down=true;setTimeout(connect,1500);});
}
if(typeof WebSocket!=='undefined'&&typeof fetch==='function'&&/^http/.test(location.protocol)){
  connect();
  document.addEventListener('visibilitychange',function(){if(seats.size)stayAwake();});
}
return {virtualPads:virtualPads,seats:seats,
  // for tools/test-phones.mjs and tools/play-phones.mjs
  _receive:receive,_wire:function(f){out=f;},_clock:function(f){clock=f;},_tell:tell,get link(){return link;}};
})();
