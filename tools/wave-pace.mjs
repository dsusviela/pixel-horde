// THE WAVES at play: a moving bot with real hp, and what a player would feel.
//   --screen 390x844: the phone page's window on that screen (tools/playtest/play.js, ptViewTick)
//   node tools/wave-pace.mjs [--n 1] [--seeds 1,2,3] [--to 5] [--dmg 1] [--path destro] [--nobuy] [--god] [--root dir] [--v]
// Reports, per wave: length, kills a minute, foes alive and on screen, the share of
// time with nothing within 110 px, levels; per run: gaps between levels and between
// new things (a level, a chest, a buy, a pickup), souls, close calls, downs, the end.
// --clumsy: a person, not a pilot. Acts on what it saw 300 ms ago, steers up to 25 degrees wrong,
// lets go for half a second every few seconds, backs off only when something is within 30 px,
// takes any card and reads a boss's tell only three times in five. Judge difficulty with this one; the plain bot only measures pace.
// --dmg multiplies all damage (weak/normal/strong builds: 1, 1.6, 2.5).
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const A=process.argv.slice(2),opt=(k,d)=>{const i=A.indexOf('--'+k);return i<0?d:(A[i+1]&&!A[i+1].startsWith('--')?A[i+1]:true);};
const ROOT=path.resolve(String(opt('root',path.dirname(new URL(import.meta.url).pathname)+'/..')));
const {boot}=await import(pathToFileURL(ROOT+'/tools/headless.mjs').href);
const N=+opt('n',1),TO=+opt('to',5),DMG=+opt('dmg',1),PATHS=String(opt('path','destro')).split(','),MAXMIN=+opt('min',14);
const dt=1/30;

// ---- the bot: gems and prizes pull, bodies and tells push; it walks to an
// altar it can pay when few foes are close. Everything reads plain G data.
export function drive(g,p,i,t,o={}){
  const G=g.G;let ax=0,ay=0;
  const pull=(x,y,k)=>{const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy)||1;ax+=dx/d*k;ay+=dy/d*k;};
  let near=0;
  for(const e of G.enemies){if(e.dead)continue;const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1,r=(o.clumsy?30:e.boss?90:46)+(e.r||5);
    if(d<r){const k=(1-d/r)*(e.boss?3:2.2);ax+=dx/d*k;ay+=dy/d*k;}if(d<130)near++;}
  for(const b of G.ebullets){const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy)||1;if(d<34){ax+=dx/d*1.6;ay+=dy/d*1.6;}}
  for(const f of G.fx){
    if(!f.boss&&f.kind!=='line'&&f.kind!=='tel')continue;
    if(o.clumsy&&(f.read??(f.read=Math.random()<0.6))===false)continue;
    if(f.kind==='line'){const c=Math.cos(f.a??f.ang??0),s=Math.sin(f.a??f.ang??0),dx=p.x-f.x,dy=p.y-f.y,al=dx*c+dy*s,la=-dx*s+dy*c;
      if(al>-20&&al<(f.len||200)+20&&Math.abs(la)<(f.w||40)/2+12){const k=la>=0?3:-3;ax+=-s*k;ay+=c*k;}}
    else if(f.r&&f.kind!=='safe'){const dx=p.x-f.x,dy=p.y-f.y,d=Math.hypot(dx,dy)||1;if(d<f.r+14){ax+=dx/d*3;ay+=dy/d*3;}}
  }
  // the glowing floor is plain to see: out of it, to the nearest dry ground
  if(o.clumsy&&G.lava){const at=g.lavaAt||(g.lavaAt=g.ev('(x,y)=>hazardAt(x,y)==="lava"||!!G.lava&&G.lava.has(Math.floor(x/TILE)+","+Math.floor(y/TILE))'));
    if(at(p.x,p.y)){let b=null;for(let r=16;r<90&&!b;r+=16)for(let k=0;k<8;k++){const x=p.x+Math.cos(k*Math.PI/4)*r,y=p.y+Math.sin(k*Math.PI/4)*r;if(!at(x,y)){b=[x,y];break;}}if(b)pull(b[0],b[1],3);}}
  // a boss is walked round, not backed away from: sideways when close, off the arena's edge
  if(G.boss&&!G.boss.dead){const b=G.boss,dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy)||1;
    if(d<100){const A=G.arena||G.cam,side=((A.x-p.x)*-dy+(A.y-p.y)*dx)>=0?1:-1;ax+=-dy/d*side*2.4+dx/d*(d<60?3:0.6);ay+=dx/d*side*2.4+dy/d*(d<60?3:0.6);}
    if(G.arena){const A=G.arena,ex=(p.x-A.x)/(A.w/2),ey=(p.y-A.y)/(A.h/2);if(Math.abs(ex)>0.75)ax-=Math.sign(ex)*2;if(Math.abs(ey)>0.7)ay-=Math.sign(ey)*2;}}
  // hateful strike: the closest body eats it, so be out of its reach when it lands
  const b=G.boss;if(o.clumsy&&b){if(!b.castName)b.read=null;else b.read??=Math.random()<0.6;}
  if(b&&!b.dead&&b.castName==='HATEFUL STRIKE'&&!(o.clumsy&&b.read===false)){const dx=p.x-b.x,dy=p.y-b.y,d=Math.hypot(dx,dy)||1;if(d<150){ax+=dx/d*4;ay+=dy/d*4;}}
  const safe=G.fx.find(f=>f.kind==='safe'&&f.t>0&&Math.hypot(f.x-p.x,f.y-p.y)<260);if(safe){const d=Math.hypot(safe.x-p.x,safe.y-p.y);return d<safe.r*0.4?[0,0]:[(safe.x-p.x)/d,(safe.y-p.y)/d];}
  let goal=null;
  const Y=G.yard;
  if(Y&&!o.nobuy&&G.waveState!=='boss')for(const s of Y.spots){if(s.off||s.price==null||G.souls<s.price)continue;
    const big=Y.spots.find(q=>q.id==='forge');if(big&&big!==s&&big.price!=null&&!big.rank&&G.souls>big.price*0.35&&!o.spend)continue; // it saves for the forge
    const d=Math.hypot(s.x-p.x,s.y-p.y);if(!goal||s.price<goal.s.price)goal={x:s.x,y:s.y,d,s};}
  if(G.slotChest)goal={x:G.slotChest.x,y:G.slotChest.y,d:0};
  const rare=G.pickups.find(k=>!k.dead&&Math.hypot(k.x-p.x,k.y-p.y)<220&&!(k.type==='heart'&&p.hp>p.maxhp*0.8));
  if(!goal&&rare)goal=rare;
  const hurry=near>14?0.45:1;
  if(goal){pull(goal.x,goal.y,Math.hypot(goal.x-p.x,goal.y-p.y)<6?0:1.1*hurry);if(goal.s&&Math.hypot(goal.x-p.x,goal.y-p.y)<(goal.s.r||16)*0.6&&near<8){return [0,0];}}
  if(G.lastFew&&!goal&&!G.gems.length)for(const e of G.enemies)if(!e.dead){pull(e.x,e.y,0.9);break;}
  let gx=0,gy=0,bd=170*170;for(const q of G.gems){const d=(q.x-p.x)**2+(q.y-p.y)**2;if(d<bd){bd=d;gx=q.x;gy=q.y;}}
  if(bd<170*170&&!goal)pull(gx,gy,0.8);
  const a=t*0.4+i*1.6+Math.sin(t*0.27);ax+=Math.cos(a)*0.45;ay+=Math.sin(a)*0.45;
  const l=Math.hypot(ax,ay);return l>0.12?[ax/l,ay/l]:[0,0];
}
// a sensible drafter: evolve, else level what it holds, else a new spell
function choose(g,pk,rnd){
  const o=pk.offers;if(o[0]&&o[0].kind==='school'){const w=PATHS[pk.p.school?1:pk.p.idx%PATHS.length]||PATHS[0];const k=o.findIndex(x=>x.id===w);return k<0?0:k;}
  if(rnd)return (rnd()*o.length)|0;
  const rank={evo:0,evob:1,new:2,up:3,pas:4};let b=0;o.forEach((x,i)=>{if((rank[x.kind]??5)<(rank[o[b].kind]??5))b=i;});return b;
}
export function run(seed){
  const g=boot(seed);g.ev('recordRun=()=>{}');g.G.state='title';
  for(let i=0;i<N;i++){g.addPad();g.ev('joinPlayer')(i,0);}
  g.ev('startRun')('classic');const G=g.G;
  if(DMG!==1)g.call('m=>FOE_MUL.push(()=>m)',DMG);
  // --hurt: where the damage comes from, by the function that dealt it
  if(opt('hurt',false)){const H=globalThis.HURT=globalThis.HURT||{};
    g.call(`f=>{for(const k of ['hurtPlayer','bossHit']){const o=eval(k);eval(k+'=(p,d)=>{const h=p.hp,w=new Error().stack;o(p,d);if(p.hp<h||p.dead)f(G.wave,w,(h-Math.max(0,p.hp))/p.maxhp);}');}}`,(w,st,v)=>{
      const k=st.split('\n').slice(2,4).map(x=>(x.match(/at (\S+)/)||[])[1]+(x.match(/:\d+(?=:)/g)||['']).pop()).join('<');H[w]=H[w]||{};H[w][k]=(H[w][k]||0)+v;});}
  const CL=!!opt('clumsy',false);let sd=seed*7919;const rnd=()=>{sd=(sd*1103515245+12345)&0x7fffffff;return sd/0x7fffffff;};
  const thumb=Array.from({length:N},()=>({q:[],err:0,errT:0,stop:0,next:2+rnd()*4}));
  const SC=String(opt('screen','')).split('x').map(Number);
  if(SC.length===2){const z=SC[0]<SC[1]?165:175,s=Math.min(Math.min(SC[0],SC[1])/z,3.4);G.view={x:0,y:0,w:SC[0]/s,h:SC[1]/s};
    g.ev('(()=>{const f=nearestEnemy;nearestEnemy=(x,y,r)=>f(x,y,G.aimScale&&!G.arena?Math.min(r,118/G.aimScale):r);})()');}
  const R={seed,rows:[],lv:[],news:[],buys:[],close:0,downs:0,end:'time',t:0};
  let w={w:G.wave,t:0,k:0,s:0,al:0,on:0,em:0,n:0,mx:0},t=0,low=[],dead=[],L=1,bought=0,chests=0,pick=0,souls=0,real=0;
  const row=()=>{R.rows.push({w:w.w,sec:t-w.t,kpm:(G.kills-w.k)/Math.max(1,t-w.t)*60,kills:G.kills-w.k,alive:w.al/w.n,on:w.on/w.n,mx:w.mx,hp:w.hp??1,mop:w.mop||0,few:w.few||0,empty:w.em/w.n,bare:w.bare||0,mr:w.mr||0,lv:G.level,souls:(G.soulsTotal||0)-w.s});};
  const tally=()=>G.players.reduce((a,p)=>a+p.maxhp+p.dmgMul*100+p.speedMul*100+Object.keys(p.weapons).length,0);
  while(t<MAXMIN*60){
    if(G.state==='levelup'){
      for(const pk of G.levelupPicks)if(!pk.done)pk.sel=choose(g,pk,CL?rnd:null);
      for(let i=0;i<N;i++)g.press(i,0);g.step(dt);for(let i=0;i<N;i++)g.release(i,0);g.step(dt);real+=2*dt;continue;}
    if(G.state==='slot'){g.step(dt);real+=dt;continue;}
    if(G.state!=='play')break;
    if(opt('god',false))for(const p of G.players)p.hp=p.maxhp; // does the run hold together to the end?
    G.players.forEach((p,i)=>{let v=p.dead?[0,0]:drive(g,p,i,t,{nobuy:!!opt('nobuy',false),clumsy:CL});
      if(CL){const h=thumb[i];h.q.push(v);v=h.q.length>Math.round(0.3/dt)?h.q.shift():[0,0];
        if((h.errT-=dt)<=0){h.errT=0.3+rnd()*0.5;h.err=(rnd()*2-1)*25*Math.PI/180;}
        if((h.next-=dt)<=0){h.stop=0.5;h.next=3+rnd()*4;}
        if(h.stop>0){h.stop-=dt;v=[0,0];}else{const c=Math.cos(h.err),q=Math.sin(h.err);v=[v[0]*c-v[1]*q,v[0]*q+v[1]*c];}}g.pads[i].axes[0]=v[0];g.pads[i].axes[1]=v[1];
      if(!p.dead){const q=p.hp/p.maxhp;if(q<0.3&&!low[i]){low[i]=1;R.close++;}if(q>0.5)low[i]=0;}
      if(p.dead&&!dead[i])R.downs++;dead[i]=p.dead;});
    const pc=G.pickups.length;
    g.step(dt);g.ev('updateCamera')(dt);t+=dt;if(G.view){const p=G.players[0],A=G.arena,z=(A?215:SC[0]<SC[1]?165:175),q=Math.min(Math.min(SC[0],SC[1])/z,3.4);G.view.w=SC[0]/q;G.view.h=SC[1]/q;G.view.x+=(p.x-G.view.x)*Math.min(1,dt*7);G.view.y+=(p.y-G.view.y)*Math.min(1,dt*7);}
    if(G.level!==L){R.lv.push(t);R.news.push(t);L=G.level;}
    const by=G.yard?G.yard.buys:0;if(by!==bought){bought=by;R.news.push(t);R.buys.push(Math.round(t));}
    if(!!G.reel&&!chests){R.news.push(t);R.chests=(R.chests||0)+1;}chests=!!G.reel;
    if((G.rareN||0)!==pick){pick=G.rareN;R.news.push(t);R.rares=(R.rares||0)+1;}
    if(G.wave!==w.w){row();w={w:G.wave,t,k:G.kills,s:G.soulsTotal||0,al:0,on:0,em:0,n:0,mx:0};if(G.wave>TO){R.end='reached '+G.wave;break;}}
    if(G.boss&&!G.boss.dead){const b=G.boss,p=G.players[0];if(R.bossRef!==b){R.bossRef=b;(R.bosses=R.bosses||[]).push(R.boss={boss:b.name,maxhp:Math.round(b.maxhp),waveDPS:Math.round(G.waveDPS),hero:Math.round(p.maxhp)});R.hits=[];R.b0=t;R.ph=p.hp;}
      if(p.hp<R.ph-3)R.hits.push(Math.round(t-R.b0)+':-'+Math.round(R.ph-p.hp)+(b.castName?'c':'')+(G.fx.some(f=>f.kind==='safe'&&f.t>0)?'S':'')+(b.ai&&b.ai.ringSafeT>0?'R':'')+'/'+(b.ai&&b.ai.cast||'')+'@'+Math.round(Math.hypot(p.x-b.x,p.y-b.y)));R.ph=p.hp;R.boss.left=Math.round(b.hp);R.boss.sec=Math.round(t-R.b0);}
    if(G.waveState==='fight'||G.waveState==='boss'){
      const c=G.view||G.cam,p=G.players.find(q=>!q.dead)||G.players[0];let al=0,on=0,cl=0;
      for(const e of G.enemies){if(e.dead)continue;al++;if(Math.abs(e.x-c.x)<c.w/2+4&&Math.abs(e.y-c.y)<c.h/2+4)on++;if((e.x-p.x)**2+(e.y-p.y)**2<110*110)cl=1;}
      w.al+=al;w.on+=on;w.em+=cl?0:1;w.hp=Math.min(w.hp??1,p.dead?0:p.hp/p.maxhp);if(G.waveState==='fight'&&G.waveSpawned>=G.waveQuota)w.mop=(w.mop||0)+dt;if(G.lastFew)w.few=(w.few||0)+dt;w.bare=(w.bare||0)+(on?0:dt);if(!on)w.run=(w.run||0)+dt;else w.run=0;w.mr=Math.max(w.mr||0,w.run||0);w.n++;w.mx=Math.max(w.mx,al);
    }else if(!w.n)w.n=1e-9;
  }
  if(G.state!=='play'&&!R.end.startsWith('reached')){R.end=G.state+' in wave '+G.wave;row();}
  if(R.end==='time'){const G2=G;console.log('HANG',G.wave,G.waveState,G.waveT.toFixed(0),'spawned',G.waveSpawned,G.waveQuota,'foes',G.enemies.length,JSON.stringify(G.enemies.slice(0,3).map(e=>[e.type,e.hp,e.x|0,e.y|0,e.dead,e.keeper,e.stunT,e.huntLv])),'p',G.players.map(p=>[p.x|0,p.y|0,p.hp|0,p.dead]),'few',G.lastFew,G.fewT,G.souls);}
  R.t=t;R.wave=G.wave;R.level=G.level;R.souls=G.souls||0;R.soulsTotal=G.soulsTotal||0;R.lives=G.yard?G.yard.used||0:0;
  return R;
}
const gaps=(a,end,from=0)=>{const b=[from,...a.filter(x=>x>from&&x<=end),end];let m=0;for(let i=1;i<b.length;i++)m=Math.max(m,b[i]-b[i-1]);return {max:m,avg:(end-from)/Math.max(1,b.length-2)};};
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const seeds=String(opt('seeds','1,2,3')).split(',').map(Number),all=[];
  for(const s of seeds){const R=run(s);all.push(R);
    if(opt('v',false)){console.log(`seed ${s}: ${R.end} ${(R.t/60).toFixed(1)} min`);for(const r of R.rows)console.log(`  w${r.w} ${r.sec.toFixed(0)}s kills ${r.kills} (${r.kpm.toFixed(0)}/min) alive ${r.alive.toFixed(0)} max ${r.mx} screen ${r.on.toFixed(0)} empty ${(r.empty*100).toFixed(0)}% lv ${r.lv} souls +${r.souls}`);
      console.log('  levels at',R.lv.map(x=>Math.round(x)).join(' '),'\n  buys at',R.buys.join(' '));}}
  if(opt('boss',false))for(const r of all)console.log(JSON.stringify(r.bosses),(r.hits||[]).join(' '));
  const mean=f=>all.reduce((a,r)=>a+f(r),0)/all.length;
  if(globalThis.HURT)for(const w in HURT)console.log('  hurt w'+w+': '+Object.entries(HURT[w]).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>k+' '+(100*v/all.length).toFixed(0)+'%').join(' | '));
  {const died=r=>r.end.startsWith('reached')?99:r.wave,c=f=>all.filter(f).length+'/'+all.length;
    console.log(`  died in waves 1-2: ${c(r=>died(r)<=2)}   reached 5: ${c(r=>died(r)>=5)}   beat the hulk: ${c(r=>died(r)>5)}   reached 10: ${c(r=>died(r)>=10)}   finished 10: ${c(r=>died(r)>10)}   second life used: ${mean(r=>r.lives).toFixed(1)}`);}
  console.log(`n${N} dmg x${DMG} ${PATHS} to wave ${TO}: `+all.map(r=>r.end).join(' | '));
  const ws=[...new Set(all.flatMap(r=>r.rows.map(x=>x.w)))].sort((a,b)=>a-b);
  for(const w of ws){const q=all.flatMap(r=>r.rows.filter(x=>x.w===w)),m=f=>q.reduce((a,x)=>a+f(x),0)/q.length;
    console.log(`  w${w} (${q.length}) ${m(x=>x.sec).toFixed(0)}s kills ${m(x=>x.kills).toFixed(0)} ${m(x=>x.kpm).toFixed(0)}/min alive ${m(x=>x.alive).toFixed(0)} (max ${m(x=>x.mx).toFixed(0)}) screen ${m(x=>x.on).toFixed(0)} empty ${(m(x=>x.empty)*100).toFixed(0)}% bare ${m(x=>x.bare).toFixed(1)}s (longest ${m(x=>x.mr).toFixed(1)}) spent->end ${m(x=>x.mop).toFixed(0)}s (last few ${m(x=>x.few).toFixed(0)}) lowest hp ${(m(x=>x.hp)*100).toFixed(0)}% lv ${m(x=>x.lv).toFixed(1)} souls +${m(x=>x.souls).toFixed(0)}`);}
  const g3=mean(r=>gaps(r.lv,Math.min(180,r.t)).avg),bossT=r=>{const f=r.rows.filter(x=>x.w<5);return f.reduce((a,x)=>a+x.sec,0);};
  console.log(`  levels: every ${g3.toFixed(0)}s in the first 3 min; longest gap before wave 5 ${mean(r=>gaps(r.lv,bossT(r)).max).toFixed(0)}s, after ${mean(r=>gaps(r.lv,r.t,bossT(r)).max).toFixed(0)}s; anything new: longest gap ${mean(r=>gaps(r.news,r.t).max).toFixed(0)}s, every ${mean(r=>gaps(r.news,r.t).avg).toFixed(0)}s`);
  console.log(`  wave 5 starts ${(mean(bossT)/60).toFixed(1)} min; close calls ${mean(r=>r.close).toFixed(1)}, downs ${mean(r=>r.downs).toFixed(1)}, second lives used ${mean(r=>r.lives).toFixed(1)}; souls ${mean(r=>r.soulsTotal).toFixed(0)} earned, ${mean(r=>r.souls).toFixed(0)} left, ${mean(r=>r.buys.length).toFixed(1)} buys; chests ${mean(r=>r.chests||0).toFixed(1)}, rare drops ${mean(r=>r.rares||0).toFixed(1)}`);
}
