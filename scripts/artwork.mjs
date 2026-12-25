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
  ['Does it take my site down?', 'No. Your site is opened in a browser on your own machine, and the outage only exists inside that browser. The services never notice, because the requests to them stop at your machine.'],
  ['Which services can it cut off?', 'Any host your page talks to. More than 150 are known by name, such as Google Fonts, Stripe, Cloudflare, jsDelivr, HubSpot and Intercom. The rest show up under their address.'],
  ['Does it work on a local site or a preview?', 'Yes. Try gotghosted localhost:3000. The GitHub Action does the same in a pull request and can stop a release that would go blank.'],
  ['What does it not see?', 'Other pages, anything after a click and anything behind a login. If your own hosting or DNS goes down, the whole page goes with it, and no change to the page can prevent that.'],
  ['Is anything uploaded?', 'No. The report is one file on your computer that loads nothing from the internet.'],
];
const study = existsSync(new URL('./study.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('./study.json', import.meta.url))) : null;
const script = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const fill = { '/*FACES*/': FACES(), '<!--GHOST-->': GHOST(), '/*SHOP*/': script(shopData),
  '<!--PICK-->': shopData.map((s) => `<label><input type="checkbox" aria-label="Cut off ${esc(s.name)}">${esc(s.name)}<small>${esc(s.about)}</small></label>`).join(''),
  '<!--FAQ-->': faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n'),
  '<!--STUDY-->': study ? `<section><h2>${esc(study.title)}</h2><p>${esc(study.how)}</p><ul class="nums">${study.numbers.map(([n, x]) => `<li><b>${esc(n)}</b>${esc(x)}</li>`).join('')}</ul></section>` : '',
  '/*LD*/': script({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'SoftwareApplication', name: 'gotghosted', applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux', url: 'https://aijacob.github.io/gotghosted/', image: 'https://aijacob.github.io/gotghosted/assets/social.png', description: 'Outage tester that cuts off each third-party service a website depends on and shows what visitors would see.', license: 'https://opensource.org/license/mit', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@type': 'Person', name: 'Athul Iyju Jacob', url: 'https://athuliyjujacob.com' } },
    { '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }] }) };
let web = readFileSync(new URL('./page.html', import.meta.url), 'utf8');
for (const [mark, text] of Object.entries(fill)) web = web.split(mark).join(text);
writeFileSync(join(out, 'index.html'), web);

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_FROM || 'playwright');
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const shot = `data:image/jpeg;base64,${report.normal.shot.toString('base64')}`;

const social = `<!doctype html><meta charset="utf-8"><style>${FACES()}
*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;background:#ffd0dc;color:#4a0f26;font:27px/1.35 Instrument;position:relative;overflow:hidden}
.ghost{fill:#fff}.eye{fill:#4a0f26}h1{position:absolute;left:64px;top:58px;margin:0;font:86px/.98 Bagel;width:640px}
.p{position:absolute;left:66px;top:352px;width:530px;margin:0;font-size:30px}
.cmd{position:absolute;left:64px;bottom:56px;background:#4a0f26;color:#fff;border-radius:10px;padding:14px 22px;font:26px/1.3 ui-monospace,Menlo,Consolas,"DejaVu Sans Mono",monospace}
.win{position:absolute;left:720px;top:58px;width:640px;height:524px;background:#fff;border:4px solid #4a0f26;border-radius:16px}
.chat{position:absolute;left:772px;right:56px;top:112px;display:flex;flex-direction:column;align-items:flex-end}
.b{background:#d81e4a;color:#fff;border-radius:28px 28px 6px 28px;padding:14px 24px;margin-top:16px;font-size:30px}
small{color:#8a5567;font-size:20px;margin-top:6px}.g{position:absolute;left:790px;bottom:108px;width:150px;height:150px}.g path{fill:#ffd0dc}
</style><h1>Your website just got ghosted</h1><p class="p">See what visitors get when a service your site depends on goes down.</p><div class="cmd">npx gotghosted yoursite.com</div>
<div class="win"></div><div class="chat"><div class="b">Hey fonts, can I get inter.css?</div><small>Delivered</small><div class="b">There are people waiting</div><small>Delivered</small><div class="b">Hello??</div><small>Delivered 8 seconds ago</small></div>${GHOST('ghost g')}`;

const page = await b.newPage({ viewport: { width: 1280, height: 640 } });
await page.setContent(social); await page.waitForTimeout(400);
await page.screenshot({ path: join(out, 'assets/social.png') });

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

const wide = await b.newPage({ viewport: { width: 1280, height: 1000 } });
await wide.goto(`file://${join(out, 'demo.html')}`); await wide.waitForTimeout(500);
await wide.screenshot({ path: join(out, 'assets/report.png') });
await b.close();
console.log('docs/assets is up to date');
