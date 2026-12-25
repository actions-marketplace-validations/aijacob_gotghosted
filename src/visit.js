// Opens the page once, in a clean browser profile behind its own proxy, and
// writes down everything a visitor would have seen.
import { startProxy, cleanHost } from './proxy.js';
import { providerOf } from './services.js';
import { lookAround, pressable, PRESSES } from './measure.js';
import { readPng, blocks, ink } from './image.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SMALL = 0.25;

export const SCREENS = {
  desktop: { width: 1280, height: 800, mobile: false, scale: 1 },
  phone: { width: 390, height: 780, mobile: true, scale: 2 },
};

export function agent(browser, phone) {
  // Headless Chrome is often refused on sight, so we drop that word, and say who we are instead.
  const base = browser.version.userAgent.replace('HeadlessChrome', 'Chrome');
  const major = /Chrome\/(\d+)/.exec(base)?.[1] || '0';
  const ua = phone ? `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36` : base;
  return `${ua} gotghosted/1.0 (+https://github.com/aijacob/gotghosted)`;
}

function hostOf(url) {
  try { const u = new URL(url); return /^(https?|wss?):$/.test(u.protocol) ? cleanHost(u.hostname) : ''; } catch { return ''; }
}

/** Stylesheets from elsewhere that hold nothing but font definitions. Losing one changes the letters, not the layout. */
async function fontSheets(tell, sheets, main) {
  const out = [];
  for (const sheet of sheets) {
    if (sheet.length > 400000 || hostOf(sheet.sourceURL) === main) continue;
    try {
      const { text } = await tell('CSS.getStyleSheetText', { styleSheetId: sheet.styleSheetId }, 3000);
      if (onlyFonts(text)) out.push(sheet.sourceURL.slice(0, 1500));
    } catch { /* gone already */ }
  }
  return out;
}

export function onlyFonts(css) {
  let rest = '';
  let at = 0;
  let fonts = 0;
  const text = String(css);
  for (;;) { // plain searching, so a stylesheet written to trip up a pattern cannot
    const open = text.indexOf('/*', at);
    rest += text.slice(at, open < 0 ? undefined : open);
    if (open < 0) break;
    const end = text.indexOf('*/', open + 2);
    if (end < 0) break;
    at = end + 2;
  }
  let left = '';
  at = 0;
  for (;;) {
    const open = rest.indexOf('@font-face', at);
    left += rest.slice(at, open < 0 ? undefined : open);
    if (open < 0) break;
    fonts++;
    const end = rest.indexOf('}', open);
    if (end < 0) break;
    at = end + 1;
  }
  return fonts > 0 && !left.includes('{');
}

/**
 * @param {object} browser from launch()
 * @param {object} o
 * @param {string} o.url
 * @param {'silence'|'refuse'|'error'|null} [o.how]
 * @param {Set<string>} [o.cut] hosts to cut off
 * @param {number} [o.watch] longest time to look at the page, in ms
 * @param {number} [o.stay] shortest time to look at the page, in ms
 */
export async function visit(browser, { url, how = null, cut = new Set(), watch = 8000, stay = 0, screen = SCREENS.desktop, allowPrivate = false, mapped, quality = 62 }) {
  const isCut = (host) => cut.has(cleanHost(host));
  const proxy = await startProxy({
    allowPrivate, mapped,
    rule: (host) => (!how || how === 'error' || !isCut(host) ? 'pass' : how === 'silence' ? 'ghost' : 'dump'),
  });
  const result = { url, how, frames: [], requests: [], dialogs: 0, popups: 0, errors: 0, crashed: false, look: null, buttons: [], shot: null, grid: null, ink: 0 };
  const requests = new Map();
  const open = new Set();
  const stops = [];
  const sheets = [];
  let contextId;
  let busyAt = Date.now();
  let loaded = false;
  try {
    ({ browserContextId: contextId } = await browser.send('Target.createBrowserContext', { proxyServer: proxy.url, proxyBypassList: '<-loopback>', disposeOnDetach: true }));
    await browser.send('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId: contextId }).catch(() => {});
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: contextId, width: screen.width, height: screen.height });
    const { sessionId: page } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const tell = (method, params, ms, to = page) => browser.send(method, params, to, ms);

    const follow = (session) => {
      stops.push(browser.on(session, (method, p) => {
        if (method === 'Network.requestWillBeSent') {
          const host = hostOf(p.request.url);
          if (!host) return;
          if (requests.size < 6000 && !requests.has(p.requestId)) {
            requests.set(p.requestId, {
              host, url: p.request.url.slice(0, 500), type: p.type || 'Other', status: 0, failed: false, provider: null, size: 0,
              from: p.initiator?.type || '', by: (p.initiator?.url || p.initiator?.stack?.callFrames?.[0]?.url || '').slice(0, 500),
              main: session === page && p.type === 'Document' && p.frameId === targetId,
            });
          } else if (requests.has(p.requestId)) { // a redirect keeps its id
            const r = requests.get(p.requestId);
            if (p.redirectResponse) (r.hops ||= []).push({ host: r.host, provider: providerOf(p.redirectResponse.headers) });
            r.host = host; r.url = p.request.url.slice(0, 500);
          }
          busyAt = Date.now();
          if (!isCut(host) && !['EventSource', 'WebSocket', 'Ping'].includes(p.type)) open.add(p.requestId);
        } else if (method === 'Network.responseReceived') {
          const r = requests.get(p.requestId);
          if (r) { r.status = p.response.status; r.provider = providerOf(p.response.headers) || r.provider; r.type = p.type || r.type; }
        } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
          if (open.delete(p.requestId)) busyAt = Date.now();
          const r = requests.get(p.requestId);
          if (r && method.endsWith('Failed')) { r.failed = !p.canceled; r.why = String(p.errorText || '').slice(0, 80); }
        } else if (method === 'Fetch.requestPaused') {
          const body = Buffer.from('<html><head><title>500 Internal Server Error</title></head><body><h1>500 Internal Server Error</h1></body></html>').toString('base64');
          browser.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 500, responseHeaders: [{ name: 'content-type', value: 'text/html' }, { name: 'access-control-allow-origin', value: '*' }], body }, session).catch(() => {});
        } else if (method === 'Target.attachedToTarget') {
          adopt(p.sessionId, p.targetInfo, session);
        } else if (session === page) {
          if (method === 'Page.javascriptDialogOpening') { result.dialogs++; tell('Page.handleJavaScriptDialog', { accept: false }).catch(() => {}); }
          else if (method === 'Page.loadEventFired') loaded = true;
          else if (method === 'Runtime.exceptionThrown') result.errors++;
          else if (method === 'CSS.styleSheetAdded' && sheets.length < 60 && /^https?:/.test(p.header.sourceURL)) sheets.push(p.header);
          else if (method === 'Inspector.targetCrashed') { result.crashed = true; }
        }
      }));
    };
    const patterns = how === 'error' ? [...cut].flatMap((h) => { const n = h.includes(':') ? `[${h}]` : h; return [{ urlPattern: `*://${n}/*` }, { urlPattern: `*://${n}:*/*` }]; }) : [];
    const prepare = async (session) => {
      await Promise.all([
        tell('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 }, 8000, session),
        patterns.length ? tell('Fetch.enable', { patterns }, 8000, session) : null,
        tell('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, 8000, session),
      ].map((x) => x?.catch(() => {})));
    };
    // Frames and workers from other sites live in their own process. They start paused, so nothing slips past.
    const adopt = async (session, info) => {
      if (info.type === 'page') { result.popups++; browser.send('Target.closeTarget', { targetId: info.targetId }).catch(() => {}); return; }
      follow(session);
      await prepare(session);
      browser.send('Runtime.runIfWaitingForDebugger', {}, session).catch(() => {});
    };
    follow(page);
    // Windows the page opens on its own are closed on sight.
    stops.push(browser.on('', (method, p) => {
      if (method === 'Target.targetCreated' && p.targetInfo.type === 'page' && p.targetInfo.browserContextId === contextId && p.targetInfo.targetId !== targetId) {
        result.popups++;
        browser.send('Target.closeTarget', { targetId: p.targetInfo.targetId }).catch(() => {});
      }
    }));
    await browser.send('Target.setDiscoverTargets', { discover: true });
    await Promise.all([
      tell('Page.enable'), tell('Runtime.enable'), prepare(page),
      how ? null : tell('DOM.enable').then(() => tell('CSS.enable')).catch(() => {}),
      tell('Network.setBypassServiceWorker', { bypass: true }),
      tell('Emulation.setUserAgentOverride', { userAgent: agent(browser, screen.mobile), acceptLanguage: 'en-US,en' }),
      tell('Emulation.setDeviceMetricsOverride', { width: screen.width, height: screen.height, deviceScaleFactor: 1, mobile: screen.mobile }),
      screen.mobile ? tell('Emulation.setTouchEmulationEnabled', { enabled: true }) : null,
      tell('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {}),
    ]);

    const start = Date.now();
    let refused = '';
    const navigation = tell('Page.navigate', { url }, watch + 20000).then((r) => { if (r.errorText) refused = r.errorText; return r; }, (e) => { refused ||= e.message; });
    await Promise.race([navigation, sleep(how ? watch : 25000)]);
    if (refused) { result.refused = refused; return result; }

    // A world of our own: the page can change its copy of the browser's functions, but not ours.
    let world = null;
    let deaf = 0; // questions in a row the page did not answer
    const enter = async () => {
      const { frameTree } = await tell('Page.getFrameTree', {}, 2500);
      const made = await tell('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'gotghosted' }, 2500);
      world = made.executionContextId;
    };
    const ask = async (question) => {
      for (let turn = 0; turn < 2; turn++) {
        try {
          if (!world || turn) await enter();
          return await question();
        } catch { world = null; }
      }
      return null;
    };
    const read = (r) => { if (r.exceptionDetails) throw new Error('the page did not answer'); return JSON.parse(r.result.value); };
    const lookNow = async () => read(await tell('Runtime.evaluate', { expression: `(${lookAround})()`, returnByValue: true, contextId: world }, 5000));
    const buttonsNow = async () => {
      // The one thing taken from the page's own side is a handle on window.document, which no script can replace.
      const doc = await tell('Runtime.evaluate', { expression: 'document' }, 3000);
      const { listeners } = await tell('DOMDebugger.getEventListeners', { objectId: doc.result.objectId, depth: -1 }, 6000);
      const ids = [...new Set(listeners.filter((l) => PRESSES.has(l.type) && l.backendNodeId).map((l) => l.backendNodeId))].slice(0, 2000);
      const nodes = await Promise.all(ids.map((backendNodeId) => tell('DOM.resolveNode', { backendNodeId, executionContextId: world }, 5000).then((r) => r.object, () => null)));
      return read(await tell('Runtime.callFunctionOn', { functionDeclaration: String(pressable), executionContextId: world, arguments: nodes.filter(Boolean).map((n) => ({ objectId: n.objectId })), returnByValue: true }, 5000));
    };
    const painted = async () => {
      try {
        if (!world) await enter();
        const r = await tell('Runtime.evaluate', { expression: 'performance.getEntriesByType("paint").length', returnByValue: true, contextId: world }, 2500);
        deaf = 0;
        return r.result.value > 0;
      } catch { world = null; deaf++; return null; }
    };
    const picture = async (small) => {
      const clip = { x: 0, y: 0, width: screen.width, height: screen.height, scale: small ? SMALL : 1 };
      const r = await tell('Page.captureScreenshot', small ? { format: 'png', clip } : { format: 'jpeg', quality, clip }, 6000);
      return Buffer.from(r.data, 'base64');
    };
    const frame = async (at) => {
      const seen = await painted();
      if (seen === null && deaf > 1) return;
      if (seen === false) { result.frames.push({ at, blank: true, ink: 0 }); return; }
      try {
        const png = await picture(true);
        const grid = blocks(readPng(png));
        result.frames.push({ at, png, grid, ink: ink(grid) });
      } catch { result.frames.push({ at, unknown: true, ink: null }); }
    };

    const marks = [1000, 2000, 3000, 5000, 8000, 12000, 16000].filter((m) => m < watch - 400);
    const least = how === 'silence' ? Math.min(watch, 5500) : Math.max(1800, stay);
    // A page that is still fetching gets more time, unless we are timing a silent service.
    const most = how === 'silence' ? watch : Math.max(watch, 15000);
    for (;;) {
      const t = Date.now() - start;
      if (marks.length && t >= marks[0]) { await frame(marks.shift()); continue; }
      const quiet = open.size === 0 && Date.now() - busyAt > 900;
      if (t >= most || result.crashed || deaf > 2) break;
      if (t >= least && quiet && (loaded || how === 'silence')) {
        // A blank page is worth watching to the end: it may still recover.
        const last = result.frames.at(-1);
        if (how !== 'silence' || !last || last.ink === null || last.ink > 0.01) break;
        if (last.blank && await painted()) break;
      }
      // Some pages keep a request open for ever. Once loaded, what counts is that nothing new happens.
      if (loaded && t > Math.max(least, 4000) && Date.now() - busyAt > 2000 && how !== 'silence') break;
      await sleep(60);
    }
    result.took = Date.now() - start;
    if (deaf > 2) return result; // hopeless: something on the page keeps the processor to itself
    result.look = await ask(lookNow);
    result.buttons = result.look ? await ask(buttonsNow) || [] : [];
    if (!result.look) return result;
    if (!how) result.fontSheets = await fontSheets(tell, sheets, cleanHost(new URL(url).hostname));
    if (result.look?.firstPaint !== null && !result.crashed) {
      try {
        const png = await picture(true);
        result.grid = blocks(readPng(png));
        result.ink = ink(result.grid);
        result.frames.push({ at: result.took, png, grid: result.grid, ink: result.ink });
        result.shot = await picture(false);
      } catch { /* the page is too busy to be photographed; the numbers still count */ }
    } else result.frames.push({ at: result.took, blank: true, ink: 0 });
    return result;
  } finally {
    for (const stop of stops) stop();
    result.requests = [...requests.values()];
    result.reached = proxy.seen;
    if (contextId && !browser.gone) await browser.send('Target.disposeBrowserContext', { browserContextId: contextId }, undefined, 8000).catch(() => {});
    await proxy.close();
  }
}
