// What a frame costs to draw, on the built page, in its heaviest moments.
//   node tools/playtest/cost.mjs page.html[,other.html] [--size 390x844] [--scenes storm,power,ford,flood,boss,duet] [--who scene]
// Each scene is played by the bots with a fixed seed to the same moment, then that ONE frame is drawn
// again and again, then again at A.rounds later moments (mean and worst): `cpuMs` = processor time
// the whole browser spends on it, pixels flushed (not wall time: that lies on a busy machine); `ops` = canvas calls;
// `Mpx` = pixels touched (overdraw included). --who prints which functions the calls and pixels come from.
import {createRequire} from 'node:module';import fs from 'node:fs';import http from 'node:http';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT||'/opt/node-tools/node_modules/playwright');
const [,,PAGES,...rest]=process.argv,A={size:'390x844',scenes:'storm,power,ford,flood,boss,duet',n:20,rounds:5,cfg:'0'};
for(let i=0;i<rest.length;i+=2)A[rest[i].slice(2)]=rest[i+1];
const [w,h]=A.size.split('x').map(Number),files=PAGES.split(',');
const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(fs.readFileSync(files[+q.url.slice(1)||0]));}).listen(0);
const br=await chromium.launch(),HZ=100;
// processor milliseconds used so far by this script's own browser: every process under it
function cpu(){
  const kids={},st={};for(const d of fs.readdirSync('/proc')){if(!/^\d+$/.test(d))continue;try{const t=fs.readFileSync('/proc/'+d+'/stat','utf8'),q=t.slice(t.lastIndexOf(')')+2).split(' ');(kids[q[1]]||(kids[q[1]]=[])).push(d);st[d]=(+q[11]+ +q[12]);}catch(e){}}
  let sum=0;const go=p=>{for(const c of kids[p]||[]){sum+=st[c];go(c);}};go(String(process.pid));return sum*1000/HZ;
}
for(const sc of (A.who||A.scenes).split(',')){const P=[];for(let f=0;f<files.length;f++){
  const cx=await br.newContext({viewport:{width:w,height:h},deviceScaleFactor:3,isMobile:true,hasTouch:true}),pg=await cx.newPage();
  pg.on('pageerror',e=>console.log('PAGE ERROR',e.message));
  await pg.addInitScript(()=>{let z=11;Math.random=()=>{z|=0;z=z+0x6D2B79F5|0;let t=Math.imul(z^z>>>15,1|z);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};});
  await pg.goto('http://localhost:'+srv.address().port+'/'+f);
  const info=await pg.evaluate(([sc,cfg,zoom])=>{
    window.requestAnimationFrame=()=>0;const steps=PT_STEPS.slice();PT_STEPS.length=0;
    const draw=window.__draw=render;render=()=>{};PT.mates=3;PT.power=1;PT.myPath='illusion';PT.boss=5;if(sc==='storm'){PT.mates=2;PT.myPath='storm';}
    const id={storm:'path',power:'path',ford:'road',flood:'road',boss:'boss',duet:'duet'}[sc];
    if(sc==='storm'){const w=ptWish;ptWish=p=>['storm','illusion','stone'][p.idx]||w(p);}
    ptStart(PT_SCENES.find(s=>s.id===id));
    if(sc==='ford')startRoad('ford',{level:9,school:['destro','frost','necro','illusion']});
    if(sc==='flood')startRoad('slagmaw',{level:9,school:['destro','frost','necro','illusion'],keep:{graves:3,piers:4}});
    const ai={t:0,dir:1,lx:0,ly:0,stuck:0,mx:0,my:0,slot:3},mem={};let best=null;
    const secs={storm:22,power:22,ford:26,flood:150,boss:30,duet:20}[sc];
    if(zoom&&PT.zoom)PT.zoom.tall=PT.zoom.wide=zoom.split(',').map(Number);
    let i=0;const one=()=>{
      const me=G.players[0];if(G.state==='gameover'||G.state==='victory')return;
      if(G.state==='levelup'){for(const m of G.levelupPicks)while(!m.done){ptAutoSel(m);takeOffer(m,false);}}
      if(!me.dead){if(G.road){const s=ROADBOTS.play(G,me,mem,{style:'verb'});PT.stick.x=s.x;PT.stick.y=s.y;}else if(i%7===0){ptThink(me,ai);PT.stick.x=ai.mx;PT.stick.y=ai.my;}}
      PT.frozen=false;PT.screen=null;if(G.boss&&sc==='flood')for(const p of G.players){p.hp=p.maxhp;}
      update(1/60);updateCamera(1/60);i++;
    };window.__play=n=>{for(let k=0;k<n;k++)one();PT.screen=null;PT.frozen=false;};
    while(i<secs*60){one();if(G.state==='gameover'||G.state==='victory')break;
      if(sc==='flood'&&G.road.flood&&G.time-G.road.flood>7)break;
      if((sc==='power'&&i>900&&G.particles.length>450||sc==='storm'&&i>900&&G.fx.length>40))break;
    }
    PT.screen=null;PT.frozen=false;for(let i=0;i<+cfg;i++)steps[i]();
    for(let i=0;i<3;i++)draw();
    return {t:Math.round(G.time),foes:G.enemies.length,parts:G.particles.length,fx:G.fx.length,view:view.width+'x'+view.height};
  },[sc,A.cfg,A.zoom||'']);
  const cost=await pg.evaluate(who=>{ // count, one frame
    const P=CanvasRenderingContext2D.prototype,keep={},by={},tot={ops:0,px:0};
    const add=(c,m,px)=>{tot.ops++;tot.px+=px;if(!who)return;const L=new Error().stack.split('\n').slice(3).map(s=>(s.match(/at (?:Object\.|Array\.)?([\w$.]+)[^:]*.*:(\d+):\d+/)||[]));let k=L[0][1]||'?';if(/^(drawSpriteC|glow|text|glowLine|ptLine|ptWrap|glowSprite)$/.test(k))k=k+'<'+(L[1]&&L[1][1]||'?')+':'+(L[1]&&L[1][2]||'');else k+=':'+L[0][2];k=(c===lctx?'LIGHT ':c===sctx?'SCREEN ':c===ctx?'':'BAKE ')+m+' '+k;const b=by[k]||(by[k]={n:0,px:0});b.n++;b.px+=px;};
    const area=(c,w,h)=>{const t=c.getTransform();return Math.min(Math.abs(w*h*t.a*t.d)||0,c.canvas.width*c.canvas.height);};
    for(const m of ['fillRect','clearRect','drawImage','stroke','fill','fillText','strokeText','strokeRect']){keep[m]=P[m];P[m]=function(...a){let px=0;if(m==='fillRect'||m==='clearRect')px=area(this,a[2],a[3]);else if(m==='drawImage')px=a.length===9?area(this,a[7],a[8]):a.length===5?area(this,a[3],a[4]):area(this,a[0].width,a[0].height);else if(m==='fill')px=(this.__r||0);add(this,m,px);return keep[m].apply(this,a);};}
    const arc=P.arc,ell=P.ellipse,bp=P.beginPath;P.beginPath=function(){this.__r=0;return bp.call(this);};P.arc=function(...a){this.__r=(this.__r||0)+area(this,a[2]*1.77,a[2]*1.77);return arc.apply(this,a);};P.ellipse=function(...a){this.__r=(this.__r||0)+area(this,a[2]*1.77,a[3]*1.77);return ell.apply(this,a);};
    const p0=G.particles.length;__draw();for(const m in keep)P[m]=keep[m];P.arc=arc;P.ellipse=ell;P.beginPath=bp;
    return {ops:tot.ops,Mpx:+(tot.px/1e6).toFixed(2),lights:lightN,by};
  },!!A.who);
  await pg.evaluate(()=>{ // one part left out at a time
    const P=CanvasRenderingContext2D.prototype,di=P.drawImage,st=P.stroke,fi=P.fill,none=()=>{};
    window.__V={base(){},lightAll(){const o=LIGHT_ON;LIGHT_ON=false;return ()=>{LIGHT_ON=o;};},lightBlend(){P.drawImage=function(c,...a){if(c===lightC)return;return di.call(this,c,...a);};},glows(){const m=LIGHT_MAX;LIGHT_MAX=0;return ()=>{LIGHT_MAX=m;};},
      particles(){const q=G.particles;G.particles=[];return ()=>{G.particles=q;};},numbers(){const q=G.texts;G.texts=[];return ()=>{G.texts=q;};},fx(){const q=G.fx;G.fx=[];return ()=>{G.fx=q;};},bullets(){const q=G.bullets;G.bullets=[];return ()=>{G.bullets=q;};},foes(){const q=G.enemies;G.enemies=[];return ()=>{G.enemies=q;};},
      hud(){const q=renderHUD;renderHUD=none;return ()=>{renderHUD=q;};},blit(){const q=blit;blit=()=>{ctx.getImageData(0,0,1,1);};return ()=>{blit=q;};},ground(){P.drawImage=function(c,...a){if(c.width===CHPX*DEN&&this===ctx)return;return di.call(this,c,...a);};},
      ...(window.__extra||{}),strokes(){P.stroke=none;},fills(){P.fill=none;}};
    window.__run=(k,n)=>{const np=G.particles.length,un=__V[k]();for(let i=0;i<n;i++){__draw();sctx.getImageData(0,0,1,1);G.particles.length=Math.min(G.particles.length,np);}if(un)un();P.drawImage=di;P.stroke=st;P.fill=fi;};
  });
  P.push({f,pg,cx,cost,info,T:{},bake:[]});
  if(f<files.length-1)continue;
  if(A.shot)for(const q of P){await q.pg.evaluate(()=>{const n=G.particles.length,k=G.shake;let z=5;const R=Math.random;Math.random=()=>{z=(z*1664525+1013904223)>>>0;return z/4294967296;};G.shake=0;__draw();Math.random=R;G.particles.length=n;G.shake=k;});await q.pg.screenshot({path:A.shot+sc+'-'+q.f+'.png'});}
  // all files side by side, turn about, best of four at each moment: a busy machine then hits them alike
  for(let r=0;r<+A.rounds;r++){
    for(const q of P){if(r)await q.pg.evaluate(()=>__play(100));q.bake.push(await q.pg.evaluate(()=>{const n=chunkCanvases.size,a=performance.now();__draw();sctx.getImageData(0,0,1,1);const t=performance.now()-a;return [chunkCanvases.size-n,+t.toFixed(0)];}));await q.pg.evaluate(()=>__run('base',2));}
    const best=P.map(()=>({}));
    for(let k=0;k<4;k++)for(const [i,q] of P.entries())for(const v of A.ablate?await q.pg.evaluate(()=>Object.keys(__V)):A.only?['base',...A.only.split(',')]:['base']){const c0=cpu();await q.pg.evaluate(([v,n])=>__run(v,n),[v,+A.n]);best[i][v]=Math.min(best[i][v]||1e9,(cpu()-c0)/+A.n);}
    P.forEach((q,i)=>{for(const v in best[i])(q.T[v]||(q.T[v]=[])).push(best[i][v]);});
  }
  for(const {f,cx,cost,info,T,bake} of P){
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length,ms={cpuMs:+avg(T.base).toFixed(1),worst:+Math.max(...T.base).toFixed(1)};
  if(A.ablate||A.only)ms.without=Object.keys(T).slice(1).map(k=>[k,ms.cpuMs-avg(T[k])]).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v.toFixed(1)).join(', ');
  const by=cost.by;if(A.bake)ms.bake=JSON.stringify(bake);delete cost.by;console.log(sc.padEnd(6),files[f].split('/').pop().padEnd(12),JSON.stringify({...ms,...cost,...info}));
  if(A.who){const L=Object.entries(by);console.log('-- by pixels');for(const [k,v] of L.sort((a,b)=>b[1].px-a[1].px).slice(0,22))console.log((v.px/1e6).toFixed(3).padStart(8),String(v.n).padStart(5),k);console.log('-- by calls');for(const [k,v] of L.sort((a,b)=>b[1].n-a[1].n).slice(0,26))console.log(String(v.n).padStart(6),(v.px/1e6).toFixed(3).padStart(8),k);}
  await cx.close();
  }
}}
await br.close();srv.close();
