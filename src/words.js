// The sentences shared by every kind of report, and the cleaning of anything
// that came from the page being tested. Page text is never trusted.
import { rank } from './judge.js';
import { siteOf } from './services.js';

/** Removes characters that can move the cursor, recolour a terminal or flip the reading direction. */
export function clean(text, max = 400) {
  // eslint-disable-next-line no-control-regex
  const s = String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').replace(/[\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu, '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export const and = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const names = (list) => (list.length > 3 ? `${list.length} services` : and(list.map((s) => clean(s.name, 60))));

export const VERDICTS = {
  blank: { label: 'Blank', about: 'Nothing on screen' },
  broken: { label: 'Broken', about: 'Text, buttons or styling lost' },
  slow: { label: 'Slow', about: 'Shows up late' },
  scratched: { label: 'Scratched', about: 'Something small is missing' },
  fine: { label: 'Fine', about: 'Nobody would notice' },
};

export const STYLES = {
  clingy: 'One missing service leaves visitors with nothing.',
  anxious: 'It gets through, but not in good shape.',
  secure: 'No single service can take this page down.',
};

export function tally(report) {
  const single = report.services.filter((s) => !s.provider);
  const of = (v) => single.filter((s) => s.verdict === v);
  return { single, blank: of('blank'), broken: of('broken'), slow: of('slow'), scratched: of('scratched'), fine: of('fine') };
}

export function headline(report) {
  const t = tally(report);
  const host = clean(report.host, 80);
  if (!t.single.length) return `${host} doesn’t depend on anyone else.`;
  if (t.blank.length) return `${host} goes blank without ${names(t.blank)}.`;
  if (t.broken.length) return `${host} breaks without ${names(t.broken)}.`;
  if (t.slow.length) return `${host} keeps people waiting without ${names(t.slow)}.`;
  return `${host} can lose any one of them and carry on.`;
}

export function summary(report) {
  const t = tally(report);
  if (!t.single.length) return 'Everything on this page comes from its own address, so there was nothing to cut off.';
  const n = (list, one, many) => (list.length ? [`${list.length} ${list.length === 1 ? one : many}`] : []);
  const parts = [
    ...n(t.blank, 'leaves a blank page', 'leave a blank page'), ...n(t.broken, 'breaks it', 'break it'),
    ...n(t.slow, 'slows it down', 'slow it down'), ...n(t.scratched, 'leaves a scratch', 'leave a scratch'),
    ...n(t.fine, 'makes no difference', 'make no difference'),
  ];
  if (t.single.length === 1) return `We cut off the only outside service it uses. That ${parts[0].slice(2)}.`;
  return `We cut off ${t.single.length} services, one at a time. ${and(parts)}.`;
}

export function hosting(report) {
  return report.hostedBy
    ? `The page itself is served through ${clean(report.hostedBy, 40)}. If ${clean(report.hostedBy, 40)} goes down, visitors get nothing, and no change to the page can fix that.`
    : '';
}

const askedHost = (report) => { try { return new URL(report.asked).hostname; } catch { return report.host; } };

export const limits = (report) => [
  siteOf(askedHost(report)) !== siteOf(report.host) ? `You asked for ${clean(askedHost(report), 80)}, which sent us on to ${clean(report.host, 80)}. That is the page we tested.` : '',
  report.neverAnswers?.length ? `Never answered, even on a normal day, although the page asks for it: ${clean(and(report.neverAnswers), 300)}.` : '',
  report.normal.moving > 0.15 ? 'This page changes from one visit to the next, so moving parts were left out of the comparison.' : '',
  report.services.some((s) => s.results.some((r) => r.wobbly)) ? 'Where two tries disagreed, the milder result is shown.' : '',
  report.untested.length ? `Not tested, because of the limit on how many services to try: ${clean(and(report.untested), 300)}.` : '',
].filter(Boolean);

export const hurt = (s) => rank(s.verdict) >= rank('slow');
