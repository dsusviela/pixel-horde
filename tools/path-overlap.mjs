// How alike do two runs of the same first path end up?
//
//   node tools/path-overlap.mjs [--runs 60] [--file index.html] [--second same|other|any]
//
// A classic solo win deals ~12 picks before Slagmaw and ~24 after it, plus the
// free drafts and two boss pods (balance-model `progress`). This replays that
// timeline through the real startLevelup/takeOffer/applyBuff, without the
// fighting, for two drafters:
//   random  takes any card
//   greedy  evolution, then a level of what it owns, then passive, then new
//
// A build is the set of cards bought: every level of every spell, every
// passive rank, every evolution (its two forms are different cards).
//   overlap = 2 x shared cards / (cards in A + cards in B), golden boons left out
// 100% = the same build, and the goal is under 50% on average.
import {boot} from './headless.mjs';
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:process.argv[i+1];};
const RUNS=+arg('runs',60),FILE=arg('file','index.html'),SECOND=arg('second','any');
const BEFORE=12,AFTER=24;
const g=boot(1,FILE);g.addPad();
const G=g.G,ids=[...g.ev('SCHOOL_IDS')],rnd=g.ev('Math').random;
const score={evo:100,evob:100,up:80,pas:70,new:60};
const pickers={
  random:(p,offers)=>(rnd()*offers.length)|0,
  greedy:(p,offers)=>{let b=0,bs=-1;offers.forEach((o,i)=>{const s=(o.kind==='up'&&o.id==='blaster'?40:score[o.kind]||10)+rnd();if(s>bs){bs=s;b=i;}});return b;}
};
let golds=0,late=0;
function run(first,second,pick){
  G.state='title';G.players=[];g.ev('joinPlayer')(0,0);g.ev('startRun')('classic');
  const p=G.players[0];
  const draft=(n,isLate)=>{while(n-->0){
    G.freeLevels=0;G.state='play';g.ev('startLevelup')(true);
    const pk=G.levelupPicks[0];let guard=0;
    while(!pk.done&&guard++<4){
      if(pk.offers[0].kind==='school'){
        let want=p.school?second:first;const i=pk.offers.findIndex(o=>o.id===want);
        pk.sel=i<0?(rnd()*pk.offers.length)|0:i;
      }else pk.sel=pick(p,pk.offers);
      if(isLate&&n<6){late++;if(pk.offers.filter(o=>o.kind[0]==='g').length>1)golds++;}
      g.ev('takeOffer')(pk,false);
    }
    g.ev('finishLevelup')();
  }};
  draft(BEFORE);
  G.bossKills=1;const two='path2' in G;if(two)G.path2=true;
  draft(1+(two?1:0));g.ev('applyBuff')(p,'pod');
  draft(12);g.ev('applyBuff')(p,'pod');
  draft(AFTER-13,true);
  const cards=new Set();
  for(const id in p.weapons){const w=p.weapons[id];for(let l=1;l<=w.lv;l++)cards.add(id+l);if(w.evo)cards.add(id+(w.evo===2?'*b':'*'));}
  for(const id in p.pas)for(let l=1;l<=p.pas[id];l++)cards.add(id+l);
  return {cards,school2:p.school2};
}
const overlap=(a,b)=>{let n=0;for(const c of a)if(b.has(c))n++;return 2*n/(a.size+b.size);};
console.log(FILE+'  paths: '+ids.join(' ')+'  second: '+SECOND);
for(const [name,pick] of Object.entries(pickers)){
  const all=[];golds=late=0;
  for(const first of ids){
    const res=[],others=ids.filter(x=>x!==first);
    for(let i=0;i<RUNS;i++){
      const s=others[(rnd()*others.length)|0],t=SECOND==='same'?s:SECOND==='other'?others[(others.indexOf(s)+1+((rnd()*(others.length-1))|0))%others.length]:others[(rnd()*others.length)|0];
      res.push(overlap(run(first,s,pick).cards,run(first,t,pick).cards));
    }
    const m=res.reduce((a,b)=>a+b,0)/res.length;all.push(m);
    console.log(name.padEnd(8),first.padEnd(10),(m*100).toFixed(0)+'%','  worst '+(Math.max(...res)*100).toFixed(0)+'%');
  }
  console.log(name.padEnd(8),'MEAN'.padEnd(10),(all.reduce((a,b)=>a+b,0)/all.length*100).toFixed(0)+'%',
    '  last 6 drafts with fewer than two real cards: '+(100*golds/Math.max(1,late)).toFixed(0)+'%');
}
