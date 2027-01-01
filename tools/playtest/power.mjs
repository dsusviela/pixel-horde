// HOW STRONG THE HERO IS, wave by wave, in the hands of the clumsy thumb: a progression report.
//   node tools/playtest/build.mjs page.html
//   node tools/playtest/test-page.mjs page.html out --scene full --thumb clumsy --turbo --power --to 10 --path destro,stone,storm --runs 4
// under a minute per path. Put into the page as text after wire() (clumsy.mjs); counts per wave, changes nothing in the run.
export function power(draw){
  const up=update,hurt=damageEnemy,C=()=>window.__c,N=()=>{const c=C();c.P=c.P||{};return c.P[G.wave]||(c.P[G.wave]={w:G.wave,lv:G.level,t:0,casts:0,hitn:0,kills:0,nk:0,hits:0,h0:0,n0:0,h1:0,n1:0,d0:0,d1:0,dt:0,b0:0,b1:0,evo:0,ttk:0,far:0,close:0,cover:0,flash:0,nums:0,born:0,n:0,hs:0,fs:0,fn:0,hp:0});};
  const cv=document.createElement('canvas');cv.width=98;cv.height=211;const cx=cv.getContext('2d',{willReadFrequently:true});
  let step=0,last=null;const blow=new Map();
  const body=e=>!e.boss&&!e.shed&&!e.keeper&&!e.elite&&(e.type==='chaser'||e.type==='swarm');
  damageEnemy=function(e,dmg,owner){
    if(e.dead)return hurt(e,dmg,owner);
    const q=N(),t=G.time,had=e.hp;hurt(e,dmg,owner);
    if(e.boss||e.shed)return;
    const z=G.killsWave/Math.max(1,G.waveQuota),took=Math.min(dmg,had);if(z<0.35)q.d0+=took;else if(z>0.65)q.d1+=took;q.dt+=took;
    // a cast that lands: everything one spell does without a quarter second's pause
    const k=SRC||'pas';let b=blow.get(k);if(!b||t-b.t>0.25||b.w!==q.w){b={w:q.w,set:new Set()};blow.set(k,b);q.casts++;}b.t=t;if(!b.set.has(e)){b.set.add(e);q.hitn++;}
    if(e._pf==null){e._pf=t;e._ph=0;e._pl={};}
    if(!(t-e._pl[k]<0.5)){e._ph++;if(z<0.35)q.b0++;else if(z>0.65)q.b1++;}e._pl[k]=t; // what ticks without a pause is one blow
    if((e.dead||e.hp<=0)&&!e._pd){e._pd=1;if(e.feast){q.fk=(q.fk||0)+1;q.fh=(q.fh||0)+e._ph;if(SRC&&owner&&owner.weapons[k]&&owner.weapons[k].evo)q.fe=(q.fe||0)+1;}q.kills++;if(!(e._pn<60))q.far++;if(body(e)){q.nk++;q.hits+=e._ph;q.ttk+=t-e._pf;q.hp+=e.maxhp;const z=G.killsWave/Math.max(1,G.waveQuota);if(z<0.35){q.h0+=e.maxhp;q.n0++;}else if(z>0.65){q.h1+=e.maxhp;q.n1++;}}}
  };
  const shot=()=>{draw();cx.drawImage(screenC,0,0,98,211);return cx.getImageData(0,0,98,211).data;};
  // what the hero's spells paint: the same frame with and without them. The bars at the top are left out
  const cover=q=>{
    const R=Math.random,k=[G.fx,G.bullets,G.particles,G.texts,G.shake],s=+G.time;let r=1;const fix=()=>{r=1;Math.random=()=>(r=(r*16807)%2147483647)/2147483647;};
    G.shake=0;G.texts=[];setSrc(SRC);fix();const a=shot();G.fx=G.fx.filter(f=>!f.src);G.bullets=G.bullets.filter(b=>!b.owner&&!b.src);G.particles=[];fix();const b=shot();
    [G.fx,G.bullets,G.particles,G.texts,G.shake]=k;Math.random=R;G.time=s;
    let n=0,m=0;
    for(let i=98*33;i<98*211;i++){m++;const j=i*4;if(Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2])>36)n++;}
    q.cover+=n/m;q.cn=(q.cn||0)+1;q.cmax=Math.max(q.cmax||0,n/m);
  };
  update=function(dt){
    const p=G.players[0],T0=new Set(G.texts);
    if(C()!==last){last=C();blow.clear();step=0;}
    up(dt);if(!p||G.state!=='play')return;
    const q=N(),v=PT.view;step++;q.t+=dt;q.lv2=G.level;if(step%60===0){let n=0;for(const id in p.weapons)if(p.weapons[id].evo)n++;q.evo=n;}
    {let f=0;for(const e of G.enemies)if(e.feast&&!e.dead)f=1;if(f)q.ft=(q.ft||0)+dt;}
    let near=0;for(const e of G.enemies)if(!e.dead&&!e.boss){const d=Math.hypot(e.x-p.x,e.y-p.y);if(!(e._pn<d))e._pn=d;if(d<40)near=1;}
    if(near)q.close+=dt;
    for(const t of G.texts)if(!T0.has(t)&&/^\d/.test(t.str))q.born++;
    if(step%30===0){
      q.n++;q.nums+=G.texts.filter(t=>/^\d/.test(t.str)&&Math.abs(t.x-v.x)<v.w/2&&Math.abs(t.y-v.y)<v.h/2).length;q.hs+=p.speed*p.speedMul;
      for(const e of G.enemies)if(!e.dead&&body(e)){q.fs+=e.sp;q.fn++;}
    }
    if(step%120===0&&draw&&G.waveState==='fight'||step%120===0&&draw&&G.waveState==='boss')cover(q);
  };
}
export const powerTable=(name,all,to)=>{
  const col=[['level',q=>q.lv2,1],['hits to kill a foe',q=>q.hits/q.nk,1],['   by strength, early in it',q=>(q.h0/q.n0)/(q.d0/q.b0),1],['   by strength, late in it',q=>(q.h1/q.n1)/(q.d1/q.b1),1],['damage a second',q=>q.dt/q.t,0],['evolved spells',q=>q.evo,1],['seconds from first hit',q=>q.ttk/q.nk,1],['foes hit per cast',q=>q.hitn/q.casts,2],['foes killed per cast',q=>q.kills/q.casts,2],['casts that land a minute',q=>q.casts/q.t*60,0],
    ['kills a minute',q=>q.kills/q.t*60,0],['THE FEAST: foes killed',q=>q.fk,0],['   hits to kill one',q=>q.fh/q.fk,1],['   % killed by an evolved spell',q=>100*(q.fe||0)/q.fk,0],['   seconds it stands',q=>q.fk?q.ft:NaN,0],['   its foes killed a minute',q=>q.fk/q.ft*60,0],['% dead before 60 px',q=>100*q.far/q.kills,0],['seconds with one within 40 px',q=>q.close,0],['% of the wave that is',q=>100*q.close/q.t,0],
    ['% of picture in spells',q=>100*q.cover/(q.cn||1),0],['   at most',q=>100*(q.cmax||0),0],['damage numbers in view',q=>q.nums/q.n,1],['   new ones a second',q=>q.born/q.t,1],
    ['hero speed',q=>q.hs/q.n,0],['foe speed',q=>q.fs/q.fn,0],['foe health',q=>q.hp/q.nk,0],['seconds',q=>q.t,0]];
  const ws=[...Array(to).keys()].map(i=>i+1),L=[`${name}, ${all.length} runs`.padEnd(31)+ws.map(w=>('w'+w).padStart(6)).join('')];
  for(const [n,f,d] of col)L.push(n.padEnd(31)+ws.map(w=>{const v=all.map(C=>C.P&&C.P[w]).filter(Boolean).map(f).filter(Number.isFinite);return (v.length?(v.reduce((a,b)=>a+b,0)/v.length).toFixed(d):'-').padStart(6);}).join(''));
  return L.join('\n');
};
