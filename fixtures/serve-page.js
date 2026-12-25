// A page for the CI job: its stylesheet comes from another name for this machine.
import { createServer } from 'node:http';

createServer((req, res) => {
  if (req.url.startsWith('/style')) { res.writeHead(200, { 'content-type': 'text/css' }); res.end('body{font:20px sans-serif}'); return; }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(`<!doctype html><title>Page</title><link rel="stylesheet" href="http://127.0.0.1:4173/style.css"><h1>Hello</h1><p>${'Some words. '.repeat(30)}</p>`);
}).listen(4173, () => console.log('ready'));
