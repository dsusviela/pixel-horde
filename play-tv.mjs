#!/usr/bin/env node
// Play on the TV with phones as controllers. Run it on the computer that is
// connected to the TV:   node play-tv.mjs
// Nothing to install, no account, nothing leaves the house.
//   --host 192.168.1.20   use this address in the QR code
//   --port 8470           use this port
//   --no-open             do not open the browser
const major = +process.versions.node.split('.')[0];
if (major < 18) {
  console.error(`\n  This needs Node.js 18 or newer; this computer has ${process.versions.node}.\n  Get the current one at https://nodejs.org (the button that says LTS), then try again.\n`);
  process.exit(1);
}
const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] || ''; };
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log('node play-tv.mjs [--host ADDRESS] [--port NUMBER] [--no-open]'); process.exit(0);
}
const { spawn } = await import('node:child_process');
const { start } = await import('./phones/server.mjs');
const say = (...a) => console.log(...a);

const host = arg('host'), port = arg('port');
if (host !== null && !/^[A-Za-z0-9.-]{1,253}$/.test(host)) { say('\n  --host needs an address like 192.168.1.20\n'); process.exit(1); }
if (port !== null && !(+port >= 1024 && +port <= 65535)) { say('\n  --port needs a number from 1024 to 65535\n'); process.exit(1); }
let tv;
try { tv = await start({ host, port: port ? +port : 8470, log: (s) => say('  - ' + s) }); }
catch (e) { say('\n  Could not start: ' + e.message + '\n  Try another port:  node play-tv.mjs --port 9000\n'); process.exit(1); }

const alone = /^127\./.test(tv.addr), others = tv.list.filter((a) => a.ip !== tv.addr);
say(`
  PIXEL HORDE on the TV, with phones as controllers

  On this computer:  ${tv.game}   (opens by itself)
  On the phones:     ${alone ? 'this computer has no network, so phones cannot reach it. Connect it to your Wi-Fi.' : `scan the square on the TV, or type  ${tv.addr}:${tv.port}/${tv.code}`}

  Phones must be on the same Wi-Fi as this computer.`);
if (others.length) say(`
  If phones cannot connect, this computer has other addresses. Close this and
  start it again with one of them:
${others.map((a) => `    node play-tv.mjs --host ${a.ip}     (${a.name}${a.virtual ? ', probably not this one' : ''})`).join('\n')}`);
if (process.platform === 'win32') say(`
  Windows may ask whether Node.js may use the network ("Windows Defender
  Firewall"). Tick PRIVATE networks and choose "Allow access". Only this house
  can connect; nothing is opened to the internet.`);
if (process.platform === 'darwin') say(`
  macOS may ask whether "node" may accept incoming connections: choose Allow.`);
say(`
  Leave this window open while you play. Close it (or press Ctrl+C) to stop.
`);

if (!process.argv.includes('--no-open')) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', tv.game]] : process.platform === 'darwin' ? ['open', [tv.game]] : ['xdg-open', [tv.game]];
  const c = spawn(cmd, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: true });
  c.on('error', () => say('  Could not open the browser. Open it yourself at ' + tv.game));
  c.unref();
}
// the game is open and still no phone has come through: say what usually blocks it
let seen = false;
const watch = setInterval(() => {
  if (tv.phones) { seen = true; clearInterval(watch); }
}, 1000);
setTimeout(() => {
  if (seen || !tv.everTv) return;
  say(`
  No phone has connected yet. If you scanned the square and the page does not load:
   1. Is the phone on the same Wi-Fi as this computer, not on mobile data or a "guest" Wi-Fi?`
  + (process.platform === 'win32' ? `
   2. Windows: Settings > Network > your Wi-Fi must say "Private network", and
      Windows Security > Firewall > "Allow an app through firewall" must have
      Node.js ticked under Private. If you once answered "Cancel", tick it there.` : `
   2. Is a firewall on this computer blocking port ${tv.port}?`)
  + `
   3. Is a VPN running on the computer or the phone? Turn it off while you play.
`);
}, 90000).unref();
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { tv.stop(); process.exit(0); });
