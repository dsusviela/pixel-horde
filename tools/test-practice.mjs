// The practice yard: every path, pair and spell level can be picked and watched,
// nobody is hurt, no wave or card ever comes, and pad, keys and taps all reach it.
import {boot} from './headless.mjs';
import {walker,OWN} from './rule-walks.mjs';
let fail=0;
const say=(ok,msg)=>{console.log((ok?'PASS ':'FAIL ')+msg);if(!ok)fail=1;};
const g=boot(9),ev=g.ev,G=g.G;g.addPad();
const J=s=>JSON.parse(ev('JSON.stringify('+s+')'));
// one clean press of button b on the pad
const press=b=>{const q=g.pads[0].buttons[b];q.pressed=true;g.step(1/60);q.pressed=false;g.step(1/60);};
const run=(n,ax=0)=>{g.pads[0].axes[0]=ax;for(let i=0;i<n;i++){g.step(1/60);if(i%40===0)g.render();}g.pads[0].axes[0]=0;};

G.state='title';g.step(1/60);press(13);
say(!!G.prac&&G.state==='play','DOWN on the title opens the yard');
run(240);
const d0=J('prDps()');
say(Object.keys(d0).length>=3&&Object.values(d0).every(v=>v>0),'each of the three first spells has its own damage a second: '+JSON.stringify(d0).slice(0,120));
const x0=G.players[0].x;run(40,1);say(G.players[0].x-x0>20,'the stick walks the hero');
press(5);say(G.prac.solo&&Object.keys(G.players[0].weapons).length===1,'the shoulder button leaves one spell alone');
const n=J('prOwned().length');for(let i=0;i<n;i++)press(5);say(G.prac.solo===null&&Object.keys(G.players[0].weapons).length===n,'and comes round to all of them');

press(0);const t0=G.time;run(30);say(G.prac.open&&G.time===t0,'the sheet opens on (A) and the game stands still behind it');
// the sheet by d-pad: down to the first spell of the path, up a level
press(13);press(13);press(13);const id=J('prRows()[G.prac.row]').id,lv=J('PR.lv["'+id+'"]||0');press(15);say(J('PR.lv["'+id+'"]')===lv+1,'right raises the lit spell: '+id+' '+lv+' to '+(lv+1));
press(1);say(!G.prac.open&&G.players[0].weapons[id].lv===lv+1,'(B) goes back to the yard with it');

// a finger: every button and plate of both pages does something and leaves the sheet whole
let taps=0,bad='';
for(const open of [true,false]){
  ev('prOpen('+open+')');g.render();const N=G.prac.hit.length;
  for(let i=0;i<N;i++){
    ev('if(!G.prac)prStart();if(G.prac.open!=='+open+')prOpen('+open+');PR.s1="stone";PR.s2="storm";');g.render();const h=G.prac.hit[Math.min(i,G.prac.hit.length-1)];
    try{if(!ev('prTapAt')(h[0]+h[2]/2,h[1]+h[3]/2))bad+=' '+i;taps++;if(G.prac){g.step(1/60);g.render();}}catch(e){bad+=' '+i+':'+e.message;}
  }
}
say(!bad&&taps>50,taps+' places to tap all answer'+bad);
ev('if(!G.prac)prStart()');

// every path, every spell, every level and evolution, then every pair, on every crowd
const IDS=[...ev('SCHOOL_IDS')];let forms=0,hurt=0,dead='',other='';
const look=(lab,frames)=>{try{run(frames,Math.sin(forms)*0.9);}catch(e){other+=' '+lab+': '+e.message;}
  if(G.state!=='play'||!G.prac||G.boss||G.wave!==1)other+=' '+lab+' left the yard ('+G.state+')';if(G.players.some(p=>p.dead||p.hp<p.maxhp*0.5))hurt++;forms++;};
ev('PR.friend=true;PR.pas=2;PR.crowd=0');
for(const s of IDS)for(const q of J('SCHOOLS["'+s+'"].actives.concat(SCHOOLS["'+s+'"].ult)')){
  const top=ev('prTop')(q);
  for(const l of [1,3,top-1,top]){ev(`PR.lv={};prPath(1,'${s}');PR.s2=null;PR.lv={'${q}':${l}};prBuild()`);look(q+' '+l,40);}
}
for(let i=0;i<IDS.length;i++)for(let j=0;j<IDS.length;j++)if(i!==j){
  ev(`PR.crowd=${(i+j)%4};PR.lv={};prPath(1,'${IDS[i]}');prPath(2,'${IDS[j]}');prOpen(true);prOpen(false)`);look(IDS[i]+'+'+IDS[j],30);
  if(ev('G.enemies.length')<1)dead+=' '+IDS[i]+'+'+IDS[j];
}
say(!other,forms+' builds run and draw with no error, no wave, no boss'+other.slice(0,300));
say(!hurt,'nobody is ever hurt');say(!dead,'the crowd never runs out'+dead);
ev("PR.crowd=3;PR.lv={};PR.s2=null;prPath(1,'destro');prOpen(true);prOpen(false)");run(60);say(G.enemies.length===1&&G.enemies[0].r===20,'ONE GIANT is one');

// the yard teaches the rules: the path's own walk pays there as it does in a wave
{
  const out=[];let ok=true;
  for(const id in OWN){
    const pay={};
    for(const kind of ['stand','run','herd']){
      ev(`PR.crowd=0;PR.pas=0;PR.friend=false;PR.lv={};PR.s2=null;prPath(1,'${id}');prOpen(true);prOpen(false)`);ev('prCrowd()');
      const s={t:0};let r=5;const rnd=()=>{r=(r*1103515245+12345)&0x7fffffff;return r/0x7fffffff;};
      for(let i=0;i<60*90;i++){const [x,y]=walker(kind,g,G.players[0],s,rnd);g.pads[0].axes[0]=x;g.pads[0].axes[1]=y;g.step(1/60);}
      g.pads[0].axes[0]=g.pads[0].axes[1]=0;pay[kind]=Object.values(G.players[0].bySrc).reduce((a,b)=>a+b,0)/90;
    }
    const own=pay[OWN[id]],best=Math.max(...Object.keys(pay).filter(k=>k!==OWN[id]).map(k=>pay[k]));if(!(own>best*1.3))ok=false;
    out.push(id+' '+Object.entries(pay).map(([k,v])=>k+' '+v.toFixed(0)).join(' '));
  }
  say(ok,'in the yard too each path is paid for its own walk ('+out.join(' | ')+')');
}

// Spanish: whatever either page writes has a translation
const miss=ev(`(()=>{const o=text,t=tr,m=new Set(),done=new Set();LANG='es';tr=s=>{const v=t(s);if(v!==s)done.add(v);return v;};text=function(g,s){s=String(s);if(/[A-Za-z]{3}/.test(s)&&tr(s)===s&&ES[s]===undefined&&!done.has(s)&&!Object.values(ES).includes(s))m.add(s);return o.apply(this,arguments);};
  try{for(const f of [0,1,2,3]){PR.crowd=f;PR.pas=f%3;PR.friend=!!(f&1);prOpen(true);render();prOpen(false);render();prSolo(1);render();}}finally{text=o;tr=t;LANG='en';}return [...m].join(' | ');})()`);
say(!miss,'both pages speak Spanish'+(miss?': '+miss:''));

ev('prOpen(true)');ev('prRows()').find(r=>r.btn==='LEAVE').act();g.step(1/60);
say(G.state==='title'&&!G.prac&&!G.box,'LEAVE goes back to the title');
ev('joinPlayer')(0,0);ev('startRun')('classic');g.step(1/60);
say(!G.prac&&!G.box&&G.mode==='classic'&&G.players[0].maxhp===100,'and a run started after it is an ordinary run');
console.log(fail?'\nPRACTICE: FAILURES':'\nPRACTICE: ALL PASS');process.exit(fail);
