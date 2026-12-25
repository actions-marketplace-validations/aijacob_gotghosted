// Compares a visit during an outage with two normal visits and says, in plain
// words, what a visitor would notice. No browser in here, so it is easy to test.
import { changed, restless } from './image.js';
import { cleanHost } from './proxy.js';

export const LEVELS = ['fine', 'scratched', 'slow', 'broken', 'blank'];
export const rank = (v) => LEVELS.indexOf(v);
export const worst = (list) => list.reduce((a, b) => (rank(b) > rank(a) ? b : a), 'fine');

export const HOW = {
  silence: { label: 'Never answers', short: 'silent', about: 'The connection opens and then nothing comes back. This is what an overloaded or half-dead service looks like.' },
  refuse: { label: 'Fails at once', short: 'refused', about: 'The connection is turned down immediately, as when a name stops resolving or a server is switched off.' },
  error: { label: 'Sends an error page', short: 'error', about: 'Every request is answered with a 500 error page, as in a CDN outage.' },
};

const secs = (ms) => `${(ms / 1000).toFixed(ms < 9950 ? 1 : 0)} s`;
const pct = (x) => `${Math.round(x * 100)}%`;
const list = (items, max = 3) => {
  const telling = items.filter((x) => /\p{L}{2}/u.test(x));
  const some = (telling.length ? telling : items).slice(0, max).map((s) => `“${s.length > 42 ? `${s.slice(0, 41)}…` : s}”`);
  const more = items.length - some.length;
  return some.join(', ') + (more > 0 ? ` and ${more} more` : '');
};
const hostOf = (url) => { try { return cleanHost(new URL(url).hostname); } catch { return ''; } };

/**
 * What stays the same between normal visits. Everything else is noise: ads,
 * carousels, clocks. The more visits, the better the noise is known.
 */
export function normal(visits) {
  const looks = visits.map((v) => v.look);
  const everywhere = (lists) => [...new Set(lists[0])].filter((x) => lists.every((l) => l.includes(x)));
  const setwise = (lists) => { const sets = lists.map((l) => new Set(l)); return [...sets[0]].filter((x) => sets.every((s) => s.has(x))); };
  const least = (list) => Math.min(...list);
  const most = (list) => Math.max(...list);
  const full = most(visits.map((v) => v.ink));
  const grids = visits.map((v) => v.grid).filter(Boolean);
  let ignore = null;
  for (let i = 0; i < grids.length; i++) for (let j = i + 1; j < grids.length; j++) {
    const r = restless(grids[i], grids[j]);
    if (!ignore) ignore = r; else for (let k = 0; k < r.length; k++) ignore[k] |= r[k];
  }
  return {
    chars: least(looks.map((l) => l.chars)), near: least(looks.map((l) => l.near)),
    texts: setwise(looks.map((l) => l.texts)),
    buttons: setwise(visits.map((v) => v.buttons.filter(([, live]) => live).map(([name]) => name))),
    images: least(looks.map((l) => l.images.ok)),
    firstPaint: most(looks.map((l) => l.firstPaint ?? 0)),
    seen: most(visits.map((v) => seenAt(v.frames, full) ?? 0)),
    ready: looks.every((l) => l.domReady !== null),
    ink: least(visits.map((v) => v.ink)), full,
    grids, ignore, moving: ignore ? ignore.reduce((n, x) => n + x, 0) / ignore.length : 0,
    fonts: everywhere(looks.map((l) => l.fonts.filter((f) => f.status === 'loaded').map((f) => f.family))),
    frames: looks[0].frames.filter((f) => f.shown), tags: looks[0].tags, fontSheets: visits[0].fontSheets || [],
  };
}

/** Did the site itself start refusing us during this visit? Then the visit says nothing about the outage. */
export function turnedAway(r, normals, hosts) {
  const cut = new Set(hosts);
  const count = (v) => v.requests.filter((q) => !cut.has(q.host) && (q.status === 429 || q.status === 503) && q.type !== 'Image').length;
  return count(r) > Math.max(...normals.map(count));
}

/** The first picture that shows most of what the finished page shows. */
export function seenAt(frames, full) {
  const f = frames.find((x) => x.ink !== null && x.ink >= full * 0.6 && x.ink > 0.01);
  return f ? f.at : null;
}

/**
 * @param {ReturnType<typeof normal>} n
 * @param {object} r a visit with something cut off
 * @param {string[]} hosts what was cut off
 */
export function judge(n, r, hosts) {
  const why = [];
  const cut = new Set(hosts);
  const say = (level, text) => why.push({ level, text });
  const done = (extra = {}) => {
    why.sort((a, b) => rank(b.level) - rank(a.level));
    return { verdict: worst(why.map((w) => w.level)), why: why.map((w) => w.text), ...extra };
  };
  if (r.refused) { say('blank', 'The page does not open at all.'); return done(); }
  if (r.crashed) { say('blank', 'The page crashes.'); return done(); }
  const l = r.look;
  if (!l) { say('blank', 'The page hangs and stops responding.'); return done(); }

  const watched = secs(r.took);
  const nothing = l.firstPaint === null;
  const empty = !nothing && n.ink > 0.03 && r.grid && r.ink < Math.max(0.004, n.ink * 0.08);
  if (nothing) { say('blank', `Nothing is drawn. The page was still blank after ${watched}, when we stopped watching.`); return done({ paint: null }); }
  if (empty) { say('blank', `The screen stays empty. It was still empty after ${watched}, when we stopped watching.`); return done({ paint: l.firstPaint }); }

  const textLoss = n.chars > 40 ? Math.max(0, 1 - l.chars / n.chars) : 0;
  const nearLoss = n.near > 40 ? Math.max(0, 1 - l.near / n.near) : 0;
  const have = new Set(l.texts);
  const goneTexts = n.texts.filter((t) => !have.has(t));
  const differs = r.grid && n.grids.length ? Math.min(...n.grids.map((g) => changed(g, r.grid, n.ignore))) : 0;

  const state = new Map();
  for (const [name, live] of r.buttons) state.set(name, state.get(name) || live);
  const dead = n.buttons.filter((b) => state.has(b) && !state.get(b));
  const marks = r.buttons.filter(([name, live, x, y, w, h]) => !live && dead.includes(name) && [x, y, w, h].every(Number.isFinite)).map((b) => b.slice(2, 6));
  const gone = r.buttons.length < 300 ? n.buttons.filter((b) => !state.has(b)) : [];

  const styles = n.tags.filter((t) => t.tag === 'link' && cut.has(hostOf(t.url)) && !n.fontSheets.includes(t.url));
  const unstyled = styles.length > 0 && differs > 0.3;

  // A cookie wall can be most of the first screen. Losing only that is no loss.
  if (textLoss >= 0.5 || (nearLoss >= 0.5 && textLoss >= 0.1)) say('broken', `${pct(Math.max(textLoss, nearLoss))} of the text ${nearLoss > textLoss ? 'on the first screen ' : ''}is missing${goneTexts.length ? `, such as ${list(goneTexts, 2)}` : ''}.`);
  else if ((textLoss >= 0.02 || nearLoss >= 0.2) && goneTexts.length && n.chars - l.chars > 15) say('scratched', `Some text is missing: ${list(goneTexts)}.`);
  if (unstyled) say('broken', `The page loses its styling and looks ${pct(differs)} different.`);
  if (dead.length) say(dead.length >= 3 || dead.length >= n.buttons.length * 0.5 ? 'broken' : 'scratched', `${dead.length === 1 ? 'A button is' : `${dead.length} buttons are`} on screen but ${dead.length === 1 ? 'does' : 'do'} nothing: ${list(dead)}.`);
  if (gone.length) say(gone.length >= 3 && gone.length >= n.buttons.length * 0.5 ? 'broken' : 'scratched', `${gone.length === 1 ? 'A button never appears' : `${gone.length} buttons never appear`}: ${list(gone)}.`);

  const paintLate = l.firstPaint - n.firstPaint;
  const seen = seenAt(r.frames, n.full);
  const seenLate = seen !== null && n.seen ? seen - n.seen : 0;
  if (paintLate >= 2000) say('slow', `The page stays blank for ${secs(l.firstPaint)} before anything appears. Normally that takes ${secs(n.firstPaint)}.`);
  else if (seenLate >= 2000) say('slow', `The first screen is mostly empty for about ${secs(seen)}. Normally it fills in by ${secs(n.seen)}.`);

  const frames = n.frames.filter((f) => cut.has(hostOf(f.src)) && f.area > 5000);
  if (frames.length) say('scratched', `${frames.length === 1 ? 'An embedded frame stays' : `${frames.length} embedded frames stay`} empty (${[...new Set(frames.map((f) => hostOf(f.src)))].slice(0, 2).join(', ')}).`);
  const loadedFonts = new Set(l.fonts.filter((f) => f.status === 'loaded').map((f) => f.family));
  const fonts = n.fonts.filter((f) => !loadedFonts.has(f));
  if (fonts.length) say('scratched', `Text falls back to another font instead of ${fonts.slice(0, 2).join(' and ')}.`);
  const lostImages = n.images - l.images.ok;
  if (lostImages > 0 && lostImages >= n.images * 0.1 && r.requests?.some((q) => q.type === 'Image' && cut.has(q.host))) say('scratched', `${lostImages} image${lostImages === 1 ? ' does' : 's do'} not load.`);
  const onlyLooks = why.length === 0;
  if (differs >= 0.03 && !unstyled) say('scratched', `The first screen looks ${pct(differs)} different.`);
  // Worth saying next to real damage. On its own nobody would see it, so it does not count against the page.
  const stuck = n.ready && l.domReady === null;
  if (stuck && why.length) say('scratched', 'The page never finishes starting. Code that waits for DOMContentLoaded, such as jQuery’s ready(), does not run.');
  return done({ stuck, onlyLooks, paint: l.firstPaint, differs, textLoss, buttons: dead.length + gone.length, marks });
}

const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const short = (url) => url; // a fix has to work when it is pasted, so it is never cut short

/** What to change, worked out from how the page loads the thing that hurt it. */
export function advise(verdict, n, hosts, requests, results = []) {
  if (rank(verdict) < rank('slow')) return [];
  const cut = new Set(hosts);
  const out = [];
  const add = (key, text, code) => { if (!out.some((x) => x.key === key)) out.push({ key, text, code }); };
  const tags = n.tags.filter((t) => cut.has(hostOf(t.url)));
  const file = (t) => t.url.split(/[?#]/)[0].split('/').pop() || (t.tag === 'link' ? 'style.css' : 'script.js');
  // Buttons that die even when the script fails at once need it. Buttons that only die while it hangs are stuck in the queue behind it.
  const lost = (r) => (r.buttons || 0) > 0;
  const quick = results.filter((r) => r.how !== 'silence');
  const script = tags.find((t) => t.tag === 'script');
  const needed = script && (quick.length ? quick.some(lost) : false) && script;
  const queue = !needed && quick.length > 0 && results.some(lost) && tags.find((t) => t.tag === 'script' && !t.async);
  if (queue) add('queue', 'Nothing on the page needs this script, but every script after it waits in line for it. Load it with async, so the others can go first.', `<script async src="${attr(short(queue.url))}"></script>`);
  if (needed) add('needed', `Your buttons depend on this script, so async or defer will not save them. Copy it to your own site: then it only fails when you do.`, `<script defer src="/${attr(file(needed))}"></script>`);
  else if (!queue) for (const t of tags) {
    if (t.tag === 'script' && !t.async && !t.defer && !t.module && !t.injected)
      add('script', 'This script makes the whole page wait. Add defer, or async if nothing else on the page needs it. Better still, serve it from your own site.', `<script defer src="${attr(short(t.url))}"></script>`);
  }
  for (const t of tags) {
    if (t.tag === 'link' && (t.blocking || !/print|not all/i.test(t.media)))
      n.fontSheets.includes(t.url)
        ? add('font-css', 'The browser draws nothing until this font stylesheet arrives. Host the font files yourself, or load the stylesheet without blocking.', `<link rel="stylesheet" href="${attr(short(t.url))}" media="print" onload="this.media='all'">`)
        : add('css', 'The browser draws nothing until this stylesheet arrives. Copy it to your own site.', `<link rel="stylesheet" href="/${attr(file(t))}">`);
  }
  if (!needed && !queue) for (const t of tags) if (t.tag === 'script' && t.defer && !t.async) add('defer', 'A deferred script still holds back every other deferred script and DOMContentLoaded. Use async if nothing depends on it.', `<script async src="${attr(short(t.url))}"></script>`);
  if (!needed && !queue) for (const t of tags) if (t.tag === 'script' && t.module) add('module', 'The page’s own code imports this module, so it cannot start without it. Bundle it with your own code.', null);
  const mine = (requests || []).filter((q) => cut.has(q.host));
  const imported = mine.find((q) => q.type === 'Stylesheet' && !tags.some((t) => t.url === q.url));
  if (imported && !out.some((x) => x.key.includes('css'))) add('import', 'A stylesheet pulls this in with @import, which holds back the whole page. Copy the rules into your own CSS.', null);
  if (mine.some((q) => q.type === 'Fetch' || q.type === 'XHR')) add('fetch', 'The page waits for data from this service. Give the request a time limit and show something when it runs out.', 'fetch(url, { signal: AbortSignal.timeout(4000) }).catch(showFallback)');
  if (mine.some((q) => q.type === 'Font') && !out.some((x) => x.key.startsWith('font'))) add('font', 'Text stays invisible while the font is on its way. Let the browser show a normal font first.', '@font-face { font-display: swap; }');
  if (!out.length && mine.some((q) => q.type === 'Script')) add('dynamic', 'Your own code loads this script and then waits for it. Give the wait a time limit and carry on without it.', null);
  return out.slice(0, 3).map(({ text, code }) => ({ text, code }));
}

/** The one-word summary at the top of the report. */
export function attachment(services) {
  const single = services.filter((s) => !s.provider);
  if (single.some((s) => s.verdict === 'blank')) return 'clingy';
  if (single.some((s) => rank(s.verdict) >= rank('slow'))) return 'anxious';
  return 'secure';
}
