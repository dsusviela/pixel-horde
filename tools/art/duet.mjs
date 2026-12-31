// Duet art module (2026-12-31): the giant's four walk frames from duet-gen.mjs.
//   preview: node tools/art/preview.mjs duGiantArt --inject tools/art/duet.mjs --file index.html --out <dir>
//   land:    node tools/art/land.mjs tools/art/duet.mjs --file index.html
import {giantRows} from './duet-gen.mjs';
export default {
  DU_GIANT_ROWS:{after:'SHARD',literal:'const DU_GIANT_ROWS='+JSON.stringify(giantRows())+'; // the duets\u2019 walking giant, left profile, coloured by duGiant() (tools/art/duet-gen.mjs)'},
};
