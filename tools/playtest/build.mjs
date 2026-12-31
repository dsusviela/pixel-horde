// Playable test page: the shipped game plus a phone overlay, as ONE self-contained html file.
//   node tools/playtest/build.mjs [out.html]      (default: dist/playtest.html, not committed)
// Nothing here needs editing when paths, bosses or spells are added: play.js reads
// the game's own tables. index.html itself is never written.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.join(HERE,'../..');
const out=path.resolve(process.argv[2]||path.join(ROOT,'dist/playtest.html'));
let html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');

// every patch must hit exactly once, or the build stops and says which one missed
function patch(name,from,to,after){
  const start=after?html.indexOf(after):0;
  if(start<0)throw new Error('playtest build: anchor not found for "'+name+'": '+after);
  const at=html.indexOf(from,start);
  if(at<0)throw new Error('playtest build: "'+name+'" no longer matches index.html');
  html=html.slice(0,at)+to+html.slice(at+from.length);
}
const HEAD=`<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<script>
// a sandboxed frame may throw on storage or gamepads; the game must start anyway
(function(){
  try{window.localStorage.getItem('x');}catch(e){
    const m={};const s={getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v);},removeItem:k=>{delete m[k];}};
    try{Object.defineProperty(window,'localStorage',{value:s,configurable:true});}catch(e2){}
  }
})();
</script>
<style>
${fs.readFileSync(path.join(HERE,'play.css'),'utf8')}</style>
</head>`;
patch('head','</head>',HEAD);
patch('drop net.js and add the overlay','<script src="net.js"></script>','<script>\n'+fs.readFileSync(path.join(HERE,'road-bots.js'),'utf8').replace(/^\/\/.*\n/gm,'')+'\n</script>\n<script>\n'+fs.readFileSync(path.join(HERE,'play.js'),'utf8').replace(/<\/script/g,'<\\/script')+'\n</script>');
// The phone shows a window on the world; the game keeps its TV-shaped one, so arenas,
// leash and spawns do not change shape with the way the phone is held.
patch('small view window','Math.max(320,c.w)','c.w','function render(){');
{ // every rule that asks for the screen's shape (all of them stand before render)
  const at=html.indexOf('\nfunction render(){'),A='screenC.width/screenC.height||1.7',n=html.slice(0,at).split(A).length-1;
  if(at<0||n<4)throw new Error('playtest build: the screen-shape anchors moved ('+n+' found)');
  html=html.slice(0,at).split(A).join('SIM_ASPECT')+html.slice(at);
}
patch('sim aspect','const TAU=Math.PI*2;','const TAU=Math.PI*2;\nconst SIM_ASPECT=16/9; // playtest build: the TV frame the game was tuned on');

const ext=html.match(/(?:src|href)\s*=\s*["'](?!data:)[^"']+["']|url\((?!["']?data:)[^)]*\)|\bfetch\(|new WebSocket/g);
if(ext)throw new Error('playtest build: outside request left in the page: '+ext.slice(0,3).join(' '));
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
console.log('wrote '+out+'  '+(html.length/1e6).toFixed(2)+' MB');
