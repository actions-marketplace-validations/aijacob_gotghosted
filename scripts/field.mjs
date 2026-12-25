// Runs gotghosted over a list of public pages, one after another, and keeps
// only the verdicts. Used to look for false alarms and to write docs/field.md.
//   node scripts/field.mjs list.txt out.jsonl
import { appendFileSync, existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { gotghosted } from '../src/index.js';
import { html } from '../src/report/html.js';

const [, , list, out, reports] = process.argv;
const seen = new Set(existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l).asked) : []);
if (reports) mkdirSync(reports, { recursive: true });
for (const url of readFileSync(list, 'utf8').split(/\s+/).filter(Boolean)) {
  if (seen.has(url)) continue;
  const began = Date.now();
  let row;
  try {
    const r = await Promise.race([gotghosted({ url, parallel: 3, max: 25 }), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 600000).unref())]);
    if (reports && r.services.some((s) => s.verdict !== 'fine')) writeFileSync(`${reports}/${r.host}.html`, html(r));
    row = { asked: url, host: r.host, hostedBy: r.hostedBy, moving: +r.normal.moving.toFixed(2), untested: r.untested.length, services: r.services.map((s) => ({ name: s.name, provider: s.provider, own: s.own, hosts: s.hosts.length, verdict: s.verdict, results: s.results.map((x) => ({ how: x.how, verdict: x.verdict, first: x.wobbly, why: x.why })) })) };
  } catch (error) { row = { asked: url, error: String(error.message).slice(0, 200) }; }
  row.seconds = Math.round((Date.now() - began) / 1000);
  appendFileSync(out, `${JSON.stringify(row)}\n`);
  const worst = row.services?.filter((s) => ['blank', 'broken', 'slow'].includes(s.verdict)).map((s) => `${s.name}=${s.verdict}`).join(' ');
  console.log(url, row.error || `${row.services.length} rows`, worst || '', `${row.seconds}s`);
}
