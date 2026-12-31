// Hero art module (2026-09-12, six more paths 2026-12-31): the mage rig in
// tools/art/hero-gen.mjs as the player sheets, one set per path (base / destro /
// illusion / necro / frost / storm / stone / blood / grove / dawn), each with a
// 4-frame walk (frames[dir][k]) and a 4-frame idle (idle[dir][k]) in 8 robe colours.
// The hero draw picks the path's sheet for the player's colour, walks it when
// the player moves (facing = movement direction) and idles it when standing.
// HERO_GLOW is the light under the feet, one [colour, alpha] per path.
// Rows are packed (each path stores its unique rows once, frames point at them,
// right = left mirrored): ten paths take less room than four did unpacked. A path's
// sprites are made the first time a player wears them, so boot does not pay for all.
//   lint:    node tools/art/lint.mjs playerSprites --file index.html
//   sheet:   node tools/sheet.mjs sprites --family hero --file index.html
//   land:    node tools/art/land.mjs tools/art/hero.mjs --file index.html && cd tools && npm run gates
// Landing again after a redraw is fine (land.mjs skips edits already in the file).
// Roll back by landing tools/art/ninja.mjs again (its playerSprites line replaces this one).
import {heroSheet,HERO_PAL,PHIGH,SCHOOLS} from './hero-gen.mjs';

const DIRS=['down','up','left'],PATHS=SCHOOLS.filter(s=>s!=='base');
// one path as two strings: its unique rows (right-trimmed, space separated) and two
// base-36 digits per row of each frame, order walk then idle, down/up/left, frame 0-3
function pack(school){
  const S=heroSheet(school),L=[],ix=new Map();let d='';
  for(const m of ['walk','idle'])for(const dir of DIRS)for(const fr of S[m][dir])for(const r of fr){
    const t=r.replace(/\.+$/,'')||'.';if(!ix.has(t)){ix.set(t,L.length);L.push(t);}
    d+=ix.get(t).toString(36).padStart(2,'0');}
  return school+":heroRows('"+L.join(' ')+"','"+d+"')";
}
// light under the feet; the first three are the values the game always had
const GLOW={destro:['#ff9040',0.12],illusion:['#c9a4ff',0.12],necro:['#9fe84a',0.10],
  frost:['#a8f0ff',0.12],storm:['#4f7bff',0.14],stone:['#c49a6c',0.12],blood:['#d6246e',0.12],grove:['#2fd39a',0.10],dawn:['#fff0b0',0.10]};
const NAME=s=>'playerSprites'+s[0].toUpperCase()+s.slice(1);

const mod={
  HERO_PAL:{after:'PSHADES',literal:'const HERO_PAL='+JSON.stringify(HERO_PAL)+'; // shared mage letters (tools/art/hero-gen.mjs); P/S/H come from PCOLORS/PSHADES/PHIGH'},
  PHIGH:{after:'HERO_PAL',literal:'const PHIGH='+JSON.stringify(PHIGH)+'; // per-player robe highlight'},
  heroRows:{after:'PHIGH',literal:"const heroRows=(L,d)=>{const R=L.split(' ').map(r=>r.padEnd(24,'.')),F=[];for(let i=0;i<d.length;i+=48)F.push(Array.from({length:24},(_,k)=>R[parseInt(d.substr(i+k*2,2),36)]));const set=o=>{const D=[0,4,8].map(k=>F.slice(o+k,o+k+4));D.push(D[2].map(f=>f.map(r=>[...r].reverse().join(''))));return D;};return {walk:set(0),idle:set(12)};}; // unpacks tools/art/hero.mjs rows; right = left mirrored"},
  HERO_ROWS:{after:'heroRows',literal:'const HERO_ROWS={'+SCHOOLS.map(pack).join(',\n')+'}; // mage 24x24 den 2 per path: walk[dir][4], idle[dir][4], dir = down/up/left/right'},
  heroSheet:{after:'HERO_ROWS',literal:'const heroSheet=(R,i)=>{const P=pal(HERO_PAL,{P:PCOLORS[i],S:PSHADES[i],H:PHIGH[i]}),mk=d=>d.map(r=>makeSprite(r,P,2)),fr=R.walk.map(mk),c=fr[0][0];c.frames=fr;c.idle=R.idle.map(mk);return c;}; // one path in one colour'},
  playerSprites:{literal:'const playerSprites=PCOLORS.map((_,i)=>heroSheet(HERO_ROWS.base,i)); // base mage (no path yet): frames[dir][k] walk, idle[dir][k]'},
  playerSpritesB:{literal:'const playerSpritesB=playerSprites; // walk frames come from the sheet'},
  heroSet:{after:'playerSpritesB',literal:'const heroSet=s=>{const a=[];PCOLORS.forEach((_,i)=>{let c;Object.defineProperty(a,i,{enumerable:true,get:()=>c||(c=heroSheet(HERO_ROWS[s],i))});});return a;}; // one path in 8 colours, each made on first use'},
};
PATHS.forEach((s,i)=>{mod[NAME(s)]={after:i?NAME(PATHS[i-1]):'heroSet',literal:`const ${NAME(s)}=heroSet('${s}');`};});
Object.assign(mod,{
  HERO_SCHOOL:{after:NAME(PATHS[PATHS.length-1]),literal:'const HERO_SCHOOL={'+PATHS.map(s=>s+':'+NAME(s)).join(',')+'};'},
  HERO_GLOW:{after:'HERO_SCHOOL',literal:'const HERO_GLOW='+JSON.stringify(GLOW).replace(/"(\w+)":/g,'$1:').replace(/"/g,"'")+'; // light under the feet per path: [colour, alpha]'},
  heroFrame:{after:'HERO_GLOW',literal:"const heroFrame=p=>{const S=((p.school&&HERO_SCHOOL[p.school])||playerSprites)[p.col],fx=p.faceX||0,fy=p.faceY===undefined?1:p.faceY;if(p.moving)return sheetFrame(S,fx,fy,(p.anim||0)*4);const d=Math.abs(fx)>Math.abs(fy)?(fx<0?2:3):(fy<0?1:0);return S.idle[d][Math.floor(G.time*3+(p.idx||0))&3];}; // walk while moving (facing = last movement), idle at 3 fps when standing"},
  __patches:[
    ["if(mx||my){p.faceX=mx;p.faceY=my;p.anim+=dt*8;","p.moving=(mx||my)?1:0;if(mx||my){p.faceX=mx;p.faceY=my;p.anim+=dt*8;"],
    ["drawSpriteC(ctx,sheetFrame(playerSprites[p.col],p.faceX||0,p.faceY===undefined?1:p.faceY,(p.anim||0)*4),x,y-2);","drawSpriteC(ctx,heroFrame(p),x,y-2);"],
    ["if(p.school==='destro'){glow(x,y+5,6,'#ff9040',0.12);}\n    else if(p.school==='illusion'){glow(x,y+5,6,'#c9a4ff',0.12);}\n    else if(p.school==='necro'){glow(x,y+5,6,'#9fe84a',0.10);}","const hg=HERO_GLOW[p.school];if(hg)glow(x,y+5,6,hg[0],hg[1]);"],
  ],
});
export default mod;
