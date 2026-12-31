// A real session on phones: the game page plus four emulated phones in
// Chromium, over the real program (phones/server.mjs), driven by real touch
// events: title -> scan -> draft -> wave 2 -> a phone drops and comes back ->
// game over -> boss rush -> a boss.
//
//   NODE_PATH=<folder with playwright> node tools/play-phones.mjs
//        [--shots DIR]   screenshots of both sides at every step
//        [--lag MS]      add this much delay each way, like a busy Wi-Fi
//        [--quick]       stop after the delay measurement
//
// Not a test-*.mjs on purpose: it needs Playwright + Chromium and minutes.
// Heroes are kept alive so the run gets where it is going; everything else is
// the game as shipped. Emulated phones find bugs; they say nothing about
// real Wi-Fi, a real TV's own delay, or how a thumb feels.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import { start } from '../phones/server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright'); // resolved through NODE_PATH
let jsQR = null; try { jsQR = createRequire(import.meta.url)('jsqr'); } catch {}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const SHOTS = arg('shots', ''), LAG = +arg('lag', 0), QUICK = process.argv.includes('--quick');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let bad = 0, unjudged = false;
const ok = (c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; return c; };

const tv = await start({ port: 20000 + process.pid % 20000, bind: '127.0.0.1', host: '192.168.1.20' }); // the address only appears in the picture; the emulated phones use their own route
// every phone has its own piece of "Wi-Fi": a relay that can add delay, or go
// silent without closing anything, which is what a phone out of range looks like
function wifi(n) {
  const w = { dead: false, ip: '127.0.0.' + (n + 1), socks: new Set() };
  w.srv = net.createServer((a) => {
    const b = net.connect(tv.port, '127.0.0.1'); w.socks.add(a); a.setNoDelay(true); b.setNoDelay(true);
    const pass = (x, y) => x.on('data', (d) => { if (w.dead) return; if (LAG) setTimeout(() => y.writable && y.write(d), LAG); else y.write(d); });
    pass(a, b); pass(b, a);
    for (const [x, y] of [[a, b], [b, a]]) { x.on('error', () => {}); x.on('close', () => { w.socks.delete(a); y.destroy(); }); }
  }).listen(tv.port, w.ip);
  return w;
}
const browser = await chromium.launch();
const errors = [];
const watch = (page, who) => { page.on('pageerror', (e) => errors.push(who + ': ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|WebSocket/.test(m.text())) errors.push(who + ': ' + m.text()); }); };

async function phone(n, dev, land, opts = {}) {
  const d = devices[dev + (land ? ' landscape' : '')];
  const c = await browser.newContext({ ...d, defaultBrowserType: undefined, deviceScaleFactor: 2, ...opts });
  const page = await c.newPage(), cdp = await c.newCDPSession(page), w = wifi(n);
  watch(page, 'phone ' + n);
  await page.addInitScript(() => addEventListener('touchmove', (e) => { window.__moved = performance.timeOrigin + e.timeStamp; }, { capture: true, passive: true }));
  const p = { n, name: dev + (land ? ' landscape' : ''), page, w, size: d.viewport, down: false };
  const pt = (x, y) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
  p.touch = (t, x, y) => cdp.send('Input.dispatchTouchEvent', { type: t, touchPoints: t === 'touchEnd' ? [] : pt(x, y) });
  p.tap = async (sel) => {
    await p.release();
    const b = await page.locator(sel).first().boundingBox();
    if (!b) throw new Error(p.name + ': nothing to tap at ' + sel);
    await p.touch('touchStart', b.x + b.width / 2, b.y + b.height / 2); await sleep(30); await p.touch('touchEnd');
  };
  // the thumb: down anywhere, then slide
  p.cx = p.size.width * 0.5; p.cy = p.size.height * 0.62;
  p.steer = async (dx, dy) => { if (!p.down) { await p.touch('touchStart', p.cx, p.cy); p.down = true; } await p.touch('touchMove', p.cx + dx * 44, p.cy + dy * 44); };
  p.release = async () => { if (p.down) { await p.touch('touchEnd'); p.down = false; } };
  p.view = () => page.evaluate(() => document.body.className);
  p.until = (cls, ms = 8000) => page.waitForFunction((c) => document.body.classList.contains(c), cls, { timeout: ms, polling: 30 }).then(() => true, () => false);
  p.shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  p.open = async () => { p.t0 = Date.now(); await page.goto(`http://${w.ip}:${tv.port}/${tv.code}`); };
  return p;
}
const seatOfPhone = (p) => game.evaluate((c) => { for (const q of G.players) if (PCOLORS[q.col] === c) return { idx: q.idx, pad: q.padIndex, away: !!q.away, dead: q.dead, col: q.col }; return null; }, p.color);
const color = async (p) => { p.color = await p.page.evaluate(() => document.body.style.getPropertyValue('--c')); return p.color; };

const tvCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } }), game = await tvCtx.newPage();
watch(game, 'tv');
await game.addInitScript(() => { // when each new thumb position reached the page, before the game looks at it
  window.__in = {}; const W = window.WebSocket;
  window.WebSocket = class extends W { constructor(...a) { super(...a); this.addEventListener('message', (e) => { const m = /^(\d)(m.*)$/.exec(e.data); if (m && (__in[m[1]] || {}).m !== m[2]) __in[m[1]] = { m: m[2], t: performance.timeOrigin + performance.now() }; }); } };
});
const tvShot = async (n) => { if (SHOTS) await game.screenshot({ path: path.join(SHOTS, n + '.png') }); };
const wait = async (f, ms = 15000, a) => game.waitForFunction(f, a, { timeout: ms, polling: 50 }).then(() => true, () => false);

try {
  await game.goto(tv.game + '?lite');
  ok(await wait(() => typeof PHONES !== 'undefined' && !!PHONES.link), 'the game page connected to the program');
  await game.evaluate(() => { // when did each hero last change what it is doing? read after the game's own update
    window.__h = {}; const u = window.update;
    window.update = function (dt) { u(dt); for (const p of G.players) { const k = p.moving + '|' + Math.sign(Math.round(p.faceX * 2)) + '|' + Math.sign(Math.round(p.faceY * 2)), o = __h[p.idx]; if (!o || o.k !== k) __h[p.idx] = { k, t: performance.timeOrigin + performance.now() }; if (window.__safe && !p.dead) p.hp = p.maxhp; } };
  });
  await sleep(600); await tvShot('tv-title');
  if (jsQR) {
    const png = await game.screenshot(), px = await game.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return Array.from(g.getImageData(0, 0, c.width, c.height).data); }, png.toString('base64'));
    const r = jsQR(new Uint8ClampedArray(px), 1920, 1080); ok(r && r.data === tv.link, 'an independent decoder reads the QR from a screenshot: ' + (r && r.data));
  } else console.log('  (jsqr not found: the QR on screen was not decoded)');

  // ---------- three phones before the run ----------
  const P = [await phone(1, 'iPhone SE', false), await phone(2, 'iPhone 14', true), await phone(3, 'Pixel 7', false), await phone(4, 'Galaxy S8', true, { locale: 'es-ES' })];
  for (const p of P.slice(0, 3)) {
    await p.open(); ok(await p.until('join'), p.name + ' reached the join screen in ' + (Date.now() - p.t0) + ' ms');
    await sleep(120); await p.shot('phone' + p.n + '-join'); await p.tap('#whole'); ok(await p.until('menu'), p.name + ' joined ' + (Date.now() - p.t0) + ' ms after opening the page'); await color(p);
  }
  await sleep(700); for (const p of P.slice(0, 3)) await p.shot('phone' + p.n + '-menu'); await tvShot('tv-quest');
  ok(new Set(P.slice(0, 3).map((p) => p.color)).size === 3, 'three phones, three colours');
  await game.evaluate(() => { window.__safe = true; });
  await P[0].tap('.launch button');
  ok(await wait(() => G.state === 'play'), 'START on a phone started the run');
  for (const p of P.slice(0, 3)) ok(await p.until('play'), p.name + ' shows the play screen');
  await sleep(400); await P[0].shot('phone1-play-hint');

  // ---------- the fourth joins mid-run, against the clock ----------
  const p4 = P[3];
  await p4.open(); await p4.until('join'); await p4.shot('phone4-join-late'); const tapAt = Date.now(); await p4.tap('#whole'); ok(await p4.until('play'), p4.name + ' joined mid-run'); await color(p4);
  const before4 = await game.evaluate(() => G.players[3] && [G.players[3].x, G.players[3].y]); await p4.steer(1, 0);
  ok(await wait((b) => { const q = G.players[3]; return q && Math.hypot(q.x - b[0], q.y - b[1]) > 4; }, 5000, before4), `page open -> moving hero: ${Date.now() - p4.t0} ms (${Date.now() - tapAt} ms after the tap; a robot's thumb, no scanning)`);
  await tvShot('tv-play'); await p4.release();

  // ---------- thumb -> hero ----------
  const lat = [], line = [], DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < 60; i++) {
    if (await game.evaluate(() => G.state) !== 'play') { await sleep(200); continue; }
    const p = P[i % 4], s = await seatOfPhone(p); if (!s) continue;
    const [dx, dy] = DIR[(i >> 2) % 4], want = '1|' + dx + '|' + dy;
    await p.steer(dx, dy);
    if (!await wait(([i, w]) => window.__h[i] && window.__h[i].k === w, 1500, [s.idx, want])) continue;
    const t1 = await game.evaluate((i) => window.__h[i].t, s.idx), t0 = await p.page.evaluate(() => window.__moved);
    lat.push(t1 - t0); line.push(await game.evaluate((k) => __in[k].t, s.pad.slice(5)) - t0); await sleep(25 + Math.random() * 30);
    if (i === 40) { await P[1].shot('phone2-play'); await P[0].shot('phone1-play'); await P[3].shot('phone4-play'); }
  }
  for (const p of P) await p.release();
  const q = (f, l = lat) => l.sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * f))];
  const fps = await game.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 1500 ? requestAnimationFrame(f) : r(n / 1.5); }; f(); }));
  // a computer too busy to draw the game measures itself, not the phones
  const said = `thumb move -> hero moves: median ${q(0.5).toFixed(0)} ms, p95 ${q(0.95).toFixed(0)} ms, worst ${q(1).toFixed(0)} ms; phone + line alone: median ${q(0.5, line).toFixed(0)} ms, p95 ${q(0.95, line).toFixed(0)} ms (${lat.length} moves, TV page at ${fps.toFixed(0)} fps, added delay ${LAG} ms)`;
  if (fps > 50) ok(lat.length > 40 && q(0.95) < 80 + LAG, said); else { unjudged = true; console.log('NOT JUDGED (this computer is too busy: the game needs over 50 fps) ' + said); }
  const up = Date.now(); const still = await wait(() => [...PHONES.seats.values()].every((s) => !s.x && !s.y) && (G.state !== 'play' || G.players.every((p) => !p.moving)), 1000), st = await game.evaluate(() => G.state); // (a draft freezes the heroes mid-step)
  ok(still, `every hero stops when the thumbs lift (${Date.now() - up} ms, ${st})` + (still ? '' : await game.evaluate(() => JSON.stringify([...PHONES.seats.values()].map((s) => [s.id, s.x, s.y, performance.now() - s.last, s.on, s.hidden])))));
  if (QUICK) throw 'quick';

  // ---------- play ----------
  let shotDraft = 0, drafts = 0;
  async function play(until, ms) { // steer in slow circles, answer every draft by tapping cards
    const t = Date.now(); let i = 0;
    while (Date.now() - t < ms) {
      if (await game.evaluate(until)) return true;
      const st = await game.evaluate(() => G.state);
      if (st === 'levelup') {
        for (const p of P) await p.release();
        await sleep(650);
        if (await game.evaluate(() => G.state) !== 'levelup') continue;
        if (shotDraft < 4) { shotDraft++; for (const p of P) await p.shot('phone' + p.n + '-draft' + shotDraft); await tvShot('tv-draft' + shotDraft); }
        for (const p of P) if (/\bdraft\b/.test(await p.view())) {
          const n = await p.page.locator('.card').count(), k = (p.n + drafts) % n, name = await p.page.locator('.card .n span').nth(k).textContent().catch(() => '');
          await p.tap(`.card >> nth=${k}`); await sleep(60);
          if (shotDraft < 4 && p.n < 3) await p.shot('phone' + p.n + '-draft-sel' + shotDraft);
          await p.tap(`.card >> nth=${k}`); await sleep(90);
          const got = await p.page.evaluate(() => document.querySelector('.done')?.textContent || '');
          if (got && name && got !== name) ok(false, `${p.name} tapped "${name}" but took "${got}"`);
          if (shotDraft < 4 && p.n === 1) await p.shot('phone1-wait' + shotDraft);
        }
        drafts++;
      } else if (st === 'slot') { for (const p of P) if (/slot/.test(await p.view())) { await sleep(500); await p.tap('.plate').catch(() => {}); break; } }
      else if (st === 'play') { for (const p of P) { const a = i * 0.5 + p.n * 1.6; await p.steer(Math.cos(a), Math.sin(a)).catch(() => {}); } }
      i++; await sleep(60);
    }
    return false;
  }
  ok(await play(() => G.wave >= 2 && G.waveState === 'fight', 240000), 'four phones cleared wave 1, chose their cards and are fighting wave 2 (' + drafts + ' drafts)');
  ok(drafts > 0, 'the cards tapped on the phones are the ones the heroes took');

  // ---------- one phone falls silent, then comes back ----------
  await play(() => false, 600);
  const g = P[1], s0 = await seatOfPhone(g); await g.steer(1, 0); await sleep(300); g.w.dead = true; const cut = Date.now();
  ok(await wait((i) => !G.players[i].moving, 3000, s0.idx), `line cut with the thumb down: the hero stopped after ${Date.now() - cut} ms`);
  ok(await wait((i) => G.players[i].away === true, 9000, s0.idx), `ward closed after ${Date.now() - cut} ms`);
  await sleep(300); await tvShot('tv-away'); await g.page.waitForFunction(() => !document.getElementById('veil').hidden, null, { timeout: 9000 }).catch(() => {}); await sleep(200); await g.shot('phone2-reconnecting');
  await g.release().catch(() => {}); g.w.dead = false; for (const s of g.w.socks) s.destroy(); const heal = Date.now();
  ok(await g.until('play', 9000) && await wait((i) => !G.players[i].away, 5000, s0.idx), `back in the game ${Date.now() - heal} ms after the line healed`);
  await g.page.waitForFunction(() => document.getElementById('veil').hidden, null, { timeout: 5000 }).catch(() => {});
  const s1 = await seatOfPhone(g); ok(s1 && s1.idx === s0.idx && s1.pad === s0.pad, 'the same phone has the same hero');
  await g.page.reload(); ok(await g.until('play', 6000) && (await color(g), (await seatOfPhone(g)).idx === s0.idx), 'reloading the page keeps the hero too'); g.down = false;

  // ---------- down, raised, paused ----------
  await game.evaluate(() => { window.__safe = false; killPlayer(G.players[0]); });
  ok(await P[0].until('down', 3000), 'a fallen hero turns its phone dark'); await game.evaluate(() => { window.__safe = true; const a = G.players[0], b = G.players[2]; b.x = a.x; b.y = a.y; }); await sleep(1300); await P[0].shot('phone1-down');
  await game.evaluate(() => { G.players[0].dead = false; G.players[0].hp = 50; }); await P[0].until('play', 3000);
  await P[2].release(); await P[2].tap('#more'); await sleep(250); await P[2].shot('phone3-sheet'); await P[2].tap('#sheet .plate'); ok(await wait(() => G.state === 'paused', 3000), 'a phone can pause for everyone'); await sleep(250); await P[0].shot('phone1-paused'); await tvShot('tv-paused');
  await sleep(400); await P[3].tap('.plate.go'); ok(await wait(() => G.state === 'play', 3000), 'and any phone can go on');

  // ---------- game over, title, boss rush ----------
  await game.evaluate(() => { window.__safe = false; for (const p of G.players.slice()) killPlayer(p); });
  ok(await P[0].until('over', 4000), 'game over reaches the phones'); await sleep(700); await P[0].shot('phone1-over');
  await P[0].tap('.stack .plate >> nth=1'); ok(await wait(() => G.state === 'title', 4000), 'back to the title from a phone');
  for (const p of P) { await p.release(); if (await p.until('join', 4000)) { await sleep(150); await p.tap('#whole'); await p.until('menu', 4000); await color(p); } }
  ok(await wait(() => G.players.length === 4, 4000), 'all four are in again');
  await P[1].tap('.arrow >> nth=1'); await sleep(300); await P[1].tap('.arrow >> nth=1'); ok(await wait(() => G.modeSel === 2, 3000), 'a phone chose BOSS RUSH');
  await game.evaluate(() => { G.rushStart = 1; window.__safe = true; }); await sleep(600); await P[1].shot('phone2-menu-rush'); await P[0].shot('phone1-menu-rush'); await tvShot('tv-quest-rush');
  shotDraft = 2; await P[1].tap('.launch button');
  ok(await play(() => !!(G.boss && !G.boss.dead && G.waveState === 'boss'), 120000), 'boss rush: the first boss is up'); await play(() => false, 6000); await tvShot('tv-boss');
  ok(await game.evaluate(() => G.players.length === 4 && G.players.every((p) => !p.away)), 'all four phones are in the boss fight');
} catch (e) { if (e !== 'quick') { console.error('ERROR', e); bad++; } }
finally {
  ok(!errors.length, 'no errors on any page' + (errors.length ? ' :: ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); await tv.stop();
}
console.log(bad ? `\n${bad} FAILURES` : '\nALL PASS' + (unjudged ? ', but the delay was NOT JUDGED: run again on an idle computer' : ''));
process.exit(bad ? 1 : 0);
