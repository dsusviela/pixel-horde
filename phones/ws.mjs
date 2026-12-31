// A small WebSocket server (RFC 6455) on Node built-ins only: text frames,
// fragments, ping/pong, close, hard size limits. No extensions, no compression
// (the messages are a dozen bytes; deflate would only add delay).
import crypto from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const OP = { CONT: 0, TEXT: 1, BIN: 2, CLOSE: 8, PING: 9, PONG: 10 };
const utf8 = new TextDecoder('utf-8', { fatal: true });

export function refuse(socket, status, why) {
  if (!socket.writable) return socket.destroy();
  socket.end(`HTTP/1.1 ${status} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

// Finishes the upgrade and returns a WS, or answers with an error and returns null.
export function accept(req, socket, head, opts) {
  const h = req.headers, key = h['sec-websocket-key'];
  if (req.method !== 'GET' || !/^websocket$/i.test(h.upgrade || '') || !/\bupgrade\b/i.test(h.connection || '')) { refuse(socket, 400, 'Bad Request'); return null; }
  if (h['sec-websocket-version'] !== '13') { refuse(socket, 426, 'Upgrade Required'); return null; }
  if (typeof key !== 'string' || !/^[A-Za-z0-9+/]{22}==$/.test(key)) { refuse(socket, 400, 'Bad Request'); return null; }
  const sum = crypto.createHash('sha1').update(key + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + sum + '\r\n\r\n');
  return new WS(socket, head, opts);
}

function frame(op, data) {
  const n = data.length;
  const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = 0x80 | op;
  if (n < 126) head[1] = n;
  else if (n < 65536) { head[1] = 126; head.writeUInt16BE(n, 2); }
  else { head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([head, data]);
}

export class WS {
  // max: longest message accepted, in bytes. backlog: bytes that may wait for a
  // slow receiver before it is cut off.
  constructor(socket, head, { max = 256, backlog = 262144 } = {}) {
    this.socket = socket; this.max = max; this.backlog = backlog;
    this.open = true; this.sentClose = false;
    this.onmessage = this.onclose = null;
    this.buf = Buffer.alloc(0); this.parts = null; this.size = 0;
    socket.setTimeout(0);
    socket.setNoDelay(true);   // a 10-byte thumb move must not wait for company
    socket.setKeepAlive(true, 5000);
    socket.on('data', (d) => this._data(d));
    socket.on('error', () => {});
    socket.on('end', () => socket.destroy()); // http leaves sockets half open; a phone that hung up is gone now
    socket.on('close', () => this._gone(1006));
    if (head && head.length) setImmediate(() => this._data(head));
  }
  get waiting() { return this.socket.writableLength; }
  send(str) {
    if (!this.open || this.sentClose) return false;
    if (this.waiting > this.backlog) { this.terminate(); return false; }
    this.socket.write(frame(OP.TEXT, Buffer.from(str)));
    return true;
  }
  ping() { if (this.open && !this.sentClose) this.socket.write(frame(OP.PING, Buffer.alloc(0))); }
  close(code = 1000, why = '') {
    if (!this.open || this.sentClose) return;
    this.sentClose = true;
    const b = Buffer.alloc(2 + Buffer.byteLength(why)); b.writeUInt16BE(code, 0); b.write(why, 2);
    this.socket.write(frame(OP.CLOSE, b));
    this._gone(code);
    // the other side answers and hangs up; a silent one is cut after a moment
    const t = setTimeout(() => this.socket.destroy(), 1500); t.unref();
    this.socket.once('close', () => clearTimeout(t));
  }
  terminate() { this._gone(1006); this.socket.destroy(); }
  _gone(code) {
    if (!this.open) return;
    this.open = false; this.buf = Buffer.alloc(0); this.parts = null;
    if (this.onclose) this.onclose(code);
  }
  _data(d) {
    if (this.sentClose) { this.socket.end(); return; }
    if (!this.open) return;
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open && this._one());
  }
  _one() {
    const b = this.buf;
    if (b.length < 2) return false;
    const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80;
    let n = b[1] & 0x7f, at = 2;
    if (b[0] & 0x70 || !masked) return this.close(1002), false;           // no extensions; browsers always mask
    if (op >= 8 && (!fin || n > 125)) return this.close(1002), false;
    if (n === 126) { if (b.length < 4) return false; n = b.readUInt16BE(2); at = 4; }
    else if (n === 127) { if (b.length < 10) return false; const big = b.readBigUInt64BE(2); if (big > BigInt(this.max)) return this.close(1009), false; n = Number(big); at = 10; }
    // refused from the header alone: the body of an oversize frame is never stored
    if (op < 8 && this.size + n > this.max) return this.close(1009), false;
    if (b.length < at + 4 + n) return false;
    const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + n));
    for (let i = 0; i < n; i++) data[i] ^= mask[i & 3];
    this.buf = b.subarray(at + 4 + n);
    if (op === OP.PING) { this.socket.write(frame(OP.PONG, data)); return true; }
    if (op === OP.PONG) return true;
    if (op === OP.CLOSE) {
      if (!this.sentClose) { this.sentClose = true; this.socket.write(frame(OP.CLOSE, data.subarray(0, 2))); }
      this.socket.end(); this._gone(n >= 2 ? data.readUInt16BE(0) : 1005);
      return false;
    }
    if (op === OP.TEXT) { if (this.parts) return this.close(1002), false; this.parts = []; this.size = 0; }
    else if (op === OP.CONT) { if (!this.parts) return this.close(1002), false; }
    else return this.close(op === OP.BIN ? 1003 : 1002), false;
    this.parts.push(data); this.size += n;
    if (this.parts.length > 64) return this.close(1009), false;
    if (fin) {
      let s;
      try { s = utf8.decode(this.parts.length === 1 ? data : Buffer.concat(this.parts)); } catch { return this.close(1007), false; }
      this.parts = null; this.size = 0;
      if (this.onmessage) this.onmessage(s);
    }
    return true;
  }
}
