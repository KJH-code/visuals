// dist/ 를 http://localhost:4173/visuals/ 에서 보여준다 (GitHub Pages 와 같은 주소 모양)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './works.mjs';

const DIST = path.join(ROOT, 'dist'), BASE = '/visuals/', PORT = +process.env.PORT || 4173;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.xml': 'application/xml' };
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!p.startsWith(BASE)) { res.writeHead(302, { location: BASE }).end(); return; }
  let f = path.join(DIST, p.slice(BASE.length));
  if (!f.startsWith(DIST)) { res.writeHead(400).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404).end('404'); return; }
  const size = fs.statSync(f).size, head = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const a = m[1] ? +m[1] : size - +m[2], b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    res.writeHead(206, { ...head, 'content-range': `bytes ${a}-${b}/${size}`, 'content-length': b - a + 1 });
    fs.createReadStream(f, { start: a, end: b }).pipe(res);
  } else { res.writeHead(200, { ...head, 'content-length': size }); fs.createReadStream(f).pipe(res); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}${BASE}`));
