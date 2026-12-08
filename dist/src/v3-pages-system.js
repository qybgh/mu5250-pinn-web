/* SPDX-License-Identifier: Apache-2.0 */
/* Copyright (C) 2026 MU5250 OpenWrt Project */
/* Pages 9-12 ("System" studio, OTA, boot, backup, store, appearance, account) module for Pinn v3. */
(function (root) {
  'use strict';

  var SYSTEM_SCENES = [
    'screen', 'update', 'boot', 'backup',
    'store', 'installed', 'sources',
    'appearance', 'account'
  ];

  var OWNED_SWITCHES = {
    'v3:scr_pin': true,
    'v3:scr_p': true,
    'v3:scr_dt2w': true,
    'v3:ota_auto': true,
    'v3:pref_reduced': true,
    'v3:pref_sync_scr': true,
    'v3:ssh_pw': true
  };

  var ACCENT_OPTIONS = [
    { id: 'graphite', labelZh: '石墨灰', labelEn: 'Graphite' },
    { id: 'aurora',   labelZh: '极光青', labelEn: 'Aurora' },
    { id: 'amber',    labelZh: '琥珀金', labelEn: 'Amber' },
    { id: 'slate',    labelZh: '星云蓝', labelEn: 'Slate' }
  ];

  var MATERIAL_OPTIONS = [
    { mat: 'A', style: 'frosted', zh: 'A 厚磨砂', en: 'A Frosted' },
    { mat: 'B', style: 'solid',   zh: 'B 分层通透', en: 'B Layered' },
    { mat: 'C', style: 'liquid',  zh: 'C 局部液态', en: 'C Liquid' }
  ];

  var DEFAULT_SCREEN_DOMAINS = [
    {
      id: 'cellular',
      titleZh: '蜂窝与双卡',
      titleEn: 'Cellular & Dual SIM',
      enabled: true,
      tiles: [
        { id: 'sim-switch', zh: 'SIM1↔SIM2 切卡', en: 'SIM1/SIM2 switch', on: true },
        { id: 'band-preset', zh: '快速锁频预设', en: 'Band lock preset', on: true },
        { id: 'hst-toggle', zh: '高铁增强开关', en: 'HST boost toggle', on: true }
      ]
    },
    {
      id: 'wifi',
      titleZh: '无线网络',
      titleEn: 'Wi-Fi 7 & WISP',
      enabled: true,
      tiles: [
        { id: 'tri-band', zh: '2.4G / 5G / 6GHz 开关', en: '2.4/5/6GHz switches', on: true },
        { id: 'wisp-tile', zh: 'Smart WISP 状态', en: 'Smart WISP status', on: true },
        { id: 'wifi-qr', zh: '扫码连 Wi-Fi', en: 'Wi-Fi QR code', on: true }
      ]
    },
    {
      id: 'power',
      titleZh: '电池与供电',
      titleEn: 'Battery & Power',
      enabled: true,
      tiles: [
        { id: 'chg-mode', zh: '四模态切换胶囊', en: '4-mode selector', on: true },
        { id: 'otg-tile', zh: 'OTG 反向供电', en: 'OTG reverse power', on: true },
        { id: 'bat-24h', zh: '24h 电量温度折线', en: '24h SOC/temp line', on: true }
      ]
    },
    {
      id: 'comms',
      titleZh: '通话与消息',
      titleEn: 'Calls & SMS',
      enabled: true,
      tiles: [
        { id: 'sms-otp', zh: '未读短信与验证码', en: 'Unread SMS & OTP', on: true },
        { id: 'vm-badge', zh: '未听语音留言', en: 'Unread voicemail', on: true }
      ]
    },
    {
      id: 'system',
      titleZh: '系统与测速',
      titleEn: 'System & Speedtest',
      enabled: false,
      tiles: [
        { id: 'direct-speed', zh: 'rmnet_data0 真测速', en: 'Direct speedtest', on: true },
        { id: 'ota-revert', zh: '一键回退上一版本', en: 'Instant OTA rollback', on: true }
      ]
    }
  ];

  var RING_METRIC_OPTIONS = [
    { id: 'speed', zh: '实时网速', en: 'Live speed' },
    { id: 'signal', zh: '5G 信号', en: '5G signal' },
    { id: 'quota', zh: '月流量环', en: 'Monthly quota' },
    { id: 'battery', zh: '电池电量', en: 'Battery SOC' },
    { id: 'temp', zh: '机身温度', en: 'Temperature' },
    { id: 'cpu', zh: 'CPU 负载', en: 'CPU load' },
    { id: 'memory', zh: '内存占用', en: 'Memory' }
  ];

  var EXTRA_RING_METRIC_IDS = ['rsrp', 'sinr', 'soc', 'current', 'clients'];

  var CURATED_STORE_CATALOG = [
    {
      id: 'mu5250-mihomo',
      pkg: 'mu5250-mihomo',
      nameZh: 'Mihomo 透明代理扩展',
      nameEn: 'Mihomo Transparent Proxy',
      cat: 'proxy',
      tier: 1,
      ver: '1.0.0-r1',
      size: '6.4 MB',
      descZh: '支持 TUN/tproxy 透明代理、SFE 联动与国内直连 nftables 分流。',
      descEn: 'TUN/tproxy transparent proxy with SFE integration and CN nftables bypass.'
    },
    {
      id: 'mu5250-openclash-meta',
      pkg: 'mu5250-openclash-meta',
      nameZh: 'OpenClash Meta (无 Ruby 版)',
      nameEn: 'OpenClash Meta (Ruby-Free)',
      cat: 'proxy',
      tier: 1,
      ver: '1.0.0-r1',
      size: '7.1 MB',
      providesLuci: true,
      luciEntry: '/cgi-bin/luci/admin/services/openclash',
      descZh: '基于 Mihomo 内核的无 Ruby OpenClash 控制器，接入无壳 LuCI SSO 沙盒。',
      descEn: 'Ruby-free OpenClash controller powered by Mihomo inside shellless LuCI SSO.'
    },
    {
      id: 'mu5250-lpac-esim',
      pkg: 'mu5250-lpac-esim',
      nameZh: 'eSIM lpac 与多网分身助手',
      nameEn: 'eSIM lpac & Multi-IMSI Helper',
      cat: 'cellular',
      tier: 1,
      ver: '1.0.0-r1',
      size: '360 KB',
      descZh: 'QMI UIM APDU 本地 LPA 写卡管理，内置 PIN1 次数熔断保护。',
      descEn: 'QMI UIM APDU eSIM profile manager with strict PIN1 breaker guard.'
    },
    {
      id: 'mu5250-adblock',
      pkg: 'mu5250-adblock',
      nameZh: 'AdBlock DNS 零内存去广告',
      nameEn: 'AdBlock DNS (Zero-RAM)',
      cat: 'security',
      tier: 1,
      ver: '1.0.0-r1',
      size: '240 KB',
      descZh: '零内存 dnsmasq NXDOMAIN 广告过滤，内置防误杀白名单与定时暂停。',
      descEn: 'Zero-RAM dnsmasq NXDOMAIN ad blocker with anti-false-positive allowlist.'
    },
    {
      id: 'mu5250-antitheft',
      pkg: 'mu5250-antitheft',
      nameZh: '本地防丢与定位告警',
      nameEn: 'Local Anti-Theft & Lost QR',
      cat: 'security',
      tier: 1,
      ver: '1.0.0-r1',
      size: '160 KB',
      descZh: '本地失物二维码名片与自托管 HTTPS 基站/GNSS 告警推送。',
      descEn: 'Local lost-and-found QR note with self-hosted HTTPS serving-cell alert push.'
    },
    {
      id: 'mu5250-tailscale',
      pkg: 'mu5250-tailscale',
      nameZh: 'Tailscale 异地组网',
      nameEn: 'Tailscale Mesh VPN',
      cat: 'proxy',
      tier: 1,
      ver: '1.0.0-r1',
      size: '14.5 MB',
      descZh: '零端口映射构建 WireGuard 加密私网，支持子网路由通告。',
      descEn: 'Zero-port-forwarding WireGuard mesh with subnet routing.'
    },
    {
      id: 'mu5250-lucky',
      pkg: 'mu5250-lucky',
      nameZh: 'Lucky DDNS 与反代',
      nameEn: 'Lucky DDNS & Reverse Proxy',
      cat: 'tools',
      tier: 1,
      ver: '1.0.0-r1',
      size: '4.2 MB',
      providesLuci: true,
      luciEntry: '/cgi-bin/luci/admin/services/lucky',
      descZh: '支持 IPv6 DDNS、ACME 证书、反向代理与无壳 LuCI 控制台入口。',
      descEn: 'Lucky DDNS, ACME TLS certs, reverse proxy, and shellless LuCI console.'
    },
    {
      id: 'mu5250-ttyd',
      pkg: 'mu5250-ttyd',
      nameZh: 'Web 终端 (ttyd)',
      nameEn: 'Web Terminal (ttyd)',
      cat: 'tools',
      tier: 1,
      ver: '1.0.0-r1',
      size: '520 KB',
      providesLuci: true,
      luciEntry: '/cgi-bin/luci/admin/services/ttyd',
      descZh: '仅限本机/LAN 访问并绑定无壳 LuCI 沙盒的认证 Web 终端。',
      descEn: 'Authenticated LAN-only Web terminal inside the shellless LuCI sandbox.'
    },
    {
      id: 'mu5250-pocket-arcade',
      pkg: 'mu5250-pocket-arcade',
      nameZh: 'Pocket Arcade 小屏游戏',
      nameEn: 'Pocket Arcade',
      cat: 'arcade',
      tier: 1,
      ver: '1.0.0-r1',
      size: '280 KB',
      descZh: '独立 MIT canvas_applet 进程渲染 320x480 触控休闲小游戏。',
      descEn: 'Isolated MIT canvas_applet process for 320x480 touch mini-games.'
    },
    {
      id: 'mu5250-imei-repair',
      pkg: 'mu5250-imei-repair',
      nameZh: 'IMEI 查询与合规修复（可选）',
      nameEn: 'IMEI Lookup & Repair (Compliance)',
      cat: 'tools',
      tier: 1,
      ver: '1.0.0-r1',
      size: '190 KB',
      complianceBadge: true,
      descZh: '默认不安装。强制法律合规免责声明、出厂 NV 550 备份、15 位 Luhn 校验与一键恢复出厂。',
      descEn: 'Not installed by default. Enforces legal disclaimer, NV 550 backup, 15-digit Luhn check & factory restore.'
    }
  ];

  var STORE_CATEGORIES = [
    { id: 'all', zh: '全部', en: 'All' },
    { id: 'proxy', zh: '代理与组网', en: 'Proxy & Mesh' },
    { id: 'cellular', zh: '蜂窝增强', en: 'Cellular' },
    { id: 'security', zh: '安全与 DNS', en: 'Security' },
    { id: 'arcade', zh: '小屏娱乐', en: 'Arcade' },
    { id: 'tools', zh: '系统与合规', en: 'Tools' }
  ];

  var SCREEN_JUMP_PAGES = [
    { id: 'lock', zh: '锁屏封面', en: 'Lock cover' },
    { id: 'pin-pad', zh: 'PIN 解锁盘', en: 'PIN keypad' },
    { id: 'home', zh: '灵动首屏 1', en: 'Home 1' },
    { id: 'domain', zh: '领域页 N', en: 'Domains N' },
    { id: 'plugins', zh: '插件页 P', en: 'Plugins P' },
    { id: 'control', zh: '下拉中心', en: 'Quick shade' }
  ];

  var TIER2_MIRRORS = [
    { id: 'tuna', url: 'https://mirrors.tuna.tsinghua.edu.cn/openwrt', zh: '清华大学 TUNA 镜像', en: 'Tsinghua TUNA Mirror' },
    { id: 'ustc', url: 'https://mirrors.ustc.edu.cn/openwrt', zh: '中科大 USTC 镜像', en: 'USTC OpenWrt Mirror' },
    { id: 'aliyun', url: 'https://mirrors.aliyun.com/openwrt', zh: '阿里云 OpenWrt 镜像', en: 'Aliyun OpenWrt Mirror' },
    { id: 'tencent', url: 'https://mirrors.cloud.tencent.com/openwrt', zh: '腾讯云 OpenWrt 镜像', en: 'Tencent Cloud Mirror' },
    { id: 'official', url: 'https://downloads.openwrt.org', zh: 'OpenWrt 官方主源', en: 'OpenWrt Official CDN' }
  ];

  function create(ctx) {
    var api = ctx.api;
    var state = ctx.state || {};
    var v3 = ctx.v3 || {};
    var live = ctx.live || {};
    var ui = ctx.ui || {};
    var luciSandbox = ctx.luciSandbox;
    var esc = ctx.esc || function (s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };
    var icon = ctx.icon || function () { return ''; };
    var t = function (zh, en) {
      if (typeof ctx.t === 'function') return ctx.t(zh, en);
      return (state.locale === 'en' && en) ? en : zh;
    };
    var toast = ctx.toast || function () {};
    var clearFormDirty = ctx.clearFormDirty || function () {};
    var refresh = ctx.refresh || function () {};
    var navigate = ctx.navigate || function () {};
    var applyPreferences = ctx.applyPreferences || function () {};
    var pageWrap = ctx.pageWrap || function (_s, fn) { return fn(); };
    var maskedValue = ctx.maskedValue || function (field, raw, masked, lZh, lEn) {
      var val = api && api.getRevealedSecret ? api.getRevealedSecret(field) : undefined;
      var open = val !== undefined;
      var shown = open ? (val === '' ? t('未配置或不可用', 'Not configured') : String(val)) : String(masked || raw || '••••••');
      return '<span class="v3-masked"><code class="v3-mono" data-user>' + esc(shown) + '</code>' +
        '<button type="button" class="icon-button v3-mask-btn" data-prod-mask="' + esc(field) + '" aria-pressed="' + (open ? 'true' : 'false') + '" aria-label="' + esc(t(lZh || '显示完整值', lEn || 'Reveal')) + '">' +
        icon(open ? 'eyeOff' : 'eye') + '</button></span>';
    };
    var showDialog = ctx.showDialog || function () {};
    var isEditable = ctx.isEditable || function () {
      if (state.status && !['normal', 'empty'].includes(state.status)) return false;
      return !state.loading;
    };

    var local = {
      otaVerifyResult: null,
      otaMirrorResults: null,
      apkLocalPreflight: null,
      apkSearchResults: null,
      apkSearchDone: false,
      mirrorSpeedResults: null,
      kernelLockResult: null,
      backupRestoreFileName: '',
      backupRestorePayload: null,
      screenActivePage: 'home',
      screenPreviewMode: 'interactive',
      screenSnapUrl: '',
      screenSnapErr: '',
      screenSnapTs: '',
      screenSnapBusy: false,
      screenSnapSeq: 0
    };

    var sectionRevs = {};

    function getSectionForForm(formId) {
      var fn = String(formId || '');
      if (fn.indexOf('screen-') === 0) return 'screen';
      if (fn.indexOf('ota-') === 0) return 'update';
      if (fn.indexOf('backup-') === 0) return 'backup';
      if (fn.indexOf('store-') === 0 || fn.indexOf('apk-') === 0) return 'store';
      if (fn.indexOf('sources-') === 0 || fn === 'custom-feed') return 'sources';
      if (fn === 'root-password' || fn.indexOf('ssh-') === 0) return 'account';
      return '';
    }

    function ownsForm(formId) {
      return Boolean(getSectionForForm(formId));
    }

    function captureSectionRev(sec, sliceObj, fallbackRev) {
      if (!sec) return 0;
      var rev = Number((sliceObj && sliceObj.config_rev) || fallbackRev || 0);
      if (Number.isInteger(rev) && rev >= 1) {
        sectionRevs[sec] = rev;
        return rev;
      }
      return Number(sectionRevs[sec] || 0);
    }

    function applyState(bundle) {
      if (!bundle || typeof bundle !== 'object') return;
      var bRev = Number(bundle.config_rev || (api && api.getRev && api.getRev()) || 0);
      var scrRaw = bundle.screen || bundle.screen_get;
      var scr = (scrRaw && typeof scrRaw === 'object' && scrRaw.screen && typeof scrRaw.screen === 'object' && scrRaw.rings === undefined)
        ? Object.assign({}, scrRaw.screen, scrRaw.config_rev != null ? { config_rev: scrRaw.config_rev } : {})
        : scrRaw;
      if (scr && typeof scr === 'object') {
        captureSectionRev('screen', scr, bRev);
        if (scr.lost_note !== undefined) {
          if (!live.screen) live.screen = {};
          live.screen.lost_note = String(scr.lost_note || '');
          if (v3.screen) {
            v3.screen.lost_note = live.screen.lost_note;
            v3.screen.lostNote = live.screen.lost_note;
          }
        }
        var instArr = Array.isArray(scr.installedPlugins)
          ? scr.installedPlugins
          : (Array.isArray(scr.installed_plugins) ? scr.installed_plugins : null);
        if (instArr) {
          if (!live.screen) live.screen = {};
          live.screen.installedPlugins = instArr.slice();
          live.screen.installed_plugins = instArr.slice();
        }
      }
      var ota = bundle.ota || bundle.ota_status;
      if (ota && typeof ota === 'object') captureSectionRev('update', ota, bRev);
      var bt = bundle.boot || bundle.boot_status;
      if (bt && typeof bt === 'object') {
        captureSectionRev('boot', bt, bRev);
        captureSectionRev('backup', bt, bRev);
      }
      var apks = bundle.apk_sources || bundle.apk_sources_get;
      if (apks && typeof apks === 'object') captureSectionRev('sources', apks, bRev);
      var acc = bundle.account || bundle.account_get || bundle.ssh_keys || bundle.ssh_keys_get;
      if (acc && typeof acc === 'object') captureSectionRev('account', acc, bRev);
      var plg = bundle.plugins || bundle.plugins_status;
      if (plg && typeof plg === 'object') captureSectionRev('store', plg, bRev);
    }

    function markSectionSaved(sec, res, form) {
      if (!sec) return;
      var rData = (res && res.data) ? res.data : res;
      var nextRev = Number((rData && rData.config_rev) || (api && api.getRev && api.getRev()) || 0);
      if (Number.isInteger(nextRev) && nextRev >= 1) {
        sectionRevs[sec] = nextRev;
        if (sec === 'screen' && live && live.screen && typeof live.screen === 'object') {
          live.screen.config_rev = nextRev;
        }
        if (form && form.dataset) {
          form.dataset.baseRev = String(nextRev);
          form.dataset.revSource = 'snapshot';
          delete form.dataset.hydratePending;
        }
        if (typeof document !== 'undefined') {
          var siblings = document.querySelectorAll('form[data-v3-form]');
          for (var si = 0; si < siblings.length; si++) {
            var sf = siblings[si];
            if (sf.dataset.v3Dirty === '1') continue;
            if (getSectionForForm(sf.getAttribute('data-v3-form')) === sec) {
              sf.dataset.baseRev = String(nextRev);
              sf.dataset.revSource = 'snapshot';
              delete sf.dataset.hydratePending;
            }
          }
        }
      }
    }

    function getLiveArch() {
      var st = live.status || {};
      var src = live.sources || live.apkSources || {};
      var apk = live.apk || {};
      var plg = live.plugins || {};
      return String(src.arch || apk.arch || plg.arch || st.arch || st.apk_arch || live.arch || 'aarch64');
    }

    function getLiveKernelUname() {
      var kl = local.kernelLockResult || {};
      var src = live.sources || live.apkSources || {};
      var srcLock = (src && src.kernel_lock) || {};
      var st = live.status || {};
      return String(kl.kernel_uname || srcLock.kernel_uname || src.kernel_uname || st.kernel_uname || st.kernel || live.kernelUname || '5.15.x');
    }

    function swOn(key, fallback) {
      if (v3.switches && Object.prototype.hasOwnProperty.call(v3.switches, key)) {
        return !!v3.switches[key];
      }
      return !!fallback;
    }

    function setSw(key, val) {
      if (!v3.switches) v3.switches = {};
      v3.switches[key] = !!val;
    }

    function renderSwitchHtml(opts) {
      if (ui && typeof ui.switchHtml === 'function') {
        return ui.switchHtml(opts);
      }
      var on = !!opts.on;
      var dis = opts.disabled ? ' disabled' : '';
      var desc = opts.describedBy ? ' aria-describedby="' + esc(opts.describedBy) + '"' : '';
      return '<button type="button" class="switch" role="switch" aria-checked="' + (on ? 'true' : 'false') +
        '" data-switch-key="' + esc(opts.key) + '" aria-label="' + esc(opts.label || opts.key) + '"' +
        desc + dis + '><span class="switch-track"><span class="switch-thumb"></span></span></button>';
    }

    function fmtBytes(bytes) {
      if (ctx.fmtBytes) return ctx.fmtBytes(bytes);
      var b = Number(bytes || 0);
      if (!isFinite(b) || b <= 0) return '0 B';
      var useBin = (state.units === 'binary' || (v3.prefs && v3.prefs.units === 'binary'));
      var k = useBin ? 1024 : 1000;
      var units = useBin ? ['B', 'KiB', 'MiB', 'GiB'] : ['B', 'KB', 'MB', 'GB'];
      var idx = Math.min(3, Math.floor(Math.log(b) / Math.log(k)));
      return (b / Math.pow(k, idx)).toFixed(idx === 0 ? 0 : 1) + ' ' + units[idx];
    }

    function kvRowHtml(k, v) {
      return '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>';
    }

    function badgeHtml(tone, text) {
      if (ui && typeof ui.badge === 'function') return ui.badge(tone, text);
      var map = { ok: 'is-ok', warn: 'is-warn', danger: 'is-danger', neutral: 'is-neutral' };
      return '<span class="v3-capsule ' + (map[tone] || 'is-neutral') + '">' + esc(text) + '</span>';
    }

    function feedbackSlotHtml(slot, idOpt) {
      var fb = v3.feedback && v3.feedback[slot];
      var cls = 'feedback';
      var inner = '';
      if (fb && fb.text) {
        cls += ' show ' + (fb.tone === 'ok' ? 'ok' : ((fb.tone === 'danger' || fb.tone === 'fail') ? 'fail' : 'warn'));
        inner = '<span>' + esc(fb.text) + '</span>';
      }
      var idAttr = idOpt ? ' id="' + esc(idOpt) + '"' : '';
      return '<p class="' + cls + '"' + idAttr + ' data-feedback="' + esc(slot) + '" aria-live="polite">' + inner + '</p>';
    }

    function setFb(slot, tone, text) {
      var uiKind = (tone === 'danger') ? 'fail' : tone;
      if (!v3.feedback) v3.feedback = {};
      v3.feedback[slot] = { tone: uiKind, text: text };
      if (ui && typeof ui.feedback === 'function') {
        ui.feedback(slot, uiKind, text);
      }
      if ((uiKind === 'fail' || uiKind === 'warn') && text && typeof toast === 'function') {
        toast(text);
      }
      refresh();
    }

    var activeBusySpec = null;

    function cssAttrVal(v) {
      return String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    function buildBusySelector(btn) {
      if (!btn || !btn.getAttribute) return '';
      if (btn.id) return '#' + cssAttrVal(btn.id);
      var act = btn.getAttribute('data-v3-action');
      if (act) {
        var sel = '[data-v3-action="' + cssAttrVal(act) + '"]';
        ['data-pkg', 'data-id', 'data-mode', 'data-target-mode', 'data-cat', 'data-theme', 'data-mat', 'data-accent', 'data-loc', 'data-units', 'data-page', 'data-ring'].forEach(function (attr) {
          var val = btn.getAttribute(attr);
          if (val != null && val !== '') sel += '[' + attr + '="' + cssAttrVal(val) + '"]';
        });
        return sel;
      }
      var frm = btn.closest ? btn.closest('form[data-v3-form]') : null;
      if (frm) {
        return 'form[data-v3-form="' + cssAttrVal(frm.getAttribute('data-v3-form')) + '"] button[type="submit"]';
      }
      return '';
    }

    function clearRebusyNodes(sel) {
      if (!sel || typeof document === 'undefined') return;
      var nodes = document.querySelectorAll(sel + '[data-v3-rebusy="1"]');
      for (var i = 0; i < nodes.length; i++) {
        var nd = nodes[i];
        var origText = nd.getAttribute('data-v3-orig-text');
        if (origText != null) {
          nd.textContent = origText;
          nd.removeAttribute('data-v3-orig-text');
        }
        nd.disabled = false;
        nd.removeAttribute('aria-busy');
        nd.removeAttribute('data-v3-rebusy');
        nd.classList.remove('is-busy');
      }
    }

    function withBusy(btn, busyZh, busyEn, asyncFn) {
      var sel = buildBusySelector(btn);
      var label = t(busyZh, busyEn);
      if (btn && !btn.isConnected && sel && typeof document !== 'undefined') {
        btn = document.querySelector('#main ' + sel) || document.querySelector(sel) || btn;
      }
      activeBusySpec = sel ? { selector: sel, label: label } : null;
      var finishRebusy = function () {
        activeBusySpec = null;
        clearRebusyNodes(sel);
      };
      if (ui && typeof ui.busyButton === 'function' && btn) {
        return ui.busyButton(btn, label, asyncFn).finally(finishRebusy);
      }
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
      }
      return Promise.resolve().then(asyncFn).finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
        finishRebusy();
      });
    }

    function showMilestoneModal(kind, titleZh, titleEn, bodyZh, bodyEn, extraFooterHtml) {
      var footer = (extraFooterHtml || '') +
        '<button type="button" class="button primary" data-close>' + esc(t('我知道了', 'Got it')) + '</button>';
      showDialog(
        kind || 'milestone',
        esc(t(titleZh, titleEn)),
        '<p>' + esc(t(bodyZh, bodyEn)) + '</p>',
        '<div class="footer-actions">' + footer + '</div>'
      );
    }

    function confirmAction(titleZh, titleEn, bodyZh, bodyEn, danger) {
      if (ui && typeof ui.confirm === 'function') {
        return ui.confirm({
          title: t(titleZh, titleEn),
          body: '<p>' + esc(t(bodyZh, bodyEn)) + '</p>',
          ok: t('确认继续', 'Confirm'),
          cancel: t('取消', 'Cancel'),
          danger: !!danger
        });
      }
      return Promise.resolve(true);
    }

    function normalizeDomainList(srcList) {
      var list = Array.isArray(srcList) && srcList.length ? srcList : DEFAULT_SCREEN_DOMAINS;
      return list.slice(0, 5).map(function (d, idx) {
        var normId = d.id === 'battery' ? 'power' : String(d.id || '');
        var tpl = DEFAULT_SCREEN_DOMAINS.find(function (x) { return x.id === normId; }) ||
          DEFAULT_SCREEN_DOMAINS[idx] || DEFAULT_SCREEN_DOMAINS[0];
        var rawTiles = Array.isArray(d.tiles) && d.tiles.length ? d.tiles : tpl.tiles;
        var normTiles = rawTiles.map(function (tl) {
          if (tl && typeof tl === 'object') {
            var tplTile = (tpl.tiles || []).find(function (tt) { return tt.id === tl.id; });
            return {
              id: String(tl.id || (tplTile && tplTile.id) || ''),
              zh: String(tl.zh || (tplTile && tplTile.zh) || tl.id || ''),
              en: String(tl.en || (tplTile && tplTile.en) || tl.id || ''),
              on: tl.on != null ? !!tl.on : true
            };
          }
          var sId = String(tl);
          var matchTpl = (tpl.tiles || []).find(function (tt) { return tt.id === sId; });
          return matchTpl
            ? { id: matchTpl.id, zh: matchTpl.zh, en: matchTpl.en, on: true }
            : { id: sId, zh: sId, en: sId, on: true };
        });
        return {
          id: String(d.id || tpl.id),
          titleZh: String(d.titleZh || d.labelZh || d.label || tpl.titleZh),
          titleEn: String(d.titleEn || d.labelEn || d.en || tpl.titleEn),
          enabled: d.enabled != null ? !!d.enabled : tpl.enabled,
          tiles: normTiles
        };
      });
    }

    function normalizePinAutoLock(val) {
      var s = String(val == null ? 'sleep' : val);
      if (s === 'sleep' || s === '1m' || s === '5m') return s;
      if (s === '0' || s === '30' || s === '60') return '1m';
      if (s === '180' || s === '300') return '5m';
      return 'sleep';
    }

    function normalizeNotifPrivacy(val) {
      var s = String(val == null ? 'when_unlocked' : val);
      if (s === 'when_unlocked' || s === 'always' || s === 'shade_only') return s;
      if (s === 'full') return 'always';
      if (s === 'hidden') return 'shade_only';
      return 'when_unlocked';
    }

    function normalizeWallpaper(val) {
      var s = String(val == null ? 'aurora' : val);
      if (s === 'aurora' || s === 'graphite' || s === 'amber') return s;
      if (s === 'ember') return 'amber';
      if (s === 'matte' || s === 'obsidian' || s === 'slate') return 'graphite';
      return 'aurora';
    }

    function getScreenStudioConfig() {
      var raw = live.screen || {};
      var localSc = v3.screen || {};
      var briRaw = raw.brightness != null ? Number(raw.brightness) : (localSc.brightness != null ? Number(localSc.brightness) : 65);
      var briPct = briRaw > 100 ? Math.max(5, Math.min(100, Math.round(briRaw / 2.55))) : Math.max(5, Math.min(100, Math.round(briRaw || 65)));
      var domains = normalizeDomainList(
        Array.isArray(raw.domains) && raw.domains.length ? raw.domains : localSc.domains
      );
      var ringsRaw = raw.rings || localSc.rings || ['speed', 'signal', 'battery'];
      var rings = Array.isArray(ringsRaw)
        ? ringsRaw.slice(0, 3)
        : [ringsRaw.primary || 'speed', ringsRaw.secondary || 'signal', ringsRaw.tertiary || 'battery'];
      while (rings.length < 3) rings.push(['speed', 'signal', 'battery'][rings.length]);

      return {
        wallpaper: normalizeWallpaper(raw.wallpaper || localSc.wallpaper),
        frosted_glass: raw.frosted_glass != null ? !!raw.frosted_glass : (localSc.frosted_glass != null ? !!localSc.frosted_glass : true),
        lost_qr: raw.lost_qr != null ? !!raw.lost_qr : (localSc.lost_qr != null ? !!localSc.lost_qr : true),
        lost_note: String(raw.lost_note != null ? raw.lost_note : (localSc.lost_note || '')),
        lock_notifs: raw.lock_notifs != null ? !!raw.lock_notifs : (localSc.lock_notifs != null ? !!localSc.lock_notifs : true),
        notif_privacy: normalizeNotifPrivacy(raw.notif_privacy || localSc.notif_privacy),
        rings: rings,
        domains: domains,
        pin_auto_lock: normalizePinAutoLock(raw.pin_auto_lock != null ? raw.pin_auto_lock : localSc.pin_auto_lock),
        brightness: briPct,
        timeout_sec: Number(raw.timeout_sec != null ? raw.timeout_sec : (localSc.timeout_sec != null ? localSc.timeout_sec : 120)),
        lock_enabled: raw.lock_enabled != null ? !!raw.lock_enabled : swOn('v3:scr_pin', false),
        cover_enabled: raw.cover_enabled != null ? !!raw.cover_enabled : true,
        pluginHubEnabled: raw.pluginHubEnabled != null ? !!raw.pluginHubEnabled : (raw.plugin_hub_enabled != null ? !!raw.plugin_hub_enabled : swOn('v3:scr_p', true)),
        dt2w: raw.dt2w != null ? !!raw.dt2w : swOn('v3:scr_dt2w', true),
        pin_configured: !!raw.pin_configured,
        pin_locked: !!raw.pin_locked,
        demo_notif_seq: Number(raw.demo_notif_seq || 0),
        pin_reset_seq: Number(raw.pin_reset_seq || 0)
      };
    }

    function applyAccentPalette() {
      if (typeof ctx.applyAccentPalette === 'function') {
        ctx.applyAccentPalette();
      } else if (ctx.products && ctx.products.v3 && typeof ctx.products.v3.applyAccentPalette === 'function') {
        ctx.products.v3.applyAccentPalette();
      }
    }

    function isStaticMockMode() {
      return Boolean(root.__PINN_STATIC_MOCK_INSTALLED__);
    }

    function revokeScreenSnapUrl() {
      if (local.screenSnapUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(local.screenSnapUrl); } catch (_e) {}
      }
      local.screenSnapUrl = '';
    }

    async function fetchScreenSnapshot() {
      if (isStaticMockMode() || typeof fetch !== 'function') return;
      var reqSeq = ++local.screenSnapSeq;
      local.screenSnapBusy = true;
      local.screenSnapErr = '';
      refresh();
      try {
        var res = await fetch('/cgi-bin/u60-api?action=screen_snapshot&_t=' + Date.now(), {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin'
        });
        if (reqSeq !== local.screenSnapSeq) return;
        if (!res.ok) {
          local.screenSnapErr = res.status === 503
            ? t('屏幕进程暂未就绪或未生成帧缓冲快照 (HTTP 503)。', 'Screen daemon unavailable or snapshot not ready (HTTP 503).')
            : t('获取真机实拍失败 (HTTP ' + res.status + ')。', 'Failed to load real display snapshot (HTTP ' + res.status + ').');
          revokeScreenSnapUrl();
        } else {
          var blob = await res.blob();
          if (reqSeq !== local.screenSnapSeq) return;
          if (!blob || !blob.size) {
            local.screenSnapErr = t('实拍帧缓冲数据为空，请重试。', 'Snapshot image payload was empty.');
            revokeScreenSnapUrl();
          } else {
            revokeScreenSnapUrl();
            local.screenSnapUrl = (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
              ? URL.createObjectURL(blob)
              : '';
            var now = new Date();
            var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
            local.screenSnapTs = pad2(now.getHours()) + ':' + pad2(now.getMinutes()) + ':' + pad2(now.getSeconds());
            local.screenSnapErr = '';
          }
        }
      } catch (_err) {
        if (reqSeq !== local.screenSnapSeq) return;
        local.screenSnapErr = t('无法连接设备帧缓冲接口，请检查网络或服务状态。', 'Cannot reach device snapshot API; check connection or daemon status.');
        revokeScreenSnapUrl();
      } finally {
        if (reqSeq === local.screenSnapSeq) {
          local.screenSnapBusy = false;
          refresh();
        }
      }
    }

    function getInstalledScreenPluginsForPreview() {
      var scr = live.screen || {};
      if (Array.isArray(scr.installedPlugins)) return scr.installedPlugins.slice();
      if (Array.isArray(scr.installed_plugins)) return scr.installed_plugins.slice();
      var plug = live.plugins || {};
      var rawList = Array.isArray(plug.installed) ? plug.installed : null;
      if (rawList && rawList.length) {
        return rawList.map(function (it) {
          return typeof it === 'string' ? it : String((it && (it.id || it.pkg || it.name)) || '');
        }).filter(Boolean);
      }
      var cat = Array.isArray(plug.catalog)
        ? plug.catalog
        : (v3.plugins && Array.isArray(v3.plugins.catalog) ? v3.plugins.catalog : []);
      if (cat && cat.length) {
        return cat.filter(function (p) { return p && p.installed && !p.builtin; }).map(function (p) {
          return String(p.id || p.pkg || '');
        }).filter(Boolean);
      }
      return [];
    }

    function afterScreenMutated() {
      syncScreenFrame();
      if (!isStaticMockMode() && local.screenPreviewMode === 'snapshot') {
        fetchScreenSnapshot();
      }
    }

    function syncScreenFrame(telemetryOverride) {
      var frame = document.getElementById('screen-studio-frame');
      if (!frame || !frame.contentWindow) return;
      var sc = getScreenStudioConfig();
      var prefs = live.prefs || v3.prefs || {};
      var p = live.power || {};
      var cell = live.cellular || live.modem || {};
      var net = live.net || {};
      var mappedRings = sc.rings.map(function (r) { return r === 'memory' ? 'mem' : r; });
      var payload = {
        type: 'pinn:screen-config',
        config: {
          wallpaper: sc.wallpaper === 'amber' ? 'ember' : sc.wallpaper,
          frosted: sc.frosted_glass,
          frostedGlass: sc.frosted_glass,
          lostCardQr: sc.lost_qr,
          lostQr: sc.lost_qr,
          lostNote: sc.lost_note,
          lockNotifs: sc.lock_notifs,
          notifPrivacy: sc.notif_privacy,
          lockRings: mappedRings,
          rings: mappedRings,
          pinEnabled: sc.lock_enabled,
          pinAutoLock: sc.pin_auto_lock,
          pluginPage: sc.pluginHubEnabled,
          pluginHubEnabled: sc.pluginHubEnabled,
          installedPlugins: getInstalledScreenPluginsForPreview(),
          coverEnabled: sc.cover_enabled,
          cover_enabled: sc.cover_enabled,
          dt2w: sc.dt2w,
          brightness: sc.brightness,
          timeoutSec: sc.timeout_sec,
          domains: sc.domains
        },
        prefs: {
          theme: state.theme || prefs.theme || 'light',
          material: state.material || prefs.material || 'B',
          accent: (v3.prefs && v3.prefs.accent) || state.accent || prefs.accent || 'graphite',
          locale: state.locale || prefs.lang || 'zh-CN',
          sync_screen: prefs.sync_screen != null ? !!prefs.sync_screen : swOn('v3:pref_sync_scr', true)
        },
        telemetry: telemetryOverride || {
          battery_pct: p.battery_pct != null ? Number(p.battery_pct) : null,
          charging: p.charging_status || '',
          bypass: !!(p.restrict_chg || live.bypassVerified),
          pmic_temp_c: p.pmic_temp_c != null ? Number(p.pmic_temp_c) : null,
          rsrp: cell.rsrp != null ? Number(cell.rsrp) : null,
          rat: cell.rat || cell.network_type || '',
          rx_bps: net.rx_bps != null ? Number(net.rx_bps) : 0,
          tx_bps: net.tx_bps != null ? Number(net.tx_bps) : 0
        }
      };
      try {
        frame.contentWindow.postMessage(payload, window.location.origin);
      } catch (_e) {}
    }

    function formRevOpt(form) {
      var fn = form && form.getAttribute ? form.getAttribute('data-v3-form') : '';
      var sec = getSectionForForm(fn);
      var r = Number((form && form.dataset && form.dataset.baseRev) || 0);
      if (form && form.dataset && form.dataset.v3Dirty !== '1' && sec && Number(sectionRevs[sec] || 0) > r) {
        r = Number(sectionRevs[sec]);
      }
      return (Number.isInteger(r) && r >= 1) ? { expectedRev: r } : {};
    }

    function afterRender(rootEl) {
      applyAccentPalette();
      var rootNode = rootEl || document;
      if (activeBusySpec && activeBusySpec.selector) {
        var reBusyBtn = rootNode.querySelector(activeBusySpec.selector);
        if (reBusyBtn && !reBusyBtn.disabled) {
          if (reBusyBtn.textContent != null) {
            reBusyBtn.setAttribute('data-v3-orig-text', String(reBusyBtn.textContent));
          }
          reBusyBtn.disabled = true;
          reBusyBtn.setAttribute('aria-busy', 'true');
          reBusyBtn.setAttribute('data-v3-rebusy', '1');
          reBusyBtn.classList.add('is-busy');
          reBusyBtn.textContent = activeBusySpec.label;
        }
      }
      var forms = rootNode.querySelectorAll('form[data-v3-form]');
      for (var fi = 0; fi < forms.length; fi++) {
        var frm = forms[fi];
        var fn = frm.getAttribute('data-v3-form') || '';
        var sec = getSectionForForm(fn);
        var sliceObj = sec === 'screen' ? live.screen
          : (sec === 'update' ? live.ota
            : (sec === 'sources' ? (live.sources || live.apkSources)
              : (sec === 'account' ? live.account
                : ((sec === 'backup' || sec === 'boot') ? live.boot : null))));
        var sliceRev = Number((sliceObj && sliceObj.config_rev) || 0);
        if (Number.isInteger(sliceRev) && sliceRev >= 1) {
          sectionRevs[sec] = Math.max(Number(sectionRevs[sec] || 0), sliceRev);
        }
        var snapRev = Number((sec && sectionRevs[sec]) || sliceRev || (api && api.getRev && api.getRev()) || 0);
        if (Number.isInteger(snapRev) && snapRev >= 1 && sec && !sectionRevs[sec]) {
          sectionRevs[sec] = snapRev;
        }
        if (frm.dataset.v3Dirty === '1') {
          if (frm.dataset.hydratePending === '1' && sec && live._hydratingScene !== sec) {
            var startRev = Number(frm.dataset.hydrateStartRev || 0);
            if (snapRev >= 1 && (startRev === 0 || snapRev === startRev)) {
              frm.dataset.baseRev = String(snapRev);
              frm.dataset.revSource = 'snapshot';
            }
            delete frm.dataset.hydratePending;
            delete frm.dataset.hydrateStartRev;
          }
          continue;
        }
        if (sec && live._hydratingScene === sec) {
          frm.dataset.hydratePending = '1';
          frm.dataset.hydrateStartRev = String(live._hydrateStartRev || snapRev || 0);
        } else {
          delete frm.dataset.hydratePending;
          delete frm.dataset.hydrateStartRev;
        }
        if (Number.isInteger(snapRev) && snapRev >= 1) {
          frm.dataset.baseRev = String(snapRev);
          frm.dataset.revSource = 'snapshot';
        }
      }
      var frame = (rootEl || document).querySelector('#screen-studio-frame');
      if (frame && !frame.dataset.pinnBound) {
        frame.dataset.pinnBound = '1';
        frame.addEventListener('load', function () {
          syncScreenFrame();
          if (local.screenActivePage) {
            try {
              frame.contentWindow.postMessage({ type: 'pinn:screen-goto', page: local.screenActivePage }, window.location.origin);
            } catch (_e) {}
          }
        });
      }
      if (frame) syncScreenFrame();
      if (luciSandbox && typeof luciSandbox.bindLoadedFrames === 'function') {
        luciSandbox.bindLoadedFrames(rootEl || document);
      }
    }

    // -------------------------------------------------------------------------
    // Page 9 (#screen)
    // -------------------------------------------------------------------------
    function renderScreen() {
      var sc = getScreenStudioConfig();
      var ed = isEditable();
      var syncScr = (live.prefs && live.prefs.sync_screen != null) ? !!live.prefs.sync_screen : swOn('v3:pref_sync_scr', true);
      var accent = (v3.prefs && v3.prefs.accent) || (live.prefs && live.prefs.accent) || state.accent || 'graphite';
      var frameSrc = './screen/index.html?embed=1&v=b5a1bc95' +
        '&locale=' + encodeURIComponent(syncScr ? (state.locale || 'zh-CN') : 'zh-CN') +
        '&theme=' + encodeURIComponent(syncScr ? (state.theme || 'light') : 'dark') +
        '&accent=' + encodeURIComponent(syncScr ? accent : 'graphite') +
        '&wallpaper=' + encodeURIComponent(sc.wallpaper === 'amber' ? 'ember' : sc.wallpaper);

      var liveMode = !isStaticMockMode();
      var snapActive = liveMode && local.screenPreviewMode === 'snapshot';

      return pageWrap('screen', function () {
        var html = '<div class="v3-studio-grid">';

        // Left: Live 320x480 bezel iframe + (live-only) real framebuffer snapshot toggle + 6 jump buttons
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('320×480 实时交互预览镜框', '320×480 Live Bezel Preview')) + '</h2>' +
          '<p class="hint">' + esc(t('与 1+N+P 原生小屏引擎共享实时令牌与布局配置', 'Shares live tokens and layout state with 1+N+P native screen engine')) + '</p></div>' +
          badgeHtml(snapActive ? 'neutral' : 'ok', snapActive ? t('真机帧缓冲实拍', 'Device Framebuffer') : t('60fps 交互同步', 'Live Sync')) + '</div>';
        if (liveMode) {
          html += '<div class="v3-preview-modebar" role="group" aria-label="' + esc(t('预览模式切换', 'Preview Mode')) + '">' +
            '<button type="button" class="button' + (!snapActive ? ' primary' : '') + '" data-v3-action="screen-preview-mode" data-mode="interactive" aria-pressed="' + (!snapActive ? 'true' : 'false') + '">' + esc(t('交互预览', 'Interactive')) + '</button>' +
            '<button type="button" class="button' + (snapActive ? ' primary' : '') + '" data-v3-action="screen-preview-mode" data-mode="snapshot" aria-pressed="' + (snapActive ? 'true' : 'false') + '">' + esc(t('真机实拍', 'Live Snapshot')) + '</button>';
          if (snapActive) {
            html += '<button type="button" class="button" data-v3-action="screen-snap-refresh"' + (local.screenSnapBusy ? ' disabled' : '') + '>' + esc(t('刷新实拍', 'Refresh')) + '</button>';
            if (local.screenSnapTs) {
              html += '<span class="hint">' + esc(local.screenSnapTs) + '</span>';
            }
          }
          html += '</div>';
        }
        html += '<div class="v3-screen-bezel">' +
          '<iframe id="screen-studio-frame" src="' + esc(frameSrc) + '" title="' + esc(t('MU5250 320x480 小屏实时预览', 'MU5250 320x480 Screen Preview')) + '" loading="lazy"' + (snapActive ? ' hidden' : '') + '></iframe>';
        if (snapActive) {
          if (local.screenSnapBusy && !local.screenSnapUrl) {
            html += '<div class="v3-snap-state"><p class="hint">' + esc(t('正在抓取真机屏幕帧缓冲…', 'Capturing live device framebuffer…')) + '</p></div>';
          } else if (local.screenSnapErr) {
            html += '<div class="v3-snap-state"><p class="hint">' + esc(local.screenSnapErr) + '</p>' +
              '<button type="button" class="button" data-v3-action="screen-snap-refresh">' + esc(t('重试抓拍', 'Retry Snapshot')) + '</button></div>';
          } else if (local.screenSnapUrl) {
            html += '<img class="v3-screen-snap" src="' + esc(local.screenSnapUrl) + '" width="320" height="480" alt="' + esc(t('MU5250 真机 320x480 实拍帧缓冲', 'MU5250 Real 320x480 Framebuffer Snapshot')) + '"/>';
          } else {
            html += '<div class="v3-snap-state"><p class="hint">' + esc(t('等待抓拍真机画面…', 'Waiting for snapshot…')) + '</p></div>';
          }
        }
        html += '</div>' +
          '<div class="v3-jump-grid" role="group" aria-label="' + esc(t('快速跳转小屏页面', 'Quick Screen View Jump')) + '"' + (snapActive ? ' hidden' : '') + '>';
        SCREEN_JUMP_PAGES.forEach(function (v) {
          var active = local.screenActivePage === v.id;
          html += '<button type="button" class="button' + (active ? ' primary' : '') + '" data-v3-action="screen-goto" data-page="' + esc(v.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
            esc(t(v.zh, v.en)) + '</button>';
        });
        html += '</div></section>';

        // Right: 4 Studio Cards (only 1 .switch-card on #screen)
        html += '<div class="v3-studio-cards">';

        // Card 1: Lockscreen Aesthetics, Lost QR, Notif Privacy & Push Demo Notif
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('① 锁屏美学、失物二维码与通知隐私', '1. Lockscreen, Lost QR & Notification Privacy')) + '</h2>' +
          '<p class="hint">' + esc(t('实时同步锁屏壁纸、毛玻璃透明度与演示通知弹窗', 'Syncs wallpaper, frosted glass, lost-device QR, and test alerts')) + '</p></div></div>' +
          '<form class="task-form" data-v3-form="screen-aesthetics" novalidate>' +
          '<div class="task-field-grid">' +
          '<div class="task-field"><label for="scr-wallpaper">' + esc(t('锁屏壁纸风格', 'Lockscreen Wallpaper')) + '</label>' +
          '<select id="scr-wallpaper" class="pref-select" name="wallpaper"' + (ed ? '' : ' disabled') + '>' +
          '<option value="aurora"' + (sc.wallpaper === 'aurora' ? ' selected' : '') + '>' + esc(t('极光渐层 (Aurora)', 'Aurora')) + '</option>' +
          '<option value="graphite"' + (sc.wallpaper === 'graphite' ? ' selected' : '') + '>' + esc(t('石墨哑光 (Graphite)', 'Graphite')) + '</option>' +
          '<option value="amber"' + (sc.wallpaper === 'amber' ? ' selected' : '') + '>' + esc(t('琥珀暖光 (Amber)', 'Amber')) + '</option>' +
          '</select></div>' +
          '<div class="task-field"><label for="scr-notif-priv">' + esc(t('锁屏通知隐私策略', 'Notification Privacy')) + '</label>' +
          '<select id="scr-notif-priv" class="pref-select" name="notif_privacy"' + (ed ? '' : ' disabled') + '>' +
          '<option value="when_unlocked"' + (sc.notif_privacy === 'when_unlocked' ? ' selected' : '') + '>' + esc(t('仅解锁后显示详情（推荐）', 'Show Details Only When Unlocked')) + '</option>' +
          '<option value="always"' + (sc.notif_privacy === 'always' ? ' selected' : '') + '>' + esc(t('锁屏始终显示完整摘要', 'Always Show Full Summary')) + '</option>' +
          '<option value="shade_only"' + (sc.notif_privacy === 'shade_only' ? ' selected' : '') + '>' + esc(t('仅下拉中心可见', 'Shade Only (Hide on Lock)')) + '</option>' +
          '</select></div></div>' +
          '<div class="task-field"><label for="scr-lost-note">' + esc(t('失物招领联系二维码文案（仅展示联系方式）', 'Lost-Device QR Contact Note')) + '</label>' +
          '<input id="scr-lost-note" name="lost_note" type="text" maxlength="96" value="' + esc(sc.lost_note) + '" placeholder="' + esc(t('例如：遗失请联系 owner@domain.invalid', 'e.g. Found? Contact owner@domain.invalid')) + '"' + (ed ? '' : ' disabled') + '/>' +
          '<p class="hint">' + esc(t('支持纯联系文字、微信号、邮箱、电话或 https:// 链接（≤96 UTF-8 字节）；留空不生成二维码。', 'Supports contact text, WeChat ID, email, phone, or https:// URL (up to 96 UTF-8 bytes); leave blank to disable QR.')) + '</p></div>' +
          '<div class="v3-tile-checks">' +
          '<label class="switch-label"><input type="checkbox" name="frosted_glass"' + (sc.frosted_glass ? ' checked' : '') + (ed ? '' : ' disabled') + '/> <span>' + esc(t('毛玻璃卡片材质', 'Frosted Glass Cards')) + '</span></label>' +
          '<label class="switch-label"><input type="checkbox" name="lock_notifs"' + (sc.lock_notifs ? ' checked' : '') + (ed ? '' : ' disabled') + '/> <span>' + esc(t('锁屏显示通知角标', 'Lockscreen Badges')) + '</span></label>' +
          '<label class="switch-label"><input type="checkbox" name="lost_qr"' + (sc.lost_qr ? ' checked' : '') + (ed ? '' : ' disabled') + '/> <span>' + esc(t('锁屏显示失物二维码', 'Show Lost QR')) + '</span></label>' +
          '</div>' +
          feedbackSlotHtml('v3:screen_aesthetics') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="screen-push-notif"' + (ed ? '' : ' disabled') + '>' + esc(t('推送测试演示通知', 'Push Demo Notification')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存锁屏与通知设置', 'Save Aesthetics')) + '</button>' +
          '</div></div></form></section>';

        // Card 2: 3 Metric Rings (screen-ring pills) + 0-5 Domain Pages (domain-move) & full tile objects
        var extraRings = sc.rings.filter(function (rid) {
          return !RING_METRIC_OPTIONS.some(function (o) { return o.id === rid; }) && EXTRA_RING_METRIC_IDS.indexOf(rid) >= 0;
        });
        var allRingOpts = RING_METRIC_OPTIONS.concat(extraRings.map(function (rid) {
          return { id: rid, zh: rid.toUpperCase(), en: rid.toUpperCase() };
        }));

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('② 1 主卡片三环指标与 N 域分页编排', '2. Home 3-Ring Metrics & Domain Pages')) + '</h2>' +
          '<p class="hint">' + esc(t('点击切换 3 个主卡片状态环指标，并自定义 0–5 个横向域分页顺序与磁贴', 'Toggle 3 status rings and reorder up to 5 domain pages with tile checkboxes')) + '</p></div></div>' +
          '<div class="task-field"><label>' + esc(t('主卡片 3 个状态环指标（当前已选 ', 'Home 3 Status Rings (Selected ')) + esc(String(sc.rings.length)) + '/3)</label>' +
          '<div class="v3-ring-pills" role="group" aria-label="' + esc(t('3 状态环选择', '3 Status Rings')) + '">';
        allRingOpts.forEach(function (opt) {
          var active = sc.rings.indexOf(opt.id) >= 0;
          html += '<button type="button" class="button' + (active ? ' primary' : '') + '" data-v3-action="screen-ring" data-ring="' + esc(opt.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '"' + (ed ? '' : ' disabled') + '>' +
            esc(t(opt.zh, opt.en)) + '</button>';
        });
        html += '</div></div>' +
          '<form class="task-form" data-v3-form="screen-layout" novalidate>' +
          '<div class="v3-domain-list">';
        sc.domains.forEach(function (dom, idx) {
          html += '<div class="v3-domain-item" data-domain-id="' + esc(dom.id) + '">' +
            '<div class="v3-domain-head">' +
            '<label class="switch-label"><input type="checkbox" data-domain-enable="' + esc(dom.id) + '"' + (dom.enabled ? ' checked' : '') + (ed ? '' : ' disabled') + '/> ' +
            '<strong>' + esc((idx + 1) + '. ' + t(dom.titleZh, dom.titleEn)) + '</strong></label>' +
            '<div class="v3-inline-actions">' +
            '<button type="button" class="button" data-v3-action="domain-move" data-id="' + esc(dom.id) + '" data-dir="up"' + (idx === 0 || !ed ? ' disabled' : '') + ' aria-label="' + esc(t('上移域页面', 'Move Domain Up')) + '">↑</button>' +
            '<button type="button" class="button" data-v3-action="domain-move" data-id="' + esc(dom.id) + '" data-dir="down"' + (idx === sc.domains.length - 1 || !ed ? ' disabled' : '') + ' aria-label="' + esc(t('下移域页面', 'Move Domain Down')) + '">↓</button>' +
            '</div></div>' +
            '<div class="v3-tile-checks">';
          (dom.tiles || []).forEach(function (tl) {
            html += '<label class="switch-label"><input type="checkbox" data-domain-tile="' + esc(dom.id) + ':' + esc(tl.id) + '"' + (tl.on !== false ? ' checked' : '') + (ed ? '' : ' disabled') + '/> ' +
              '<span>' + esc(t(tl.zh, tl.en)) + '</span></label>';
          });
          html += '</div></div>';
        });
        html += '</div>' +
          feedbackSlotHtml('v3:screen_layout') +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存 1+N+P 布局编排', 'Save Layout Order')) + '</button></div>' +
          '</form></section>';

        // Card 3: 4-Digit PIN & String Auto-lock ('sleep' | '1m' | '5m')
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('③ 小屏 PIN 密码与自动锁定', '3. Screen PIN & Auto-Lock')) + '</h2>' +
          '<p class="hint">' + esc(t('设置 4 位数字触控 PIN，5 次连续输错自动触发硬件冷却锁定', 'Set 4-digit touch PIN; 5 wrong tries trigger cooldown lockout')) + '</p></div>' +
          badgeHtml(sc.pin_locked ? 'danger' : (sc.pin_configured ? 'ok' : 'neutral'),
            sc.pin_locked ? t('已触发冷却锁定', 'Locked Out') : (sc.pin_configured ? t('PIN 已配置', 'PIN Set') : t('未设置 PIN', 'No PIN'))) +
          '</div>' +
          '<form class="task-form" data-v3-form="screen-pin" novalidate>' +
          '<div class="task-field-grid">' +
          '<div class="task-field"><label for="scr-pin-val">' + esc(t('新 4 位数字 PIN（留空保留原 PIN）', 'New 4-Digit PIN')) + '</label>' +
          '<input id="scr-pin-val" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="••••" autocomplete="new-password"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field"><label for="scr-pin-autolock">' + esc(t('息屏/无操作自动锁定', 'Auto-Lock Policy')) + '</label>' +
          '<select id="scr-pin-autolock" class="pref-select" name="pin_auto_lock"' + (ed ? '' : ' disabled') + '>' +
          '<option value="sleep"' + (sc.pin_auto_lock === 'sleep' ? ' selected' : '') + '>' + esc(t('息屏立即锁定', 'Lock on Sleep')) + '</option>' +
          '<option value="1m"' + (sc.pin_auto_lock === '1m' ? ' selected' : '') + '>' + esc(t('1 分钟无操作锁定', 'After 1 Minute')) + '</option>' +
          '<option value="5m"' + (sc.pin_auto_lock === '5m' ? ' selected' : '') + '>' + esc(t('5 分钟无操作锁定', 'After 5 Minutes')) + '</option>' +
          '</select></div></div>' +
          feedbackSlotHtml('v3:screen_pin') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="screen-pin-reset"' + (ed ? '' : ' disabled') + '>' + esc(t('解除冷却/重置计数', 'Reset Lockout')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存 PIN 与锁屏时长', 'Save PIN Policy')) + '</button>' +
          '</div></div></form></section>';

        // Card 4: Single switch-card on #screen + Brightness slider + Timeout
        html += '<section class="panel glass content-surface switch-card">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('④ 硬件背光、唤醒手势与 P 插件页', '4. Hardware Backlight, Wake & Plugin Page')) + '</h2>' +
          '<p class="hint">' + esc(t('控制实体屏幕背光驱动、双击唤醒与第 P 个扩展插件入口页', 'Hardware backlight PWM, double-tap wake, and P plugin page')) + '</p></div></div>' +
          '<div class="switch-row"><div><strong>' + esc(t('启用锁屏 PIN 保护', 'Enable Lockscreen PIN Guard')) + '</strong>' +
          '<p class="hint">' + esc(t('解锁触控操作前要求输入 4 位 PIN', 'Require 4-digit PIN before interactive unlock')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:scr_pin', on: sc.lock_enabled, label: t('启用锁屏 PIN 保护', 'Enable Lockscreen PIN'), disabled: !ed, describedBy: 'fb-scr-pin' }) + '</div>' +
          feedbackSlotHtml('v3:scr_pin', 'fb-scr-pin') +
          '<div class="switch-row"><div><strong>' + esc(t('显示 P 独立插件卡片页', 'Show P Plugin Applet Page')) + '</strong>' +
          '<p class="hint">' + (function () {
            var instCount = getInstalledScreenPluginsForPreview().length;
            if (instCount > 0) {
              return esc(t('当前已装 ' + instCount + ' 个小屏插件，开启后在 1+N 序列末尾挂载 P 插件入口页',
                instCount + ' screen plugin(s) installed; appends P plugin page after 1+N domains'));
            }
            return esc(t('当前已装 0 个小屏插件：实体屏默认隐藏空白 P 页；',
              '0 screen plugins installed: physical screen hides empty P page; ')) +
              '<a href="#store">' + esc(t('前往插件中心安装', 'install in Plugin Store')) + '</a>' +
              esc(t(' 任意小屏插件（如 Pocket Arcade / AdBlock / Mihomo）后自动显示',
                ' (e.g. Pocket Arcade / AdBlock / Mihomo) to enable it automatically'));
          })() + '</p></div>' +
          renderSwitchHtml({ key: 'v3:scr_p', on: sc.pluginHubEnabled, label: t('显示 P 插件页', 'Show Plugin Page'), disabled: !ed, describedBy: 'fb-scr-p' }) + '</div>' +
          feedbackSlotHtml('v3:scr_p', 'fb-scr-p') +
          '<div class="switch-row"><div><strong>' + esc(t('双击屏幕唤醒 (DT2W)', 'Double-Tap to Wake (DT2W)')) + '</strong>' +
          '<p class="hint">' + esc(t('息屏状态下双击触摸屏亮屏查看状态', 'Double-tap panel to wake from sleep')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:scr_dt2w', on: sc.dt2w, label: t('双击屏幕唤醒', 'Double-Tap to Wake'), disabled: !ed, describedBy: 'fb-scr-dt2w' }) + '</div>' +
          feedbackSlotHtml('v3:scr_dt2w', 'fb-scr-dt2w') +
          '<form class="task-form" data-v3-form="screen-hw" novalidate>' +
          '<div class="task-field-grid">' +
          '<div class="task-field v3-slider-box"><label for="scr-bri">' + esc(t('屏幕背光亮度：', 'Backlight Brightness: ')) + '<strong id="scr-bri-val">' + esc(String(sc.brightness)) + '%</strong></label>' +
          '<input id="scr-bri" name="brightness" type="range" min="5" max="100" step="5" value="' + esc(String(sc.brightness)) + '"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field"><label for="scr-timeout">' + esc(t('自动息屏超时', 'Screen Timeout')) + '</label>' +
          '<select id="scr-timeout" class="pref-select" name="timeout_sec"' + (ed ? '' : ' disabled') + '>' +
          '<option value="15"' + (sc.timeout_sec === 15 ? ' selected' : '') + '>15 s</option>' +
          '<option value="30"' + (sc.timeout_sec === 30 ? ' selected' : '') + '>30 s</option>' +
          '<option value="60"' + (sc.timeout_sec === 60 ? ' selected' : '') + '>60 s</option>' +
          '<option value="120"' + (sc.timeout_sec === 120 ? ' selected' : '') + '>2 min</option>' +
          '<option value="300"' + (sc.timeout_sec === 300 ? ' selected' : '') + '>5 min</option>' +
          '<option value="0"' + (sc.timeout_sec === 0 ? ' selected' : '') + '>' + esc(t('常亮（仅建议旁路供电时）', 'Always On (Bypass Recommended)')) + '</option>' +
          '</select></div></div>' +
          feedbackSlotHtml('v3:screen_hw') +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存背光与息屏参数', 'Apply Hardware Display')) + '</button></div>' +
          '</form></section>';

        html += '</div></div>';
        return html;
      });
    }

    // -------------------------------------------------------------------------
    // Page 10: #update, #boot, #backup
    // -------------------------------------------------------------------------
    function normalizeMirrorRows(raw) {
      if (!raw) return [];
      var arr = Array.isArray(raw.results) ? raw.results :
        (Array.isArray(raw.mirrors) ? raw.mirrors :
          (Array.isArray(raw.latencies) ? raw.latencies : null));
      if (arr) {
        return arr.map(function (m) {
          var label = m.name || m.url || m.id || '--';
          var ok = m.ok != null ? !!m.ok : !!m.reachable;
          var codeStr = m.http_code ? ('HTTP ' + m.http_code) : '';
          var latStr = m.latency_ms != null ? (m.latency_ms + ' ms') : (m.latency || '');
          return {
            label: label,
            ok: ok,
            detail: ok
              ? [latStr, codeStr].filter(Boolean).join(' · ') || 'OK'
              : ([m.error || t('不可达', 'Unreachable'), codeStr].filter(Boolean).join(' · '))
          };
        });
      }
      if (raw.latencies && typeof raw.latencies === 'object') {
        return Object.keys(raw.latencies).map(function (k) {
          var v = raw.latencies[k];
          if (v && typeof v === 'object') {
            var ok = v.ok != null ? !!v.ok : !!v.reachable;
            return {
              label: v.name || v.url || k,
              ok: ok,
              detail: ok ? (v.latency_ms != null ? v.latency_ms + ' ms' : 'OK') : (v.error || t('不可达', 'Unreachable'))
            };
          }
          return { label: k, ok: true, detail: String(v) };
        });
      }
      return [];
    }

    function formatDeviceFpShort(rawFp) {
      var fp = String(rawFp || '').trim();
      var clean = fp.replace(/\.\.\.$/, '');
      if (/^[0-9a-f]{12,64}$/i.test(clean)) {
        return clean.slice(0, 12).toLowerCase() + '...';
      }
      return '';
    }

    function renderUpdate() {
      var ota = live.ota || {};
      var activeSlot = String(ota.active_slot || ota.active || '');
      var prevSlot = String(ota.prev_slot || ota.prev || '');
      var pendingSlot = String(ota.pending_slot || ota.pending || '');
      var canRollback = ota.rollback_available !== false && (ota.rollback_available === true || ota.can_rollback === true);
      var activeDir = ota.active_dir || (activeSlot ? ('versions/' + activeSlot) : 'versions/B');
      var standbyDir = ota.standby_dir || (prevSlot ? ('versions/' + prevSlot) : (activeSlot === 'A' ? 'versions/B' : 'versions/A'));
      var activeVer = ota.active_version || ota.active_ver || ota.current_version || 'v3';
      var standbyVer = ota.prev_version || ota.standby_ver || (canRollback ? t('上一版本可回退', 'Rollback Ready') : t('空/无上一版本', 'Empty'));
      var channel = String(ota.channel || 'gateway');
      var customUrl = String(ota.custom_url || '');
      var gatewayUrl = String(ota.gateway_url || '');
      var hasBoundField = typeof ota.device_bound === 'boolean';
      var deviceBound = ota.device_bound === true;
      var fpShort = formatDeviceFpShort(ota.device_fp_short);
      var autoCheck = ota.auto_check != null ? !!ota.auto_check : swOn('v3:ota_auto', true);
      var ed = isEditable();
      var legacyChanLabels = {
        gh_mirror: t('兼容镜像通道 (gh_mirror)', 'Legacy Mirror (gh_mirror)'),
        tuna: t('高校镜像节点 (TUNA/USTC)', 'CN Academic Mirror (TUNA)'),
        beta: t('试验预览通道 (Beta)', 'Preview Channel (Beta)')
      };
      var legacyOptionHtml = (channel && channel !== 'gateway' && channel !== 'custom')
        ? '<option value="' + esc(channel) + '" selected>' + esc(legacyChanLabels[channel] || channel) + '</option>'
        : '';

      return pageWrap('update', function () {
        var html = '<div class="grid-cards">';
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('双版本 appfs 软接管目录状态', 'Dual-Version appfs Directory Status')) + '</h2>' +
          '<p class="hint">' + esc(t('/srv/pinn-runtime/versions/{A,B} ECDSA P-256 原子切换与秒级回退', '/srv/pinn-runtime/versions/{A,B} ECDSA P-256 atomic OTA layout')) + '</p></div>' +
          badgeHtml('ok', t('运行目录：', 'Active: ') + (activeSlot || activeDir)) + '</div>' +
          '<dl class="info-list">' +
          kvRowHtml(t('当前活动版本目录', 'Active Version Dir'), '<span class="v3-mono">' + esc(activeDir + ' · ' + activeVer) + '</span>') +
          kvRowHtml(t('上一可回退版本 (PREV)', 'Previous Rollback Dir'), '<span class="v3-mono">' + esc((prevSlot ? ('versions/' + prevSlot) : standbyDir) + ' · ' + standbyVer) + '</span>') +
          (pendingSlot ? kvRowHtml(t('待健康确认版本 (PENDING)', 'Pending Health Confirm'), badgeHtml('warn', 'Slot ' + pendingSlot)) : '') +
          kvRowHtml(t('最近检查结果', 'Last Check'), esc((function () {
            var rawMsg = (state.locale === 'en' && ota.message_en) ? ota.message_en : (state.locale === 'en' && /[\u4e00-\u9fff]/.test(String(ota.message || '')) ? '' : ota.message);
            return rawMsg || (ota.latest_version ? t('最新版本：', 'Latest: ') + ota.latest_version : (ota.last_check || t('尚未执行在线检查', 'Not checked yet')));
          })())) +
          '</dl>' +
          '<p class="field-note">' + esc(t(
            '安全合同：所有升级包均须通过内置公钥 ECDSA P-256 与 SHA-256 校验，先解压写入非活动版本目录并原子切换 current，90s 看门狗护航且保持 B 槽未提交 trial 安全边界。',
            'Safety Contract: Bundles must pass pinned ECDSA P-256 + SHA-256 verification before staging into the inactive versions/{A,B} directory and atomically swapping current.'
          )) + '</p>' +
          '<div class="v3-inline-actions">' +
          '<button type="button" class="button primary" data-v3-action="ota-check"' + (ed ? '' : ' disabled') + '>' + esc(t('检查签名更新', 'Check Signed Updates')) + '</button>' +
          '<button type="button" class="button" data-v3-action="ota-remote-apply"' + (ed ? '' : ' disabled') + '>' + esc(t('拉取并写入备用版本', 'Pull & Apply to Standby')) + '</button>' +
          '<button type="button" class="button" data-v3-action="ota-rollback"' + (ed && canRollback ? '' : ' disabled') + '>' + esc(t('回退上一 appfs 版本', 'Rollback Previous appfs')) + '</button>' +
          '</div>' +
          feedbackSlotHtml('v3:ota_status') +
          '</section>';

        html += '<section class="panel glass content-surface switch-card">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('授权 OTA 通道与节点测速', 'OTA Channel & Endpoint Test')) + '</h2>' +
          '<p class="hint">' + esc(t('支持设备密钥授权网关、节点延迟测速及自定义 HTTPS / 局域网更新源', 'Supports device-bound OTA gateway, latency benchmark, and custom HTTPS / LAN feed')) + '</p></div></div>' +
          '<dl class="info-list">' +
          kvRowHtml(t('设备密钥授权状态', 'Device Key Binding'), hasBoundField
            ? (deviceBound ? badgeHtml('ok', t('已绑定设备密钥 (ECDSA P-256)', 'Device Key Bound')) : badgeHtml('warn', t('未绑定 · 可用离线签名包', 'Unbound · Offline Ready')))
            : badgeHtml('neutral', t('离线钉扎验签就绪', 'Pinned Verification Ready'))) +
          kvRowHtml(t('硬件指纹摘要', 'Device Fingerprint'), '<span class="v3-mono">' + esc(fpShort || t('未绑定', 'Unbound')) + '</span>') +
          kvRowHtml(t('当前 OTA 网关 / 端点', 'Active OTA Endpoint'), '<span class="v3-mono">' + esc(channel === 'custom' ? (customUrl || t('未配置自定义地址', 'Custom URL unset')) : (gatewayUrl || t('由设备 endpoints.conf 提供', 'Configured via endpoints.conf'))) + '</span>') +
          '</dl>' +
          '<div class="switch-row"><div><strong>' + esc(t('定期后台检查更新提示', 'Periodic Update Check')) + '</strong>' +
          '<p class="hint">' + esc(t('仅只读检查签名清单，绝不自动下载或改写分区', 'Read-only signed manifest check; never auto-flashes')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:ota_auto', on: autoCheck, label: t('定期后台检查更新', 'Periodic Update Check'), disabled: !ed, describedBy: 'fb-ota-auto' }) + '</div>' +
          feedbackSlotHtml('v3:ota_auto', 'fb-ota-auto') +
          '<form class="task-form" data-v3-form="ota-channel" novalidate>' +
          '<div class="task-field"><label for="ota-chan-sel">' + esc(t('固件更新通道', 'Release Channel')) + '</label>' +
          '<select id="ota-chan-sel" class="pref-select" name="channel"' + (ed ? '' : ' disabled') + '>' +
          '<option value="gateway"' + (channel === 'gateway' ? ' selected' : '') + '>' + esc(t('官方授权 OTA 网关 (Gateway)', 'Authorized OTA Gateway')) + '</option>' +
          '<option value="custom"' + (channel === 'custom' ? ' selected' : '') + '>' + esc(t('自定义 HTTPS / 局域网更新源', 'Custom HTTPS / LAN Feed')) + '</option>' +
          legacyOptionHtml +
          '</select></div>' +
          '<div class="task-field"><label for="ota-custom-url">' + esc(t('自定义 HTTPS 清单地址', 'Custom HTTPS Manifest URL')) + '</label>' +
          '<input id="ota-custom-url" name="custom_url" type="url" value="' + esc(customUrl) + '" placeholder="https://ota.example.invalid/mu5250/manifest.json"' + (ed ? '' : ' disabled') + '/></div>' +
          feedbackSlotHtml('v3:ota_channel') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="ota-mirror-test"' + (ed ? '' : ' disabled') + '>' + esc(t('镜像源延迟测速', 'Test Mirror Latency')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存通道配置', 'Save Channel')) + '</button>' +
          '</div></div></form>';
        if (local.otaMirrorResults && local.otaMirrorResults.length) {
          html += '<dl class="info-list">';
          local.otaMirrorResults.forEach(function (m) {
            html += kvRowHtml('<span class="v3-mono">' + esc(m.label) + '</span>', '<span class="v3-mono">' + esc(m.detail) + '</span>');
          });
          html += '</dl>';
        }
        html += '</section>';
        html += '</div>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('离线升级包 ECDSA P-256 验签预检', 'Offline Package ECDSA P-256 Preflight')) + '</h2>' +
          '<p class="hint">' + esc(t('所有固件包均通过设备端 u60-ota 钉扎公钥校验 ECDSA P-256 签名与 SHA-256 摘要（未签名或篡改包一律拒绝）', 'All OTA bundles require u60-ota ECDSA P-256 signature & pinned pubkey verification')) + '</p></div>' +
          badgeHtml('ok', t('ECDSA P-256 验签门禁', 'ECDSA P-256 Gate')) + '</div>' +
          '<form class="task-form" data-v3-form="ota-verify" novalidate>' +
          '<div class="task-field-grid">' +
          '<div class="task-field"><label for="ota-verify-sample">' + esc(t('验签门禁自检 / 篡改包拒签验证', 'Signature Gate Self-Check')) + '</label>' +
          '<select id="ota-verify-sample" class="pref-select" name="pkg_choice"' + (ed ? '' : ' disabled') + '>' +
          '<option value="tampered">' + esc(t('篡改/未签名测试包 (验证 ECDSA 拒绝边界)', 'Tampered / Unsigned Sample (Verify ECDSA Reject)')) + '</option>' +
          '</select></div>' +
          '<div class="task-field"><label for="ota-verify-file">' + esc(t('或选择本地 .tar.gz / .bin 离线包送交服务端验签', 'Or Pick Local .tar.gz / .bin Bundle for Server Verify')) + '</label>' +
          '<input id="ota-verify-file" name="bundle_file" type="file" accept=".tar.gz,.tgz,.bin,.sig,.json"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field"><label for="ota-verify-sig">' + esc(t('对应 ECDSA 签名文件 (.sig，上传离线包时必填)', 'Matching ECDSA .sig Signature File (required with bundle)')) + '</label>' +
          '<input id="ota-verify-sig" name="sig_file" type="file" accept=".sig"' + (ed ? '' : ' disabled') + '/></div></div>' +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('提交服务端 ECDSA P-256 验签', 'Verify via Server ECDSA Gate')) + '</button>' +
          (((local.otaVerifyResult && local.otaVerifyResult.ok && local.otaVerifyResult.stagedReady) || ota.staged_ready)
            ? ' <button type="button" class="button primary" data-v3-action="ota-offline-apply"' + (ed ? '' : ' disabled') + '>' + esc(t('一键写入备用版本目录', 'Apply Verified Bundle to Standby')) + '</button>'
            : '') +
          '</div>' +
          '</form>' +
          (local.otaVerifyResult
            ? '<p class="feedback show ' + (local.otaVerifyResult.ok ? 'ok' : 'fail') + '" role="status"><span>' + esc(local.otaVerifyResult.text) + '</span></p>'
            : '') +
          '</section>';
        return html;
      });
    }

    function renderBoot() {
      var b = live.boot || {};
      var ed = isEditable();
      var bootUnknown = (b.trial == null || b.state === 'unknown' || b.ok === false);
      var curSlot = String(b.current_slot || b.currentSlot || (bootUnknown ? '—' : 'B')).toUpperCase();
      var selSlot = String(b.selected_slot || b.selectedSlot || (bootUnknown ? '—' : 'A')).toUpperCase();
      var protSlot = String(b.protected_slot || b.protectedSlot || (selSlot !== '—' ? selSlot : (bootUnknown ? '—' : 'A'))).toUpperCase();
      var tgtSlot = String(b.target_slot || b.targetSlot || curSlot).toUpperCase();
      var curPart = curSlot === 'A' ? 'system / mmcblk0p59' : (curSlot === 'B' ? 'system_b / mmcblk0p60' : 'unknown');
      var protPart = protSlot === 'B' ? 'system_b / mmcblk0p60' : (protSlot === 'A' ? 'system / mmcblk0p59' : 'unknown');
      var trialUnknown = bootUnknown || typeof b.trial !== 'boolean';
      var isTrial = b.trial === true;
      var trialTone = trialUnknown || isTrial ? 'warn' : 'ok';
      var trialBadgeText = trialUnknown
        ? t('未知', 'Unknown')
        : (isTrial ? t('未提交试启动 (trial=true)', 'Uncommitted Trial') : t('已提交', 'Committed'));
      var trialValText = trialUnknown ? t('未知', 'Unknown') : String(isTrial);
      var nvPresent = b.nv_backup_present ?? b.nv_backup_ready;
      var nvShaOk = b.nv_backup_sha_ok !== false;
      var nvTone = nvPresent && nvShaOk ? 'ok' : 'warn';
      var nvLabel = nvPresent
        ? (nvShaOk ? t('已持久化至 /data', 'Backed Up in /data') : t('备份校验异常', 'Checksum Failed'))
        : (nvPresent === false ? t('未发现修改备份（切回前将实测基带）', 'No modification backup found (modem will be checked before returning to stock)') : t('未知', 'Unknown'));
      var bootMode = String(b.boot_mode || (b.bootctl && b.bootctl.boot_mode) || '—');
      var lastBootSt = String(b.last_boot_status || (b.bootctl && b.bootctl.last_boot_status) || '—');
      var hostCmd = String(b.host_return_stock_cmd || 'slotctl return-stock --host 192.168.0.1 --operation-dir <host-workdir>/return-stock');
      var canPrepStock = ed && !bootUnknown && curSlot !== protSlot;

      return pageWrap('boot', function () {
        var html = '<div class="grid-cards">';
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('A/B recoveryinfo 双槽实时状态', 'A/B recoveryinfo Slot Telemetry')) + '</h2>' +
          '<p class="hint">' + esc(t('读取真实 abctl 4096B 状态合同与救援通道守卫', 'Live 4096B abctl recoveryinfo contract & rescue guard')) + '</p></div>' +
          badgeHtml(trialTone, trialBadgeText) + '</div>' +
          '<dl class="info-list">' +
          kvRowHtml(t('当前运行槽 (current / C)', 'Current Running Slot (C)'), '<span class="v3-mono">C = ' + esc(curSlot) + ' (' + esc(curPart) + ' · ' + esc(b.active_userspace || 'OpenWrt 25.12.6') + ')</span>') +
          kvRowHtml(t('受保护原厂槽 (protected / P)', 'Protected Stock Slot (P)'), '<span class="v3-mono">P = ' + esc(protSlot) + ' (' + esc(protPart) + ' · selected = ' + esc(selSlot) + ')</span>') +
          kvRowHtml(t('目标试验槽 (target)', 'Target Trial Slot'), '<span class="v3-mono">Slot ' + esc(tgtSlot) + ' · trial=' + esc(trialValText) + '</span>') +
          kvRowHtml(t('软接管引导模式', 'Soft-Takeover Mode'), '<span class="v3-mono">' + esc(bootMode + ' · ' + lastBootSt) + '</span>') +
          kvRowHtml(t('独立救援 SSH 通道', 'Rescue SSH Guard'), '<span class="v3-mono">:2222 (/srv/pinn-rescue)</span>') +
          kvRowHtml(t('原始基带 NV/EFS 备份', 'Baseband NV/EFS Backup'), badgeHtml(nvTone, nvLabel)) +
          '</dl>' +
          '<p class="field-note">' + esc(t(
            '安全红线：绝不自动执行槽位试启动确认，保留 P=' + protSlot + ' 原厂无损槽位与 :2222 救援通道；如发生异常断电或连续重启失败，硬件引导链将自动回退原厂 Slot ' + protSlot + '。',
            'Safety Policy: trial slot confirmation is NEVER auto-invoked; protected slot P=' + protSlot + ' and :2222 rescue stay intact, and abnormal power loss automatically falls back to stock Slot ' + protSlot + '.'
          )) + '</p>' +
          '<div class="v3-inline-actions"><button type="button" class="button" data-v3-action="boot-refresh">' + icon('refresh') + ' ' + esc(t('刷新 abctl 状态', 'Refresh Slot State')) + '</button></div>' +
          '</section>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('安全切回原厂系统（P = ' + protSlot + ' · 前置还原与宿主机切换）', 'Return to Stock OS (P = ' + protSlot + ' · Prepare & Host Cutover)')) + '</h2>' +
          '<p class="hint">' + esc(t('Web 端执行 u60-bootctl prepare-return-stock（语音 NV 还原 + PMIC 双节点归零 + boot_mode=stock），硬件切槽由宿主机 slotctl 执行。', 'Web runs u60-bootctl prepare-return-stock (voice NV restore + PMIC zero readback + boot_mode=stock); hardware A/B cutover to P=' + protSlot + ' runs via host slotctl.')) + '</p></div>' +
          badgeHtml('ok', t('P = ' + protSlot + ' 槽零污染', 'Slot ' + protSlot + ' Intact')) + '</div>' +
          '<p>' + esc(t(
            '点击下方按钮将执行安全的切回原厂准备流程（还原基带语音 NV、停止充电守护并校验 PMIC 双节点归零、置位下次引导回退原厂）；为守住硬件槽位红线，Web CGI 绝不直接调用 abctl 写盘，完整 P = ' + protSlot + ' 硬件切槽请在宿主机执行：',
            'Runs prepare-return-stock (restores voice NV, stops powerd & verifies PMIC latches = 0, arms boot_mode=stock). Web CGI never invokes abctl writes; execute full hardware cutover on host:'
          )) + '</p>' +
          '<pre class="v3-mini-pre">' + esc(hostCmd) + '</pre>' +
          feedbackSlotHtml('v3:boot_action') +
          '<div class="v3-inline-actions"><button type="button" class="button danger-outline" data-v3-action="boot-return-stock"' + (canPrepStock ? '' : ' disabled aria-disabled="true"') + '>' + esc(t('准备切回原厂系统 (P = ' + protSlot + ')', 'Prepare Return to Stock (P = ' + protSlot + ')')) + '</button></div>' +
          '</section>';
        html += '</div>';
        return html;
      });
    }

    function renderBackup() {
      var ed = isEditable();
      var bInfo = live.boot || {};
      var curS = String(bInfo.current_slot || bInfo.currentSlot || 'B').toUpperCase();
      var protS = String(bInfo.protected_slot || bInfo.protectedSlot || bInfo.selected_slot || bInfo.selectedSlot || 'A').toUpperCase();
      return pageWrap('backup', function () {
        var html = '<div class="grid-cards">';
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('系统配置快照导出与校验恢复', 'Config Backup Export & Validated Restore')) + '</h2>' +
          '<p class="hint">' + esc(t('遵循 mu5250-pinn-backup-v1 JSON 契约（自动剔除私钥与口令哈希）', 'Uses mu5250-pinn-backup-v1 JSON schema (excludes private keys & hashes)')) + '</p></div></div>' +
          '<p>' + esc(t(
            '导出覆盖蜂窝策略、Wi-Fi 7 基本参数、防火墙/TTL、小屏布局与外观偏好；严禁用于跨机型刷写或修改原厂基带分区。',
            'Exports cellular, Wi-Fi 7, firewall/TTL, screen layout, and UI preferences cleanly without exposing private keys or password hashes.'
          )) + '</p>' +
          '<div class="v3-inline-actions"><button type="button" class="button primary" data-v3-action="backup-export">' + esc(t('导出 JSON 配置快照', 'Export Config JSON')) + '</button></div>' +
          '<form class="task-form" data-v3-form="backup-restore" novalidate>' +
          '<div class="task-field v3-dropzone"><label for="backup-file">' + esc(t('导入 mu5250-pinn-backup-v1 备份文件', 'Import mu5250-pinn-backup-v1 File')) + '</label>' +
          '<input id="backup-file" name="backup_file" data-v3-backup-file="1" type="file" accept=".json,application/json"' + (ed ? '' : ' disabled') + '/>' +
          (local.backupRestoreFileName ? '<p class="hint">' + esc(t('已解析：', 'Parsed: ') + local.backupRestoreFileName) + '</p>' : '') +
          '</div>' +
          feedbackSlotHtml('v3:backup_cfg') +
          '<div class="task-form-footer"><button type="button" class="button" data-v3-action="backup-restore"' + (ed ? '' : ' disabled') + '>' + esc(t('校验并还原配置', 'Validate & Restore Config')) + '</button></div>' +
          '</form></section>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('设备重启、安全关机与试启动保护', 'System Reboot, Poweroff & Trial Protection')) + '</h2>' +
          '<p class="hint">' + esc(t('所有电源控制操作均触发二次确认对话框，防止误断链', 'All power state actions require explicit confirmation')) + '</p></div>' +
          badgeHtml('warn', t('高危操作区', 'Danger Zone')) + '</div>' +
          '<p class="field-note">' + esc(t(
            '当前处于 ' + curS + ' 槽未提交试验态 (trial=true)。普通软重启将继续保留救援 :2222 SSH 通道；若连续启动失败，引导链将自动回退原厂 Slot ' + protS + '。',
            'Slot ' + curS + ' is in uncommitted trial mode. Soft reboot retains :2222 rescue SSH; repeated boot failures automatically fall back to stock Slot ' + protS + '.'
          )) + '</p>' +
          feedbackSlotHtml('v3:backup_power') +
          '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="device-reboot"' + (ed ? '' : ' disabled') + '>' + esc(t('重启路由器', 'Reboot Device')) + '</button>' +
          '<button type="button" class="button danger-outline" data-v3-action="device-poweroff"' + (ed ? '' : ' disabled') + '>' + esc(t('安全关机 (Poweroff)', 'Power Off Safely')) + '</button>' +
          '<button type="button" class="button" data-v3-action="goto-boot">' + esc(t('查看双槽与原厂恢复 (P = ' + protS + ')', 'View Dual-Slot Recovery (P = ' + protS + ')')) + '</button>' +
          '</div></section>';
        html += '</div>';
        return html;
      });
    }

    // -------------------------------------------------------------------------
    // Page 11: #store, #installed, #sources
    // -------------------------------------------------------------------------
    function isInstalledCuratedPkg(pkgObj, installedMap, plugCatalogMap) {
      return !!(installedMap[pkgObj.pkg] || installedMap[pkgObj.id] ||
        (plugCatalogMap[pkgObj.id] && plugCatalogMap[pkgObj.id].installed));
    }

    async function refreshStoreAndLuciState() {
      var resPair = await Promise.all([api.get('luci_menus'), api.get('plugins_status')]);
      var rLm = resPair[0];
      var rPs = resPair[1];
      if (rPs && rPs.ok && rPs.data) {
        live.plugins = Object.assign({}, live.plugins || {}, rPs.data);
        if (!live.apk) live.apk = {};
        if (Array.isArray(rPs.data.installed_packages)) live.apk.installed = rPs.data.installed_packages;
      }
      if (rLm && rLm.ok && rLm.data) {
        if (!live.plugins) live.plugins = {};
        live.plugins.luci_apps = rLm.data.items || rLm.data.luci_apps || [];
        live.luciMenus = live.plugins.luci_apps;
      }
      if (ctx.applyBootstrapBundle) {
        ctx.applyBootstrapBundle({
          ...(rLm && rLm.ok ? { luci_menus: rLm.data } : {}),
          ...(rPs && rPs.ok ? { plugins: rPs.data } : {})
        });
      }
      refresh();
    }

    function renderStore() {
      var st = v3.store || {};
      var mode = String(st.tab || st.mode || 'curated');
      var cat = String(st.category || 'all');
      var query = String(st.query || '').trim().toLowerCase();
      var installedList = (live.apk && Array.isArray(live.apk.installed)) ? live.apk.installed :
        ((live.plugins && Array.isArray(live.plugins.installed)) ? live.plugins.installed : []);
      var installedMap = {};
      installedList.forEach(function (item) {
        var name = typeof item === 'string' ? item : (item.name || item.pkg || '');
        if (name) installedMap[name] = item;
      });
      var plugCatalogMap = {};
      (((live.plugins && live.plugins.catalog) || (v3.plugins && v3.plugins.catalog) || [])).forEach(function (item) {
        if (item && item.id) plugCatalogMap[item.id] = item;
      });
      var ed = isEditable();

      var filteredCurated = CURATED_STORE_CATALOG.filter(function (item) {
        if (cat !== 'all' && item.cat !== cat) return false;
        if (query) {
          var hay = (item.id + ' ' + item.pkg + ' ' + item.nameZh + ' ' + item.nameEn + ' ' + item.descZh + ' ' + item.descEn).toLowerCase();
          if (hay.indexOf(query) < 0) return false;
        }
        return true;
      });

      return pageWrap('store', function () {
        var liveArch = getLiveArch();
        var html = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('三层多源插件商店 (' + liveArch + ')', '3-Tier Plugin & Package Store (' + liveArch + ')')) + '</h2>' +
          '<p class="hint">' + esc(t('ECDSA 精选套件 / OpenWrt 25.12.6 标准 APK / 本地 .apk 上传验签安装', 'ECDSA Curated Suite / OpenWrt 25.12.6 APK Feeds / Local .apk Upload & Install')) + '</p></div>' +
          '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="apk-sync-index"' + (ed ? '' : ' disabled') + '>' + icon('refresh') + ' ' + esc(t('同步索引 (apk update)', 'Sync Index (apk update)')) + '</button>' +
          '<button type="button" class="button" data-v3-action="goto-sources">' + esc(t('管理三级软件源', 'Manage 3-Tier Sources')) + '</button>' +
          '</div></div>';

        // 3 Mode Tabs (role="tab" + aria-selected)
        html += '<div class="segmented v3-seg-3" role="tablist" aria-label="' + esc(t('商店视图模式', 'Store Tabs')) + '">' +
          '<button type="button" data-v3-action="store-mode" data-mode="curated" role="tab" aria-selected="' + (mode === 'curated' ? 'true' : 'false') + '">' + esc(t('精选生态 (' + CURATED_STORE_CATALOG.length + ')', 'Curated (' + CURATED_STORE_CATALOG.length + ')')) + '</button>' +
          '<button type="button" data-v3-action="store-mode" data-mode="openwrt" role="tab" aria-selected="' + (mode === 'openwrt' ? 'true' : 'false') + '">' + esc(t('OpenWrt 软件库', 'OpenWrt Feeds')) + '</button>' +
          '<button type="button" data-v3-action="store-mode" data-mode="local" role="tab" aria-selected="' + (mode === 'local' ? 'true' : 'false') + '">' + esc(t('本地离线 .apk', 'Local .apk')) + '</button>' +
          '</div>';

        if (mode !== 'local') {
          html += '<form class="task-form" data-v3-form="store-search" novalidate>' +
            '<div class="terminal-line"><label for="v3-store-q" class="sr-only">' + esc(t('检索包名或关键词', 'Search Package or Keyword')) + '</label>' +
            '<input id="v3-store-q" name="q" type="search" value="' + esc(st.query || '') + '" placeholder="' + esc(t('例如：mu5250-mihomo / tailscale / ttyd / tcpdump', 'e.g. mu5250-mihomo / tailscale / ttyd / tcpdump')) + '"/>' +
            '<button type="submit" class="button primary" data-v3-action="apk-search-btn">' + esc(t('搜索软件包', 'Search Packages')) + '</button>' +
            '</div></form>';

          html += '<div class="segmented v3-seg-wrap" role="group" aria-label="' + esc(t('插件分类筛选', 'Plugin Categories')) + '">';
          STORE_CATEGORIES.forEach(function (c) {
            var active = cat === c.id;
            html += '<button type="button" data-v3-action="store-cat" data-cat="' + esc(c.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
              esc(t(c.zh, c.en)) + '</button>';
          });
          html += '</div>';
        }

        html += '<p class="field-note">' + esc(t(
          '三层安装安全门：Tier 1 精选源强制钉扎 ECDSA P-256 验签；Tier 2/3 与本地 .apk 强制 mu5250-kernel-lock 传递依赖与路径穿越检查。',
          'Store Security: Tier 1 curated packages enforce pinned ECDSA P-256 signatures; Tier 2/3 and local .apk enforce mu5250-kernel-lock and traversal checks.'
        )) + '</p>' +
          feedbackSlotHtml('v3:store') +
          '</section>';

        if (mode === 'curated') {
          var t1Src = (live.sources && live.sources.tier1) || (live.apkSources && live.apkSources.tier1) || {};
          if (t1Src.cached === false) {
            html += '<section class="panel glass content-surface task-content">' +
              '<p>' + esc(t('首次打开尚未同步索引，点击立即同步', 'The curated index has not been synced yet. Sync now to get started.')) + '</p>' +
              '<button type="button" class="button primary" data-v3-action="apk-sync-index"' + (ed ? '' : ' disabled') + '>' +
              esc(t('立即同步', 'Sync now')) + '</button></section>';
          }
          html += '<div class="v3-pkg-grid">';
          filteredCurated.forEach(function (pkg) {
            var isInst = isInstalledCuratedPkg(pkg, installedMap, plugCatalogMap);
            html += '<article class="panel glass content-surface v3-pkg-card">' +
              '<div class="v3-card-head"><div><h3>' + esc(t(pkg.nameZh, pkg.nameEn)) + '</h3>' +
              '<p class="v3-mono hint">' + esc(pkg.pkg + ' · ' + pkg.ver + ' · ' + pkg.size) + '</p></div>' +
              badgeHtml(isInst ? 'ok' : (pkg.complianceBadge ? 'warn' : 'neutral'),
                isInst ? t('已安装', 'Installed') : (pkg.complianceBadge ? t('合规受限 · 未安装', 'Compliance · Not Installed') : t('精选源 Tier 1', 'Tier 1 Curated'))) +
              '</div>' +
              '<p>' + esc(t(pkg.descZh, pkg.descEn)) + '</p>' +
              '<div class="v3-inline-actions">' +
              '<button type="button" class="button' + (isInst ? '' : ' primary') + '" data-v3-action="pkg-toggle" data-pkg="' + esc(pkg.pkg) + '" data-ver="' + esc(pkg.ver) + '" data-tier="1" data-installed="' + (isInst ? '1' : '0') + '"' + (ed ? '' : ' disabled') + '>' +
              esc(isInst ? t('卸载套件', 'Uninstall') : (pkg.complianceBadge ? t('合规安装', 'Compliance Install') : t('安装套件', 'Install'))) + '</button>' +
              '<button type="button" class="text-button" data-v3-action="pkg-log" data-id="' + esc(pkg.id) + '">' + esc(t('安装日志', 'Install log')) + '</button>' +
              (pkg.complianceBadge
                ? '<button type="button" class="button" data-v3-action="imei-compliance-preview">' + esc(t('合规声明门禁', 'Compliance Gate')) + '</button>'
                : '') +
              '</div></article>';
          });
          if (!filteredCurated.length) {
            html += '<section class="panel glass content-surface task-content"><p>' + esc(t('没有匹配的精选插件，可切换至“OpenWrt 软件库”继续查找。', 'No matching curated plugins. Try OpenWrt Feeds tab.')) + '</p></section>';
          }
          html += '</div>';
        } else if (mode === 'openwrt') {
          var results = Array.isArray(local.apkSearchResults) ? local.apkSearchResults : [];
          html += '<section class="panel glass content-surface task-content">' +
            '<div class="v3-card-head"><div><h2>' + esc(t('OpenWrt 25.12.6 官方标准软件包检索（' + liveArch + '）', 'OpenWrt 25.12.6 Standard Package Search (' + liveArch + ')')) + '</h2>' +
            '<p class="hint">' + esc(t('来自设备当前 apk 索引与已安装包数据库', 'Queried from device apk index and installed database')) + '</p></div></div>';
          if (!local.apkSearchDone && !results.length) {
            html += '<p>' + esc(t('输入包名（如 curl、iperf3、tcpdump）并点击“搜索软件包”。', 'Enter a package name (e.g. curl, iperf3, tcpdump) and click Search Packages.')) + '</p>';
          } else if (!results.length) {
            html += '<p>' + esc(t('未找到匹配软件包，可先点击“同步索引 (apk update)”刷新仓库元数据。', 'No packages matched. Try Sync Index (apk update) first.')) + '</p>';
          } else {
            html += '<div class="v3-pkg-grid">';
            results.forEach(function (r) {
              var name = r.name || r.pkg || '';
              var isInst = !!r.installed || !!installedMap[name];
              var blockedAbi = !!r.blocked_abi;
              var isProt = !!(r.protected || (installedMap[name] && installedMap[name].protected));
              var disBtn = !ed || blockedAbi || (isInst && isProt);
              var btnLabel = blockedAbi
                ? t('内核锁定拦截', 'Blocked by Kernel Lock')
                : ((isInst && isProt) ? t('固件核心锁定', 'Firmware Base') : (isInst ? t('卸载 .apk', 'Uninstall') : t('安装 .apk', 'Install .apk')));
              html += '<article class="v3-inset v3-pkg-card">' +
                '<div class="v3-card-head"><div><h3 class="v3-mono">' + esc(name) + '</h3>' +
                '<p class="v3-mono hint">' + esc((r.version || r.ver || '--') + ' · ' + (r.arch || liveArch) + (r.size ? ' · ' + fmtBytes(r.size) : '')) + '</p></div>' +
                badgeHtml(blockedAbi ? 'danger' : (isInst ? 'ok' : 'neutral'), blockedAbi ? t('ABI 已锁定', 'ABI Locked') : (isProt && isInst ? t('核心受保护', 'Core Protected') : (isInst ? t('已安装', 'Installed') : t('可用', 'Available')))) + '</div>' +
                '<p>' + esc(r.description || r.desc || t('OpenWrt 标准软件源包', 'OpenWrt repository package')) + '</p>' +
                '<div class="v3-inline-actions"><button type="button" class="button' + (isInst ? '' : ' primary') + '" data-v3-action="pkg-toggle" data-pkg="' + esc(name) + '" data-ver="' + esc(r.version || '') + '" data-tier="' + esc(String(r.tier || '2')) + '" data-installed="' + (isInst ? '1' : '0') + '" data-protected="' + (isProt ? '1' : '0') + '"' + (disBtn ? ' disabled' : '') + '>' +
                esc(btnLabel) + '</button></div>' +
                '</article>';
            });
            html += '</div>';
          }
          html += '</section>';
        }

        // Local .apk upload preflight & install card always exposed on #store
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('本地离线 .apk 上传、预检与安全安装', 'Local Offline .apk Upload, Preflight & Install')) + '</h2>' +
          '<p class="hint">' + esc(t('二进制流式上传（≤ 32 MiB）至隔离暂存目录，检查架构 ' + liveArch + '、路径穿越与 mu5250-kernel-lock 后按确认安装', 'Binary upload (<= 32 MiB) into private staging; checks ' + liveArch + ' arch, traversal & mu5250-kernel-lock before install')) + '</p></div></div>' +
          '<form class="task-form" data-v3-form="apk-local-preflight" novalidate>' +
          '<div class="task-field v3-dropzone"><label for="apk-local-file">' + esc(t('选择本地 .apk 文件上传并预检', 'Select Local .apk File to Upload & Preflight')) + '</label>' +
          '<input id="apk-local-file" name="apk_file" data-v3-apk-file="1" type="file" accept=".apk"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button primary" data-v3-action="apk-local-upload"' + (ed ? '' : ' disabled') + '>' + esc(t('上传并预检 .apk', 'Upload & Preflight .apk')) + '</button>' +
          (local.apkLocalPreflight && local.apkLocalPreflight.ok && local.apkLocalFile
            ? '<button type="button" class="button" data-v3-action="apk-local-install"' + (ed ? '' : ' disabled') + '>' + esc(t('确认写入安装此 .apk', 'Confirm & Install .apk')) + '</button>'
            : '') +
          '</div></div></form>' +
          (local.apkLocalPreflight
            ? '<p class="feedback show ' + (local.apkLocalPreflight.ok ? 'ok' : 'fail') + '" role="status"><span>' + esc(local.apkLocalPreflight.text) + '</span></p>'
            : '') +
          '</section>';

        return html;
      });
    }

    function renderInstalled() {
      var plug = live.plugins || {};
      var apkData = live.apk || {};
      var installedPkgs = Array.isArray(apkData.installed) ? apkData.installed :
        (Array.isArray(plug.installed) ? plug.installed : []);
      var daemons = Array.isArray(plug.daemons) ? plug.daemons : [];
      var luciApps = Array.isArray(plug.luci_apps) ? plug.luci_apps : [];
      var installedMap = {};
      installedPkgs.forEach(function (it) {
        var nm = typeof it === 'string' ? it : (it.name || it.pkg || '');
        if (nm) installedMap[nm] = it;
      });
      var plugCatalogMap = {};
      (((plug.catalog) || (v3.plugins && v3.plugins.catalog) || [])).forEach(function (item) {
        if (item && item.id) plugCatalogMap[item.id] = item;
      });
      var q = String((v3.installed && v3.installed.filter) || '').trim().toLowerCase();
      var shownPkgs = installedPkgs.filter(function (it) {
        var nm = typeof it === 'string' ? it : (it.name || it.pkg || '');
        return !q || nm.toLowerCase().indexOf(q) >= 0;
      });
      var installedCurated = CURATED_STORE_CATALOG.filter(function (p) { return isInstalledCuratedPkg(p, installedMap, plugCatalogMap); });
      var ed = isEditable();

      return pageWrap('installed', function () {
        var html = '';
        if (luciSandbox && typeof luciSandbox.renderCard === 'function') {
          html += luciSandbox.renderCard(!!(v3.installed && v3.installed.luciOpen), ed, luciApps);
        }

        html += '<div class="grid-cards">';
        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('设备真实已安装 APK 清单 (/lib/apk/db/installed)', 'Real Installed APK Inventory (/lib/apk/db/installed)')) + '</h2>' +
          '<p class="hint">' + esc(t('实时读取设备上已部署软件与内核锁定底座', 'Live readout of installed OpenWrt 25.12.6 packages')) + '</p></div>' +
          badgeHtml('ok', String(installedPkgs.length) + ' ' + t('个包', 'pkgs')) + '</div>' +
          '<div class="task-field"><label for="inst-pkg-filter">' + esc(t('过滤已安装包名', 'Filter Installed Packages')) + '</label>' +
          '<input id="inst-pkg-filter" type="search" data-v3-input="installed-filter" value="' + esc((v3.installed && v3.installed.filter) || '') + '" placeholder="' + esc(t('输入关键字筛选，如 u60 / apk / nftables', 'Filter e.g. u60 / apk / nftables')) + '"/></div>' +
          '<dl class="info-list" style="max-height:280px;overflow:auto;">';
        if (shownPkgs.length) {
          var sortedPkgs = shownPkgs.filter(function (it) { return Boolean(it && it.user_installed === true); })
            .concat(shownPkgs.filter(function (it) { return !Boolean(it && it.user_installed === true); }));
          sortedPkgs.slice(0, 250).forEach(function (it) {
            var nm = typeof it === 'string' ? it : (it.name || it.pkg || '--');
            var vr = typeof it === 'string' ? '' : (it.version || it.ver || '');
            var isUserPkg = Boolean(it && it.user_installed === true);
            var rmBtn = isUserPkg
              ? ' <button type="button" class="text-button danger-text" data-v3-action="pkg-uninstall" data-pkg="' + esc(nm) + '" data-installed="1" data-protected="0"' + (ed ? '' : ' disabled') + '>' + esc(t('卸载', 'Uninstall')) + '</button>'
              : '';
            html += kvRowHtml('<span class="v3-mono">' + esc(nm) + '</span>', '<span class="v3-mono">' + esc(vr || t('已安装', 'installed')) + '</span>' + rmBtn);
          });
          if (sortedPkgs.length > 250) {
            html += '<div><dt>...</dt><dd>' + esc(t('仅显示前 250 项，共 ', 'Showing first 250 of ') + sortedPkgs.length + t(' 项', ' packages')) + '</dd></div>';
          }
        } else {
          html += '<div><dt>—</dt><dd>' + esc(t('未匹配到已安装的软件包。', 'No installed packages match current filter.')) + '</dd></div>';
        }
        html += '</dl></section>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('已装插件快捷控制与核心守护进程', 'Installed Plugin Controls & Core Daemons')) + '</h2>' +
          '<p class="hint">' + esc(t('已安装生态套件挂载原生控制与 LuCI 同源沙盒入口，支持一键启停与卸载', 'Installed curated plugins mount native controls, shellless LuCI entries, toggle and uninstall actions')) + '</p></div></div>';
        if (daemons.length) {
          html += '<dl class="info-list">';
          daemons.forEach(function (dm) {
            html += kvRowHtml('<span class="v3-mono">' + esc(dm.name || dm.id) + '</span>',
              badgeHtml(dm.running ? 'ok' : 'warn', dm.running ? t('运行中', 'Running') : t('未运行', 'Stopped')));
          });
          html += '</dl>';
        }
        html += '<div class="v3-pkg-grid">';
        if (installedCurated.length) {
          installedCurated.forEach(function (pkg) {
            var isImei = (pkg.id === 'mu5250-imei-repair');
            var canToggle = (pkg.id === 'mu5250-adblock' || pkg.id === 'mu5250-mihomo' || pkg.id === 'mu5250-openclash-meta' || pkg.id === 'mu5250-tailscale' || pkg.id === 'mu5250-lucky' || pkg.id === 'mu5250-ttyd');
            html += '<article class="v3-inset v3-pkg-card">' +
              '<div class="v3-card-head"><div><h3>' + esc(t(pkg.nameZh, pkg.nameEn)) + '</h3>' +
              '<p class="v3-mono hint">' + esc(pkg.pkg + ' · ' + pkg.ver) + '</p></div>' +
              badgeHtml('ok', t('已安装', 'Installed')) + '</div>' +
              '<p>' + esc(t(pkg.descZh, pkg.descEn)) + '</p>' +
              '<div class="v3-inline-actions">' +
              (isImei
                ? '<button type="button" class="button primary" data-v3-action="imei-restore-factory"' + (ed ? '' : ' disabled') + '>' + esc(t('一键恢复本机出厂 IMEI', 'One-Click Factory IMEI Restore')) + '</button>'
                : (canToggle
                  ? '<button type="button" class="button primary" data-v3-action="plugin-quick-toggle" data-pkg="' + esc(pkg.pkg) + '"' + (ed ? '' : ' disabled') + '>' + esc(t('切换启用状态', 'Toggle Service')) + '</button>'
                  : '')) +
              '<button type="button" class="button danger-outline" data-v3-action="pkg-uninstall" data-pkg="' + esc(pkg.pkg) + '"' + (ed ? '' : ' disabled') + '>' + esc(t('卸载', 'Uninstall')) + '</button>' +
              '<button type="button" class="text-button" data-v3-action="pkg-log" data-id="' + esc(pkg.id) + '">' + esc(t('运行日志', 'Log')) + '</button>' +
              '</div></article>';
          });
        } else {
          html += '<article class="v3-inset v3-pkg-card">' +
            '<div class="v3-card-head"><div><h3>' + esc(t('尚未安装可选生态插件', 'No Optional Plugins Installed Yet')) + '</h3></div>' +
            badgeHtml('neutral', t('按需安装', 'On Demand')) + '</div>' +
            '<p>' + esc(t('可前往 #store 从 ECDSA P-256 精选源或本地 .apk 安装，安装后自动挂接同源控制与 LuCI 入口。', 'Install signed curated suites or local .apk packages from #store; controls and LuCI entries mount automatically.')) + '</p>' +
            '<div class="v3-inline-actions"><button type="button" class="button primary" data-v3-action="goto-store">' + esc(t('前往 #store 插件商店', 'Open #store')) + '</button></div>' +
            '</article>';
        }
        html += '</div>' + feedbackSlotHtml('v3:installed') + '</section>';
        html += '</div>';
        return html;
      });
    }

    function renderSources() {
      var src = live.sources || live.apkSources || {};
      var mirrors = Array.isArray(src.mirrors) && src.mirrors.length ? src.mirrors : TIER2_MIRRORS;
      var activeMirror = String(src.active_mirror || src.mirror || TIER2_MIRRORS[0].url);
      var tier1Info = (src.tier1 && typeof src.tier1 === 'object') ? src.tier1 : {};
      var tier1Sha = String(tier1Info.pubkey_sha256 || '');
      var tier1DefaultUrl = String(tier1Info.default_url || '');
      var tier1Url = String(tier1Info.url || tier1DefaultUrl || '');
      var tier1Custom = typeof tier1Info.custom === 'boolean'
        ? tier1Info.custom
        : Boolean(tier1Url && tier1DefaultUrl && tier1Url !== tier1DefaultUrl);
      var customFeeds = Array.isArray(src.custom_feeds) ? src.custom_feeds :
        (Array.isArray(src.sources) ? src.sources.filter(function (f) { return f && (f.tier === 3 || f.custom || f.removable); }) : []);
      var lockInfo = local.kernelLockResult || src.kernel_lock || {};
      var ed = isEditable();

      return pageWrap('sources', function () {
        var html = '<div class="grid-cards">';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('Tier 1 精选签名源 & Tier 2 国内官方镜像', 'Tier 1 Pinned ECDSA & Tier 2 CN Mirrors')) + '</h2>' +
          '<p class="hint">' + esc(t('精选套件强制 ECDSA P-256 验签；标准包走高速镜像加速', 'Curated plugins enforce ECDSA P-256; standard APKs use selected mirror')) + '</p></div>' +
          badgeHtml('ok', t('Tier 1 已钉扎', 'Tier 1 Pinned')) + '</div>' +
          '<dl class="info-list">' +
          kvRowHtml(t('Tier 1 精选生态源', 'Tier 1 Curated Feed'), badgeHtml(tier1Info.cached ? 'ok' : (tier1Custom ? 'neutral' : 'warn'), tier1Info.cached ? t('ECDSA P-256 已同步', 'ECDSA P-256 Synced') : (tier1Custom ? t('自定义源 · 待同步', 'Custom · Unsynced') : t('公网源待发布 · 可配自有源', 'Default Pending · Customizable')))) +
          kvRowHtml(t('Tier 1 源地址', 'Tier 1 URL'), '<span class="v3-mono">' + esc(tier1Url || t('由设备端点配置提供', 'Configured by device endpoint')) + '</span>') +
          kvRowHtml(t('Tier 1 钉扎公钥指纹', 'Pinned Pubkey SHA-256'), '<span class="v3-mono">' + esc(tier1Sha || t('已嵌入固件公钥锚点', 'Embedded pubkey trust anchor')) + '</span>') +
          kvRowHtml(t('当前 Tier 2 镜像节点', 'Active Tier 2 Mirror'), '<span class="v3-mono">' + esc(activeMirror) + '</span>') +
          '</dl>' +
          '<form class="task-form" data-v3-form="sources-tier1" novalidate>' +
          '<div class="task-field"><label for="src-tier1-url">' + esc(t('Tier 1 精选签名源地址（须为 HTTPS，强制 ECDSA P-256 验签）', 'Tier 1 Curated Feed URL (HTTPS required, ECDSA P-256 verified)')) + '</label>' +
          '<input id="src-tier1-url" name="tier1_url" type="url" value="' + esc(tier1Url) + '" placeholder="https://feed.luoran.cc/mu5250/v1"' + (ed ? '' : ' disabled') + '/></div>' +
          feedbackSlotHtml('v3:sources_tier1', 'v3-sources_tier1') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="sources-tier1-reset"' + (ed ? '' : ' disabled') + '>' + esc(t('恢复默认精选源', 'Reset Tier 1 Default')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存 Tier 1 源地址', 'Save Tier 1 URL')) + '</button>' +
          '</div></div></form>' +
          '<form class="task-form" data-v3-form="sources-mirror" novalidate>' +
          '<div class="task-field"><label for="src-mirror-sel">' + esc(t('选择 OpenWrt 25.12.6 官方/国内镜像', 'Select OpenWrt 25.12.6 Mirror')) + '</label>' +
          '<select id="src-mirror-sel" class="pref-select" name="mirror"' + (ed ? '' : ' disabled') + '>';
        mirrors.forEach(function (m) {
          var val = m.url || m.id || m.name || '';
          var label = m.label || t(m.nameZh || m.zh || m.name || val, m.nameEn || m.en || m.name || val);
          html += '<option value="' + esc(val) + '"' + (activeMirror === val ? ' selected' : '') + '>' + esc(label + (val.indexOf('https://') === 0 ? ' (' + val + ')' : '')) + '</option>';
        });
        html += '</select></div>' +
          feedbackSlotHtml('v3:sources_mirror', 'v3-sources_mirror') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="apk-mirror-speed"' + (ed ? '' : ' disabled') + '>' + esc(t('全部镜像延迟测速', 'Benchmark Mirrors')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存镜像源选择', 'Save Mirror')) + '</button>' +
          '</div></div></form>';
        if (local.mirrorSpeedResults && local.mirrorSpeedResults.length) {
          html += '<dl class="info-list">';
          local.mirrorSpeedResults.forEach(function (r) {
            html += kvRowHtml('<span class="v3-mono">' + esc(r.label) + '</span>', '<span class="v3-mono">' + esc(r.detail) + '</span>');
          });
          html += '</dl>';
        }
        html += '</section>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('Tier 3 自定义第三方源 & 内核锁定核验', 'Tier 3 Custom Feeds & Kernel Lock Guard')) + '</h2>' +
          '<p class="hint">' + esc(t('仅允许 HTTPS 地址；kmod-* 包受 mu5250-kernel-lock 强约束防变砖', 'HTTPS required; mu5250-kernel-lock blocks mismatched kmod-* packages')) + '</p></div></div>' +
          '<div class="apn-list">';
        if (customFeeds.length) {
          customFeeds.forEach(function (cf) {
            html += '<div class="apn-item"><div><strong class="v3-mono">' + esc(cf.name || cf.id) + '</strong><p class="v3-mono">' + esc(cf.url || '') + '</p></div>' +
              '<button type="button" class="text-button danger-text" data-v3-action="custom-feed-del" data-id="' + esc(cf.id || cf.name) + '"' + (ed ? '' : ' disabled') + '>' + esc(t('删除', 'Delete')) + '</button></div>';
          });
        } else {
          html += '<div class="apn-item"><div><span>' + esc(t('尚未添加 Tier 3 自定义源。', 'No Tier 3 custom feeds configured.')) + '</span></div>' +
            '<button type="button" class="text-button" data-v3-action="custom-feed-del" data-id="" disabled>' + esc(t('删除', 'Delete')) + '</button></div>';
        }
        html += '</div>' +
          '<form class="task-form" data-v3-form="custom-feed" novalidate>' +
          '<div class="task-field-grid">' +
          '<div class="task-field"><label for="cf-name">' + esc(t('源名称 (字母/数字/短横线)', 'Feed Name (alphanumeric/dash)')) + '</label>' +
          '<input id="cf-name" name="name" type="text" required pattern="[A-Za-z0-9_-]{2,32}" placeholder="my-custom-feed"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field"><label for="cf-url">' + esc(t('HTTPS 仓库地址', 'HTTPS Feed URL')) + '</label>' +
          '<input id="cf-url" name="url" type="url" required placeholder="https://repo.example.invalid/' + esc(getLiveArch()) + '"' + (ed ? '' : ' disabled') + '/></div>' +
          '</div>' +
          feedbackSlotHtml('v3:sources_custom', 'v3-sources_custom') +
          '<div class="task-form-footer"><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="test-kernel-lock">' + esc(t('验证 mu5250-kernel-lock', 'Verify Kernel Lock')) + '</button>' +
          '<button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('添加 Tier 3 软件源', 'Add Custom Feed')) + '</button>' +
          '</div></div></form>';
        if (lockInfo && (lockInfo.log || lockInfo.kernel_uname || lockInfo.lock_active != null)) {
          html += '<pre class="v3-mini-pre">' +
            esc(lockInfo.log || ('kernel=' + (lockInfo.kernel_uname || getLiveKernelUname()) + ' lock_active=' + String(lockInfo.lock_active !== false))) + '</pre>';
        }
        html += '</section>';
        html += '</div>';
        return html;
      });
    }

    // -------------------------------------------------------------------------
    // Page 12: #appearance, #account
    // -------------------------------------------------------------------------
    function renderAppearance() {
      var prefs = live.prefs || v3.prefs || {};
      var theme = String(state.theme || prefs.theme || 'light');
      var matRaw = String(state.material || prefs.material || 'B');
      var accent = String((v3.prefs && v3.prefs.accent) || prefs.accent || state.accent || 'graphite');
      var lang = String(state.locale || prefs.lang || 'zh-CN');
      var units = String(state.units || (v3.prefs && v3.prefs.units) || prefs.units || 'decimal');
      var reduced = prefs.reduced != null ? !!prefs.reduced : swOn('v3:pref_reduced', false);
      var syncScr = prefs.sync_screen != null ? !!prefs.sync_screen : swOn('v3:pref_sync_scr', true);
      var ed = isEditable();

      return pageWrap('appearance', function () {
        var html = '<div class="grid-cards">';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('正交三轴外观、材质与强调色调', 'Orthogonal Theme, Material & Accent Palette')) + '</h2>' +
          '<p class="hint">' + esc(t('单源 PINN 令牌驱动 Web 与 320×480 小屏保持 zero-drift 一致性', 'Single-source PINN tokens keep Web and 320×480 display consistent')) + '</p></div></div>' +
          '<div class="task-field-grid v3-appearance-axes">' +
          '<div class="task-field"><label>' + esc(t('明暗主题模式', 'Color Theme')) + '</label>' +
          '<div class="segmented" role="group" aria-label="' + esc(t('明暗主题', 'Color Theme')) + '">' +
          '<button type="button" data-v3-action="pref-theme" data-theme="light" aria-pressed="' + (theme === 'light' ? 'true' : 'false') + '">' + esc(t('晴朗浅色 (Light)', 'Light')) + '</button>' +
          '<button type="button" data-v3-action="pref-theme" data-theme="dark" aria-pressed="' + (theme === 'dark' ? 'true' : 'false') + '">' + esc(t('夜间深色 (Dark)', 'Dark')) + '</button>' +
          '</div></div>' +
          '<div class="task-field"><label>' + esc(t('表面材质规范', 'Surface Material')) + '</label>' +
          '<div class="segmented" role="group" aria-label="' + esc(t('界面材质', 'Surface Material')) + '">';
        MATERIAL_OPTIONS.forEach(function (m) {
          var active = (matRaw === m.mat || matRaw === m.style);
          html += '<button type="button" data-v3-action="pref-material" data-mat="' + esc(m.mat) + '" data-material="' + esc(m.style) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
            esc(t(m.zh, m.en)) + '</button>';
        });
        html += '</div></div></div>' +
          '<div class="task-field"><label>' + esc(t('强调色调板 (4 选 1)', 'Accent Color Palette')) + '</label>' +
          '<div class="segmented v3-seg-wrap" role="group" aria-label="' + esc(t('强调色选择', 'Accent Palette')) + '">';
        ACCENT_OPTIONS.forEach(function (pal) {
          var isCur = accent === pal.id;
          html += '<button type="button" data-v3-action="pref-accent" data-accent="' + esc(pal.id) + '" aria-pressed="' + (isCur ? 'true' : 'false') + '">' +
            '<span class="v3-swatch-dot" data-accent-swatch="' + esc(pal.id) + '" aria-hidden="true"></span> ' +
            esc(t(pal.labelZh, pal.labelEn)) + '</button>';
        });
        html += '</div></div>' +
          feedbackSlotHtml('v3:prefs') +
          '</section>';

        html += '<section class="panel glass content-surface switch-card">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('语言区域、计量单位与动效同步', 'Language, Units & Screen Sync')) + '</h2>' +
          '<p class="hint">' + esc(t('所有偏好即时生效并持久化至设备 /etc/pinn', 'Applied immediately and persisted to device storage')) + '</p></div></div>' +
          '<div class="task-field-grid v3-appearance-axes">' +
          '<div class="task-field"><label>' + esc(t('界面显示语言', 'Display Language')) + '</label>' +
          '<div class="segmented" role="group" aria-label="' + esc(t('界面语言', 'Display Language')) + '">' +
          '<button type="button" data-v3-action="pref-locale" data-loc="zh-CN" aria-pressed="' + (lang === 'zh-CN' ? 'true' : 'false') + '">' + esc(t('简体中文', 'Chinese (zh-CN)')) + '</button>' +
          '<button type="button" data-v3-action="pref-locale" data-loc="en" aria-pressed="' + (lang === 'en' ? 'true' : 'false') + '">English</button>' +
          '</div></div>' +
          '<div class="task-field"><label>' + esc(t('流量与存储单位制', 'Traffic & Storage Units')) + '</label>' +
          '<div class="segmented" role="group" aria-label="' + esc(t('单位制', 'Units')) + '">' +
          '<button type="button" data-v3-action="pref-units" data-units="decimal" aria-pressed="' + (units === 'decimal' ? 'true' : 'false') + '">' + esc(t('十进制 SI (Mbps/GB)', 'Decimal SI')) + '</button>' +
          '<button type="button" data-v3-action="pref-units" data-units="binary" aria-pressed="' + (units === 'binary' ? 'true' : 'false') + '">' + esc(t('二进制 IEC (MiB/GiB)', 'Binary IEC')) + '</button>' +
          '</div></div></div>' +
          '<div class="switch-row"><div><strong>' + esc(t('减弱动画效果 (Reduced Motion)', 'Reduce Motion')) + '</strong>' +
          '<p class="hint">' + esc(t('禁用非必要过渡动画，适配无障碍与低功耗浏览', 'Disables non-essential transitions for accessibility')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:pref_reduced', on: reduced, label: t('减弱动画效果', 'Reduce Motion'), disabled: !ed, describedBy: 'fb-pref-red' }) + '</div>' +
          feedbackSlotHtml('v3:pref_reduced', 'fb-pref-red') +
          '<div class="switch-row"><div><strong>' + esc(t('将主题与强调色同步至 320×480 小屏', 'Sync Theme & Accent to 320×480 Screen')) + '</strong>' +
          '<p class="hint">' + esc(t('Web 修改明暗主题、材质或强调色时同步下发小屏端', 'Mirrors Web theme, material, and accent palette to the device screen')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:pref_sync_scr', on: syncScr, label: t('同步主题至小屏', 'Sync Theme to Screen'), disabled: !ed, describedBy: 'fb-pref-scr' }) + '</div>' +
          feedbackSlotHtml('v3:pref_sync_scr', 'fb-pref-scr') +
          '</section>';
        html += '</div>';
        return html;
      });
    }

    function renderFingerprintField(field, fpMasked, lZh, lEn) {
      var rev = api && api.getRevealedSecret ? api.getRevealedSecret(field) : undefined;
      if (rev === '') {
        return '<span class="v3-masked"><code class="v3-mono" data-user>' + esc(t('未配置或不可用', 'Not configured')) + '</code>' +
          '<button type="button" class="icon-button v3-mask-btn" data-prod-mask="' + esc(field) + '" aria-pressed="true" aria-label="' + esc(t(lZh, lEn)) + '">' +
          icon('eyeOff') + '</button></span>';
      }
      return maskedValue(field, '', fpMasked || t('未配置或不可用', 'Not configured'), lZh, lEn);
    }

    function renderAccount() {
      var acc = live.account || {};
      var ttl = Number(acc.session_ttl_sec != null ? acc.session_ttl_sec : (acc.session_timeout != null ? acc.session_timeout : 86400));
      var sshPort = Number(acc.ssh_port != null ? acc.ssh_port : 22);
      var sshPw = acc.ssh_password_auth != null ? !!acc.ssh_password_auth : swOn('v3:ssh_pw', false);
      var hostKeys = acc.host_keys_masked || {};
      var fp22 = hostKeys.primary_22 || acc.ssh_fp_22 || '';
      var fp2222 = hostKeys.rescue_2222 || acc.ssh_fp_2222 || '';
      var keys = Array.isArray(acc.ssh_keys) ? acc.ssh_keys : (Array.isArray(live.sshKeys) ? live.sshKeys : []);
      var ed = isEditable();

      return pageWrap('account', function () {
        var html = '<div class="grid-cards">';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('管理员密码与 Web 会话安全', 'Root Password & Web Session Policy')) + '</h2>' +
          '<p class="hint">' + esc(t('基于系统 shadow 哈希校验；修改密码后自动吊销其余非本机会话', 'Verified via shadow hash; changing password revokes other sessions')) + '</p></div></div>' +
          '<div class="task-field"><label for="acc-sess-ttl">' + esc(t('Web 会话自动过期时间 (Session TTL)', 'Web Session Timeout')) + '</label>' +
          '<select id="acc-sess-ttl" class="pref-select" data-v3-select="account-sess-ttl"' + (ed ? '' : ' disabled') + '>' +
          '<option value="900"' + (ttl === 900 ? ' selected' : '') + '>15 min</option>' +
          '<option value="1800"' + (ttl === 1800 ? ' selected' : '') + '>30 min</option>' +
          '<option value="3600"' + (ttl === 3600 ? ' selected' : '') + '>1 h</option>' +
          '<option value="14400"' + (ttl === 14400 ? ' selected' : '') + '>4 h</option>' +
          '<option value="86400"' + (ttl === 86400 ? ' selected' : '') + '>24 h</option>' +
          '</select></div>' +
          '<form class="task-form" data-v3-form="root-password" novalidate>' +
          '<div class="task-field"><label for="acc-cur-pw">' + esc(t('当前管理员密码', 'Current Password')) + '</label>' +
          '<input id="acc-cur-pw" name="current_password" type="password" required autocomplete="current-password"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field-grid">' +
          '<div class="task-field"><label for="acc-new-pw">' + esc(t('新密码（至少 8 位）', 'New Password (min 8 chars)')) + '</label>' +
          '<input id="acc-new-pw" name="new_password" type="password" required minlength="8" autocomplete="new-password"' + (ed ? '' : ' disabled') + '/></div>' +
          '<div class="task-field"><label for="acc-cfm-pw">' + esc(t('确认新密码', 'Confirm New Password')) + '</label>' +
          '<input id="acc-cfm-pw" name="confirm_password" type="password" required minlength="8" autocomplete="new-password"' + (ed ? '' : ' disabled') + '/></div></div>' +
          feedbackSlotHtml('v3:account_pw') +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('修改管理员密码', 'Update Root Password')) + '</button></div>' +
          '</form></section>';

        html += '<section class="panel glass content-surface switch-card">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('SSH 服务端口与主机密钥指纹核验', 'SSH Service Port & Host Key Fingerprints')) + '</h2>' +
          '<p class="hint">' + esc(t('主服务端口禁止与救援 :2222 / HTTP :80 / HTTPS :443 冲突', 'Primary SSH port cannot conflict with :2222 rescue, :80, or :443')) + '</p></div></div>' +
          '<div class="switch-row"><div><strong>' + esc(t('允许主 SSH (:22) 密码登录', 'Allow Password Auth on Primary SSH')) + '</strong>' +
          '<p class="hint">' + esc(t('推荐保持关闭并仅使用公钥；救援 :2222 始终强制密钥认证', 'Recommended OFF; :2222 rescue channel always enforces key-only auth')) + '</p></div>' +
          renderSwitchHtml({ key: 'v3:ssh_pw', on: sshPw, label: t('允许主 SSH 密码登录', 'Allow SSH Password Auth'), disabled: !ed, describedBy: 'fb-ssh-pw' }) + '</div>' +
          feedbackSlotHtml('v3:ssh_pw', 'fb-ssh-pw') +
          '<form class="task-form" data-v3-form="ssh-port" novalidate>' +
          '<div class="task-field"><label for="acc-ssh-port">' + esc(t('主 Dropbear SSH 端口 (22–65535)', 'Primary Dropbear SSH Port (22–65535)')) + '</label>' +
          '<input id="acc-ssh-port" name="ssh_port" type="number" min="22" max="65535" value="' + esc(String(sshPort)) + '" required' + (ed ? '' : ' disabled') + '/></div>' +
          feedbackSlotHtml('v3:account_ssh') +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('保存 SSH 端口', 'Save SSH Port')) + '</button></div>' +
          '</form>' +
          '<dl class="info-list">' +
          kvRowHtml(t('主 SSH (:22) 主机指纹', 'Primary (:22) Host Fingerprint'), renderFingerprintField('ssh_fp_22', fp22, '显示 :22 指纹', 'Reveal :22 FP')) +
          kvRowHtml(t('救援 SSH (:2222) 主机指纹', 'Rescue (:2222) Host Fingerprint'), renderFingerprintField('ssh_fp_2222', fp2222, '显示 :2222 指纹', 'Reveal :2222 FP')) +
          '</dl></section>';
        html += '</div>';

        html += '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + esc(t('SSH 公钥授权列表 (authorized_keys)', 'SSH Authorized Public Keys')) + '</h2>' +
          '<p class="hint">' + esc(t('宿主机 :2222 救援公钥受系统级锁保护，严禁从 Web 界面移除', 'Host :2222 rescue key is protected and cannot be deleted from Web UI')) + '</p></div>' +
          badgeHtml('ok', String(keys.length) + ' ' + t('把公钥', 'keys')) + '</div>' +
          '<div class="apn-list">';
        if (keys.length) {
          keys.forEach(function (k, idx) {
            var kid = k.index != null ? String(k.index) : (k.id != null ? String(k.id) : String(idx));
            var isRescue = !!(k.is_rescue || k.rescueProtected || k.protected);
            var keyMeta = [k.key_type || k.type || '', k.fingerprint_hint || k.fingerprint || k.fp || ''].filter(Boolean).join(' · ');
            html += '<div class="apn-item"><div><strong class="v3-mono">' + esc(k.comment || ('key-' + kid)) + '</strong>' +
              (isRescue ? ' ' + badgeHtml('ok', t(':2222 救援保护', ':2222 Rescue Protected')) : '') +
              '<p class="v3-mono">' + esc(keyMeta || '--') + '</p></div>' +
              '<button type="button" class="text-button danger-text" data-v3-action="ssh-key-del" data-id="' + esc(kid) + '"' + (!ed || isRescue ? ' disabled' : '') + '>' +
              esc(isRescue ? t('受保护', 'Protected') : t('移除', 'Remove')) + '</button></div>';
          });
        } else {
          html += '<p class="hint">' + esc(t('暂无已读取的 SSH 公钥。', 'No SSH public keys listed yet.')) + '</p>';
        }
        html += '</div>' +
          '<form class="task-form" data-v3-form="ssh-key-add" novalidate>' +
          '<div class="task-field"><label for="v3-ssh-pub">' + esc(t('新增 OpenSSH 公钥 (ssh-ed25519 / ecdsa / ssh-rsa)', 'Add OpenSSH Public Key')) + '</label>' +
          '<textarea id="v3-ssh-pub" class="v3-mono" name="public_key" rows="2" placeholder="ssh-ed25519 AAAA... user@host" required' + (ed ? '' : ' disabled') + '></textarea></div>' +
          feedbackSlotHtml('v3:account_keys') +
          '<div class="task-form-footer"><button type="submit" class="button primary"' + (ed ? '' : ' disabled') + '>' + esc(t('添加 SSH 公钥', 'Add SSH Public Key')) + '</button></div>' +
          '</form></section>';
        return html;
      });
    }

    function hasScene(scene) {
      return SYSTEM_SCENES.indexOf(scene) >= 0;
    }

    function ownsSwitch(key) {
      return !!OWNED_SWITCHES[key];
    }

    function render(scene) {
      switch (scene) {
        case 'screen': return renderScreen();
        case 'update': return renderUpdate();
        case 'boot': return renderBoot();
        case 'backup': return renderBackup();
        case 'store': return renderStore();
        case 'installed': return renderInstalled();
        case 'sources': return renderSources();
        case 'appearance': return renderAppearance();
        case 'account': return renderAccount();
        default: return '';
      }
    }

    // -------------------------------------------------------------------------
    // Switch Handling
    // -------------------------------------------------------------------------
    async function handleSwitch(key) {
      if (!OWNED_SWITCHES[key]) return false;
      var cur = swOn(key, false);
      var next = !cur;

      async function commit(action, payload, onApplied) {
        if (ui && typeof ui.commitSwitch === 'function') {
          return ui.commitSwitch(key, action, payload, {
            onSuccess: function (res) {
              if (onApplied) onApplied(res);
            }
          });
        }
        setSw(key, next);
        refresh();
        var r = await api.post(action, payload);
        if (!r || !r.ok) {
          setSw(key, cur);
          toast(t('操作失败，已回退开关状态', 'Operation failed; switch reverted'));
          refresh();
          return true;
        }
        if (onApplied) onApplied(r.data);
        refresh();
        return true;
      }

      if (key === 'v3:scr_pin' || key === 'v3:scr_p' || key === 'v3:scr_dt2w') {
        if (key === 'v3:scr_pin' && next && !(live.screen && live.screen.pin_configured)) {
          setFb('v3:scr_pin', 'danger', t('请先设置有效 4 位数字 PIN（不可为 0000）后再开启屏幕锁。', 'Set a valid 4-digit PIN (not 0000) before enabling screen lock.'));
          return true;
        }
        var scrPayload = key === 'v3:scr_pin'
          ? { lock_enabled: next }
          : (key === 'v3:scr_p' ? { pluginHubEnabled: next, plugin_hub_enabled: next } : { dt2w: next });
        await commit('screen_set', scrPayload, function (d) {
          live.screen = Object.assign({}, live.screen || {}, (d && d.screen) || d || {}, scrPayload);
          markSectionSaved('screen', d);
          afterScreenMutated();
        });
        return true;
      }
      if (key === 'v3:ota_auto') {
        await commit('ota_set', { auto_check: next }, function (d) {
          live.ota = Object.assign({}, live.ota || {}, (d && d.ota) || d || {}, { auto_check: next });
          markSectionSaved('update', d);
        });
        return true;
      }
      if (key === 'v3:pref_reduced' || key === 'v3:pref_sync_scr') {
        var prPayload = key === 'v3:pref_reduced' ? { reduced: next } : { sync_screen: next };
        await commit('prefs_set', prPayload, function (d) {
          live.prefs = Object.assign({}, live.prefs || {}, (d && d.prefs) || d || {}, prPayload);
          applyPreferences(live.prefs, { fromRemote: false });
          syncScreenFrame();
        });
        return true;
      }
      if (key === 'v3:ssh_pw') {
        await commit('account_ssh_set', { ssh_password_auth: next }, function (d) {
          live.account = Object.assign({}, live.account || {}, (d && d.account) || d || {}, { ssh_password_auth: next });
          markSectionSaved('account', d);
        });
        return true;
      }
      return false;
    }

    // -------------------------------------------------------------------------
    // Click Actions ([data-v3-action])
    // -------------------------------------------------------------------------
    async function runLocalApkPreflight(form, triggerBtn) {
      var af = form ? form.querySelector('input[data-v3-apk-file], input[type="file"]') : document.querySelector('input[data-v3-apk-file]');
      var fApk = af && af.files && af.files[0];
      if (!fApk) {
        setFb('v3:store', 'warn', t('请先选择一个 .apk 软件包文件。', 'Please select a .apk file first.'));
        return;
      }
      var liveArch = getLiveArch();
      local.apkLocalFile = fApk;
      var btn = triggerBtn || (form && form.querySelector('[data-v3-action="apk-local-upload"], button[type="submit"]'));
      await withBusy(btn, '上传预检…', 'Uploading…', async function () {
        var rPre = await api.uploadApk('apk_local_preflight', fApk, { arch: liveArch });
        if (rPre && rPre.ok && rPre.data) {
          local.apkLocalPreflight = {
            ok: rPre.data.allowed !== false && rPre.data.compatible !== false,
            text: rPre.data.message || t('预检通过：' + (rPre.data.pkgname || fApk.name) + ' 架构匹配 ' + (rPre.data.arch || liveArch) + ' 且通过 mu5250-kernel-lock。', 'Preflight passed: ' + (rPre.data.pkgname || fApk.name) + ' matches ' + (rPre.data.arch || liveArch) + ' and mu5250-kernel-lock.')
          };
        } else {
          local.apkLocalPreflight = {
            ok: false,
            text: (rPre && ((rPre.data && (rPre.data.detail || rPre.data.error)) || rPre.error)) || t('本地 .apk 预检未通过，已拦截高危内核/架构不匹配包。', 'Local .apk preflight rejected incompatible package.')
          };
          if (typeof toast === 'function') toast(local.apkLocalPreflight.text);
        }
        refresh();
      });
    }

    function openImeiComplianceModal() {
      var apkList = Array.isArray((live.apk && live.apk.installed)) ? live.apk.installed : [];
      var plugList = Array.isArray((live.plugins && live.plugins.installed)) ? live.plugins.installed : [];
      var imeiInst = apkList.concat(plugList).some(function (it) {
        return (typeof it === 'string' ? it : (it && (it.name || it.id || it.pkg))) === 'mu5250-imei-repair';
      });
      var body = '<div class="v3-stack">' +
        '<p>' + esc(t('1) 基础固件严禁包含任何改码逻辑且默认绝不安装；2) 仅限授权维修与合规恢复设备原始标识，严禁非法篡改通信设备标识；3) 任何操作前自动备份并 SHA-256 校验出厂 NV 550；4) 强制 15 位 Luhn 校验并提供一键恢复本机出厂标识。', '1) Zero IMEI modification exists in base firmware and this plugin is NOT installed by default; 2) Authorized hardware repair only—tampering is strictly prohibited; 3) Auto-backs up factory NV 550 with SHA-256 before writes; 4) Enforces 15-digit Luhn checksum and one-click factory restore.')) + '</p>' +
        '<label class="switch-row"><input id="v3-imei-disclaimer-chk" type="checkbox"/> <span>' + esc(t('我已阅读并承诺严格遵守上述法律合规与安全规范', 'I have read and agree to strictly comply with these legal and safety terms')) + '</span></label>' +
        '</div>';
      var footer = '<div class="footer-actions">' +
        '<button type="button" class="button" data-close>' + esc(t('取消', 'Cancel')) + '</button>' +
        (imeiInst
          ? '<button type="button" class="button primary" data-v3-action="imei-ack-and-restore" disabled>' + esc(t('签署声明并恢复出厂 IMEI', 'Acknowledge & Restore Factory IMEI')) + '</button>'
          : '<button type="button" class="button primary" data-v3-action="imei-confirm-install" disabled>' + esc(t('确认并合规安装', 'Agree & Install')) + '</button>') +
        '</div>';
      showDialog('imei-compliance', esc(t('可选合规插件「IMEI 查询与修复」法律声明门禁', 'IMEI Repair Plugin Legal Compliance Gate')), body, footer, 'confirm');
      setTimeout(function () {
        var chk = document.getElementById('v3-imei-disclaimer-chk');
        var btn = document.querySelector('#overlay [data-v3-action="imei-confirm-install"], #overlay [data-v3-action="imei-ack-and-restore"]');
        if (chk && btn) {
          chk.onchange = function () { btn.disabled = !chk.checked; };
        }
      }, 0);
    }

    async function handleClick(el) {
      if (!el) return false;
      var act = el.getAttribute('data-v3-action');
      if (!act) return false;

      if (act === 'screen-preview-mode') {
        if (isStaticMockMode()) return true;
        var nextMode = el.getAttribute('data-mode') === 'snapshot' ? 'snapshot' : 'interactive';
        local.screenPreviewMode = nextMode;
        if (nextMode === 'snapshot') {
          fetchScreenSnapshot();
        } else {
          refresh();
          syncScreenFrame();
        }
        return true;
      }

      if (act === 'screen-snap-refresh') {
        if (!isStaticMockMode()) fetchScreenSnapshot();
        return true;
      }

      if (act === 'screen-goto') {
        var pg = el.getAttribute('data-page') || el.getAttribute('data-view') || 'home';
        local.screenActivePage = pg;
        var jumpGroup = el.closest('.v3-jump-grid');
        if (jumpGroup) {
          jumpGroup.querySelectorAll('[data-v3-action="screen-goto"]').forEach(function (btn) {
            var isAct = (btn.getAttribute('data-page') || '') === pg;
            btn.classList.toggle('primary', isAct);
            btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
          });
        }
        var frame = document.getElementById('screen-studio-frame');
        if (frame && frame.contentWindow) {
          try {
            frame.contentWindow.postMessage({ type: 'pinn:screen-goto', page: pg }, window.location.origin);
          } catch (_e) {}
        }
        return true;
      }

      if (act === 'screen-push-notif') {
        await withBusy(el, '下发中…', 'Pushing…', async function () {
          var rNotif = await api.post('screen_set', { push_demo_notif: true });
          if (rNotif && rNotif.ok) {
            live.screen = Object.assign({}, live.screen || {}, (rNotif.data && rNotif.data.screen) || rNotif.data || {});
            markSectionSaved('screen', rNotif);
            afterScreenMutated();
            toast(t('已向 320×480 小屏下发演示通知', 'Demo alert pushed to 320×480 screen'));
            setFb('v3:screen_aesthetics', 'ok', t('演示通知已下发（序列 #' + (live.screen.demo_notif_seq || 1) + '）。', 'Demo notification dispatched.'));
          } else {
            setFb('v3:screen_aesthetics', 'danger', (rNotif && rNotif.error) || t('下发演示通知失败', 'Failed to push demo alert'));
          }
        });
        return true;
      }

      if (act === 'screen-ring') {
        var ringId = el.getAttribute('data-ring');
        if (!ringId) return true;
        var sc = getScreenStudioConfig();
        var curRings = sc.rings.slice();
        var pos = curRings.indexOf(ringId);
        if (pos >= 0) {
          if (curRings.length > 1) curRings.splice(pos, 1);
        } else {
          if (curRings.length >= 3) curRings.shift();
          curRings.push(ringId);
        }
        live.screen = Object.assign({}, live.screen || {}, { rings: curRings });
        if (v3.screen) v3.screen.rings = curRings;
        refresh();
        syncScreenFrame();
        await withBusy(el, '应用中…', 'Applying…', async function () {
          var rRing = await api.post('screen_set', { rings: curRings });
          if (rRing && rRing.ok) {
            markSectionSaved('screen', rRing);
            afterScreenMutated();
            setFb('v3:screen_layout', 'ok', t('主卡片状态环指标已更新。', 'Home status rings updated.'));
          } else {
            setFb('v3:screen_layout', 'danger', (rRing && rRing.error) || t('更新状态环失败', 'Failed to update rings'));
          }
        });
        return true;
      }

      if (act === 'domain-move') {
        var domId = el.getAttribute('data-id');
        var dir = el.getAttribute('data-dir');
        var scD = getScreenStudioConfig();
        var list = scD.domains.slice();
        var idx = list.findIndex(function (x) { return x.id === domId; });
        if (idx >= 0) {
          var target = dir === 'up' ? idx - 1 : idx + 1;
          if (target >= 0 && target < list.length) {
            var tmp = list[idx];
            list[idx] = list[target];
            list[target] = tmp;
            live.screen = Object.assign({}, live.screen || {}, { domains: list });
            if (v3.screen) v3.screen.domains = list;
            refresh();
            syncScreenFrame();
            await withBusy(el, '保存中…', 'Saving…', async function () {
              var rDom = await api.post('screen_set', { domains: list });
              if (rDom && rDom.ok) {
                live.screen = Object.assign({}, live.screen || {}, { domains: list });
                if (v3.screen) v3.screen.domains = list;
                markSectionSaved('screen', rDom);
                afterScreenMutated();
                setFb('v3:screen_layout', 'ok', t('已调整域分页顺序并保存。', 'Domain page order updated.'));
              } else {
                setFb('v3:screen_layout', 'danger', (rDom && rDom.error) || t('调整顺序失败', 'Failed to reorder domains'));
              }
            });
          }
        }
        return true;
      }

      if (act === 'screen-pin-reset') {
        await withBusy(el, '重置中…', 'Resetting…', async function () {
          var rReset = await api.post('screen_set', { reset_pin_lock: true });
          if (rReset && rReset.ok) {
            live.screen = Object.assign({}, live.screen || {}, (rReset.data && rReset.data.screen) || rReset.data || {}, { pin_locked: false });
            markSectionSaved('screen', rReset);
            afterScreenMutated();
            toast(t('小屏 PIN 冷却锁定已重置', 'Screen PIN lockout reset'));
            setFb('v3:screen_pin', 'ok', t('已重置错误计数与锁定状态。', 'PIN lockout cleared.'));
          } else {
            setFb('v3:screen_pin', 'danger', (rReset && rReset.error) || t('重置失败', 'Reset failed'));
          }
        });
        return true;
      }

      if (act === 'ota-check') {
        await withBusy(el, '检查更新…', 'Checking…', async function () {
          var rChk = await api.post('ota_check', {}, { timeoutMs: 20000 });
          if (rChk && rChk.ok) {
            live.ota = Object.assign({}, live.ota || {}, rChk.data || {});
            var chkMsg = (state.locale === 'en' && rChk.data && rChk.data.message_en)
              ? rChk.data.message_en
              : ((rChk.data && rChk.data.message) || t('更新检查完成：当前已是最新稳定版本。', 'OTA metadata check succeeded.'));
            if (rChk.data && rChk.data.release_published === false) {
              setFb('v3:ota_status', 'warn', chkMsg);
            } else {
              setFb('v3:ota_status', 'ok', chkMsg);
            }
          } else {
            setFb('v3:ota_status', 'danger', (rChk && ((rChk.data && (rChk.data.detail || rChk.data.error)) || rChk.error)) || t('检查更新失败（请确认外网连通性或改用自定义源/离线升级）', 'OTA check failed; verify WAN or use custom URL / offline bundle'));
          }
        });
        return true;
      }

      if (act === 'ota-mirror-test') {
        await withBusy(el, '测速中…', 'Benchmarking…', async function () {
          var rMir = await api.post('ota_mirror_test', {});
          if (rMir && rMir.ok && rMir.data) {
            local.otaMirrorResults = normalizeMirrorRows(rMir.data);
            setFb('v3:ota_channel', 'ok', t('镜像源测速完成。', 'Mirror latency benchmark complete.'));
          } else {
            setFb('v3:ota_channel', 'danger', (rMir && rMir.error) || t('测速失败', 'Mirror test failed'));
          }
        });
        return true;
      }

      if (act === 'ota-offline-apply') {
        var stagedSha = (local.otaVerifyResult && local.otaVerifyResult.stagedSha256) || (live.ota && live.ota.staged_sha256) || '';
        var okOff = await confirmAction(
          '确认将已验签离线包写入备用版本目录？',
          'Apply Verified Offline Bundle to Standby?',
          '将按服务端 ECDSA P-256 验签与 SHA-256 指纹原子解压写入 /srv/pinn-runtime 非活动版本目录并切换 current（重启生效，原版本保留可回退）。',
          'Atomically extracts verified bundle to inactive versions/{A,B} and swaps current symlink (reboot to activate, previous version preserved).',
          false
        );
        if (!okOff) return true;
        await withBusy(el, '写入备用目录…', 'Applying…', async function () {
          var bodyOff = { use_staged: true };
          if (stagedSha) bodyOff.staged_sha256 = stagedSha;
          var rOff = await api.post('ota_apply', bodyOff, sectionRevs.update ? { expectedRev: sectionRevs.update, timeoutMs: 45000 } : { timeoutMs: 45000 });
          if (rOff && rOff.ok && rOff.data) {
            live.ota = Object.assign({}, live.ota || {}, rOff.data, { staged_ready: false, staged_sha256: '' });
            if (local.otaVerifyResult) {
              local.otaVerifyResult.stagedReady = false;
              local.otaVerifyResult.stagedSha256 = '';
            }
            markSectionSaved('update', rOff);
            toast(t('已写入备用版本目录，请重启生效', 'Staged bundle applied; reboot to activate'));
            setFb('v3:ota_status', 'ok', rOff.data.message || t('已原子写入备用版本目录，请重启路由器并完成健康确认。', 'Applied verified bundle to standby directory; reboot to activate.'));
          } else {
            setFb('v3:ota_status', 'danger', (rOff && ((rOff.data && (rOff.data.detail || rOff.data.error)) || rOff.error)) || t('离线 OTA 写入失败', 'Offline OTA apply failed'));
          }
        });
        return true;
      }

      if (act === 'ota-remote-apply') {
        var otaNow = live.ota || {};
        var okApply = await confirmAction(
          '确认拉取并写入备用版本？',
          'Apply Signed OTA to Standby Dir?',
          '将通过 ECDSA P-256 与 SHA-256 校验后写入 /srv/pinn-runtime 非活动版本目录并原子切换 current（重启生效，原版本保留可回退）。',
          'Verifies ECDSA P-256 + SHA-256, extracts to inactive versions/{A,B}, and swaps current atomically (previous version stays preserved for rollback).',
          false
        );
        if (!okApply) return true;
        await withBusy(el, '拉取写入中…', 'Applying…', async function () {
          var applyBody = { pull_latest: true };
          if (otaNow.download_url) applyBody.url = otaNow.download_url;
          var rAp = await api.post('ota_apply', applyBody, sectionRevs.update ? { expectedRev: sectionRevs.update, timeoutMs: 45000 } : { timeoutMs: 45000 });
          if (rAp && rAp.ok && rAp.data) {
            live.ota = Object.assign({}, live.ota || {}, rAp.data);
            markSectionSaved('update', rAp);
            setFb('v3:ota_status', 'ok', rAp.data.message || t('已写入备用版本目录，请重启后完成健康确认。', 'Staged verified bundle; reboot to activate.'));
          } else if (rAp && (rAp.unknownOutcome || rAp.error === 'timeout')) {
            setFb('v3:ota_status', 'warn', t('升级可能仍在后台进行，正在核对', 'The update may still be running. Checking device status.'));
            for (var attempt = 0; attempt < 8; attempt++) {
              await new Promise(function (resolve) { setTimeout(resolve, 2500); });
              var status = await api.get('ota_status');
              if (!status || !status.ok || !status.data) continue;
              var snap = status.data;
              live.ota = Object.assign({}, live.ota || {}, snap);
              var pending = snap.pending_slot || snap.pending || '';
              var prevPending = otaNow.pending_slot || otaNow.pending || '';
              var version = snap.active_version || snap.current_version || '';
              var prevVersion = otaNow.active_version || otaNow.current_version || '';
              if ((pending && pending !== prevPending) || (version && prevVersion && version !== prevVersion)) {
                markSectionSaved('update', status);
                setFb('v3:ota_status', 'ok', pending
                  ? t('已核对到待启动版本，请重启后完成健康确认。', 'The staged version is confirmed. Reboot to complete its health check.')
                  : t('已核对到新版本。', 'The new version is confirmed.'));
                return;
              }
            }
            setFb('v3:ota_status', 'warn', t('升级结果暂未确认，请刷新状态后再操作。', 'Update outcome is still unknown. Refresh status before taking another action.'));
          } else {
            setFb('v3:ota_status', 'danger', (rAp && ((rAp.data && (rAp.data.detail || rAp.data.error)) || rAp.error)) || t('OTA 校验或写入失败', 'OTA apply failed'));
          }
        });
        return true;
      }

      if (act === 'ota-rollback') {
        var rollback = live.ota || {};
        if (rollback.rollback_available === false ||
            (rollback.rollback_available !== true && rollback.can_rollback !== true)) return true;
        var okRb = await confirmAction(
          '确认回退上一版本目录？',
          'Rollback to Previous Version?',
          '将把 /srv/pinn-runtime/current 原子切换回上一保留版本并同步启动资产，重启路由器后生效。',
          'Atomically points current back to the preserved previous version directory; takes effect after reboot.',
          false
        );
        if (!okRb) return true;
        await withBusy(el, '回退中…', 'Rolling back…', async function () {
          var rRb = await api.post('ota_rollback', { reason: 'web_ui_rollback' }, sectionRevs.update ? { expectedRev: sectionRevs.update } : {});
          if (rRb && rRb.ok && rRb.data) {
            live.ota = Object.assign({}, live.ota || {}, rRb.data);
            markSectionSaved('update', rRb);
            setFb('v3:ota_status', 'ok', rRb.data.message || t('已回退至上一版本目录，重启后生效。', 'Rolled back to previous version; reboot to activate.'));
          } else {
            var rbDetail = (rRb && rRb.data && rRb.data.detail) || (rRb && rRb.error) || t('无法执行回退', 'Rollback failed');
            setFb('v3:ota_status', 'danger', rbDetail);
          }
        });
        return true;
      }

      if (act === 'boot-refresh') {
        await withBusy(el, '刷新中…', 'Refreshing…', async function () {
          var rBoot = await api.get('boot_status');
          if (rBoot && rBoot.ok && rBoot.data) {
            live.boot = Object.assign({}, live.boot || {}, rBoot.data);
            captureSectionRev('boot', rBoot.data);
            captureSectionRev('backup', rBoot.data);
            if (ctx.applyBootPayload) ctx.applyBootPayload(rBoot.data);
            toast(t('双系统槽位与 NV 备份状态已刷新', 'Dual-boot slot state refreshed'));
          } else {
            toast((rBoot && rBoot.error) || t('刷新启动状态失败', 'Failed to refresh boot status'));
          }
          refresh();
        });
        return true;
      }

      if (act === 'boot-return-stock') {
        var bNow = live.boot || {};
        var protNow = String(bNow.protected_slot || bNow.protectedSlot || bNow.selected_slot || bNow.selectedSlot || 'A').toUpperCase();
        var okRet = await confirmAction(
          '确认准备切回原厂系统 (P = ' + protNow + ')？',
          'Prepare Return to Stock (P = ' + protNow + ')?',
          '将立即还原基带语音 NV（set-voice-nv 0）、停止 u60-powerd 并核实 PMIC 双节点归零（restrict_chg=0 / charge_control_limit=0），随后将 boot_mode 设为 stock。为守住硬件槽位红线，Web 端绝不自动调用 abctl 写盘。',
          'Restores voice NV (set-voice-nv 0), stops u60-powerd, verifies PMIC latches = 0, and arms boot_mode=stock. Web never invokes abctl directly.',
          true
        );
        if (!okRet) return true;
        await withBusy(el, '准备中…', 'Preparing…', async function () {
          var rRet = await api.post('return_stock', { confirm: true }, sectionRevs.boot ? { expectedRev: sectionRevs.boot } : {});
          if (rRet && rRet.ok && rRet.data) {
            live.boot = Object.assign({}, live.boot || {}, rRet.data);
            markSectionSaved('boot', rRet);
            setFb('v3:boot_action', 'ok', rRet.data.message || t('已完成切回原厂前置准备，请在宿主机执行 slotctl return-stock。', 'Prepared return to stock; run slotctl return-stock on host.'));
          } else {
            setFb('v3:boot_action', 'danger', (rRet && ((rRet.data && (rRet.data.detail || rRet.data.error)) || rRet.error)) || t('切回原厂准备失败', 'Prepare return-stock failed'));
          }
        });
        return true;
      }

      if (act === 'goto-boot') { navigate('boot'); return true; }
      if (act === 'goto-store') { navigate('store'); return true; }
      if (act === 'goto-sources') { navigate('sources'); return true; }

      if (act === 'backup-export') {
        await withBusy(el, '导出中…', 'Exporting…', async function () {
          var rExp = await api.get('backup_export');
          if (rExp && rExp.ok && rExp.data) {
            var blob = new Blob([JSON.stringify(rExp.data, null, 2)], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = 'mu5250-pinn-backup-v1-' + new Date().toISOString().slice(0, 10) + '.json';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setFb('v3:backup_cfg', 'ok', t('已生成并下载 mu5250-pinn-backup-v1 配置快照。', 'Exported mu5250-pinn-backup-v1 JSON snapshot.'));
          } else {
            setFb('v3:backup_cfg', 'danger', (rExp && rExp.error) || t('配置导出失败', 'Config export failed'));
          }
        });
        return true;
      }

      if (act === 'backup-restore') {
        await submitBackupRestore(el.closest('form'), el);
        return true;
      }

      if (act === 'device-reboot' || act === 'device-poweroff') {
        var isOff = act === 'device-poweroff';
        var okPwr = await confirmAction(
          isOff ? '确认安全关机？' : '确认重启路由器？',
          isOff ? 'Confirm Safe Poweroff?' : 'Confirm Device Reboot?',
          isOff
            ? '设备将停止 5G/Wi-Fi 7 并关闭电源，需长按实体电源键或重新插电唤醒。'
            : '设备将立即软重启（约 45 秒后恢复管理界面与 Wi-Fi 7 热点）。',
          isOff
            ? 'The device will tear down 5G/Wi-Fi 7 and shut down cleanly. Press power button to turn back on.'
            : 'The router will reboot immediately (~45s reconnect time).',
          true
        );
        if (!okPwr) return true;
        await withBusy(el, isOff ? '关机中…' : '重启中…', isOff ? 'Powering off…' : 'Rebooting…', async function () {
          var rPwr = await api.post(isOff ? 'poweroff' : 'reboot', { confirm: true });
          if (rPwr && rPwr.ok) {
            toast(isOff ? t('正在安全关机…', 'Powering off safely...') : t('正在重启设备…', 'Rebooting device...'));
            setFb('v3:backup_power', 'ok', isOff ? t('关机指令已下发。', 'Poweroff command issued.') : t('重启指令已下发，请稍候重连。', 'Reboot command issued; please wait ~45s.'));
          } else {
            setFb('v3:backup_power', 'danger', (rPwr && rPwr.error) || t('操作失败', 'Power command failed'));
          }
        });
        return true;
      }

      if (act === 'store-mode' || act === 'store-shortcut') {
        if (!v3.store) v3.store = {};
        v3.store.tab = el.getAttribute('data-target-mode') || el.getAttribute('data-mode') || 'curated';
        v3.store.mode = v3.store.tab;
        refresh();
        return true;
      }

      if (act === 'store-cat') {
        if (!v3.store) v3.store = {};
        v3.store.category = el.getAttribute('data-cat') || 'all';
        refresh();
        return true;
      }

      if (act === 'apk-sync-index' || act === 'apk-sync') {
        await withBusy(el, '同步索引…', 'Syncing…', async function () {
          var rSync = await api.post('apk_sync', {}, { timeoutMs: 45000 });
          if (rSync && rSync.ok) {
            if (rSync.data && rSync.data.partial) {
              setFb('v3:store', 'warn', t('标准软件源已同步，Tier 1 精选源暂不可达。', 'Standard feeds synced; Tier 1 curated feed unreachable.'));
            } else {
              setFb('v3:store', 'ok', t('APK 仓库索引同步完成。', 'APK index sync complete.'));
            }
            var sources = await api.get('apk_sources_get');
            if (sources && sources.ok && sources.data) {
              live.sources = sources.data;
              live.apkSources = sources.data;
            }
            await refreshStoreAndLuciState();
          } else {
            if (rSync && rSync.error === 'timeout') await refreshStoreAndLuciState();
            setFb('v3:store', 'warn', (rSync && ((rSync.data && (rSync.data.detail || rSync.data.error)) || rSync.error)) || t('同步索引未成功（请检查外网连通性或镜像配置）。', 'APK sync failed; check WAN or mirror settings.'));
          }
        });
        return true;
      }

      if (act === 'apk-local-upload') {
        await runLocalApkPreflight(el.closest('form'), el);
        return true;
      }

      if (act === 'apk-local-install') {
        if (!local.apkLocalFile) {
          setFb('v3:store', 'warn', t('请先选择并预检 .apk 文件。', 'Please select and preflight an .apk file first.'));
          return true;
        }
        var okLoc = await confirmAction(
          '确认安装本地 .apk？',
          'Install Uploaded Local .apk?',
          '将把已通过内核锁与架构预检的本地 .apk 上传暂存并执行安装：' + (local.apkLocalFile.name || 'upload.apk'),
          'Uploads and installs verified local .apk: ' + (local.apkLocalFile.name || 'upload.apk'),
          false
        );
        if (!okLoc) return true;
        await withBusy(el, '安装中…', 'Installing…', async function () {
          var rLoc = await api.uploadApk('apk_install', local.apkLocalFile, { tier: 'local', upload: '1' });
          if (rLoc && rLoc.ok) {
            toast(t('本地 .apk 已安全安装：', 'Local .apk installed: ') + ((rLoc.data && rLoc.data.pkg) || local.apkLocalFile.name));
            setFb('v3:store', 'ok', t('本地 .apk 已安全安装：', 'Local .apk installed: ') + ((rLoc.data && rLoc.data.pkg) || local.apkLocalFile.name));
            await refreshStoreAndLuciState();
          } else {
            setFb('v3:store', 'danger', (rLoc && ((rLoc.data && (rLoc.data.detail || rLoc.data.error)) || rLoc.error)) || t('本地 .apk 安装失败', 'Local .apk install failed'));
          }
        });
        return true;
      }

      if (act === 'pkg-log') {
        var lid = el.getAttribute('data-id') || '';
        var pkgMeta = CURATED_STORE_CATALOG.find(function (p) { return p.id === lid || p.pkg === lid; });
        var title = pkgMeta ? t(pkgMeta.nameZh, pkgMeta.nameEn) : (lid || 'package');
        var pkgName = pkgMeta ? pkgMeta.pkg : lid;
        var ver = pkgMeta ? pkgMeta.ver : 'latest';
        var logText = [
          'package: ' + pkgName + ' (' + ver + ')',
          'arch: ' + getLiveArch(),
          'signature: ECDSA P-256 manifest verification enforced',
          'kernel-lock: mu5250-kernel-lock active (' + getLiveKernelUname() + ')'
        ].join('\n');
        showDialog(
          'pkg-log',
          esc(title + ' · ' + t('验签与安装日志', 'Install Log')),
          '<pre class="v3-mini-pre">' + esc(logText) + '</pre>',
          '<div class="footer-actions"><button type="button" class="button primary" data-close>' + esc(t('关闭', 'Close')) + '</button></div>',
          'sheet'
        );
        return true;
      }

      if (act === 'imei-confirm-install') {
        var ov = document.getElementById('overlay');
        if (ov && typeof ov.close === 'function') ov.close();
        await withBusy(el, '安装中…', 'Installing…', async function () {
          var rIm = await api.post('apk_install', { pkg: 'mu5250-imei-repair', tier: '1' });
          if (rIm && rIm.ok) {
            await api.post('plugin_action', { id: 'mu5250-imei-repair', action_op: 'ack_disclaimer', accept: true });
            toast(t('已合规安装 IMEI 修复插件并完成声明确认', 'IMEI repair plugin installed with disclaimer acknowledged'));
            setFb('v3:store', 'ok', t('已合规安装 mu5250-imei-repair（含免责声明记录）。', 'Installed mu5250-imei-repair with compliance acknowledgement.'));
            await refreshStoreAndLuciState();
          } else {
            setFb('v3:store', 'danger', (rIm && ((rIm.data && (rIm.data.detail || rIm.data.error)) || rIm.error)) || t('安装失败', 'Install failed'));
          }
        });
        return true;
      }

      if (act === 'pkg-toggle' || act === 'apk-install' || act === 'pkg-uninstall') {
        var pkg = el.getAttribute('data-pkg') || '';
        var verStr = el.getAttribute('data-ver') || '';
        var pkgTier = el.getAttribute('data-tier') || '1';
        var isUninstall = (act === 'pkg-uninstall') || (el.getAttribute('data-installed') === '1');
        if (isUninstall) {
          if (el.getAttribute('data-protected') === '1') {
            setFb('v3:store', 'danger', t('固件核心基线组件受保护，禁止卸载：', 'Firmware baseline package is protected: ') + pkg);
            return true;
          }
          var okRm = await confirmAction(
            '确认卸载软件包？',
            'Uninstall Package?',
            '确认从设备卸载 ' + pkg + ' 并刷新 LuCI 导航菜单吗？',
            'Uninstall ' + pkg + ' and refresh LuCI menus?',
            false
          );
          if (!okRm) return true;
          await withBusy(el, '卸载中…', 'Uninstalling…', async function () {
            var rRm = await api.post('apk_uninstall', { pkg: pkg }, { timeoutMs: 45000 });
            if (rRm && rRm.ok) {
              if (Array.isArray(local.apkSearchResults)) {
                local.apkSearchResults.forEach(function (item) {
                  if (item && (item.name === pkg || item.pkg === pkg)) item.installed = false;
                });
              }
              toast(t('已卸载：', 'Uninstalled: ') + pkg);
              setFb('v3:store', 'ok', t('已卸载软件包：', 'Uninstalled: ') + pkg);
              setFb('v3:installed', 'ok', t('已卸载软件包：', 'Uninstalled: ') + pkg);
              await refreshStoreAndLuciState();
            } else {
              if (rRm && rRm.error === 'timeout') await refreshStoreAndLuciState();
              var rmErr = (rRm && ((rRm.data && (rRm.data.detail || rRm.data.error)) || rRm.error)) || t('卸载失败', 'Uninstall failed');
              setFb('v3:store', 'danger', rmErr);
              setFb('v3:installed', 'danger', rmErr);
            }
          });
          return true;
        }
        if (pkg === 'mu5250-imei-repair') {
          openImeiComplianceModal();
          return true;
        }
        await withBusy(el, '安装中…', 'Installing…', async function () {
          var rInst = await api.post('apk_install', { pkg: pkg, version: verStr, tier: pkgTier }, { timeoutMs: 45000 });
          if (rInst && rInst.ok) {
            if (Array.isArray(local.apkSearchResults)) {
              local.apkSearchResults.forEach(function (item) {
                if (item && (item.name === pkg || item.pkg === pkg)) item.installed = true;
              });
            }
            toast(t('已安全安装：', 'Installed: ') + pkg);
            setFb('v3:store', 'ok', t('已验签并安装：', 'Verified & installed: ') + pkg);
            await refreshStoreAndLuciState();
          } else {
            if (rInst && rInst.error === 'timeout') await refreshStoreAndLuciState();
            var instErr = (rInst && ((rInst.data && (rInst.data.detail || rInst.data.error)) || rInst.error)) || t('安装失败', 'Install failed');
            if (rInst && (rInst.error === 'tier1_feed_unavailable' || (rInst.data && rInst.data.error === 'tier1_feed_unavailable'))) {
              instErr = t('Tier 1 精选源暂不可达或尚未发布：请改用「OpenWrt 软件库」、「本地离线 .apk」或在「软件源」配置自有 HTTPS 源。', 'Tier 1 curated feed unavailable: use OpenWrt Feeds, Local .apk upload, or set a custom Tier 1 HTTPS URL in Sources.');
            }
            setFb('v3:store', 'danger', instErr);
          }
        });
        return true;
      }

      if (act === 'imei-compliance-preview') {
        openImeiComplianceModal();
        return true;
      }

      if (act === 'imei-ack-and-restore' || act === 'imei-restore-factory') {
        if (act === 'imei-ack-and-restore') {
          var ovChk = document.getElementById('v3-imei-disclaimer-chk');
          if (!ovChk || !ovChk.checked) return true;
        }
        var ovClose = document.querySelector('#overlay[open] [data-close]');
        if (ovClose && typeof ovClose.click === 'function') ovClose.click();
        if (act === 'imei-ack-and-restore') {
          await api.post('plugin_action', { id: 'mu5250-imei-repair', action_op: 'ack_disclaimer', accept: true });
        }
        var okRf = await confirmAction(
          '一键恢复本机出厂 IMEI？',
          'Restore Factory IMEI?',
          '将校验 NV 550 出厂备份的 SHA-256 指纹并恢复设备原始出厂标识，确认继续吗？',
          'Verify the factory NV 550 SHA-256 backup and restore original factory IMEI?',
          true
        );
        if (!okRf) return true;
        await withBusy(el, '恢复中…', 'Restoring…', async function () {
          var rRf = await api.post('plugin_action', { id: 'mu5250-imei-repair', action_op: 'restore_factory', confirm: true });
          if (rRf && rRf.ok) {
            toast(t('已校验备份并恢复本机出厂 IMEI', 'Factory IMEI restored from verified backup'));
            setFb('v3:installed', 'ok', t('已从已校验 NV 550 备份恢复出厂标识。', 'Restored factory identity from verified NV 550 backup.'));
            setFb('v3:store', 'ok', t('已从已校验 NV 550 备份恢复出厂标识。', 'Restored factory identity from verified NV 550 backup.'));
          } else if (rRf && rRf.data && rRf.data.error === 'disclaimer_not_accepted') {
            openImeiComplianceModal();
          } else {
            var rfErr = (rRf && ((rRf.data && (rRf.data.detail || rRf.data.error)) || rRf.error)) || t('恢复失败（请确认已存在有效出厂备份）', 'Factory restore failed');
            setFb('v3:installed', 'danger', rfErr);
            setFb('v3:store', 'danger', rfErr);
          }
        });
        return true;
      }

      if (act === 'plugin-quick-toggle') {
        var qPkg = el.getAttribute('data-pkg') || '';
        await withBusy(el, '切换中…', 'Toggling…', async function () {
          var rPl = await api.post('plugin_action', { id: qPkg, action_op: 'toggle' });
          if (rPl && rPl.ok) {
            setFb('v3:installed', 'ok', t('已切换服务状态：', 'Toggled service: ') + qPkg);
            await refreshStoreAndLuciState();
          } else {
            setFb('v3:installed', 'warn', (rPl && ((rPl.data && (rPl.data.detail || rPl.data.error)) || rPl.error)) || t('插件尚未安装或服务暂不可用', 'Plugin not installed or service unavailable'));
          }
        });
        return true;
      }

      if (act === 'apk-mirror-speed') {
        await withBusy(el, '测速中…', 'Benchmarking…', async function () {
          var rSp = await api.post('apk_mirror_speed', {});
          if (rSp && rSp.ok && rSp.data) {
            local.mirrorSpeedResults = normalizeMirrorRows(rSp.data);
            setFb('v3:sources_mirror', 'ok', t('全部镜像源延迟测速已完成。', 'Mirror latency benchmark complete.'));
          } else {
            setFb('v3:sources_mirror', 'danger', (rSp && rSp.error) || t('镜像测速失败', 'Mirror benchmark failed'));
          }
        });
        return true;
      }

      if (act === 'sources-tier1-reset') {
        await withBusy(el, '恢复中…', 'Resetting…', async function () {
          var rRs = await api.post('apk_sources_set', { action_op: 'reset_tier1' }, sectionRevs.sources ? { expectedRev: sectionRevs.sources } : {});
          if (rRs && rRs.ok && rRs.data) {
            live.sources = Object.assign({}, live.sources || {}, rRs.data);
            live.apkSources = Object.assign({}, live.apkSources || {}, rRs.data);
            markSectionSaved('sources', rRs);
            setFb('v3:sources_tier1', 'ok', t('已恢复默认 Tier 1 精选签名源地址。', 'Restored default Tier 1 curated feed URL.'));
          } else {
            setFb('v3:sources_tier1', 'danger', (rRs && ((rRs.data && (rRs.data.detail || rRs.data.error)) || rRs.error)) || t('恢复默认源失败', 'Failed to reset Tier 1 URL'));
          }
        });
        return true;
      }

      if (act === 'custom-feed-del') {
        var fid = el.getAttribute('data-id') || '';
        if (!fid) return true;
        await withBusy(el, '删除中…', 'Deleting…', async function () {
          var rDel = await api.post('apk_sources_set', { action_op: 'del_custom', id: fid, name: fid }, sectionRevs.sources ? { expectedRev: sectionRevs.sources } : {});
          if (rDel && rDel.ok) {
            if (live.sources && Array.isArray(live.sources.custom_feeds)) {
              live.sources.custom_feeds = live.sources.custom_feeds.filter(function (f) { return (f.id || f.name) !== fid; });
            }
            markSectionSaved('sources', rDel);
            setFb('v3:sources_custom', 'ok', t('已移除 Tier 3 自定义源：', 'Removed custom feed: ') + fid);
          } else {
            setFb('v3:sources_custom', 'danger', (rDel && rDel.error) || t('删除自定义源失败', 'Failed to remove custom feed'));
          }
        });
        return true;
      }

      if (act === 'test-kernel-lock') {
        await withBusy(el, '核验中…', 'Verifying…', async function () {
          var rLk = await api.get('apk_lock_verify');
          if (rLk && rLk.ok && rLk.data) {
            local.kernelLockResult = rLk.data;
            setFb('v3:sources_custom', 'ok', t('mu5250-kernel-lock 锁定状态校验通过。', 'mu5250-kernel-lock verification passed.'));
          } else {
            setFb('v3:sources_custom', 'danger', (rLk && rLk.error) || t('内核锁定校验失败', 'Kernel lock verification failed'));
          }
        });
        return true;
      }

      if (act === 'pref-theme' || act === 'pref-material' || act === 'pref-accent' || act === 'pref-locale' || act === 'pref-units') {
        var patch = {};
        if (act === 'pref-theme') patch.theme = el.getAttribute('data-theme') || 'light';
        if (act === 'pref-material') {
          var mv = el.getAttribute('data-mat') || el.getAttribute('data-material') || 'A';
          var mMap = { frosted: 'A', solid: 'B', liquid: 'C' };
          patch.material = mMap[mv] || mv;
        }
        if (act === 'pref-accent') {
          patch.accent = el.getAttribute('data-accent') || 'graphite';
          if (!v3.prefs) v3.prefs = {};
          v3.prefs.accent = patch.accent;
        }
        if (act === 'pref-locale') {
          var nextLoc = el.getAttribute('data-loc') || 'zh-CN';
          patch.lang = nextLoc;
          patch.locale = nextLoc;
        }
        if (act === 'pref-units') {
          patch.units = el.getAttribute('data-units') || 'decimal';
          if (!v3.prefs) v3.prefs = {};
          v3.prefs.units = patch.units;
          state.units = patch.units;
        }

        live.prefs = Object.assign({}, live.prefs || {}, patch);
        applyPreferences(live.prefs, { fromRemote: false });
        syncScreenFrame();
        await withBusy(el, '保存中…', 'Saving…', async function () {
          var rPref = await api.post('prefs_set', patch);
          if (rPref && rPref.ok) {
            setFb('v3:prefs', 'ok', t('界面偏好已即时应用并保存。', 'Appearance preference saved.'));
          } else {
            setFb('v3:prefs', 'warn', (rPref && rPref.error) || t('偏好保存失败', 'Failed to persist preference'));
          }
        });
        return true;
      }

      if (act === 'ssh-key-del') {
        var kid = el.getAttribute('data-id') || '';
        var okDel = await confirmAction(
          '吊销 SSH 公钥？',
          'Revoke SSH Public Key?',
          '确定移除该 SSH 公钥吗？移除后该私钥将无法再登录主 SSH（宿主机 :2222 救援公钥不受影响）。',
          'Remove this SSH public key from primary authorized_keys? (:2222 rescue key stays protected.)',
          true
        );
        if (!okDel) return true;
        await withBusy(el, '吊销中…', 'Revoking…', async function () {
          var rKdel = await api.post('ssh_keys_del', { id: kid });
          if (rKdel && rKdel.ok) {
            markSectionSaved('account', rKdel);
            if (live.account && Array.isArray(live.account.ssh_keys)) {
              live.account.ssh_keys = live.account.ssh_keys.filter(function (k, i) {
                var kStr = String(k.index != null ? k.index : (k.id != null ? k.id : i));
                return kStr !== String(kid);
              });
            }
            setFb('v3:account_keys', 'ok', t('SSH 公钥已吊销。', 'SSH public key revoked.'));
          } else {
            setFb('v3:account_keys', 'danger', (rKdel && rKdel.error) || t('吊销公钥失败', 'Failed to revoke SSH key'));
          }
        });
        return true;
      }

      return false;
    }

    // -------------------------------------------------------------------------
    // Input / Select Handling
    // -------------------------------------------------------------------------
    async function handleInput(el) {
      if (!el) return false;
      if (el.id === 'scr-bri') {
        var briNum = Math.max(5, Math.min(100, parseInt(el.value, 10) || 65));
        var out = document.getElementById('scr-bri-val');
        if (out) out.textContent = String(briNum) + '%';
        live.screen = Object.assign({}, live.screen || {}, { brightness: briNum });
        if (v3.screen) v3.screen.brightness = briNum;
        var briForm = el.closest ? el.closest('form[data-v3-form]') : null;
        if (briForm) briForm.dataset.v3Dirty = '1';
        syncScreenFrame();
        return true;
      }
      var aesForm = el.closest ? el.closest('form[data-v3-form="screen-aesthetics"]') : null;
      if (aesForm) {
        var fName = el.getAttribute('name') || el.name || '';
        var scrPatch = null;
        if (fName === 'wallpaper') scrPatch = { wallpaper: normalizeWallpaper(el.value) };
        else if (fName === 'notif_privacy') scrPatch = { notif_privacy: normalizeNotifPrivacy(el.value) };
        else if (fName === 'lost_note') {
          var lnVal = String(el.value || '');
          scrPatch = { lost_note: lnVal, lostNote: lnVal };
        } else if (fName === 'frosted_glass') scrPatch = { frosted_glass: !!el.checked };
        else if (fName === 'lock_notifs') scrPatch = { lock_notifs: !!el.checked };
        else if (fName === 'lost_qr') scrPatch = { lost_qr: !!el.checked };
        if (scrPatch) {
          live.screen = Object.assign({}, live.screen || {}, scrPatch);
          if (v3.screen) Object.assign(v3.screen, scrPatch);
          aesForm.dataset.v3Dirty = '1';
          syncScreenFrame();
          return true;
        }
      }
      if ((el.name === 'backup_file' || el.hasAttribute('data-v3-backup-file')) && el.files && el.files[0]) {
        var bf = el.files[0];
        local.backupRestoreFileName = bf.name;
        try {
          var txt = await bf.text();
          var parsed = JSON.parse(txt);
          var bkMarker = parsed && (parsed.schema || parsed.format || parsed.version);
          if (!parsed || bkMarker !== 'mu5250-pinn-backup-v1') {
            local.backupRestorePayload = null;
            setFb('v3:backup_cfg', 'danger', t('校验失败：缺少 mu5250-pinn-backup-v1 架构标识。', 'Invalid schema: missing mu5250-pinn-backup-v1 marker.'));
          } else {
            local.backupRestorePayload = parsed;
            setFb('v3:backup_cfg', 'ok', t('备份文件已通过 JSON 与 schema 预校验，点击“校验并还原配置”应用。', 'Backup JSON validated cleanly; click Validate & Restore Config to apply.'));
          }
        } catch (_e) {
          local.backupRestorePayload = null;
          setFb('v3:backup_cfg', 'danger', t('JSON 解析失败，请确认文件未损坏。', 'Failed to parse backup JSON file.'));
        }
        return true;
      }

      if (el.hasAttribute('data-domain-enable') || el.hasAttribute('data-domain-tile')) {
        var sc = getScreenStudioConfig();
        var nextDomains = sc.domains.map(function (dom) { return Object.assign({}, dom, { tiles: dom.tiles.slice() }); });
        if (el.hasAttribute('data-domain-enable')) {
          var did = el.getAttribute('data-domain-enable');
          nextDomains.forEach(function (d) { if (d.id === did) d.enabled = !!el.checked; });
        } else {
          var parts = String(el.getAttribute('data-domain-tile') || '').split(':');
          var tDom = parts[0], tId = parts[1];
          nextDomains.forEach(function (d) {
            if (d.id === tDom) {
              d.tiles = d.tiles.map(function (tl) {
                return tl.id === tId ? Object.assign({}, tl, { on: !!el.checked }) : tl;
              });
            }
          });
        }
        live.screen = Object.assign({}, live.screen || {}, { domains: nextDomains });
        if (v3.screen) v3.screen.domains = nextDomains;
        var lForm = el.closest('form');
        if (lForm) lForm.dataset.v3Dirty = '1';
        syncScreenFrame();
        return true;
      }

      var inp = el.getAttribute('data-v3-input') || el.getAttribute('data-v3-select');
      if (!inp) return false;

      if (inp === 'installed-filter') {
        if (!v3.installed) v3.installed = {};
        v3.installed.filter = el.value || '';
        refresh();
        return true;
      }
      if (inp === 'account-sess-ttl') {
        var ttlVal = parseInt(el.value, 10) || 86400;
        el.disabled = true;
        try {
          var rTtl = await api.post('account_set', { session_ttl_sec: ttlVal });
          if (rTtl && rTtl.ok) {
            live.account = Object.assign({}, live.account || {}, { session_ttl_sec: ttlVal, session_timeout: ttlVal });
            markSectionSaved('account', rTtl);
            setFb('v3:account_pw', 'ok', t('会话过期时间已更新。', 'Session timeout updated.'));
          } else {
            setFb('v3:account_pw', 'danger', (rTtl && rTtl.error) || t('更新会话时间失败', 'Failed to update timeout'));
          }
        } finally {
          el.disabled = false;
        }
        return true;
      }
      return false;
    }

    async function submitBackupRestore(form, triggerBtn) {
      if (!local.backupRestorePayload) {
        setFb('v3:backup_cfg', 'danger', t('请先选择有效的 mu5250-pinn-backup-v1 JSON 文件。', 'Please select a valid mu5250-pinn-backup-v1 JSON file first.'));
        return;
      }
      var okBr = await confirmAction(
        '确认还原系统配置快照？',
        'Restore Configuration Snapshot?',
        '此操作将覆盖当前部分网络/蜂窝/小屏/界面设置（不包含根密码与 SSH 密钥）。是否继续？',
        'This overwrites matching network, cellular, screen, and UI preferences (excluding passwords and SSH keys). Continue?',
        false
      );
      if (!okBr) return;
      var btn = triggerBtn || (form && form.querySelector('[data-v3-action="backup-restore"], button[type="submit"]'));
      await withBusy(btn, '还原中…', 'Restoring…', async function () {
        var rBr = await api.post('backup_restore', local.backupRestorePayload, formRevOpt(form));
        if (rBr && rBr.ok) {
          if (form) clearFormDirty(form);
          markSectionSaved('backup', rBr, form);
          toast(t('配置快照还原成功', 'Configuration snapshot restored'));
          var missing = rBr.data && rBr.data.secrets_required;
          if (Array.isArray(missing) && missing.length) {
            setFb('v3:backup_cfg', 'warn', t('请补录密钥：', 'Re-enter credentials: ') +
              missing.map(function (item) { return item.domain.toUpperCase() + ' ' + item.id; }).join(', '));
          } else {
            setFb('v3:backup_cfg', 'ok', t('已应用配置快照，部分网络更改会在数秒内生效。', 'Backup restored. Network changes may take a few seconds.'));
          }
          if (ctx.hydrateSection) ctx.hydrateSection('backup', true);
        } else {
          setFb('v3:backup_cfg', 'danger', (rBr && rBr.error) || t('配置还原失败', 'Backup restore failed'));
        }
      });
    }

    // -------------------------------------------------------------------------
    // Form Submissions ([data-v3-form])
    // -------------------------------------------------------------------------
    async function handleSubmit(form) {
      if (!form) return false;
      var fn = form.getAttribute('data-v3-form');
      if (!fn) return false;
      var fd = new FormData(form);
      var submitBtn = form.querySelector('button[type="submit"]:not([disabled]), button[type="submit"], button:not([type])');

      if (fn === 'screen-aesthetics') {
        var payloadA = {
          wallpaper: normalizeWallpaper(fd.get('wallpaper')),
          notif_privacy: normalizeNotifPrivacy(fd.get('notif_privacy')),
          lost_note: String(fd.get('lost_note') || '').trim(),
          frosted_glass: form.querySelector('[name="frosted_glass"]') ? !!form.querySelector('[name="frosted_glass"]').checked : true,
          lock_notifs: form.querySelector('[name="lock_notifs"]') ? !!form.querySelector('[name="lock_notifs"]').checked : true,
          lost_qr: form.querySelector('[name="lost_qr"]') ? !!form.querySelector('[name="lost_qr"]').checked : false
        };
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rSa = await api.post('screen_set', payloadA, formRevOpt(form));
          if (rSa && rSa.ok) {
            clearFormDirty(form);
            live.screen = Object.assign({}, live.screen || {}, (rSa.data && rSa.data.screen) || rSa.data || {}, payloadA);
            if (v3.screen) {
              v3.screen.wallpaper = payloadA.wallpaper;
              v3.screen.notif_privacy = payloadA.notif_privacy;
              v3.screen.lost_note = payloadA.lost_note;
              v3.screen.lostNote = payloadA.lost_note;
              v3.screen.frosted_glass = payloadA.frosted_glass;
              v3.screen.lock_notifs = payloadA.lock_notifs;
              v3.screen.lost_qr = payloadA.lost_qr;
            }
            markSectionSaved('screen', rSa, form);
            afterScreenMutated();
            setFb('v3:screen_aesthetics', 'ok', t('锁屏壁纸、隐私与失物二维码设置已同步至小屏。', 'Lockscreen aesthetics synced to display.'));
          } else {
            setFb('v3:screen_aesthetics', 'danger', (rSa && rSa.error) || t('保存锁屏设置失败', 'Failed to save lockscreen settings'));
          }
        });
        return true;
      }

      if (fn === 'screen-layout') {
        var sc = getScreenStudioConfig();
        var nextDomains = sc.domains.map(function (dom) {
          var enBox = form.querySelector('[data-domain-enable="' + dom.id + '"]');
          var nextTiles = (dom.tiles || []).map(function (tl) {
            var box = form.querySelector('[data-domain-tile="' + dom.id + ':' + tl.id + '"]');
            return {
              id: tl.id,
              zh: tl.zh,
              en: tl.en,
              on: box ? !!box.checked : (tl.on !== false)
            };
          });
          return {
            id: dom.id,
            titleZh: dom.titleZh,
            titleEn: dom.titleEn,
            enabled: enBox ? !!enBox.checked : dom.enabled,
            tiles: nextTiles
          };
        });
        var payloadL = { rings: sc.rings, domains: nextDomains };
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rSl = await api.post('screen_set', payloadL, formRevOpt(form));
          if (rSl && rSl.ok) {
            clearFormDirty(form);
            live.screen = Object.assign({}, live.screen || {}, (rSl.data && rSl.data.screen) || rSl.data || {}, payloadL);
            if (v3.screen) v3.screen.domains = nextDomains;
            markSectionSaved('screen', rSl, form);
            afterScreenMutated();
            setFb('v3:screen_layout', 'ok', t('1+N+P 三环指标与域分页编排已保存并同步。', '1+N+P rings & domain layout synced.'));
          } else {
            setFb('v3:screen_layout', 'danger', (rSl && rSl.error) || t('保存布局失败', 'Failed to save screen layout'));
          }
        });
        return true;
      }

      if (fn === 'screen-pin') {
        var pinVal = String(fd.get('pin') || '').trim();
        var autoLock = normalizePinAutoLock(fd.get('pin_auto_lock'));
        if (pinVal && (!/^\d{4}$/.test(pinVal) || pinVal === '0000')) {
          setFb('v3:screen_pin', 'danger', t('小屏 PIN 必须为 4 位纯数字且不可使用默认 0000。', 'Screen PIN must be 4 digits and cannot be 0000.'));
          return true;
        }
        var payloadP = { pin_auto_lock: autoLock };
        if (pinVal) payloadP.pin = pinVal;
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rSp = await api.post('screen_set', payloadP, formRevOpt(form));
          if (rSp && rSp.ok) {
            clearFormDirty(form);
            var pinInput = form.querySelector('[name="pin"]');
            if (pinInput) pinInput.value = '';
            live.screen = Object.assign({}, live.screen || {}, (rSp.data && rSp.data.screen) || rSp.data || {}, {
              pin_auto_lock: autoLock,
              pin_configured: pinVal ? true : !!(live.screen && live.screen.pin_configured)
            });
            markSectionSaved('screen', rSp, form);
            afterScreenMutated();
            setFb('v3:screen_pin', 'ok', t('小屏 PIN 与自动锁屏策略已保存。', 'Screen PIN policy saved.'));
          } else {
            var errMsg = (rSp && rSp.error === 'pin_required')
              ? t('请先设置 4 位数字 PIN 后再开启屏幕锁', 'Set a 4-digit PIN before enabling screen lock')
              : ((rSp && rSp.error) || t('PIN 保存失败', 'Failed to save PIN'));
            setFb('v3:screen_pin', 'danger', errMsg);
          }
        });
        return true;
      }

      if (fn === 'screen-hw') {
        var bri = parseInt(fd.get('brightness'), 10);
        var toSec = parseInt(fd.get('timeout_sec'), 10);
        var payloadH = {
          brightness: isNaN(bri) ? 65 : Math.max(5, Math.min(100, bri)),
          timeout_sec: isNaN(toSec) ? 120 : toSec
        };
        await withBusy(submitBtn, '应用中…', 'Applying…', async function () {
          var rHw = await api.post('screen_set', payloadH, formRevOpt(form));
          if (rHw && rHw.ok) {
            clearFormDirty(form);
            live.screen = Object.assign({}, live.screen || {}, (rHw.data && rHw.data.screen) || rHw.data || {}, payloadH);
            markSectionSaved('screen', rHw, form);
            afterScreenMutated();
            setFb('v3:screen_hw', 'ok', t('背光亮度与息屏超时已应用。', 'Display hardware settings applied.'));
          } else {
            setFb('v3:screen_hw', 'danger', (rHw && rHw.error) || t('应用硬件显示参数失败', 'Failed to apply display hardware'));
          }
        });
        return true;
      }

      if (fn === 'ota-channel') {
        var ch = String(fd.get('channel') || 'gateway');
        var cu = String(fd.get('custom_url') || '').trim();
        var otaUrlOk = /^https:\/\//.test(cu) || /^http:\/\/(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(cu);
        if (ch === 'custom' && cu && !otaUrlOk) {
          setFb('v3:ota_channel', 'danger', t('安全红线：自定义更新源仅允许 https:// 或受签名保护的局域网 HTTP 地址。', 'Security policy: custom OTA URL requires https:// or a private LAN HTTP server.'));
          return true;
        }
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rOc = await api.post('ota_set', { channel: ch, custom_url: cu }, formRevOpt(form));
          if (rOc && rOc.ok) {
            clearFormDirty(form);
            live.ota = Object.assign({}, live.ota || {}, { channel: ch, custom_url: cu });
            markSectionSaved('update', rOc, form);
            setFb('v3:ota_channel', 'ok', t('更新通道配置已保存。', 'OTA channel configuration saved.'));
          } else {
            setFb('v3:ota_channel', 'danger', (rOc && rOc.error) || t('保存通道失败', 'Failed to save channel'));
          }
        });
        return true;
      }

      if (fn === 'ota-verify') {
        var choice = String(fd.get('pkg_choice') || 'tampered');
        var fileInput = form.querySelector('#ota-verify-file') || form.querySelector('input[name="bundle_file"]');
        var sigInput = form.querySelector('#ota-verify-sig') || form.querySelector('input[name="sig_file"]');
        var fObj = fileInput && fileInput.files && fileInput.files[0];
        var sObj = sigInput && sigInput.files && sigInput.files[0];
        await withBusy(submitBtn, '验签中…', 'Verifying…', async function () {
          var rOv = null;
          if (fObj) {
            var sigB64 = '';
            if (sObj && typeof sObj.arrayBuffer === 'function') {
              var sBuf = new Uint8Array(await sObj.arrayBuffer());
              var sBin = '';
              for (var bi = 0; bi < sBuf.length; bi += 1) sBin += String.fromCharCode(sBuf[bi]);
              sigB64 = btoa(sBin);
            }
            if (typeof api.uploadOtaVerify === 'function') {
              rOv = await api.uploadOtaVerify(fObj, sigB64);
            } else {
              rOv = await api.post('ota_verify', { pkg_choice: 'local', filename: fObj.name, size: fObj.size, signature_b64: sigB64 });
            }
          } else {
            rOv = await api.post('ota_verify', { pkg_choice: choice });
          }
          if (rOv && rOv.ok) {
            var ovStaged = Boolean(rOv.data && (rOv.data.staged_ready || rOv.data.stagedReady));
            var ovSha = String((rOv.data && (rOv.data.staged_sha256 || rOv.data.stagedSha256)) || '');
            live.ota = Object.assign({}, live.ota || {}, { staged_ready: ovStaged, staged_sha256: ovSha });
            local.otaVerifyResult = {
              ok: true,
              stagedReady: ovStaged,
              stagedSha256: ovSha,
              text: (rOv.data && rOv.data.message) || t('ECDSA P-256 验签通过！可立即点击“一键写入备用版本目录”执行原子写入。', 'ECDSA P-256 verification passed! Click Apply Verified Bundle to Standby to stage atomically.')
            };
          } else {
            var ovFail = ((rOv && rOv.data && rOv.data.detail) || (rOv && rOv.error) || t('ECDSA P-256 验签失败（未通过签名校验或包已被拒绝：ecdsa_verify_failed / ota_signature_or_pubkey_required）', 'ECDSA P-256 verification rejected (ecdsa_verify_failed / ota_signature_or_pubkey_required)'));
            local.otaVerifyResult = { ok: false, stagedReady: false, stagedSha256: '', text: ovFail };
            if (typeof toast === 'function') toast(ovFail);
          }
          refresh();
        });
        return true;
      }

      if (fn === 'backup-restore') {
        await submitBackupRestore(form, submitBtn);
        return true;
      }

      if (fn === 'store-search') {
        var q = String(fd.get('q') || '').trim();
        if (!v3.store) v3.store = {};
        v3.store.query = q;
        var storeMode = v3.store.tab || v3.store.mode || 'curated';
        var tier1 = (live.sources && live.sources.tier1) || (live.apkSources && live.apkSources.tier1) || {};
        if (storeMode === 'curated' && tier1.cached === false) {
          setFb('v3:store', 'warn', t('请先同步精选源索引再搜索。', 'Sync the curated index before searching.'));
          return true;
        }
        if (storeMode === 'openwrt') {
          await withBusy(submitBtn, '搜索中…', 'Searching…', async function () {
            var rSch = await api.get('apk_search', { q: q, category: v3.store.category || 'all' });
            local.apkSearchDone = true;
            if (rSch && rSch.ok && rSch.data) {
              local.apkSearchResults = rSch.data.packages || rSch.data.results || [];
            } else {
              local.apkSearchResults = [];
              setFb('v3:store', 'warn', (rSch && rSch.error) || t('APK 搜索失败', 'APK search failed'));
            }
          });
        }
        refresh();
        return true;
      }

      if (fn === 'apk-local-preflight') {
        await runLocalApkPreflight(form, submitBtn);
        return true;
      }

      if (fn === 'sources-tier1') {
        var t1u = String(fd.get('tier1_url') || '').trim();
        if (!t1u) {
          setFb('v3:sources_tier1', 'danger', t('请输入 Tier 1 精选源 HTTPS 地址（或点击“恢复默认精选源”）。', 'Enter a Tier 1 curated feed HTTPS URL (or click Reset Tier 1 Default).'));
          return true;
        }
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rT1 = await api.post('apk_sources_set', { action_op: 'set_tier1', tier1_url: t1u }, formRevOpt(form));
          if (rT1 && rT1.ok) {
            clearFormDirty(form);
            var prevTier1 = (live.sources && live.sources.tier1) || (live.apkSources && live.apkSources.tier1) || {};
            var respTier1 = (rT1.data && rT1.data.tier1) || {};
            var defTier1Url = String(respTier1.default_url || prevTier1.default_url || '');
            var nextCustomFlag = typeof respTier1.custom === 'boolean'
              ? respTier1.custom
              : (defTier1Url ? t1u !== defTier1Url : true);
            var mergedTier1 = Object.assign({}, prevTier1, respTier1, {
              url: String(respTier1.url || t1u),
              default_url: defTier1Url,
              custom: nextCustomFlag
            });
            live.sources = Object.assign({}, live.sources || {}, (rT1.data || {}), { tier1: mergedTier1 });
            live.apkSources = Object.assign({}, live.apkSources || {}, (rT1.data || {}), { tier1: mergedTier1 });
            markSectionSaved('sources', rT1, form);
            setFb('v3:sources_tier1', 'ok', t('已保存 Tier 1 精选签名源地址：', 'Saved Tier 1 curated feed URL: ') + t1u);
          } else {
            setFb('v3:sources_tier1', 'danger', (rT1 && ((rT1.data && (rT1.data.detail || rT1.data.error)) || rT1.error)) || t('https_required: Tier 1 源保存失败', 'https_required: Failed to save Tier 1 URL'));
          }
        });
        return true;
      }

      if (fn === 'sources-mirror') {
        var mir = String(fd.get('mirror') || TIER2_MIRRORS[0].url);
        await withBusy(submitBtn, '保存中…', 'Saving…', async function () {
          var rMs = await api.post('apk_sources_set', { action_op: 'set_mirror', mirror: mir }, formRevOpt(form));
          if (rMs && rMs.ok) {
            clearFormDirty(form);
            live.sources = Object.assign({}, live.sources || {}, { active_mirror: mir, mirror: mir });
            markSectionSaved('sources', rMs, form);
            setFb('v3:sources_mirror', 'ok', t('已切换并保存国内镜像源：', 'Saved Tier 2 mirror: ') + mir);
          } else {
            setFb('v3:sources_mirror', 'danger', (rMs && ((rMs.data && (rMs.data.detail || rMs.data.error)) || rMs.error)) || t('镜像保存失败 (https_required)', 'Failed to save mirror (https_required)'));
          }
        });
        return true;
      }

      if (fn === 'custom-feed') {
        var cname = String(fd.get('name') || '').trim();
        var curl = String(fd.get('url') || '').trim();
        await withBusy(submitBtn, '添加中…', 'Adding…', async function () {
          var rCf = await api.post('apk_sources_set', { action_op: 'add_custom', id: cname, name: cname, url: curl }, formRevOpt(form));
          if (rCf && rCf.ok) {
            clearFormDirty(form);
            if (!live.sources) live.sources = {};
            if (!Array.isArray(live.sources.custom_feeds)) live.sources.custom_feeds = [];
            live.sources.custom_feeds.push({ id: cname, name: cname, url: curl });
            markSectionSaved('sources', rCf, form);
            setFb('v3:sources_custom', 'ok', t('已添加 Tier 3 自定义源：', 'Added custom feed: ') + cname);
          } else {
            var cfErr = (rCf && ((rCf.data && rCf.data.detail) || (rCf.data && rCf.data.error) || rCf.error)) || '';
            setFb('v3:sources_custom', 'danger', cfErr || t('https_required: Tier 3 软件源必须使用 https://', 'https_required: Tier 3 custom feed requires https://'));
          }
        });
        return true;
      }

      if (fn === 'root-password') {
        var curPw = String(fd.get('current_password') || '');
        var newPw = String(fd.get('new_password') || '');
        var cfmPw = String(fd.get('confirm_password') || '');
        if (newPw.length < 8) {
          setFb('v3:account_pw', 'danger', t('新密码长度不得少于 8 位。', 'New password must be at least 8 characters.'));
          return true;
        }
        if (newPw !== cfmPw) {
          setFb('v3:account_pw', 'danger', t('两次输入的新密码不一致。', 'New password and confirmation do not match.'));
          return true;
        }
        await withBusy(submitBtn, '更新密码…', 'Updating…', async function () {
          var rPw = await api.post('account_passwd', { current_password: curPw, new_password: newPw }, formRevOpt(form));
          if (rPw && rPw.ok) {
            clearFormDirty(form);
            form.reset();
            markSectionSaved('account', rPw, form);
            toast(t('管理员密码已更新，其余会话已吊销', 'Root password updated; other sessions revoked'));
            setFb('v3:account_pw', 'ok', t('密码修改成功，当前会话已同步更新。', 'Root password updated cleanly.'));
          } else {
            setFb('v3:account_pw', 'danger', (rPw && rPw.error) || t('修改密码失败，请检查当前密码是否正确', 'Password update failed'));
          }
        });
        return true;
      }

      if (fn === 'ssh-port') {
        var port = parseInt(fd.get('ssh_port'), 10);
        if (isNaN(port) || port < 22 || port > 65535) {
          setFb('v3:account_ssh', 'danger', t('SSH 端口范围必须为 22–65535。', 'SSH port must be between 22 and 65535.'));
          return true;
        }
        if (port === 2222 || port === 80 || port === 443) {
          setFb('v3:account_ssh', 'danger', t('端口冲突：禁止占用 :2222 救援通道或 :80/:443 Web 端口。', 'Port conflict: :2222 rescue SSH, :80, and :443 are reserved.'));
          return true;
        }
        await withBusy(submitBtn, '保存端口…', 'Saving…', async function () {
          var rPort = await api.post('account_ssh_set', { ssh_port: port }, formRevOpt(form));
          if (rPort && rPort.ok) {
            clearFormDirty(form);
            live.account = Object.assign({}, live.account || {}, { ssh_port: port });
            markSectionSaved('account', rPort, form);
            setFb('v3:account_ssh', 'ok', t('主 Dropbear SSH 端口已更新为 :', 'Primary SSH port updated to :') + port);
          } else {
            setFb('v3:account_ssh', 'danger', (rPort && rPort.error) || t('SSH 端口更新失败', 'Failed to update SSH port'));
          }
        });
        return true;
      }

      if (fn === 'ssh-key-add') {
        var pub = String(fd.get('public_key') || fd.get('pubkey') || '').trim();
        if (!/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com)\s+\S+/.test(pub)) {
          setFb('v3:account_keys', 'danger', t('请输入标准 OpenSSH 公钥格式（如 ssh-ed25519 AAAA...）。', 'Enter a valid OpenSSH public key (e.g. ssh-ed25519 AAAA...).'));
          return true;
        }
        await withBusy(submitBtn, '添加中…', 'Adding…', async function () {
          var rKa = await api.post('ssh_keys_add', { public_key: pub }, formRevOpt(form));
          if (rKa && rKa.ok) {
            clearFormDirty(form);
            form.reset();
            markSectionSaved('account', rKa, form);
            var rKl = await api.get('ssh_keys_get');
            if (rKl && rKl.ok && rKl.data && Array.isArray(rKl.data.keys)) {
              if (!live.account) live.account = {};
              live.account.ssh_keys = rKl.data.keys;
            }
            setFb('v3:account_keys', 'ok', t('已添加 SSH 公钥并刷新列表。', 'SSH public key added.'));
          } else {
            setFb('v3:account_keys', 'danger', (rKa && rKa.error) || t('添加 SSH 公钥失败', 'Failed to add SSH key'));
          }
        });
        return true;
      }

      return false;
    }

    return {
      scenes: SYSTEM_SCENES.slice(),
      hasScene: hasScene,
      ownsSwitch: ownsSwitch,
      ownsForm: ownsForm,
      applyState: applyState,
      render: render,
      handleSwitch: handleSwitch,
      handleClick: handleClick,
      handleInput: handleInput,
      handleSubmit: handleSubmit,
      afterRender: afterRender,
      applyAccentPalette: applyAccentPalette,
      syncScreenFrame: syncScreenFrame
    };
  }

  root.PinnV3PagesSystem = {
    create: create,
    SCENES: SYSTEM_SCENES.slice()
  };
})(typeof window !== 'undefined' ? window : globalThis);
