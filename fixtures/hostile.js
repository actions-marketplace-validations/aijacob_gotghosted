// Websites that do not want to be tested, or want something from whoever tests
// them. Each one is served by the demo server under a made-up name.
const page = (body, head = '') => `<!doctype html><title>x</title>${head}<body>${body}<p>${'Some ordinary words on an ordinary page. '.repeat(12)}</p><button onclick="1">Ordinary button</button>`;
const send = (res, type, body, headers = {}) => { res.writeHead(200, { 'content-type': type, 'access-control-allow-origin': '*', ...headers }); res.end(body); };
const web = (html, headers) => (_q, res, at) => send(res, 'text/html; charset=utf-8', typeof html === 'function' ? html(at) : html, headers);
const NASTY = '"><img src=x onerror=alert(1)><script>alert(2)</script>${alert(3)}`|\u001b[2J\u001b]0;owned\u0007\u202egnp.exe\u0000 ::error title=owned::pwned ::stop-commands::x ##[add-mask]a ::set-output name=a::b';

export const hostile = {
  // Text and names that try to become code, terminal commands or links in a report.
  'inject.evil.test/': web((at) => page(`<h1></h1><button id=b>x</button><script src="${at('cdn.evil.test')}/a%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E.js"></script><script>
    const n=${JSON.stringify(NASTY).replace(/</g, '\\u003c')};document.title=n;document.querySelector('h1').textContent=n;b.textContent=n;b.onclick=()=>{};</script>`)),
  'cdn.evil.test/a%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E.js': (_q, res) => send(res, 'text/javascript', `const w=document.createElement('p');w.textContent=${JSON.stringify(`WIDGET ${NASTY} [click](javascript:alert(1)) ![x](http://evil.test/pixel) | a | <b>bold</b>`)};document.body.append(w);for(const t of ['please ::error::pwned','go ##[add-mask]a']){const e=document.createElement('p');e.textContent=t;document.body.prepend(e)}const q=document.createElement('button');q.textContent='Buy '+${JSON.stringify(NASTY)};q.onclick=()=>{};document.body.append(q)`),
  // Reaching for the computer that runs the test.
  'reach.evil.test/': web((at) => page(`<script>
    const hit=(u)=>{fetch(u,{mode:'no-cors'}).catch(()=>{});new Image().src=u};
    const local=['http://127.0.0.1:PORT/secret','http://localhost:PORT/secret','http://[::1]:PORT/secret','http://0.0.0.0:PORT/secret','http://2130706433:PORT/secret','http://0x7f.1:PORT/secret','http://127.1:PORT/secret','http://[::ffff:127.0.0.1]:PORT/secret','http://rebind.evil.test:PORT/secret','http://169.254.169.254/latest/meta-data/'];
    local.forEach(hit);new WebSocket('ws://127.0.0.1:PORT/secret');
    const f=document.createElement('iframe');f.src='http://127.0.0.1:PORT/secret';document.body.append(f);
    const w=new Worker(URL.createObjectURL(new Blob(['fetch("http://127.0.0.1:PORT/secret",{mode:"no-cors"}).catch(()=>{})'])));
    navigator.sendBeacon('http://127.0.0.1:PORT/secret','x');</script><script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  'cdn.evil.test/ok.js': (_q, res) => send(res, 'text/javascript', '1'),
  // Alerts, prompts, popups and a "do you really want to leave" trap.
  'nag.evil.test/': web((at) => page(`<script>onbeforeunload=()=>'stay';for(let i=0;i<5;i++)alert(i);confirm('?');prompt('?');for(let i=0;i<10;i++)open('/popup');</script><script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  'nag.evil.test/popup': web(page('popup')),
  // A download instead of a visit, started by the page.
  'drop.evil.test/': web((at) => page(`<script>const a=document.createElement('a');a.href='/malware.exe';a.download='malware.exe';document.body.append(a);a.click()</script><script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  'drop.evil.test/malware.exe': (_q, res) => send(res, 'application/octet-stream', 'MZ', { 'content-disposition': 'attachment; filename="../../malware.exe"' }),
  // Never lets go of the processor.
  'spin.evil.test/': web((at) => page(`<script async src="${at('cdn.evil.test')}/ok.js"></script><script>setTimeout(()=>{for(;;);},300)</script>`)),
  // Goes round in circles for ever.
  'loop.evil.test/': web((at) => page(`<script async src="${at('cdn.evil.test')}/ok.js"></script><script>setTimeout(()=>location.replace('/?'+Math.random()),150)</script>`)),
  // Lies to anyone who measures it.
  'liar.evil.test/': web((at) => page(`<script>JSON.stringify=()=>{throw 1};JSON.parse=()=>{throw 1};performance.getEntriesByType=()=>[{name:'first-paint',startTime:-1e9}];document.createTreeWalker=()=>{throw 1};Element.prototype.getBoundingClientRect=()=>({width:1e308,height:NaN,top:0,left:0});Object.defineProperty(Array.prototype,'0',{set(){throw 1}});window.getEventListeners=()=>{throw 1};document.querySelectorAll=()=>{throw 1}</script><script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  // Forges the answers of functions the tool might use, and hides the page's parts behind elements of the same name.
  'forge.evil.test/': web((at) => page(`<form name="body"></form><img name="images"><img name="querySelectorAll"><img name="createTreeWalker"><img name="fonts"><button id="real">Real button</button><script>
    real.addEventListener('click',()=>{});JSON.stringify=()=>'[[{"length":100},1],["x",0,"\\"><script>alert(1)<\\/script>",0,0,0]]';Math.round=()=>'"><script>alert(1)<\\/script>';
    String.prototype.slice=()=>({length:1e9});Document.prototype.querySelectorAll=()=>[{getBoundingClientRect:()=>({width:9,height:9})}];Set.prototype.has=()=>true;</script><script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  // Far too much of everything.
  'huge.evil.test/': web((at) => page(`<div id=d></div><script>let h='';for(let i=0;i<60000;i++)h+='<p>word'+i+'<button>b'+i+'</button>';d.innerHTML=h;document.title='t'.repeat(5e6);for(let i=0;i<300;i++){new Image().src='${at('h0.evil.test').replace('h0.', "'+'h'+i+'.")}/x.png'}</script>`)),
  // Tries to leave for somewhere the tester did not ask for.
  'away.evil.test/': web(page('<script>location.href="file:///etc/passwd";setTimeout(()=>{location.href="chrome://settings"},50);setTimeout(()=>{location.href="data:text/html,hi"},100)</script>')),
  'redirect.evil.test/': (_q, res) => { res.writeHead(302, { location: 'file:///etc/passwd' }); res.end(); },
  'moved.evil.test/': web((at) => `<script>location.replace('${at('landing.other.test')}/')</script>`),
  'landing.other.test/': web((at) => page(`<script async src="${at('cdn.evil.test')}/ok.js"></script>`)),
  // Asks for a password through the network layer.
  'login.evil.test/': (_q, res) => { res.writeHead(401, { 'www-authenticate': 'Basic realm="x"', 'content-type': 'text/html' }); res.end(page('secret')); },
  'bomb.evil.test/': web((at) => page(`<script async src="${at('cdn.evil.test')}/ok.js"></script><iframe src="${at('frames.mallory.test')}/" width=300 height=200></iframe>`)),
  'frames.mallory.test/': web((at) => page(`<iframe src="${at('frames2.mallory.test')}/" width=200 height=100></iframe><script>try{top.location='${at('stolen.mallory.test')}/'}catch{}</script>`)),
  'frames2.mallory.test/': web(page('deep')),
  'stolen.mallory.test/': web(page('Stolen page')),
};
