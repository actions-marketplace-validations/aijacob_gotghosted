// The whole experiment: two normal visits, then one visit per service and per
// kind of failure, then a second look at everything that went badly.
import { cpus } from 'node:os';
import { launch, UserError } from './chrome.js';
import { cleanHost, isPrivateHost } from './proxy.js';
import { groupProviders, groupServices } from './services.js';
import { visit, SCREENS } from './visit.js';
import { advise, attachment, judge, normal, rank, turnedAway, worst, LEVELS } from './judge.js';

export { UserError };
export const VERSION = '1.0.0';

export function parseUrl(input) {
  let text = String(input || '').trim();
  if (!text) throw new UserError('Give me a website to test, for example: gotghosted example.com');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    if (/^[a-z][a-z0-9+.-]*:(?!\d+(\/|$))/i.test(text)) throw new UserError(`Only http and https addresses can be tested, not ${text.split(':')[0]}:`);
    const host = text.split(/[/:?#]/)[0].toLowerCase();
    text = `${/^(localhost|127\.|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith('.localhost') ? 'http' : 'https'}://${text}`;
  }
  let url;
  try { url = new URL(text); } catch { throw new UserError(`That is not a web address: ${input}`); }
  if (!/^https?:$/.test(url.protocol)) throw new UserError(`Only http and https addresses can be tested, not ${url.protocol}`);
  // An empty part, as in ./page.html or example..com, can never resolve. Say so before opening a browser.
  if (!url.hostname || /^\.|\.\./.test(url.hostname)) throw new UserError(`That is not a web address: ${input}`);
  if (url.username || url.password) throw new UserError('Leave the user name and password out of the address. They would end up in the report.');
  return url;
}

const HOPELESS = (url) => `${url} opened, but the page crashed or stopped responding, so there is nothing to compare with.`;

async function pool(jobs, size) {
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => {
    while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); }
  }));
  return out;
}

/** Hosts a set of visits talked to, with who answered. */
export function hostsOf(visits) {
  const all = new Map();
  const add = (host, provider, type, answered) => {
    const h = all.get(host) || { host, provider: null, count: 0, types: new Set(), answered: false };
    h.count++;
    h.answered ||= answered;
    h.provider ||= provider || null;
    if (type) h.types.add(type);
    all.set(host, h);
  };
  for (const v of visits) for (const q of v.requests) {
    for (const hop of q.hops || []) add(hop.host, hop.provider, q.type, true);
    add(q.host, q.provider, q.type, q.status > 0 || !q.failed);
  }
  return [...all.values()];
}

/**
 * @param {object} o
 * @param {string} o.url
 * @param {('silence'|'refuse'|'error')[]} [o.how]
 * @param {number} [o.watch] seconds to watch each outage
 * @param {boolean} [o.phone]
 * @param {string[]} [o.only] names or hosts to test, everything else is left alone
 * @param {string[]} [o.skip]
 * @param {number} [o.max] most services to test
 * @param {(event: object) => void} [o.onProgress]
 */
export async function gotghosted(o) {
  const url = parseUrl(o.url).href;
  const how = o.how?.length ? o.how : ['silence', 'refuse'];
  const watch = Math.round((o.watch ?? 8) * 1000);
  const max = o.max ?? 30;
  const tell = o.onProgress || (() => {});
  const screen = o.phone ? SCREENS.phone : SCREENS.desktop;
  const at = Math.max(1, Math.min(o.parallel ?? Math.max(2, Math.min(4, Math.floor(cpus().length / 2))), 8));
  const allowPrivate = o.allowPrivate || await isPrivateHost(new URL(url).hostname, o.mapped);
  const began = Date.now();

  const own = !o.browser;
  const browser = o.browser || await launch({ chrome: o.chrome, sandbox: o.sandbox !== false });
  try {
    const base = { url, watch, screen, allowPrivate, mapped: o.mapped };
    tell({ step: 'normal' });
    const first = await visit(browser, base);
    if (first.refused) throw new UserError(`${url} did not open: ${plain(first.refused)}`);
    if (!first.look && !(await visit(browser, base)).look) throw new UserError(HOPELESS(url));
    // One of the three stays as long as an outage visit does, so animations are caught at both moments.
    const more = [await visit(browser, base), await visit(browser, { ...base, stay: 5500 })];
    const good = [...more, first].filter((v) => !v.refused && !v.crashed && v.look);
    const a = good[0];
    if (!a) throw new UserError(HOPELESS(url));
    const main = cleanHost(new URL(a.look.url).hostname);
    const status = a.look.status || a.requests.find((q) => q.main)?.status || 0;
    if (robotCheck(a, status)) throw new UserError(`${main} showed a robot check instead of the page (${status || 'no status'}). Test a staging copy, or allow this machine through your firewall.`);
    if (a.look.firstPaint === null) throw new UserError(`${url} stays blank even when everything works, so there is nothing to compare with.`);
    const n = normal(good.filter((v) => v.look.firstPaint !== null));

    // Redirects such as example.com -> www.example.com count as the page itself, and so does the address that was asked for.
    const path = new Set([main, cleanHost(new URL(url).hostname), ...good.flatMap((v) => v.requests.filter((q) => q.main).flatMap((q) => [q.host, ...(q.hops || []).map((h) => h.host)]))]);
    const met = hostsOf(good).filter((h) => h.host === main || !path.has(h.host));
    // Some addresses fail on a normal day too: old names, development servers. There is nothing to cut off.
    const hosts = met.filter((h) => h.answered);
    const gone = met.filter((h) => !h.answered).map((h) => h.host).slice(0, 20);
    const every = groupServices(hosts, main, o.names);
    const wanted = (s, words) => words.some((w) => { const x = w.toLowerCase(); return s.id === x || s.name.toLowerCase() === x || s.hosts.some((h) => h === x || h.endsWith(`.${x}`)); });
    let services = every.filter((s) => (!o.only?.length || wanted(s, o.only)) && !(o.skip?.length && wanted(s, o.skip)));
    if (o.only?.length && !services.length) throw new UserError(`This page does not use ${o.only.join(', ')}. It uses: ${every.map((s) => s.name).join(', ') || 'no other services'}.`);
    const weight = (s) => n.tags.filter((t) => t.blocking && s.hosts.some((h) => t.url.includes(`//${h}/`))).length * 1000 + s.count;
    services.sort((x, y) => weight(y) - weight(x));
    const left = services.slice(max).map((s) => s.name);
    services = services.slice(0, max);
    const together = o.only?.length || o.providers === false ? [] : groupProviders(hosts, services, main);
    const targets = [...together, ...services];
    tell({ step: 'plan', services: services.length, targets: targets.length, visits: targets.length * how.length });

    const runs = [];
    for (const kind of how) for (const s of targets) runs.push({ s, kind });
    let done = 0;
    let rest = 0;
    const look = async ({ s, kind }, patient) => {
      const cut = new Set(s.hosts);
      let r;
      for (let turn = 0; turn < 3; turn++) {
        if (rest > Date.now()) await new Promise((go) => setTimeout(go, rest - Date.now()));
        r = await visit(browser, { ...base, how: kind, cut, stay: patient ? 5500 : 0 }).catch((error) => {
          if (browser.gone) throw new UserError('The browser closed in the middle of the test. Try again with --parallel 1.');
          return { failed: error.message, requests: [], frames: [], buttons: [], look: null };
        });
        if (!turnedAway(r, good, s.hosts)) break;
        rest = Date.now() + 6000 * (turn + 1); // too many requests: everybody waits
        if (turn === 2) r = { ...r, failed: 'the site answered “too many requests”' };
      }
      return { how: kind, visit: r, ...(r.failed ? { verdict: 'unknown', why: [`Could not be tested: ${r.failed}`] } : judge(n, r, s.hosts)) };
    };
    const results = await pool(runs.map((run) => async () => {
      let one = await look(run);
      // Bad news gets a second, longer look. If the two disagree, the milder one counts.
      if (one.verdict !== 'fine' && (run.kind !== 'silence' || one.onlyLooks || rank(one.verdict) !== rank('scratched'))) {
        const two = await look(run, true);
        if (one.verdict === 'unknown') one = two;
        else if (two.verdict !== 'unknown' && rank(two.verdict) < rank(one.verdict)) one = { ...two, wobbly: one.verdict };
      }
      tell({ step: 'tested', name: run.s.name, how: run.kind, verdict: one.verdict, done: ++done, of: runs.length });
      return one;
    }), at);

    const rows = targets.map((s) => {
      const mine = results.filter((_, i) => runs[i].s === s);
      const verdict = worst(mine.map((r) => r.verdict).filter((v) => LEVELS.includes(v)));
      return { ...s, verdict, files: filesOf(s, n, a), results: mine, fixes: s.provider ? [] : advise(verdict, n, s.hosts, a.requests, mine) };
    });
    rows.sort((x, y) => rank(y.verdict) - rank(x.verdict) || (x.provider ? 0 : 1) - (y.provider ? 0 : 1) || y.count - x.count || x.name.localeCompare(y.name));

    return {
      tool: 'gotghosted', version: VERSION, tested: new Date(began).toISOString(), took: Date.now() - began,
      url: a.look.url, asked: url, host: main, title: a.look.title, screen: o.phone ? 'phone' : 'desktop', watch: watch / 1000, how,
      hostedBy: hosts.find((h) => h.host === main)?.provider || null,
      browser: String(browser.version.product).slice(0, 60),
      normal: { firstPaint: n.firstPaint, chars: n.chars, buttons: n.buttons.length, moving: n.moving, frames: a.frames, shot: a.shot },
      attachment: attachment(rows), services: rows, untested: left, neverAnswers: gone,
    };
  } finally {
    if (own) await browser.close();
  }
}

/** What the page asked this service for, most important first. */
function filesOf(s, n, a) {
  const from = (url) => { try { return s.hosts.includes(cleanHost(new URL(url).hostname)); } catch { return false; } };
  const urls = [...n.tags.filter((t) => t.blocking).map((t) => t.url), ...n.tags.map((t) => t.url), ...a.requests.map((q) => q.url)].filter(from);
  return [...new Set(urls.map((u) => { const { pathname, hostname } = new URL(u); return pathname.split('/').filter(Boolean).pop() || hostname; }))].slice(0, 3).map((x) => x.slice(0, 80));
}

function robotCheck(v, status) {
  if ([403, 429, 503].includes(status)) return true;
  return v.look.chars < 1500 && /just a moment|attention required|verify (that )?you are (a )?human|are you a robot|access denied|checking your browser|pardon our interruption/i.test(`${v.look.title} ${v.look.texts.slice(0, 12).join(' ')}`);
}

function plain(error) {
  if (/NAME_NOT_RESOLVED|TUNNEL_CONNECTION_FAILED|EMPTY_RESPONSE/.test(error)) return 'the server could not be reached. Check the address.';
  if (/CERT/.test(error)) return `its security certificate was refused (${error}).`;
  if (/ABORTED/.test(error)) return 'it is a download, not a page.';
  return error;
}
