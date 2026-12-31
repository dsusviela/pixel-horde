// Which address should the phones use? A PC often has several: Wi-Fi, a VPN,
// Hyper-V, WSL, VirtualBox. Score them, best first.
import os from 'node:os';
import dgram from 'node:dgram';

const VIRTUAL_NAME = /vethernet|hyper-?v|wsl|virtualbox|vbox|vmware|vmnet|docker|^br-|^veth|virbr|podman|^cni|^lxc|^tun|^tap|^utun|^wg|^ppp|^ipsec|wireguard|tailscale|zerotier|^zt|hamachi|radmin|openvpn|nordlynx|proton|vpn|bluetooth|loopback|^awdl|^llw|^ap\d|^bridge/i;
const VIRTUAL_MAC = /^(00:05:69|00:0c:29|00:1c:14|00:50:56|08:00:27|0a:00:27|00:15:5d|02:42)/i;
const REAL_NAME = /wi-?fi|wlan|wlp|wireless|inal[aá]mbric|ethernet|^en\d|^eth\d|^enp|^eno|^ens/i;

export function rank(ifaces, routeAddr) {
  const out = [];
  for (const name of Object.keys(ifaces)) for (const a of ifaces[name] || []) {
    if (a.internal || !(a.family === 'IPv4' || a.family === 4)) continue;
    const ip = a.address, o = ip.split('.').map(Number);
    let s = 0;
    const virtual = VIRTUAL_NAME.test(name) || VIRTUAL_MAC.test(a.mac || '');
    if (virtual) s -= 100;
    if (o[0] === 169 && o[1] === 254) s -= 200;                       // no router gave it an address
    else if (o[0] === 192 && o[1] === 168) s += o[2] === 56 ? -20 : 30; // .56 is VirtualBox's own
    else if (o[0] === 10) s += 20;
    else if (o[0] === 172 && o[1] >= 16 && o[1] < 32) s += 10;
    else if (o[0] === 100 && o[1] >= 64 && o[1] < 128) s -= 80;       // Tailscale and friends
    if (a.netmask === '255.255.255.255') s -= 60;                     // point-to-point: a tunnel
    if (REAL_NAME.test(name) && !virtual) s += 10;
    if (ip === routeAddr) s += 25;                                    // where the router is
    out.push({ name, ip, score: s, virtual });
  }
  return out.sort((a, b) => b.score - a.score);
}

// The address this computer would use to leave the house. Connecting a UDP
// socket only asks the routing table: nothing is sent. (192.0.2.1 is reserved
// for documentation, so there is nobody there either.)
export function routeAddress() {
  return new Promise((res) => {
    const s = dgram.createSocket('udp4');
    const done = (v) => { try { s.close(); } catch {} res(v); };
    s.on('error', () => done(null));
    try { s.connect(9, '192.0.2.1', () => { let a = null; try { a = s.address().address; } catch {} done(a); }); } catch { done(null); }
  });
}
export async function addresses() { return rank(os.networkInterfaces(), await routeAddress()); }
export function ownIPs() {
  const s = new Set();
  for (const l of Object.values(os.networkInterfaces())) for (const a of l || []) s.add(a.address);
  return s;
}
