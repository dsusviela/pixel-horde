// The build book: what a card says must be what the spell does.
// Every number on a card is checked against a real cast, every card and every
// path is checked to have words in both languages, and the little pictures are
// checked to leave the running game exactly as they found it.
import {boot} from './headless.mjs';
import fs from 'fs';
let fail=0;
const say=(ok,msg)=>{console.log((ok?'PASS ':'FAIL ')+msg);if(!ok)fail=1;};
const run=(np=1)=>{const g=boot(5);for(let i=0;i<np;i++)g.addPad();g.G.state='title';for(let i=0;i<np;i++)g.ev('joinPlayer')(i,0);g.ev('startRun')('classic');return g;};
const g=run(),S=g.ev('SCHOOLS'),W=g.ev('WEAPONS'),IDS=[...g.ev('SCHOOL_IDS')];
const SPELLS=IDS.flatMap(s=>S[s].actives.concat(S[s].ult).map(id=>[s,id])).concat([['destro','blaster']],IDS.filter(s=>S[s].basic).map(s=>[s,S[s].basic]));
const FORMS=id=>[false].concat(W[id].evoName?[true]:[],W[id].alt?[2]:[]);

// ---- numbers: cast it at a crowd and listen to damageEnemy ----
g.ev("window.LOG=[];(()=>{const o=damageEnemy;damageEnemy=function(e,d){LOG.push(d);return o.apply(this,arguments);};})()");
// part of the stated damage a spell may deal at a time (a tick of a storm that
// lasts; a first bite before the tear). Everything else must deal it whole.
const PART={evocation:0.25,blizzard:0.3,wire:0.3,souls:0.3,sunrise:0.3};
const bad=[],cds=[],counts=[],quiet=[],lost=[];let seen=0;
for(const [s,id] of SPELLS)for(const evo of FORMS(id))for(const lv of evo?[W[id].max]:[1,Math.min(3,W[id].max),W[id].max]){
  const r=g.ev(`(()=>{const p=G.players[0],w={lv:${lv},t:0,ang:0,evo:${evo}};G.box=1;G.state='play';
    G.enemies.length=G.timers.length=0;G.fx=[];G.bullets=[];LOG.length=0;p.bySrc={};
    p.school='${s}';p.school2=null;p.dmgMul=1;p.pas={};p.pv={root:1};p.weapons={'${id}':w};p.faceX=1;p.faceY=0;p.dead=false;
    p.x=p.y=G.cam.x=G.cam.y=0;const X=0,Y=0,far=${/threads|tline/.test(id)}?230:${/sunthread|prism|twindawn|crosslight|sunrise/.test(id)}?95:40;
    for(let i=0;i<9;i++){const e=spawnEnemy('chaser',X+34+i*3,Y+(i%3)*4-4);if(e){e.hp=e.maxhp=1e6;e.sp=0;e.noTouch=true;e.dmg=1e4;}}
    const F=spellFacts('${id}',w),pad=G.simPad={index:0,connected:true,buttons:[],axes:[0,0,0,0]};let cd=null,dir=1;
    // walks to and fro beside the crowd; the stone paths stand
    for(let i=0;i<600;i++){const was=w.t;if(p.x>X+far)dir=-1;else if(p.x<X-6)dir=1;
      pad.axes[0]=${/stones|boulder|wall|swell|guard|mountain/.test(id)}?0:dir;p.invuln=9;p.hp=p.maxhp;p.chg=1;if('${s}'==='stone')p.pv.root=1;if('${s}'==='destro'){if('${id}'==='fwave')p.pv.heat=1,p.pv.hot=1e9;else p.pv.blaze=G.time+1;}G.xp=0;update(1/60); // each path's rule is kept: that is what a card promises
      if(cd===null&&w.t>was&&Math.abs(w.t-0.22)>1e-9)cd=w.t;}
    G.simPad=null;const L=[...new Set(LOG.map(d=>+d.toFixed(2)))];return {dmg:F.dmg,hits:F.hits,cd:F.cd,got:cd,L,own:(p.bySrc['${id}']||0)/Math.max(1e-9,Object.values(p.bySrc).reduce((a,b)=>a+b,0)),who:Object.keys(p.bySrc).join()};})()`);
  const name=id+(evo?evo===2?' B':' A':'')+' lv'+lv,want=r.dmg*(PART[id]||1);seen++;
  if(r.own<0.995)lost.push(name+' '+(100*r.own).toFixed(0)+'% ('+r.who+')');
  if(r.got===null){quiet.push(name);continue;}
  if(Math.abs(r.got-r.cd)>1e-6)cds.push(name+' says '+r.cd.toFixed(2)+' casts '+r.got.toFixed(2));
  if(name==='sunthread B lv6'){if(Math.min(...r.L)<want)bad.push(name+' deals less than it says');continue;} // grows with the length of the line: never less than stated
  if(![...r.L].some(d=>Math.abs(d-want)<=0.011*Math.max(1,want)))bad.push(name+' says '+want.toFixed(1)+' deals '+[...r.L].slice(0,6).join('/'));
}
say(!quiet.length,'every spell casts at the test crowd ('+seen+' forms)'+(quiet.length?': '+quiet.join(', '):''));
say(!cds.length,'the pace on the card is the pace of the cast'+(cds.length?': '+cds.join('; '):''));
say(!bad.length,'the damage on the card is the damage dealt'+(bad.length?': '+bad.join('; '):''));

say(!lost.length,'a spell cast alone is credited with everything it does'+(lost.length?': '+lost.join('; '):''));
// Live Rail shared its name with Infernal Evocation's river and did nothing for a while: a path effect may not reuse a name the old switch answers to
{const SRCTXT=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),clash=JSON.parse(g.ev('JSON.stringify(Object.keys(PATH_FX))')).filter(k=>SRCTXT.includes("case '"+k+"':"));say(!clash.length,'no two effects share a name'+(clash.length?': '+clash.join(', '):''));}

// ---- words: every card a run can deal, in English and Spanish ----
const EN=/\b(the|you|your|foes?|hits|harder|was|more|every|damage|and|when)\b/i,miss=new Set(),same=new Set();let cards=0;
for(const np of [1,2]){
  const h=np===1?g:run(2);
  const all=h.ev(`(()=>{const p=G.players[0],out=[],es=s=>{LANG='es';const r=tr(s);LANG='en';return r;};LANG='en';p.weapons={};p.pas={};
    const put=o=>{const c=cardFor(p,o);out.push([o.kind+' '+(o.id||''),...['name','big','what','small'].filter(k=>c[k]).map(k=>[c[k],es(c[k])]),[c.desc,es(c.desc)],...(c.road&&c.road.names?c.road.names.map(n=>[n,es(n)]):[])]);};
    for(const s of SCHOOL_IDS){p.school=s;p.school2=null;put({kind:'school',id:s});put({kind:'school',id:s,second:1});
      for(const id of SCHOOLS[s].actives.concat(SCHOOLS[s].ult,'blaster',SCHOOLS[s].basic||[])){const m=WEAPONS[id].max;delete p.weapons[id];if(id!=='blaster'&&id!==SCHOOLS[s].basic)put({kind:'new',id});
        for(let lv=1;lv<m;lv++){p.weapons[id]={lv,evo:false,t:0};put({kind:'up',id});}
        if(WEAPONS[id].evoName){p.weapons[id]={lv:m,evo:false,t:0};put({kind:'evo',id});if(WEAPONS[id].alt)put({kind:'evob',id});}}
      for(const id in PASSIVES)if(PASSIVES[id].school===s)for(let r=0;r<PASSIVES[id].ranks;r++){p.pas[id]=r;put({kind:'pas',id});}}
    for(const kind of ['gdmg','gspd','gmhp','gheal'])put({kind});return out;})()`);
  for(const [what,...L] of [...all].map(a=>[...a])){cards++;if(L.length<2)miss.add(what);for(const [en,es] of L){if(/undefined|NaN|Infinity/.test(en+es))miss.add(what+': '+en);if(en.length>12&&en===es&&EN.test(en)||EN.test(es)&&/\b(you|foes?|harder|hits)\b/i.test(es))same.add(en+' -> '+es);}}
}
say(!miss.size,'every card has its words ('+cards+' cards)'+(miss.size?': '+[...miss].slice(0,6).join('; '):''));
say(!same.size,'every card speaks Spanish'+(same.size?': '+[...same].slice(0,6).join('; '):''));
{
  const L=[...g.ev(`Object.keys(SAY).map(id=>[id,SAY[id].en,SAY[id].es])`)].filter(a=>a[1].length>72||a[2].length>84).map(a=>a[0]+' '+a[1].length+'/'+a[2].length);
  say(!L.length,'every spell is said in one short line'+(L.length?': '+L.join('; '):''));
}
// ---- the first choice: three, with the other six one step away ----
{
  const h=run();h.ev('startLevelup')(true);const pk=h.G.levelupPicks[0];
  say([...pk.offers].slice(0,3).map(o=>o.id).join()==='destro,stone,storm'&&pk.offers.length===IDS.length&&pk.sel===0,'the path screen opens on Destruction, Stone and Storms, and holds all '+IDS.length);
}
// ---- pictures: they run, and they touch nothing outside their box ----
{
  const h=run(2);for(let i=0;i<600;i++)h.step(1/60);
  const r=h.ev(`(()=>{const snap=()=>JSON.stringify([G.state,G.time,G.level,G.xp,G.wave,G.kills,G.cam,G.enemies.length,G.enemies.slice(0,20).map(e=>[e.x,e.y,e.hp,e.type]),G.players.map(p=>[p.x,p.y,p.hp,p.school,Object.keys(p.weapons),p.kills]),G.bullets.length,G.fx.length,G.particles.length,G.tileOverride.size]);
    const a=snap(),ks=Object.keys(G).length,keep=[ctx,view,lctx,lightC,sfx,update,render],dead=[];let n=0;
    for(const s of SCHOOL_IDS)for(const id of SCHOOLS[s].actives.concat(SCHOOLS[s].ult))for(const evo of WEAPONS[id].evoName?[false,true,2]:[false]){
      boxNew=2;const B=boxFor({id,lv:evo?6:2,evo,school:s});n++;if(B.dead){dead.push(id);continue;}
      try{for(let i=0;i<150;i++)stepBox(B);drawBox(B);}catch(e){dead.push(id+' '+e.message);}
      if(!B.g.players[0]||B.g.players[0].dead||B.g.enemies.length>40)dead.push(id+' box went wrong');
    }
    return {n,dead,same:a===snap(),keys:ks===Object.keys(G).length,fns:keep.every((f,i)=>f===[ctx,view,lctx,lightC,sfx,update,render][i])};})()`);
  say(!r.dead.length,'every picture plays ('+r.n+')'+(r.dead.length?': '+[...r.dead].join('; '):''));
  say(r.same&&r.keys&&r.fns,'the run is untouched by the pictures'+(r.same&&r.keys&&r.fns?'':' '+JSON.stringify(r)));
}
// ---- a level-up is quiet: at most one picture moves, none on an upright phone or when several choose ----
{
  const L=[[1,1280,720,1],[1,390,844,0],[4,1280,720,0]].map(([np,w,h,want])=>{const q=run(np);
    const n=q.ev(`(()=>{G.players.forEach(p=>{p.school='stone';p.weapons.boulder={lv:3,t:1,ang:0};});G.state='levelup';
      G.levelupPicks=G.players.map(p=>({p,offers:[{kind:'up',id:'boulder'},{kind:'new',id:'wall'},{kind:'new',id:'swell'}],sel:1,done:false,openT:9}));
      for(let i=0;i<12;i++)renderLevelup(${w},${h});return [...BOXES.values()].filter(b=>b.play===boxAt).length;})()`);return [n,want];});
  say(L.every(([n,w])=>n===w),'level-up cards keep still but for the chosen one of a lone player ('+L.map(a=>a[0]).join('/')+')');
}
console.log(fail?'\nCARDS: FAILURES':'\nCARDS: ALL PASS');process.exit(fail);
