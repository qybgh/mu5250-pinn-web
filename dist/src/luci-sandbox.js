/* SPDX-License-Identifier: Apache-2.0 */
/* PINN v3 Shellless LuCI Same-Origin Cookie SSO Sandbox */
(() => {
  'use strict';

  const DEFAULT_MENUS = [
    { id: 'overview', name: 'System Overview', titleZh: '系统概览', titleEn: 'System Overview', path: '/cgi-bin/luci/admin/status/overview' },
    { id: 'network', name: 'Interfaces', titleZh: '网络接口', titleEn: 'Network Interfaces', path: '/cgi-bin/luci/admin/network/network' },
    { id: 'firewall', name: 'Firewall', titleZh: '防火墙', titleEn: 'Firewall', path: '/cgi-bin/luci/admin/network/firewall' },
    { id: 'apk', name: 'Software / APK', titleZh: '软件包 (APK)', titleEn: 'Software / APK', path: '/cgi-bin/luci/admin/system/package-manager' }
  ];

  const CURATED_LUCI_LABELS = {
    'admin/status/overview': { zh: '系统概览', en: 'System Overview' },
    'admin/status/logs': { zh: '系统日志', en: 'System Log' },
    'admin/status/processes': { zh: '进程管理', en: 'Processes' },
    'admin/network/network': { zh: '网络接口', en: 'Network Interfaces' },
    'admin/network/firewall': { zh: '防火墙', en: 'Firewall' },
    'admin/network/dhcp': { zh: 'DHCP 与 DNS', en: 'DHCP & DNS' },
    'admin/network/routes': { zh: '静态路由', en: 'Static Routes' },
    'admin/network/diagnostics': { zh: '网络诊断', en: 'Diagnostics' },
    'admin/system/package-manager': { zh: '软件包 (APK)', en: 'Software / APK' },
    'admin/system/system': { zh: '系统设置', en: 'System Settings' },
    'admin/system/startup': { zh: '启动项', en: 'Startup' },
    'admin/system/crontab': { zh: '计划任务', en: 'Scheduled Tasks' }
  };

  function extractLuciRoute(path) {
    return String(path || '').replace(/^\/cgi-bin\/luci\/+/, '').replace(/\/+$/, '');
  }

  function isAllowedLuciItem(item, sanitizePathFn) {
    const p = sanitizePathFn(item && (item.url || item.path));
    if (!p.startsWith('/cgi-bin/luci/')) return false;
    const route = extractLuciRoute(p);
    const parts = route.split('/').filter(Boolean);
    if (parts.length < 3) return false;
    if (/^(admin\/)?(uci|ubus|translations)(\/|$)/i.test(route)) return false;
    if (/(^|\/)(uci|ubus|translations|logout|login|rpc|menu|acl|changes|revert|saveapply|error|js)(\/|$)/i.test(route)) return false;
    if (CURATED_LUCI_LABELS[route]) return true;
    const isServiceApp = parts[0] === 'admin' && parts[1] === 'services' && parts.length >= 3;
    if (!isServiceApp) return false;
    const rawTitle = String((item && (item.titleZh || item.titleEn || item.title || item.name)) || '').trim();
    if (!rawTitle || rawTitle.includes('/') || /^(admin|uci|ubus|translations)[./:_-]/i.test(rawTitle)) return false;
    return true;
  }

  function create(deps) {
    const { api, esc, t, getAppearance } = deps;

    let ssoReady = false;
    let ssoPending = false;
    let pendingPromise = null;
    let ssoError = '';
    let menus = DEFAULT_MENUS.slice();
    let selectedPath = DEFAULT_MENUS[0].path;
    let frameHeight = 560;
    let reloadCounter = 0;

    function sanitizePath(raw) {
      let s = String(raw || '').trim();
      if (/^(admin|status|network|system|services)\//.test(s)) s = '/cgi-bin/luci/' + s;
      if (!s.startsWith('/')) return DEFAULT_MENUS[0].path;
      // Strip any accidental query secrets if present in route hints
      const [basePath, qs] = s.split('?');
      const cleanBase = basePath.replace(/\/+$/, '') || '/';
      if (!qs) return cleanBase;
      const p = new URLSearchParams(qs);
      for (const k of ['token', 'secret', 'sysauth', 'sysauth_http', 'sysauth_https', 'sid', 'csrf', 'auth']) {
        p.delete(k);
      }
      const cleanQs = p.toString();
      return cleanQs ? cleanBase + '?' + cleanQs : cleanBase;
    }

    function normalizeMenus(rawMenus, installedLuciApps = []) {
      const list = [];
      const seenPaths = new Set();
      const seenTitles = new Set();
      const pushItem = (item, forceDefault = false) => {
        if (!item || (!item.path && !item.url)) return;
        const p = sanitizePath(item.url || item.path);
        if (!forceDefault && !isAllowedLuciItem(item, sanitizePath)) return;
        const route = extractLuciRoute(p);
        const mapped = CURATED_LUCI_LABELS[route];
        const titleZh = (mapped && mapped.zh) || item.titleZh || item.title || item.name || route;
        const titleEn = (mapped && mapped.en) || item.titleEn || item.title || item.name || route;
        const name = item.name || titleEn || titleZh || route;
        const titleKey = String(titleEn || titleZh).trim().toLowerCase();
        if (seenPaths.has(p) || (titleKey && seenTitles.has(titleKey))) return;
        seenPaths.add(p);
        if (titleKey) seenTitles.add(titleKey);
        list.push({
          id: item.id || route || p,
          name,
          titleZh,
          titleEn,
          path: p
        });
      };
      if (Array.isArray(rawMenus) && rawMenus.length) {
        rawMenus.forEach(it => pushItem(it, false));
      }
      installedLuciApps.forEach(app => {
        const rawRoute = app && (app.luciRoute || app.url || app.path || app.route);
        if (rawRoute) {
          pushItem({
            id: app.id || app.name || rawRoute,
            name: app.name || app.title || rawRoute,
            titleZh: app.titleZh || app.title || app.name,
            titleEn: app.titleEn || app.title || app.name,
            path: String(rawRoute).replace(/^\/ubus-sso\/luci\//, '/cgi-bin/luci/')
          }, false);
        }
      });
      DEFAULT_MENUS.forEach(it => pushItem(it, true));
      return list;
    }

    async function ensureSession(installedLuciApps = []) {
      if (pendingPromise) return pendingPromise;
      ssoPending = true;
      ssoError = '';
      pendingPromise = (async () => {
        try {
          const [ssoRes, menuRes] = await Promise.all([
            api.post('luci_sso', {}, { attachRev: false, noReconcile: true }),
            api.get('luci_menus')
          ]);
          if (ssoRes.ok) {
            ssoReady = true;
            if (ssoRes.data?.sandbox_path && menus.length === DEFAULT_MENUS.length) {
              selectedPath = sanitizePath(ssoRes.data.sandbox_path);
            }
          } else {
            ssoReady = false;
            ssoError = ssoRes.error || 'luci_sso_failed';
          }
          const rawMenus = menuRes.ok ? (menuRes.data?.menus || menuRes.data?.items || []) : [];
          menus = normalizeMenus(rawMenus, installedLuciApps);
          if (!menus.some(m => m.path === selectedPath)) {
            selectedPath = menus[0]?.path || DEFAULT_MENUS[0].path;
          }
          return ssoReady;
        } finally {
          ssoPending = false;
          pendingPromise = null;
        }
      })();
      return pendingPromise;
    }

    function pushThemeToFrame() {
      const frame = document.querySelector('.v3-luci-sandbox-frame');
      if (!frame || !frame.contentWindow) return;
      const app = getAppearance?.() || {};
      try {
        frame.contentWindow.postMessage({
          type: 'pinn-theme-sync',
          source: 'pinn-web',
          theme: app.theme || 'light',
          accent: app.accent || 'graphite',
          locale: app.locale || 'zh-CN'
        }, location.origin);
      } catch {}
    }

    window.addEventListener('message', ev => {
      if (ev.origin !== location.origin) return;
      const d = ev.data;
      if (!d || typeof d !== 'object') return;
      if (d.type === 'pinn-luci-frame') {
        if (Number.isFinite(Number(d.height)) && Number(d.height) >= 320 && Number(d.height) <= 4000) {
          frameHeight = Math.round(Number(d.height));
          const frame = document.querySelector('.v3-luci-sandbox-frame');
          if (frame) frame.style.height = frameHeight + 'px';
        }
        if (d.ready) {
          pushThemeToFrame();
        }
      }
    });

    function selectRoute(path) {
      selectedPath = sanitizePath(path);
      reloadCounter++;
    }

    function reload() {
      reloadCounter++;
      const frame = document.querySelector('.v3-luci-sandbox-frame');
      if (frame) {
        frame.src = selectedPath;
      }
    }

    function renderCard(open, edit, installedLuciApps = []) {
      menus = normalizeMenus(menus, installedLuciApps);
      if (!menus.some(m => m.path === selectedPath)) {
        selectedPath = menus[0]?.path || DEFAULT_MENUS[0].path;
      }
      const tabsHtml = menus.map(m =>
        '<button type="button" class="button' + (m.path === selectedPath ? ' primary is-active' : '') + '" data-luci-action="select" data-luci-path="' + esc(m.path) + '" aria-selected="' + (m.path === selectedPath) + '">' + esc(t(m.titleZh, m.titleEn)) + '</button>'
      ).join('');

      const frameHtml = open
        ? '<div class="v3-luci-sandbox" role="region" aria-label="' + esc(t('无壳 LuCI SSO 沙盒', 'Shellless LuCI SSO sandbox')) + '">' +
            '<div class="v3-luci-tabs" role="tablist">' + tabsHtml + '</div>' +
            '<div class="v3-luci-bar">' +
              '<span class="v3-mono">' + esc(selectedPath) + '</span>' +
              '<div class="v3-inline-actions">' +
                '<span class="v3-capsule ' + (ssoReady ? 'is-ok' : 'is-warn') + '">' + (ssoPending ? t('派发 SSO Cookie 中…', 'Issuing SSO cookie…') : ssoReady ? 'HttpOnly SameSite=Strict SSO' : esc(ssoError || t('未认证', 'Pending SSO'))) + '</span>' +
                '<button type="button" class="button" data-luci-action="reload">' + t('刷新视图', 'Reload') + '</button>' +
                '<a class="button" href="' + esc(selectedPath) + '" target="_blank" rel="noreferrer">' + t('新窗口打开原生 LuCI', 'Open native LuCI') + '</a>' +
              '</div>' +
            '</div>' +
            (ssoReady
              ? '<iframe class="v3-luci-sandbox-frame" data-reload="' + reloadCounter + '" src="' + esc(selectedPath) + '" referrerpolicy="no-referrer" style="height:' + frameHeight + 'px" title="' + esc(t('OpenWrt LuCI 无壳容器', 'OpenWrt LuCI sandbox')) + '"></iframe>'
              : '<div class="v3-luci-body"><p class="hint">' + (ssoPending ? t('正在调用 /cgi-bin/u60-api?action=luci_sso 建立同源会话 Cookie…', 'Establishing same-origin SSO cookie via luci_sso…') : t('点击下方按钮建立 LuCI 同源 Cookie 会话并加载界面（零 URL Token）。', 'Click below to establish LuCI same-origin cookie SSO (zero URL tokens).')) + '</p>' +
                (!ssoPending ? '<button type="button" class="button primary" data-luci-action="connect"' + (edit ? '' : ' disabled') + '>' + t('建立 SSO 并加载 LuCI', 'Connect LuCI SSO') + '</button>' : '') +
                '</div>') +
          '</div>'
        : '';

      return '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('已装标准 OpenWrt 插件与无壳精简 LuCI SSO 沙盒', 'Standard OpenWrt apps & Chrome-less LuCI SSO sandbox') + '</h2>' +
        '<p class="hint">' + t('通过 POST action=luci_sso 下发同源 HttpOnly SameSite=Strict Cookie，零 URL 令牌参数泄漏，自动同步 PINN 明暗主题。', 'Uses same-origin HttpOnly SameSite=Strict cookies via POST action=luci_sso with zero URL tokens and synced theme.') + '</p></div>' +
        '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="go-openwrt-store">' + t('去标准包库安装更多', 'Browse standard packages') + '</button>' +
          '<button type="button" class="button primary" data-luci-action="toggle-open" aria-expanded="' + open + '">' + (open ? t('收起沙盒容器', 'Hide LuCI container') : t('打开高级 LuCI 容器', 'Open advanced LuCI container')) + '</button>' +
        '</div></div>' +
        frameHtml +
        '</section>';
    }

    function bindLoadedFrames() {
      const frame = document.querySelector('.v3-luci-sandbox-frame');
      if (frame && !frame._pinnBound) {
        frame._pinnBound = true;
        frame.addEventListener('load', () => pushThemeToFrame());
      }
    }

    return {
      ensureSession,
      filterMenus: raw => normalizeMenus(raw, []),
      pushThemeToFrame,
      selectRoute,
      reload,
      renderCard,
      bindLoadedFrames,
      isReady: () => ssoReady,
      getSelectedPath: () => selectedPath
    };
  }

  window.PinnLuciSandbox = { create };
})();
