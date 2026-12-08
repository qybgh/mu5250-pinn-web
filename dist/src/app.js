/* SPDX-License-Identifier: Apache-2.0 */
/* PINN v3 Production Web Application Controller */
(() => {
  'use strict';

  const Radio = window.PinnRadio;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const paths = window.PinnIcons || {};
  const icon = name => {
    const symbol = Object.hasOwn(paths, name) ? name : 'grid';
    return '<svg class="icon" data-symbol="' + symbol + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + paths[symbol] + '"/></svg>';
  };
  function hydrateIcons(root = document) {
    $$('[data-icon]', root).forEach(el => { el.innerHTML = icon(el.dataset.icon); });
  }

  const NINE_STATES = ['normal', 'empty', 'missing', 'stale', 'offline', 'error', 'readonly', 'busy', 'unknown'];
  const params = new URLSearchParams(location.search);
  const diagParam = params.get('diag_state') || params.get('state');
  let diagOverrideState = NINE_STATES.includes(diagParam) ? diagParam : null;

  const SCENE_ALIAS = {
    connection: 'cellular', apn: 'sim', esim: 'sim', network: 'usage', history: 'usage', bands: 'tuning', celllock: 'neighbors',
    main: 'wifi', nfc: 'wifi', connected: 'clients', messages: 'sms', comms: 'sms', charging: 'power', device: 'power',
    display: 'screen', sleep: 'performance', cooling: 'performance', versions: 'update', ota: 'update', maintenance: 'update', system: 'backup',
    apps: 'store', plugins: 'store', files: 'store', terminal: 'installed', 'lost-card': 'installed', settings: 'appearance'
  };

  function resolveScene(raw) {
    if (!raw) return 'overview';
    const str = String(raw).trim();
    const groups = window.PinnCatalog.navigation.groups.flatMap(g => g.destinations);
    if (str.includes('#')) {
      const hashPart = str.split('#').pop();
      let byHash = SCENE_ALIAS[hashPart] || hashPart;
      for (const d of groups) {
        const sec = d.sections.find(s => s.id === hashPart);
        if (sec && sec.scenes[0]) { byHash = sec.scenes[0]; break; }
      }
      if (window.PinnCatalog.features.some(f => f.scene === byHash)) return byHash;
    }
    const clean = str.replace(/^\/+/, '');
    const mapped = SCENE_ALIAS[clean] || clean;
    if (window.PinnCatalog.features.some(f => f.scene === mapped)) return mapped;
    const dest = groups.find(d => d.id === mapped);
    if (dest) return dest.sections[0]?.scenes[0] || 'overview';
    return 'overview';
  }

  function loadSavedPref(key, allowed, fallback) {
    try {
      const v = localStorage.getItem('pinn.v3.' + key);
      if (v && allowed.includes(v)) return v;
    } catch {}
    return fallback;
  }

  const state = {
    focus: true,
    topologyExpanded: null,
    material: loadSavedPref('material', ['A', 'B', 'C'], 'A'),
    theme: loadSavedPref('theme', ['light', 'dark'], 'light'),
    radioProfile: 'sa_v3',
    viewport: 'auto',
    background: 'contour',
    status: diagOverrideState || 'normal',
    scope: 'target',
    locale: loadSavedPref('locale', ['zh-CN', 'en'], 'zh-CN'),
    scene: resolveScene(location.hash || 'overview'),
    reduced: false,
    noBlur: false,
    loading: true,
    band: '5',
    wifiBusy: false,
    dictionary: {},
    dictionaryReady: false,
    wifi: {
      enabled: true,
      broadcast: true,
      isolate: false,
      advOpen: false,
      nfc: false,
      idleSleep: true,
      pwRevealed: false,
      revealedPsk: '',
      baseRev: 0,
      dualMac: '24+5',
      coverage: '100',
      current: { combo: '2g_5g', ssid: '', ssid2g: '', security: 'wpa2wpa3', password: '', country: 'CN', txpower: '23', idleMin: '0', ch24: 'auto', w24: '40', ch5: 'auto', w5: '160', ch6: 'auto', w6: '320' }
    },
    form: null
  };
  state.form = { ...state.wifi.current };

  const clients = [];
  const accessLists = { mode: 'deny', scope: 'all', rows: { deny: [], allow: [] } };
  const rememberPassword = { on: false, value: '' };

  const preview = $('#preview');
  const main = $('#main');
  const dialog = $('#overlay');
  const confirmDialog = $('#confirm-dialog');
  const authDialog = $('#auth-dialog');

  let toastTimer, lensTimer, returnFocus, afterClose, dialogKind = '', pendingTab = null, clientNote = null;
  let isImeComposing = false;
  let dictionary = {};
  let dictionaryReady = false;
  let dictionaryRequest = null;
  let lockoutTimer = null;
  let initialHydrating = false;

  const LIVE_POLL_SCENES = new Set(['overview', 'clients', 'cellular', 'sim', 'power', 'usb', 'performance', 'boot', 'diagnostics', 'calls', 'voicemail']);

  function clearFormDirty(form) {
    if (form && form.dataset) {
      delete form.dataset.v3Dirty;
      const curRev = Number(api?.getRev?.() || 0);
      if (curRev >= 1) form.dataset.baseRev = String(curRev);
      else delete form.dataset.baseRev;
    }
  }

  function canPollRerenderMain() {
    if (isImeComposing || state.wifiBusy) return false;
    if (bridge?.isPointerBusyInMain?.()) return false;
    if (dialog.open || confirmDialog.open || authDialog?.open) return false;
    if (state.scene === 'wifi' && (wifiDirtyKeys().length > 0 || state.wifi.pwRevealed)) return false;
    if (main.querySelector('form[data-v3-dirty="1"], details.advanced[open], form details[open], iframe.v3-luci-sandbox-frame')) return false;
    const ae = document.activeElement;
    if (ae && main.contains(ae) && ae.matches('input, textarea, select, [contenteditable="true"]')) return false;
    return true;
  }

  function updateLiveChromeInPlace() {
    connection();
    updateConnBar();
    updateFooterMeta();
  }

  const ui = window.PinnInteraction.create({
    esc: escape,
    locale: () => state.locale,
    dictionary: () => dictionary,
    position: d => positionDialog(d),
    onLock: () => { products.sync(); refreshWifi(); },
    onReconnect: () => renderMain()
  });

  const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mediaTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const blurSupported = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
  const refractionSupported = /(?:Chrome|Chromium|Edg)\//.test(navigator.userAgent) && !/(?:CriOS|FxiOS)/.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url("#x")');

  const products = window.PinnProducts.create({
    state,
    dictionary: () => dictionary,
    esc: escape,
    icon,
    banner,
    showDialog,
    closeDialog,
    toast,
    ui,
    refresh: () => renderMain(),
    navigate: scene => navigate(scene),
    preferences: d => applyPreferences(d),
    clientList: opts => clientRows(opts),
    demoName: s => s,
    radioSummary: () => radioSummary(),
    accessLists,
    clients,
    rememberPassword,
    carrierDetail
  });

  const T = (zh, fb) => products.t(zh, fb);

  let bridge = null;

  const api = window.PinnApi.create({
    onAuthRequired: () => openAuthModal(),
    onConflict: info => showConflictDialog(info),
    onReconcileStart: () => {
      if (!diagOverrideState) state.status = 'unknown';
      updateConnBar();
      renderMain();
    },
    onReconcileRecovered: ({ bootstrap }) => {
      if (!diagOverrideState) state.status = 'normal';
      if (bootstrap?.ok && bootstrap.data) bridge.applyBootstrapBundle(bootstrap.data);
      updateConnBar();
      renderMain();
      toast(T('已恢复连接并重新核对设备状态 (#', 'Reconnected & verified device state (#') + api.getRev() + ')');
    },
    onTransportChange: () => {
      updateConnBar();
      updateFooterMeta();
    },
    onBootstrap: (bundle, meta) => {
      const res = typeof bridge.onBootstrap === 'function'
        ? bridge.onBootstrap(bundle, meta)
        : (bridge.applyBootstrapBundle(bundle), { ok: true });
      if (!res || res.ok !== true) {
        updateFooterMeta();
        return (res && typeof res === 'object') ? res : { ok: false };
      }
      state.loading = false;
      updateFooterMeta();
      renderMain();
      return { ok: true };
    },
    onStatusPoll: st => {
      bridge.applyStatusPayload(st);
      if (!diagOverrideState && !api.isReconciling()) {
        state.status = st?.read_error ? 'error' : (st?.readonly ? 'readonly' : 'normal');
      }
      updateLiveChromeInPlace();
      if (LIVE_POLL_SCENES.has(state.scene) && canPollRerenderMain()) {
        renderMain();
      }
    },
    onSectionPoll: extras => {
      if (extras.clients_get) bridge.applyBootstrapBundle({ clients_get: extras.clients_get });
      if (extras.power_status) bridge.applyPowerPayload(extras.power_status);
      if (extras.sim_status) bridge.applyBootstrapBundle({ sim: extras.sim_status });
      if (extras.voice_status) bridge.applyBootstrapBundle({ voice: extras.voice_status });
      if (extras.boot_status) bridge.applyBootPayload(extras.boot_status);
      updateLiveChromeInPlace();
      if (LIVE_POLL_SCENES.has(state.scene) && canPollRerenderMain()) {
        renderMain();
      }
    },
    onPollError: () => {
      if (!diagOverrideState && !api.isReconciling()) {
        state.status = 'stale';
        updateLiveChromeInPlace();
        if (canPollRerenderMain()) renderMain();
      }
    },
    onSecretsChanged: () => renderMain(),
    getActiveSectionActions: () => {
      if (state.scene === 'overview' || state.scene === 'clients') return ['clients_get'];
      if (state.scene === 'power') return ['power_status'];
      if (state.scene === 'sim') return ['sim_status'];
      if (state.scene === 'calls' || state.scene === 'voicemail') return ['voice_status'];
      if (state.scene === 'boot') return ['boot_status'];
      return [];
    }
  });

  function mapAccessRows(raw) {
    if (!Array.isArray(raw)) return null;
    return raw.map((e, i) => {
      if (e && typeof e === 'object') {
        const mac = String(e.mac || '').trim();
        return { id: 'acc-' + i + '-' + mac, name: String(e.name || mac || ''), mac, note: String(e.note || '') };
      }
      const mac = String(e || '').trim();
      return { id: 'acc-' + i + '-' + mac, name: mac, mac, note: '' };
    });
  }

  function syncAccessListsFromPayload(accObj) {
    if (!accObj || typeof accObj !== 'object') return;
    if (accObj.mode === 'allow' || accObj.mode === 'deny') accessLists.mode = accObj.mode;
    if (accObj.lists && typeof accObj.lists === 'object') {
      const denyRows = mapAccessRows(accObj.lists.deny);
      const allowRows = mapAccessRows(accObj.lists.allow);
      if (denyRows) accessLists.rows.deny = denyRows;
      if (allowRows) accessLists.rows.allow = allowRows;
    }
    const activeRows = mapAccessRows(accObj.entries) || mapAccessRows(accObj.macs);
    if (activeRows && (accObj.mode === 'allow' || accObj.mode === 'deny')) {
      if (!(accObj.lists && Array.isArray(accObj.lists[accObj.mode]))) {
        accessLists.rows[accObj.mode] = activeRows;
      }
    }
  }

  const origApiGet = api.get.bind(api);
  api.get = async (action, params, opts) => {
    const r = await origApiGet(action, params, opts);
    if (action === 'access_get' && r?.ok && r.data) syncAccessListsFromPayload(r.data);
    return r;
  };
  const origApiPost = api.post.bind(api);
  api.post = async (action, payload, opts) => {
    const r = await origApiPost(action, payload, opts);
    if (action === 'access_set' && r?.ok && r.data) syncAccessListsFromPayload(r.data);
    return r;
  };

  const audioVonr = window.PinnAudioVonr.create({
    api,
    esc: escape,
    icon,
    maskedValue: (f, r, m, lz, le) => bridge.maskedValue(f, r, m, lz, le),
    t: T,
    ui,
    toast,
    onStateChange: () => {
      if (state.scene === 'calls') renderMain();
    },
    onVoiceSocketMessage: msg => {
      bridge.applyBootstrapBundle({ voice: msg });
      if (state.scene === 'calls') renderMain();
    }
  });

  const luciSandbox = window.PinnLuciSandbox.create({
    api,
    esc: escape,
    t: T,
    getAppearance: () => ({
      theme: state.theme,
      accent: products.v3.state.prefs.accent,
      locale: state.locale
    })
  });

  bridge = window.PinnV3Bridge.create({
    api,
    state,
    v3: products.v3.state,
    products,
    ui,
    audioVonr,
    luciSandbox,
    esc: escape,
    icon,
    banner,
    toast,
    showDialog,
    closeDialog,
    radioSummary: () => radioSummary(),
    clearFormDirty,
    isWifiDirty: () => wifiDirtyKeys().length > 0,
    refresh: () => renderMain(),
    navigate: scene => navigate(scene),
    clients,
    accessLists,
    clientRows: opts => clientRows(opts),
    applyPreferences
  });

  const origApplyBootstrapBundle = bridge.applyBootstrapBundle;
  bridge.applyBootstrapBundle = b => {
    origApplyBootstrapBundle(b);
    if (b && (b.access || b.access_get)) {
      syncAccessListsFromPayload(b.access || b.access_get);
    }
  };

  bridge.installRendererHooks();

  // ---- Non-dismissible Root Login Modal ----
  function openAuthModal(errorMsg = '') {
    if (!authDialog) return;
    const until = api.getLockoutUntil();
    const lockLeft = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    const lockHtml = lockLeft > 0
      ? '<p class="auth-lockout-banner" id="auth-lockout-msg">' + T('登录尝试过于频繁，请 ', 'Too many failed attempts; retry in ') + '<b class="v3-mono">' + lockLeft + '</b>' + T(' 秒后再试', ' s') + '</p>'
      : '';

    authDialog.innerHTML = '<div class="auth-dialog-inner">' +
      '<div class="login-brand"><span class="login-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round"><path d="M5.6 15.8a9 9 0 1 1 12.8 0"/><path d="M8.5 13.3a5 5 0 1 1 7 0"/><circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none"/><path d="M12 13.8V20"/></svg></span>' +
      '<div><span class="brand-row"><strong id="auth-dialog-title">OpenWrt</strong><span class="brand-tag">PINN</span></span><p>MU5250 · 25.12.6 · SDX75</p></div></div>' +
      lockHtml +
      '<form class="task-form" id="pinn-root-login-form" novalidate>' +
        '<div class="task-field-grid">' +
          '<div class="task-field"><label for="auth-username">' + T('管理员账号', 'Administrator') + '</label>' +
            '<input id="auth-username" type="text" value="root" readonly disabled autocomplete="username"></div>' +
          '<div class="task-field"><label for="auth-password">' + T('管理员密码', 'Administrator password') + '</label>' +
            '<input id="auth-password" name="password" type="password" autocomplete="current-password" placeholder="' + escape(T('请输入 root 管理员密码', 'Enter root password')) + '"' + (lockLeft > 0 ? ' disabled' : '') + '></div>' +
        '</div>' +
        '<p class="feedback' + (errorMsg ? ' show fail' : '') + '" id="auth-login-fb" aria-live="polite">' + (errorMsg ? '<span>' + escape(errorMsg) + '</span>' : '') + '</p>' +
        '<div class="task-form-footer"><span>' + T('HttpOnly · SameSite=Strict 同源会话', 'Same-origin HttpOnly session') + '</span>' +
          '<div class="footer-actions"><button type="submit" class="button primary" id="auth-submit-btn"' + (lockLeft > 0 ? ' disabled' : '') + '>' + T('登录', 'Sign in') + '</button></div></div>' +
      '</form></div>';

    if (!authDialog.open) {
      authDialog.showModal();
    }
    positionDialog(authDialog);
    $('#auth-password', authDialog)?.focus({ preventScroll: true });

    clearInterval(lockoutTimer);
    if (lockLeft > 0) {
      lockoutTimer = setInterval(() => {
        const rem = Math.max(0, Math.ceil((api.getLockoutUntil() - Date.now()) / 1000));
        const msg = $('#auth-lockout-msg', authDialog);
        const pw = $('#auth-password', authDialog);
        const btn = $('#auth-submit-btn', authDialog);
        if (rem <= 0) {
          clearInterval(lockoutTimer);
          if (msg) msg.remove();
          if (pw) pw.disabled = false;
          if (btn) btn.disabled = false;
        } else if (msg) {
          const b = msg.querySelector('b');
          if (b) b.textContent = String(rem);
        }
      }, 1000);
    }
  }

  authDialog?.addEventListener('cancel', e => {
    // Non-dismissible when unauthenticated
    if (!api.isAuthenticated()) e.preventDefault();
  });

  document.addEventListener('submit', async e => {
    if (e.target.id === 'pinn-root-login-form') {
      e.preventDefault();
      const form = e.target;
      const pw = $('#auth-password', form)?.value || '';
      const fb = $('#auth-login-fb', form);
      const btn = $('#auth-submit-btn', form);
      if (!pw) {
        if (fb) { fb.className = 'feedback show fail'; fb.innerHTML = '<span>' + escape(T('请输入 root 密码', 'Enter root password')) + '</span>'; }
        return;
      }
      const done = ui.busyButton(btn, T('登录中…', 'Signing in…'));
      const res = await api.login(pw);
      done();
      if (res.ok) {
        clearInterval(lockoutTimer);
        if (authDialog.open) authDialog.close();
        await hydrateAuthenticatedSession({ showLoading: true });
      } else if (res.rateLimited) {
        openAuthModal(res.data?.error || T('登录尝试过于频繁，请稍后再试', 'Too many attempts; please wait'));
      } else {
        openAuthModal(res.data?.error || T('管理员密码错误', 'Incorrect root password'));
      }
    }
  });

  function showConflictDialog(info) {
    const rev = info?.currentRev || api.getRev() || '?';
    showDialog(
      'conflict',
      T('配置版本冲突', 'Configuration conflict'),
      '<p>' + escape(T('配置版本冲突：设备端已更新 (#', 'Configuration version conflict: updated on device (#') + rev + T(')。为避免覆盖其他会话或守护进程的变更，已拒绝本次过期提交。', '). Stale submission rejected to avoid silent overwrite.')) + '</p>',
      '<button type="button" class="button" data-close>' + escape(T('关闭', 'Close')) + '</button>' +
      '<button type="button" class="button primary" data-conflict-reload>' + escape(T('重新加载最新状态', 'Reload latest state')) + '</button>'
    );
  }

  function updateConnBar() {
    const bar = $('#conn-bar');
    const txt = $('#conn-text');
    const liveEl = $('#conn-live');
    if (!bar || !txt) return;
    if (api.isReconciling()) {
      bar.hidden = false;
      bar.classList.add('is-reconciling');
      const msg = T('写操作结果未知：已切换只读核对模式，正在轮询设备真实状态（绝不自动重发写请求）…', 'Write outcome unknown: switched to read-only reconciliation (never auto-retrying POST)…');
      txt.textContent = msg;
      if (liveEl) liveEl.textContent = msg;
    } else if (api.isOffline()) {
      bar.hidden = false;
      bar.classList.remove('is-reconciling');
      const msg = T('与设备的连接已中断，正在等待恢复…', 'Connection to the device lost; waiting to reconnect…');
      txt.textContent = msg;
      if (liveEl) liveEl.textContent = msg;
    } else {
      bar.hidden = true;
      bar.classList.remove('is-reconciling');
    }
  }

  function updateFooterMeta() {
    const b = bridge.live.boot;
    const badge = $('#sidebar-slot-badge');
    const dot = $('#sidebar-device-dot');
    const revEl = $('#footer-rev-info');
    if (badge) {
      badge.textContent = b.customVersion + ' (C=' + b.currentSlot + (b.trial ? ' trial' : '') + ')';
    }
    if (dot) {
      dot.style.background = api.isOffline() ? 'var(--fail)' : 'var(--ok)';
    }
    if (revEl) {
      revEl.textContent = api.getRev() >= 1 ? ('config_rev #' + api.getRev() + ' · P=' + b.selectedSlot) : '';
    }
  }

  function applyPreferences(d = {}, opts = {}) {
    if (!opts?.fromBackend) {
      state.prefEpoch = (state.prefEpoch || 0) + 1;
    }
    const rawTheme = d.theme === 'auto'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : d.theme;
    if (['light', 'dark'].includes(rawTheme)) {
      state.theme = rawTheme;
      try { localStorage.setItem('pinn.v3.theme', d.theme === 'auto' ? rawTheme : d.theme); } catch {}
    }
    const matMap = { frosted: 'A', solid: 'B', liquid: 'C', A: 'A', B: 'B', C: 'C' };
    const mappedMat = matMap[d.material];
    if (mappedMat) {
      state.material = mappedMat;
      try { localStorage.setItem('pinn.v3.material', mappedMat); } catch {}
    }
    const loc = d.locale || d.lang;
    if (['zh-CN', 'en'].includes(loc)) {
      state.locale = loc;
      try { localStorage.setItem('pinn.v3.locale', loc); } catch {}
    }
    if (typeof d.reduced === 'boolean') {
      state.reduced = d.reduced;
      if (products.v3.state.switches) products.v3.state.switches['v3:pref_reduced'] = d.reduced;
    }
    if (d.accent && ['graphite', 'aurora', 'amber', 'slate'].includes(d.accent)) {
      state.accent = d.accent;
      products.v3.state.prefs.accent = d.accent;
    }
    if (d.units && ['decimal', 'binary'].includes(d.units)) {
      state.units = d.units;
      products.v3.state.prefs.units = d.units;
    }
    if (typeof d.sync_screen === 'boolean') {
      products.v3.state.prefs.syncScreenAppearance = d.sync_screen;
      if (products.v3.state.switches) products.v3.state.switches['v3:pref_sync_scr'] = d.sync_screen;
    }
    if (bridge?.live) {
      bridge.live.prefs = {
        ...(bridge.live.prefs || {}),
        theme: state.theme,
        material: state.material,
        lang: state.locale,
        accent: state.accent || products.v3.state.prefs.accent,
        units: state.units || products.v3.state.prefs.units,
        reduced: state.reduced,
        sync_screen: products.v3.state.prefs.syncScreenAppearance
      };
    }
    updateMaterial();
    luciSandbox.pushThemeToFrame();
    if (!opts.fromBackend) renderMain();
  }

  function updateMaterial() {
    document.body.classList.toggle('focus-preview', state.focus);
    $$('[data-locale-toggle]').forEach(el => {
      el.textContent = state.locale === 'en' ? '中' : 'EN';
      el.setAttribute('lang', state.locale === 'en' ? 'zh-CN' : 'en');
      el.setAttribute('aria-label', state.locale === 'en' ? '中 · 切换到中文' : 'EN · Switch to English');
    });
    preview.dataset.material = state.material;
    preview.dataset.theme = state.theme;
    preview.dataset.background = state.background;
    if (document.documentElement.dataset.theme !== state.theme) {
      document.documentElement.dataset.theme = state.theme;
    }
    if (document.documentElement.lang !== state.locale) {
      document.documentElement.lang = state.locale;
    }
    $$('[data-theme-toggle]').forEach(el => {
      el.innerHTML = icon(state.theme === 'light' ? 'moon' : 'sun');
      el.setAttribute('aria-label', state.theme === 'light' ? T('切换到深色', 'Switch to dark mode') : T('切换到浅色', 'Switch to light mode'));
    });
    preview.dataset.reduced = String(state.reduced);
    preview.dataset.noBlur = String(state.noBlur);
    preview.classList.toggle('no-native-blur', !blurSupported);
    products.v3.applyAccentPalette();
    const opaque = state.reduced || mediaTransparency.matches;
    const enhanced = state.material === 'C' && refractionSupported && !opaque && !state.noBlur && blurSupported;
    preview.classList.toggle('liquid-ready', enhanced);
    syncDictionary();
    $('#product-navigation').innerHTML = products.nav();
    products.localize();
    products.v3.syncScreenFrame();
    scheduleLenses();
    updateTopology();
    if (dialog.open) positionDialog();
    if (confirmDialog.open) positionDialog(confirmDialog);
  }

  function syncDictionary() {
    if (state.locale === 'en' && !dictionaryReady && !dictionaryRequest) {
      const script = document.createElement('script');
      script.src = './assets/design-web/locale-en.js?v=bfdba788';
      dictionaryRequest = new Promise(resolve => {
        script.onload = () => {
          dictionary = window.PinnLocaleEn || {};
          dictionaryReady = Object.keys(dictionary).length > 0;
          state.dictionary = dictionary;
          state.dictionaryReady = dictionaryReady;
          renderMain();
          resolve();
        };
        script.onerror = () => resolve();
        document.head.append(script);
      }).finally(() => { dictionaryRequest = null; });
    }
  }

  function radioSummary() {
    const p = bridge.live.radio || {
      rat: 'unknown', operator: null, slot: products.v3.state.sim.activeSlot,
      registered: null, dataConnected: !api.isOffline(), bars: null,
      primaryBand: null, primaryWidth: null, nr: null, lte: null, carriers: []
    };
    const effStatus = ['stale', 'offline'].includes(state.status) ? 'offline' : state.status === 'missing' ? 'error' : state.status;
    const sum = Radio.summarize(p, effStatus, state.locale, dictionary);
    if (state.locale === 'en') {
      const trMap = {
        '运营商未上报': 'Carrier not reported',
        '卡槽未知': 'Slot unknown',
        '漫游状态未知': 'Roaming unknown',
        '注册状态未知': 'Registration unknown',
        '频段未知': 'Band unknown',
        '漫游': 'Roaming',
        '本地网络': 'Home network',
        '已注册': 'Registered',
        '未注册': 'Not registered',
        '连接中断': 'Disconnected',
        '读取失败': 'Read failed'
      };
      for (const k of ['operator', 'slot', 'roaming', 'registration', 'primaryBand']) {
        if (trMap[sum[k]]) sum[k] = trMap[sum[k]];
      }
      if (typeof sum.bandwidth === 'string') {
        sum.bandwidth = sum.bandwidth
          .replace(/当前活动\s*/g, 'Active ')
          .replace(/\s*MHz 活动带宽合计/g, ' MHz total active bandwidth');
      }
      if (typeof sum.aggregation === 'string') {
        sum.aggregation = sum.aggregation.replace(/\s*·\s*双连接/g, ' · dual connectivity');
      }
    }
    return sum;
  }

  function connection() {
    const signal = radioSummary();
    const top = products.v3.topbarConclusion(signal);
    const pill = $('#connection-pill');
    if (!pill) return;
    pill.classList.toggle('offline', top.tone === 'offline' || api.isOffline());
    pill.classList.toggle('is-warn', top.tone === 'warn');
    pill.classList.toggle('is-hst', top.tone === 'hst');
    pill.innerHTML = '<i></i>' + escape(api.isOffline() ? T('连接中断', 'Disconnected') : top.text);
  }

  function bars(value) {
    const ariaLbl = value === null ? T('信号格数未知', 'Signal bars unknown') : (value + T(' 格信号（设备上报）', ' signal bars (device reported)'));
    return '<span class="signal-bars" role="img" aria-label="' + escape(ariaLbl) + '">' +
      [1, 2, 3, 4, 5].map(n => '<i class="' + (value !== null && n <= value ? 'lit' : '') + '"></i>').join('') + '</span>';
  }

  function signalMetric(label, m, unit, primary = false) {
    return '<div class="radio-metric' + (primary ? ' radio-metric-primary' : '') + '" data-radio-metric="' + label + '" data-fold="' + (label === 'RSRP' ? 'rsrp' : label === 'RSRQ' ? 'rsrq' : 'noise') + '"><span class="radio-label">' + label +
      '</span><strong>' + m.display + '<small>' + unit + '</small></strong><span class="radio-hint">' +
      (state.status === 'offline' ? T('上次读数', 'Previous') : m.hint) + '</span></div>';
  }

  function fmtOperator(op) {
    if (!op) return '—';
    if (state.locale !== 'en') return String(op);
    return String(op)
      .replace(/中国移动/g, 'China Mobile')
      .replace(/中国联通/g, 'China Unicom')
      .replace(/中国电信/g, 'China Telecom')
      .replace(/中国广电/g, 'China Broadnet');
  }

  function signalCard() {
    const s = radioSummary();
    const simSlot = products.v3.state.sim.activeSlot;
    const simBadge = simSlot === 1 ? T('SIM 1 外置', 'SIM 1 External') : T('SIM 2 贴片', 'SIM 2 Embedded');
    const hstPill = products.v3.state.hstActive
      ? '<span class="v3-capsule is-hst">' + icon('train') + 'HST</span>'
      : (products.v3.state.tuning.hstEnhance ? '<span class="v3-capsule is-hst">' + icon('train') + T('HST 已开', 'HST Ready') + '</span>' : '');
    const wispStandby = bridge.isWispActiveRoute?.()
      ? '<span class="v3-capsule">' + T('5G 热备待命', '5G Hot Standby') + '</span>'
      : '';
    const aggLine = s.primaryBand + (s.primaryWidth === null ? T(' · 主带宽未知', ' · Primary unknown') : (state.locale === 'en' ? ' · Primary ' : ' · 主 ') + s.primaryWidth + ' MHz') + ' / ' + s.bandwidth;
    return '<section class="signal-summary glass content-surface" aria-label="' + escape(T('蜂窝连接与载波聚合', 'Cellular link & carrier aggregation')) + '"><header class="signal-head"><h2 class="sr-only">' + T('蜂窝连接', 'Cellular link') + '</h2><div class="radio-identity" data-fold="connection"><div class="radio-mode"><strong data-radio-rat>' + s.mode + '</strong>' + bars(s.bars) + hstPill + wispStandby + '</div><div class="radio-context"><span>' + escape(fmtOperator(s.operator)) + ' · ' + escape(simBadge) + '</span><span>' + s.registration + (s.roaming === T('漫游', 'Roaming') ? ' · ' + T('漫游', 'Roaming') : '') + '</span></div></div><button class="help-button" type="button" data-help="radio" aria-label="' + escape(T('怎样理解无线指标', 'Understanding radio metrics')) + '">' + icon('help') + '</button></header>' +
      '<div class="signal-main">' + signalMetric('RSRP', s.metrics.rsrp, 'dBm', true) + signalMetric('RSRQ', s.metrics.rsrq, 'dB') + signalMetric(s.noiseKind, s.metrics.noise, 'dB') + '</div>' +
      '<div class="radio-assessment" data-radio-tone="' + s.tone + '">' + icon(s.tone === 'warn' ? 'alert' : 'help') + '<p data-radio-message>' + s.message + '</p></div>' +
      '<footer class="radio-aggregation"><div data-fold="aggregation"><strong data-radio-aggregation>' + s.aggregation + '</strong><span data-radio-bandwidth>' + escape(aggLine) + '</span></div></footer></section>';
  }

  function carrierDetail() {
    const s = radioSummary();
    const states = { active: T('活动', 'Active'), configured: T('已配置 · 待调度', 'Configured, idle'), inactive: T('未活动', 'Inactive'), unknown: T('状态未知', 'Unknown') };
    const head = '<header class="panel-header"><h2>' + T('载波明细', 'Carriers') + '</h2><span class="carrier-total">' + escape(s.aggregation) + ' · ' + escape(s.bandwidth) + '</span></header>';
    const body = s.failed
      ? '<p class="task-empty">' + T('读取失败，暂不显示旧载波列表。', 'Read failed; the previous carrier list is not shown.') + '</p>'
      : s.rows.length
        ? '<ul class="carrier-list">' + s.rows.map(c => '<li><div><strong>' + escape(c.rat + ' ' + c.role) + '</strong><span>' + escape(c.band) + ' · ' + (c.width === null ? T('带宽未知', 'Width unknown') : c.width + ' MHz') + '</span></div><span class="carrier-state' + (c.status === 'active' ? ' is-active' : '') + '">' + (s.stale ? T('上次：', 'Previously: ') : '') + states[c.status] + '</span></li>').join('') + '</ul>'
        : '<p class="task-empty">' + T('尚未取得载波摘要，不能据此判断未启用聚合。', 'No carrier summary yet; aggregation cannot be ruled out.') + '</p>';
    return '<section class="panel glass content-surface task-content carrier-card">' + head + body + '</section>';
  }

  function banner() {
    const statuses = {
      empty: [T('这里没有记录', 'No records'), T('这是成功读取后的空结果，不是读取失败。', 'Empty readback result, not an error.'), ''],
      missing: [T('数据未上报', 'Data not reported'), T('尚未取得此项观测，不能把它当作零或关闭。', 'Observation not reported yet; never shown as zero or off.'), ''],
      stale: [T('读数可能已过期', 'Readings may be stale'), T('上次轮询失败，当前保留最近一次设备读数。', 'Last poll failed; showing last known values.'), T('立即刷新', 'Refresh now')],
      busy: [T('设备正在处理', 'Device busy'), T('正在执行耗时硬件操作，请稍候。', 'Hardware operation in progress.'), ''],
      offline: [T('连接已中断', 'Connection lost'), T('下面保留的是上次读数，不能代表设备当前状态。', 'Last known readings shown; waiting for device.'), T('重新读取', 'Reconnect')],
      error: [T('部分内容读取失败', 'Read error'), T('概览仍可查看；部分模块暂时没有新的结果。', 'Some modules returned a read error.'), T('重新读取', 'Retry')],
      readonly: [T('当前为只读模式', 'Read-only mode'), T('可以查看状态；更改设置的入口已锁定。', 'View only; write actions are locked.'), ''],
      unknown: [T('上次提交结果未知', 'Last write outcome unknown'), T('不会自动重新提交。已锁定写入并正在核对设备当前真实状态。', 'Never auto-retried. Reconciling read-only until verified.'), T('核对状态', 'Check state')]
    };
    if (!statuses[state.status]) return '';
    const [title, body, action] = statuses[state.status];
    return '<section class="state-banner" role="status">' + icon('alert') + '<div><strong>' + title + '</strong><p>' + body + '</p></div>' + (action ? '<button type="button" class="text-button" data-recover>' + action + '</button>' : '') + '</section>';
  }

  function metric(label, value, unit, note, name, key) {
    return '<article class="metric glass" data-fold="' + key + '"><div class="metric-top"><span>' + label + '</span>' + icon(name) + '</div><div class="metric-number">' + value + '<small>' + unit + '</small></div><p class="metric-note">' + note + '</p></article>';
  }

  function node(position, label, kind, action, extra, linkKind = '') {
    return '<button type="button" class="topology-node ' + position + '" data-link-kind="' + linkKind + '" ' + action + '><span class="node-symbol">' + icon(kind) + '</span><strong>' + label + '</strong>' + (extra ? '<small>' + extra + '</small>' : '') + '</button>';
  }

  function clientTag(c) {
    const tags = [];
    const mihomoOn = !!products.v3?.state?.plugins?.mihomo?.enabled;
    const qosOn = !!products.v3?.state?.qos?.enabled;
    if (c.routePolicy === 'proxy') {
      tags.push('<span class="v3-client-tag is-proxy" title="' + escape(mihomoOn ? T('策略标签（需 Mihomo 规则匹配）', 'Policy tag (requires Mihomo rule)') : T('仅策略标签（透明代理未启用）', 'Metadata tag only (proxy inactive)')) + '">' + (mihomoOn ? T('代理策略', 'Proxy tag') : T('代理标记', 'Proxy tag')) + '</span>');
    } else if (c.routePolicy === 'direct') {
      tags.push('<span class="v3-client-tag" title="' + escape(T('仅策略标签', 'Policy metadata tag')) + '">' + T('直连标记', 'Direct tag') + '</span>');
    }
    if (c.limitDl > 0 || c.limitUl > 0) {
      tags.push('<span class="v3-client-tag is-limit" title="' + escape(qosOn ? T('仅限速元数据（全网队列由安全→QoS 控制）', 'Rate metadata only (global SQM in Security → QoS)') : T('仅限速元数据（未启用硬件限速队列）', 'Rate metadata only (SQM inactive)')) + '">' + T('限速标记 ', 'Rate tag ') + (c.limitDl || c.limitUl) + 'M</span>');
    }
    return tags.join('');
  }

  function clientText(val) {
    const s = String(val || '');
    if (s === 'USB-CDC-NCM 终端' || s === 'USB-CDC-NCM Client') return T('USB-CDC-NCM 终端', 'USB-CDC-NCM Client');
    if (s === '历史连接记录' || s === 'Historical lease') return T('历史连接记录', 'Historical lease');
    if (s === '离线' || s === 'Offline') return T('离线', 'Offline');
    if (s === '未知设备' || s === '未知终端' || s === 'Unknown client') return T(s === '未知终端' ? '未知终端' : '未知设备', 'Unknown client');
    return s;
  }

  function clientRowMarkup(c) {
    const online = c.online && !c.paused;
    return '<button type="button" class="client-row-button" data-client="' + escape(c.id) + '" aria-haspopup="dialog">' +
      '<span class="client-label"><strong data-user>' + escape(clientText(c.note || c.name)) + '</strong><small>' + escape(c.ip) + '</small></span>' +
      '<span class="client-row-state"><span class="v3-client-badges">' + clientTag(c) + '<span class="' + (online ? 'client-online' : 'client-offline') + '">' + (c.paused ? T('已暂停', 'Paused') : online ? T('在线', 'Online') : T('离线', 'Offline')) + '</span></span><span class="client-band">' + escape(clientText(c.medium)) + '</span></span>' +
      icon('arrow') + '</button>';
  }

  function clientRows(opts = {}) {
    if (state.status === 'empty') return '';
    const filter = opts.filter || 'all';
    const q = (opts.query || '').trim().toLowerCase();
    const list = clients.filter(c => {
      if (opts.onlineOnly && !c.online) return false;
      if (filter === 'online' && (!c.online || c.paused)) return false;
      if (filter === 'offline' && c.online && !c.paused) return false;
      if (filter === 'proxy' && c.routePolicy !== 'proxy') return false;
      if (q && !(clientText(c.name) + ' ' + clientText(c.note || '') + ' ' + c.ip + ' ' + c.mac + ' ' + clientText(c.medium)).toLowerCase().includes(q)) return false;
      return true;
    });
    return list.map(c => '<div class="client-row" data-client-row="' + escape(c.id) + '">' + clientRowMarkup(c) + '</div>').join('');
  }

  function asyncContent(content) {
    if (state.loading) return '<div class="loading-panel" role="status"><p>' + T('正在读取设备实时状态…', 'Reading live device status…') + '</p><span class="skeleton"></span></div>';
    if (state.status === 'error') return '<div class="error-panel"><strong>' + T('暂时无法读取', 'Unable to read') + '</strong><p>' + T('没有把读取失败当成空列表。你可以重试。', 'Read errors are not hidden as empty lists.') + '</p><button class="button" type="button" data-recover>' + icon('refresh') + T('重新读取', 'Retry') + '</button></div>';
    return content;
  }

  function overview() {
    if (state.loading) {
      return products.v3.conclusionStrip('overview') + banner() +
        '<section class="panel glass content-surface loading-panel" role="status"><p>' +
        T('正在读取设备实时状态…', 'Reading live device status…') + '</p><span class="skeleton"></span></section>';
    }
    const radio = radioSummary();
    const lv = bridge.live;
    const v3 = products.v3.state;
    const topologyOpen = state.topologyExpanded ?? preview.clientWidth > 580;
    const fact = (key, label, value) => '<div data-fold="' + key + '"><dt>' + label + '</dt><dd>' + value + '</dd></div>';
    const onlineClients = clients.filter(c => c.online && !c.paused);
    const pausedClients = clients.filter(c => c.online && c.paused);

    const dl = lv.dlMbps !== null ? products.v3.fmtRateParts(lv.dlMbps, 'Mb/s') : { num: '—', unit: '' };
    const ul = lv.ulMbps !== null ? products.v3.fmtRateParts(lv.ulMbps, 'Mb/s') : { num: '—', unit: '' };
    const socStr = lv.socPct !== null ? String(lv.socPct) : '—';
    const curStr = lv.currentMa === null ? '' : ((lv.currentMa > 0 ? '+' : '') + lv.currentMa + ' mA');
    const batNote = lv.bypassVerified
      ? T('真旁路保电', 'Verified Bypass') + (curStr ? ' · ' + curStr : '')
      : (lv.bypassFault ? T('未达零流 · ', 'Bypass fault · ') + curStr : (curStr || T('等待 PMIC 读数', 'Awaiting PMIC')));

    const hasCap = Number(v3.usage.limitGb) > 0;
    const qDay = products.v3.fmtQuotaParts(v3.usage.dayGb);
    const qMon = products.v3.fmtQuotaParts(v3.usage.monthGb);
    const qRem = hasCap ? products.v3.fmtQuotaParts(Math.max(0, v3.usage.limitGb - v3.usage.monthGb)) : { num: '—', unit: '' };
    const qCap = hasCap ? products.v3.fmtQuota(v3.usage.limitGb) : T('未设上限', 'Unlimited');

    const tempVal = (lv.cpuTempC !== null || lv.battTempC !== null)
      ? ((lv.cpuTempC !== null ? lv.cpuTempC.toFixed(1) : '—') + '<small> / ' + (lv.battTempC !== null ? lv.battTempC.toFixed(1) : '—') + '°C</small>')
      : '—';
    const cpuVal = lv.cpuPct !== null ? (lv.cpuPct + '<small>%</small>') : '—';
    const memVal = lv.memPct !== null ? (lv.memPct + '<small>%</small>') : '—';

    const wispActive = Boolean(bridge.isWispActiveRoute?.());
    const wispSsid = lv.wisp?.ssid || '—';
    const routeOwner = lv.wisp?.defaultRouteOwner;
    const cellularRoute = routeOwner === '5g' || routeOwner === 'cellular';
    const wispLabel = wispActive ? T('已联网 · WISP 默认路由', 'Online · WISP default route')
      : lv.wisp?.state === 'subnet_conflict' ? T('上游与 LAN 子网冲突', 'Upstream subnet conflicts with LAN')
      : v3.portalPending ? T('Portal 待认证', 'Portal sign-in required')
      : lv.wisp?.state === 'offline_fallback' && cellularRoute ? T('已回落至 5G', 'Fell back to cellular')
      : lv.wisp?.internetReady == null ? T('尚未探测出网状态', 'Internet status not yet probed')
      : lv.wisp?.internetReady === true ? T('上游已验证 · 蜂窝优先', 'Upstream verified · Cellular preferred')
      : lv.wisp?.associated ? T('已关联 · 尚未出网', 'Associated · No internet yet')
      : T('正在连接上游…', 'Connecting…');
    const routeLabel = routeOwner === 'wisp' ? T('无线中继 (WISP)', 'Wireless relay (WISP)')
      : cellularRoute ? T('蜂窝网络 (5G)', 'Cellular (5G)') : T('默认路由未知', 'Default route unknown');
    const wispCard = (wispActive || v3.wisp.enabled)
      ? '<section class="panel glass content-surface wisp-upstream-card">' +
        '<header class="panel-header"><h2>' + icon('wifi') + T('无线中继上游链路 (Smart WISP)', 'Smart WISP upstream') + '</h2>' +
        '<div class="v3-inline-actions"><span class="v3-capsule ' + (wispActive ? 'is-ok' : 'is-warn') + '">' +
        wispLabel +
        '</span><button type="button" class="text-button" data-route="relay">' + T('中继管理', 'WISP settings') + '</button></div></header>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + T('上游热点 SSID', 'Upstream SSID') + '</dt><dd><strong>' + escape(wispSsid) + '</strong>' + (lv.wisp?.band ? (' · ' + escape(lv.wisp.band)) : '') + (lv.wisp?.signalDbm != null ? (' (' + lv.wisp.signalDbm + ' dBm)') : '') + '</dd></div>' +
          '<div><dt>' + T('中继 WAN / 网关', 'WISP IPv4 / GW') + '</dt><dd class="v3-mono">' + escape(lv.wisp?.ipv4 || '—') + (lv.wisp?.gw ? (' · GW ' + escape(lv.wisp.gw)) : '') + '</dd></div>' +
          '<div><dt>' + T('默认出口与容灾', 'Default route') + '</dt><dd>' + routeLabel + '</dd></div>' +
        '</dl></section>'
      : '';
    const upstreamNode = wispActive
      ? node('upstream', T('无线中继', 'Smart WISP'), 'wifi', 'data-open="internet"', 'WISP · ' + wispSsid)
      : node('upstream', T('互联网', 'Internet'), 'cloud', 'data-open="internet"', radio.mode);

    return products.v3.conclusionStrip('overview') + banner() + '<div class="overview-summary">' + signalCard() +
      '<section class="metric-grid overview-live" aria-label="' + T('实时链路与电量', 'Live link and battery') + '">' +
      metric(T('下载', 'Download'), dl.num, dl.unit, T('IPAv5.5 卸载', 'IPAv5.5 offload'), 'down', 'download') +
      metric(T('上传', 'Upload'), ul.num, ul.unit, '', 'up', 'upload') +
      metric(T('电量', 'Battery'), socStr, lv.socPct !== null ? '%' : '', batNote, 'battery', 'battery') +
      metric(T('在线终端', 'Online clients'), String(onlineClients.length), T('台', ''), pausedClients.length ? (T('USB NCM + Wi-Fi 7 · 已暂停 ', 'USB NCM + Wi-Fi 7 · Paused ') + pausedClients.length) : T('USB NCM + Wi-Fi 7', 'USB NCM + Wi-Fi 7'), 'devices', 'clients') + '</section>' +
      '<section class="device-vitals glass content-surface" aria-label="' + T('设备运行指标', 'Device vitals') + '"><h2 class="sr-only">' + T('设备运行指标', 'Device vitals') + '</h2><dl>' +
      fact('temperature', T('CPU / 电池温度', 'CPU / Battery'), tempVal) +
      fact('cpu', T('CPU 使用率', 'CPU load'), cpuVal) +
      fact('memory', T('内存使用率', 'Memory'), memVal) +
      fact('uptime', T('运行时间', 'Uptime'), escape(lv.uptimeText)) + '</dl></section>' +
      '<section class="traffic-vitals glass content-surface" aria-label="' + T('流量用量', 'Traffic usage') + '"><h2 class="sr-only">' + T('流量用量', 'Traffic usage') + '</h2><dl>' +
      fact('day', T('今日用量', 'Today'), qDay.num + '<small>' + qDay.unit + '</small>') +
      fact('month', T('本月用量', 'This month'), qMon.num + '<small>' + qMon.unit + '</small>') +
      fact('remaining', T('本月剩余', 'Remaining'), qRem.num + '<small>' + qRem.unit + '</small>') + '</dl>' +
      '<div class="quota-compact"><progress value="' + v3.usage.monthGb + '" max="' + Math.max(1, v3.usage.limitGb) + '"></progress><span>' + T('额度 ', 'Quota ') + qCap + ' · ' + T('每月 ', 'Day ') + v3.usage.resetDay + T(' 日重置', ' reset') + '</span></div></section></div>' +
      products.v3.overviewPluginStrip() +
      '<div class="overview-secondary">' + wispCard + '<details class="panel glass topology-disclosure"' + (topologyOpen ? ' open' : '') + '><summary><h2>' + T('网络拓扑', 'Network topology') + '</h2><span>' + onlineClients.length + T(' 台在线终端', ' online clients') + '</span>' + icon('arrow') + '</summary><div class="topology" data-topology aria-label="' + T('互联网连接到 MU5250，再连接在线终端', 'Internet to MU5250 to connected clients') + '"><svg class="connections" aria-hidden="true"></svg>' +
      upstreamNode + node('router', 'MU5250', 'router', 'data-open="router"', lv.boot.customVersion) +
      '<div class="topology-branches">' + onlineClients.map(c => node('', escape(clientText(c.note || c.name)), c.kind, 'data-client="' + escape(c.id) + '"', escape(clientText(c.band)), String(c.band || '').includes('2.4') ? 'secondary' : '')).join('') + '</div>' +
      '</div><div class="topology-caption"><span class="legend"><span>6G / 5G / NCM</span><span>2.4 GHz</span></span><span>' + T('点击节点查看详情', 'Select any node for details') + '</span></div></details>' +
      '<section class="panel glass content-surface overview-clients"><header class="panel-header"><h2>' + T('已连终端', 'Connected clients') + (pausedClients.length ? (' <span class="v3-capsule is-warn">' + pausedClients.length + T(' 台已暂停', ' paused') + '</span>') : '') + '</h2><button type="button" class="text-button" data-route="clients">' + T('全部终端', 'All clients') + '</button></header>' + asyncContent('<div class="client-list">' + (clientRows({ onlineOnly: true }) || '<p class="task-empty">' + T('暂无在线终端。', 'No online clients.') + '</p>') + '</div>') + '</section></div>';
  }

  // ---- Wi-Fi Main Settings (PINN Native Dual-MAC Architecture) ----
  const selected = (a, b) => a === b ? ' selected' : '';
  const WIFI_COMBOS = [
    ['2g_5g', ['2.4G + 5G 多频合一（推荐）', '2.4G + 5G Smart Connect (Recommended)']],
    ['2g_5g_mlo', ['2.4G + 5G Wi-Fi 7 MLO（同名称）', '2.4G + 5G Wi-Fi 7 MLO (Unified)']],
    ['2g_5g_split', ['2.4G + 5G 分频独立名称', '2.4G + 5G Separate SSIDs']],
    ['2g_6g', ['2.4G + 6G 多频合一', '2.4G + 6G Smart Connect']],
    ['2g_6g_mlo', ['2.4G + 6G Wi-Fi 7 MLO（同名称）', '2.4G + 6G Wi-Fi 7 MLO (Unified)']],
    ['2g_6g_split', ['2.4G + 6G 分频独立名称', '2.4G + 6G Separate SSIDs']],
    ['5g_6g', ['5G + 6G 高频并发 (HBS)', '5G + 6G High-Band Dual (HBS)']],
    ['5g', ['5 GHz 单频专注', '5 GHz Single-Band']],
    ['6g', ['6 GHz 320M EHT 单频极速', '6 GHz 320M EHT Single-Band']],
    ['2g', ['2.4 GHz 远距兼容单频', '2.4 GHz Single-Band']]
  ];
  const WIFI_COUNTRIES = [
    ['CN', ['中国 (CN)', 'China (CN)']],
    ['US', ['美国 (US · 支持 6GHz 320M)', 'United States (US · 6 GHz 320M)']],
    ['HK', ['中国香港 (HK)', 'Hong Kong (HK)']],
    ['JP', ['日本 (JP)', 'Japan (JP)']],
    ['DE', ['德国 (DE)', 'Germany (DE)']]
  ];
  const SECURITY = { wpa2wpa3: ['WPA2/WPA3 混合', 'WPA2/WPA3 mixed'], wpa3: 'WPA3-SAE', wpa2: 'WPA2-PSK', none: ['开放（不加密）', 'Open (none)'] };
  const WIFI_LABELS = {
    combo: ['射频工作模式', 'Radio mode'],
    ssid: ['网络名称', 'Network name'],
    ssid2g: ['2.4 GHz 网络名称', '2.4 GHz network name'],
    security: ['安全方式', 'Security'],
    password: ['密码', 'Password'],
    country: ['国家/地区码', 'Country code'],
    txpower: ['发射功率', 'Transmit power'],
    ch24: ['2.4 GHz 信道', '2.4 GHz channel'],
    w24: ['2.4 GHz 带宽', '2.4 GHz width'],
    ch5: ['5 GHz 信道', '5 GHz channel'],
    w5: ['5 GHz 带宽', '5 GHz width'],
    ch6: ['6 GHz 信道', '6 GHz channel'],
    w6: ['6 GHz 带宽', '6 GHz width']
  };
  const WIFI_NOTICE = ['combo', 'ssid', 'ssid2g', 'security', 'password', 'country', 'ch24', 'w24', 'ch5', 'w5', 'ch6', 'w6'];
  function comboBands(combo) {
    if (combo === '6g') return { r1: '6g', r2: null, bands: ['6'], bandSteering: false, mlo: false, split: false };
    if (combo === '5g') return { r1: '5g', r2: null, bands: ['5'], bandSteering: false, mlo: false, split: false };
    if (combo === '2g') return { r1: null, r2: '2g', bands: ['24'], bandSteering: false, mlo: false, split: false };
    if (combo === '5g_6g') return { r1: '6g', r2: '5g', bands: ['6', '5'], bandSteering: true, mlo: false, split: false };
    if (combo === '2g_6g_mlo') return { r1: '6g', r2: '2g', bands: ['6', '24'], bandSteering: true, mlo: true, split: false };
    if (combo === '2g_6g_split') return { r1: '6g', r2: '2g', bands: ['6', '24'], bandSteering: false, mlo: false, split: true };
    if (combo === '2g_6g') return { r1: '6g', r2: '2g', bands: ['6', '24'], bandSteering: true, mlo: false, split: false };
    if (combo === '2g_5g_mlo') return { r1: '5g', r2: '2g', bands: ['5', '24'], bandSteering: true, mlo: true, split: false };
    if (combo === '2g_5g_split') return { r1: '5g', r2: '2g', bands: ['5', '24'], bandSteering: false, mlo: false, split: true };
    return { r1: '5g', r2: '2g', bands: ['5', '24'], bandSteering: true, mlo: false, split: false };
  }
  function wifiValue(k, v, after) {
    if (k === 'password') return after ? T('新密码（不显示）', 'New password (hidden)') : T('已设置（不显示）', 'Set (hidden)');
    if (k === 'combo') { const f = WIFI_COMBOS.find(x => x[0] === v); return f ? products.pair(f[1]) : String(v); }
    if (k === 'country') return String(v);
    if (k === 'txpower') return v + ' dBm';
    if (k === 'security') { const s = SECURITY[v]; return Array.isArray(s) ? products.pair(s) : (s || String(v)); }
    if (k.startsWith('ch')) return v === 'auto' ? T('自动', 'Automatic') : T('信道 ', 'Channel ') + v;
    if (k === 'w24' || k === 'w5' || k === 'w6') return v + ' MHz' + (v === '320' ? ' (EHT)' : '');
    if (typeof v === 'boolean') return ui.stateText(v);
    return String(v);
  }
  const wifiLabel = k => products.pair(WIFI_LABELS[k]);
  function wifiDirtyKeys() {
    const c = state.wifi.current, f = state.form;
    return Object.keys(WIFI_LABELS).filter(k => {
      if (k === 'password') {
        const pw = String(f.password || '');
        if (!pw || pw.includes('••') || /^[•*]+$/.test(pw)) return false;
        return !state.wifi.pwRevealed || pw !== state.wifi.revealedPsk;
      }
      return f[k] !== c[k];
    });
  }
  function wifi() {
    const blocked = !['normal', 'empty'].includes(state.status) || state.loading, ro = blocked;
    const c = state.wifi.current, f = state.form, dis = ro ? ' disabled' : '';
    const liveCb = comboBands(c.combo);
    const cb = comboBands(f.combo);
    const b = cb.r1 === '6g' ? '6' : (cb.r1 === '5g' ? '5' : '24');
    state.band = b;
    const reason = T('设备未就绪或处于只读模式，暂不能修改；输入会保留。', 'Device not ready or read-only; your input is kept.');
    const row = (key, label, control, note) => '<div class="form-row" data-key="' + key + '"><div class="field-label">' + label + '</div><div class="form-field">' + control + (note ? '<p class="field-note">' + note + '</p>' : '') + '<p class="field-error" id="err-' + key.replace(/\d+$/, '') + '" hidden></p></div></div>';
    const radios = bridge.live.wifiRadios || {};
    const wifiClients = clients.filter(cl => cl.online && !cl.paused && !String(cl.band || '').includes('USB'));
    const cntOf = (rKey, bandTag) => {
      const liveCnt = radios[rKey]?.client_count;
      if (Number.isFinite(Number(liveCnt))) return Number(liveCnt);
      return wifiClients.filter(cl => String(cl.band || '').toLowerCase().includes(bandTag)).length;
    };
    const totalWifiClients = Number.isFinite(Number(bridge.live.wifi?.clients?.length))
      ? Number(bridge.live.wifi.clients.length)
      : wifiClients.length;
    const wispStaOn = bridge.live.wifi?.repeater?.enabled === true && bridge.live.wifi.repeater.connected === true;
    const radiosKnown = Object.values(radios).some(r => typeof r?.active === 'boolean');
    const unknownRadio = T('状态未知', 'Status unknown');

    // Top live radio status panel ONLY reflects committed live state (`c` / `liveCb`), never uncommitted form drafts.
    const liveR1 = liveCb.r1 ? radios[liveCb.r1] : null;
    const liveR2 = liveCb.r2 ? radios[liveCb.r2] : null;
    const liveR1BandLbl = liveCb.r1 === '6g' ? '6 GHz' : liveCb.r1 === '5g' ? '5 GHz' : '';
    const liveR1Width = liveR1?.live?.width_mhz || (liveCb.r1 === '6g' ? c.w6 : c.w5);
    const liveR1ChRaw = liveR1?.live?.channel || (liveCb.r1 === '6g' ? c.ch6 : c.ch5);
    const liveR1Ch = liveR1ChRaw === 'auto' ? T('自动', 'Auto') : String(liveR1ChRaw);
    const liveR1Tx = (liveR1?.live?.txpower_dbm != null && Number(liveR1.live.txpower_dbm) > 0) ? Math.round(Number(liveR1.live.txpower_dbm)) : c.txpower;
    const liveR2BandLbl = liveCb.r2 === '5g' ? '5 GHz' : (liveCb.r2 === '2g' ? '2.4 GHz' : '');
    const liveR2Width = liveR2?.live?.width_mhz || (liveCb.r2 === '5g' ? c.w5 : c.w24);
    const liveR2ChRaw = liveR2?.live?.channel || (liveCb.r2 === '5g' ? c.ch5 : c.ch24);
    const liveR2Ch = liveR2ChRaw === 'auto' ? T('自动', 'Auto') : String(liveR2ChRaw);
    const liveR2Tx = (liveR2?.live?.txpower_dbm != null && Number(liveR2.live.txpower_dbm) > 0) ? Math.round(Number(liveR2.live.txpower_dbm)) : c.txpower;
    const liveR1CfgOn = state.wifi.enabled && !!liveCb.r1 && liveR1?.enabled === true;
    const liveR2CfgOn = state.wifi.enabled && !!liveCb.r2 && !wispStaOn && liveR2?.enabled === true;
    const liveR1Up = liveR1CfgOn && liveR1?.active === true;
    const liveR2Up = liveR2CfgOn && liveR2?.active === true;
    const liveR1Dfs = liveR1CfgOn && !liveR1Up && liveR1?.live?.hapd_state === 'DFS';
    const liveSecVal = liveCb.r1 === '6g' ? 'wpa3' : c.security;
    const liveSecSummary = wifiValue('security', liveSecVal);
    const activeComboLbl = products.pair((WIFI_COMBOS.find(x => x[0] === c.combo.replace(/_mlo$/, '')) || WIFI_COMBOS[0])[1]);
    const liveModeNote = bridge.live.wifi?.mlo_active === true
      ? T('多频合一 + Wi-Fi 7 MLO 已开启', 'Smart Connect + Wi-Fi 7 MLO active')
      : (liveCb.bandSteering ? T('多频合一（双频同名称）', 'Smart Connect (Unified SSID)') : (liveCb.split ? T('分频独立广播（双名称）', 'Dual-band separate SSIDs') : T('单频独立广播', 'Single-band broadcast')));

    const baseIdle = [['0', ['关闭（常开）', 'Off (always on)']], ['10', ['10 分钟', '10 minutes']], ['15', ['15 分钟', '15 minutes']], ['30', ['30 分钟', '30 minutes']]];
    const idleOpts = baseIdle.some(([v]) => v === String(state.wifi.current.idleMin)) ? baseIdle : [[String(state.wifi.current.idleMin), [state.wifi.current.idleMin + ' 分钟', state.wifi.current.idleMin + ' min']], ...baseIdle];

    const r1Cnt = cntOf(liveCb.r1, liveCb.r1 === '6g' ? '6' : '5');
    const r2Cnt = cntOf(liveCb.r2, liveCb.r2 === '5g' ? '5' : '2.4');
    const liveR1Text = !radiosKnown || (liveCb.r1 && typeof liveR1?.active !== 'boolean') ? unknownRadio : !liveR1CfgOn
      ? T('未启用', 'Inactive')
      : (liveR1Dfs
        ? escape(liveR1BandLbl + ' · ' + T('DFS 雷达检测中', 'DFS CAC scanning')) + '<br><small class="v3-mono">' + T('信道 ', 'Ch ') + escape(liveR1Ch) + ' · ' + T('等待约 60 秒', 'Waiting ~60s') + '</small>'
        : (!liveR1Up
          ? escape(liveR1BandLbl + ' · ' + T('未广播', 'Not broadcasting')) + '<br><small class="v3-mono">' + T('已启用但射频未启动（配置信道 ', 'Enabled in config, radio down (ch ') + escape(liveR1Ch) + T('）', ')') + '</small>'
          : escape(liveR1BandLbl + ' · ' + liveR1Width + ' MHz') + '<br><small class="v3-mono">' + (liveR1Ch === 'auto' ? T('自动信道', 'Auto ch') : T('信道 ', 'Ch ') + escape(liveR1Ch)) + ' · ' + escape(liveR1Tx) + ' dBm · ' + r1Cnt + T(' 台终端', r1Cnt === 1 ? ' client' : ' clients') + '</small>'));
    const liveR2Text = !radiosKnown || (liveCb.r2 && typeof liveR2?.active !== 'boolean') ? unknownRadio : wispStaOn
      ? T('WISP 上游中继占用', 'Used by Smart WISP STA')
      : (!liveR2CfgOn
        ? T('单频模式未启用', 'Inactive in single-band')
        : (!liveR2Up
          ? escape(liveR2BandLbl + ' · ' + T('未广播', 'Not broadcasting')) + '<br><small class="v3-mono">' + T('已启用但射频未启动（配置信道 ', 'Enabled in config, radio down (ch ') + escape(liveR2Ch) + T('）', ')') + '</small>'
          : escape(liveR2BandLbl + ' · ' + liveR2Width + ' MHz') + '<br><small class="v3-mono">' + (liveR2Ch === 'auto' ? T('自动信道', 'Auto ch') : T('信道 ', 'Ch ') + escape(liveR2Ch)) + ' · ' + escape(liveR2Tx) + ' dBm · ' + r2Cnt + T(' 台终端', r2Cnt === 1 ? ' client' : ' clients') + '</small>'));
    const statusPanel = '<section class="panel glass content-surface task-content" aria-label="' + T('WCN7851 实时射频状态', 'WCN7851 live radio status') + '">' +
      '<div class="v3-card-head"><div><h2>' + T('WCN7851 实时射频状态', 'WCN7851 live radio status') + '</h2><p class="hint">' + escape(!radiosKnown ? T('正在读取射频状态 / 状态未知', 'Reading radio status / Unknown') : state.wifi.enabled ? (T('当前模式：', 'Active mode: ') + activeComboLbl) : T('无线总开关已关闭，所有射频广播已暂停。', 'Wi-Fi switch is off; all radio broadcasts are paused.')) + '</p></div>' +
      '<button type="button" class="text-button" data-route="clients">' + T('已连终端', 'Connected') + ' (' + String(totalWifiClients) + ') →</button></div>' +
      '<dl class="v3-stat-grid">' +
        '<div><dt>' + T('主高频射频 (wlan2)', 'Primary high-band (wlan2)') + '</dt><dd>' + liveR1Text + '</dd></div>' +
        '<div><dt>' + T('辅射频 (wlan0)', 'Secondary radio (wlan0)') + '</dt><dd>' + liveR2Text + '</dd></div>' +
        '<div><dt>' + T('安全加密与地区域', 'Security & domain') + '</dt><dd>' + escape(radiosKnown ? liveSecSummary + ' · ' + c.country : unknownRadio) + '<br><small>' + escape(radiosKnown ? liveModeNote : '') + '</small></dd></div>' +
      '</dl></section>';

    const switchesCard = '<section class="panel glass content-surface switch-card wifi-switches" aria-label="' + T('无线开关与全局策略', 'Wireless switches & global policy') + '">' +
      '<div class="switch-row" data-audit="action.wifi.radio.set"><div><strong>' + T('Wi-Fi 总开关', 'Wi-Fi switch') + '</strong><p class="hint">' + T('一键开启或暂停 WCN7851 无线广播，USB-C 管理连接不受影响。', 'Enables or pauses WCN7851 radios; USB-C admin access stays online.') + '</p></div>' + ui.switchHtml({ key: 'wifi:enabled', on: state.wifi.enabled, label: T('Wi-Fi 总开关', 'Wi-Fi switch'), disabled: blocked, notice: true, describedBy: 'fb-wifi-enabled' }) + '</div>' +
      '<p class="feedback" id="fb-wifi-enabled" data-feedback="wifi:enabled" aria-live="polite"></p>' +
      '<div class="switch-row" data-audit="action.wifi.broadcast.set"><div><strong>' + T('广播网络名称 (SSID)', 'Broadcast network name (SSID)') + '</strong><p class="hint">' + T('开启后无线名称可被扫描发现；关闭即隐藏无线广播（手动输入名称仍可连接）。', 'Visible in Wi-Fi scans when on; hides SSID broadcast when off.') + '</p></div>' + ui.switchHtml({ key: 'wifi:broadcast', on: state.wifi.broadcast, label: T('广播网络名称', 'Broadcast SSID'), disabled: blocked, notice: true, describedBy: 'fb-wifi-broadcast' }) + '</div>' +
      '<p class="feedback" id="fb-wifi-broadcast" data-feedback="wifi:broadcast" aria-live="polite"></p>' +
      '<div class="switch-row" data-audit="action.wifi.isolate.set"><div><strong>' + T('无线终端隔离 (AP Isolation)', 'Wireless client isolation') + '</strong><p class="hint">' + T('开启后无线设备之间互不连通，提升公共场合上网安全性。', 'Blocks direct traffic between wireless clients for public-Wi-Fi safety.') + '</p></div>' + ui.switchHtml({ key: 'wifi:isolate', on: state.wifi.isolate, label: T('无线终端隔离', 'AP isolation'), disabled: blocked, notice: true, describedBy: 'fb-wifi-isolate' }) + '</div>' +
      '<p class="feedback" id="fb-wifi-isolate" data-feedback="wifi:isolate" aria-live="polite"></p>' +
      '<div class="switch-row" data-audit="action.wifi.nfc.set"><div><strong>' + T('NFC 一碰连配网', 'NFC tap-to-join') + '</strong><p class="hint">' + T('手机轻触机身即可免输密码接入主网络。', 'NFC phones tap body to join without typing password.') + '</p></div>' + ui.switchHtml({ key: 'wifi:nfc', on: state.wifi.nfc, label: T('NFC 一碰连配网', 'NFC tap-to-join'), disabled: blocked, notice: true, describedBy: 'fb-wifi-nfc' }) + '</div>' +
      '<p class="feedback" id="fb-wifi-nfc" data-feedback="wifi:nfc" aria-live="polite"></p>' +
      '<div class="switch-row is-select" data-audit="planned.wifi.idle_sleep"><div><strong>' + T('空闲无终端自动休眠', 'Idle Wi-Fi auto-sleep') + '</strong><p class="hint">' + T('连续指定分钟无无线客户端连接时挂起射频省电。', 'Suspends radios after N idle minutes with zero wireless clients.') + '</p></div>' +
      '<select class="pref-select" id="wifi-idle-min" name="idleMin" aria-label="' + T('空闲无终端自动休眠', 'Idle Wi-Fi auto-sleep') + '"' + dis + '>' + idleOpts.map(([v, lbl]) => '<option value="' + v + '"' + selected(String(state.wifi.current.idleMin), v) + '>' + products.pair(lbl) + '</option>').join('') + '</select></div>' +
      '<p class="feedback" id="fb-wifi-sleep" data-feedback="wifi:idle_sleep" aria-live="polite"></p>' +
      (blocked ? '<p class="disabled-reason">' + reason + '</p>' : '') + '</section>';

    const r1BandLbl = cb.r1 === '6g' ? '6 GHz' : cb.r1 === '5g' ? '5 GHz' : '';
    const hiKey = cb.r1 === '6g' ? '6' : '5';
    const baseHiChans = hiKey === '6' ? ['37', '69', '101'] : ['36', '44', '149'];
    const curHiCh = String(f['ch' + hiKey] || 'auto');
    const hiChans = (curHiCh !== 'auto' && !baseHiChans.includes(curHiCh)) ? [curHiCh, ...baseHiChans] : baseHiChans;
    const baseHiWidths = hiKey === '6' ? [['80', '80 MHz'], ['160', '160 MHz'], ['320', '320 MHz EHT (Wi-Fi 7)']] : [['40', '40 MHz'], ['80', '80 MHz'], ['160', '160 MHz']];
    const curHiW = String(f['w' + hiKey] || '');
    const hiWidths = (curHiW && !baseHiWidths.some(([v]) => v === curHiW)) ? [[curHiW, curHiW + ' MHz'], ...baseHiWidths] : baseHiWidths;
    const cur24Ch = String(f.ch24 || 'auto');
    const chans24 = (cur24Ch !== 'auto' && !['1', '6', '11'].includes(cur24Ch)) ? [cur24Ch, '1', '6', '11'] : ['1', '6', '11'];
    const countryOpts = WIFI_COUNTRIES.some(([cc]) => cc === f.country) ? WIFI_COUNTRIES : [[f.country, [f.country, f.country]], ...WIFI_COUNTRIES];
    const baseTx = [['24', ['满血 · 24 dBm', 'Max · 24 dBm']], ['23', ['高 · 23 dBm（穿墙优先）', 'High · 23 dBm']], ['19', ['中 · 19 dBm（平衡散热）', 'Balanced · 19 dBm']], ['14', ['低 · 14 dBm（桌面节能）', 'Low · 14 dBm']]];
    const txOpts = baseTx.some(([v]) => v === f.txpower) ? baseTx : [[String(f.txpower), [f.txpower + ' dBm', f.txpower + ' dBm']], ...baseTx];
    const dualActive = cb.bands.length > 1;
    const show2gSsid = cb.split && !wispStaOn;
    const secKeys = b === '6' ? ['wpa3'] : (cb.mlo ? ['wpa2wpa3', 'wpa3'] : Object.keys(SECURITY));
    const secVal = b === '6' ? 'wpa3' : (cb.mlo && !['wpa2wpa3', 'wpa3'].includes(f.security) ? 'wpa2wpa3' : f.security);
    const pwVal = state.wifi.pwRevealed ? (f.password || state.wifi.revealedPsk) : f.password;
    const bandHeaderCtrl = '<span class="v3-capsule">' + (cb.mlo ? 'Wi-Fi 7 MLO' : (dualActive ? T('Dual-MAC 并发', 'Dual-MAC') : ((b === '24' ? '2.4 GHz' : b + ' GHz') + ' ' + T('单频', 'Single-Band')))) + '</span>';
    const cur5Ch = String(f.ch5 || 'auto');
    const chans5 = (cur5Ch !== 'auto' && !['36', '44', '149'].includes(cur5Ch)) ? [cur5Ch, '36', '44', '149'] : ['36', '44', '149'];
    const cur5W = String(f.w5 || '160');
    const widths5Base = [['40', '40 MHz'], ['80', '80 MHz'], ['160', '160 MHz']];
    const widths5 = (cur5W && !widths5Base.some(([v]) => v === cur5W)) ? [[cur5W, cur5W + ' MHz'], ...widths5Base] : widths5Base;
    const advMeta = [
      f.country,
      f.txpower + ' dBm',
      cb.r1 ? (r1BandLbl + ' ' + (curHiCh === 'auto' ? T('自动', 'Auto') : ('Ch ' + curHiCh)) + '/' + f['w' + hiKey] + 'M') : null,
      (cb.r2 === '5g' && !wispStaOn) ? ('5G ' + (cur5Ch === 'auto' ? T('自动', 'Auto') : ('Ch ' + cur5Ch)) + '/' + f.w5 + 'M') : null,
      (cb.r2 === '2g' && !wispStaOn) ? ('2.4G ' + (cur24Ch === 'auto' ? T('自动', 'Auto') : ('Ch ' + cur24Ch)) + '/' + f.w24 + 'M') : null
    ].filter(Boolean).join(' · ');

    const hiRows = cb.r1 ? (
      row('ch' + hiKey, '<label for="wifi-channel">' + r1BandLbl + ' ' + T('信道', 'channel') + '</label><button class="help-button" type="button" data-help="channel" aria-label="' + escape(T('怎样选择信道', 'How to choose a channel')) + '">' + icon('help') + '</button>', '<select id="wifi-channel" name="chHigh"' + dis + '><option value="auto"' + selected(f['ch' + hiKey], 'auto') + '>' + T('自动选择（建议）', 'Automatic (recommended)') + '</option>' + hiChans.map(v => '<option value="' + v + '"' + selected(f['ch' + hiKey], v) + '>' + T('信道 ', 'Channel ') + v + (hiKey === '6' ? ' (PSC)' : '') + '</option>').join('') + '</select>', '') +
      row('w' + hiKey, '<label for="wifi-width">' + r1BandLbl + ' ' + T('信道带宽', 'channel width') + '</label>', '<select id="wifi-width" name="wHigh"' + dis + '>' + hiWidths.map(([v, lbl]) => '<option value="' + v + '"' + selected(f['w' + hiKey], v) + '>' + lbl + '</option>').join('') + '</select>', '')
    ) : '';
    const r2Rows = (cb.r2 === '5g' && !wispStaOn) ? (
      row('ch5', '<label for="wifi-channel-5g">5 GHz ' + T('信道', 'channel') + '</label>', '<select id="wifi-channel-5g" name="ch5"' + dis + '><option value="auto"' + selected(f.ch5, 'auto') + '>' + T('自动选择（建议）', 'Automatic (recommended)') + '</option>' + chans5.map(v => '<option value="' + v + '"' + selected(f.ch5, v) + '>' + T('信道 ', 'Channel ') + v + '</option>').join('') + '</select>', '') +
      row('w5', '<label for="wifi-width-5g">5 GHz ' + T('信道带宽', 'channel width') + '</label>', '<select id="wifi-width-5g" name="w5"' + dis + '>' + widths5.map(([v, lbl]) => '<option value="' + v + '"' + selected(f.w5, v) + '>' + lbl + '</option>').join('') + '</select>', '')
    ) : ((cb.r2 === '2g' && !wispStaOn) ? (
      row('ch24', '<label for="' + (cb.r1 ? 'wifi-channel-2g' : 'wifi-channel') + '">2.4 GHz ' + T('信道', 'channel') + '</label>', '<select id="' + (cb.r1 ? 'wifi-channel-2g' : 'wifi-channel') + '" name="ch24"' + dis + '><option value="auto"' + selected(f.ch24, 'auto') + '>' + T('自动选择（建议）', 'Automatic (recommended)') + '</option>' + chans24.map(v => '<option value="' + v + '"' + selected(f.ch24, v) + '>' + T('信道 ', 'Channel ') + v + '</option>').join('') + '</select>', '') +
      row('w24', '<label for="' + (cb.r1 ? 'wifi-width-2g' : 'wifi-width') + '">2.4 GHz ' + T('信道带宽', 'channel width') + '</label>', '<select id="' + (cb.r1 ? 'wifi-width-2g' : 'wifi-width') + '" name="w24"' + dis + '><option value="20"' + selected(f.w24, '20') + '>20 MHz</option><option value="40"' + selected(f.w24, '40') + '>40 MHz</option></select>', '')
    ) : '');

    const comboNote = cb.bands.includes('6')
      ? T('提示：6 GHz 频段需手机/电脑支持 Wi-Fi 6E / Wi-Fi 7（国行部分无 6G 硬件设备仅可发现 2.4G）；双频或 6G 单频请点击底部「保存并应用」生效。', 'Note: 6 GHz requires Wi-Fi 6E/7 client hardware; click Save & apply below to activate.')
      : (cb.mlo
        ? T('Wi-Fi 7 MLO 在双频同一名称上启用双链路聚合，需 WPA2/WPA3 或 WPA3 安全加密。', 'Wi-Fi 7 MLO aggregates dual physical links on one SSID; requires WPA2/WPA3 or WPA3.')
        : T('WCN7851 支持任选两路射频物理并发；切换模式后点击底部「保存并应用」一次性生效。', 'WCN7851 supports any two concurrent radios; click Save & apply below to switch atomically.'));
    const form = '<form id="wifi-form" class="wifi-form" novalidate><fieldset' + (blocked ? ' disabled' : '') + '><legend class="sr-only">' + T('主网络与频段参数', 'Main network & band settings') + '</legend>' +
      row('combo', '<label for="wifi-combo">' + T('射频工作模式', 'Radio mode') + '</label>', '<select id="wifi-combo" name="combo"' + dis + '>' + WIFI_COMBOS.map(([v, lbl]) => '<option value="' + v + '"' + selected(f.combo, v) + '>' + products.pair(lbl) + '</option>').join('') + '</select>', comboNote) +
      row('ssid', '<label for="wifi-name">' + T('网络名称', 'Network name') + '</label>', '<input id="wifi-name" name="ssid" type="text" maxlength="32" value="' + escape(f.ssid) + '" autocomplete="off" aria-describedby="err-ssid"' + dis + '>', T('1–32 个字符；主高频（5G/6G）及多频合一/MLO 共用此名称。', '1–32 characters for main SSID.')) +
      (show2gSsid ? row('ssid2g', '<label for="wifi-name-2g">' + T('2.4 GHz 独立名称', '2.4 GHz SSID') + '</label>', '<input id="wifi-name-2g" name="ssid2g" type="text" maxlength="32" value="' + escape(f.ssid2g || ((f.ssid || 'ZTE_U60Pro') + '_2.4G')) + '" autocomplete="off"' + dis + '>', T('分频模式下为 2.4 GHz 单独指定兼容性网络名称。', 'Separate SSID for 2.4 GHz compatibility in split mode.')) : '') +
      row('security', '<label for="wifi-security">' + T('安全方式', 'Security') + '</label>', '<select id="wifi-security" name="security"' + dis + '>' + secKeys.map(v => '<option value="' + v + '"' + selected(secVal, v) + '>' + wifiValue('security', v) + '</option>').join('') + '</select>', b === '6' ? T('6 GHz Wi-Fi 7 频段按规范强制使用 WPA3-SAE 与管理帧保护。', '6 GHz Wi-Fi 7 requires WPA3-SAE and PMF.') : (cb.mlo ? T('Wi-Fi 7 MLO 需使用包含 WPA3 的安全协议。', 'Wi-Fi 7 MLO requires WPA2/WPA3 or WPA3 security.') : T('混合模式兼容较旧的终端。', 'Mixed mode keeps older clients working.'))) +
      row('password', '<label for="wifi-password">' + T('密码', 'Password') + '</label>', '<div class="wifi-pw-wrap"><input id="wifi-password" name="password" type="' + (state.wifi.pwRevealed ? 'text' : 'password') + '" maxlength="63" value="' + escape(pwVal) + '" placeholder="' + T('已设置，点击右侧图标查看或输入新密码', 'Set; tap eye to reveal or type new password') + '" autocomplete="new-password" aria-describedby="err-password"' + dis + '><button type="button" class="icon-button wifi-pw-reveal" data-wifi-pw-reveal aria-label="' + T('显示或隐藏密码', 'Show or hide password') + '"' + dis + '>' + icon(state.wifi.pwRevealed ? 'eyeOff' : 'eye') + '</button></div>', T('8–63 个字符；默认遮蔽，可按需受控显隐。', '8–63 characters; masked by default.')) +
      '</fieldset><details class="advanced" id="wifi-advanced"' + (state.wifi.advOpen ? ' open' : '') + '><summary><span>' + T('高级射频与信道参数', 'Advanced radio & channel settings') + '</span><span class="adv-summary-meta v3-mono">' + escape(advMeta) + '</span></summary><fieldset' + (blocked ? ' disabled' : '') + '>' +
      row('country', '<label for="wifi-country">' + T('国家 / 地区码', 'Country code') + '</label>', '<select id="wifi-country" name="country"' + dis + '>' + countryOpts.map(([cc, lbl]) => '<option value="' + cc + '"' + selected(f.country, cc) + '>' + T(lbl[0], lbl[1]) + '</option>').join('') + '</select>', b === '6' && f.country === 'CN' ? T('提示：开启 6 GHz 320 MHz 频宽需选择美国 (US) 或中国香港 (HK) 地区码。', 'Tip: US or HK regulatory domain is required for 6 GHz 320 MHz.') : T('调节各国合法可用信道与最高发射功率规范。', 'Sets legal Wi-Fi channels and TX power limits.')) +
      row('txpower', '<label for="wifi-txpower">' + T('发射功率', 'TX power') + '</label>', '<select id="wifi-txpower" name="txpower"' + dis + '>' + txOpts.map(([v, lbl]) => '<option value="' + v + '"' + selected(f.txpower, v) + '>' + T(lbl[0], lbl[1]) + '</option>').join('') + '</select>', '') +
      hiRows + r2Rows +
      '</fieldset></details>' +
      '<div class="form-footer"><p class="feedback" data-feedback="wifi:form" aria-live="polite"></p><div class="footer-actions"><span class="dirty-count" hidden></span><button type="button" class="text-button" data-discard hidden>' + T('放弃改动', 'Discard changes') + '</button><button id="wifi-submit" class="button primary" type="submit" disabled data-own-disabled="' + (ro ? '1' : '') + '">' + T('保存并应用', 'Save & apply') + '</button></div>' + (ro ? '<p class="disabled-reason">' + reason + '</p>' : '') + '</div></form>';

    return products.sectionNavigation('wifi') + products.v3.conclusionStrip('wifi') + banner() +
      '<div class="task-page-stack">' + asyncContent(statusPanel) +
      '<div class="wifi-layout"><div class="wifi-main"><section class="panel glass content-surface"><header class="panel-header"><h2>' + T('主网络与频段参数', 'Main network & band settings') + '</h2>' + bandHeaderCtrl + '</header>' +
      asyncContent(form) + '</section></div><aside class="wifi-side">' + asyncContent(switchesCard) + '</aside></div></div>';
  }

  function readWifiForm() {
    const form = $('#wifi-form'); if (!form) return;
    const e = form.elements;
    const cb = comboBands(e.combo ? e.combo.value : state.form.combo);
    if (e.combo) state.form.combo = e.combo.value;
    state.form.ssid = e.ssid.value;
    if (e.ssid2g) state.form.ssid2g = e.ssid2g.value;
    if (state.band !== '6') state.form.security = e.security.value;
    state.form.password = e.password.value;
    if (e.country) state.form.country = e.country.value;
    if (e.txpower) state.form.txpower = e.txpower.value;
    if (cb.r1) {
      const hk = cb.r1 === '6g' ? '6' : '5';
      if (e.chHigh) state.form['ch' + hk] = e.chHigh.value;
      if (e.wHigh) state.form['w' + hk] = e.wHigh.value;
    }
    if (e.ch5 && cb.r2 === '5g') state.form.ch5 = e.ch5.value;
    if (e.w5 && cb.r2 === '5g') state.form.w5 = e.w5.value;
    if (e.ch24) state.form.ch24 = e.ch24.value;
    if (e.w24) state.form.w24 = e.w24.value;
  }

  function wifiMatchesExpected(settled, expected) {
    if (!settled || !expected || typeof expected !== 'object') return true;
    if (settled.rolled_back || settled.apply_failed || settled.error) return false;
    if (expected.master_enabled !== undefined && Boolean(state.wifi.enabled) !== Boolean(expected.master_enabled)) return false;
    if (expected.enabled !== undefined && Boolean(state.wifi.enabled) !== Boolean(expected.enabled)) return false;
    if (expected.broadcast !== undefined && Boolean(state.wifi.broadcast) !== Boolean(expected.broadcast)) return false;
    if (expected.isolate !== undefined && Boolean(state.wifi.isolate) !== Boolean(expected.isolate)) return false;
    const targetCombo = expected.combo || state.wifi.current.combo;
    const wantEnabled = expected.master_enabled !== undefined
      ? Boolean(expected.master_enabled)
      : (expected.enabled !== undefined ? Boolean(expected.enabled) : Boolean(state.wifi.enabled));
    const isExplicitShutdown = expected.master_enabled === false || expected.enabled === false;
    const hasRadioExpectation = Boolean(
      expected.radios || expected.combo || expected.ssid || expected.country || expected.security || wantEnabled || isExplicitShutdown
    );
    if (hasRadioExpectation && (!settled.radios || typeof settled.radios !== 'object' || Object.keys(settled.radios).length === 0)) return false;
    if (settled.radios && typeof settled.radios === 'object') {
      if (expected.combo && state.wifi.current.combo !== expected.combo) return false;
      if (expected.country && String(state.wifi.current.country || '').toUpperCase() !== String(expected.country).toUpperCase()) return false;
      if (expected.ssid && String(state.wifi.current.ssid || '') !== String(expected.ssid)) return false;
      if (expected.security) {
        const cb = comboBands(state.wifi.current.combo);
        const effExpectedSec = cb.r1 === '6g' ? 'wpa3' : expected.security;
        if (state.wifi.current.security !== effExpectedSec) return false;
      }
      const cb = comboBands(targetCombo);
      const isIdleSleep = settled.idle_sleeping === true;
      const wispStaOccupy = settled.repeater?.enabled === true && settled.repeater?.connected === true;
      if (wantEnabled && !isIdleSleep) {
        const mustBeUp = [];
        if (cb.r1) mustBeUp.push(cb.r1);
        if (cb.r2 && !wispStaOccupy) mustBeUp.push(cb.r2);
        for (const bandKey of mustBeUp) {
          const r = settled.radios[bandKey];
          if (!r || r.active !== true || r.live?.up !== true) return false;
        }
      } else if (isExplicitShutdown) {
        if (settled.master_enabled !== undefined && settled.master_enabled !== false) return false;
        const expKeys = (expected.radios && typeof expected.radios === 'object' && Object.keys(expected.radios).length > 0)
          ? Object.keys(expected.radios)
          : ['2g', '5g', '6g'];
        for (const bandKey of expKeys) {
          const r = settled.radios[bandKey];
          if (!r || typeof r !== 'object') return false;
          if (r.enabled !== false || r.active !== false || r.live?.up === true) return false;
        }
      }
      if (expected.radios && wantEnabled) {
        for (const bandKey of ['2g', '5g', '6g']) {
          const expR = expected.radios[bandKey];
          if (!expR) continue;
          if (wispStaOccupy && bandKey === cb.r2) continue;
          const r = settled.radios[bandKey];
          if (!r || typeof r !== 'object') return false;
          if (r.enabled === undefined || r.enabled === null || Boolean(r.enabled) !== Boolean(expR.enabled)) return false;
          if (!expR.enabled) continue;
          if (expR.ssid) {
            if (r.live?.ssid) {
              if (String(r.live.ssid) !== String(expR.ssid)) return false;
            } else if (!r.ssid || String(r.ssid) !== String(expR.ssid)) {
              return false;
            }
          }
          if (expR.channel !== undefined && expR.channel !== 'auto') {
            const liveCh = r.live?.channel;
            const hasLiveCh = liveCh !== undefined && liveCh !== null && Number(liveCh) > 0;
            if (hasLiveCh && String(liveCh) !== String(expR.channel)) return false;
            if (r.channel !== undefined && r.channel !== null && String(r.channel) !== String(expR.channel)) return false;
            if ((r.channel === undefined || r.channel === null) && !hasLiveCh) return false;
          }
          if (expR.htmode) {
            const expW = String(expR.htmode).replace(/\D+/g, '');
            const expLiveW = (targetCombo === '5g_6g' && bandKey === '6g' && expW === '320') ? '160' : expW;
            const liveW = r.live?.width_mhz;
            const hasLiveW = liveW !== undefined && liveW !== null && Number(liveW) > 0;
            if (hasLiveW && String(liveW) !== expLiveW) return false;
            if (r.htmode && String(r.htmode).replace(/\D+/g, '') !== expW) return false;
            if (!r.htmode && !hasLiveW) return false;
          }
          if (expR.txpower !== undefined) {
            const expTx = Math.round(Number(expR.txpower));
            const liveTx = r.live?.txpower_dbm;
            const isDfsOrPendingTx = r.live?.hapd_state === 'DFS' || Number(liveTx) === 0;
            const hasLiveTx = liveTx !== undefined && liveTx !== null && !isDfsOrPendingTx;
            if (hasLiveTx && (Math.round(Number(liveTx)) > expTx || Number(liveTx) < 0)) return false;
            if (r.txpower !== undefined && r.txpower !== null && Math.round(Number(r.txpower)) !== expTx) return false;
            if ((r.txpower === undefined || r.txpower === null) && !hasLiveTx) return false;
          }
        }
      }
    }
    return true;
  }

  async function waitForWifiSettled(feedbackKey, { clearPassword = false, expected = null } = {}) {
    ui.feedback(feedbackKey, 'pending', T('无线参数已下发，WCN7851 正在重启射频并核对状态…', 'Applied; WCN7851 radios restarting & verifying…'));
    let settled = null;
    let lastRead = null;
    for (let i = 0; i < 28; i++) {
      await new Promise(r => setTimeout(r, 1500));
      const st = await api.get('wifi_status', {}, { timeoutMs: 5000, ignoreOfflineOnError: true });
      if (st.ok && st.data) {
        lastRead = st.data;
        if (!st.data.applying) {
          settled = st.data;
          break;
        }
      }
    }
    if (!settled) {
      const finalSt = await api.get('wifi_status', {}, { timeoutMs: 5000, ignoreOfflineOnError: true });
      if (finalSt.ok && finalSt.data) {
        lastRead = finalSt.data;
        if (!finalSt.data.applying) settled = finalSt.data;
      }
    }
    const readback = settled || lastRead;
    if (readback) {
      bridge.applyBootstrapBundle({ wifi: readback });
      state.form = { ...state.wifi.current, password: '' };
      const settledRev = Number(readback.config_rev || api?.getRev?.() || 0);
      if (settledRev >= 1) state.wifi.baseRev = settledRev;
    }
    if (settled) {
      const matched = wifiMatchesExpected(settled, expected);
      if (clearPassword) {
        state.wifi.pwRevealed = false;
        state.wifi.revealedPsk = '';
        const pw = $('#wifi-password');
        if (pw) pw.value = '';
      }
      renderMain();
      refreshWifi();
      if (!matched) {
        ui.feedback(feedbackKey, 'fail', settled.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state'));
        return false;
      }
      const pwReloadNote = T('射频参数已重载；无线密码无法从只读状态回显核验，请用新密码重连确认（若异常后台可能已回退）。', 'Radios reloaded; PSK changes cannot be verified via readback — reconnect with new password to confirm.');
      ui.feedback(feedbackKey, 'ok', expected?.passwordChanged ? pwReloadNote : T('无线配置已生效并核对完成', 'Wi-Fi settings active & verified'));
      return true;
    }
    renderMain();
    refreshWifi();
    if (lastRead && !wifiMatchesExpected(lastRead, expected)) {
      ui.feedback(feedbackKey, 'fail', lastRead.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state'));
    } else {
      ui.feedback(feedbackKey, 'warn', T('射频仍在后台切换中，超时未确认生效，请稍后核对实时状态。', 'Timed out while radios apply in background; verify current status shortly.'));
    }
    return false;
  }

  function refreshWifi() {
    const form = $('#wifi-form'); if (!form) return;
    const keys = wifiDirtyKeys();
    $$('.form-row[data-key]', form).forEach(r => r.classList.toggle('is-dirty', keys.includes(r.dataset.key)));
    if (!state.wifiBusy) ui.footer(form, { count: keys.length, notice: keys.some(k => WIFI_NOTICE.includes(k)) });
  }

  async function wifiSubmit() {
    readWifiForm();
    const keys = wifiDirtyKeys();
    if (!keys.length || state.wifiBusy) return;
    const f = state.form;
    if ([...f.ssid].length < 1 || [...f.ssid].length > 32) {
      ui.feedback('wifi:form', 'fail', T('网络名称需为 1–32 个字符', 'SSID must be 1–32 characters'));
      return;
    }
    const pwRaw = String(f.password || '');
    if (pwRaw && (pwRaw.includes('••') || /^[•*]+$/.test(pwRaw))) {
      ui.feedback('wifi:form', 'fail', T('请直接输入新的无线密码，不能提交掩码占位符', 'Enter a new Wi-Fi password instead of masked placeholder characters'));
      return;
    }
    if (keys.includes('password') && f.security !== 'none' && (f.password.length < 8 || f.password.length > 63)) {
      ui.feedback('wifi:form', 'fail', T('密码需为 8–63 个字符', 'Password must be 8–63 characters'));
      return;
    }
    const notice = keys.some(k => WIFI_NOTICE.includes(k));
    if (notice) {
      const ok = await ui.confirm({
        title: T('应用无线设置？', 'Apply Wi-Fi settings?'),
        body: '<p>' + T('应用后 Wi-Fi 会重启，无线终端会断开约 30–60 秒后自动重连；仍可通过 USB-C 管理设备。', 'Wi-Fi restarts; wireless clients reconnect in ~30–60 s while USB-C admin stays up.') + '</p>',
        changes: keys.map(k => ({ label: wifiLabel(k), before: wifiValue(k, state.wifi.current[k], false), after: wifiValue(k, state.form[k], true) })),
        ok: T('应用', 'Apply')
      });
      if (!ok) return;
    }
    state.wifiBusy = true;
    const done = ui.busyButton($('#wifi-submit'), notice ? T('应用中…', 'Applying…') : T('保存中…', 'Saving…'));
    try {
      const cb = comboBands(f.combo);
      const secMap = { wpa3: 'sae', wpa2: 'psk2', wpa2wpa3: 'sae-mixed', none: 'none' };
      const encMain = secMap[f.security] || 'sae-mixed';
      const txPwr = Number(f.txpower || 23);
      const baseCommon = (rKey, isEnabled) => {
        const bTag = rKey === '2g' ? '24' : (rKey === '6g' ? '6' : '5');
        const chVal = f['ch' + bTag];
        const obj = {
          enabled: !!isEnabled,
          ssid: (rKey === '2g' && cb.split && f.ssid2g) ? f.ssid2g : f.ssid,
          hidden: !state.wifi.broadcast,
          isolate: !!state.wifi.isolate,
          txpower: txPwr,
          htmode: 'EHT' + f['w' + bTag],
          encryption: rKey === '6g' ? 'sae' : ((cb.mlo && (encMain === 'none' || encMain === 'psk2')) ? 'sae-mixed' : encMain)
        };
        if (chVal === 'auto') obj.channel = 'auto';
        else if (chVal && /^\d+$/.test(String(chVal))) obj.channel = Number(chVal);
        if (keys.includes('password') && obj.encryption !== 'none' && f.password) obj.key = f.password;
        return obj;
      };
      const masterOn = Boolean(state.wifi.enabled);
      const payload = {
        master_enabled: masterOn,
        prefer_pair: (cb.r1 === '6g' && cb.r2 === '5g') ? '5g_6g' : ((cb.r1 === '6g') ? '2g_6g' : '2g_5g'),
        country_code: f.country,
        band_steering: cb.bandSteering,
        mlo: cb.mlo,
        broadcast: !!state.wifi.broadcast,
        isolate: !!state.wifi.isolate,
        radios: {
          '2g': baseCommon('2g', masterOn && cb.r2 === '2g'),
          '5g': baseCommon('5g', masterOn && (cb.r1 === '5g' || cb.r2 === '5g')),
          '6g': baseCommon('6g', masterOn && cb.r1 === '6g')
        }
      };
      if (f.combo !== '5g_6g') payload.radio_mode = f.combo;
      const expected = {
        enabled: masterOn,
        master_enabled: masterOn,
        combo: f.combo,
        broadcast: !!state.wifi.broadcast,
        isolate: !!state.wifi.isolate,
        country: f.country,
        security: f.security,
        ssid: f.ssid,
        radios: payload.radios,
        passwordChanged: Boolean(keys.includes('password') && Object.values(payload.radios).some(r => r.encryption !== 'none' && r.key))
      };
      const wifiPostOpts = state.wifi.baseRev >= 1 ? { expectedRev: state.wifi.baseRev } : {};
      const res = await api.post('wifi_set', payload, wifiPostOpts);
      if (res.ok) {
        if (res.data?.applying) {
          await waitForWifiSettled('wifi:form', { clearPassword: true, expected });
        } else {
          state.wifi.pwRevealed = false;
          state.wifi.revealedPsk = '';
          if (res.data?.radios) bridge.applyBootstrapBundle({ wifi: res.data });
          else state.wifi.current = { ...state.form, password: '' };
          state.form = { ...state.wifi.current, password: '' };
          const newRev = Number(res.data?.config_rev || api?.getRev?.() || 0);
          if (newRev >= 1) state.wifi.baseRev = newRev;
          const pw = $('#wifi-password'); if (pw) pw.value = '';
          const matched = wifiMatchesExpected(res.data, expected);
          renderMain();
          refreshWifi();
          if (!matched) {
            ui.feedback('wifi:form', 'fail', res.data?.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state'));
          } else {
            const pwReloadNote = T('射频参数已重载；无线密码无法从只读状态回显核验，请用新密码重连确认（若异常后台可能已回退）。', 'Radios reloaded; PSK changes cannot be verified via readback — reconnect with new password to confirm.');
            ui.feedback('wifi:form', 'ok', expected.passwordChanged ? pwReloadNote : T('无线配置已保存并重载', 'Wi-Fi settings saved'));
          }
        }
      } else if (!res.conflict && !res.authRequired && !res.unknownOutcome) {
        ui.feedback('wifi:form', 'fail', res.error || 'wifi_set_failed');
      }
    } finally {
      state.wifiBusy = false;
      done();
      refreshWifi();
    }
  }

  // ---- Core Layout, Navigation, & Dialog Helpers ----
  function breadcrumbTitle(scene) {
    const entry = products.title(scene), page = products.destination(scene);
    if (!page || scene === 'overview') return entry;
    const section = page.sections.find(s => s.scenes.includes(scene));
    const many = page.sections.filter(s => s.scenes.some(sc => products.find(sc))).length > 1;
    if (!section || !many) return entry;
    return entry + ' · ' + products.pair(section.title);
  }

  function renderMain() {
    window.PinnTopology?.unmount($('[data-topology]'));
    preview.dataset.scene = state.scene;
    main.innerHTML = ['wifi', 'nfc'].includes(state.scene) ? wifi() : state.scene === 'overview' ? overview() : (bridge.renderScene(state.scene) || products.render(state.scene));
    wrapSectionPanel();
    const bc = $('#breadcrumb-page');
    if (bc) bc.textContent = breadcrumbTitle(state.scene);
    $$('.sidebar [data-route]').forEach(el => {
      if (el.classList.contains('brand')) return;
      if (el.dataset.route === state.scene) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    $('#product-navigation').innerHTML = products.nav();
    connection();
    hydrateIcons(main);
    products.bindCore();
    updateTopology();
    products.localize();
    products.after(main);
    refreshWifi();
    fitBackground();
    scheduleLenses();
    luciSandbox.bindLoadedFrames();
    bridge.afterRender?.(main);
    if (pendingTab && !state.loading) {
      const tab = $('[role=tab][data-section="' + pendingTab + '"]', main);
      pendingTab = null;
      tab?.focus({ preventScroll: true });
    }
    preview.dataset.ready = String(!state.loading && !initialHydrating && (state.locale !== 'en' || dictionaryReady));
  }

  function wrapSectionPanel() {
    const tabs = $('.section-tabs', main); if (!tabs) return;
    const sel = $('[aria-selected=true]', tabs), panel = document.createElement('div');
    panel.id = 'section-panel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', sel?.id || '');
    while (tabs.nextSibling) panel.append(tabs.nextSibling);
    tabs.after(panel);
    if (sel) requestAnimationFrame(() => {
      tabs.scrollLeft = Math.max(0, sel.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - sel.offsetWidth) / 2);
      ui.tabEdges(tabs);
    });
  }

  function updateTopology() {
    window.PinnTopology?.mount($('[data-topology]'));
    const details = $('.topology-disclosure');
    if (details && state.topologyExpanded === null) details.open = preview.clientWidth > 580;
  }

  function navigate(scene, bypass = false) {
    scene = resolveScene(scene);
    if (!products.visible().some(f => f.scene === scene)) scene = 'overview';
    if (!bypass && scene !== state.scene) {
      if (products.dirty()) return products.leave(() => navigate(scene, true));
      if (state.scene === 'wifi' && wifiDirtyKeys().length > 0) {
        ui.discardConfirm(T('主网络设置', 'Main network'), wifiDirtyKeys().map(wifiLabel)).then(ok => {
          if (!ok) return;
          state.form = { ...state.wifi.current };
          const curRev = Number(api?.getRev?.() || 0);
          if (curRev >= 1) state.wifi.baseRev = curRev;
          ui.clear('wifi:form');
          navigate(scene, true);
        });
        return;
      }
      const dirtyV3 = main.querySelector('form[data-v3-dirty="1"]');
      if (dirtyV3) {
        const formTitle = dirtyV3.querySelector('h3, h2, legend')?.textContent?.trim() || breadcrumbTitle(state.scene);
        const dirtyLabels = [...dirtyV3.querySelectorAll('[data-key].is-dirty > span, [data-key].is-dirty > label, .is-dirty > label')]
          .map(el => el.textContent.trim())
          .filter(Boolean);
        ui.discardConfirm(formTitle, dirtyLabels.length ? dirtyLabels : [formTitle]).then(ok => {
          if (!ok) return;
          bridge.discardDirty?.(state.scene);
          clearFormDirty(dirtyV3);
          navigate(scene, true);
        });
        return;
      }
    }
    api.clearAllSecrets();
    if (state.scene === 'calls' && scene !== 'calls') {
      audioVonr.stopAudioPipeline();
      audioVonr.disconnectWebSocket();
    }
    products.resetSelection();
    const sec = scene === 'overview' ? '' : products.sectionOf(scene);
    const targetHash = sec ? ('#' + sec) : '#overview';
    if (location.hash !== targetHash) {
      history.pushState({ pinnScene: scene }, '', location.pathname + location.search + targetHash);
    }
    state.scene = scene;
    preview.scrollTop = 0;
    renderMain();
    bridge.hydrateSection(scene);
    main.focus({ preventScroll: true });
  }

  function toast(text) {
    clearTimeout(toastTimer);
    const el = $('#toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    el.classList.add('show');
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
      el.hidden = true;
    }, 3500);
  }

  function positionDialog(d = dialog) {
    const r = preview.getBoundingClientRect();
    const bottom = Math.min(innerHeight - 12, r.bottom - 12);
    const top = Math.min(Math.max(12, r.top + 12), Math.max(12, bottom - 160));
    const space = Math.max(160, bottom - top);
    const drawer = d.classList.contains('drawer'), sheet = d.classList.contains('sheet');
    d.style.position = 'fixed'; d.style.margin = '0'; d.style.inset = 'auto';
    if (sheet) {
      const narrow = r.width < 700;
      d.classList.toggle('bottom', narrow);
      if (narrow) {
        const left = Math.max(0, r.left), width = Math.min(r.right, innerWidth) - left;
        d.style.width = width + 'px'; d.style.left = left + 'px'; d.style.top = 'auto';
        d.style.bottom = Math.max(0, innerHeight - Math.min(innerHeight, r.bottom)) + 'px';
        d.style.height = 'auto'; d.style.maxHeight = Math.round(space * 0.85) + 'px';
      } else {
        const width = Math.min(400, r.width - 24);
        d.style.width = width + 'px'; d.style.left = (Math.min(innerWidth, r.right) - width - 12) + 'px';
        d.style.top = top + 'px'; d.style.bottom = 'auto'; d.style.height = space + 'px'; d.style.maxHeight = space + 'px';
      }
      return;
    }
    const width = Math.min(drawer ? 310 : d.classList.contains('confirm-dialog') ? 440 : 520, r.width - 24, innerWidth - 24);
    d.style.bottom = 'auto';
    d.style.width = width + 'px';
    d.style.left = Math.max(12, Math.min(innerWidth - width - 12, drawer ? r.left + 12 : r.left + (r.width - width) / 2)) + 'px';
    d.style.top = (top + (drawer ? 0 : Math.min(24, space * 0.04))) + 'px';
    d.style.maxHeight = (space - (drawer ? 0 : 24)) + 'px';
    d.style.height = drawer ? space + 'px' : 'auto';
  }

  function showDialog(kind, title, body, footer = '', drawer = false) {
    const alreadyOpen = dialog.open;
    dialogKind = kind;
    dialog.classList.toggle('drawer', drawer === true);
    dialog.classList.toggle('sheet', drawer === 'sheet');
    dialog.innerHTML = '<header class="dialog-header"><h2 id="dialog-title">' + title + '</h2><button class="icon-button" type="button" data-close aria-label="' + escape(T('关闭对话框', 'Close dialog')) + '">' + icon('close') + '</button></header><div class="dialog-body">' + body + '</div>' + (footer ? '<footer class="dialog-footer">' + footer + '</footer>' : '');
    if (!alreadyOpen) {
      returnFocus = document.activeElement;
      dialog.showModal();
    }
    products.localize(dialog);
    positionDialog();
    scheduleLenses();
    const focus = kind === 'search' ? $('#search-query', dialog) : $('[data-close]', dialog);
    if (!alreadyOpen || !dialog.contains(document.activeElement)) focus?.focus({ preventScroll: true });
  }

  async function closeDialog(callback, force = false) {
    if (!force && dialog.open) {
      const dirtyDlg = dialog.querySelector('form[data-v3-dirty="1"]');
      const v3Guard = dirtyDlg ? {
        where: dirtyDlg.querySelector('h3, h2, legend')?.textContent?.trim() || breadcrumbTitle(state.scene),
        labels: [...dirtyDlg.querySelectorAll('[data-key].is-dirty > span, [data-key].is-dirty > label, .is-dirty > label')]
          .map(el => el.textContent.trim())
          .filter(Boolean)
      } : null;
      const guard = products.sheetGuard() ||
        (noteDirty() ? { where: T('终端设置', 'Client settings'), labels: [T('备注与策略', 'Alias & routing')] } : null) ||
        (v3Guard ? { where: v3Guard.where, labels: v3Guard.labels.length ? v3Guard.labels : [v3Guard.where] } : null);
      if (guard && !await ui.discardConfirm(guard.where, guard.labels)) return;
      if (dirtyDlg) {
        bridge.discardDirty?.(state.scene);
        clearFormDirty(dirtyDlg);
      }
    }
    afterClose = callback;
    products.closed(dialogKind);
    clientNote = null;
    ui.clear('sheet');
    ui.clear('client-note');
    ui.clear('v3:apn_sheet');
    ui.clear('v3:wisp_connect');
    if (dialog.open) dialog.close();
    dialog.classList.remove('drawer', 'sheet');
    dialog.innerHTML = '';
    dialogKind = '';
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    const cb = afterClose;
    afterClose = null;
    if (cb) cb();
  }

  function openClient(id) {
    const c = clients.find(x => x.id === id);
    if (!c) return;
    clientNote = { id, base: c.note || '', reserved: !!c.reserved, limitDl: c.limitDl || 0, limitUl: c.limitUl || 0, routePolicy: c.routePolicy || 'follow' };
    const facts = [
      [T('在线状态', 'Status'), c.paused ? T('已暂停', 'Paused') : c.online ? T('在线', 'Online') : T('离线', 'Offline')],
      [T('IPv4 地址', 'IPv4 address'), c.ip],
      [T('IPv6 地址', 'IPv6 address'), c.ipv6],
      [T('MAC 地址', 'MAC address'), c.mac],
      [T('接入方式', 'Connection'), clientText(c.medium) + (c.signal && c.signal !== '—' ? ' (' + c.signal + ')' : '')],
      [T('接入时间', 'Connected since'), c.access]
    ].map(([k, v]) => '<div><dt>' + k + '</dt><dd data-user>' + escape(v) + '</dd></div>').join('');
    const accMode = accessLists.mode === 'allow' ? 'allow' : 'deny';
    const listed = (accessLists.rows[accMode] || []).some(r => String(r.mac || '').toLowerCase() === String(c.mac || '').toLowerCase());
    const accessAction = accMode === 'deny'
      ? (listed ? T('已加入黑名单', 'In blocklist') : T('加入黑名单', 'Block'))
      : (listed ? T('移出白名单', 'Remove from allowlist') : T('加入白名单', 'Add to allowlist'));
    const routeOpts = [['follow', T('跟随全局分流规则', 'Follow global rules')], ['proxy', T('强制走代理隧道', 'Force proxy tunnel')], ['direct', T('强制直连（绕过代理）', 'Force direct (bypass proxy)')]];
    showDialog('client:' + id, escape(clientText(c.note || c.name)), '<dl class="info-list">' + facts + '</dl>' +
      '<div class="switch-row"><div><strong>' + T('暂停上网', 'Pause internet') + '</strong><p class="hint">' + T('暂停后该终端无法访问外网，局域网保留', 'Blocks WAN access while keeping LAN visibility') + '</p></div>' + ui.switchHtml({ key: 'client:' + id + ':paused', on: c.paused, label: T('暂停上网', 'Pause internet'), disabled: !['normal', 'empty'].includes(state.status), describedBy: 'fb-client-paused' }) + '</div><p class="feedback" id="fb-client-paused" data-feedback="client:' + id + ':paused" aria-live="polite"></p>' +
      '<form class="sheet-form" data-client-note="' + escape(id) + '" novalidate><div class="task-field"><label for="client-note">' + T('自定义备注名称', 'Custom alias') + '</label><input id="client-note" type="text" maxlength="32" autocomplete="off" value="' + escape(c.note || '') + '" data-user aria-describedby="client-note-help"><p class="field-note" id="client-note-help">' + T('留空改用设备上报的主机名。', 'Leave blank to use the device hostname.') + '</p></div>' +
      '<div class="task-field"><label for="client-reserve">' + T('DHCP 静态 IP 绑定', 'Bind static DHCP IP') + '</label><label class="switch-label"><input id="client-reserve" type="checkbox"' + (c.reserved ? ' checked' : '') + '><span>' + ui.stateText(c.reserved) + '</span></label><p class="field-note">' + T('固定保留当前 IPv4 地址 ', 'Reserve IPv4 ') + escape(c.ip) + T('。', '.') + '</p></div>' +
      '<div class="task-field-grid"><div class="task-field"><label for="client-limit-dl">' + T('下行限速', 'Download limit') + ' <small>Mb/s</small></label><input id="client-limit-dl" type="number" min="0" max="2000" value="' + (c.limitDl || 0) + '"><p class="field-note">' + T('0 表示不限速（仅记录策略元数据，全网队列由安全→QoS 统一控制）', '0 = unlimited (policy metadata only; global SQM is in Security → QoS)') + '</p></div>' +
      '<div class="task-field"><label for="client-limit-ul">' + T('上行限速', 'Upload limit') + ' <small>Mb/s</small></label><input id="client-limit-ul" type="number" min="0" max="500" value="' + (c.limitUl || 0) + '"></div></div>' +
      '<div class="task-field"><label for="client-route-pol">' + T('代理分流策略', 'Proxy routing policy') + '</label><select id="client-route-pol">' + routeOpts.map(([k, lbl]) => '<option value="' + k + '"' + ((c.routePolicy || 'follow') === k ? ' selected' : '') + '>' + lbl + '</option>').join('') + '</select><p class="field-note">' + T('仅保存客户端分流意向标签，需 Mihomo 规则联动方可执行按终端分流。', 'Saved as routing metadata tag; active per-client routing requires Mihomo rules.') + '</p></div>' +
      '<p class="feedback" data-feedback="client-note" aria-live="polite"></p><div class="sheet-actions">' +
      (!c.online ? '<button type="button" class="button danger-outline" data-delete-client="' + escape(id) + '">' + T('删除离线记录', 'Delete offline record') + '</button>' : '<span></span>') +
      '<div class="footer-actions"><button type="button" class="text-button" data-block-client="' + escape(id) + '"' + (listed && accMode === 'deny' ? ' disabled' : '') + '>' + accessAction + '</button><button type="button" class="text-button" data-discard-note hidden>' + T('放弃改动', 'Discard changes') + '</button><button type="submit" class="button primary" disabled>' + T('保存', 'Save') + '</button></div></div></form>', '', 'sheet');
    refreshNote();
  }

  function noteDirty() {
    const input = $('#client-note'), reserve = $('#client-reserve'), dl = $('#client-limit-dl'), ul = $('#client-limit-ul'), pol = $('#client-route-pol');
    if (!input || !clientNote) return false;
    return input.value.trim() !== clientNote.base ||
      (reserve && reserve.checked !== clientNote.reserved) ||
      (dl && Number(dl.value || 0) !== clientNote.limitDl) ||
      (ul && Number(ul.value || 0) !== clientNote.limitUl) ||
      (pol && pol.value !== clientNote.routePolicy);
  }

  function refreshNote() {
    const d = noteDirty(), form = $('[data-client-note]');
    if (!form) return;
    $('[type=submit]', form).disabled = !d;
    const disc = $('[data-discard-note]', form);
    if (disc) disc.hidden = !d;
    const reserve = $('#client-reserve');
    if (reserve) reserve.nextElementSibling.textContent = ui.stateText(reserve.checked);
  }

  function search(query) {
    const q = query.trim().toLowerCase();
    const entries = [
      ...products.visible().filter(f => f.nav !== false && products.destination(f.scene)).map(f => {
        const dest = products.destination(f.scene), sec = products.sectionOf(f.scene);
        return {
          title: products.pair(dest.title) + ' · ' + products.pair(f.title),
          hint: '#' + sec,
          route: f.scene,
          terms: [...f.title, ...f.page_title, ...dest.title, f.scene, sec, products.v3.searchAliases(f.scene)].join(' ')
        };
      }),
      ...clients.map(c => ({ title: clientText(c.note || c.name) + ' (' + c.ip + ')', hint: clientText(c.band), client: c.id, terms: '终端 ' + c.id + ' ' + clientText(c.name) + ' ' + clientText(c.note || '') + ' ' + c.ip + ' ' + c.mac + ' ' + clientText(c.medium) }))
    ];
    const matches = entries.filter(x => !q || x.terms.toLowerCase().includes(q));
    $('#search-results').innerHTML = matches.length ? matches.slice(0, 14).map(x => '<button class="search-result" type="button" ' + (x.route ? 'data-route="' + x.route + '"' : 'data-client="' + x.client + '"') + '>' + icon(x.route ? products.destination(x.route).icon : 'devices') + '<strong>' + escape(x.title) + '</strong><span>' + escape(x.hint) + '</span></button>').join('') : '<p class="empty-search">' + T('没有匹配结果。', 'No matches.') + '</p>';
  }

  function open(kind) {
    if (kind === 'menu') return showDialog('menu', T('OpenWrt · PINN 导航', 'OpenWrt · PINN Menu'), products.nav(), '', true);
    if (kind === 'search') {
      showDialog('search', T('搜索', 'Search'), '<label for="search-query" class="sr-only">' + T('搜索页面与终端', 'Search pages & clients') + '</label><input id="search-query" class="search-input" type="search" placeholder="' + escape(T('搜索页面或终端，例如 Wi-Fi', 'Search pages or clients…')) + '" autocomplete="off"><div class="search-results" id="search-results"></div>');
      return search('');
    }
    if (kind === 'router') {
      const r = radioSummary();
      const b = bridge.live.boot;
      return showDialog('router', 'MU5250', '<dl class="info-list"><div><dt>' + T('运行槽位', 'Active slot') + '</dt><dd>C = ' + escape(b.currentSlot) + ' (trial=' + String(b.trial) + ' · ' + escape(b.customVersion) + ')</dd></div><div><dt>' + T('保护槽位', 'Protected slot') + '</dt><dd>P = ' + escape(b.protectedSlot || b.selectedSlot) + ' (' + escape(b.stockVersion) + ')</dd></div><div><dt>' + T('基带 NV 备份', 'NV backup') + '</dt><dd>' + (b.nvBackupShaOk ? T('SHA-256 已校验完好', 'SHA-256 verified') : T('待核验', 'Pending')) + '</dd></div><div><dt>' + T('网络制式', 'Network mode') + '</dt><dd>' + escape(r.mode) + '</dd></div><div><dt>' + T('供电状态', 'Power state') + '</dt><dd>' + (bridge.live.bypassVerified ? T('真零流旁路', '0 mA Bypass') : T('充电/供电中', 'Active')) + '</dd></div></dl>');
    }
    if (kind === 'internet') {
      const s = radioSummary();
      const lv = bridge.live;
      if (bridge.isWispActiveRoute?.()) {
        const w = lv.wisp || {};
        return showDialog('internet', T('无线中继上游 (Smart WISP)', 'Smart WISP connection'), '<p>' + escape(T('当前通过无线中继连接上游网络；若上游断流超过 3 秒，DoH 探测将自动切回 5G 蜂窝热备。', 'Traffic routes via Smart WISP upstream; DoH auto-falls back to 5G cellular on outage.')) + '</p><dl class="info-list"><div><dt>' + T('上游热点 SSID', 'Upstream SSID') + '</dt><dd><strong>' + escape(w.ssid || '—') + '</strong>' + (w.band ? (' · ' + escape(w.band)) : '') + '</dd></div><div><dt>' + T('中继 WAN IPv4', 'WISP IPv4') + '</dt><dd class="v3-mono">' + escape(w.ipv4 || '—') + '</dd></div><div><dt>' + T('上游网关 / DNS', 'Gateway / DNS') + '</dt><dd class="v3-mono">' + escape(w.gw || '—') + ' · ' + escape(w.dns || '—') + '</dd></div><div><dt>' + T('5G 热备 WAN', '5G standby WAN') + '</dt><dd class="v3-mono">' + escape(products.v3.state.cellular.ipv4Wan) + '</dd></div></dl>');
      }
      return showDialog('internet', T('互联网连接', 'Internet connection'), '<p>' + escape(s.message) + '</p><dl class="info-list"><div><dt>' + T('WAN IPv4', 'WAN IPv4') + '</dt><dd class="v3-mono">' + escape(products.v3.state.cellular.ipv4Wan) + '</dd></div><div><dt>' + T('WAN IPv6', 'WAN IPv6') + '</dt><dd class="v3-mono">' + escape(products.v3.state.cellular.ipv6Wan) + '</dd></div><div><dt>' + T('硬件数据面', 'Offload') + '</dt><dd>IPAv5.5 · rmnet_data0</dd></div><div><dt>' + T('制式', 'Network mode') + '</dt><dd>' + escape(s.mode) + '</dd></div><div><dt>' + T('注册状态', 'Registration') + '</dt><dd>' + escape(s.registration) + '</dd></div></dl>');
    }
  }

  // ---- Event Wiring ----
  document.addEventListener('click', async e => {
    const summary = e.target.closest('.topology-disclosure>summary');
    if (summary) state.topologyExpanded = !summary.parentElement.open;

    const clientRow = e.target.closest('[data-client-row]');
    if (clientRow && !e.target.closest('button,a')) { openClient(clientRow.dataset.clientRow); return; }

    const el = e.target.closest('button,a');
    if (!el) return;
    if (el.tagName === 'BUTTON' && el.closest('#preview')) el.focus({ preventScroll: true });

    if (el.hasAttribute('data-conflict-reload')) {
      await closeDialog(async () => {
        bridge.resetSectionCache();
        await api.bootstrap();
        await bridge.hydrateSection(state.scene);
      }, true);
      return;
    }

    if (el.hasAttribute('data-recover')) {
      diagOverrideState = null;
      state.status = 'normal';
      bridge.resetSectionCache();
      await api.bootstrap();
      await bridge.hydrateSection(state.scene);
      return;
    }

    if (el.hasAttribute('data-signout')) {
      const ok = await ui.confirm({
        title: T('退出登录？', 'Sign out?'),
        body: '<p>' + T('退出后需要重新输入 root 密码登录。', 'You will need to sign in again as root.') + '</p>',
        ok: T('退出', 'Sign out')
      });
      if (ok) await api.logout();
      return;
    }

    if (el.hasAttribute('data-theme-toggle')) {
      const next = state.theme === 'light' ? 'dark' : 'light';
      applyPreferences({ theme: next });
      el.disabled = true;
      el.setAttribute('aria-busy', 'true');
      try {
        await api.post('prefs_set', { theme: next });
      } finally {
        el.disabled = false;
        el.removeAttribute('aria-busy');
      }
      return;
    }

    if (el.hasAttribute('data-locale-toggle')) {
      const next = state.locale === 'en' ? 'zh-CN' : 'en';
      applyPreferences({ locale: next });
      el.disabled = true;
      el.setAttribute('aria-busy', 'true');
      try {
        await api.post('prefs_set', { locale: next });
      } finally {
        el.disabled = false;
        el.removeAttribute('aria-busy');
      }
      return;
    }

    if (el.hasAttribute('data-wifi-pw-reveal')) {
      readWifiForm();
      if (!state.wifi.pwRevealed) {
        api.clearSecret('wifi_psk');
        el.disabled = true;
        el.setAttribute('aria-busy', 'true');
        let res;
        try {
          res = await api.revealSecret('wifi_psk', 'wifi_psk');
        } finally {
          el.disabled = false;
          el.removeAttribute('aria-busy');
        }
        if (!res || !res.ok) {
          toast(T('无法读取当前无线密码：', 'Cannot reveal Wi-Fi password: ') + (res?.error || 'not_found'));
          return;
        }
        state.wifi.revealedPsk = String(res.value ?? res.data?.value ?? '');
        if (!state.form.password) state.form.password = state.wifi.revealedPsk;
        state.wifi.pwRevealed = true;
      } else {
        api.clearSecret('wifi_psk');
        if (state.form.password === state.wifi.revealedPsk) state.form.password = '';
        state.wifi.revealedPsk = '';
        state.wifi.pwRevealed = false;
      }
      renderMain();
      refreshWifi();
      $('#wifi-password')?.focus({ preventScroll: true });
      return;
    }

    if (el.matches('.switch[data-switch-key="wifi:enabled"]')) {
      const next = !state.wifi.enabled;
      const ok = await ui.confirm({
        title: next ? T('开启 Wi-Fi？', 'Turn Wi-Fi on?') : T('关闭 Wi-Fi？', 'Turn Wi-Fi off?'),
        body: '<p>' + (next ? T('无线电将启动，Wi-Fi 会重启约 30–60 秒后广播。', 'Wi-Fi radios start broadcasting within ~30–60 s.') : T('关闭后所有无线终端（可能包括你）会断开连接；仍可通过 USB-C 管理设备。', 'All wireless clients disconnect immediately; USB-C admin access stays up.')) + '</p>',
        changes: [{ label: T('Wi-Fi 总开关', 'Wi-Fi switch'), before: ui.stateText(state.wifi.enabled), after: ui.stateText(next) }],
        ok: T('应用', 'Apply'),
        danger: !next
      });
      if (!ok) return;
      el.classList.add('is-pending');
      el.disabled = true;
      state.wifiBusy = true;
      try {
        const res = await api.post('wifi_set', { master_enabled: next });
        if (res.ok) {
          if (res.data?.applying) {
            await waitForWifiSettled('wifi:enabled', { expected: { enabled: next, master_enabled: next } });
          } else {
            state.wifi.enabled = next;
            if (res.data?.radios) bridge.applyBootstrapBundle({ wifi: res.data });
            const matched = wifiMatchesExpected(res.data, { enabled: next, master_enabled: next });
            renderMain();
            ui.feedback('wifi:enabled', matched ? 'ok' : 'fail', matched ? T('已保存', 'Saved') : (res.data?.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state')));
          }
        } else if (!res.conflict && !res.authRequired && !res.unknownOutcome) {
          ui.feedback('wifi:enabled', 'fail', res.error || 'wifi_set_failed');
        }
      } finally {
        state.wifiBusy = false;
        el.classList.remove('is-pending');
        el.disabled = false;
      }
      return;
    }
    if (el.matches('.switch[data-switch-key="wifi:broadcast"]')) {
      const next = !state.wifi.broadcast;
      const ok = await ui.confirm({
        title: next ? T('开启广播网络名称？', 'Broadcast SSID?') : T('隐藏网络名称 (SSID)？', 'Hide SSID broadcast?'),
        body: '<p>' + (next
          ? T('关闭隐藏并重新广播主无线名称，附近设备可在列表中发现该热点。', 'Re-enables SSID broadcast so nearby devices see the network.')
          : T('隐藏无线名称广播（已保存配置或手动输入名称的设备仍可连接）。', 'Hides SSID from public Wi-Fi scans; known devices can still connect.')) + '</p>',
        changes: [{ label: T('广播网络名称', 'Broadcast SSID'), before: ui.stateText(state.wifi.broadcast), after: ui.stateText(next) }],
        ok: T('应用', 'Apply')
      });
      if (!ok) return;
      el.classList.add('is-pending');
      el.disabled = true;
      state.wifiBusy = true;
      try {
        const res = await api.post('wifi_set', { broadcast: next });
        if (res.ok) {
          if (res.data?.applying) {
            await waitForWifiSettled('wifi:broadcast', { expected: { broadcast: next } });
          } else {
            state.wifi.broadcast = next;
            if (res.data?.radios) bridge.applyBootstrapBundle({ wifi: res.data });
            const matched = wifiMatchesExpected(res.data, { broadcast: next });
            renderMain();
            ui.feedback('wifi:broadcast', matched ? 'ok' : 'fail', matched ? T('已保存', 'Saved') : (res.data?.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state')));
          }
        } else if (!res.conflict && !res.authRequired && !res.unknownOutcome) {
          ui.feedback('wifi:broadcast', 'fail', res.error || 'wifi_set_failed');
        }
      } finally {
        state.wifiBusy = false;
        el.classList.remove('is-pending');
        el.disabled = false;
      }
      return;
    }
    if (el.matches('.switch[data-switch-key="wifi:isolate"]')) {
      const next = !state.wifi.isolate;
      const ok = await ui.confirm({
        title: next ? T('开启无线终端隔离？', 'Enable AP isolation?') : T('关闭无线终端隔离？', 'Disable AP isolation?'),
        body: '<p>' + (next
          ? T('禁止同一 Wi-Fi 下的无线终端相互直接通信，适合公共或访客环境。', 'Blocks direct traffic between wireless clients.')
          : T('允许局域网无线设备相互通信（如投屏、局域网共享与打印机）。', 'Allows wireless devices on the LAN to communicate with each other.')) + '</p>',
        changes: [{ label: T('无线终端隔离', 'AP isolation'), before: ui.stateText(state.wifi.isolate), after: ui.stateText(next) }],
        ok: T('应用', 'Apply')
      });
      if (!ok) return;
      el.classList.add('is-pending');
      el.disabled = true;
      state.wifiBusy = true;
      try {
        const res = await api.post('wifi_set', { isolate: next });
        if (res.ok) {
          if (res.data?.applying) {
            await waitForWifiSettled('wifi:isolate', { expected: { isolate: next } });
          } else {
            state.wifi.isolate = next;
            if (res.data?.radios) bridge.applyBootstrapBundle({ wifi: res.data });
            const matched = wifiMatchesExpected(res.data, { isolate: next });
            renderMain();
            ui.feedback('wifi:isolate', matched ? 'ok' : 'fail', matched ? T('已保存', 'Saved') : (res.data?.warning || T('Wi-Fi 配置未生效或已自动回退，请核对当前状态', 'Wi-Fi configuration failed to apply or rolled back; check current state')));
          }
        } else if (!res.conflict && !res.authRequired && !res.unknownOutcome) {
          ui.feedback('wifi:isolate', 'fail', res.error || 'wifi_set_failed');
        }
      } finally {
        state.wifiBusy = false;
        el.classList.remove('is-pending');
        el.disabled = false;
      }
      return;
    }
    if (el.matches('.switch[data-switch-key="wifi:nfc"]')) {
      const next = !state.wifi.nfc;
      const ok = await ui.confirm({
        title: next ? T('开启 NFC 一碰连？', 'Turn NFC tap-to-join on?') : T('关闭 NFC 一碰连？', 'Turn NFC tap-to-join off?'),
        body: '<p>' + T('开启后近场碰触机身可免输入口令快速接入无线网络。', 'NFC tap joins the local Wi-Fi network without typing the password.') + '</p>',
        changes: [{ label: T('NFC 一碰连', 'NFC tap-to-join'), before: ui.stateText(state.wifi.nfc), after: ui.stateText(next) }],
        ok: T('应用', 'Apply')
      });
      if (!ok) return;
      el.classList.add('is-pending');
      el.disabled = true;
      try {
        const res = await api.post('nfc_toggle', { enabled: next });
        if (res.ok) {
          state.wifi.nfc = next;
          renderMain();
          ui.feedback('wifi:nfc', 'ok', T('已保存', 'Saved'));
        } else if (!res.conflict && !res.authRequired && !res.unknownOutcome) {
          ui.feedback('wifi:nfc', 'fail', res.error || 'nfc_toggle_failed');
        }
      } finally {
        el.classList.remove('is-pending');
        el.disabled = false;
      }
      return;
    }

    if (el.matches('.switch[data-switch-key^="client:"]')) {
      const sk = el.dataset.switchKey || '';
      const cid = (sk.startsWith('client:') && sk.endsWith(':paused'))
        ? sk.slice('client:'.length, -':paused'.length)
        : sk.split(':')[1];
      const c = clients.find(x => x.id === cid);
      if (c) {
        el.classList.add('is-pending');
        el.disabled = true;
        const res = await api.post('client_set', { mac: c.mac, paused: !c.paused });
        el.classList.remove('is-pending');
        el.disabled = false;
        if (res.ok) {
          c.paused = !c.paused;
          renderMain();
          ui.feedback('client:' + cid + ':paused', 'ok', T('已更新暂停状态', 'Pause state updated'));
        } else if (!res.conflict && !res.authRequired) {
          const msg = res.error === 'self_lockout_blocked'
            ? T('防失联保护：禁止拉黑、暂停或从白名单排除当前活跃管理终端', 'Anti-lockout guard: cannot block, pause, or exclude your active admin device')
            : (res.error || 'client_set_failed');
          ui.feedback('client:' + cid + ':paused', 'fail', msg);
          toast(msg);
        }
      }
      return;
    }

    if (el.hasAttribute('data-delete-client')) {
      const cid = el.dataset.deleteClient;
      const c = clients.find(x => x.id === cid);
      const done = ui.busyButton(el, T('删除中…', 'Deleting…'));
      const res = await api.post('client_delete', { mac: c?.mac || cid });
      done();
      if (res.ok) {
        const idx = clients.findIndex(x => x.id === cid);
        if (idx >= 0) clients.splice(idx, 1);
        closeDialog(() => { renderMain(); toast(T('已删除离线记录', 'Deleted offline record')); }, true);
      } else if (!res.conflict && !res.authRequired) {
        ui.feedback('client-note', 'fail', res.error || 'client_delete_failed');
        toast(T('删除离线记录失败：', 'Delete failed: ') + (res.error || 'client_delete_failed'));
      }
      return;
    }

    if (el.getAttribute('role') === 'tab') pendingTab = el.dataset.section;
    if (el.dataset.clientFilter) {
      const fval = el.dataset.clientFilter;
      if (products.v3?.state?.clientsView) products.v3.state.clientsView.filter = fval;
      el.closest('[role="group"]')?.querySelectorAll('[data-client-filter]').forEach(b => b.setAttribute('aria-pressed', String(b === el)));
      const qVal = $('#v3-client-q')?.value || '';
      const box = $('.client-task-list', main);
      if (box) box.innerHTML = clientRows({ filter: fval, query: qVal }) || '<p class="task-empty">' + T('没有匹配的终端记录。', 'No matching clients.') + '</p>';
      return;
    }
    if (el.hasAttribute('data-discard-note')) {
      if (clientNote) {
        const inp = $('#client-note'), rsv = $('#client-reserve'), dl = $('#client-limit-dl'), ul = $('#client-limit-ul'), pol = $('#client-route-pol');
        if (inp) inp.value = clientNote.base;
        if (rsv) rsv.checked = clientNote.reserved;
        if (dl) dl.value = String(clientNote.limitDl || 0);
        if (ul) ul.value = String(clientNote.limitUl || 0);
        if (pol) pol.value = clientNote.routePolicy || 'follow';
        refreshNote();
      }
      return;
    }
    if (el.hasAttribute('data-block-client')) {
      const cid = el.dataset.blockClient;
      const c = clients.find(x => x.id === cid);
      if (c && c.mac && c.mac !== '—') {
        const mode = accessLists.mode === 'allow' ? 'allow' : 'deny';
        const listed = (accessLists.rows[mode] || []).some(r => String(r.mac || '').toLowerCase() === String(c.mac).toLowerCase());
        const ok = await ui.confirm({
          title: mode === 'deny' ? T('加入设备黑名单？', 'Add device to blocklist?') : (listed ? T('移出白名单？', 'Remove from allowlist?') : T('加入白名单？', 'Add to allowlist?')),
          body: '<p>' + escape((c.note || c.name) + ' (' + c.mac + ')') + '</p>',
          ok: T('确认', 'Confirm'),
          danger: mode === 'deny' || listed
        });
        if (!ok) return;
        const done = ui.busyButton(el, T('处理中…', 'Updating…'));
        const res = await api.post('access_set', { mode, action_op: listed ? 'remove' : 'add', mac: c.mac, name: c.note || c.name });
        done();
        if (res.ok) {
          if (res.data) bridge.applyBootstrapBundle({ access: res.data });
          toast(listed ? T('已更新访问控制规则', 'Access rule updated') : T('已加入访问控制名单：', 'Added to access list: ') + (c.note || c.name));
          openClient(c.id);
          renderMain();
        } else if (!res.conflict && !res.authRequired) {
          const msg = res.error === 'self_lockout_blocked'
            ? T('防失联保护：禁止拉黑、暂停或从白名单排除当前活跃管理终端', 'Anti-lockout guard: cannot block, pause, or exclude your active admin device')
            : (res.error || 'access_set_failed');
          ui.feedback('client-note', 'fail', msg);
          toast(T('更新访问控制失败：', 'Access rule failed: ') + msg);
        }
      }
      return;
    }
    if (el.dataset.product === 'access-preset') {
      const nm = $('#access-name'), mc = $('#access-mac');
      if (nm) { nm.value = el.dataset.name || ''; nm.removeAttribute('aria-invalid'); }
      if (mc) { mc.value = el.dataset.mac || ''; mc.removeAttribute('aria-invalid'); }
      dialog.querySelectorAll('.field-error').forEach(x => { x.hidden = true; x.textContent = ''; });
      mc?.focus({ preventScroll: true });
      return;
    }
    if (el.dataset.product === 'access-remove') {
      const mode = accessLists.mode;
      const rows = accessLists.rows[mode];
      const row = rows.find(r => r.id === el.dataset.id);
      if (row) {
        const done = ui.busyButton(el, T('移除中…', 'Removing…'));
        const res = await api.post('access_set', { mode, action_op: 'remove', mac: row.mac });
        done();
        if (res.ok) {
          if (res.data) bridge.applyBootstrapBundle({ access: res.data });
          else rows.splice(rows.indexOf(row), 1);
          renderMain();
          toast(T('已移除访问控制规则', 'Removed access rule'));
        } else if (!res.conflict && !res.authRequired) {
          const msg = res.error === 'self_lockout_blocked'
            ? T('防失联保护：禁止拉黑、暂停或从白名单排除当前活跃管理终端', 'Anti-lockout guard: cannot block, pause, or exclude your active admin device')
            : (res.error || 'access_set_failed');
          ui.feedback('access:mode', 'fail', msg);
          toast(T('移除失败：', 'Remove failed: ') + msg);
        }
      }
      return;
    }
    if (el.dataset.product === 'access-mode') {
      const next = el.dataset.mode;
      if (next && next !== accessLists.mode) {
        const denyMacs = new Set((accessLists.rows.deny || []).map(r => String(r.mac || '').trim().toLowerCase()).filter(Boolean));
        let payload;
        if (next === 'allow') {
          const existingAllow = [];
          const seenAllow = new Set();
          for (const r of (accessLists.rows.allow || [])) {
            const m = String(r.mac || '').trim().toLowerCase();
            if (!m || denyMacs.has(m) || seenAllow.has(m)) continue;
            seenAllow.add(m);
            existingAllow.push({ mac: m, name: r.name || m, note: r.note || '' });
          }
          let excludedCount = 0;
          const onlineAllow = [];
          for (const c of clients) {
            if (!c.online || c.paused) continue;
            const m = String(c.mac || '').trim().toLowerCase();
            if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m)) continue;
            if (denyMacs.has(m)) { excludedCount++; continue; }
            if (seenAllow.has(m)) continue;
            seenAllow.add(m);
            onlineAllow.push({ mac: m, name: String(c.note || c.name || m).slice(0, 32), note: '' });
          }
          const finalAllow = existingAllow.concat(onlineAllow);
          const previewHtml = finalAllow.length
            ? '<ul class="v3-confirm-list">' + finalAllow.map(r => '<li><strong>' + escape(r.name || r.mac) + '</strong> · <span class="v3-mono">' + escape(r.mac) + '</span></li>').join('') + '</ul>'
            : '<p class="hint">' + T('当前没有未拉黑的在线终端，将创建空白名单（添加至少 1 台设备前暂不拦截）。', 'No non-blocked online clients found; an empty allowlist will be created (no MAC blocking active until a device is added).') + '</p>';
          const exclNote = excludedCount > 0
            ? '<p class="hint">' + T('已排除黑名单中的 ' + excludedCount + ' 台设备，绝不自动合入白名单。', excludedCount + ' blocklisted device(s) excluded and never merged into the allowlist.') + '</p>'
            : '';
          const ok = await ui.confirm({
            title: T('切换为白名单模式？', 'Switch to allowlist mode?'),
            body: '<p>' + (existingAllow.length > 0
              ? T('仅允许以下已保存白名单及当前非黑名单在线终端访问网络（黑名单严格隔离）：', 'Only these saved allowlisted and currently online non-blocked devices can access the network (blocklist kept separate):')
              : T('仅允许以下当前非黑名单在线终端访问网络（防失联初始化，黑名单设备已严格排除）：', 'Only these currently online non-blocked devices will be seeded into the allowlist (blocklisted devices excluded):')) + '</p>' + previewHtml + exclNote,
            changes: [{ label: T('控制模式', 'Mode'), before: T('黑名单', 'Blocklist'), after: T('白名单', 'Allowlist') }],
            ok: T('切换', 'Switch'),
            danger: true
          });
          if (!ok) return;
          payload = { mode: 'allow', entries: finalAllow };
        } else {
          const denyEntries = (accessLists.rows.deny || []).map(r => ({ mac: r.mac, name: r.name, note: r.note || '' }));
          payload = { mode: next, entries: denyEntries };
        }
        const done = ui.busyButton(el, T('切换中…', 'Switching…'));
        const res = await api.post('access_set', payload);
        done();
        if (res.ok) {
          if (res.data) bridge.applyBootstrapBundle({ access: res.data });
          else {
            accessLists.mode = next;
            if (next === 'allow') accessLists.rows.allow = payload.entries.map((e, i) => ({ id: 'acc-' + i + '-' + e.mac, name: e.name || e.mac, mac: e.mac, note: e.note || '' }));
          }
          renderMain();
          ui.feedback('access:mode', 'ok', T('名单模式已切换', 'Access mode updated'));
        } else if (!res.conflict && !res.authRequired) {
          const msg = res.error === 'self_lockout_blocked'
            ? T('防失联保护：禁止拉黑、暂停或从白名单排除当前活跃管理终端', 'Anti-lockout guard: cannot block, pause, or exclude your active admin device')
            : (res.error || 'access_set_failed');
          ui.feedback('access:mode', 'fail', msg);
          toast(msg);
        }
      }
      return;
    }
    if (el.dataset.product === 'access-new' || (el.dataset.product === 'new' && state.scene === 'access')) {
      const curRows = accessLists.rows[accessLists.mode] || [];
      const curMacs = new Set(curRows.map(r => String(r.mac || '').toLowerCase()));
      const quick = clients.filter(c => c.mac && /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(c.mac) && !curMacs.has(c.mac.toLowerCase())).slice(0, 6);
      const quickHtml = quick.length
        ? '<div class="access-quick"><p class="field-note">' + T('或从已接入的终端中选择，自动填好名称与 MAC。', 'Or pick a connected client to fill in the name and MAC.') + '</p><div class="access-quick-list">' +
            quick.map(c => '<button type="button" class="button" data-product="access-preset" data-name="' + escape(c.note || c.name) + '" data-mac="' + escape(c.mac) + '">' + escape((c.note || c.name) + ' · ' + c.mac) + '</button>').join('') +
          '</div></div>'
        : '';
      showDialog('access-add', accessLists.mode === 'allow' ? T('添加到白名单', 'Add to allowlist') : T('添加到黑名单', 'Add to blocklist'),
        '<form class="task-form sheet-form" data-access-add novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="access-name">' + T('主机名', 'Host name') + '</label><input id="access-name" name="name" type="text" maxlength="32" placeholder="My Phone"><p class="field-note">' + T('1–32 个字符；仅用于识别。', '1–32 chars; label only.') + '</p><p class="field-error" hidden></p></div>' +
          '<div class="task-field"><label for="access-mac">' + T('MAC 地址', 'MAC address') + '</label><input id="access-mac" class="v3-mono" name="mac" type="text" placeholder="02:00:5e:10:00:04"><p class="field-note">' + T('格式 aa:bb:cc:dd:ee:ff。', 'Format aa:bb:cc:dd:ee:ff.') + '</p><p class="field-error" hidden></p></div>' +
          '</div>' + quickHtml + '<p class="feedback" data-feedback="sheet" aria-live="polite"></p>' +
          '<div class="sheet-actions"><div class="footer-actions"><button type="button" class="text-button" data-close>' + T('取消', 'Cancel') + '</button><button type="submit" class="button primary">' + T('加入名单', 'Add') + '</button></div></div></form>', '', 'sheet');
      $('#access-name', dialog)?.focus({ preventScroll: true });
      return;
    }
    if (el.dataset.product === 'help') {
      const curF = products.find(state.scene);
      if (curF) {
        showDialog('task-help', products.pair(curF.title), '<p>' + escape(products.pair(curF.purpose)) + '</p>');
      }
      return;
    }
    if (await bridge.handleClick(el)) return;

    if (el.dataset.route) {
      e.preventDefault();
      const next = () => navigate(el.dataset.route);
      dialog.open ? closeDialog(next) : next();
      return;
    }
    if (el.dataset.open) { open(el.dataset.open); return; }
    if (el.dataset.client) { openClient(el.dataset.client); return; }
    if (el.hasAttribute('data-close')) { closeDialog(); return; }
    if (el.hasAttribute('data-discard') && el.closest('#wifi-form')) {
      state.wifi.pwRevealed = false;
      state.wifi.revealedPsk = '';
      state.form = { ...state.wifi.current, password: '' };
      const curRev = Number(api?.getRev?.() || 0);
      if (curRev >= 1) state.wifi.baseRev = curRev;
      ui.clear('wifi:form');
      renderMain();
      return;
    }
    if (el.dataset.help === 'radio') {
      showDialog('radio-help', T('信号怎么看', 'Understanding radio metrics'),
        '<p>' + T('RSRP 是信号强度（dBm），RSRQ 是信号质量（dB）。', 'RSRP is signal power (dBm); RSRQ is signal quality (dB).') + '</p>' +
        '<p>' + T('强度高不等于质量好：噪声、干扰和小区负载都会拉低质量。', 'Strong power does not guarantee good quality.') + '</p>' +
        '<p>' + T('SNR 与 SINR 按数据源定义标注；PINN 字段为 snr_db，未核实前不改名。', 'SNR and SINR follow each source definition; PINN exposes snr_db as reported.') + '</p>' +
        '<p class="note">' + T('分级只是产品提示，不是 3GPP 评分，也不预测网速。', 'Quality tiers are guidance only, not 3GPP ratings or speed predictions.') + '</p>' +
        '<p>' + T('信号格数取设备上报，不重算；载波合计、实际速率与套餐容量是三件事。', 'Signal bars come directly from the modem.') + '</p>');
      return;
    }
    if (el.dataset.help === 'channel') {
      showDialog('help', T('怎样选择信道？', 'How to choose a channel?'),
        '<p>' + T('信道是 Wi-Fi 使用的一段无线频率。相邻网络使用同一信道时，可能互相干扰。', 'A channel is a slice of Wi-Fi spectrum; overlapping networks on the same channel can interfere.') + '</p>' +
        '<p>' + T('通常建议使用自动选择。固定信道更适合已经确认环境、且能够恢复连接的情况。', 'Automatic selection works best for most environments; fixed channels suit tuned setups.') + '</p>' +
        '<p class="note">' + T('更改信道会让无线网络短暂重启。', 'Changing channel briefly restarts Wi-Fi.') + '</p>');
    }
  });

  document.addEventListener('submit', async e => {
    if (e.target.method === 'dialog' || e.target.closest('#confirm-dialog')) return;
    if (e.target.id === 'pinn-root-login-form') return;
    if (e.target.id === 'wifi-form') { e.preventDefault(); await wifiSubmit(); return; }
    if (e.target.hasAttribute?.('data-client-note')) {
      e.preventDefault();
      const form = e.target;
      const c = clients.find(x => x.id === form.dataset.clientNote);
      if (!c) return;
      const note = $('#client-note').value.trim();
      const reserved = $('#client-reserve').checked;
      const limitDl = Math.max(0, Number($('#client-limit-dl')?.value) || 0);
      const limitUl = Math.max(0, Number($('#client-limit-ul')?.value) || 0);
      const routePolicy = $('#client-route-pol')?.value || 'follow';
      const staticIp = reserved ? (c.staticIp || (c.ip && c.ip !== '—' ? c.ip : '')) : '';
      const payload = {
        mac: c.mac,
        alias: note,
        static_ip: staticIp,
        down_kbps: limitDl * 1000,
        up_kbps: limitUl * 1000,
        route_policy: routePolicy === 'follow' ? 'auto' : routePolicy
      };
      const done = ui.busyButton(form.querySelector('[type="submit"]'), T('保存中…', 'Saving…'));
      const cBaseRev = Number(form.dataset?.baseRev || 0);
      const res = await api.post('client_set', payload, cBaseRev >= 1 ? { expectedRev: cBaseRev } : {});
      done();
      if (res.ok) {
        clearFormDirty(form);
        c.note = note; c.reserved = reserved; c.staticIp = staticIp; c.limitDl = limitDl; c.limitUl = limitUl; c.routePolicy = routePolicy;
        clientNote = { id: c.id, base: c.note, reserved: c.reserved, limitDl: c.limitDl, limitUl: c.limitUl, routePolicy: c.routePolicy };
        const tEl = $('#dialog-title', dialog); if (tEl) tEl.textContent = c.note || c.name;
        refreshNote();
        renderMain();
        ui.feedback('client-note', 'ok', T('终端设置已保存', 'Client settings saved'));
      } else {
        ui.feedback('client-note', 'fail', res.error || 'client_set_failed');
      }
      return;
    }
    if (e.target.dataset?.v3Form) {
      e.preventDefault();
      if (await bridge.handleSubmit(e.target)) return;
    }
    if (e.target.hasAttribute?.('data-access-add')) {
      e.preventDefault();
      const form = e.target;
      const nameEl = $('#access-name', form), macEl = $('#access-mac', form);
      const name = (nameEl?.value || '').trim();
      const mac = (macEl?.value || '').trim().toLowerCase().replace(/-/g, ':');
      form.querySelectorAll('.field-error').forEach(x => { x.hidden = true; x.textContent = ''; });
      form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
      const errs = [];
      if (!name || name.length > 32) errs.push([nameEl, T('主机名需为 1–32 个字符', 'Host name must be 1–32 characters')]);
      if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac)) errs.push([macEl, T('MAC 地址格式应为 aa:bb:cc:dd:ee:ff', 'Use aa:bb:cc:dd:ee:ff format')]);
      if (errs.length) {
        errs.forEach(([inp, msg], i) => {
          const out = inp?.closest('.task-field')?.querySelector('.field-error');
          if (out) { out.hidden = false; out.textContent = msg; }
          if (i === 0) { inp?.setAttribute('aria-invalid', 'true'); inp?.focus(); }
        });
        ui.feedback('sheet', 'fail', T('未生效：', 'Not applied: ') + errs[0][1]);
        return;
      }
      const done = ui.busyButton(form.querySelector('[type="submit"]'), T('保存中…', 'Saving…'));
      const aBaseRev = Number(form.dataset?.baseRev || 0);
      const res = await api.post('access_set', { mode: accessLists.mode, action_op: 'add', name, mac }, aBaseRev >= 1 ? { expectedRev: aBaseRev } : {});
      done();
      if (res.ok) {
        clearFormDirty(form);
        if (res.data) bridge.applyBootstrapBundle({ access: res.data });
        else accessLists.rows[accessLists.mode].push({ id: accessLists.mode + '-' + Date.now(), name, mac });
        closeDialog(() => { renderMain(); toast(T('已加入名单', 'Added to access list')); }, true);
      } else {
        const msg = res.error === 'self_lockout_blocked'
          ? T('防失联保护：禁止拉黑、暂停或从白名单排除当前活跃管理终端', 'Anti-lockout guard: cannot block, pause, or exclude your active admin device')
          : (res.error || 'access_set_failed');
        ui.feedback('sheet', 'fail', msg);
        toast(msg);
      }
      return;
    }
    e.preventDefault();
  });

  document.addEventListener('compositionstart', () => { isImeComposing = true; });
  document.addEventListener('compositionend', () => { isImeComposing = false; });

  const NON_DIRTY_V3_FORMS = new Set(['store-search', 'diag-net', 'ota-verify', 'apk-local-preflight']);

  document.addEventListener('change', async e => {
    if (e.target.type === 'file') { await bridge.handleInput(e.target); return; }
    if (e.target.id === 'wifi-idle-min') {
      const val = Number(e.target.value || 0);
      e.target.disabled = true;
      e.target.setAttribute('aria-busy', 'true');
      let res;
      try {
        res = await api.post('wifi_set_idle', { idle_off_min: val });
      } finally {
        e.target.disabled = false;
        e.target.removeAttribute('aria-busy');
      }
      if (res && res.ok) {
        state.wifi.current.idleMin = String(val);
        state.form.idleMin = String(val);
        state.wifi.idleSleep = val > 0;
        ui.feedback('wifi:idle_sleep', 'ok', T('空闲休眠策略已保存', 'Idle auto-sleep updated'));
      } else {
        e.target.value = String(state.wifi.current.idleMin || 0);
        ui.feedback('wifi:idle_sleep', 'fail', res.error || 'failed');
      }
      return;
    }
    const shouldHandleChange = e.target.hasAttribute?.('data-v3-sim-time') ||
      e.target.matches?.('[data-v3-select], [data-v3-input]') ||
      Boolean(e.target.closest?.('form[data-v3-form]') && e.target.matches?.('select, input[type="checkbox"], input[type="radio"]'));
    const handled = shouldHandleChange ? await bridge.handleInput(e.target) : false;
    const dirtyForm = e.target.closest?.('main form[data-v3-form], main form[data-client-note], #overlay form[data-v3-form], #overlay form[data-client-note], #overlay form[data-access-add]');
    if (dirtyForm && e.target.id !== 'v3-client-q' && !NON_DIRTY_V3_FORMS.has(dirtyForm.dataset.v3Form)) {
      if (!handled || dirtyForm.hasAttribute('data-client-note')) {
        dirtyForm.dataset.v3Dirty = '1';
        e.target.closest?.('.task-field')?.classList.add('is-dirty');
      }
    }
  });

  document.addEventListener('input', async e => {
    if (e.target.id === 'search-query') { search(e.target.value); return; }
    if (e.target.id === 'v3-client-q') {
      products.v3.state.clientsView.query = e.target.value || '';
      const box = $('.client-task-list', main);
      const actBtn = $('.panel-header [data-client-filter][aria-pressed="true"]', main);
      const fval = actBtn?.dataset?.clientFilter || products.v3.state.clientsView.filter || 'all';
      if (box) box.innerHTML = clientRows({ filter: fval, query: e.target.value }) || '<p class="task-empty">' + T('没有匹配的终端记录。', 'No matching clients.') + '</p>';
      return;
    }
    const isChangeOnly = e.target.hasAttribute?.('data-v3-sim-time') ||
      e.target.matches?.('[data-v3-select]') ||
      Boolean(e.target.closest?.('form[data-v3-form]') && e.target.matches?.('select, input[type="checkbox"], input[type="radio"], input[type="file"]'));
    const handled = !isChangeOnly ? await bridge.handleInput(e.target) : false;
    const dirtyForm = e.target.closest?.('main form[data-v3-form], main form[data-client-note], #overlay form[data-v3-form], #overlay form[data-client-note], #overlay form[data-access-add]');
    if (dirtyForm && e.target.id !== 'v3-client-q' && !e.target.hasAttribute?.('data-v3-task-search') && !NON_DIRTY_V3_FORMS.has(dirtyForm.dataset.v3Form)) {
      if (!handled || dirtyForm.hasAttribute('data-client-note') || !dirtyForm.dataset.v3Form) {
        if (!isChangeOnly) {
          dirtyForm.dataset.v3Dirty = '1';
          e.target.closest?.('.task-field')?.classList.add('is-dirty');
        }
      }
    }
    if (handled) return;
    if (e.target.closest('#wifi-form')) {
      const advEl = $('#wifi-advanced');
      if (advEl) state.wifi.advOpen = !!advEl.open;
      readWifiForm();
      if (e.target.id === 'wifi-combo') {
        const cb = comboBands(state.form.combo);
        state.band = cb.r1 === '6g' ? '6' : (cb.r1 === '5g' ? '5' : '24');
        if (cb.r1 === '6g') state.form.security = 'wpa3';
        else if (cb.mlo && !['wpa2wpa3', 'wpa3'].includes(state.form.security)) state.form.security = 'wpa2wpa3';
        if (cb.split && (!state.form.ssid2g || state.form.ssid2g === state.form.ssid)) {
          state.form.ssid2g = (state.form.ssid || 'ZTE_U60Pro') + '_2.4G';
        }
        if (cb.bands.includes('6') && state.form.country === 'CN') state.form.country = 'US';
        renderMain();
        refreshWifi();
        $('#wifi-combo')?.focus({ preventScroll: true });
        return;
      }
      if (e.target.id === 'wifi-security') {
        renderMain();
        refreshWifi();
        $('#wifi-security')?.focus({ preventScroll: true });
        return;
      }
      if (e.target.type === 'checkbox' && e.target.nextElementSibling) e.target.nextElementSibling.textContent = ui.stateText(e.target.checked);
      refreshWifi();
    }
    if (['client-note', 'client-reserve', 'client-limit-dl', 'client-limit-ul', 'client-route-pol'].includes(e.target.id)) refreshNote();
  });

  main.addEventListener('toggle', e => {
    if (e.target && e.target.id === 'wifi-advanced') {
      state.wifi.advOpen = !!e.target.open;
    }
  }, true);

  document.addEventListener('keydown', e => {
    if (e.target.closest?.('.section-tabs') && ui.tabKeys(e, tab => { pendingTab = tab.dataset.section; navigate(tab.dataset.route); })) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open('search'); }
  });

  window.addEventListener('popstate', () => {
    const next = resolveScene(location.hash || 'overview');
    if (next !== state.scene) {
      state.scene = next;
      api.clearAllSecrets();
      renderMain();
      bridge.hydrateSection(next);
    }
  });

  dialog.addEventListener('cancel', e => { e.preventDefault(); closeDialog(); });
  dialog.addEventListener('click', e => {
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeDialog();
    }
  });
  window.addEventListener('resize', () => {
    if (dialog.open) positionDialog();
    if (confirmDialog.open) positionDialog(confirmDialog);
    if (authDialog.open) positionDialog(authDialog);
    updateTopology();
    scheduleLenses();
  });

  function lensMap(w, h, radius) {
    const scale = Math.min(1, 320 / w, 160 / h), cw = Math.max(8, Math.round(w * scale)), ch = Math.max(8, Math.round(h * scale));
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d'); const image = ctx.createImageData(cw, ch), rad = Math.min(radius * scale, cw / 2, ch / 2), edge = Math.max(3, 10 * scale);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const px = x + 0.5, py = y + 0.5, qx = Math.abs(px - cw / 2) - (cw / 2 - rad), qy = Math.abs(py - ch / 2) - (ch / 2 - rad);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), outside = Math.hypot(ox, oy);
      const dist = outside + Math.min(Math.max(qx, qy), 0) - rad;
      let nx = 0, ny = 0;
      if (outside > 0) { nx = ox / outside * Math.sign(px - cw / 2); ny = oy / outside * Math.sign(py - ch / 2); }
      else if (qx > qy) nx = Math.sign(px - cw / 2); else ny = Math.sign(py - ch / 2);
      const tVal = Math.max(0, Math.min(1, -dist / edge));
      const bend = dist <= 0 && -dist < edge ? Math.sin(tVal * Math.PI) * 100 : 0;
      const i = (y * cw + x) * 4; image.data[i] = 128 + nx * bend; image.data[i + 1] = 128 + ny * bend; image.data[i + 2] = 128; image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function fitBackground() {
    const shell = $('.app-shell', preview);
    if (!shell) return;
    const h = Math.max(shell.offsetTop + shell.offsetHeight, preview.clientHeight);
    $$('.scene-background,.scene-grain', preview).forEach(el => { el.style.height = h + 'px'; });
  }

  function scheduleLenses() {
    clearTimeout(lensTimer);
    lensTimer = setTimeout(() => {
      const defs = $('#optical-defs defs');
      if (!defs) return;
      defs.replaceChildren();
      if (!preview.classList.contains('liquid-ready')) return;
      $$('.optic', preview).forEach((el, i) => {
        const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
        const id = 'pinn-edge-' + i, ns = 'http://www.w3.org/2000/svg', filter = document.createElementNS(ns, 'filter');
        filter.id = id; filter.setAttribute('x', '0%'); filter.setAttribute('y', '0%'); filter.setAttribute('width', '100%'); filter.setAttribute('height', '100%'); filter.setAttribute('color-interpolation-filters', 'sRGB');
        const map = document.createElementNS(ns, 'feImage'); map.setAttribute('href', lensMap(r.width, r.height, parseFloat(getComputedStyle(el).borderRadius) || 16)); map.setAttribute('x', '0'); map.setAttribute('y', '0'); map.setAttribute('width', '100%'); map.setAttribute('height', '100%'); map.setAttribute('preserveAspectRatio', 'none'); map.setAttribute('result', 'edgeMap');
        const disp = document.createElementNS(ns, 'feDisplacementMap'); disp.setAttribute('in', 'SourceGraphic'); disp.setAttribute('in2', 'edgeMap'); disp.setAttribute('scale', '16'); disp.setAttribute('xChannelSelector', 'R'); disp.setAttribute('yChannelSelector', 'G');
        filter.append(map, disp); defs.append(filter); el.style.setProperty('--lens-filter', 'url("#' + id + '")');
      });
    }, 80);
  }

  mediaTransparency.addEventListener('change', updateMaterial);
  new ResizeObserver(() => { updateTopology(); fitBackground(); scheduleLenses(); }).observe(preview);

  // ---- Boot Sequence ----
  /** Hydrate initial bootstrap bundle, active section details, and polling after auth. */
  async function hydrateAuthenticatedSession({ showLoading = false } = {}) {
    initialHydrating = true;
    if (showLoading) {
      bridge.resetSectionCache?.();
      state.loading = true;
      renderMain();
    }
    try {
      await api.bootstrap();
      await bridge.hydrateSection(state.scene);
    } finally {
      initialHydrating = false;
      preview.dataset.ready = String(!state.loading && (state.locale !== 'en' || dictionaryReady));
    }
    api.startPolling();
  }

  async function boot() {
    hydrateIcons();
    updateMaterial();
    renderMain();
    const auth = await api.checkAuthStatus();
    if (auth.authenticated) {
      await hydrateAuthenticatedSession();
    } else if (auth.networkError) {
      state.loading = false;
      state.status = 'offline';
      updateConnBar();
      renderMain();
    } else {
      state.loading = false;
      renderMain();
      openAuthModal();
    }
  }

  boot();
})();
