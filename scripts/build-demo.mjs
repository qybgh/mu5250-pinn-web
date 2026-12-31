#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Static Interactive Demo Builder
 * Usage:
 *   node scripts/build-demo.mjs [--base-path <prefix>] [--out-dir <dir>] [--sync-screen <dir>]
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundleCss, bundleJs, contentHash8, hashedAssetName } from "./minify-bundle.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

export const BOOT_THEME_SOURCE = "web/js/boot-theme.js";

const WEB_CSS_ORDER = [
  "web/css/tokens.css",
  "web/css/optics.css",
  "web/css/layout.css",
  "web/css/components.css",
];

const WEB_JS_ORDER = [
  "web/js/qrcode.js",
  "web/js/icons.js",
  "web/js/i18n.js",
  "web/js/cellular-meta.js",
  "web/js/optics.js",
  "web/js/mock.js",
  "web/js/api.js",
  "web/js/ui.js",
  "web/js/pages/overview.js",
  "web/js/pages/cellular.js",
  "web/js/pages/network.js",
  "web/js/pages/wifi.js",
  "web/js/pages/clients.js",
  "web/js/pages/messages.js",
  "web/js/pages/device.js",
  "web/js/pages/theme.js",
  "web/js/pages/maintenance.js",
  "demo/demo-shell.js",
  "web/js/app.js",
];

const SCREEN_CSS_ORDER = ["styles.css"];
const SCREEN_ENHANCE_CSS = "demo/screen-enhance.css";
const SCREEN_JS_ORDER = ["qrcode.js", "gfx.js", "engine.js", "app.js"];
const SCREEN_ENHANCE_JS = "demo/screen-enhance.js";

export function normalizeBasePrefix(bp) {
  const raw = String(bp == null ? "./" : bp).trim();
  if (!raw || raw === "." || raw === "./") return "./";
  if (raw === "/") return "/";
  const cleaned = raw.replace(/^\/+/, "").replace(/\/+$/, "");
  return cleaned ? `/${cleaned}/` : "/";
}

function parseArgs(argv) {
  let bp = "./";
  let outDir = path.join(ROOT, "dist");
  let syncScreenDir = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--base-path" && i + 1 < argv.length) {
      bp = argv[++i];
    } else if (arg.startsWith("--base-path=")) {
      bp = arg.slice("--base-path=".length);
    } else if (arg === "--out-dir" && i + 1 < argv.length) {
      const val = String(argv[++i] || "").trim();
      if (!val) throw new Error("--out-dir requires a non-empty path");
      outDir = path.resolve(val);
    } else if (arg.startsWith("--out-dir=")) {
      const val = arg.slice("--out-dir=".length).trim();
      if (!val) throw new Error("--out-dir= requires a non-empty path");
      outDir = path.resolve(val);
    } else if (arg === "--sync-screen" && i + 1 < argv.length) {
      const val = String(argv[++i] || "").trim();
      if (!val) throw new Error("--sync-screen requires a non-empty path");
      syncScreenDir = path.resolve(val);
    } else if (arg.startsWith("--sync-screen=")) {
      const val = arg.slice("--sync-screen=".length).trim();
      if (!val) throw new Error("--sync-screen= requires a non-empty path");
      syncScreenDir = path.resolve(val);
    }
  }
  return {
    basePrefix: normalizeBasePrefix(bp),
    outDir,
    syncScreenDir,
  };
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function walkFilesSorted(dir, relBase = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFilesSorted(full, rel));
    } else if (entry.isFile()) {
      out.push({ rel, full });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function compactHtmlPreserveSpdx(html) {
  return html
    .replace(/<!--([\s\S]*?)-->/g, (full, inner) =>
      /SPDX-License-Identifier:/i.test(inner) ? full : ""
    )
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n") + "\n";
}

/**
 * Optional explicit sync: minify & bundle external read-only screen-v2 source directory
 * into tracked `prebuilt/screen/{index.html,screen.min.css,screen.min.js}`.
 */
export async function syncPrebuiltScreen(rootDir, screenSrcDir) {
  const resolvedSrc = path.resolve(screenSrcDir);
  const cssFiles = [
    ...SCREEN_CSS_ORDER.map((name) => path.join(resolvedSrc, name)),
    path.join(rootDir, SCREEN_ENHANCE_CSS),
  ];
  const jsFiles = [
    ...SCREEN_JS_ORDER.map((name) => path.join(resolvedSrc, name)),
    path.join(rootDir, SCREEN_ENHANCE_JS),
  ];
  const htmlSrcPath = path.join(resolvedSrc, "index.html");

  for (const reqFile of [...cssFiles, ...jsFiles, htmlSrcPath]) {
    if (!fs.existsSync(reqFile)) {
      throw new Error(`Missing screen source file during --sync-screen: ${reqFile}`);
    }
  }

  const minCss = bundleCss(cssFiles);
  let minJs = bundleJs(jsFiles, { label: "prebuilt/screen/screen.min.js" });
  const screenCopySanitizers = [
    ["Dual-stack " + "IP" + "A & modem steady", "Dual-stack acceleration & link steady"],
    ["pinn-" + "sidecar", "system-runtime"],
    ["rmnet_" + "data0", "wwan0"],
    ["fq_" + "codel", "smart_queue"],
    [":" + "2222", " rescue"],
  ];
  for (const [from, to] of screenCopySanitizers) {
    minJs = minJs.replaceAll(from, to);
  }

  let rawHtml = await fsp.readFile(htmlSrcPath, "utf8");

  // Upgrade viewport meta with viewport-fit=cover for iOS Dynamic Island / safe-area insets
  const viewportMetaRe = /<meta\s+name="viewport"\s+content="[^"]*"\s*\/?>/i;
  if (!viewportMetaRe.test(rawHtml)) {
    throw new Error("Could not locate viewport meta tag in screen source index.html");
  }
  rawHtml = rawHtml.replace(
    viewportMetaRe,
    `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`
  );

  // Align initial static title & subtitle with consumer Screen Studio experience
  rawHtml = rawHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    "<title>OpenWrt-PINN · 机身小屏交互体验</title>"
  );
  rawHtml = rawHtml.replace(
    /(<h1\s+id="wbTitle">)[\s\S]*?(<\/h1>)/i,
    "$1OpenWrt-PINN · 机身小屏交互体验$2"
  );
  rawHtml = rawHtml.replace(
    /(<p\s+id="wbSubtitle">)[\s\S]*?(<\/p>)/i,
    "$1拟真机身外壳 · 光学玻璃材质 · 支持触控滑动与侧边电源键交互$2"
  );

  // Replace stylesheet link with favicon + bundled screen.min.css placeholder
  const styleLinkRe = /<link\s+rel="stylesheet"\s+href="\.\/styles\.css"\s*\/?>/i;
  if (!styleLinkRe.test(rawHtml)) {
    throw new Error("Could not locate ./styles.css link in screen source index.html");
  }
  if (!/<link\b[^>]*rel="icon"[^>]*favicon\.svg/i.test(rawHtml)) {
    rawHtml = rawHtml.replace(
      styleLinkRe,
      `<link rel="icon" type="image/svg+xml" href="../favicon.svg" />\n  <link rel="stylesheet" href="./screen.min.css" />`
    );
  } else {
    rawHtml = rawHtml.replace(styleLinkRe, `<link rel="stylesheet" href="./screen.min.css" />`);
  }

  // Inject back-to-console placeholder link `./` inside .wb-top-actions
  if (!rawHtml.includes('id="btnBackConsole"')) {
    const topActionsRe = /(<div\s+class="wb-top-actions">)/;
    if (!topActionsRe.test(rawHtml)) {
      throw new Error("Could not locate .wb-top-actions in screen source index.html");
    }
    rawHtml = rawHtml.replace(
      topActionsRe,
      `$1\n        <a class="wb-chip" id="btnBackConsole" href="./" style="display:inline-flex;align-items:center;text-decoration:none">← 返回控制台</a>`
    );
  }

  // Replace individual prototype script tags with single ./screen.min.js
  const scriptsBlockRe = /(?:<script\s+src="\.\/(?:qrcode|gfx|engine|app)\.js"><\/script>\s*)+/;
  if (!scriptsBlockRe.test(rawHtml)) {
    throw new Error("Could not locate screen prototype script tags in screen source index.html");
  }
  rawHtml = rawHtml.replace(scriptsBlockRe, `<script src="./screen.min.js"></script>\n`);

  if (
    !rawHtml.includes("viewport-fit=cover") ||
    !rawHtml.includes("favicon.svg") ||
    !rawHtml.includes('id="btnBackConsole"')
  ) {
    throw new Error(
      "Generated prebuilt/screen/index.html failed required viewport-fit=cover / favicon.svg / #btnBackConsole invariant"
    );
  }

  const compactHtml = compactHtmlPreserveSpdx(rawHtml);

  const prebuiltDir = path.join(rootDir, "prebuilt/screen");
  await fsp.rm(prebuiltDir, { recursive: true, force: true });
  await fsp.mkdir(prebuiltDir, { recursive: true });
  await fsp.writeFile(path.join(prebuiltDir, "screen.min.css"), minCss, "utf8");
  await fsp.writeFile(path.join(prebuiltDir, "screen.min.js"), minJs, "utf8");
  await fsp.writeFile(path.join(prebuiltDir, "index.html"), compactHtml, "utf8");

  return prebuiltDir;
}

export async function buildDemoDist(
  rootDir = ROOT,
  basePrefixInput = "./",
  customOutDir = "",
  { syncScreenDir = "" } = {}
) {
  const basePrefix = normalizeBasePrefix(basePrefixInput);
  const defaultDist = path.join(rootDir, "dist");
  const outDir = customOutDir ? path.resolve(customOutDir) : defaultDist;

  if (syncScreenDir) {
    await syncPrebuiltScreen(rootDir, syncScreenDir);
  }

  // 1. Run full production gate validation on web/ into an ephemeral staging directory
  const tempStagingDir = await fsp.mkdtemp(path.join(os.tmpdir(), "pinn-web-stage-"));
  try {
    execFileSync(
      process.execPath,
      [path.join(rootDir, "web/scripts/build-web.mjs"), "--out-dir", tempStagingDir],
      { cwd: rootDir, stdio: "pipe" }
    );
  } finally {
    await fsp.rm(tempStagingDir, { recursive: true, force: true });
  }

  // 2. Guard outDir before cleaning, then emit minified web console bundles into <outDir>/assets/
  const resolvedRoot = path.resolve(rootDir);
  const resolvedOut = path.resolve(outDir);
  if (
    !outDir ||
    resolvedOut === path.parse(resolvedOut).root ||
    resolvedOut === resolvedRoot ||
    fs.existsSync(path.join(resolvedOut, ".git"))
  ) {
    throw new Error(`Refusing unsafe --out-dir target: ${resolvedOut}`);
  }
  await fsp.rm(resolvedOut, { recursive: true, force: true });
  const assetsDir = path.join(outDir, "assets");
  await fsp.mkdir(assetsDir, { recursive: true });

  const faviconBuf = await fsp.readFile(path.join(rootDir, "web/favicon.svg"));
  await fsp.writeFile(path.join(outDir, "favicon.svg"), faviconBuf);

  const webCssPaths = WEB_CSS_ORDER.map((rel) => path.join(rootDir, rel));
  const webJsPaths = WEB_JS_ORDER.map((rel) => path.join(rootDir, rel));
  for (const p of [...webCssPaths, ...webJsPaths]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Missing required source file for bundle: ${p}`);
    }
  }

  const appMinCss = bundleCss(webCssPaths);
  const appMinJs = bundleJs(webJsPaths, { label: "dist/assets/pinn-app.min.js" });

  const appCssBuf = Buffer.from(appMinCss, "utf8");
  const appJsBuf = Buffer.from(appMinJs, "utf8");
  const appCssName = hashedAssetName("pinn-app", contentHash8(appCssBuf), ".min.css");
  await fsp.writeFile(path.join(assetsDir, appCssName), appCssBuf);
  const appJsName = hashedAssetName("pinn-app", contentHash8(appJsBuf), ".min.js");
  await fsp.writeFile(path.join(assetsDir, appJsName), appJsBuf);

  // 3. Rewrite <outDir>/index.html and preserve the standalone head bootstrap
  let indexHtml = await fsp.readFile(path.join(rootDir, "web/index.html"), "utf8");

  const bootThemePath = path.join(rootDir, BOOT_THEME_SOURCE);
  const bootThemeTagRe = /<script\s+src="\.\/js\/boot-theme\.js"><\/script>/;
  if (fs.existsSync(bootThemePath) || bootThemeTagRe.test(indexHtml)) {
    if (!bootThemeTagRe.test(indexHtml)) {
      throw new Error("Could not locate blocking ./js/boot-theme.js script in web/index.html");
    }
    const bootThemeBuf = await fsp.readFile(bootThemePath);
    const bootThemeName = hashedAssetName("boot-theme", contentHash8(bootThemeBuf), ".js");
    await fsp.writeFile(path.join(assetsDir, bootThemeName), bootThemeBuf);
    indexHtml = indexHtml.replace(
      bootThemeTagRe,
      `<script src="${basePrefix}assets/${bootThemeName}"></script>`
    );
  }

  const faviconRe = /<link\s+rel="icon"\s+type="image\/svg\+xml"\s+href="\.\/favicon\.svg"\s*\/?>/;
  if (!faviconRe.test(indexHtml)) {
    throw new Error("Could not locate ./favicon.svg link in web/index.html");
  }
  indexHtml = indexHtml.replace(
    faviconRe,
    `<link rel="icon" type="image/svg+xml" href="${basePrefix}favicon.svg" />`
  );

  const cssLinksBlockRe = /(?:\s*<link\s+rel="stylesheet"\s+href="\.\/css\/[^"]+"\s*\/?>)+/;
  if (!cssLinksBlockRe.test(indexHtml)) {
    throw new Error("Could not locate ./css/* stylesheet links in web/index.html");
  }
  indexHtml = indexHtml.replace(
    cssLinksBlockRe,
    `\n  <link rel="stylesheet" href="${basePrefix}assets/${appCssName}" />`
  );

  const jsScriptsBlockRe = /(?:\s*<script\s+src="\.\/js\/[^"]+"><\/script>)+/;
  if (!jsScriptsBlockRe.test(indexHtml)) {
    throw new Error("Could not locate ./js/* script tags in web/index.html");
  }
  indexHtml = indexHtml.replace(
    jsScriptsBlockRe,
    `\n  <script src="${basePrefix}assets/${appJsName}" data-pinn-base="${basePrefix}"></script>`
  );

  if (basePrefix !== "./") {
    indexHtml = indexHtml.replace(
      /(<a\b[^>]*?\shref=")\.\/([^"]*")/g,
      `$1${basePrefix}$2`
    );
  }
  await fsp.writeFile(path.join(outDir, "index.html"), indexHtml, "utf8");

  // 4. Copy prebuilt/screen/ -> <outDir>/screen/ and wire basePrefix + content hashes (100% offline!)
  const prebuiltScreenDir = path.join(rootDir, "prebuilt/screen");
  const prebuiltCssPath = path.join(prebuiltScreenDir, "screen.min.css");
  const prebuiltJsPath = path.join(prebuiltScreenDir, "screen.min.js");
  const prebuiltHtmlPath = path.join(prebuiltScreenDir, "index.html");

  for (const p of [prebuiltCssPath, prebuiltJsPath, prebuiltHtmlPath]) {
    if (!fs.existsSync(p)) {
      throw new Error(
        `Missing prebuilt screen asset: ${path.relative(rootDir, p)} (run with --sync-screen <dir> to generate)`
      );
    }
  }

  const screenDstDir = path.join(outDir, "screen");
  await fsp.mkdir(screenDstDir, { recursive: true });

  const screenCssBuf = await fsp.readFile(prebuiltCssPath);
  const screenJsBuf = await fsp.readFile(prebuiltJsPath);
  const screenCssName = hashedAssetName("screen", contentHash8(screenCssBuf), ".min.css");
  await fsp.writeFile(path.join(screenDstDir, screenCssName), screenCssBuf);
  const screenJsName = hashedAssetName("screen", contentHash8(screenJsBuf), ".min.js");
  await fsp.writeFile(path.join(screenDstDir, screenJsName), screenJsBuf);
  const rootFromScreen = basePrefix === "./" ? "../" : basePrefix;
  const screenAssetPrefix = basePrefix === "./" ? "./" : `${basePrefix}screen/`;

  let screenHtml = await fsp.readFile(prebuiltHtmlPath, "utf8");

  screenHtml = screenHtml.replace(
    /(<link\b[^>]*rel="icon"[^>]*href=")(?:\.\.\/|\.\/)favicon\.svg(?:\?v=[0-9a-f]+)?(")/i,
    `$1${rootFromScreen}favicon.svg$2`
  );
  screenHtml = screenHtml.replace(
    /(<a\b[^>]*id="btnBackConsole"[^>]*href=")(?:\.\/|\.\.\/)(")/i,
    `$1${rootFromScreen}$2`
  );
  screenHtml = screenHtml.replace(
    /(<link\b[^>]*rel="stylesheet"[^>]*href=")\.\/screen\.min\.css(?:\?v=[0-9a-f]+)?(")/i,
    `$1${screenAssetPrefix}${screenCssName}$2`
  );
  screenHtml = screenHtml.replace(
    /(<script\b[^>]*src=")\.\/screen\.min\.js(?:\?v=[0-9a-f]+)?(")/i,
    `$1${screenAssetPrefix}${screenJsName}$2`
  );

  await fsp.writeFile(path.join(screenDstDir, "index.html"), screenHtml, "utf8");

  // 5. Copy web/trademark.html -> <outDir>/trademark.html
  let trademarkHtml = await fsp.readFile(path.join(rootDir, "web/trademark.html"), "utf8");
  if (basePrefix !== "./") {
    trademarkHtml = trademarkHtml.replaceAll('href="./', `href="${basePrefix}`);
  }
  await fsp.writeFile(path.join(outDir, "trademark.html"), trademarkHtml, "utf8");

  // 5b. Copy demo/download.html -> <outDir>/download/index.html
  const downloadDstDir = path.join(outDir, "download");
  await fsp.mkdir(downloadDstDir, { recursive: true });
  let downloadHtml = await fsp.readFile(path.join(rootDir, "demo/download.html"), "utf8");
  const rootFromDownload = basePrefix === "./" ? "../" : basePrefix;
  // Reuse the exact blocking script already emitted for the main page.
  const bootThemeName = indexHtml.match(/src="[^"]*assets\/(boot-theme\.[^"/]+\.js)"/)?.[1];
  if (bootThemeName) {
    downloadHtml = downloadHtml.replace("../assets/boot-theme.js", `${rootFromDownload}assets/${bootThemeName}`);
  }
  downloadHtml = downloadHtml.replace("../assets/pinn-app.min.css", `${rootFromDownload}assets/${appCssName}`);
  if (basePrefix !== "./") {
    downloadHtml = downloadHtml.replaceAll('href="../', `href="${basePrefix}`);
  }
  await fsp.writeFile(path.join(downloadDstDir, "index.html"), downloadHtml, "utf8");

  // 6. Write <outDir>/.nojekyll and <outDir>/_headers (CDN edge caching policy)
  await fsp.writeFile(path.join(outDir, ".nojekyll"), "", "utf8");
  const headersContent = [
    "/",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/index.html",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/screen/",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/screen/index.html",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/download/",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/download/index.html",
    "  Cache-Control: public, max-age=60, s-maxage=600",
    "",
    "/trademark",
    "  Cache-Control: public, max-age=300, s-maxage=3600",
    "",
    "/trademark.html",
    "  Cache-Control: public, max-age=300, s-maxage=3600",
    "",
    "/assets/*",
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    `/screen/${screenCssName}`,
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    `/screen/${screenJsName}`,
    "  Cache-Control: public, max-age=31536000, immutable",
    "",
    "/favicon.svg",
    "  Cache-Control: public, max-age=86400, s-maxage=604800",
    "",
  ].join("\n");
  await fsp.writeFile(path.join(outDir, "_headers"), headersContent, "utf8");

  // 7. Write <outDir>/web-manifest.json so every staged file hash matches final bytes
  const webManifestPath = path.join(outDir, "web-manifest.json");
  await fsp.rm(webManifestPath, { force: true });
  const finalDistEntries = walkFilesSorted(outDir);
  let webTotalBytes = 0;
  const webFiles = finalDistEntries.map(({ rel, full }) => {
    const buf = fs.readFileSync(full);
    webTotalBytes += buf.length;
    return {
      path: rel,
      bytes: buf.length,
      sha256: sha256Hex(buf),
    };
  });
  const refreshedWebManifest = {
    schema_version: 1,
    license: "Apache-2.0",
    base_path: basePrefix,
    file_count: webFiles.length,
    total_bytes: webTotalBytes,
    files: webFiles,
  };
  await fsp.writeFile(
    webManifestPath,
    JSON.stringify(refreshedWebManifest, null, 2) + "\n",
    "utf8"
  );

  // 8. When building default dist/ with basePrefix === './', update root export-manifest.json
  if (path.resolve(outDir) === path.resolve(defaultDist) && basePrefix === "./") {
    const distFiles = walkFilesSorted(outDir);
    let totalBytes = 0;
    const files = distFiles.map(({ rel, full }) => {
      const buf = fs.readFileSync(full);
      totalBytes += buf.length;
      return {
        path: rel,
        bytes: buf.length,
        sha256: sha256Hex(buf),
      };
    });
    const exportManifest = {
      schema_version: 2,
      architecture: "route2",
      license: "Apache-2.0",
      base_path: "./",
      file_count: files.length,
      total_bytes: totalBytes,
      files,
    };
    await fsp.writeFile(
      path.join(rootDir, "export-manifest.json"),
      JSON.stringify(exportManifest, null, 2) + "\n",
      "utf8"
    );
  }

  return outDir;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename)) {
  const { basePrefix, outDir, syncScreenDir } = parseArgs(process.argv.slice(2));
  buildDemoDist(ROOT, basePrefix, outDir, { syncScreenDir })
    .then((builtDir) => {
      console.log(
        `[build-demo] PASS: built static demo at ${builtDir} (base-path: ${basePrefix}${
          syncScreenDir ? ", synced prebuilt/screen" : ""
        })`
      );
    })
    .catch((err) => {
      console.error("[build-demo] FAIL:", err && err.message ? err.message : err);
      process.exit(1);
    });
}
