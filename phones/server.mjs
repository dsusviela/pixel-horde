// The program behind play-tv.mjs: serves the game to THIS computer and the
// phone page to the home network, and passes thumbs from the phones to the game.
//
//   /      from this computer: the game.  From the network: the phone page.
//   /tv    WebSocket for the game page. This computer only.
//   /pad   WebSocket for a phone. Needs the code that the QR link carries.
//
// Phone -> server   "m<x>,<y>"   thumb, -100..100 each   (sent on change + heartbeat)
//                   "h"          page hidden: let go of the stick, I am away
//                   "p<n>"       how long is the trip? answered with the same text
//                   {"a":...}    a button press, see ACTS
// Server -> game    "<id>m<x>,<y>"  "<id>h"  {"t":"on"|"off"|"a"|"hi"|...}
// Game -> server    {"t":"v","id":n,"v":{...}}  what phone n should show
// Everything the game receives is rebuilt here from checked numbers: no text
// typed or forged on a phone ever reaches the game page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { accept, refuse } from './ws.mjs';
import { addresses, ownIPs } from './lan.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
// The only files that can ever be sent. tv: this computer only.
const FILES = {
  '/index.html': { f: 'index.html', type: 'text/html; charset=utf-8', tv: 1, game: 1 },
  '/net.js': { f: 'net.js', type: 'text/javascript; charset=utf-8', tv: 1 },
  '/phones/qr.js': { f: 'phones/qr.js', type: 'text/javascript; charset=utf-8', tv: 1 },
  '/phones/tv.js': { f: 'phones/tv.js', type: 'text/javascript; charset=utf-8', tv: 1 },
  '/phone': { f: 'phones/phone.html', type: 'text/html; charset=utf-8' },
  '/phone.css': { f: 'phones/phone.css', type: 'text/css; charset=utf-8' },
  '/phone.js': { f: 'phones/phone.js', type: 'text/javascript; charset=utf-8' },
  '/awake.js': { f: 'phones/awake.js', type: 'text/javascript; charset=utf-8' }
};
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
export const SEATS = 8;          // four play; a few more may wait or take over a lost hero
const PER_IP = 12, SOCKETS = 80; // open connections: one device, everybody
const RATE = 90, BURST = 150;    // messages per second from one phone (the page sends at most 60)
const QUIET_MS = 5000;           // a phone this silent is gone
const TRIES = 10, TRY_MS = 60000; // wrong codes per device per minute
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const step = (m) => m.d === 1 || m.d === -1;
const ACTS = { // name -> check; only the numbers d and i travel on
  join: () => true, leave: () => true, pause: () => true, resume: () => true, start: () => true,
  again: () => true, title: () => true, skip: () => true,
  mode: step, boss: step, claim: (m) => int(m.i, 0, 3), col: (m) => int(m.i, 0, 15),
  pick: (m) => int(m.d, 0, 1e9) && int(m.i, 0, 31), sel: (m) => int(m.d, 0, 1e9) && int(m.i, 0, 31),
  lang: (m) => m.i === 0 || m.i === 1
};
const pickCode = () => Array.from(crypto.randomBytes(4), (b) => LETTERS[b % 32]).join('');
const same = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };
const isLoop = (ip) => /^(::ffff:)?127\./.test(ip || '') || ip === '::1';

export async function start({ port = 8470, host = null, code = pickCode(), bind = '0.0.0.0', log = () => {}, tries = 20 } = {}) {
  const key = crypto.randomBytes(18).toString('base64url'); // the game page's own pass
  const seats = new Map();   // id -> {id, token, ws, lang, col, seen, tokens, at, held}
  const bad = new Map();     // ip -> {n, t}
  const perIp = new Map();
  let tv = null, everTv = false, list = [], best = null;
  const session = crypto.randomBytes(6).toString('hex');

  async function findAddress() {
    list = await addresses();
    const b = host || (list[0] && list[0].score > -100 ? list[0].ip : null) || (list[0] && list[0].ip) || '127.0.0.1';
    if (b !== best) { best = b; if (tv) tv.send(hello()); }
  }
  const PORT = () => server.address().port;
  const hello = () => JSON.stringify({ t: 'hi', session, code, addr: best + ':' + PORT(), link: `http://${best}:${PORT()}/${code}` });

  // A page somewhere on the internet can point its own name at this computer
  // (DNS rebinding). Only our own addresses are accepted as the Host.
  function hostOk(h, loopOnly) {
    const m = /^([A-Za-z0-9.-]{1,253}):(\d{1,5})$/.exec(h || '');
    const name = m ? m[1].toLowerCase() : (h || '').toLowerCase(), p = m ? +m[2] : 80;
    if (p !== PORT()) return false;
    if (name === 'localhost' || /^127\.\d+\.\d+\.\d+$/.test(name)) return true;
    return !loopOnly && (name === String(host || '').toLowerCase() || ownIPs().has(name));
  }

  function headers(type, extra) {
    return { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY', 'Cross-Origin-Resource-Policy': 'same-origin', ...extra };
  }
  function onRequest(req, res) {
    const no = (n) => { res.writeHead(n, headers('text/plain; charset=utf-8')); res.end(http.STATUS_CODES[n] + '\n'); };
    if (req.method !== 'GET' && req.method !== 'HEAD') return no(405);
    const loop = isLoop(req.socket.remoteAddress);
    if (!hostOk(req.headers.host, false)) return no(421);
    // No decoding, no normalising, no joining of paths: the text either is one
    // of the names above or it is nothing. "/../x" and "/%2e%2e/x" are nothing.
    let p = req.url.split('?')[0];
    const local = loop && hostOk(req.headers.host, true);
    if (p === '/') p = local ? '/index.html' : '/phone';
    else if (/^\/[A-Za-z0-9]{4}$/.test(p)) p = '/phone'; // the QR link; the code is checked on /pad
    if (p === '/tv-key') {
      if (!local) return no(404);
      res.writeHead(200, headers('text/plain', { 'Content-Length': key.length })); res.end(key); return;
    }
    const e = Object.hasOwn(FILES, p) ? FILES[p] : null;
    if (!e || (e.tv && !local)) return no(404);
    fs.readFile(path.join(ROOT, e.f), (err, buf) => {
      if (err) return no(500);
      const extra = {};
      if (e.game) buf = Buffer.from(buf.toString('utf8').replace(/<\/body>\s*<\/html>\s*$/, '<script src="/phones/qr.js"></script>\n<script src="/phones/tv.js"></script>\n</body>\n</html>\n'));
      else if (!e.tv) extra['Content-Security-Policy'] = `default-src 'none'; script-src 'self'; style-src 'self'; img-src data:; media-src data:; connect-src 'self' ws://${req.headers.host}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
      extra['Content-Length'] = buf.length;
      res.writeHead(200, headers(e.type, extra));
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }

  const server = http.createServer({ maxHeaderSize: 8192, headersTimeout: 8000, requestTimeout: 12000, keepAliveTimeout: 5000, connectionsCheckingInterval: 4000 }, onRequest);
  server.maxConnections = SOCKETS;
  server.on('connection', (s) => {
    s.on('error', () => {});
    const ip = s.remoteAddress || '?';
    if (isLoop(ip)) return;
    const n = (perIp.get(ip) || 0) + 1;
    if (n > PER_IP) return s.destroy();
    perIp.set(ip, n);
    s.on('close', () => { const k = perIp.get(ip) - 1; if (k > 0) perIp.set(ip, k); else perIp.delete(ip); });
  });
  server.on('clientError', (e, s) => { if (s.writable) refuse(s, 400, 'Bad Request'); else s.destroy(); });
  server.on('upgrade', (req, socket, head) => {
    let u;
    try { u = new URL(req.url, 'http://x'); } catch { return refuse(socket, 400, 'Bad Request'); }
    const o = req.headers.origin;
    if (!hostOk(req.headers.host, false) || o !== 'http://' + req.headers.host) return refuse(socket, 403, 'Forbidden'); // another site's page
    if (u.pathname === '/tv') return onTv(req, socket, head, u);
    if (u.pathname === '/pad') return onPad(req, socket, head, u);
    refuse(socket, 404, 'Not Found');
  });

  // ---------- the game page ----------
  function onTv(req, socket, head, u) {
    // three locks: the connection itself comes from this computer, it was opened
    // under a local name, and it carries the pass that only a local page can read
    if (!isLoop(socket.remoteAddress) || !hostOk(req.headers.host, true) || !same(u.searchParams.get('k') || '', key)) {
      log('refused a connection that claimed to be the game (' + socket.remoteAddress + ')');
      return refuse(socket, 403, 'Forbidden');
    }
    const ws = accept(req, socket, head, { max: 65536, backlog: 1 << 20 });
    if (!ws) return;
    if (tv) tv.close(4409, 'another tab');
    tv = ws; everTv = true;
    ws.send(hello());
    for (const s of seats.values()) { s.held = 0; if (s.ws) ws.send(onMsg(s)); }
    ws.onclose = () => { if (tv === ws) { tv = null; for (const s of seats.values()) if (s.ws) s.ws.send('{"v":"notv"}'); } };
    ws.onmessage = (str) => {
      let m; try { m = JSON.parse(str); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (m.t === 'v') { const s = seats.get(m.id); if (s && s.ws && m.v) s.ws.send(JSON.stringify(m.v)); }
      else if (m.t === 'held' && Array.isArray(m.ids)) for (const s of seats.values()) s.held = m.ids.includes(s.id) ? 1 : 0;
    };
  }
  const onMsg = (s) => JSON.stringify({ t: 'on', id: s.id, l: s.lang, c: s.col });

  // ---------- phones ----------
  function seatFor(token) {
    if (token) for (const s of seats.values()) if (same(s.token, token)) return s;
    let id = 0;
    for (let i = 1; i <= SEATS && !id; i++) if (!seats.has(i)) id = i;
    if (!id) { // nobody loses a hero for this: only seats that are empty and hold none are reused
      const free = [...seats.values()].filter((s) => !s.ws && !s.held).sort((a, b) => a.seen - b.seen)[0];
      if (!free) return null;
      id = free.id; seats.delete(id);
      if (tv) tv.send(JSON.stringify({ t: 'free', id }));
    }
    const s = { id, token: crypto.randomBytes(16).toString('base64url'), ws: null, lang: 'en', col: -1, seen: Date.now(), tokens: BURST, at: Date.now(), over: 0, held: 0 };
    seats.set(id, s);
    return s;
  }
  function onPad(req, socket, head, u) {
    const ip = socket.remoteAddress, now = Date.now(), b = bad.get(ip);
    const ws = accept(req, socket, head, { max: 200, backlog: 65536 });
    if (!ws) return;
    // the page can only read a reason from a WebSocket close, not from an HTTP error
    if (b && now - b.t < TRY_MS && b.n >= TRIES) return ws.close(4429, 'wait');
    if (!same((u.searchParams.get('c') || '').toUpperCase(), code)) {
      if (b && now - b.t < TRY_MS) b.n++; else bad.set(ip, { n: 1, t: now });
      if (bad.size > 500) bad.delete(bad.keys().next().value);
      return ws.close(4401, 'code');
    }
    const s = seatFor((u.searchParams.get('t') || '').slice(0, 64));
    if (!s) return ws.close(4403, 'full');
    const old = s.ws;
    s.ws = ws; s.seen = s.at = now; s.tokens = BURST; s.over = 0;
    if (old) old.close(4409, 'newer'); // the same phone again (reload, or a dead line it gave up on)
    s.lang = u.searchParams.get('l') === 'es' ? 'es' : 'en';
    const c = u.searchParams.get('k'); s.col = /^\d$/.test(c || '') ? +c : -1;
    ws.send(JSON.stringify({ v: 'hi', t: s.token }));
    if (tv) tv.send(onMsg(s)); else ws.send('{"v":"notv"}');
    if (!old) log(`phone ${s.id} connected`);
    ws.onclose = () => {
      if (s.ws !== ws) return;
      s.ws = null; s.seen = Date.now();
      if (tv) tv.send(JSON.stringify({ t: 'off', id: s.id }));
      log(`phone ${s.id} lost`);
    };
    ws.onmessage = (str) => fromPhone(s, ws, str);
  }
  function fromPhone(s, ws, str) {
    const now = Date.now();
    s.tokens = Math.min(BURST, s.tokens + (now - s.at) * RATE / 1000); s.at = now;
    if (s.tokens < 1) { if (++s.over > 300) { log(`phone ${s.id} flooded the line: cut off`); ws.close(4408, 'flood'); } return; }
    s.tokens--; s.seen = now;
    let m = /^m(-?\d{1,3}),(-?\d{1,3})$/.exec(str);
    if (m) {
      const x = Math.max(-100, Math.min(100, +m[1])), y = Math.max(-100, Math.min(100, +m[2]));
      if (tv) tv.send(s.id + 'm' + x + ',' + y);
      return;
    }
    if (str === 'h') { if (tv) tv.send(s.id + 'h'); return; }
    if (/^p\d{1,12}$/.test(str)) { ws.send(str); return; }
    if (str[0] !== '{') return;
    try { m = JSON.parse(str); } catch { return; }
    if (!m || typeof m.a !== 'string' || !Object.hasOwn(ACTS, m.a) || !ACTS[m.a](m)) return;
    if (m.a === 'lang') s.lang = m.i ? 'es' : 'en';
    const out = { t: 'a', id: s.id, a: m.a };
    if (Number.isInteger(m.d)) out.d = m.d;
    if (Number.isInteger(m.i)) out.i = m.i;
    if (tv) tv.send(JSON.stringify(out));
  }
  const beat = setInterval(() => {
    const now = Date.now();
    for (const s of seats.values()) if (s.ws) { if (now - s.seen > QUIET_MS) s.ws.terminate(); else s.ws.send('k'); }
    for (const [ip, b] of bad) if (now - b.t > TRY_MS) bad.delete(ip);
  }, 1000);
  const look = setInterval(() => { findAddress().catch(() => {}); }, 10000); // Wi-Fi changed, laptop woke up
  beat.unref(); look.unref();

  // the usual port may be busy (the program is already open): take the next one
  for (let i = 0; ; i++) {
    try {
      await new Promise((ok, fail) => { server.once('error', fail); server.listen(port ? port + i : 0, bind, () => { server.off('error', fail); ok(); }); });
      break;
    } catch (e) { if ((e.code !== 'EADDRINUSE' && e.code !== 'EACCES') || i >= tries || !port) throw e; }
  }
  await findAddress();
  return {
    server, code, key, seats, get port() { return PORT(); }, get addr() { return best; }, get list() { return list; },
    get link() { return `http://${best}:${PORT()}/${code}`; }, get game() { return `http://127.0.0.1:${PORT()}/`; /* not "localhost": Windows tries IPv6 first and loses seconds */ },
    get tv() { return !!tv; }, get everTv() { return everTv; }, get phones() { return [...seats.values()].filter((s) => s.ws).length; },
    stop() { clearInterval(beat); clearInterval(look); if (tv) tv.terminate(); for (const s of seats.values()) if (s.ws) s.ws.terminate(); server.closeAllConnections(); return new Promise((r) => server.close(r)); }
  };
}
