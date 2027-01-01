// THE CLUMSY THUMB: a person, not a bot. The yardstick for how hard the waves are.
// It steers the page's own pad with pointer events: 6-10 px of tremble, a hand that creeps up to 60 px.
// It sees the world 0.3 s late and thinks five times a second. A mark on the ground takes it half a second
// to notice and one in seven it never sees; one shot in four likewise. It counts no frames, knows no path's
// trick (it does not back away, line up or root), goes for the nearest shiny thing, and every 6 to 12 s it
// stops for half a second. Cards it takes as they come. Needs nothing but the page (play.js) around it.
// Put into the page as text: CLUMSY(seed) -> step(dt), called before every game step.
export function clumsy(seed){
  let a=seed*7919+11;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  const SEE=0.3,THINK=0.2,past=[],first=new WeakMap(),blind=new WeakMap();
  let t=0,think=0,mx=0,my=0,stop=6+rnd()*6,halt=0,down=false,X=0,Y=0,R=40,dr=[0,0],dv=[0,0],dn=0,j=[0,0],n=0,roam=rnd()*6.28;
  const send=(type,x,y)=>(type==='pointerdown'?screenC:window).dispatchEvent(new PointerEvent(type,{pointerId:77,clientX:Math.round(x),clientY:Math.round(y),bubbles:true}));
  const lift=()=>{if(down){send('pointerup',X,Y);down=false;}};
  function look(p){ // what is on the glass now; it will be understood SEE seconds from now
    const v=PT.view,on=o=>Math.abs(o.x-v.x)<v.w/2+8&&Math.abs(o.y-v.y)<v.h/2+8;
    for(const f of G.fx)if(!first.has(f)){first.set(f,t+0.35+rnd()*0.3);blind.set(f,rnd()<1/7);}
    for(const b of G.ebullets)if(!first.has(b)){first.set(b,t+0.1);blind.set(b,rnd()<0.25);}
    past.push({t,E:G.enemies.filter(e=>!e.dead&&on(e)).map(e=>({x:e.x,y:e.y,r:e.r||5,b:!!e.boss})),B:G.ebullets.filter(b=>on(b)&&!blind.get(b)).map(b=>({x:b.x,y:b.y,vx:b.vx||0,vy:b.vy||0})),F:G.fx.filter(f=>PT_BAD[f.kind]&&!blind.get(f)&&first.get(f)<t)});
    while(past.length>2&&past[1].t<=t-SEE)past.shift();
  }
  function decide(p){
    const s=past[0],W=(x,y)=>{ // how bad a spot looks, from memory
      let v=0;
      for(const e of s.E){const d=Math.hypot(e.x-x,e.y-y),r=e.r+(e.b?34:20);if(d<r)v+=(1-d/r)*(e.b?3:1.4);}
      for(const b of s.B)for(const k of [0.15,0.4]){if(Math.hypot(b.x+b.vx*k-x,b.y+b.vy*k-y)<15)v+=0.9;}
      for(const f of s.F)v+=3*ptDanger(f,x,y,5,p);
      return v;
    };
    // what it wants: the chest, an altar it can pay, a heart when hurt, the last foes' arrows, the nearest gem
    let g=null,hold=0;const near=(L,m)=>{let b=null,bd=m*m;for(const o of L){if(o.dead)continue;const d=dist2(o.x,o.y,p.x,p.y);if(d<bd){bd=d;b=o;}}return b;};
    if(G.slotChest)g=G.slotChest;
    const q=!g&&G.yard&&!G.arena&&G.yard.spots.filter(s=>s.price!=null&&G.souls>=s.price).sort((a,b)=>a.price-b.price)[0];
    if(q){g=q;hold=Math.hypot(q.x-p.x,q.y-p.y)<q.r*0.55;}
    if(p.hp<p.maxhp*0.6)g=near(G.pickups.filter(k=>k.type==='heart'),170)||g;
    if(!g)g=near(G.gems,120)||near(G.pickups,150);
    const few=!g&&G.waveState==='fight'&&G.waveSpawned>=G.waveQuota&&near(G.enemies,1e4);
    if(few&&Math.hypot(few.x-p.x,few.y-p.y)>60)g=few;
    if(!g&&G.boss&&!G.boss.dead){const d=Math.hypot(G.boss.x-p.x,G.boss.y-p.y);if(d>100)g=G.boss;} // stays about in reach of the boss
    roam+=(rnd()-0.5)*0.9;
    let best=-9,bx=0,by=0;const here=W(p.x,p.y);
    for(let i=0;i<=12;i++){
      const an=i*Math.PI/6+rnd()*0.2,cx=i<12?Math.cos(an):0,cy=i<12?Math.sin(an):0;
      let v=-W(p.x+cx*16,p.y+cy*16)-0.7*W(p.x+cx*40,p.y+cy*40)+(cx*mx+cy*my)*0.25;
      if(g&&!hold){const d=Math.hypot(g.x-p.x,g.y-p.y)||1;v+=(cx*(g.x-p.x)+cy*(g.y-p.y))/d*0.7;}
      else if(!g)v+=(cx*Math.cos(roam)+cy*Math.sin(roam))*0.35;
      if(i===12)v+=hold?(here<1.2?2:0):-0.3;
      if(v>best){best=v;bx=cx;by=cy;}
    }
    mx=bx;my=by;R=26+rnd()*40;
  }
  return function(dt){
    const p=G.players[0];if(!p||G.state!=='play'||PT.screen!==null){lift();return;}
    t+=dt;n++;if(n%6===0||!past.length)look(p);
    if(p.dead){lift();return;}
    if(halt>0){halt-=dt;if(halt<=0)think=0;else return;}
    if(t>stop){stop=t+6+rnd()*6;halt=0.5;lift();return;}
    think-=dt;if(think<=0){think=THINK*(0.8+0.4*rnd());decide(p);}
    if(t>=dn){dn=t+2.5+rnd()*2;const q=rnd()*6.283,m=60*rnd();dv=[(Math.cos(q)*m-dr[0])/2.5,(Math.sin(q)*m-dr[1])/2.5];}
    if(t<dn-0.5){dr[0]+=dv[0]*dt;dr[1]+=dv[1]*dt;}
    if(n%3===0){const q=rnd()*6.283,m=6+rnd()*4;j=[Math.cos(q)*m,Math.sin(q)*m];}
    const C=[innerWidth*0.6,innerHeight*0.8],k=1-Math.exp(-dt/0.045);
    if(!down){X=C[0]+dr[0]*0.3;Y=C[1]+dr[1]*0.3;send('pointerdown',X,Y);down=true;} // it finds the pad again when it comes back
    X+=(C[0]+mx*R+dr[0]+j[0]-X)*k;Y+=(C[1]+my*R+dr[1]+j[1]-Y)*k;send('pointermove',X,Y);
  };
}
// The wiring: deaths are written down with the wave and the killer, and the run goes on (full health, three
// seconds untouchable), so every wave gets its count; `first` is where the real run would have ended.
export function wire([seed,path,turbo,best]){ // best: takes the evolution, else the spell it has raised most, instead of any card
  let r=1,thumb,C;Math.random=()=>{r=r+0x6D2B79F5|0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
  const up=update,kill=killPlayer;
  // a run from the top, the same every time for the same seed
  window.__start=function(seed,way){path=way;r=seed*104729+3;C=window.__c={deaths:[],rows:{},first:0};thumb=CLUMSY(seed);if(turbo)ptStart(PT_SCENES.find(s=>s.id==='full'));};
  window.__start(seed,path);
  killPlayer=function(p){
    const e=ptNear(G.enemies.filter(e=>!e.dead),p.x,p.y),d=e?Math.hypot(e.x-p.x,e.y-p.y):999,second=!!(G.yard&&G.yard.life),ws=G.waveState,w=G.wave,t=+(G.waveT||0).toFixed(0);
    kill(p);const by=e&&d<(e.r||5)+14?(e.boss?'boss':e.type):'shot or ground';
    C.deaths.push({w,t,by,second,foes:G.enemies.length,ws});if(!second&&!C.first)C.first=w;
  };
  update=function(dt){
    thumb(dt);up(dt);const p=G.players[0];if(!p)return;
    if(G.state==='gameover'||p.dead&&!(G.yard&&(G.yard.life||p.rise))){p.dead=false;p.hp=p.maxhp;p.invuln=3;if(G.state==='gameover')G.state='play';PT.frozen=false;if(PT.screen==='end')ptShow(null);}
    const q=C.rows[G.wave]||(C.rows[G.wave]={w:G.wave,t:0,lv:G.level,hp:0,n:0,foes:0,most:0,low:1,taken:0,buys:G.yard?G.yard.buys:0,was:p.hp});
    if(G.state==='play'){const v=PT.view,f=p.hp/p.maxhp;q.t+=dt;q.n++;q.hp+=f;if(p.hp<q.was)q.taken+=(q.was-p.hp)/p.maxhp;q.was=p.hp;if(f>0)q.low=Math.min(q.low,f);if(q.n%15===0){let n=0;for(const e of G.enemies)if(!e.dead&&Math.abs(e.x-v.x)<v.w/2&&Math.abs(e.y-v.y)<v.h/2)n++;q.foes+=n;q.k=(q.k||0)+1;q.most=Math.max(q.most,n);}q.lv2=G.level;q.buys2=G.yard?G.yard.buys:0;}
  };
  if(turbo){ // no pictures, no waiting: as fast as the machine goes. A card is taken as it comes
    window.requestAnimationFrame=()=>0;render=()=>{};
    window.__run=function(n,to){
      for(let i=0;i<n;i++){
        if(G.wave>to||G.state==='victory')return false;
        if(G.state==='levelup'){const k=G.levelupPicks.find(q=>q.p.idx===0);if(k&&!k.done){const s=k.offers[0].kind==='school';k.sel=s&&!k.p.school&&path?Math.max(0,k.offers.findIndex(o=>o.id===path)):best?k.offers.reduce((b,o,i)=>{const f=o=>({evo:99,evob:98,up:10+((k.p.weapons[o.id]||{}).lv||0),new:9}[o.kind]||5);return f(o)>f(k.offers[b])?i:b;},0):(Math.random()*Math.min(3,k.offers.length))|0;takeOffer(k,false);}}
        if(G.state==='slot')PT.pulse=3;
        update(1/60);updateCamera(1/60);
      }return true;
    };
  }
}
// many runs at once: one line per path, deaths per wave and where the real run would have ended
export const table=(name,all,to)=>{
  const ws=[...Array(to).keys()].map(i=>i+1),n=all.length,mean=f=>all.reduce((s,C)=>s+f(C),0)/n,ends=w=>all.filter(C=>C.first===w).length,by={};
  for(const C of all)for(const d of C.deaths)by[d.by]=(by[d.by]||0)+1;
  return `${name}, ${n} runs: deaths per wave ${ws.map(w=>w+': '+mean(C=>C.deaths.filter(d=>d.w===w).length).toFixed(1)).join('  ')} | the real run ended in wave ${ws.map(w=>w+': '+ends(w)).join('  ')}, got through: ${ends(0)}\n   mean health ${ws.map(w=>w+': '+Math.round(mean(C=>C.rows[w]?C.rows[w].hp/C.rows[w].n:0)*100)+'%').join('  ')} | health bars lost ${ws.map(w=>w+': '+mean(C=>C.rows[w]?C.rows[w].taken:0).toFixed(1)).join('  ')} | foes in the picture ${ws.map(w=>w+': '+mean(C=>C.rows[w]?C.rows[w].foes/(C.rows[w].k||1):0).toFixed(0)).join('  ')} | killed by ${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(q=>q[0]+' '+q[1]).join(', ')||'nothing'}`;
};
export const report=C=>{
  const out=[];
  for(const q of Object.values(C.rows)){if(!q.n)continue;const D=C.deaths.filter(d=>d.w===q.w);
    out.push(`wave ${q.w}: ${D.length} deaths${D.length?' ('+D.map(d=>d.by+' at '+d.t+' s'+(d.second?', second life':'')).join('; ')+')':''}, ${q.t.toFixed(0)} s, level ${q.lv}>${q.lv2}, mean health ${Math.round(q.hp/q.n*100)}%, lost ${q.taken.toFixed(1)} health bars, foes in the picture ${(q.foes/(q.k||1)).toFixed(0)} (most ${q.most}), altars ${q.buys2-q.buys}`);}
  out.push('the real run ends at: '+(C.first?'wave '+C.first:'nowhere, it got through'));return out.join('\n');
};
