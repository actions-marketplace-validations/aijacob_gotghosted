// Runs inside the page, in a world of its own that the page's scripts cannot
// reach. It must stay self-contained: it is turned into text and sent over.
/* global document, performance, Document, NodeFilter, innerHeight, innerWidth, location */

export function lookAround() {
  const started = performance.now();
  const late = () => performance.now() - started > 1500;
  const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const shown = (el) => {
    try { return el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: false }); } catch { return true; }
  };
  // A page can hide document.body or document.images behind an element of that name, so ask the prototype.
  const real = (key) => Object.getOwnPropertyDescriptor(Document.prototype, key).get.call(document);
  const all = (what) => Document.prototype.querySelectorAll.call(document, what);
  const body = real('body');
  const out = { ready: real('readyState'), title: clip(String(real('title')).slice(0, 2000), 200), url: String(location.href).slice(0, 2000) };
  const nav = performance.getEntriesByType('navigation')[0] || {};
  const paint = Object.fromEntries(performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)]));
  out.status = nav.responseStatus || 0;
  out.firstPaint = paint['first-paint'] ?? null;
  out.firstContent = paint['first-contentful-paint'] ?? null;
  out.domReady = nav.domContentLoadedEventStart ? Math.round(nav.domContentLoadedEventStart) : null;
  out.loaded = nav.loadEventStart ? Math.round(nav.loadEventStart) : null;
  out.now = Math.round(performance.now());

  let chars = 0;
  let near = 0;
  const texts = new Set();
  if (body) {
    const walk = Document.prototype.createTreeWalker.call(document, body, NodeFilter.SHOW_TEXT);
    const seen = new Map();
    for (let n = 0, node; n < 60000 && (node = walk.nextNode()); n++) {
      if (n % 500 === 0 && late()) break;
      const text = node.data.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const el = node.parentElement;
      if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
      let see = seen.get(el);
      if (see === undefined) {
        const box = el.getBoundingClientRect();
        see = box.width > 1 && box.height > 1 && shown(el) ? (box.top < innerHeight && box.bottom > 0 && box.left < innerWidth && box.right > 0 ? 2 : 1) : 0;
        seen.set(el, see);
      }
      if (!see) continue;
      const size = text.replace(/\s/g, '').length;
      chars += size;
      if (see === 2) near += size;
      if (text.length > 2 && texts.size < 1500) texts.add(clip(text, 80));
    }
  }
  out.chars = chars;
  out.near = near;
  out.texts = [...texts];

  const images = [...all('img')].slice(0, 2000).filter((i) => i.currentSrc || i.src);
  out.images = { total: images.length, ok: images.filter((i) => i.complete && i.naturalWidth > 0).length };
  out.frames = [...all('iframe[src]')].slice(0, 100).map((f) => {
    const box = f.getBoundingClientRect();
    return { src: String(f.src).slice(0, 500), area: Math.round(box.width * box.height), shown: box.width > 40 && box.height > 40 && shown(f), near: box.top < innerHeight && box.bottom > 0 };
  });
  out.fonts = [];
  try { for (const f of real('fonts')) if (out.fonts.length < 200 && f.status !== 'unloaded') out.fonts.push({ family: clip(f.family, 60).replace(/["']/g, ''), status: f.status }); } catch { /* old browser */ }

  const blocking = new Set(performance.getEntriesByType('resource').filter((e) => e.renderBlockingStatus === 'blocking').map((e) => e.name));
  out.tags = [];
  for (const el of all('script[src],link[rel~="stylesheet"][href]')) {
    if (out.tags.length >= 400) break;
    const src = el.src || el.href;
    out.tags.push({
      tag: el.tagName.toLowerCase(), url: String(src).slice(0, 1500), head: !!el.closest('head'),
      async: !!el.async, defer: !!el.defer, module: el.type === 'module', media: clip(el.media, 40),
      injected: !!el.async && !el.hasAttribute('async'), blocking: blocking.has(src),
    });
  }
  out.scroll = real('documentElement')?.scrollHeight || 0;
  return JSON.stringify(out);
}

/**
 * Which buttons are wired up. The browser hands over the elements that listen
 * for clicks, so this too runs out of the page's reach.
 */
export function pressable(...listening) {
  const started = performance.now();
  const all = (what) => Document.prototype.querySelectorAll.call(document, what);
  const wired = new Set(listening);
  const root = document.documentElement;
  const out = [];
  for (const el of all('button,[role="button"],input[type="submit"],input[type="button"],a[href^="#"],a[href^="javascript:"],a:not([href])[class]')) {
    if (out.length >= 300 || performance.now() - started > 1500) break;
    const box = el.getBoundingClientRect();
    if (box.width < 4 || box.height < 4) continue;
    try { if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; } catch { /* old browser */ }
    const name = String(el.getAttribute('aria-label') || el.innerText || el.getAttribute('value') || el.getAttribute('title') || '').slice(0, 2000).replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!name) continue;
    let live = false;
    // A listener on the document says nothing: every analytics script adds one.
    for (let at = el; at && at !== root && at.tagName !== 'BODY'; at = at.parentElement) if (wired.has(at)) { live = true; break; }
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (!live && el.tagName !== 'A' && type !== 'button' && el.closest('form')) live = true;
    if (!live && el.tagName === 'A' && /^#./.test(el.getAttribute('href') || '')) live = true;
    if (!live && (el.hasAttribute('popovertarget') || el.hasAttribute('commandfor') || el.hasAttribute('onclick'))) live = true;
    out.push([name, live ? 1 : 0, Math.round(box.left), Math.round(box.top), Math.round(box.width), Math.round(box.height)]);
  }
  return JSON.stringify(out);
}

export const PRESSES = new Set(['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'submit', 'keydown']);
