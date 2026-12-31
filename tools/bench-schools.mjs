// School power bench: how much damage does a card (or a whole kit) actually
// put out per second? Park a player in a fixed field of immortal dummies, run
// the real update loop, and count hp removed. Two scenarios, because the
// schools failed and passed on completely different ones in v0.1:
//   swarm  — 12 dummies in a ring at r=44, the moment-to-moment game
//   single — 1 dummy at r=70, the boss
//
//   node tools/bench-schools.mjs                 per-card table, every ready path
//   node tools/bench-schools.mjs kits            per-kit table at equal pick counts
//   node tools/bench-schools.mjs drafts          mean of 12 builds a sensible player
//                                                drafts by Slagmaw (12 picks), per path
//   node tools/bench-schools.mjs [kits|drafts] frost    only that path (several are fine);
//                                                kits and cards work before `ready` is set
//
// A path whose block says gait:'run' (its power comes from walking) is benched
// running a square, two seconds a side, with the dummies carried along, and
// circling a boss-sized single dummy that stays put (centre 48px away); every
// other path stands still, which is where those cards bench best.
//
// Everything is read from the game's own tables: a new path is covered as soon
// as its definePath() block exists. Target bands are in docs/PATHS.md.
//
//   node tools/bench-schools.mjs chase [path]    cards and kits of every path against 24
//                                                immortal chasers that really hunt a
//                                                player running laps: the horde as met
//
// This is a comparison instrument, not a pass/fail test: read school cards
// against the OG six in the same column. v0.1 shipped with every school kit at
// 35-65% of the vanilla six in the swarm column while winning the single
// column outright — which is exactly what "the schools feel weak" meant.
import {boot} from './headless.mjs';

const SECONDS=30, DT=1/60, EXECUTE=300;

// layout: where the dummies stand relative to the player.
//   'ring'   — n bodies evenly around the player at radius `ring`
//   'column' — n bodies receding in a straight line from the player
// The ring is the crowd, but it has ZERO DEPTH: every body sits at the same
// distance, so a beam's LENGTH is worth nothing there and only its width
// scores. That flatters wide/aura shapes and reads long, narrow ones (LAVA
// RAY, CONSTANT FLAME's jet) as broken when they are merely pointed. The
// column is the same crowd seen the way you actually meet it — a lane of
// bodies coming at you — and is where reach is supposed to pay.
function layoutPos(p,i,n,{layout,ring,gap,face}){
  if(layout==='column')return [p.x+Math.cos(face)*(24+i*gap),p.y+Math.sin(face)*(24+i*gap)];
  const a=i*Math.PI*2/n;
  return [p.x+Math.cos(a)*ring,p.y+Math.sin(a)*ring];
}
function bench(kit,{n=12,ring=44,hp=4e6,seed=7,layout='ring',gap=26}={}){
  const g=boot(seed);
  g.addPad();g.G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  for(let i=0;i<6;i++)g.step(DT);
  const G=g.G,p=G.players[0];
  p.weapons={};p.pas={};p.school=kit.school||null;p.school2=kit.school2||null;
  // a negative level means "evolved at that level"; kit.alt picks the second form
  for(const [id,lv] of Object.entries(kit.w))p.weapons[id]={lv:Math.abs(lv),t:0,ang:0,evo:lv<0&&(kit.alt?2:true)};
  for(const [id,r] of Object.entries(kit.pas||{}))p.pas[id]=r;
  G.bossKills=1; // ultimates unlocked
  // facing matters to the aimed cards (CONSTANT FLAME's jet, EMBER FAN): point
  // the player down the column so a forward shape is measured doing its job
  const face=0;p.faceX=Math.cos(face);p.faceY=Math.sin(face);
  const opt={layout,ring,gap,face};
  const spawn=g.ev('spawnEnemy');
  const dummies=[],last=new Map();
  const place=i=>{
    const q=layoutPos(p,i,n,opt);
    const e=spawn('chaser',q[0],q[1]);
    e.hp=e.maxhp=hp;e.sp=layout==='chase'?38+(i%5)*7:0;e.dmg=0;e.xp=1;dummies[i]=e;last.set(e,hp);return e;
  };
  for(let i=0;i<n;i++)place(i);
  let dealt=0;
  const runs=[kit.school,kit.school2].some(id=>id&&g.ev('PATHS')[id]&&g.ev('PATHS')[id].gait==='run');
  for(let f=0;f<SECONDS/DT;f++){
    if(runs&&n===1){ // round the boss, 48px from its centre
      if(!f){opt.x=p.x-48;opt.y=p.y;dummies[0].r=16;}
      const dx=p.x-opt.x,dy=p.y-opt.y,d=Math.hypot(dx,dy)||1,k=(48-d)/12;
      let ax=-dy/d+dx/d*k,ay=dx/d+dy/d*k;const l=Math.hypot(ax,ay);g.pads[0].axes[0]=ax/l;g.pads[0].axes[1]=ay/l;
    }
    else if(runs||layout==='chase'){const leg=Math.floor(f*DT/2)%4;g.pads[0].axes[0]=[1,0,-1,0][leg];g.pads[0].axes[1]=[0,1,0,-1][leg];}
    // the field is a fixture: no drift, no deaths, no level-up pause, no
    // incoming damage — only the kit's output varies between runs
    p.hp=p.maxhp;p.invuln=1;G.xp=0;
    if(!runs&&layout!=='chase'){p.faceX=Math.cos(face);p.faceY=Math.sin(face);}
    for(let i=0;i<n;i++){
      const e=dummies[i],q=layoutPos(p,i,n,opt);
      if(layout==='chase'){ // they run on their own legs; one left far behind comes back in on the circle
        if((e.x-p.x)**2+(e.y-p.y)**2>260*260){e.x=q[0];e.y=q[1];}
        e.stunT=0;continue;
      }
      if(opt.x!==undefined){q[0]=opt.x;q[1]=opt.y;}
      e.x=q[0];e.y=q[1];e.stunT=0;e.slow=1;
    }
    G.enemies=G.enemies.filter(e=>dummies.indexOf(e)>=0);
    G.ebullets.length=0;
    g.step(DT);
    for(let i=0;i<n;i++){
      const e=dummies[i];
      // DEATH TOUCH ends a 4-million-hp dummy: pay it what a real body is worth
      if(e.dead||e.hp<=0){dealt+=Math.min(last.get(e),EXECUTE);place(i);continue;}
      dealt+=last.get(e)-e.hp;last.set(e,e.hp);
    }
  }
  return dealt/SECONDS;
}

const pad=(v,n)=>String(v).padStart(n);
const T=boot(1),SCHOOLS=T.ev('SCHOOLS'),WEAPONS=T.ev('WEAPONS'),PASSIVES=T.ev('PASSIVES');
const argv=process.argv.slice(2),MODE=['kits','drafts','chase'].indexOf(argv[0])>=0?argv[0]:'',only=argv.slice(MODE?1:0);
for(const id of only)if(!SCHOOLS[id]){console.error('unknown path '+id+'; have '+Object.keys(SCHOOLS));process.exit(2);}
const paths=only.length?only:[...T.ev('SCHOOL_IDS')];
const row=k=>[bench(k),bench(k,{layout:'column'}),bench(k,{n:1,ring:70})].map(v=>pad(v.toFixed(0),8)).join(' ');

// a real draft, no fighting: evolution > a level of an owned spell > passive > new
function draftBuild(school,picks,seed){
  const g=boot(seed);g.addPad();const G=g.G;
  G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  const p=G.players[0],score={evo:100,evob:100,up:80,pas:70,new:60};
  if(g.ev('SCHOOL_IDS').indexOf(school)<0){g.ev('SCHOOLS')[school].ready=1;g.ev('refreshPaths')();}
  for(let i=0;i<picks;i++){
    G.freeLevels=0;G.state='play';g.ev('startLevelup')(true);
    const pk=G.levelupPicks[0];
    while(!pk.done){
      const sc=o=>o.kind==='school'?(o.id===school?1:0):o.kind==='up'&&o.id==='blaster'?40:score[o.kind]||10;
      pk.sel=pk.offers.reduce((b,o,j)=>sc(o)>sc(pk.offers[b])?j:b,0);
      g.ev('takeOffer')(pk,false);
    }
    g.ev('finishLevelup')();
  }
  const w={};let alt=0;for(const id in p.weapons){const q=p.weapons[id];w[id]=q.evo?-q.lv:q.lv;if(q.evo===2)alt=1;}
  return {school,w,alt,pas:{...p.pas}};
}

// the same three builds for every path, in the order its block lists things:
// early = starter 1, mid = starters 1+2, late = the three starters and every passive
const kitsOf=id=>{
  const s=SCHOOLS[id],[a,b,c]=s.first,rk=pid=>PASSIVES[pid].ranks,all=Object.fromEntries(s.passives.map(q=>[q,rk(q)]));
  return {early:{school:id,w:{blaster:3,[a]:3},pas:{[s.passives[0]]:2}},
    mid:{school:id,w:{blaster:3,[a]:4,[b]:4},pas:{[s.passives[0]]:2,[s.passives[1]]:2}},
    late:{school:id,w:{blaster:3,[a]:6,[b]:6,[c]:5},pas:all}};
};
if(MODE==='chase'){
  const go=k=>pad(bench(k,{n:24,ring:150,layout:'chase'}).toFixed(0),7);
  for(const id of paths){
    const cards=[...SCHOOLS[id].actives,SCHOOLS[id].ult].map(w=>w+' '+go({school:id,w:{[w]:WEAPONS[w].max}}));
    console.log(id.padEnd(9)+Object.entries(kitsOf(id)).map(([n,k])=>n+' '+go(k)).join('  ')+'   | lv max: '+cards.join('  '));
  }
}else if(MODE==='drafts'){
  const med=v=>v.sort((a,b)=>a-b)[v.length>>1],mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
  console.log('12 picks       swarm mean  median   single mean  median');
  for(const id of paths){
    const sw=[],si=[];
    for(let i=0;i<12;i++){const k=draftBuild(id,12,100+i);sw.push(bench(k));si.push(bench(k,{n:1,ring:70}));}
    console.log(id.padEnd(12),pad(mean(sw).toFixed(0),12),pad(med(sw).toFixed(0),7),pad(mean(si).toFixed(0),13),pad(med(si).toFixed(0),7));
  }
}else if(MODE==='kits'){
  // pick budget = level-up cards spent: level N costs N picks, evo costs 1 more
  const cost=k=>Object.values(k.w).reduce((s,l)=>s+Math.abs(l)+(l<0?1:0),0)
    +Object.values(k.pas||{}).reduce((s,r)=>s+r,0);
  console.log('kit                picks    swarm     lane   single');
  if(!only.length)for(const [n,k] of Object.entries({early:{w:{blaster:3,spread:2,tesla:3}},mid:{w:{blaster:4,flame:4,tesla:4,orbit:4}},
    late:{w:{blaster:5,flame:6,tesla:5,orbit:5,rocket:5}}}))console.log(('vanilla '+n).padEnd(18),pad(cost(k),5),row(k));
  for(const id of paths)for(const [n,k] of Object.entries(kitsOf(id)))console.log((id+' '+n).padEnd(18),pad(cost(k),5),row(k));
}else{
  // evo A / evo B are the two forms of the fork at lv6: they should sit within
  // ~30% of each other in the column each is meant for
  console.log('card                    lv3 swarm  lv6 swarm   lv6 lane  lv6 single   A swarm A single   B swarm B single');
  const rows=(only.length?[]:['blaster','spread','orbit','tesla','flame','rocket'].map(id=>[id,null]));
  for(const id of paths)for(const sp of [...SCHOOLS[id].actives,SCHOOLS[id].ult])rows.push([sp,id]);
  for(const [id,sc] of rows){
    const d=WEAPONS[id],cap=d.max,one=(w,o)=>bench({school:sc,w:{[id]:w}},o);
    let line=id.padEnd(12)+' '+(sc||'vanilla').padEnd(10)+' '+pad(one(Math.min(3,cap)).toFixed(0),8)+' '+pad(one(cap).toFixed(0),10)
      +' '+pad(one(cap,{layout:'column'}).toFixed(0),10)+' '+pad(one(cap,{n:1,ring:70}).toFixed(0),11);
    if(!d.ult&&(sc||id==='blaster'))for(const alt of [0,1]){
      const k={school:sc||paths[0],alt,w:{[id]:-cap}};
      line+=' '+pad(bench(k).toFixed(0),9)+' '+pad(bench(k,{n:1,ring:70}).toFixed(0),8);
    }
    console.log(line);
  }
}
