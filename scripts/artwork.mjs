// Draws the pictures in docs/assets from the real demo report, so they always
// match what the tool does. Needs Playwright and ffmpeg.
//   PLAYWRIGHT_FROM=/path/to/node_modules/playwright/index.js node scripts/artwork.mjs
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gotghosted, html, launch } from '../src/index.js';
import { esc, FACES, GHOST } from '../src/report/html.js';
import { startDemo } from '../demo/server.js';

const out = new URL('../docs/', import.meta.url).pathname;
mkdirSync(join(out, 'assets'), { recursive: true });
const shop = await startDemo();
const browser = await launch();
const report = await gotghosted({ url: shop.url, mapped: shop.mapped, names: shop.names, browser });
await browser.close(); await shop.close();
report.url = report.url.replace(/:\d+/, '');
for (const s of report.services) for (const f of s.fixes) if (f.code) f.code = f.code.replace(/(\.test):\d+/g, '$1');
writeFileSync(join(out, 'demo.html'), html(report));

// The web page: the same shop, with a switch for every service.
mkdirSync(join(out, 'assets/shop'), { recursive: true });
writeFileSync(join(out, 'assets/shop/normal.jpg'), report.normal.shot);
const shopData = report.services.map((s) => {
  const r = s.results.find((x) => x.how === 'silence');
  const blank = r.verdict === 'blank' || r.paint >= 2000;
  if (!blank) writeFileSync(join(out, `assets/shop/${s.id}.jpg`), r.visit.shot);
  return { id: s.id, name: s.name, about: s.about, verdict: s.verdict, file: s.files[0], blank, marks: r.marks?.length ? r.marks : undefined, why: r.why.slice(0, 1).join(' ') || 'No visible difference. Nobody would miss it.' };
});
const faq = [
  ['What happens to my website if Cloudflare goes down?', 'If your own site is served through Cloudflare, visitors get an error page and nothing on the page can change that. gotghosted tells you when that is the case. If only services you use are behind Cloudflare, it cuts off all of them together and shows what is left of your page.'],
  ['What happens if Google Fonts is slow or blocked?', 'If the font stylesheet sits in the head of your page, which is how most people add it, the browser draws nothing until it arrives. In our test of 59 popular project sites, 12 of the 16 that use Google Fonts went blank. Hosting the font files yourself fixes it.'],
  ['How do I find a single point of failure on my website?', 'Run gotghosted on the address. It lists every outside service the page uses, cuts each one off in turn, and marks the ones that leave visitors with a blank or broken page.'],
  ['Does it take my site down?', 'No. Your site is opened in a browser on your own machine, and the outage only exists inside that browser. The services never notice, because the requests to them stop at your machine.'],
  ['Which services can it cut off?', 'Any host your page talks to. About 140 are known by name, such as Google Fonts, Stripe, Cloudflare, jsDelivr, HubSpot and Intercom. The rest show up under their address.'],
  ['Does it work on a local site or a preview?', 'Yes. Give it localhost:3000 instead of a public address. The GitHub Action does the same in a pull request and can stop a release that would go blank.'],
  ['What does it not see?', 'Other pages, anything after a click and anything behind a login. If your own hosting or DNS goes down, the whole page goes with it, and no change to the page can prevent that.'],
  ['Is anything uploaded?', 'No. The report is one file on your computer that loads nothing from the internet.'],
];
const study = existsSync(new URL('./study.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('./study.json', import.meta.url))) : null;
const script = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
// Until the package is on npm this runs straight from GitHub.
const RUN = 'npx github:aijacob/gotghosted';
const fill = { '/*RUN*/': RUN, '/*FACES*/': FACES(), '<!--GHOST-->': GHOST(), '/*SHOP*/': script(shopData),
  '<!--PICK-->': shopData.map((s) => `<label><input type="checkbox" aria-label="Cut off ${esc(s.name)}">${esc(s.name)}<small>${esc(s.about)}</small></label>`).join(''),
  '<!--FAQ-->': faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n'),
  '<!--STUDY-->': study ? `<section><h2>${esc(study.title)}</h2><p>${esc(study.how)}</p><ul class="nums">${study.numbers.map(([n, x]) => `<li><b>${esc(n)}</b>${esc(x)}</li>`).join('')}</ul></section>` : '',
  '/*LD*/': script({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'SoftwareApplication', name: 'gotghosted', applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux', url: 'https://aijacob.github.io/gotghosted/', image: 'https://aijacob.github.io/gotghosted/assets/social.png', description: 'Free, open source outage tester. It cuts off each third-party service a website depends on, one at a time, in a real browser, and shows what visitors would see.', keywords: 'third-party outage test, single point of failure, SPOF test, frontend chaos engineering, website resilience, render-blocking third parties, Cloudflare outage, Google Fonts blank page', codeRepository: 'https://github.com/aijacob/gotghosted', license: 'https://opensource.org/license/mit', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@type': 'Person', name: 'Athul Iyju Jacob', url: 'https://athuliyjujacob.com' } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }) };
let web = readFileSync(new URL('./page.html', import.meta.url), 'utf8');
for (const [mark, text] of Object.entries(fill)) web = web.split(mark).join(text);
writeFileSync(join(out, 'index.html'), web);

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_FROM || 'playwright');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const shot = `data:image/jpeg;base64,${report.normal.shot.toString('base64')}`;

const poster = (high, text) => `<!doctype html><meta charset="utf-8"><style>${FACES()}
*{box-sizing:border-box}body{margin:0;width:1280px;height:${high}px;background:#ffd0dc;color:#4a0f26;font:27px/1.35 Instrument;position:relative;overflow:hidden}
.ghost{fill:#fff}.eye{fill:#4a0f26}h1{position:absolute;left:64px;top:${high > 600 ? 56 : 40}px;margin:0;font:86px/.98 Bagel;width:640px}
.p{position:absolute;left:66px;top:${high > 600 ? 338 : 312}px;width:600px;margin:0;font-size:30px}
.brand{position:absolute;left:64px;bottom:${high > 600 ? 52 : 40}px;display:flex;align-items:center;gap:14px;font:44px/1 Bagel}.brand .ghost{width:54px;height:54px}
.win{position:absolute;left:720px;top:${(high - 524) / 2}px;width:640px;height:524px;background:#fff;border:4px solid #4a0f26;border-radius:16px}
.chat{position:absolute;left:772px;right:56px;top:${(high - 524) / 2 + 54}px;display:flex;flex-direction:column;align-items:flex-end}
.b{background:#d81e4a;color:#fff;border-radius:28px 28px 6px 28px;padding:14px 24px;margin-top:16px;font-size:30px}
small{color:#8a5567;font-size:20px;margin-top:6px}.g{position:absolute;left:790px;bottom:${(high - 524) / 2 + 50}px;width:150px;height:150px}.g path{fill:#ffd0dc}
</style><h1>Your website just got ghosted</h1><p class="p">${text}</p><div class="brand">${GHOST()}gotghosted</div>
<div class="win"></div><div class="chat"><div class="b">Hey fonts, can I get inter.css?</div><small>Delivered</small><div class="b">There are people waiting</div><small>Delivered</small><div class="b">Hello??</div><small>Delivered 8 seconds ago</small></div>${GHOST('ghost g')}`;

const page = await b.newPage({ viewport: { width: 1280, height: 640 } });
await page.setContent(poster(640, '18 of 59 popular project sites go blank when one service they use hangs. Would yours?')); await page.waitForTimeout(400);
await page.screenshot({ path: join(out, 'assets/social.png') });

// The rest is shown smaller than it is drawn, so it is drawn at twice the size.
const sharp = await (await b.newContext({ deviceScaleFactor: 2 })).newPage();
const draw = async (name, width, height, markup) => {
  await sharp.setViewportSize({ width, height });
  await sharp.setContent(markup); await sharp.waitForTimeout(400);
  await sharp.screenshot({ path: join(out, 'assets', name), omitBackground: true, ...(name.endsWith('.jpg') ? { type: 'jpeg', quality: 86 } : {}) });
};
await draw('banner.png', 1280, 560, poster(560, 'See what visitors get when a service your site depends on goes down.'));
for (const [name, text, fill_, ink] of [['button-report.png', 'Open an example report', '#d81e4a', '#fff'], ['button-try.png', 'Cut something off yourself', '#4a0f26', '#fff']]) {
  const wide_ = text.length * 11 + 60;
  await draw(name, wide_, 54, `<!doctype html><meta charset="utf-8"><style>${FACES()}body{margin:0;background:transparent}div{height:54px;display:grid;place-items:center;background:${fill_};color:${ink};border-radius:27px 27px 6px 27px;font:600 20px Instrument}</style><div>${text}</div>`);
}

// All five verdicts next to each other, with the real screenshots.
const of = (name) => { const s = report.services.find((x) => x.name === name); return s.results.find((x) => x.how === 'silence'); };
const pic = (r) => `<img src="data:image/jpeg;base64,${r.visit.shot.toString('base64')}">${(r.marks || []).length ? `<svg viewBox="0 0 1280 800">${r.marks.map(([x, y, w, h]) => `<rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="10"/><path d="M${x - 6} ${y + h + 6}L${x + w + 6} ${y - 6}"/>`).join('')}</svg>` : ''}`;
const none = (text) => `<div class="none"><div>${GHOST()}${text}</div></div>`;
const panels = [
  ['Normal', 'Everything answers', `<img src="${shot}">`],
  ['Fine', 'Without analytics, nobody notices', pic(of('Countcat'))],
  ['Scratched', 'Without the image host, still usable', pic(of('Pixelpier'))],
  ['Slow', 'The A/B test tool hangs for a while', none('Blank for the first 4 seconds')],
  ['Broken', 'Without the code host, 6 dead buttons', pic(of('Libhub'))],
  ['Blank', 'The font service hangs', none('Still nothing after 8 seconds')],
];
await draw('verdicts.jpg', 1280, 722, `<!doctype html><meta charset="utf-8"><style>${FACES()}
*{box-sizing:border-box}body{margin:0;background:#ffd0dc;color:#4a0f26;font:19px/1.35 Instrument;padding:34px 34px 0;display:grid;grid-template-columns:repeat(3,1fr);gap:26px 24px;align-content:start}
.w{background:#fff;border:3px solid #4a0f26;border-radius:12px;overflow:hidden;aspect-ratio:1280/800;position:relative}.w img{width:100%;display:block}
.w svg:not(.ghost){position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#d81e4a;stroke-width:8}
.none{height:100%;display:grid;place-items:center;text-align:center;color:#8a5567}.ghost{fill:#ffd0dc;width:72px;height:72px;display:block;margin:0 auto 8px}.eye{fill:#4a0f26}
b{font:30px/1 Bagel;display:block;margin:13px 0 4px}
</style>${panels.map(([name, text, inside]) => `<div><div class="w">${inside}</div><b>${name}</b>${text}</div>`).join('')}`);

const race = `<!doctype html><meta charset="utf-8"><style>${FACES()}
*{box-sizing:border-box}body{margin:0;width:1080px;height:470px;background:#ffd0dc;color:#4a0f26;font:22px/1.4 Instrument;position:relative;overflow:hidden}
.ghost{fill:#ffd0dc;width:84px;height:84px;display:block;margin:0 auto 8px}.eye{fill:#4a0f26}
.w{position:absolute;top:74px;width:500px;height:312.5px;background:#fff;border:3px solid #4a0f26;border-radius:12px;overflow:hidden}.l{left:28px}.r{right:28px}
.w img{width:100%;display:block}.none{height:100%;display:grid;place-items:center;text-align:center;color:#8a5567}
h2{position:absolute;top:22px;margin:0;font:27px/1.2 Bagel}.hl{left:30px}.hr{left:554px}
.t{position:absolute;top:404px;font-size:23px;font-weight:600}.tl{left:30px}.tr{left:554px}
</style><h2 class="hl">On a normal day</h2><h2 class="hr">When the font service hangs</h2><div class="w l"><img id="n" src="${shot}" hidden></div><div class="w r"><div class="none" id="g" hidden><div>${GHOST()}Still nothing</div></div></div><div class="t tl" id="a"></div><div class="t tr" id="c"></div>
<script>window.at=(s)=>{n.hidden=s<.2;g.hidden=s<3;a.textContent=s<.2?'0.0 s':'Loaded in 0.1 s';c.textContent=s>=8?'Still blank after 8 s':s.toFixed(1)+' s'}</script>`;
const dir = mkdtempSync(join(tmpdir(), 'race-'));
await page.setViewportSize({ width: 1080, height: 470 });
await page.setContent(race); await page.waitForTimeout(400);
let i = 0;
const frame = async (s) => { await page.evaluate((x) => window.at(x), s); await page.screenshot({ path: join(dir, `${String(i++).padStart(4, '0')}.png`) }); };
for (let s = 0; s <= 8; s += 0.1) await frame(Math.round(s * 10) / 10);
for (let k = 0; k < 25; k++) await frame(8);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '10', '-i', join(dir, '%04d.png'), '-vf', 'split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', join(out, 'assets/race.gif')]);
rmSync(dir, { recursive: true });

const wide = await b.newPage({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 1.5 });
await wide.goto(`file://${join(out, 'demo.html')}`); await wide.waitForTimeout(500);
await wide.screenshot({ path: join(out, 'assets/report.png') });
await b.close();
console.log('docs/assets is up to date');
