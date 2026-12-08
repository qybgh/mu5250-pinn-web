/* PINN MU5250 320×480 On-Device Screen Simulator (1 + N + P)
 * Apache-2.0 · Zero external dependencies · 100% synthetic demo telemetry
 */
(function () {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const rootHtml = document.documentElement;
  const isCapture = rootHtml.dataset.mode === 'capture';

  function normalizeLocale(raw) {
    if (!raw) return null;
    const v = String(raw).trim().toLowerCase();
    if (v === 'en' || v.startsWith('en-')) return 'en';
    if (v === 'zh-cn' || v === 'zh' || v.startsWith('zh-')) return 'zh-CN';
    return null;
  }

  function parseBoolParam(raw) {
    if (raw === null || raw === undefined) return null;
    const v = String(raw).trim().toLowerCase();
    if (v === '1' || v === 'true' || v === 'on' || v === 'yes') return true;
    if (v === '0' || v === 'false' || v === 'off' || v === 'no') return false;
    return null;
  }

  const VALID_ACCENTS = ['graphite', 'aurora', 'amber', 'slate'];

  const ACCENT_CANVAS_COLORS = {
    graphite: {
      dark: '#5ce1e6',
      darkSoft: 'rgba(92,225,230,0.18)',
      darkOn: '#06252c',
      light: '#006877',
      lightSoft: 'rgba(0,104,119,0.13)',
      lightOn: '#ffffff'
    },
    aurora: {
      dark: '#6eb6ff',
      darkSoft: 'rgba(110,182,255,0.20)',
      darkOn: '#07223d',
      light: '#0b5cad',
      lightSoft: 'rgba(11,92,173,0.13)',
      lightOn: '#ffffff'
    },
    amber: {
      dark: '#f3b659',
      darkSoft: 'rgba(243,182,89,0.20)',
      darkOn: '#2c1902',
      light: '#945400',
      lightSoft: 'rgba(148,84,0,0.13)',
      lightOn: '#ffffff'
    },
    slate: {
      dark: '#b8d0dc',
      darkSoft: 'rgba(184,208,220,0.20)',
      darkOn: '#10232e',
      light: '#3c5462',
      lightSoft: 'rgba(60,84,98,0.14)',
      lightOn: '#ffffff'
    }
  };

  const DEFAULT_DOMAIN_PAGES = [
    { id: 'cellular', enabled: true, tiles: ['sim-switch', 'hst-toggle', 'band-preset'] },
    { id: 'wifi', enabled: true, tiles: ['tri-band', 'wisp-tile', 'wifi-qr'] },
    { id: 'power', enabled: true, tiles: ['chg-mode', 'otg-tile', 'bat-24h'] },
    { id: 'comms', enabled: true, tiles: ['sms-otp', 'vm-badge'] },
    { id: 'system', enabled: true, tiles: ['direct-speed', 'ota-revert'] }
  ];

  const LOCK_RING_METRICS = {
    speed: { zh: '下行速率', en: 'Throughput', val: '428M', pct: 72, tone: 'accent' },
    signal: { zh: '5G 信号', en: '5G Signal', val: '-82', pct: 80, tone: 'ok' },
    quota: { zh: '月流量', en: 'Data Quota', val: '23%', pct: 23, tone: 'accent' },
    battery: { zh: '旁路电量', en: 'Battery', val: '80%', pct: 80, tone: 'ok' },
    temp: { zh: '机身温控', en: 'Temp', val: '35°C', pct: 46, tone: 'warn' },
    cpu: { zh: 'CPU 负载', en: 'CPU Load', val: '14%', pct: 14, tone: 'accent' },
    mem: { zh: '内存占用', en: 'Memory', val: '42%', pct: 42, tone: 'accent' }
  };

  const MIHOMO_NODES = {
    HK: [
      { id: 'hk1', name: 'HK-IEPL-01', ms: 24, hist: false },
      { id: 'hk2', name: 'HK-BGP-04', ms: 31, hist: false },
      { id: 'hk3', name: 'HK-CMI-02', ms: 46, hist: true }
    ],
    TW: [
      { id: 'tw1', name: 'TW-Hinet-01', ms: 38, hist: false },
      { id: 'tw2', name: 'TW-Seednet', ms: 44, hist: false },
      { id: 'tw3', name: 'TW-Taipei-3', ms: 59, hist: true }
    ],
    JP: [
      { id: 'jp1', name: 'JP-Tokyo-01', ms: 52, hist: true },
      { id: 'jp2', name: 'JP-Osaka-IIJ', ms: 49, hist: false },
      { id: 'jp3', name: 'JP-BBIX-03', ms: 56, hist: false }
    ],
    SG: [
      { id: 'sg1', name: 'SG-Equinix-1', ms: 63, hist: false },
      { id: 'sg2', name: 'SG-CN2-02', ms: 68, hist: false },
      { id: 'sg3', name: 'SG-Lease-04', ms: 79, hist: true }
    ],
    US: [
      { id: 'us1', name: 'US-LAX-GIA', ms: 138, hist: false },
      { id: 'us2', name: 'US-SJC-9929', ms: 145, hist: false },
      { id: 'us3', name: 'US-SEA-BGP', ms: 162, hist: true }
    ]
  };

  const PLUGIN_ORDER = ['mihomo', 'adblock', 'arcade', 'tailscale', 'lpac', 'antitheft', 'imei-repair'];

  const ARCADE_GAMES = [
    { id: 'snake',    zh: '贪吃蛇',     en: 'Snake' },
    { id: 'tetris',   zh: '俄罗斯方块', en: 'Tetris' },
    { id: '2048',     zh: '2048',       en: '2048' },
    { id: 'shooter',  zh: '飞机大战',   en: 'Shooter' },
    { id: 'gomoku',   zh: '五子棋',     en: 'Gomoku' },
    { id: 'breakout', zh: '打砖块',     en: 'Breakout' },
    { id: 'klotski',  zh: '华容道',     en: 'Klotski' },
    { id: 'sokoban',  zh: '推箱子',     en: 'Sokoban' },
    { id: 'puzzle15', zh: '15拼图',     en: '15-Puzzle' }
  ];

  function sanitizeLostNote(raw) {
    if (raw === null || raw === undefined) return '';
    let cleaned = String(raw).replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/ +/g, ' ').trim();
    if (!cleaned) return '';
    const enc = new TextEncoder();
    if (enc.encode(cleaned).length <= 96) return cleaned;
    let out = '';
    let used = 0;
    for (const ch of cleaned) {
      const blen = enc.encode(ch).length;
      if (used + blen > 96) break;
      out += ch;
      used += blen;
    }
    return out.trim();
  }

  function escapeHtml(raw) {
    return String(raw === null || raw === undefined ? '' : raw)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const config = {
    locale: 'zh-CN',
    syncAppearance: true,
    units: 'decimal', // 'decimal' | 'binary'
    usbPlugDrawer: true,
    theme: rootHtml.dataset.screenTheme || 'dark',
    accent: rootHtml.dataset.accent || 'graphite',
    wallpaper: rootHtml.dataset.wallpaper || 'aurora',
    frosted: true,
    pinEnabled: true,
    pinCode: '1234',
    pinAutoLock: 'sleep',
    lockNotifs: true,
    notifPrivacy: 'when_unlocked', // 'when_unlocked' | 'always' | 'shade_only'
    lockRings: ['speed', 'signal', 'battery'],
    lostCardQr: true,
    lostNote: params.get('embed') === '1' ? '' : '拾获请联系机主 WeChat: u60pro-owner',
    pages: DEFAULT_DOMAIN_PAGES.map((p) => ({ ...p, tiles: [...p.tiles] })),
    pluginHubEnabled: true,
    pluginShortcuts: params.get('embed') === '1' ? [] : ['mihomo', 'adblock', 'arcade'],
    installedPlugins: params.get('embed') === '1' ? [] : ['mihomo', 'adblock', 'arcade'],
    openclashOnly: false,
    hstActive: true,
    portalPending: false,
    simSlot: 1,
    chargeMode: 'limit80',
    bypassVerified: true
  };

  const state = {
    locale: 'zh-CN',
    view: 'home', // 'lock' | 'pin-pad' | 'home' | 'cellular' | 'wifi' | 'power' | 'comms' | 'system' | 'plugins' | 'arcade'
    sleeping: false,
    poweredOff: false,
    pinUnlocked: true,
    pinBuffer: '',
    pinFailures: 0,
    pinCooldownSec: 0,
    pinShake: false,
    lastPinResetSeq: 0,
    overlay: null, // null | 'shade' | 'usb-sheet' | 'call-preempt' | 'qr-modal' | 'confirm' | 'approve' | 'arcade-pause'
    brightness: 196,
    airplaneMode: false,
    cellularData: true,
    wifiMaster: true,
    nfcEnabled: true,
    bandsOn: { b24: true, b5: true, b6: true },
    wispState: 'portal', // 'portal' | 'connected' | 'standby'
    bandPreset: 'auto', // 'auto' | 'n78' | 'n78-n41' | 'hst-low'
    simRollbackSec: 0,
    simRollbackPrev: 1,
    otgOn: false,
    otpRead: false,
    voicemailCount: 1,
    missedCallCount: 1,
    missedCallSeq: 1,
    notifIdx: 0,
    dismissedNotifs: [],
    pendingNotifTarget: null,
    lastDemoNotifSeq: 0,
    speedTesting: false,
    speedProgress: 100,
    speedDown: 436.2,
    speedUp: 68.4,
    speedPing: 19,
    pluginTab: params.get('pluginTab') || 'mihomo', // 'mihomo' | 'adblock' | 'arcade' | 'tailscale' | 'lpac' | 'antitheft'
    mihomoOn: true,
    mihomoMode: 'rule', // 'rule' | 'global' | 'direct'
    mihomoGroup: 'proxy', // 'proxy' | 'ai' | 'media'
    mihomoGroupState: {
      proxy: { region: 'HK', node: 'hk1' },
      ai: { region: 'US', node: 'us1' },
      media: { region: 'SG', node: 'sg1' }
    },
    mihomoTesting: false,
    mihomoRegion: 'HK',
    mihomoNode: 'hk1',
    adblockState: 'run', // 'run' | '10m' | '1h' | 'morning'
    tailscaleOn: true,
    tailscaleSubnet: true,
    lpacProfile: 'esim1', // 'esim1' | 'esim2'
    locatorPushOn: true,
    usbRole: 'bypass', // 'fast' | 'bypass' | 'otg' | 'ncm'
    usbCountdown: 4.2,
    callConnected: false,
    callSec: 0,
    qrKind: 'wifi-main',
    qrCustomUrl: '',
    qrShowSecret: false,
    confirmAction: 'ota-rollback',
    confirmSlotTarget: 2,
    waveTick: 0,
    downMbps: 428.6,
    upMbps: 64.2,
    arcadeGame: ARCADE_GAMES.some((g) => g.id === params.get('game')) ? params.get('game') : 'snake',
    arcadePaused: false,
    miniScore: 120,
    arcadeScores: { snake: 280, '2048': 2048, tetris: 120 }
  };

  function getArcadeBest(gid) {
    return Number((state.arcadeScores && state.arcadeScores[gid]) || 0);
  }

  function updateArcadeBest(gid, score) {
    if (!gid) return;
    if (!state.arcadeScores) state.arcadeScores = {};
    const val = Number(score) || 0;
    if (val > getArcadeBest(gid)) state.arcadeScores[gid] = val;
  }

  const L = (zh, en) => (state.locale === 'en' ? en : zh);

  // DOM References
  const elViewport = document.getElementById('screen-root');
  const elTopbar = document.getElementById('scr-topbar');
  const elTopNormal = document.getElementById('topbar-normal');
  const elTopArcade = document.getElementById('topbar-arcade');
  const elStage = document.getElementById('scr-stage');
  const elPager = document.getElementById('scr-pager');
  const elOverlay = document.getElementById('scr-overlay');
  const elToast = document.getElementById('scr-toast');
  const elSleep = document.getElementById('scr-sleep');
  const elDimmer = document.getElementById('scr-dimmer');

  let toastTimer = null;
  let usbTimer = null;
  let rollbackTimer = null;
  let speedTimer = null;
  let callTimer = null;
  let liveWaveTimer = null;
  let pinCooldownTimer = null;
  let pinClearTimer = null;
  let autoLockTimer = null;
  let holdRaf = 0;
  let holdStart = 0;
  let holdTriggered = false;

  const syncChannel =
    !isCapture && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pinn-v3-sync') : null;

  /* ---------- Static DOM Localization & Locale Setter ---------- */
  function localizeStaticDom() {
    document.title = L(
      'MU5250 · PINN 320×480 机身小屏模拟器 (1+N+P)',
      'MU5250 · PINN 320×480 On-Device Screen Simulator (1+N+P)'
    );

    if (elViewport) {
      elViewport.setAttribute('aria-label', L('MU5250 320×480 机身触控屏', 'MU5250 320×480 On-Device Touchscreen'));
    }
    if (elTopbar) {
      elTopbar.setAttribute('aria-label', L('顶栏状态与下拉快捷中心', 'Top status bar and Quick Center'));
    }
    const dotEl = document.getElementById('tb-plugin-dot');
    if (dotEl) {
      dotEl.setAttribute('title', L('插件运行中', 'Plugins active'));
    }
    const holdLbl = document.getElementById('tb-hold-label');
    if (holdLbl && !holdRaf) {
      holdLbl.textContent = L('长按顶栏暂停退出', 'Hold top bar to pause');
    }
    if (elPager) {
      elPager.setAttribute('aria-label', L('屏幕翻页指示', 'Screen page indicator'));
    }

    const sleepTitle = document.getElementById('sleep-title');
    if (sleepTitle) {
      sleepTitle.textContent = state.poweredOff
        ? L('设备已安全关机 (PMIC Off)', 'Powered Off Safely (PMIC Off)')
        : L('已进入零轮询休眠 (s2idle)', 'Zero-polling sleep (s2idle)');
    }
    const sleepSub = document.getElementById('sleep-sub');
    if (sleepSub) {
      sleepSub.textContent = state.poweredOff
        ? L('双击屏幕或按电源键模拟重新开机', 'Double-tap or press Power to boot')
        : L('双击屏幕或短按电源键唤醒', 'Double-tap screen or press Power to wake');
    }

    const pwrBtn = document.getElementById('bezel-power-btn');
    if (pwrBtn) {
      pwrBtn.setAttribute('title', L('短按电源键 (唤醒/熄屏/退出游戏)', 'Short-press Power (Wake / Sleep / Exit Game)'));
      pwrBtn.setAttribute('aria-label', L('机身侧边电源键', 'Side hardware power button'));
    }

    const studioAside = document.getElementById('studio-chrome');
    if (studioAside) {
      studioAside.setAttribute('aria-label', L('硬件与事件仿真控制台', 'Hardware & Event Simulation Studio'));
    }
    const eyebrow = document.getElementById('studio-eyebrow');
    if (eyebrow) eyebrow.textContent = L('MU5250 · PINN M0 交互原型', 'MU5250 · PINN M0 Interactive Prototype');
    const stTitle = document.getElementById('studio-title');
    if (stTitle) {
      stTitle.textContent = L('320×480 机身小屏模拟器（1 + N + P）', '320×480 On-Device Screen Simulator (1 + N + P)');
    }
    const stDesc = document.getElementById('studio-desc');
    if (stDesc) {
      stDesc.innerHTML = L(
        '支持触控/鼠标左右滑动翻页、顶栏下拉控制中心、锁屏上滑解锁，以及 <code>Pocket Arcade</code> 60fps 实玩防误触锁屏（长按顶栏 0.6s 或按电源键呼出安全菜单）。',
        'Supports swipe paging, pull-down Quick Center, swipe-up unlock, and 60fps <code>Pocket Arcade</code> touch lock (hold top bar 0.6s or press Power for pause menu).'
      );
    }

    const lblJump = document.getElementById('studio-lbl-jump');
    if (lblJump) lblJump.textContent = L('快速页面跳转', 'Quick Page Jump');

    const jumpLabels = {
      lock: L('锁屏封面', 'Lock Cover'),
      'pin-pad': L('PIN 解锁', 'PIN Pad'),
      home: L('1 灵动首屏', '1 Smart Home'),
      cellular: L('N 蜂窝双卡', 'N Cellular & SIM'),
      wifi: L('N 无线 6GHz', 'N Wi-Fi 6GHz'),
      power: L('N 电池旁路', 'N Power Bypass'),
      comms: L('N 通话消息', 'N Calls & SMS'),
      system: L('N 直连测速', 'N Speedtest'),
      plugins: L('P 插件中心', 'P Plugin Hub'),
      arcade: L('P 游戏厅实玩', 'P Pocket Arcade'),
      shade: L('下拉中心', 'Quick Center')
    };
    document.querySelectorAll('#studio-jump-group .st-pill').forEach((pill) => {
      const k = pill.dataset.goto;
      if (k && jumpLabels[k]) pill.textContent = jumpLabels[k];
    });

    const lblTrig = document.getElementById('studio-lbl-trig');
    if (lblTrig) lblTrig.textContent = L('物理按键与硬件事件注入', 'Hardware Buttons & Event Triggers');

    const pwrLbl = document.getElementById('trig-power-label');
    if (pwrLbl) pwrLbl.textContent = L('短按电源键', 'Press Power');
    const usbLbl = document.getElementById('trig-usb-label');
    if (usbLbl) usbLbl.textContent = L('模拟插拔 USB-C', 'Plug USB-C');
    const callLbl = document.getElementById('trig-call-label');
    if (callLbl) callLbl.textContent = L('模拟 5G VoNR 来电', '5G VoNR Call');
    const notifLbl = document.getElementById('trig-notif-label');
    if (notifLbl) notifLbl.textContent = L('推送新短信/未接通知', 'Push SMS / Call Notif');
    const crashLbl = document.getElementById('trig-crash-label');
    if (crashLbl) crashLbl.textContent = L('模拟小程序异常崩溃', 'Simulate Applet Crash (SIGSEGV)');

    const foot1 = document.getElementById('studio-foot-1');
    if (foot1) {
      foot1.innerHTML = L('<code>?embed=1</code> 纯净内嵌 Web 工坊', '<code>?embed=1</code> Embedded Web Studio');
    }
    const foot2 = document.getElementById('studio-foot-2');
    if (foot2) {
      foot2.innerHTML = L(
        '<code>?capture=1&amp;page=home</code> RGB565 确定性采样',
        '<code>?capture=1&amp;page=home</code> Deterministic RGB565'
      );
    }
  }

  function setLocale(rawLocale) {
    const next = normalizeLocale(rawLocale) || 'zh-CN';
    config.locale = next;
    state.locale = next;
    rootHtml.lang = next === 'en' ? 'en' : 'zh-CN';
    rootHtml.dataset.locale = next;
    localizeStaticDom();
  }

  /* ---------- Helpers & Page Normalization ---------- */
  function normalizeDomainPageId(raw) {
    const k = String(raw || '').trim().toLowerCase();
    if (k === 'battery' || k === 'device' || k === 'power') return 'power';
    if (k === 'network' || k === 'wifi') return 'wifi';
    if (k === 'sms' || k === 'comms') return 'comms';
    if (k === 'cellular' || k === 'system') return k;
    return k;
  }

  function normalizeAlias(raw) {
    const key = String(raw || '').trim().toLowerCase();
    if (key === 'domain') {
      const firstEnabled = config.pages.find((p) => p && p.enabled !== false);
      return firstEnabled ? normalizeDomainPageId(firstEnabled.id) : 'cellular';
    }
    const map = {
      overview: 'home',
      network: 'wifi',
      device: 'power',
      battery: 'power',
      sms: 'comms',
      usb: 'usb-sheet',
      call: 'call-preempt',
      qr: 'qr-modal',
      control: 'shade',
      pin: 'pin-pad',
      pinpad: 'pin-pad'
    };
    return map[key] || key || 'home';
  }

  function normalizePluginId(raw) {
    const k = String(raw || '').trim().toLowerCase().replace(/^mu5250-/, '');
    if (k === 'openclash' || k === 'mihomo') return 'mihomo';
    if (k === 'adblock') return 'adblock';
    if (k === 'pocket-arcade' || k === 'arcade') return 'arcade';
    if (k === 'tailscale') return 'tailscale';
    if (k === 'lpac' || k === 'lpac-esim') return 'lpac';
    if (k === 'antitheft' || k === 'lost-card') return 'antitheft';
    if (k === 'imei-repair') return 'imei-repair';
    return null;
  }

  function getInstalledScreenPlugins() {
    if (Array.isArray(config.installedPlugins)) {
      return config.installedPlugins;
    }
    return params.get('embed') === '1' ? [] : ['mihomo', 'adblock', 'arcade'];
  }

  function formatRateParts(mbps) {
    if (config.units === 'binary') {
      return { val: (mbps / 8.388608).toFixed(1), unit: 'MiB/s', shortUnit: 'MiB/s' };
    }
    return { val: mbps.toFixed(1), unit: 'Mb/s', shortUnit: 'Mbps' };
  }

  function formatQuotaParts(usedGb, totalGb) {
    if (config.units === 'binary') {
      const usedGib = (usedGb * 1e9) / 1073741824;
      const totalGib = Math.round((totalGb * 1e9) / 1073741824);
      return { used: usedGib.toFixed(1), limit: `/${totalGib}Gi` };
    }
    return { used: usedGb.toFixed(1), limit: `/${totalGb}G` };
  }

  function getNavPages() {
    const list = ['home'];
    for (const p of config.pages) {
      if (p && p.enabled !== false) {
        const normId = normalizeDomainPageId(p.id);
        if (!list.includes(normId)) list.push(normId);
      }
    }
    if (config.pluginHubEnabled !== false && getInstalledScreenPlugins().length > 0) {
      list.push('plugins');
    }
    return list;
  }

  function getDomainPageConfig(pageId) {
    const norm = normalizeDomainPageId(pageId);
    return config.pages.find((p) => p && normalizeDomainPageId(p.id) === norm) || null;
  }

  function hasTile(pageId, ...acceptedIds) {
    const page = getDomainPageConfig(pageId);
    if (!page || !Array.isArray(page.tiles)) return true;
    return acceptedIds.some((id) => page.tiles.includes(id));
  }

  function renderEmptyTilesCard() {
    return `
      <div class="s-card dom-empty-card">
        <svg class="icon muted fg-sharp" aria-hidden="true"><use href="#i-package"></use></svg>
        <span>${L('未勾选此页磁贴 · 可在 Web 屏幕工坊添加', 'No tiles selected · Configure in Web Screen Studio')}</span>
      </div>`;
  }

  function resetPinLockoutState() {
    clearInterval(pinCooldownTimer);
    pinCooldownTimer = null;
    clearTimeout(pinClearTimer);
    pinClearTimer = null;
    state.pinFailures = 0;
    state.pinCooldownSec = 0;
    state.pinBuffer = '';
    state.pinShake = false;
  }

  function scheduleAutoLock() {
    clearTimeout(autoLockTimer);
    autoLockTimer = null;
    if (isCapture || !config.pinEnabled || !state.pinUnlocked || state.sleeping) return;
    if (state.view === 'lock' || state.view === 'pin-pad' || state.view === 'arcade') return;
    const ms = config.pinAutoLock === '1m' ? 60000 : config.pinAutoLock === '5m' ? 300000 : 0;
    if (ms > 0) {
      autoLockTimer = setTimeout(() => {
        if (config.pinEnabled && state.pinUnlocked && !state.sleeping && state.view !== 'arcade') {
          state.overlay = null;
          state.pinUnlocked = false;
          state.pinBuffer = '';
          state.view = 'lock';
          renderAll();
        }
      }, ms);
    }
  }

  function applyConfigFields(c) {
    if (!c || typeof c !== 'object') return;
    if (typeof c.syncAppearance === 'boolean') {
      config.syncAppearance = c.syncAppearance;
    }
    const allowAppearance = c.syncAppearance !== false && (c.syncAppearance === true || config.syncAppearance !== false);

    if (!allowAppearance) {
      config.accent = 'graphite';
    } else {
      if (c.theme === 'dark' || c.theme === 'light') {
        config.theme = c.theme;
      }
      if (VALID_ACCENTS.includes(c.accent)) {
        config.accent = c.accent;
      }
      const nextLoc = normalizeLocale(c.locale);
      if (nextLoc) {
        setLocale(nextLoc);
      }
    }

    if (c.units === 'binary' || c.units === 'decimal') {
      config.units = c.units;
    }

    if (typeof c.usbPlugDrawer === 'boolean') {
      config.usbPlugDrawer = c.usbPlugDrawer;
    } else if (typeof c.usbSheetOnPlug === 'boolean') {
      config.usbPlugDrawer = c.usbSheetOnPlug;
    }

    const prevPinCode = config.pinCode;
    if (typeof c.pinEnabled === 'boolean') {
      config.pinEnabled = c.pinEnabled;
    }
    let pinCodeChanged = false;
    if (typeof c.pinCode === 'string' && /^\d{4}$/.test(c.pinCode)) {
      if (c.pinCode !== prevPinCode) pinCodeChanged = true;
      config.pinCode = c.pinCode;
    }
    if (typeof c.pinAutoLock === 'string' && ['sleep', '1m', '5m'].includes(c.pinAutoLock)) {
      config.pinAutoLock = c.pinAutoLock;
    }
    let resetRequested = false;
    if (c.resetPinLock === true) {
      resetRequested = true;
    } else if (typeof c.resetPinLock === 'number' && c.resetPinLock > state.lastPinResetSeq) {
      state.lastPinResetSeq = c.resetPinLock;
      resetRequested = true;
    }
    if (resetRequested || pinCodeChanged || c.pinEnabled === false) {
      resetPinLockoutState();
    }
    if (c.pinEnabled === false) {
      state.pinUnlocked = true;
      if (state.view === 'pin-pad') {
        state.view = 'home';
      }
    }

    const wp = c.wallpaper === 'amber' ? 'ember' : c.wallpaper;
    if (['aurora', 'graphite', 'ember'].includes(wp)) {
      config.wallpaper = wp;
    }

    if (typeof c.frosted === 'boolean') config.frosted = c.frosted;
    else if (typeof c.frostedGlass === 'boolean') config.frosted = c.frostedGlass;

    const ringSrc = Array.isArray(c.lockRings) ? c.lockRings : Array.isArray(c.rings) ? c.rings : null;
    if (ringSrc && ringSrc.length) {
      const mapped = ringSrc
        .map((k) => (k === 'memory' ? 'mem' : k))
        .filter((k) => k in LOCK_RING_METRICS)
        .slice(0, 3);
      if (mapped.length) config.lockRings = mapped;
    }

    if (typeof c.lostCardQr === 'boolean') config.lostCardQr = c.lostCardQr;
    else if (typeof c.lostQr === 'boolean') config.lostCardQr = c.lostQr;

    if (typeof c.lostNote === 'string' || typeof c.lost_note === 'string') {
      config.lostNote = sanitizeLostNote(c.lostNote !== undefined ? c.lostNote : c.lost_note);
    }

    if (typeof c.lockNotifs === 'boolean') {
      config.lockNotifs = c.lockNotifs;
    }
    if (typeof c.notifPrivacy === 'string' && ['when_unlocked', 'always', 'shade_only'].includes(c.notifPrivacy)) {
      config.notifPrivacy = c.notifPrivacy;
    }
    if (typeof c.pushDemoNotif === 'number' && c.pushDemoNotif > state.lastDemoNotifSeq) {
      state.lastDemoNotifSeq = c.pushDemoNotif;
      state.otpRead = false;
      state.voicemailCount = Math.max(1, state.voicemailCount);
      state.missedCallCount = Math.max(1, state.missedCallCount + 1);
      state.missedCallSeq += 1;
      state.dismissedNotifs = [];
      state.notifIdx = 0;
    }

    const pageSrc = Array.isArray(c.pages) ? c.pages : Array.isArray(c.domains) ? c.domains : null;
    if (pageSrc) {
      const parsedPages = pageSrc
        .map((item) => {
          if (typeof item === 'string') {
            return { id: normalizeDomainPageId(item), enabled: true, tiles: null };
          }
          if (item && typeof item === 'object') {
            let parsedTiles = null;
            if (Array.isArray(item.tiles)) {
              parsedTiles = item.tiles
                .map((t) => {
                  if (typeof t === 'string') return t;
                  if (t && typeof t === 'object' && t.enabled !== false && t.on !== false) return t.id;
                  return null;
                })
                .filter(Boolean);
            }
            return {
              id: normalizeDomainPageId(item.id),
              enabled: item.enabled !== false && item.on !== false,
              tiles: parsedTiles
            };
          }
          return null;
        })
        .filter((x) => x && ['cellular', 'wifi', 'power', 'comms', 'system'].includes(x.id));
      if (parsedPages.length) config.pages = parsedPages;
    }

    if (typeof c.pluginHubEnabled === 'boolean') config.pluginHubEnabled = c.pluginHubEnabled;
    else if (typeof c.pluginPage === 'boolean') config.pluginHubEnabled = c.pluginPage;

    const plugSrc = Array.isArray(c.installedPlugins)
      ? c.installedPlugins
      : Array.isArray(c.pluginShortcuts)
      ? c.pluginShortcuts
      : null;
    if (plugSrc !== null) {
      const rawIds = plugSrc
        .map((x) => {
          if (typeof x === 'string') return x.trim().toLowerCase();
          if (
            x &&
            typeof x === 'object' &&
            x.enabled !== false &&
            x.on !== false &&
            x.installed !== false &&
            x.mode !== 'none'
          ) {
            return String(x.id || '').trim().toLowerCase();
          }
          return '';
        })
        .filter(Boolean);
      config.openclashOnly = rawIds.includes('openclash') && !rawIds.includes('mihomo');
      const mappedSet = new Set(rawIds.map((id) => normalizePluginId(id)).filter(Boolean));
      const uniq = PLUGIN_ORDER.filter((id) => mappedSet.has(id));
      config.installedPlugins = uniq;
      config.pluginShortcuts = uniq;
      if (uniq.length > 0 && !uniq.includes(state.pluginTab)) {
        state.pluginTab = uniq[0];
      }
    }

    if (typeof c.hst === 'boolean') config.hstActive = c.hst;
    else if (typeof c.hstActive === 'boolean') config.hstActive = c.hstActive;

    const bypVal =
      typeof c.bypass === 'boolean'
        ? c.bypass
        : typeof c.bypassVerified === 'boolean'
        ? c.bypassVerified
        : typeof c.bypassActive === 'boolean'
        ? c.bypassActive
        : null;
    if (bypVal !== null) {
      config.bypassVerified = bypVal;
      if (!c.chargeMode) {
        if (bypVal && config.chargeMode === 'full') config.chargeMode = 'limit80';
        else if (!bypVal && (config.chargeMode === 'limit80' || config.chargeMode === 'storage')) config.chargeMode = 'full';
      }
    }

    if (typeof c.portalPending === 'boolean') {
      config.portalPending = c.portalPending;
      if (c.portalPending) {
        state.wispState = 'portal';
      } else if (state.wispState === 'portal') {
        state.wispState = 'connected';
      }
    }

    const slot = Number(c.simSlot !== undefined ? c.simSlot : c.activeSim);
    if (slot === 1 || slot === 2) config.simSlot = slot;

    const mappedCharge = c.chargeMode === 'custom' ? 'limit80' : c.chargeMode;
    if (['full', 'limit80', 'storage', 'slow'].includes(mappedCharge)) {
      config.chargeMode = mappedCharge;
    }

    if (typeof c.brightness === 'number') {
      state.brightness = Math.max(10, Math.min(255, c.brightness));
    }
  }

  function applyExternalConfig(c) {
    applyConfigFields(c);
    const nav = getNavPages();
    const keepStudioPluginPreview = state.view === 'plugins' && params.get('embed') === '1';
    if (!['lock', 'pin-pad', 'arcade'].includes(state.view) && !keepStudioPluginPreview && !nav.includes(state.view)) {
      state.view = 'home';
    }
    scheduleAutoLock();
    localizeStaticDom();
    renderAll();
  }

  function initStartupConfig() {
    let savedCfg = null;
    let savedLoc = null;

    if (!isCapture) {
      try {
        const rawCfg = localStorage.getItem('pinn.v3.screenConfig');
        if (rawCfg) {
          const parsed = JSON.parse(rawCfg);
          if (parsed && typeof parsed === 'object') savedCfg = parsed;
        }
      } catch (_) {}
      try {
        savedLoc = normalizeLocale(localStorage.getItem('pinn.v3.locale'));
      } catch (_) {}

      if (savedCfg) {
        applyConfigFields(savedCfg);
      }
      const syncApp = !savedCfg || savedCfg.syncAppearance !== false;
      if (syncApp && savedLoc) {
        setLocale(savedLoc);
      }
    }

    // URL query parameters always take highest priority
    const qTheme = params.get('theme');
    if (qTheme === 'light' || qTheme === 'dark') {
      config.theme = qTheme;
    }

    const qAccent = params.get('accent');
    if (VALID_ACCENTS.includes(qAccent)) {
      config.accent = qAccent;
    }

    const qPin = parseBoolParam(params.get('pin') !== null ? params.get('pin') : params.get('pinEnabled'));
    if (qPin !== null) {
      config.pinEnabled = qPin;
    }

    const qPinCode = params.get('pinCode');
    if (qPinCode && /^\d{4}$/.test(qPinCode)) {
      config.pinCode = qPinCode;
    }

    const qWp = params.get('wallpaper');
    if (qWp === 'aurora' || qWp === 'graphite' || qWp === 'ember' || qWp === 'amber') {
      config.wallpaper = qWp === 'amber' ? 'ember' : qWp;
    }

    const qHst = parseBoolParam(params.get('hst'));
    if (qHst !== null) {
      config.hstActive = qHst;
    }

    const qByp = parseBoolParam(params.get('bypass'));
    if (qByp !== null) {
      config.bypassVerified = qByp;
      config.chargeMode = qByp ? (config.chargeMode === 'storage' ? 'storage' : 'limit80') : 'full';
    }

    const qSim = Number(params.get('sim'));
    if (qSim === 1 || qSim === 2) {
      config.simSlot = qSim;
    }

    const qUnits = params.get('units');
    if (qUnits === 'binary' || qUnits === 'decimal') {
      config.units = qUnits;
    }

    const qUsbDrawer = parseBoolParam(params.get('usbPlugDrawer'));
    if (qUsbDrawer !== null) {
      config.usbPlugDrawer = qUsbDrawer;
    }

    const qLockNotifs = parseBoolParam(params.get('lockNotifs'));
    if (qLockNotifs !== null) {
      config.lockNotifs = qLockNotifs;
    }

    const qNotifPriv = params.get('notifPrivacy');
    if (qNotifPriv && ['when_unlocked', 'always', 'shade_only'].includes(qNotifPriv)) {
      config.notifPrivacy = qNotifPriv;
    }

    if (params.has('installedPlugins')) {
      const rawPlugParam = (params.get('installedPlugins') || '').trim().toLowerCase();
      if (!rawPlugParam || rawPlugParam === 'none') {
        config.installedPlugins = [];
        config.pluginShortcuts = [];
      } else {
        const rawParts = rawPlugParam.split(',').map((s) => s.trim()).filter(Boolean);
        config.openclashOnly = rawParts.includes('openclash') && !rawParts.includes('mihomo');
        const mappedSet = new Set(rawParts.map((s) => normalizePluginId(s)).filter(Boolean));
        const uniq = PLUGIN_ORDER.filter((id) => mappedSet.has(id));
        config.installedPlugins = uniq;
        config.pluginShortcuts = uniq;
        if (uniq.length > 0 && !uniq.includes(state.pluginTab)) {
          state.pluginTab = uniq[0];
        }
      }
    }

    const qPluginTab = normalizePluginId(params.get('pluginTab'));
    if (qPluginTab) {
      state.pluginTab = qPluginTab;
      if (!params.has('installedPlugins') && !config.installedPlugins.includes(qPluginTab)) {
        config.installedPlugins = PLUGIN_ORDER.filter(
          (id) => config.installedPlugins.includes(id) || id === qPluginTab
        );
        config.pluginShortcuts = config.installedPlugins;
      }
    }

    const qLoc = normalizeLocale(params.get('locale'));
    if (qLoc) {
      setLocale(qLoc);
    } else {
      setLocale(config.locale || 'zh-CN');
    }
  }

  function emitScreenState() {
    const nav = getNavPages();
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          {
            type: 'pinn:screen-state',
            activePage: state.view,
            totalPages: nav.length,
            locale: state.locale,
            pinEnabled: config.pinEnabled,
            pinUnlocked: state.pinUnlocked,
            pinLockedOut: state.pinCooldownSec > 0
          },
          '*'
        );
      } catch (_) {}
    }
    updateStudioChrome();
  }

  function applyVisualConfig() {
    rootHtml.dataset.screenTheme = config.theme === 'light' ? 'light' : 'dark';
    rootHtml.dataset.accent = VALID_ACCENTS.includes(config.accent) ? config.accent : 'graphite';
    rootHtml.dataset.wallpaper = ['aurora', 'graphite', 'ember'].includes(config.wallpaper)
      ? config.wallpaper
      : 'aurora';
    rootHtml.dataset.frosted = config.frosted === false ? 'false' : 'true';
    const dimRatio = Math.max(0, Math.min(0.55, (255 - state.brightness) / 420));
    elDimmer.style.opacity = dimRatio.toFixed(3);
  }

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      elToast.hidden = true;
    }, 2400);
  }

  /* ---------- Localized Modal Payload Builders ---------- */
  function getQrSpec(kind) {
    switch (kind) {
      case 'lost-card': {
        let note = sanitizeLostNote(config.lostNote || '');
        if (state.locale === 'en' && note === '拾获请联系机主 WeChat: u60pro-owner') {
          note = 'Owner WeChat: u60pro-owner';
        }
        return {
          title: L('失物招领', 'Lost & Found'),
          hint: note ? L('拾获请扫码或按上方方式联系机主', 'Scan QR or contact owner above') : '',
          url: note,
          emptyNote: !note,
          hasPsk: false
        };
      }
      case 'imei-repair':
        return {
          title: L('合规维修 Web QR', 'Compliance Web QR'),
          hint: L('请扫码打开 Web 插件中心完成免责确认', 'Scan to open Web Plugin Center'),
          url: 'https://192.168.0.1/#plugins',
          emptyNote: false,
          hasPsk: false
        };
      case 'cellular-sim':
        return {
          title: L('扫码直达 PINN · 蜂窝与双卡', 'Web Admin QR · Cellular & SIM'),
          hint: L('局域网免密直达 APN 与切卡设置', 'Open LAN Admin · APN & Dual SIM'),
          url: 'http://192.168.0.1/cellular#sim',
          hasPsk: false
        };
      case 'comms-voicemail':
        return {
          title: L('扫码收听 · 自动答录留言箱', 'Web Admin QR · VoNR Voicemail'),
          hint: L('HTTPS 安全语音通道 · 支持直接调起手机网页麦克风', 'HTTPS Secure Context · Enables browser WebRTC mic'),
          url: 'https://192.168.0.1/comms#voicemail',
          hasPsk: false
        };
      case 'comms':
      case 'comms-calls':
      case 'comms-sms':
        return {
          title: L('扫码打开 · 网页拨号与短信', 'WebRTC VoNR Call & SMS'),
          hint: L('HTTPS 安全语音通道 · 支持直接调起手机网页麦克风', 'HTTPS Secure Context · Enables browser WebRTC mic'),
          url: 'https://192.168.0.1/comms#calls',
          hasPsk: false
        };
      case 'adblock':
        return {
          title: L('扫码管理 · AdBlock 白名单', 'AdBlock QR · Allowlist & Rules'),
          hint: L('局域网直达插件中心管理规则', 'Manage DNS allowlist in PINN Web'),
          url: 'http://192.168.0.1/plugins#installed',
          hasPsk: false
        };
      case 'mihomo-sub':
        return {
          title: L('扫码管理 · Mihomo 订阅与分流', 'Mihomo Sub QR · Proxy Rules'),
          hint: L('手机免输复杂订阅 URL 链接', 'Paste subscription URL on phone'),
          url: 'http://192.168.0.1/plugins#installed',
          hasPsk: false
        };
      case 'tailscale':
        return {
          title: L('扫码管理 · Tailscale 异地组网', 'Tailscale QR · Mesh & Subnets'),
          hint: L('局域网直达插件中心配置子网路由', 'Manage subnet routes in PINN Web'),
          url: 'http://192.168.0.1/plugins#installed',
          hasPsk: false
        };
      case 'lpac':
        return {
          title: L('扫码管理 · lpac eSIM 切网套件', 'lpac eSIM QR · Profile Manager'),
          hint: L('手机免输复杂 LPA 激活码字符串', 'Paste LPA activation code on phone'),
          url: 'http://192.168.0.1/plugins#installed',
          hasPsk: false
        };
      case 'plugins-store':
        return {
          title: L('扫码前往 · PINN 精选插件商店', 'Plugin Store QR · Install Apps'),
          hint: L('一键选装签名精选插件并同步小屏', 'Install signed screen plugins in Web'),
          url: 'http://192.168.0.1/plugins#store',
          hasPsk: false
        };
      case 'system':
        return {
          title: L('扫码直达 · 系统维护与签名更新', 'System Maintenance & Signed OTA'),
          hint: L('局域网查看双版本状态与诊断日志', 'Open OTA & diagnostics in PINN Web'),
          url: 'http://192.168.0.1/maintenance#update',
          hasPsk: false
        };
      case 'wifi-main':
      default:
        return {
          title: L('Wi-Fi 7 扫码连网与后台', 'Wi-Fi 7 QR · Scan to Join'),
          hint: 'SSID: MU5250-WiFi7 · 6GHz EHT',
          url: state.qrCustomUrl || 'http://192.168.0.1/wifi#main',
          hasPsk: true,
          pskMasked: '••••••••',
          pskRaw: 'PINN-WiFi7#Demo'
        };
    }
  }

  function getConfirmSpec() {
    const act = state.confirmAction;
    if (act === 'sim-1' || act === 'sim-2') {
      const nextSlot = act === 'sim-2' ? 2 : 1;
      return {
        title: L(`切换至 SIM ${nextSlot} 卡槽`, `Switch to SIM ${nextSlot}`),
        fromLabel: L('当前在网', 'Current'),
        fromVal: `SIM ${config.simSlot}`,
        toLabel: L('目标卡槽', 'Target'),
        toVal: `SIM ${nextSlot}`,
        note: L(
          'QMI UIM 秒级切卡；若 60 秒内未驻网将自动回退原卡槽。',
          'QMI UIM switch; auto-reverts in 60s if registration or ping fails.'
        ),
        confirmText: L('确认切卡', 'Confirm'),
        danger: false
      };
    }
    if (act === 'return-stock') {
      return {
        title: L('准备切回原厂系统 (P=A)', 'Prepare Return to Stock'),
        fromLabel: L('当前试验槽', 'Current'),
        fromVal: 'C=B (trial)',
        toLabel: L('受保护原厂槽', 'Target'),
        toVal: 'P=A (Stock)',
        note: L(
          '仅还原语音 NV 与供电限制，不改写分区；切槽请由宿主机执行。',
          'Restores voice NV & PMIC only; host switches hardware slot.'
        ),
        confirmText: L('确认准备', 'Confirm'),
        danger: true
      };
    }
    if (act === 'reboot') {
      return {
        title: L('重启 MU5250 设备', 'Reboot MU5250'),
        fromLabel: L('当前槽位', 'Slot'),
        fromVal: 'C=B (trial)',
        toLabel: L('预计恢复', 'Downtime'),
        toVal: L('约 28 秒', '~28 sec'),
        note: L(
          '将短暂中断 Wi-Fi 与蜂窝连接，:2222 独立救援通道保持随行。',
          'Briefly interrupts Wi-Fi & 5G; port :2222 rescue SSH stays armed.'
        ),
        confirmText: L('确认重启', 'Confirm'),
        danger: true
      };
    }
    if (act === 'poweroff') {
      return {
        title: L('关闭 MU5250 设备', 'Power Off MU5250'),
        fromLabel: L('当前状态', 'Current'),
        fromVal: L('在线运行', 'Running'),
        toLabel: L('唤醒方式', 'Wake Up'),
        toVal: L('电源键开机', 'Power Key'),
        note: L(
          '安全落盘电池历史并复位 restrict_chg=0 后断电关机，所有网络将停止。',
          'Flushes battery state, resets restrict_chg=0, and powers off cleanly.'
        ),
        confirmText: L('确认关机', 'Power Off'),
        danger: true
      };
    }
    return {
      title: L('OTA 秒回退上一版', 'Instant OTA Rollback'),
      fromLabel: L('当前运行', 'Current'),
      fromVal: 'versions/B',
      toLabel: L('目标版本', 'Target'),
      toVal: 'versions/A',
      note: L(
        '原子切换符号链接并由 90s 单调看门狗护航，用户配置完整保留。',
        'Atomic symlink switch guarded by 90s monotonic watchdog. Configs kept.'
      ),
      confirmText: L('确认回退', 'Confirm'),
      danger: false
    };
  }

  /* ---------- Clean-Room ISO/IEC 18004 Scannable QR SVG Encoder (ECC Level L, V1..V7) ---------- */
  const QR_SPEC_L = [
    null,
    { ver: 1, size: 21, dataCw: 19, ecCw: 7, blocks: 1, align: [] },
    { ver: 2, size: 25, dataCw: 34, ecCw: 10, blocks: 1, align: [6, 18] },
    { ver: 3, size: 29, dataCw: 55, ecCw: 15, blocks: 1, align: [6, 22] },
    { ver: 4, size: 33, dataCw: 80, ecCw: 20, blocks: 1, align: [6, 26] },
    { ver: 5, size: 37, dataCw: 108, ecCw: 26, blocks: 1, align: [6, 30] },
    { ver: 6, size: 41, dataCw: 136, ecCw: 18, blocks: 2, align: [6, 34] },
    { ver: 7, size: 45, dataCw: 156, ecCw: 20, blocks: 2, align: [6, 22, 38] }
  ];

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGf() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      rem.copyWithin(0, 1);
      rem[ecLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return Array.from(rem);
  }

  function encodeQrMatrix(text) {
    const utf8 = Array.from(new TextEncoder().encode(String(text || 'https://192.168.0.1/')));
    let spec = null;
    for (let v = 1; v < QR_SPEC_L.length; v++) {
      if (utf8.length <= QR_SPEC_L[v].dataCw - 2) {
        spec = QR_SPEC_L[v];
        break;
      }
    }
    if (!spec) spec = QR_SPEC_L[QR_SPEC_L.length - 1];
    const maxBytes = spec.dataCw - 2;
    const payload = utf8.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, count) => {
      for (let i = count - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(payload.length, 8);
    for (const b of payload) pushBits(b, 8);
    const totalDataBits = spec.dataCw * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const padBytes = [0xec, 0x11];
    for (let pi = 0; bits.length < totalDataBits; pi++) pushBits(padBytes[pi % 2], 8);

    const dataCw = [];
    for (let i = 0; i < spec.dataCw; i++) {
      let byteVal = 0;
      for (let b = 0; b < 8; b++) byteVal = (byteVal << 1) | bits[i * 8 + b];
      dataCw.push(byteVal);
    }

    const blkSize = spec.dataCw / spec.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    for (let bi = 0; bi < spec.blocks; bi++) {
      const blk = dataCw.slice(bi * blkSize, (bi + 1) * blkSize);
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeRemainder(blk, spec.ecCw));
    }
    const allCw = [];
    for (let i = 0; i < blkSize; i++) for (let b = 0; b < spec.blocks; b++) allCw.push(dataBlocks[b][i]);
    for (let i = 0; i < spec.ecCw; i++) for (let b = 0; b < spec.blocks; b++) allCw.push(ecBlocks[b][i]);

    const size = spec.size;
    const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
    const funcVal = Array.from({ length: size }, () => Array(size).fill(false));

    function setFuncMod(r, c, v) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      isFunc[r][c] = true;
      funcVal[r][c] = !!v;
    }

    function drawFinder(ox, oy) {
      for (let dy = -1; dy <= 7; dy++) {
        for (let dx = -1; dx <= 7; dx++) {
          const r = oy + dy;
          const c = ox + dx;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inBox = dx >= 0 && dx <= 6 && dy >= 0 && dy <= 6;
          const dark = inBox && (dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4));
          setFuncMod(r, c, dark);
        }
      }
    }

    function drawAlign(cx, cy) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          setFuncMod(cy + dy, cx + dx, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);

    const ap = spec.align;
    for (let i = 0; i < ap.length; i++) {
      for (let j = 0; j < ap.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue;
        drawAlign(ap[i], ap[j]);
      }
    }

    for (let i = 8; i < size - 8; i++) {
      setFuncMod(6, i, i % 2 === 0);
      setFuncMod(i, 6, i % 2 === 0);
    }
    setFuncMod(size - 8, 8, true);

    // Reserve format areas around TL/TR/BL
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        isFunc[8][i] = true;
        isFunc[i][8] = true;
      }
    }
    for (let i = 0; i < 8; i++) isFunc[8][size - 1 - i] = true;
    for (let i = 0; i < 7; i++) isFunc[size - 1 - i][8] = true;

    if (spec.ver >= 7) {
      let rem = spec.ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const vbits = (spec.ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vbits >>> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFuncMod(a, b, bit);
        setFuncMod(b, a, bit);
      }
    }

    const codeBits = [];
    for (const cw of allCw) for (let b = 7; b >= 0; b--) codeBits.push((cw >>> b) & 1);
    const dataGrid = Array.from({ length: size }, () => Array(size).fill(false));
    let bitIdx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          const upward = ((right + 1) & 2) === 0;
          const r = upward ? size - 1 - vert : vert;
          if (!isFunc[r][c] && bitIdx < codeBits.length) {
            dataGrid[r][c] = codeBits[bitIdx++] === 1;
          }
        }
      }
    }

    function applyFormat(g, mask) {
      const data5 = (1 << 3) | mask; // EC Level L = 01
      let rem = data5;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const fmt = ((data5 << 10) | rem) ^ 0x5412;
      for (let i = 0; i <= 5; i++) g[i][8] = ((fmt >>> i) & 1) === 1;
      g[7][8] = ((fmt >>> 6) & 1) === 1;
      g[8][8] = ((fmt >>> 7) & 1) === 1;
      g[8][7] = ((fmt >>> 8) & 1) === 1;
      for (let i = 9; i < 15; i++) g[8][14 - i] = ((fmt >>> i) & 1) === 1;
      for (let i = 0; i < 8; i++) g[8][size - 1 - i] = ((fmt >>> i) & 1) === 1;
      for (let i = 8; i < 15; i++) g[size - 15 + i][8] = ((fmt >>> i) & 1) === 1;
      g[size - 8][8] = true;
    }

    function maskCond(mask, r, c) {
      switch (mask) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
        case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
        default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      }
    }

    function penaltyScore(g) {
      let pen = 0;
      for (let r = 0; r < size; r++) {
        let runCol = g[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
          if (g[r][c] === runCol) {
            runLen++;
            if (runLen === 5) pen += 3;
            else if (runLen > 5) pen += 1;
          } else {
            runCol = g[r][c];
            runLen = 1;
          }
        }
      }
      for (let c = 0; c < size; c++) {
        let runCol = g[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
          if (g[r][c] === runCol) {
            runLen++;
            if (runLen === 5) pen += 3;
            else if (runLen > 5) pen += 1;
          } else {
            runCol = g[r][c];
            runLen = 1;
          }
        }
      }
      return pen;
    }

    let bestGrid = null;
    let bestPen = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const cand = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (__, c) => (isFunc[r][c] ? funcVal[r][c] : dataGrid[r][c] !== maskCond(mask, r, c)))
      );
      applyFormat(cand, mask);
      const p = penaltyScore(cand);
      if (p < bestPen) {
        bestPen = p;
        bestGrid = cand;
      }
    }
    return bestGrid;
  }

  function buildDeterministicQrSvg(text) {
    const grid = encodeQrMatrix(text);
    const size = grid.length;
    const quiet = 2;
    const vb = size + quiet * 2;
    let d = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (grid[y][x]) {
          d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
        }
      }
    }
    return `<svg class="qr-svg fg-sharp" viewBox="0 0 ${vb} ${vb}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${vb}" height="${vb}" fill="#ffffff"/><path fill="#0b1218" d="${d}"/></svg>`;
  }

  /* ---------- SVG Waveform & Ring Builders ---------- */
  function buildRingSvg(pct, centerText, tone, sizePx, strokeW) {
    const r = (sizePx - strokeW * 2) / 2;
    const c = sizePx / 2;
    const circ = 2 * Math.PI * r;
    const clamped = Math.max(4, Math.min(100, Number(pct) || 0));
    const dash = (clamped / 100) * circ;
    const colorVar =
      tone === 'ok'
        ? 'var(--scr-ok)'
        : tone === 'warn'
        ? 'var(--scr-warn)'
        : 'var(--scr-accent)';
    return `
      <svg class="fg-sharp" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${sizePx} ${sizePx}" aria-hidden="true">
        <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--scr-line)" stroke-width="${strokeW}"/>
        <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${colorVar}" stroke-width="${strokeW}"
          stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${circ.toFixed(1)}"
          transform="rotate(-90 ${c} ${c})"/>
        <text x="${c}" y="${c + 4}" text-anchor="middle" fill="var(--scr-text)"
          font-family="var(--font-num)" font-size="${sizePx >= 50 ? 11.5 : 10}" font-weight="700">${centerText}</text>
      </svg>`;
  }

  function buildDualWaveformSvg(width, height, phase) {
    const ptsDown = [];
    const ptsUp = [];
    const count = 15;
    const baseDown = [0.52, 0.58, 0.49, 0.66, 0.74, 0.68, 0.81, 0.77, 0.63, 0.72, 0.85, 0.79, 0.88, 0.76, 0.82];
    const baseUp = [0.18, 0.22, 0.2, 0.26, 0.24, 0.29, 0.25, 0.31, 0.27, 0.23, 0.28, 0.32, 0.29, 0.26, 0.3];

    for (let i = 0; i < count; i++) {
      const idx = (i + phase) % baseDown.length;
      const x = (i / (count - 1)) * width;
      const yd = height - 6 - baseDown[idx] * (height - 14);
      const yu = height - 5 - baseUp[idx] * (height - 14);
      ptsDown.push(`${x.toFixed(1)},${yd.toFixed(1)}`);
      ptsUp.push(`${x.toFixed(1)},${yu.toFixed(1)}`);
    }

    const areaDown = `M0,${height} L${ptsDown.join(' L')} L${width},${height} Z`;
    return `
      <svg class="hero-wave-svg fg-sharp" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="${(height * 0.35).toFixed(0)}" x2="${width}" y2="${(height * 0.35).toFixed(0)}" stroke="var(--scr-line)" stroke-dasharray="3 3"/>
        <line x1="0" y1="${(height * 0.7).toFixed(0)}" x2="${width}" y2="${(height * 0.7).toFixed(0)}" stroke="var(--scr-line)" stroke-dasharray="3 3"/>
        <path d="${areaDown}" fill="var(--scr-accent-soft)"/>
        <polyline points="${ptsDown.join(' ')}" fill="none" stroke="var(--scr-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="${ptsUp.join(' ')}" fill="none" stroke="var(--scr-ok)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
  }

  function build24hBatterySparkSvg() {
    const w = 276;
    const h = 66;
    const soc = [54, 62, 71, 79, 80, 80, 80, 80, 78, 76, 80, 80, 80];
    const tmp = [33, 35, 37, 38, 36, 35, 35, 34, 35, 36, 36, 35, 35];
    const socPts = soc
      .map((v, i) => `${((i / (soc.length - 1)) * w).toFixed(1)},${(h - 8 - ((v - 40) / 60) * (h - 16)).toFixed(1)}`)
      .join(' ');
    const tmpPts = tmp
      .map((v, i) => `${((i / (tmp.length - 1)) * w).toFixed(1)},${(h - 6 - ((v - 25) / 30) * (h - 16)).toFixed(1)}`)
      .join(' ');
    return `
      <svg class="spark24-svg fg-sharp" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
        <line x1="0" y1="18" x2="${w}" y2="18" stroke="var(--scr-line)" stroke-dasharray="3 3"/>
        <polyline points="${socPts}" fill="none" stroke="var(--scr-accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="${tmpPts}" fill="none" stroke="var(--scr-warn)" stroke-width="1.6" stroke-dasharray="4 3" stroke-linecap="round"/>
        <text x="4" y="13" fill="var(--scr-accent)" font-family="var(--font-num)" font-size="9.5">${L('80% 旁路稳态', '80% 0mA Bypass')}</text>
        <text x="${w - 4}" y="${h - 2}" text-anchor="end" fill="var(--scr-dim-text)" font-family="var(--font-num)" font-size="9">${L('-24h → 现在', '-24h → Now')}</text>
      </svg>`;
  }

  /* ---------- Shared 2-Tier Notification Engine (Lock Deck + Pull-Down Center) ---------- */
  function isNotifDismissed(key) {
    return state.dismissedNotifs.includes(key);
  }

  function dismissNotifKey(key) {
    if (!key) return;
    if (!state.dismissedNotifs.includes(key)) {
      state.dismissedNotifs.push(key);
    }
  }

  function getActiveMihomoNodeName() {
    const list = MIHOMO_NODES[state.mihomoRegion] || MIHOMO_NODES.HK;
    const found = list.find((n) => n.id === state.mihomoNode) || list[0];
    return found ? found.name : 'HK-IEPL-01';
  }

  function buildNotifications(forLock) {
    const redact = Boolean(
      forLock && config.pinEnabled && !state.pinUnlocked && config.notifPrivacy !== 'always'
    );
    const items = [];

    // Tier A — User Event Notifications (Pinned at top, newest-to-oldest)
    if (!state.otpRead && !isNotifDismissed('sms:otp')) {
      items.push({
        key: 'sms:otp',
        tier: 'event',
        icon: '#i-message',
        badgeTone: 'is-accent',
        line2Tone: 'is-accent',
        redacted: redact,
        time: L('现在', 'Now'),
        title: redact ? L('新短信 · 含验证码', 'New SMS · OTP Code') : L('短信 · 10690086', 'SMS · 10690086'),
        line1: redact
          ? L('锁屏隐私保护已隐藏号码与正文', 'Sender & message hidden while locked')
          : L('【铁路出行】G12 次列车 8A 检票口', '[Rail] Train G12 Gate 8A check-in'),
        line2: redact
          ? L('轻触输入 PIN 解锁后查看验证码', 'Tap & enter PIN to view OTP')
          : L('验证码 839204 · 轻触查看全文', 'Code 839204 · Tap to view SMS'),
        targetPage: 'comms'
      });
    }

    const vmKey = `vm:${state.voicemailCount}`;
    if (state.voicemailCount > 0 && !isNotifDismissed(vmKey)) {
      items.push({
        key: vmKey,
        tier: 'event',
        icon: '#i-voicemail',
        badgeTone: 'is-warn',
        line2Tone: 'is-warn',
        redacted: redact,
        time: L('8分钟前', '8m ago'),
        title: redact
          ? L('语音留言 · 新答录录音', 'Voicemail · New Recording')
          : L('语音留言 · 139••••9000', 'Voicemail · 139••••9000'),
        line1: redact
          ? L('来电号码与录音摘要已锁屏隐藏', 'Caller details hidden while locked')
          : L('新本机答录留言 · 时长 00:18', 'New local voicemail · 00:18'),
        line2: redact
          ? L(`${state.voicemailCount} 条未听 · 解锁后查看详情`, `${state.voicemailCount} unheard · Unlock to view`)
          : L(`${state.voicemailCount} 条未听留言 · 轻触收听`, `${state.voicemailCount} unheard · Tap to listen`),
        targetPage: 'comms'
      });
    }

    const mcKey = `mc:${state.missedCallSeq}`;
    if (state.missedCallCount > 0 && !isNotifDismissed(mcKey)) {
      items.push({
        key: mcKey,
        tier: 'event',
        icon: '#i-call',
        badgeTone: 'is-danger',
        line2Tone: 'is-danger',
        redacted: redact,
        time: L('24分钟前', '24m ago'),
        title: redact
          ? L('未接来电 · 5G VoNR', 'Missed Call · 5G VoNR')
          : L('未接来电 · 138••••8000', 'Missed Call · 138••••8000'),
        line1: redact
          ? L('来电号码已锁屏隐藏保护', 'Caller ID hidden while locked')
          : L('5G VoNR 高清语音呼入未接听', '5G VoNR HD incoming call missed'),
        line2: redact
          ? L(`${state.missedCallCount} 通未接 · 解锁后查看记录`, `${state.missedCallCount} missed · Unlock for log`)
          : L(`${state.missedCallCount} 通未接来电 · 轻触查看记录`, `${state.missedCallCount} missed · Tap for call log`),
        targetPage: 'comms'
      });
    }

    // Tier B — Ambient Live System Status Notifications (Auto-keyed by live state)
    if (state.wifiMaster && !state.airplaneMode && state.wispState !== 'standby') {
      const repKey = `repeater:${state.wispState}`;
      if (!isNotifDismissed(repKey)) {
        if (state.wispState === 'portal') {
          items.push({
            key: repKey,
            tier: 'ambient',
            icon: '#i-alert',
            badgeTone: 'is-warn',
            line2Tone: 'is-warn',
            redacted: false,
            time: L('2分钟前', '2m ago'),
            title: L('中继待认证 · Hotel-WiFi', 'WISP Portal · Hotel-WiFi'),
            line1: L('检测到酒店 Portal 认证页拦截', 'Captive portal login required'),
            line2: L('已保持 5G SA 不断网 · 轻触处理', '5G SA kept live · Tap to auth'),
            targetPage: 'wifi'
          });
        } else {
          items.push({
            key: repKey,
            tier: 'ambient',
            icon: '#i-wifi',
            badgeTone: 'is-ok',
            line2Tone: 'is-ok',
            redacted: false,
            time: L('12分钟前', '12m ago'),
            title: L('无线中继 · Office-5G', 'Smart WISP · Office-5G'),
            line1: L('5GHz Ch149 · 信号 -58 dBm (极佳)', '5GHz Ch149 · -58 dBm (Great)'),
            line2: L('协商 ↓866 / ↑866 Mbps · 省流量', '↓866/↑866 Mbps · Saving 5G data'),
            targetPage: 'wifi'
          });
        }
      }
    }

    const cliKey = state.wifiMaster && !state.airplaneMode ? 'clients:4' : 'clients:0';
    if (!isNotifDismissed(cliKey)) {
      if (state.wifiMaster && !state.airplaneMode) {
        items.push({
          key: cliKey,
          tier: 'ambient',
          icon: '#i-devices',
          badgeTone: 'is-accent',
          line2Tone: '',
          redacted: false,
          time: L('16分钟前', '16m ago'),
          title: L('MacBook-Pro · 4 台在线', 'MacBook-Pro · 4 Clients'),
          line1: L('USB-CDC-NCM + 6GHz 320MHz 接入', 'USB-CDC-NCM + 6GHz EHT active'),
          line2: L('IP 192.0.2.20 · 轻触管理无线与二维码', '192.0.2.20 · Tap for Wi-Fi & QR'),
          targetPage: 'wifi'
        });
      }
    }

    const installedPlugs = getInstalledScreenPlugins();
    if (installedPlugs.includes('mihomo') && state.mihomoOn) {
      const prxKey = `proxy:${state.mihomoMode}:${state.mihomoNode}`;
      if (!isNotifDismissed(prxKey)) {
        const nodeName = getActiveMihomoNodeName();
        const grpLabel =
          state.mihomoGroup === 'ai' ? 'AI' : state.mihomoGroup === 'media' ? L('流媒体', 'Media') : L('主力组', 'Proxy');
        const modeLabel =
          state.mihomoMode === 'global'
            ? L('全局', 'Global')
            : state.mihomoMode === 'direct'
            ? L('直连', 'Direct')
            : L('规则', 'Rule');
        items.push({
          key: prxKey,
          tier: 'ambient',
          icon: '#i-globe',
          badgeTone: 'is-accent',
          line2Tone: 'is-accent',
          redacted: false,
          time: L('35分钟前', '35m ago'),
          title: config.openclashOnly ? 'OpenClash' : 'Mihomo · Clash Meta',
          line1: L(`当前节点：${nodeName}`, `Active node: ${nodeName}`),
          line2: L(`${grpLabel} · ${modeLabel}模式运行中`, `${grpLabel} · ${modeLabel} mode active`),
          targetPage: 'plugins',
          pluginTab: 'mihomo'
        });
      }
    }

    const cellKey = `cellular:${state.airplaneMode ? 'air' : state.cellularData ? 'on' : 'off'}:s${config.simSlot}:${
      config.hstActive ? 'hst' : 'std'
    }`;
    if (!isNotifDismissed(cellKey)) {
      if (state.airplaneMode) {
        items.push({
          key: cellKey,
          tier: 'ambient',
          icon: '#i-plane',
          badgeTone: 'is-warn',
          line2Tone: 'is-warn',
          redacted: false,
          time: L('刚刚', 'Just now'),
          title: L('飞行模式已开启', 'Airplane Mode Active'),
          line1: L('5G 蜂窝射频已安全关闭', '5G cellular radio muted'),
          line2: L('轻触前往蜂窝页恢复联网', 'Tap to restore cellular link'),
          targetPage: 'cellular'
        });
      } else {
        items.push({
          key: cellKey,
          tier: 'ambient',
          icon: '#i-signal',
          badgeTone: state.cellularData ? 'is-ok' : 'is-warn',
          line2Tone: state.cellularData ? 'is-ok' : 'is-warn',
          redacted: false,
          time: L('1小时前', '1h ago'),
          title: state.cellularData
            ? L(`SIM ${config.simSlot} · 5G SA 双载波在网`, `SIM ${config.simSlot} · 5G SA 2CC Online`)
            : L(`SIM ${config.simSlot} · 蜂窝数据已暂停`, `SIM ${config.simSlot} · Data Paused`),
          line1: L(
            `频段 n78+n41 · 聚合 200 MHz${config.hstActive ? ' · HST' : ''}`,
            `n78+n41 · 200 MHz${config.hstActive ? ' · HST' : ''}`
          ),
          line2: 'RSRP -82 dBm · SINR 18.4 dB',
          targetPage: 'cellular'
        });
      }
    }

    const isBypass = config.bypassVerified && (config.chargeMode === 'limit80' || config.chargeMode === 'storage');
    const pwrKey = `power:${state.otgOn ? 'otg' : config.chargeMode}:${isBypass ? 'byp' : 'chg'}`;
    if (!isNotifDismissed(pwrKey)) {
      items.push({
        key: pwrKey,
        tier: 'ambient',
        icon: state.otgOn ? '#i-bolt' : isBypass ? '#i-bypass' : '#i-battery',
        badgeTone: state.otgOn ? 'is-accent' : isBypass ? 'is-ok' : 'is-warn',
        line2Tone: state.otgOn ? 'is-accent' : isBypass ? 'is-ok' : 'is-warn',
        redacted: false,
        time: L('1小时前', '1h ago'),
        title: state.otgOn
          ? L('18W OTG 反向快充供电中', '18W OTG Reverse Output')
          : isBypass
          ? L('0mA 真旁路直供护航', '0mA True Bypass Active')
          : L('外部 PD 快充补电中', 'USB-PD Fast Charging'),
        line1: L('电量 80% · 电压 4.18V · 35.2°C', 'SOC 80% · 4.18V · 35.2°C'),
        line2: state.otgOn
          ? L('Type-C 对外输出 · 低电自动保护', 'USB-C output · Low-SOC guard')
          : isBypass
          ? L('PMIC 零流直供 · 电芯零循环损耗', 'PMIC 0mA cut-off · Zero cycle')
          : L('全速补电至 100% · 智能温控护航', 'Charging to 100% · Thermal guard'),
        targetPage: 'power'
      });
    }

    return items;
  }

  function countUnreadEventNotifs() {
    return buildNotifications(false).filter((n) => n.tier === 'event').length;
  }

  function consumeNotifTarget(target) {
    if (!target) return;
    if (target.key === 'sms:otp') {
      state.otpRead = true;
      dismissNotifKey('sms:otp');
    } else if (String(target.key || '').startsWith('mc:')) {
      state.missedCallCount = 0;
      dismissNotifKey(target.key);
    } else if (String(target.key || '').startsWith('vm:')) {
      dismissNotifKey(target.key);
    }
    if (target.pluginTab) {
      state.pluginTab = target.pluginTab;
    }
    state.overlay = null;
    const nav = getNavPages();
    state.view = nav.includes(target.page) ? target.page : 'home';
  }

  function pushDemoNotifications() {
    state.sleeping = false;
    state.poweredOff = false;
    state.otpRead = false;
    state.voicemailCount = Math.max(1, state.voicemailCount);
    state.missedCallCount = Math.max(1, state.missedCallCount + 1);
    state.missedCallSeq += 1;
    state.dismissedNotifs = [];
    state.notifIdx = 0;
    localizeStaticDom();
    renderAll();
    showToast(L('已推送新验证码短信与未接来电通知', 'New OTP SMS & missed call pushed'));
  }

  /* ---------- Top Status Bar & Footer Pager Render ---------- */
  function renderTopbar() {
    const inArcade = state.view === 'arcade';
    elTopNormal.hidden = inArcade;
    elTopArcade.hidden = !inArcade;

    if (inArcade) {
      const titleEl = document.getElementById('tb-arcade-title');
      if (titleEl) {
        const score =
          state.arcadeGame === 'snake'
            ? snakeState.score
            : state.arcadeGame === '2048'
            ? g2048State.score
            : state.miniScore;
        const gObj = ARCADE_GAMES.find((g) => g.id === state.arcadeGame) || ARCADE_GAMES[0];
        const gameName = L(gObj.zh, gObj.en);
        titleEl.textContent = `${gameName} · ${score}`;
      }
      const holdLbl = document.getElementById('tb-hold-label');
      if (holdLbl && !holdRaf) {
        holdLbl.textContent = L('长按顶栏暂停退出', 'Hold top bar to pause');
      }
      return;
    }

    document.getElementById('tb-time').textContent = '20:42';
    const simBadge = document.getElementById('tb-sim');
    if (state.airplaneMode) {
      simBadge.textContent = L('飞行模式', 'Airplane');
    } else if (!state.cellularData) {
      simBadge.textContent = L(`S${config.simSlot}·数据关`, `S${config.simSlot}·Off`);
    } else {
      simBadge.textContent = `S${config.simSlot}·5G`;
    }

    const hstBadge = document.getElementById('tb-hst');
    hstBadge.hidden = !config.hstActive || state.airplaneMode;

    const unreadEl = document.getElementById('tb-unread-badge');
    if (unreadEl) {
      const unreadCnt = countUnreadEventNotifs();
      unreadEl.hidden = unreadCnt <= 0;
      unreadEl.textContent = unreadCnt > 99 ? '99+' : String(unreadCnt);
      unreadEl.setAttribute('title', L(`${unreadCnt} 条未读事件通知`, `${unreadCnt} unread event notifications`));
    }

    const wifiEl = document.getElementById('tb-wifi');
    if (!state.wifiMaster || state.airplaneMode) {
      wifiEl.textContent = L('Wi-Fi关', 'Wi-Fi Off');
    } else if (state.bandsOn.b6) {
      wifiEl.textContent = L('Wi-Fi 7 6G', '6G');
    } else if (state.bandsOn.b5) {
      wifiEl.textContent = '5GHz';
    } else if (state.bandsOn.b24) {
      wifiEl.textContent = '2.4G';
    } else {
      wifiEl.textContent = L('待机', 'Idle');
    }

    const dotEl = document.getElementById('tb-plugin-dot');
    const installedPlugs = getInstalledScreenPlugins();
    const anyPlugRunning =
      (installedPlugs.includes('mihomo') && state.mihomoOn) ||
      (installedPlugs.includes('adblock') && state.adblockState === 'run') ||
      (installedPlugs.includes('tailscale') && state.tailscaleOn) ||
      installedPlugs.includes('lpac') ||
      (installedPlugs.includes('antitheft') && state.locatorPushOn);
    dotEl.style.visibility = anyPlugRunning ? 'visible' : 'hidden';
    dotEl.setAttribute('title', L('插件运行中', 'Plugins active'));

    const battIcon = document.getElementById('tb-batt-icon');
    const isBypass = config.bypassVerified && (config.chargeMode === 'limit80' || config.chargeMode === 'storage');
    battIcon.innerHTML = `<use href="${isBypass ? '#i-bypass' : '#i-bolt'}"></use>`;
    battIcon.setAttribute('class', `icon icon-xs fg-sharp ${isBypass ? 'ok' : 'accent'}`);
    document.getElementById('tb-batt').textContent = '80%';
  }

  function renderPager() {
    if (state.view === 'lock' || state.view === 'pin-pad' || state.view === 'arcade') {
      elPager.innerHTML = '';
      return;
    }
    const nav = getNavPages();
    elPager.innerHTML = nav
      .map(
        (id, idx) =>
          `<button type="button" class="pager-dot-btn ${id === state.view ? 'on' : ''}" data-nav="${id}" aria-label="${L(
            `第 ${idx + 1} 页 (${id})`,
            `Page ${idx + 1} (${id})`
          )}"><i class="fg-sharp"></i></button>`
      )
      .join('');
  }

  /* ---------- Page Renderers ---------- */
  function renderLockPage() {
    const ringIds = (Array.isArray(config.lockRings) ? config.lockRings : ['speed', 'signal', 'battery']).slice(0, 3);
    while (ringIds.length < 3) ringIds.push('battery');

    const ringsHtml = ringIds
      .map((id) => {
        const m = LOCK_RING_METRICS[id] || LOCK_RING_METRICS.speed;
        const ringVal = id === 'speed' && config.units === 'binary' ? '51MiB' : m.val;
        return `
          <div class="s-card lock-ring-card">
            <div class="lock-ring-svg">${buildRingSvg(m.pct, ringVal, m.tone, 50, 4.2)}</div>
            <span class="lock-ring-label">${L(m.zh, m.en)}</span>
          </div>`;
      })
      .join('');

    const dlLock = formatRateParts(state.downMbps);
    const ulLock = formatRateParts(state.upMbps);
    const lockDlStr = config.units === 'binary' ? `${dlLock.val} MiB/s` : `${dlLock.val}M`;
    const lockUlStr = config.units === 'binary' ? `${ulLock.val} MiB/s` : `${ulLock.val}M`;

    const isBypass = config.bypassVerified && config.chargeMode !== 'full';
    const carrierHeader =
      config.simSlot === 1
        ? L('中国广电/移动 5G SA', 'CBN/CMCC 5G SA')
        : L('中国联通 5G SA', 'CUCC 5G SA');
    const dateLine = L(
      `12月3日 周四 · S${config.simSlot} 在网 · ${isBypass ? '0mA 真旁路' : 'PD 快充中'}`,
      `Thu Dec 3 · S${config.simSlot} · ${isBypass ? '0mA Bypass' : 'Charging'}`
    );
    const unlockIcon = config.pinEnabled ? '#i-lock' : '#i-up';
    const unlockLabel = config.pinEnabled
      ? L('上滑或轻触 · 输入 PIN 解锁', 'Swipe up or tap · Enter PIN')
      : L('上滑或轻触解锁 · 进入首屏', 'Swipe up or tap to unlock');

    const lockNotifs =
      config.lockNotifs !== false && config.notifPrivacy !== 'shade_only' ? buildNotifications(true) : [];
    let midCardHtml = '';
    if (lockNotifs.length > 0) {
      const idx = ((state.notifIdx % lockNotifs.length) + lockNotifs.length) % lockNotifs.length;
      state.notifIdx = idx;
      const n = lockNotifs[idx];
      const deckCls = lockNotifs.length >= 3 ? 'has-3' : lockNotifs.length === 2 ? 'has-2' : '';
      const lockIconInline = n.redacted
        ? '<svg class="icon icon-xs warn fg-sharp" aria-hidden="true"><use href="#i-lock"></use></svg>'
        : '';

      midCardHtml = `
        <div class="lock-notif-deck ${deckCls}">
          <button type="button" class="s-tap lock-notif-card" data-act="notif-open" data-notif-key="${n.key}">
            <div class="notif-row-top">
              <span class="notif-badge ${n.badgeTone} fg-sharp">
                <svg class="icon icon-xs fg-sharp" aria-hidden="true"><use href="${n.icon}"></use></svg>
              </span>
              <span class="notif-title">${n.title}</span>
              <span class="notif-time num">${n.time}</span>
              <span class="notif-idx-pill num fg-sharp">${idx + 1}/${lockNotifs.length}</span>
            </div>
            <div class="notif-line1">${n.line1}</div>
            <div class="notif-line2 ${n.line2Tone}">${lockIconInline}<span>${n.line2}</span></div>
          </button>
        </div>
        <div class="lock-notif-bar">
          <button type="button" class="s-tap lock-notif-act" data-act="notif-next">
            <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
            <span>${L(`切换下条 (${idx + 1}/${lockNotifs.length})`, `Next (${idx + 1}/${lockNotifs.length})`)}</span>
          </button>
          <button type="button" class="s-tap lock-notif-act" data-act="notif-dismiss">
            <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-close"></use></svg>
            <span>${L('左滑忽略此条', 'Dismiss Card')}</span>
          </button>
        </div>`;
    } else {
      midCardHtml = `
        <div class="s-card lock-spark-card">
          <div class="lock-spark-head">
            <span>${L('实时吞吐', 'Live throughput')} <b class="num accent">↓ ${lockDlStr}</b></span>
            <span class="num ok">↑ ${lockUlStr}</span>
          </div>
          ${buildDualWaveformSvg(272, 42, state.waveTick)}
        </div>`;
    }

    return `
      <div class="lock-wrap">
        <div class="lock-top">
          <div class="lock-carrier">
            <svg class="icon icon-xs ok fg-sharp" aria-hidden="true"><use href="#i-signal"></use></svg>
            <span>${carrierHeader}</span>
            ${config.hstActive ? '<span class="tb-hst">HST</span>' : ''}
          </div>
          ${
            config.lostCardQr !== false
              ? `<button type="button" class="s-tap lock-qr-pill" data-act="open-qr" data-qr-kind="lost-card">
                  <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
                  <span>${L('失物招领', 'Lost & Found')}</span>
                </button>`
              : ''
          }
        </div>

        <div class="lock-clock-box">
          <div class="lock-clock num">20:42</div>
          <div class="lock-date">${dateLine}</div>
        </div>

        <div class="lock-rings">${ringsHtml}</div>

        ${midCardHtml}

        <button type="button" class="s-tap lock-unlock-btn" data-act="unlock">
          <svg class="icon icon-sm accent fg-sharp" aria-hidden="true"><use href="${unlockIcon}"></use></svg>
          <span>${unlockLabel}</span>
        </button>
      </div>`;
  }

  function renderPinPadPage() {
    const lockedOut = state.pinCooldownSec > 0;
    let subClass = 'muted';
    let subText = L(
      '4 位数字防误触保护 · 演示码 ' + config.pinCode,
      '4-digit lock · Demo PIN ' + config.pinCode
    );
    if (lockedOut) {
      subClass = 'warn';
      subText = L(
        '连续输错 5 次 · 请 ' + state.pinCooldownSec + 's 后再试',
        'Locked · Retry in ' + state.pinCooldownSec + 's'
      );
    } else if (state.pinFailures > 0) {
      const triesLeft = Math.max(0, 5 - state.pinFailures);
      subClass = 'danger';
      subText = L(
        '密码错误 · 还可尝试 ' + triesLeft + ' 次',
        'Wrong PIN · ' + triesLeft + ' tries left'
      );
    }

    const helperText =
      lockedOut || state.pinFailures >= 5
        ? L('忘记密码可在 Web 后台重置', 'Reset in Web Admin if forgotten')
        : state.pendingNotifTarget
        ? L('验证通过后将直达所点通知详情', 'Unlocks straight to tapped notification')
        : '';

    const dotsHtml = [0, 1, 2, 3]
      .map((i) => `<i class="pin-dot fg-sharp ${i < state.pinBuffer.length ? 'is-filled' : ''}"></i>`)
      .join('');

    const disCls = lockedOut ? 'is-disabled' : '';
    const disAria = lockedOut ? ' aria-disabled="true"' : '';
    const digits1to9 = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
      .map(
        (d) =>
          `<button type="button" class="s-tap pin-key num ${disCls}" data-act="pin-digit" data-digit="${d}"${disAria}>${d}</button>`
      )
      .join('');

    return `
      <div class="pin-wrap">
        <div class="pin-head">
          <div class="pin-title-row">
            <svg class="icon icon-sm accent fg-sharp" aria-hidden="true"><use href="#i-lock"></use></svg>
            <h1 class="pin-title">${L('输入屏幕解锁密码', 'Enter Screen PIN')}</h1>
          </div>
          <p class="pin-sub num ${subClass}">${subText}</p>
        </div>

        <div class="pin-progress-zone">
          <div class="pin-dots ${state.pinShake ? 'is-shake' : ''}">${dotsHtml}</div>
          <div class="pin-helper">${helperText}</div>
        </div>

        <div class="pin-grid">
          ${digits1to9}
          <button type="button" class="s-tap pin-key pin-key-fn" data-act="pin-cancel">${L('取消', 'Cancel')}</button>
          <button type="button" class="s-tap pin-key num ${disCls}" data-act="pin-digit" data-digit="0"${disAria}>0</button>
          <button type="button" class="s-tap pin-key pin-key-fn pin-key-del num ${disCls}" data-act="pin-del" aria-label="${L('删除一位', 'Delete digit')}"${disAria}>⌫</button>
        </div>
      </div>`;
  }

  function renderHomePage() {
    const wispActive = state.wifiMaster && state.wispState === 'connected';
    const isBypass = config.bypassVerified && (config.chargeMode === 'limit80' || config.chargeMode === 'storage');
    const carrierName = config.simSlot === 1 ? L('中国移动 5G SA', 'CMCC 5G SA') : L('中国联通 5G SA', 'CUCC 5G SA');
    const isWarn = state.airplaneMode || !state.cellularData || config.portalPending;

    let conclText = L(`已联网 · ${carrierName}`, `Online · ${carrierName}`);
    if (state.airplaneMode) {
      conclText = L('飞行模式已开启 · 射频静默', 'Airplane Mode · RF Muted');
    } else if (!state.cellularData && !wispActive) {
      conclText = L('蜂窝数据已暂停', '5G Data Paused');
    } else if (config.portalPending) {
      conclText = L('Portal 待认证 · 5G 在线', 'Portal Auth Needed');
    } else if (wispActive) {
      conclText = L('Smart WISP 中继 · 5G 热备', 'Smart WISP · 5G Standby');
    }

    const rfMuted = state.airplaneMode || !state.cellularData;
    const dlRate = formatRateParts(state.downMbps);
    const ulRate = formatRateParts(state.upMbps);
    const quota = formatQuotaParts(68.2, 300);

    return `
      <div class="home-concl">
        <div class="home-concl-left">
          <i class="${isWarn ? 'dot-warn' : 'dot-live'} fg-sharp"></i>
          <span>${conclText}</span>
        </div>
        <span class="num muted home-concl-tag">${config.hstActive ? L('HST 激活', 'HST Active') : 'IPAv5.5'}</span>
      </div>

      <div class="s-card home-hero">
        <div class="hero-rf-top">
          <strong class="hero-band num">${rfMuted ? 'RF OFF' : 'n78 + n41 · 2CC'}</strong>
          <span class="hero-rf-pills num">RSRP -82 · SINR 18.4</span>
        </div>

        <div class="hero-rates">
          <div class="rate-box">
            <div class="rate-lbl"><span>↓ ${L('下行速率', 'Download')}</span><span class="accent">5G</span></div>
            <div class="rate-val"><b class="num accent">${rfMuted ? '0.0' : dlRate.val}</b><em>${dlRate.unit}</em></div>
          </div>
          <div class="rate-box">
            <div class="rate-lbl"><span>↑ ${L('上行速率', 'Upload')}</span><span class="ok">UL</span></div>
            <div class="rate-val"><b class="num ok">${rfMuted ? '0.0' : ulRate.val}</b><em>${ulRate.unit}</em></div>
          </div>
        </div>

        <div class="hero-wave-wrap">
          ${buildDualWaveformSvg(276, 74, state.waveTick)}
          <div class="hero-wave-foot num">
            <span>${L('PCI 412 · QMAPv5 硬卸载', 'QMAPv5 Offload')}</span>
            <span>${L('延迟 19 ms', 'Ping 19ms')}</span>
          </div>
        </div>
      </div>

      <div class="bento-3">
        <button type="button" class="s-tap bento-tile" data-goto-page="cellular">
          <div class="bento-top">
            <div class="bento-ring">${buildRingSvg(23, '23%', 'accent', 34, 3.5)}</div>
            <span class="bento-sub">${L('月度', 'Plan')}</span>
          </div>
          <div>
            <div class="bento-main num">${quota.used}<span class="bento-sub">${quota.limit}</span></div>
            <div class="bento-name">${L('月流量配额', 'Quota')}</div>
          </div>
        </button>

        <button type="button" class="s-tap bento-tile" data-goto-page="wifi">
          <div class="bento-top">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-devices"></use></svg>
            <span class="bento-sub num">${L('6G·USB', 'Online')}</span>
          </div>
          <div>
            <div class="bento-main num">${L('4 台', '4')}</div>
            <div class="bento-name">${L('在线终端', 'Clients')}</div>
          </div>
        </button>

        <button type="button" class="s-tap bento-tile" data-goto-page="power">
          <div class="bento-top">
            <svg class="icon ${isBypass ? 'ok' : 'accent'} fg-sharp" aria-hidden="true"><use href="${isBypass ? '#i-bypass' : '#i-bolt'}"></use></svg>
            <span class="bento-sub num">${L('35.2°C', 'Power')}</span>
          </div>
          <div>
            <div class="bento-main num">80%</div>
            <div class="bento-name">${isBypass ? L('0mA 真旁路', '0mA Bypass') : L('快充补电', 'PD Fast')}</div>
          </div>
        </button>
      </div>`;
  }

  function renderCellularPage() {
    const showSim = hasTile('cellular', 'sim-switch', 'sim');
    const showHst = hasTile('cellular', 'hst-toggle', 'hst');
    const showBands = hasTile('cellular', 'band-preset', 'bands', 'band');

    const blocks = [];
    if (showSim) {
      blocks.push(
        state.simRollbackSec > 0
          ? `<div class="rollback-bar">
              <span>${L('S' + config.simSlot + ' 驻网巡检', 'S' + config.simSlot + ' check')} <b class="num">${state.simRollbackSec}s</b> ${L('无网回退', 'rollback')}</span>
              <button type="button" class="s-tap is-warn rollback-mini-btn" data-act="sim-rollback-now">${L('立即回退', 'Revert')}</button>
            </div>`
          : `<div class="sim-grid">
              <button type="button" class="s-tap sim-btn ${config.simSlot === 1 ? 'is-on' : ''}" data-act="switch-sim" data-slot="1">
                <div class="sim-btn-top"><span>${L('SIM 1 外置卡', 'SIM 1 Nano')}</span><span class="sim-tag">${
                  config.simSlot === 1 ? L('在网', 'Active') : L('切卡', 'Switch')
                }</span></div>
                <div class="sim-sub">${L('中国移动 5G · Nano', 'CMCC 5G · External')}</div>
              </button>
              <button type="button" class="s-tap sim-btn ${config.simSlot === 2 ? 'is-on' : ''}" data-act="switch-sim" data-slot="2">
                <div class="sim-btn-top"><span>${L('SIM 2 贴片卡', 'SIM 2 Embed')}</span><span class="sim-tag">${
                  config.simSlot === 2 ? L('在网', 'Active') : L('待命', 'Standby')
                }</span></div>
                <div class="sim-sub">${L('中国联通 5G · 内置', 'CUCC 5G · Embedded')}</div>
              </button>
            </div>`
      );
    }

    if (showHst) {
      blocks.push(`
        <button type="button" class="s-tap row-tile ${config.hstActive ? 'is-on' : ''}" data-act="toggle-hst">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-train"></use></svg>
            <div>
              <span class="row-tile-title">${L('高铁主动增强 (qms)', 'HST Mobility Boost')}</span>
              <span class="row-tile-sub">${L('15s 快速回 5G · 多普勒补偿', '15s 5G reselect · Doppler')}</span>
            </div>
          </div>
          <span class="state-pill">${config.hstActive ? L('已开启', 'On') : L('已关闭', 'Off')}</span>
        </button>`);
    }

    if (showBands) {
      blocks.push(`
        <div class="s-card preset-box">
          <div class="preset-lbl">
            <span>${L('快捷锁频预设 (掩码读回)', 'Band Lock (Readback)')}</span>
            <span class="ok num">${L('● n78 在用', '● n78 Active')}</span>
          </div>
          <div class="preset-row preset-row-4">
            <button type="button" class="s-tap preset-pill ${state.bandPreset === 'auto' ? 'is-on' : ''}" data-act="band-preset" data-preset="auto">
              <span>${L('自动', 'Auto')}</span><small>SA+NSA</small>
            </button>
            <button type="button" class="s-tap preset-pill ${state.bandPreset === 'n78' ? 'is-on' : ''}" data-act="band-preset" data-preset="n78">
              <span>${L('锁 n78', 'n78 Only')}</span><small>3.5G</small>
            </button>
            <button type="button" class="s-tap preset-pill ${state.bandPreset === 'n78-n41' ? 'is-on' : ''}" data-act="band-preset" data-preset="n78-n41">
              <span>n78+n41</span><small>2CC</small>
            </button>
            <button type="button" class="s-tap preset-pill ${state.bandPreset === 'hst-low' ? 'is-on' : ''}" data-act="band-preset" data-preset="hst-low">
              <span>${L('低频', 'n28 Low')}</span><small>700M</small>
            </button>
          </div>
        </div>`);
    }

    if (showSim) {
      blocks.push(`
        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="cellular-sim">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码配置 APN / 双卡策略 (#sim)', 'Scan for APN & Dual SIM (#sim)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`);
    }

    return `
      <div class="dom-head">
        <h1 class="dom-title">${L('蜂窝与双卡', 'Cellular & SIM')}</h1>
        <span class="dom-meta num">n78+n41 · -82 dBm</span>
      </div>

      <div class="dom-stack">
        ${blocks.length ? blocks.join('') : renderEmptyTilesCard()}
      </div>`;
  }

  function renderWifiPage() {
    const wispMeta =
      state.wispState === 'portal'
        ? {
            cls: 'is-warn',
            pill: L('Portal 待认证', 'Portal Auth'),
            sub: L('酒店热点需认证 · 保 5G 不断网', 'Captive portal · 5G kept live')
          }
        : state.wispState === 'connected'
        ? {
            cls: 'is-ok',
            pill: L('已中继', 'Relaying'),
            sub: L('Office-5G 正常 · 省蜂窝流量', 'Office-5G active · Saving data')
          }
        : {
            cls: '',
            pill: L('待命回退', 'Standby'),
            sub: L('无可用上游 · 5G SA 直连', 'No upstream · Direct 5G SA')
          };

    const showTriBand = hasTile('wifi', 'tri-band', 'bands');
    const showWisp = hasTile('wifi', 'wisp-tile', 'wisp');
    const showQr = hasTile('wifi', 'wifi-qr', 'qr');

    const blocks = [];
    if (showTriBand) {
      blocks.push(`
        <div class="band-grid">
          <button type="button" class="s-tap band-tile ${state.bandsOn.b24 ? 'is-on' : ''}" data-act="toggle-band" data-band="b24">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-wifi"></use></svg>
            <div>
              <div class="band-freq num">2.4 GHz</div>
              <div class="band-spec">${L('远距兼容', 'Long Range')}</div>
            </div>
            <div class="band-state">${state.bandsOn.b24 ? L('已开启', 'On') : L('已关闭', 'Off')}</div>
          </button>

          <button type="button" class="s-tap band-tile ${state.bandsOn.b5 ? 'is-on' : ''}" data-act="toggle-band" data-band="b5">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-wifi"></use></svg>
            <div>
              <div class="band-freq num">5 GHz</div>
              <div class="band-spec">160 MHz</div>
            </div>
            <div class="band-state">${state.bandsOn.b5 ? L('已开启', 'On') : L('已关闭', 'Off')}</div>
          </button>

          <button type="button" class="s-tap band-tile ${state.bandsOn.b6 ? 'is-on' : ''}" data-act="toggle-band" data-band="b6">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-wifi"></use></svg>
            <div>
              <div class="band-freq num">6 GHz</div>
              <div class="band-spec">320MHz EHT</div>
            </div>
            <div class="band-state">${state.bandsOn.b6 ? L('已开启', 'On') : L('已关闭', 'Off')}</div>
          </button>
        </div>`);
    }

    if (showWisp) {
      blocks.push(`
        <button type="button" class="s-tap row-tile ${wispMeta.cls}" data-act="cycle-wisp" style="height:58px">
          <div class="row-tile-left">
            <svg class="icon ${state.wispState === 'portal' ? 'warn' : 'accent'} fg-sharp" aria-hidden="true"><use href="#i-globe"></use></svg>
            <div>
              <span class="row-tile-title">${L('Smart WISP 智能中继', 'Smart WISP Relay')}</span>
              <span class="row-tile-sub">${wispMeta.sub}</span>
            </div>
          </div>
          <span class="state-pill">${wispMeta.pill}</span>
        </button>`);
    }

    /* Real Hardware NFC Tap-to-Join Card */
    blocks.push(`
      <button type="button" class="s-tap row-tile ${state.nfcEnabled ? 'is-ok' : ''}" data-act="toggle-nfc" style="height:50px">
        <div class="row-tile-left">
          <svg class="icon ${state.nfcEnabled ? 'ok' : 'accent'} fg-sharp" aria-hidden="true"><use href="#i-devices"></use></svg>
          <div>
            <span class="row-tile-title">${L('NFC 一碰即连 Wi-Fi', 'NFC Tap-to-Join')}</span>
            <span class="row-tile-sub">${
              state.nfcEnabled
                ? L('碰触机背即可免密配网', 'Tap back of device to join')
                : L('近场配网标签已关闭', 'NFC tag sharing disabled')
            }</span>
          </div>
        </div>
        <span class="state-pill">${state.nfcEnabled ? L('已开启', 'On') : L('已关闭', 'Off')}</span>
      </button>`);

    if (showQr) {
      blocks.push(`
        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="wifi-main">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('Wi-Fi 二维码与改密 (#main)', 'Wi-Fi QR · Scan or Password')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`);
    }

    return `
      <div class="dom-head">
        <h1 class="dom-title">${L('无线连接', 'Wi-Fi 7 & WISP')}</h1>
        <span class="dom-meta num">${L('WCN7851 · 双 MAC 并发', 'WCN7851 · Dual-MAC')}</span>
      </div>

      <div class="dom-stack">
        ${blocks.length ? blocks.join('') : renderEmptyTilesCard()}
      </div>`;
  }

  function renderPowerPage() {
    const isBypass = config.bypassVerified && (config.chargeMode === 'limit80' || config.chargeMode === 'storage');
    const pmicText = isBypass
      ? L('PMIC restrict_chg=1 · 实测 0 mA 零循环', '0mA Bypass Verified · restrict_chg=1')
      : config.chargeMode === 'slow'
      ? L('温控阶梯限流 · 实测 +480 mA 低温慢充', 'Thermal Slow Charge · +480 mA')
      : L('PMIC 快充导通 · 实测 +1820 mA (9.1W)', 'PD Fast Charge · +1820 mA (9.1W)');

    const showMode = hasTile('power', 'chg-mode', 'mode', 'modes', 'pmic');
    const showOtg = hasTile('power', 'otg-tile', 'otg');
    const showCurve = hasTile('power', 'bat-24h', 'curve', 'spark24');

    const blocks = [];
    if (showMode) {
      blocks.push(`
        <div class="s-card pmic-strip">
          <svg class="icon icon-sm ${isBypass ? 'ok' : 'accent'} fg-sharp" aria-hidden="true"><use href="${isBypass ? '#i-bypass' : '#i-bolt'}"></use></svg>
          <span class="num">${pmicText}</span>
        </div>

        <div class="mode-grid-4">
          <button type="button" class="s-tap mode-btn ${config.chargeMode === 'full' ? 'is-on' : ''}" data-act="charge-mode" data-mode="full">
            <span>${L('满充 100%', 'Full 100%')}</span><small class="num muted">${L('出行', 'Max')}</small>
          </button>
          <button type="button" class="s-tap mode-btn ${config.chargeMode === 'limit80' ? 'is-ok' : ''}" data-act="charge-mode" data-mode="limit80">
            <span>${L('80% 旁路上限', '80% Limit')}</span><small class="num">0mA</small>
          </button>
          <button type="button" class="s-tap mode-btn ${config.chargeMode === 'storage' ? 'is-ok' : ''}" data-act="charge-mode" data-mode="storage">
            <span>${L('50-60% 养护', '50% Store')}</span><small class="num">${L('长期', 'Desk')}</small>
          </button>
          <button type="button" class="s-tap mode-btn ${config.chargeMode === 'slow' ? 'is-on' : ''}" data-act="charge-mode" data-mode="slow">
            <span>${L('低温慢充', 'Slow Night')}</span><small class="num muted">${L('静音', 'Cool')}</small>
          </button>
        </div>`);
    }

    if (showOtg) {
      blocks.push(`
        <button type="button" class="s-tap row-tile ${state.otgOn ? 'is-on' : ''}" data-act="toggle-otg" style="height:48px">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-bolt"></use></svg>
            <span class="row-tile-title">${L('OTG 18W 反向快充', 'OTG 18W Reverse')}</span>
          </div>
          <span class="state-pill">${state.otgOn ? L('供电中', 'Active') : L('已关闭', 'Off')}</span>
        </button>`);
    }

    if (showCurve) {
      blocks.push(`
        <div class="s-card spark24-card">
          <div class="spark24-head">
            <span>${L('24h 电量与温度趋势', '24h SOC & Temp Trend')}</span>
            <span class="num">80% · 35.2°C</span>
          </div>
          ${build24hBatterySparkSvg()}
        </div>`);
    }

    return `
      <div class="dom-head">
        <h1 class="dom-title">${L('电池与供电', 'Battery & Power')}</h1>
        <span class="dom-meta num">${L('SOH 99% · 12 循环', 'SOH 99% · 12 Cycles')}</span>
      </div>

      <div class="dom-stack">
        ${blocks.length ? blocks.join('') : renderEmptyTilesCard()}
      </div>`;
  }

  function renderCommsPage() {
    const showSms = hasTile('comms', 'sms-otp', 'sms');
    const showVm = hasTile('comms', 'vm-badge', 'voicemail', 'call');

    const blocks = [];
    if (showSms) {
      blocks.push(`
        <div class="s-card sms-card">
          <div class="sms-top">
            <span class="num">${L('10690086 · 铁路客票', '10690086 · Rail Ticketing')}</span>
            <span class="${state.otpRead ? 'muted' : 'accent'}">${state.otpRead ? L('已读', 'Read') : L('● 新验证码', '● New OTP')}</span>
          </div>
          <div class="sms-body">${L(
            '【铁路出行】验证码 839204，5分钟内有效。G12次列车8A检票口。',
            '[Rail] Code 839204, valid 5m. Train G12 Gate 8A.'
          )}</div>
          <button type="button" class="s-tap otp-btn" data-act="ack-otp">
            <span class="otp-code num">839204</span>
            <span class="otp-act">${state.otpRead ? L('已标记已读 ✓', 'Marked read ✓') : L('轻触标记已读', 'Tap to mark read')}</span>
          </button>
        </div>`);
    }

    if (showVm) {
      blocks.push(`
        <button type="button" class="s-tap row-tile is-warn" data-act="open-qr" data-qr-kind="comms-voicemail">
          <div class="row-tile-left">
            <svg class="icon warn fg-sharp" aria-hidden="true"><use href="#i-voicemail"></use></svg>
            <div>
              <span class="row-tile-title">${L('VoNR 通话与自动答录', 'VoNR Call & Voicemail')}</span>
              <span class="row-tile-sub num">${L('138 •••• 6020 · 18 秒', '138 •••• 6020 · 18s VM')}</span>
            </div>
          </div>
          <span class="state-pill num">${L(`${state.voicemailCount} 条语音留言`, `${state.voicemailCount} Voicemail`)}</span>
        </button>`);
    }

    if (showSms) {
      blocks.push(`
        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="comms">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码网页通话与短信 (#calls)', 'HTTPS WebRTC Call & SMS (#calls)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`);
    }

    return `
      <div class="dom-head">
        <h1 class="dom-title">${L('通话与消息', 'Calls & SMS')}</h1>
        <span class="dom-meta">${L('5G VoNR 已注册', '5G VoNR Ready')}</span>
      </div>

      <div class="dom-stack">
        ${blocks.length ? blocks.join('') : renderEmptyTilesCard()}
      </div>`;
  }

  function renderCccEmblemSvg(cls) {
    return `<svg class="${cls} fg-sharp" viewBox="0 0 120 72" aria-hidden="true">
      <ellipse cx="60" cy="36" rx="55" ry="32" fill="#ffffff" stroke="#0b1218" stroke-width="4.2"/>
      <path d="M40.6 25.4 A9.8 14.8 0 1 0 40.6 46.6" fill="none" stroke="#0b1218" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M67.1 25.4 A9.8 14.8 0 1 0 67.1 46.6" fill="none" stroke="#0b1218" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M93.6 25.4 A9.8 14.8 0 1 0 93.6 46.6" fill="none" stroke="#0b1218" stroke-width="4.8" stroke-linecap="round"/>
    </svg>`;
  }

  function renderSystemPage() {
    const pct = Math.max(8, Math.min(100, state.speedProgress));
    const arcLen = 126;
    const fillLen = (pct / 100) * arcLen;

    const showSpeed = hasTile('system', 'direct-speed', 'speedtest');
    const showOta = hasTile('system', 'ota-revert', 'ota', 'power');

    const dlSpeed = formatRateParts(state.speedDown);
    const ulSpeed = formatRateParts(state.speedUp);
    const ulSummary =
      config.units === 'binary'
        ? `↑ ${ulSpeed.val} MiB/s · ${state.speedPing}ms · -82dBm`
        : `↑ ${ulSpeed.val}M · ${state.speedPing} ms · -82dBm`;

    const blocks = [];
    if (showSpeed) {
      blocks.push(`
        <div class="s-card speed-card">
          <div class="speed-top">
            <span>${L('rmnet_data0 蜂窝真直连测速', 'rmnet_data0 Direct speedtest')}</span>
            <span class="num accent">n78 PCI 412</span>
          </div>

          <div class="speed-gauge-row">
            <svg class="speed-arc-svg fg-sharp" viewBox="0 0 100 66" aria-hidden="true">
              <path d="M10 56 A 40 40 0 0 1 90 56" fill="none" stroke="var(--scr-line)" stroke-width="8" stroke-linecap="round"/>
              <path d="M10 56 A 40 40 0 0 1 90 56" fill="none" stroke="var(--scr-accent)" stroke-width="8" stroke-linecap="round"
                stroke-dasharray="${fillLen.toFixed(1)} ${arcLen}"/>
            </svg>
            <div class="speed-nums">
              <div><b class="num">${dlSpeed.val}</b><span>${dlSpeed.shortUnit}</span></div>
              <div class="speed-sub num">${ulSummary}</div>
            </div>
          </div>

          <button type="button" class="s-tap ${state.speedTesting ? 'is-on' : 'is-solid'} speed-run-btn" data-act="run-speedtest">
            <svg class="icon icon-sm fg-sharp" aria-hidden="true"><use href="#i-gauge"></use></svg>
            <span>${state.speedTesting ? L('正在直连测速…', 'Testing…') : L('点击开始真直连测速', 'Start Test')}</span>
          </button>
        </div>`);
    }

    if (showOta) {
      blocks.push(`
        <button type="button" class="s-tap row-tile" data-act="ask-ota-rollback" style="height:44px">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-undo"></use></svg>
            <div>
              <span class="row-tile-title">${L('OTA 秒回退上一版', 'Instant OTA Rollback')}</span>
              <span class="row-tile-sub num">versions/B → versions/A</span>
            </div>
          </div>
          <span class="state-pill">${L('秒切换', 'Atomic')}</span>
        </button>

        <button type="button" class="s-tap row-tile" data-act="ask-return-stock" style="height:44px">
          <div class="row-tile-left">
            <svg class="icon ok fg-sharp" aria-hidden="true"><use href="#i-shield"></use></svg>
            <div>
              <span class="row-tile-title">${L('准备切回原厂 (P=A)', 'Stock Prep (P=A)')}</span>
              <span class="row-tile-sub">${L('还原语音 NV 与供电 · 宿主机切槽', 'Restore voice NV · Host switches')}</span>
            </div>
          </div>
          <span class="state-pill num">P=A</span>
        </button>`);
    }
    if (showSpeed || showOta) {
      blocks.push(`
        <div class="sys-row-2">
          <button type="button" class="s-tap sys-btn" data-act="ask-reboot">
            <svg class="icon icon-sm warn fg-sharp" aria-hidden="true"><use href="#i-refresh"></use></svg>
            <span>${L('重启设备', 'Reboot')}</span>
          </button>
          <button type="button" class="s-tap sys-btn" data-act="ask-poweroff">
            <svg class="icon icon-sm danger fg-sharp" aria-hidden="true"><use href="#i-power"></use></svg>
            <span>${L('关闭设备', 'Power Off')}</span>
          </button>
        </div>`);
    }

    const cccBtnHtml = `
      <button type="button" class="s-tap row-tile ccc-entry-tile" data-act="open-ccc">
        <div class="row-tile-left">
          ${renderCccEmblemSvg('ccc-mini-svg')}
          <div>
            <span class="row-tile-title">${L('3C 认证与电子铭牌', 'CCC Regulatory Plate')}</span>
          </div>
        </div>
        <span class="state-pill num">38.32Wh</span>
      </button>`;

    return `
      <div class="dom-head">
        <h1 class="dom-title">${L('系统与测速', 'System & Speedtest')}</h1>
        <span class="dom-meta num">${L('C=B Trial · :2222 在线', 'Slot C=B (trial)')}</span>
      </div>

      <div class="dom-stack dom-stack-tight">
        ${blocks.length ? `${blocks.join('')}${cccBtnHtml}` : `${renderEmptyTilesCard()}${cccBtnHtml}`}
      </div>`;
  }

  function getPluginTabLabel(id, count) {
    const proxyName = config.openclashOnly ? 'OpenClash' : 'Mihomo';
    if (count >= 5) {
      switch (id) {
        case 'mihomo':
          return L('代理', 'Proxy');
        case 'adblock':
          return L('去广告', 'AdBlk');
        case 'arcade':
          return L('游戏', 'Game');
        case 'tailscale':
          return L('组网', 'Mesh');
        case 'lpac':
          return 'eSIM';
        case 'antitheft':
          return L('防丢', 'Lost');
        default:
          return id;
      }
    }
    if (count === 4) {
      switch (id) {
        case 'mihomo':
          return config.openclashOnly ? 'Clash' : 'Mihomo';
        case 'adblock':
          return 'AdBlock';
        case 'arcade':
          return L('游戏厅', 'Arcade');
        case 'tailscale':
          return L('组网', 'Mesh');
        case 'lpac':
          return 'eSIM';
        case 'antitheft':
          return L('防丢', 'Lost');
        default:
          return id;
      }
    }
    switch (id) {
      case 'mihomo':
        return proxyName;
      case 'adblock':
        return 'AdBlock';
      case 'arcade':
        return L('游戏厅', 'Arcade');
      case 'tailscale':
        return 'Tailscale';
      case 'lpac':
        return L('eSIM 切网', 'lpac eSIM');
      case 'antitheft':
        return L('防丢定位', 'Locator');
      default:
        return id;
    }
  }

  function renderPluginsPage() {
    const installed = getInstalledScreenPlugins();

    if (config.pluginHubEnabled === false) {
      return `
        <div class="dom-head">
          <h1 class="dom-title">${L('插件中心', 'Plugin Hub')}</h1>
          <span class="dom-meta num">${L('已关闭', 'Hidden')}</span>
        </div>
        <div class="dom-stack">
          <div class="s-card dom-empty-card">
            <svg class="icon muted fg-sharp" aria-hidden="true"><use href="#i-package"></use></svg>
            <span>${L(
              'P 插件页开关已关闭 · 打开「显示 P 独立插件卡片页」后在实体屏末尾生效',
              'Plugin Page P is disabled · Turn on "Show P Plugin Applet Page" to display it'
            )}</span>
          </div>
        </div>`;
    }

    if (installed.length === 0) {
      return `
        <div class="dom-head">
          <h1 class="dom-title">${L('插件中心', 'Plugin Hub')}</h1>
          <span class="dom-meta num">${L('0 个已装', '0 Installed')}</span>
        </div>
        <div class="dom-stack">
          <div class="s-card dom-empty-card">
            <svg class="icon muted fg-sharp" aria-hidden="true"><use href="#i-package"></use></svg>
            <span>${L(
              '暂无已装小屏插件 · 实体屏自动隐藏空白 P 页，请前往 Web 插件商店安装',
              'No screen plugins installed · Physical screen hides empty P page until installed via Web Store'
            )}</span>
          </div>
          <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="plugins-store">
            <span class="qr-relay-left">
              <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
              <span>${L('扫码前往 Web 插件商店 (#store)', 'Scan to Open Web Store (#store)')}</span>
            </span>
            <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
          </button>
        </div>`;
    }

    const tab = installed.includes(state.pluginTab) ? state.pluginTab : installed[0];
    state.pluginTab = tab;
    let bodyHtml = '';

    if (tab === 'adblock') {
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="row-tile-title">${L('AdBlock 去广告 (NXDOMAIN)', 'AdBlock DNS (NXDOMAIN)')}</div>
            <div class="row-tile-sub">${L('零内存开销 · 支付/微信白名单', 'Zero-RAM · App Allowlist')}</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div class="ad-count num">1,482</div>
            <div class="row-tile-sub">${L('今日拦截', '24h Blocked')}</div>
          </div>
        </div>

        <div class="mode-grid-4">
          <button type="button" class="s-tap mode-btn ${state.adblockState === 'run' ? 'is-ok' : ''}" data-act="adblock-mode" data-mode="run">
            <span>${L('运行中', 'Active')}</span><small class="ok">${L('守护', 'Live')}</small>
          </button>
          <button type="button" class="s-tap mode-btn ${state.adblockState === '10m' ? 'is-warn' : ''}" data-act="adblock-mode" data-mode="10m">
            <span>${L('暂停 10m', '10m')}</span><small class="muted">${L('排障', 'Pause')}</small>
          </button>
          <button type="button" class="s-tap mode-btn ${state.adblockState === '1h' ? 'is-warn' : ''}" data-act="adblock-mode" data-mode="1h">
            <span>${L('暂停 1h', '1h')}</span><small class="muted">${L('临时', 'Pause')}</small>
          </button>
          <button type="button" class="s-tap mode-btn ${state.adblockState === 'morning' ? 'is-warn' : ''}" data-act="adblock-mode" data-mode="morning">
            <span>${L('至明早', 'Until 7AM')}</span><small class="muted">07:00</small>
          </button>
        </div>

        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="adblock">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码管理白名单 (#installed)', 'Scan for Allowlist (#installed)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`;
    } else if (tab === 'arcade') {
      const recEntries = ARCADE_GAMES.filter((g) => getArcadeBest(g.id) > 0).length;
      const arcSub = recEntries > 0
        ? L(`已创纪录 ${recEntries}/9 款 · 长按顶栏 0.6s 退出`, `${recEntries}/9 Records · Hold top bar 0.6s exit`)
        : L('本地街机就绪 · 长按顶栏 0.6s 退出', 'Ready · Hold top bar 0.6s exit');
      const isMoveGame = (gid) => gid === 'klotski' || gid === 'puzzle15';
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="arcade-badge">${L('canvas_applet · 60FPS 独立沙盒', 'canvas_applet · 60fps Sandbox')}</div>
            <div class="row-tile-title">${L('Pocket Arcade 9 合 1', 'Pocket Arcade 9-in-1')}</div>
            <div class="row-tile-sub num">${arcSub}</div>
          </div>
          <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-gamepad"></use></svg>
        </div>

        <div class="arcade-grid-9">
          ${ARCADE_GAMES.map((gm) => {
            const rv = getArcadeBest(gm.id);
            const recHtml = rv > 0
              ? `<span class="arcade-cell-rec num">${isMoveGame(gm.id) ? `${rv}${L('步', 'mv')}` : rv}</span>`
              : '';
            return `
            <button type="button" class="s-tap arcade-cell-btn" data-act="launch-game" data-game="${gm.id}">
              <span>${L(gm.zh, gm.en)}</span>${recHtml}
            </button>`;
          }).join('')}
        </div>

        <button type="button" class="s-tap arcade-cta-btn" data-act="launch-game" data-game="snake">
          <svg class="icon icon-sm fg-sharp" aria-hidden="true"><use href="#i-gamepad"></use></svg>
          <span>${L('启动 Pocket Arcade', 'Launch Pocket Arcade')}</span>
        </button>`;
    } else if (tab === 'imei-repair') {
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="row-tile-title">${L('IMEI 合规修复', 'IMEI Compliance')}</div>
            <div class="row-tile-sub">${L('仅限合法维修 · NV550 保护', 'Authorized repair · NV550 Guard')}</div>
          </div>
          <span class="state-pill num">QR Relay</span>
        </div>
        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="imei-repair">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码去网页端 (#plugins)', 'Open Web QR (#plugins)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`;
    } else if (tab === 'tailscale') {
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="row-tile-title">${L('Tailscale 异地组网', 'Tailscale Mesh VPN')}</div>
            <div class="row-tile-sub num">100.101.42.8 · Direct P2P</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            <div class="ad-count num">${state.tailscaleOn ? '3' : '0'}</div>
            <div class="row-tile-sub">${L('在线节点', 'Peers')}</div>
          </div>
        </div>

        <div class="sys-row-2">
          <button type="button" class="s-tap sys-btn ${state.tailscaleOn ? 'is-ok' : ''}" data-act="toggle-tailscale">
            <span>${state.tailscaleOn ? L('● 组网已连', '● Connected') : L('○ 组网停用', '○ Stopped')}</span>
          </button>
          <button type="button" class="s-tap sys-btn ${state.tailscaleSubnet ? 'is-on' : ''}" data-act="toggle-ts-subnet">
            <span>${state.tailscaleSubnet ? L('子网通告：开', 'Subnet: On') : L('子网通告：关', 'Subnet: Off')}</span>
          </button>
        </div>

        <div class="s-card pmic-strip">
          <svg class="icon icon-sm ok fg-sharp" aria-hidden="true"><use href="#i-globe"></use></svg>
          <span class="num">${L('WireGuard 直连 · DERP 东京热备 14ms', 'WireGuard P2P · DERP Tokyo 14ms')}</span>
        </div>

        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="tailscale">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码配置子网路由 (#installed)', 'Scan for Mesh Settings (#installed)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`;
    } else if (tab === 'lpac') {
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="row-tile-title">${L('lpac eSIM 与分身卡助手', 'lpac eSIM & Multi-IMSI')}</div>
            <div class="row-tile-sub num">${L('QMI UIM APDU · PIN1 余 3 次正常', 'QMI UIM APDU · PIN1 3/3 Safe')}</div>
          </div>
          <span class="state-pill num">9eSIM</span>
        </div>

        <button type="button" class="s-tap row-tile ${state.lpacProfile === 'esim1' ? 'is-ok' : ''}" data-act="lpac-profile" data-profile="esim1" style="height:50px">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-sim"></use></svg>
            <div>
              <span class="row-tile-title">${L('Profile 1 · 香港漫游 5G', 'Profile 1 · HK Roam 5G')}</span>
              <span class="row-tile-sub num">ICCID 89852 •••• 0194</span>
            </div>
          </div>
          <span class="state-pill">${state.lpacProfile === 'esim1' ? L('使用中', 'Active') : L('启用', 'Enable')}</span>
        </button>

        <button type="button" class="s-tap row-tile ${state.lpacProfile === 'esim2' ? 'is-ok' : ''}" data-act="lpac-profile" data-profile="esim2" style="height:50px">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-sim"></use></svg>
            <div>
              <span class="row-tile-title">${L('Profile 2 · 日本 Docomo', 'Profile 2 · JP Docomo')}</span>
              <span class="row-tile-sub num">ICCID 89811 •••• 4420</span>
            </div>
          </div>
          <span class="state-pill">${state.lpacProfile === 'esim2' ? L('使用中', 'Active') : L('启用', 'Enable')}</span>
        </button>

        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="lpac">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码下发激活码 (#installed)', 'Scan to Add eSIM LPA (#installed)')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`;
    } else if (tab === 'antitheft') {
      bodyHtml = `
        <div class="s-card ad-hero">
          <div>
            <div class="row-tile-title">${L('本地防丢卡与自托管定位', 'Self-Hosted Lost Card')}</div>
            <div class="row-tile-sub">${L('零第三方云端 · 加密推送自有端', 'Zero cloud · Encrypted Webhook')}</div>
          </div>
          <span class="state-pill num">Local</span>
        </div>

        <button type="button" class="s-tap row-tile ${state.locatorPushOn ? 'is-ok' : ''}" data-act="toggle-antitheft">
          <div class="row-tile-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-shield"></use></svg>
            <div>
              <span class="row-tile-title">${L('基站 Cell-ID 加密推送', 'Encrypted Cell-ID Push')}</span>
              <span class="row-tile-sub">Bark / Telegram / Webhook</span>
            </div>
          </div>
          <span class="state-pill">${state.locatorPushOn ? L('已开启', 'On') : L('已关闭', 'Off')}</span>
        </button>

        <button type="button" class="s-tap qr-relay-btn" data-act="open-qr" data-qr-kind="lost-card">
          <span class="qr-relay-left">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('展示机主失物招领二维码', 'Show Lost & Found QR Card')}</span>
          </span>
          <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
        </button>`;
    } else {
      const bfsGroups = [
        { k: 'proxy', n: L('主力节点', 'Proxy') },
        { k: 'ai', n: 'AI' },
        { k: 'media', n: L('流媒体', 'Media') }
      ];
      const regions = [
        { k: 'HK', n: L('港', 'HK') },
        { k: 'TW', n: L('台', 'TW') },
        { k: 'JP', n: L('日', 'JP') },
        { k: 'SG', n: L('新', 'SG') },
        { k: 'US', n: L('美', 'US') }
      ];
      const modes = [
        { k: 'rule', n: L('规则', 'Rule') },
        { k: 'global', n: L('全局', 'Global') },
        { k: 'direct', n: L('直连', 'Direct') }
      ];
      const nodes = MIHOMO_NODES[state.mihomoRegion] || MIHOMO_NODES.HK;

      bodyHtml = `
        <div class="mihomo-mode-row">
          <button type="button" class="s-tap mihomo-power-pill ${state.mihomoOn ? 'is-ok' : ''}" data-act="toggle-mihomo">
            <span>${state.mihomoOn ? L('● 运行', '● On') : L('○ 停用', '○ Off')}</span>
          </button>
          ${modes
            .map(
              (m) =>
                `<button type="button" class="s-tap mihomo-mode-pill ${
                  state.mihomoOn && state.mihomoMode === m.k ? 'is-on' : ''
                }" data-act="mihomo-mode" data-mode="${m.k}">${m.n}</button>`
            )
            .join('')}
        </div>

        <div class="mihomo-group-row">
          <span class="mihomo-bfs-lbl num">BFS</span>
          ${bfsGroups
            .map(
              (g) =>
                `<button type="button" class="s-tap mihomo-group-pill ${
                  state.mihomoGroup === g.k ? 'is-on' : ''
                }" data-act="mihomo-group" data-group="${g.k}">${g.n}</button>`
            )
            .join('')}
        </div>

        <div class="region-row">
          ${regions
            .map(
              (r) =>
                `<button type="button" class="s-tap region-pill ${state.mihomoRegion === r.k ? 'is-on' : ''}" data-act="mihomo-region" data-region="${r.k}">${r.n}</button>`
            )
            .join('')}
        </div>

        <div class="node-list">
          ${nodes
            .map((nd) => {
              const delayStr = nd.hist
                ? `${nd.ms} ms ${L('[历史]', '[Cached]')}`
                : `${nd.ms} ms`;
              return `
                <button type="button" class="s-tap node-btn ${state.mihomoNode === nd.id ? 'is-on' : ''}" data-act="mihomo-node" data-node="${nd.id}">
                  <span class="num">${nd.name}</span>
                  <span class="num ${nd.hist ? 'warn' : 'ok'}">${delayStr}</span>
                </button>`;
            })
            .join('')}
        </div>

        <div class="plug-foot-row">
          <button type="button" class="s-tap plug-foot-btn ${state.mihomoTesting ? 'is-on' : ''}" data-act="mihomo-latency">
            <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-gauge"></use></svg>
            <span>${state.mihomoTesting ? L('测速中…', 'Testing…') : L('节点测速', 'Test Latency')}</span>
          </button>
          <button type="button" class="s-tap plug-foot-btn" data-act="open-qr" data-qr-kind="mihomo-sub">
            <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
            <span>${L('扫码订阅', 'Scan Sub')}</span>
          </button>
        </div>`;
    }

    const tabsHtml = installed
      .map(
        (id) =>
          `<button type="button" class="s-tap plug-tab ${tab === id ? 'is-on' : ''}" data-act="plug-tab" data-tab="${id}">${getPluginTabLabel(
            id,
            installed.length
          )}</button>`
      )
      .join('');

    return `
      <div class="plug-tabs ${installed.length >= 4 ? 'is-dense' : ''}" style="grid-template-columns:repeat(${installed.length}, minmax(0, 1fr))">
        ${tabsHtml}
      </div>
      <div class="plug-stack">${bodyHtml}</div>`;
  }

  function renderArcadeStage() {
    return `
      <div class="arcade-wrap">
        <canvas id="arcade-canvas" class="fg-sharp" width="320" height="448"></canvas>
      </div>`;
  }

  /* ---------- Overlay Renderers ---------- */
  function renderOverlay() {
    if (!state.overlay) {
      elOverlay.hidden = true;
      elOverlay.innerHTML = '';
      return;
    }

    elOverlay.hidden = false;

    if (state.overlay === 'shade') {
      const isBypass = config.bypassVerified && (config.chargeMode === 'limit80' || config.chargeMode === 'storage');
      const dataOn = state.cellularData && !state.airplaneMode;
      const b6On = state.wifiMaster && state.bandsOn.b6 && !state.airplaneMode;
      const isDark = config.theme !== 'light';
      const shadeNotifs = buildNotifications(false);
      const unreadEvtCnt = shadeNotifs.filter((n) => n.tier === 'event').length;

      const notifRowsHtml = shadeNotifs.length
        ? shadeNotifs
            .map(
              (n) => `
              <div class="shade-notif-row" data-notif-row="${n.key}">
                <button type="button" class="s-tap shade-notif-main" data-act="notif-open" data-notif-key="${n.key}">
                  <div class="notif-row-top">
                    <span class="notif-badge ${n.badgeTone} fg-sharp">
                      <svg class="icon icon-xs fg-sharp" aria-hidden="true"><use href="${n.icon}"></use></svg>
                    </span>
                    <span class="notif-title">${n.title}</span>
                    <span class="notif-time num">${n.time}</span>
                  </div>
                  <div class="notif-line1">${n.line1}</div>
                  <div class="notif-line2 ${n.line2Tone}"><span>${n.line2}</span></div>
                </button>
                <button type="button" class="s-tap shade-notif-del" data-act="notif-dismiss-key" data-notif-key="${n.key}" aria-label="${L('删除通知', 'Dismiss notification')}">
                  <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-close"></use></svg>
                </button>
              </div>`
            )
            .join('')
        : `<div class="shade-notif-empty">
             <svg class="icon icon-sm ok fg-sharp" aria-hidden="true"><use href="#i-check"></use></svg>
             <span>${L('通知已全部处理 · 系统运行平稳', 'All clear · No active notifications')}</span>
           </div>`;

      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="shade-panel">
          <div class="shade-head">
            <span>${L('快捷控制与通知中心', 'Quick & Notification Center')}</span>
            <span class="num muted">${L('亮度', 'Bright')} ${state.brightness}/255</span>
          </div>
          <div class="shade-quick-grid">
            <button type="button" class="s-tap shade-chip ${dataOn ? 'is-on' : ''}" data-act="shade-data">
              <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-signal"></use></svg>
              <span>${L('5G 数据', '5G Data')}</span>
            </button>
            <button type="button" class="s-tap shade-chip ${config.hstActive ? 'is-on' : ''}" data-act="toggle-hst">
              <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-train"></use></svg>
              <span>${L('高铁 HST', 'HST')}</span>
            </button>
            <button type="button" class="s-tap shade-chip ${b6On ? 'is-on' : ''}" data-act="shade-wifi">
              <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-wifi"></use></svg>
              <span>6GHz</span>
            </button>
            <button type="button" class="s-tap shade-chip ${isBypass ? 'is-ok' : ''}" data-act="shade-bypass">
              <svg class="icon icon-xs ok fg-sharp" aria-hidden="true"><use href="#i-bypass"></use></svg>
              <span>${L('真旁路', 'Bypass')}</span>
            </button>
            <button type="button" class="s-tap shade-chip ${state.airplaneMode ? 'is-warn' : ''}" data-act="shade-airplane">
              <svg class="icon icon-xs ${state.airplaneMode ? 'warn' : 'muted'} fg-sharp" aria-hidden="true"><use href="#i-plane"></use></svg>
              <span>${L('飞行', 'Flight')}</span>
            </button>
            <button type="button" class="s-tap shade-chip ${isDark ? 'is-on' : ''}" data-act="shade-theme">
              <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="${isDark ? '#i-moon' : '#i-sun'}"></use></svg>
              <span>${isDark ? L('深色', 'Dark') : L('浅色', 'Light')}</span>
            </button>
          </div>
          <div class="bright-box">
            <svg class="icon icon-xs warn fg-sharp" aria-hidden="true"><use href="#i-sun"></use></svg>
            <input id="shade-bright" class="bright-range fg-sharp" type="range" min="10" max="255" value="${state.brightness}" aria-label="${L('屏幕亮度', 'Screen brightness')}">
          </div>
          <div class="shade-notif-head">
            <span class="shade-nc-title">
              <svg class="icon icon-xs accent fg-sharp" aria-hidden="true"><use href="#i-bell"></use></svg>
              <span>${L('通知中心', 'Notifications')}</span>
              <b class="shade-nc-badge num fg-sharp ${unreadEvtCnt > 0 ? 'has-unread' : ''}">${shadeNotifs.length}</b>
            </span>
            <button type="button" class="s-tap shade-clear-btn" data-act="${shadeNotifs.length ? 'notif-clear-all' : 'notif-restore'}">
              ${shadeNotifs.length ? L('一键清除', 'Clear All') : L('恢复通知', 'Restore')}
            </button>
          </div>
          <div class="shade-notif-list" role="region" aria-label="${L('实时通知列表', 'Live notification list')}">
            ${notifRowsHtml}
          </div>
          <div class="shade-foot-row">
            <button type="button" class="s-tap shade-close-btn" data-act="sleep-now">
              <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-power"></use></svg>
              <span>${L('立即熄屏', 'Sleep')}</span>
            </button>
            <button type="button" class="s-tap shade-close-btn" data-act="close-overlay">
              <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-up"></use></svg>
              <span>${L('收起', 'Close')}</span>
            </button>
          </div>
        </div>`;

      const range = document.getElementById('shade-bright');
      if (range) {
        range.addEventListener('input', (e) => {
          state.brightness = Number(e.target.value) || 180;
          applyVisualConfig();
          const headNum = elOverlay.querySelector('.shade-head .num');
          if (headNum) headNum.textContent = `${L('亮度', 'Bright')} ${state.brightness}/255`;
        });
      }
      return;
    }

    if (state.overlay === 'usb-sheet') {
      const pct = Math.max(0, Math.min(100, (state.usbCountdown / 5) * 100));
      const roles = [
        { id: 'fast', title: L('给本机快充', 'Charge Only'), sub: L('PD 全速补电至 100%', 'PD fast charge to 100%') },
        { id: 'bypass', title: L('旁路直供 (0mA)', '0mA Bypass'), sub: L('PMIC 停充 · 零循环护航', 'PMIC cut-off · Zero cycle') },
        { id: 'otg', title: L('OTG 18W 反向供电', 'OTG Reverse'), sub: L('对外应急快充输出', '18W reverse power output') },
        { id: 'ncm', title: L('USB 有线上网', 'USB Tethering'), sub: L('NCM 1.2G 免驱网卡直连', 'NCM 1.2Gbps high-speed LAN') }
      ];
      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="usb-sheet">
          <div class="usb-head">
            <span>${L('检测到 USB-C 连接', 'USB-C Connected')}</span>
            <span id="usb-cd-text" class="num accent">${L(
              `${state.usbCountdown.toFixed(1)}s 自动收起`,
              `Auto-closing in ${state.usbCountdown.toFixed(1)}s`
            )}</span>
          </div>
          <div class="usb-bar-track">
            <i id="usb-cd-bar" class="usb-bar-fill fg-sharp" style="width:${pct.toFixed(1)}%"></i>
          </div>
          ${roles
            .map(
              (r) => `
                <button type="button" class="s-tap usb-opt ${state.usbRole === r.id ? 'is-on' : ''}" data-act="pick-usb" data-role="${r.id}">
                  <div>
                    <span class="row-tile-title">${r.title}</span>
                    <span class="row-tile-sub">${r.sub}</span>
                  </div>
                  <span class="state-pill">${state.usbRole === r.id ? L('当前', 'Active') : L('选择', 'Select')}</span>
                </button>`
            )
            .join('')}
        </div>`;
      return;
    }

    if (state.overlay === 'call-preempt') {
      const secStr = String(state.callSec).padStart(2, '0');
      elOverlay.innerHTML = `
        <div class="dim"></div>
        <div class="call-modal">
          <span class="call-tag">${
            state.callConnected ? L('5G VoNR 通话中', '5G VoNR Call') : L('5G VoNR 高清来电', 'Incoming 5G VoNR Call')
          }</span>
          <div class="call-num num">138 •••• 6020</div>
          <div class="call-sub">${
            state.callConnected
              ? L(`EVS 高清语音 · 00:${secStr}`, `EVS HD Voice · 00:${secStr}`)
              : L('EVS 高清语音 · SIM 1 呼入已挂起前台', 'EVS HD Voice · SIM 1 · Task paused')
          }</div>
          <div class="call-actions">
            ${
              state.callConnected
                ? `<button type="button" class="s-tap is-danger call-btn" data-act="call-hangup">${L('结束挂断', 'End Call')}</button>`
                : `<div class="call-row-2">
                    <button type="button" class="s-tap is-ok call-btn" data-act="call-answer">${L('接听', 'Answer')}</button>
                    <button type="button" class="s-tap is-danger call-btn" data-act="call-hangup">${L('挂断', 'Decline')}</button>
                  </div>
                  <button type="button" class="s-tap call-btn" data-act="call-voicemail">${L('转本机自动答录留言', 'Send to Voicemail')}</button>`
            }
          </div>
        </div>`;
      return;
    }

    if (state.overlay === 'ccc-plate') {
      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="qr-dialog">
          <div class="qr-title">${L('中国强制性产品认证', 'CCC Regulatory Plate')}</div>
          <div class="ccc-modal-plaque">
            ${renderCccEmblemSvg('ccc-hero-svg')}
            <div class="ccc-plaque-sub num">CHINA COMPULSORY CERTIFICATION</div>
          </div>
          <div class="ccc-spec-list">
            <div class="ccc-spec-row"><span>${L('设备型号', 'Model')}</span><b class="num">ZTE U60 Pro (MU5250)</b></div>
            <div class="ccc-spec-row"><span>${L('产品类别', 'Category')}</span><b>${L('5G 无线数据终端', '5G Mobile Wi-Fi')}</b></div>
            <div class="ccc-spec-row"><span>${L('额定能量', 'Rated')}</span><b class="num">38.32Wh (9800mAh · 3.91V)</b></div>
            <div class="ccc-spec-row"><span>${L('典型容量', 'Typical')}</span><b class="num">${L('10000mAh (39.1Wh 典型)', '10000mAh (39.1Wh Typ.)')}</b></div>
          </div>
          <button type="button" class="s-tap is-solid qr-close" data-act="close-overlay">${L('关闭返回', 'Close')}</button>
        </div>`;
      return;
    }

    if (state.overlay === 'qr-modal') {
      const spec = getQrSpec(state.qrKind);
      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="qr-dialog">
          ${
            spec.emptyNote
              ? `<div class="qr-title">${spec.title}</div>
                 <div class="qr-empty-box">
                   <svg class="icon muted fg-sharp" aria-hidden="true"><use href="#i-qr"></use></svg>
                   <div class="qr-note-caption">${L('尚未设置失物联系文案', 'Lost & Found note not set')}</div>
                   <div class="qr-hint">${L('请在 Web 屏幕工坊配置后生成二维码', 'Configure in Web Screen Studio')}</div>
                   <div class="qr-url num">https://192.168.0.1/#screen</div>
                 </div>`
              : `<div class="qr-pad">${buildDeterministicQrSvg(spec.url)}</div>
                 <div class="qr-title">${spec.title}</div>
                 ${
                   state.qrKind === 'lost-card'
                     ? `<div class="qr-note-caption">${escapeHtml(spec.url)}</div>
                        <div class="qr-hint">${spec.hint}</div>`
                     : `<div class="qr-hint">${spec.hint}</div>
                        ${
                          spec.hasPsk
                            ? `<button type="button" class="s-tap qr-secret-btn" data-act="toggle-qr-secret">
                                <span class="num">PSK: ${state.qrShowSecret ? spec.pskRaw : spec.pskMasked}</span>
                                <span class="state-pill">${state.qrShowSecret ? L('隐藏', 'Hide') : L('显示', 'Show')}</span>
                              </button>`
                            : `<div class="qr-url num">${escapeHtml(spec.url)}</div>`
                        }`
                 }`
          }
          <button type="button" class="s-tap is-solid qr-close" data-act="close-overlay">${L('关闭返回', 'Close')}</button>
        </div>`;
      return;
    }

    if (state.overlay === 'confirm') {
      const c = getConfirmSpec();
      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="confirm-dialog buttons">
          <div class="confirm-head">
            <svg class="icon ${c.danger ? 'danger' : 'warn'} fg-sharp" aria-hidden="true"><use href="#i-alert"></use></svg>
            <span>${c.title}</span>
          </div>
          <div class="confirm-diff">
            <div class="confirm-box"><small>${c.fromLabel}</small><b class="num">${c.fromVal}</b></div>
            <svg class="icon icon-xs muted fg-sharp" aria-hidden="true"><use href="#i-right"></use></svg>
            <div class="confirm-box"><small>${c.toLabel}</small><b class="num accent">${c.toVal}</b></div>
          </div>
          <p class="confirm-note">${c.note}</p>
          <div class="confirm-btns">
            <button type="button" class="s-tap confirm-btn" data-act="close-overlay">${L('取消', 'Cancel')}</button>
            <button type="button" class="s-tap ${c.danger ? 'is-danger' : 'is-solid'} confirm-btn" data-act="exec-confirm">${c.confirmText}</button>
          </div>
        </div>`;
      return;
    }

    if (state.overlay === 'approve') {
      elOverlay.innerHTML = `
        <div class="dim" data-act="close-overlay"></div>
        <div class="confirm-dialog buttons">
          <div class="confirm-head">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-shield"></use></svg>
            <span>${L('批准 Web 请求', 'Approve Web Action')}</span>
          </div>
          <p class="confirm-note">${L(
            '来自已认证本地会话 · 请求执行安全重启，58 秒后自动拒绝。',
            'Authenticated local Web session requests reboot. Auto-denies in 58s.'
          )}</p>
          <div class="confirm-btns">
            <button type="button" class="s-tap confirm-btn" data-act="close-overlay">${L('拒绝', 'Deny')}</button>
            <button type="button" class="s-tap is-solid confirm-btn" data-act="close-overlay">${L('批准执行', 'Approve')}</button>
          </div>
        </div>`;
      return;
    }

    if (state.overlay === 'arcade-pause') {
      const curIdx = ARCADE_GAMES.findIndex((g) => g.id === state.arcadeGame);
      const nextGameObj = ARCADE_GAMES[(curIdx >= 0 ? curIdx + 1 : 0) % ARCADE_GAMES.length];
      const otherGame = nextGameObj.id;
      const otherName = L(nextGameObj.zh, nextGameObj.en);
      elOverlay.innerHTML = `
        <div class="dim"></div>
        <div class="confirm-dialog">
          <div class="confirm-head">
            <svg class="icon accent fg-sharp" aria-hidden="true"><use href="#i-gamepad"></use></svg>
            <span>${L('游戏已安全冻结', 'Game Paused')}</span>
          </div>
          <div class="pause-stack">
            <button type="button" class="s-tap is-solid confirm-btn" data-act="arcade-resume">${L('继续游戏', 'Resume')}</button>
            <button type="button" class="s-tap confirm-btn" data-act="arcade-restart">${L('重新开始本局', 'Restart')}</button>
            <button type="button" class="s-tap confirm-btn" data-act="launch-game" data-game="${otherGame}">${L(
              `切换至 ${otherName}`,
              `Switch to ${otherName}`
            )}</button>
            <button type="button" class="s-tap is-danger confirm-btn" data-act="arcade-exit">${L(
              '安全退出回插件页',
              'Exit to Plugins'
            )}</button>
          </div>
        </div>`;
    }
  }

  /* ---------- Pocket Arcade 60fps Engine (Snake & 2048 on 320×448 Canvas) ---------- */
  let arcadeRaf = 0;
  let lastSnakeStep = 0;
  let activePadDir = null;

  const snakeState = {
    cols: 16,
    rows: 15,
    snake: [],
    dir: { x: 1, y: 0 },
    queue: [],
    food: { x: 12, y: 5 },
    score: 140,
    over: false
  };

  const g2048State = {
    board: [
      [2, 4, 8, 16],
      [0, 32, 64, 8],
      [0, 2, 128, 4],
      [0, 0, 2, 2]
    ],
    score: 520,
    over: false
  };

  function resetSnake(deterministicSeed) {
    snakeState.snake = [
      { x: 8, y: 7 },
      { x: 7, y: 7 },
      { x: 6, y: 7 },
      { x: 5, y: 7 },
      { x: 5, y: 8 },
      { x: 5, y: 9 }
    ];
    snakeState.dir = { x: 1, y: 0 };
    snakeState.queue = [];
    snakeState.food = { x: 12, y: 7 };
    snakeState.score = deterministicSeed ? 140 : 0;
    snakeState.over = false;
  }

  function spawnSnakeFood() {
    const occupied = new Set(snakeState.snake.map((p) => `${p.x},${p.y}`));
    const free = [];
    for (let y = 0; y < snakeState.rows; y++) {
      for (let x = 0; x < snakeState.cols; x++) {
        if (!occupied.has(`${x},${y}`)) free.push({ x, y });
      }
    }
    if (free.length) {
      snakeState.food = free[Math.floor(Math.random() * free.length)];
    }
  }

  function stepSnake() {
    if (snakeState.over || state.arcadePaused || state.overlay || state.sleeping) return;
    if (snakeState.queue.length) {
      const next = snakeState.queue.shift();
      if (next.x !== -snakeState.dir.x || next.y !== -snakeState.dir.y) {
        snakeState.dir = next;
      }
    }
    const head = snakeState.snake[0];
    const nx = head.x + snakeState.dir.x;
    const ny = head.y + snakeState.dir.y;

    if (nx < 0 || ny < 0 || nx >= snakeState.cols || ny >= snakeState.rows) {
      snakeState.over = true;
      return;
    }
    for (let i = 0; i < snakeState.snake.length - 1; i++) {
      if (snakeState.snake[i].x === nx && snakeState.snake[i].y === ny) {
        snakeState.over = true;
        return;
      }
    }

    snakeState.snake.unshift({ x: nx, y: ny });
    if (nx === snakeState.food.x && ny === snakeState.food.y) {
      snakeState.score += 20;
      updateArcadeBest('snake', snakeState.score);
      spawnSnakeFood();
      renderTopbar();
    } else {
      snakeState.snake.pop();
    }
  }

  function reset2048(deterministicSeed) {
    if (deterministicSeed) {
      g2048State.board = [
        [2, 4, 16, 32],
        [0, 8, 64, 8],
        [0, 2, 128, 4],
        [0, 0, 4, 2]
      ];
      g2048State.score = 520;
      g2048State.over = false;
      return;
    }
    g2048State.board = [
      [0, 0, 0, 0],
      [0, 2, 0, 0],
      [0, 0, 2, 0],
      [0, 0, 0, 4]
    ];
    g2048State.score = 0;
    g2048State.over = false;
  }

  function move2048(dirName) {
    if (state.arcadePaused || state.overlay || state.sleeping) return;
    if (g2048State.over) {
      reset2048(false);
      return;
    }

    let moved = false;
    const b = g2048State.board.map((r) => [...r]);

    function slideLine(line) {
      const arr = line.filter((v) => v !== 0);
      const out = [];
      for (let i = 0; i < arr.length; i++) {
        if (i + 1 < arr.length && arr[i] === arr[i + 1]) {
          const merged = arr[i] * 2;
          out.push(merged);
          g2048State.score += merged;
          updateArcadeBest('2048', g2048State.score);
          i++;
        } else {
          out.push(arr[i]);
        }
      }
      while (out.length < 4) out.push(0);
      return out;
    }

    for (let i = 0; i < 4; i++) {
      let line;
      if (dirName === 'left') line = b[i];
      else if (dirName === 'right') line = [...b[i]].reverse();
      else if (dirName === 'up') line = [b[0][i], b[1][i], b[2][i], b[3][i]];
      else line = [b[3][i], b[2][i], b[1][i], b[0][i]];

      const res = slideLine(line);
      if (dirName === 'right' || dirName === 'down') res.reverse();

      for (let j = 0; j < 4; j++) {
        const r = dirName === 'left' || dirName === 'right' ? i : j;
        const c = dirName === 'left' || dirName === 'right' ? j : i;
        if (b[r][c] !== res[j]) moved = true;
        b[r][c] = res[j];
      }
    }

    if (moved) {
      const empties = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (b[r][c] === 0) empties.push([r, c]);
        }
      }
      if (empties.length) {
        const [er, ec] = empties[Math.floor(Math.random() * empties.length)];
        b[er][ec] = Math.random() < 0.9 ? 2 : 4;
      }
      g2048State.board = b;
      renderTopbar();

      let canMove = false;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (b[r][c] === 0) canMove = true;
          if (r < 3 && b[r][c] === b[r + 1][c]) canMove = true;
          if (c < 3 && b[r][c] === b[r][c + 1]) canMove = true;
        }
      }
      g2048State.over = !canMove;
    }
  }

  function handleArcadeDirection(dirName) {
    if (state.arcadeGame === 'snake') {
      if (snakeState.over) {
        resetSnake(false);
        return;
      }
      const map = {
        up: { x: 0, y: -1 },
        down: { x: 0, y: 1 },
        left: { x: -1, y: 0 },
        right: { x: 1, y: 0 }
      };
      const vec = map[dirName];
      if (!vec) return;
      const last = snakeState.queue.length ? snakeState.queue[snakeState.queue.length - 1] : snakeState.dir;
      if (vec.x !== -last.x || vec.y !== -last.y) {
        if (snakeState.queue.length < 2) snakeState.queue.push(vec);
      }
    } else if (state.arcadeGame === '2048') {
      move2048(dirName);
    } else {
      state.miniScore += 10;
      updateArcadeBest(state.arcadeGame, state.miniScore);
      renderTopbar();
    }
  }

  // Canvas D-Pad & Header Hit Boxes (320×448 coordinate space, >=44x44px hit regions)
  const ARCADE_BTNS = {
    switchGame: { x: 210, y: 0, w: 98, h: 44, drawY: 5, drawH: 30 },
    up: { x: 122, y: 286, w: 76, h: 44, dir: 'up', label: '▲' },
    left: { x: 34, y: 334, w: 80, h: 44, dir: 'left', label: '◀' },
    right: { x: 206, y: 334, w: 80, h: 44, dir: 'right', label: '▶' },
    down: { x: 122, y: 382, w: 76, h: 44, dir: 'down', label: '▼' }
  };

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawArcadeCanvas(now) {
    const canvas = document.getElementById('arcade-canvas');
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(320 * dpr);
    const targetH = Math.round(448 * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const isLight = config.theme === 'light';
    const pal = ACCENT_CANVAS_COLORS[config.accent] || ACCENT_CANVAS_COLORS.graphite;
    const accHex = isLight ? pal.light : pal.dark;
    const accSoft = isLight ? pal.lightSoft : pal.darkSoft;
    const accOn = isLight ? pal.lightOn : pal.darkOn;
    const sansFont = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif';

    ctx.fillStyle = isLight ? '#d8e6ec' : '#0b1a24';
    ctx.fillRect(0, 0, 320, 448);

    // HUD Header
    ctx.fillStyle = isLight ? '#183443' : '#edf6fa';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    const score = state.arcadeGame === 'snake' ? snakeState.score : state.arcadeGame === '2048' ? g2048State.score : state.miniScore;
    const best = Math.max(score, getArcadeBest(state.arcadeGame));
    ctx.fillText(`SCORE ${score}`, 14, 24);
    ctx.fillStyle = isLight ? '#49606e' : '#8fb0c0';
    ctx.font = '600 11.5px "JetBrains Mono", monospace';
    ctx.fillText(`BEST ${best}`, 114, 24);

    // Switch Game Chip
    const sw = ARCADE_BTNS.switchGame;
    roundRectPath(ctx, sw.x, sw.drawY, sw.w, sw.drawH, 9);
    ctx.fillStyle = accSoft;
    ctx.fill();
    ctx.fillStyle = accHex;
    ctx.font = `600 11.5px ${sansFont}`;
    ctx.textAlign = 'center';
    const nextIdx = (ARCADE_GAMES.findIndex((g) => g.id === state.arcadeGame) + 1) % ARCADE_GAMES.length;
    const nextGm = ARCADE_GAMES[nextIdx];
    ctx.fillText(L(`切:${nextGm.zh}`, nextGm.en), sw.x + sw.w / 2, sw.drawY + 19);
    ctx.textAlign = 'left';

    // Board Container (256 × 240 at x=32, y=40)
    const bx = 32;
    const by = 40;
    const bw = 256;
    const bh = 240;
    roundRectPath(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = isLight ? '#eef7fa' : '#0f2533';
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(24,52,67,0.18)' : 'rgba(223,246,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (state.arcadeGame === 'snake') {
      const cell = 16;
      ctx.fillStyle = isLight ? 'rgba(24,52,67,0.08)' : 'rgba(223,246,255,0.06)';
      for (let gy = 1; gy < snakeState.rows; gy++) {
        for (let gx = 1; gx < snakeState.cols; gx++) {
          ctx.fillRect(bx + gx * cell - 1, by + gy * cell - 1, 2, 2);
        }
      }

      const fx = bx + snakeState.food.x * cell + cell / 2;
      const fy = by + snakeState.food.y * cell + cell / 2;
      const pulse = isCapture ? 5.5 : 5 + Math.sin(now / 160) * 1.1;
      ctx.beginPath();
      ctx.arc(fx, fy, pulse, 0, Math.PI * 2);
      ctx.fillStyle = '#f0b75a';
      ctx.fill();

      snakeState.snake.forEach((seg, idx) => {
        const sx = bx + seg.x * cell + 1.5;
        const sy = by + seg.y * cell + 1.5;
        roundRectPath(ctx, sx, sy, cell - 3, cell - 3, idx === 0 ? 5 : 4);
        ctx.fillStyle = idx === 0 ? accHex : isLight ? '#1d7a4e' : '#6fd6a0';
        ctx.fill();
      });

      if (snakeState.over) {
        roundRectPath(ctx, bx + 20, by + 86, bw - 40, 64, 12);
        ctx.fillStyle = 'rgba(10, 24, 34, 0.9)';
        ctx.fill();
        ctx.fillStyle = '#edf6fa';
        ctx.font = `700 13.5px ${sansFont}`;
        ctx.textAlign = 'center';
        ctx.fillText(L('本局结束 · 轻触重开', 'Game Over · Tap to retry'), bx + bw / 2, by + 123);
        ctx.textAlign = 'left';
      }
    } else if (state.arcadeGame === '2048') {
      const pad = 8;
      const tw = (bw - pad * 5) / 4;
      const th = (bh - pad * 5) / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const v = g2048State.board[r][c];
          const tx = bx + pad + c * (tw + pad);
          const ty = by + pad + r * (th + pad);
          roundRectPath(ctx, tx, ty, tw, th, 8);
          if (v === 0) {
            ctx.fillStyle = isLight ? 'rgba(24,52,67,0.07)' : 'rgba(255,255,255,0.05)';
          } else if (v <= 4) {
            ctx.fillStyle = isLight ? '#d1e9ee' : '#193b4d';
          } else if (v <= 16) {
            ctx.fillStyle = isLight ? '#8ad3d8' : '#1b5568';
          } else if (v <= 64) {
            ctx.fillStyle = isLight ? '#2da8b3' : '#0f7685';
          } else {
            ctx.fillStyle = isLight ? '#006877' : '#6fd6a0';
          }
          ctx.fill();

          if (v > 0) {
            ctx.fillStyle = v >= 128 && !isLight ? '#092618' : isLight && v >= 32 ? '#ffffff' : isLight ? '#183443' : '#edf6fa';
            ctx.font = `700 ${v >= 100 ? 15 : 18}px "JetBrains Mono", monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(String(v), tx + tw / 2, ty + th / 2 + 6);
            ctx.textAlign = 'left';
          }
        }
      }

      if (g2048State.over) {
        roundRectPath(ctx, bx + 20, by + 86, bw - 40, 64, 12);
        ctx.fillStyle = 'rgba(10, 24, 34, 0.9)';
        ctx.fill();
        ctx.fillStyle = '#edf6fa';
        ctx.font = `700 13.5px ${sansFont}`;
        ctx.textAlign = 'center';
        ctx.fillText(L('本局结束 · 轻触重开', 'Game Over · Tap to retry'), bx + bw / 2, by + 123);
        ctx.textAlign = 'left';
      }
    } else {
      const gmObj = ARCADE_GAMES.find((g) => g.id === state.arcadeGame) || ARCADE_GAMES[1];
      ctx.fillStyle = accHex;
      ctx.font = `700 15px ${sansFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(L(gmObj.zh, gmObj.en), bx + bw / 2, by + 32);
      const cell = 36;
      const gx0 = bx + (bw - cell * 4) / 2;
      const gy0 = by + 50;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const val = (r * 4 + c + Math.floor(state.miniScore / 10)) % 16;
          roundRectPath(ctx, gx0 + c * cell + 2, gy0 + r * cell + 2, cell - 4, cell - 4, 6);
          ctx.fillStyle = val === 0 ? 'rgba(255,255,255,0.06)' : val % 3 === 0 ? accSoft : isLight ? '#cbe2e9' : '#183748';
          ctx.fill();
          if (state.arcadeGame === 'puzzle15' || state.arcadeGame === 'klotski') {
            if (val > 0) {
              ctx.fillStyle = isLight ? '#183443' : '#edf6fa';
              ctx.font = '700 13px "JetBrains Mono", monospace';
              ctx.fillText(String(val), gx0 + c * cell + cell / 2, gy0 + r * cell + 23);
            }
          } else if (val % 4 === 1) {
            ctx.beginPath();
            ctx.arc(gx0 + c * cell + cell / 2, gy0 + r * cell + cell / 2, 7, 0, Math.PI * 2);
            ctx.fillStyle = '#f0b75a';
            ctx.fill();
          }
        }
      }
      ctx.fillStyle = isLight ? '#49606e' : '#9bb6c6';
      ctx.font = `500 11px ${sansFont}`;
      ctx.fillText(L('使用下方十字键游玩 · 实机 60fps 原生渲染', 'Use D-pad below · Native 60fps on device'), bx + bw / 2, by + bh - 16);
      ctx.textAlign = 'left';
    }

    // Tactile D-Pad Controls
    for (const key of ['up', 'left', 'right', 'down']) {
      const b = ARCADE_BTNS[key];
      const active = activePadDir === b.dir;
      roundRectPath(ctx, b.x, b.y, b.w, b.h, 11);
      ctx.fillStyle = active
        ? accHex
        : isLight
        ? 'rgba(244,251,254,0.92)'
        : 'rgba(20,46,63,0.92)';
      ctx.fill();
      ctx.strokeStyle = isLight ? 'rgba(24,52,67,0.2)' : 'rgba(223,246,255,0.22)';
      ctx.stroke();

      ctx.fillStyle = active ? accOn : isLight ? '#183443' : '#edf6fa';
      ctx.font = '700 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + 28);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = isLight ? '#5d7482' : '#7e97a6';
    ctx.font = `500 10px ${sansFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(
      L('支持画布滑动 · 触控键 · 长按顶栏 0.6s 退出', 'Swipe or D-pad · Hold top bar 0.6s to exit'),
      160,
      441
    );
    ctx.textAlign = 'left';
  }

  function startArcadeLoop() {
    cancelAnimationFrame(arcadeRaf);
    if (isCapture) {
      drawArcadeCanvas(0);
      return;
    }
    lastSnakeStep = performance.now();
    drawArcadeCanvas(lastSnakeStep);
    function tick(now) {
      if (state.view !== 'arcade') return;
      if (state.arcadeGame === 'snake' && !state.arcadePaused && !state.overlay && !state.sleeping) {
        const interval = Math.max(95, 145 - Math.floor(snakeState.score / 80) * 8);
        if (now - lastSnakeStep >= interval) {
          stepSnake();
          lastSnakeStep = now;
        }
      }
      drawArcadeCanvas(now);
      arcadeRaf = requestAnimationFrame(tick);
    }
    arcadeRaf = requestAnimationFrame(tick);
  }

  function bindArcadeCanvasInput() {
    const canvas = document.getElementById('arcade-canvas');
    if (!canvas) return;
    let sx = 0;
    let sy = 0;
    let tracking = false;

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 320;
      const y = ((e.clientY - rect.top) / rect.height) * 448;

      const sw = ARCADE_BTNS.switchGame;
      if (x >= sw.x && x <= sw.x + sw.w && y >= sw.y && y <= sw.y + sw.h) {
        const curIdx = ARCADE_GAMES.findIndex((g) => g.id === state.arcadeGame);
        state.arcadeGame = ARCADE_GAMES[(curIdx >= 0 ? curIdx + 1 : 0) % ARCADE_GAMES.length].id;
        renderTopbar();
        drawArcadeCanvas(performance.now());
        return;
      }

      for (const key of ['up', 'left', 'right', 'down']) {
        const b = ARCADE_BTNS[key];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          activePadDir = b.dir;
          handleArcadeDirection(b.dir);
          drawArcadeCanvas(performance.now());
          setTimeout(() => {
            activePadDir = null;
          }, 120);
          return;
        }
      }

      if (state.arcadeGame === 'snake' && snakeState.over && y >= 42 && y <= 282) {
        resetSnake(false);
        drawArcadeCanvas(performance.now());
        return;
      }

      if (state.arcadeGame === '2048' && g2048State.over && y >= 42 && y <= 282) {
        reset2048(false);
        drawArcadeCanvas(performance.now());
        return;
      }

      sx = x;
      sy = y;
      tracking = true;
    });

    canvas.addEventListener('pointerup', (e) => {
      if (!tracking) return;
      tracking = false;
      const rect = canvas.getBoundingClientRect();
      const ex = ((e.clientX - rect.left) / rect.width) * 320;
      const ey = ((e.clientY - rect.top) / rect.height) * 448;
      const dx = ex - sx;
      const dy = ey - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        handleArcadeDirection(dx > 0 ? 'right' : 'left');
      } else {
        handleArcadeDirection(dy > 0 ? 'down' : 'up');
      }
      drawArcadeCanvas(performance.now());
    });
  }

  /* ---------- Master Render ---------- */
  function renderAll() {
    applyVisualConfig();
    elSleep.hidden = !state.sleeping;
    elViewport.dataset.view = state.view;

    renderTopbar();
    renderPager();

    if (state.view === 'lock') {
      elStage.innerHTML = renderLockPage();
    } else if (state.view === 'pin-pad') {
      elStage.innerHTML = renderPinPadPage();
    } else if (state.view === 'home') {
      elStage.innerHTML = renderHomePage();
    } else if (state.view === 'cellular') {
      elStage.innerHTML = renderCellularPage();
    } else if (state.view === 'wifi') {
      elStage.innerHTML = renderWifiPage();
    } else if (state.view === 'power') {
      elStage.innerHTML = renderPowerPage();
    } else if (state.view === 'comms') {
      elStage.innerHTML = renderCommsPage();
    } else if (state.view === 'system') {
      elStage.innerHTML = renderSystemPage();
    } else if (state.view === 'plugins') {
      elStage.innerHTML = renderPluginsPage();
    } else if (state.view === 'arcade') {
      elStage.innerHTML = renderArcadeStage();
      bindArcadeCanvasInput();
      startArcadeLoop();
    }

    renderOverlay();
    emitScreenState();
  }

  /* ---------- Navigation & Event Triggers ---------- */
  function startUsbSheetCountdown() {
    clearInterval(usbTimer);
    state.usbCountdown = isCapture ? 4.2 : 5.0;
    state.overlay = 'usb-sheet';
    renderOverlay();
    if (isCapture) return;
    usbTimer = setInterval(() => {
      if (state.overlay !== 'usb-sheet') {
        clearInterval(usbTimer);
        return;
      }
      state.usbCountdown = Math.max(0, state.usbCountdown - 0.1);
      const txt = document.getElementById('usb-cd-text');
      const bar = document.getElementById('usb-cd-bar');
      if (txt) {
        txt.textContent = L(
          `${state.usbCountdown.toFixed(1)}s 自动收起`,
          `Auto-closing in ${state.usbCountdown.toFixed(1)}s`
        );
      }
      if (bar) bar.style.width = `${((state.usbCountdown / 5) * 100).toFixed(1)}%`;
      if (state.usbCountdown <= 0) {
        clearInterval(usbTimer);
        state.overlay = null;
        renderOverlay();
      }
    }, 100);
  }

  function enterSleep() {
    clearTimeout(autoLockTimer);
    state.overlay = null;
    state.sleeping = true;
    state.pinBuffer = '';
    state.pinShake = false;
    state.pendingNotifTarget = null;
    if (config.pinEnabled) {
      state.pinUnlocked = false;
    }
    localizeStaticDom();
    renderAll();
  }

  function wakeScreen() {
    state.sleeping = false;
    state.poweredOff = false;
    state.pinBuffer = '';
    state.pinShake = false;
    state.pendingNotifTarget = null;
    if (config.pinEnabled) {
      state.pinUnlocked = false;
      state.view = 'lock';
    } else {
      state.view = 'lock';
    }
    localizeStaticDom();
    renderAll();
  }

  function handleUnlockAttempt(notifTarget) {
    if (notifTarget) {
      state.pendingNotifTarget = notifTarget;
    }
    if (config.pinEnabled && !state.pinUnlocked) {
      state.pinBuffer = '';
      state.pinShake = false;
      state.view = 'pin-pad';
      renderAll();
      return;
    }
    state.pinUnlocked = true;
    const pending = state.pendingNotifTarget;
    state.pendingNotifTarget = null;
    if (pending) {
      consumeNotifTarget(pending);
    } else {
      state.view = 'home';
    }
    scheduleAutoLock();
    renderAll();
  }

  function startPinCooldown(sec) {
    clearInterval(pinCooldownTimer);
    state.pinCooldownSec = sec;
    if (isCapture) return;
    pinCooldownTimer = setInterval(() => {
      state.pinCooldownSec = Math.max(0, state.pinCooldownSec - 1);
      if (state.pinCooldownSec <= 0) {
        clearInterval(pinCooldownTimer);
        pinCooldownTimer = null;
        state.pinFailures = 0;
      }
      if (state.view === 'pin-pad') renderAll();
    }, 1000);
  }

  function handlePinDigit(rawDigit) {
    const d = String(rawDigit || '');
    if (!/^\d$/.test(d)) return;
    if (state.pinCooldownSec > 0) return;

    if (pinClearTimer) {
      clearTimeout(pinClearTimer);
      pinClearTimer = null;
      state.pinBuffer = '';
      state.pinShake = false;
    }

    if (state.pinBuffer.length >= 4) return;
    state.pinBuffer += d;

    if (state.pinBuffer.length < 4) {
      renderAll();
      return;
    }

    if (state.pinBuffer === config.pinCode) {
      resetPinLockoutState();
      state.pinUnlocked = true;
      const pending = state.pendingNotifTarget;
      state.pendingNotifTarget = null;
      if (pending) {
        consumeNotifTarget(pending);
      } else {
        state.view = 'home';
      }
      scheduleAutoLock();
      renderAll();
      showToast(
        pending
          ? L('已解锁并直达通知详情', 'Unlocked · Opened notification')
          : L('屏幕已解锁', 'Screen unlocked')
      );
      return;
    }

    state.pinFailures += 1;
    state.pinShake = true;
    if (state.pinFailures >= 5) {
      startPinCooldown(30);
    }
    renderAll();

    if (!isCapture) {
      pinClearTimer = setTimeout(() => {
        pinClearTimer = null;
        state.pinBuffer = '';
        state.pinShake = false;
        if (state.view === 'pin-pad') renderAll();
      }, 220);
    }
  }

  function handlePinBackspace() {
    if (state.pinCooldownSec > 0) return;
    if (pinClearTimer) {
      clearTimeout(pinClearTimer);
      pinClearTimer = null;
      state.pinBuffer = '';
      state.pinShake = false;
      renderAll();
      return;
    }
    if (!state.pinBuffer.length) return;
    state.pinBuffer = state.pinBuffer.slice(0, -1);
    renderAll();
  }

  function handlePinCancel() {
    if (pinClearTimer) {
      clearTimeout(pinClearTimer);
      pinClearTimer = null;
    }
    state.pinBuffer = '';
    state.pinShake = false;
    state.pendingNotifTarget = null;
    state.view = 'lock';
    renderAll();
  }

  function triggerIncomingCall() {
    const wasSleeping = state.sleeping;
    state.sleeping = false;
    if (wasSleeping && config.pinEnabled) {
      state.pinUnlocked = false;
      state.view = 'lock';
    } else if (state.view === 'arcade') {
      state.arcadePaused = true;
    } else if (state.view === 'lock' && (!config.pinEnabled || state.pinUnlocked)) {
      state.view = 'home';
    }
    state.callConnected = false;
    state.callSec = 0;
    clearInterval(callTimer);
    state.overlay = 'call-preempt';
    renderAll();
  }

  function gotoPageOrOverlay(rawTarget) {
    const target = normalizeAlias(rawTarget);
    state.sleeping = false;
    clearInterval(usbTimer);

    if (target === 'lock') {
      state.overlay = null;
      state.pinUnlocked = false;
      state.pinBuffer = '';
      state.pinShake = false;
      state.view = 'lock';
      renderAll();
      return;
    }
    if (target === 'pin-pad') {
      state.overlay = null;
      state.pinUnlocked = false;
      state.pinBuffer = '';
      state.pinShake = false;
      state.view = 'pin-pad';
      renderAll();
      return;
    }
    if (target === 'call-preempt') {
      triggerIncomingCall();
      return;
    }

    state.pinUnlocked = true;

    if (target === 'shade') {
      if (state.view === 'lock' || state.view === 'pin-pad' || state.view === 'arcade') state.view = 'home';
      state.overlay = 'shade';
      scheduleAutoLock();
      renderAll();
      return;
    }
    if (target === 'usb-sheet') {
      if (state.view === 'lock' || state.view === 'pin-pad' || state.view === 'arcade') state.view = 'home';
      scheduleAutoLock();
      renderAll();
      startUsbSheetCountdown();
      return;
    }
    if (target === 'qr-modal') {
      if (state.view === 'lock' || state.view === 'pin-pad' || state.view === 'arcade') state.view = 'wifi';
      state.qrKind = params.get('qrKind') || 'wifi-main';
      state.qrShowSecret = false;
      state.overlay = 'qr-modal';
      scheduleAutoLock();
      renderAll();
      return;
    }
    if (target === 'confirm') {
      state.view = 'system';
      state.confirmAction = params.get('confirmAction') || 'ota-rollback';
      state.overlay = 'confirm';
      scheduleAutoLock();
      renderAll();
      return;
    }
    if (target === 'approve') {
      state.view = 'system';
      state.overlay = 'approve';
      scheduleAutoLock();
      renderAll();
      return;
    }
    if (target === 'arcade') {
      state.overlay = null;
      state.arcadePaused = false;
      state.view = 'arcade';
      scheduleAutoLock();
      renderAll();
      return;
    }

    const validViews = ['home', 'cellular', 'wifi', 'power', 'comms', 'system', 'plugins'];
    state.overlay = null;
    state.view = validViews.includes(target) ? target : 'home';
    scheduleAutoLock();
    renderAll();
  }

  /* ---------- Delegated Click Actions inside Screen ---------- */
  elViewport.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act], [data-goto-page], [data-nav]');
    if (!btn) return;

    if (btn.dataset.nav) {
      state.overlay = null;
      state.view = btn.dataset.nav;
      renderAll();
      return;
    }

    if (btn.dataset.gotoPage) {
      gotoPageOrOverlay(btn.dataset.gotoPage);
      return;
    }

    const act = btn.dataset.act;
    switch (act) {
      case 'unlock':
        state.pendingNotifTarget = null;
        handleUnlockAttempt();
        break;

      case 'notif-open': {
        const key = btn.dataset.notifKey || '';
        const list = buildNotifications(state.view === 'lock');
        const hit = list.find((n) => n.key === key) || list[0];
        if (!hit) break;
        const targetObj = {
          page: hit.targetPage || 'home',
          key: hit.key,
          pluginTab: hit.pluginTab || null
        };
        if (state.view === 'lock') {
          handleUnlockAttempt(targetObj);
        } else {
          consumeNotifTarget(targetObj);
          scheduleAutoLock();
          renderAll();
        }
        break;
      }

      case 'notif-next': {
        const list = buildNotifications(true);
        if (list.length > 1) {
          state.notifIdx = (state.notifIdx + 1) % list.length;
          renderAll();
        }
        break;
      }

      case 'notif-dismiss': {
        const list = buildNotifications(true);
        if (list.length > 0) {
          const idx = ((state.notifIdx % list.length) + list.length) % list.length;
          dismissNotifKey(list[idx].key);
          if (state.notifIdx >= list.length - 1 && state.notifIdx > 0) {
            state.notifIdx -= 1;
          }
          showToast(L('已删除该条通知', 'Notification dismissed'));
          renderAll();
        }
        break;
      }

      case 'notif-dismiss-key': {
        const key = btn.dataset.notifKey;
        if (key) {
          dismissNotifKey(key);
          showToast(L('已删除该条通知', 'Notification dismissed'));
          renderAll();
        }
        break;
      }

      case 'notif-clear-all': {
        const list = buildNotifications(false);
        list.forEach((n) => dismissNotifKey(n.key));
        state.notifIdx = 0;
        showToast(L('已清空当前通知列表', 'All notifications cleared'));
        renderAll();
        break;
      }

      case 'notif-restore':
        pushDemoNotifications();
        break;

      case 'pin-digit':
        handlePinDigit(btn.dataset.digit);
        break;

      case 'pin-del':
        handlePinBackspace();
        break;

      case 'pin-cancel':
        handlePinCancel();
        break;

      case 'close-overlay':
        clearInterval(usbTimer);
        state.overlay = null;
        if (state.view === 'arcade') state.arcadePaused = false;
        renderOverlay();
        break;

      case 'open-qr':
        state.qrKind = btn.dataset.qrKind || 'wifi-main';
        state.qrCustomUrl = btn.dataset.qrUrl || '';
        state.qrShowSecret = false;
        state.overlay = 'qr-modal';
        renderOverlay();
        break;

      case 'open-ccc':
        state.overlay = 'ccc-plate';
        renderOverlay();
        break;

      case 'toggle-qr-secret':
        state.qrShowSecret = !state.qrShowSecret;
        renderOverlay();
        break;

      case 'switch-sim': {
        const nextSlot = Number(btn.dataset.slot) || 1;
        if (nextSlot === config.simSlot) return;
        state.confirmAction = `sim-${nextSlot}`;
        state.overlay = 'confirm';
        renderOverlay();
        break;
      }

      case 'sim-rollback-now':
        clearInterval(rollbackTimer);
        state.simRollbackSec = 0;
        config.simSlot = state.simRollbackPrev;
        showToast(L(`已自动回滚恢复至 SIM ${config.simSlot}`, `Reverted to SIM ${config.simSlot}`));
        renderAll();
        break;

      case 'toggle-hst':
        config.hstActive = !config.hstActive;
        renderAll();
        break;

      case 'band-preset':
        state.bandPreset = btn.dataset.preset || 'auto';
        showToast(L('硬件频段掩码读回确认生效', 'Band mask readback verified'));
        renderAll();
        break;

      case 'toggle-band': {
        const b = btn.dataset.band;
        if (b && b in state.bandsOn) {
          state.bandsOn[b] = !state.bandsOn[b];
          renderAll();
        }
        break;
      }

      case 'toggle-nfc':
        state.nfcEnabled = !state.nfcEnabled;
        showToast(
          state.nfcEnabled
            ? L('NFC 一碰连已开启', 'NFC Tap-to-Join enabled')
            : L('NFC 一碰连已关闭', 'NFC Tap-to-Join disabled')
        );
        renderAll();
        break;

      case 'cycle-wisp': {
        const order = ['portal', 'connected', 'standby'];
        state.wispState = order[(order.indexOf(state.wispState) + 1) % order.length];
        config.portalPending = state.wispState === 'portal';
        renderAll();
        break;
      }

      case 'charge-mode':
        config.chargeMode = btn.dataset.mode || 'limit80';
        config.bypassVerified = config.chargeMode === 'limit80' || config.chargeMode === 'storage';
        renderAll();
        break;

      case 'toggle-otg':
        state.otgOn = !state.otgOn;
        renderAll();
        break;

      case 'ack-otp':
        state.otpRead = true;
        showToast(L('验证码 839204 已标记已读', 'OTP 839204 marked as read'));
        renderAll();
        break;

      case 'run-speedtest':
        if (state.speedTesting) return;
        state.speedTesting = true;
        state.speedProgress = 12;
        state.speedDown = 84.5;
        renderAll();
        clearInterval(speedTimer);
        speedTimer = setInterval(() => {
          state.speedProgress += 22;
          state.speedDown = Math.min(448.4, state.speedDown + 92.3);
          if (state.speedProgress >= 100) {
            clearInterval(speedTimer);
            state.speedProgress = 100;
            state.speedDown = 442.8;
            state.speedUp = 71.6;
            state.speedPing = 18;
            state.speedTesting = false;
            showToast(L('rmnet_data0 直连测速完成 · 已存射频快照', 'Direct speedtest done · RF snapshot saved'));
          }
          if (state.view === 'system') renderAll();
        }, 260);
        break;

      case 'ask-ota-rollback':
        state.confirmAction = 'ota-rollback';
        state.overlay = 'confirm';
        renderOverlay();
        break;

      case 'ask-return-stock':
        state.confirmAction = 'return-stock';
        state.overlay = 'confirm';
        renderOverlay();
        break;

      case 'ask-reboot':
        state.confirmAction = 'reboot';
        state.overlay = 'confirm';
        renderOverlay();
        break;

      case 'ask-poweroff':
        state.confirmAction = 'poweroff';
        state.overlay = 'confirm';
        renderOverlay();
        break;

      case 'exec-confirm': {
        const action = state.confirmAction;
        state.overlay = null;
        if (action === 'sim-1' || action === 'sim-2') {
          state.simRollbackPrev = config.simSlot;
          config.simSlot = action === 'sim-2' ? 2 : 1;
          state.simRollbackSec = 60;
          clearInterval(rollbackTimer);
          rollbackTimer = setInterval(() => {
            state.simRollbackSec = Math.max(0, state.simRollbackSec - 1);
            if (state.simRollbackSec <= 0) clearInterval(rollbackTimer);
            if (state.view === 'cellular') renderAll();
          }, 1000);
          showToast(L(`已切至 SIM ${config.simSlot} · 60s 驻网看门狗启动`, `Switched to SIM ${config.simSlot} · 60s watchdog armed`));
        } else if (action === 'ota-rollback') {
          showToast(L('已标记切回 versions/A · 看门狗护航生效', 'Staged versions/A rollback · Watchdog armed'));
        } else if (action === 'return-stock') {
          showToast(L('已还原语音 NV · 准备切回原厂 P=A (模拟)', 'Voice NV restored · Slot A staged (sim)'));
        } else if (action === 'reboot') {
          state.poweredOff = false;
          enterSleep();
          setTimeout(() => {
            wakeScreen();
          }, 900);
          return;
        } else if (action === 'poweroff') {
          state.poweredOff = true;
          enterSleep();
          return;
        }
        renderAll();
        break;
      }

      case 'sleep-now':
        state.poweredOff = false;
        enterSleep();
        break;

      case 'plug-tab':
        state.pluginTab = btn.dataset.tab || 'mihomo';
        renderAll();
        break;

      case 'toggle-mihomo':
        state.mihomoOn = !state.mihomoOn;
        renderAll();
        break;

      case 'mihomo-mode': {
        const m = btn.dataset.mode || 'rule';
        state.mihomoMode = m;
        state.mihomoOn = true;
        const mName = m === 'global' ? L('全局', 'Global') : m === 'direct' ? L('直连', 'Direct') : L('规则', 'Rule');
        showToast(L(`分流模式：${mName}`, `Proxy mode: ${mName}`));
        renderAll();
        break;
      }

      case 'mihomo-group': {
        const grp = btn.dataset.group || 'proxy';
        state.mihomoGroup = grp;
        const saved = state.mihomoGroupState[grp];
        if (saved) {
          state.mihomoRegion = saved.region;
          state.mihomoNode = saved.node;
        }
        const grpLabel =
          grp === 'ai' ? 'AI' : grp === 'media' ? L('流媒体', 'Media') : L('主力节点', 'Proxy');
        showToast(L(`BFS 策略组：${grpLabel}`, `BFS Group: ${grpLabel}`));
        renderAll();
        break;
      }

      case 'mihomo-latency': {
        if (state.mihomoTesting) return;
        state.mihomoTesting = true;
        renderAll();
        setTimeout(() => {
          const list = MIHOMO_NODES[state.mihomoRegion] || MIHOMO_NODES.HK;
          list.forEach((nd, idx) => {
            nd.hist = false;
            nd.ms = Math.max(18, nd.ms + (idx % 2 === 0 ? -2 : 3));
          });
          state.mihomoTesting = false;
          showToast(L('节点延迟测速已更新', 'Node latencies updated'));
          if (state.view === 'plugins') renderAll();
        }, 320);
        break;
      }

      case 'mihomo-region': {
        const reg = btn.dataset.region || 'HK';
        state.mihomoRegion = reg;
        const first = (MIHOMO_NODES[reg] || MIHOMO_NODES.HK)[0];
        if (first) state.mihomoNode = first.id;
        if (state.mihomoGroupState[state.mihomoGroup]) {
          state.mihomoGroupState[state.mihomoGroup] = {
            region: state.mihomoRegion,
            node: state.mihomoNode
          };
        }
        renderAll();
        break;
      }

      case 'mihomo-node':
        state.mihomoNode = btn.dataset.node || 'hk1';
        if (state.mihomoGroupState[state.mihomoGroup]) {
          state.mihomoGroupState[state.mihomoGroup] = {
            region: state.mihomoRegion,
            node: state.mihomoNode
          };
        }
        showToast(L('代理节点已切换', 'Proxy node switched'));
        renderAll();
        break;

      case 'adblock-mode':
        state.adblockState = btn.dataset.mode || 'run';
        renderAll();
        break;

      case 'toggle-tailscale':
        state.tailscaleOn = !state.tailscaleOn;
        showToast(
          state.tailscaleOn
            ? L('Tailscale 异地组网已连接', 'Tailscale mesh connected')
            : L('Tailscale 异地组网已断开', 'Tailscale mesh stopped')
        );
        renderAll();
        break;

      case 'toggle-ts-subnet':
        state.tailscaleSubnet = !state.tailscaleSubnet;
        renderAll();
        break;

      case 'lpac-profile': {
        const prof = btn.dataset.profile || 'esim1';
        state.lpacProfile = prof;
        showToast(
          prof === 'esim2'
            ? L('已切至 Profile 2 (日本 Docomo)', 'Switched to Profile 2 (JP Docomo)')
            : L('已切至 Profile 1 (香港漫游 5G)', 'Switched to Profile 1 (HK Roam 5G)')
        );
        renderAll();
        break;
      }

      case 'toggle-antitheft':
        state.locatorPushOn = !state.locatorPushOn;
        renderAll();
        break;

      case 'launch-game': {
        const reqGame = btn.dataset.game || 'snake';
        state.arcadeGame = ARCADE_GAMES.some((g) => g.id === reqGame) ? reqGame : 'snake';
        if (state.arcadeGame === 'snake') resetSnake(false);
        else if (state.arcadeGame === '2048') reset2048(false);
        else state.miniScore = 120;
        state.arcadePaused = false;
        state.overlay = null;
        state.view = 'arcade';
        renderAll();
        break;
      }

      case 'arcade-resume':
        state.arcadePaused = false;
        state.overlay = null;
        renderOverlay();
        break;

      case 'arcade-restart':
        if (state.arcadeGame === 'snake') resetSnake(false);
        else if (state.arcadeGame === '2048') reset2048(false);
        else state.miniScore = 120;
        state.arcadePaused = false;
        state.overlay = null;
        renderAll();
        break;

      case 'arcade-exit':
        state.arcadePaused = false;
        state.overlay = null;
        state.pluginTab = 'arcade';
        state.view = 'plugins';
        renderAll();
        break;

      case 'shade-data':
        state.cellularData = !state.cellularData;
        if (state.cellularData) state.airplaneMode = false;
        renderAll();
        break;

      case 'shade-wifi':
        if (!state.wifiMaster) {
          state.wifiMaster = true;
          state.bandsOn.b6 = true;
        } else {
          state.bandsOn.b6 = !state.bandsOn.b6;
        }
        renderAll();
        break;

      case 'shade-airplane':
        state.airplaneMode = !state.airplaneMode;
        renderAll();
        break;

      case 'shade-bypass':
        if (config.chargeMode === 'limit80' && config.bypassVerified) {
          config.chargeMode = 'full';
          config.bypassVerified = false;
        } else {
          config.chargeMode = 'limit80';
          config.bypassVerified = true;
        }
        renderAll();
        break;

      case 'shade-theme':
        config.theme = config.theme === 'dark' ? 'light' : 'dark';
        renderAll();
        break;

      case 'pick-usb': {
        const role = btn.dataset.role || 'bypass';
        state.usbRole = role;
        clearInterval(usbTimer);
        if (role === 'bypass') {
          config.chargeMode = 'limit80';
          config.bypassVerified = true;
          state.otgOn = false;
        } else if (role === 'fast') {
          config.chargeMode = 'full';
          config.bypassVerified = false;
          state.otgOn = false;
        } else if (role === 'otg') {
          state.otgOn = true;
        }
        const roleLabel = btn.querySelector('.row-tile-title')?.textContent || role;
        state.overlay = null;
        showToast(L(`USB-C 已切换为：${roleLabel}`, `USB-C role: ${roleLabel}`));
        renderAll();
        break;
      }

      case 'call-answer':
        state.callConnected = true;
        state.callSec = 1;
        renderOverlay();
        clearInterval(callTimer);
        callTimer = setInterval(() => {
          state.callSec++;
          if (state.overlay === 'call-preempt') renderOverlay();
          else clearInterval(callTimer);
        }, 1000);
        break;

      case 'call-voicemail':
        clearInterval(callTimer);
        state.voicemailCount++;
        state.overlay = null;
        if (state.view === 'arcade') state.arcadePaused = false;
        showToast(L('已转入本机自动答录语音箱', 'Forwarded to local voicemail'));
        renderAll();
        break;

      case 'call-hangup': {
        const wasIncomingRing = !state.callConnected;
        clearInterval(callTimer);
        state.callConnected = false;
        if (wasIncomingRing) {
          state.missedCallCount += 1;
          state.missedCallSeq += 1;
          state.notifIdx = 0;
        }
        state.overlay = null;
        if (state.view === 'arcade') state.arcadePaused = false;
        renderAll();
        break;
      }
    }
  });

  // Double-tap / click on sleeping screen wakes to Lock Cover
  let lastSleepTap = 0;
  elSleep.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastSleepTap < 420) {
      wakeScreen();
    } else {
      lastSleepTap = now;
    }
  });

  /* ---------- Topbar Pull-Down & Arcade >=600ms Hold Escape ---------- */
  function resetHoldBar() {
    cancelAnimationFrame(holdRaf);
    holdRaf = 0;
    const fill = document.getElementById('tb-hold-fill');
    const lbl = document.getElementById('tb-hold-label');
    if (fill) fill.style.width = '0%';
    if (lbl) lbl.textContent = L('长按顶栏暂停退出', 'Hold top bar to pause');
  }

  elTopbar.addEventListener('pointerdown', (e) => {
    if (state.sleeping) return;
    if (state.view === 'arcade') {
      e.stopPropagation();
      if (state.overlay) return;
      holdStart = performance.now();
      holdTriggered = false;
      const fill = document.getElementById('tb-hold-fill');
      const lbl = document.getElementById('tb-hold-label');
      function stepHold(now) {
        const elapsed = now - holdStart;
        const pct = Math.min(100, (elapsed / 600) * 100);
        if (fill) fill.style.width = `${pct.toFixed(1)}%`;
        if (lbl) lbl.textContent = L('继续按住呼出菜单…', 'Keep holding…');
        if (elapsed >= 600) {
          holdTriggered = true;
          resetHoldBar();
          state.arcadePaused = true;
          state.overlay = 'arcade-pause';
          renderOverlay();
          return;
        }
        holdRaf = requestAnimationFrame(stepHold);
      }
      holdRaf = requestAnimationFrame(stepHold);
    }
  });

  window.addEventListener('pointerup', () => {
    if (holdRaf) resetHoldBar();
  });
  window.addEventListener('pointercancel', () => {
    if (holdRaf) resetHoldBar();
  });

  elTopbar.addEventListener('click', () => {
    if (state.sleeping || state.view === 'lock' || state.view === 'pin-pad') return;
    if (state.view === 'arcade') {
      if (!holdTriggered && !state.overlay) {
        showToast(L('防误触已锁定 · 请长按顶栏 0.6s 暂停退出', 'Touch locked in game · Hold top bar 0.6s to exit'));
      }
      return;
    }
    state.overlay = state.overlay === 'shade' ? null : 'shade';
    renderOverlay();
  });

  /* ---------- Screen Swipe Gestures (Unlock / Shade / Horizontal 1+N+P) ---------- */
  let gesture = null;

  elViewport.addEventListener('pointerdown', (e) => {
    if (state.sleeping) return;
    scheduleAutoLock();
    if (e.target.closest('input[type="range"]')) return;
    const rect = elViewport.getBoundingClientRect();
    const lockDeck = e.target.closest('.lock-notif-deck');
    const shadeRow = e.target.closest('.shade-notif-row');
    const inShadeList = Boolean(e.target.closest('.shade-notif-list'));
    gesture = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      startView: state.view,
      startOverlay: state.overlay,
      onLockDeck: Boolean(lockDeck),
      shadeNotifKey: shadeRow ? shadeRow.dataset.notifRow || '' : '',
      inShadeList
    };
  });

  elViewport.addEventListener('pointerup', (e) => {
    if (!gesture || state.sleeping) return;
    const g = gesture;
    gesture = null;
    const rect = elViewport.getBoundingClientRect();
    const ex = e.clientX - rect.left;
    const ey = e.clientY - rect.top;
    const dx = ex - g.x;
    const dy = ey - g.y;

    // 1. Shade interactions: horizontal swipe-left deletes card; swipe-up outside scroll list closes shade
    if (g.startOverlay === 'shade') {
      if (g.shadeNotifKey && dx < -34 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        dismissNotifKey(g.shadeNotifKey);
        showToast(L('已删除该条通知', 'Notification dismissed'));
        renderAll();
        return;
      }
      if (!g.inShadeList && dy < -28 && Math.abs(dy) > Math.abs(dx)) {
        state.overlay = null;
        renderOverlay();
      }
      return;
    }

    // Ignore swipes when any modal/overlay is open or inside active Arcade game (Gesture Lock!)
    if (state.overlay || g.startView === 'arcade' || state.view === 'arcade') {
      return;
    }

    // 2. Lock screen notification deck horizontal swipe (left = dismiss, right = next) & swipe-up unlock
    if (g.startView === 'lock') {
      if (g.onLockDeck && Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        const list = buildNotifications(true);
        if (list.length > 0) {
          if (dx < 0) {
            const idx = ((state.notifIdx % list.length) + list.length) % list.length;
            dismissNotifKey(list[idx].key);
            if (state.notifIdx >= list.length - 1 && state.notifIdx > 0) state.notifIdx -= 1;
            showToast(L('已删除该条通知', 'Notification dismissed'));
          } else if (list.length > 1) {
            state.notifIdx = (state.notifIdx + 1) % list.length;
          }
          renderAll();
        }
        return;
      }
      if (dy < -32 && Math.abs(dy) > Math.abs(dx)) {
        state.pendingNotifTarget = null;
        handleUnlockAttempt();
      }
      return;
    }

    // Block Shade pull-down and horizontal swipes while on Lock or PIN Pad
    if (g.startView === 'lock' || g.startView === 'pin-pad' || state.view === 'lock' || state.view === 'pin-pad') {
      return;
    }

    // 3. Pull-down Shade from top 36px zone
    if (g.y <= 36 && dy > 26 && Math.abs(dy) > Math.abs(dx)) {
      state.overlay = 'shade';
      renderOverlay();
      return;
    }

    // 4. Horizontal page swipe across 1 + N + P
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      const nav = getNavPages();
      const idx = nav.indexOf(state.view);
      if (idx === -1) return;
      const nextIdx = dx < 0 ? Math.min(nav.length - 1, idx + 1) : Math.max(0, idx - 1);
      if (nextIdx !== idx) {
        state.view = nav[nextIdx];
        renderAll();
      }
    }
  });

  // Keyboard support (PIN pad digits/Backspace/Esc + Arcade arrow keys + Esc to close overlay)
  window.addEventListener('keydown', (e) => {
    scheduleAutoLock();
    if (e.key === 'Escape' && state.overlay) {
      if (state.overlay === 'arcade-pause') state.arcadePaused = false;
      state.overlay = null;
      renderOverlay();
      return;
    }
    if (state.view === 'pin-pad' && !state.overlay && !state.sleeping) {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handlePinDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handlePinBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handlePinCancel();
      }
      return;
    }
    if (state.view === 'arcade' && !state.overlay && !state.sleeping) {
      const keyMap = {
        ArrowUp: 'up',
        KeyW: 'up',
        ArrowDown: 'down',
        KeyS: 'down',
        ArrowLeft: 'left',
        KeyA: 'left',
        ArrowRight: 'right',
        KeyD: 'right'
      };
      if (keyMap[e.code]) {
        e.preventDefault();
        handleArcadeDirection(keyMap[e.code]);
        drawArcadeCanvas(performance.now());
      }
    }
  });

  /* ---------- Physical Power Button & Standalone Studio Controls ---------- */
  function handlePowerButton() {
    if (state.sleeping) {
      wakeScreen();
      return;
    }
    if (state.view === 'arcade') {
      if (state.overlay === 'arcade-pause') {
        state.arcadePaused = false;
        state.overlay = null;
        state.pluginTab = 'arcade';
        state.view = 'plugins';
        renderAll();
      } else {
        state.arcadePaused = true;
        state.overlay = 'arcade-pause';
        renderOverlay();
      }
      return;
    }
    enterSleep();
  }

  function updateStudioChrome() {
    const badge = document.getElementById('studio-page-badge');
    if (badge) {
      const nav = getNavPages();
      const idx = nav.indexOf(state.view);
      badge.textContent =
        idx >= 0 ? `${idx + 1} / ${nav.length} · ${state.view}` : `SYS · ${state.sleeping ? 'sleep' : state.view}`;
    }

    document.querySelectorAll('#studio-jump-group .st-pill').forEach((pill) => {
      const g = pill.dataset.goto;
      const isAct = (state.overlay === 'shade' && g === 'shade') || (!state.overlay && state.view === g);
      pill.classList.toggle('active', isAct);
    });

    const pinLbl = document.getElementById('trig-pin-label');
    if (pinLbl) {
      pinLbl.textContent = L(
        `锁屏 PIN：${config.pinEnabled ? '开启' : '关闭'}`,
        `PIN Lock: ${config.pinEnabled ? 'ON' : 'OFF'}`
      );
    }

    const hstLbl = document.getElementById('trig-hst-label');
    if (hstLbl) {
      hstLbl.textContent = L(
        `高铁 HST：${config.hstActive ? '开启' : '关闭'}`,
        `HST Mode: ${config.hstActive ? 'ON' : 'OFF'}`
      );
    }

    const bypLbl = document.getElementById('trig-bypass-label');
    if (bypLbl) {
      const on = config.bypassVerified && config.chargeMode !== 'full';
      bypLbl.textContent = on ? L('80% 真旁路 (0mA)', '80% 0mA Bypass') : L('PD 全速快充', 'PD Fast Charge');
    }

    const thmLbl = document.getElementById('trig-theme-label');
    if (thmLbl) {
      thmLbl.textContent = L(
        `主题：${config.theme === 'light' ? '浅色' : '深色'}`,
        `Theme: ${config.theme === 'light' ? 'Light' : 'Dark'}`
      );
    }

    const wpNames = {
      aurora: L('极光', 'Aurora'),
      graphite: L('石墨', 'Graphite'),
      ember: L('琥珀', 'Ember')
    };
    const wpLbl = document.getElementById('trig-wp-label');
    if (wpLbl) {
      wpLbl.textContent = L(
        `壁纸：${wpNames[config.wallpaper] || '极光'}`,
        `Wallpaper: ${wpNames[config.wallpaper] || 'Aurora'}`
      );
    }

    const locLbl = document.getElementById('trig-locale-label');
    if (locLbl) {
      locLbl.textContent = L('语言：中文', 'Lang: EN');
    }
  }

  document.getElementById('bezel-power-btn')?.addEventListener('click', handlePowerButton);
  document.getElementById('trig-power')?.addEventListener('click', handlePowerButton);

  document.getElementById('trig-pin')?.addEventListener('click', () => {
    config.pinEnabled = !config.pinEnabled;
    resetPinLockoutState();
    if (!config.pinEnabled) {
      state.pinUnlocked = true;
      if (state.view === 'pin-pad') state.view = 'home';
    } else if (state.view === 'lock') {
      state.pinUnlocked = false;
    }
    if (syncChannel) {
      try {
        syncChannel.postMessage({ type: 'pinn:pin-toggle', pinEnabled: config.pinEnabled, source: 'screen-studio' });
      } catch (_) {}
    }
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          { type: 'pinn:screen-event', event: 'pin-toggle', pinEnabled: config.pinEnabled },
          '*'
        );
      } catch (_) {}
    }
    scheduleAutoLock();
    renderAll();
  });

  document.getElementById('trig-usb')?.addEventListener('click', () => {
    state.sleeping = false;
    state.poweredOff = false;
    if (state.overlay === 'usb-sheet') {
      clearInterval(usbTimer);
      state.overlay = null;
      renderOverlay();
      return;
    }
    if (config.usbPlugDrawer === false) {
      localizeStaticDom();
      renderAll();
      showToast(L('USB 已连接（插线弹窗已在 Web 关闭）', 'USB connected (plug-in sheet disabled in Web)'));
      return;
    }
    if ((state.view === 'lock' || state.view === 'pin-pad') && (!config.pinEnabled || state.pinUnlocked)) {
      state.view = 'home';
    }
    localizeStaticDom();
    renderAll();
    startUsbSheetCountdown();
  });

  document.getElementById('trig-call')?.addEventListener('click', triggerIncomingCall);
  document.getElementById('trig-notif')?.addEventListener('click', pushDemoNotifications);

  document.getElementById('trig-hst')?.addEventListener('click', () => {
    config.hstActive = !config.hstActive;
    renderAll();
  });

  document.getElementById('trig-bypass')?.addEventListener('click', () => {
    if (config.chargeMode === 'full') {
      config.chargeMode = 'limit80';
      config.bypassVerified = true;
    } else {
      config.chargeMode = 'full';
      config.bypassVerified = false;
    }
    renderAll();
  });

  document.getElementById('trig-theme')?.addEventListener('click', () => {
    config.theme = config.theme === 'dark' ? 'light' : 'dark';
    renderAll();
  });

  document.getElementById('trig-wallpaper')?.addEventListener('click', () => {
    const order = ['aurora', 'graphite', 'ember'];
    config.wallpaper = order[(order.indexOf(config.wallpaper) + 1) % order.length];
    renderAll();
  });

  document.getElementById('trig-locale')?.addEventListener('click', () => {
    const next = state.locale === 'en' ? 'zh-CN' : 'en';
    setLocale(next);
    try {
      localStorage.setItem('pinn.v3.locale', state.locale);
    } catch (_) {}
    if (syncChannel) {
      try {
        syncChannel.postMessage({ type: 'pinn:locale', locale: state.locale, source: 'screen-studio' });
      } catch (_) {}
    }
    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage({ type: 'pinn:screen-event', event: 'locale', locale: state.locale }, '*');
      } catch (_) {}
    }
    renderAll();
  });

  document.getElementById('trig-crash')?.addEventListener('click', () => {
    state.sleeping = false;
    cancelAnimationFrame(arcadeRaf);
    state.arcadePaused = false;
    state.overlay = null;
    state.pluginTab = 'arcade';
    state.view = 'plugins';
    renderAll();
    showToast(L('小程序崩溃 (SIGSEGV) · 已隔离并恢复', 'Applet crashed (SIGSEGV) · Isolated & recovered'));
  });

  document.getElementById('studio-jump-group')?.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-goto]');
    if (pill) gotoPageOrOverlay(pill.dataset.goto);
  });

  /* ---------- Live Sync Bridge (postMessage + BroadcastChannel + storage) ---------- */
  function handleIncomingSyncMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.liveTelemetry && typeof msg.liveTelemetry === 'object') {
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
    if (msg.type === 'pinn:screen-config' && msg.config && typeof msg.config === 'object') {
      applyExternalConfig(msg.config);
    } else if (msg.type === 'pinn:locale' && msg.locale) {
      if (config.syncAppearance !== false) {
        const nextLoc = normalizeLocale(msg.locale);
        if (nextLoc && nextLoc !== state.locale) {
          setLocale(nextLoc);
          renderAll();
        }
      }
    } else if (msg.type === 'pinn:screen-goto' && msg.page) {
      gotoPageOrOverlay(msg.page);
    }
  }

  window.addEventListener('message', (e) => {
    handleIncomingSyncMessage(e && e.data);
  });

  if (syncChannel) {
    syncChannel.addEventListener('message', (e) => {
      handleIncomingSyncMessage(e && e.data);
    });
  }

  if (!isCapture) {
    window.addEventListener('storage', (e) => {
      if (!e) return;
      if (e.key === 'pinn.v3.screenConfig' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') applyExternalConfig(parsed);
        } catch (_) {}
      } else if (e.key === 'pinn.v3.locale' && e.newValue) {
        if (config.syncAppearance !== false) {
          const nextLoc = normalizeLocale(e.newValue);
          if (nextLoc && nextLoc !== state.locale) {
            setLocale(nextLoc);
            renderAll();
          }
        }
      }
    });
  }

  /* ---------- Subtle Live Telemetry Pulse (Disabled in ?capture=1) ---------- */
  if (!isCapture && params.get('embed') !== '1') {
    liveWaveTimer = setInterval(() => {
      if (state.sleeping || state.overlay || (state.view !== 'home' && state.view !== 'lock')) return;
      state.waveTick = (state.waveTick + 1) % 15;
      const delta = ((state.waveTick % 5) - 2) * 3.4;
      state.downMbps = Math.max(380, Math.min(468, 428.6 + delta));
      state.upMbps = Math.max(52, Math.min(78, 64.2 + delta * 0.25));
      renderAll();
    }, 1800);
  }

  /* ---------- Boot Initialization ---------- */
  initStartupConfig();
  resetSnake(true);
  reset2048(true);

  const initialPage = params.get('page');
  if (initialPage) {
    gotoPageOrOverlay(initialPage);
  } else {
    renderAll();
  }

  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'pinn:screen-ready', locale: state.locale }, '*');
    } catch (_) {}
  }
})();
