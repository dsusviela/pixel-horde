// The walks of the three movement rules (Stone stands, Storm runs through, Destruction
// leads and turns) and a beginner's. walker(kind,g,p,s,rnd,dt) -> [x,y] for the stick; s keeps
// its memory between steps and starts as {t:0}. Used by rule-bots, path-runs and test-practice.
const hyp=Math.hypot;
export const OWN={stone:'stand',storm:'run',destro:'herd'};
export function walker(kind,g,p,s,rnd,DT=1/60){
  const E=g.G.enemies.filter(e=>!e.dead);let mx=0,my=0,n=0,cx=0,cy=0,near=null,nd=1e9;
  for(const e of E){const d=hyp(e.x-p.x,e.y-p.y);if(d<nd){nd=d;near=e;}if(d<170){n++;cx+=e.x;cy+=e.y;}}
  if(n){cx/=n;cy/=n;}else if(near){cx=near.x;cy=near.y;}
  const dx=cx-p.x,dy=cy-p.y,d=hyp(dx,dy)||1,t=s.t+=DT;
  if(kind==='stand'){ // moves on for a second when the ground is empty
    if(nd>150){s.idle=(s.idle||0)+DT;}else s.idle=0;
    if(s.idle>1.5||s.go>0){s.go=s.go>0?s.go-DT:0.8;mx=dx/d;my=dy/d;}
  }else if(kind==='run'){
    const full=p.school==='storm'?p.chg>=0.98||p.pv.surge>g.G.time:(s.c=(s.c||0)+DT)>2.2;
    if(s.dive){mx=s.dive[0];my=s.dive[1];if((s.dt-=DT)<=0){s.dive=null;s.c=0;}}
    else if(full&&near){const q=d>20?[dx/d,dy/d]:[(near.x-p.x)/nd,(near.y-p.y)/nd];s.dive=q;s.dt=(d+95)/100;mx=q[0];my=q[1];}
    else{ // round the outside, at a run
      const r=(95-d)/45,w=s.dir||(s.dir=rnd()<0.5?1:-1);mx=-dy/d*w-dx/d*r;my=dx/d*w-dy/d*r;
      for(const e of E){const q=hyp(p.x-e.x,p.y-e.y)||1;if(q<42){mx+=(p.x-e.x)/q*(42-q)/14;my+=(p.y-e.y)/q*(42-q)/14;}}
    }
  }else if(kind==='herd'){
    const ready=p.school==='destro'?!!p.pv.hot:(s.c=(s.c||0)+DT)>3.2;
    if(s.turn>0){s.turn-=DT;mx=dx/d;my=dy/d;if(s.turn<=0){s.c=0;s.out=0.3;}}
    else if(ready&&n>2&&nd<75){s.turn=0.3;mx=dx/d;my=dy/d;}
    else{ // ahead of them, bending, never so fast that they lose you
      const w=s.dir||(s.dir=rnd()<0.5?1:-1),k=nd>62?0.35:1;mx=(-dx/d+dy/d*0.55*w)*k;my=(-dy/d-dx/d*0.55*w)*k;
    }
  }else{ // clumsy: a heading held too long, a late step back, pauses
    if((s.h=(s.h||0)-DT)<=0){s.h=0.5+rnd()*1.1;const a=rnd()*6.283;s.v=rnd()<0.3?[0,0]:nd<60&&rnd()<0.6?[-(near.x-p.x)/nd+Math.cos(a)*0.5,-(near.y-p.y)/nd+Math.sin(a)*0.5]:[Math.cos(a),Math.sin(a)];}
    mx=s.v[0];my=s.v[1];
  }
  const l=hyp(mx,my);if(l>1){mx/=l;my/=l;}
  return [mx,my];
}
