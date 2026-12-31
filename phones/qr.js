// QR codes, small: byte mode, versions 1-10, all four correction levels,
// best of the eight masks (ISO/IEC 18004). Enough for a home-network link.
//   PHQR.encode('http://192.168.1.20:8470/K7QF','M') -> {size, get(x,y), version}
// Classic script on the TV page; tools/test-phones.mjs loads it with require().
var PHQR=(function(){
'use strict';
// per level (L M Q H): correction words per block and number of blocks, by version
var LV={L:0,M:1,Q:2,H:3},BITS=[1,0,3,2];
var ECC=[[7,10,15,20,26,18,20,24,30,18],[10,16,26,18,24,16,18,22,22,26],[13,22,18,26,18,24,18,22,20,24],[17,28,22,16,22,28,26,26,24,28]];
var BLK=[[1,1,1,1,1,2,2,2,2,4],[1,1,1,2,2,4,4,4,5,5],[1,1,2,2,4,4,6,6,8,8],[1,1,2,4,4,4,5,6,8,8]];
// GF(256) with 0x11D
var EXP=[],LOG=[];
(function(){for(var i=0,x=1;i<255;i++){EXP[i]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d;}for(i=255;i<512;i++)EXP[i]=EXP[i-255];})();
function mul(a,b){return a&&b?EXP[LOG[a]+LOG[b]]:0;}
function rsGen(n){
  var g=[1];
  for(var i=0;i<n;i++){
    var h=g.concat([0]);
    for(var j=0;j<g.length;j++)h[j+1]^=mul(g[j],EXP[i]);
    g=h;
  }
  return g;
}
function rsRest(data,gen){
  var r=data.concat(new Array(gen.length-1).fill(0));
  for(var i=0;i<data.length;i++){var c=r[i];if(c)for(var j=1;j<gen.length;j++)r[i+j]^=mul(gen[j],c);}
  return r.slice(data.length);
}
function rawModules(v){ // modules left for data once the patterns are drawn
  var n=(16*v+128)*v+64;
  if(v>=2){var a=(v/7|0)+2;n-=(25*a-10)*a-55;if(v>=7)n-=36;}
  return n;
}
function dataWords(v,l){return (rawModules(v)>>3)-ECC[l][v-1]*BLK[l][v-1];}
function utf8(s){
  s=unescape(encodeURIComponent(s));
  var o=[];for(var i=0;i<s.length;i++)o.push(s.charCodeAt(i));return o;
}
function alignPos(v){
  if(v===1)return [];
  var n=(v/7|0)+2,step=n===2?0:Math.ceil((v*4+4)/(n*2-2))*2,out=[6];
  for(var i=0,p=v*4+10;i<n-1;i++,p-=step)out.splice(1,0,p);
  return out;
}
function encode(str,level){
  var l=LV[level||'M'],bytes=utf8(str),v=1,i,j,k;
  while(v<=10&&4+(v<10?8:16)+bytes.length*8>dataWords(v,l)*8)v++;
  if(v>10)throw new Error('QR: text too long');
  // ---- the bit stream: mode, length, bytes, padding ----
  var bits=[],put=function(x,n){for(var b=n-1;b>=0;b--)bits.push(x>>b&1);},cap=dataWords(v,l)*8;
  put(4,4);put(bytes.length,v<10?8:16);
  for(i=0;i<bytes.length;i++)put(bytes[i],8);
  put(0,Math.min(4,cap-bits.length));put(0,(8-bits.length%8)%8);
  for(i=0;bits.length<cap;i++)put(i&1?0x11:0xec,8);
  var words=[];for(i=0;i<bits.length;i+=8){for(k=j=0;j<8;j++)k=k<<1|bits[i+j];words.push(k);}
  // ---- split into blocks, add correction, interleave ----
  var nb=BLK[l][v-1],ec=ECC[l][v-1],raw=rawModules(v)>>3,nshort=nb-raw%nb,len=(raw/nb|0)-ec,gen=rsGen(ec),blocks=[],at=0;
  for(i=0;i<nb;i++){var d=words.slice(at,at+=len+(i<nshort?0:1));blocks.push({d:d,e:rsRest(d,gen)});}
  var all=[];
  for(i=0;i<=len;i++)for(j=0;j<nb;j++)if(i<blocks[j].d.length)all.push(blocks[j].d[i]);
  for(i=0;i<ec;i++)for(j=0;j<nb;j++)all.push(blocks[j].e[i]);
  // ---- patterns ----
  var n=v*4+17,m=new Uint8Array(n*n),fix=new Uint8Array(n*n);
  var set=function(x,y,on){if(x<0||y<0||x>=n||y>=n)return;m[y*n+x]=on?1:0;fix[y*n+x]=1;};
  for(i=0;i<n;i++){set(6,i,!(i&1));set(i,6,!(i&1));}
  [[3,3],[n-4,3],[3,n-4]].forEach(function(c){
    for(var y=-4;y<=4;y++)for(var x=-4;x<=4;x++){var r=Math.max(Math.abs(x),Math.abs(y));set(c[0]+x,c[1]+y,r!==2&&r!==4);}
  });
  var ap=alignPos(v),last=ap.length-1;
  for(i=0;i<=last;i++)for(j=0;j<=last;j++){
    if((i===0&&j===0)||(i===0&&j===last)||(i===last&&j===0))continue;
    for(var y=-2;y<=2;y++)for(var x=-2;x<=2;x++)set(ap[i]+x,ap[j]+y,Math.max(Math.abs(x),Math.abs(y))!==1);
  }
  if(v>=7){
    var r=v;for(i=0;i<12;i++)r=r<<1^(r>>11)*0x1f25;
    var vb=v<<12|r;
    for(i=0;i<18;i++){var a=n-11+i%3,b=i/3|0;set(a,b,vb>>i&1);set(b,a,vb>>i&1);}
  }
  function format(mask){
    var d=BITS[l]<<3|mask,q=d;for(var i=0;i<10;i++)q=q<<1^(q>>9)*0x537;
    var f=(d<<10|q)^0x5412,bit=function(i){return f>>i&1;};
    for(i=0;i<=5;i++)set(8,i,bit(i));
    set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));
    for(i=9;i<15;i++)set(14-i,8,bit(i));
    for(i=0;i<8;i++)set(n-1-i,8,bit(i));
    for(i=8;i<15;i++)set(8,n-15+i,bit(i));
    set(8,n-8,1);
  }
  format(0);
  // ---- the data, in its zigzag ----
  k=0;
  for(var right=n-1;right>=1;right-=2){
    if(right===6)right=5;
    for(var t=0;t<n;t++)for(j=0;j<2;j++){
      var cx=right-j,cy=((right+1)&2)===0?n-1-t:t;
      if(!fix[cy*n+cx]&&k<all.length*8){m[cy*n+cx]=all[k>>3]>>(7-(k&7))&1;k++;}
    }
  }
  // ---- the mask that scanners find easiest ----
  var F=[function(x,y){return (x+y)%2;},function(x,y){return y%2;},function(x){return x%3;},function(x,y){return (x+y)%3;},
    function(x,y){return ((x/3|0)+(y/2|0))%2;},function(x,y){return x*y%2+x*y%3;},function(x,y){return (x*y%2+x*y%3)%2;},function(x,y){return ((x+y)%2+x*y%3)%2;}];
  var flip=function(f){for(var y=0;y<n;y++)for(var x=0;x<n;x++)if(!fix[y*n+x]&&F[f](x,y)===0)m[y*n+x]^=1;};
  var best=0,low=1e9;
  for(i=0;i<8;i++){format(i);flip(i);var s=penalty(m,n);if(s<low){low=s;best=i;}flip(i);}
  format(best);flip(best);
  return {size:n,version:v,mask:best,get:function(x,y){return x>=0&&y>=0&&x<n&&y<n&&m[y*n+x]===1;}};
}
function penalty(m,n){
  var p=0,dark=0,i,j;
  for(var o=0;o<2;o++)for(i=0;i<n;i++){
    var run=0,prev=-1,line='';
    for(j=0;j<n;j++){
      var c=o?m[j*n+i]:m[i*n+j];line+=c;
      if(c===prev){run++;if(run===5)p+=3;else if(run>5)p++;}else{run=1;prev=c;}
    }
    var pad='0000'+line+'0000',k=-1;
    while((k=pad.indexOf('1011101',k+1))>=0){if(pad.substr(k-4,4)==='0000')p+=40;if(pad.substr(k+7,4)==='0000')p+=40;}
  }
  for(i=0;i<n-1;i++)for(j=0;j<n-1;j++){var q=m[i*n+j];if(q===m[i*n+j+1]&&q===m[i*n+n+j]&&q===m[i*n+n+j+1])p+=3;}
  for(i=0;i<n*n;i++)dark+=m[i];
  return p+Math.floor(Math.abs(dark*20-n*n*10)/(n*n))*10;
}
return {encode:encode};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PHQR;
