#!/usr/bin/env node
// Render 320×480 MU5250 on-device screen prototype states (sRGB + ST77926 16-bit RGB565 with 4×4 Bayer background dithering).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { PNG } = require('pngjs');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'design/build/prototype');
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

function stats(file) {
  const p = PNG.sync.read(fs.readFileSync(file));
  const colors = new Set();
  let bright = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
    colors.add((r << 16) | (g << 8) | b);
    if (r + g + b > 600) bright++;
  }
  return { width: p.width, height: p.height, unique_rgb: colors.size, bright_pixels: bright };
}

function rgb565(file, base, bgFile) {
  const p = PNG.sync.read(fs.readFileSync(file));
  const bg = PNG.sync.read(fs.readFileSync(bgFile));
  const raw = Buffer.alloc(p.width * p.height * 2);
  const q = new PNG({ width: p.width, height: p.height });
  const colors = new Set();
  let err = 0;
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const i = (y * p.width + x) * 4;
      const smooth =
        Math.abs(p.data[i] - bg.data[i]) +
        Math.abs(p.data[i + 1] - bg.data[i + 1]) +
        Math.abs(p.data[i + 2] - bg.data[i + 2]) < 18;
      const d = smooth ? (bayer[y % 4][x % 4] + 0.5) / 16 - 0.5 : 0;
      const R = Math.max(0, Math.min(31, Math.round((p.data[i] * 31) / 255 + d)));
      const G = Math.max(0, Math.min(63, Math.round((p.data[i + 1] * 63) / 255 + d)));
      const B = Math.max(0, Math.min(31, Math.round((p.data[i + 2] * 31) / 255 + d)));
      const v = (R << 11) | (G << 5) | B;
      raw.writeUInt16LE(v, (y * p.width + x) * 2);
      colors.add(v);
      const rr = Math.round((R * 255) / 31);
      const gg = Math.round((G * 255) / 63);
      const bb = Math.round((B * 255) / 31);
      q.data[i] = rr;
      q.data[i + 1] = gg;
      q.data[i + 2] = bb;
      q.data[i + 3] = 255;
      err += Math.abs(rr - p.data[i]) + Math.abs(gg - p.data[i + 1]) + Math.abs(bb - p.data[i + 2]);
    }
  }
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(base + '.rgb565', raw);
  fs.writeFileSync(base + '-rgb565-preview.png', PNG.sync.write(q));
  return { unique_rgb565: colors.size, mean_abs_error: +(err / (p.width * p.height * 3)).toFixed(3) };
}

const STATES = [
  ['lock', 'page=lock'],
  ['lock-full-preview', 'page=lock&notifPrivacy=always'],
  ['pin-pad', 'page=pin-pad'],
  ['home', 'page=home'],
  ['cellular', 'page=cellular'],
  ['wifi', 'page=wifi'],
  ['power', 'page=power'],
  ['comms', 'page=comms'],
  ['system', 'page=system'],
  ['plugins-mihomo', 'page=plugins&pluginTab=mihomo'],
  ['plugins-adblock', 'page=plugins&pluginTab=adblock'],
  ['arcade-snake', 'page=arcade&game=snake'],
  ['arcade-2048', 'page=arcade&game=2048'],
  ['shade', 'page=shade'],
  ['usb-sheet', 'page=usb-sheet'],
  ['call-preempt', 'page=call-preempt'],
  ['qr-modal', 'page=qr-modal'],
  ['confirm', 'page=confirm'],
  ['home-light', 'page=home&theme=light'],
  ['lock-en', 'page=lock&locale=en'],
  ['shade-en', 'page=shade&locale=en'],
  ['pin-pad-en', 'page=pin-pad&locale=en'],
  ['home-en', 'page=home&locale=en'],
  ['plugins-mihomo-en', 'page=plugins&pluginTab=mihomo&locale=en'],
  ['arcade-snake-en', 'page=arcade&game=snake&locale=en'],
];

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    executablePath: fs.existsSync(chromePath) ? chromePath : undefined,
    headless: true,
  });
  const report = [];
  for (const [name, query] of STATES) {
    const page = await browser.newPage({ viewport: { width: 320, height: 480 }, deviceScaleFactor: 1 });
    await page.goto(`file://${root}/design/prototype/screen/index.html?capture=1&${query}`);
    await page.waitForTimeout(80);
    const bounds = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
    }));
    assert.equal(bounds.scrollW, 320, `${name} scrollWidth ${bounds.scrollW} !== 320`);
    assert.equal(bounds.scrollH, 480, `${name} scrollHeight ${bounds.scrollH} !== 480`);

    const base = path.join(out, `screen-${name}-320x480`);
    const srgbFile = base + '-srgb.png';
    const bgFile = base + '-mask-bg.png';
    await page.screenshot({ path: srgbFile });
    await page.addStyleTag({
      content: 'body *{color:transparent!important}svg,canvas,.fg-sharp,.pager i{visibility:hidden!important}',
    });
    await page.screenshot({ path: bgFile });
    const q = rgb565(srgbFile, base, bgFile);
    fs.unlinkSync(bgFile);

    const rawBytes = fs.statSync(base + '.rgb565').size;
    assert.equal(rawBytes, 320 * 480 * 2, `${name} .rgb565 frame must be 307200 bytes`);
    report.push({
      state: name,
      srgb: path.relative(root, srgbFile),
      rgb565_preview: path.relative(root, base + '-rgb565-preview.png'),
      rgb565_raw: path.relative(root, base + '.rgb565'),
      bytes: rawBytes,
      sha256_rgb565: sha(base + '.rgb565'),
      ...stats(base + '-rgb565-preview.png'),
      ...q,
    });
    await page.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`Rendered and verified ${report.length} ST77926 320x480 RGB565 frames (all 307,200 B exact).`);
})();
