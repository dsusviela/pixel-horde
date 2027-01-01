// Headless test for phones as controllers (no browser, no npm packages).
//
//   node tools/test-phones.mjs
//
// (a) QR encoder: reads its own codes back, checks the error correction, and
//     compares with codes that an independent decoder (jsQR) has read
// (b) the program over real sockets: files, WebSocket protocol, security
// (c) the TV side (phones/tv.js) in the real game, run headless: joining,
//     four phones and a pad, drafts, taps shorter than a frame, a phone that
//     goes away and comes back, a hero that changes hands
import net from 'node:net';
import vm from 'node:vm';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { start, SEATS } from '../phones/server.mjs';
import { rank } from '../phones/lan.mjs';
import { boot } from './headless.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
const ok = (c, name) => { n++; console.log((c ? '  ok   ' : '  FAIL ') + name); if (!c) bad++; };
const until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await sleep(5); } return false; };

// ============================================================ (a) QR
console.log('(a) QR encoder');
{
  const QR = createRequire(import.meta.url)('../phones/qr.js');
  const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  // a reader for one-block codes (versions 1-3 at level M): what our link uses
  const readBack = (q) => {
    const s = q.size, g = (x, y) => (q.get(x, y) ? 1 : 0);
    let f = 0; for (const [x, y] of [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]].reverse()) f = f << 1 | g(x, y);
    f ^= 0x5412; const mask = f >> 10 & 7, level = f >> 13;
    const fixed = (x, y) => (x < 9 && y < 9) || (x >= s - 8 && y < 9) || (x < 9 && y >= s - 8) || x === 6 || y === 6 || (q.version > 1 && Math.abs(x - (s - 7)) < 3 && Math.abs(y - (s - 7)) < 3);
    const bits = []; let up = true;
    for (let r = s - 1; r > 0; r -= 2) { if (r === 6) r = 5; for (let i = 0; i < s; i++) for (const x of [r, r - 1]) { const y = up ? s - 1 - i : i; if (!fixed(x, y)) bits.push(g(x, y) ^ (M[mask](x, y) === 0 ? 1 : 0)); } up = !up; }
    const w = []; for (let i = 0; i + 8 <= bits.length; i += 8) w.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    const E = [], L = []; for (let i = 0, x = 1; i < 255; i++) { E[i] = x; L[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
    const mul = (a, b) => (a && b ? E[(L[a] + L[b]) % 255] : 0), ec = [0, 10, 16, 26][q.version];
    let clean = true; for (let i = 0; i < ec; i++) { let v = 0; for (const c of w) v = mul(v, E[i]) ^ c; if (v) clean = false; }
    const len = (w[0] & 15) << 4 | w[1] >> 4; let str = ''; for (let i = 0; i < len; i++) str += String.fromCharCode((w[1 + i] & 15) << 4 | w[2 + i] >> 4);
    return { str, clean, level, mode: w[0] >> 4 };
  };
  let all = true;
  for (const s of ['http://192.168.1.20:8470/K7QF', 'http://10.0.0.5:8470/ABCD', 'http://172.31.255.254:65535/ZZ99', 'hi', 'http://my-pc:8470/2222']) { const r = readBack(QR.encode(s, 'M')); if (r.str !== s || !r.clean || r.level !== 0 || r.mode !== 4) { all = false; console.log('   ', s, r); } }
  ok(all, 'links read back exactly, with correct error-correction words');
  // fingerprints of codes that jsQR read correctly from a picture (2026-12-31), one per block layout
  const print = (s, l) => { const q = QR.encode(s, l); let b = ''; for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) b += q.get(x, y) ? 1 : 0; return crypto.createHash('sha1').update(b).digest('hex').slice(0, 10); };
  const GOLD = { L1: '23715515fc', L11: 'f57d920e98', L26: '7d2b9cb8de', L47: 'c51c57c95d', L72: '5e9fe3ffe6', L100: '4ba4f72def', L128: '5dc514837a', M1: '8181538c9f', M8: '37522d55db', M20: 'fe3c2f9966', M36: 'fbb6d26462', M56: '0608017f36', M78: 'baf58c7f2b', M100: 'df05f47f08', M116: 'e1a661b63f', Q1: '8df331cf07', Q5: 'e4ef75c1d6', Q14: '28d585c72a', Q26: 'd79739a308', Q40: '1fc02a07f6', Q54: '728753b99f', Q68: 'e7ad1b6fa3', Q80: '6f5ff8aec8', Q102: '2f1e9255c9', Q124: '3026347f25', H1: 'fd716e5fbc', H8: '1e874da56a', H18: '9e4751df69', H28: '0b752946d9', H38: '5f97131300', H52: 'f433bd8e3e', H58: '072e3a9207', H78: '4fe0d387ea', H92: '861447ef4c' };
  ok(Object.keys(GOLD).length >= 8 && Object.entries(GOLD).every(([k, v]) => print('http://' + 'pixel-horde/'.repeat(12).slice(0, +k.slice(1)), k[0]) === v), 'same codes as the ones an independent decoder has read (all levels, versions up to 10)');
  let threw = false; try { QR.encode('x'.repeat(300), 'M'); } catch { threw = true; } ok(threw, 'a text that does not fit is an error, not a broken code');
}

// ============================================================ addresses
{
  const v4 = (address, mac, netmask = '255.255.255.0') => [{ family: 'IPv4', address, mac, netmask, internal: false }];
  const win = { 'vEthernet (WSL)': v4('172.28.0.1', '00:15:5d:01:02:03'), 'VirtualBox Host-Only Network': v4('192.168.56.1', '0a:00:27:00:00:0a'), 'NordLynx': v4('10.5.0.2', '00:00:00:00:00:00', '255.255.255.255'), 'Wi-Fi': v4('192.168.1.20', 'a4:b1:c1:11:22:33'), Ethernet: v4('169.254.9.9', 'a4:b1:c1:11:22:34'), lo: [{ family: 'IPv4', address: '127.0.0.1', internal: true }] };
  ok(rank(win, '10.5.0.2')[0].ip === '192.168.1.20', 'a PC with WSL, VirtualBox and a VPN: the Wi-Fi address is chosen');
  ok(rank({ eth0: v4('10.0.0.7', 'a4:00:00:00:00:01'), eth1: v4('10.9.0.7', 'a4:00:00:00:00:02') }, '10.9.0.7')[0].ip === '10.9.0.7', 'two real networks: the one with the router is chosen');
}

// ============================================================ (b) the program
console.log('(b) the program');
const raw = (port, text, ip = '127.0.0.1') => new Promise((res) => { // one HTTP request exactly as written, no client-side tidying
  const s = net.connect(port, ip); let d = ''; s.on('data', (b) => { d += b.toString('latin1'); }); s.on('close', () => res(d)); s.on('error', () => res(d)); s.write(text); setTimeout(() => s.destroy(), 1500).unref();
});
const get = (port, p, host = 'localhost:' + port) => raw(port, `GET ${p} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`);
const status = (r) => +(/^HTTP\/1\.1 (\d+)/.exec(r) || [])[1];
// a WebSocket client with nothing hidden: it can also send broken frames
function ws(port, p, { host = '127.0.0.1:' + port, origin = 'http://' + host, headers = '' } = {}) {
  const c = { got: [], code: null, status: 0, open: false, pongs: [], headers: '' }; let b = Buffer.alloc(0);
  const s = c.sock = net.connect(port, '127.0.0.1');
  s.write(`GET ${p} HTTP/1.1\r\nHost: ${host}\r\nUpgrade: websocket\r\nConnection: keep-alive, Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${origin === null ? '' : 'Origin: ' + origin + '\r\n'}${headers}\r\n`);
  s.on('error', () => {}); s.on('close', () => { c.open = false; c.ended = true; });
  s.on('data', (d) => {
    b = Buffer.concat([b, d]);
    if (!c.status) { const i = b.indexOf('\r\n\r\n'); if (i < 0) return; c.headers = b.subarray(0, i).toString(); c.status = status(c.headers); c.open = c.status === 101; b = b.subarray(i + 4); }
    while (b.length >= 2) { let n = b[1] & 127, at = 2; if (n === 126) { n = b.readUInt16BE(2); at = 4; } else if (n === 127) { n = Number(b.readBigUInt64BE(2)); at = 10; } if (b.length < at + n) return; const op = b[0] & 15, p = b.subarray(at, at + n); b = b.subarray(at + n); if (op === 1) c.got.push(p.toString()); else if (op === 8) c.code = p.length ? p.readUInt16BE(0) : 0; else if (op === 10) c.pongs.push(p.toString()); }
  });
  c.frame = (op, data, { fin = true, mask = true, claim } = {}) => { data = Buffer.from(data); const n = claim ?? data.length, h = n < 126 ? Buffer.from([0, n]) : n < 65536 ? Buffer.from([0, 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0, 127]), (() => { const x = Buffer.alloc(8); x.writeBigUInt64BE(BigInt(n)); return x; })()]); h[0] = (fin ? 128 : 0) | op; if (mask) { h[1] |= 128; const k = crypto.randomBytes(4); data = Buffer.concat([k, data.map((v, i) => v ^ k[i & 3])]); } s.write(Buffer.concat([h, data])); };
  c.send = (x) => c.frame(1, typeof x === 'string' ? x : JSON.stringify(x));
  c.json = () => c.got.filter((x) => x[0] === '{').map((x) => JSON.parse(x));
  c.end = () => s.destroy();
  return c;
}
{
  const logs = [], tv = await start({ port: 21000 + process.pid % 20000, bind: '127.0.0.1', host: '192.168.7.7', log: (s) => logs.push(s) }), P = tv.port, lan = '192.168.7.7:' + P;
  // ---------- files ----------
  const page = await get(P, '/');
  ok(status(page) === 200 && page.includes('/phones/tv.js') && page.includes('PIXEL HORDE'), 'this computer gets the game, with the phone script added');
  ok(!fs.readFileSync(ROOT + '/index.html', 'utf8').includes('phones/tv.js"'), 'the game file itself does not load it: opened any other way nothing changes');
  const ph = await get(P, '/', lan);
  ok(status(ph) === 200 && ph.includes('phone.js') && !ph.includes('phones/tv.js'), 'the network gets the phone page at the short address');
  ok(status(await get(P, '/' + tv.code, lan)) === 200 && status(await get(P, '/phone.js', lan)) === 200 && status(await get(P, '/phone.css', lan)) === 200, 'the QR link and its files load');
  ok(/content-security-policy: default-src 'none'; script-src 'self'/i.test(ph) && /x-content-type-options: nosniff/i.test(ph), 'the phone page only runs its own script');
  let leak = 0;
  for (const p of ['/index.html', '/net.js', '/phones/tv.js', '/tv-key']) if (status(await get(P, p, lan)) !== 404) leak++;
  ok(!leak, 'the game, its script and its key are not served to the network');
  for (const p of ['/../package.json', '/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/phones/../README.md', '//etc/passwd', '/phones/server.mjs', '/.git/config', '/play-tv.mjs', '/phone.js/../../README.md', '/..\\..\\windows\\win.ini', '/index.html%00.txt', '/__proto__', '/constructor', '/phone.js%2f', '/README.md', 'http://localhost/etc/passwd']) for (const h of ['localhost:' + P, lan]) if (status(await get(P, p, h)) === 200) { leak++; console.log('    leaked', p); }
  ok(!leak, 'no path outside the list is served (from this computer or from the network)');
  ok(status(await get(P, '/', 'evil.example:' + P)) === 421 && status(await get(P, '/tv-key', 'evil.example:' + P)) === 421, 'a page that points its own name at this computer is refused (DNS rebinding)');
  ok(status(await raw(P, `POST / HTTP/1.1\r\nHost: localhost:${P}\r\nContent-Length: 2\r\nConnection: close\r\n\r\nhi`)) === 405, 'only reading is allowed');
  ok(status(await raw(P, 'rubbish\r\n\r\n')) === 400, 'rubbish instead of HTTP gets an error, not a crash');

  // ---------- who may be the game ----------
  const key = (await get(P, '/tv-key')).split('\r\n\r\n')[1].trim(), k = '/tv?k=' + encodeURIComponent(key);
  const forged = [ws(P, '/tv?k=nope'), ws(P, k, { host: lan }), ws(P, k, { origin: 'http://evil.example' }), ws(P, k, { origin: null }), ws(P, '/tv')];
  await until(() => forged.every((c) => c.status));
  ok(forged.every((c) => c.status === 403), 'nobody can pose as the game: wrong key, from the network, from another site, without origin');
  const G = ws(P, k); await until(() => G.got.length);
  ok(G.status === 101 && /s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/.test(G.headers), 'the game connects (handshake answer from RFC 6455)');
  ok(G.json()[0].link === `http://${lan}/${tv.code}`, 'and learns the link for the QR code');

  // ---------- phones ----------
  const pad = (q = '', o) => ws(P, '/pad?c=' + tv.code + q, o);
  const wrong = [ws(P, '/pad?c=XXXX'), ws(P, '/pad'), pad('', { origin: 'http://evil.example' })]; await until(() => wrong.every((c) => c.code !== null || c.status === 403));
  ok(wrong[0].code === 4401 && wrong[1].code === 4401 && wrong[2].status === 403 && !G.json().some((m) => m.t === 'on'), 'no code, a wrong code or another site: refused, the game never hears of it');
  const a = pad('&l=es&k=3', { host: lan }); await until(() => a.got.length && G.json().some((m) => m.t === 'on'));
  const tok = a.json()[0].t, on = G.json().find((m) => m.t === 'on');
  ok(tok.length >= 20 && on.id === 1 && on.l === 'es' && on.c === 3, 'the right code: in, with a private token');
  G.got.length = 0; a.send('m-100,7'); a.send('m0,0'); a.send('h'); await until(() => G.got.length >= 3);
  ok(G.got.join(' ') === '1m-100,7 1m0,0 1h', 'thumb moves arrive in order, 10 bytes each');
  // fragments with a ping in the middle, masked with changing keys
  G.got.length = 0; a.frame(1, 'm4', { fin: false }); a.frame(9, 'you there?'); a.frame(0, '2,', { fin: false }); a.frame(0, '-42'); await until(() => G.got.length);
  ok(G.got[0] === '1m42,-42' && a.pongs[0] === 'you there?', 'a message in three pieces with a ping between them');
  a.send('p123'); ok(await until(() => a.got.includes('p123')), 'the phone can measure its delay');
  // hostile text
  G.got.length = 0;
  for (const t of ['m999,-999', 'mNaN,1', 'm1,2,3', '<img src=x onerror=alert(1)>', '{"a":"<b>"}', '{"a":"__proto__"}', '{"a":"constructor"}', '{"t":"hi","session":"x"}', '{"a":"pick","d":1}', '{"a":"pick","d":1,"i":"2"}', '{"a":"pick","d":1,"i":99}', '{"a":"mode","d":7}', '{"a":', '[]', 'null', '{"a":"join","x":"<script>","id":3,"t":"off"}']) a.send(t);
  a.send('m1,1'); await until(() => G.got.includes('1m1,1'));
  ok(G.got.join('|') === '1m100,-100|{"t":"a","id":1,"a":"join"}|1m1,1', 'forged and broken messages: only clean numbers reach the game, never the phone\'s own text');
  const ab = pad(); await until(() => ab.got.length);
  ab.frame(1, 'x'.repeat(201)); const ac = pad(); await until(() => ac.got.length); ac.frame(1, 'x', { claim: 2 ** 40 });
  const ad = pad(); await until(() => ad.got.length); ad.frame(1, 'y'.repeat(150), { fin: false }); ad.frame(0, 'y'.repeat(150));
  await until(() => ab.code && ac.code && ad.code); ok(ab.code === 1009 && ac.code === 1009 && ad.code === 1009, 'oversize messages (one frame, a lying header, many pieces) are cut off unread');
  const bf = [pad(), pad(), pad(), pad()]; await until(() => bf.every((c) => c.got.length));
  bf[0].frame(1, 'hi', { mask: false }); bf[1].frame(3, 'hi'); bf[2].frame(1, Buffer.from([0xc3, 0x28])); bf[3].frame(0, 'hi'); await until(() => bf.every((c) => c.code));
  ok(bf.map((c) => c.code).join() === '1002,1002,1007,1002', 'unmasked, unknown, not-text and out-of-order frames end the connection');
  // the same phone again: same seat, the old line is dropped
  G.got.length = 0; const a2 = pad('&t=' + tok); await until(() => a2.got.length && a.code !== null); await sleep(30);
  ok(a.code === 4409 && G.json().some((m) => m.t === 'on' && m.id === 1) && !G.json().some((m) => m.t === 'off'), 'a phone that reconnects keeps its seat; two phones never share one');
  const b1 = pad('&t=' + 'A'.repeat(22)); await until(() => b1.got.length); ok(b1.json()[0].t !== 'A'.repeat(22) && [...tv.seats.values()].find((s) => s.token === b1.json()[0].t).id !== 1, 'an invented token gets a new seat, not somebody else\'s');
  // the game answers one phone only; words in it travel as data
  G.send({ t: 'v', id: 1, v: { v: 'play', p: 1 } }); ok(await until(() => a2.json().some((m) => m.v === 'play')) && !b1.json().some((m) => m.v === 'play'), 'what the game shows goes to the right phone');
  a2.send('m1,1'); a2.end(); ok(await until(() => G.json().some((m) => m.t === 'off' && m.id === 1)), 'a phone whose line closes is reported at once');
  // flood: the line holds and the game is spared
  const f = pad('&t=' + tok); await until(() => f.got.length); G.got.length = 0; for (let i = 0; i < 400; i++) f.send('m1,' + (i % 100)); await sleep(150);
  const through = G.got.length; ok(through >= 100 && through <= 175 && f.open, `400 messages at once: ${through} passed, the phone stays`);
  for (let i = 0; i < 400; i++) f.send('m2,1'); ok(await until(() => f.code === 4408), 'a phone that never stops flooding is cut off');
  // seats
  G.send({ t: 'held', ids: [1] }); await sleep(30); b1.end(); await sleep(30);
  const many = []; for (let i = 0; i < SEATS + 1; i++) { many.push(pad()); await until(() => many[i].got.length || many[i].code); }
  ok(many.filter((c) => !c.code).length === SEATS - 1 && many[SEATS].code === 4403 && many[SEATS - 1].code === 4403 && tv.seats.get(1).token === tok, `at most ${SEATS} phones; the seat of an absent hero is never given to a stranger`);
  many.forEach((c) => c.end()); await sleep(40);
  // guessing codes
  let last; for (let i = 0; i < 12; i++) { last = ws(P, '/pad?c=AAA' + 'BCDEFGHJKLMN'[i]); await until(() => last.code); }
  const right = pad(); await until(() => right.code || right.got.length); ok(last.code === 4429 && right.code === 4429, 'guessing codes: ten tries a minute, then even the right one waits');
  const G2 = ws(P, k); await until(() => G2.got.length && G.code); ok(G.code === 4409 && G2.open, 'the game opened twice: the newest tab plays');
  const idle = []; for (let i = 0; i < 100; i++) idle.push(net.connect(P, '127.0.0.1').on('error', () => {})); await sleep(150);
  G2.frame(9, 'alive'); ok(await until(() => G2.pongs.includes('alive')) && idle.filter((s) => s.destroyed || s.readyState === 'closed').length >= 15, 'a hundred idle connections: the surplus is dropped, the game is unaffected');
  idle.forEach((s) => s.destroy()); G2.end(); await tv.stop();
  // the port is taken
  const x = await start({ port: P, bind: '127.0.0.1', host: '1.1.1.1' }), y = await start({ port: P, bind: '127.0.0.1', host: '1.1.1.1' }); ok(y.port === P + 1, 'port in use: the next one is taken'); await x.stop(); await y.stop();
}

// ============================================================ (c) in the game
console.log('(c) in the game');
function table({ pads = 0, search = '' } = {}) {
  const g = boot(7); for (let i = 0; i < pads; i++) g.addPad();
  for (const f of ['qr.js', 'tv.js']) vm.runInContext(fs.readFileSync(ROOT + '/phones/' + f, 'utf8'), g.ctx, { filename: f });
  const T = { g, t: 1000, seen: {}, live: new Set(), mute: new Set(), x: {} }, PH = g.ev('PHONES');
  T.G = g.G; PH._clock(() => T.t);
  PH._wire((s) => { const m = JSON.parse(s); if (m.t === 'v') { if (m.v.v !== 'spr') T.seen[m.id] = m.v; } else if (m.t === 'held') T.held = m.ids; });
  T.rx = (m) => PH._receive(typeof m === 'string' ? m : JSON.stringify(m));
  T.rx({ t: 'hi', session: 's1', code: 'K7QF', addr: '192.168.1.20:8470', link: 'http://192.168.1.20:8470/K7QF' });
  T.on = (id, l = 'en') => { T.live.add(id); T.mute.delete(id); T.x[id] = [0, 0]; T.rx({ t: 'on', id, l, c: -1 }); };
  T.off = (id) => { T.live.delete(id); T.rx({ t: 'off', id }); };
  T.act = (id, a, d, i) => T.rx({ t: 'a', id, a, d, i });
  T.step = (s = 1 / 60) => { // time passes: phones repeat themselves, the game updates and draws
    for (let k = Math.round(s * 60); k > 0; k--) { T.t += 1000 / 60; if (Math.floor(T.t / 100) !== Math.floor((T.t - 1000 / 60) / 100)) for (const id of T.live) if (!T.mute.has(id)) T.rx(id + 'm' + T.x[id][0] + ',' + T.x[id][1]); for (const p of T.G.players) if (T.safe && !p.dead) p.hp = p.maxhp; g.step(1 / 60); g.render(); }
  };
  T.move = (id, x, y) => { T.x[id] = [x, y]; T.rx(id + 'm' + x + ',' + y); };
  T.join = (...ids) => { for (const id of ids) { T.on(id); T.act(id, 'join'); T.step(0.1); } };
  T.hero = (id) => T.G.players.find((p) => p.padIndex === 'phone' + id);
  return T;
}
{ // ---------- the party ----------
  const T = table({ pads: 1 }); T.step(0.1); T.on(1); T.step(0.1);
  ok(T.seen[1].v === 'join' && T.G.state === 'title', 'a phone that has only connected is not in the game yet');
  T.act(1, 'join'); T.step(0.1); ok(T.G.state === 'modesel' && T.hero(1) && T.seen[1].v === 'menu' && T.seen[1].p === 1, 'its tap joins it');
  T.join(2, 3, 4); ok(T.G.players.length === 4 && new Set(T.G.players.map((p) => p.col)).size === 4, 'four phones, four heroes, four colours');
  T.g.press(0, 0); T.step(0.05); T.g.release(0, 0); T.step(0.05); ok(T.G.players.length === 4 && !T.G.players.some((p) => p.padIndex === 0) && T.G.state === 'modesel', 'a gamepad cannot be the fifth');
  T.on(5); T.act(5, 'join'); T.step(0.2); ok(T.G.players.length === 4 && T.seen[5].v === 'join' && T.seen[5].full === 1, 'nor a fifth phone: it is told the party is full');
  T.act(4, 'leave'); T.step(0.1); T.g.press(0, 0); T.step(0.05); T.g.release(0, 0); T.step(0.05); ok(T.G.players.length === 4 && T.G.players[3].padIndex === 0 && T.seen[4].full === 1, 'a phone leaves the lobby, the gamepad takes the place: mixed party');
  T.act(2, 'col', undefined, T.G.players[0].col); T.step(0.05); const c0 = T.hero(2).col; T.act(2, 'col', undefined, 6); T.step(0.05); ok(c0 === 1 && T.hero(2).col === 6 && T.seen[2].i === 6, 'colours: a worn one is refused, a free one is taken');
  T.act(3, 'mode', 1); T.act(3, 'boss', 1); T.act(3, 'boss', 1); T.step(0.3); ok(T.G.modeSel === 1 && T.G.rushStart === 3 && T.seen[1].mode === 1 && T.seen[1].bossOf > 20, 'three quick taps between two frames: none is lost'); T.act(3, 'boss', -1); T.step(0.1);
  T.act(3, 'mode', -1); T.act(3, 'mode', -1); T.step(0.2); T.act(5, 'start'); T.step(0.1); ok(T.G.state === 'modesel', 'a phone that is not in the party cannot start it'); T.act(1, 'start'); T.step(0.1); ok(T.G.state === 'play' && T.G.mode === 'classic' && T.G.players.length === 4, 'START starts the run with everybody');
  ok(T.held.join() === '1,2,3', 'the program is told which seats hold a hero');
  T.move(1, 100, 0); const x0 = T.hero(1).x; T.step(0.2); ok(T.hero(1).x > x0 + 8, 'a thumb moves its hero'); T.move(1, 0, 0); T.step(); ok(!T.hero(1).moving, 'and lets go in the next frame');
  T.act(2, 'pause'); T.step(0.1); ok(T.G.state === 'paused' && T.seen[3].v === 'paused', 'pause from a phone'); T.act(3, 'resume'); T.step(0.1); ok(T.G.state === 'play', 'and on again');
}
{ // ---------- cards ----------
  const T = table(); T.join(1); T.act(1, 'start'); T.step(0.1); T.on(2, 'es'); T.act(2, 'join'); T.step(0.1); T.safe = true;
  ok(T.G.players.length === 2 && T.seen[2].v === 'play', 'joining in the middle of a run'); T.G.waveState = 'inter'; T.G.waveT = -99; T.g.ev('grantLevels')(1); T.step(1 / 30); const D = T.seen[1], E = T.seen[2];
  ok(D.v === 'draft' && D.cards.length === T.G.levelupPicks[0].offers.length && D.cards.every((c) => c.n && c.t && c.c), 'a draft: every card with its name, text and colour'); ok(E.title !== D.title && E.cards[0].n !== D.cards[0].n, 'the other phone reads it in Spanish');
  T.act(1, 'pick', D.d, 0); T.step(0.1); ok(!T.G.players[0].school, 'a card cannot be taken the instant it appears'); T.act(2, 'sel', E.d, 2); T.step(0.1); ok(T.G.levelupPicks[1].sel === 2, 'touching a card moves the highlight on the TV');
  const want = T.G.levelupPicks[0].offers[0].id; T.step(0.5); ok(T.G.players[0].school === want && T.seen[1].v === 'draft' && T.seen[1].d !== D.d, 'the tap was kept: the path is taken, its spells are next');
  T.act(1, 'pick', D.d, 1); T.step(0.8); ok(T.G.levelupPicks && !T.G.levelupPicks[0].done, 'a late tap meant for the old cards takes nothing'); T.act(1, 'pick', T.seen[1].d, 1); T.step(0.1); ok(T.seen[1].v === 'wait' && T.seen[1].got && T.seen[1].wait.join() === '2', 'chosen: the phone shows what, and who everybody waits for');
  // the other phone dies in the middle of the choice
  T.off(2); T.step(13); ok(T.G.state === 'levelup', 'the path is a big choice: an absent phone gets a moment'); T.step(16); ok(T.G.state === 'play' && T.G.players[1].school, 'but the draft does not wait for it for ever');
  // everybody away: nobody is waiting, nothing is chosen for them
  const U = table(); U.join(1); U.act(1, 'start'); U.step(0.1); U.safe = true; U.g.ev('grantLevels')(1); U.step(0.1); U.off(1); U.step(60); ok(U.G.state === 'levelup' && !U.G.players[0].school, 'playing alone, a phone call never chooses for you'); U.on(1); U.step(0.2); ok(U.seen[1].v === 'draft', 'the cards are still there afterwards');
}
{ // ---------- a phone goes away in a fight ----------
  const T = table(); T.join(1, 2); T.act(1, 'start'); T.step(0.1); T.safe = true; T.G.players.forEach((p) => { p.school = 'destro'; }); /* or the first wave opens with the path cards */ T.move(1, 100, 0); T.move(2, 0, 100); T.step(0.1); const h = T.hero(2);
  T.mute.add(2); T.step(0.4); ok(h.moving, 'a hiccup of 0.4 s goes unnoticed'); T.step(0.1); ok(!h.moving, 'half a second of silence: the hero stands still'); T.mute.delete(2); T.step(0.15); ok(h.moving && !h.away, 'and walks on when the thumb is heard again');
  T.mute.add(2); T.rx('2h'); T.step(); ok(!h.moving, 'a locked screen stops the hero in the next frame'); T.step(1.3); ok(!h.away, 'it is not safe at once: letting go is no dodge'); T.step(0.4); ok(h.away, 'after 1.5 s the ward closes');
  T.safe = false; h.invuln = 0; const hp = h.hp; T.step(1 / 60); T.g.ev('bossHit')(h, 0.5); T.g.ev('hurtPlayer')(h, 50); ok(h.hp === hp, 'behind the ward nothing hurts it'); T.safe = true;
  const shots = T.G.bullets.filter((b) => b.owner === h).length; for (const id in h.weapons) h.weapons[id].t = 0; T.g.ev('spawnEnemy')('chaser', h.x + 30, h.y, 1); T.step(0.2); ok(T.G.bullets.filter((b) => b.owner === h).length <= shots, 'nor does it fight');
  const q = T.hero(1); T.G.players[0].x = h.x; T.G.players[0].y = h.y; T.mute.add(2); T.g.ev('killPlayer')(q); ok(q.dead, '(its friend falls beside it)'); T.step(2); ok(q.dead && T.G.state === 'paused', 'it cannot raise anybody; with nobody left who plays, the game pauses instead of ending');
  T.mute.delete(2); T.on(2); T.step(0.1); ok(T.seen[2].v === 'paused', 'the phone is back'); T.act(2, 'resume'); T.step(0.1); ok(T.G.state === 'play' && !h.away && T.hero(2) === h, 'same phone, same hero, playing again');
  q.dead = false; q.hp = 99; T.step(0.1); T.off(2); T.step(2); ok(!h.away, 'a second time in the same wave the ward takes longer'); T.step(1.2); ok(h.away, '(3 s)'); T.on(2); T.step(0.1); ok(!h.away && h.invuln <= 1.1, 'coming back opens it');
  // the run is over while a phone is gone
  const V = table(); V.join(1, 2); V.act(1, 'start'); V.step(0.1); V.off(2); V.step(1); for (const p of V.G.players.slice()) V.g.ev('killPlayer')(p); V.step(0.1); ok(V.G.state === 'gameover' && V.seen[1].v === 'over', 'game over'); V.step(31); V.act(1, 'again'); V.step(0.1); ok(V.G.state === 'play' && V.G.players.length === 1, 'the next run starts without a phone that is long gone');
}
{ // ---------- a hero changes hands ----------
  const T = table(); T.join(1, 2, 3, 4); T.act(1, 'start'); T.step(0.1); T.safe = true; T.G.players.forEach((p) => { p.school = 'destro'; }); T.G.enemies.length = 0; T.G.waveT = -1e9; /* no horde: the kill count is the proof */ const h = T.hero(3); h.kills = 77; T.off(3); T.step(5); T.on(5); T.step(0.1);
  ok(T.seen[5].full === 1 && !T.seen[5].claims.length, 'a phone away for five seconds: nobody can have its hero'); T.act(5, 'claim', undefined, 2); T.step(0.1); ok(T.hero(3) === h, 'not even by asking'); T.step(6); ok(T.seen[5].claims[0].i === 2, 'after ten, a waiting phone may offer to take over'); T.act(5, 'claim', undefined, 0); T.step(0.1); ok(T.hero(1) && !T.hero(5), 'but never the hero of somebody who is playing');
  T.act(5, 'claim', undefined, 2); T.step(0.1); ok(T.hero(5) === h && h.kills === 77 && T.seen[5].v === 'play', 'it takes over the hero with everything it has'); T.on(3); T.step(0.1); ok(!T.hero(3) && T.seen[3].v === 'join' && T.seen[3].lost === 1 && T.seen[3].full === 1, 'the first phone comes back and is told so');
  T.move(5, -100, 0); T.move(3, 100, 0); T.step(0.1); ok(h.faceX < 0, 'only the new phone moves it'); T.act(5, 'leave'); T.step(0.1); ok(T.seen[5].v === 'join' && T.seen[3].claims.length === 1, 'leaving on purpose frees the hero at once'); T.act(3, 'claim', undefined, 2); T.step(0.1); ok(T.hero(3) === h && T.seen[3].v === 'play', 'and its first owner can have it back');
  // the program was restarted: numbers start again at 1, but they are other phones now
  T.rx({ t: 'hi', session: 's2', code: 'ABCD', addr: '192.168.1.20:8470', link: 'http://192.168.1.20:8470/ABCD' }); T.on(1); T.step(0.1); ok(!T.hero(1) && T.seen[1].v === 'join' && T.seen[1].claims.length === 4, 'after a restart of the program nobody is handed a stranger\'s hero');
}
console.log(bad ? `\n${bad} of ${n} FAILED` : `\nALL ${n} PASS`);
process.exit(bad ? 1 : 0);
