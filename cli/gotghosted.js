#!/usr/bin/env node
import { appendFileSync, closeSync, lstatSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { gotghosted, launch, UserError, VERSION, html, terminal, markdown, json, card } from '../src/index.js';
import { rank, LEVELS } from '../src/judge.js';
import { clean, VERDICTS } from '../src/words.js';

const HELP = `gotghosted ${VERSION}
See what your website looks like when a service it depends on goes down.

  gotghosted example.com            test a website and write a report
  gotghosted localhost:3000         works on your own machine too
  gotghosted --demo                 try it on a built-in shop, no internet needed

What to test
  --only <name>       only this service or host, can be repeated
  --skip <name>       leave this service or host alone, can be repeated
  --how <list>        silence, refuse, error (default: silence,refuse)
                        silence  the service never answers
                        refuse   it fails at once
                        error    it sends a 500 error page
  --phone             use a phone-sized screen
  --watch <seconds>   longest time to watch each outage (default: 8)
  --max <number>      most services to test (default: 30)

What you get
  --out <file>        where to write the report (default: gotghosted-<site>.html)
  --card <file.png>   also write a picture for sharing
  --md <file>         also write Markdown, for a pull request
  --json              print JSON instead of text, and write no report
  --no-report         print only
  --fail-on <level>   exit with 1 at this level or worse:
                      scratched, slow, broken, blank or never (default: never)

The browser
  --chrome <path>     which Chrome, Edge, Brave or Chromium to use
  --parallel <number> tabs at the same time
  --private-network   let a public site reach this machine and your local network
  --no-sandbox        switch off the browser's own protection. Only for sites you trust

Exit codes: 0 done, 1 --fail-on was reached, 2 the test could not run.
`;

function options() {
  const config = {
    only: { type: 'string', multiple: true }, skip: { type: 'string', multiple: true }, how: { type: 'string' }, phone: { type: 'boolean' },
    watch: { type: 'string' }, max: { type: 'string' }, out: { type: 'string', short: 'o' }, card: { type: 'string' }, md: { type: 'string' },
    json: { type: 'boolean' }, 'no-report': { type: 'boolean' }, 'fail-on': { type: 'string' }, chrome: { type: 'string' }, parallel: { type: 'string' },
    'private-network': { type: 'boolean' }, 'no-sandbox': { type: 'boolean' }, demo: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
  };
  let parsed;
  try { parsed = parseArgs({ options: config, allowPositionals: true, strict: true }); } catch (e) { throw new UserError(`${e.message.split('\n')[0].split('. To specify')[0]}\nRun gotghosted --help to see what is possible.`); }
  const { values: v, positionals } = parsed;
  const number = (name, low, high) => {
    if (v[name] === undefined) return undefined;
    const n = Number(v[name]);
    if (!Number.isFinite(n) || n < low || n > high) throw new UserError(`--${name} needs a number from ${low} to ${high}`);
    return n;
  };
  const how = v.how?.split(',').map((x) => x.trim()).filter(Boolean);
  for (const h of how || []) if (!['silence', 'refuse', 'error'].includes(h)) throw new UserError(`--how does not know “${clean(h, 40)}”. Choose from silence, refuse and error.`);
  if (v['fail-on'] && !['never', ...LEVELS.slice(1)].includes(v['fail-on'])) throw new UserError('--fail-on needs scratched, slow, broken, blank or never');
  if (positionals.length > 1) throw new UserError('Test one address at a time.');
  return { v, url: positionals[0], how: how && [...new Set(how)], watch: number('watch', 2, 120), max: number('max', 1, 200), parallel: number('parallel', 1, 8) };
}

/** Is this one of our own earlier reports? Only those may be replaced. */
function ours(path, size) {
  if (!size) return true;
  const start = Buffer.alloc(Math.min(size, 4096));
  const fd = openSync(path, 'r');
  try { readSync(fd, start, 0, start.length, 0); } finally { closeSync(fd); }
  if (start.length > 24 && start.readUInt32BE(0) === 0x89504e47) return start.readUInt32BE(16) === 1200 && start.readUInt32BE(20) === 630;
  const text = start.toString('utf8');
  return text.includes('<meta name="generator" content="gotghosted">') || (text.startsWith('## ') && size < 200000 && readFileSync(path, 'utf8').includes('Tested by [gotghosted]'));
}

/** Stops before the test starts when a report could not be written afterwards. */
function mayWrite(path) {
  let there;
  try { there = lstatSync(resolve(path)); } catch (e) { if (e.code === 'ENOENT') return; throw new UserError(`Could not look at ${path}: ${e.code}`); }
  if (there.isSymbolicLink()) throw new UserError(`${path} is a link to another file. Choose another name.`);
  if (!there.isFile()) throw new UserError(`${path} is not a file. Choose another name.`);
  if (!ours(resolve(path), there.size)) throw new UserError(`${path} already exists and is not a gotghosted report, so it was left alone. Choose another name.`);
}

function save(path, data) {
  mayWrite(path);
  try { writeFileSync(resolve(path), data); } catch (e) { throw new UserError(`Could not write ${path}: ${e.code || e.message}`); }
  return resolve(path);
}

async function main() {
  const { v, url, how, watch, max, parallel } = options();
  if (v.version) { console.log(VERSION); return 0; }
  if (v.help || (!url && !v.demo)) { console.log(HELP); return url || v.help ? 0 : 2; }

  for (const file of [v.out, v.card, v.md]) if (file !== undefined) mayWrite(file);

  const live = process.stderr.isTTY && !v.json;
  let shown = 0;
  const status = (text) => {
    if (!live) return;
    const line = text.slice(0, (process.stderr.columns || 80) - 1);
    process.stderr.write(`\r${line}${' '.repeat(Math.max(0, shown - line.length))}`);
    shown = line.length;
  };
  let demo;
  let browser;
  const stop = () => { browser?.abandon(); process.exit(130); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    if (v.demo) demo = await (await import('../demo/server.js')).startDemo();
    status('Starting the browser');
    browser = await launch({ chrome: v.chrome, sandbox: !v['no-sandbox'] });
    const report = await gotghosted({
      browser, url: demo?.url || url, mapped: demo?.mapped, names: demo?.names, how, watch, max, parallel,
      only: v.only, skip: v.skip, phone: v.phone, allowPrivate: v['private-network'],
      onProgress(e) {
        if (e.step === 'normal') status('Looking at the page on a normal day');
        if (e.step === 'plan') status(`Cutting off ${e.services} services, one at a time`);
        if (e.step === 'tested') status(`${e.done} of ${e.of}  ${clean(e.name, 40)}: ${(VERDICTS[e.verdict]?.label || 'unknown').toLowerCase()}`);
      },
    });
    status('');
    if (live) process.stderr.write('\r');
    if (v.json) process.stdout.write(json(report));
    else process.stdout.write(terminal(report, { color: process.stdout.isTTY && !process.env.NO_COLOR, width: process.stdout.columns || 88 }));
    const name = `gotghosted-${report.host.replace(/[^a-z0-9.-]+/gi, '-').replace(/^[.-]+/, '').slice(0, 80) || 'report'}`;
    if (v.card) save(v.card, await card(browser, report));
    if (v.md) save(v.md, markdown(report));
    if (process.env.GOTGHOSTED_SUMMARY && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown(report));
    if (v.out || (!v.json && !v['no-report'])) {
      const at = save(v.out || `${name}.html`, html(report));
      if (!v.json) console.log(`\nReport: ${at}`);
    }
    const limit = v['fail-on'] || 'never';
    return limit !== 'never' && report.services.some((s) => rank(s.verdict) >= rank(limit)) ? 1 : 0;
  } finally {
    status('');
    await browser?.close();
    await demo?.close();
  }
}

main().then((code) => { process.exitCode = code; }, (error) => {
  process.stderr.write(`\r${error instanceof UserError ? clean(error.message.replace(/\n/g, ' \u0001 '), 1200).replace(/ {2,}/g, '\n') : error.stack || error}\n`);
  process.exitCode = 2;
});
