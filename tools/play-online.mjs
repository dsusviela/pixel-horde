// Real-browser online session: one host page and N guest pages in Chromium,
// over tools/relay-local.mjs, all driven by real key presses.
//
//   node tools/play-online.mjs [--guests 1] [--mode classic|endless|rush]
//        [--until wave=2|boss|bosses=1] [--timeout 180] [--shots DIR]
//        [--net FILE]  serve another net.js (to compare with an old version)
//
// Not a test-*.mjs on purpose: it needs Playwright + Chromium and takes
// minutes. Set NODE_PATH to a folder that has playwright in it.
// Players are made hard to kill (hp topped up on the host) so the run gets
// where it is going; everything else is the game as shipped.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const GUESTS = +arg('guests', 1), MODE = arg('mode', 'classic'), UNTIL = arg('until', 'wave=2');
const TIMEOUT = +arg('timeout', 180), SHOTS = arg('shots', ''), NETJS = arg('net', ''), PORT = +arg('port', 20000 + process.pid % 20000);
const { chromium } = createRequire(import.meta.url)('playwright'); // resolved through NODE_PATH

const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (NETJS && f.endsWith('/net.js')) { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(fs.readFileSync(NETJS)); return; }
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const BASE = 'http://localhost:' + srv.address().port + '/index.html';
const relay = spawn(process.execPath, ['relay-local.mjs'], { cwd: HERE, env: { ...process.env, PORT }, stdio: 'inherit' });
const browser = await chromium.launch();
let bad = 0;
const ok = (c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) bad++; };

async function client(name, q) {
  const page = await (await browser.newContext({ viewport: { width: 800, height: 450 } })).newPage();
  const c = { name, page, errors: [], held: null };
  page.on('pageerror', (e) => c.errors.push(e.message));
  page.on('console', (m) => { if (/\[net\] (guest render|bad snapshot)/.test(m.text())) c.errors.push(m.text()); });
  await page.goto(BASE + '?relay=ws://localhost:' + PORT + '&lite&' + q);
  await page.evaluate(() => { // count painted frames from outside the game's loop
    window.__frames = 0; const r = window.render; window.render = function () { r(); window.__frames++; };
  });
  return c;
}
const state = (c) => c.page.evaluate(() => ({ st: G.state, wave: G.wave, ws: G.waveState, lv: G.level, n: G.players.length,
  frames: window.__frames, t: +G.time.toFixed(1), boss: G.boss && !G.boss.dead ? G.boss.name : null, bk: G.bossKills,
  en: G.enemies.length, schools: G.players.map((p) => p.school), xy: G.players.map((p) => [Math.round(p.x), Math.round(p.y)]) }));
const hold = async (c, k) => { if (c.held === k) return; if (c.held) await c.page.keyboard.up(c.held); if (k) await c.page.keyboard.down(k); c.held = k; };
const tap = async (c, k) => { await c.page.keyboard.down(k); await sleep(120); await c.page.keyboard.up(k); };

try {
  const host = await client('host', 'host=PLAY');
  const wait = async (c, f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await c.page.evaluate(f)) return true; await sleep(100); } return false; };
  ok(await wait(host, () => NET.status === 'online'), 'host online');
  const all = [host];
  await tap(host, 'Space');
  for (let i = 1; i <= GUESTS; i++) {
    const g = await client('guest' + i, 'join=PLAY');
    ok(await wait(g, () => NET.status === 'online'), g.name + ' online');
    await sleep(300); await tap(g, 'Space'); all.push(g);
  }
  ok(await wait(host, `G.players.length===${GUESTS + 1}`), 'everyone joined');
  await host.page.evaluate((m) => { G.modeSel = ['classic', 'endless', 'rush'].indexOf(m); G.rushStart = 1; }, MODE);
  await tap(host, 'Space');
  ok(await wait(host, () => G.state !== 'modesel' && G.state !== 'title'), 'run started');

  const [uk, uv] = UNTIL.split('=');
  const done = (s) => uk === 'wave' ? s.wave >= +uv : uk === 'boss' ? !!s.boss : uk === 'bosses' ? s.bk >= +uv : false;
  const t0 = Date.now(); let i = 0, drafts = 0, inDraft = false, reached = false, last = 0;
  const KEYS = ['KeyD', 'KeyW', 'KeyA', 'KeyS'];
  while (Date.now() - t0 < TIMEOUT * 1000) {
    await host.page.evaluate(() => { for (const p of G.players) if (!p.dead) p.hp = p.maxhp; });
    const s = await state(host);
    if (s.st === 'levelup') { if (!inDraft) { drafts++; inDraft = true; } for (const c of all) { await hold(c, null); await tap(c, 'Space'); } }
    else { inDraft = false; for (let j = 0; j < all.length; j++) await hold(all[j], KEYS[((i >> 2) + j) % 4]); }
    if (Date.now() - last > 10000) { last = Date.now(); console.log('  ' + ((Date.now() - t0) / 1000 | 0) + 's', JSON.stringify(s)); }
    if (!reached && done(s)) { reached = true; await sleep(3000); break; }
    i++; await sleep(200);
  }
  ok(reached, 'host reached ' + UNTIL); ok(drafts > 0, 'played past ' + drafts + ' draft(s)');
  for (const c of all) await hold(c, null);
  const a = await Promise.all(all.map(state)); await sleep(1500); const b = await Promise.all(all.map(state));
  all.forEach((c, k) => {
    ok(b[k].frames > a[k].frames, `${c.name} still painting (${b[k].frames - a[k].frames} frames in 1.5s, ${b[k].frames} total)`);
    ok(b[k].st === b[0].st && b[k].wave === b[0].wave && Math.abs(b[k].t - b[0].t) < 1, `${c.name} in step: ${JSON.stringify(b[k])}`);
    ok(!c.errors.length, `${c.name} no errors` + (c.errors.length ? ' :: ' + c.errors[0] : ''));
  });
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); for (const c of all) await c.page.screenshot({ path: path.join(SHOTS, c.name + '.png') }); }
} catch (e) { console.error('ERROR', e); bad++; }
finally { await browser.close(); relay.kill(); srv.close(); }
console.log(bad ? `\n${bad} FAILURES` : '\nALL PASS');
process.exit(bad ? 1 : 0);
