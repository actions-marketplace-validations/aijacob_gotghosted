// One self-contained page. It loads nothing, sends nothing, and its content
// security policy only allows the one style block and one script written here.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { HOW } from '../judge.js';
import { and, clean, headline, hosting, hurt, limits, STYLES, summary, tally, VERDICTS } from '../words.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"'`]/g, (c) => `&#${c.charCodeAt(0)};`);
const t = (s, max) => esc(clean(s, max));
const font = (name) => readFileSync(new URL(`./fonts/${name}.woff2`, import.meta.url)).toString('base64');
const jpg = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;
const png = (b) => `data:image/png;base64,${b.toString('base64')}`;
const sha = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;

export const FACES = () => `
@font-face{font-family:Bagel;src:url(data:font/woff2;base64,${font('bagel-fat-one')}) format("woff2")}
@font-face{font-family:Instrument;src:url(data:font/woff2;base64,${font('instrument-sans')}) format("woff2");font-weight:400 700}`;

// A ghost that is also a speech bubble.
export const GHOST = (cls = 'ghost') => `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 30C8 15 18 5 32 5s24 10 24 25v27c0 3-3 4-5 2l-5-5-6 5c-2 1-3 1-4 0l-5-5-6 5c-1 1-3 1-4 0l-5-5-3 4c-2 2-5 1-5-2z"/><circle class="eye" cx="24" cy="29" r="4"/><circle class="eye" cx="41" cy="29" r="4"/></svg>`;

const CSS = () => `${FACES()}
:root{--blush:#ffd0dc;--petal:#fff0f4;--oxblood:#4a0f26;--cherry:#d81e4a;--dust:#8a5567;--amber:#b35c00;--leaf:#24704f}
*{box-sizing:border-box}
html{color-scheme:light;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--petal);color:var(--oxblood);font:17px/1.55 Instrument,system-ui,sans-serif}
a{color:inherit}
.in{max-width:1120px;margin:0 auto;padding:0 28px}
.top{background:var(--blush);padding:26px 0 44px}
.brand{display:flex;align-items:center;gap:10px;font:24px/1 Bagel,system-ui,sans-serif;margin-bottom:44px}
.brand span:last-child{margin-left:auto;font:15px/1.4 Instrument,system-ui,sans-serif;text-align:right}
.ghost{width:30px;height:30px;fill:#fff}
.ghost .eye{fill:var(--oxblood)}
h1{font:clamp(34px,6vw,68px)/1.02 Bagel,system-ui,sans-serif;margin:0 0 20px;max-width:17em;overflow-wrap:anywhere;text-wrap:balance}
.lead{font-size:20px;line-height:1.5;margin:0;max-width:44em}
.style{margin:26px 0 0;font-size:17px}
.style b{background:var(--oxblood);color:#fff;border-radius:18px 18px 4px 18px;padding:7px 15px;margin-right:10px;display:inline-block}
.svc{padding:52px 0 8px}
.svc+.svc{border-top:2px solid var(--blush)}
.head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 14px;margin-bottom:20px}
h2{font:32px/1.1 Bagel,system-ui,sans-serif;margin:0;overflow-wrap:anywhere}
.about{color:var(--dust)}
.tag{border-radius:6px;padding:2px 9px;font-weight:650;font-size:15px;color:#fff;background:var(--oxblood)}
.tag.broken{background:var(--cherry)}
.tag.slow{background:var(--amber)}
.tag.scratched{background:none;color:var(--oxblood);box-shadow:inset 0 0 0 1.5px var(--oxblood)}
.tag.fine{background:none;color:var(--leaf);box-shadow:inset 0 0 0 1.5px var(--leaf)}
.pair{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:44px;align-items:start}
.how{border:0;padding:0;margin:0 0 20px;display:flex;flex-wrap:wrap;gap:6px 22px}
.how legend{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.how label{cursor:pointer;padding:4px 0;border-bottom:3px solid transparent;color:var(--dust)}
.how input{position:absolute;opacity:0}
.how label:has(:checked){border-color:var(--cherry);color:var(--oxblood);font-weight:650}
.how label:has(:focus-visible){outline:3px solid var(--cherry);outline-offset:3px}
.chat{margin:0 0 22px;display:flex;flex-direction:column;align-items:flex-end}
.chat p{margin:0;background:var(--cherry);color:#fff;border-radius:22px 22px 5px 22px;padding:11px 17px;max-width:92%;overflow-wrap:anywhere}
.chat small{font-size:14px;color:var(--dust);margin-top:5px}
.chat .no{color:var(--cherry);font-weight:650}
.why{margin:0 0 22px;padding:0;list-style:none}
.why li{margin:0 0 9px}
.why li:first-child{font-size:19px;line-height:1.45;font-weight:600}
.fix{border-left:4px solid var(--blush);padding-left:16px;margin:0 0 14px}
.fix p{margin:0 0 6px}
code{font:14px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
.fix code{display:block;background:#fff;border-radius:6px;padding:9px 12px}
.look{position:relative;background:#fff;border:2px solid var(--oxblood);border-radius:10px;overflow:hidden;line-height:0;--at:42%}
.look img{width:100%;height:auto;display:block;aspect-ratio:var(--w)/var(--h)}
.look.desktop{--w:1280;--h:800}
.look.phone{--w:390;--h:780;max-width:320px;margin:0 auto}
.look .out{position:absolute;inset:0;background:#fff;clip-path:inset(0 0 0 var(--at))}
.look .marks{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--cherry);stroke-width:5}
.look .none{display:grid;place-items:center;text-align:center;font:18px/1.4 Instrument,system-ui,sans-serif;color:var(--dust)}
.look .none .ghost{fill:var(--blush);width:64px;height:64px;display:block;margin:0 auto 10px}
.look .none span{padding-left:var(--at)}
.look::after{content:"";position:absolute;top:0;bottom:0;left:var(--at);width:3px;margin-left:-1.5px;background:var(--cherry);pointer-events:none}
.look input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.look:has(:focus-visible){outline:3px solid var(--cherry);outline-offset:3px}
.sides{display:flex;justify-content:space-between;font-size:15px;margin-top:8px;color:var(--dust)}
.film{display:flex;flex-wrap:wrap;gap:6px 8px;margin:20px 0 0}
.film p{flex:0 0 100%;margin:4px 0 0;font-size:14px;color:var(--dust)}
.film figure{margin:0;flex:1 1 0;min-width:0}
.film img,.film i{display:block;width:100%;aspect-ratio:1280/800;border:1.5px solid var(--oxblood);border-radius:5px;background:#fff;object-fit:cover;object-position:top}
.film.phone img,.film.phone i{aspect-ratio:390/780}
.film i{border-style:dashed}
.film figcaption{font-size:13px;color:var(--dust);margin-top:3px}
[hidden]{display:none!important}
.rest{padding:52px 0 20px}
.rest h2{margin-bottom:8px}
details{border-top:2px solid var(--blush);padding:14px 0}
summary{cursor:pointer;display:flex;flex-wrap:wrap;gap:3px 12px;align-items:baseline;list-style:none}
summary::-webkit-details-marker{display:none}
summary b{font-size:18px}
summary::after{content:"Show";margin-left:auto;color:var(--dust);text-decoration:underline;text-underline-offset:3px}
details[open] summary::after{content:"Hide"}
summary:focus-visible{outline:3px solid var(--cherry);outline-offset:3px}
details .pair{padding:22px 0 14px}
.ok{columns:3 240px;padding:0;margin:14px 0 0;list-style:none}
.ok li{break-inside:avoid;margin-bottom:8px}
.ok small{color:var(--dust);font-size:14px;display:block;overflow-wrap:anywhere}
footer{background:var(--blush);margin-top:52px;padding:34px 0 44px;font-size:16px}
footer p{margin:0 0 10px;max-width:52em}
@media(max-width:820px){.pair{grid-template-columns:minmax(0,1fr);gap:22px}.brand{margin-bottom:30px}.brand span:last-child{display:none}.lead{font-size:18px}.svc{padding-top:38px}.in{padding:0 18px}}
@media print{.how,.look input,summary::after{display:none}.svc,details{break-inside:avoid}}
`;

const JS = `for(const l of document.querySelectorAll('.look')){const r=l.querySelector('input');if(!r)continue;const s=()=>l.style.setProperty('--at',r.value+'%');r.addEventListener('input',s);s()}
for(const s of document.querySelectorAll('[data-svc]')){for(const r of s.querySelectorAll('.how input'))r.addEventListener('change',()=>{for(const e of s.querySelectorAll('[data-how]'))e.hidden=e.dataset.how!==r.value})}`;

/** Two rows on one clock: a normal visit above, the same moments of the outage below. */
function film(normal, outage, name, screen) {
  const times = outage.filter((f) => !f.unknown).slice(0, 7);
  if (times.length < 2 || !normal.length) return '';
  const cell = (f, at) => `<figure>${f?.png ? `<img src="${png(f.png)}" alt="">` : '<i></i>'}${at === undefined ? '' : `<figcaption>${(at / 1000).toFixed(at < 9950 ? 1 : 0)} s</figcaption>`}</figure>`;
  const then = (at) => normal.filter((f) => !f.unknown && f.at <= at + 150).at(-1);
  return `<div class="film ${screen}" role="img" aria-label="What a visitor sees over time, normally and without ${name}"><p>Normal</p>${times.map((f) => cell(then(f.at))).join('')}<p>Without ${name}</p>${times.map((f) => cell(f, f.at)).join('')}</div>`;
}

function look(report, r, name) {
  const normal = report.normal.shot;
  if (!normal) return '';
  const late = r.verdict === 'slow' && r.paint >= 2000;
  const marks = (r.marks || []).filter(([x, y]) => x < 1280 && y < 800).slice(0, 40).map(([x, y, w, h]) => `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="8"/><path d="M${x - 4} ${y + h + 4}L${x + w + 4} ${y - 4}"/>`).join('');
  const out = r.visit.shot && marks
    ? `<div class="out"><img src="${jpg(r.visit.shot)}" alt="The page without ${name}, with the dead buttons crossed out"><svg viewBox="0 0 ${report.screen === 'phone' ? '390 780' : '1280 800'}" class="marks" aria-hidden="true">${marks}</svg></div>`
    : r.visit.shot && !late
    ? `<img class="out" src="${jpg(r.visit.shot)}" alt="The page without ${name}">`
    : `<div class="out none"><span>${GHOST()}${late ? `Blank for ${(r.paint / 1000).toFixed(1)} s` : r.verdict === 'blank' ? 'Nothing here' : 'No picture'}</span></div>`;
  return `<div class="look ${report.screen}"><img src="${jpg(normal)}" alt="The page on a normal day">${out}<input type="range" min="0" max="100" value="42" aria-label="Slide between a normal day and a day without ${name}"></div><div class="sides"><span>Normal</span><span>Without ${name}</span></div>`;
}

function service(report, s, full) {
  const name = t(s.name, 60);
  const start = s.results.find((r) => r.verdict === s.verdict) || s.results[0];
  const ask = s.provider ? `Hey, are you all still there? ${t(and(s.includes), 160)}?` : `Hey ${name}, can I get ${t(s.files[0] || s.hosts[0], 60)}?`;
  const switcher = s.results.length < 2 ? '' : `<fieldset class="how"><legend>Kind of outage</legend>${s.results.map((r) => `<label><input type="radio" name="how-${esc(s.id)}" value="${r.how}"${r === start ? ' checked' : ''}>${HOW[r.how].label}</label>`).join('')}</fieldset>`;
  const part = (r, html) => `<div data-how="${r.how}"${r === start ? '' : ' hidden'}>${html}</div>`;
  const left = s.results.map((r) => part(r, `<div class="chat"><p>${ask}</p>${r.how === 'silence' ? '<small>Delivered</small>' : r.how === 'refuse' ? '<small class="no">Not delivered</small>' : '<small>500 Internal Server Error</small>'}</div>
<ul class="why">${(r.why.length ? r.why : ['No visible difference.']).map((w) => `<li>${t(w, 400)}</li>`).join('')}</ul>`)).join('');
  const fixes = s.fixes.map((f) => `<div class="fix"><p>${t(f.text, 400)}</p>${f.code ? `<code>${t(f.code, 2000)}</code>` : ''}</div>`).join('');
  const right = s.results.map((r) => part(r, look(report, r, name) + (full && ['blank', 'slow'].includes(r.verdict) ? film(report.normal.frames, r.visit.frames, name, report.screen) : ''))).join('');
  return `<div class="pair"><div>${switcher}${left}${fixes}</div><div>${right}</div></div>`;
}

const head = (s) => `<span class="tag ${s.verdict}">${VERDICTS[s.verdict].label}</span>`;
const about = (s) => `<span class="about">${t(s.about ? `${s.about}, ` : '', 40)}${t(s.hosts.slice(0, 3).join(', ') + (s.hosts.length > 3 ? ` and ${s.hosts.length - 3} more` : ''), 200)}</span>`;

export function html(report) {
  const css = CSS();
  const bad = report.services.filter(hurt);
  const small = report.services.filter((s) => s.verdict === 'scratched');
  const fine = report.services.filter((s) => s.verdict === 'fine');
  const { single } = tally(report);
  const policy = `default-src 'none'; img-src data:; font-src data:; style-src ${sha(css)}; script-src ${sha(JS)}; base-uri 'none'; form-action 'none'`;
  const day = new Date(report.tested).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="gotghosted">
<title>${t(headline(report), 200)}</title>
<style>${css}</style>
</head>
<body>
<header class="top"><div class="in">
<div class="brand">${GHOST()}<span>gotghosted</span><span>${esc(day)}, ${report.screen}<br>${t(report.url, 90)}</span></div>
<h1>${esc(headline(report))}</h1>
<p class="lead">${esc(summary(report))}</p>
${single.length ? `<p class="style"><b>Attachment style: ${report.attachment}</b> ${STYLES[report.attachment]}</p>` : ''}
</div></header>
<main class="in">
${bad.map((s) => `<section class="svc" data-svc><div class="head"><h2>${t(s.name, 60)}</h2>${head(s)}${about(s)}</div>${service(report, s, true)}</section>`).join('\n')}
${small.length ? `<section class="rest"><h2>Left a scratch</h2><p>Something small goes missing, but the page still works.</p>${small.map((s) => `<details data-svc><summary><b>${t(s.name, 60)}</b>${about(s)}</summary>${service(report, s, false)}</details>`).join('')}</section>` : ''}
${fine.length ? `<section class="rest"><h2>Never missed</h2><p>We cut these off and nothing visible changed.</p><ul class="ok">${fine.map((s) => `<li><b>${t(s.name, 60)}</b><small>${t(s.hosts.slice(0, 2).join(', '), 120)}${s.results.some((r) => r.stuck) ? '<br>While it hangs, the page never fires DOMContentLoaded.' : ''}</small></li>`).join('')}</ul></section>` : ''}
</main>
<footer><div class="in">
${[hosting(report), ...limits(report)].filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join('')}
<p>Each service was cut off in a clean ${esc(clean(report.browser, 40).replace('/', ' '))} and watched for up to ${report.watch} seconds. Results that looked bad were checked twice. What happens after a click, behind a login or on other pages was not tested.</p>
<p>Made with <a href="https://github.com/aijacob/gotghosted" rel="noreferrer">gotghosted</a>, free and open source.</p>
</div></footer>
<script>${JS}</script>
</body>
</html>
`;
}
