// The part that does the ghosting. Every tab gets its own small proxy on
// 127.0.0.1, and the proxy decides per host whether the outside world answers.
//
//   pass   connects normally
//   ghost  accepts the connection and then never says a word
//   dump   refuses at once
//
// Working at the network level means it covers everything a page can load:
// scripts, styles, fonts, frames, workers and web sockets.
import { createServer, request as httpRequest } from 'node:http';
import { connect, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';

const HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade']);

export function cleanHost(host) {
  return String(host || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

function v4(ip) {
  const p = ip.split('.').map(Number);
  return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 256) ? p : null;
}

/** The eight groups of an IPv6 address, or null. Expects something net.isIP() accepted. */
function v6(ip) {
  let s = ip.split('%')[0];
  const dotted = s.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const p = v4(dotted[2]);
    if (!p) return null;
    s = `${dotted[1]}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const [head, tail] = s.split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const fill = s.includes('::') ? Array(Math.max(0, 8 - a.length - b.length)).fill('0') : [];
  const all = [...a, ...fill, ...b].map((x) => parseInt(x, 16));
  return all.length === 8 && all.every((n) => n >= 0 && n <= 0xffff) ? all : null;
}

/** True for this machine, the local network, cloud metadata and other addresses that are not the public internet. */
export function isPrivateAddress(ip) {
  const host = cleanHost(ip);
  if (isIP(host) === 4) {
    const [a, b, c] = v4(host);
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168)
      || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19))
      || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
  }
  if (isIP(host) === 6) {
    const g = v6(host);
    if (!g) return true;
    const inner = () => isPrivateAddress(`${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`);
    if (g.slice(0, 5).every((n) => n === 0) && (g[5] === 0xffff || g[5] === 0)) return g[5] === 0xffff ? inner() : true; // ::, ::1, v4-mapped
    if (g[0] === 0x64 && g[1] === 0xff9b) return g[2] === 0 ? inner() : true; // NAT64
    if (g[0] === 0x2002) return isPrivateAddress(`${g[1] >> 8}.${g[1] & 255}.${g[2] >> 8}.${g[2] & 255}`); // 6to4
    if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)) return true; // Teredo, documentation
    return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0 || (g[0] & 0xff00) === 0xff00;
  }
  return false;
}

export function isLocalName(host) {
  const h = cleanHost(host);
  return h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.lan') || h.endsWith('.home.arpa');
}

/** Addresses to try for a host. */
export async function addresses(host) {
  const h = cleanHost(host);
  if (isIP(h)) return [h];
  if (h === 'localhost' || h.endsWith('.localhost')) return ['127.0.0.1', '::1'];
  return (await lookup(h, { all: true, verbatim: true })).map((a) => a.address);
}

export async function isPrivateHost(host, mapped) {
  if (mapped?.(cleanHost(host))) return false;
  if (isPrivateAddress(host) || isLocalName(host)) return true;
  try { return (await addresses(host)).some(isPrivateAddress); } catch { return false; }
}

/** The company or sandbox proxy this machine has to use, if there is one. */
export function upstreamFor(host, env = process.env) {
  const raw = env.HTTPS_PROXY || env.https_proxy || env.ALL_PROXY || env.all_proxy;
  if (!raw) return null;
  const h = cleanHost(host);
  if (isLocalName(h) || isPrivateAddress(h)) return null;
  for (const item of (env.NO_PROXY || env.no_proxy || '').split(/[\s,]+/).filter(Boolean)) {
    const rule = item.toLowerCase().replace(/:\d+$/, '').replace(/^\*?\./, '');
    if (rule === '*' || h === rule || h.endsWith(`.${rule}`)) return null;
  }
  try {
    const u = new URL(raw.includes('://') ? raw : `http://${raw}`);
    if (u.protocol !== 'http:') return null;
    const auth = u.username ? `Basic ${Buffer.from(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`).toString('base64')}` : null;
    return { host: cleanHost(u.hostname), port: Number(u.port) || 80, auth };
  } catch { return null; }
}

function dial(host, port, ms = 20000) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    const timer = setTimeout(() => socket.destroy(new Error('timed out')), ms).unref();
    socket.once('connect', () => { clearTimeout(timer); socket.setNoDelay(true); resolve(socket); });
    socket.once('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

async function dialUpstream(up, host, port) {
  const socket = await dial(up.host, up.port);
  const name = isIP(host) === 6 ? `[${host}]` : host;
  socket.write(`CONNECT ${name}:${port} HTTP/1.1\r\nHost: ${name}:${port}\r\n${up.auth ? `Proxy-Authorization: ${up.auth}\r\n` : ''}\r\n`);
  return new Promise((resolve, reject) => {
    let head = Buffer.alloc(0);
    const timer = setTimeout(() => stop(new Error('timed out')), 20000);
    const stop = (error) => { clearTimeout(timer); socket.destroy(); reject(error); };
    const ended = () => stop(new Error('the upstream proxy closed the connection'));
    const read = (d) => {
      head = Buffer.concat([head, d]);
      const end = head.indexOf('\r\n\r\n');
      if (end < 0) { if (head.length > 65536) stop(new Error('bad answer from the upstream proxy')); return; }
      clearTimeout(timer);
      socket.off('data', read).off('close', ended).off('error', stop);
      const status = Number(head.toString('latin1', 0, 32).split(' ')[1]);
      if (status !== 200) { socket.destroy(); reject(new Error(`the upstream proxy answered ${status}`)); return; }
      if (end + 4 < head.length) socket.unshift(head.subarray(end + 4));
      resolve(socket);
    };
    socket.on('data', read).on('close', ended).on('error', stop);
  });
}

/**
 * @param {object} o
 * @param {(host: string) => 'pass'|'ghost'|'dump'} o.rule
 * @param {boolean} [o.allowPrivate] let the page reach this machine and the local network
 * @param {(host: string) => string|undefined} [o.mapped] gives made-up names a real address, for the demo and the tests
 * @param {(host: string) => Promise<string[]>} [o.resolve]
 */
export async function startProxy({ rule = () => 'pass', allowPrivate = false, mapped, resolve = addresses } = {}) {
  const sockets = new Set();
  let closed = false;
  const seen = new Map(); // host -> { ghost, dump, pass, blocked }
  const keep = (s) => { if (closed) s.destroy(); sockets.add(s); s.on('error', () => {}); s.on('close', () => sockets.delete(s)); return s; };
  const note = (host, what) => {
    if (!seen.has(host) && seen.size >= 5000) return;
    const n = seen.get(host) || {};
    n[what] = (n[what] || 0) + 1;
    seen.set(host, n);
  };

  async function reach(host, port) {
    const fixed = mapped?.(host);
    if (fixed) return dial(fixed, port);
    const up = upstreamFor(host);
    if (!allowPrivate && (isPrivateAddress(host) || isLocalName(host))) throw Object.assign(new Error('private address'), { blocked: true });
    let list = [];
    try { list = await resolve(host); } catch (error) { if (!up) throw error; }
    // The check and the connection use the same looked-up address, so a name
    // that changes its answer in between (DNS rebinding) gains nothing.
    if (!allowPrivate && list.some(isPrivateAddress)) throw Object.assign(new Error('private address'), { blocked: true });
    if (up) return dialUpstream(up, host, port);
    let last = new Error('no address');
    for (const ip of list.slice(0, 4)) { try { return await dial(ip, port); } catch (error) { last = error; } }
    throw last;
  }

  const server = createServer({ maxHeaderSize: 262144, requestTimeout: 0, headersTimeout: 0, keepAliveTimeout: 0 });
  server.on('connection', keep);
  server.on('clientError', (_e, s) => s.destroy());

  server.on('connect', async (req, client, head) => {
    keep(client);
    const m = /^(\[[0-9a-f:.]{2,45}\]|[a-z0-9_.-]{1,253}):(\d{1,5})$/i.exec(req.url || '');
    if (!m || Number(m[2]) > 65535) { client.destroy(); return; }
    const host = cleanHost(m[1]);
    const what = rule(host);
    if (what === 'ghost') {
      note(host, 'ghost');
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      client.resume(); // listens politely, answers never
      return;
    }
    if (what === 'dump') { note(host, 'dump'); client.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n'); return; }
    try {
      const far = keep(await reach(host, Number(m[2])));
      if (client.destroyed) { far.destroy(); return; }
      note(host, 'pass');
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) far.write(head);
      far.pipe(client).pipe(far);
      client.on('close', () => far.destroy());
      far.on('close', () => client.destroy());
    } catch (error) {
      note(host, error.blocked ? 'blocked' : 'failed');
      client.end('HTTP/1.1 502 Bad Gateway\r\nContent-Length: 0\r\n\r\n');
    }
  });

  server.on('request', async (req, res) => {
    let url;
    try { url = new URL(req.url); } catch { req.socket.destroy(); return; } // only proxy-style requests are answered
    if (url.protocol !== 'http:') { req.socket.destroy(); return; }
    const host = cleanHost(url.hostname);
    if (!/^([0-9a-f:.]{2,45}|[a-z0-9_.-]{1,253})$/i.test(host)) { req.socket.destroy(); return; }
    const what = rule(host);
    if (what === 'ghost') { note(host, 'ghost'); req.resume(); return; }
    if (what === 'dump') { note(host, 'dump'); req.socket.destroy(); return; }
    try {
      const headers = {};
      for (let i = 0; i < req.rawHeaders.length; i += 2) {
        const name = req.rawHeaders[i];
        if (!HOP.has(name.toLowerCase())) headers[name] = headers[name] === undefined ? req.rawHeaders[i + 1] : [].concat(headers[name], req.rawHeaders[i + 1]);
      }
      const socket = keep(await reach(host, Number(url.port) || 80));
      const far = httpRequest({ method: req.method, path: url.pathname + url.search, headers, createConnection: () => socket, setHost: false });
      far.on('response', (answer) => {
        note(host, 'pass');
        const out = [];
        for (let i = 0; i < answer.rawHeaders.length; i += 2)
          if (!HOP.has(answer.rawHeaders[i].toLowerCase())) out.push(answer.rawHeaders[i], answer.rawHeaders[i + 1]);
        try { res.writeHead(answer.statusCode, out); } catch { req.socket.destroy(); return; }
        answer.pipe(res);
      });
      far.on('error', () => req.socket.destroy());
      res.on('close', () => socket.destroy());
      req.pipe(far);
    } catch (error) {
      note(host, error.blocked ? 'blocked' : 'failed');
      req.socket.destroy();
    }
  });
  server.on('upgrade', (_req, socket) => socket.destroy()); // Chrome tunnels ws:// with CONNECT

  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    seen,
    async close() {
      closed = true;
      for (const s of sockets) s.destroy();
      await new Promise((r) => server.close(r));
    },
  };
}
