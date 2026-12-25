// The built-in shop has an answer key. This runs the real thing, in a real
// browser, and checks every answer.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { gotghosted, launch, html, terminal } from '../src/index.js';
import { ANSWERS, startDemo } from '../demo/server.js';

let browser; let shop;
before(async () => { shop = await startDemo(); browser = await launch({ sandbox: !process.env.GOTGHOSTED_NO_SANDBOX }); });
after(async () => { await browser?.close(); await shop?.close(); });

for (const phone of [false, true]) {
  test(`every service in the shop gets the right verdict, ${phone ? 'phone' : 'desktop'}`, { timeout: 300000 }, async () => {
    const r = await gotghosted({ url: shop.url, mapped: shop.mapped, names: shop.names, browser, phone });
    const got = Object.fromEntries(r.services.map((s) => [s.hosts[0], Object.fromEntries(s.results.map((x) => [x.how, x.verdict]))]));
    assert.deepEqual(got, ANSWERS);
    assert.equal(r.attachment, 'clingy');
    const by = (name) => r.services.find((s) => s.name === name);
    assert.match(by('Typehouse Fonts').fixes[0].code, /media="print"/);
    assert.match(by('Libhub').fixes[0].text, /buttons depend on this script/);
    assert.match(by('Splitter').results[0].why[0], /stays blank for 4/);
    assert.match(html(r), /goes blank without Typehouse Fonts/);
    assert.match(terminal(r), /BLANK +Typehouse Fonts/);
  });
}

test('an error page is a third kind of outage', { timeout: 120000 }, async () => {
  const r = await gotghosted({ url: shop.url, mapped: shop.mapped, names: shop.names, browser, how: ['error'], only: ['Libhub', 'Countcat'] });
  assert.deepEqual(r.services.map((s) => [s.name, s.verdict]), [['Libhub', 'broken'], ['Countcat', 'fine']]);
});

test('an address that never answers is named, not tested', async () => {
  const page = (_q, res, at) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><h1>Leftovers</h1><p>${'Some words here. '.repeat(20)}</p><img src="http://blueprint.local/a.png"><script async src="${at('tags.countcat.test')}/count.js"></script>`); };
  const old = await startDemo({ pages: { 'old.oldport.test/': page } });
  const r = await gotghosted({ url: `${old.at('old.oldport.test')}/`, mapped: old.mapped, browser, how: ['refuse'] });
  await old.close();
  assert.deepEqual(r.neverAnswers, ['blueprint.local']);
  assert.deepEqual(r.services.map((s) => s.hosts[0]), ['tags.countcat.test']);
  assert.match(terminal(r), /Never answered, even on a normal day.*blueprint\.local/);
});

test('asking for a service the page does not use says what it does use', async () => {
  await assert.rejects(gotghosted({ url: shop.url, mapped: shop.mapped, names: shop.names, browser, only: ['Stripe'] }), /does not use Stripe\. It uses: .*Starly/);
});
