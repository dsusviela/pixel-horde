// What the FEET are worth: damage per second of a path's kit while the player
// moves in a set way. bench-schools.mjs nails the crowd to the player, so any
// spell that is steered by walking (returning spears, snapping threads, planted
// ground) reads as broken or as free there. Here the crowd stands on the MAP.
//
//   node tools/bench-steps.mjs [path ...] [--hp 0.4] [--lv 5] [--cards]
//
//   stand   beside the crowd, 26px from its edge
//   dive    in through the middle and 150px out again, over and over
//   circle  round it at 95px: a boss that never lets you stop
//   flee    a new spot 170px away every 5s: a boss that throws you out
// Columns are crowd (12 immortal bodies in a 34px clump) / one boss-sized body.
// --hp holds the player's health at that fraction: some paths hit harder empty.
import {boot} from './headless.mjs';
const argv=process.argv.slice(2),opt=(k,d)=>{const i=argv.indexOf('--'+k);if(i<0)return d;const v=argv[i+1];argv.splice(i,2);return +v;};
const HPF=opt('hp',1),LV=opt('lv',5),ci=argv.indexOf('--cards'),CARDS=ci>=0;if(CARDS)argv.splice(ci,1);
const DT=1/60,SEC=36;
const MOVES={
  stand:()=>[60,0],
  dive:t=>{const u=t%5;return u<1.8?[-10,0]:[165,30];},
  circle:t=>[Math.cos(t*0.85)*95,Math.sin(t*0.85)*95],
  flee:t=>{const a=Math.floor(t/5)*2.4;return [Math.cos(a)*105,Math.sin(a)*105];}
};
export function steps(kit,move,single){
  const g=boot(7);g.addPad();const G=g.G,ev=g.ev;G.state='title';ev('joinPlayer')(0,0);ev('startRun')('classic');
  const p=G.players[0];p.school=kit.school;p.weapons={};p.pas={...kit.pas};
  for(const id in kit.w)p.weapons[id]={lv:Math.abs(kit.w[id]),t:0,ang:0,evo:kit.w[id]<0?(kit.alt?2:true):undefined};
  G.level=8; // aim range of mid-run
  const ds=[];const N=single?1:12;
  for(let i=0;i<N;i++){const a=i*2.4,r=single?0:34*Math.sqrt(i/N),e=ev('spawnEnemy')('chaser',Math.cos(a)*r,Math.sin(a)*r);
    e.hp=e.maxhp=1e9;e.sp=0;e.dmg=0;if(single){e.r=16;e.boss=true;e.ai={t:1e9,sumT:1e9};G.boss=e;}e._at=[e.x,e.y];ds.push(e);}
  p.x=60;p.y=0;let dealt=0;const last=ds.map(()=>1e9);
  for(let f=0;f<SEC/DT;f++){
    G.xp=0;G.spawnT=9;G.waveT=99;G.freeLevels=0;p.invuln=1;p.hp=p.maxhp*HPF;p.dtReady=1e9;
    G.enemies=G.enemies.filter(e=>ds.indexOf(e)>=0);G.ebullets.length=0;
    for(const e of ds){e.x=e._at[0];e.y=e._at[1];e._kT=0;}
    const q=MOVES[move](f*DT),dx=q[0]-p.x,dy=q[1]-p.y,l=Math.hypot(dx,dy),ax=g.pads[0].axes;
    ax[0]=l>4?dx/l:0;ax[1]=l>4?dy/l:0;
    g.step(DT);
    if(G.state!=='play'){G.state='play';}
    ds.forEach((e,i)=>{dealt+=last[i]-e.hp;last[i]=e.hp;});
  }
  return dealt/SEC;
}
const T=boot(1),S=T.ev('SCHOOLS'),P=T.ev('PASSIVES');
const paths=argv.length?argv:[...T.ev('SCHOOL_IDS')],pad=(v,n)=>String(v).padStart(n);
console.log('crowd/boss'.padEnd(24)+Object.keys(MOVES).map(m=>pad(m,14)).join(''));
for(const id of paths){
  const s=S[id],rows=[];
  // the starters and half of every passive: a plain mid-run kit of ~20 picks
  if(CARDS)for(const w of [...s.actives,s.ult]){const m=T.ev('WEAPONS')[w].max;rows.push([w,{school:id,w:{[w]:m}}]);if(m>4)rows.push([w+' A',{school:id,w:{[w]:-m}}],[w+' B',{school:id,alt:1,w:{[w]:-m}}]);}
  else rows.push([id,{school:id,w:Object.fromEntries(s.first.map(w=>[w,LV])),pas:Object.fromEntries(s.passives.map(q=>[q,Math.ceil(P[q].ranks/2)]))}]);
  for(const [n,k] of rows)console.log(n.padEnd(24)+Object.keys(MOVES).map(m=>pad(steps(k,m,0).toFixed(0)+'/'+steps(k,m,1).toFixed(0),14)).join(''));
}
