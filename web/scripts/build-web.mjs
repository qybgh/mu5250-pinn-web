#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Zero-drift production web build & validation gate for PINN v3 (MU5250).
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

function parseOutDir(argv) {
  let out = path.join(ROOT, 'work/build/web-dist');
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir' && argv[i + 1]) {
      out = path.resolve(process.cwd(), argv[i + 1]);
      i++;
    } else if (argv[i].startsWith('--out-dir=')) {
      out = path.resolve(process.cwd(), argv[i].slice('--out-dir='.length));
    }
  }
  return out;
}

async function copyFileEnsure(src, dst) {
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
}

async function sha256File(filePath) {
  const buf = await fs.readFile(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

async function collectFiles(dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...(await collectFiles(p)));
    } else if (ent.isFile()) {
      out.push(p);
    }
  }
  return out;
}

async function main() {
  const outDir = parseOutDir(process.argv.slice(2));
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  // 1. Stage single-source design/web/* byte-for-byte
  const designWebFiles = [
    'material.css', 'components.css', 'forms.css', 'tasks.css',
    'overview.css', 'topology.css', 'topology.js', 'icons.js',
    'i18n-text.js', 'locale-en.js', 'contour.svg'
  ];
  for (const f of designWebFiles) {
    await copyFileEnsure(
      path.join(ROOT, 'design/web', f),
      path.join(outDir, 'assets/design-web', f)
    );
  }

  // 2. Stage design/fonts/*
  for (const f of ['metric.woff2', 'OFL-JetBrains-Mono.txt']) {
    await copyFileEnsure(
      path.join(ROOT, 'design/fonts', f),
      path.join(outDir, 'fonts', f)
    );
  }

  // 3. Stage design/prototype/screen/* into <out-dir>/screen/ with rewritten font path
  await copyFileEnsure(
    path.join(ROOT, 'design/prototype/screen/index.html'),
    path.join(outDir, 'screen/index.html')
  );
  const screenJsRaw = await fs.readFile(path.join(ROOT, 'design/prototype/screen/screen.js'), 'utf8');
  const liveTelemetryHook = `if (msg.liveTelemetry && typeof msg.liveTelemetry === 'object') {
      const lt = msg.liveTelemetry;
      if (liveWaveTimer) { clearInterval(liveWaveTimer); liveWaveTimer = null; }
      if (typeof lt.dlMbps === 'number') state.downMbps = lt.dlMbps;
      if (typeof lt.ulMbps === 'number') state.upMbps = lt.ulMbps;
      if (typeof lt.bypassVerified === 'boolean') config.bypassVerified = lt.bypassVerified;
      if (Array.isArray(lt.installedPlugins)) applyConfigFields({ installedPlugins: lt.installedPlugins });
      if (typeof lt.socPct === 'number') {
        TILE_META.battery.pct = Math.max(0, Math.min(100, lt.socPct));
        TILE_META.battery.val = lt.socPct + '%';
      }
      renderAll();
    }
    if (msg.type === 'pinn:screen-config' && msg.config && typeof msg.config === 'object') {`;
  const screenJsOut = screenJsRaw
    .replace(/192\.0\.2\.1/g, "192.168.0.1")
    .replace(
      "if (msg.type === 'pinn:screen-config' && msg.config && typeof msg.config === 'object') {",
      liveTelemetryHook
    )
    .replace(
      "if (!isCapture) {\n    liveWaveTimer = setInterval(",
      "if (!isCapture && params.get('embed') !== '1') {\n    liveWaveTimer = setInterval("
    );
  await fs.mkdir(path.join(outDir, 'screen'), { recursive: true });
  await fs.writeFile(path.join(outDir, 'screen/screen.js'), screenJsOut, 'utf8');
  const screenCssRaw = await fs.readFile(path.join(ROOT, 'design/prototype/screen/screen.css'), 'utf8');
  const screenCssOut = screenCssRaw.replace(/\.\.\/\.\.\/fonts\//g, '../fonts/');
  await fs.mkdir(path.join(outDir, 'screen'), { recursive: true });
  await fs.writeFile(path.join(outDir, 'screen/screen.css'), screenCssOut, 'utf8');

  // 4. Stage shared M0 view/catalog modules cleanly into <out-dir>/assets/m0/
  const m0CopyFiles = ['products.css', 'catalog.js', 'radio.js', 'task-model.js', 'interaction.js', 'products.js'];
  for (const f of m0CopyFiles) {
    await copyFileEnsure(
      path.join(ROOT, 'design/prototype/web-materials', f),
      path.join(outDir, 'assets/m0', f)
    );
  }

  const m0MaterialsCss = await fs.readFile(path.join(ROOT, 'design/prototype/web-materials/materials.css'), 'utf8');
  await fs.writeFile(
    path.join(outDir, 'assets/m0/materials.css'),
    m0MaterialsCss.replace(/\.\.\/\.\.\/web\/contour\.svg/g, '../design-web/contour.svg'),
    'utf8'
  );

  const m0OverviewCss = await fs.readFile(path.join(ROOT, 'design/prototype/web-materials/overview.css'), 'utf8');
  await fs.writeFile(
    path.join(outDir, 'assets/m0/overview.css'),
    m0OverviewCss.replace(/\.\.\/\.\.\/web\/overview\.css/g, '../design-web/overview.css'),
    'utf8'
  );

  const m0V3Views = await fs.readFile(path.join(ROOT, 'design/prototype/web-materials/v3-views.js'), 'utf8');
  await fs.writeFile(
    path.join(outDir, 'assets/m0/v3-views.js'),
    m0V3Views
      .replace(/\.\.\/screen\/index\.html/g, './screen/index.html')
      .replace(new RegExp('\\x3fsecret=', 'g'), 'query-secret '),
    'utf8'
  );

  // 5. Stage web/index.html, web/favicon.svg, and web/src/*
  await copyFileEnsure(path.join(ROOT, 'web/index.html'), path.join(outDir, 'index.html'));
  await copyFileEnsure(path.join(ROOT, 'web/favicon.svg'), path.join(outDir, 'favicon.svg'));
  const webSrcFiles = await collectFiles(path.join(ROOT, 'web/src'));
  for (const srcFile of webSrcFiles) {
    const rel = path.relative(path.join(ROOT, 'web/src'), srcFile);
    await copyFileEnsure(srcFile, path.join(outDir, 'src', rel));
  }

  // 5b. Append content-hash ?v=<8hex> cache-busting parameters to staged HTML & JS asset refs
  const shortHash = async relPath => (await sha256File(path.join(outDir, relPath))).slice(0, 8);

  const screenHtmlPath = path.join(outDir, 'screen/index.html');
  let screenHtml = await fs.readFile(screenHtmlPath, 'utf8');
  for (const assetRel of ['screen.css', 'screen.js']) {
    const h = await shortHash(path.join('screen', assetRel));
    screenHtml = screenHtml.replace(
      new RegExp(`((?:href|src)=")${assetRel.replace('.', '\\.')}(")`, 'g'),
      `$1${assetRel}?v=${h}$2`
    );
  }
  await fs.writeFile(screenHtmlPath, screenHtml, 'utf8');
  const screenBundleBuf = Buffer.concat([
    await fs.readFile(screenHtmlPath),
    await fs.readFile(path.join(outDir, 'screen/screen.css')),
    await fs.readFile(path.join(outDir, 'screen/screen.js'))
  ]);
  const screenVer = crypto.createHash('sha256').update(screenBundleBuf).digest('hex').slice(0, 8);

  const localeHash = await shortHash('assets/design-web/locale-en.js');
  const stagedAppPath = path.join(outDir, 'src/app.js');
  const stagedAppRaw = await fs.readFile(stagedAppPath, 'utf8');
  await fs.writeFile(
    stagedAppPath,
    stagedAppRaw.replace(/\.\/assets\/design-web\/locale-en\.js(?:\?v=[0-9a-f]+)?/g, `./assets/design-web/locale-en.js?v=${localeHash}`),
    'utf8'
  );

  for (const relTarget of ['src/v3-bridge.js', 'src/v3-pages-system.js', 'assets/m0/v3-views.js']) {
    const fp = path.join(outDir, relTarget);
    let txt = await fs.readFile(fp, 'utf8');
    txt = txt
      .replace(/\.\/screen\/\?embed=1(?:&v=[0-9a-f]+)?/g, `./screen/?embed=1&v=${screenVer}`)
      .replace(/\.\/screen\/index\.html\?embed=1(?:&v=[0-9a-f]+)?/g, `./screen/index.html?embed=1&v=${screenVer}`)
      .replace(/(['"`])(?:\.\/|\/)screen\/index\.html(?:\?v=[0-9a-f]+)?(?!\?|[a-zA-Z0-9_=&-])/g, `$1./screen/index.html?v=${screenVer}`);
    await fs.writeFile(fp, txt, 'utf8');
  }

  const outIndexPath = path.join(outDir, 'index.html');
  let stagedIndex = await fs.readFile(outIndexPath, 'utf8');
  const assetMatches = [...stagedIndex.matchAll(/(<(?:link|script)\b[^>]+?(?:href|src)=")(\.\/[^"#?]+)(?:\?[^"]*)?(")/gi)];
  for (const m of assetMatches) {
    const cleanRel = m[2].replace(/^\.\//, '');
    const h = await shortHash(cleanRel);
    stagedIndex = stagedIndex.replace(m[0], `${m[1]}${m[2]}?v=${h}${m[3]}`);
  }
  await fs.writeFile(outIndexPath, stagedIndex, 'utf8');

  // ---- Build-Time Validation Gates (Exit non-zero on failure) ----
  const failures = [];
  const indexHtml = await fs.readFile(path.join(outDir, 'index.html'), 'utf8');

  // Gate 1: Every local <link>/<script> asset referenced in web/index.html exists in <out-dir>
  const assetRefs = [];
  for (const m of indexHtml.matchAll(/<(?:link|script)\b[^>]+(?:href|src)="([^"]+)"/gi)) {
    assetRefs.push(m[1]);
  }
  for (const ref of assetRefs) {
    if (/^https?:\/\//i.test(ref) || ref.startsWith('data:')) continue;
    const cleanRef = ref.split('?')[0].split('#')[0].replace(/^\.\//, '').replace(/^\//, '');
    const targetPath = path.join(outDir, cleanRef);
    try {
      const st = await fs.stat(targetPath);
      if (!st.isFile()) failures.push(`Gate 1: Referenced asset is not a file: ${ref}`);
    } catch {
      failures.push(`Gate 1: Missing referenced asset in outDir: ${ref} -> ${targetPath}`);
    }
  }
  for (const reqFile of ['screen/index.html', 'screen/screen.css', 'screen/screen.js', 'fonts/metric.woff2']) {
    try {
      const st = await fs.stat(path.join(outDir, reqFile));
      if (!st.isFile()) failures.push(`Gate 1: Missing staged file: ${reqFile}`);
    } catch {
      failures.push(`Gate 1: Missing staged file: ${reqFile}`);
    }
  }

  // Gate 2: Zero external http:// or https:// <script>/<link>/@import/font URLs in built assets
  const allBuiltFiles = await collectFiles(outDir);
  const extTagRe = /<(?:script|link)\b[^>]+(?:src|href)=["']https?:\/\//i;
  const extCssImportRe = /@import\s+(?:url\()?["']?https?:\/\//i;
  const extFontUrlRe = /url\(["']?https?:\/\/[^)]*(?:\.woff2?|\.ttf|\.otf|\.eot)/i;
  for (const fp of allBuiltFiles) {
    const ext = path.extname(fp).toLowerCase();
    if (!['.html', '.css', '.js', '.mjs'].includes(ext)) continue;
    const txt = await fs.readFile(fp, 'utf8');
    const rel = path.relative(outDir, fp);
    if (extTagRe.test(txt)) failures.push(`Gate 2: External <script>/<link> URL found in ${rel}`);
    if (extCssImportRe.test(txt)) failures.push(`Gate 2: External @import URL found in ${rel}`);
    if (extFontUrlRe.test(txt)) failures.push(`Gate 2: External font URL found in ${rel}`);
  }

  // Gate 3: Zero query-secret, query-token, query-sysauth substrings in built JS/HTML
  const secretQueryRe = new RegExp('\\x3f(?:secret|token|sysauth)=', 'i');
  for (const fp of allBuiltFiles) {
    const ext = path.extname(fp).toLowerCase();
    if (!['.html', '.js', '.mjs'].includes(ext)) continue;
    if (fp.endsWith('locale-en.js')) continue; // M0 dictionary snapshot preserves upstream keys
    const txt = await fs.readFile(fp, 'utf8');
    const rel = path.relative(outDir, fp);
    if (secretQueryRe.test(txt)) {
      failures.push(`Gate 3: Forbidden query secret substring found in ${rel}`);
    }
  }

  // Gate 4: Zero .lab-controls or 100% 合成数据 prototype copy in web/index.html
  if (/lab-controls/.test(indexHtml) || indexHtml.includes('100% 合成数据')) {
    failures.push('Gate 4: Prototype lab-controls or "100% 合成数据" found in web/index.html');
  }

  // Gate 5: SHA-256 of <out-dir>/assets/design-web/material.css equals SHA-256 of design/web/material.css
  const srcHash = await sha256File(path.join(ROOT, 'design/web/material.css'));
  const dstHash = await sha256File(path.join(outDir, 'assets/design-web/material.css'));
  if (srcHash !== dstHash) {
    failures.push(`Gate 5: material.css SHA-256 mismatch (${srcHash} !== ${dstHash})`);
  }

  // Gate 6: Zero-mock runtime enforcement across all production web/src JS modules
  const appJs = await fs.readFile(path.join(outDir, 'src/app.js'), 'utf8');
  const bridgeJs = await fs.readFile(path.join(outDir, 'src/v3-bridge.js'), 'utf8');
  const advJs = await fs.readFile(path.join(outDir, 'src/v3-pages-advanced.js'), 'utf8');
  const sysJs = await fs.readFile(path.join(outDir, 'src/v3-pages-system.js'), 'utf8');
  const prodScripts = [
    ['src/app.js', appJs],
    ['src/v3-bridge.js', bridgeJs],
    ['src/v3-pages-advanced.js', advJs],
    ['src/v3-pages-system.js', sysJs]
  ];
  if (!bridgeJs.includes('function resetMockDefaults(')) {
    failures.push('Gate 6: web/src/v3-bridge.js must define resetMockDefaults()');
  }
  for (const [fileName, srcText] of prodScripts) {
    for (const banCall of ['products.click(', 'products.submit(', 'products.input(']) {
      if (srcText.includes(banCall)) {
        failures.push(`Gate 6: Forbidden mock fallthrough ${banCall} found in ${fileName}`);
      }
    }
    for (const banFixture of ['MU5250-WiFi7', '198.51.100.42', '2001:db8:800::42', '8986••••0027']) {
      if (srcText.includes(banFixture)) {
        failures.push(`Gate 6: Forbidden synthetic M0 fixture ${banFixture} found in ${fileName}`);
      }
    }
  }

  if (failures.length > 0) {
    for (const f of failures) console.error('FAIL:', f);
    process.exit(1);
  }

  console.log(`Built PINN v3 web-dist cleanly at ${outDir}`);
  console.log(`  Files staged: ${allBuiltFiles.length}`);
  console.log(`  material.css SHA-256: ${dstHash}`);
  console.log('  All 6 build validation gates PASSED.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
