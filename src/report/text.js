// The report for a terminal, for a pull request, and for other programs.
import { HOW } from '../judge.js';
import { and, clean as plain, headline, hosting, limits, summary, VERDICTS, hurt } from '../words.js';

// GitHub Actions obeys lines such as ::error:: and ##[command] in the output of a build, so page text may not contain them.
const clean = (s, max) => plain(s, max).replace(/::/g, ': :').replace(/##\[/g, '# #[');

const PAINT = { blank: '41;97', broken: '101;30', slow: '43;30', scratched: '7', fine: '32' };

function wrap(text, width, pad) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + 1 + word.length > width) { out.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join(`\n${pad}`);
}

export function terminal(report, { color = false, width = 88 } = {}) {
  const paint = (code, s) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const room = Math.max(40, Math.min(width, 110) - 13);
  const pad = ' '.repeat(13);
  const lines = ['', paint('1', wrap(clean(headline(report)), room + 11, '')), wrap(clean(summary(report)), room + 11, ''), ''];
  const fine = report.services.filter((s) => s.verdict === 'fine');
  for (const s of report.services.filter((x) => x.verdict !== 'fine')) {
    const label = VERDICTS[s.verdict].label.toUpperCase();
    lines.push(`${paint(PAINT[s.verdict], ` ${label} `)}${' '.repeat(11 - label.length)}${paint('1', clean(s.name, 50))}  ${paint('2', clean(s.provider ? and(s.includes) : s.hosts.slice(0, 3).join(', '), 90))}`);
    const same = s.results.length > 1 && s.results.every((r) => r.verdict === s.results[0].verdict && r.why[0] === s.results[0].why[0]);
    for (const r of same ? s.results.slice(0, 1) : s.results) {
      const say = r.why.length ? r.why.slice(0, hurt(s) ? 3 : 2).join(' ') : 'No visible difference.';
      lines.push(pad + wrap(`${same ? 'Either way' : HOW[r.how].label}: ${clean(say, 500)}`, room, pad));
    }
    for (const f of s.fixes.slice(0, 1)) {
      lines.push(pad + paint('36', wrap(`Fix: ${clean(f.text)}`, room, pad)));
      if (f.code) lines.push(pad + paint('36', clean(f.code, 2000)));
    }
    lines.push('');
  }
  if (fine.length) lines.push(`${paint(PAINT.fine, ' FINE ')}       ${wrap(clean(fine.map((s) => s.name).join(', '), 600), room, pad)}`, '');
  for (const note of [hosting(report), ...limits(report)].filter(Boolean)) lines.push(paint('2', wrap(clean(note, 600), room + 11, '')));
  return `${lines.join('\n').trimEnd()}\n`;
}

// Everything that came from the page is escaped, so it cannot add links, images or HTML to a pull request.
const md = (s, max) => clean(s, max).replace(/[\\`*_{}[\]()<>#+!|~@&$-]/g, (c) => `\\${c}`).replace(/\bhttps?:/gi, (u) => `${u.slice(0, -1)}&#58;`).replace(/\bwww\./gi, (u) => `${u.slice(0, -1)}&#46;`);
const code = (s) => { const x = clean(s, 2000).replace(/`/g, "'"); return `\`${x}\``; };

export function markdown(report) {
  const rows = report.services.map((s) => {
    const first = s.results.find((r) => r.verdict === s.verdict) || s.results[0];
    const why = first.why.length ? `${HOW[first.how].label}: ${md(first.why.slice(0, 2).join(' '), 300)}` : 'No visible difference.';
    return `| **${VERDICTS[s.verdict].label}** | ${md(s.name, 60)} | ${why} |`;
  });
  const fixes = report.services.filter((s) => s.fixes.length).map((s) => `- **${md(s.name, 60)}**: ${md(s.fixes[0].text, 400)}${s.fixes[0].code ? `\n  ${code(s.fixes[0].code)}` : ''}`);
  return [
    `## ${md(headline(report), 200)}`, '', md(summary(report), 400), '',
    ...(rows.length ? ['| Result | Without | What visitors get |', '| --- | --- | --- |', ...rows, ''] : []),
    ...(fixes.length ? ['### What to change', '', ...fixes, ''] : []),
    ...[hosting(report), ...limits(report)].filter(Boolean).flatMap((x) => [md(x, 500), '']),
    `<sub>Tested by [gotghosted](https://github.com/aijacob/gotghosted) ${report.version} on ${report.tested.slice(0, 10)}.</sub>`, '',
  ].join('\n');
}

/** Everything except the pictures. */
export function json(report) {
  return `${JSON.stringify({
    tool: report.tool, version: report.version, tested: report.tested, url: report.url, host: report.host, screen: report.screen,
    headline: headline(report), attachment: report.attachment, hostedBy: report.hostedBy,
    normal: { firstPaint: report.normal.firstPaint, characters: report.normal.chars, buttons: report.normal.buttons },
    services: report.services.map((s) => ({
      name: s.name, about: s.about, verdict: s.verdict, hosts: s.hosts, ...(s.provider ? { provider: s.provider, includes: s.includes } : {}), own: !!s.own,
      results: s.results.map((r) => ({ how: r.how, verdict: r.verdict, why: r.why, firstPaint: r.paint ?? null, neverReady: !!r.stuck, ...(r.wobbly ? { firstTry: r.wobbly } : {}) })),
      fixes: s.fixes,
    })),
    untested: report.untested, neverAnswers: report.neverAnswers,
  // eslint-disable-next-line no-control-regex
  }, null, 2).replace(/[\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).replace(/##\[/g, '#\\u0023[')}\n`;
}
