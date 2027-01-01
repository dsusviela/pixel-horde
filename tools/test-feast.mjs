// The feast (THE WAVES): every evolution is followed by one swell of weak walkers, once,
// only in a fight without a boss, only for a hero with the health for it, and the wave still ends.
//   node tools/test-feast.mjs
import {boot} from './headless.mjs';
let bad=0;const say=(ok,t)=>{if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+t);};
const start=(seed,n,wave)=>{
  const g=boot(seed);for(let i=0;i<n;i++)g.addPad();g.G.state='title';for(let i=0;i<n;i++)g.ev('joinPlayer')(i,0);g.ev('startRun')('classic');
  const G=g.G;G.players.forEach(p=>{p.school='storm';p.weapons={flashst:{lv:6,t:0,ang:0}};});G.level=24;G.wave=wave-1;g.ev('nextWave')();
  const st={g,G,seen:new Set(),run(sec,hp=1,kill){for(let i=0;i<sec*60;i++){G.xp=0;G.cardT=G.time;if(G.state==='levelup')G.state='play';for(const p of G.players){p.dead=false;p.hp=p.maxhp*hp;p.invuln=1;}
    g.ev('update')(1/60);for(const e of G.enemies){if(e.feast)st.seen.add(e);if(kill&&!e.boss&&!e.dead)g.ev('damageEnemy')(e,1e9,G.players[0]);}}return st;},
    evolve(){g.ev('applyOffer')(G.players[0],{kind:'evo',id:'flashst'});}};
  return st;
};
for(const n of [1,4]){
  const t=start(3,n,8);t.run(8);const q=t.G.waveQuota;t.evolve();t.run(20);
  const k=t.seen.size,add=t.G.waveQuota-q;
  say(k>=20*n**0.7&&k===add&&!t.G.feast.length,`${n}p: ${k} walkers come for an evolution, on top of the wave's ${q}`);
  const hp=[...t.seen].every(e=>e.maxhp<=150);say(hp,`${n}p: they are weak`);
  t.run(15);say(t.seen.size===k,`${n}p: once for one evolution`);
  let s=0;while(t.G.wave===8&&t.G.waveState==='fight'&&s++<120)t.run(1,1,true);say(t.G.waveState!=='fight',`${n}p: and the wave still ends (${s} s)`);
}
{const t=start(4,1,8);t.run(8);t.evolve();t.run(15,0.3);const no=t.seen.size;t.run(15,1);say(no===0&&t.seen.size>0,'a hero under 40% health is left alone until it has recovered');}
{const t=start(5,1,8);t.run(8);t.evolve();t.evolve();let most=0;for(let i=0;i<70;i++){const b=t.seen.size;t.run(0.5);if(t.G.feastF)most=Math.max(most,t.G.feastF.n);}say(t.seen.size===2*most&&most>=20,'two evolutions, two feasts, one after the other ('+most+' each)');}
{const t=start(6,1,8);t.run(8);t.evolve();t.G.wave=9;t.g.ev('nextWave')();t.run(25);const b=t.seen.size;
  say(t.G.wave===10&&t.G.waveState==='boss'&&b===0&&t.G.feast.length===1,'nothing comes in a boss fight');
  t.G.boss=null;t.G.arena=null;t.G.enemies.length=0;t.g.ev('nextWave')();t.run(25);say(t.G.wave===11&&t.seen.size>0,'it waits for the next wave instead ('+t.seen.size+')');}
{const t=start(7,1,8);t.run(8);t.evolve();t.G.wave=8;t.g.ev('startRun')('classic');say(t.G.feast.length===0&&!t.G.feastF,'a new run starts without a feast owed');}
console.log(bad?'FEAST: FAIL':'FEAST: ok');process.exit(bad?1:0);
