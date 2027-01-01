// School spell system (v0.1) smoke + invariant test.
// One directed bot per school plays CLASSIC for three simulated minutes,
// always drafting into its school; invariants are checked at every draft.
// Then targeted checks for each passive/status mechanic via the vm handle.
//
// Driven by the game's own path list: a new definePath() block is covered as
// soon as it is `ready`. While you build one:  node tools/test-schools.mjs frost
// tests just that path, ready or not.
import {boot} from './headless.mjs';

let fail=0;
const OG=['spread','orbit','tesla','flame','rocket'];
const say=(ok,msg)=>{console.log((ok?'PASS ':'FAIL ')+msg);if(!ok)fail=1;};

const ONLY=process.argv.slice(2);
const PATHS=ONLY.length?ONLY:[...boot(1).ev('SCHOOL_IDS')];
// boot with the paths under test open even if their block is not `ready` yet
const bootP=seed=>{const g=boot(seed);for(const id of PATHS){if(!g.ev('SCHOOLS')[id])throw new Error('no such path '+id);g.ev('SCHOOLS')[id].ready=1;}g.ev('refreshPaths')();return g;};
const solo=(seed,mode='classic',n=1)=>{const g=bootP(seed);for(let i=0;i<n;i++)g.addPad();g.G.state='title';for(let i=0;i<n;i++)g.ev('joinPlayer')(i,0);g.ev('startRun')(mode);if(mode==='classic'){g.G.waveT=-1e9;g.G.enemies.length=0;delete g.ev('CLASSIC_WAVES')[0].hp;}return g;}; // a quiet yard: no wave walks in, no path cards stop the clock, foes of the ETYPES' own health

for(const school of PATHS){
  const g=bootP(11);
  g.addPad();g.G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  const dt=1/60;
  let sawSchoolDraft=false,badOffer=null,gotFirstActive=false;
  try{
    for(let i=0;i<60*180;i++){
      const G=g.G;
      if(G.state==='levelup'){
        for(const pk of G.levelupPicks){
          let guard=0;
          while(!pk.done&&guard++<4){
            const kinds=pk.offers.map(o=>o.kind);
            if(kinds.every(k=>k==='school')){
              sawSchoolDraft=true;
              pk.sel=pk.offers.findIndex(o=>o.id===school);
            }else{
              // the lock: no OG weapon, no other school's spell may ever show
              for(const o of pk.offers){
                if(o.id&&OG.indexOf(o.id)>=0)badOffer=o.id;
                const wd=o.id&&g.ev('WEAPONS')[o.id];
                if(wd&&wd.school&&wd.school!==school)badOffer=o.id;
                const pd=o.kind==='pas'&&g.ev('PASSIVES')[o.id];
                if(pd&&pd.school!==school)badOffer=o.id;
              }
              pk.sel=0;
            }
            g.ev('takeOffer')(pk,false);
          }
        }
        g.ev('finishLevelup')();continue;
      }
      for(const p of G.players){p.hp=p.maxhp;p.invuln=1;}
      const me=G.players[0];
      if(me.school&&Object.keys(me.weapons).length>1)gotFirstActive=true;
      // drift toward the nearest enemy so spells have targets
      let tgt=null,bd=1e9;
      for(const e of G.enemies){if(e.dead)continue;const d=(e.x-me.x)**2+(e.y-me.y)**2;if(d<bd){bd=d;tgt=e;}}
      if(tgt){const l=Math.hypot(tgt.x-me.x,tgt.y-me.y)||1;
        if(l>26){g.pads[0].axes[0]=(tgt.x-me.x)/l;g.pads[0].axes[1]=(tgt.y-me.y)/l;}
        else{g.pads[0].axes[0]=0;g.pads[0].axes[1]=0;}}
      g.step(dt);
      if(i%17===0)g.render();
    }
  }catch(err){say(false,school+' THREW: '+err.message);continue;}
  const G=g.G,me=G.players[0];
  say(sawSchoolDraft,school+': first draft was the school choice');
  say(me.school===school,school+': lock held (school='+me.school+')');
  say(gotFirstActive,school+': school card granted a first active');
  say(!badOffer,school+': no foreign cards in any draft'+(badOffer?' (saw '+badOffer+')':''));
  const basic=g.ev('basicOf')(me),spells=Object.keys(me.weapons).filter(id=>id!==basic);say(!!me.weapons[basic],school+': walks with its own first weapon ('+basic+')');
  say(spells.length>0&&spells.every(id=>g.ev('WEAPONS')[id].school===school),
    school+': owns only own-school spells ('+spells.join(',')+')');
  // early kill counts are staggered BY DESIGN: Destruction is the strong-start
  // school (~106% of baseline at L3), Illusion/Necromancy bloom later
  say(G.kills>25,school+': spells kill ('+G.kills+' kills, level '+G.level+', wave '+G.wave+')');
  // ultimate gate: locked before a boss kill, offered after
  const seen=n=>{const s=new Set();for(let i=0;i<n;i++)for(const o of g.ev('buildOffers')(me))s.add(o.id);return s;};
  const ult=g.ev('SCHOOLS')[school].ult;
  const before=seen(30);
  g.G.bossKills=1;
  const after=seen(30);
  say(!before.has(ult),school+': ultimate locked before first boss kill');
  say(after.has(ult),school+': ultimate offered after first boss kill');
}

// ---- the drafts: nine tabs, a second path after the first boss, forks ----
{
  const press=(g,b,pad=0)=>{g.press(pad,b);g.step(1/60);g.release(pad,b);g.step(1/60);};
  const arm=g=>{for(let i=0;i<40;i++)g.step(1/60);};
  const ids=[...bootP(1).ev('SCHOOL_IDS')],n=ids.length;
  // pad: the row holds every ready path, wraps both ways, takes what is lit
  {
    const g=solo(3),G=g.G;G.freeLevels=0;g.ev('startLevelup')(true);
    const pk=G.levelupPicks[0];
    say(pk.offers.length===n&&pk.offers.every((o,i)=>o.kind==='school'&&o.id===ids[i]),'path row: all '+n+' ready paths, in order');
    pk.sel=0;press(g,14);const left=pk.sel;press(g,15);const back=pk.sel;
    for(let i=0;i<n;i++)press(g,15);
    say(left===n-1&&back===0&&pk.sel===0,'path row: wraps left and right');
    g.render();pk.sel=n-1;arm(g);press(g,0);
    say(G.players[0].school===ids[n-1]&&pk.chain===1&&pk.offers.every(o=>o.kind==='new'&&g.ev('WEAPONS')[o.id].school===ids[n-1]),'path row: confirm takes the lit path, then its starters');
    g.render();
  }
  // a pad that died gets a path and a spell, and four of them get different paths
  {
    const g=solo(4,'classic',4),G=g.G;G.freeLevels=0;g.ev('startLevelup')(true);
    g.pads.length=0;
    for(let i=0;i<60*20&&G.state==='levelup';i++)g.step(1/60);
    const S=G.players.map(p=>p.school);
    say(G.state==='play'&&S.every(Boolean)&&G.players.every(p=>Object.keys(p.weapons).length===2),'lost pads: auto-pick took a path and a spell ('+S+')');
    say(new Set(S).size===Math.min(4,n),'lost pads: everyone lands on a different path');
  }
  // second path, every mode: kill the first boss with one player down
  for(const mode of ['classic','rush']){
    const g=solo(5,mode,2),G=g.G;G.freeLevels=0;G.pickups.length=0;
    const [a,b]=G.players;a.school=ids[0];b.school=ids[1%n];
    G.waveState='boss';g.ev('spawnClassicBoss')(0);
    b.dead=true;b.hp=0;
    const e=G.boss||G.enemies.find(q=>q.boss);e.vulnMul=1;
    g.ev('damageEnemy')(e,1e12,a);
    for(let i=0;i<30&&G.state!=='levelup';i++)g.step(1/60);
    const rows=G.levelupPicks||[];
    say(G.path2&&rows.length===2&&rows.every(pk=>pk.offers.length===n-1&&pk.offers.every(o=>o.kind==='school'&&o.id!==pk.p.school)),
      mode+': first boss down, both players (one of them fallen) are offered a second path, never their own');
    g.render();
    for(const pk of rows)g.ev('takeOffer')(pk,false);
    say(rows.every(pk=>pk.chain===1&&pk.offers.every(o=>g.ev('WEAPONS')[o.id].school===pk.p.school2)),mode+': then a starter of the second path');
    for(const pk of rows)g.ev('takeOffer')(pk,false);
    say(rows.every(pk=>pk.done&&pk.p.school2&&pk.p.school2!==pk.p.school),mode+': both paths held ('+G.players.map(p=>p.school+'+'+p.school2)+')');
    // someone who joins now gets two path drafts in a row
    g.ev('finishLevelup')();g.addPad();const late=g.ev('joinPlayer')(2,0);
    say(g.ev('buildOffers')(late).every(o=>o.kind==='school'),mode+': a late joiner starts with a path');
    late.school=ids[0];
    say(g.ev('buildOffers')(late).every(o=>o.kind==='school'&&o.id!==ids[0]),mode+': ...and gets the second one next');
  }
  // a skip start owes the second path the skipped boss would have opened
  {
    const g=bootP(6);g.addPad();g.G.state='title';g.ev('joinPlayer')(0,0);g.G.rushStart=6;g.ev('startRun')('rush');
    const G=g.G,p=G.players[0];
    for(let i=0;i<60*30&&!(p.school2&&G.freeLevels===0&&G.state==='play');i++){
      if(G.state==='levelup'){for(const pk of G.levelupPicks){let k=0;while(!pk.done&&k++<4)g.ev('takeOffer')(pk,false);}g.ev('finishLevelup')();continue;}
      g.step(1/60);
    }
    say(p.school&&p.school2,'rush skip start: arrives with two paths ('+p.school+'+'+p.school2+')');
  }
  // lock and fork, over every pair
  {
    const g=solo(7),G=g.G,p=G.players[0];let bad=null,forks=0,evs=0,both=0,seen=0;
    G.bossKills=1;G.path2=true;G.wave=8; // evolutions are offered from wave 8 on
    const W=g.ev('WEAPONS'),P=g.ev('PASSIVES');
    for(const A of ids)for(const B of ids){
      if(A===B)continue;
      p.school=A;p.school2=B;p.weapons={blaster:{lv:1,t:0,ang:0}};p.pas={};
      for(let i=0;i<70;i++){
        const of=g.ev('buildOffers')(p);
        if(of.length!==3)bad=A+'+'+B+' dealt '+of.length;
        const own=of.map(o=>o.id&&(o.kind==='pas'?P[o.id]:W[o.id]).school).filter(Boolean);
        if(own.some(q=>q!==A&&q!==B))bad=A+'+'+B+' saw '+own;
        const ev=of.filter(o=>o.kind==='evo');
        if(ev.length){evs++;if(of.some(o=>o.kind==='evob'&&o.id===ev[0].id))forks++;}
        else if(i<20){seen++;if(own.indexOf(A)>=0&&own.indexOf(B)>=0)both++;}
        g.ev('applyOffer')(p,of[(i*7)%3]);
      }
    }
    say(!bad,'lock: every pair only ever sees its own two paths'+(bad?' ('+bad+')':''));
    say(evs>0&&forks===evs,'fork: every evolution shows both forms side by side ('+evs+')');
    say(both===seen,'board: both paths on it while both have cards ('+both+'/'+seen+')');
  }
}

// ---- boss rush: schools are in there too ----
{
  const g=boot(9);
  g.addPad();g.G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('rush');
  let saw=false;
  for(let i=0;i<60*20;i++){
    const G=g.G;
    if(G.state==='levelup'){saw=G.levelupPicks[0].offers.every(o=>o.kind==='school');break;}
    for(const p of G.players){p.hp=p.maxhp;p.invuln=1;}
    g.step(1/60);
  }
  say(saw,'rush: the opening ARM YOURSELVES draft starts with the school choice');
}

// ---- targeted mechanic checks (fresh deterministic context) ----
{
  const g=boot(3);
  g.addPad();g.G.state='title';g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  const G=g.G,me=G.players[0];
  G.enemies.length=0; // the run opens with walkers in sight
  const mk=(x,y)=>{const e=g.ev('spawnEnemy')('chaser',x,y);return e;};
  g.ev('rebuildGrid')();

  // Mirage vulnerability: a dazed foe takes +30%
  {
    const e=mk(50,0);const hp0=e.hp;
    e.stunT=1;g.ev('damageEnemy')(e,10,me);
    say(Math.abs((hp0-e.hp)-13)<0.01,'mirage: dazed foe took 13 from a 10 hit');
  }
  // Plague: the infected burst passes on, but one lineage can hit each body
  // only once (two infected deaths in the same knot must not deal N² damage).
  {
    const a=mk(200,200),b=mk(210,200),c=mk(220,200);
    b.hp=b.maxhp=1e6;c.hp=c.maxhp=1e6;
    g.ev('rebuildGrid')();
    const lineage={dmg:20,r:50,owner:me,id:77,depth:0};
    a.plagued={...lineage};b.plagued={...lineage};
    g.ev('damageEnemy')(a,9999,me);
    const hpAfterFirst=c.hp;
    g.ev('damageEnemy')(b,9999999,me);
    say(hpAfterFirst===1e6-20&&c.hp===hpAfterFirst&&c.plagued,
      'plague: death chain spread, but its lineage hit the neighbor only once');
  }
  // Cinder Rush: a kill zeroes the longest-waiting spell
  {
    me.pas.cr=1;me.crReady=0;
    me.weapons.meteor={lv:1,t:1.8,ang:0};
    const e=mk(400,400);g.ev('rebuildGrid')();
    g.ev('damageEnemy')(e,9999,me);
    say(me.weapons.meteor.t===0,'cinder rush: kill made the next meteor instant');
  }
  // Leeched Gift: damage heals, capped
  {
    me.pas.leech=3;me.hp=10;me.leechWin=0;me.leechAcc=0;
    const e=mk(500,500);e.hp=1e6;g.ev('rebuildGrid')();
    g.ev('damageEnemy')(e,100,me);
    say(me.hp>10&&me.hp<=18.01,'leech: healed 8% capped at 8/s (hp 10 -> '+me.hp.toFixed(1)+')');
  }
  // Death Touch: a hit thrown from inside the necromancer's ring can end a
  // non-boss outright; the kill (and CINDER RUSH) credits the hitter, the
  // timer is the hitter's own, bosses are immune
  {
    g.ev('joinPlayer')(1,0);
    const ally=G.players[1];
    const VM=g.ev('Math'),rnd=VM.random;
    const roll=(fn)=>{VM.random=()=>0;try{fn();}finally{VM.random=rnd;}};
    me.pas.dtouch=3;ally.pas.cr=1;ally.crReady=0;ally.dtReady=0;ally.weapons.meteor={lv:1,t:1.8,ang:0};
    ally.x=me.x+20;ally.y=me.y;
    const e=mk(600,600);e.hp=1e6;e.maxhp=1e6;g.ev('rebuildGrid')();
    roll(()=>g.ev('damageEnemy')(e,1,ally));
    say(e.dead&&ally.kills===1&&ally.weapons.meteor.t===0,'death touch: ally in ring executed a foe; kill + cinder rush credited to the ally');
    say(ally.dtReady>G.time&&me.dtReady===0,'death touch: the timer landed on the hitter, not the necromancer');
    const e2=mk(700,700);e2.hp=1e6;g.ev('rebuildGrid')();
    roll(()=>g.ev('damageEnemy')(e2,1,ally));
    say(!e2.dead,'death touch: no second execute inside the per-player timer');
    ally.dtReady=0;const b=mk(800,800);b.hp=1e6;b.boss=true;g.ev('rebuildGrid')();
    roll(()=>g.ev('damageEnemy')(b,1,ally));
    say(!b.dead,'death touch: bosses are immune');
    b.boss=false;b.dead=true; // a chaser wearing a boss flag has no boss ai: retire it
    ally.dtReady=0;ally.x=me.x+500;const e3=mk(900,900);e3.hp=1e6;g.ev('rebuildGrid')();
    roll(()=>g.ev('damageEnemy')(e3,1,ally));
    say(!e3.dead,'death touch: no reach outside the ring');
    ally.x=me.x+40;delete ally.pas.cr;delete me.pas.dtouch;
  }
  // Knowledge Aura: haste reaches an ally standing in the ring
  {
    g.ev('joinPlayer')(1,0);
    const ally=G.players[1];
    me.pas.ka=2;ally.x=me.x+40;ally.y=me.y;
    // read the rank off the live table: a tuning pass must not read as a bug.
    // What's asserted is that the ring REACHES the ally, not the number.
    const kaMax=g.ev('PASSIVES').ka.vals[1];
    say(Math.abs(g.ev('kaHaste')(ally)-kaMax)<0.001,
      'knowledge aura: ally in the ring casts '+Math.round(kaMax*100)+'% faster');
    ally.x=me.x+500;
    say(g.ev('kaHaste')(ally)===0,'knowledge aura: no reach outside the ring');
  }
  // Mirror Friend: the echo casts the UN-evolved spell at reduced power.
  // Evolved owner bolt: (a+b*8)=13+2.8*8=35.4. Echo: (13+2.8*6)*mirror[0].
  // Both sides are derived from the live tables so a tuning pass can't turn
  // this into a false failure — what's asserted is the RULE (the echo casts
  // the un-evolved spell at the passive's share), not two frozen numbers.
  {
    me.pas.mirror=1;
    me.weapons={arcmissile:{lv:6,t:0,ang:0,evo:true}};
    const e=mk(me.x+60,me.y);e.hp=1e9;g.ev('rebuildGrid')();
    G.xp=0;G.gems.length=0;G.bullets.length=0; // no level-up pause may swallow the echo timer
    g.ev('fireSpell')(me,'arcmissile',me.weapons.arcmissile,1/60);
    const sp=g.ev('WEAPONS').arcmissile.sp,share=g.ev('PASSIVES').mirror.vals[0];
    const wantOwner=g.ev('rawDmg')('arcmissile',8),wantEcho=g.ev('rawDmg')('arcmissile',6)*share;
    const direct=G.bullets.map(b=>b.dmg);
    let echo=null;
    for(let i=0;i<40;i++){g.step(1/60);for(const b of G.bullets)if(b.dmg<wantOwner-0.5)echo=b.dmg;}
    say(direct.length>0&&Math.abs(direct[0]-wantOwner)<0.01,
      'mirror: evolved owner bolt at '+wantOwner.toFixed(1)+' (got '+(direct[0]||0).toFixed(1)+')');
    say(echo!==null&&Math.abs(echo-wantEcho)<0.6,
      'mirror: echo cast un-evolved at '+(share*100).toFixed(0)+'% = '+wantEcho.toFixed(2)+
      ' (dmg '+(echo===null?'none':echo.toFixed(2))+')');
  }
}
// ---- every spell of every path: fires, hits, draws — plain, both forms, mirrored ----
const T=boot(1),W0=T.ev('WEAPONS'),S0=T.ev('SCHOOLS'),P0=T.ev('PASSIVES'),ES=T.ev('ES');
const spellsOf=id=>[...S0[id].actives,S0[id].ult];
// what the renderer (and a guest across the net) reads must be plain data
function plainFx(G){
  for(const f of G.fx)for(const k in f)if(k[0]!=='_'&&typeof f[k]==='function')return f.kind+'.'+k;
  for(const p of G.players)for(const k in p)if(typeof p[k]==='function')return 'player.'+k;
  for(const e of G.enemies)for(const k in e)if(k!=='spr'&&typeof e[k]==='function')return 'enemy.'+k;
  return null;
}
// immortal ring of dummies: damage dealt in `sec` seconds by one spell. A path
// with gait:'run' paces through the middle of it, or it would deal nothing.
function output(id,w,pas,sec=12,seed=21){
  const g=solo(seed),G=g.G,me=G.players[0];
  me.weapons={[id]:Object.assign({t:0,ang:0},w)};me.pas=pas||{};me.school=W0[id].school||PATHS[0];
  const ds=[];for(let i=0;i<8;i++){const e=g.ev('spawnEnemy')('chaser',me.x+Math.cos(i*0.785)*40,me.y+Math.sin(i*0.785)*40);e.hp=e.maxhp=1e8;e.sp=0;e.dmg=0;ds.push(e);}
  const run=me.school&&(g.ev('PATHS')[me.school]||{}).gait==='run',x0=me.x;let dir=0.9;
  const at=ds.map(e=>[e.x,e.y]);let minHp=1e9,maxPlants=0;
  for(let i=0;i<60*sec;i++){
    G.xp=0;G.spawnT=9;G.enemies=G.enemies.filter(e=>ds.indexOf(e)>=0);ds.forEach((e,j)=>{e.x=at[j][0];e.y=at[j][1];});
    if(run){if(Math.abs(me.x-x0)>70)dir=me.x>x0?-0.9:0.9;g.pads[0].axes[0]=dir;}
    me.hp=me.maxhp;me.invuln=1;me.weapons[id].lv=w.lv; // paid health shows as hp below max right after the step
    g.step(1/60);minHp=Math.min(minHp,me.hp);
    maxPlants=Math.max(maxPlants,G.fx.filter(f=>f.plant).length);
  }
  return {dealt:ds.reduce((s,e)=>s+1e8-e.hp,0),minHp,maxPlants};
}
for(const [path,ids] of [[null,['blaster']],...PATHS.map(id=>[id,spellsOf(id)])])for(const id of ids){
  const forms=[['lv4',{lv:4}]];
  if(!W0[id].ult){forms.push(['A',{lv:6,evo:true}],['B',{lv:6,evo:2}]);}
  const out=[];let err=null;
  for(const [name,w] of forms){
    const g=solo(5),G=g.G,me=G.players[0];
    if(path)me.school=path;
    me.weapons={};me.weapons[id]=Object.assign({t:0,ang:0},w);
    for(let i=0;i<5;i++)g.ev('spawnEnemy')('chaser',me.x+30+i*14,me.y+(i-2)*12);
    g.ev('rebuildGrid')();
    const hp0=G.enemies.reduce((s,e)=>s+e.hp,0);let hurt=false;
    try{
      for(let i=0;i<60*6;i++){ // six seconds: DoTs, hazards and echoes get to land
        for(const p of G.players){p.hp=p.maxhp;p.invuln=1;}
        if(G.state==='levelup'){for(const pk of G.levelupPicks)if(!pk.done)g.ev('takeOffer')(pk,true);g.ev('finishLevelup')();continue;}
        if(G.time%2<1/60&&g.pads[0])g.pads[0].axes[0]=G.time%4<2?0.6:-0.6; // a little walking, for spells that feed on it
        g.step(1/60);
        if(i%7===0){g.render();const f=plainFx(G);if(f)err='not plain data: '+f;}
      }
      hurt=G.enemies.reduce((s,e)=>s+e.hp,0)<hp0||G.kills>0;
    }catch(e){err=name+' THREW: '+e.message;}
    out.push(name+':'+(hurt?G.kills+' kills':'NOTHING'));if(!hurt&&!err)err=name+' never hurt anything';
  }
  say(!err,id+': fired, hit and drew ('+out.join(', ')+')'+(err?' — '+err:''));
  if(!W0[id].ult)say(!!(W0[id].alt&&W0[id].alt.name),id+': its evolution is a fork of two');
  // MIRROR FRIEND at full rank adds 64% + 32% of the UN-evolved spell, however
  // far the owner evolved it; it only keeps the owner's cadence, which is `rate`
  // faster once evolved (25% slack: a mirror stands 13px off and may aim better)
  const rate=W0[id].ult?1:1/(0.8*Math.pow(id==='blaster'?0.9:W0[id].sp.r,2));
  const base={lv:W0[id].max},w=W0[id].ult?base:{lv:W0[id].max,evo:true};
  const solo1=output(id,w,{}),plain=output(id,base,{}),mir=output(id,w,{mirror:4});
  say(plain.dealt>0&&mir.dealt<=(solo1.dealt+0.96*plain.dealt*rate)*1.25&&mir.minHp>=solo1.minHp-1&&mir.maxPlants<=solo1.maxPlants,
    id+': mirrors bounded (x'+(mir.dealt/Math.max(1,solo1.dealt)).toFixed(2)+', no extra price or plants)');
}

const P0_GAIT=id=>(T.ev('PATHS')[id]||{}).gait; // a path that lives on standing still is not made to pace
// ---- every passive changes something ----
// The same ten seeded seconds — the path's three starters, an ally beside you,
// foes that bite — with and without the passive at full rank.
for(const path of PATHS)for(const pid of S0[path].passives){
  const trace=rank=>{
    const g=solo(31,'classic',2),G=g.G,[me,ally]=G.players;
    me.school=path;me.weapons={};for(const id of S0[path].first)me.weapons[id]={lv:4,t:0,ang:0};
    if(rank)me.pas[pid]=rank;
    G.level=6;ally.weapons={blaster:{lv:4,t:0,ang:0}};
    const out=[];
    for(let i=0;i<600;i++){
      G.xp=0;me.invuln=ally.invuln=0;if(me.hp<30)me.hp=60;if(ally.hp<30)ally.hp=60;
      if(i%150===75)for(const p of [me,ally]){p.hurtCd=0;g.ev('hurtPlayer')(p,14);} // sure bites, for kits that let nobody near
      if(i%60===0)for(let k=0;k<6;k++)g.ev('spawnEnemy')('chaser',me.x+(k?Math.cos(k+i)*50:7),me.y+(k?Math.sin(k+i)*50:0)); // one of the six arrives biting
      ally.x=me.x+20;ally.y=me.y;g.pads[0].axes[0]=P0_GAIT(path)==='stand'?0:i%120<60?0.8:-0.8;
      g.step(1/60);
      if(i%60===59)out.push(G.kills,Math.round(me.hp),Math.round(ally.hp),Math.round(me.shield),Math.round(me.dmgTotal+ally.dmgTotal));
    }
    return out.join();
  };
  let ok=false,why='';
  try{ok=trace(0)!==trace(P0[pid].ranks);}catch(e){why=' THREW: '+e.message;}
  say(ok&&P0[pid].desc.length===P0[pid].ranks,pid+' ('+path+'): the passive does something, one line per rank'+why);
}

// ---- path kit: the house rules ----
{
  const g=solo(8,'classic',2),G=g.G,[a,b]=G.players,ev=g.ev;
  const boss=ev('spawnEnemy')('chaser',200,0);boss.boss=true;boss.slow=1;
  ev('freezeFoe')(boss,3);ev('knockFoe')(boss,0,50);
  say(!(boss.iceT>0)&&boss.slow===1&&!(boss._kT>0)&&boss.chillT>0,'kit: a boss is marked cold, never frozen, slowed or shoved');
  boss.boss=false;boss.dead=true;
  const e=ev('spawnEnemy')('chaser',220,0);e.hp=e.maxhp=1e6;
  say(ev('freezeFoe')(e,1)&&e.iceT===1,'kit: a foe freezes');
  e.iceT=0;say(!ev('freezeFoe')(e,1)&&e.slow<1,'kit: ...and cannot be frozen again straight after thawing, only chilled');
  const cast=ev('spawnEnemy')('chaser',240,0);cast.sm={st:'cast'};
  say(!ev('freezeFoe')(cast,1),'kit: nothing freezes mid-attack (its telegraph is already down)');cast.sm=null;
  a.hp=a.maxhp;let paid=0;for(let i=0;i<100;i++)paid+=ev('payHealth')(a,0.1);
  say(a.hp>=a.maxhp*0.15-0.01&&!a.dead&&ev('payHealth')(a,0.1)===0,'kit: paying health stops at 15% ('+a.hp.toFixed(1)+' hp) and never kills');
  ev('giveShield')(a,20,5);ev('giveShield')(a,15,5);
  say(a.shield===20,'kit: two shields are the bigger one, not the sum');
  a.invuln=0;a.hurtCd=0;const h0=a.hp;ev('hurtPlayer')(a,12);
  say(a.hp===h0&&a.shield===8,'kit: a shield takes the hit first');
  a.hurtCd=0;a.hp=a.maxhp;ev('bossHit')(a,0.1);
  say(a.shield===0&&a.hp<a.maxhp&&a.hp>a.maxhp*0.88,'kit: ...boss mechanics too, and the rest goes through');
  a.hp=1;let healed=0;for(let i=0;i<50;i++)healed+=ev('healPlayer')(a,5);
  say(healed<=6+0.02*a.maxhp+0.01,'kit: path healing is capped per player per second ('+healed.toFixed(1)+')');
  for(let i=0;i<9;i++)ev('plant')(a,{kind:'zz',x:i,y:0,r:5,t:9},3);
  say(G.fx.filter(f=>f.kind==='zz'&&f.t>0.3).length===3,'kit: planted objects keep to their cap, oldest withers');G.fx.length=0;
  // no chains: 30 chilled one-hp foes in a heap, SHATTER may only fire once per killing blow
  if(PATHS.indexOf('frost')>=0){
    a.school='frost';b.school='frost';a.pas.shatter=b.pas.shatter=3;
    const heap=[];for(let i=0;i<30;i++){const q=ev('spawnEnemy')('chaser',400+i%6*4,400+i%5*4);q.hp=q.maxhp=1e5;q.chillT=9;heap.push(q);}
    heap[0].hp=heap[1].hp=1;ev('rebuildGrid')();
    ev('damageEnemy')(heap[0],2,a);
    const per=ev('PASSIVES').shatter.vals[2]*(9+1.3*G.level);
    say(heap[0].dead&&heap[1].dead&&Math.abs(1e5-heap[5].hp-per)<0.01,'shatter: one burst per corpse, not one per frost mage, and no chain ('+(1e5-heap[5].hp).toFixed(1)+')');
  }
}

// ---- DEATH TOUCH spares a wave's event targets ----
{
  const g=solo(9),G=g.G,p=G.players[0];p.school='necro';p.pas.dtouch=3;
  const hit=mark=>{const e=g.ev('spawnEnemy')('tank',p.x+10,p.y);e.hp=e.maxhp=1e6;if(mark)e[mark]=1;for(let i=0;i<400&&!e.dead;i++){p.dtReady=0;g.ev('damageEnemy')(e,1,p);}return e.dead;};
  say(hit(null)&&!hit('augurTarget')&&!hit('forge')&&!hit('volcano'),'dtouch: ends a common foe, never the Augur, the forge or a volcano');
}

// ---- PATH OF STORMS: the run is the weapon ----
if(PATHS.indexOf('storm')>=0){
  const mk=(n=1)=>{const g=solo(12,'classic',n),G=g.G,a=G.players[0];a.school='storm';a.weapons={};G.level=8;
    const go=(x,y,sec,i=0)=>{g.pads[i].axes[0]=x;g.pads[i].axes[1]=y;for(let f=0;f<sec*60;f++){G.xp=0;G.spawnT=9;for(const p of G.players){p.hp=p.maxhp;p.invuln=1;}g.step(1/60);}};
    const foe=(x,y,o)=>{const e=g.ev('spawnEnemy')('chaser',x,y);e.hp=e.maxhp=1e7;e.sp=0;e.dmg=0;return Object.assign(e,o||{});};
    return {g,G,a,go,foe};};
  {
    const {a,go}=mk();go(1,0,1.2);const line=a.chg;a.chg=0;a.pv.run=0;for(let i=0;i<12;i++)go(i&1?0:1,i&1?1:0,0.1);const zig=a.chg;
    a.chg=1;go(0,0,2);
    say(line>zig*1.25&&a.chg===0,'storm: a straight run charges faster than a zigzag ('+line.toFixed(2)+' vs '+zig.toFixed(2)+'), standing still empties');
  }
  {
    const {g,a,foe,go}=mk();const e=foe(a.x+30,a.y-40);a.weapons={stride:{lv:4,t:0,ang:0},clap:{lv:4,t:0,ang:0}};go(0,0,2);
    say(e.hp===e.maxhp,'storm: without charge neither FORKED STRIDE nor THUNDERCLAP fires');
  }
  {
    const {G,a,foe,go}=mk();a.weapons={tline:{lv:4,t:0,ang:0}};const on=foe(a.x+50,a.y+8),off=foe(a.x+50,a.y+75);
    go(1,0,1.3);const early=on.hp;go(0,0,0.4);
    say(early===on.maxhp&&on.hp<on.maxhp&&off.hp===off.maxhp,'thunderline: strikes when the line ends, on the line and nowhere else ('+(on.maxhp-on.hp).toFixed(0)+')');
    const {a:b,foe:f2,go:g2}=mk();b.weapons={tline:{lv:4,t:0,ang:0}};const s2=f2(b.x+20,b.y+8);g2(1,0,0.72);g2(0,0,0.4);
    say(on.maxhp-on.hp>(s2.maxhp-s2.hp)*1.2&&s2.hp<s2.maxhp,'thunderline: a longer line hits harder');
  }
  {
    const {g,G,a,foe}=mk();a.weapons={clap:{lv:4,t:0,ang:0}};const e=foe(a.x+30,a.y),b=foe(a.x-40,a.y,{boss:true});g.ev('rebuildGrid')();
    a.chg=1;const bx=b.x;g.ev('fireSpell')(a,'clap',a.weapons.clap,1/60);const quiet=e.hp===e.maxhp;g.ev('startSurge')(a);g.ev('fireSpell')(a,'clap',a.weapons.clap,1/60);
    say(quiet&&e.hp<e.maxhp&&b.hp<b.maxhp&&e._kT>0&&!(b._kT>0)&&b.x===bx,'thunderclap: goes off with the charge, throws the horde back, never a boss');b.boss=false;b.dead=true;
  }
  {
    const {g,G,a,foe}=mk(3),[,q,c]=G.players,ev=g.ev;c.school='storm';c.weapons={};q.weapons={};
    const e=foe(q.x+200,q.y),d=(who)=>{const h=e.hp;for(const p of G.players)p.pv.joltCd=0;ev('damageEnemy')(e,1,who);return h-e.hp-1;};ev('rebuildGrid')();
    const none=d(q);ev('giveJolt')(a,q);const one=d(q),again=(()=>{const h=e.hp;ev('damageEnemy')(e,1,q);return h-e.hp-1;})();ev('giveJolt')(c,q);const two=d(q);
    say(none===0&&one>5&&again===0&&Math.abs(two-one)<0.01,'storm: a charged friend hits with lightning ('+one.toFixed(0)+'), at most four times a second, and two storm mages do not stack');
    a.chg=1;q.x=a.x+20;q.y=a.y;q.pv={};g.step(1/60);say(q.pv.joltT>G.time,'storm: the charge jumps to a friend you pass');
  }
  {
    const {g,G,a,go}=mk(2),q=G.players[1];a.weapons={wire:{lv:4,t:0,ang:0}};q.weapons={};
    const run=both=>{G.fx.length=0;const e=g.ev('spawnEnemy')('chaser',a.x+60,a.y);e.hp=e.maxhp=1e7;e.sp=e.dmg=0;
      g.ev('plant')(a,{kind:'strod',x:a.x+120,y:a.y,r:170,dps:100,tick:0,snap:0,seed:1,t:9},1);q.x=both?a.x-10:a.x+900;q.y=a.y;a.chg=1;g.ev('rebuildGrid')();
      for(const f of G.fx)if(f.kind==='strod')g.ev('PATH_FX').strod.tick(f,0.01);e.dead=true;return 1e7-e.hp;};
    const one=run(false),two=run(true);
    say(one>0&&Math.abs(one-two)<0.01,'live wire: two wires over one foe burn it once ('+one.toFixed(0)+')');
  }
}

// ---- THE THREE RULES: what each of the first three paths asks of your feet, and what it pays ----
{
  const mk=(id,n=1)=>{const g=solo(31,'classic',n),G=g.G,p=G.players[0];G.level=8;G.box=1;G.enemies.length=0;g.ev('applyOffer')(p,{kind:'school',id});const b=Object.keys(p.weapons)[0];p.weapons={[b]:{lv:3,t:0,ang:0}};
    const foe=(dx,dy,o)=>{const e=g.ev('spawnEnemy')('chaser',p.x+dx,p.y+dy);e.hp=e.maxhp=1e7;e.sp=0;e.dmg=10;return Object.assign(e,o||{});};
    const go=(x,y,sec,fn)=>{g.pads[0].axes[0]=x;g.pads[0].axes[1]=y;for(let f=0;f<sec*60;f++){G.xp=0;if(fn)fn();g.step(1/60);}};
    return {g,G,p,b,foe,go,ev:g.ev};};
  const body=id=>{const {p,b}=mk(id);return [b,p.maxhp,p.speed,p.magnet].join();};
  say(new Set(['destro','stone','storm','frost'].map(body)).size===4,'rules: each of the three has its own first weapon, health, speed and reach ('+['destro','stone','storm'].map(body).join(' | ')+')');
  {
    const {p,foe,go,ev}=mk('stone'),few=ev('stoneMax')({weapons:{stones:{lv:1}}});p.weapons.stones.lv=6;p.invuln=0;go(0,0,2.7);const n=ev('stones')(p),e=foe(8,0);const h=p.hp;p.hurtCd=0;go(0,0,0.1);
    say(few===2&&n===5&&ev('stones')(p)===4&&p.hp===h,'stone: two stones rise at first, five once grown, and one dies in the place of the hero');
    p.hurtCd=0;const n2=ev('stones')(p);ev('bossHit')(p,0.3);say(p.hp<h&&p.hp>h-p.maxhp*0.33&&ev('stones')(p)===0&&n2>0,'stone: a boss breaks the whole ring and still hurts');
    e.dead=true;p.hp=p.maxhp;go(0,0,3.5);go(1,0,1.6);say(ev('stones')(p)===0,'stone: walking sheds the ring');
  }
  {
    const {p,foe,go,ev}=mk('storm');const row=[0,1,2,3].map(i=>foe(70+i*22,0));p.invuln=0;p.chg=1;const h=p.hp;go(1,0,1.5);
    say(row.every(e=>e.hp<e.maxhp)&&p.hp===h&&p.chg<0.5,'storm: charged, the hero runs through four foes unharmed, strikes each, and has spent it');
    const {p:q,foe:f2,go:g2}=mk('storm');const r2=[0,1,2,3].map(i=>f2(70+i*22,0));q.invuln=0;const h2=q.hp;q.chg=0;q.pv.run=0;g2(1,0,1.2,()=>{q.chg=Math.min(q.chg,0.5);});
    say(q.hp<h2,'storm: uncharged, the same walk hurts');
  }
  {
    const burn=(gap,k,lv=6)=>{const {p,foe,go}=mk('destro');p.weapons.fwave.lv=lv;const L=[...Array(k)].map((_,i)=>foe(-60-(i%3)*gap,(Math.floor(i/3)-1)*gap));go(1,0,0.1);p.pv.heat=1;p.pv.hot=1e9;const before=L.every(e=>!(e.burnT>0));go(1,0,0.3);const held=L.every(e=>!(e.burnT>0));go(-1,0,0.2);go(0,0,2);return {before,held,d:L.reduce((a,e)=>a+1e7-e.hp,0)/k};};
    const one=burn(0,1),pack=burn(16,9);say(one.before&&one.held&&pack.held&&pack.d>one.d*2,'destruction: the flame waits for the turn, and each of nine in a pack burns far more than one alone ('+pack.d.toFixed(0)+' each, alone '+one.d.toFixed(0)+')');
    const {p,foe,go}=mk('destro');for(let i=0;i<8;i++)foe(-50,i*8-30,{sp:60,noTouch:true});go(1,0,3.2);const full=!!p.pv.hot;const {p:q,go:g2,foe:f2}=mk('destro');for(let i=0;i<8;i++)f2(-50,i*8-30,{sp:60,noTouch:true});g2(0,0,3.2);
    say(full&&!q.pv.hot,'destruction: a pack at your heels fills the flame, standing does not');
  }
  {
    const {p,foe,go,g}=mk('stone');foe(90,0);const e=g.G.enemies[g.G.enemies.length-1];go(0,1,1.5);say(e.hp<e.maxhp,'rules: off the rule the first weapon is weak, not silent');
  }
}

// ---- GROWTH: a small start, numbers on fixed steps, and an end to speed ----
{
  const g=solo(5,'classic'),G=g.G,ev=g.ev,p=G.players[0],U=ev('UNIT');G.box=1;G.enemies.length=0;
  const num=(shown,o)=>{const e=ev('spawnEnemy')('chaser',p.x+40,p.y);e.hp=e.maxhp=1e6;Object.assign(e,o||{});e.maxhp=shown*U*2;G.texts.length=0;ev('damageEnemy')(e,shown*U,p);return {e,t:G.texts[0]};};
  const a=num(4).t,b=num(15).t,c=num(120).t,d=num(400).t;G.time+=600;const late=num(4).t;
  say(a.str==='4'&&a.size<b.size&&b.size<c.size&&c.size<d.size&&d.col==='#ffffff'&&late.size===a.size&&late.col===a.col,'numbers: 4, 15, 120 and 400 climb four fixed steps, and a 4 looks the same ten minutes later');
  const m=num(6);ev('damageEnemy')(m.e,6*U,p);say(G.texts.length===1&&G.texts[0].str==='12','numbers: two blows at once on one foe are one number');
  const k=num(1);G.texts.length=0;k.e.maxhp=1e6;k.e._nt=null;k.e._nd=0;ev('damageEnemy')(k.e,1*U,p);say(G.texts.length===0,'numbers: chip damage writes nothing');
  const raw=ev('rawDmg'),ids=['destro','stone','storm'].flatMap(s=>[ev('SCHOOLS')[s].basic].concat(ev('SCHOOLS')[s].actives)),bad=[];
  for(const id of ids)for(let l=2;l<=8;l++)if(raw(id,l)<raw(id,l-1)-1e-9)bad.push(id+l);
  say(!bad.length&&ids.every(id=>raw(id,1)/U<15),'growth: every first level reads in small numbers and no level ever hits softer'+bad);
  // the same ten sparks, shake and light from one spell, by its level: each tier more than the last, and nothing at work changes nothing
  const show=(lv,evo)=>{p.weapons={lavaray:{lv,evo,t:9,ang:0}};let n=0;for(let i=0;i<10;i++){G.particles=[];ev('setSrc')('lavaray');ev('addParticles')(0,0,'#fff',10,50);ev('setSrc')(null);n+=G.particles.length;}G.shake=0;ev('setSrc')('lavaray');ev('shakeBy')(4);ev('setSrc')(null);return [n,G.shake];};
  const L=[show(1),show(3),show(5),show(6,true)];G.particles=[];ev('setSrc')(null);ev('addParticles')(0,0,'#fff',10,50);ev('setSrc')(null);
  say(L.every((v,i)=>!i||v[0]>L[i-1][0]&&v[1]>L[i-1][1])&&L[0][0]<=32&&L[0][1]===0&&L[3][0]===100&&G.particles.length===10,'looks: sparks and shake climb four steps with the level ('+L.map(v=>v[0]).join(' ')+')');
  p.weapons={lavaray:{lv:1,evo:false,t:9,ang:0}};const said=[];for(let l=2;l<=6;l++){G.texts.length=0;ev('applyOffer')(p,{kind:'up',id:'lavaray'});said.push(G.texts.filter(t=>t.str==='LAVA RAY GREW').length);}
  say(said.join('')==='01010','looks: a spell says once that it grew, at levels 3 and 5 ('+said+')');
  for(let i=0;i<40;i++)p.speedMul=ev('speedUp')(p,0.1);say(p.speedMul===1.45&&['stone','destro','storm'].map(s=>ev('SCHOOLS')[s].body.speed).join()==='62,68,76','speed: Stone, Destruction, Storm in that order, and no boost goes past 1.45');
}

// ---- PATH OF STONE: standing is the weapon, and rock never breaks a script ----
if(PATHS.indexOf('stone')>=0){
  const mk=(n=1)=>{const g=solo(14,'classic',n),G=g.G,a=G.players[0];a.school='stone';a.weapons={};G.level=8;for(const p of G.players)p.weapons={};
    const run=(sec,fn)=>{for(let f=0;f<sec*60;f++){G.xp=0;G.spawnT=9;for(const p of G.players){p.hp=p.maxhp;p.invuln=1;}if(fn)fn(f);g.step(1/60);}};
    const foe=(x,y,o)=>{const e=g.ev('spawnEnemy')('chaser',x,y);e.hp=e.maxhp=1e7;e.dmg=0;return Object.assign(e,o||{});};
    const wall=(o)=>{const f=Object.assign({kind:'stwall',x:a.x+40,y:a.y,ang:0,half:60,r:60,dmg:10,march:0,tick:0,n:8,seed:1,t:3.6,dur:3.8},o||{});g.ev('plant')(a,f,2);return f;};
    return {g,G,a,run,foe,wall};};
  {
    const {g,a,run}=mk();run(2.6);const stood=a.pv.root,arm=a.armV,lure=a.lure;g.pads[0].axes[0]=1;run(1);
    say(stood===1&&arm>0&&lure<0.5&&a.pv.root<0.5,'stone: standing roots you (armour '+arm.toFixed(2)+', the horde prefers you), walking off undoes it ('+a.pv.root.toFixed(2)+')');
  }
  {
    const {G,a,run,foe}=mk(2),q=G.players[1];q.x=a.x+60;q.y=a.y;run(2.6);const e=foe(a.x+30,a.y+90);e.x=a.x+34;const d0=Math.hypot(e.x-a.x,e.y-a.y);run(1);
    say(Math.hypot(e.x-a.x,e.y-a.y)<d0-20&&Math.abs(e.x-a.x)<Math.abs(34),'stone: a foe nearer the friend walks at the rooted mage instead');
  }
  {
    const {g,G,a,run,foe,wall}=mk();wall();
    const horde=[];for(let i=0;i<8;i++)horde.push(foe(a.x+70,a.y-14+i*4,{sp:60}));
    const boss=foe(a.x+70,a.y+20,{sp:60,boss:true});const band=foe(a.x+70,a.y-20,{msp:60,mvx:-1,mvy:0}),tomb=foe(a.x+40,a.y+40,{sp:0,fixed:true});
    const bx=boss.x,tx=tomb.x;for(let f=0;f<60;f++){g.ev('rebuildGrid')();boss.x-=1;for(const w of G.fx)if(w.kind==='stwall'){w.t-=1/60;g.ev('PATH_FX').stwall.tick(w,1/60);}for(const e of horde)e.x-=1;band.x-=1;}
    say(horde.every(e=>e.x>a.x+40)&&horde[0].hp<1e7,'wall: holds the walking horde and grinds it');
    say(Math.abs(boss.x-(bx-60))<0.01&&boss.hp<1e7&&band.x<a.x+15&&tomb.x===tx,'wall: a boss, a marching band and a fixed prop never feel it');
    boss.boss=false;boss.dead=true;
    G.enemies.length=0;const x0=a.x;g.pads[0].axes[0]=1;run(1);say(a.x>x0+a.speed*0.8,'wall: players walk straight through');
  }
  {
    const {g,G,a,wall}=mk();const f=wall({t:3});const sh=(o)=>{const b=Object.assign({x:f.x,y:f.y,vx:0,vy:0,r:2,dmg:1,life:3,col:'#fff'},o);G.ebullets.push(b);g.ev('PATH_FX').stwall.tick(f,0.01);const r=!!b.dead;G.ebullets.length=0;return r;};
    const arrow=sh({}),bossShot=sh({boss:1});G.boss={dead:false};const during=sh({});G.boss=null;
    say(arrow&&!bossShot&&!during,'wall: stops the horde\u2019s shots, never a boss\u2019s, and nothing at all while a boss is up');
    for(let i=0;i<5;i++)wall();say(G.fx.filter(w=>w.kind==='stwall'&&w.t>0.3).length===2,'wall: two standing at most');
  }
  {
    const {G,a,run,foe}=mk();a.weapons={swell:{lv:4,t:0,ang:0}};const e=foe(a.x+30,a.y,{sp:0});const hit=[];let h=e.hp;
    run(9,()=>{e.x=a.x+30;e.y=a.y;if(e.hp<h){hit.push(Math.round(h-e.hp));h=e.hp;}});
    say(hit.length>4&&hit[1]<hit[3]&&hit[4]===hit[5],'groundswell: every heave you stand through is bigger, up to the fourth ('+hit.slice(0,6)+')');
  }
  {
    const {g,G,a,run,foe}=mk(3),[,b,c]=G.players;a.pas={bedrock:3};b.x=a.x-30;b.y=a.y;c.x=a.x+40;c.y=a.y;for(let i=0;i<5;i++)foe(a.x+150,a.y-20+i*10,{sp:0});
    run(2.7);say(b.armV>0.25&&!(c.armV>0),'bedrock: shelters the friend behind you, not the one out in front');
    a.weapons={guard:{lv:4,t:0,ang:0}};const e=G.enemies[0];g.step(1/60);const sh=b.shield;
    say(sh>0&&Math.abs(b.shield-c.shield)<0.01,'guardian slabs: everyone near is shielded ('+sh.toFixed(0)+')');
    const hp=G.enemies.reduce((s,q)=>s+q.hp,0);b.shield=0;b.shieldT=0;run(0.8);say(G.enemies.reduce((s,q)=>s+q.hp,0)<hp,'guardian slabs: a broken slab flies at a foe');
  }
  {
    const {G,a,run,foe}=mk(2),q=G.players[1];q.x=a.x+20;q.y=a.y+20;a.weapons={mountain:{lv:1,t:0,ang:0}};
    const in1=[];for(let i=0;i<8;i++)in1.push(foe(a.x+Math.cos(i)*45,a.y+Math.sin(i)*45,{sp:50}));
    const band=foe(a.x+30,a.y-30,{msp:0,mvx:0,mvy:0}),bx=band.x;run(2.6);
    say(in1.every(e=>Math.hypot(e.x-a.x,e.y-a.y)>92)&&band.x===bx&&q.armV>=0.3&&q.shield>0,'mountain: horde out, friends sheltered, scripted bodies left where they are');
    run(4.5);say(!G.fx.some(f=>f.kind==='stmount'),'mountain: it falls again');
  }
}

// ---- blood: health as a price, feet that steer, blood for friends ----
if(PATHS.indexOf('blood')>=0){
  const set=()=>{const g=solo(17,'classic',2),G=g.G,[a,b]=G.players;a.school='blood';a.weapons={};b.weapons={};G.level=20;b.x=a.x+300;
    const foe=(dx,dy,hp=1e6)=>{const e=g.ev('spawnEnemy')('chaser',a.x+dx,a.y+dy);e.hp=e.maxhp=hp;e.sp=0;e.dmg=0;g.ev('rebuildGrid')();return e;};
    const run=(sec,vx=0)=>{for(let i=0;i<sec*60;i++){G.xp=0;G.spawnT=9;a.invuln=b.invuln=1;g.pads[0].axes[0]=vx;g.step(1/60);}};
    return {g,G,a,b,foe,run,ev:g.ev,cast:(id,lv=4)=>g.ev('castSpell')(a,id,lv,a.x,a.y,1,false)};};
  {
    const {a,foe,cast,G,ev}=set();foe(20,0);let low=1e9;
    for(let i=0;i<200;i++)for(const id of spellsOf('blood')){a.healWin=1e9;a.healAcc=1e9;cast(id);low=Math.min(low,a.hp);}
    const h=a.hp=20;for(let i=0;i<50;i++)for(const id of spellsOf('blood'))cast(id);
    say(low>=a.maxhp*0.35-0.01&&!a.dead&&a.hp===h,'blood: a thousand casts never take a caster below a third ('+low.toFixed(1)+'), and below it they are free');
  }
  {
    const tear=walk=>{const q=set(),e=q.foe(-20,0);q.cast('threads');q.run(3.6,walk);return 1e6-e.hp;};
    const stay=tear(0),ran=tear(1);
    say(ran>stay*1.6&&stay>0,'blood threads: running tears them ('+ran.toFixed(0)+' against '+stay.toFixed(0)+' for standing still)');
  }
  {
    const q=set();q.foe(60,0);const side=q.foe(95,55);q.cast('veinspear');const was=side.hp;
    q.run(0.55);q.a.y+=110;q.a.x+=40;q.run(2.6);
    say(side.hp<was&&!q.G.fx.some(f=>f.kind==='blspear'),'veinspear: comes home to where the caster has moved, cutting what now lies between');
  }
  {
    const q=set(),e=q.foe(20,0);const hit=()=>{const h=e.hp;q.cast('heartburst');return h-e.hp;};
    q.a.hp=q.a.maxhp;const full=hit();q.a.hp=q.a.maxhp*0.2;const empty=hit();
    say(empty>full*1.6,'heartburst: hits harder the emptier the caster ('+full.toFixed(0)+' -> '+empty.toFixed(0)+')');
  }
  {
    const q=set(),e=q.foe(20,0),{b,ev,a}=q;const drinkN=()=>{let t=0;for(let i=0;i<20;i++){b.hp=50;b.healWin=0;b.healAcc=0;ev('damageEnemy')(e,1,b);t+=b.hp-50;}return t;};
    const before=drinkN();q.cast('rend');const got=drinkN(),own=a.hp;
    say(before===0&&Math.abs(got-4)<0.01&&!(e.bmT>0),'blood mark: a friend who hits a cut foe drinks from it, and it runs dry (4 hp, got '+got.toFixed(1)+')');
    b.x=a.x+30;b.hp=50;b.healWin=0;b.healAcc=0;q.cast('rend');e.hp=1;ev('damageEnemy')(e,9,a);
    say(b.hp>50,'blood mark: a cut foe that dies spills over the friend beside it (+'+(b.hp-50).toFixed(1)+')');
  }
  {
    const {a,ev,G}=set();a.pas.stubborn=2;a.invuln=0;a.hp=10;ev('bossHit')(a,0.4);
    const saved=!a.dead&&a.hp>=a.maxhp*0.24;a.invuln=a.bigCd=0;a.hp=10;ev('bossHit')(a,0.4);const second=a.dead;
    a.dead=false;a.hp=a.maxhp;a.pv.stub=0;a.invuln=0;ev('bossHit')(a,3);
    say(saved&&second&&a.dead,'stubborn heart: refuses one killing blow, not two in a row, and never a wipe');
  }
}

// ---- grove: planted by walking, fed by friends, and never left behind ----
if(PATHS.indexOf('grove')>=0){
  const set=()=>{const g=solo(19,'classic',2),G=g.G,[a,b]=G.players;a.school='grove';a.weapons={};b.weapons={};G.level=20;b.x=a.x+300;
    const foe=(x,y,hp=1e6)=>{const e=g.ev('spawnEnemy')('chaser',x,y);e.hp=e.maxhp=hp;e.sp=0;e.dmg=0;g.ev('rebuildGrid')();return e;};
    const run=(sec,vx=0,each)=>{for(let i=0;i<sec*60;i++){G.xp=0;G.spawnT=9;G.waveT=-1e9;a.invuln=b.invuln=1;g.pads[0].axes[0]=vx;if(each)each();g.step(1/60);}};
    const plants=k=>G.fx.filter(f=>f.plant&&f.t>0.3&&(!k||f.kind===k));
    return {g,G,a,b,foe,run,plants,ev:g.ev,cast:(id,lv=4)=>g.ev('castSpell')(a,id,lv,a.x,a.y,1,false)};};
  {
    const far=vx=>{const q=set();q.run(1.6,vx);q.foe(q.a.x+100,q.a.y);q.cast('briar',6);return Math.max(...q.plants('grbriar').map(f=>Math.abs(f.x-q.a.x)));};
    const stood=far(0),walked=far(1);
    say(stood<45&&walked>60,'briar path: grows back along the steps ('+walked.toFixed(0)+'px), round the feet of a mage who stands ('+stood.toFixed(0)+'px)');
  }
  {
    const q=set();for(let i=0;i<120;i++){q.foe(q.a.x+60,q.a.y);for(const id of spellsOf('grove'))q.cast(id,6);q.G.enemies.length=0;}
    const n=q.plants().length;say(n<=26,'grove: 120 rounds of casting leave '+n+' plants (12 briars, 7 seeds, 4 flowers, 2 lotuses, 1 oak at most)');
  }
  {
    const q=set();q.foe(q.a.x+60,q.a.y);for(let i=0;i<3;i++)q.cast('snapdragon');q.run(8.5);
    const size=Math.max(...q.plants('grsnap').map(f=>f.n)),x0=q.a.x;q.a.x+=280;q.b.x=q.a.x;q.G.cam.x+=280;q.G.enemies.length=0;q.run(4);
    const P=q.plants('grsnap'),near=P.filter(f=>Math.hypot(f.x-q.a.x,f.y-q.a.y)<110);
    say(size>=1&&P.length===3&&near.length===3&&Math.max(...P.map(f=>f.n))<=size,'grove: thrown 280px away, all three flowers tunnel after their mage');
  }
  {
    const fed=(d,who)=>{const q=set();q.foe(q.a.x+60,q.a.y);q.cast('snapdragon');const f=q.plants('grsnap')[0],g0=f._g,e=q.foe(f.x+d,f.y,5);q.ev('damageEnemy')(e,50,who?q.b:q.a);return f._g-g0;};
    say(fed(30,1)>0&&Math.abs(fed(30,1)-fed(30,0))<1e-9&&fed(110,1)===0,'grove: a friend\u2019s kill beside a plant feeds it like your own, one far off does not');
  }
  {
    const q=set();q.a.pas={haven:3,barkskin:2};q.foe(q.a.x+80,q.a.y);q.cast('lifebloom');q.G.enemies.length=0;const f=q.plants('grbloom')[0];
    const mend=dx=>{q.b.hp=40;q.b.armV=0;q.b.armT=0;q.run(2,0,()=>{q.b.x=f.x+dx;q.b.y=f.y;});return q.b.hp-40;};
    const out=mend(160),bare=q.b.armV,inn=mend(10);
    say(out===0&&bare===0&&inn>5&&q.b.armV>0.2,'grove: a friend in the garden mends (+'+inn.toFixed(1)+' in 2s) and is barked, one outside gets nothing');
  }
  {
    const q=set(),e=q.foe(q.a.x+90,q.a.y);e.boss=true;e.r=16;e.ai={t:1e9,sumT:1e9};q.G.boss=e;q.cast('strangle');q.run(5);
    say(e.hp<1e6&&e.slow===1&&!(e.rootT>0),'strangleroot: ripe seeds reach for a boss 90px off, and never hold it');q.G.boss=null;e.boss=false;
    q.G.fx.length=0;const m=q.foe(q.a.x+60,q.a.y);q.cast('strangle');const sd=q.plants('grsnare')[0];m.x=sd.x;m.y=sd.y;q.run(0.7);say(m.rootT>0&&m.slow<0.1,'strangleroot: holds the rank and file');
  }
}

// ---- PATH OF DAWN: the second point of light ----
if(PATHS.indexOf('dawn')>=0){
  // one dawn mage (and n-1 friends) on an empty field; foes are placed by hand
  const field=(n,w,pas)=>{
    const g=solo(41,'classic',n),G=g.G,p=G.players[0];p.school='dawn';p.weapons={};p.pas=pas||{};
    for(const id in w)p.weapons[id]=Object.assign({t:0,ang:0},w[id]);
    for(const q of G.players){q.x=0;q.y=0;if(q!==p)q.weapons={};}
    const foe=(x,y)=>{const e=g.ev('spawnEnemy')('chaser',x,y);e.hp=e.maxhp=1e6;e.sp=0;e.dmg=0;e.at=[x,y];return e;};
    const run=(sec,walk)=>{for(let i=0;i<sec*60;i++){G.xp=0;G.spawnT=9;G.enemies=G.enemies.filter(e=>e.at&&!e.dead);
      for(const e of G.enemies){e.x=e.at[0];e.y=e.at[1];}for(const q of G.players)q.hp=q.maxhp;if(walk)walk(i);g.step(1/60);}};
    const lamps=()=>G.fx.filter(f=>f.kind==='dwlamp'&&f.own===p&&f.n);
    return {g,G,p,q:G.players[1],foe,run,lamps,lost:e=>1e6-e.hp};
  };
  { // alone: walk and the lantern stays; stop and it comes back; stray and it flies home
    const t=field(1,{sunthread:{lv:6}}),pad=t.g.pads[0];t.run(0.1);
    pad.axes[0]=1;t.run(0.2);const x0=t.lamps()[0].x;t.run(1);const L=t.lamps()[0];
    say(L.x===x0&&t.p.x-L.x>60,'dawn: the lantern stays where you left it ('+Math.round(t.p.x-L.x)+'px behind)');
    const mid=t.foe((t.p.x+L.x)/2,t.p.y),off=t.foe((t.p.x+L.x)/2,t.p.y+70);pad.axes[0]=0;t.run(0.4);
    say(t.lost(mid)>0&&t.lost(off)===0,'dawn: the thread burns what stands between, and nothing else');
    t.run(2);say(Math.abs(Math.hypot(t.lamps()[0].x-t.p.x,t.lamps()[0].y-t.p.y)-64)<8,'dawn: stand still and the lantern circles you');
    let far=0;pad.axes[0]=-1;t.run(6,()=>{const l=t.lamps()[0];far=Math.max(far,Math.hypot(l.x-t.p.x,l.y-t.p.y));});
    say(far>150&&far<215,'dawn: it never hangs farther than its reach (max '+Math.round(far)+'px)');
    t.G.fx.length=0;t.run(0.1);say(t.lamps().length===1,'dawn: a swept field gets its lantern back, just the one');
  }
  { // alone against a boss: it drifts to the far side, slower than you walk
    const t=field(1,{sunthread:{lv:6}}),b=t.foe(80,0);b.r=20;t.G.boss=b;let was=null,top=0;
    t.run(5,()=>{t.p.x=t.p.y=0;const l=t.lamps()[0];if(!l)return;if(was)top=Math.max(top,Math.hypot(l.x-was[0],l.y-was[1])*60);was=[l.x,l.y];});
    const l=t.lamps()[0];t.G.boss=null;say(l.x>110&&Math.abs(l.y)<12&&top<70&&t.lost(b)>0,'dawn: alone, the lantern takes the far side of a boss ('+Math.round(top)+'px/s at most)');
  }
  { // together: the friend is the point, and both ends are warded
    const t=field(2,{sunthread:{lv:6}});t.q.x=100;const mid=t.foe(50,0);t.run(2,()=>{t.p.x=0;t.q.x=100;t.p.y=t.q.y=0;});
    say(t.lamps().length===0&&t.lost(mid)>0&&t.q.shield>0&&t.p.shield>0,'dawn: beside a friend the lantern is out, the thread ties to them and wards both ('+t.q.shield.toFixed(0)+'/'+t.p.shield.toFixed(0)+')');
    t.run(10,()=>{t.p.x=0;t.q.x=100;t.p.y=t.q.y=0;});say(t.q.shield<=t.q.maxhp*0.12+0.01,'dawn: the thread\u2019s ward has a ceiling ('+t.q.shield.toFixed(0)+' of '+t.q.maxhp+' hp)');
  }
  const hold=(t,x,y)=>()=>{t.p.x=t.p.y=0;t.q.x=x;t.q.y=y;};
  { // prism: with the friend in the way it splits, hits harder and wards; beside you it does not
    const go=(x,y)=>{const t=field(2,{prism:{lv:6}});const es=[t.foe(150,0),t.foe(140,60),t.foe(140,-60)];t.run(6,hold(t,x,y));return [es.reduce((s,e)=>s+t.lost(e),0),t.q.shield];};
    const thru=go(60,0),side=go(0,-60);
    say(thru[0]>side[0]*2&&thru[1]>0,'dawn: a lance through a friend does x'+(thru[0]/side[0]).toFixed(1)+' of one past them');
  }
  { // twin dawns: caught by both bursts = twice. ONE SUN: closer is hotter
    const go=(x,evo)=>{const t=field(2,{twindawn:{lv:6,evo}}),e=t.foe(x/2,0);t.run(6,hold(t,x,0));return t.lost(e);};
    say(Math.abs(go(80)/go(150)-2)<0.35||go(80)>go(150)*1.5,'dawn: a foe between two bursts burns twice');
    say(go(25,2)>go(120,2)*1.8,'dawn: ONE SUN is hotter the closer you stand');
  }
  { // crosslight: opposite sides
    const go=(x,evo)=>{const t=field(2,{crosslight:{lv:6,evo}}),e=t.foe(80,0);t.run(8,hold(t,x,x>80?0:20));return t.lost(e);};
    const f=go(160)/go(10),h=go(160,2)/go(10,2);
    say(f>1.8&&f<2.05,'dawn: crosslight from opposite sides hits x'+f.toFixed(2));say(h>2.6&&h<3.05,'dawn: HIGH NOON x'+h.toFixed(2));
  }
  { // sunrise: inside the party's shape burns, outside does not; four corners reach across the field
    const t=field(4,{sunrise:{lv:4}}),P=[[0,0],[240,0],[240,160],[0,160]],inn=t.foe(120,80),out=t.foe(120,-70);
    t.run(3,()=>t.G.players.forEach((q,i)=>{q.x=P[i][0];q.y=P[i][1];}));
    say(t.lost(inn)>0&&t.lost(out)===0&&t.G.players.every(q=>q.shield>0),'dawn: sunrise burns what the four of you stand round, and wards all four');
  }
  { // NOWHERE TO HIDE: a friend's hit pays more, two dawn mages pay once
    const t=field(3,{}),r=t.G.players[2],D=t.g.ev('dawnBurn'),hit=t.g.ev('damageEnemy');r.school='dawn';
    const e=t.foe(300,0),V=t.g.ev('PASSIVES').exposed.vals;t.p.pas.exposed=3;r.pas.exposed=1;
    D(t.p,e,1);D(r,e,1);const h=e.hp;hit(e,100,t.q);
    say(Math.abs(h-e.hp-100*(1+V[2]))<0.01,'dawn: a friend hits a lit foe for +'+Math.round(V[2]*100)+'%, best rank only');
  }
}

// ---- Spanish: every string a path can put on screen ----
{
  const miss=[];const need=(s,w)=>{if(s&&!(s in ES))miss.push(w+': '+s);};
  for(const id of PATHS){
    const s=S0[id];need(s.name,id);need(s.short,id);need(s.desc,id);need(s.how,id);need(s.tag,id);
    for(const w of spellsOf(id)){const d=W0[w];for(const t of [d.name,d.desc,d.evoName,d.evoDesc,d.alt&&d.alt.name,d.alt&&d.alt.desc])need(t,w);}
    for(const q of s.passives){need(P0[q].name,q);P0[q].desc.forEach(t=>need(t,q));}
  }
  say(!miss.length,'spanish: '+(miss.length?miss.length+' strings missing, first: '+miss.slice(0,3).join(' | '):'every path, spell, evolution and passive'));
}
console.log(fail?'\nSCHOOLS: FAIL':'\nSCHOOLS: ALL PASS');
process.exit(fail);
