#!/usr/bin/env node
// Loopback-only preview: expose the PINN Web & 320x480 Screen prototypes, shared tokens/fonts, and generated captures.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const DESIGN_ROOT = path.resolve(__dirname, '..');
const WEB_PROTO = path.join(DESIGN_ROOT, 'prototype/web-materials');
const SCREEN_PROTO = path.join(DESIGN_ROOT, 'prototype/screen');
const SHARED_WEB = path.join(DESIGN_ROOT, 'web');
const SHARED_FONTS = path.join(DESIGN_ROOT, 'fonts');
const OUT = path.resolve(process.env.PINN_MATERIALS_OUTPUT || path.join(DESIGN_ROOT, 'build/web-materials'));

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function safeResolve(baseDir, relPath) {
  const clean = relPath.replace(/^\/+/, '') || 'index.html';
  const resolved = path.resolve(baseDir, clean);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function handler(output = OUT) {
  return async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      let file = null;
      if (pathname === '/locales/en.json') {
        file = path.join(SHARED_WEB, 'locales/en.json');
      } else if (pathname.startsWith('/web/')) {
        file = safeResolve(SHARED_WEB, pathname.slice('/web/'.length));
      } else if (pathname.startsWith('/fonts/')) {
        file = safeResolve(SHARED_FONTS, pathname.slice('/fonts/'.length));
      } else if (pathname === '/screen' || pathname === '/screen/' || pathname.startsWith('/screen/')) {
        const sub = pathname === '/screen' || pathname === '/screen/' ? 'index.html' : pathname.slice('/screen/'.length);
        file = safeResolve(SCREEN_PROTO, sub);
      } else if (pathname.startsWith('/captures/')) {
        file = safeResolve(output, pathname.slice('/captures/'.length));
      } else {
        file = safeResolve(WEB_PROTO, pathname === '/' ? 'index.html' : pathname);
      }
      const mime = file ? types[path.extname(file)] : null;
      if (!file || !mime) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Forbidden');
      }
      const body = await fs.readFile(file);
      res.writeHead(200, {
        'Content-Type': mime,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('未找到原型文件。');
    }
  };
}

module.exports = { handler };

if (require.main === module) {
  const port = Number(process.env.PORT || 19120);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const server = http.createServer(handler());
  server.on('error', e => {
    console.error(e.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`PINN v3 Prototype Preview:`);
    console.log(`  • Web (3x12 Master): http://127.0.0.1:${port}/`);
    console.log(`  • Screen (320x480):  http://127.0.0.1:${port}/screen/`);
    console.log(`  • Spec Sheet:        http://127.0.0.1:${port}/components.html`);
  });
  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
