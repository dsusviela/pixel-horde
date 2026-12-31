// The duet giant (2026-12-31): a hunched colossus twice the height of a hero, in
// profile, four walk frames (left; the game mirrors it). One set of rows, coloured
// per duet by duGiant() in index.html: DMLH body, K outline, O/Y the light inside
// the cracks, V/W the eyes. Built on mobgen.mjs like the horde.
//   node tools/art/duet-gen.mjs     prints the four frames
import {rigToSheet} from './mobgen.mjs';
const S=1.5,W=66,H=72; // authored on a 44x48 grid, rendered half as big again
export function colossus(){
  const big=P=>P.map(p=>{const q={...p};for(const k of ['cx','cy','rx','ry','x0','y0','x1','y1','w0','w1'])if(q[k]!==undefined)q[k]=q[k]*S;
    if(q.pts){const o=[];for(const [x,y,l] of q.pts){const X=Math.round(x*S),Y=Math.round(y*S);o.push([X,Y,l]);if(q.fat)o.push([X+1,Y,l],[X,Y+1,l],[X+1,Y+1,l]);}q.pts=o;}return q;});
  return {w:W,h:H,frames:4,K:'K',ramp:'DMLH',rim:true,mats:{body:{D:'D',M:'M',L:'L',H:'H'},far:'D'},
    parts(facing,f){
      const bob=[0,-1,0,-1][f],s=[1,0,-1,0][f],P=[];
      // legs: thick stumps, a slow heavy step
      P.push({kind:'limb',tag:'leg',x0:26,y0:32+bob,x1:26+s*5,y1:46,w0:8,w1:8,mat:'far',z:0.5,sep:true});
      P.push({kind:'limb',tag:'leg',x0:20,y0:32+bob,x1:20-s*5,y1:47,w0:9,w1:9,mat:'body',z:1,fade:0.6,lit:0.15});
      // the far arm swings behind
      P.push({kind:'limb',tag:'arm',x0:14,y0:17+bob,x1:8+s*3,y1:36,w0:7,w1:8,mat:'far',z:0.7,sep:true});
      // trunk and the great hump of the shoulders
      P.push({kind:'ellipse',tag:'torso',noSep:['leg'],cx:23,cy:27+bob,rx:12,ry:10,mat:'body',z:2,kx:0.5,ky:0.75});
      P.push({kind:'ellipse',tag:'torso',cx:26,cy:16+bob,rx:14,ry:11,mat:'body',z:2.2,lit:0.1,kx:0.4,ky:0.85,sep:false});
      // small low head, thrust forward out of the shoulders
      P.push({kind:'ellipse',tag:'head',cx:11,cy:17+bob,rx:7,ry:6,mat:'body',z:4,kx:0.5,ky:0.8});
      P.push({kind:'px',fat:1,z:9,pts:[[5,15+bob,'K'],[6,15+bob,'K'],[7,15+bob,'K'],[8,15+bob,'K'],[9,15+bob,'K'],[10,15+bob,'K'],[11,15+bob,'K']]});
      P.push({kind:'px',fat:1,z:10,pts:[[6,16+bob,'W'],[7,16+bob,'V'],[6,17+bob,'V'],[7,17+bob,'V'],[10,16+bob,'W'],[11,16+bob,'V'],[10,17+bob,'V'],[11,17+bob,'V']]});
      P.push({kind:'px',fat:1,z:10,pts:[[6,21+bob,'O'],[7,21+bob,'Y'],[8,21+bob,'O'],[9,21+bob,'Y'],[10,21+bob,'O']]});
      // the near arm: a pillar that reaches the ground, fist first
      P.push({kind:'limb',tag:'arm',x0:28,y0:18+bob,x1:25-s*6,y1:38,w0:9,w1:10,mat:'body',z:5,fade:0.45,lit:0.25});
      P.push({kind:'ellipse',tag:'fist',cx:25-s*6,cy:39,rx:7,ry:5.5,mat:'body',z:6,lit:0.05,ky:0.7});
      // light in the cracks: shoulder, ribs, fist
      const c=(pts,l)=>P.push({kind:'px',fat:1,z:12,pts:pts.map(([x,y],i)=>[x,y,i%3===1?'Y':'O'])});
      c([[27,8+bob],[28,9+bob],[28,10+bob],[29,11+bob],[31,11+bob],[30,12+bob]]);
      c([[15,26+bob],[16,27+bob],[16,28+bob],[17,29+bob],[18,29+bob]]);
      c([[36,17+bob],[35,18+bob],[36,19+bob],[36,20+bob]]);
      c([[24-s*6,37],[25-s*6,38],[25-s*6,39],[26-s*6,40]]);
      return big(P);
    }};
}
export const giantRows=()=>rigToSheet(colossus()).left;
if(process.argv[1]&&process.argv[1].replace(/\\/g,'/').endsWith('duet-gen.mjs'))console.log(giantRows().map(f=>f.join('\n')).join('\n\n'));
