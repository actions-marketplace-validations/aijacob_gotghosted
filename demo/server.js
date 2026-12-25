// A small shop with seven outside services, all invented and all running on
// this machine. Every kind of damage gotghosted can find happens here, so it
// doubles as the answer key for the tests. No internet needed.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = (name) => readFileSync(fileURLToPath(new URL(name, import.meta.url)));

export const SHOP = 'shop.oldport.test';

const goods = {
  duffel: ['#ffc53d', '<path d="M95 105q75-60 150 0" fill="none" stroke="#0d3b3e" stroke-width="12"/><rect x="55" y="105" width="230" height="110" rx="42" fill="#0d3b3e"/><rect x="100" y="105" width="16" height="110" fill="#ff7a59"/><rect x="224" y="105" width="16" height="110" fill="#ff7a59"/><rect x="140" y="140" width="60" height="34" rx="6" fill="#ffe7ae"/>'],
  jacket: ['#ff9d85', '<path d="M125 60h90l55 40 20 110-45 8-15-60v80H110v-80l-15 60-45-8 20-110z" fill="#0d3b3e"/><path d="M125 60q45 45 90 0l-20 40h-50z" fill="#ffc53d"/><path d="M170 100v138" stroke="#ffe7ae" stroke-width="6"/><rect x="122" y="165" width="34" height="8" fill="#ffe7ae"/><rect x="184" y="165" width="34" height="8" fill="#ffe7ae"/>'],
  flask: ['#9fd8cf', '<rect x="130" y="80" width="80" height="150" rx="18" fill="#0d3b3e"/><rect x="142" y="48" width="56" height="38" rx="8" fill="#ff7a59"/><rect x="130" y="130" width="80" height="26" fill="#ffc53d"/>'],
  cap: ['#d9d3f2', '<path d="M85 160q0-85 85-85t85 85z" fill="#ff7a59"/><path d="M80 160h180q45 6 50 34-70-24-230-10z" fill="#0d3b3e"/><circle cx="170" cy="76" r="8" fill="#0d3b3e"/>'],
};
const picture = ([back, art]) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 260" width="340" height="260"><rect width="340" height="260" fill="${back}"/>${art}</svg>`;

const items = [
  ['duffel', 'Harbour duffel', 'Waxed canvas, 40 litres', 'AED 420'],
  ['jacket', 'Deck jacket', 'Keeps spray out, lets heat go', 'AED 690'],
  ['flask', 'Night shift flask', 'Hot for eleven hours', 'AED 135'],
  ['cap', 'Quayside cap', 'One size, adjustable strap', 'AED 95'],
];

const page = (at) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Old Port Supply: bags and jackets for wet places</title>
<!-- 1. A font stylesheet that blocks drawing -->
<link rel="stylesheet" href="${at('fonts.typehouse.test')}/css?family=Bricolage">
<!-- 2. An A/B testing tool that hides the page until it has made up its mind -->
<style>.wait-for-splitter body{opacity:0!important}</style>
<script>document.documentElement.classList.add('wait-for-splitter');window.showPage=function(){document.documentElement.classList.remove('wait-for-splitter')};setTimeout(showPage,4000)</script>
<script async src="${at('cdn.splitter.test')}/ab.js" onerror="showPage()"></script>
<!-- 3. Statistics. Nobody would miss them. -->
<script async src="${at('tags.countcat.test')}/count.js"></script>
<!-- 4. The code that makes the buttons work comes from a public code host -->
<script defer src="${at('cdn.libhub.test')}/cartkit@2/cartkit.min.js"></script>
<style>
*{box-sizing:border-box}
body{margin:0;background:#fff;color:#0d3b3e;font:16px/1.5 Bricolage,system-ui,sans-serif}
header{display:flex;align-items:center;gap:28px;padding:18px 48px;background:#0d3b3e;color:#fff}
header b{font-size:22px;letter-spacing:-.02em;margin-right:auto}
header a{color:#fff;text-decoration:none}
button{font:600 15px Bricolage,system-ui,sans-serif;border:0;border-radius:8px;padding:11px 18px;background:#ffc53d;color:#0d3b3e;cursor:pointer}
.top{display:grid;grid-template-columns:1.2fr 1fr;gap:40px;align-items:center;padding:44px 48px 36px}
h1{font-size:54px;line-height:1.02;letter-spacing:-.035em;margin:0 0 16px;font-weight:750}
.top p{font-size:19px;max-width:32em;margin:0 0 22px}
.stars{background:#eef6f4;border-radius:14px;padding:20px 24px;min-height:150px}
.stars q{display:block;font-size:19px;font-weight:600;margin-bottom:6px;quotes:none}
.stars small{display:block;margin-top:14px;font-size:15px}
.goods{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;padding:0 48px 60px}
.goods img{width:100%;height:auto;aspect-ratio:340/260;border-radius:12px;display:block;background:#eee}
.goods h2{font-size:18px;margin:12px 0 0}
.goods p{margin:0 0 10px;color:#4a6b6d;font-size:15px}
.buy{display:flex;justify-content:space-between;align-items:center}
.chat{position:fixed;right:24px;bottom:24px;background:#ff7a59;color:#fff;border-radius:28px;padding:14px 20px}
@media(max-width:760px){header{padding:14px 18px;gap:14px}header a{display:none}.top{grid-template-columns:1fr;padding:26px 18px;gap:20px}h1{font-size:38px}.goods{grid-template-columns:1fr 1fr;padding:0 18px 80px}}
</style>
</head>
<body>
<header><b>Old Port Supply</b><a href="/bags">Bags</a><a href="/jackets">Jackets</a><a href="/repairs">Repairs</a><button type="button" data-cart="open">Basket (0)</button></header>
<section class="top">
<div><h1>Made for the end of the pier</h1><p>Bags and jackets for people who work where it is wet. We mend anything we sell, for as long as you own it.</p><button type="button" data-cart="size">Find your size</button></div>
<div class="stars" id="reviews"></div>
</section>
<section class="goods">
${items.map(([id, name, about, price]) => `<article><img src="${at('img.pixelpier.test')}/${id}.svg" alt="${name}"><h2>${name}</h2><p>${about}</p><div class="buy"><b>${price}</b><button type="button" data-cart="add" aria-label="Add ${name} to basket">Add</button></div></article>`).join('\n')}
</section>
<!-- 5. Reviews, 6. chat: both only add to the page -->
<script async src="${at('widgets.starly.test')}/reviews.js"></script>
<script async src="${at('chat.hellobox.test')}/chat.js"></script>
</body>
</html>`;

const js = 'text/javascript; charset=utf-8';

/** Which outside host does what, and what should happen without it. Used by the tests. */
export const ANSWERS = {
  'fonts.typehouse.test': { silence: 'blank', refuse: 'scratched' },
  'cdn.libhub.test': { silence: 'broken', refuse: 'broken' },
  'cdn.splitter.test': { silence: 'slow', refuse: 'fine' },
  'img.pixelpier.test': { silence: 'scratched', refuse: 'scratched' },
  'widgets.starly.test': { silence: 'scratched', refuse: 'scratched' },
  'chat.hellobox.test': { silence: 'scratched', refuse: 'scratched' },
  'tags.countcat.test': { silence: 'fine', refuse: 'fine' },
};

export const NAMES = {
  'fonts.typehouse.test': { name: 'Typehouse Fonts', about: 'fonts' },
  'cdn.libhub.test': { name: 'Libhub', about: 'code' },
  'cdn.splitter.test': { name: 'Splitter', about: 'A/B tests' },
  'img.pixelpier.test': { name: 'Pixelpier', about: 'images' },
  'widgets.starly.test': { name: 'Starly', about: 'reviews' },
  'chat.hellobox.test': { name: 'Hellobox', about: 'chat' },
  'tags.countcat.test': { name: 'Countcat', about: 'analytics' },
};

export async function startDemo({ pages = {} } = {}) {
  let port = 0;
  const at = (host) => `http://${host}:${port}`;
  const server = createServer((req, res) => {
    const host = String(req.headers.host || '').split(':')[0];
    const path = String(req.url).split('?')[0];
    const send = (type, body, status = 200) => { res.writeHead(status, { 'content-type': type, 'access-control-allow-origin': at(SHOP), 'cache-control': 'no-store' }); res.end(body); };
    if (pages[host + path]) return pages[host + path](req, res, at);
    if (host === SHOP && path === '/') return send('text/html; charset=utf-8', page(at));
    if (host === 'fonts.typehouse.test' && path === '/css') return send('text/css', `@font-face{font-family:Bricolage;src:url(${at('fonts.typehouse.test')}/bricolage.woff2) format("woff2");font-weight:200 800}`);
    if (host === 'fonts.typehouse.test' && path === '/bricolage.woff2') return send('font/woff2', file('./fonts/bricolage-grotesque.woff2'));
    if (host === 'cdn.splitter.test' && path === '/ab.js') return send(js, 'showPage()');
    if (host === 'tags.countcat.test' && path === '/count.js') return send(js, `navigator.sendBeacon(${JSON.stringify(`${at('tags.countcat.test')}/hit`)},"1")`);
    if (host === 'tags.countcat.test') return send('text/plain', '', 204);
    if (host === 'cdn.libhub.test') return send(js, 'let n=0;const basket=document.querySelector("[data-cart=open]");for(const b of document.querySelectorAll("[data-cart]"))b.addEventListener("click",()=>{if(b.dataset.cart==="add")basket.textContent=`Basket (${++n})`});');
    if (host === 'img.pixelpier.test' && goods[path.slice(1, -4)]) return send('image/svg+xml', picture(goods[path.slice(1, -4)]));
    if (host === 'widgets.starly.test' && path === '/reviews.js') return send(js, 'const box=document.getElementById("reviews");for(const [tag,text] of [["q","My jacket has been in the sea twice and still looks better than I do."],["span","Mariam, boat mechanic"],["small","4.9 from 1,284 reviews on Starly"]]){const e=document.createElement(tag);e.textContent=text;box.append(e)}');
    if (host === 'chat.hellobox.test' && path === '/chat.js') return send(js, 'const c=document.createElement("button");c.className="chat";c.textContent="Ask us anything";c.onclick=()=>{c.textContent="We answer from 9 to 6"};document.body.append(c)');
    return send('text/plain', 'Not found', 404);
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  port = server.address().port;
  return {
    url: `${at(SHOP)}/`, at,
    names: NAMES,
    mapped: (host) => (host.endsWith('.test') ? '127.0.0.1' : undefined),
    close: () => { server.closeAllConnections(); return new Promise((r) => server.close(r)); },
  };
}
