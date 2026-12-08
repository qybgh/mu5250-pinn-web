/* SPDX-License-Identifier: Apache-2.0 */
/*
 * PINN Advanced Configuration Pages (Pages 6-8):
 * #lan, #ipv6, #multiwan, #firewall, #forward, #qos, #tasks, #recovery
 */
(function (global) {
  'use strict';

  var SCENES = [
    'lan',
    'ipv6',
    'multiwan',
    'firewall',
    'forward',
    'qos',
    'tasks',
    'recovery'
  ];

  var TASK_KINDS = [
    { id: 'time_sync', zh: '校准系统时间', en: 'Sync system clock' },
    { id: 'wifi_off', zh: '关闭 Wi-Fi 射频', en: 'Turn Wi-Fi off' },
    { id: 'wifi_on', zh: '开启 Wi-Fi 射频', en: 'Turn Wi-Fi on' },
    { id: 'wifi_toggle', zh: '切换 Wi-Fi 射频', en: 'Toggle Wi-Fi radio' },
    { id: 'modem_reset', zh: '重启蜂窝基带', en: 'Reset cellular modem' },
    { id: 'rf_recover', zh: '射频状态自愈', en: 'RF state self-heal' },
    { id: 'band_reset', zh: '重置锁频设置', en: 'Reset band lock' },
    { id: 'ota_check', zh: '检查系统更新', en: 'Check OTA updates' },
    { id: 'sim_switch', zh: '切换主备 SIM 卡', en: 'Switch active SIM slot' },
    { id: 'slow_charge', zh: '切换电池慢充模式', en: 'Toggle slow charge mode' },
    { id: 'airplane', zh: '切换飞行模式', en: 'Toggle airplane mode' },
    { id: 'reboot', zh: '受控重启设备（≥900s 保护）', en: 'Controlled reboot (>=900s guard)' }
  ];

  var TASK_WEEKDAYS = [
    { id: '*', zh: '每日', en: 'Daily' },
    { id: '1-5', zh: '工作日', en: 'Weekdays' },
    { id: '0,6', zh: '周末', en: 'Weekends' }
  ];

  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function clone(v) {
    if (!v || typeof v !== 'object') return v;
    try { return JSON.parse(JSON.stringify(v)); } catch (_) { return Object.assign({}, v); }
  }

  function ipv4ToInt(ip) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(ip || '').trim());
    if (!m) return null;
    var parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    for (var i = 0; i < 4; i++) {
      if (!Number.isInteger(parts[i]) || parts[i] < 0 || parts[i] > 255) return null;
    }
    return (((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + parts[3]) >>> 0;
  }

  function intToIpv4(num) {
    var n = num >>> 0;
    return [
      (n >>> 24) & 255,
      (n >>> 16) & 255,
      (n >>> 8) & 255,
      n & 255
    ].join('.');
  }

  function isValidIpv4(ip) {
    return ipv4ToInt(ip) !== null;
  }

  function isValidLanGateway(ip) {
    var n = ipv4ToInt(ip);
    if (n === null) return false;
    var first = (n >>> 24) & 255;
    if (first === 0 || first === 127 || first >= 224) return false;
    return true;
  }

  function isValidNetmask(mask) {
    var n = ipv4ToInt(mask);
    if (n === null || n === 0 || n === 0xffffffff) return false;
    var inv = (~n) >>> 0;
    return ((inv + 1) & inv) === 0;
  }

  function isValidPort(val) {
    var s = String(val == null ? '' : val).trim();
    if (!/^\d+$/.test(s)) return false;
    var p = Number(s);
    return Number.isInteger(p) && p >= 1 && p <= 65535;
  }

  function isValidHostPort(val) {
    var m = /^([^:\s]+):(\d{1,5})$/.exec(String(val || '').trim());
    if (!m) return false;
    return isValidIpv4(m[1]) && isValidPort(m[2]);
  }

  function isValidTimeHHMM(val) {
    return /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(val || '').trim());
  }

  function isValidHostOrIp(val) {
    var s = String(val || '').trim();
    if (!s || s.length > 128) return false;
    if (isValidIpv4(s)) return true;
    return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/.test(s);
  }

  function isValidUlaPrefix(val) {
    var s = String(val || '').trim();
    if (!s) return true;
    return /^fd[0-9a-fA-F]{2}:[0-9a-fA-F:]{1,34}\/(48|56|60|64)$/.test(s);
  }

  function normalizeProto(p) {
    var s = String(p || 'tcp').toLowerCase().trim();
    if (s === 'tcpudp' || s === 'tcp+udp' || s === 'both') return 'tcp+udp';
    if (s === 'udp') return 'udp';
    return 'tcp';
  }

  function protosOverlap(a, b) {
    var pa = normalizeProto(a);
    var pb = normalizeProto(b);
    if (pa === 'tcp+udp' || pb === 'tcp+udp') return true;
    return pa === pb;
  }

  function parseLeaseHours(leasetime) {
    var raw = String(leasetime == null ? '12h' : leasetime).trim().toLowerCase();
    var m = /^(\d+)\s*([hms]?)$/.exec(raw);
    if (!m) return 12;
    var n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0) return 12;
    if (m[2] === 'm') return Math.max(1, Math.round(n / 60));
    if (m[2] === 's') return Math.max(1, Math.round(n / 3600));
    return Math.min(720, Math.max(1, n));
  }

  function computePoolIps(lanObj) {
    var gw = isValidIpv4(lanObj.ipaddr) ? lanObj.ipaddr : '192.168.0.1';
    var mask = isValidNetmask(lanObj.netmask) ? lanObj.netmask : '255.255.255.0';
    var gwInt = ipv4ToInt(gw);
    var maskInt = ipv4ToInt(mask);
    var netInt = (gwInt & maskInt) >>> 0;
    var bcastInt = (netInt | ((~maskInt) >>> 0)) >>> 0;
    var startOffset = Number(lanObj.dhcp_start != null ? lanObj.dhcp_start : 100);
    var limit = Number(lanObj.dhcp_limit != null ? lanObj.dhcp_limit : 100);
    if (!Number.isFinite(startOffset) || startOffset < 2) startOffset = 100;
    if (!Number.isFinite(limit) || limit < 1) limit = 100;
    var startInt = (netInt + startOffset) >>> 0;
    if (startInt >= bcastInt) startInt = (netInt + 2) >>> 0;
    var endInt = (startInt + limit - 1) >>> 0;
    if (endInt >= bcastInt) endInt = (bcastInt - 1) >>> 0;
    if (endInt < startInt) endInt = startInt;
    return {
      pool_start: intToIpv4(startInt),
      pool_end: intToIpv4(endInt),
      netInt: netInt,
      bcastInt: bcastInt
    };
  }

  function create(ctx) {
    var api = ctx.api;
    var state = ctx.state;
    var live = ctx.live;
    var v3 = ctx.v3;
    var ui = ctx.ui;
    var t = ctx.t;
    var esc = ctx.esc;
    var icon = ctx.icon;
    var toast = ctx.toast;
    var refresh = ctx.refresh;
    var pageWrap = ctx.pageWrap;
    var applyBootstrapBundle = ctx.applyBootstrapBundle;
    var clearFormDirty = ctx.clearFormDirty || function () {};
    var showDialog = ctx.showDialog;
    var closeDialog = ctx.closeDialog;

    var drafts = {};
    var draftBaseRevs = {};
    var formInputSeq = {};
    var discardSeqByForm = {};
    var inlineErrors = {};
    var lanHandoff = null;
    var taskUi = {
      query: '',
      page: 1,
      pageSize: 5,
      editingId: null,
      isNew: false
    };

    function unwrap(r) {
      return (r && r.data && typeof r.data === 'object') ? r.data : r;
    }

    function getSliceRev(formId) {
      var sc = getSceneForForm(formId);
      var sl = sc ? live[sc] : null;
      var r = Number((sl && sl.config_rev) || (api.getRev && api.getRev()) || 0);
      return (Number.isInteger(r) && r >= 1) ? r : 0;
    }

    function stampFormBaseRev(form, formId, explicitRev) {
      if (!form || !formId || !hasScene(getSceneForForm(formId))) return;
      if (form.dataset && form.dataset.v3Dirty === '1') return;
      var rev = Number(explicitRev != null && Number(explicitRev) >= 1 ? explicitRev : (draftBaseRevs[formId] || 0));
      if (!(Number.isInteger(rev) && rev >= 1)) {
        rev = getSliceRev(formId);
        if (Number.isInteger(rev) && rev >= 1) draftBaseRevs[formId] = rev;
      }
      if (Number.isInteger(rev) && rev >= 1 && form.dataset) {
        form.dataset.baseRev = String(rev);
        form.dataset.revSource = 'snapshot';
      }
    }

    function captureFormRev(formId, explicitRev) {
      var r = Number(explicitRev != null && Number(explicitRev) >= 1 ? explicitRev : getSliceRev(formId));
      if (Number.isInteger(r) && r >= 1) {
        draftBaseRevs[formId] = r;
        if (typeof document !== 'undefined' && document.querySelectorAll) {
          var domForms = document.querySelectorAll('form[data-v3-form="' + formId + '"]');
          for (var i = 0; i < domForms.length; i++) {
            stampFormBaseRev(domForms[i], formId, r);
          }
        }
      } else {
        delete draftBaseRevs[formId];
      }
    }

    function getFormRevOpts(formId) {
      var r = Number(draftBaseRevs[formId] || 0);
      return (Number.isInteger(r) && r >= 1) ? { expectedRev: r } : {};
    }

    function getClients() {
      if (Array.isArray(ctx.clients)) return ctx.clients;
      if (typeof ctx.getClients === 'function') return ctx.getClients() || [];
      return [];
    }

    function hasScene(scene) {
      return SCENES.indexOf(scene) !== -1;
    }

    function ensureLiveSlices() {
      if (!live.lan) live.lan = {};
      if (!live.ipv6) live.ipv6 = {};
      if (!live.multiwan) live.multiwan = {};
      if (!live.firewall) live.firewall = {};
      if (!live.forward) live.forward = { rules: [] };
      if (!live.qos) live.qos = {};
      if (!live.tasks) live.tasks = { uptime_s: 0, reboot_guard_ready: false, clock_synced: false, consecutive_reboots: 0, tasks: [] };
      if (!live.recovery) live.recovery = {};
    }

    function applyState(bundle) {
      ensureLiveSlices();
      if (!isObj(bundle)) return;
      if (isObj(bundle.lan)) {
        live.lan = Object.assign({}, live.lan, bundle.lan);
      }
      if (isObj(bundle.ipv6)) {
        live.ipv6 = Object.assign({}, live.ipv6, bundle.ipv6);
        if (v3 && v3.ipv6) {
          if (typeof bundle.ipv6.enabled === 'boolean') v3.ipv6.enabled = bundle.ipv6.enabled;
          if (bundle.ipv6.mode) v3.ipv6.mode = bundle.ipv6.mode;
          if (bundle.ipv6.ra_mode) v3.ipv6.raMode = bundle.ipv6.ra_mode;
          if (bundle.ipv6.mtu != null) v3.ipv6.mtu = Number(bundle.ipv6.mtu) || 1420;
          if (typeof bundle.ipv6.mss_clamp === 'boolean') v3.ipv6.mssClamp = bundle.ipv6.mss_clamp;
          if (bundle.ipv6.wan_ipv6 != null) v3.ipv6.wanAddr = bundle.ipv6.wan_ipv6;
        }
      }
      if (isObj(bundle.multiwan)) {
        live.multiwan = Object.assign({}, live.multiwan, bundle.multiwan);
        if (v3 && v3.multiwan) {
          if (bundle.multiwan.primary) v3.multiwan.primary = bundle.multiwan.primary;
          if (bundle.multiwan.secondary) v3.multiwan.secondary = bundle.multiwan.secondary;
          if (typeof bundle.multiwan.auto_restore === 'boolean') v3.multiwan.autoRestore = bundle.multiwan.auto_restore;
          if (bundle.multiwan.ttl_mode || bundle.multiwan.mode) {
            v3.multiwan.ttlMode = String(bundle.multiwan.ttl_mode || bundle.multiwan.mode);
          }
          if (bundle.multiwan.custom_ttl != null || bundle.multiwan.ttl != null) {
            var nTtl = Number(bundle.multiwan.custom_ttl != null ? bundle.multiwan.custom_ttl : bundle.multiwan.ttl);
            if (Number.isFinite(nTtl) && nTtl >= 32 && nTtl <= 255) v3.multiwan.customTtl = nTtl;
          }
        }
      }
      if (isObj(bundle.ttl)) {
        var tMode = bundle.ttl.ttl_mode || bundle.ttl.mode || (bundle.ttl.ttl ? String(bundle.ttl.ttl) : live.multiwan.ttl_mode || 'off');
        var nextMw = {
          ttl_mode: String(tMode),
          ttl: bundle.ttl.ttl,
          custom_ttl: bundle.ttl.custom_ttl != null ? bundle.ttl.custom_ttl : bundle.ttl.ttl
        };
        if (bundle.ttl.primary) nextMw.primary = bundle.ttl.primary;
        if (bundle.ttl.secondary) nextMw.secondary = bundle.ttl.secondary;
        if (typeof bundle.ttl.auto_restore === 'boolean') nextMw.auto_restore = bundle.ttl.auto_restore;
        if (typeof bundle.ttl.sfe_enabled === 'boolean') nextMw.sfe_enabled = bundle.ttl.sfe_enabled;
        if (typeof bundle.ttl.sfe_pref === 'boolean') nextMw.sfe_pref = bundle.ttl.sfe_pref;
        if (typeof bundle.ttl.sfe_fastpath === 'boolean') nextMw.sfe_fastpath = bundle.ttl.sfe_fastpath;
        if (typeof bundle.ttl.nft_active === 'boolean') nextMw.nft_active = bundle.ttl.nft_active;
        if (bundle.ttl.effective_ttl != null) nextMw.effective_ttl = bundle.ttl.effective_ttl;
        if (bundle.ttl.config_rev != null) nextMw.config_rev = bundle.ttl.config_rev;
        live.multiwan = Object.assign({}, live.multiwan, nextMw);
        if (v3 && v3.multiwan) {
          v3.multiwan.ttlMode = String(tMode);
          if (bundle.ttl.primary) v3.multiwan.primary = bundle.ttl.primary;
          if (bundle.ttl.secondary) v3.multiwan.secondary = bundle.ttl.secondary;
          if (typeof bundle.ttl.auto_restore === 'boolean') v3.multiwan.autoRestore = bundle.ttl.auto_restore;
          if (bundle.ttl.custom_ttl != null || bundle.ttl.ttl != null) {
            var cTtl = Number(bundle.ttl.custom_ttl != null ? bundle.ttl.custom_ttl : bundle.ttl.ttl);
            if (Number.isFinite(cTtl) && cTtl >= 32 && cTtl <= 255) v3.multiwan.customTtl = cTtl;
          }
        }
      }
      if (isObj(bundle.firewall)) {
        live.firewall = Object.assign({}, live.firewall, bundle.firewall);
        if (v3 && v3.firewall) {
          if (typeof bundle.firewall.syn_flood === 'boolean') v3.firewall.synFlood = bundle.firewall.syn_flood;
          if (typeof bundle.firewall.drop_invalid === 'boolean') v3.firewall.dropInvalid = bundle.firewall.drop_invalid;
          if (typeof bundle.firewall.allow_icmpv6 === 'boolean') v3.firewall.allowIcmpv6 = bundle.firewall.allow_icmpv6;
          if (Array.isArray(bundle.firewall.custom_rules)) v3.firewall.rules = bundle.firewall.custom_rules;
        }
        if (v3 && v3.forward) {
          if (typeof bundle.firewall.upnp_enabled === 'boolean') v3.forward.upnp = bundle.firewall.upnp_enabled;
          if (typeof bundle.firewall.dmz_enabled === 'boolean') v3.forward.dmz = bundle.firewall.dmz_enabled;
          if (bundle.firewall.dmz_ip != null) v3.forward.dmzHost = bundle.firewall.dmz_ip;
          if (Array.isArray(bundle.firewall.upnp_leases)) v3.forward.upnpLeases = bundle.firewall.upnp_leases;
        }
      }
      if (isObj(bundle.forward)) {
        live.forward = Object.assign({}, live.forward, bundle.forward);
        if (v3 && v3.forward && Array.isArray(bundle.forward.rules)) {
          v3.forward.rules = bundle.forward.rules;
        }
      }
      if (isObj(bundle.qos)) {
        live.qos = Object.assign({}, live.qos, bundle.qos);
        if (v3 && v3.qos) {
          if (typeof bundle.qos.enabled === 'boolean') v3.qos.enabled = bundle.qos.enabled;
          if (typeof bundle.qos.ecn === 'boolean') v3.qos.ecn = bundle.qos.ecn;
          if (bundle.qos.dl_mbps != null) v3.qos.dl = Number(bundle.qos.dl_mbps) || 0;
          if (bundle.qos.up_mbps != null) v3.qos.ul = Number(bundle.qos.up_mbps) || 0;
          if (bundle.qos.priority_mode) v3.qos.priorityMode = bundle.qos.priority_mode;
        }
      }
      if (isObj(bundle.tasks)) {
        live.tasks = Object.assign({}, live.tasks, bundle.tasks);
      }
      if (isObj(bundle.recovery)) {
        live.recovery = Object.assign({}, live.recovery, bundle.recovery);
        if (v3 && v3.recovery) {
          if (typeof bundle.recovery.enabled === 'boolean') v3.recovery.watchdog = bundle.recovery.enabled;
          if (typeof bundle.recovery.ssr_enabled === 'boolean') v3.recovery.ssrEnabled = bundle.recovery.ssr_enabled;
          if (typeof bundle.recovery.stage3_reboot_allowed === 'boolean') v3.recovery.stage3Allowed = bundle.recovery.stage3_reboot_allowed;
          if (bundle.recovery.interval_sec != null) v3.recovery.interval = Number(bundle.recovery.interval_sec) || 30;
          if (bundle.recovery.fail_threshold != null) v3.recovery.failThreshold = Number(bundle.recovery.fail_threshold) || 5;
          if (bundle.recovery.ping_targets != null) v3.recovery.targets = String(bundle.recovery.ping_targets);
          if (bundle.recovery.last_drill != null) v3.recovery.lastDrill = bundle.recovery.last_drill;
        }
      }
      var syncCleanFormRev = function (fid, sliceObj) {
        if (!drafts[fid] || getDirtyKeys(fid).length === 0) {
          var r = Number((sliceObj && sliceObj.config_rev) || (api.getRev && api.getRev()) || 0);
          if (Number.isInteger(r) && r >= 1) {
            drafts[fid] = clone(getBaseline(fid));
            captureFormRev(fid, r);
          }
        }
      };
      if (isObj(bundle.lan)) syncCleanFormRev('lan-cfg', bundle.lan);
      if (isObj(bundle.ipv6)) syncCleanFormRev('ipv6', bundle.ipv6);
      if (isObj(bundle.multiwan) || isObj(bundle.ttl)) syncCleanFormRev('multiwan', bundle.multiwan || bundle.ttl);
      if (isObj(bundle.firewall)) syncCleanFormRev('firewall-rule', bundle.firewall);
      if (isObj(bundle.forward) || isObj(bundle.firewall)) {
        syncCleanFormRev('dmz-host', bundle.forward || bundle.firewall);
        syncCleanFormRev('port-forward', bundle.forward || bundle.firewall);
      }
      if (isObj(bundle.qos)) syncCleanFormRev('qos', bundle.qos);
      if (isObj(bundle.tasks) && (!drafts['task-save'] || getDirtyKeys('task-save').length === 0)) {
        captureFormRev('task-save', (bundle.tasks && bundle.tasks.config_rev) || (api.getRev && api.getRev()));
      }
      if (isObj(bundle.recovery)) syncCleanFormRev('recovery', bundle.recovery);
    }

    async function hydrateSection(scene) {
      ensureLiveSlices();
      if (scene === 'lan') {
        var rLan = await api.get('lan_get');
        if (rLan && rLan.ok) {
          var lanD = unwrap(rLan);
          var lanSnapRev = Number(lanD.config_rev || (api.getRev && api.getRev()) || 0);
          if (lanSnapRev >= 1 && !lanD.config_rev) lanD = Object.assign({ config_rev: lanSnapRev }, lanD);
          applyState({ lan: lanD });
          if (!drafts['lan-cfg'] || getDirtyKeys('lan-cfg').length === 0) resetDraft('lan-cfg', lanSnapRev);
        }
        try {
          var rCli = await api.get('clients_get');
          if (rCli && rCli.ok && typeof applyBootstrapBundle === 'function') {
            var cliD = unwrap(rCli);
            applyBootstrapBundle({ clients: cliD.clients || [] });
          }
        } catch (_) {}
      } else if (scene === 'ipv6') {
        var r6 = await api.get('ipv6_get');
        if (r6 && r6.ok) {
          var d6 = unwrap(r6);
          var ipv6SnapRev = Number(d6.config_rev || (api.getRev && api.getRev()) || 0);
          if (ipv6SnapRev >= 1 && !d6.config_rev) d6 = Object.assign({ config_rev: ipv6SnapRev }, d6);
          applyState({ ipv6: d6 });
          if (!drafts['ipv6'] || getDirtyKeys('ipv6').length === 0) resetDraft('ipv6', ipv6SnapRev);
        }
      } else if (scene === 'multiwan') {
        var mRev = 0;
        try {
          var rm = await api.get('multiwan_get');
          if (rm && rm.ok) {
            var dm = unwrap(rm);
            if (dm.config_rev) mRev = Number(dm.config_rev);
            applyState({ multiwan: dm });
          }
        } catch (_) {}
        try {
          var rt = await api.get('ttl_get');
          if (rt && rt.ok) {
            var dt = unwrap(rt);
            applyState({ ttl: dt });
            if (dt.config_rev) mRev = Math.max(mRev, Number(dt.config_rev));
          }
        } catch (_) {}
        if (!mRev && api.getRev) mRev = Number(api.getRev() || 0);
        if (!drafts['multiwan'] || getDirtyKeys('multiwan').length === 0) resetDraft('multiwan', mRev);
      } else if (scene === 'firewall') {
        var rfw = await api.get('firewall_get');
        if (rfw && rfw.ok) {
          var dfw = unwrap(rfw);
          var fwSnapRev = Number(dfw.config_rev || (api.getRev && api.getRev()) || 0);
          if (fwSnapRev >= 1 && !dfw.config_rev) dfw = Object.assign({ config_rev: fwSnapRev }, dfw);
          applyState({ firewall: dfw });
          if (!drafts['firewall-rule'] || getDirtyKeys('firewall-rule').length === 0) resetDraft('firewall-rule', fwSnapRev);
        }
      } else if (scene === 'forward') {
        var rf1 = await api.get('firewall_get');
        var rf2 = await api.get('forward_get');
        var df1 = (rf1 && rf1.ok) ? unwrap(rf1) : null;
        var df2 = (rf2 && rf2.ok) ? unwrap(rf2) : null;
        var b = {};
        if (df1) b.firewall = df1;
        if (df2) b.forward = df2;
        applyState(b);
        var fRev = Number((df2 && df2.config_rev) || (df1 && df1.config_rev) || (api.getRev && api.getRev()) || 0);
        if (!drafts['dmz-host'] || getDirtyKeys('dmz-host').length === 0) resetDraft('dmz-host', fRev);
        if (!drafts['port-forward'] || getDirtyKeys('port-forward').length === 0) resetDraft('port-forward', fRev);
      } else if (scene === 'qos') {
        var rq = await api.get('qos_get');
        if (rq && rq.ok) {
          var dq = unwrap(rq);
          var qSnapRev = Number(dq.config_rev || (api.getRev && api.getRev()) || 0);
          if (qSnapRev >= 1 && !dq.config_rev) dq = Object.assign({ config_rev: qSnapRev }, dq);
          applyState({ qos: dq });
          if (!drafts['qos'] || getDirtyKeys('qos').length === 0) resetDraft('qos', qSnapRev);
        }
      } else if (scene === 'tasks') {
        var rk = await api.get('tasks_get');
        if (rk && rk.ok) {
          var dk = unwrap(rk);
          var tSnapRev = Number(dk.config_rev || (api.getRev && api.getRev()) || 0);
          if (tSnapRev >= 1 && !dk.config_rev) dk = Object.assign({ config_rev: tSnapRev }, dk);
          applyState({ tasks: dk });
          if (!drafts['task-save'] || getDirtyKeys('task-save').length === 0) captureFormRev('task-save', tSnapRev);
        }
      } else if (scene === 'recovery') {
        var rr = await api.get('recovery_get');
        if (rr && rr.ok) {
          var dr = unwrap(rr);
          var rSnapRev = Number(dr.config_rev || (api.getRev && api.getRev()) || 0);
          if (rSnapRev >= 1 && !dr.config_rev) dr = Object.assign({ config_rev: rSnapRev }, dr);
          applyState({ recovery: dr });
          if (!drafts['recovery'] || getDirtyKeys('recovery').length === 0) resetDraft('recovery', rSnapRev);
        }
      }
    }

    function getBaseline(formId) {
      ensureLiveSlices();
      if (formId === 'lan-cfg') {
        var l = live.lan || {};
        var pool = computePoolIps(l);
        var fbList = Array.isArray(l.dns_fallback)
          ? l.dns_fallback.map(function (x) { return String(x || '').trim(); }).filter(Boolean)
          : (typeof l.dns_fallback === 'string' && l.dns_fallback.trim()
            ? l.dns_fallback.split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean)
            : []);
        var srvList = Array.isArray(l.dns_servers)
          ? l.dns_servers.map(function (x) { return String(x || '').trim(); }).filter(Boolean)
          : (typeof l.dns_servers === 'string' && l.dns_servers.trim()
            ? l.dns_servers.split(/[\s,;]+/).map(function (x) { return x.trim(); }).filter(Boolean)
            : []);
        var dnsFallback = fbList.length
          ? fbList.join(', ')
          : (srvList.length ? srvList.join(', ') : (l.dns_fallback === undefined && l.dns_servers === undefined ? '223.5.5.5' : ''));
        return {
          ipaddr: String(l.ipaddr || '192.168.0.1'),
          netmask: String(l.netmask || '255.255.255.0'),
          pool_start: pool.pool_start,
          pool_end: pool.pool_end,
          lease_hours: String(parseLeaseHours(l.leasetime)),
          dns_fallback: dnsFallback
        };
      }
      if (formId === 'ipv6') {
        var v6 = live.ipv6 || {};
        return {
          mode: String(v6.mode || (v3 && v3.ipv6 && v3.ipv6.mode) || 'pd'),
          ra_mode: String(v6.ra_mode || (v3 && v3.ipv6 && v3.ipv6.raMode) || 'server'),
          mtu: String(v6.mtu != null ? v6.mtu : ((v3 && v3.ipv6 && v3.ipv6.mtu) || 1420)),
          slaac: v6.slaac !== false,
          ula_prefix: String(v6.ula_prefix || ''),
          dns_mode: String(v6.dns_mode || 'auto')
        };
      }
      if (formId === 'multiwan') {
        var mw = live.multiwan || {};
        var ttlMode = String(mw.ttl_mode || mw.mode || (v3 && v3.multiwan && v3.multiwan.ttlMode) || 'off');
        var cTtl = Number(mw.custom_ttl != null ? mw.custom_ttl : (mw.ttl != null ? mw.ttl : ((v3 && v3.multiwan && v3.multiwan.customTtl) || 64)));
        if (!Number.isFinite(cTtl) || cTtl < 32 || cTtl > 255) cTtl = 64;
        return {
          primary: String(mw.primary || (v3 && v3.multiwan && v3.multiwan.primary) || 'cellular'),
          secondary: String(mw.secondary || (v3 && v3.multiwan && v3.multiwan.secondary) || 'wisp'),
          ttl_mode: ttlMode,
          custom_ttl: String(cTtl)
        };
      }
      if (formId === 'firewall-rule' || formId === 'firewall-rule-modal') {
        return {
          name: '',
          proto: 'tcp',
          dport: '',
          target: 'ACCEPT',
          src: 'wan',
          dst: 'lan',
          enabled: true
        };
      }
      if (formId === 'dmz-host') {
        var fw = live.firewall || {};
        return {
          dmz_ip: String(fw.dmz_ip != null ? fw.dmz_ip : ((v3 && v3.forward && v3.forward.dmzHost) || ''))
        };
      }
      if (formId === 'port-forward') {
        return {
          name: '',
          proto: 'tcp',
          src_dport: '',
          target: '',
          enabled: true
        };
      }
      if (formId === 'qos') {
        var q = live.qos || {};
        var dl = q.dl_mbps != null ? Number(q.dl_mbps) : (q.dl_kbps ? Math.round(Number(q.dl_kbps) / 1000) : ((v3 && v3.qos && v3.qos.dl) || 0));
        var ul = q.up_mbps != null ? Number(q.up_mbps) : (q.up_kbps ? Math.round(Number(q.up_kbps) / 1000) : ((v3 && v3.qos && v3.qos.ul) || 0));
        return {
          dl_mbps: String(Number.isFinite(dl) ? dl : 0),
          ul_mbps: String(Number.isFinite(ul) ? ul : 0),
          priority_mode: String(q.priority_mode || (v3 && v3.qos && v3.qos.priorityMode) || 'balanced')
        };
      }
      if (formId === 'recovery') {
        var rec = live.recovery || {};
        var act = String(rec.action || 'cfun');
        var stage3 = rec.stage3_reboot_allowed != null
          ? !!rec.stage3_reboot_allowed
          : (v3 && v3.recovery && typeof v3.recovery.stage3Allowed === 'boolean' ? v3.recovery.stage3Allowed : act === 'reboot');
        return {
          interval_sec: String(rec.interval_sec != null ? rec.interval_sec : ((v3 && v3.recovery && v3.recovery.interval) || 30)),
          fail_threshold: String(rec.fail_threshold != null ? rec.fail_threshold : ((v3 && v3.recovery && v3.recovery.failThreshold) || 5)),
          cooldown_min: String(rec.cooldown_min != null ? rec.cooldown_min : 15),
          ping_targets: String(rec.ping_targets != null ? rec.ping_targets : ((v3 && v3.recovery && v3.recovery.targets) || '223.5.5.5, 119.29.29.29')),
          stage3_reboot_allowed: stage3
        };
      }
      if (formId === 'task-save') {
        if (taskUi.isNew) {
          return {
            id: '',
            name: '',
            kind: 'time_sync',
            time_hhmm: '04:00',
            days: '*',
            enabled: true
          };
        }
        var tasks = Array.isArray(live.tasks && live.tasks.tasks) ? live.tasks.tasks : [];
        var found = null;
        for (var i = 0; i < tasks.length; i++) {
          if (String(tasks[i].id) === String(taskUi.editingId)) {
            found = tasks[i];
            break;
          }
        }
        if (!found) {
          return { id: '', name: '', kind: 'time_sync', time_hhmm: '04:00', days: '*', enabled: true };
        }
        return {
          id: String(found.id || ''),
          name: String(found.name || ''),
          kind: String(found.kind || 'time_sync'),
          time_hhmm: String(found.time_hhmm || '04:00'),
          days: String(found.days || '*'),
          enabled: found.enabled !== false
        };
      }
      return {};
    }

    function getDraft(formId) {
      if (!drafts[formId]) {
        drafts[formId] = clone(getBaseline(formId));
        captureFormRev(formId);
      }
      return drafts[formId];
    }

    function resetDraft(formId, explicitRev) {
      drafts[formId] = clone(getBaseline(formId));
      captureFormRev(formId, explicitRev);
      delete inlineErrors[formId];
    }

    function getDirtyKeys(formId) {
      var base = getBaseline(formId);
      var cur = drafts[formId];
      if (!cur) return [];
      var keys = [];
      var allKeys = Object.keys(base);
      for (var i = 0; i < allKeys.length; i++) {
        var k = allKeys[i];
        var bv = base[k];
        var cv = cur[k];
        if (typeof bv === 'boolean') {
          if (Boolean(bv) !== Boolean(cv)) keys.push(k);
        } else {
          if (String(bv == null ? '' : bv).trim() !== String(cv == null ? '' : cv).trim()) {
            keys.push(k);
          }
        }
      }
      return keys;
    }

    function dirtyCountText(n) {
      if (!n) return '';
      return t(n + ' 项改动', n + ' changes');
    }

    function footerHtml(formId, saveLabel, extraHtml) {
      var n = getDirtyKeys(formId).length;
      var dirty = n > 0;
      return '' +
        '<div class="form-footer">' +
          '<div class="form-footer-meta">' +
            '<span class="dirty-count" data-v3-dirty-count="' + esc(formId) + '">' + esc(dirtyCountText(n)) + '</span>' +
            (extraHtml || '') +
          '</div>' +
          '<div class="form-footer-actions">' +
            '<button type="button" class="button btn btn-ghost btn-sm" data-discard data-v3-discard="' + esc(formId) + '"' + (dirty ? '' : ' hidden') + '>' +
              esc(t('放弃改动', 'Discard changes')) +
            '</button>' +
            '<button type="submit" class="button primary btn btn-primary btn-sm"' + (dirty ? '' : ' disabled') + '>' +
              esc(saveLabel || t('保存设置', 'Save settings')) +
            '</button>' +
          '</div>' +
        '</div>';
    }

    function syncFormUi(form) {
      if (!form) return;
      var formId = form.getAttribute('data-v3-form');
      if (!formId) return;
      var keys = getDirtyKeys(formId);
      var n = keys.length;
      if (n > 0) form.dataset.v3Dirty = '1';
      else delete form.dataset.v3Dirty;

      var fieldNodes = form.querySelectorAll('[data-key]');
      for (var i = 0; i < fieldNodes.length; i++) {
        var fn = fieldNodes[i];
        var k = fn.getAttribute('data-key');
        fn.classList.toggle('is-dirty', keys.indexOf(k) !== -1);
      }

      var countEl = form.querySelector('.dirty-count');
      if (countEl) countEl.textContent = dirtyCountText(n);

      var discardBtn = form.querySelector('[data-discard], [data-v3-discard]');
      if (discardBtn) {
        if (n > 0) discardBtn.removeAttribute('hidden');
        else discardBtn.setAttribute('hidden', '');
      }

      var submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) {
        if (n > 0) submitBtn.removeAttribute('disabled');
        else submitBtn.setAttribute('disabled', '');
      }

      var errEl = form.querySelector('[data-v3-err]');
      if (errEl && !inlineErrors[formId]) {
        errEl.textContent = '';
        errEl.setAttribute('hidden', '');
      }
    }

    function afterRender(root) {
      var host = root || document;
      var forms = host.querySelectorAll('form[data-v3-form]');
      for (var i = 0; i < forms.length; i++) {
        var form = forms[i];
        var id = form.getAttribute('data-v3-form');
        if (!hasScene(getSceneForForm(id))) continue;
        if (drafts[id]) syncFormUi(form);
        stampFormBaseRev(form, id);
      }
    }

    function setInlineError(formId, msg) {
      inlineErrors[formId] = msg || '';
      var form = document.querySelector('form[data-v3-form="' + formId + '"]');
      if (form) {
        var errEl = form.querySelector('[data-v3-err]');
        if (errEl) {
          errEl.textContent = msg || '';
          if (msg) errEl.removeAttribute('hidden');
          else errEl.setAttribute('hidden', '');
        }
      }
      if (msg && typeof toast === 'function') {
        toast(msg);
      }
    }

    function getSceneForForm(formId) {
      if (formId === 'lan-cfg') return 'lan';
      if (formId === 'ipv6') return 'ipv6';
      if (formId === 'multiwan') return 'multiwan';
      if (formId === 'firewall-rule' || formId === 'firewall-rule-modal') return 'firewall';
      if (formId === 'dmz-host' || formId === 'port-forward') return 'forward';
      if (formId === 'qos') return 'qos';
      if (formId === 'recovery') return 'recovery';
      if (formId === 'task-save') return 'tasks';
      return '';
    }

    function dirty(scene) {
      var formIds = Object.keys(drafts);
      var labels = [];
      for (var i = 0; i < formIds.length; i++) {
        var fid = formIds[i];
        if (scene && getSceneForForm(fid) !== scene) continue;
        if (getDirtyKeys(fid).length > 0) {
          labels.push(fid);
        }
      }
      return labels.length ? { where: scene || state.scene, labels: labels } : null;
    }

    function discard(scene) {
      var changed = false;
      var formIds = Object.keys(drafts);
      for (var i = 0; i < formIds.length; i++) {
        var fid = formIds[i];
        if (!scene || getSceneForForm(fid) === scene) {
          delete drafts[fid];
          delete draftBaseRevs[fid];
          delete inlineErrors[fid];
          changed = true;
        }
      }
      var forms = document.querySelectorAll('form[data-v3-form]');
      for (var j = 0; j < forms.length; j++) {
        var id = forms[j].getAttribute('data-v3-form');
        if (!scene || getSceneForForm(id) === scene) {
          clearFormDirty(forms[j]);
        }
      }
      return changed;
    }

    function renderErrBox(formId) {
      var msg = inlineErrors[formId] || '';
      return '<div class="form-error v3-err" data-v3-err="' + esc(formId) + '"' + (msg ? '' : ' hidden') + '>' + esc(msg) + '</div>';
    }

    function fieldClass(formId, key, extra) {
      var keys = getDirtyKeys(formId);
      return 'task-field' + (extra ? ' ' + extra : '') + (keys.indexOf(key) !== -1 ? ' is-dirty' : '');
    }

    function switchRowHtml(id, label, hint, checked, badgeText, disabled) {
      return '' +
        '<div class="switch-row">' +
          '<div class="switch-row-main">' +
            '<div class="switch-label-row">' +
              '<strong class="switch-label">' + esc(label) + '</strong>' +
              (badgeText ? '<span class="badge badge-muted">' + esc(badgeText) + '</span>' : '') +
            '</div>' +
            (hint ? '<p class="hint switch-hint">' + esc(hint) + '</p>' : '') +
          '</div>' +
          ui.switchHtml(id, checked, label, disabled) +
        '</div>';
    }

    function taskWeekdayLabel(days) {
      var d = String(days || '*').trim();
      if (d === '*') return t('每日', 'Daily');
      if (d === '1-5') return t('工作日', 'Weekdays');
      if (d === '0,6' || d === '6,0') return t('周末', 'Weekends');
      return d;
    }

    function taskKindLabel(kind) {
      for (var i = 0; i < TASK_KINDS.length; i++) {
        if (TASK_KINDS[i].id === kind) return t(TASK_KINDS[i].zh, TASK_KINDS[i].en);
      }
      return String(kind || '');
    }

    function isCrossOriginUrl(targetUrl) {
      try {
        var parsed = new URL(String(targetUrl || ''), window.location.href);
        return Boolean(parsed.origin && window.location.origin && parsed.origin !== window.location.origin);
      } catch (_e) {
        return false;
      }
    }

    function buildHostError(res, fallbackZh, fallbackEn) {
      if (res && res.unknownOutcome) {
        return t('请求超时且状态未确认，请先刷新对账后再试', 'Request timed out with unknown outcome; refresh and verify state first');
      }
      if (res && res.conflict) {
        if (res.data && res.data.error === 'port_conflict') {
          return t('外部端口与已有转发或 UPnP 映射冲突，请更换端口或协议', 'External port conflicts with an existing forward rule or UPnP lease');
        }
        return t('配置版本冲突 (409)，已保留未保存改动，请核对后再提交', 'Config revision conflict (409); verify latest values before saving');
      }
      var err = res && (res.error || (res.data && res.data.error));
      if (err === 'port_conflict') {
        return t('外部端口与已有转发或 UPnP 映射冲突', 'External port conflicts with an existing rule or UPnP lease');
      }
      if (err === 'invalid_ip' || err === 'invalid_dmz_ip') {
        return t('IPv4 地址格式无效', 'Invalid IPv4 address');
      }
      if (err) return String(err);
      return t(fallbackZh || '保存失败，请检查参数后重试', fallbackEn || 'Save failed; verify inputs and retry');
    }

    /* ============================================================
     * Page 6: #lan — LAN, DHCPv4 Pool, DoH & Static Leases
     * ============================================================ */
    function renderLan() {
      var l = live.lan || {};
      var dhcpOn = l.dhcp_enabled !== false;
      var dohSupported = l.doh_supported === true;
      var dohOn = dohSupported && l.doh_active === true;
      var d = getDraft('lan-cfg');
      var clients = getClients();
      var staticClients = clients.filter(function (c) { return !!(c && (c.staticIp || c.static_ip)); });

      var staticHtml = staticClients.length
        ? '<div class="v3-stack-list">' + staticClients.map(function (c) {
            var cid = c.id || c.mac || '';
            var label = c.name || c.hostname || c.mac || t('未命名终端', 'Unnamed client');
            var sip = c.staticIp || c.static_ip || c.ip || '-';
            return '' +
              '<div class="apn-item">' +
                '<div class="apn-item-main">' +
                  '<div class="apn-item-title">' + esc(label) + '</div>' +
                  '<div class="apn-item-meta mono">' + esc(sip) + ' · ' + esc(c.mac || '-') + '</div>' +
                '</div>' +
                '<div class="apn-item-actions">' +
                  '<button type="button" class="button btn btn-ghost btn-sm" data-client="' + esc(cid) + '">' + esc(t('管理终端', 'Manage')) + '</button>' +
                '</div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty-inline">' + esc(t('暂无静态 DHCP 租约绑定，可在「终端管理」详情抽屉中为设备绑定固定 IP。', 'No static DHCP reservations yet. Pin a fixed IP from any client drawer.')) + '</div>';

      var activeHandoff = (lanHandoff && (lanHandoff.state === 'pending' || lanHandoff.state === 'failed'))
        ? lanHandoff
        : ((l.handoff_state === 'pending' || l.handoff_state === 'failed')
          ? {
              state: l.handoff_state,
              ip: String(l.ipaddr || ''),
              netmask: String(l.netmask || ''),
              reconnectUrl: window.location.origin + '/#lan',
              error: l.handoff_error || ''
            }
          : null);

      var handoffHtml = '';
      if (activeHandoff && (activeHandoff.state === 'pending' || activeHandoff.state === 'failed')) {
        var isHandoffFail = activeHandoff.state === 'failed';
        var isHandoffCross = isCrossOriginUrl(activeHandoff.reconnectUrl);
        handoffHtml = '' +
          '<div class="v3-subbox" data-v3-lan-handoff="' + esc(activeHandoff.state) + '">' +
            '<strong>' + esc(isHandoffFail
              ? t('LAN 网段切换失败（未切至 ' + activeHandoff.ip + '）', 'LAN Handoff Failed (did not switch to ' + activeHandoff.ip + ')')
              : t('LAN 网段切换挂起（等待新地址 ' + activeHandoff.ip + ' 生效）', 'LAN Handoff Pending (awaiting ' + activeHandoff.ip + ')')) + '</strong>' +
            '<p>' + esc(isHandoffFail
              ? (activeHandoff.error || t('br-lan 实时地址未切换至目标网段，请检查网段或网关参数后重新应用。', 'Live br-lan did not switch to the target subnet; verify parameters and retry.'))
              : (isHandoffCross
                ? t('新网段配置已写入；跨 IP 变更需跳转至新网关地址重新认证后核验 br-lan 实时地址。', 'New LAN subnet is pending reload; cross-IP handoff requires navigating to the new URL to authenticate and verify live br-lan.')
                : t('新网段配置已写入，网络重载正在切换；在成功连接并核验 br-lan 实时地址前，不会标记为已生效。', 'New LAN subnet is pending reload; it will not be marked active until live br-lan address is verified.'))) + '</p>' +
            '<div class="v3-inline-actions">' +
              '<a class="button primary btn btn-primary btn-sm" href="' + esc(activeHandoff.reconnectUrl) + '">' + esc(t('前往新地址 ', 'Open ') + activeHandoff.reconnectUrl) + '</a>' +
              '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="lan-handoff-probe">' + esc(isHandoffCross ? t('跳转新地址并核验', 'Open & Verify New Origin') : t('探测新地址是否就绪', 'Probe new gateway')) + '</button>' +
            '</div>' +
            '<p class="feedback" data-feedback="v3:lan_handoff" aria-live="polite"></p>' +
          '</div>';
      }

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml(
            'lan:dhcp',
            t('DHCPv4 地址自动分配', 'DHCPv4 address server'),
            t('关闭后接入终端需手工配置局域网 IP、掩码、网关与 DNS', 'When disabled, clients must configure IP, mask, gateway and DNS manually'),
            dhcpOn
          ) +
          switchRowHtml(
            'lan:doh_enabled',
            t('DNS-over-HTTPS (DoH) 加密解析', 'DNS-over-HTTPS (DoH) encrypted DNS'),
            dohSupported
              ? t('由 DoH 解析插件管理服务状态与上游。', 'Manage the service and upstream in the DoH plugin.')
              : t('当前纯净底座未预装 DoH 解析插件，请先在插件商店安装后启用', 'The base firmware has no DoH resolver. Install a DoH plugin from the store before enabling it.'),
            dohOn, '', true
          ) +
        '</div>' +

        '<form class="panel glass content-surface v3-card" data-v3-form="lan-cfg">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('局域网、地址池与 DNS 解析', 'LAN, DHCP Pool & DNS Resolver')) + '</h3>' +
              '<p class="muted">' + esc(t('修改网关地址或关闭 DHCP 将短暂中断终端连接，提交前会弹出确认清单。', 'Changing the gateway IP or disabling DHCP briefly interrupts LAN sessions and requires confirmation.')) + '</p>' +
            '</div>' +
            '<span class="badge ' + (dhcpOn ? 'badge-ok' : 'badge-warn') + '">' +
              esc(dhcpOn ? t('DHCP 运行中', 'DHCP Active') : t('DHCP 已关闭', 'DHCP Off')) +
            '</span>' +
          '</div>' +

          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('lan-cfg', 'ipaddr') + '" data-key="ipaddr">' +
              '<span>' + esc(t('网关 IPv4 地址', 'Gateway IPv4 address')) + '</span>' +
              '<input class="field-input mono" name="ipaddr" value="' + esc(d.ipaddr) + '" placeholder="192.168.0.1" />' +
            '</label>' +
            '<label class="' + fieldClass('lan-cfg', 'netmask') + '" data-key="netmask">' +
              '<span>' + esc(t('子网掩码', 'Subnet mask')) + '</span>' +
              '<input class="field-input mono" name="netmask" value="' + esc(d.netmask) + '" placeholder="255.255.255.0" />' +
            '</label>' +
            '<label class="' + fieldClass('lan-cfg', 'pool_start') + '" data-key="pool_start">' +
              '<span>' + esc(t('DHCP 地址池起始', 'DHCP pool start')) + '</span>' +
              '<input class="field-input mono" name="pool_start" value="' + esc(d.pool_start) + '" placeholder="192.168.0.100"' + (dhcpOn ? '' : ' disabled') + ' />' +
            '</label>' +
            '<label class="' + fieldClass('lan-cfg', 'pool_end') + '" data-key="pool_end">' +
              '<span>' + esc(t('DHCP 地址池结束', 'DHCP pool end')) + '</span>' +
              '<input class="field-input mono" name="pool_end" value="' + esc(d.pool_end) + '" placeholder="192.168.0.199"' + (dhcpOn ? '' : ' disabled') + ' />' +
            '</label>' +
            '<label class="' + fieldClass('lan-cfg', 'lease_hours') + '" data-key="lease_hours">' +
              '<span>' + esc(t('DHCP 租期（小时，1–720）', 'Lease duration (hours, 1-720)')) + '</span>' +
              '<input class="field-input" type="number" min="1" max="720" name="lease_hours" value="' + esc(d.lease_hours) + '"' + (dhcpOn ? '' : ' disabled') + ' />' +
            '</label>' +
            '<label class="' + fieldClass('lan-cfg', 'dns_fallback') + '" data-key="dns_fallback">' +
              '<span>' + esc(t('兜底明文 DNS（逗号分隔）', 'Fallback plaintext DNS (comma-separated)')) + '</span>' +
              '<input class="field-input mono" name="dns_fallback" value="' + esc(d.dns_fallback) + '" placeholder="223.5.5.5, 119.29.29.29" />' +
            '</label>' +
          '</div>' +

          '<div class="v3-subbox">' +
            '<strong>' + esc(t('配置提示', 'Resolver Note')) + ': </strong>' +
            esc(t(
              '地址池范围须与网关位于同一子网，且不能包含网关地址。',
              'DHCP pool start/end must stay within the gateway subnet without overlapping the gateway IP. Keep a fallback plaintext DNS for cold-boot bootstrap.'
            )) +
          '</div>' +

          handoffHtml +
          renderErrBox('lan-cfg') +
          footerHtml('lan-cfg', t('应用局域网配置', 'Apply LAN settings')) +
        '</form>' +

        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('DHCP 静态地址绑定摘要', 'Static DHCP Reservations Summary')) + '</h3>' +
              '<p class="muted">' + esc(t('已固定 IP 的终端将在重连后保持一致内网地址，点击可跳转调整或解绑。', 'Pinned clients always receive the same LAN IP on reconnect. Select a row to manage.')) + '</p>' +
            '</div>' +
            '<span class="badge badge-muted">' + esc(String(staticClients.length)) + '</span>' +
          '</div>' +
          staticHtml +
        '</div>';
    }

    /* ============================================================
     * Page 6: #ipv6 — IPv6 Dual-Stack & MSS Clamping
     * ============================================================ */
    function renderIpv6() {
      var st = live.ipv6 || {};
      var enabled = typeof st.enabled === 'boolean' ? st.enabled : !!(v3 && v3.ipv6 && v3.ipv6.enabled);
      var mssClamp = typeof st.mss_clamp === 'boolean' ? st.mss_clamp : !!(v3 && v3.ipv6 && v3.ipv6.mssClamp);
      var d = getDraft('ipv6');

      var wanIp6 = st.wan_ipv6 || (v3 && v3.ipv6 && v3.ipv6.wanAddr) || (live.status && live.status.wan_ipv6) || t('未分配 (仅 IPv4)', 'Unassigned (IPv4 only)');
      var lanIp6 = st.lan_ipv6 || st.ula_prefix || d.ula_prefix || 'fd00:5250::/64';
      var mtuNum = Number(d.mtu || 1420);
      var mssLabel = mssClamp && Number.isFinite(mtuNum)
        ? (mtuNum + ' / MSS ' + Math.max(1200, mtuNum - 60))
        : (String(d.mtu || 1420) + ' / ' + t('未钳制', 'Off'));

      var modeOpts = [
        { v: 'pd', l: t('DHCPv6-PD 前缀委派（推荐）', 'DHCPv6-PD Delegation (Recommended)') },
        { v: 'relay', l: t('NDP Relay 中继（无 PD 运营商兜底）', 'NDP Relay (No-PD carrier fallback)') },
        { v: 'passthrough', l: t('IPv6 透传桥接', 'IPv6 Passthrough') },
        { v: 'disabled', l: t('停用', 'Disabled') }
      ];
      var raOpts = [
        { v: 'server', l: t('SLAAC + RDNSS 自动通告', 'SLAAC + RDNSS server') },
        { v: 'relay', l: t('Relay 透传通告', 'Relay mode') },
        { v: 'disabled', l: t('关闭 RA 通告', 'Disabled') }
      ];
      var dnsOpts = [
        { v: 'auto', l: t('自动跟随运营商 RDNSS / DHCPv6', 'Follow carrier RDNSS / DHCPv6') },
        { v: 'local', l: t('仅通告本机网关 DNSv6 代理', 'Advertise router local DNSv6') },
        { v: 'ula_only', l: t('优先仅分发 IPv4 + ULA', 'Prefer IPv4 + ULA only') }
      ];

      function optsHtml(list, cur) {
        return list.map(function (o) {
          return '<option value="' + esc(o.v) + '"' + (cur === o.v ? ' selected' : '') + '>' + esc(o.l) + '</option>';
        }).join('');
      }

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml(
            'v3:ipv6_on',
            t('启用 IPv6 双栈协议 (QMI WDS Dual-IP)', 'Enable IPv6 dual-stack (QMI WDS Dual-IP)'),
            t('向蜂窝网关请求 IPv4+IPv6 双栈 PDU 会话，提供端到端公网 IPv6 连通性', 'Requests a dual-stack IPv4+IPv6 cellular PDU session for end-to-end IPv6 access'),
            enabled
          ) +
          switchRowHtml(
            'v3:ipv6_mss',
            t('TCP MSS 自动钳制 (MSS Clamping)', 'Automatic TCP MSS clamping'),
            t('动态改写 SYN 包 MSS 上限，规避 5G 核心网非对称 MTU 导致的 HTTPS 卡死黑洞', 'Clamps TCP SYN MSS to avoid asymmetric 5G core PMTU blackholes'),
            mssClamp
          ) +
        '</div>' +

        '<form class="panel glass content-surface v3-card" data-v3-form="ipv6">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('前缀分配与接口参数', 'Prefix Delegation & Interface Tuning')) + '</h3>' +
              '<p class="muted">' + esc(t('国内移动/联通/电信 5G 若未下发 /60 前缀，可切换为 NDP Relay 使内网设备直接获得单址。', 'Switch to NDP Relay if your carrier assigns only a /64 without DHCPv6-PD.')) + '</p>' +
            '</div>' +
            '<span class="badge ' + (enabled ? 'badge-ok' : 'badge-muted') + '">' +
              esc(enabled ? t('双栈已激活', 'Dual-Stack Ready') : t('仅 IPv4', 'IPv4 Only')) +
            '</span>' +
          '</div>' +

          '<div class="v3-stat-grid">' +
            '<div class="v3-stat-tile"><div class="v3-stat-k">' + esc(t('WAN IPv6 地址', 'WAN IPv6 Address')) + '</div><div class="v3-stat-v mono">' + esc(wanIp6) + '</div></div>' +
            '<div class="v3-stat-tile"><div class="v3-stat-k">' + esc(t('LAN 前缀 / ULA', 'LAN Prefix / ULA')) + '</div><div class="v3-stat-v mono">' + esc(lanIp6) + '</div></div>' +
            '<div class="v3-stat-tile"><div class="v3-stat-k">' + esc(t('WAN MTU / 钳制 MSS', 'WAN MTU / MSS Clamp')) + '</div><div class="v3-stat-v mono">' + esc(mssLabel) + '</div></div>' +
          '</div>' +

          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('ipv6', 'mode') + '" data-key="mode">' +
              '<span>' + esc(t('IPv6 工作模式', 'IPv6 mode')) + '</span>' +
              '<select class="field-input" name="mode">' + optsHtml(modeOpts, d.mode) + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('ipv6', 'ra_mode') + '" data-key="ra_mode">' +
              '<span>' + esc(t('RA 路由通告模式', 'Router Advertisement (RA)')) + '</span>' +
              '<select class="field-input" name="ra_mode">' + optsHtml(raOpts, d.ra_mode) + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('ipv6', 'mtu') + '" data-key="mtu">' +
              '<span>' + esc(t('WAN MTU (1280–1500)', 'WAN MTU (1280-1500)')) + '</span>' +
              '<input class="field-input mono" type="number" min="1280" max="1500" name="mtu" value="' + esc(d.mtu) + '" />' +
            '</label>' +
            '<label class="' + fieldClass('ipv6', 'dns_mode') + '" data-key="dns_mode">' +
              '<span>' + esc(t('IPv6 DNS 通告策略', 'IPv6 DNS policy')) + '</span>' +
              '<select class="field-input" name="dns_mode">' + optsHtml(dnsOpts, d.dns_mode) + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('ipv6', 'ula_prefix') + '" data-key="ula_prefix">' +
              '<span>' + esc(t('内网 ULA 前缀（可选，如 fd00:5250::/48）', 'Local ULA prefix (optional)')) + '</span>' +
              '<input class="field-input mono" name="ula_prefix" value="' + esc(d.ula_prefix) + '" placeholder="fd00:5250::/48" />' +
            '</label>' +
            '<label class="' + fieldClass('ipv6', 'slaac', 'task-check-field') + '" data-key="slaac">' +
              '<input type="checkbox" name="slaac"' + (d.slaac ? ' checked' : '') + ' />' +
              '<span>' + esc(t('启用 SLAAC 无状态自动配置', 'Enable SLAAC stateless addressing')) + '</span>' +
            '</label>' +
          '</div>' +

          renderErrBox('ipv6') +
          footerHtml('ipv6', t('应用 IPv6 设置', 'Apply IPv6 settings')) +
        '</form>';
    }

    /* ============================================================
     * Page 6: #multiwan — Multi-WAN Failover, TTL/HL & SFE
     * ============================================================ */
    function renderMultiwan() {
      var mw = live.multiwan || {};
      var autoRestore = typeof mw.auto_restore === 'boolean'
        ? mw.auto_restore
        : !!(v3 && v3.multiwan && v3.multiwan.autoRestore);
      var d = getDraft('multiwan');
      var ttlMode = String(d.ttl_mode || 'off');
      var ttlActive = ttlMode !== 'off';
      var sfePref = typeof mw.sfe_pref === 'boolean'
        ? mw.sfe_pref
        : ((v3 && v3.switches && v3.switches['v3:perf_sfe'] === false) ? false : true);
      var sfeActive = !ttlActive && (typeof mw.sfe_enabled === 'boolean' ? mw.sfe_enabled : sfePref);
      var targetTtlLabel = ttlMode === 'custom' ? String(d.custom_ttl || 64) : ttlMode;

      var ttlOptions = [
        { v: 'off', l: t('关闭（使用系统默认 TTL 64）', 'Off (System default TTL 64)') },
        { v: '64', l: t('固定 64（伪装 Linux/Android 本机直连）', 'Fixed 64 (Linux / Android device)') },
        { v: '65', l: t('固定 65（经路由转发后到达基站为 64）', 'Fixed 65 (Hop-compensated 64)') },
        { v: 'custom', l: t('自定义值 (32–255)', 'Custom (32-255)') }
      ].map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (ttlMode === o.v ? ' selected' : '') + '>' + esc(o.l) + '</option>';
      }).join('');

      var wanOpts = function (selected) {
        return '' +
          '<option value="cellular"' + (selected === 'cellular' ? ' selected' : '') + '>' + esc(t('5G 蜂窝网络 (rmnet_data0)', '5G Cellular (rmnet_data0)')) + '</option>' +
          '<option value="wisp"' + (selected === 'wisp' ? ' selected' : '') + '>' + esc(t('Smart WISP Wi-Fi 中继 (wlan-sta0)', 'Smart WISP Wi-Fi (wlan-sta0)')) + '</option>';
      };

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml(
            'v3:mwan_restore',
            t('主线路恢复后自动回切', 'Auto-failback when primary link recovers'),
            t('主上行连续稳定通过探测后自动将默认路由与活跃连接切回主链路', 'Automatically switches default route back once primary uplink passes stability checks'),
            autoRestore
          ) +
          '<div class="switch-row is-select">' +
            '<div class="switch-row-main">' +
              '<div class="switch-label-row">' +
                '<strong class="switch-label">' + esc(t('出站 TTL / IPv6 HopLimit 改写', 'Outbound TTL / IPv6 HopLimit rewrite')) + '</strong>' +
              '</div>' +
              '<p class="hint switch-hint">' + esc(t('通过 nftables mangle postrouting 统一出站跳数，避免下游共享终端特征识别', 'Rewrites outbound hop count via nftables mangle postrouting')) + '</p>' +
            '</div>' +
            '<select class="pref-select" data-v3-select="ttl_mode">' + ttlOptions + '</select>' +
          '</div>' +
        '</div>' +

        '<form class="panel glass content-surface v3-card" data-v3-form="multiwan">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('主备上行优先级与 SFE 硬件加速', 'Primary / Secondary WAN & SFE Acceleration')) + '</h3>' +
              '<p class="muted">' + esc(t('主链路不可达时在数秒内无缝接管至备用链路；TTL 改写仅旁路必要的 mangle 规则。', 'Seamlessly fails over to the secondary link while keeping SFE fast-path acceleration active.')) + '</p>' +
            '</div>' +
            '<span class="badge ' + (sfeActive ? 'badge-ok' : 'badge-muted') + '">' +
              esc(sfeActive
                ? t('SFE 快速转发已启用', 'SFE Fast-Path On')
                : (ttlActive ? t('TTL 改写生效 · SFE 已让行', 'TTL Active · SFE Paused') : t('标准内核转发路径', 'Standard Kernel Path'))) +
            '</span>' +
          '</div>' +

          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('multiwan', 'primary') + '" data-key="primary">' +
              '<span>' + esc(t('主上行接口 (Primary)', 'Primary WAN uplink')) + '</span>' +
              '<select class="field-input" name="primary">' + wanOpts(d.primary) + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('multiwan', 'secondary') + '" data-key="secondary">' +
              '<span>' + esc(t('备用上行接口 (Secondary)', 'Secondary failover uplink')) + '</span>' +
              '<select class="field-input" name="secondary">' + wanOpts(d.secondary) + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('multiwan', 'custom_ttl') + '" data-key="custom_ttl"' + (ttlMode === 'custom' ? '' : ' hidden') + '>' +
              '<span>' + esc(t('自定义 TTL / HL 值 (32–255)', 'Custom TTL / HL value (32-255)')) + '</span>' +
              '<input class="field-input mono" type="number" min="32" max="255" name="custom_ttl" value="' + esc(d.custom_ttl) + '" />' +
            '</label>' +
          '</div>' +

          '<div class="v3-subbox">' +
            '<strong>' + esc(t('内核加速联动状态', 'Kernel Offload Status')) + ': </strong>' +
            esc(ttlMode === 'off'
              ? (sfeActive
                ? t('TTL 改写已关闭，所有流量保持全速 SFE/IPA 转发路径。', 'TTL rewrite is off; all traffic stays on full-speed SFE/IPA offload.')
                : t('TTL 改写已关闭，当前使用标准内核转发路径（SFE 已在性能页关闭）。', 'TTL rewrite is off; standard kernel forwarding active (SFE disabled in Performance).'))
              : t('已启用 nftables 出站 TTL/HL 改写 (目标值: ' + targetTtlLabel + ')；已自动卸载 shortcut_fe_cm 让行内核 mangle 链，关闭改写后自动恢复 SFE 加速。', 'Outbound nftables TTL/HL rewrite active (target: ' + targetTtlLabel + '); shortcut_fe_cm is paused so packets traverse kernel mangle, and resumes when TTL rewrite is off.')) +
          '</div>' +

          '<div class="form-error v3-err" id="v3-mwan-err" data-v3-err="multiwan"' + (inlineErrors['multiwan'] ? '' : ' hidden') + '>' + esc(inlineErrors['multiwan'] || '') + '</div>' +
          footerHtml('multiwan', t('保存多上行策略', 'Save Multi-WAN policy')) +
        '</form>';
    }

    /* ============================================================
     * Page 7: #firewall — Zone Policy, Security Switches & Rules
     * ============================================================ */
    function renderFirewall() {
      var fw = live.firewall || {};
      var syn = typeof fw.syn_flood === 'boolean' ? fw.syn_flood : !!(v3 && v3.firewall && v3.firewall.synFlood);
      var inv = typeof fw.drop_invalid === 'boolean' ? fw.drop_invalid : (v3 && v3.firewall ? !!v3.firewall.dropInvalid : true);
      var icmp6 = typeof fw.allow_icmpv6 === 'boolean' ? fw.allow_icmpv6 : (v3 && v3.firewall ? !!v3.firewall.allowIcmpv6 : true);
      var masq = typeof fw.wan_masq === 'boolean' ? fw.wan_masq : true;
      var ping = typeof fw.wan_ping === 'boolean' ? fw.wan_ping : false;
      var rules = Array.isArray(fw.custom_rules) ? fw.custom_rules : ((v3 && v3.firewall && v3.firewall.rules) || []);
      var d = getDraft('firewall-rule');

      var rulesHtml = rules.length
        ? '<div class="v3-stack-list">' + rules.map(function (r) {
            var rid = r.id || r.name || '';
            var target = String(r.target || 'ACCEPT').toUpperCase();
            var badgeCls = target === 'ACCEPT' ? 'badge-ok' : (target === 'DROP' ? 'badge-err' : 'badge-warn');
            var disabledBadge = r.enabled === false
              ? ' <span class="badge badge-muted">' + esc(t('已暂停', 'Disabled')) + '</span>'
              : '';
            var builtinBadge = r.builtin
              ? '<span class="badge badge-muted">' + esc(t('系统基线', 'System')) + '</span>'
              : '';
            var actionBtn = r.builtin
              ? ''
              : '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="fw-rule-del" data-id="' + esc(rid) + '">' + esc(t('删除', 'Delete')) + '</button>';
            return '' +
              '<div class="apn-item">' +
                '<div class="apn-item-main">' +
                  '<div class="apn-item-title">' + esc(r.name || t('未命名规则', 'Unnamed rule')) + ' <span class="badge ' + badgeCls + '">' + esc(target) + '</span>' + disabledBadge + ' ' + builtinBadge + '</div>' +
                  '<div class="apn-item-meta mono">' + esc(String(r.src || 'wan').toUpperCase()) + ' → ' + esc(String(r.dst || 'lan').toUpperCase()) + ' · ' + esc(String(r.proto || 'tcp').toUpperCase()) + ':' + esc(r.dport || '*') + '</div>' +
                '</div>' +
                '<div class="apn-item-actions">' + actionBtn + '</div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty-inline">' + esc(t('当前无用户自定义入站规则，系统默认仅允许已建立连接回包及必要局域网管理端口。', 'No custom rules yet. Only established/related replies and local admin ports are permitted.')) + '</div>';

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml('v3:fw_syn', t('SYN Flood 洪水防御', 'SYN flood protection'), t('限制半开 TCP 连接速率，防御端口扫描与 SYN 泛洪耗尽', 'Rate-limits half-open TCP handshakes against SYN floods'), syn) +
          switchRowHtml('v3:fw_inv', t('丢弃无效连接状态包 (ct state invalid)', 'Drop invalid conntrack packets'), t('在连接跟踪前直接丢弃畸形包与伪造 ACK/FIN 报文', 'Drops malformed or out-of-state packets early in conntrack'), inv) +
          switchRowHtml('v3:fw_icmp6', t('允许 WAN 侧 ICMPv6 邻居/PMTU 协商', 'Allow WAN ICMPv6 Neighbor/PMTU'), t('IPv6 正常通信必需协议（NS/NA/RS/RA/Packet Too Big），建议保持开启', 'Required for IPv6 Neighbor Discovery and Path MTU Discovery; keep enabled'), icmp6) +
          switchRowHtml('v3:fw_masq', t('WAN NAT 伪装 (Masquerade)', 'WAN NAT Masquerade'), t('为 LAN 出站流量执行动态源地址转换（关闭将导致普通 IPv4 设备无法上网）', 'Performs outbound IPv4 source NAT on cellular/WISP uplinks'), masq) +
          switchRowHtml('v3:fw_ping', t('允许 WAN 侧 ICMP Ping 入站探测', 'Allow WAN inbound ICMP Ping'), t('默认建议关闭以隐匿设备公网/内网暴露面', 'Recommended off to minimize external probe visibility'), ping) +
        '</div>' +

        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('区域默认策略与自定义入站规则', 'Zone Policies & Custom Traffic Rules')) + '</h3>' +
              '<p class="muted">' + esc(t('底层保留对管理 SSH (:22) 与槽位救援 (:2222) 端口的防误锁保护。', 'System baseline protects LAN admin (:22) and slot rescue (:2222) access.')) + '</p>' +
            '</div>' +
            '<button type="button" class="button btn btn-secondary btn-sm" data-v3-action="fw-rule-modal">' + esc(t('+ 弹窗新建规则', '+ Add via Sheet')) + '</button>' +
          '</div>' +

          '<div class="v3-two-col">' +
            '<div class="v3-subbox">' +
              '<strong>' + esc(t('LAN → WAN 出站区域', 'LAN → WAN Outbound')) + '</strong>' +
              '<div class="muted">' + esc(t('入站: 允许 · 出站: 允许 · 转发: 允许 · IPv4 伪装: ', 'Input: ACCEPT · Output: ACCEPT · Forward: ACCEPT · Masq: ')) + esc(masq ? t('开启', 'On') : t('关闭', 'Off')) + '</div>' +
            '</div>' +
            '<div class="v3-subbox">' +
              '<strong>' + esc(t('WAN → 本机/LAN 入站区域', 'WAN → Device/LAN Inbound')) + '</strong>' +
              '<div class="muted">' + esc(t('入站: 拒绝 · 出站: 允许 · 转发: 拒绝（仅已建立连接与下方放行规则除外）', 'Input: REJECT · Output: ACCEPT · Forward: REJECT (except established & custom rules)')) + '</div>' +
            '</div>' +
          '</div>' +

          rulesHtml +

          '<form class="v3-inline-form" data-v3-form="firewall-rule">' +
            '<div class="task-field-grid">' +
              '<label class="' + fieldClass('firewall-rule', 'name') + '" data-key="name">' +
                '<span>' + esc(t('规则名称', 'Rule name')) + '</span>' +
                '<input class="field-input" name="name" value="' + esc(d.name) + '" placeholder="' + esc(t('例如：允许 WireGuard 入站', 'e.g. Allow WireGuard')) + '" />' +
              '</label>' +
              '<label class="' + fieldClass('firewall-rule', 'proto') + '" data-key="proto">' +
                '<span>' + esc(t('协议', 'Protocol')) + '</span>' +
                '<select class="field-input" name="proto">' +
                  '<option value="tcp"' + (d.proto === 'tcp' ? ' selected' : '') + '>TCP</option>' +
                  '<option value="udp"' + (d.proto === 'udp' ? ' selected' : '') + '>UDP</option>' +
                  '<option value="tcp+udp"' + (d.proto === 'tcp+udp' ? ' selected' : '') + '>TCP + UDP</option>' +
                '</select>' +
              '</label>' +
              '<label class="' + fieldClass('firewall-rule', 'dport') + '" data-key="dport">' +
                '<span>' + esc(t('目的端口 (1–65535)', 'Destination port (1-65535)')) + '</span>' +
                '<input class="field-input mono" type="number" min="1" max="65535" name="dport" value="' + esc(d.dport) + '" placeholder="51820" />' +
              '</label>' +
              '<label class="' + fieldClass('firewall-rule', 'target') + '" data-key="target">' +
                '<span>' + esc(t('动作', 'Action')) + '</span>' +
                '<select class="field-input" name="target">' +
                  '<option value="ACCEPT"' + (d.target === 'ACCEPT' ? ' selected' : '') + '>' + esc(t('允许 (ACCEPT)', 'ACCEPT')) + '</option>' +
                  '<option value="DROP"' + (d.target === 'DROP' ? ' selected' : '') + '>' + esc(t('静默丢弃 (DROP)', 'DROP')) + '</option>' +
                  '<option value="REJECT"' + (d.target === 'REJECT' ? ' selected' : '') + '>' + esc(t('拒绝并回应 (REJECT)', 'REJECT')) + '</option>' +
                '</select>' +
              '</label>' +
              '<label class="' + fieldClass('firewall-rule', 'enabled', 'task-check-field') + '" data-key="enabled">' +
                '<input type="checkbox" name="enabled"' + (d.enabled !== false ? ' checked' : '') + ' />' +
                '<span>' + esc(t('初始启用该防火墙规则', 'Enable this firewall rule initially')) + '</span>' +
              '</label>' +
            '</div>' +
            renderErrBox('firewall-rule') +
            footerHtml('firewall-rule', t('添加规则', 'Add rule')) +
          '</form>' +
        '</div>';
    }

    function openFirewallRuleModal() {
      var d = getDraft('firewall-rule-modal');
      var body = '' +
        '<form id="v3-fw-sheet-form" data-v3-form="firewall-rule-modal">' +
          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('firewall-rule-modal', 'name') + '" data-key="name">' +
              '<span>' + esc(t('规则名称', 'Rule name')) + '</span>' +
              '<input class="field-input" name="name" value="' + esc(d.name) + '" placeholder="' + esc(t('例如：允许远程调试端口', 'e.g. Allow Remote Port')) + '" />' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'proto') + '" data-key="proto">' +
              '<span>' + esc(t('协议', 'Protocol')) + '</span>' +
              '<select class="field-input" name="proto">' +
                '<option value="tcp"' + (d.proto === 'tcp' ? ' selected' : '') + '>TCP</option>' +
                '<option value="udp"' + (d.proto === 'udp' ? ' selected' : '') + '>UDP</option>' +
                '<option value="tcp+udp"' + (d.proto === 'tcp+udp' ? ' selected' : '') + '>TCP + UDP</option>' +
              '</select>' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'dport') + '" data-key="dport">' +
              '<span>' + esc(t('目的端口 (1–65535)', 'Destination port (1-65535)')) + '</span>' +
              '<input class="field-input mono" type="number" min="1" max="65535" name="dport" value="' + esc(d.dport) + '" placeholder="51820" />' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'target') + '" data-key="target">' +
              '<span>' + esc(t('动作', 'Action')) + '</span>' +
              '<select class="field-input" name="target">' +
                '<option value="ACCEPT"' + (d.target === 'ACCEPT' ? ' selected' : '') + '>' + esc(t('允许 (ACCEPT)', 'ACCEPT')) + '</option>' +
                '<option value="DROP"' + (d.target === 'DROP' ? ' selected' : '') + '>' + esc(t('丢弃 (DROP)', 'DROP')) + '</option>' +
                '<option value="REJECT"' + (d.target === 'REJECT' ? ' selected' : '') + '>' + esc(t('拒绝 (REJECT)', 'REJECT')) + '</option>' +
              '</select>' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'src') + '" data-key="src">' +
              '<span>' + esc(t('源区域', 'Source zone')) + '</span>' +
              '<select class="field-input" name="src">' +
                '<option value="wan"' + (d.src === 'wan' ? ' selected' : '') + '>WAN</option>' +
                '<option value="lan"' + (d.src === 'lan' ? ' selected' : '') + '>LAN</option>' +
              '</select>' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'dst') + '" data-key="dst">' +
              '<span>' + esc(t('目的区域', 'Destination zone')) + '</span>' +
              '<select class="field-input" name="dst">' +
                '<option value="lan"' + (d.dst === 'lan' ? ' selected' : '') + '>LAN</option>' +
                '<option value="device"' + (d.dst === 'device' ? ' selected' : '') + '>' + esc(t('本机 (Device)', 'Device')) + '</option>' +
                '<option value="wan"' + (d.dst === 'wan' ? ' selected' : '') + '>WAN</option>' +
              '</select>' +
            '</label>' +
            '<label class="' + fieldClass('firewall-rule-modal', 'enabled', 'task-check-field') + '" data-key="enabled">' +
              '<input type="checkbox" name="enabled"' + (d.enabled !== false ? ' checked' : '') + ' />' +
              '<span>' + esc(t('初始启用该防火墙规则', 'Enable this firewall rule initially')) + '</span>' +
            '</label>' +
          '</div>' +
          renderErrBox('firewall-rule-modal') +
          footerHtml('firewall-rule-modal', t('添加并应用规则', 'Add & apply rule')) +
        '</form>';
      showDialog('sheet:fw-rule', t('新建防火墙规则', 'New Firewall Rule'), body, '', 'sheet');
    }

    /* ============================================================
     * Page 7: #forward — UPnP Leases, DMZ Host & Port Forwarding
     * ============================================================ */
    function renderForward() {
      var fw = live.firewall || {};
      var upnpOn = typeof fw.upnp_enabled === 'boolean' ? fw.upnp_enabled : !!(v3 && v3.forward && v3.forward.upnp);
      var dmzOn = typeof fw.dmz_enabled === 'boolean' ? fw.dmz_enabled : !!(v3 && v3.forward && v3.forward.dmz);
      var leases = Array.isArray(fw.upnp_leases) ? fw.upnp_leases : ((v3 && v3.forward && v3.forward.upnpLeases) || []);
      var fwdRules = Array.isArray(live.forward && live.forward.rules)
        ? live.forward.rules
        : ((v3 && v3.forward && v3.forward.rules) || []);
      var dmzDraft = getDraft('dmz-host');
      var pfDraft = getDraft('port-forward');

      var leasesHtml = leases.length
        ? '<div class="v3-stack-list">' + leases.map(function (ls, idx) {
            var lid = ls.id != null ? ls.id : (String(ls.proto || 'tcp') + ':' + String(ls.ext_port || ls.port || idx));
            var proto = String(ls.proto || 'TCP').toUpperCase();
            var extPort = ls.ext_port != null ? ls.ext_port : (ls.port || '-');
            var intTarget = (ls.int_ip || ls.ip || '-') + ':' + (ls.int_port || extPort);
            return '' +
              '<div class="apn-item">' +
                '<div class="apn-item-main">' +
                  '<div class="apn-item-title">' + esc(ls.desc || ls.name || t('动态端口映射', 'Dynamic UPnP lease')) + ' <span class="badge badge-muted">' + esc(proto) + '</span></div>' +
                  '<div class="apn-item-meta mono">' + esc(t('外部 :', 'Ext :') + String(extPort) + ' → ' + intTarget) + '</div>' +
                '</div>' +
                '<div class="apn-item-actions">' +
                  '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="upnp-lease-del" data-id="' + esc(lid) + '" data-proto="' + esc(String(ls.proto || 'tcp').toLowerCase()) + '" data-port="' + esc(extPort) + '">' +
                    esc(t('释放映射', 'Revoke')) +
                  '</button>' +
                '</div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty-inline">' + esc(t('当前无活动 UPnP / NAT-PMP 动态映射租约。', 'No active UPnP / NAT-PMP leases.')) + '</div>';

      var fwdHtml = fwdRules.length
        ? '<div class="v3-stack-list">' + fwdRules.map(function (r) {
            var rid = r.id || r.name || '';
            var on = r.enabled !== false;
            var targetStr = (r.dest_ip || '') + ':' + (r.dest_port || r.src_dport || '');
            return '' +
              '<div class="apn-item">' +
                '<div class="apn-item-main">' +
                  '<div class="apn-item-title">' + esc(r.name || t('端口转发规则', 'Port forward')) +
                    ' <span class="badge ' + (on ? 'badge-ok' : 'badge-muted') + '">' + esc(on ? t('已启用', 'Enabled') : t('已暂停', 'Paused')) + '</span>' +
                  '</div>' +
                  '<div class="apn-item-meta mono">' + esc(String(r.proto || 'tcp').toUpperCase()) + ' :' + esc(r.src_dport || '') + ' → ' + esc(targetStr) + '</div>' +
                '</div>' +
                '<div class="apn-item-actions">' +
                  '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="fwd-rule-toggle" data-id="' + esc(rid) + '">' + esc(on ? t('暂停', 'Pause') : t('启用', 'Enable')) + '</button>' +
                  '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="fwd-rule-del" data-id="' + esc(rid) + '">' + esc(t('删除', 'Delete')) + '</button>' +
                '</div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty-inline">' + esc(t('尚未配置静态端口转发规则。', 'No static port forwarding rules configured yet.')) + '</div>';

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml('v3:upnp_on', t('启用 UPnP / NAT-PMP 自动端口映射', 'Enable UPnP / NAT-PMP auto mapping'), t('允许局域网游戏主机或 P2P 应用自动申请临时入站端口映射', 'Allows LAN consoles and apps to request dynamic inbound ports'), upnpOn) +
          switchRowHtml('v3:dmz_on', t('启用 DMZ 主机暴露', 'Enable DMZ host exposure'), t('将未匹配特定转发规则的所有外部入站连接转交指定内网主机（高风险）', 'Forwards all unmatched inbound WAN traffic to the designated LAN host (high risk)'), dmzOn) +
        '</div>' +

        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('DMZ 主机与 UPnP 动态租约', 'DMZ Host & Active UPnP Leases')) + '</h3>' +
              '<p class="muted">' + esc(t('DMZ 主机不能设为网关自身 IP；可对可疑 UPnP 租约一键释放。', 'DMZ host cannot point to the router gateway IP. Revoke suspicious UPnP leases below.')) + '</p>' +
            '</div>' +
            '<span class="badge ' + (dmzOn ? 'badge-warn' : 'badge-muted') + '">' +
              esc(dmzOn ? t('DMZ 已开启', 'DMZ Active') : t('DMZ 未开启', 'DMZ Off')) +
            '</span>' +
          '</div>' +

          '<form class="v3-inline-form" data-v3-form="dmz-host">' +
            '<div class="task-field-grid">' +
              '<label class="' + fieldClass('dmz-host', 'dmz_ip') + '" data-key="dmz_ip">' +
                '<span>' + esc(t('DMZ 目标内网 IPv4', 'DMZ target LAN IPv4')) + '</span>' +
                '<input class="field-input mono" name="dmz_ip" value="' + esc(dmzDraft.dmz_ip) + '" placeholder="192.168.0.50" />' +
              '</label>' +
            '</div>' +
            renderErrBox('dmz-host') +
            footerHtml('dmz-host', t('保存 DMZ 主机', 'Save DMZ host')) +
          '</form>' +

          '<div class="v3-section-subhead">' + esc(t('当前 UPnP 动态映射列表', 'Active UPnP Dynamic Leases')) + ' (' + leases.length + ')</div>' +
          leasesHtml +
        '</div>' +

        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('静态端口转发规则', 'Static Port Forwarding Rules')) + '</h3>' +
              '<p class="muted">' + esc(t('自动检测同一协议下外部端口重叠及与 UPnP 租约的冲突。', 'Automatically checks external port overlaps across rules and UPnP leases.')) + '</p>' +
            '</div>' +
            '<span class="badge badge-muted">' + esc(String(fwdRules.length)) + '</span>' +
          '</div>' +

          fwdHtml +

          '<form class="v3-inline-form" data-v3-form="port-forward">' +
            '<div class="task-field-grid">' +
              '<label class="' + fieldClass('port-forward', 'name') + '" data-key="name">' +
                '<span>' + esc(t('规则备注名称', 'Rule name')) + '</span>' +
                '<input class="field-input" name="name" value="' + esc(pfDraft.name) + '" placeholder="' + esc(t('例如：NAS WebDAV', 'e.g. NAS WebDAV')) + '" />' +
              '</label>' +
              '<label class="' + fieldClass('port-forward', 'proto') + '" data-key="proto">' +
                '<span>' + esc(t('协议', 'Protocol')) + '</span>' +
                '<select class="field-input" name="proto">' +
                  '<option value="tcp"' + (pfDraft.proto === 'tcp' ? ' selected' : '') + '>TCP</option>' +
                  '<option value="udp"' + (pfDraft.proto === 'udp' ? ' selected' : '') + '>UDP</option>' +
                  '<option value="tcp+udp"' + (pfDraft.proto === 'tcp+udp' ? ' selected' : '') + '>TCP + UDP</option>' +
                '</select>' +
              '</label>' +
              '<label class="' + fieldClass('port-forward', 'src_dport') + '" data-key="src_dport">' +
                '<span>' + esc(t('外部端口 (1–65535)', 'External port (1-65535)')) + '</span>' +
                '<input class="field-input mono" type="number" min="1" max="65535" name="src_dport" value="' + esc(pfDraft.src_dport) + '" placeholder="8443" />' +
              '</label>' +
              '<label class="' + fieldClass('port-forward', 'target') + '" data-key="target">' +
                '<span>' + esc(t('内部目标 (IP:端口)', 'Internal target (IP:port)')) + '</span>' +
                '<input class="field-input mono" name="target" value="' + esc(pfDraft.target) + '" placeholder="192.168.0.88:443" />' +
              '</label>' +
              '<label class="' + fieldClass('port-forward', 'enabled', 'task-check-field') + '" data-key="enabled">' +
                '<input type="checkbox" name="enabled"' + (pfDraft.enabled !== false ? ' checked' : '') + ' />' +
                '<span>' + esc(t('初始启用该端口转发规则', 'Enable this port forward rule initially')) + '</span>' +
              '</label>' +
            '</div>' +
            renderErrBox('port-forward') +
            footerHtml('port-forward', t('添加转发规则', 'Add port forward')) +
          '</form>' +
        '</div>';
    }

    /* ============================================================
     * Page 7: #qos — fq_codel SQM & ECN
     * ============================================================ */
    function renderQos() {
      var q = live.qos || {};
      var enabled = typeof q.enabled === 'boolean' ? q.enabled : !!(v3 && v3.qos && v3.qos.enabled);
      var ecn = typeof q.ecn === 'boolean' ? q.ecn : (v3 && v3.qos ? !!v3.qos.ecn : true);
      var tcAvailable = (q.tc_available !== false) && (q.shaping_supported !== false);
      var d = getDraft('qos');

      var prioOpts = [
        { v: 'balanced', l: t('均衡公平队列（默认推荐）', 'Balanced fair queueing (Default)') },
        { v: 'gaming', l: t('游戏/实时语音低抖动优先', 'Gaming / Low-jitter interactive priority') },
        { v: 'streaming', l: t('流媒体与会议高吞吐优先', 'Streaming & video meeting priority') }
      ].map(function (o) {
        return '<option value="' + esc(o.v) + '"' + (d.priority_mode === o.v ? ' selected' : '') + '>' + esc(o.l) + '</option>';
      }).join('');

      var tcBadge = !tcAvailable
        ? '<span class="badge badge-warn">' + esc(t('未内置 tc · 仅保存策略', 'tc absent · Policy only')) + '</span>'
        : '<span class="badge ' + (enabled ? 'badge-ok' : 'badge-muted') + '">' +
            esc(enabled ? t('SQM 生效中', 'SQM Active') : t('已旁路', 'Bypassed')) +
          '</span>';

      var tcNoteHtml = !tcAvailable
        ? '<p class="disabled-reason">' + esc(t(
            '当前设备固件未内置内核 tc（traffic control）工具，上下行速率整形与队列调度控制已禁用；上方 SQM / ECN 策略开关仍可持久化保存并在固件启用 tc 后自动接管。',
            'Kernel tc (traffic control) is absent in this firmware, so bandwidth shaping and profile controls are disabled; SQM/ECN policy preferences above remain saved for when tc is available.'
          )) + '</p>'
        : '';

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml('v3:qos_on', t('启用 fq_codel 智能队列管理 (SQM)', 'Enable fq_codel Smart Queue Management (SQM)'), t('在大流量下载/上传时抑制 Bufferbloat 缓冲膨胀，稳定游戏与通话延迟（状态随策略持久化）', 'Controls bufferbloat under heavy load to keep latency low for calls and gaming (policy persisted across reboots)'), enabled) +
          switchRowHtml('v3:qos_ecn', t('启用双向 ECN 显式拥塞通知', 'Enable bidirectional ECN marking'), t('在队列接近上限时通过 IP ECN 标记温和降速而非直接丢包（状态随策略持久化）', 'Marks packets with ECN before dropping to smooth TCP congestion backoff (policy persisted)'), ecn) +
        '</div>' +

        '<form class="panel glass content-surface v3-card" data-v3-form="qos">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('上下行整形带宽与优先级策略', 'Bandwidth Shaping & Priority Mode')) + '</h3>' +
              '<p class="muted">' + esc(t('队列算法：fq_codel · 绑定接口：' + (q.iface || 'rmnet_data0'), 'Algorithm: fq_codel · Interface: ' + (q.iface || 'rmnet_data0'))) + '</p>' +
            '</div>' +
            tcBadge +
          '</div>' +

          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('qos', 'dl_mbps') + '" data-key="dl_mbps">' +
              '<span>' + esc(t('下行整形上限 (Mbps，0=不限速)', 'Download limit (Mbps, 0=unlimited)')) + '</span>' +
              '<input class="field-input mono" type="number" min="0" max="2000" name="dl_mbps" value="' + esc(d.dl_mbps) + '"' + (tcAvailable ? '' : ' disabled') + ' />' +
            '</label>' +
            '<label class="' + fieldClass('qos', 'ul_mbps') + '" data-key="ul_mbps">' +
              '<span>' + esc(t('上行整形上限 (Mbps，0=不限速)', 'Upload limit (Mbps, 0=unlimited)')) + '</span>' +
              '<input class="field-input mono" type="number" min="0" max="500" name="ul_mbps" value="' + esc(d.ul_mbps) + '"' + (tcAvailable ? '' : ' disabled') + ' />' +
            '</label>' +
            '<label class="' + fieldClass('qos', 'priority_mode') + '" data-key="priority_mode">' +
              '<span>' + esc(t('流量调度策略', 'Traffic scheduling profile')) + '</span>' +
              '<select class="field-input" name="priority_mode"' + (tcAvailable ? '' : ' disabled') + '>' + prioOpts + '</select>' +
            '</label>' +
          '</div>' +
          tcNoteHtml +

          '<div class="v3-subbox">' +
            '<strong>' + esc(t('带宽设定建议', 'Shaping Tip')) + ': </strong>' +
            esc(t('推荐将上限设为本机实测峰值速率的 85%–90%（填 0 表示仅做公平排队而不限速；非 0 时下行范围 5–2000 Mbps，上行范围 2–500 Mbps）。', 'Set limits to 85%-90% of measured throughput for lowest latency, or 0 for unthrottled fair queueing (5-2000 Mbps down / 2-500 Mbps up when active).')) +
          '</div>' +

          renderErrBox('qos') +
          footerHtml('qos', t('应用 QoS 参数', 'Apply QoS settings')) +
        '</form>';
    }

    /* ============================================================
     * Page 8: #tasks — Scheduled Tasks (Search, 5/Page, Sheet, >=900s Guard)
     * ============================================================ */
    function renderTasksRowsHtml() {
      var allTasks = Array.isArray(live.tasks && live.tasks.tasks) ? live.tasks.tasks : [];
      var q = String(taskUi.query || '').trim().toLowerCase();
      var filtered = allTasks.filter(function (tk) {
        if (!q) return true;
        var hay = [
          tk.name || '',
          tk.kind || '',
          taskKindLabel(tk.kind),
          tk.time_hhmm || '',
          taskWeekdayLabel(tk.days)
        ].join(' ').toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      var total = filtered.length;
      var pages = Math.max(1, Math.ceil(total / taskUi.pageSize));
      if (taskUi.page > pages) taskUi.page = pages;
      if (taskUi.page < 1) taskUi.page = 1;
      var start = (taskUi.page - 1) * taskUi.pageSize;
      var slice = filtered.slice(start, start + taskUi.pageSize);

      var listHtml = slice.length
        ? '<div class="task-rows">' + slice.map(function (tk) {
            var id = String(tk.id || '');
            var on = tk.enabled !== false;
            return '' +
              '<div class="task-row-item">' +
                '<button type="button" class="task-row-main" data-v3-action="task-detail" data-id="' + esc(id) + '">' +
                  '<div class="task-row-title">' + esc(tk.name || taskKindLabel(tk.kind)) + '</div>' +
                  '<div class="task-row-meta mono">' +
                    esc(String(tk.time_hhmm || '--:--') + ' · ' + taskWeekdayLabel(tk.days) + ' · ' + taskKindLabel(tk.kind)) +
                  '</div>' +
                '</button>' +
                '<div class="task-row-side">' +
                  '<span class="badge ' + (on ? 'badge-ok' : 'badge-muted') + '">' + esc(on ? t('已启用', 'Active') : t('已暂停', 'Paused')) + '</span>' +
                  ui.switchHtml('row:tasks:' + id, on, tk.name || taskKindLabel(tk.kind)) +
                '</div>' +
              '</div>';
          }).join('') + '</div>'
        : '<div class="empty-inline">' + esc(q ? t('没有匹配当前搜索条件的计划任务。', 'No scheduled tasks match your search.') : t('暂无定时计划任务，点击右上角「新增任务」创建。', 'No scheduled tasks yet. Click "New Task" to create one.')) + '</div>';

      var pagerHtml = '' +
        '<div class="task-pager">' +
          '<span class="muted mono">' + esc(t('第 ' + taskUi.page + ' / ' + pages + ' 页 · 共 ' + total + ' 项', 'Page ' + taskUi.page + ' / ' + pages + ' · ' + total + ' total')) + '</span>' +
          '<div class="task-pager-btns">' +
            '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="task-page" data-dir="prev"' + (taskUi.page <= 1 ? ' disabled' : '') + '>' + esc(t('上一页', 'Prev')) + '</button>' +
            '<button type="button" class="button btn btn-ghost btn-sm" data-v3-action="task-page" data-dir="next"' + (taskUi.page >= pages ? ' disabled' : '') + '>' + esc(t('下一页', 'Next')) + '</button>' +
          '</div>' +
        '</div>';

      return listHtml + pagerHtml;
    }

    function renderTasks() {
      var tkData = live.tasks || {};
      var uptime = Number(tkData.uptime_s != null ? tkData.uptime_s : 0);
      var guardReady = tkData.reboot_guard_ready != null ? !!tkData.reboot_guard_ready : uptime >= 900;
      var clockSynced = !!tkData.clock_synced;
      var consec = Number(tkData.consecutive_reboots != null ? tkData.consecutive_reboots : 0);

      var uptimeBadge = guardReady
        ? '<span class="badge badge-ok">' + esc(t('熔断保护已就绪 (运行 ' + uptime + 's ≥ 900s)', 'Guard Ready (' + uptime + 's >= 900s)')) + '</span>'
        : '<span class="badge badge-warn">' + esc(t('冷静期内 (' + uptime + 's / 900s)', 'Cooldown (' + uptime + 's / 900s)')) + '</span>';

      return '' +
        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('定时任务列表', 'Scheduled Tasks')) + '</h3>' +
              '<p class="muted">' + esc(t('点击任意任务行打开详情编辑抽屉，支持按名称、动作或星期检索并每页展示 5 项。', 'Select any task row to edit its schedule and action. Search filters live at 5 items per page.')) + '</p>' +
            '</div>' +
            '<div class="task-list-tools">' +
              '<input class="field-input field-input-sm" type="search" data-v3-task-search value="' + esc(taskUi.query) + '" placeholder="' + esc(t('搜索任务名称或动作…', 'Search task or action…')) + '" />' +
              '<button type="button" class="button primary btn btn-primary btn-sm" data-v3-action="task-new">' + esc(t('+ 新增任务', '+ New Task')) + '</button>' +
            '</div>' +
          '</div>' +
          '<div id="v3-task-list-wrap">' +
            renderTasksRowsHtml() +
          '</div>' +
        '</div>' +

        '<div class="panel glass content-surface v3-card">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('防死循环重启熔断保护', 'Reboot-Loop Circuit Breaker')) + '</h3>' +
              '<p class="muted">' + esc(t('防止时钟未同步或系统启动未满 15 分钟 (900 秒) 时误触发定时重启导致无限循环重启。', 'Prevents scheduled reboots from triggering before NTP sync or within the first 900s after boot.')) + '</p>' +
            '</div>' +
            uptimeBadge +
          '</div>' +
          '<div class="v3-stat-grid">' +
            '<div class="v3-stat-tile">' +
              '<div class="v3-stat-k">' + esc(t('重启最小运行时长门限', 'Minimum Uptime Threshold')) + '</div>' +
              '<div class="v3-stat-v mono">' + esc(uptime + 's / 900s') + '</div>' +
            '</div>' +
            '<div class="v3-stat-tile">' +
              '<div class="v3-stat-k">' + esc(t('系统时钟同步状态', 'Clock Sync Status')) + '</div>' +
              '<div class="v3-stat-v">' + esc(clockSynced ? t('已授时校准', 'Clock Synced') : t('等待授时（拒绝重启任务）', 'Unsynced (Reboot blocked)')) + '</div>' +
            '</div>' +
            '<div class="v3-stat-tile">' +
              '<div class="v3-stat-k">' + esc(t('连续自动重启计数', 'Consecutive Auto-Reboots')) + '</div>' +
              '<div class="v3-stat-v mono">' + esc(consec + ' / 2') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    function openTaskSheet(idOrNew) {
      if (idOrNew === null) {
        taskUi.isNew = true;
        taskUi.editingId = null;
      } else {
        taskUi.isNew = false;
        taskUi.editingId = String(idOrNew);
      }
      resetDraft('task-save');
      var d = getDraft('task-save');
      var kindOpts = TASK_KINDS.map(function (k) {
        return '<option value="' + esc(k.id) + '"' + (d.kind === k.id ? ' selected' : '') + '>' + esc(t(k.zh, k.en)) + '</option>';
      }).join('');

      var isPresetDay = TASK_WEEKDAYS.some(function (w) { return w.id === d.days; });
      var weekdayBtns = TASK_WEEKDAYS.map(function (w) {
        var active = d.days === w.id;
        return '<button type="button" data-v3-action="task-weekday" data-days="' + esc(w.id) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + esc(t(w.zh, w.en)) + '</button>';
      }).join('');

      var deleteBtn = taskUi.isNew
        ? ''
        : '<button type="button" class="button danger btn btn-danger btn-sm" data-v3-action="task-del" data-id="' + esc(d.id) + '">' + esc(t('删除任务', 'Delete task')) + '</button>';

      var body = '' +
        '<form id="v3-task-sheet-form" data-v3-form="task-save">' +
          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('task-save', 'name') + '" data-key="name">' +
              '<span>' + esc(t('任务名称', 'Task name')) + '</span>' +
              '<input class="field-input" name="name" value="' + esc(d.name) + '" placeholder="' + esc(t('例如：凌晨 04:00 校准时钟', 'e.g. 04:00 Clock Sync')) + '" />' +
            '</label>' +
            '<label class="' + fieldClass('task-save', 'kind') + '" data-key="kind">' +
              '<span>' + esc(t('执行动作', 'Action type')) + '</span>' +
              '<select class="field-input" name="kind">' + kindOpts + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('task-save', 'time_hhmm') + '" data-key="time_hhmm">' +
              '<span>' + esc(t('触发时刻 (24 小时制 HH:MM)', 'Trigger time (24h HH:MM)')) + '</span>' +
              '<input class="field-input mono" name="time_hhmm" value="' + esc(d.time_hhmm) + '" placeholder="04:00" />' +
            '</label>' +
            '<div class="' + fieldClass('task-save', 'days') + '" data-key="days">' +
              '<span>' + esc(t('重复周期', 'Repeat schedule')) + '</span>' +
              '<div class="segmented v3-seg-wrap" data-v3-weekdays role="group" aria-label="' + esc(t('重复周期', 'Repeat schedule')) + '">' + weekdayBtns + '</div>' +
              '<input class="field-input mono" name="days" value="' + esc(d.days) + '" placeholder="*/1-5/0,6"' + (isPresetDay ? '' : '') + ' />' +
            '</div>' +
            '<label class="' + fieldClass('task-save', 'enabled', 'task-check-field') + '" data-key="enabled">' +
              '<input type="checkbox" name="enabled"' + (d.enabled ? ' checked' : '') + ' />' +
              '<span>' + esc(t('创建/保存后立即启用该计划任务', 'Enable this scheduled task immediately')) + '</span>' +
            '</label>' +
          '</div>' +
          '<div class="v3-subbox">' +
            '<strong>' + esc(t('执行保护说明', 'Execution Guard')) + ': </strong>' +
            esc(t('重启类任务受 900s 运行时长与时钟同步门限双重保护；所有时间按设备当前本地时区执行。', 'Reboot tasks enforce the >=900s uptime and clock-sync guard; times follow the router local timezone.')) +
          '</div>' +
          renderErrBox('task-save') +
          footerHtml('task-save', taskUi.isNew ? t('创建任务', 'Create task') : t('保存修改', 'Save changes'), deleteBtn) +
        '</form>';

      showDialog(
        'sheet:tasks',
        taskUi.isNew ? t('新增定时计划任务', 'New Scheduled Task') : t('编辑定时计划任务', 'Edit Scheduled Task'),
        body,
        '',
        'sheet'
      );
      var formEl = document.getElementById('v3-task-sheet-form');
      if (formEl && taskUi.isNew) {
        formEl.dataset.v3Dirty = '1';
        var subBtn = formEl.querySelector('button[type="submit"]');
        if (subBtn) subBtn.removeAttribute('disabled');
      }
    }

    /* ============================================================
     * Page 8: #recovery — 3-Stage Self-Healing Ladder & Drill
     * ============================================================ */
    function renderRecovery() {
      var rec = live.recovery || {};
      var wdOn = typeof rec.enabled === 'boolean' ? rec.enabled : !!(v3 && v3.recovery && v3.recovery.watchdog);
      var ssrOn = typeof rec.ssr_enabled === 'boolean' ? rec.ssr_enabled : (v3 && v3.recovery ? !!v3.recovery.ssrEnabled : true);
      var d = getDraft('recovery');
      var drill = rec.last_drill || (v3 && v3.recovery && v3.recovery.lastDrill) || '';
      var drillText = typeof drill === 'string' ? drill : (drill ? JSON.stringify(drill, null, 2) : '');

      var intervalOpts = ['15', '30', '60', '120'].map(function (sec) {
        return '<option value="' + sec + '"' + (String(d.interval_sec) === sec ? ' selected' : '') + '>' + esc(sec + ' ' + t('秒', 'sec')) + '</option>';
      }).join('');

      return '' +
        '<div class="panel glass content-surface switch-card">' +
          switchRowHtml(
            'v3:rec_wd',
            t('启用蜂窝假死检测与渐进式自愈看门狗', 'Enable cellular stall detection & progressive self-heal'),
            t('当蜂窝数据链路连续探测失败达到阈值时，按三阶梯逐级恢复而避免直接盲目重启', 'Executes the 3-stage escalation ladder when cellular probes fail consecutively'),
            wdOn
          ) +
          switchRowHtml(
            'v3:rec_ssr',
            t('允许 Qualcomm MPSS 基带子系统独立热复位 (SSR)', 'Allow Qualcomm MPSS baseband Subsystem Restart (SSR)'),
            t('第二阶梯自愈优先通过 sysfs subsys_restart 独立复位基带（仅断流数秒，不重启 Linux 与 Wi-Fi）', 'Stage-2 preferentially resets only the MPSS modem via SSR without rebooting OpenWrt or Wi-Fi'),
            ssrOn
          ) +
        '</div>' +

        '<form class="panel glass content-surface v3-card" data-v3-form="recovery">' +
          '<div class="v3-card-head">' +
            '<div>' +
              '<h3>' + esc(t('三阶梯渐进式自愈阶梯与探测参数', '3-Stage Self-Healing Ladder & Watchdog Parameters')) + '</h3>' +
              '<p class="muted">' + esc(t('优先轻量重拨与基带独立复位；第 3 级整机重启默认关闭，需勾选下方高风险确认框并受 ≥ 6 小时防死循环熔断限制。', 'Starts with lightweight reconnect and isolated modem SSR; Stage-3 full reboot requires explicit opt-in and enforces a >=6h circuit breaker.')) + '</p>' +
            '</div>' +
            '<button type="button" class="button btn btn-secondary btn-sm" data-v3-action="rec-drill">' + esc(t('模拟触发一级自愈演练', 'Run Stage-1 self-heal drill')) + '</button>' +
          '</div>' +

          '<div class="v3-stack-list">' +
            '<div class="v3-subbox">' +
              '<strong>' + esc(t('第 1 级 · 轻量重拨与路由刷新', 'Stage 1 · Lightweight Re-dial & Route Refresh')) + '</strong>' +
              '<div class="muted">' + esc(t('触发接口重连 (ifup wwan) 与 QMI WDS 会话重建，对局域网设备零影响，耗时约 3–5 秒。', 'Refreshes wwan / QMI WDS PDU session in ~3-5s with zero LAN outage.')) + '</div>' +
            '</div>' +
            '<div class="v3-subbox">' +
              '<strong>' + esc(t('第 2 级 · 基带独立热复位 / 自动切卡', 'Stage 2 · Isolated MPSS SSR / SIM Failover')) + '</strong>' +
              '<div class="muted">' + esc(t('若第 1 级无效，触发 Qualcomm MPSS 独立热复位（' + (ssrOn ? t('已启用', 'Enabled') : t('已禁用，降级为 CFUN 射频重启', 'Disabled, falls back to CFUN reset')) + '），保持 Wi-Fi 与管理后台在线。', 'Triggers isolated MPSS SSR (' + (ssrOn ? 'Enabled' : 'Disabled -> CFUN fallback') + ') while keeping Wi-Fi and Web UI online.')) + '</div>' +
            '</div>' +
            '<div class="v3-subbox">' +
              '<strong>' + esc(t('第 3 级 · 受控兜底整机重启（≥ 6 小时熔断）', 'Stage 3 · Controlled Full Reboot (>= 6h Circuit Breaker)')) + '</strong>' +
              '<div class="muted">' + esc(t('仅在连续 2 轮基带复位仍无法恢复且已显式勾选下方确认时执行，6 小时冷却期内绝不重复触发。', 'Runs only after Stage 2 fails twice AND explicit opt-in below is checked, throttled by a 6-hour cooldown.')) + '</div>' +
            '</div>' +
          '</div>' +

          (drillText ? '<pre class="v3-mini-pre">' + esc(drillText) + '</pre>' : '') +

          '<div class="task-field-grid">' +
            '<label class="' + fieldClass('recovery', 'interval_sec') + '" data-key="interval_sec">' +
              '<span>' + esc(t('探测周期 (秒)', 'Probe interval (sec)')) + '</span>' +
              '<select class="field-input" name="interval_sec">' + intervalOpts + '</select>' +
            '</label>' +
            '<label class="' + fieldClass('recovery', 'fail_threshold') + '" data-key="fail_threshold">' +
              '<span>' + esc(t('连续失败触发阈值 (次)', 'Consecutive failure threshold')) + '</span>' +
              '<input class="field-input mono" type="number" min="1" max="20" name="fail_threshold" value="' + esc(d.fail_threshold) + '" />' +
            '</label>' +
            '<label class="' + fieldClass('recovery', 'cooldown_min') + '" data-key="cooldown_min">' +
              '<span>' + esc(t('自愈最小冷却时间 (分钟)', 'Minimum cooldown (min)')) + '</span>' +
              '<input class="field-input mono" type="number" min="5" max="1440" name="cooldown_min" value="' + esc(d.cooldown_min) + '" />' +
            '</label>' +
            '<label class="' + fieldClass('recovery', 'ping_targets') + '" data-key="ping_targets">' +
              '<span>' + esc(t('探活目标列表（逗号分隔 IP/域名）', 'Probe targets (comma-separated IP/host)')) + '</span>' +
              '<input class="field-input mono" name="ping_targets" value="' + esc(d.ping_targets) + '" placeholder="223.5.5.5, 119.29.29.29" />' +
            '</label>' +
            '<label class="' + fieldClass('recovery', 'stage3_reboot_allowed', 'task-check-field') + '" data-key="stage3_reboot_allowed">' +
              '<input type="checkbox" name="stage3_reboot_allowed"' + (d.stage3_reboot_allowed ? ' checked' : '') + ' />' +
              '<span>' + esc(t('允许第 3 级受控兜底整机重启（强制执行 ≥ 6 小时防死循环熔断）', 'Allow Stage-3 controlled reboot (enforces >= 6h reboot-loop circuit breaker)')) + '</span>' +
            '</label>' +
          '</div>' +

          renderErrBox('recovery') +
          footerHtml('recovery', t('保存自愈策略', 'Save self-heal policy')) +
        '</form>';
    }

    function render(scene) {
      ensureLiveSlices();
      var bodyFn = null;
      if (scene === 'lan') bodyFn = renderLan;
      else if (scene === 'ipv6') bodyFn = renderIpv6;
      else if (scene === 'multiwan') bodyFn = renderMultiwan;
      else if (scene === 'firewall') bodyFn = renderFirewall;
      else if (scene === 'forward') bodyFn = renderForward;
      else if (scene === 'qos') bodyFn = renderQos;
      else if (scene === 'tasks') bodyFn = renderTasks;
      else if (scene === 'recovery') bodyFn = renderRecovery;
      if (!bodyFn) return '';
      return pageWrap(scene, bodyFn);
    }

    /* ============================================================
     * Switch Handler (supports (key, el) and (key, checked, el))
     * ============================================================ */
    async function handleSwitch(key, checkedOrEl, maybeEl) {
      var el = typeof checkedOrEl === 'boolean' ? maybeEl : checkedOrEl;
      var nextChecked = typeof checkedOrEl === 'boolean'
        ? checkedOrEl
        : (el ? el.getAttribute('aria-checked') !== 'true' : false);

      if (!key) return false;
      ensureLiveSlices();

      if (key === 'lan:dhcp') {
        if (!nextChecked) {
          var okOff = await ui.confirm({
            title: t('关闭 DHCPv4 服务器', 'Disable DHCPv4 Server'),
            body: t(
              '关闭 DHCPv4 后，新接入与续租终端将无法自动获取 IPv4 地址和网关路由。确认立即关闭？',
              'Disabling DHCPv4 prevents LAN clients from obtaining IPv4 leases automatically. Continue?'
            ),
            confirm: t('确认关闭', 'Disable DHCP'),
            danger: true
          });
          if (!okOff) return true;
        }
        return ui.commitSwitch(el, key, async function () {
          var res = await api.post('lan_set', { dhcp_enabled: nextChecked });
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('lan');
          toast(nextChecked ? t('DHCPv4 服务器已启用', 'DHCPv4 server enabled') : t('DHCPv4 服务器已关闭', 'DHCPv4 server disabled'));
          refresh();
          return true;
        });
      }

      if (key === 'lan:doh_enabled') return true;

      if (key === 'v3:ipv6_on' || key === 'v3:ipv6_mss') {
        return ui.commitSwitch(el, key, async function () {
          var payload = key === 'v3:ipv6_on' ? { enabled: nextChecked } : { mss_clamp: nextChecked };
          var res = await api.post('ipv6_set', payload);
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('ipv6');
          toast(t('IPv6 状态已更新', 'IPv6 state updated'));
          refresh();
          return true;
        });
      }

      if (key === 'v3:mwan_restore') {
        return ui.commitSwitch(el, key, async function () {
          var res = await api.post('multiwan_set', { auto_restore: nextChecked });
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          var dRes = unwrap(res);
          applyState({ multiwan: dRes && dRes.primary ? dRes : { auto_restore: nextChecked } });
          if (!drafts['multiwan'] || getDirtyKeys('multiwan').length === 0) {
            resetDraft('multiwan', Number(dRes.config_rev || (api.getRev && api.getRev()) || 0));
          }
          toast(nextChecked ? t('已开启主链路自动回切', 'Auto-failback enabled') : t('已关闭主链路自动回切', 'Auto-failback disabled'));
          return true;
        });
      }

      var fwSwitchMap = {
        'v3:fw_syn': 'syn_flood',
        'v3:fw_inv': 'drop_invalid',
        'v3:fw_icmp6': 'allow_icmpv6',
        'v3:fw_masq': 'wan_masq',
        'v3:fw_ping': 'wan_ping',
        'v3:upnp_on': 'upnp_enabled'
      };
      if (fwSwitchMap[key]) {
        if (key === 'v3:fw_icmp6' && !nextChecked) {
          var okIcmp = await ui.confirm({
            title: t('关闭 WAN ICMPv6 警告', 'Disable WAN ICMPv6 Warning'),
            body: t(
              '拦截 WAN 侧 ICMPv6 会破坏邻居发现与 Path MTU 协商，可能导致 IPv6 网页无法打开。确认关闭？',
              'Blocking WAN ICMPv6 breaks Neighbor Discovery and PMTU Discovery. Continue?'
            ),
            confirm: t('仍然关闭', 'Disable anyway'),
            danger: true
          });
          if (!okIcmp) return true;
        }
        return ui.commitSwitch(el, key, async function () {
          var p = {};
          p[fwSwitchMap[key]] = nextChecked;
          var res = await api.post('firewall_set', p);
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection(key === 'v3:upnp_on' ? 'forward' : 'firewall');
          toast(t('防火墙状态已更新', 'Firewall setting updated'));
          refresh();
          return true;
        });
      }

      if (key === 'v3:dmz_on') {
        if (nextChecked) {
          var dmzIp = String(getDraft('dmz-host').dmz_ip || (live.firewall && live.firewall.dmz_ip) || '').trim();
          if (!isValidIpv4(dmzIp) || dmzIp === String((live.lan && live.lan.ipaddr) || '192.168.0.1')) {
            toast(t('请先在下方填写有效的 DMZ 内网 IPv4（不能与网关冲突）', 'Please enter a valid DMZ LAN IPv4 (different from gateway) first'));
            return true;
          }
          var okDmz = await ui.confirm({
            title: t('开启 DMZ 主机暴露', 'Enable DMZ Host Exposure'),
            body: t(
              '开启后会将所有未命中转发规则的 WAN 入站流量转发至 ' + dmzIp + '，请确认目标设备防火墙已加固。',
              'All unmatched inbound WAN traffic will be forwarded to ' + dmzIp + '. Confirm?'
            ),
            confirm: t('确认开启 DMZ', 'Enable DMZ'),
            danger: true
          });
          if (!okDmz) return true;
        }
        return ui.commitSwitch(el, key, async function () {
          var curIp = String(getDraft('dmz-host').dmz_ip || (live.firewall && live.firewall.dmz_ip) || '').trim();
          var res = await api.post('firewall_set', { dmz_enabled: nextChecked, dmz_ip: curIp });
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('forward');
          toast(nextChecked ? t('DMZ 主机暴露已开启', 'DMZ host enabled') : t('DMZ 已关闭', 'DMZ host disabled'));
          refresh();
          return true;
        });
      }

      if (key === 'v3:qos_on' || key === 'v3:qos_ecn') {
        return ui.commitSwitch(el, key, async function () {
          var p = key === 'v3:qos_on' ? { enabled: nextChecked } : { ecn: nextChecked };
          var res = await api.post('qos_set', p);
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('qos');
          toast(t('QoS 队列参数已更新', 'QoS setting updated'));
          refresh();
          return true;
        });
      }

      if (key.indexOf('row:tasks:') === 0) {
        var tid = key.slice('row:tasks:'.length);
        return ui.commitSwitch(el, key, async function () {
          var res = await api.post('tasks_set', { action_op: 'toggle', id: tid, enabled: nextChecked });
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('tasks');
          toast(nextChecked ? t('计划任务已启用', 'Task enabled') : t('计划任务已暂停', 'Task paused'));
          refresh();
          return true;
        });
      }

      if (key === 'v3:rec_wd' || key === 'v3:rec_ssr') {
        return ui.commitSwitch(el, key, async function () {
          var p = key === 'v3:rec_wd' ? { enabled: nextChecked } : { ssr_enabled: nextChecked };
          var res = await api.post('recovery_set', p);
          if (!res || !res.ok) {
            toast(buildHostError(res));
            return false;
          }
          await hydrateSection('recovery');
          toast(t('自愈看门狗状态已更新', 'Self-healing setting updated'));
          refresh();
          return true;
        });
      }

      return false;
    }

    /* ============================================================
     * Click Handler
     * ============================================================ */
    async function handleClick(el) {
      if (!el) return false;

      if (el.hasAttribute('data-discard') || el.hasAttribute('data-v3-discard')) {
        var form = el.closest('form[data-v3-form]');
        var fid = el.getAttribute('data-v3-discard') || (form && form.getAttribute('data-v3-form'));
        var scDiscard = fid ? getSceneForForm(fid) : '';
        if (!fid || !hasScene(scDiscard)) return false;
        var seqAtDiscard = formInputSeq[fid] || 0;
        var curDiscardSeq = (discardSeqByForm[fid] || 0) + 1;
        discardSeqByForm[fid] = curDiscardSeq;
        resetDraft(fid);
        if (form) clearFormDirty(form);
        if (fid === 'task-save' || fid === 'firewall-rule-modal') {
          closeDialog(null, true);
          return true;
        }
        refresh();
        await hydrateSection(scDiscard);
        var domDiscardForm = document.querySelector('form[data-v3-form="' + fid + '"]');
        var editedDuringAwait = ((formInputSeq[fid] || 0) !== seqAtDiscard) ||
          ((discardSeqByForm[fid] || 0) !== curDiscardSeq) ||
          Boolean(domDiscardForm && domDiscardForm.dataset && domDiscardForm.dataset.v3Dirty === '1');
        if (editedDuringAwait) {
          return true;
        }
        var syncedRev = Math.max(getSliceRev(fid), Number((api.getRev && api.getRev()) || 0));
        resetDraft(fid, syncedRev);
        if (domDiscardForm) clearFormDirty(domDiscardForm);
        toast(t('已放弃未保存改动并同步最新配置', 'Discarded unsaved changes & synced latest config'));
        refresh();
        return true;
      }

      var action = el.getAttribute('data-v3-action');
      if (!action) return false;

      if (action === 'lan-handoff-probe') {
        var liveLan = live.lan || {};
        var handoffCtx = (lanHandoff && lanHandoff.reconnectUrl)
          ? lanHandoff
          : ((liveLan.handoff_state === 'pending' || liveLan.handoff_state === 'failed')
            ? {
                state: liveLan.handoff_state,
                ip: String(liveLan.ipaddr || ''),
                netmask: String(liveLan.netmask || ''),
                reconnectUrl: window.location.origin + '/#lan'
              }
            : null);
        if (!handoffCtx || !handoffCtx.reconnectUrl) return false;

        if (isCrossOriginUrl(handoffCtx.reconnectUrl)) {
          ui.feedback('v3:lan_handoff', 'pending', t(
            '跨网段地址需要跳转至新源完成认证与 br-lan 核验，正在前往 ' + handoffCtx.reconnectUrl + '…',
            'Cross-origin LAN IP change requires navigating to ' + handoffCtx.reconnectUrl + ' to authenticate and verify live br-lan…'
          ));
          window.location.assign(handoffCtx.reconnectUrl);
          return true;
        }

        await ui.busyButton(el, t('探测中…', 'Probing…'), async function () {
          var probePayload = null;
          try {
            var sameR = await api.get('lan_get', {}, { timeoutMs: 4000, ignoreOfflineOnError: true });
            if (sameR && sameR.ok && sameR.data) probePayload = sameR.data;
          } catch (_e2) {}
          if (!probePayload) {
            ui.feedback('v3:lan_handoff', 'pending', t('新地址暂未响应或浏览器网段尚未更新，请切换 Wi-Fi/DHCP 后重试或直接打开新地址。', 'New gateway not reachable yet; renew DHCP or open the new URL directly.'));
            return;
          }
          var hs = String(probePayload.handoff_state || '').toLowerCase();
          var activeIp = String(probePayload.active_ipaddr || '');
          var activeMask = String(probePayload.active_netmask || '');
          if (hs === 'failed') {
            if (!lanHandoff) lanHandoff = Object.assign({}, handoffCtx);
            lanHandoff.state = 'failed';
            lanHandoff.error = probePayload.handoff_error || probePayload.error || t('br-lan 网段切换失败，仍停留在 ' + (activeIp || probePayload.ipaddr || '原地址'), 'br-lan subnet switch failed; still on ' + (activeIp || 'previous IP'));
            refresh();
            ui.feedback('v3:lan_handoff', 'fail', lanHandoff.error);
            return;
          }
          var ipMatched = Boolean(activeIp && activeIp === String(handoffCtx.ip) && (!handoffCtx.netmask || !activeMask || activeMask === String(handoffCtx.netmask)));
          if (ipMatched || (hs === 'ok' && !activeIp)) {
            lanHandoff = null;
            await hydrateSection('lan');
            resetDraft('lan-cfg');
            toast(t('新局域网网关 br-lan 实时地址已切换并核验完成', 'New LAN gateway br-lan address verified online'));
            refresh();
          } else {
            ui.feedback('v3:lan_handoff', 'pending', t('br-lan 实时地址 (' + (activeIp || '未知') + ') 尚未切换至 ' + handoffCtx.ip + '，请稍候重试。', 'Live br-lan (' + (activeIp || 'unknown') + ') has not switched to ' + handoffCtx.ip + ' yet.'));
          }
        });
        return true;
      }

      if (action === 'fw-rule-modal') {
        resetDraft('firewall-rule-modal');
        openFirewallRuleModal();
        return true;
      }

      if (action === 'fw-rule-del') {
        var ruleId = el.getAttribute('data-id') || '';
        var okFw = await ui.confirm({
          title: t('删除防火墙规则', 'Delete Firewall Rule'),
          body: t('确定移除该条自定义防火墙规则并重载 nftables？', 'Remove this custom rule and reload nftables?'),
          confirm: t('确认删除', 'Delete'),
          danger: true
        });
        if (!okFw) return true;
        await ui.busyButton(el, t('删除中…', 'Deleting…'), async function () {
          var resFw = await api.post('firewall_set', { rule_op: 'delete', rule_id: ruleId });
          if (!resFw || !resFw.ok) {
            toast(buildHostError(resFw));
            return;
          }
          await hydrateSection('firewall');
          toast(t('防火墙规则已删除', 'Firewall rule deleted'));
          refresh();
        });
        return true;
      }

      if (action === 'upnp-lease-del') {
        var lid = el.getAttribute('data-id') || '';
        var lproto = el.getAttribute('data-proto') || 'tcp';
        var lport = Number(el.getAttribute('data-port') || 0);
        var okLease = await ui.confirm({
          title: t('释放 UPnP 动态映射', 'Revoke UPnP Lease'),
          body: t(
            '确定立即撤销外部端口 ' + lproto.toUpperCase() + ':' + lport + ' 的动态映射？对应终端可能重启后再次申请。',
            'Revoke dynamic lease for ' + lproto.toUpperCase() + ':' + lport + '? The client may re-request it later.'
          ),
          confirm: t('立即释放', 'Revoke'),
          danger: true
        });
        if (!okLease) return true;
        await ui.busyButton(el, t('释放中…', 'Revoking…'), async function () {
          var resLease = await api.post('upnp_lease_del', { id: lid, proto: lproto, ext_port: lport });
          if (!resLease || !resLease.ok) {
            toast(buildHostError(resLease));
            return;
          }
          await hydrateSection('forward');
          toast(t('已释放 UPnP 映射租约', 'UPnP lease revoked'));
          refresh();
        });
        return true;
      }

      if (action === 'fwd-rule-toggle') {
        var fidT = el.getAttribute('data-id') || '';
        await ui.busyButton(el, t('切换中…', 'Toggling…'), async function () {
          var resFt = await api.post('forward_set', { action_op: 'toggle', id: fidT });
          if (!resFt || !resFt.ok) {
            toast(buildHostError(resFt));
            return;
          }
          await hydrateSection('forward');
          toast(t('转发规则状态已切换', 'Forwarding rule toggled'));
          refresh();
        });
        return true;
      }

      if (action === 'fwd-rule-del') {
        var fidD = el.getAttribute('data-id') || '';
        var okFd = await ui.confirm({
          title: t('删除端口转发规则', 'Delete Port Forward Rule'),
          body: t('确定移除该端口转发映射并重载防火墙规则？', 'Remove this port forwarding rule and reload firewall?'),
          confirm: t('确认删除', 'Delete'),
          danger: true
        });
        if (!okFd) return true;
        await ui.busyButton(el, t('删除中…', 'Deleting…'), async function () {
          var resFd = await api.post('forward_set', { action_op: 'delete', id: fidD });
          if (!resFd || !resFd.ok) {
            toast(buildHostError(resFd));
            return;
          }
          await hydrateSection('forward');
          toast(t('端口转发规则已删除', 'Port forwarding rule deleted'));
          refresh();
        });
        return true;
      }

      if (action === 'task-new') {
        openTaskSheet(null);
        return true;
      }

      if (action === 'task-detail') {
        var tid = el.getAttribute('data-id') || '';
        openTaskSheet(tid);
        return true;
      }

      if (action === 'task-page') {
        var dir = el.getAttribute('data-dir');
        if (dir === 'prev' && taskUi.page > 1) taskUi.page -= 1;
        else if (dir === 'next') taskUi.page += 1;
        var wrap = document.getElementById('v3-task-list-wrap');
        if (wrap) wrap.innerHTML = renderTasksRowsHtml();
        else refresh();
        return true;
      }

      if (action === 'task-weekday') {
        var daysVal = el.getAttribute('data-days') || '*';
        var td = getDraft('task-save');
        td.days = daysVal;
        var formTk = document.getElementById('v3-task-sheet-form');
        if (formTk) {
          var daysInput = formTk.querySelector('input[name="days"]');
          if (daysInput) daysInput.value = daysVal;
          var btns = formTk.querySelectorAll('[data-v3-action="task-weekday"]');
          for (var b = 0; b < btns.length; b++) {
            var isSel = btns[b].getAttribute('data-days') === daysVal;
            btns[b].setAttribute('aria-pressed', isSel ? 'true' : 'false');
          }
          syncFormUi(formTk);
        }
        return true;
      }

      if (action === 'task-del') {
        var delId = el.getAttribute('data-id') || '';
        var okTd = await ui.confirm({
          title: t('删除计划任务', 'Delete Scheduled Task'),
          body: t('确定永久删除该定时计划任务？', 'Delete this scheduled task permanently?'),
          confirm: t('确认删除', 'Delete'),
          danger: true
        });
        if (!okTd) return true;
        await ui.busyButton(el, t('删除中…', 'Deleting…'), async function () {
          var resTd = await api.post('tasks_set', { action_op: 'delete', id: delId });
          if (!resTd || !resTd.ok) {
            toast(buildHostError(resTd));
            return;
          }
          closeDialog(null, true);
          await hydrateSection('tasks');
          toast(t('计划任务已删除', 'Scheduled task deleted'));
          refresh();
        });
        return true;
      }

      if (action === 'rec-drill') {
        var okDrill = await ui.confirm({
          title: t('一级自愈非破坏性演练', 'Stage-1 Non-Destructive Drill'),
          body: t(
            '将在不中断实际管理连接与数据业务的前提下，校验探活目标、第 1 级重拨通道与熔断计时器状态。是否执行？',
            'Runs a safe dry-run validating probe targets, Stage-1 recovery path, and circuit-breaker timers without dropping connections. Continue?'
          ),
          confirm: t('开始演练', 'Run drill')
        });
        if (!okDrill) return true;
        return ui.busyButton(el, t('演练中…', 'Drilling…'), async function () {
          var resDr = await api.post('recovery_drill', { stage: 1 }, { attachRev: false });
          if (!resDr || !resDr.ok) {
            toast(buildHostError(resDr, '演练失败', 'Drill failed'));
            return;
          }
          applyState({ recovery: { last_drill: resDr.report || resDr.message || resDr } });
          toast(t('一级自愈演练完成', 'Stage-1 drill completed'));
          refresh();
        });
      }

      return false;
    }

    /* ============================================================
     * Input / Change Handler
     * ============================================================ */
    async function handleInput(target) {
      if (!target) return false;

      if (target.matches && target.matches('[data-v3-task-search]')) {
        taskUi.query = target.value || '';
        taskUi.page = 1;
        var wrap = document.getElementById('v3-task-list-wrap');
        if (wrap) wrap.innerHTML = renderTasksRowsHtml();
        return true;
      }

      if (target.getAttribute('data-v3-select') === 'ttl_mode') {
        var mode = String(target.value || 'off');
        var mwDraft = getDraft('multiwan');
        var prevBase = getBaseline('multiwan');
        var dirtyPri = (mwDraft.primary && mwDraft.primary !== prevBase.primary) ? mwDraft.primary : null;
        var dirtySec = (mwDraft.secondary && mwDraft.secondary !== prevBase.secondary) ? mwDraft.secondary : null;
        var dirtyCttl = (mwDraft.custom_ttl && String(mwDraft.custom_ttl) !== String(prevBase.custom_ttl)) ? String(mwDraft.custom_ttl) : null;
        mwDraft.ttl_mode = mode;
        var customField = document.querySelector('form[data-v3-form="multiwan"] [data-key="custom_ttl"]');
        if (customField) {
          if (mode === 'custom') customField.removeAttribute('hidden');
          else customField.setAttribute('hidden', '');
        }
        var mwForm = document.querySelector('form[data-v3-form="multiwan"]');
        if (mwForm) syncFormUi(mwForm);

        if (mode !== 'custom') {
          var curCustom = Number(mwDraft.custom_ttl || (live.multiwan && live.multiwan.custom_ttl) || (v3 && v3.multiwan && v3.multiwan.customTtl) || 64);
          var safeCustom = Number.isFinite(curCustom) && curCustom >= 32 && curCustom <= 255 ? Math.round(curCustom) : 64;
          var ttlVal = (mode === '64' || mode === '65') ? Number(mode) : safeCustom;
          target.disabled = true;
          target.setAttribute('aria-busy', 'true');
          try {
            var resTtl = await api.post('ttl_set', { mode: mode, ttl_mode: mode, custom_ttl: safeCustom, ttl: ttlVal });
            if (!resTtl || !resTtl.ok) {
              toast(buildHostError(resTtl));
              return true;
            }
            var dTtl = unwrap(resTtl);
            applyState({ ttl: dTtl });
            await hydrateSection('multiwan');
            resetDraft('multiwan', Number(dTtl.config_rev || (api.getRev && api.getRev()) || 0));
            if (dirtyPri !== null) drafts['multiwan'].primary = dirtyPri;
            if (dirtySec !== null) drafts['multiwan'].secondary = dirtySec;
            if (dirtyCttl !== null) drafts['multiwan'].custom_ttl = dirtyCttl;
            toast(mode === 'off'
              ? t('已关闭 TTL 改写，恢复 SFE 全速转发', 'TTL rewrite off; SFE full-speed restored')
              : t('已立即应用 TTL=' + mode + ' 规则', 'Applied TTL=' + mode + ' rule'));
            refresh();
          } finally {
            target.disabled = false;
            target.removeAttribute('aria-busy');
          }
        }
        return true;
      }

      var form = target.closest && target.closest('form[data-v3-form]');
      if (!form) return false;
      var formId = form.getAttribute('data-v3-form');
      if (!hasScene(getSceneForForm(formId))) return false;

      var d = getDraft(formId);
      var name = target.getAttribute('name');
      if (!name) return false;
      formInputSeq[formId] = (formInputSeq[formId] || 0) + 1;

      if (target.type === 'checkbox') {
        d[name] = !!target.checked;
      } else {
        d[name] = target.value;
      }

      if (formId === 'task-save' && name === 'days') {
        var wbtns = form.querySelectorAll('[data-v3-action="task-weekday"]');
        for (var i = 0; i < wbtns.length; i++) {
          var isMatch = wbtns[i].getAttribute('data-days') === String(target.value || '').trim();
          wbtns[i].setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        }
      }

      delete inlineErrors[formId];
      syncFormUi(form);
      return true;
    }

    /* ============================================================
     * Form Submit Handlers & Client Validation
     * ============================================================ */
    async function submitLan(form) {
      var d = getDraft('lan-cfg');
      var base = getBaseline('lan-cfg');
      var ip = String(d.ipaddr || '').trim();
      var mask = String(d.netmask || '').trim();
      var pStart = String(d.pool_start || '').trim();
      var pEnd = String(d.pool_end || '').trim();
      var leaseH = Number(d.lease_hours);
      var dnsFb = String(d.dns_fallback || '').trim();
      var dhcpOn = live.lan && live.lan.dhcp_enabled !== false;

      if (!isValidLanGateway(ip)) {
        setInlineError('lan-cfg', t('网关地址必须是有效的单播私网/局域网 IPv4（不能为 0.x / 127.x / >=224.x）', 'Gateway IP must be a valid unicast IPv4 (not 0.x / 127.x / >=224.x)'));
        return true;
      }
      if (!isValidNetmask(mask)) {
        setInlineError('lan-cfg', t('子网掩码格式无效（须为连续掩码，如 255.255.255.0）', 'Invalid subnet mask (must be contiguous, e.g. 255.255.255.0)'));
        return true;
      }

      var gwInt = ipv4ToInt(ip);
      var maskInt = ipv4ToInt(mask);
      var netInt = (gwInt & maskInt) >>> 0;
      var bcastInt = (netInt | ((~maskInt) >>> 0)) >>> 0;
      var sInt = ipv4ToInt(pStart);
      var eInt = ipv4ToInt(pEnd);

      if (dhcpOn) {
        if (sInt === null || eInt === null) {
          setInlineError('lan-cfg', t('DHCP 地址池起止 IP 格式无效', 'Invalid DHCP pool start or end IPv4'));
          return true;
        }
        if (((sInt & maskInt) >>> 0) !== netInt || ((eInt & maskInt) >>> 0) !== netInt || sInt <= netInt || eInt >= bcastInt) {
          setInlineError('lan-cfg', t('DHCP 地址池必须位于网关所在子网的可用主机范围内', 'DHCP pool must stay within the usable host range of the gateway subnet'));
          return true;
        }
        if (sInt > eInt) {
          setInlineError('lan-cfg', t('DHCP 起始地址不能大于结束地址', 'DHCP pool start cannot exceed pool end'));
          return true;
        }
        if (gwInt >= sInt && gwInt <= eInt) {
          setInlineError('lan-cfg', t('网关 IP 地址不能落在 DHCP 地址池范围内', 'Gateway IP cannot fall inside the DHCP pool range'));
          return true;
        }
        if (!Number.isInteger(leaseH) || leaseH < 1 || leaseH > 720) {
          setInlineError('lan-cfg', t('DHCP 租期须为 1–720 小时之间的整数', 'DHCP lease must be an integer between 1 and 720 hours'));
          return true;
        }
      }

      var fbTokens = [];
      if (dnsFb) {
        fbTokens = dnsFb.split(/[\s,;]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        for (var i = 0; i < fbTokens.length; i++) {
          if (!isValidIpv4(fbTokens[i])) {
            setInlineError('lan-cfg', t('兜底明文 DNS 中包含无效 IPv4: ' + fbTokens[i], 'Invalid fallback DNS IPv4: ' + fbTokens[i]));
            return true;
          }
        }
      }

      if (ip !== base.ipaddr || mask !== base.netmask) {
        var okRisk = await ui.confirm({
          title: t('确认更改局域网网段', 'Confirm LAN Subnet Change'),
          body: t(
            '即将变更网关/掩码（' + base.ipaddr + '/' + base.netmask + ' → ' + ip + '/' + mask + '）。生效后当前管理连接将中断约 30 秒，请使用新网关地址 https://' + ip + '/ 重新访问。',
            'Changing gateway/mask (' + base.ipaddr + '/' + base.netmask + ' -> ' + ip + '/' + mask + ') drops the current session for ~30s. Reconnect at https://' + ip + '/.'
          ),
          confirm: t('确认应用并重载 LAN', 'Confirm & Reload LAN'),
          danger: true
        });
        if (!okRisk) return true;
      }

      var offsetStart = sInt !== null ? (sInt - netInt) : Number((live.lan && live.lan.dhcp_start) || 100);
      var poolLimit = (sInt !== null && eInt !== null && eInt >= sInt) ? (eInt - sInt + 1) : Number((live.lan && live.lan.dhcp_limit) || 100);

      var payload = {
        ipaddr: ip,
        netmask: mask,
        dhcp_enabled: dhcpOn,
        dhcp_start: offsetStart,
        dhcp_limit: poolLimit,
        leasetime: String(Number.isInteger(leaseH) ? leaseH : 12) + 'h',
        dns_fallback: fbTokens,
        dns_servers: fbTokens.join(',')
      };

      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('应用中…', 'Applying…'), async function () {
        var res = await api.post('lan_set', payload, getFormRevOpts('lan-cfg'));
        if (!res || !res.ok) {
          setInlineError('lan-cfg', buildHostError(res));
          return;
        }
        var dRes = res.data || {};
        if (dRes.handoff === 'pending') {
          var rawRec = String(dRes.https_url || dRes.reconnect_url || '');
          var reconUrl = rawRec
            ? ((location.protocol === 'https:' || dRes.https_url) ? rawRec.replace(/^http:\/\//i, 'https://') : rawRec)
            : ('https://' + ip + '/#lan');
          lanHandoff = { state: 'pending', ip: ip, netmask: mask, reconnectUrl: reconUrl };
          captureFormRev('lan-cfg', dRes.config_rev);
          delete inlineErrors['lan-cfg'];
          clearFormDirty(form);
          toast(t('LAN 变更已提交，等待切换至新地址 ' + ip + ' 核验', 'LAN change pending handoff to ' + ip));
          refresh();
          return;
        }
        if (dRes.handoff === 'failed' || dRes.handoff_state === 'failed') {
          setInlineError('lan-cfg', dRes.handoff_error || dRes.error || t('LAN 切换执行失败', 'LAN handoff failed'));
          return;
        }
        lanHandoff = null;
        await hydrateSection('lan');
        resetDraft('lan-cfg');
        clearFormDirty(form);
        var activeLanIp = live.lan && String(live.lan.active_ipaddr || live.lan.ipaddr || '');
        var verifiedMatch = dRes.handoff === 'verified' || (activeLanIp === ip && (!live.lan.handoff_state || live.lan.handoff_state === 'ok'));
        toast(verifiedMatch ? t('局域网配置已保存并核验生效', 'LAN configuration saved & verified') : t('局域网配置已保存，请核对实时状态', 'LAN configuration saved; verify live state'));
        refresh();
      });
      return true;
    }

    async function submitIpv6(form) {
      var d = getDraft('ipv6');
      var mtu = Number(d.mtu);
      if (!Number.isInteger(mtu) || mtu < 1280 || mtu > 1500) {
        setInlineError('ipv6', t('WAN MTU 须在 1280–1500 字节之间', 'WAN MTU must be between 1280 and 1500 bytes'));
        return true;
      }
      if (!isValidUlaPrefix(d.ula_prefix)) {
        setInlineError('ipv6', t('ULA 前缀须为有效的 fdxx::/48..64 格式（或留空）', 'ULA prefix must be a valid fdxx::/48..64 prefix or blank'));
        return true;
      }
      var payload = {
        mode: String(d.mode || 'pd'),
        ra_mode: String(d.ra_mode || 'server'),
        mtu: mtu,
        slaac: !!d.slaac,
        ula_prefix: String(d.ula_prefix || '').trim(),
        dns_mode: String(d.dns_mode || 'auto')
      };
      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('保存中…', 'Saving…'), async function () {
        var res = await api.post('ipv6_set', payload, getFormRevOpts('ipv6'));
        if (!res || !res.ok) {
          setInlineError('ipv6', buildHostError(res));
          return;
        }
        await hydrateSection('ipv6');
        resetDraft('ipv6');
        clearFormDirty(form);
        toast(t('IPv6 参数已应用', 'IPv6 settings applied'));
        refresh();
      });
      return true;
    }

    async function submitMultiwan(form) {
      var d = getDraft('multiwan');
      var primary = String(d.primary || 'cellular');
      var secondary = String(d.secondary || 'wisp');
      var ttlMode = String(d.ttl_mode || 'off');
      var customTtl = Number(d.custom_ttl);

      if (primary === secondary) {
        setInlineError('multiwan', t('主上行接口与备用上行接口不能相同', 'Primary and secondary WAN uplinks cannot be identical'));
        return true;
      }
      if (ttlMode === 'custom' && (!Number.isInteger(customTtl) || customTtl < 32 || customTtl > 255)) {
        setInlineError('multiwan', t('自定义 TTL/HL 须为 32–255 之间的整数', 'Custom TTL/HL must be an integer between 32 and 255'));
        return true;
      }

      var safeCustom = Number.isInteger(customTtl) && customTtl >= 32 && customTtl <= 255 ? customTtl : 64;
      var ttlVal = ttlMode === 'custom' ? safeCustom : ((ttlMode === '64' || ttlMode === '65') ? Number(ttlMode) : safeCustom);
      var payload = {
        primary: primary,
        secondary: secondary,
        auto_restore: typeof (live.multiwan && live.multiwan.auto_restore) === 'boolean'
          ? live.multiwan.auto_restore
          : !!(v3 && v3.multiwan && v3.multiwan.autoRestore),
        mode: ttlMode,
        ttl_mode: ttlMode,
        custom_ttl: safeCustom,
        ttl: ttlVal
      };

      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('保存中…', 'Saving…'), async function () {
        var res = await api.post('multiwan_set', payload, getFormRevOpts('multiwan'));
        if (!res || !res.ok) {
          setInlineError('multiwan', buildHostError(res));
          return;
        }
        await hydrateSection('multiwan');
        resetDraft('multiwan');
        clearFormDirty(form);
        toast(t('多上行与 TTL 策略已保存', 'Multi-WAN & TTL policy saved'));
        refresh();
      });
      return true;
    }

    async function submitFirewallRule(form, formId) {
      var d = getDraft(formId);
      var rName = String(d.name || '').trim();
      var rPort = String(d.dport || '').trim();
      if (!rName) {
        setInlineError(formId, t('请输入规则名称', 'Please enter a rule name'));
        return true;
      }
      if (!isValidPort(rPort)) {
        setInlineError(formId, t('目的端口须为 1–65535 之间的整数', 'Destination port must be between 1 and 65535'));
        return true;
      }
      var enabledCb = form.querySelector('input[name="enabled"]');
      var payload = {
        rule_op: 'add',
        name: rName,
        proto: normalizeProto(d.proto),
        dport: Number(rPort),
        target: String(d.target || 'ACCEPT'),
        src: String(d.src || 'wan'),
        dst: String(d.dst || 'lan'),
        enabled: enabledCb ? Boolean(enabledCb.checked) : Boolean(d.enabled !== false)
      };
      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('添加中…', 'Adding…'), async function () {
        var res = await api.post('firewall_set', payload, getFormRevOpts(formId));
        if (!res || !res.ok) {
          setInlineError(formId, buildHostError(res));
          return;
        }
        await hydrateSection('firewall');
        resetDraft(formId);
        clearFormDirty(form);
        if (formId === 'firewall-rule-modal') closeDialog(null, true);
        toast(t('防火墙规则已添加并生效', 'Firewall rule added'));
        refresh();
      });
      return true;
    }

    async function submitDmzHost(form) {
      var d = getDraft('dmz-host');
      var ip = String(d.dmz_ip || '').trim();
      var gwIp = String((live.lan && live.lan.ipaddr) || '192.168.0.1');
      if (ip && !isValidIpv4(ip)) {
        setInlineError('dmz-host', t('DMZ 目标地址必须是有效 IPv4', 'DMZ target must be a valid IPv4 address'));
        return true;
      }
      if (ip && ip === gwIp) {
        setInlineError('dmz-host', t('DMZ 目标不能指向路由器网关本身 (' + gwIp + ')', 'DMZ target cannot be the router gateway IP (' + gwIp + ')'));
        return true;
      }
      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('保存中…', 'Saving…'), async function () {
        var res = await api.post('firewall_set', { dmz_ip: ip }, getFormRevOpts('dmz-host'));
        if (!res || !res.ok) {
          setInlineError('dmz-host', buildHostError(res));
          return;
        }
        await hydrateSection('forward');
        resetDraft('dmz-host');
        clearFormDirty(form);
        toast(t('DMZ 目标主机已保存', 'DMZ target saved'));
        refresh();
      });
      return true;
    }

    async function submitPortForward(form) {
      var d = getDraft('port-forward');
      var rName = String(d.name || '').trim();
      var proto = normalizeProto(d.proto);
      var extPort = String(d.src_dport || '').trim();
      var target = String(d.target || '').trim();

      if (!rName) {
        setInlineError('port-forward', t('请输入端口转发规则名称', 'Please enter a rule name'));
        return true;
      }
      if (!isValidPort(extPort)) {
        setInlineError('port-forward', t('外部端口须为 1–65535 之间的整数', 'External port must be between 1 and 65535'));
        return true;
      }
      if (!isValidHostPort(target)) {
        setInlineError('port-forward', t('内部目标须为 IP:端口 格式（如 192.168.0.88:443）', 'Internal target must be IP:port (e.g. 192.168.0.88:443)'));
        return true;
      }

      var pNum = Number(extPort);
      var existingRules = Array.isArray(live.forward && live.forward.rules)
        ? live.forward.rules
        : ((v3 && v3.forward && v3.forward.rules) || []);
      for (var i = 0; i < existingRules.length; i++) {
        if (Number(existingRules[i].src_dport) === pNum && protosOverlap(existingRules[i].proto, proto)) {
          setInlineError('port-forward', t('外部端口 ' + pNum + ' 与现有转发规则冲突', 'External port ' + pNum + ' conflicts with an existing forward rule'));
          return true;
        }
      }

      var upnpLeases = Array.isArray(live.firewall && live.firewall.upnp_leases)
        ? live.firewall.upnp_leases
        : ((v3 && v3.forward && v3.forward.upnpLeases) || []);
      for (var j = 0; j < upnpLeases.length; j++) {
        var upPort = Number(upnpLeases[j].ext_port != null ? upnpLeases[j].ext_port : upnpLeases[j].port);
        if (upPort === pNum && protosOverlap(upnpLeases[j].proto, proto)) {
          setInlineError('port-forward', t('外部端口 ' + pNum + ' 已被活动 UPnP 租约占用，请先释放', 'External port ' + pNum + ' is occupied by an active UPnP lease'));
          return true;
        }
      }

      var m = /^([^:\s]+):(\d+)$/.exec(target);
      var payload = {
        action_op: 'add',
        name: rName,
        proto: proto,
        src_dport: pNum,
        dest_ip: m[1],
        dest_port: Number(m[2]),
        enabled: d.enabled !== false
      };

      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('添加中…', 'Adding…'), async function () {
        var res = await api.post('forward_set', payload, getFormRevOpts('port-forward'));
        if (!res || !res.ok) {
          setInlineError('port-forward', buildHostError(res));
          return;
        }
        await hydrateSection('forward');
        resetDraft('port-forward');
        clearFormDirty(form);
        toast(d.enabled !== false ? t('端口转发规则已添加并生效', 'Port forward rule added') : t('端口转发规则已添加（未启用）', 'Port forward rule added (disabled)'));
        refresh();
      });
      return true;
    }

    async function submitQos(form) {
      if (live.qos && (live.qos.tc_available === false || live.qos.shaping_supported === false)) {
        setInlineError('qos', t('当前固件未内置内核 tc，速率整形控制不可用（仅支持上方 SQM/ECN 策略保存）', 'Kernel tc is unavailable on this firmware; bandwidth shaping cannot be applied'));
        return true;
      }
      var d = getDraft('qos');
      var dl = Number(d.dl_mbps);
      var ul = Number(d.ul_mbps);
      if (!Number.isFinite(dl) || dl < 0 || dl > 2000 || (dl > 0 && dl < 5)) {
        setInlineError('qos', t('下行上限须为 0（不限速）或 5–2000 Mbps', 'Download limit must be 0 (unlimited) or 5-2000 Mbps'));
        return true;
      }
      if (!Number.isFinite(ul) || ul < 0 || ul > 500 || (ul > 0 && ul < 2)) {
        setInlineError('qos', t('上行上限须为 0（不限速）或 2–500 Mbps', 'Upload limit must be 0 (unlimited) or 2-500 Mbps'));
        return true;
      }
      var payload = {
        dl_mbps: Math.round(dl),
        up_mbps: Math.round(ul),
        dl_kbps: Math.round(dl * 1000),
        up_kbps: Math.round(ul * 1000),
        priority_mode: String(d.priority_mode || 'balanced')
      };
      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('应用中…', 'Applying…'), async function () {
        var res = await api.post('qos_set', payload, getFormRevOpts('qos'));
        if (!res || !res.ok) {
          setInlineError('qos', buildHostError(res));
          return;
        }
        await hydrateSection('qos');
        resetDraft('qos');
        clearFormDirty(form);
        toast(t('QoS 整形策略已生效', 'QoS shaping applied'));
        refresh();
      });
      return true;
    }

    async function submitTaskSave(form) {
      var d = getDraft('task-save');
      var tName = String(d.name || '').trim();
      var kind = String(d.kind || 'time_sync');
      var hhmm = String(d.time_hhmm || '').trim();
      var days = String(d.days || '*').trim() || '*';
      if (!tName) {
        setInlineError('task-save', t('请输入计划任务名称', 'Please enter a task name'));
        return true;
      }
      if (!isValidTimeHHMM(hhmm)) {
        setInlineError('task-save', t('触发时间格式须为 24 小时制 HH:MM（如 04:00）', 'Time must be 24h HH:MM (e.g. 04:00)'));
        return true;
      }
      if (!/^(\*|[0-6](?:-[0-6])?(?:,[0-6](?:-[0-6])?)*)$/.test(days)) {
        setInlineError('task-save', t('重复周期格式无效（支持 *、1-5、0,6 或 0-6 组合）', 'Invalid repeat schedule (*, 1-5, 0,6, or 0-6 list)'));
        return true;
      }

      if (kind === 'reboot') {
        var okReb = await ui.confirm({
          title: t('定时重启任务确认', 'Confirm Scheduled Reboot Task'),
          body: t(
            '该任务将在到达时间且运行时长 ≥ 900 秒、系统时钟已同步后重启整台路由器并短暂中断全部连接。确认保存？',
            'This task reboots the router (when uptime >= 900s and clock is synced), briefly dropping all connections. Save?'
          ),
          confirm: t('确认保存重启任务', 'Save reboot task'),
          danger: true
        });
        if (!okReb) return true;
      }

      var padParts = hhmm.split(':');
      var normTime = ('0' + Number(padParts[0])).slice(-2) + ':' + ('0' + Number(padParts[1])).slice(-2);
      var payload = {
        action_op: taskUi.isNew ? 'add' : 'update',
        id: taskUi.isNew ? undefined : d.id,
        name: tName,
        kind: kind,
        time_hhmm: normTime,
        days: days,
        enabled: !!d.enabled
      };

      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('保存中…', 'Saving…'), async function () {
        var res = await api.post('tasks_set', payload, getFormRevOpts('task-save'));
        if (!res || !res.ok) {
          setInlineError('task-save', buildHostError(res));
          return;
        }
        closeDialog(null, true);
        await hydrateSection('tasks');
        resetDraft('task-save');
        clearFormDirty(form);
        toast(taskUi.isNew ? t('已新增定时计划任务', 'Scheduled task created') : t('定时计划任务已更新', 'Scheduled task updated'));
        refresh();
      });
      return true;
    }

    async function submitRecovery(form) {
      var d = getDraft('recovery');
      var intervalSec = Number(d.interval_sec);
      var failThr = Number(d.fail_threshold);
      var cooldownMin = Number(d.cooldown_min);
      var targetsRaw = String(d.ping_targets || '').trim();
      var targets = targetsRaw.split(/[\s,;]+/).filter(Boolean);

      if (!Number.isInteger(intervalSec) || intervalSec < 10 || intervalSec > 600) {
        setInlineError('recovery', t('探测周期须在 10–600 秒之间', 'Probe interval must be between 10 and 600 seconds'));
        return true;
      }
      if (!Number.isInteger(failThr) || failThr < 1 || failThr > 20) {
        setInlineError('recovery', t('连续失败阈值须为 1–20 次', 'Failure threshold must be between 1 and 20'));
        return true;
      }
      if (!Number.isInteger(cooldownMin) || cooldownMin < 5 || cooldownMin > 1440) {
        setInlineError('recovery', t('自愈冷却时间须为 5–1440 分钟', 'Cooldown must be between 5 and 1440 minutes'));
        return true;
      }
      if (!targets.length) {
        setInlineError('recovery', t('请至少提供一个有效的探活 IP 或域名', 'Provide at least one probe IP or hostname'));
        return true;
      }
      for (var i = 0; i < targets.length; i++) {
        if (!isValidHostOrIp(targets[i])) {
          setInlineError('recovery', t('探活目标格式无效: ' + targets[i], 'Invalid probe target: ' + targets[i]));
          return true;
        }
      }

      var curAction = String((live.recovery && live.recovery.action) || 'cfun');
      var stage3Allowed = !!d.stage3_reboot_allowed;
      var payload = {
        interval_sec: intervalSec,
        fail_threshold: failThr,
        cooldown_min: cooldownMin,
        ping_targets: targets.join(', '),
        stage3_reboot_allowed: stage3Allowed,
        action: stage3Allowed ? 'reboot' : (curAction === 'reboot' ? 'cfun' : curAction)
      };

      var submitBtn = form.querySelector('button[type="submit"]');
      await ui.busyButton(submitBtn, t('保存中…', 'Saving…'), async function () {
        var res = await api.post('recovery_set', payload, getFormRevOpts('recovery'));
        if (!res || !res.ok) {
          setInlineError('recovery', buildHostError(res));
          return;
        }
        await hydrateSection('recovery');
        resetDraft('recovery');
        clearFormDirty(form);
        toast(t('渐进式自愈策略已更新', 'Self-healing policy updated'));
        refresh();
      });
      return true;
    }

    async function handleSubmit(form) {
      if (!form) return false;
      var formId = form.getAttribute('data-v3-form');
      if (!formId || !hasScene(getSceneForForm(formId))) return false;

      if (formId === 'lan-cfg') return submitLan(form);
      if (formId === 'ipv6') return submitIpv6(form);
      if (formId === 'multiwan') return submitMultiwan(form);
      if (formId === 'firewall-rule' || formId === 'firewall-rule-modal') return submitFirewallRule(form, formId);
      if (formId === 'dmz-host') return submitDmzHost(form);
      if (formId === 'port-forward') return submitPortForward(form);
      if (formId === 'qos') return submitQos(form);
      if (formId === 'task-save') return submitTaskSave(form);
      if (formId === 'recovery') return submitRecovery(form);
      return false;
    }

    return {
      scenes: SCENES.slice(),
      hasScene: hasScene,
      ownsForm: function (formId) { return Boolean(getSceneForForm(formId)); },
      render: render,
      hydrateSection: hydrateSection,
      applyState: applyState,
      handleSwitch: handleSwitch,
      handleClick: handleClick,
      handleInput: handleInput,
      handleSubmit: handleSubmit,
      afterRender: afterRender,
      dirty: dirty,
      discard: discard
    };
  }

  global.PinnV3PagesAdvanced = {
    create: create
  };
})(window);
