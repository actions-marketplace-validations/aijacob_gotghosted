// Finds a Chromium browser that is already installed, starts it, and talks to it
// over a private pipe. No debugging port is opened, so nothing else on the
// machine (or on a page being tested) can connect to the browser.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export class UserError extends Error {}

const env = process.env;

function installed() {
  const list = [];
  const add = (...parts) => parts.every(Boolean) && list.push(join(...parts));
  if (process.platform === 'win32') {
    for (const root of [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA]) {
      add(root, 'Google', 'Chrome', 'Application', 'chrome.exe');
      add(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
      add(root, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe');
      add(root, 'Chromium', 'Application', 'chrome.exe');
    }
  } else if (process.platform === 'darwin') {
    for (const root of ['/Applications', join(homedir(), 'Applications')]) {
      add(root, 'Google Chrome.app/Contents/MacOS/Google Chrome');
      add(root, 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
      add(root, 'Brave Browser.app/Contents/MacOS/Brave Browser');
      add(root, 'Chromium.app/Contents/MacOS/Chromium');
    }
  } else {
    for (const dir of ['/usr/bin', '/usr/local/bin', '/snap/bin', '/opt/google/chrome'])
      for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser', 'chrome'])
        add(dir, name);
  }
  return list;
}

// Browsers that Playwright downloads. Handy on machines without Chrome.
function playwright() {
  const root = env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== '0'
    ? env.PLAYWRIGHT_BROWSERS_PATH
    : process.platform === 'win32' ? join(env.LOCALAPPDATA || '', 'ms-playwright')
      : process.platform === 'darwin' ? join(homedir(), 'Library/Caches/ms-playwright')
        : join(homedir(), '.cache/ms-playwright');
  let names = [];
  try { names = readdirSync(root).filter((n) => /^chromium-\d+$/.test(n)); } catch { return []; }
  names.sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)));
  const inside = [
    'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe',
    'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
  ];
  return names.flatMap((n) => inside.map((p) => join(root, n, p)));
}

export function findChrome(given) {
  const asked = given || env.CHROME_PATH;
  if (asked) {
    if (!existsSync(asked)) throw new UserError(`There is no browser at ${asked}`);
    return asked;
  }
  const found = [...installed(), ...playwright()].find((p) => existsSync(p));
  if (!found)
    throw new UserError('No Chrome, Edge, Brave or Chromium found. Install one, or point to it with --chrome /path/to/browser.');
  return found;
}

const SWITCHES = [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
  '--disable-extensions', '--disable-sync', '--disable-breakpad', '--disable-domain-reliability',
  '--disable-client-side-phishing-detection', '--metrics-recording-only', '--no-pings', '--mute-audio',
  '--hide-scrollbars', '--force-color-profile=srgb', '--password-store=basic', '--use-mock-keychain',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding', '--disable-ipc-flooding-protection',
  // Everything a page sends has to go through our proxy, so nothing may go around it.
  '--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  '--disable-features=Translate,MediaRouter,OptimizationHints,DialMediaRouteProvider,AutofillServerCommunication,CertificateTransparencyComponentUpdater,InterestFeedContentSuggestions,HttpsUpgrades',
];

export async function launch({ chrome, sandbox = true, extra = [] } = {}) {
  const path = findChrome(chrome);
  const profile = mkdtempSync(join(tmpdir(), 'gotghosted-'));
  const args = [...SWITCHES, `--user-data-dir=${profile}`, ...(sandbox ? [] : ['--no-sandbox']), ...extra, 'about:blank'];
  const child = spawn(path, args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  const browser = new Browser(child, profile);
  try {
    browser.version = await browser.send('Browser.getVersion', {}, undefined, 30000);
  } catch (error) {
    await browser.close();
    const said = browser.stderr.trim().split('\n').filter((l) => /sandbox|root|namespace|library|cannot open|not started/i.test(l)).slice(-3).join('\n');
    const root = process.getuid?.() === 0 && sandbox;
    throw new UserError(`The browser at ${path} did not start.${said ? `\n${said}` : ` ${error.message}`}`
      + (root ? '\nChrome refuses to run as root with its sandbox on. Run as a normal user, or pass --no-sandbox if you trust the site.' : ''));
  }
  return browser;
}

class Browser {
  #next = 1;
  #waiting = new Map();
  #listeners = new Map();
  #chunks = [];

  constructor(child, profile) {
    this.child = child;
    this.profile = profile;
    this.stderr = '';
    this.gone = false;
    child.stderr.setEncoding('utf8').on('data', (d) => { if (this.stderr.length < 20000) this.stderr += d; });
    child.on('error', (e) => { this.stderr += e.message; this.#end('The browser could not be started'); });
    child.on('exit', () => this.#end('The browser closed'));
    child.stdio[3].on('error', () => {});
    child.stdio[4].on('error', () => {});
    child.stdio[4].on('data', (d) => this.#read(d));
  }

  #read(data) {
    let from = 0;
    for (;;) {
      const at = data.indexOf(0, from);
      if (at < 0) break;
      this.#chunks.push(data.subarray(from, at));
      const text = (this.#chunks.length === 1 ? this.#chunks[0] : Buffer.concat(this.#chunks)).toString('utf8');
      this.#chunks = [];
      from = at + 1;
      let message;
      try { message = JSON.parse(text); } catch { continue; }
      this.#handle(message);
    }
    if (from < data.length) this.#chunks.push(data.subarray(from));
  }

  #handle(m) {
    if (m.id) {
      const w = this.#waiting.get(m.id);
      if (!w) return;
      this.#waiting.delete(m.id);
      clearTimeout(w.timer);
      if (m.error) w.reject(new Error(`${w.method}: ${m.error.message}`));
      else w.resolve(m.result);
      return;
    }
    for (const key of [m.sessionId || '', '*'])
      for (const fn of [...(this.#listeners.get(key) || [])]) fn(m.method, m.params, m.sessionId);
  }

  #end(why) {
    if (this.gone) return;
    this.gone = true;
    for (const w of this.#waiting.values()) { clearTimeout(w.timer); w.reject(new Error(why)); }
    this.#waiting.clear();
  }

  /** Every command has a deadline: a hostile page can hang its own tab, but not us. */
  send(method, params = {}, sessionId, ms = 15000) {
    if (this.gone) return Promise.reject(new Error('The browser closed'));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#waiting.delete(id);
        reject(new Error(`${method} took longer than ${ms / 1000} s`));
      }, ms);
      this.#waiting.set(id, { resolve, reject, timer, method });
      this.child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }

  /** Listens to one session, to the browser itself (''), or to everything ('*'). */
  on(sessionId, fn) {
    const set = this.#listeners.get(sessionId) || new Set();
    set.add(fn);
    this.#listeners.set(sessionId, set);
    return () => { set.delete(fn); if (!set.size) this.#listeners.delete(sessionId); };
  }

  /** For when there is no time left: Ctrl+C. */
  abandon() {
    this.child.kill('SIGKILL');
    try { rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* still locked */ }
  }

  async close() {
    if (!this.gone) {
      const left = new Promise((r) => this.child.once('exit', r));
      this.send('Browser.close', {}, undefined, 3000).catch(() => {});
      await Promise.race([left, new Promise((r) => setTimeout(r, 3000))]);
      if (this.child.exitCode === null) {
        this.child.kill('SIGKILL');
        await Promise.race([left, new Promise((r) => setTimeout(r, 2000))]);
      }
    }
    this.#end('The browser closed');
    try { rmSync(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows can hold a lock for a moment */ }
  }
}
