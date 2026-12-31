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
const solo=(seed,mode='classic',n=1)=>{const g=bootP(seed);for(let i=0;i<n;i++)g.addPad();g.G.state='title';for(let i=0;i<n;i++)g.ev('joinPlayer')(i,0);g.ev('startRun')(mode);return g;};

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
  const spells=Object.keys(me.weapons).filter(id=>id!=='blaster');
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
  for(const mode of ['classic','endless','rush']){
    const g=solo(5,mode,2),G=g.G;G.freeLevels=0;G.pickups.length=0;
    const [a,b]=G.players;a.school=ids[0];b.school=ids[1%n];
    if(mode==='endless')g.ev('spawnBoss')();else{G.waveState='boss';g.ev('spawnClassicBoss')(0);}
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
    G.bossKills=1;G.path2=true;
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
    const wantOwner=sp.a+sp.b*8,wantEcho=(sp.a+sp.b*6)*share;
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
// immortal ring of dummies: damage dealt in `sec` seconds by one spell
function output(id,w,pas,sec=12,seed=21){
  const g=solo(seed),G=g.G,me=G.players[0];
  me.weapons={[id]:Object.assign({t:0,ang:0},w)};me.pas=pas||{};me.school=W0[id].school||PATHS[0];
  const ds=[];for(let i=0;i<8;i++){const e=g.ev('spawnEnemy')('chaser',me.x+Math.cos(i*0.785)*40,me.y+Math.sin(i*0.785)*40);e.hp=e.maxhp=1e8;e.sp=0;e.dmg=0;ds.push(e);}
  const at=ds.map(e=>[e.x,e.y]);let minHp=1e9,maxPlants=0;
  for(let i=0;i<60*sec;i++){
    G.xp=0;G.spawnT=9;G.enemies=G.enemies.filter(e=>ds.indexOf(e)>=0);ds.forEach((e,j)=>{e.x=at[j][0];e.y=at[j][1];});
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
  say(mir.dealt<=(solo1.dealt+0.96*plain.dealt*rate)*1.25&&mir.minHp>=solo1.minHp-1&&mir.maxPlants<=solo1.maxPlants,
    id+': mirrors bounded (x'+(mir.dealt/Math.max(1,solo1.dealt)).toFixed(2)+', no extra price or plants)');
}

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
      if(i%60===0)for(let k=0;k<6;k++)g.ev('spawnEnemy')('chaser',me.x+Math.cos(k+i)*50,me.y+Math.sin(k+i)*50);
      ally.x=me.x+20;ally.y=me.y;g.pads[0].axes[0]=i%120<60?0.8:-0.8;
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
