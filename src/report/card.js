// A picture for sharing, 1200 by 630, drawn by the same browser. The page it
// is drawn on has no network: everything is inside it.
import { clean, headline, summary } from '../words.js';
import { esc, FACES, GHOST } from './html.js';
import { startProxy } from '../proxy.js';

export function cardHtml(report) {
  const top = report.services.find((s) => s.verdict === report.services[0]?.verdict && !s.provider) || report.services[0];
  const r = top?.results.find((x) => x.verdict === top.verdict);
  const img = (b) => `<img src="data:image/jpeg;base64,${b.toString('base64')}">`;
  const phone = report.screen === 'phone';
  const late = r?.verdict === 'slow' && r.paint >= 2000;
  const head = headline(report);
  return `<!doctype html><meta charset="utf-8"><style>${FACES()}
*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;background:#ffd0dc;color:#4a0f26;font:22px/1.4 Instrument;position:relative}
.ghost{width:38px;height:38px;fill:#fff}.eye{fill:#4a0f26}
.brand{position:absolute;left:56px;bottom:46px;display:flex;align-items:center;gap:12px;font:28px/1 Bagel}
h1{position:absolute;left:56px;top:52px;width:${phone ? 640 : 520}px;margin:0;font:${head.length > 62 ? 44 : 54}px/1.04 Bagel;overflow-wrap:anywhere}
.sum{position:absolute;left:56px;bottom:112px;width:${phone ? 600 : 470}px;margin:0}
.win{position:absolute;background:#fff;border:3px solid #4a0f26;border-radius:12px;overflow:hidden}
.win img{display:block;width:100%}
.a{${phone ? 'left:730px;top:60px;width:215px;height:430px' : 'left:612px;top:58px;width:536px;height:335px'}}
.b{${phone ? 'left:965px;top:140px;width:215px;height:430px' : 'left:664px;top:262px;width:536px;height:335px;border-right:0;border-radius:12px 0 0 12px'}}
.none{display:grid;place-items:center;text-align:center;color:#8a5567}.none .ghost{width:92px;height:92px;fill:#ffd0dc;display:block;margin:0 auto 8px}
.cap{position:absolute;background:#d81e4a;color:#fff;border-radius:20px 20px 4px 20px;padding:8px 16px;font-size:20px;font-weight:600}
.ca{${phone ? 'left:744px;top:40px' : 'left:632px;top:30px'}}.cb{${phone ? 'left:979px;top:120px' : 'left:684px;top:240px'}}
</style><h1>${esc(head)}</h1><p class="sum">${esc(summary(report))}</p><div class="brand">${GHOST()}gotghosted</div>
${report.normal.shot ? `<div class="win a">${img(report.normal.shot)}</div>` : ''}
${r ? `<div class="win b">${r.visit.shot && !late ? img(r.visit.shot) : `<div class="none" style="height:100%"><div>${GHOST()}${late ? `Blank for ${(r.paint / 1000).toFixed(1)} s` : 'Nothing here'}</div></div>`}</div><span class="cap ca">Normal</span><span class="cap cb">Without ${esc(clean(top.name, 26))}</span>` : ''}`;
}

export async function card(browser, report) {
  const proxy = await startProxy({ rule: () => 'dump' });
  const { browserContextId } = await browser.send('Target.createBrowserContext', { proxyServer: proxy.url, proxyBypassList: '<-loopback>' });
  try {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId, width: 1200, height: 630 });
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    await browser.send('Emulation.setScriptExecutionDisabled', { value: true }, sessionId);
    await browser.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await browser.send('Page.getFrameTree', {}, sessionId);
    await browser.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: cardHtml(report) }, sessionId);
    await new Promise((r) => setTimeout(r, 400));
    const shot = await browser.send('Page.captureScreenshot', { format: 'png' }, sessionId, 15000);
    return Buffer.from(shot.data, 'base64');
  } finally {
    await browser.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    await proxy.close();
  }
}
