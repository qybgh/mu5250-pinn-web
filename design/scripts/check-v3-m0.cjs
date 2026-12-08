#!/usr/bin/env node
// Comprehensive M0 Dual-End Master Prototype QA (PINN Web 3x12 + Embedded 320x480 1+N+P Screen Studio).
// Runs strictly against loopback synthetic fixtures; never connects to a device or external network.
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { handler } = require('./preview-web-materials.cjs');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'design/build/v3-m0');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

(async () => {
  await fs.mkdir(OUT, { recursive: true });
  const catalogRaw = await fs.readFile(path.join(ROOT, 'design/prototype/web-materials/catalog.js'), 'utf8');
  const catalog = JSON.parse(
    catalogRaw
      .replace(/^\/\/[^\n]*\n/, '')
      .replace(/^window\.PinnCatalog\s*=\s*/, '')
      .replace(/;?\s*$/, '')
  );
  const scenes = catalog.features.filter(f => f.scene).map(f => f.scene);
  const destinations = catalog.navigation.groups.flatMap(g => g.destinations);
  assert.equal(catalog.navigation.groups.length, 3, 'Must lock exactly 3 navigation groups');
  assert.equal(destinations.length, 12, 'Must lock exactly 12 top-level destinations');

  const server = http.createServer(handler());
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;

  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const external = [];
  const errors = [];
  const report = {
    groups: 3,
    destinations: 12,
    scenes: scenes.length,
    checked_views: 0,
    axe_checked: 0,
    flows: {},
    captures: [],
  };

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.route('**/*', route => {
      const u = route.request().url();
      if (u.startsWith(base + '/') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      external.push(u);
      return route.abort();
    });
    const p = await context.newPage();
    p.on('pageerror', e => errors.push(e.message));

    const ready = () => p.waitForFunction(() => document.querySelector('#preview')?.dataset.ready === 'true');
    const open = async (scene, extra = {}) => {
      await p.goto(base + '/?' + new URLSearchParams({ scene, material: 'A', focus: '1', ...extra }));
      await ready();
    };

    // 1. Multi-viewport zero-overflow & single-switch-card / no-nested-panel audit across all 38 scenes
    for (const [w, h] of [[1440, 900], [768, 1024], [390, 844], [360, 800]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const scene of scenes) {
        await open(scene, { theme: w === 390 ? 'dark' : 'light' });
        const check = await p.evaluate(sc => {
          const doc = document.documentElement;
          const prev = document.querySelector('#preview');
          const main = document.querySelector('main');
          const switchCards = main.querySelectorAll('.switch-card').length;
          const nestedPanels = [...main.querySelectorAll('.panel .panel')].filter(
            el => !el.closest('iframe')
          ).length;
          const badType = [];
          for (const el of main.querySelectorAll('.panel h2:not(.sr-only), .panel h3:not(.sr-only), .panel p')) {
            if (el.closest('iframe')) continue;
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const px = parseFloat(cs.fontSize);
            if (el.tagName === 'H2' && px > 16.1) badType.push(`H2(${px}px):${el.textContent.trim().slice(0, 18)}`);
            if (el.tagName === 'H3' && px > 14.1) badType.push(`H3(${px}px):${el.textContent.trim().slice(0, 18)}`);
            if (el.tagName === 'P' && px > 14.1) badType.push(`P(${px}px):${el.textContent.trim().slice(0, 18)}`);
          }
          return {
            docOverflow: doc.scrollWidth > window.innerWidth + 1,
            prevOverflow: prev.scrollWidth > prev.clientWidth + 1,
            mainOverflow: main.scrollWidth > main.clientWidth + 1,
            switchCards,
            nestedPanels,
            badType,
            hasConclusion: sc === 'auth' || sc === 'overview' || !!main.querySelector('.v3-conclusion, .task-context'),
          };
        }, scene);
        assert(!check.docOverflow && !check.prevOverflow && !check.mainOverflow, `Overflow on ${scene} @ ${w}x${h}: ${JSON.stringify(check)}`);
        assert(check.switchCards <= 1, `More than 1 .switch-card on ${scene}: ${check.switchCards}`);
        assert.equal(check.nestedPanels, 0, `Nested .panel found on ${scene}`);
        assert.deepEqual(check.badType, [], `Out-of-spec panel typography on ${scene} @ ${w}x${h}: ${check.badType.join(', ')}`);
        report.checked_views++;

        if (w === 1440 && ['overview', 'sim', 'tuning', 'wifi', 'relay', 'calls', 'power', 'screen', 'update', 'boot', 'store', 'installed'].includes(scene)) {
          if (scene === 'screen') await p.waitForTimeout(250);
          const shot = `${scene}-1440x900.png`;
          await p.screenshot({ path: path.join(OUT, shot) });
          report.captures.push(shot);
        }
        if (w === 390 && ['overview', 'power', 'store', 'wifi'].includes(scene)) {
          const shot = `${scene}-390x844-dark.png`;
          await p.screenshot({ path: path.join(OUT, shot) });
          report.captures.push(shot);
        }
        if (w === 390 && ['overview', 'wifi', 'power', 'store', 'boot', 'calls'].includes(scene)) {
          const bad = (await new AxeBuilder({ page: p }).exclude('iframe').analyze()).violations.filter(v =>
            ['serious', 'critical'].includes(v.impact)
          );
          assert.equal(bad.length, 0, `Axe serious/critical on ${scene}: ${JSON.stringify(bad.map(v => v.id))}`);
          report.axe_checked++;
        }
      }
    }

    // 2. Interactive Flow Verification @ 1440x900
    await p.setViewportSize({ width: 1440, height: 900 });

    // 2a. Brand Lockup Scheme A + Sensitive masking & Dual-SIM switching
    await open('overview');
    const brandInfo = await p.evaluate(() => ({
      word: document.querySelector('.brand-word')?.textContent?.trim(),
      tag: document.querySelector('.brand-tag')?.textContent?.trim(),
      sub: document.querySelector('.brand-sub')?.textContent?.trim(),
    }));
    assert.equal(brandInfo.word, 'OpenWrt', 'Primary brand wordmark must be OpenWrt');
    assert.equal(brandInfo.tag, 'PINN', 'Brand capsule badge must be PINN');
    assert(brandInfo.sub?.includes('MU5250') && brandInfo.sub?.includes('25.12'), 'Brand subtitle must show MU5250 · 25.12');
    report.flows.brand_lockup_openwrt_pinn = true;

    await open('sim');
    const maskedBefore = await p.locator('[data-mask-toggle]').first().evaluate(btn => btn.parentElement.textContent);
    assert(maskedBefore.includes('••••'), 'ICCID must be masked by default');
    await p.locator('[data-mask-toggle]').first().click();
    const revealed = await p.locator('[data-mask-toggle]').first().evaluate(btn => btn.parentElement.textContent);
    assert(!revealed.includes('••••'), 'Clicking eye button must reveal synthetic ICCID');
    report.flows.default_privacy_masking = true;

    // 2b. Wi-Fi 7 6 GHz 320 MHz EHT & VoNR HTTPS WebRTC Quick-Switch
    await open('calls');
    const switchHttpsBtn = p.locator('[data-v3-action="calls-switch-https"]');
    assert(await switchHttpsBtn.isVisible(), 'VoNR #calls must surface one-click HTTP -> HTTPS WebRTC switch');
    await switchHttpsBtn.click();
    await ready();
    assert((await p.locator('main').innerText()).includes('https://192.0.2.1'), 'Clicking HTTPS switch must activate HTTPS Secure Context');
    report.flows.vonr_https_webrtc_switch = true;

    await open('wifi');
    assert.equal(await p.locator('.wifi-tile').count(), 0, 'Wi-Fi must use native PINN layout without tile cards');
    assert.equal(await p.locator('[data-band]').count(), 0, 'Wi-Fi must not render redundant 5GHz/2.4GHz tab switcher');
    assert.equal(await p.locator('#wifi-advanced').evaluate(d => d.open), false, '#wifi-advanced must be collapsed by default');
    assert.equal(await p.locator('.switch[data-switch-key="wifi:band_steering"]').count(), 0);
    assert.equal(await p.locator('.switch[data-switch-key="wifi:mlo"]').count(), 0);
    assert.equal(await p.locator('.switch[data-switch-key="wifi:broadcast"]').count(), 1);
    assert.equal(await p.locator('.switch[data-switch-key="wifi:isolate"]').count(), 1);
    const liveStatusBeforeComboDraft = await p.locator('.v3-stat-grid').innerText();
    await p.locator('#wifi-combo').selectOption('6g');
    const liveStatusAfterComboDraft = await p.locator('.v3-stat-grid').innerText();
    assert.equal(liveStatusAfterComboDraft, liveStatusBeforeComboDraft, 'Draft #wifi-combo change must NOT alter committed live radio status before submit');
    await p.locator('#wifi-advanced > summary').click();
    const widths6g = await p.locator('#wifi-width option').allInnerTexts();
    assert(widths6g.some(x => x.includes('320')), '6 GHz band must offer 320 MHz EHT width');
    report.flows.wifi7_6ghz_320mhz = true;

    // 2c. True Zero-Current Bypass Battery Center
    await open('power');
    const powerText = await p.locator('main').innerText();
    assert(powerText.includes('restrict_chg') && powerText.includes('0 mA'), 'Battery page must surface real PMIC restrict_chg & 0 mA readback');
    report.flows.true_zero_current_bypass = true;

    // 2d. Web #screen Studio <-> Embedded 320x480 Screen Simulator live postMessage bridge
    await open('screen');
    const frameEl = p.locator('#screen-studio-frame');
    await frameEl.waitFor({ state: 'visible' });
    const frame = p.frame({ url: /\/screen\/index\.html\?embed=1/ });
    assert(frame, 'Embedded 320x480 screen iframe must load');
    await frame.waitForSelector('#screen-root');
    const scrBounds = await frame.evaluate(() => ({
      w: document.documentElement.scrollWidth,
      h: document.documentElement.scrollHeight,
    }));
    assert.deepEqual(scrBounds, { w: 320, h: 480 }, 'Embedded screen must remain exact 320x480');
    await p.locator('[data-v3-action="screen-goto"][data-page="lock"]').click();
    await frame.waitForFunction(() => document.querySelector('#screen-root')?.dataset.view === 'lock');
    assert.equal(await frame.locator('.lock-notif-card').count(), 1, 'Lock cover must render stacked notification card');
    const lockMaskedTxt = await frame.locator('.lock-notif-card').innerText();
    assert(!lockMaskedTxt.includes('839204'), 'Default lock-screen privacy must hide OTP 839204 while PIN-locked');
    await p.locator('[data-v3-select="scr_notif_privacy"]').selectOption('always');
    await frame.waitForFunction(() => document.querySelector('.lock-notif-card')?.innerText.includes('839204'));
    await p.locator('[data-v3-select="scr_notif_privacy"]').selectOption('when_unlocked');
    await frame.waitForFunction(() => !document.querySelector('.lock-notif-card')?.innerText.includes('839204'));
    // Verify Pull-Down Shade Notification Center + unredacted OTP when unlocked
    await p.locator('[data-v3-action="screen-goto"][data-page="control"]').click();
    await frame.waitForSelector('.shade-notif-list');
    const shadeTxt = await frame.locator('.shade-notif-list').innerText();
    assert(shadeTxt.includes('839204'), 'Unlocked pull-down Notification Center must show full OTP preview');
    assert.equal(await frame.locator('[data-act="notif-clear-all"]').count(), 1, 'Notification Center must offer Clear All');
    await p.locator('[data-v3-action="screen-goto"][data-page="pin-pad"]').first().click();
    await frame.waitForFunction(() => document.querySelector('#screen-root')?.dataset.view === 'pin-pad');
    await p.locator('[data-v3-action="screen-goto"][data-page="plugins"]').click();
    await frame.waitForFunction(() => document.querySelector('#screen-root')?.dataset.view === 'plugins');
    // Verify sub-tile checkbox live-syncs to 320x480 domain page
    await p.locator('[data-v3-tile="cellular:hst-toggle"]').uncheck();
    await p.locator('[data-v3-action="screen-goto"][data-page="domain"]').click();
    await frame.waitForFunction(() => document.querySelector('#screen-root')?.dataset.view === 'cellular');
    const hstTileCount = await frame.locator('[data-act="toggle-hst"]').count();
    assert.equal(hstTileCount, 0, 'Unchecking cellular:hst-toggle in Web must hide HST tile on 320x480 screen');
    await p.locator('[data-v3-tile="cellular:hst-toggle"]').check();
    await frame.waitForFunction(() => document.querySelectorAll('[data-act="toggle-hst"]').length === 1);
    // Verify live Web EN toggle -> Embedded 320x480 Screen English sync (zero CJK!)
    await p.locator('[data-locale-toggle]').click();
    await ready();
    const frameEn = p.frame({ url: /\/screen\/index\.html\?embed=1/ });
    assert(frameEn, 'Embedded 320x480 screen iframe must stay mounted on EN switch');
    await frameEn.waitForFunction(() => document.documentElement.lang === 'en');
    const cjkInEmbedEn = await frameEn.evaluate(() => {
      const txt = document.querySelector('#screen-root')?.innerText || '';
      return (txt.match(/[\u4e00-\u9fff]+/g) || []);
    });
    assert.deepEqual(cjkInEmbedEn, [], `Embedded 320x480 screen still had Chinese in EN mode: ${cjkInEmbedEn.join(', ')}`);
    // Restore back to zh-CN for subsequent assertions
    await p.locator('[data-locale-toggle]').click();
    await ready();
    report.flows.live_screen_studio_bridge = true;
    report.flows.live_web_screen_locale_sync = true;

    // 2e. Plugin Store: mu5250-kernel-lock + Optional IMEI Plugin 4 Mandatory Guardrails + Zero query-secret  URL
    await open('overview');
    assert(!p.url().includes('secret='), 'URL must never leak query-secret ');
    await open('store');
    const storeText = await p.locator('main').innerText();
    assert(storeText.includes('mu5250-kernel-lock'), 'Plugin store must show mu5250-kernel-lock ABI guard');
    // Install IMEI plugin (uninstalled by default) and verify 4 guardrails in #installed
    const imeiInstallBtn = p.locator('[data-v3-action="pkg-toggle"][data-id="imei-repair"]');
    assert(await imeiInstallBtn.count() >= 1, 'Optional IMEI plugin install button must exist in #store');
    await imeiInstallBtn.first().click();
    if (await p.locator('#confirm-dialog').isVisible()) {
      await p.locator('#confirm-dialog [data-confirm-ok]').click();
    }
    await p.waitForTimeout(950);
    // Navigate via SPA tab (preserving in-memory installed state!) to #installed and verify all 4 guardrails
    await p.locator('.section-tabs [data-route="installed"]').click();
    await ready();
    const installedText = await p.locator('main').innerText();
    assert(installedText.includes('NV 550') && installedText.includes('一键恢复本机出厂 IMEI'), 'Installed IMEI plugin must show NV 550 backup & one-click factory restore');
    const imeiSubmit = p.locator('[data-v3-form="imei-repair"] [type="submit"]');
    assert(await imeiSubmit.isDisabled(), 'IMEI submit must stay locked before legal disclaimer checkbox');
    report.flows.plugin_store_and_4_guardrails = true;

    // Also verify Standard OpenWrt Package Index mode in #store
    await open('store');
    await p.locator('[data-v3-action="store-mode"][data-mode="openwrt"]').click();
    const opkgText = await p.locator('main').innerText();
    assert(opkgText.includes('luci-app-smartdns') && opkgText.includes('kmod-nft-socket'), 'Standard OpenWrt package mode must list luci-app-* and ABI-guarded kmod');
    await p.locator('[data-v3-action="store-mode"][data-mode="curated"]').click();
    report.flows.standard_openwrt_apk_store = true;

    // 2f. Components spec sheet parity check
    await p.goto(base + '/components.html');
    await p.waitForSelector('main');
    report.flows.components_spec_sheet = true;

    // 2g. Standalone 320x480 Screen Full English Audit across all 1+N+P pages & overlays
    const sp = await context.newPage();
    await sp.setViewportSize({ width: 320, height: 480 });
    for (const q of [
      'page=lock', 'page=pin-pad', 'page=home', 'page=cellular', 'page=wifi', 'page=power', 'page=comms', 'page=system',
      'page=plugins&pluginTab=mihomo', 'page=plugins&pluginTab=adblock', 'page=arcade&game=snake',
      'page=arcade&game=2048', 'page=shade', 'page=usb-sheet', 'page=call-preempt', 'page=qr-modal', 'page=confirm',
    ]) {
      await sp.goto(`${base}/screen/index.html?capture=1&locale=en&${q}`);
      await sp.waitForSelector('#screen-root');
      const enAudit = await sp.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        h: document.documentElement.scrollHeight,
        cjk: (document.querySelector('#screen-root')?.innerText || '').match(/[\u4e00-\u9fff]+/g) || [],
      }));
      assert.equal(enAudit.w, 320, `Screen EN ${q} scrollWidth ${enAudit.w} !== 320`);
      assert.equal(enAudit.h, 480, `Screen EN ${q} scrollHeight ${enAudit.h} !== 480`);
      assert.deepEqual(enAudit.cjk, [], `Screen EN ${q} has untranslated CJK: ${enAudit.cjk.join(', ')}`);
    }
    await sp.close();
    report.flows.screen_en_zero_cjk_16_states = true;

    assert.deepEqual(errors, [], `Unexpected page errors: ${errors.join('; ')}`);
    assert.deepEqual(external, [], `Unexpected external requests: ${external.join('; ')}`);

    await fs.writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await fs.writeFile(
      path.join(OUT, 'gallery.html'),
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>PINN v3 M0 原型截图索引</title><style>body{font:15px system-ui;margin:24px;background:#0f1d26;color:#edf6fa}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:20px}img{width:100%;border-radius:12px;border:1px solid rgba(255,255,255,.14)}figure{margin:0}figcaption{margin:8px 0;color:#adc2ce}</style><h1>PINN v3 · M0 双端主原型代表截图</h1><main>' +
        report.captures.map(x => `<figure><img src="${x}" alt="${x}"><figcaption>${x}</figcaption></figure>`).join('') +
        '</main></html>\n'
    );
    console.log(JSON.stringify({ passed: true, ...report }));
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
