// The phone page. One thumb anywhere is the stick. Everything else on screen is
// what the TV asked for (see viewFor in tv.js); words from the network are only
// ever set as text, never as HTML.
(function(){
'use strict';
var $=function(id){return document.getElementById(id);},body=document.body,view=$('view'),ring=$('ring'),knob=$('knob'),sheet=$('sheet'),veil=$('veil');

// ---------- words ----------
var T={
  en:{tap:'TAP TO PLAY',tap2:'YOUR THUMB MOVES YOUR HERO.\nWATCH THE TV.',late:'THE FIGHT IS ON. TAP TO JOIN IT.',want:'YOU ARE IN AS SOON AS THE OTHERS ARE READY',full:'THE PARTY IS FULL',full2:'4 of 4 are playing. Stay here: if somebody leaves, you can join.',
    claim:'TAKE OVER P',claim2:'its phone is away',lostT:'YOUR HERO WAS GIVEN AWAY',lost:'You were gone for a while and another phone took it over.',
    start:'START',color:'YOUR COLOUR',play:'PUT YOUR THUMB ANYWHERE\nAND WATCH THE TV',down:'YOU ARE DOWN',down2:'A friend can raise you:\nthey stand on you.',
    take:'TAP AGAIN TO TAKE',got:'TAKEN',wait:'WAITING FOR ',paused:'PAUSED',resume:'CONTINUE',win:'VICTORY',over:'GAME OVER',again:'PLAY AGAIN',title:'BACK TO THE TITLE',slot:'LOOK AT THE TV',skip:'TAP TO SKIP',
    code:'TYPE THE CODE FROM THE TV',code2:'Or scan the square on the TV with your camera.',bad:'THAT CODE IS NOT RIGHT',bad2:'Look at the TV: it may have a new code.',go:'GO',slow:'TOO MANY WRONG CODES',slow2:'Wait a minute, then scan the TV again.',crowd:'TOO MANY PHONES',crowd2:'Eight are connected already.',
    re:'FINDING THE TV',re2:'Your hero waits for you.',re3:'Still nothing? Check that this phone is on the same Wi-Fi as the TV.',notv:'WAITING FOR THE GAME',notv2:'Open the game on the TV computer.',tab:'OPEN IN ANOTHER TAB',tab2:'This phone is already playing there.',here:'PLAY HERE',
    pause:'PAUSE FOR EVERYONE',leave:'LEAVE THE GAME',sure:'SURE? YOUR HERO STAYS BEHIND',back:'BACK',lang:'ESPAÑOL',sig:'delay to the TV computer: '},
  es:{tap:'TOCA PARA JUGAR',tap2:'TU PULGAR MUEVE A TU HÉROE.\nMIRA LA TELE.',late:'LA BATALLA HA EMPEZADO. TOCA PARA ENTRAR.',want:'ENTRAS EN CUANTO LOS DEMÁS ESTÉN LISTOS',full:'EL GRUPO ESTÁ COMPLETO',full2:'Juegan 4 de 4. Quédate aquí: si alguien se va, podrás entrar.',
    claim:'TOMAR EL HÉROE P',claim2:'su móvil no está',lostT:'TU HÉROE TIENE OTRO DUEÑO',lost:'Estuviste fuera un rato y otro móvil lo tomó.',
    start:'EMPEZAR',color:'TU COLOR',play:'PON EL PULGAR DONDE QUIERAS\nY MIRA LA TELE',down:'HAS CAÍDO',down2:'Un amigo puede levantarte:\nque se ponga sobre ti.',
    take:'TOCA OTRA VEZ PARA ELEGIR',got:'ELEGIDO',wait:'ESPERANDO A ',paused:'PAUSA',resume:'SEGUIR',win:'VICTORIA',over:'FIN DE LA PARTIDA',again:'JUGAR OTRA VEZ',title:'VOLVER AL TÍTULO',slot:'MIRA LA TELE',skip:'TOCA PARA SALTAR',
    code:'ESCRIBE EL CÓDIGO DE LA TELE',code2:'O escanea el cuadro de la tele con la cámara.',bad:'ESE CÓDIGO NO VALE',bad2:'Mira la tele: puede tener un código nuevo.',go:'ENTRAR',slow:'DEMASIADOS CÓDIGOS MALOS',slow2:'Espera un minuto y vuelve a escanear la tele.',crowd:'DEMASIADOS MÓVILES',crowd2:'Ya hay ocho conectados.',
    re:'BUSCANDO LA TELE',re2:'Tu héroe te espera.',re3:'¿Nada? Mira que este móvil use el mismo wifi que la tele.',notv:'ESPERANDO AL JUEGO',notv2:'Abre el juego en el ordenador de la tele.',tab:'ABIERTO EN OTRA PESTAÑA',tab2:'Este móvil ya está jugando allí.',here:'JUGAR AQUÍ',
    pause:'PAUSA PARA TODOS',leave:'SALIR DEL JUEGO',sure:'¿SEGURO? TU HÉROE SE QUEDA',back:'VOLVER',lang:'ENGLISH',sig:'retraso hasta el ordenador de la tele: '}
};
// ---------- memory: the phone's own store, or this page's if it has none ----------
var mem={};
function load(k){try{var v=localStorage.getItem('phone_'+k);if(v!==null)return v;}catch(e){}return mem[k]===undefined?null:mem[k];}
function save(k,v){mem[k]=v;try{localStorage.setItem('phone_'+k,v);}catch(e){}}
var lang=load('lang')||(/^es/i.test(navigator.language||'')?'es':'en');
function t(k){return T[lang][k];}
var code=(/^\/([A-Za-z0-9]{4})$/.exec(location.pathname)||[])[1];code=code?code.toUpperCase():null;

function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)String(text).split('\n').forEach(function(s,i){if(i)e.appendChild(document.createElement('br'));e.appendChild(document.createTextNode(s));});return e;}
function put(box){box.textContent='';for(var i=1;i<arguments.length;i++)if(arguments[i])box.appendChild(arguments[i]);}
// A tap counts on its own finger: browsers send no click while the other thumb
// still rests on the glass, which is exactly where it is when cards appear.
function onTap(b,fn){
  var id=null,x=0,y=0,at=0;
  b.addEventListener('touchstart',function(e){var p=e.changedTouches[0];id=p.identifier;x=p.clientX;y=p.clientY;},{passive:true});
  b.addEventListener('touchcancel',function(){id=null;}); // it became a scroll
  b.addEventListener('touchend',function(e){
    var p=e.changedTouches[0];if(p.identifier!==id)return;
    id=null;if(Math.hypot(p.clientX-x,p.clientY-y)>14)return;
    if(e.cancelable)e.preventDefault();at=Date.now();awake();fn(b);
  });
  b.addEventListener('click',function(){if(Date.now()-at>700){awake();fn(b);}});
}
function button(cls,text,fn){var b=el('button',cls,text);b.type='button';onTap(b,fn);return b;}
function buzz(p){try{if(navigator.vibrate)navigator.vibrate(p);}catch(e){}} // iPhones have none: the colours say the same

// ---------- the line ----------
var ws=null,tries=0,timer=0,heard=0,stopped=false,sentAt=0,lastMsg='',trail=0,trip=0,pingAt=0,joined=false;
function send(s){if(ws&&ws.readyState===1){try{ws.send(s);return true;}catch(e){}}return false;}
function act(a,d,i){var m={a:a};if(d!==undefined&&d!==null)m.d=d;if(i!==undefined)m.i=i;send(JSON.stringify(m));}
function connect(){
  clearTimeout(timer);timer=0;
  if(!code||stopped||document.hidden)return;
  if(ws){var o=ws;ws=null;o.onopen=o.onmessage=o.onclose=null;try{o.close();}catch(e){}}
  var tok=load('code')===code?load('token'):null,col=load('col'),me;
  try{me=new WebSocket('ws://'+location.host+'/pad?c='+code+(tok?'&t='+encodeURIComponent(tok):'')+'&l='+lang+(col!==null?'&k='+col:''));}catch(e){retry();return;}
  ws=me;heard=Date.now();
  me.onmessage=function(e){if(ws===me){heard=Date.now();got(e.data);}};
  me.onclose=function(e){
    if(ws!==me)return;
    ws=null;letGo();
    if(e.code===4401){stopped=true;askCode(t('bad'),t('bad2'));}
    else if(e.code===4429){stopped=true;say(t('slow'),t('slow2'));}
    else if(e.code===4409){stopped=true;say(t('tab'),t('tab2'),t('here'),function(){stopped=false;connect();});}
    else if(e.code===4403){say(t('crowd'),t('crowd2'));timer=setTimeout(connect,4000);}
    else retry();
  };
}
function retry(){
  if(stopped||timer)return;
  tries++;if(cur)lost();else say(t('re'),tries>4?t('re3'):'');
  timer=setTimeout(connect,Math.min(2000,150*Math.pow(1.7,tries)));
}
setInterval(function(){
  if(document.hidden||!ws)return;
  var now=Date.now();
  // the program speaks every second; silence means a dead line that still looks open
  if(now-heard>3000){var o=ws;o.onclose({code:0});try{o.close();}catch(e){}return;}
  if(now-pingAt>2000){pingAt=now;send('p'+(Math.round(performance.now())%1e9));}
  if(now-sentAt>=(finger!==null?95:300))stick(true);
},50);
// a locked screen or a phone call: let go of the stick on the way out, and on
// the way back do not trust the old line, it is often dead without saying so
function away(){letGo();send('h');}
function back(){
  if(document.hidden||stopped||!code)return;
  tries=0;awake();
  if(!ws||ws.readyState!==1){connect();return;}
  stick(true);var was=heard;pingAt=0;send('p1');
  setTimeout(function(){if(heard===was&&!document.hidden)connect();},700);
}
document.addEventListener('visibilitychange',function(){document.hidden?away():back();});
addEventListener('pagehide',away);addEventListener('pageshow',function(e){if(e.persisted)back();});addEventListener('online',back);

function got(s){
  if(s==='k')return;
  if(s[0]==='p'){trip=Math.max(0,Math.round(performance.now())%1e9-(+s.slice(1)));if(!sheet.hidden&&$('sig'))$('sig').textContent=t('sig')+trip+' ms';return;}
  var m;try{m=JSON.parse(s);}catch(e){return;}
  if(m.v==='hi'){save('code',code);save('token',m.t);tries=0;return;}
  if(m.v==='spr'){if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.u))portrait(m.u);return;}
  show(m);
}

// ---------- the thumb ----------
// The first touch is the centre, wherever it lands; past R the centre follows
// the thumb, so turning round is always one short move. DEAD..R becomes the
// game's own slow..full range.
var finger=null,ox=0,oy=0,sx=0,sy=0,DEAD=5,R=38;
function steers(){return cur&&(cur.v==='play'||cur.v==='down')&&sheet.hidden&&veil.hidden;}
function stick(force){
  var ok=steers(),s='m'+(ok?sx:0)+','+(ok?sy:0),now=performance.now();
  if(s===lastMsg&&!force)return;
  // never queue behind a slow line: what goes out next is where the thumb is then
  if(ws&&ws.bufferedAmount>0&&!force||(s!=='m0,0'&&now-stick.at<14&&!force)){if(!trail)trail=setTimeout(function(){trail=0;stick();},15);return;}
  if(send(s)){lastMsg=s;stick.at=now;sentAt=Date.now();}
}
stick.at=0;
function move(x,y){
  var dx=x-ox,dy=y-oy,d=Math.hypot(dx,dy);
  if(d>R){ox=x-dx/d*R;oy=y-dy/d*R;dx=x-ox;dy=y-oy;d=R;}
  var k=d<=DEAD?0:(0.27+0.73*(d-DEAD)/(R-DEAD))/d*100;
  sx=Math.round(dx*k);sy=Math.round(dy*k);
  ring.style.transform='translate('+ox+'px,'+oy+'px)';knob.style.transform='translate('+x+'px,'+y+'px)';
  stick();
}
function letGo(){finger=null;sx=sy=0;body.classList.remove('touch');stick();}
function free(e){return !(e.target&&e.target.closest&&e.target.closest('[data-ui]'));}
document.addEventListener('touchstart',function(e){
  if(!free(e))return;
  e.preventDefault(); // no scroll, zoom, callout, text selection or swipe-back starts from here
  if(finger!==null)return;
  var p=e.changedTouches[0];finger=p.identifier;ox=p.clientX;oy=p.clientY;
  body.classList.add('touch');hint('');move(ox,oy);
},{passive:false});
document.addEventListener('touchmove',function(e){
  if(!(e.target.closest&&e.target.closest('.cards')))e.preventDefault();
  for(var i=0;i<e.changedTouches.length;i++){var p=e.changedTouches[i];if(p.identifier===finger)move(p.clientX,p.clientY);}
},{passive:false});
function lift(e){
  awake();
  for(var i=0;i<e.changedTouches.length;i++)if(e.changedTouches[i].identifier===finger){
    letGo();
    // the other thumb was already down: it takes over from where it is
    for(var j=0;j<e.touches.length;j++){var p=e.touches[j];if(free(p)){finger=p.identifier;ox=p.clientX;oy=p.clientY;body.classList.add('touch');move(ox,oy);break;}}
  }
}
document.addEventListener('touchend',lift);document.addEventListener('touchcancel',lift);
['gesturestart','contextmenu','selectstart','dblclick','dragstart'].forEach(function(n){document.addEventListener(n,function(e){if(e.target.tagName!=='INPUT')e.preventDefault();},{passive:false});});
// a mouse works too, for trying the page on a computer
document.addEventListener('mousedown',function(e){if(free(e)){finger='m';ox=e.clientX;oy=e.clientY;body.classList.add('touch');hint('');move(ox,oy);}});
document.addEventListener('mousemove',function(e){if(finger==='m')move(e.clientX,e.clientY);});
document.addEventListener('mouseup',function(){if(finger==='m')letGo();});
// the back gesture (or button) stays on this page
try{history.pushState(1,'');addEventListener('popstate',function(){history.pushState(1,'');});}catch(e){}

// ---------- a screen that stays on ----------
var film=null,lock=null;
function awake(){
  if(!joined)return;
  if(navigator.wakeLock){ // https only; at home the film below does it
    if(!lock&&!document.hidden){lock=true;navigator.wakeLock.request('screen').then(function(l){lock=l;l.addEventListener('release',function(){lock=null;});},function(){lock=null;});}
    return;
  }
  if(!window.PH_AWAKE)return;
  if(!film){
    film=document.createElement('video');film.setAttribute('playsinline','');film.setAttribute('title','Pixel Horde');film.disableRemotePlayback=true;
    ['mp4','webm'].forEach(function(k){var s=document.createElement('source');s.src=PH_AWAKE[k];s.type='video/'+k;film.appendChild(s);});
    // no loop attribute (iPhones then let the screen sleep): start again by hand
    film.addEventListener('timeupdate',function(){if(film.currentTime>8)film.currentTime=0;});
    film.addEventListener('ended',function(){film.currentTime=0;film.play().catch(function(){});});
    film.style.cssText='position:absolute;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
    body.appendChild(film);
  }
  if(film.paused)film.play().catch(function(){});
}
function wide(){ // Android: hide the address bar and keep edge swipes out of the way
  var d=document.documentElement;
  if(d.requestFullscreen&&!document.fullscreenElement&&/Android/i.test(navigator.userAgent))d.requestFullscreen({navigationUI:'hide'}).catch(function(){});
}

// ---------- what is on screen ----------
var cur=null,hero=null,hintT=0,armAt=0,chosen=-1;
function portrait(u){var im=new Image();im.onload=function(){hero=im;paint($('hero'));document.querySelectorAll('.me canvas').forEach(paint);};im.src=u;}
function paint(c){if(!hero)return;c.width=hero.width;c.height=hero.height;c.getContext('2d').drawImage(hero,0,0);}
function hint(s){clearTimeout(hintT);var h=$('hint');if(!s){h.className='';return;}put(h);h.appendChild(el('span','',s));h.className='on';hintT=setTimeout(function(){h.className='';},6000);}
function say(a,b,label,fn){put(veil,el('h2','',a),b?el('p','',b):null,label?button('plate',label,function(){fn();}):null);veil.hidden=false;letGo();}
function lost(){
  put(veil,el('div','dots','····'),el('h2','',t('re')),el('p','big',cur&&cur.p?t('re2'):''),tries>4?el('p','',t('re3')):null);
  veil.hidden=false;sheet.hidden=true;
}
function show(m){
  if(m.v==='notv'){cur=null;body.className='';say(t('notv'),t('notv2'));return;}
  var was=cur,same=was&&was.v===m.v;cur=m;veil.hidden=true;
  if(!same||(m.v!=='play'&&m.v!=='down'))sheet.hidden=sheet.hidden||!same;
  if(m.c){body.style.setProperty('--c',m.c);$('num').textContent='P'+m.p;joined=true;if(m.i!==undefined)save('col',m.i);}
  body.className=m.v+(m.p?' mine':'')+(finger!==null?' touch':'');
  if(m.v!=='draft')chosen=-1;
  if(!same){
    armAt=performance.now()+500; // a thumb that was steering must not press what just appeared under it
    if(m.v==='down')buzz([260,90,260]);
    else if(m.v==='play'&&was&&was.v==='down')buzz([50,50,50,50,160]);
    else if(m.v==='draft')buzz(35);
    else if(m.v==='menu'&&was&&was.v==='join')buzz(60);
    if(m.v==='play'&&(!was||was.v==='menu'||was.v==='join'))hint(t('play'));else if(m.v!=='play')hint('');
  }
  (VIEWS[m.v]||function(){put(view);})(m,same,was);
  stick(true);
}
function armed(){return performance.now()>=armAt;}
function langButton(){return button('corner',t('lang'),function(){lang=lang==='es'?'en':'es';save('lang',lang);act('lang',null,lang==='es'?1:0);document.documentElement.lang=lang;if(cur)show(cur);else askCode();});}
var VIEWS={
  join:function(m){
    joined=false;body.style.removeProperty('--c');
    var list=m.claims.map(function(c){var b=button('plate',t('claim')+(c.i+1),function(){joined=true;awake();wide();act('claim',null,c.i);});b.style.setProperty('--e',c.c);b.style.color=c.c;var s=el('small','',t('claim2'));s.style.cssText='display:block;color:#a3977f;font-size:.7em';b.appendChild(s);return b;});
    var claims=null;if(list.length){claims=el('div','stack');list.forEach(function(b){claims.appendChild(b);});}
    if(m.full)return put(view,m.lost?el('h2','lost',t('lostT')):null,m.lost?el('p','',t('lost')):null,el('h2','',t('full')),el('p','',t('full2')),claims,langButton());
    if(m.want)return put(view,el('h2','',t('want')),langButton());
    var go=function(){joined=true;awake();wide();act('join');};
    if(m.lost||claims){var b=button('plate go',m.lost?t('tap'):t('tap'),go);
      return put(view,m.lost?el('h2','lost',t('lostT')):el('h1','','PIXEL HORDE'),m.lost?el('p','',t('lost')):null,b,claims,langButton());}
    // nothing to choose: the whole screen is the button
    var w=button('',undefined,go);w.id='whole';
    w.appendChild(el('h1','','PIXEL HORDE'));w.appendChild(el('span','tap',t('tap')));w.appendChild(el('p','big',m.run?t('late'):t('tap2')));
    put(view,w,langButton());
  },
  menu:function(m){
    var me=el('div','me'),c=el('canvas');me.appendChild(c);paint(c);me.appendChild(el('b','','P'+m.p));
    var q=el('div','quest'),mid=el('div');
    q.appendChild(button('arrow','◀',function(){act('mode',-1);}));mid.appendChild(el('b','',m.name));mid.appendChild(el('small','',m.sub));q.appendChild(mid);q.appendChild(button('arrow','▶',function(){act('mode',1);}));
    if(m.boss){var r=el('div','quest'),n=el('div');r.appendChild(button('arrow','−',function(){act('boss',-1);}));n.appendChild(el('small','',m.boss+' / '+m.bossOf));n.appendChild(el('br'));n.appendChild(el('small','',m.bossName));r.appendChild(n);r.appendChild(button('arrow','+',function(){act('boss',1);}));var qq=el('div');qq.style.width='100%';qq.style.maxWidth='420px';qq.appendChild(q);qq.appendChild(r);q=qq;q.className='';}
    var d=el('div','dye');d.appendChild(el('p','',t('color')));
    m.cols.forEach(function(c,i){var b=button(i===m.i?'on':'','',function(){act('col',null,i);});b.style.background=c;b.disabled=m.used.indexOf(i)>=0;b.setAttribute('aria-label',t('color')+' '+(i+1));d.appendChild(b);});
    var go=el('div','launch');go.appendChild(button('plate go',t('start')+(m.n>1?' ('+m.n+')':''),function(){if(armed())act('start');}));
    put(view,me,q,d,go);
  },
  play:function(){put(view);},
  down:function(m,same){
    if(!same){var r=el('div');r.id='rise';r.appendChild(el('i'));put(view,el('h2','',t('down')),el('p','big',t('down2')),r);view.firstChild.style.color='#ff5a6e';}
    var b=view.querySelector('#rise i');if(b)b.style.width=m.r*10+'%';
  },
  draft:function(m,same,was){
    if(same&&was.d===m.d&&was.l===m.l)return;
    if(!same||was.d!==m.d){chosen=-1;armAt=performance.now()+500;}
    var top=el('div','top'),list=el('div','cards'+(m.cards.length>3?' many':''));
    top.appendChild(el('b','','P'+m.p));top.appendChild(el('h2','',m.title));
    m.cards.forEach(function(c,i){
      var b=button('card'+(i===chosen?' on':''),undefined,function(){
        if(!armed())return;
        if(chosen===i){act('pick',m.d,i);buzz(50);b.querySelector('.take').textContent='✓';return;}
        chosen=i;act('sel',m.d,i);buzz(15);
        list.querySelectorAll('.card').forEach(function(x,j){x.classList.toggle('on',j===i);});
        if(b.scrollIntoView)b.scrollIntoView({block:'nearest'});
      });
      b.style.setProperty('--k',c.c||'#d8c9a3');
      var n=el('span','n');n.appendChild(el('span','',c.n));if(c.g)n.appendChild(el('span','g',c.g));b.appendChild(n);
      b.appendChild(el('span','t',c.t||''));
      if(c.f&&c.f.length){var f=el('span','f');c.f.forEach(function(x){var s=el('span'),k=el('i');k.style.background=x[1];s.appendChild(k);s.appendChild(document.createTextNode(x[0]));f.appendChild(s);});b.appendChild(f);}
      b.appendChild(el('span','take',t('take')));
      list.appendChild(b);
    });
    put(view,top,list);
  },
  wait:function(m){
    var g=null;if(m.got){g=el('div','done',m.got);g.style.color=m.gc;}
    put(view,g?el('p','',t('got')):null,g,m.wait.length?el('p','big',t('wait')+m.wait.map(function(i){return 'P'+i;}).join(', ')):null);
  },
  slot:function(){put(view,el('h2','',t('slot')),button('plate',t('skip'),function(){if(armed())act('skip');}));},
  paused:function(){put(view,el('h1','',t('paused')),button('plate go',t('resume'),function(){if(armed())act('resume');}));},
  over:function(m){
    var h=el('h1','',t(m.win?'win':'over')),s=el('div','stack');if(!m.win)h.style.color='#ff5a6e';
    s.appendChild(button('plate go',t('again'),function(){if(armed())act('again');}));s.appendChild(button('plate',t('title'),function(){if(armed())act('title');}));
    put(view,h,s);
  }
};
function askCode(a,b){
  cur=null;body.className='';
  var i=el('input');i.maxLength=4;i.autocapitalize='characters';i.autocomplete='off';i.spellcheck=false;i.setAttribute('autocorrect','off');i.setAttribute('aria-label',t('code'));
  var go=function(){var v=i.value.toUpperCase().replace(/[^A-Z0-9]/g,'');if(v.length!==4)return;i.blur();code=v;stopped=false;tries=0;try{history.replaceState(1,'','/'+v);}catch(e){}say(t('re'),'');connect();};
  i.addEventListener('input',function(){if(i.value.length===4)go();});
  put(view,a?el('h2','lost',a):null,b?el('p','',b):null,el('h2','',t('code')),i,el('p','',t('code2')),langButton());veil.hidden=true;
}
onTap($('more'),function(){
  if(!sheet.hidden){sheet.hidden=true;return;}
  letGo();
  var leave=button('plate',t('leave'),function(b){if(b.dataset.sure||cur.v==='menu'){act('leave');sheet.hidden=true;}else{b.dataset.sure=1;b.textContent=t('sure');b.style.color='#ff9040';}});
  var s=el('div','stack');
  if(cur&&(cur.v==='play'||cur.v==='down'))s.appendChild(button('plate',t('pause'),function(){act('pause');sheet.hidden=true;}));
  s.appendChild(button('plate',t('lang'),function(){lang=lang==='es'?'en':'es';save('lang',lang);act('lang',null,lang==='es'?1:0);sheet.hidden=true;show(cur);}));
  s.appendChild(leave);s.appendChild(button('plate mine',t('back'),function(){sheet.hidden=true;stick(true);}));
  var g=el('p');g.id='sig';g.textContent=t('sig')+trip+' ms';put(sheet,s,g);sheet.hidden=false;
});

// ---------- dark flagstones, drawn once ----------
(function(){
  var c=$('stone'),g=c.getContext('2d');
  function rnd(x,y){var n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296;}
  function draw(){
    var w=c.width=Math.ceil(innerWidth/4),h=c.height=Math.ceil(innerHeight/4),S=22,y,x;
    for(y=0;y<h;y++)for(x=0;x<w;x++){
      var r=y/14|0,o=(r&1)*11,bx=(x+o)/S|0,ix=(x+o)%S,iy=y%14,v=13+rnd(bx,r)*7+rnd(x+900,y)*4;
      if(ix===0||iy===0)v=5;else if(iy===1||ix===1)v+=6;else if(iy===13||ix===S-1)v-=5;
      g.fillStyle='rgb('+(v*1.05|0)+','+(v*.85|0)+','+(v*1.3|0)+')';g.fillRect(x,y,1,1);
    }
  }
  draw();
  var rt=0;addEventListener('resize',function(){letGo();clearTimeout(rt);rt=setTimeout(draw,120);}); // rotated, or the address bar moved
})();

document.documentElement.lang=lang;
if(code)connect();else askCode();
})();
