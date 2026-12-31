// Hero (mage) generator (2026-09-12): the player characters as one rig on
// mobgen.mjs, 24x24 texels at den 2 (12x12 units, FAMILIES.hero, drawn at y-2).
// A robed mage: the robe is the player colour (P/S/H per PCOLORS, the only
// saturated thing on screen), everything else is shared (HERO_PAL). One rig,
// four schools (silhouette + staff head + trim):
//   base      pointed hat, arcane orb staff, gold sash     (no path picked yet)
//   destro    pointed hat with upturned brim horns, flame staff, ember sash
//   illusion  hood, crystal staff, lilac sash
//   necro     hood over a shadowed face with rot-green eyes, skull staff, tattered hem
// Six more paths (2026-12-31, pathMage below: same body, own headwear/shoulders/hem):
//   frost     round fur hood on a wide fur mantle, fur hem, icicle staff
//   storm     cap blown flat behind the head, streaming scarf, forked rod
//   stone     short and square: flat helm, boulder shoulders, hammer
//   blood     bare head between tall collar points, swallowtail hem, scythe
//   grove     antlers, leaf mantle, leaf-point hem, living branch
//   dawn      halo ring, stole, floor-length column robe, sun-disc staff
// Four facings (side mirrored for right, rule 48) x 4 walk frames (feet swing,
// 1 px bob, rules 46/47/51) + 4 idle frames (breathing bob, orb pulse, rule 50).
//   node tools/art/hero-gen.mjs [school] [facing] [frame]   prints rows (frame 4-7 = idle)
import {render,mirror} from './mobgen.mjs';

// shared letters: K outline (MAT.hero K), W face, O hood/face shadow, G gold, T/U staff
// wood, V/X the arcane orb, E ember, Y flame core, C/A crystal, N/D rot green, B bone
export const HERO_PAL={K:'#101018',W:'#f2dfc0',O:'#1a1428',G:'#ffd23e',T:'#6a4a2c',U:'#3a2416',V:'#c04aff',X:'#e8d5ff',
  E:'#ff7a1f',Y:'#ffe08a',C:'#7fd8ff',A:'#c9a4ff',N:'#9fe84a',D:'#3a5a2a',B:'#e8dcc0',
  // path trims (light, dark): I/i fur and ice, Z/z lightning, J/j stone, Q/q blood, F/f leaf, L/l dawn
  I:'#dcf6ff',i:'#7fb4cc',Z:'#4f7bff',z:'#cfdcff',J:'#b09070',j:'#6a5444',Q:'#d6246e',q:'#5c1030',F:'#2fd39a',f:'#1a6b52',L:'#fff0b0',l:'#c8a45a'};
export const PCOLORS=['#4cc2ff','#ff9040','#57e86b','#ff6bd6','#ff4d4d','#f5e34a','#b48bff','#e8ecf2'];
export const PSHADES=['#2a7fb5','#b55e1f','#2f9c44','#b53f96','#b32a2a','#ab9c26','#7a55b5','#9aa2ad'];
const mix=(a,b,t)=>{const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16);const c=[16,8,0].map(s=>Math.round(((A>>s)&255)*(1-t)+((B>>s)&255)*t));return '#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');};
// per-player highlight: the robe colour pushed toward warm white (rule 19)
export const PHIGH=PCOLORS.map(c=>mix(c,'#fff6e0',0.45));
export const SCHOOLS=['base','destro','illusion','necro','frost','storm','stone','blood','grove','dawn'];

export function mage(o={}){
  if(PATHS[o.school])return pathMage(o.school);
  const w=24,h=24,cx=12,sc=o.school||'base';
  const hood=sc==='illusion'||sc==='necro';
  const trim={base:'G',destro:'E',illusion:'A',necro:'N'}[sc];
  return {
    w,h,frames:8,K:'K',ramp:'SPH',rim:true,
    mats:{robe:{D:'S',M:'P',L:'P',H:'H'},lit:'P',dark:'S',face:'W',shadow:'O',trim,wood:'T',orb:{D:'V',M:'V',L:'X',H:'X'}},
    parts(facing,f){
      const idle=f>=4,i=f%4;
      const bob=idle?[0,0,1,1][i]:[0,-1,0,-1][i];   // walk: passing frames stand 1 px taller; idle: a slow sink
      const s=idle?0:[1,0,-1,0][i];                 // which foot leads
      const pulse=idle?[1,1,0,1][i]:1;              // orb core on/off
      const P=[];
      // staff head: stamps around the tip at (sx,2+bob)
      const staffHead=(x,y)=>{
        if(sc==='destro'){ // a flame: ember tongue with a pale core, licking to one side
          P.push({kind:'px',z:6,pts:[[x,y-2,'E'],[x+1,y-2,'E'],[x-1,y-1,'E'],[x,y-1,'Y'],[x+1,y-1,'E'],[x-1,y,'E'],[x,y,'Y'],[x+1,y,'Y'],[x,y+1,'E'],[x+1,y+1,'E']]});
          if(pulse)P.push({kind:'px',z:7,pts:[[x+1,y-2,'Y']]});
        }else if(sc==='illusion'){ // a crystal: a diamond with a white spark
          P.push({kind:'px',z:6,pts:[[x,y-2,'C'],[x-1,y-1,'C'],[x,y-1,pulse?'X':'C'],[x+1,y-1,'A'],[x-1,y,'A'],[x,y,'C'],[x+1,y,'A'],[x,y+1,'A']]});
        }else if(sc==='necro'){ // a skull: bone with two hollow eyes
          P.push({kind:'px',z:6,pts:[[x-1,y-2,'B'],[x,y-2,'B'],[x+1,y-2,'B'],[x-1,y-1,'K'],[x,y-1,'B'],[x+1,y-1,'K'],[x-1,y,'B'],[x,y,'B'],[x+1,y,'B'],[x,y+1,'B']]});
          if(pulse)P.push({kind:'px',z:7,pts:[[x-1,y-1,'N'],[x+1,y-1,'N']]});
        }else{ // the arcane orb
          P.push({kind:'ellipse',tag:'orb',cx:x+0.5,cy:y+0.5,rx:1.6,ry:1.6,mat:'orb',z:6,lit:0.2});
          if(pulse)P.push({kind:'px',z:7,pts:[[x,y,'X']]});
        }
      };
      const legs=(xl,xr,zl,zr)=>{
        P.push({kind:'limb',tag:'leg',x0:xl,y0:18+bob,x1:xl,y1:h-1-(s<0?1:0),w0:3,w1:3,mat:'dark',z:zl,sep:false});
        P.push({kind:'limb',tag:'leg',x0:xr,y0:18+bob,x1:xr,y1:h-1-(s>0?1:0),w0:3,w1:3,mat:'dark',z:zr,sep:false});
      };
      const headAt=(hx,rx,profile)=>{
        if(hood){
          // hood: a rounded cowl over the head, peaked, face set back in its shadow
          P.push({kind:'limb',tag:'hood',x0:hx+(profile?-0.5:0.5),y0:3+bob,x1:hx,y1:6+bob,w0:1,w1:6,mat:'robe',z:5,fade:-0.1,lit:0.15,sep:false});
          P.push({kind:'ellipse',tag:'hood',cx:hx,cy:9+bob,rx:rx+1.2,ry:3.9,mat:'robe',z:5,lit:-0.15,ky:0.9});
          if(sc==='necro'){
            P.push({kind:'ellipse',tag:'face',cx:hx,cy:10.5+bob,rx:rx-0.9,ry:2.1,mat:'shadow',z:6,outline:false});
            const ex=Math.round(hx);
            P.push({kind:'px',z:9,pts:profile?[[ex-2,10+bob,'N'],[ex-2,11+bob,'N']]:[[ex-2,10+bob,'N'],[ex-2,11+bob,'N'],[ex+1,10+bob,'N'],[ex+1,11+bob,'N']]});
          }else{
            P.push({kind:'ellipse',tag:'face',cx:hx,cy:10.6+bob,rx:rx-0.9,ry:2.1,mat:'face',z:6,outline:false});
            const ex=Math.round(hx);
            P.push({kind:'px',z:8,pts:[[ex-2,9+bob,'O'],[ex-1,9+bob,'O'],[ex,9+bob,'O'],[ex+1,9+bob,'O']]});
            P.push({kind:'px',z:9,pts:profile?[[ex-2,10+bob,'K'],[ex-2,11+bob,'K']]:[[ex-2,10+bob,'K'],[ex-2,11+bob,'K'],[ex+1,10+bob,'K'],[ex+1,11+bob,'K']]});
          }
        }else{
          // face under the brim: shadow row, then 1x2 eyes; a hat cone with a bent tip and a flat brim
          P.push({kind:'ellipse',tag:'head',cx:hx,cy:10.5+bob,rx,ry:2.8,mat:'face',z:4,lit:0});
          const ex=Math.round(hx);
          P.push({kind:'px',z:8,pts:[[ex-3,8+bob,'O'],[ex-2,8+bob,'O'],[ex-1,8+bob,'O'],[ex,8+bob,'O'],[ex+1,8+bob,'O'],[ex+2,8+bob,'O']]});
          P.push({kind:'px',z:9,pts:profile?[[ex-2,10+bob,'K'],[ex-2,11+bob,'K']]:[[ex-2,10+bob,'K'],[ex-2,11+bob,'K'],[ex+1,10+bob,'K'],[ex+1,11+bob,'K']]});
          P.push({kind:'limb',tag:'hat',x0:hx+(profile?-1.5:1),y0:1+bob,x1:hx-0.5,y1:6+bob,w0:1,w1:profile?8:9,mat:'robe',z:5,fade:-0.1,lit:0.15,sep:false});
          const bw=profile?12:14,bx=Math.round(hx-bw/2);
          P.push({kind:'rect',tag:'brim',x:bx,y:7+bob,w:bw,h:1,mat:'lit',z:5.5,sep:false});
          if(sc==='destro')P.push({kind:'px',z:5.6,pts:[[bx,6+bob,'P'],[bx+bw-1,6+bob,'P'],[bx,5+bob,'S'],[bx+bw-1,5+bob,'S']]}); // brim horns
        }
      };
      // necro: the robe stops a row short and rags of two widths hang from it at uneven spacing, so the
      // silhouette itself is torn (gaps show the boots) and the outline follows the rags (rule 15)
      const hemY=sc==='necro'?19:20;
      const hem=(x0,x1)=>{ if(sc!=='necro')return; const rags=[[0,3,3],[4,2,2],[7,3,3],[11,2,2],[14,3,3]];
        for(const [dx,w,h] of rags){const x=x0+dx;if(x+w-1>x1)continue;P.push({kind:'rect',tag:'robe',x,y:hemY+bob+1,w,h,mat:'lit',z:2.1,sep:false});} };
      if(facing==='down'||facing==='up'){
        const up=facing==='up',sx=up?1:-1; // staff hand: the character's right = the sprite's left when facing down
        legs(cx-3,cx+2,1,1);
        P.push({kind:'limb',tag:'robe',noSep:['leg'],x0:cx-0.5,y0:13+bob,x1:cx-0.5,y1:hemY+bob,w0:9,w1:15,mat:'robe',z:2,fade:0.15,lit:-0.15});
        hem(cx-7,cx+7);
        P.push({kind:'rect',tag:'sash',x:cx-5,y:16+bob,w:10,h:1,mat:'trim',z:2.5,sep:false});
        P.push({kind:'px',z:2.6,pts:[[cx-1,16+bob,'K'],[cx,17+bob,trim]]});
        // sleeves as value steps on the robe (rule 16): a dark sleeve on the lit side, a lit sleeve on the shadow side
        const freeX=-sx,stX=sx;
        P.push({kind:'limb',tag:'arm',x0:cx+4.5*freeX,y0:13+bob,x1:cx+6.5*freeX,y1:18+bob+s,w0:3,w1:2,mat:freeX<0?'dark':'lit',z:3,sep:false});
        P.push({kind:'limb',tag:'arm',x0:cx+4.5*stX,y0:13+bob,x1:cx+6.5*stX,y1:17+bob,w0:3,w1:2,mat:stX<0?'dark':'lit',z:3,sep:false});
        const stx=Math.round(cx+7.5*sx);
        P.push({kind:'rect',tag:'staff',x:stx,y:4+bob,w:1,h:16,mat:'wood',z:up?1.5:3.5});
        staffHead(stx,2+bob);
        if(up){ // from behind: the back of the hood or hat, no face
          if(hood){P.push({kind:'limb',tag:'hood',x0:cx-0.5,y0:3+bob,x1:cx-0.5,y1:6+bob,w0:1,w1:6,mat:'robe',z:5,fade:-0.1,lit:0.15,sep:false});
            P.push({kind:'ellipse',tag:'hood',cx,cy:9+bob,rx:4.8,ry:3.9,mat:'robe',z:5,lit:0.1,ky:0.9});}
          else{P.push({kind:'ellipse',tag:'head',cx,cy:10.5+bob,rx:3.6,ry:2.8,mat:'dark',z:4});
            P.push({kind:'limb',tag:'hat',x0:cx+1,y0:1+bob,x1:cx-0.5,y1:6+bob,w0:1,w1:9,mat:'robe',z:5,fade:-0.1,lit:0.2,sep:false});
            P.push({kind:'rect',tag:'brim',x:cx-7,y:7+bob,w:14,h:1,mat:'lit',z:5.5,sep:false});
            if(sc==='destro')P.push({kind:'px',z:5.6,pts:[[cx-7,6+bob,'P'],[cx+6,6+bob,'P'],[cx-7,5+bob,'S'],[cx+6,5+bob,'S']]});}
        }else headAt(cx,3.6,false);
      }else{ // left profile: hat/hood and face toward the left, staff in the near hand in front
        legs(cx-2-s,cx+2+s,1,0.5);
        P.push({kind:'limb',tag:'robe',noSep:['leg'],x0:cx+0.5,y0:13+bob,x1:cx+0.5,y1:hemY+bob,w0:7,w1:12,mat:'robe',z:2,fade:0.15,lit:-0.15});
        hem(cx-5,cx+6);
        P.push({kind:'rect',tag:'sash',x:cx-3,y:16+bob,w:7,h:1,mat:'trim',z:2.5,sep:false});
        P.push({kind:'limb',tag:'arm',x0:cx-1,y0:13+bob,x1:cx-4,y1:17+bob,w0:3,w1:2,mat:'dark',z:3,sep:false});
        const stx=cx-6;
        P.push({kind:'rect',tag:'staff',x:stx,y:4+bob,w:1,h:16,mat:'wood',z:3.5});
        staffHead(stx,2+bob);
        headAt(cx-0.5,3.3,true);
        // the back of the head sits in shadow
        P.push({kind:'px',z:8.5,pts:[[cx+1,9+bob,'O'],[cx+2,10+bob,'O'],[cx+2,11+bob,'O'],[cx+1,12+bob,'O']]});
      }
      return P;
    }
  };
}

// ---- the six later paths ----
// Same body as mage(): legs, robe limb, sash, sleeves, staff, 8 frames. A path sets
// numbers (shoulder and hem widths, hem row, staff column) and three hooks:
//   staff(S,x,y,pulse,up) the staff head, tip column x
//   head(S,facing)       headwear and face
//   dress(S,facing)      mantle, hem, tails
// S.stamp(x,y,rows,z) lays letters as outlined parts (unlike 'px', which gets no K
// border), so the headwear keeps its silhouette on busy ground. y already carries bob.
const flip=r=>r.map(v=>v.split('').reverse().join(''));
const PATHS={
  frost:{trim:'i',sh:12,hem:11,hemY:19,stx:3,
    staff(S,x,y,on){S.stamp(x-2,y-2,['...I.','..Ii.','..Ii.','I.Ii.','IiIIi','iIIii','.Iii.','..i..'],6);if(on)S.px([[x,y,'W'],[x,y+1,'W']]);},
    head(S,fc){const c=fc==='left'?11.5:12;
      S.oval(c,7.8,5.2,4.9,'robe',5,{lit:0.05});
      if(fc==='up')return;
      S.oval(c-(fc==='left'?1.2:0),9.6,fc==='left'?4:4.4,3.4,'I',5.5);   // fur round the opening
      S.face(c-(fc==='left'?1:0),10.1,fc,3);},
    // the mantle is the widest thing on this hero and the robe narrows under it (the cones do the opposite)
    dress(S,fc){const side=fc==='left';
      S.stamp(side?5:3,12,side?['..IIIIIIIIIII..','.IIIIIIIIIIIIi.','IIIIiIIIiIIIiii','IIiIIIiIIIiIiii','.i..ii..ii..i..']
        :['..IIIIIIIIIIIIII..','.IIIIIIIIIIIIIIii.','IIIIiIIIIiIIIIiiii','IIiIIIiIIIiIIiIiii','.i..ii..ii..ii..i.'],4);
      S.stamp(side?7:6,20,side?['IIIIIIIIIi','iIIiIIiIii']:['IIIIIIIIIIIi','iIIiIIiIIiii'],2.4);}},
  storm:{trim:'Z',sh:8,hem:13,hemY:20,lean:1.5,
    staff(S,x,y,on){S.stamp(x-2,y-2,['z...z','Z...Z','Z...Z','ZZ.ZZ','.ZZZ.','..Z..'],6);if(on)S.px([[x,y-1,'z'],[x-1,y,'z'],[x,y+1,'z']]);},
    head(S,fc){const up=fc==='up',side=fc==='left',c=side?11.5:12;
      S.face(c,10.5,fc,side?3.3:3.6);
      // the cap: a cone lying in the wind, tip kinked up, a rolled band at the brow
      const H=['.............P.','............PPP','.....HHPPPPPPP.','...HPPPPPPPPS..','..HPPPPPPPSS...','.HPPPPPPSS.....','.PPPPPPSSS.....','PPPPPPPPSS.....'];
      S.stamp(up?1:side?7:8,1,up?flip(H):H,5);
      S.box(up?6:side?7:8,8,up?11:10,1,'Z',5.6);},
    dress(S,fc){const up=fc==='up',d=up?-1:1,w=S.f%2;                       // the scarf flaps on the walk
      S.box(8,13,8,2,'Z',4.5);
      S.limb(12+d*3,13,12+d*10,11+w,2,2,'Z',4.4);S.limb(12+d*3,15,12+d*9,16-w,2,1,'Z',4.4);}},
  stone:{trim:'j',sh:15,hem:15,hemY:19,stx:3,stTop:5,low:2,
    staff(S,x,y,on){S.stamp(x-3,y-1,['.JJJJJ.','JJJJJJj','JJjJJjj','JJJJJjj','.jjjjj.'],6);if(on)S.px([[x-1,y+1,'L'],[x+1,y+1,'L']]);},
    head(S,fc){const side=fc==='left',c=side?11:12;
      if(fc!=='up'){S.face(c,11.5,fc,3.6,1);S.stamp(c-4,13,side?['.BBBB..','.BBB...','..B....']:['.BBBBBB.','..BBBB..','...BB...'],6);}   // short stone beard
      else S.oval(c,11.5,4.4,3,'dark',5);
      S.box(c-5,6,10,4,'robe',5.5);S.box(c-6,9,12,1,'J',5.7);},              // flat helm, square brow
    dress(S,fc){const side=fc==='left',b=['.JJJJ.','JJJJJj','JJJJjj','.jjjj.'];
      if(side)S.stamp(10,12,['..JJJJ..','.JJJJJj.','JJJJJJjj','JJJJJjjj','.jjjjjj.'],3.4);
      else{S.stamp(3,12,b,3.4);S.stamp(16,12,b,3.4);}}},
  blood:{trim:'Q',sh:9,hem:12,hemY:20,
    staff(S,x,y,on,up){const B=['..QQQQQQ...','QQQQQQQQQQ.','TTT...zQQQQ','.T......zQQ','.........zQ'],d=up?-1:1; // the blade always hooks in over the head
      S.stamp(up?x-8:x-2,y-2,up?flip(B):B,6);if(on)S.px([[x+2*d,y-1,'z'],[x+4*d,y-1,'z']]);},
    head(S,fc){const side=fc==='left',c=side?11.5:12;
      if(fc==='up'){S.oval(c,8.6,3.4,3.2,'z',5.2);return;}
      S.face(c,10.5,fc,3.2);
      S.stamp(9,7,side?['.zzzz.','zzzzzz','..zzzz','....zz']:['.zzzz.','zzzzzz','z.zz.z'],8);},   // slicked white hair, widow's peak
    dress(S,fc){const side=fc==='left';                                     // a collar standing taller than the ears, crimson inside
      const C=fc==='up'?['Q.......','QQ......','QQq.....','.Qqqqqqq','.Qqqqqqq','.Qqqqqqq','..Qqqqqq','..QQQQQQ']
        :['Q.......','QQ......','QQq.....','.Qqqqqqq','.Qqqqqqq','.Qqqqqqq','..Qqqqqq','..QQqqqq'],R=flip(C);
      if(side)S.stamp(11,6,['......Q','.....QQ','....qQQ','qqqqqQ.','qqqqqQ.','qqqqqQ.','qqqqQQ.','QQQQQ..'],3.8);
      else S.stamp(4,6,C.map((r,i)=>r+R[i]),fc==='up'?5:3.8);
      const T=['PPPPPP','PPPP..','PP....'];                                  // swallowtail: a point each side, open in the middle
      if(side)S.stamp(11,20,['PPPPPPP','..PPPPP','....PPP'],2.2);
      else{S.stamp(5,20,T,2.2);S.stamp(13,20,flip(T),2.2);}}},
  grove:{trim:'F',sh:9,hem:14,hemY:19,stx:3,stTop:8,
    staff(S,x,y,on){S.stamp(x-2,y+2,['.FF..','FFf.F','.TfFF','..Tf.','.TT..','.T...'],6);S.stamp(x-1,y+7,['.T'],6);if(on)S.px([[x-1,y+2,'N'],[x+2,y+3,'N']]);},
    head(S,fc){const side=fc==='left',c=side?11.5:12;
      const A=['B...B.','B...B.','BB.BB.','.BBB..','..TBB.','...TBT'];
      if(side)S.stamp(9,0,['B...B...','B...B..B','BB.BB.BB','.BBB.BB.','..TBBB..','...TB...'],4.8);
      else{S.stamp(5,0,A,4.8);S.stamp(13,0,flip(A),4.8);}
      S.oval(c,9.6,4.4,3.9,'robe',5,{lit:0});
      if(fc!=='up')S.face(c-(side?0.8:0),10.6,fc,3);},
    dress(S,fc){const side=fc==='left';
      if(side)S.stamp(7,13,['..FFFFFFF..','FFFfFFfFFf.','.FfffFfffFf','..f...f..f.'],3.4);
      else S.stamp(4,13,['...FFFFFFFFFF...','.FFFFfFFFfFFFFf.','FFfFfffFfffFfFff','.f...f...f...ff.'],3.4);
      const n=side?[[6,4],[10,4],[14,4]]:[[5,5],[10,5],[15,4]];                // hem of three hanging leaves
      for(const [x,w] of n)S.stamp(x,20,w===5?['PPPPP','.PPS.','..S..']:['PPPP','.PS.'],2.2);}},
  dawn:{trim:'L',sh:8,hem:10,hemY:22,stx:3,nofeet:true,
    staff(S,x,y,on){S.stamp(x-2,y-2,['..L..','.LLL.','LLlLL','.LLL.','..L..'],6);if(on)S.px([[x,y,'W'],[x-2,y-2,'l'],[x+2,y-2,'l'],[x-2,y+2,'l'],[x+2,y+2,'l']]);},
    head(S,fc){const side=fc==='left',c=side?11.5:12,hx=side?12.7:12;
      S.oval(hx,7.5,side?6.2:6.6,6.6,'L',1.2);S.oval(hx,7.5,side?4.7:5,5,'l',1.3,{outline:false});
      S.oval(c,9.4,4.1,4,'robe',5,{lit:0.05});
      if(fc!=='up')S.face(c-(side?0.8:0),10.3,fc,3);},
    dress(S,fc){if(fc==='left'){S.box(9,14,1,9,'L',2.7);S.box(9,22,8,1,'L',2.8);}
      else{S.box(9,14,1,9,'L',2.7);S.box(14,14,1,9,'L',2.7);S.box(7,22,10,1,'L',2.8);}}},
};
function pathMage(sc){
  const D=PATHS[sc],w=24,h=24,cx=12,low=D.low||0;                       // low: how far the whole body sits below the others
  return {
    w,h,frames:8,K:'K',ramp:'SPH',rim:true,
    mats:{robe:{D:'S',M:'P',L:'P',H:'H'},lit:'P',dark:'S',face:'W',shadow:'O',trim:D.trim,wood:'T'},
    parts(facing,f){
      const idle=f>=4,i=f%4,bob=low+(idle?[0,0,1,1][i]:[0,-1,0,-1][i]),s=idle?0:[1,0,-1,0][i],pulse=idle?[1,1,0,1][i]:1;
      const P=[],side=facing==='left',up=facing==='up';
      const S={f:i,idle,
        stamp(x,y,rows,z){rows.forEach((r,j)=>{for(let a=0;a<r.length;){const c=r[a];let b=a;while(b<r.length&&r[b]===c)b++;if(c!=='.')P.push({kind:'rect',tag:'stamp',x:x+a,y:y+j+bob,w:b-a,h:1,mat:c,z,sep:false});a=b;}});},
        px(pts){P.push({kind:'px',z:9,pts:pts.map(p=>[p[0],p[1]+bob,p[2]])});},
        oval(x,y,rx,ry,mat,z,o){P.push(Object.assign({kind:'ellipse',tag:'oval',cx:x,cy:y+bob,rx,ry,mat,z},o));},
        limb(x0,y0,x1,y1,w0,w1,mat,z){P.push({kind:'limb',tag:'limb',x0,y0:y0+bob,x1,y1:y1+bob,w0,w1,mat,z,fade:-0.1,lit:0.15,sep:false});},
        box(x,y,bw,bh,mat,z){P.push({kind:'rect',tag:'box',x:Math.round(x),y:y+bob,w:bw,h:bh,mat,z,sep:false});},
        face(x,y,fc,rx,dy=0){if(fc==='up'){this.oval(x,y,rx,2.8,'dark',4);return;}
          this.oval(x,y,rx,2.5,'face',6,{outline:false});const e=Math.round(x),l=[[e-2,10+dy,'K'],[e-2,11+dy,'K']];
          this.px(fc==='left'?l:l.concat([[e+1,10+dy,'K'],[e+1,11+dy,'K']]));}};
      const leg=(x,lift,z)=>P.push({kind:'limb',tag:'leg',x0:x,y0:18+bob-low,x1:x,y1:h-1-lift,w0:3,w1:3,mat:'dark',z,sep:false});
      const lean=D.lean||0,rc=side?cx+0.5:cx-0.5,k=side?0.8:1;
      if(!D.nofeet){if(side){leg(cx-2-s,s<0?1:0,1);leg(cx+2+s,s>0?1:0,0.5);}else{leg(cx-3,s<0?1:0,1);leg(cx+2,s>0?1:0,1);}}
      P.push({kind:'limb',tag:'robe',noSep:['leg'],x0:rc,y0:13+bob,x1:rc+lean*(up?-1:1),y1:Math.min(h-1,D.hemY+bob),w0:Math.round(D.sh*k),w1:Math.round(D.hem*k),mat:'robe',z:2,fade:0.15,lit:-0.15});
      if(sc!=='dawn')S.box(side?cx-3:cx-5,17,side?7:10,1,'trim',2.5);
      const sx=up?1:-1,stx=side?(D.stx===undefined?cx-6:D.stx+1):up?23-(D.stx===undefined?4:D.stx):(D.stx===undefined?5:D.stx),aw=(D.sh-1)/2;
      if(side)P.push({kind:'limb',tag:'arm',x0:cx-1,y0:13+bob,x1:stx+2,y1:17+bob,w0:3,w1:2,mat:'dark',z:3,sep:false});
      else{
        P.push({kind:'limb',tag:'arm',x0:cx-0.5-sx*aw,y0:13+bob,x1:cx-0.5-sx*(aw+2),y1:18+bob+s,w0:3,w1:2,mat:sx>0?'dark':'lit',z:3,sep:false});
        P.push({kind:'limb',tag:'arm',x0:cx-0.5+sx*aw,y0:13+bob,x1:stx-sx*1.5,y1:17+bob,w0:3,w1:2,mat:sx<0?'dark':'lit',z:3,sep:false});
      }
      const top=D.stTop||4;P.push({kind:'rect',tag:'staff',x:stx,y:top+bob,w:1,h:20-top,mat:'wood',z:up?1.5:3.5});
      D.staff(S,stx,2,pulse,up);
      D.dress(S,facing);D.head(S,facing);
      return P;
    }
  };
}
// {walk:{down,up,left,right:[rows x4]}, idle:{...}} for one school
export function heroSheet(school){
  const rig=mage({school}),out={walk:{},idle:{}};
  for(const f of ['down','up','left']){
    out.walk[f]=[0,1,2,3].map(i=>render(rig,f,i));
    out.idle[f]=[4,5,6,7].map(i=>render(rig,f,i));
  }
  out.walk.right=out.walk.left.map(mirror);out.idle.right=out.idle.left.map(mirror);
  return out;
}

if(process.argv[1]&&process.argv[1].replace(/\\/g,'/').endsWith('hero-gen.mjs')){
  const rig=mage({school:process.argv[2]||'base'}),want=process.argv[3];
  for(const f of want?[want]:['down','left','up']){console.log(f);console.log(render(rig,f,+(process.argv[4]||0)).join('\n'));}
}
