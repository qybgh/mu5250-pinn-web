#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Rebuilds ./dist via web/scripts/build-web.mjs and layers src/mock-adapter.js.
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

export function normalizeBasePrefix(bp) {
  const raw = String(bp == null ? './' : bp).trim();
  if (!raw || raw === '.' || raw === './') return './';
  if (raw === '/') return '/';
  const cleaned = raw.replace(/^\/+/, '').replace(/\/+$/, '');
  return cleaned ? '/' + cleaned + '/' : '/';
}

function parseArgs(argv) {
  let bp = './';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base-path' && i + 1 < argv.length) bp = argv[++i];
    else if (argv[i].startsWith('--base-path=')) bp = argv[i].slice('--base-path='.length);
  }
  return normalizeBasePrefix(bp);
}

export async function buildDemoDist(outRoot, basePrefix = './') {
  const dist = path.join(outRoot, 'dist');
  execFileSync(process.execPath, [path.join(outRoot, 'web/scripts/build-web.mjs'), '--out-dir', dist], {
    cwd: outRoot,
    stdio: 'pipe'
  });

  const mockSrc = path.join(outRoot, 'web/mock/mock-adapter.js');
  const mockDst = path.join(dist, 'src/mock-adapter.js');
  await fsp.copyFile(mockSrc, mockDst);
  const mockBuf = await fsp.readFile(mockDst);
  const mockHash = crypto.createHash('sha256').update(mockBuf).digest('hex').slice(0, 8);

  let html = await fsp.readFile(path.join(dist, 'index.html'), 'utf8');
  const appScriptRe = /(<script src="\.\/src\/app\.js(?:\?v=[0-9a-f]+)?" defer><\/script>)/;
  if (!appScriptRe.test(html)) {
    throw new Error('Could not locate ./src/app.js script tag in built index.html');
  }
  html = html.replace(
    appScriptRe,
    '<script src="./src/mock-adapter.js?v=' + mockHash + '" data-pinn-demo-modal="1" defer></script>\n  $1'
  );

  let notice = await fsp.readFile(path.join(outRoot, 'web/trademark.html'), 'utf8');
  html = html.replace('</head>', '  <style>#pinn-demo-trademark-link { text-decoration: none; }</style>\n</head>');
  if (basePrefix !== './') {
    notice = notice.replaceAll('href="./', 'href="' + basePrefix);
    html = html
      .replace(/href="\.\/(favicon\.svg|assets\/|src\/)/g, 'href="' + basePrefix + '$1')
      .replace(/src="\.\/(assets\/|src\/)/g, 'src="' + basePrefix + '$1');
    for (const rel of ['src/app.js', 'src/v3-bridge.js', 'src/v3-pages-system.js', 'assets/m0/v3-views.js']) {
      const fp = path.join(dist, rel);
      let txt = await fsp.readFile(fp, 'utf8');
      txt = txt
        .replace(/\.\/assets\/design-web\//g, basePrefix + 'assets/design-web/')
        .replace(/\.\/screen\//g, basePrefix + 'screen/');
      await fsp.writeFile(fp, txt, 'utf8');
    }
  }

  await fsp.writeFile(path.join(dist, 'trademark.html'), notice, 'utf8');
  await fsp.writeFile(path.join(dist, 'index.html'), html, 'utf8');
  await fsp.writeFile(path.join(dist, '.nojekyll'), '', 'utf8');
  return dist;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename)) {
  const basePrefix = parseArgs(process.argv.slice(2));
  buildDemoDist(ROOT, basePrefix).then(dist => {
    console.log('Built static demo dist at', dist, '(base-path:', basePrefix + ')');
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
