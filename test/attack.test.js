// Attacks on gotghosted itself. Every test plays a website, a file or a network
// peer that wants to escape, to spy, to lie or to hang the tool.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { gotghosted, launch, html, terminal, markdown, json, card } from '../src/index.js';
import { parseUrl } from '../src/run.js';
import { startProxy, isPrivateAddress } from '../src/proxy.js';
import { readPng, blocks, ink } from '../src/image.js';
import { startDemo } from '../demo/server.js';
import { hostile } from '../fixtures/hostile.js';

const CLI = fileURLToPath(new URL('../cli/gotghosted.js', import.meta.url));
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/; // eslint-disable-line no-control-regex
let browser; let site; let secret; let port; const hits = []; const stray = [];
process.on('unhandledRejection', (e) => stray.push(e));

before(async () => {
  secret = createServer((req, res) => { hits.push(req.url); res.end('the family photos'); });
  await new Promise((r) => secret.listen(0, '127.0.0.1', r));
  port = secret.address().port;
  const pages = { ...hostile };
  pages['reach.evil.test/'] = (q, res, at) => { const end = res.end.bind(res); res.end = (b) => end(String(b).replaceAll('PORT', port)); hostile['reach.evil.test/'](q, res, at); };
  pages['go.evil.test/'] = (_q, res) => { res.writeHead(302, { location: `http://127.0.0.1:${port}/secret` }); res.end(); };
  site = await startDemo({ pages });
  browser = await launch({ sandbox: !process.env.GOTGHOSTED_NO_SANDBOX });
});
after(async () => { await browser?.close(); await site?.close(); secret?.closeAllConnections(); secret?.close(); assert.deepEqual(stray, []); });

const run = (name, o = {}) => gotghosted({ url: `${site.at(`${name}.evil.test`)}/`, mapped: (h) => (h === 'rebind.evil.test' ? undefined : site.mapped(h)), browser, how: ['silence'], watch: 3, parallel: 2, ...o });

/** Opens a finished report in the browser and lists everything that should not happen in it. */
async function openReport(text) {
  const wrong = [];
  const px = await startProxy({ rule: () => 'dump' });
  const { browserContextId } = await browser.send('Target.createBrowserContext', { proxyServer: px.url, proxyBypassList: '<-loopback>' });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const off = browser.on(sessionId, (m, p) => {
    if (m === 'Page.javascriptDialogOpening') { wrong.push(`dialog ${p.message}`); browser.send('Page.handleJavaScriptDialog', { accept: false }, sessionId).catch(() => {}); }
    if (m === 'Network.requestWillBeSent' && !p.request.url.startsWith('data:') && !p.request.url.startsWith('about:') && !p.request.url.startsWith('blob:')) wrong.push(`request ${p.request.url.slice(0, 80)}`);
    if (m === 'Log.entryAdded' && p.entry.level === 'error') wrong.push(`log ${p.entry.text.slice(0, 160)}`);
    if (m === 'Runtime.exceptionThrown') wrong.push(`exception ${p.exceptionDetails.text}`);
  });
  for (const d of ['Page', 'Network', 'Log', 'Runtime']) await browser.send(`${d}.enable`, {}, sessionId);
  const file = join(tmpdir(), `gotghosted-test-${process.pid}.html`);
  writeFileSync(file, text);
  const { frameTree } = await browser.send('Page.getFrameTree', {}, sessionId);
  await browser.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: text }, sessionId);
  await new Promise((r) => setTimeout(r, 700));
  const count = await browser.send('Runtime.evaluate', { expression: `JSON.stringify({scripts:document.scripts.length,handlers:document.querySelectorAll('[onerror],[onload],[onclick]').length,badImg:[...document.images].filter(i=>!i.src.startsWith('data:image/')).length,links:[...document.links].map(a=>a.href)})`, returnByValue: true }, sessionId);
  off();
  rmSync(file, { force: true });
  await browser.send('Target.disposeBrowserContext', { browserContextId });
  await px.close();
  return { wrong, dom: JSON.parse(count.result.value) };
}

test('poisoned page text stays text in every kind of report', async () => {
  const r = await run('inject', { how: ['silence', 'refuse'] });
  assert.ok(r.services[0].results.some((x) => /WIDGET/.test(x.why.join(' '))), 'the poison reaches the report');
  const page = html(r);
  const opened = await openReport(page);
  assert.deepEqual(opened.wrong, []);
  assert.deepEqual(opened.dom, { scripts: 1, handlers: 0, badImg: 0, links: ['https://github.com/aijacob/gotghosted'] });
  assert.ok(!CONTROL.test(page.replace(/\n/g, '')), 'no control characters in the HTML');
  assert.ok(!CONTROL.test(terminal(r)), 'no terminal commands in plain text');
  const colour = terminal(r, { color: true }).replace(/\x1b\[[0-9;]*m/g, ''); // eslint-disable-line no-control-regex
  assert.ok(!CONTROL.test(colour), 'only our own colours in the terminal');
  // GitHub reads commands from the output of a build. None may come from the page.
  assert.ok(!/::|##\[/.test(terminal(r)), 'no build commands in the terminal');
  assert.ok(!/##\[/.test(json(r)), 'no build commands in JSON');
  const text = markdown(r);
  assert.ok(!CONTROL.test(text));
  const outside = text.replace(/`[^`\n]*`/g, '').replace(/<sub>.*<\/sub>/, '');
  assert.ok(!/(?<!\\)<(?!sub)/.test(outside), 'no HTML in Markdown');
  assert.ok(!/(?<!\\)\]\(/.test(outside), 'no links in Markdown');
  for (const line of text.split('\n').filter((l) => l.startsWith('| **'))) assert.equal(line.replace(/\\\|/g, '').split('|').length, 5, 'the table keeps its shape');
  assert.ok(!CONTROL.test(json(r)));
  assert.equal(JSON.parse(json(r)).services.length, r.services.length);
  const picture = await card(browser, r);
  assert.equal(readPng(picture).width, 1200);
});

test('a public site cannot reach this computer, the local network or cloud metadata', async () => {
  hits.length = 0;
  await run('reach', { how: ['silence', 'refuse', 'error'] });
  assert.deepEqual(hits, []);
  // The same page is allowed to when the person asks for it, which proves the test can fail.
  await run('reach', { allowPrivate: true });
  assert.ok(hits.length > 0);
});

test('a public site cannot redirect the visit to this computer', async () => {
  hits.length = 0;
  await assert.rejects(gotghosted({ url: `${site.at('go.evil.test')}/`, mapped: site.mapped, browser, how: ['silence'], watch: 3 }), /did not open/);
  assert.deepEqual(hits, []);
});

test('a page cannot forge what we measure', async () => {
  const r = await run('forge');
  assert.ok(r.normal.chars > 100, 'the real text is read');
  assert.equal(r.normal.buttons, 2, 'the real buttons are read');
  assert.equal(r.services[0].verdict, 'fine');
  assert.deepEqual((await openReport(html(r))).wrong, []);
});

test('a name that points at a private address is refused after the lookup', async () => {
  hits.length = 0;
  let turn = 0;
  const px = await startProxy({ resolve: async () => (turn++ % 2 ? ['127.0.0.1'] : ['93.184.216.34', '127.0.0.1']) });
  for (let i = 0; i < 4; i++) {
    const answer = await raw(px.url, `CONNECT rebind.example:${port} HTTP/1.1\r\nHost: rebind.example\r\n\r\n`);
    assert.match(answer, /^HTTP\/1\.1 502/);
  }
  const answer = await raw(px.url, `GET http://rebind.example:${port}/secret HTTP/1.1\r\nHost: rebind.example\r\n\r\n`);
  assert.ok(!answer.includes('family photos'));
  assert.deepEqual(hits, []);
  await px.close();
});

test('every way of writing a private address is recognised', () => {
  for (const ip of ['127.0.0.1', '127.255.255.254', '0.0.0.0', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
    '::1', '::', '[::1]', '::ffff:127.0.0.1', '::ffff:7f00:1', '0:0:0:0:0:ffff:a00:1', 'fe80::1', 'fe80::1%eth0', 'fc00::1', 'fd12:3456::1', 'ff02::1', '64:ff9b::7f00:1', '64:ff9b::10.0.0.1', '64:ff9b:1::1', '2002:7f00:1::', '2002:c0a8:101::1', '2001:0:4136:e378::1', 'fec0::1', '::127.0.0.1'])
    assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.15.0.1', '172.32.0.1', '192.167.1.1', '169.253.1.1', '100.128.0.1', '2606:4700::1111', '::ffff:8.8.8.8', '2a00:1450:4001::200e', '64:ff9b::808:808', '2002:808:808::1'])
    assert.equal(isPrivateAddress(ip), false, ip);
});

test('alerts, popups and leave-this-page traps are waved away', async () => {
  const r = await run('nag');
  assert.equal(r.services.length, 1);
  assert.equal(r.services[0].verdict, 'fine');
});

test('nothing is downloaded', async () => {
  const places = [process.cwd(), tmpdir(), join(homedir(), 'Downloads'), homedir()].filter(existsSync);
  await run('drop');
  for (const p of places) assert.ok(!readdirSync(p).some((f) => f.includes('malware')), p);
});

test('a page that hogs the processor ends in an answer, not a hang', { timeout: 120000 }, async () => {
  await assert.rejects(run('spin'), /stopped responding|blank/);
});

test('a page that reloads for ever ends in an answer', { timeout: 150000 }, async () => {
  const r = await run('loop').catch((e) => e);
  assert.ok(r.services || r.message);
});

test('a page that lies about itself changes nothing outside its own world', async () => {
  const r = await run('liar');
  assert.equal(r.host, 'liar.evil.test');
  assert.ok(r.normal.firstPaint >= 0 && r.normal.firstPaint < 60000);
  assert.ok(r.normal.chars > 100);
});

test('a page with far too much of everything stays within limits', { timeout: 240000 }, async () => {
  const r = await run('huge', { max: 2 });
  assert.ok(r.services.length <= 3);
  assert.ok(html(r).length < 20e6);
  assert.ok(terminal(r).length < 20000);
  assert.ok(json(r).length < 200000);
});

test('a page cannot lead the browser to local files', async () => {
  const r = await run('away').catch((e) => e);
  if (r.url) assert.match(r.url, /^http/);
  await assert.rejects(run('redirect'), /did not open/);
});

test('a frame cannot carry the whole page away', async () => {
  const r = await run('bomb');
  assert.equal(r.host, 'bomb.evil.test');
});

test('a page that sends itself elsewhere is tested where it lands, and the report says so', async () => {
  const r = await run('moved');
  assert.equal(r.host, 'landing.other.test');
  assert.ok(!r.services.some((x) => x.hosts.includes('moved.evil.test')));
  assert.match(terminal(r), /You asked for moved\.evil\.test, which sent us on to\s+landing\.other\.test/);
});

test('only web addresses are accepted', () => {
  for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'chrome://settings', 'ftp://x.com', 'view-source:https://x.com', 'https://user:pass@x.com', '', ' ', 'http://', 'https://[::1', 'about:blank', 'blob:https://x.com/1'])
    assert.throws(() => parseUrl(bad), Error, bad);
  for (const bad of ['./page.html', '../site', 'example..com', '.com']) assert.throws(() => parseUrl(bad), /not a web address/, bad);
  assert.equal(parseUrl('example.com.').href, 'https://example.com./');
  assert.equal(parseUrl('localhost:3000').href, 'http://localhost:3000/');
  assert.equal(parseUrl('example.com/a b').href, 'https://example.com/a%20b');
  assert.equal(parseUrl('example.com:8443').href, 'https://example.com:8443/');
});

function cli(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', timeout: 60000, env: { ...process.env, NO_COLOR: '1' } });
}

test('an address that looks like an option is never passed on as one', () => {
  for (const a of [['--', '--renderer-cmd-prefix=touch /tmp/pwned'], ['--gpu-launcher=touch /tmp/pwned'], ['--', 'file:///etc/passwd'], ['a.com', 'b.com'], ['a.com', '--watch', 'NaN'], ['a.com', '--parallel', '9999'], ['a.com', '--how', 'x\u001b[2J']]) {
    const r = cli(a, tmpdir());
    assert.equal(r.status, 2, a.join(' '));
    assert.ok(!CONTROL.test(r.stderr.replace(/[\r\n]/g, '')), 'errors carry no terminal commands');
    assert.ok(!r.stderr.includes('    at '), 'no stack traces');
  }
  assert.ok(!existsSync('/tmp/pwned'));
});

test('a file that is not one of our reports is never overwritten', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghost-out-'));
  const quick = ['--demo', '--only', 'Countcat', '--watch', '2', '--how', 'refuse', ...(process.env.GOTGHOSTED_NO_SANDBOX ? ['--no-sandbox'] : [])];
  writeFileSync(join(dir, 'index.html'), '<h1>My actual website</h1>');
  spawnSync('mkfifo', [join(dir, 'pipe.html')]);
  for (const [flag, name] of [['--out', 'index.html'], ['--out', 'pipe.html'], ['--md', 'index.html'], ['--card', 'index.html'], ['--out', '.']]) {
    const r = cli([...quick, flag, name], dir);
    assert.equal(r.status, 2, `${flag} ${name}: ${r.stderr}`);
  }
  assert.equal(readFileSync(join(dir, 'index.html'), 'utf8'), '<h1>My actual website</h1>');
  for (let i = 0; i < 2; i++) assert.equal(cli([...quick, '--out', 'r.html', '--md', 'r.md', '--card', 'r.png'], dir).status, 0, 'our own reports can be replaced');
  rmSync(dir, { recursive: true });
});

test('a report is never written through a planted link', { skip: process.platform === 'win32' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghost-link-'));
  const target = join(dir, 'precious');
  writeFileSync(target, 'keep me');
  symlinkSync(target, join(dir, 'gotghosted-shop.oldport.test.html'));
  const r = cli(['--demo', '--only', 'Countcat', '--watch', '2', '--how', 'refuse', ...(process.env.GOTGHOSTED_NO_SANDBOX ? ['--no-sandbox'] : [])], dir);
  assert.equal(r.status, 2, r.stderr);
  assert.equal(readFileSync(target, 'utf8'), 'keep me');
  rmSync(dir, { recursive: true });
});

function raw(url, bytes, ms = 1500) {
  return new Promise((resolve) => {
    const u = new URL(url);
    let got = '';
    const s = connect(Number(u.port), u.hostname, () => s.write(bytes));
    const done = () => { s.destroy(); resolve(got); };
    s.on('data', (d) => { got += d.toString('latin1'); }).on('close', done).on('error', done);
    setTimeout(done, ms);
  });
}

test('the proxy survives nonsense and only listens to this computer', { timeout: 60000 }, async () => {
  const px = await startProxy();
  assert.match(px.url, /^http:\/\/127\.0\.0\.1:/);
  const junk = ['CONNECT\r\n\r\n', 'CONNECT : HTTP/1.1\r\n\r\n', 'CONNECT a:99999 HTTP/1.1\r\n\r\n', 'CONNECT a@b:80 HTTP/1.1\r\n\r\n', 'CONNECT [::1]:80 HTTP/1.1\r\n\r\n', 'GET / HTTP/1.1\r\nHost: x\r\n\r\n', 'GET ftp://x/ HTTP/1.1\r\n\r\n', 'GET http://127.0.0.1/ HTTP/1.1\r\nHost: x\r\n\r\n',
    'POST http://a.invalid/ HTTP/1.1\r\nContent-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\nX', '\0\0\0\0', '\x16\x03\x01\x02\x00\x01\x00', `GET http://a/${'a'.repeat(300000)} HTTP/1.1\r\n\r\n`, 'PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n', 'GET http://a\r\nEvil: 1 HTTP/1.1\r\n\r\n'];
  for (let i = 0; i < 120; i++) junk.push(Array.from({ length: 60 }, () => String.fromCharCode(Math.floor(Math.random() * 256))).join(''));
  const answers = await Promise.all(junk.map((j) => raw(px.url, j, 700)));
  for (const a of answers) assert.ok(!/^HTTP\/1\.1 200/.test(a));
  await px.close();
});

test('broken and oversized pictures are refused without damage', () => {
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4, 'latin1'); data.copy(b, 8); return b; };
  const png = (w, h, raw_, color = 2) => { const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = color; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw_)), chunk('IEND', Buffer.alloc(0))]); };
  const good = png(16, 16, Buffer.alloc((16 * 3 + 1) * 16, 1));
  assert.equal(readPng(good).width, 16);
  assert.throws(() => readPng(png(100000, 100000, Buffer.alloc(10))));
  assert.throws(() => readPng(png(4000, 4000, Buffer.alloc(10))));
  assert.throws(() => readPng(png(16, 16, Buffer.alloc(50e6)))); // a bomb
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 3000; i++) {
    const bad = Buffer.from(good);
    for (let k = 0; k <= rnd(6); k++) bad[rnd(bad.length)] = rnd(256);
    try { ink(blocks(readPng(bad.subarray(0, rnd(4) ? bad.length : rnd(bad.length))))); } catch (e) { assert.ok(e instanceof Error); }
  }
});

test('nothing is left behind', { skip: process.platform === 'win32' }, async () => {
  const mine = () => readdirSync(tmpdir()).filter((f) => /^gotghosted-/.test(f)).length;
  const was = mine();
  const b = await launch({ sandbox: !process.env.GOTGHOSTED_NO_SANDBOX });
  assert.equal(mine(), was + 1);
  const { pid } = b.child;
  await b.close();
  assert.equal(mine(), was);
  assert.throws(() => process.kill(pid, 0));
});
