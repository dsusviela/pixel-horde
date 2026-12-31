// Duets in the real game: whole waves and real bosses, bots that dance, huddle or
// ignore each other (immortal: this measures output, not survival).
//   node tools/bench-duets-real.mjs bosses [--ids stone,voltharn,...] [--np 3] [--sec 40]
//   node tools/bench-duets-real.mjs rank   [--teams a+b+c,..] [--clones destro,dawn,..]   mixed teams against three of a kind
//   node tools/bench-duets-real.mjs pairs  every duet alone on real bosses, in its own couple's hands
//   node tools/bench-duets-real.mjs waves  [--waves 6,9,12] [--np 3]
//   node tools/bench-duets-real.mjs price  a rush boss killed with and without duets: is the NEXT one dearer?
//   --file <html>   run another build (the one before duets)
import {boot} from './headless.mjs';
import {DT,draftBuild,party,makeDance,setTurn,spot,steer,mean} from './duet-bots.mjs';
const argv=process.argv.slice(2),MODE=argv[0]||'bosses',opt=(n,d)=>{const i=argv.indexOf('--'+n);return i<0?d:argv[i+1];};
const NP=+opt('np',3),SEC=+opt('sec',40),FILE=opt('file',undefined),SEEDS=[100,207].slice(0,+opt('seeds',2));
const pad=(v,n)=>String(v).padStart(n),pct=(a,b)=>((a/b-1)*100>=0?'+':'')+((a/b-1)*100).toFixed(0)+'%';
const MIXED=['destro','necro','frost','illusion'].slice(0,NP);
// each habit: how they walk, whether duets do anything, which paths they are
const RUNS=[['ignore',true,MIXED],['huddle',true,MIXED],['dance',false,MIXED],['dance',true,MIXED]].concat(opt('clones','')?opt('clones','').split(',').map(id=>['ignore',true,Array(NP).fill(id)]):[]);
function team(seed,mode,picks,ids,duets,only){
  const g=boot(seed,FILE),G=party(g,ids.map((id,i)=>draftBuild(id,picks,seed+i*13)),mode,picks+1);
  const cfg=g.ev('typeof DUET_CFG==="undefined"?null:DUET_CFG');if(cfg){cfg.on=true;cfg.mute=!duets;cfg.only=only||null;}
  return [g,G];
}
// one frame of play round a point; level-ups are taken, nobody dies
function play(g,G,dance,habit,t,ax,ay,mortal){
  if(G.state==='levelup'){for(const k of G.levelupPicks)if(!k.done)g.ev('takeOffer')(k,true);if(G.levelupPicks.every(k=>k.done))g.ev('finishLevelup')();return false;}
  setTurn(t);const meet=habit==='dance'?dance(G.players,G):[];
  G.players.forEach((p,i)=>{p.hp=p.maxhp;if(!mortal)p.invuln=1;const s=meet[i]||spot(habit,i,G.players.length);steer(g.pads[i],p,ax+s[0],ay+s[1]);});
  g.step(DT);return true;
}
// hp a second taken off a real boss that will not die, party circling it
function boss(id,seed,kit,habit,duets,only){
  const n=kit.length,[g,G]=team(seed,'rush',14,kit,duets,only),slot=g.ev('bossRoster')().findIndex(d=>d.id===id);
  G.wave=slot+1;G.enemies.length=0;g.ev('setBiome')(g.ev('bossRoster')()[slot].biome||'volcano');g.ev('openArena')();g.ev('spawnClassicBoss')(slot);G.waveState='boss';G.waveT=0;
  const B=G.boss;B.hp=B.maxhp=4e7;let last=B.hp,dealt=0,t=0;const dance=makeDance(n);
  for(let f=0;f<SEC/DT;f++){t+=DT;G.xp=0;G.freeLevels=0;G.state='play';const b=G.boss||B;play(g,G,dance,habit,t,b.x,b.y+30);if(G.boss){dealt+=Math.max(0,last-G.boss.hp);last=G.boss.hp;}}
  return dealt/SEC;
}
if(MODE==='rank'){
  const ids=opt('ids','stone,voltharn,slagmaw,geminox,pyraxis,worldeater').split(','),teams=opt('teams',NP===4?'destro+necro+frost+illusion,storm+stone+blood+dawn':'destro+necro+frost,storm+stone+blood,illusion+grove+dawn,destro+storm+dawn').split(','),
    clones=opt('clones','destro,illusion,dawn,grove').split(',').filter(Boolean),R=[];
  const row=(name,f)=>{const v=ids.map(f);R.push([name,v]);console.log(name.padEnd(38),v.map(x=>pad(x.toFixed(0),10)).join(''),pad(mean(v).toFixed(0),9));return mean(v);};
  console.log((NP+' players, 14 picks, hp a second').padEnd(38),ids.map(s=>pad(s,10)).join(''),'     mean');
  for(const id of clones)row(NP+' x '+id,b=>mean(SEEDS.map(s=>boss(b,s,Array(NP).fill(id),'ignore',true))));
  for(const t of teams){const k=t.split('+'),a=row(t+', apart',b=>mean(SEEDS.map(s=>boss(b,s,k,'ignore',true)))),h=row('   huddle',b=>mean(SEEDS.map(s=>boss(b,s,k,'huddle',true)))),d=row('   dancing',b=>mean(SEEDS.map(s=>boss(b,s,k,'dance',true))));console.log('   dancing against apart '+pct(d,a)+', against a huddle '+pct(d,h));}
}
if(MODE==='pairs'){
  const ids=opt('ids','stone,pyraxis').split(','),R=[],L=boot(1).ev('DUET_LIST'),med=a=>[...a].sort((x,y)=>x-y)[a.length>>1];
  for(const d of L.filter(d=>!opt('only','')||opt('only','').split(',').some(w=>w===d.does||d.key.indexOf(w)>=0))){const a=mean(ids.map(b=>boss(b,100,d.of,'dance',false,d.key))),v=mean(ids.map(b=>boss(b,100,d.of,'dance',true,d.key)));R.push([d,a,v]);}
  const m=med(R.map(r=>r[2]-r[1]));for(const [d,a,v] of R)console.log(d.key.padEnd(17),d.does.padEnd(7),pad(a.toFixed(0),6),pad(v.toFixed(0),6),pad(pct(v,a),6),'  x median',((v-a)/m).toFixed(2));
}
if(MODE==='bosses'){
  const ids=opt('ids','stone,voltharn,slagmaw,geminox,pyraxis,worldeater').split(',');
  console.log(NP+' players, 14 picks: boss hp a second   ignore  huddle  dance(muted)  dance   gain'+(RUNS.length>4?'   clones '+opt('clones',''):''));
  const all=[[],[]];
  for(const id of ids){
    const v=RUNS.map(([habit,duets,kit])=>mean(SEEDS.map(seed=>boss(id,seed,kit,habit,duets))));
    const best=Math.max(v[0],v[2]);all[0].push(v[3]/best);all[1].push(v[3]/v[1]);
    console.log(id.padEnd(30),v.map((x,i)=>pad(x.toFixed(0),i===3?9:8)+(i===3?pad(pct(v[3],best),8):'')).join(''));
  }
  const gm=a=>Math.exp(mean(a.map(Math.log)));
  console.log('dancing: '+pct(gm(all[0]),1)+' over the better of ignoring / same steps without duets, '+pct(gm(all[1]),1)+' over a huddle');
}
if(MODE==='waves'){
  console.log(NP+' players, real waves: foes standing, on average, from the first second to the last (a wave lasts as long as it keeps\nspawning, so clearing time hardly moves); then health lost per player and second\n                                   ignore  huddle  dance(muted)  dance   fewer'+(RUNS.length>4?'   clones '+opt('clones',''):''));
  for(const w of opt('waves','6,9,13').split(',').map(Number)){
    const hurt=RUNS.map(()=>[]),v=RUNS.map(([habit,duets,kit],r)=>mean(SEEDS.map(seed=>{
      const [g,G]=team(seed,'classic',Math.round(w*1.1)+2,kit,duets);G.wave=w-1;G.bossKills=w>5?1:0;G.enemies.length=0;g.ev('nextWave')();
      const dance=makeDance(NP);let t=0,ax=G.players[0].x,ay=G.players[0].y,sum=0,lost=0;
      while(t<150&&G.waveState!=='clear'){if(!play(g,G,dance,habit,t,ax,ay,true))continue;t+=DT;for(const e of G.enemies)if(!e.dead)sum+=DT;for(const p of G.players)lost+=p.maxhp-p.hp;G.xp=0;G.freeLevels=0;
        let sx=0,sy=0,n=0;for(const e of G.enemies)if(!e.dead&&Math.hypot(e.x-ax,e.y-ay)<420){sx+=e.x;sy+=e.y;n++;}
        if(n){const dx=sx/n-ax,dy=sy/n-ay,d=Math.hypot(dx,dy)||1,s=Math.min(d,45*DT);ax+=dx/d*s;ay+=dy/d*s;}} // the party drifts toward the thick of it
      hurt[r].push(lost/t/NP);return sum/t;})));
    console.log(('wave '+w).padEnd(36),v.map((x,i)=>pad(x.toFixed(1),i===3?10:8)+(i===3?pad(pct(v[3],Math.min(v[0],v[2])),8):'')).join('')+'\n'+'   hurt'.padEnd(36)+hurt.map((x,i)=>pad(mean(x).toFixed(1),i===3?10:8)).join(''));
  }
}
if(MODE==='price'){
  for(const duets of [false,true]){
    const [g,G]=team(100,'rush',10,MIXED,duets),dance=makeDance(NP);let t=0;const rows=[];let cur=null;
    while(rows.length<3&&t<700){const b=G.boss;if(b&&!b.dead&&(!cur||cur.b!==b)){if(cur&&!cur.done){cur.done=1;}cur={b,hp:b.maxhp,t0:t,name:b.name,w:G.wave};}
      if(!play(g,G,dance,'dance',t,b&&!b.dead?b.x:G.players[0].x,b&&!b.dead?b.y+30:G.players[0].y))continue;t+=DT;
      if(cur&&!cur.done&&(cur.b.dead||G.boss!==cur.b)){cur.done=1;rows.push(cur.name+' hp '+Math.round(cur.hp)+' in '+(t-cur.t0).toFixed(0)+' s');}}
    console.log((duets?'duets on ':'duets off'),rows.join(' | '));
  }
}
