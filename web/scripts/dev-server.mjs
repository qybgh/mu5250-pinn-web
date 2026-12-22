#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Zero-Dependency Local Preview Dev Server
 * Usage: node web/scripts/dev-server.mjs [--port 4173] [--mock]
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function parseArgs(argv) {
  let port = 4173;
  let mock = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port" && argv[i + 1]) {
      port = Number(argv[++i]) || 4173;
    } else if (argv[i].startsWith("--port=")) {
      port = Number(argv[i].slice("--port=".length)) || 4173;
    } else if (argv[i] === "--mock") {
      mock = true;
    }
  }
  return { port, mock };
}

function main() {
  const { port, mock } = parseArgs(process.argv.slice(2));

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || "/", `http://127.0.0.1:${port}`);
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (mock && pathname === "/" && !reqUrl.searchParams.has("mock")) {
      res.writeHead(302, { Location: "/?mock=1&authed=1" });
      res.end();
      return;
    }

    if (pathname === "/") pathname = "/index.html";
    const resolved = path.resolve(WEB_ROOT, "." + pathname);
    if (!resolved.startsWith(WEB_ROOT + path.sep) || resolved.startsWith(path.join(WEB_ROOT, "scripts"))) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
    });
    fs.createReadStream(resolved).pipe(res);
  });

  server.listen(port, "127.0.0.1", () => {
    const url = mock ? `http://127.0.0.1:${port}/?mock=1&authed=1` : `http://127.0.0.1:${port}/`;
    console.log(`[dev-server] OpenWrt-PINN Web serving ${WEB_ROOT} at ${url}`);
  });
}

main();
