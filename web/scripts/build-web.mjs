#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Zero-Dependency Production Staging & Gate Builder
 * Usage: node web/scripts/build-web.mjs --out-dir <dir>
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");

const ALLOWED_EXTERNAL_URLS = new Set([
  "https://pinn.luoran.cc",
  "https://github.com/qybgh/mu5250-pinn-web/issues",
  "https://qm.qq.com/q/jHfxTnecjm",
  "https://pinn.lan:8443",
  "http://www.w3.org/2000/svg",
]);

const FORBIDDEN_PATTERNS = [
  { name: "hardcoded_model", re: /\b(?:MU5250|U60(?:\s*Pro)?|ZTE|SDX75|WCN7851)\b/gi },
  { name: "stock_firmware", re: /\b(?:B28|B29|B31|25\.12(?:\.\d+)?)\b/g },
  { name: "legacy_v3", re: /\bv3(?:-|\b)/gi },
];

function parseArgs(argv) {
  let outDir = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out-dir" && argv[i + 1]) {
      outDir = path.resolve(argv[++i]);
    } else if (argv[i].startsWith("--out-dir=")) {
      outDir = path.resolve(argv[i].slice("--out-dir=".length));
    }
  }
  if (!outDir) {
    console.error("Usage: node web/scripts/build-web.mjs --out-dir <dir>");
    process.exit(2);
  }
  return { outDir };
}

function walkFiles(dir, relBase = "") {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "scripts" || entry.name === "node_modules") continue;
      out.push(...walkFiles(full, rel));
    } else if (entry.isFile()) {
      if (rel === "trademark.html") continue;
      out.push({ rel, full });
    }
  }
  return out.sort((a, b) => a.rel.localeCompare(b.rel));
}

function stripAllowedUrls(text) {
  let clean = text;
  for (const url of ALLOWED_EXTERNAL_URLS) {
    clean = clean.split(url).join("");
  }
  return clean;
}

function validateFile(rel, full) {
  const errors = [];
  if (/v3-/i.test(rel)) {
    errors.push(`${rel}: forbidden legacy v3 filename`);
  }
  const content = fs.readFileSync(full, "utf8");

  // License check
  if (!/SPDX-License-Identifier:\s*(?:Apache-2\.0|MIT)/i.test(content)) {
    errors.push(`${rel}: missing SPDX-License-Identifier: Apache-2.0 header`);
  }

  // Zero CDN/external runtime URLs (except allowlisted feedback/namespace/origin strings)
  const urlMatches = content.match(/https?:\/\/[^\s"'<>`)]+/g) || [];
  for (const u of urlMatches) {
    if (u === "https://...") continue;
    const trimmed = u.replace(/[.,;。，；]+$/, "");
    if (!ALLOWED_EXTERNAL_URLS.has(trimmed)) {
      errors.push(`${rel}: forbidden external/CDN URL '${trimmed}'`);
    }
  }

  // Dynamic copy redline scan (after stripping allowlisted feedback GitHub URL)
  const stripped = stripAllowedUrls(content);
  for (const rule of FORBIDDEN_PATTERNS) {
    rule.re.lastIndex = 0;
    const hit = rule.re.exec(stripped);
    if (hit) {
      errors.push(`${rel}: redline violation (${rule.name}): '${hit[0]}'`);
    }
  }

  // JS syntax check via node --check
  if (rel.endsWith(".js") || rel.endsWith(".mjs")) {
    try {
      execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
    } catch (err) {
      errors.push(`${rel}: JS syntax error: ${err.stderr ? err.stderr.toString("utf8") : err.message}`);
    }
  }

  return errors;
}

const BOOT_THEME_REL = "js/boot-theme.js";
const BOOT_THEME_MAX_BYTES = 500;

function validateBootTheme(webRoot, html, stageLabel) {
  const errors = [];
  const bootPath = path.join(webRoot, BOOT_THEME_REL);
  if (!fs.existsSync(bootPath)) {
    errors.push(`${BOOT_THEME_REL}: missing required first-paint theme bootstrap script`);
    return errors;
  }
  const size = fs.statSync(bootPath).size;
  if (size >= BOOT_THEME_MAX_BYTES) {
    errors.push(`${BOOT_THEME_REL}: size ${size} bytes must be strictly < ${BOOT_THEME_MAX_BYTES} bytes`);
  }

  const headMatch = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  if (!headMatch || !bodyMatch) {
    errors.push(`${stageLabel}: missing <head> or <body>`);
    return errors;
  }
  const head = headMatch[1];
  const body = bodyMatch[1];

  const bootScriptRe = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  const headBootScripts = [];
  for (const m of head.matchAll(bootScriptRe)) {
    if (m[1].includes(BOOT_THEME_REL)) headBootScripts.push(m);
  }
  if (headBootScripts.length !== 1) {
    errors.push(`${stageLabel}: <head> must include exactly 1 standalone ${BOOT_THEME_REL} <script> (found ${headBootScripts.length})`);
  } else {
    const [fullTag, attrs, scriptBody] = headBootScripts[0];
    if (scriptBody.trim()) {
      errors.push(`${stageLabel}: ${BOOT_THEME_REL} <script> must have empty tag body`);
    }
    if (/\b(?:defer|async)\b/i.test(attrs)) {
      errors.push(`${stageLabel}: ${BOOT_THEME_REL} <script> in <head> must be synchronous (no defer/async)`);
    }
    const expectedSrc = stageLabel === "dist/index.html"
      ? /\bsrc=["']\.\/js\/boot-theme\.js\?v=[0-9a-f]{8}["']/
      : /\bsrc=["']\.\/js\/boot-theme\.js["']/;
    if (!expectedSrc.test(attrs)) {
      errors.push(`${stageLabel}: unexpected ${BOOT_THEME_REL} script src attribute: ${fullTag}`);
    }
    const firstCssIdx = head.search(/<link\b[^>]*rel=["']stylesheet["']/i);
    if (firstCssIdx !== -1 && headBootScripts[0].index > firstCssIdx) {
      errors.push(`${stageLabel}: ${BOOT_THEME_REL} must appear before stylesheets in <head>`);
    }
  }
  if (body.includes(BOOT_THEME_REL)) {
    errors.push(`${stageLabel}: ${BOOT_THEME_REL} must not be duplicated in <body>`);
  }
  return errors;
}

function main() {
  const { outDir } = parseArgs(process.argv.slice(2));
  const files = walkFiles(WEB_ROOT);
  const allErrors = [];

  for (const f of files) {
    allErrors.push(...validateFile(f.rel, f.full));
  }
  const sourceHtml = fs.readFileSync(path.join(WEB_ROOT, "index.html"), "utf8");
  allErrors.push(...validateBootTheme(WEB_ROOT, sourceHtml, "index.html"));

  if (allErrors.length > 0) {
    console.error("[build-web] FAIL:");
    for (const e of allErrors) console.error(`  - ${e}`);
    process.exit(1);
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const manifestEntries = [];
  let totalBytes = 0;

  const hashByRel = new Map();
  function stage(rel, buf) {
    const dest = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, buf);
    const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
    totalBytes += buf.length;
    manifestEntries.push({ path: rel, bytes: buf.length, sha256 });
    hashByRel.set(rel, sha256.slice(0, 8));
  }

  for (const { rel, full } of files) {
    if (rel !== "index.html") stage(rel, fs.readFileSync(full));
  }
  const rewritten = sourceHtml.replace(/<(link|script)\b[^>]*>/gi, (tag, name) => {
    const attr = name.toLowerCase() === "link" ? "href" : "src";
    return tag.replace(/(\s(href|src)\s*=\s*)(["'])\.\/([^"'?#]*)(?:\?v=[^"'#]*)?(#[^"']*)?\3/gi,
      (match, prefix, key, quote, rel, fragment = "") => {
        if (key.toLowerCase() !== attr) return match;
        const version = hashByRel.get(rel);
        if (!version) {
          console.error("[build-web] index.html: missing local asset ./" + rel);
          process.exit(1);
        }
        return prefix + quote + "./" + rel + "?v=" + version + fragment + quote;
      });
  });
  const outErrors = validateBootTheme(WEB_ROOT, rewritten, "dist/index.html");
  if (outErrors.length > 0) {
    console.error("[build-web] FAIL:");
    for (const e of outErrors) console.error(`  - ${e}`);
    process.exit(1);
  }
  stage("index.html", Buffer.from(rewritten));
  manifestEntries.sort((a, b) => a.path.localeCompare(b.path));

  const manifest = {
    schema_version: 1,
    license: "Apache-2.0",
    file_count: manifestEntries.length,
    total_bytes: totalBytes,
    files: manifestEntries,
  };
  fs.writeFileSync(path.join(outDir, "web-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(
    `[build-web] PASS: staged ${manifestEntries.length} files (${totalBytes} bytes, ${(totalBytes / 1024).toFixed(1)} KiB) -> ${outDir}`
  );
}

main();
