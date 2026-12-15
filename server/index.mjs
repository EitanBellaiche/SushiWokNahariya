import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { handleNodeRequest } from '../dist-server/node.js';

process.env.TZ = 'Asia/Jerusalem';
const root = resolve('dist');
const mime = { '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 100_000) { res.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      // Login rate limiting is per client IP; never trust a client-supplied value here.
      headers.set('cf-connecting-ip', req.socket.remoteAddress || 'unknown');
      // Reverse proxies should preserve Host and Origin for same-origin checks.
      if (headers.get('x-forwarded-proto') === 'https') url.protocol = 'https:';
      const response = await handleNodeRequest(new Request(url, { method: req.method, headers, ...(req.method !== 'GET' && req.method !== 'HEAD' ? { body: Buffer.concat(chunks) } : {}) }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const path = resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (path !== root && !path.startsWith(`${root}/`)) { res.writeHead(403).end(); return; }
    const hasExtension = Boolean(extname(path));
    const candidates = hasExtension ? [path] : [resolve(path, 'index.html'), `${path}.html`, resolve(root, 'index.html')];
    let target;
    for (const candidate of candidates) {
      if (candidate.startsWith(`${root}/`) && (await stat(candidate).catch(() => null))?.isFile()) {
        target = candidate;
        break;
      }
    }
    if (!target) { res.writeHead(404).end(); return; }
    const body = await readFile(target);
    res.writeHead(200, { 'Content-Type': mime[extname(target)] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(500).end('Internal server error'); }
});
server.requestTimeout = 15000;
server.listen(Number(process.env.PORT || 4173), process.env.HOST || '0.0.0.0', () => console.log('Sushi Wok server ready'));
