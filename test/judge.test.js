import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advise, attachment, judge, normal, turnedAway, worst } from '../src/judge.js';
import { groupProviders, groupServices, knownService, providerOf, siteOf } from '../src/services.js';
import { onlyFonts } from '../src/visit.js';
import { clean, headline } from '../src/words.js';
import { upstreamFor } from '../src/proxy.js';

const words = Array.from({ length: 40 }, (_, i) => `Sentence number ${i}`);
const look = (o = {}) => ({ firstPaint: 300, chars: 600, near: 300, texts: words, images: { ok: 4, total: 4 }, frames: [], fonts: [], tags: [], domReady: 400, ...o });
const visit = (o = {}, l = {}) => ({ look: look(l), buttons: [['Buy', 1], ['Menu', 1], ['Search', 1]], frames: [{ at: 1000, ink: 0.5 }], ink: 0.5, grid: null, took: 5500, requests: [], ...o });
const n = normal([visit(), visit()]);
const tag = (o) => ({ tag: 'script', url: 'https://cdn.x.com/a.js', async: false, defer: false, module: false, injected: false, media: '', blocking: true, ...o });

test('a page that never paints is blank', () => {
  const r = judge(n, visit({}, { firstPaint: null }), ['cdn.x.com']);
  assert.equal(r.verdict, 'blank');
  assert.match(r.why[0], /still blank after 5\.5 s/);
});
test('an identical page is fine', () => assert.deepEqual(judge(n, visit(), ['cdn.x.com']).why, []));
test('a late page is slow', () => assert.equal(judge(n, visit({}, { firstPaint: 4100 }), []).verdict, 'slow'));
test('a second more is not slow', () => assert.equal(judge(n, visit({}, { firstPaint: 1300 }), []).verdict, 'fine'));
test('dead buttons break a page', () => {
  const r = judge(n, visit({ buttons: [['Buy', 0, 1, 2, 30, 10], ['Menu', 0, 5, 5, 9, 9], ['Search', 1]] }), []);
  assert.equal(r.verdict, 'broken');
  assert.match(r.why[0], /2 buttons are on screen but do nothing: “Buy”, “Menu”/);
  assert.deepEqual(r.marks, [[1, 2, 30, 10], [5, 5, 9, 9]]);
  assert.equal(judge(n, visit({ buttons: [['Buy', 0, 1, 2, 30, 10], ['Menu', 1], ['Search', 1]] }), []).verdict, 'scratched', 'one of three is a scratch');
});
test('half the text gone breaks a page', () => assert.equal(judge(n, visit({}, { chars: 200, near: 100, texts: words.slice(0, 10) }), []).verdict, 'broken'));
test('a missing line is a scratch', () => assert.equal(judge(n, visit({}, { chars: 580, texts: words.slice(1) }), []).verdict, 'scratched'));
test('a cookie wall that never appears does not break the page', () => {
  assert.equal(judge(n, visit({}, { near: 100, chars: 580, texts: words.slice(1) }), []).verdict, 'scratched');
});
test('a visit during which the site itself refused us does not count', () => {
  const q = (host, status, type = 'Fetch') => ({ host, status, type });
  const calm = [visit({ requests: [q('me.com', 200)] })];
  assert.equal(turnedAway(visit({ requests: [q('me.com', 429)] }), calm, ['x.com']), true);
  assert.equal(turnedAway(visit({ requests: [q('x.com', 503)] }), calm, ['x.com']), false);
  assert.equal(turnedAway(visit({ requests: [q('me.com', 404)] }), calm, ['x.com']), false);
});
test('a missing cookie banner is a scratch, not a break', () => {
  const many = normal([1, 2].map(() => visit({ buttons: [...'abcdefg'].map((x) => [`Button ${x}`, 1]).concat([['Accept', 1], ['Reject', 1], ['Settings', 1]]) })));
  assert.equal(judge(many, visit({ buttons: [...'abcdefg'].map((x) => [`Button ${x}`, 1]) }), []).verdict, 'scratched');
});
test('an unfinished start with nothing to see is fine, but noted', () => {
  const r = judge(n, visit({}, { domReady: null }), []);
  assert.equal(r.verdict, 'fine');
  assert.equal(r.stuck, true);
});
test('text that differs between normal visits is not counted', () => {
  const noisy = normal([visit({}, { texts: [...words, 'Ad one is here'] }), visit({}, { texts: [...words, 'Ad two is here'] })]);
  assert.ok(!noisy.texts.includes('Ad one is here'));
});
test('a crash, a hang and a refusal are all blank', () => {
  assert.equal(judge(n, visit({ crashed: true }), []).verdict, 'blank');
  assert.equal(judge(n, { ...visit(), look: null }, []).verdict, 'blank');
  assert.equal(judge(n, visit({ refused: 'x' }), []).verdict, 'blank');
});
test('worst picks the worst', () => assert.equal(worst(['fine', 'slow', 'scratched']), 'slow'));

const base = (tags) => ({ ...n, tags, fontSheets: [] });
test('advice: a script the buttons need is copied, one that is only in the way becomes async', () => {
  const t = [tag({ defer: true })];
  const needed = advise('broken', base(t), ['cdn.x.com'], [], [{ how: 'silence', buttons: 3 }, { how: 'refuse', buttons: 3 }]);
  assert.match(needed[0].text, /buttons depend on this script/);
  const queue = advise('broken', base(t), ['cdn.x.com'], [], [{ how: 'silence', buttons: 3 }, { how: 'refuse', buttons: 0 }]);
  assert.match(queue[0].text, /waits in line/);
  assert.equal(queue[0].code, '<script async src="https://cdn.x.com/a.js"></script>');
});
test('advice: font stylesheets and other stylesheets are told apart', () => {
  const url = 'https://fonts.x.com/css?a=1&b=2';
  const t = [tag({ tag: 'link', url })];
  assert.match(advise('blank', { ...base(t), fontSheets: [url] }, ['fonts.x.com'], [])[0].text, /font stylesheet/);
  assert.match(advise('blank', base(t), ['fonts.x.com'], [])[0].text, /until this stylesheet/);
});
test('advice: a fix can be pasted, however long the address', () => {
  const url = `https://fonts.x.com/css2?family=${'Inter:wght@400;500&family='.repeat(20)}End`;
  const fix = advise('blank', { ...base([tag({ tag: 'link', url })]), fontSheets: [url] }, ['fonts.x.com'], [])[0].code;
  assert.ok(fix.includes('End') && !fix.includes('…'));
});
test('advice: code is escaped and nothing is said when nothing is wrong', () => {
  const t = [tag({ url: 'https://cdn.x.com/a.js?"><img src=x>' })];
  assert.ok(!advise('blank', base(t), ['cdn.x.com'], [])[0].code.includes('"><img'));
  assert.deepEqual(advise('scratched', base(t), ['cdn.x.com'], []), []);
});

test('sites are told apart', () => {
  for (const [host, site] of [['www.shop.co.uk', 'shop.co.uk'], ['a.github.io', 'a.github.io'], ['d1.cloudfront.net', 'd1.cloudfront.net'], ['cdn.shop.ae', 'shop.ae'], ['localhost', 'localhost'], ['10.0.0.1', '10.0.0.1'], ['[::1]', '::1']]) assert.equal(siteOf(host), site);
});
test('well-known services have names, look-alikes do not', () => {
  assert.equal(knownService('fonts.gstatic.com').name, 'Google Fonts');
  assert.equal(knownService('js.stripe.com').name, 'Stripe');
  assert.equal(knownService('notstripe.com'), null);
  assert.equal(knownService('stripe.com.evil.net'), null);
  assert.equal(knownService('constructor'), null);
});
test('providers are read from their own headers', () => {
  assert.equal(providerOf({ 'CF-RAY': 'x' }), 'Cloudflare');
  assert.equal(providerOf({ 'x-served-by': 'cache-dxb1' }), 'Fastly');
  assert.equal(providerOf({ server: 'nginx' }), null);
  assert.equal(providerOf(null), null);
});
test('hosts become services, and one provider behind several becomes a shared row', () => {
  const hosts = [{ host: 'me.com', provider: 'Cloudflare' }, { host: 'fonts.googleapis.com' }, { host: 'fonts.gstatic.com' }, { host: 'a.one.com', provider: 'Cloudflare' }, { host: 'b.two.com', provider: 'Cloudflare' }, { host: 'api.me.com' }];
  const s = groupServices(hosts, 'me.com');
  assert.deepEqual(s.map((x) => x.name), ['Google Fonts', 'one.com', 'two.com', 'api.me.com']);
  assert.equal(s[3].own, true);
  const p = groupProviders(hosts, s, 'me.com');
  assert.deepEqual(p.map((x) => [x.name, x.hosts]), [['All of Cloudflare', ['a.one.com', 'b.two.com']]]);
});
test('font-only stylesheets are recognised', () => {
  assert.equal(onlyFonts('/* latin */@font-face{font-family:A;src:url(x)}\n@font-face{font-family:B}'), true);
  assert.equal(onlyFonts('@font-face{font-family:A}.a{color:red}'), false);
  assert.equal(onlyFonts('.a{color:red}'), false);
  assert.equal(onlyFonts(''), false);
  assert.equal(onlyFonts('/*'.repeat(200000)), false);
  assert.equal(onlyFonts('@font-face'.repeat(100000)), true);
});
test('the headline follows the worst result', () => {
  const s = (name, verdict) => ({ name, verdict, results: [], hosts: [] });
  const r = (services) => ({ host: 'a.com', services });
  assert.equal(headline(r([s('A', 'blank'), s('B', 'broken')])), 'a.com goes blank without A.');
  assert.equal(headline(r([s('A', 'broken'), s('B', 'broken')])), 'a.com breaks without A and B.');
  assert.equal(headline(r([])), 'a.com doesn’t depend on anyone else.');
  assert.equal(attachment([s('A', 'blank')]), 'clingy');
  assert.equal(attachment([s('A', 'slow')]), 'anxious');
  assert.equal(attachment([s('A', 'scratched')]), 'secure');
});
test('text from a page loses its tricks', () => {
  assert.equal(clean('a\u001b[31mb\u202ec\u0000d\u{e0041}'), 'a [31mbc d');
  assert.equal(clean('x'.repeat(50), 10), `${'x'.repeat(9)}…`);
});
test('company proxies are honoured, and never used for local names', () => {
  const env = { HTTPS_PROXY: 'http://u:p%40@proxy.corp:3128', NO_PROXY: 'internal.corp,.skip.me' };
  assert.equal(upstreamFor('example.com', env).port, 3128);
  assert.equal(upstreamFor('example.com', env).auth, `Basic ${Buffer.from('u:p@').toString('base64')}`);
  assert.equal(upstreamFor('localhost', env), null);
  assert.equal(upstreamFor('192.168.1.5', env), null);
  assert.equal(upstreamFor('a.skip.me', env), null);
  assert.equal(upstreamFor('example.com', {}), null);
});
