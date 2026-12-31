#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Static Interactive Demo Gate Verifier (Route 2)
 * Usage: node scripts/verify-demo.mjs
 */
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BOOT_THEME_SOURCE, buildDemoDist } from "./build-demo.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const BINARY_EXTS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
  ".gz",
  ".tar",
  ".zip",
]);

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function walkFiles(dir, { skipDirs = new Set() } = {}, relBase = "") {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (skipDirs.has(entry.name) || skipDirs.has(rel)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, { skipDirs }, rel));
    } else if (entry.isFile()) {
      out.push({ rel, full });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function isBinaryPath(rel) {
  return BINARY_EXTS.has(path.extname(rel).toLowerCase());
}

function verifyRepoScreenSourceStripped() {
  const errors = [];
  const forbiddenRepoDirs = ["design/prototype/screen-v2", "design/prototype"];
  for (const relDir of forbiddenRepoDirs) {
    if (fs.existsSync(path.join(ROOT, relDir))) {
      errors.push(`forbidden unstripped screen prototype directory exists: ${relDir}`);
    }
  }

  const forbiddenLooseScreenNames = new Set([
    "styles.css",
    "qrcode.js",
    "gfx.js",
    "engine.js",
    "app.js",
  ]);
  for (const dirRel of ["design", "prebuilt"]) {
    for (const f of walkFiles(path.join(ROOT, dirRel))) {
      const base = path.basename(f.rel);
      if (forbiddenLooseScreenNames.has(base)) {
        errors.push(`forbidden unminified screen source file in repo: ${dirRel}/${f.rel}`);
      }
    }
  }

  const expectedPrebuilt = [
    "prebuilt/screen/index.html",
    "prebuilt/screen/screen.min.css",
    "prebuilt/screen/screen.min.js",
  ];
  for (const rel of expectedPrebuilt) {
    if (!fs.existsSync(path.join(ROOT, rel))) {
      errors.push(`missing prebuilt screen bundle artifact: ${rel}`);
    }
  }

  return errors;
}

const bundlePatterns = {
  appCss: /^assets\/pinn-app\.([0-9a-f]{8})\.min\.css$/,
  appJs: /^assets\/pinn-app\.([0-9a-f]{8})\.min\.js$/,
  screenCss: /^screen\/screen\.([0-9a-f]{8})\.min\.css$/,
  screenJs: /^screen\/screen\.([0-9a-f]{8})\.min\.js$/,
};
const bootThemePattern = /^assets\/boot-theme\.([0-9a-f]{8})\.js$/;

function distBundles(pattern) {
  return walkFiles(path.join(ROOT, "dist"))
    .filter(({ rel }) => pattern.test(rel))
    .map(({ rel }) => `dist/${rel}`);
}

function verifyHtmlLinksAndStructure(buildDir, basePrefix, label, bootThemeSource) {
  const errors = [];
  const actualRels = walkFiles(buildDir).map((f) => f.rel);
  const expectedAssets = bootThemeSource
    ? { ...bundlePatterns, bootTheme: bootThemePattern }
    : bundlePatterns;
  const bundles = {};
  for (const [key, pattern] of Object.entries(expectedAssets)) {
    const matches = actualRels.filter((rel) => pattern.test(rel));
    if (matches.length !== 1) {
      errors.push(`[${label}] expected one hashed ${key} bundle, found ${matches.length}`);
      continue;
    }
    const [rel] = matches;
    bundles[key] = rel;
    const bytes = fs.readFileSync(path.join(buildDir, rel));
    const hash = sha256Hex(bytes).slice(0, 8);
    if (rel.match(pattern)[1] !== hash) {
      errors.push(`[${label}] ${rel} content hash mismatch, expected ${hash}`);
    }
    if (key === "bootTheme" && !bytes.equals(bootThemeSource)) {
      errors.push(`[${label}] ${rel} bytes differ from ${BOOT_THEME_SOURCE}`);
    }
  }
  const requiredFiles = [
    ".nojekyll",
    "index.html",
    "trademark.html",
    "favicon.svg",
    "_headers",
    "download/index.html",
    "screen/index.html",
    ...Object.values(bundles),
    "web-manifest.json",
  ];

  for (const reqRel of requiredFiles) {
    if (!fs.existsSync(path.join(buildDir, reqRel))) {
      errors.push(`[${label}] missing required artifact: ${reqRel}`);
    }
  }

  const forbiddenBuildPaths = [
    "assets/pinn-app.min.css",
    "assets/pinn-app.min.js",
    "screen/screen.min.css",
    "screen/screen.min.js",
    "js",
    "css",
    "screen/styles.css",
    "screen/qrcode.js",
    "screen/gfx.js",
    "screen/engine.js",
    "screen/app.js",
  ];
  for (const badRel of forbiddenBuildPaths) {
    if (fs.existsSync(path.join(buildDir, badRel))) {
      errors.push(`[${label}] forbidden unbundled/unminified artifact exists: ${badRel}`);
    }
  }

  const requiredSet = new Set(requiredFiles);
  for (const rel of actualRels) {
    if (!requiredSet.has(rel)) {
      errors.push(`[${label}] unexpected extra file in build output: ${rel}`);
    }
  }
  if (errors.length > 0) return errors;

  const headers = fs.readFileSync(path.join(buildDir, "_headers"), "utf8").trim().split(/\r?\n\r?\n/);
  function checkCache(routes, policy) {
    for (const route of routes) {
      const rules = headers.filter((block) => block.split(/\r?\n/)[0] === route);
      if (rules.length !== 1 || rules[0].split(/\r?\n/)[1]?.trim() !== `Cache-Control: public, ${policy}`) {
        errors.push(`[${label}] missing or invalid cache policy for ${route}`);
      }
    }
  }
  checkCache(["/", "/index.html", "/screen/", "/screen/index.html", "/download/", "/download/index.html"], "max-age=60, s-maxage=600");
  checkCache(["/assets/*", `/${bundles.screenCss}`, `/${bundles.screenJs}`], "max-age=31536000, immutable");
  checkCache(["/trademark", "/trademark.html"], "max-age=300, s-maxage=3600");
  checkCache(["/favicon.svg"], "max-age=86400, s-maxage=604800");
  if (headers.some((block) => /^\/screen\/screen\.min\.(css|js)$/m.test(block))) {
    errors.push(`[${label}] obsolete fixed screen path in _headers`);
  }

  function checkEntry(file, css, js, bootUrl) {
    const html = fs.readFileSync(path.join(buildDir, file), "utf8");
    const markup = html.replace(/<!--[\s\S]*?-->/g, "");
    if (html.includes("?v=")) errors.push(`[${label}] stale ?v= in ${file}`);
    const links = [...markup.matchAll(/<link\b[^>]*\srel="stylesheet"[^>]*>/gi)];
    const scripts = [...markup.matchAll(/<script\b([^>]*)>[\s\S]*?<\/script>/gi)];
    if (links.length !== 1 || !links[0][0].includes(` href="${css}"`)) {
      errors.push(`[${label}] ${file} expected exactly one stylesheet ${css}`);
    }
    const mainScript = scripts[bootUrl ? 1 : 0];
    if (scripts.length !== (bootUrl ? 2 : 1) || !mainScript?.[1].includes(` src="${js}"`)) {
      errors.push(`[${label}] ${file} expected ${bootUrl ? `${bootUrl} followed by ` : ""}${js}`);
    }
    if (bootUrl) {
      const [bootScript] = scripts;
      const head = /<head\b[^>]*>[\s\S]*?<\/head>/i.exec(markup);
      if (
        bootScript?.[0] !== `<script src="${bootUrl}"></script>` ||
        !head ||
        bootScript.index <= head.index ||
        bootScript.index + bootScript[0].length >= head.index + head[0].length ||
        (links.length === 1 && bootScript.index > links[0].index)
      ) {
        errors.push(`[${label}] ${file} expected blocking ${bootUrl} in <head> before the stylesheet`);
      }
    }
    return html;
  }

  const indexHtml = checkEntry(
    "index.html",
    basePrefix + bundles.appCss,
    basePrefix + bundles.appJs,
    bundles.bootTheme && basePrefix + bundles.bootTheme
  );
  if (!indexHtml.includes(`data-pinn-base="${basePrefix}"`)) {
    errors.push(`[${label}] index.html missing data-pinn-base="${basePrefix}"`);
  }
  if (/(?:href|src)="[^"]*(?:\/|\.)(?:css|js)\//i.test(indexHtml)) {
    errors.push(`[${label}] index.html still contains unbundled ./css/* or ./js/* references`);
  }

  const screenUrl = (rel) => basePrefix + (basePrefix === "./" ? path.basename(rel) : rel);
  const screenHtml = checkEntry("screen/index.html", screenUrl(bundles.screenCss), screenUrl(bundles.screenJs));
  if (!screenHtml.includes("viewport-fit=cover")) {
    errors.push(`[${label}] screen/index.html missing viewport-fit=cover`);
  }
  if (!screenHtml.includes('id="btnBackConsole"')) {
    errors.push(`[${label}] screen/index.html missing #btnBackConsole back link`);
  }
  if (!/<link\b[^>]*rel="icon"/i.test(screenHtml)) {
    errors.push(`[${label}] screen/index.html missing favicon link`);
  }
  // Verify 0 broken links across all HTML files in buildDir
  const htmlFiles = walkFiles(buildDir).filter((f) => f.rel.endsWith(".html"));
  const attrRe = /\b(href|src|data-pinn-base)\s*=\s*"([^"]*)"/gi;

  for (const hf of htmlFiles) {
    const content = fs.readFileSync(hf.full, "utf8");
    const htmlDir = path.dirname(hf.full);
    attrRe.lastIndex = 0;
    let m;
    while ((m = attrRe.exec(content)) !== null) {
      const attrName = m[1];
      const rawVal = m[2].trim();
      if (!rawVal) {
        errors.push(`[${label}] ${hf.rel}: empty ${attrName}`);
        continue;
      }
      if (
        rawVal.startsWith("https://") ||
        rawVal.startsWith("http://") ||
        rawVal.startsWith("mailto:") ||
        rawVal.startsWith("data:") ||
        rawVal.startsWith("#")
      ) {
        continue;
      }

      if (attrName === "data-pinn-base") {
        if (rawVal !== basePrefix) {
          errors.push(
            `[${label}] ${hf.rel}: data-pinn-base="${rawVal}" !== expected "${basePrefix}"`
          );
        }
        continue;
      }

      const cleanTarget = rawVal.split("#")[0].split("?")[0];
      let resolvedPath = "";

      if (basePrefix === "./") {
        if (cleanTarget.startsWith("/")) {
          errors.push(
            `[${label}] ${hf.rel}: unexpected root-absolute ${attrName}="${rawVal}" under ./ base`
          );
          continue;
        }
        if (cleanTarget.endsWith("/")) {
          resolvedPath = path.resolve(htmlDir, cleanTarget, "index.html");
        } else {
          resolvedPath = path.resolve(htmlDir, cleanTarget);
        }
      } else {
        if (!cleanTarget.startsWith(basePrefix)) {
          errors.push(
            `[${label}] ${hf.rel}: ${attrName}="${rawVal}" does not start with basePrefix "${basePrefix}"`
          );
          continue;
        }
        const subRel = cleanTarget.slice(basePrefix.length);
        if (!subRel || subRel.endsWith("/")) {
          resolvedPath = path.join(buildDir, subRel, "index.html");
        } else {
          resolvedPath = path.join(buildDir, subRel);
        }
      }

      const relToBuild = path.relative(buildDir, resolvedPath);
      if (relToBuild.startsWith("..") || path.isAbsolute(relToBuild)) {
        errors.push(`[${label}] ${hf.rel}: link escapes build root: ${attrName}="${rawVal}"`);
        continue;
      }
      if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
        errors.push(
          `[${label}] ${hf.rel}: broken link ${attrName}="${rawVal}" -> missing ${relToBuild}`
        );
      }
    }
  }

  // Verify web-manifest.json matches final staged files (bytes + sha256)
  const wmPath = path.join(buildDir, "web-manifest.json");
  if (!fs.existsSync(wmPath)) {
    errors.push(`[${label}] missing web-manifest.json`);
  } else {
    try {
      const wm = JSON.parse(fs.readFileSync(wmPath, "utf8"));
      const expectedFiles = walkFiles(buildDir).filter((f) => f.rel !== "web-manifest.json");
      if (!Array.isArray(wm.files) || wm.files.length !== expectedFiles.length) {
        errors.push(
          `[${label}] web-manifest.json count=${wm.files ? wm.files.length : 0} !== actual ${expectedFiles.length}`
        );
      } else {
        const byPath = new Map(wm.files.map((e) => [e.path, e]));
        for (const f of expectedFiles) {
          const entry = byPath.get(f.rel);
          const buf = fs.readFileSync(f.full);
          const hash = crypto.createHash("sha256").update(buf).digest("hex");
          if (!entry || entry.bytes !== buf.length || entry.sha256 !== hash) {
            errors.push(`[${label}] web-manifest.json hash/size mismatch for ${f.rel}`);
          }
        }
      }
    } catch (err) {
      errors.push(`[${label}] invalid web-manifest.json: ${err.message}`);
    }
  }

  return errors;
}

function verifyExportManifest(distDir) {
  const errors = [];
  const manifestPath = path.join(ROOT, "export-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return ["missing export-manifest.json at repository root"];
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (err) {
    return [`invalid JSON in export-manifest.json: ${err.message}`];
  }
  if (manifest.schema_version !== 2) {
    errors.push(`export-manifest.json schema_version=${manifest.schema_version} (expected 2)`);
  }
  if (manifest.architecture !== "route2") {
    errors.push(`export-manifest.json architecture=${manifest.architecture} (expected "route2")`);
  }
  if (manifest.license !== "Apache-2.0") {
    errors.push(`export-manifest.json license=${manifest.license} (expected "Apache-2.0")`);
  }
  const actualFiles = walkFiles(distDir);
  if (!Array.isArray(manifest.files) || manifest.files.length !== actualFiles.length) {
    errors.push(
      `export-manifest.json file count mismatch (${manifest.files?.length} vs ${actualFiles.length})`
    );
    return errors;
  }
  for (let i = 0; i < actualFiles.length; i++) {
    const entry = manifest.files[i];
    const disk = actualFiles[i];
    const buf = fs.readFileSync(disk.full);
    const hash = sha256Hex(buf);
    if (entry.path !== disk.rel || entry.bytes !== buf.length || entry.sha256 !== hash) {
      errors.push(`export-manifest.json mismatch for ${disk.rel}`);
    }
  }
  return errors;
}

function scanZeroV3Residue() {
  const errors = [];
  const legacyPrefix = "v" + "3-";
  const fileRe = new RegExp(legacyPrefix, "i");
  const codeRe = new RegExp(legacyPrefix + "[a-z0-9_.-]+", "i");
  const targetDirs = ["web", "design", "prebuilt", "demo", "scripts", "dist"];

  for (const dirName of targetDirs) {
    const files = walkFiles(path.join(ROOT, dirName));
    for (const f of files) {
      const repoRel = `${dirName}/${f.rel}`;
      if (fileRe.test(repoRel)) {
        errors.push(`${repoRel}: forbidden legacy ${legacyPrefix}* filename`);
      }
      if (isBinaryPath(f.rel)) continue;
      const txt = fs.readFileSync(f.full, "utf8");
      const hit = codeRe.exec(txt);
      if (hit) {
        errors.push(`${repoRel}: forbidden legacy code reference '${hit[0]}'`);
      }
    }
  }
  return errors;
}

function scanZeroPrivatePathsAndPii() {
  const errors = [];
  const files = walkFiles(ROOT, {
    skipDirs: new Set([".git", "node_modules", "docs/screenshots", "design/fonts"]),
  });

  const forbiddenStrings = [
    ["/data", "openwrt-custom"].join("/"),
    ["", "Users", ""].join("/"),
    ["", "home", ""].join("/"),
    ["RELEASE", "KEK", "HEX"].join("_"),
    ["BEGIN", "PRIVATE KEY"].join(" "),
    ["BEGIN", "EC PRIVATE KEY"].join(" "),
    ["BEGIN", "RSA PRIVATE KEY"].join(" "),
    ["BEGIN", "OPENSSH PRIVATE KEY"].join(" "),
  ];

  // Explicit synthetic redacted demo constants allowed ONLY in mock/simulator & minified bundles
  const syntheticSimFiles = new Set([
    "web/js/mock.js",
    ...distBundles(bundlePatterns.appJs),
    ...distBundles(bundlePatterns.screenJs),
    "prebuilt/screen/screen.min.js",
    "scripts/verify-demo.mjs",
  ]);
  const allowedSyntheticDigits = new Set([
    "860000000000018",
    "860000000000026",
    "460000000010248",
    "89860000000000000021",
  ]);
  const allowedSyntheticMacs = new Set([
    "02:00:5e:10:00:01",
    "02:00:5e:10:00:02",
    "02:00:5e:10:00:03",
    "02:00:5e:10:00:04",
  ]);

  const digit15Or20Re = /(?<![0-9a-fA-F])(?:\d{15}|\d{19,20})(?![0-9a-fA-F])/g;
  const macRe = /\b(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}\b/g;
  const cnPhoneRe = /(?<![0-9])1[3-9]\d{9}(?![0-9])/g;
  const allowedSyntheticPhones = new Set(["13800138000", "13800007421"]);

  for (const f of files) {
    if (isBinaryPath(f.rel)) continue;
    const txt = fs.readFileSync(f.full, "utf8");

    for (const needle of forbiddenStrings) {
      if (txt.includes(needle)) {
        errors.push(`${f.rel}: forbidden private path or secret marker '${needle}'`);
      }
    }

    digit15Or20Re.lastIndex = 0;
    let dm;
    while ((dm = digit15Or20Re.exec(txt)) !== null) {
      const val = dm[0];
      if (syntheticSimFiles.has(f.rel) && allowedSyntheticDigits.has(val)) continue;
      errors.push(`${f.rel}: suspected unredacted 15/20-digit IMEI/IMSI/ICCID '${val}'`);
    }

    macRe.lastIndex = 0;
    let mm;
    while ((mm = macRe.exec(txt)) !== null) {
      const mac = mm[0].toLowerCase().replaceAll("-", ":");
      if (syntheticSimFiles.has(f.rel) && allowedSyntheticMacs.has(mac)) continue;
      errors.push(`${f.rel}: suspected unredacted MAC address '${mm[0]}'`);
    }

    cnPhoneRe.lastIndex = 0;
    let pm;
    while ((pm = cnPhoneRe.exec(txt)) !== null) {
      if (syntheticSimFiles.has(f.rel) && allowedSyntheticPhones.has(pm[0])) continue;
      errors.push(`${f.rel}: suspected unredacted phone number '${pm[0]}'`);
    }
  }
  return errors;
}

function scanZeroGplContamination() {
  const errors = [];
  const files = walkFiles(ROOT, { skipDirs: new Set([".git", "node_modules"]) });
  const gplSpdxRe = new RegExp("SPDX-License-" + "Identifier:[^\\n]*\\b" + "GPL\\b", "i");
  const gplHeaderRe = new RegExp("GNU General Public " + "License", "i");
  const docNoticeFiles = new Set([
    "README.md",
    "README.en.md",
    "TRADEMARK.md",
    "THIRD_PARTY_NOTICES.md",
    "docs/DESIGN.md",
    "web/trademark.html",
    "dist/trademark.html",
    "scripts/verify-demo.mjs",
  ]);

  for (const f of files) {
    const ext = path.extname(f.rel).toLowerCase();
    if (ext === ".c" || ext === ".h") {
      errors.push(`${f.rel}: forbidden C/header source file in Apache-2.0 web repository`);
    }
    if (isBinaryPath(f.rel)) continue;
    const txt = fs.readFileSync(f.full, "utf8");
    if (gplSpdxRe.test(txt)) {
      errors.push(`${f.rel}: forbidden GPL SPDX license identifier`);
    }
    if (!docNoticeFiles.has(f.rel) && gplHeaderRe.test(txt)) {
      errors.push(`${f.rel}: forbidden GPL license header in non-notice file`);
    }
  }
  return errors;
}

function scanUiDynamicCopyRedlines() {
  const errors = [];
  const allowlistedUrls = [
    "https://github.com/qybgh/mu5250-pinn-web/issues",
    "https://github.com/qybgh/mu5250-pinn-web",
    "https://pinn.luoran.cc",
    "https://qm.qq.com/q/jHfxTnecjm",
    "https://pinn.lan:8443",
    "http://www.w3.org/2000/svg",
  ];
  const allowlistedIdents = ["U60" + "_DITHER_MODE"];

  const modelRe = new RegExp(
    "\\b(?:" + ["MU5250", "U60", "ZTE", "SDX75", "WCN7851"].join("|") + ")\\b",
    "gi"
  );
  const fwRe = new RegExp(
    "\\b(?:" + ["B28", "B29", "B31", "25\\.12(?:\\.\\d+)?"].join("|") + ")\\b",
    "g"
  );
  const v3Re = new RegExp("\\b" + "v3" + "\\b", "gi");

  const scanTargets = [
    { dir: "web", skip: new Set(["trademark.html", "scripts/build-web.mjs"]) },
    { dir: "demo", skip: new Set() },
    { dir: "prebuilt/screen", skip: new Set() },
    { dir: "dist", skip: new Set(["trademark.html"]) },
  ];

  for (const target of scanTargets) {
    const files = walkFiles(path.join(ROOT, target.dir));
    for (const f of files) {
      if (target.skip.has(f.rel) || isBinaryPath(f.rel)) continue;
      let cleaned = fs.readFileSync(f.full, "utf8");
      for (const u of allowlistedUrls) cleaned = cleaned.split(u).join("");
      for (const id of allowlistedIdents) cleaned = cleaned.split(id).join("");

      for (const [ruleName, re] of [
        ["hardcoded_model", modelRe],
        ["stock_firmware", fwRe],
        ["legacy_v3", v3Re],
      ]) {
        re.lastIndex = 0;
        const hit = re.exec(cleaned);
        if (hit) {
          errors.push(`${target.dir}/${f.rel}: UI redline violation (${ruleName}): '${hit[0]}'`);
        }
      }
    }
  }
  return errors;
}

function scanZeroBackendArchLeaks({ skipDocs = false } = {}) {
  const errors = [];
  const forbiddenTerms = [
    "pinn-sidecar",
    "pinn-supervisor",
    "pinn-agent",
    "ab-slotctl",
    "mu5250-slotctl",
    "原厂 BSP",
    "Stock BSP",
    "零侵入侧挂",
    "Route 2",
    "QCMAP",
    "IPAv5",
    "WDI3",
    "FISA",
    "hostapd_options",
    "fq_codel",
    "ipacm",
    "SIGUSR1",
    "SIGUSR2",
    "ifb0",
    "ifb1",
    "CAKE",
    "diffserv4",
    "NAPI/GRO",
    "mangle TPROXY",
    "raw notrack",
    "zwrt_wms",
    "zwrt_zte_mdm",
    "qrtr",
    "recoveryinfo",
    "role-lock.json",
    "abctl",
    "DRM_IOCTL_DROP_MASTER",
    "ST77926",
    "QPIC",
    "s2idle",
    "SO_PEERCRED",
    "expected_rev",
    "Mode A",
    "Mode B",
    ":2222",
    "54 个",
    "54 web-role",
  ];

  const docRelFiles = [
    "README.md",
    "README.en.md",
    "docs/DESIGN.md",
    "THIRD_PARTY_NOTICES.md",
  ];
  const codeAndHtmlRelFiles = [
    ...walkFiles(path.join(ROOT, "demo")).map((f) => `demo/${f.rel}`),
    "scripts/build-demo.mjs",
    "prebuilt/screen/index.html",
    "prebuilt/screen/screen.min.js",
    "dist/index.html",
    "dist/screen/index.html",
    ...distBundles(bundlePatterns.screenJs),
  ];
  const targetRels = skipDocs
    ? codeAndHtmlRelFiles
    : [...docRelFiles, ...codeAndHtmlRelFiles];
  const wordBoundaryRegexes = [
    { label: "IPA", re: /\bIPA\b/i },
    { label: "TPROXY", re: /\bTPROXY\b/i },
    { label: "zwrt_*", re: /\bzwrt_[a-z0-9_]+\b/i },
    { label: "rmnet_data*", re: /\brmnet_data\d+\b/i },
  ];

  for (const rel of targetRels) {
    if (rel === "scripts/verify-demo.mjs" || isBinaryPath(rel)) continue;
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) {
      errors.push(`${rel}: missing target file for backend leak scan`);
      continue;
    }
    const rawText = fs.readFileSync(full, "utf8");
    const lower = rawText.toLowerCase();
    for (const term of forbiddenTerms) {
      if (lower.includes(term.toLowerCase())) {
        errors.push(`${rel}: forbidden backend/internal detail leak '${term}'`);
      }
    }
    for (const { label, re } of wordBoundaryRegexes) {
      if (re.test(rawText)) {
        errors.push(`${rel}: forbidden backend/internal detail leak '${label}'`);
      }
    }
  }
  return errors;
}

async function verifyJsSyntaxAndMockScenarios() {
  const errors = [];

  // 1. Explicit minified bundle presence & V8 syntax check
  const requiredBundles = [
    ...distBundles(bundlePatterns.appJs),
    ...distBundles(bundlePatterns.screenJs),
    "prebuilt/screen/screen.min.js",
  ];
  for (const rel of requiredBundles) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) {
      errors.push(`${rel}: missing required minified JS bundle`);
      continue;
    }
    try {
      execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
    } catch (err) {
      const msg = err.stderr ? err.stderr.toString("utf8").trim() : err.message;
      errors.push(`${rel}: minified bundle node --check failed: ${msg}`);
    }
  }

  // 2. node --check across all .js / .mjs files in the repository
  const allFiles = walkFiles(ROOT, { skipDirs: new Set([".git", "node_modules"]) });
  const jsFiles = allFiles.filter(
    (f) => f.rel.endsWith(".js") || f.rel.endsWith(".mjs")
  );
  for (const jf of jsFiles) {
    try {
      execFileSync(process.execPath, ["--check", jf.full], { stdio: "pipe" });
    } catch (err) {
      const msg = err.stderr ? err.stderr.toString("utf8").trim() : err.message;
      errors.push(`${jf.rel}: node --check failed: ${msg}`);
    }
  }

  // 3. Load web/js/mock.js in Node and smoke-test all 10 demo scenarios
  const PinnMock = require(path.join(ROOT, "web/js/mock.js"));
  if (!PinnMock || typeof PinnMock.createMockServer !== "function") {
    errors.push("web/js/mock.js did not export createMockServer()");
    return errors;
  }

  const scenarioChecks = [
    {
      id: "default",
      check: (snap) =>
        snap.overview?.is_5ga === true &&
        snap.overview?.rat_display === "5GA" &&
        snap.overview?.wan_connected === true,
    },
    {
      id: "5g_plus",
      check: (snap) =>
        snap.overview?.is_5g_plus === true && snap.overview?.rat_display === "5G+",
    },
    {
      id: "lte_plus",
      check: (snap) =>
        snap.overview?.is_4g_plus === true && snap.overview?.rat_display === "4G+",
    },
    {
      id: "endc_dual",
      check: (snap) =>
        snap.overview?.rat_tech === "NSA" &&
        snap.cellular?.radio?.network_type === "ENDC" &&
        Array.isArray(snap.cellular?.radio?.carriers) &&
        snap.cellular.radio.carriers.length >= 2,
    },
    {
      id: "weak_signal",
      check: (snap) =>
        snap.overview?.signal_bars === 1 &&
        snap.overview?.rsrp === -116 &&
        snap.overview?.diagnosis?.level === "warn",
    },
    {
      id: "sms_full",
      check: (snap) =>
        snap.messages?.high_water_warn === true && snap.messages?.nv_used >= 40,
    },
    {
      id: "no_sim",
      check: (snap) =>
        snap.overview?.wan_connected === false &&
        snap.cellular?.sim?.sim_state === "absent" &&
        snap.overview?.diagnosis?.level === "danger",
    },
    {
      id: "stock_web",
      check: (snap) =>
        snap.maintenance?.web_mode === "stock" &&
        snap.maintenance?.web_takeover_active === false,
    },
    {
      id: "conflict",
      check: async (snap, srv, csrf) => {
        const rpcRes = await srv.request(
          "POST",
          "/api/v1/rpc",
          {
            cmd: "wifi.set_nfc",
            id: "verify_conflict_op",
            expected_rev: snap.rev,
            params: { enable: false },
          },
          { Authorization: `PinnCsrf ${csrf}` }
        );
        return rpcRes.status === 409 && rpcRes.body?.state === "conflict";
      },
    },
    {
      id: "offline",
      expectOffline: true,
    },
  ];

  for (const sc of scenarioChecks) {
    const srv = PinnMock.createMockServer({ authed: true, scenario: sc.id });
    const stRes = await srv.request("GET", "/api/v1/session/status");
    if (stRes.status !== 200 || !stRes.body?.ok || stRes.body?.authenticated !== true) {
      errors.push(`mock scenario '${sc.id}': /api/v1/session/status failed`);
      continue;
    }
    const snapRes = await srv.request("GET", "/api/v1/snapshot");
    if (sc.expectOffline) {
      if (snapRes.status !== 503 || snapRes.body?.error !== "agent_unavailable") {
        errors.push(
          `mock scenario 'offline': expected 503 agent_unavailable, got ${snapRes.status}`
        );
      }
      continue;
    }
    if (snapRes.status !== 200 || !snapRes.body?.ok || !snapRes.body?.data) {
      errors.push(`mock scenario '${sc.id}': /api/v1/snapshot returned ${snapRes.status}`);
      continue;
    }
    const ok = await sc.check(snapRes.body.data, srv, stRes.body.csrf_token);
    if (!ok) {
      errors.push(`mock scenario '${sc.id}': snapshot/RPC behavior assertion failed`);
    }
  }

  // Verify unauthenticated login & logout flow
  const authSrv = PinnMock.createMockServer({ authed: false, scenario: "default" });
  const unauthStatus = await authSrv.request("GET", "/api/v1/session/status");
  const unauthSnap = await authSrv.request("GET", "/api/v1/snapshot");
  const loginOk = await authSrv.request("POST", "/api/v1/session/login", {
    password: "pinn-demo",
  });
  if (
    unauthStatus.body?.authenticated !== false ||
    unauthSnap.status !== 401 ||
    loginOk.status !== 200 ||
    !loginOk.body?.authenticated
  ) {
    errors.push("mock unauthenticated login flow assertion failed");
  }

  return errors;
}

async function main() {
  const gates = [];
  let tmpRootDir = "";
  let tmpSubpathDir = "";

  try {
    // Gate 1: Read-only audit of committed dist/ first (never mask stale/corrupt dist/),
    // then verify fresh dual-path builds in isolated temporary directories.
    const g1Errors = [];
    g1Errors.push(...verifyRepoScreenSourceStripped());
    const bootThemePath = path.join(ROOT, BOOT_THEME_SOURCE);
    const bootThemeSource = fs.existsSync(bootThemePath) ? fs.readFileSync(bootThemePath) : null;

    const distDir = path.join(ROOT, "dist");
    g1Errors.push(...verifyHtmlLinksAndStructure(distDir, "./", "committed dist/", bootThemeSource));
    g1Errors.push(...verifyExportManifest(distDir));

    tmpRootDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinn-demo-root-"));
    await buildDemoDist(ROOT, "./", tmpRootDir);
    g1Errors.push(...verifyHtmlLinksAndStructure(tmpRootDir, "./", "fresh base=./", bootThemeSource));

    tmpSubpathDir = fs.mkdtempSync(path.join(os.tmpdir(), "pinn-demo-subpath-"));
    const subpathBase = "/mu5250-pinn-web/";
    await buildDemoDist(ROOT, subpathBase, tmpSubpathDir);
    g1Errors.push(...verifyHtmlLinksAndStructure(tmpSubpathDir, subpathBase, `fresh base=${subpathBase}`, bootThemeSource));
    gates.push({
      name: "1. Dual-path minified bundle build, screen source stripped & 0 broken links",
      errors: g1Errors,
    });
  } finally {
    for (const d of [tmpRootDir, tmpSubpathDir]) {
      if (d && fs.existsSync(d)) {
        fs.rmSync(d, { recursive: true, force: true });
      }
    }
  }

  // Gate 2: 0 v3-* residue scan
  gates.push({ name: "2. Zero legacy codename file/reference scan", errors: scanZeroV3Residue() });

  // Gate 3: 0 private paths & PII leak scan
  gates.push({
    name: "3. Zero private path / secret / PII leak scan",
    errors: scanZeroPrivatePathsAndPii(),
  });

  // Gate 4: 0 GPL contamination scan
  gates.push({
    name: "4. Zero C/header or GPL contamination scan",
    errors: scanZeroGplContamination(),
  });

  // Gate 5: UI dynamic copy redlines scan
  gates.push({
    name: "5. UI dynamic copy redline scan",
    errors: scanUiDynamicCopyRedlines(),
  });

  // Gate 6: JS syntax & 10-scenario mock smoke test
  gates.push({
    name: "6. JS syntax (node --check) & 10-scenario Mock smoke test",
    errors: await verifyJsSyntaxAndMockScenarios(),
  });

  // Gate 7: Zero backend architecture / internal implementation detail leak scan
  const skipDocs = process.argv.includes("--skip-unmerged-docs");
  gates.push({
    name: "7. Zero backend architecture / internal implementation detail leak scan",
    errors: scanZeroBackendArchLeaks({ skipDocs }),
  });

  let totalErrors = 0;
  console.log("=== OpenWrt-PINN Static Demo Verification Report ===");
  for (const g of gates) {
    if (g.errors.length === 0) {
      console.log(`  [PASS] ${g.name}`);
    } else {
      totalErrors += g.errors.length;
      console.error(`  [FAIL] ${g.name} (${g.errors.length} issue(s))`);
      for (const e of g.errors) {
        console.error(`         - ${e}`);
      }
    }
  }

  if (totalErrors > 0) {
    console.error(`[verify-demo] FAIL: ${totalErrors} total error(s)`);
    process.exit(1);
  }
  console.log("[verify-demo] ALL GATES PASSED (0 errors)");
}

main().catch((err) => {
  console.error("[verify-demo] FATAL:", err && err.stack ? err.stack : err);
  process.exit(1);
});
