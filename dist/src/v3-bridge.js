/* SPDX-License-Identifier: Apache-2.0 */
/* PINN v3 Production Bridge:
 * Hydrates M0 v3 state & products data from /cgi-bin/u60-api, wires all 12 pages / 36 anchors
 * to real backend RPCs with optimistic-locking (409) & unknown-write guards, and overrides
 * hardware/telemetry cards so no synthetic prototype numbers are ever displayed as real data.
 */
(() => {
  'use strict';

  function create(deps) {
    const {
      api,
      state,
      v3,
      products,
      ui,
      audioVonr,
      luciSandbox,
      esc,
      icon,
      toast,
      showDialog = () => {},
      closeDialog = () => {},
      clearFormDirty = () => {},
      refresh,
      navigate,
      clients,
      accessLists,
      applyPreferences
    } = deps;

    let pagesAdv = null;
    let pagesSys = null;
    let pointerDownUntil = 0;
    let pendingRefreshScene = '';
    let pendingRefreshTimer = null;
    let activeHydrateAbort = null;
    let activeHydrateScene = '';
    function isPointerBusyInMain() {
      return pointerDownUntil > Date.now();
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', ev => {
        if (ev.target && ev.target.closest && ev.target.closest('#main')) {
          pointerDownUntil = Date.now() + 1000;
        }
      }, true);
      const releaseMainPointer = () => {
        pointerDownUntil = 0;
        if (pendingRefreshScene) {
          const targetScene = pendingRefreshScene;
          pendingRefreshScene = '';
          clearTimeout(pendingRefreshTimer);
          pendingRefreshTimer = setTimeout(() => {
            if (!isPointerBusyInMain() && state.scene === targetScene && !isSceneDirty(targetScene)) {
              refresh();
            }
          }, 60);
        }
      };
      document.addEventListener('pointerup', releaseMainPointer, true);
      document.addEventListener('pointercancel', releaseMainPointer, true);
    }
    function scheduleHydrateRefresh(scene) {
      if (state.scene !== scene || isSceneDirty(scene)) return;
      if (isPointerBusyInMain()) {
        pendingRefreshScene = scene;
        clearTimeout(pendingRefreshTimer);
        pendingRefreshTimer = setTimeout(() => {
          if (pendingRefreshScene === scene && state.scene === scene && !isSceneDirty(scene)) {
            pendingRefreshScene = '';
            refresh();
          }
        }, 1000);
        return;
      }
      refresh();
    }
    if (!v3.switches) v3.switches = {};
    if (!v3.feedback) v3.feedback = {};
    if (!v3.store) v3.store = { tab: 'curated', mode: 'curated', category: 'all' };
    if (!v3.installed) v3.installed = { luciOpen: !!v3.plugins?.luciSandboxOpen };

    const t = (zh, enFb) => products.t(zh, enFb);
    const fmtOperator = (op, forceEn = false) => {
      if (!op) return '—';
      if (!forceEn && state.locale !== 'en') return String(op);
      return String(op)
        .replace(/中国移动/g, 'China Mobile')
        .replace(/中国联通/g, 'China Unicom')
        .replace(/中国电信/g, 'China Telecom')
        .replace(/中国广电/g, 'China Broadnet')
        .replace(/已插入 SIM/g, 'SIM Inserted')
        .replace(/未检测到内置卡槽 \/ 空槽/g, 'Empty / No internal SIM')
        .replace(/空槽 \/ 未插卡/g, 'Empty / No SIM');
    };
    const normalizeContactList = arr => (Array.isArray(arr) ? arr : []).map((c, idx) => {
      const nm = String(c.name || c.nameZh || c.phone_masked || c.phone || ('Contact ' + (idx + 1)));
      const ph = String(c.phone_masked || c.masked || c.phone || '—');
      return {
        id: String(c.id || ('ct-' + idx)),
        name: nm,
        nameZh: nm,
        nameEn: String(c.nameEn || nm),
        phone: String(c.phone || ph),
        phone_masked: c.phone_masked || c.masked || (ph.includes('•') ? ph : ''),
        masked: !!(c.phone_masked || c.masked || ph.includes('•')),
        userAdded: c.userAdded !== false
      };
    });

    // Live telemetry / hardware readbacks (never fabricated if unreported)
    const live = {
      dlMbps: null,
      ulMbps: null,
      cpuTempC: null,
      battTempC: null,
      skinTempC: null,
      wifiTempC: null,
      cpuPct: null,
      memPct: null,
      memUsedMib: null,
      memTotalMib: null,
      uptimeText: '—',
      s2idleText: '—',
      clockSource: 'CLOCK_MONOTONIC',
      currentMa: null,
      bypassVerified: false,
      bypassFault: false,
      forceBypassNow: false,
      wantBypass: false,
      restrictChg: null,
      restrictCurUa: null,
      chargeLimit: null,
      socPct: null,
      sohPct: null,
      resistanceMohm: null,
      cycles: null,
      voltageV: null,
      fullMah: null,
      designMah: null,
      powerW: null,
      usbPowerW: null,
      usbOnline: null,
      otgOut: false,
      stageCode: null,
      powerHistory: { '1h': [], '6h': [], '24h': [], '7d': [], '30d': [] },
      power: {},
      usb: { hostOs: '—', protocol: '—', speed: '—', hostIp: '—' },
      boot: {
        currentSlot: 'B',
        selectedSlot: 'A',
        protectedSlot: 'A',
        targetSlot: 'B',
        trial: null,
        current_slot: 'B',
        selected_slot: 'A',
        protected_slot: 'A',
        target_slot: 'B',
        failedCount: 0,
        maxFailed: 7,
        rescuePort: 2222,
        rescueActive: true,
        stockVersion: 'B29',
        customVersion: 'OpenWrt 25.12.6',
        nvBackupPath: '/srv/pinn-runtime/nv-backup/voice-irat.orig',
        nvBackupShaOk: true,
        nv_backup_ready: true,
        nv_backup_sha_ok: true
      },
      radio: null,
      caStatus: null,
      voiceStatus: null,
      timeStatus: null,
      status: null,
      wifi: null,
      wifiRadios: {},
      lan: { ipaddr: '192.168.0.1', netmask: '255.255.255.0', dhcp_start: 100, dhcp_limit: 150, leasetime: '12h', doh_enabled: false, dns_servers: '223.5.5.5,119.29.29.29' },
      apn: { mode: 'auto', active_id: 'auto', apn: '', pdp_type: 'IPV4V6', auth: 'NONE', username: '', password_set: false, live_apn: '', profiles: [] },
      simPin: { mode: 'ok', pinRetries: 3, pukRetries: 10 },
      traffic: { enabled: true, auto_cut: false, recent_bytes: [], recent_labels: [], day_bars: [], week_bars: [], month_bars: [], cleared_backup_bytes: 0 },
      roaming: { data_roaming: false, intl_roaming: false, roaming_warn_mb: 100, auto_block_on_roam: false },
      accessMode: 'off',
      bark: {},
      ipv6: { ula_prefix: 'fd00::/48', dns_mode: 'auto', lan_ipv6: '' },
      multiwan: {},
      firewall: { wan_masq: true, mtu_fix: true, wan_ping: true, custom_rules: [], upnp_leases: [] },
      forward: { rules: [] },
      qos: { dl_kbps: 0, up_kbps: 0, priority_mode: 'balanced' },
      tasks: { uptime_s: 0, reboot_guard_ready: false, clock_synced: false, consecutive_reboots: 0, tasks: [] },
      recovery: { ping_targets: ['223.5.5.5', '119.29.29.29'], interval_sec: 60, fail_threshold: 3, action: 'redial', cooldown_min: 15, last_drill: null },
      screen: { brightness: 65, timeout_sec: 120, lock_enabled: false, dt2w: true, theme: 0, cover_enabled: true, unit_mb_s: false, show_bat_pct: true, pin_configured: false, layout: 'standard', accent: 'pinn', dim_schedule: false, rings: ['speed', 'signal', 'battery'] },
      perf: { temps_c: {}, cpu_governor: '' },
      ota: { current_version: '25.12.6-v3', channel: 'gateway', gateway_url: '', device_bound: false, device_fp_short: '', mirror: '', has_a: false, has_b: false, rollback_available: false, update_available: false, last_check: null },
      apk: { packages: [], installed: [], installed_count: 0, synced_at: null, query: '', category: 'all' },
      plugins: { installed: [], daemons: [], luci_apps: [] },
      apkSources: { mirror: 'https://downloads.openwrt.org', mirror_name: 'OpenWrt Official', sources: [], custom_feeds: [] },
      sources: { mirror: 'https://downloads.openwrt.org', mirror_name: 'OpenWrt Official', sources: [], custom_feeds: [] },
      luciMenus: [],
      wisp: { enabled: false, state: 'unknown', defaultRouteOwner: '', internetReady: null, associated: false, ssid: '', band: '', signalDbm: null, ipv4: '', gw: '', dns: '' },
      wispScanList: [],
      wispScanBusy: false,
      nbrSweepStatus: null,
      carrierExtras: {},
      bandCanUndo: false,
      servingBands: { nr: [], lte: [] },
      diag: { speedtest: null, time: null, logs: [], rf: null },
      speedtest: null,
      diagResults: {
        ping: '',
        at: ''
      },
      account: {
        hostKeys: { ssh22: '—', rescue2222: '—' },
        host_keys_masked: { primary_22: '—', rescue_2222: '—' },
        fp22: '',
        fp2222: '',
        ssh_keys: []
      }
    };
    let wifiHydratedOnce = false;
    let nbrSweepTimer = null;
    let powerStopTimer = null;

    function resetMockDefaults() {
      wifiHydratedOnce = false;
      clearTimeout(nbrSweepTimer);
      nbrSweepTimer = null;
      clearTimeout(powerStopTimer);
      powerStopTimer = null;
      live.wisp = { enabled: false, state: 'unknown', defaultRouteOwner: '', internetReady: null, associated: false, ssid: '', band: '', signalDbm: null, ipv4: '', gw: '', dns: '' };
      live.nbrSweepStatus = null;
      live.carrierExtras = {};
      Object.assign(v3.cellular, {
        dataEnabled: true,
        roaming: false,
        mode: 'nr_sa',
        qci: '—',
        ambrDl: null,
        ambrUl: null,
        ambrUpdated: '—',
        ipv4Wan: '—',
        ipv6Wan: '—'
      });
      v3.sim.activeSlot = 1;
      v3.sim.rollbackLeft = 0;
      v3.sim.rollbackFrom = null;
      v3.sim.autoFailover = false;
      v3.sim.autoQuotaSwitch = false;
      v3.sim.scheduledSwitch = false;
      v3.sim.esim = [];
      v3.sim.slots = [
        { slot: 1, present: false, active: true, locked: false, kindZh: 'SIM 1（外置 Nano-SIM）', kindEn: 'SIM 1 (External Nano-SIM)', carrierZh: '读取中…', carrierEn: 'Loading…', masked: '—', full: '', signal: '—', pci: null },
        { slot: 2, present: false, active: false, locked: false, kindZh: 'SIM 2（内置贴片卡）', kindEn: 'SIM 2 (Embedded SIM 2)', carrierZh: '空槽 / 未插卡', carrierEn: 'Empty / No SIM', masked: '—', full: '', signal: '—', pci: null }
      ];
      v3.sim.daySwitchTime = '08:00';
      v3.sim.nightSwitchTime = '23:00';
      live.simPin = { mode: 'ok', pinRetries: 3, pukRetries: 10 };
      Object.assign(v3.usage, {
        enabled: true,
        autoCut: false,
        dayGb: 0,
        monthGb: 0,
        limitGb: 0,
        warnPct: 80,
        resetDay: 1,
        clearedBackup: null,
        range: 'day'
      });
      v3.clientsView = v3.clientsView || { filter: 'all', query: '' };
      v3.tuning.ratTab = 'nr';
      v3.tuning.nrLocked = [];
      v3.tuning.nrSaLocked = [];
      v3.tuning.nrNsaLocked = [];
      v3.tuning.lteLocked = [];
      v3.tuning.draft = { nr: new Set(), lte: new Set() };
      v3.tuning.dirty = false;
      v3.tuning.prevHistory = { nr: null, lte: null };
      v3.tuning.scanResults = [];
      v3.neighbors.locked = null;
      v3.neighbors.scanning = false;
      v3.neighbors.cells = { nr: [], lte: [] };
      v3.wisp.enabled = false;
      v3.wisp.autoFallback5g = true;
      v3.wisp.scanning = false;
      v3.wisp.saved = [];
      v3.sms.smartClean = true;
      v3.sms.draftTo = '';
      v3.sms.draftBody = '';
      v3.sms.messages = [];
      Object.assign(v3.calls, {
        iotDataOnly: false,
        callState: 'disabled',
        callPeer: '',
        callPeerMasked: '',
        callSeconds: 0,
        logs: [],
        recents: [],
        contacts: []
      });
      Object.assign(v3.voicemail, {
        autoAnswer: false,
        customGreeting: false,
        items: [],
        playingId: null
      });
      Object.assign(v3.forwarding, {
        enabled: false,
        channel: 'bark',
        endpointMasked: '',
        events: { sms: true, call: true, lowBat: true, highTemp: true, chgDone: false, quota: true }
      });
      Object.assign(v3.sip, {
        enabled: false,
        lanOnly: true,
        lanTrust: false,
        ext: '1001',
        port: 5060,
        secret: '',
        secretMasked: '',
        registered: false,
        peer: ''
      });
      Object.assign(v3.ipv6, {
        enabled: true,
        mssClamping: true,
        wanAddr: '—',
        wanPrefix: '—',
        mtu: 1420,
        mode: 'pd',
        raMode: 'server'
      });
      Object.assign(v3.multiwan, {
        primary: 'cellular',
        secondary: 'wisp',
        autoRestore: true,
        ttlMode: 'off',
        customTtl: 65
      });
      if (v3.firewall) v3.firewall.rules = [];
      if (v3.forward) {
        v3.forward.upnpEnabled = false;
        v3.forward.dmzEnabled = false;
        v3.forward.dmzHost = '';
        v3.forward.rules = [];
        v3.forward.upnp = [];
      }
      if (v3.qos) {
        v3.qos.enabled = true;
        v3.qos.ecn = true;
        v3.qos.dlMbps = 0;
        v3.qos.ulMbps = 0;
      }
      if (v3.recovery) {
        v3.recovery.watchdogEnabled = false;
        v3.recovery.lastDrill = '';
      }
      if (v3.diagnostics) {
        v3.diagnostics.speedResult = { dl: '—', ul: '—', tcpMs: '—', jitterMs: '—', mode: 'direct', rfSnapshot: '' };
        v3.diagnostics.logs = [];
        v3.diagnostics.runningSpeed = false;
      }
      if (v3.plugins) {
        v3.plugins.catalog = [];
        v3.plugins.openwrtPackages = [];
        v3.plugins.apkLatencies = [];
        v3.plugins.kernelLockLog = '';
        if (v3.plugins.mihomo) v3.plugins.mihomo.enabled = false;
      }
      if (v3.account) {
        v3.account.sshKeys = [];
        v3.account.sshPort = 22;
      }
      accessLists.rows.deny = [];
      accessLists.rows.allow = [];
    }

    resetMockDefaults();

    function syncScreenFrameTelemetry() {
      const cfg = {
        domains: v3.screen?.domains,
        pluginPage: v3.screen?.pluginPage,
        notifications: v3.screen?.notifications
      };
      const msg = {
        type: 'pinn:screen-config',
        config: cfg,
        ...cfg,
        liveTelemetry: {
          operator: live.radio?.operator || '',
          rat: live.radio?.rat || '',
          band: live.radio?.primaryBand || '',
          rsrp: live.radio?.nr?.rsrp ?? live.radio?.lte?.rsrp ?? null,
          sinr: live.radio?.nr?.noise ?? live.radio?.lte?.noise ?? null,
          bars: live.radio?.bars ?? null,
          dlMbps: live.dlMbps,
          ulMbps: live.ulMbps,
          socPct: live.socPct,
          currentMa: live.currentMa,
          bypassVerified: live.bypassVerified,
          ssid: state.wifi?.current?.ssid || '',
          lanIp: live.lan?.ipaddr || location.hostname || '192.168.0.1',
          clientsCount: clients.filter(c => c.online && !c.paused).length,
          installedPlugins: (v3.plugins?.catalog || []).filter(p => p.installed && !p.builtin).map(p => p.id)
        }
      };
      document.querySelectorAll('iframe.v3-screen-iframe').forEach(fr => {
        try { fr.contentWindow?.postMessage(msg, location.origin); } catch {}
      });
    }

    let sectionCacheLoaded = new Set();
    const sectionCacheRev = new Map();
    let simRollbackTick = null;

    function syncSimRollbackTimer() {
      if (v3.sim.rollbackLeft > 0 && !simRollbackTick) {
        simRollbackTick = setInterval(() => {
          if (v3.sim.rollbackLeft > 0) {
            v3.sim.rollbackLeft -= 1;
            if (state.scene === 'sim') refresh();
          }
          if (v3.sim.rollbackLeft <= 0) {
            clearInterval(simRollbackTick);
            simRollbackTick = null;
          }
        }, 1000);
      } else if (v3.sim.rollbackLeft <= 0 && simRollbackTick) {
        clearInterval(simRollbackTick);
        simRollbackTick = null;
      }
    }

    // Production maskedValue: reads ephemeral unmasked value from api.getRevealedSecret()
    // and routes eye-toggle clicks to POST action=reveal_secret.
    function maskedValue(field, rawValue, maskedPreview, labelZh = '敏感标识', labelEn = 'sensitive identifier') {
      const revealed = api.getRevealedSecret(field);
      const open = revealed !== undefined;
      const shown = open ? (revealed === '' ? t('未配置', 'Not set') : String(revealed)) : (maskedPreview || rawValue || '••••••••');
      const btnLabel = open
        ? t('隐藏敏感信息', 'Hide sensitive value') + ' (' + t(labelZh, labelEn) + ')'
        : t('显示敏感信息', 'Reveal sensitive value') + ' (' + t(labelZh, labelEn) + ')';
      return '<span class="v3-masked"><code class="v3-mono" data-user>' + esc(shown) + '</code>' +
        '<button type="button" class="icon-button v3-mask-btn" data-prod-mask="' + esc(field) + '" aria-pressed="' + open + '" aria-label="' + esc(btnLabel) + '">' +
        icon(open ? 'eyeOff' : 'eye') + '</button></span>';
    }

    const FACTORY_LTE_BANDS = [1, 2, 3, 4, 5, 7, 8, 18, 19, 20, 26, 28, 29, 32, 34, 38, 39, 40, 41, 42, 43, 48, 66, 71];
    const FACTORY_NR_BANDS = [1, 2, 3, 5, 7, 8, 18, 20, 26, 28, 29, 38, 40, 41, 48, 66, 71, 75, 77, 78, 79];

    function normalizeLockedBands(arr, kind) {
      const nums = Array.from(new Set((Array.isArray(arr) ? arr : []).map(x => Number(x)).filter(n => Number.isFinite(n) && n > 0))).sort((a, b) => a - b);
      if (!nums.length) return [];
      const ref = kind === 'lte' ? FACTORY_LTE_BANDS : FACTORY_NR_BANDS;
      if (nums.length >= ref.length && ref.every(b => nums.includes(b))) return [];
      return nums;
    }

    function parseCellLock(cl) {
      if (!cl || typeof cl !== 'object') return null;
      if (cl.nr_locked) {
        const b = cl.nr_band ? ('n' + String(cl.nr_band).replace(/^n/i, '')) : 'NR';
        return { kind: 'nr', pci: Number(cl.nr_pci || 0), arfcn: Number(cl.nr_arfcn || 0), band: b };
      }
      if (cl.lte_locked) {
        const b = cl.lte_band ? ('B' + String(cl.lte_band).replace(/^b/i, '')) : 'LTE';
        return { kind: 'lte', pci: Number(cl.lte_pci || 0), arfcn: Number(cl.lte_earfcn ?? cl.lte_arfcn ?? 0), band: b };
      }
      return null;
    }

    function isCellLockedMatch(lk, c, kind) {
      if (!lk || !c) return false;
      if (lk.kind && kind && lk.kind !== kind) return false;
      if (Number(lk.pci) !== Number(c.pci)) return false;
      if (lk.arfcn && c.arfcn && Number(lk.arfcn) !== Number(c.arfcn)) return false;
      return true;
    }

    function applyWispTelemetry(wisp) {
      if (!wisp || typeof wisp !== 'object') return;
      if (wisp.internet_ready !== undefined) live.wisp.internetReady = typeof wisp.internet_ready === 'boolean' ? wisp.internet_ready : null;
      if (typeof wisp.connected === 'boolean') live.wisp.associated = wisp.connected;
      if (wisp.default_route_owner !== undefined) {
        live.wisp.defaultRouteOwner = String(wisp.default_route_owner || '');
        if (wisp.internet_ready === undefined) live.wisp.internetReady = null;
      }
      if (wisp.subnet_conflict) live.wisp.state = 'subnet_conflict';
    }

    function isWispActiveRoute() {
      return v3.wisp.enabled === true && live.wisp.internetReady === true &&
        live.wisp.defaultRouteOwner === 'wisp' && live.wisp.state !== 'subnet_conflict' && !v3.portalPending;
    }

    function comboBands(combo) {
      if (combo === '6g') return { r1: '6g', r2: null, mlo: false, split: false, bandSteering: false };
      if (combo === '5g') return { r1: '5g', r2: null, mlo: false, split: false, bandSteering: false };
      if (combo === '2g') return { r1: null, r2: '2g', mlo: false, split: false, bandSteering: false };
      if (combo === '5g_6g') return { r1: '6g', r2: '5g', mlo: false, split: false, bandSteering: true };
      if (combo === '2g_6g_mlo') return { r1: '6g', r2: '2g', mlo: true, split: false, bandSteering: true };
      if (combo === '2g_6g_split') return { r1: '6g', r2: '2g', mlo: false, split: true, bandSteering: false };
      if (combo === '2g_6g') return { r1: '6g', r2: '2g', mlo: false, split: false, bandSteering: true };
      if (combo === '2g_5g_mlo') return { r1: '5g', r2: '2g', mlo: true, split: false, bandSteering: true };
      if (combo === '2g_5g_split') return { r1: '5g', r2: '2g', mlo: false, split: true, bandSteering: false };
      return { r1: '5g', r2: '2g', mlo: false, split: false, bandSteering: true };
    }

    // Override v3.maskedValue? We use ours in overridden cards and intercept [data-mask-toggle] clicks too!
    function applyStatusPayload(st) {
      if (!st || typeof st !== 'object') return;
      live.status = st;
      if (st.kernel_uname || st.kernel) live.kernelUname = String(st.kernel_uname || st.kernel);
      if (st.arch || st.apk_arch) live.arch = String(st.arch || st.apk_arch);
      if (st.radio && typeof st.radio === 'object') {
        live.radio = st.radio;
      } else if (st.rat || st.rat_mode || st.rsrp !== undefined || st.modem) {
        const prevRadio = (live.radio && typeof live.radio === 'object') ? live.radio : {};
        const md = (st.modem && typeof st.modem === 'object') ? st.modem : {};
        const op = st.operator || st.carrier || md.operator_short || md.plmn_name || st.operator_short || st.plmn_name || st.operator_zh || prevRadio.operator || null;
        const reg = st.registered !== undefined ? !!st.registered : (md.registered !== undefined ? !!md.registered : (st.connected !== undefined || st.data_connected !== undefined ? !!(st.connected || st.data_connected) : !!prevRadio.registered));
        const bwRaw = st.primary_width_mhz ?? st.bandwidth_mhz ?? md.bandwidth_mhz ?? prevRadio.primaryWidth;
        const bw = Number.isFinite(Number(bwRaw)) && Number(bwRaw) > 0 ? Number(bwRaw) : null;
        const bars = st.bars ?? st.signal_bars ?? md.signal_bars ?? prevRadio.bars;
        const rsrpVal = st.rsrp ?? md.rsrp;
        const rsrqVal = st.rsrq ?? md.rsrq;
        const sinrVal = st.sinr ?? md.sinr ?? st.snr_db ?? st.snr;
        const ratRaw = String(st.rat || md.rat || st.rat_mode || prevRadio.rat || 'unknown');
        const ratNorm = /nr.*nsa|endc/i.test(ratRaw) ? 'nr_nsa' : (/5g|nr/i.test(ratRaw) ? 'nr_sa' : (/lte|4g/i.test(ratRaw) ? 'lte' : ratRaw));
        const bandVal = st.primary_band || st.band || md.band || prevRadio.primaryBand || null;
        const pciVal = md.pci ?? st.pci ?? prevRadio.pci ?? null;
        const arfcnVal = md.arfcn ?? st.arfcn ?? prevRadio.arfcn ?? null;
        const nextNr = (st.nr && typeof st.nr === 'object') ? st.nr : (rsrpVal !== undefined && rsrpVal !== null && ratNorm !== 'lte' ? {
          rsrp: Number(rsrpVal),
          rsrq: Number(rsrqVal),
          noise: Number(sinrVal)
        } : (prevRadio.nr || null));
        const nextLte = (st.lte && typeof st.lte === 'object') ? st.lte : (rsrpVal !== undefined && rsrpVal !== null && ratNorm === 'lte' ? {
          rsrp: Number(rsrpVal),
          rsrq: Number(rsrqVal),
          noise: Number(sinrVal)
        } : (prevRadio.lte || null));
        const rawCarriers = Array.isArray(md.carriers) && md.carriers.length
          ? md.carriers
          : (Array.isArray(st.carriers) && st.carriers.length ? st.carriers : []);
        const normCarriers = [];
        const extrasMap = {};
        const nrServing = new Set();
        const lteServing = new Set();
        let sawNrServing = false;
        const normalizeOneCarrier = (c, idx) => {
          const bStr = String(c.band || bandVal || '');
          const isLte = /lte|4g/i.test(String(c.rat || '')) || (!c.rat && /^B/i.test(bStr));
          const rat = (c.rat === 'NR' || c.rat === 'LTE') ? c.rat : (isLte ? 'LTE' : 'NR');
          const bNum = Number(bStr.replace(/\D+/g, ''));
          const bandFmt = /^((n|B)\d{1,3})$/.test(bStr) ? bStr : (bNum > 0 ? ((rat === 'LTE' ? 'B' : 'n') + bNum) : '—');
          if (bNum > 0) {
            if (rat === 'LTE') lteServing.add(bNum);
            else nrServing.add(bNum);
          }
          let role = c.role;
          if (!['serving', 'secondary', 'anchor'].includes(role)) {
            if (idx === 0) {
              if (ratNorm === 'nr_nsa' && rat === 'LTE') role = 'anchor';
              else { role = 'serving'; if (rat === 'NR') sawNrServing = true; }
            } else if (ratNorm === 'nr_nsa' && rat === 'NR' && !sawNrServing) {
              role = 'serving'; sawNrServing = true;
            } else {
              role = 'secondary';
            }
          }
          const wRaw = Number(c.bandwidthMhz ?? c.bandwidth_mhz ?? c.bw_mhz ?? c.width ?? (idx === 0 ? bw : NaN));
          const bandwidthMhz = Number.isFinite(wRaw) && wRaw > 0 ? wRaw : null;
          const pRaw = c.pci != null ? Number(c.pci) : (idx === 0 && pciVal != null ? Number(pciVal) : NaN);
          const pci = Number.isFinite(pRaw) && pRaw >= 0 ? Math.trunc(pRaw) : null;
          const aRaw = Number(c.arfcn ?? c.earfcn ?? (idx === 0 ? arfcnVal : NaN));
          const arfcn = Number.isFinite(aRaw) && aRaw > 0 ? Math.trunc(aRaw) : null;
          let status = c.status;
          if (!['active', 'configured', 'inactive'].includes(status)) {
            if (typeof c.state === 'number') status = c.state >= 2 ? 'active' : (c.state === 1 ? 'configured' : 'inactive');
            else if (c.active === false) status = 'configured';
            else status = 'active';
          }
          const id = String(c.id || ('cc-' + idx + '-' + rat + '-' + (arfcn ?? pci ?? bandFmt)));
          extrasMap[id] = {
            rsrp: Number.isFinite(Number(c.rsrp)) ? Number(c.rsrp) : null,
            sinr: Number.isFinite(Number(c.sinr)) ? Number(c.sinr) : null,
            ul: !!c.ul
          };
          return { id, rat, role, band: bandFmt, bandwidthMhz, status, pci, arfcn };
        };
        if (rawCarriers.length) {
          rawCarriers.forEach((c, idx) => {
            if (c && typeof c === 'object') normCarriers.push(normalizeOneCarrier(c, idx));
          });
        } else if (reg && bandVal) {
          normCarriers.push(normalizeOneCarrier({
            rat: ratNorm === 'lte' ? 'LTE' : 'NR',
            band: String(bandVal).split('+')[0],
            bandwidth_mhz: bw,
            pci: pciVal,
            arfcn: arfcnVal,
            state: 2
          }, 0));
        } else if (Array.isArray(prevRadio.carriers)) {
          normCarriers.push(...prevRadio.carriers);
        }
        if (Object.keys(extrasMap).length) live.carrierExtras = extrasMap;
        live.radio = {
          operator: op,
          slot: Number(st.active_sim_slot || st.slot || prevRadio.slot || v3.sim.activeSlot || 1),
          roaming: typeof (st.roaming ?? md.roaming) === 'boolean' ? (st.roaming ?? md.roaming) : prevRadio.roaming,
          registered: reg,
          dataConnected: st.data_connected !== undefined ? !!st.data_connected : (st.connected !== undefined ? !!st.connected : !!prevRadio.dataConnected),
          bars: Number.isFinite(Number(bars)) ? Number(bars) : null,
          noiseKind: st.noise_kind || prevRadio.noiseKind || 'SINR',
          rat: ratNorm,
          primaryBand: (normCarriers[0]?.band && normCarriers[0].band !== '—') ? normCarriers[0].band : (bandVal ? String(bandVal).split('+')[0].trim() : null),
          primaryWidth: bw,
          pci: pciVal,
          arfcn: arfcnVal,
          nr: nextNr,
          lte: nextLte,
          carriers: normCarriers
        };
        const mp = String(st.mode_pref || md.mode_pref || '');
        if (mp) {
          v3.cellular.mode = (mp === '5g_sa' || mp === 'nr_only') ? 'nr_sa' : (mp === '5g_4g' || mp === '5g_nsa') ? 'nr_nsa' : (mp === '4g_only' || mp === 'lte_only' || mp === 'lte') ? 'lte' : 'auto';
        } else if (!v3.cellular.mode) {
          v3.cellular.mode = ratNorm;
        }
        if (op && v3.sim.slots[0]) {
          const actIdx = (Number(st.active_sim_slot || v3.sim.activeSlot || 1) === 2) ? 1 : 0;
          if (v3.sim.slots[actIdx]) {
            v3.sim.slots[actIdx].carrierZh = op;
            v3.sim.slots[actIdx].carrierEn = fmtOperator(op, true);
            v3.sim.slots[actIdx].pci = md.pci ?? st.pci ?? null;
          }
        }
        for (const part of String(bandVal || '').split('+')) {
          const bn = Number(part.replace(/\D+/g, ''));
          if (bn > 0 && bn < 512) {
            if (/^B/i.test(part.trim()) || ratNorm === 'lte') lteServing.add(bn);
            else nrServing.add(bn);
          }
        }
        if (nrServing.size) live.servingBands.nr = Array.from(nrServing);
        if (lteServing.size) live.servingBands.lte = Array.from(lteServing);
        const parseBandCsv = s => (!s || s === 'default' || s === 'auto' || s === 'keep') ? [] : String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
        const tuningDirty = isTuningDirty();
        const nrSaList = md.nr_sa_bands !== undefined ? normalizeLockedBands(parseBandCsv(md.nr_sa_bands), 'nr') : (v3.tuning.nrSaLocked || []);
        const nrNsaList = md.nr_nsa_bands !== undefined ? normalizeLockedBands(parseBandCsv(md.nr_nsa_bands), 'nr') : (v3.tuning.nrNsaLocked || []);
        v3.tuning.nrSaLocked = nrSaList;
        v3.tuning.nrNsaLocked = nrNsaList;
        v3.tuning.nrLocked = Array.from(new Set([...nrSaList, ...nrNsaList])).sort((a, b) => a - b);
        if (!tuningDirty) v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
        if (md.lte_bands !== undefined) {
          v3.tuning.lteLocked = normalizeLockedBands(parseBandCsv(md.lte_bands), 'lte');
          if (!tuningDirty) v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
        }
        if (md.cell_lock && typeof md.cell_lock === 'object') {
          v3.neighbors.locked = parseCellLock(md.cell_lock);
        }
      }

      if (st.dl_mbps !== undefined) live.dlMbps = Number(st.dl_mbps);
      else if (st.rx_bps !== undefined) live.dlMbps = Number(st.rx_bps) * 8 / 1e6;
      if (st.ul_mbps !== undefined) live.ulMbps = Number(st.ul_mbps);
      else if (st.tx_bps !== undefined) live.ulMbps = Number(st.tx_bps) * 8 / 1e6;

      if (st.cpu_temp_c !== undefined || st.temp_cpu_c !== undefined) live.cpuTempC = Number(st.cpu_temp_c ?? st.temp_cpu_c);
      if (st.batt_temp_c !== undefined || st.temp_bat_c !== undefined || st.temp_c !== undefined) live.battTempC = Number(st.batt_temp_c ?? st.temp_bat_c ?? st.temp_c);
      if (st.skin_temp_c !== undefined) live.skinTempC = Number(st.skin_temp_c);
      if (st.wifi_temp_c !== undefined) live.wifiTempC = Number(st.wifi_temp_c);
      if (st.bat_soh !== undefined) live.sohPct = Number(st.bat_soh);
      if (st.bat_cycles !== undefined) live.cycles = Number(st.bat_cycles);
      if (st.voltage_mv !== undefined) live.voltageV = (Number(st.voltage_mv) / 1000).toFixed(2);
      if (st.cpu_pct !== undefined) live.cpuPct = Number(st.cpu_pct);
      if (st.mem_pct !== undefined) live.memPct = Number(st.mem_pct);
      if (st.mem_used_mib !== undefined) live.memUsedMib = Number(st.mem_used_mib);
      if (st.mem_total_mib !== undefined) live.memTotalMib = Number(st.mem_total_mib);
      if (st.uptime_text) live.uptimeText = String(st.uptime_text);
      else if (Number.isFinite(Number(st.uptime_s))) {
        const s = Number(st.uptime_s);
        const d = Math.floor(s / 86400);
        const h = Math.floor((s % 86400) / 3600);
        const m = Math.floor((s % 3600) / 60);
        live.uptimeText = d > 0 ? (d + t('天', 'd ') + h + t('时', 'h')) : (h + t('时', 'h ') + m + t('分', 'm'));
      }
      if (Number.isFinite(Number(st.s2idle_count))) live.s2idleCount = Number(st.s2idle_count);
      if (st.s2idle_text) live.s2idleText = String(st.s2idle_text);
      else if (Number.isFinite(Number(st.s2idle_count))) live.s2idleText = String(st.s2idle_count) + t(' 次深睡进入', ' s2idle cycles');

      if (st.soc_pct !== undefined || st.capacity !== undefined || st.battery_pct !== undefined) live.socPct = Number(st.soc_pct ?? st.capacity ?? st.battery_pct);
      if (st.current_ma !== undefined || st.current_now_ma !== undefined) live.currentMa = Number(st.current_ma ?? st.current_now_ma);
      if (typeof st.bypass_verified === 'boolean') {
        live.bypassVerified = st.bypass_verified;
        v3.bypassActive = st.bypass_verified;
      }
      if (typeof st.bypass_fault === 'boolean') live.bypassFault = st.bypass_fault;
      if (typeof st.hst_active === 'boolean') v3.hstActive = st.hst_active;
      if (typeof st.hst_enhance === 'boolean') v3.tuning.hstEnhance = st.hst_enhance;
      if (typeof st.data_enabled === 'boolean') v3.cellular.dataEnabled = st.data_enabled;
      if (typeof st.portal_pending === 'boolean') v3.portalPending = st.portal_pending;
      if (typeof st.nfc_enabled === 'boolean') state.wifi.nfc = st.nfc_enabled;
      if (st.wisp && typeof st.wisp === 'object') {
        live.wisp = {
          ...live.wisp,
          enabled: st.wisp.enabled !== undefined ? !!st.wisp.enabled : live.wisp.enabled,
          state: st.wisp.state || st.wisp_state || live.wisp.state,
          defaultRouteOwner: st.wisp.default_route_owner || st.default_route_owner || live.wisp.defaultRouteOwner,
          ssid: st.wisp.ssid !== undefined ? String(st.wisp.ssid || '') : live.wisp.ssid,
          band: st.wisp.band !== undefined ? String(st.wisp.band || '') : live.wisp.band,
          signalDbm: st.wisp.signal_dbm !== undefined ? st.wisp.signal_dbm : live.wisp.signalDbm,
          ipv4: st.wisp.ipv4 !== undefined ? String(st.wisp.ipv4 || '') : live.wisp.ipv4,
          gw: st.wisp.gw !== undefined ? String(st.wisp.gw || '') : live.wisp.gw,
          dns: st.wisp.dns !== undefined ? String(st.wisp.dns || '') : live.wisp.dns
        };
        applyWispTelemetry(st.wisp);
        v3.wisp.enabled = live.wisp.enabled;
      } else if (st.wisp_enabled !== undefined || st.default_route_owner) {
        if (typeof st.wisp_enabled === 'boolean') { live.wisp.enabled = st.wisp_enabled; v3.wisp.enabled = st.wisp_enabled; }
        if (st.wisp_state) live.wisp.state = String(st.wisp_state);
        applyWispTelemetry(st);
      }
      const validChgModes = new Set(['full', 'custom', 'storage', 'slow']);
      const stPolicyMode = st.policy?.mode ?? st.charge_mode ?? st.power_mode;
      if (stPolicyMode) {
        const norm = String(stPolicyMode) === 'limit80' ? 'custom' : String(stPolicyMode);
        if (validChgModes.has(norm)) v3.power.mode = norm;
      }

      if (st.active_sim_slot !== undefined) {
        const slot = Number(st.active_sim_slot) === 2 ? 2 : 1;
        v3.sim.activeSlot = slot;
        v3.sim.slots[0].active = slot === 1;
        v3.sim.slots[1].active = slot === 2;
      }
      if (Number.isFinite(Number(st.sim_rollback_left_s))) {
        v3.sim.rollbackLeft = Math.max(0, Number(st.sim_rollback_left_s));
        syncSimRollbackTimer();
      }
      const md = (st.modem && typeof st.modem === 'object') ? st.modem : {};
      if (st.wan_ipv4 || st.ipv4_wan || md.wan_ip) v3.cellular.ipv4Wan = String(st.wan_ipv4 || st.ipv4_wan || md.wan_ip);
      if (st.wan_ipv6 || st.ipv6_wan || md.wan_ipv6) {
        const v6s = String(st.wan_ipv6 || st.ipv6_wan || md.wan_ipv6);
        v3.cellular.ipv6Wan = v6s;
        v3.ipv6.wanAddr = v6s;
        if (v6s.includes(':')) {
          const parts = v6s.split(':').slice(0, 4).join(':') + '::/64';
          v3.ipv6.wanPrefix = parts;
        }
      }
      if (st.lan_ipv6) live.ipv6.lan_ipv6 = String(st.lan_ipv6);
      if (st.qci || md.qci) v3.cellular.qci = String(st.qci || md.qci);
      if (Number.isFinite(Number(st.ambr_dl ?? st.ambr_dl_mbps ?? md.ambr_dl_mbps))) {
        v3.cellular.ambrDl = Number(st.ambr_dl ?? st.ambr_dl_mbps ?? md.ambr_dl_mbps);
        v3.cellular.ambrUpdated = new Date().toTimeString().slice(0, 8);
      }
      if (Number.isFinite(Number(st.ambr_ul ?? st.ambr_ul_mbps ?? md.ambr_ul_mbps))) {
        v3.cellular.ambrUl = Number(st.ambr_ul ?? st.ambr_ul_mbps ?? md.ambr_ul_mbps);
      }
      if (st.iccid_slot1 || st.ext_iccid_masked) {
        v3.sim.slots[0].masked = String(st.iccid_slot1 || st.ext_iccid_masked);
        v3.sim.slots[0].present = true;
      }
      if (st.iccid_slot2 || st.int_iccid_masked) {
        v3.sim.slots[1].masked = String(st.iccid_slot2 || st.int_iccid_masked);
        v3.sim.slots[1].present = true;
      }
      if (st.usb && typeof st.usb === 'object') live.usb = { ...live.usb, ...st.usb };
      if (st.boot && typeof st.boot === 'object') applyBootPayload(st.boot);
      if (typeof st.readonly === 'boolean' && st.readonly) state.status = 'readonly';
      if (st.read_error === true) state.status = 'error';
      syncScreenFrameTelemetry();
    }

    function normalizeSpeedtestPayload(raw) {
      if (!raw || typeof raw !== 'object') return raw;
      const last = (raw.last && typeof raw.last === 'object') ? { ...raw.last } : null;
      const src = last || raw;
      const dlMbps = Number(src.dl_mbps ?? src.dl);
      const ulMbps = Number(src.ul_mbps ?? src.ul);
      const pingMs = src.ping_ms ?? src.tcp_ms;
      const rfObj = src.rf_snapshot || src.rf || live.radio || null;
      const enriched = {
        ...src,
        down_bps: Number.isFinite(Number(src.down_bps)) ? Number(src.down_bps) : (Number.isFinite(dlMbps) ? Math.round(dlMbps * 1e6) : src.down_bps),
        up_bps: Number.isFinite(Number(src.up_bps)) ? Number(src.up_bps) : (Number.isFinite(ulMbps) ? Math.round(ulMbps * 1e6) : src.up_bps),
        latency_ms: src.latency_ms ?? pingMs,
        rf: rfObj
      };
      return last ? { ...raw, ...enriched, last: enriched } : enriched;
    }

    function applyPowerPayload(p) {
      if (!p || typeof p !== 'object') return;
      const nextPower = { ...(live.power || {}), ...p };
      const VALID_CHG_MODES = new Set(['full', 'custom', 'storage', 'slow']);
      const rawMode = p.policy?.mode ?? p.mode ?? p.charge_mode;
      if (rawMode !== undefined && rawMode !== null) {
        const normMode = String(rawMode) === 'limit80' ? 'custom' : String(rawMode);
        if (VALID_CHG_MODES.has(normMode)) {
          v3.power.mode = normMode;
          nextPower.mode = normMode;
        }
      }
      if (p.power_mode) nextPower.power_mode = String(p.power_mode);
      const stopPctRaw = p.limit_pct ?? p.stop_pct ?? p.policy?.stop_pct ?? p.bypass_threshold_pct;
      if (stopPctRaw !== undefined && stopPctRaw !== null && Number.isFinite(Number(stopPctRaw))) {
        const hystRaw = p.hysteresis_pct ?? p.policy?.hysteresis ?? p.policy?.hysteresis_pct ?? 5;
        const resumeRaw = p.resume_threshold_pct ?? p.policy?.resume_pct;
        v3.power.stopPct = Number(stopPctRaw);
        v3.power.resumePct = (resumeRaw !== undefined && resumeRaw !== null && Number.isFinite(Number(resumeRaw)))
          ? Number(resumeRaw)
          : Math.max(40, v3.power.stopPct - Number(hystRaw || 5));
        nextPower.bypass_threshold_pct = v3.power.stopPct;
        nextPower.resume_threshold_pct = v3.power.resumePct;
      }
      const otgRaw = p.otg_mode ?? p.rev_chg_mode;
      if (otgRaw !== undefined && otgRaw !== null) {
        v3.power.otgMode = otgRaw === 2 || otgRaw === '2' || otgRaw === '18w' ? '18w' : (otgRaw === 1 || otgRaw === '1' || otgRaw === '5v' ? '5v' : 'off');
      }
      if (typeof p.force_bypass_now === 'boolean' || typeof p.policy?.force_bypass_now === 'boolean') {
        live.forceBypassNow = typeof p.policy?.force_bypass_now === 'boolean' ? p.policy.force_bypass_now : p.force_bypass_now;
      } else if (rawMode !== undefined && rawMode !== null) {
        live.forceBypassNow = false;
      }
      nextPower.force_bypass_now = !!live.forceBypassNow;
      v3.power.forceBypassNow = !!live.forceBypassNow;
      if (typeof p.want_bypass === 'boolean') {
        live.wantBypass = p.want_bypass;
      } else if (typeof p.bypass_verified === 'boolean' || typeof p.force_bypass_now === 'boolean' || typeof p.policy?.force_bypass_now === 'boolean') {
        live.wantBypass = Boolean(live.forceBypassNow || (typeof p.bypass_verified === 'boolean' ? p.bypass_verified : live.bypassVerified));
      }
      if (typeof p.bypass_verified === 'boolean') {
        live.bypassVerified = p.bypass_verified;
        v3.bypassActive = p.bypass_verified;
        nextPower.bypass_verified = p.bypass_verified;
      }
      if (typeof p.bypass_fault === 'boolean') live.bypassFault = p.bypass_fault;
      if (p.restrict_chg !== undefined) {
        live.restrictChg = Number(p.restrict_chg);
        nextPower.restrict_chg = !!Number(p.restrict_chg);
      }
      if (p.restrict_cur !== undefined || p.restrict_cur_ua !== undefined) {
        live.restrictCurUa = Number(p.restrict_cur ?? p.restrict_cur_ua);
      }
      if (p.charge_control_limit !== undefined) live.chargeLimit = Number(p.charge_control_limit);
      if (p.current_now_ma !== undefined || p.current_ma !== undefined) {
        live.currentMa = Number(p.current_now_ma ?? p.current_ma);
        nextPower.current_ma = live.currentMa;
      }
      if (p.capacity !== undefined || p.soc_pct !== undefined || p.battery_pct !== undefined) {
        live.socPct = Number(p.capacity ?? p.soc_pct ?? p.battery_pct);
        nextPower.battery_pct = live.socPct;
        nextPower.soc_pct = live.socPct;
      }
      if (p.power_w !== undefined && Number.isFinite(Number(p.power_w))) {
        live.powerW = Number(p.power_w);
        nextPower.power_w = live.powerW;
      } else if (live.currentMa !== null && live.voltageV !== null && Number.isFinite(Number(live.voltageV))) {
        live.powerW = Number(((live.currentMa * Number(live.voltageV)) / 1000).toFixed(2));
      }
      if (p.usb_power_w !== undefined && Number.isFinite(Number(p.usb_power_w))) live.usbPowerW = Number(p.usb_power_w);
      if (typeof p.usb_online === 'boolean') live.usbOnline = p.usb_online;
      if (typeof p.otg_out === 'boolean') live.otgOut = p.otg_out;
      else if (p.power_mode !== undefined) live.otgOut = String(p.power_mode) === 'otg';
      if (typeof p.stage_code === 'string' && p.stage_code) live.stageCode = p.stage_code;
      else if (typeof p.stage === 'string' && p.stage) live.stageCode = p.stage.slice(0, 1).toLowerCase();
      if (p.soh_pct !== undefined) live.sohPct = Number(p.soh_pct);
      if (p.resistance_mohm !== undefined) live.resistanceMohm = Number(p.resistance_mohm);
      if (p.cycles !== undefined || p.cycle_count !== undefined || p.charging_cycles_record !== undefined) {
        live.cycles = Number(p.cycles ?? p.cycle_count ?? p.charging_cycles_record);
      }
      if (p.voltage_mv !== undefined) live.voltageV = (Number(p.voltage_mv) / 1000).toFixed(2);
      else if (p.voltage_v !== undefined) live.voltageV = Number(p.voltage_v).toFixed(2);
      if (p.temp_c !== undefined || p.pmic_temp_c !== undefined) {
        live.battTempC = Number(p.temp_c ?? p.pmic_temp_c);
        nextPower.pmic_temp_c = live.battTempC;
      }
      if (p.full_mah !== undefined) live.fullMah = Number(p.full_mah);
      else if (Number(p.health?.charge_full_uah) > 0) live.fullMah = Math.round(Number(p.health.charge_full_uah) / 1000);
      if (p.design_mah !== undefined) live.designMah = Number(p.design_mah);
      else if (Number(p.health?.charge_full_design_uah) > 0) live.designMah = Math.round(Number(p.health.charge_full_design_uah) / 1000);
      live.power = nextPower;
      const unpluggedOrOtg = (live.usbOnline === false) || Boolean(live.otgOut);
      v3.switches['v3:power_bypass'] = unpluggedOrOtg ? false : Boolean(live.forceBypassNow || live.wantBypass || live.bypassVerified);
      v3.switches['v3:pwr_bypass'] = v3.switches['v3:power_bypass'];
      v3.switches['v3:pwr_otg'] = !!(nextPower.reverse_charge ?? (v3.power.otgMode && v3.power.otgMode !== 'off'));
    }

    function applyBootPayload(b) {
      if (!b || typeof b !== 'object') return;
      const cur = b.current_slot || b.current || live.boot.currentSlot;
      const sel = b.selected_slot || b.selected || live.boot.selectedSlot;
      const prot = b.protected_slot || b.selected_slot || b.selected || live.boot.protectedSlot || sel;
      const tgt = b.target_slot || b.target || live.boot.targetSlot;
      const tr = b.trial === null || typeof b.trial === 'boolean' ? b.trial
        : (b.trial_boot_enable != null ? !!b.trial_boot_enable : live.boot.trial);
      const nvOk = b.nv_backup_sha_ok !== undefined ? !!b.nv_backup_sha_ok : (b.nv_backup_ready !== undefined ? !!b.nv_backup_ready : live.boot.nvBackupShaOk);
      live.boot = {
        ...live.boot,
        ...b,
        currentSlot: cur,
        selectedSlot: sel,
        protectedSlot: prot,
        targetSlot: tgt,
        current_slot: cur,
        selected_slot: sel,
        protected_slot: prot,
        target_slot: tgt,
        trial: tr,
        failedCount: Number.isFinite(Number(b.failed_count ?? b.failed)) ? Number(b.failed_count ?? b.failed) : live.boot.failedCount,
        maxFailed: Number.isFinite(Number(b.max_failed)) ? Number(b.max_failed) : live.boot.maxFailed,
        rescuePort: Number(b.rescue_port || 2222),
        rescueActive: b.rescue_active !== undefined ? !!b.rescue_active : live.boot.rescueActive,
        stockVersion: b.stock_version || live.boot.stockVersion,
        customVersion: b.custom_version || live.boot.customVersion,
        nvBackupPath: b.nv_backup_path || live.boot.nvBackupPath,
        nvBackupShaOk: nvOk,
        nv_backup_ready: nvOk,
        nv_backup_sha_ok: nvOk,
        ...(Number(b.config_rev || api?.getRev?.() || 0) >= 1 ? { config_rev: Number(b.config_rev || live.boot?.config_rev || api?.getRev?.() || 0) } : {})
      };
      pagesSys?.applyState?.({ boot: live.boot, config_rev: live.boot.config_rev });
    }

    function inferWifiCombo(wf) {
      const validModes = ['2g_5g', '2g_5g_mlo', '2g_5g_split', '2g_6g', '2g_6g_mlo', '2g_6g_split', '5g_6g', '5g', '6g', '2g'];
      const useSaved = wf?.master_enabled === false && wf?.saved_radios && typeof wf.saved_radios === 'object';
      const src = useSaved ? wf.saved_radios : (wf?.radios || {});
      const e2 = !!src['2g']?.enabled;
      const e5 = !!src['5g']?.enabled;
      const e6 = !!src['6g']?.enabled;
      const s2 = src['2g']?.ssid || '';
      const s5 = src['5g']?.ssid || '';
      const s6 = src['6g']?.ssid || '';
      const bs = wf?.band_steering !== undefined ? !!wf.band_steering : true;
      const mloOn = !!wf?.mlo;
      if (wf?.master_enabled !== false && !wf?.repeater?.enabled && (e2 || e5 || e6)) {
        if (e5 && e6 && !e2) return '5g_6g';
        if (e2 && e6 && !e5) return mloOn ? '2g_6g_mlo' : ((!bs || (s2 && s6 && s2 !== s6)) ? '2g_6g_split' : '2g_6g');
        if (e2 && e5 && !e6) return mloOn ? '2g_5g_mlo' : ((!bs || (s2 && s5 && s2 !== s5)) ? '2g_5g_split' : '2g_5g');
        if (e6 && !e2 && !e5) return '6g';
        if (e5 && !e2 && !e6) return '5g';
        if (e2 && !e5 && !e6) return '2g';
      }
      if (wf?.radio_mode && validModes.includes(wf.radio_mode)) return wf.radio_mode;
      if (e5 && e6 && !e2) return '5g_6g';
      if (e2 && e6) return mloOn ? '2g_6g_mlo' : ((!bs || (s2 && s6 && s2 !== s6)) ? '2g_6g_split' : '2g_6g');
      if (e2 && e5) return mloOn ? '2g_5g_mlo' : ((!bs || (s2 && s5 && s2 !== s5)) ? '2g_5g_split' : '2g_5g');
      if (e6 && !e2) return '6g';
      if (e5 && !e2) return '5g';
      if (e2 && !e5 && !e6) return '2g';
      return wf?.prefer_pair === '5g_6g' ? '5g_6g' : (wf?.prefer_pair === '2g_6g' ? '2g_6g' : '2g_5g');
    }

    function syncWifiBandToForm(bandCode) {
      const wf = live.wifi || {};
      const radios = live.wifiRadios || {};
      const combo = inferWifiCombo(wf);
      const cb = comboBands(combo);
      const priKey = cb.r1 || (bandCode === '6' ? '6g' : bandCode === '24' ? '2g' : '5g');
      const r = radios[priKey] || radios['5g'] || radios['6g'] || radios['2g'];
      if (!r || typeof r !== 'object') return;
      const wasDirty = wifiHydratedOnce && typeof deps.isWifiDirty === 'function' && deps.isWifiDirty();
      const encToSec = enc => enc === 'none' ? 'none' : (enc === 'sae' ? 'wpa3' : ((enc === 'psk2' || enc === 'psk') ? 'wpa2' : 'wpa2wpa3'));
      const cleanCh = v => (!v || v === 'NaN' || v === '0') ? 'auto' : String(v);
      state.wifi.broadcast = !r.hidden;
      state.wifi.isolate = !!r.isolate;
      state.wifi.current.combo = combo;
      state.wifi.current.ssid = String(r.live?.ssid || r.ssid || '');
      state.wifi.current.ssid2g = String(radios[cb.r2 || '2g']?.live?.ssid || radios[cb.r2 || '2g']?.ssid || state.wifi.current.ssid);
      state.wifi.current.security = priKey === '6g' ? 'wpa3' : encToSec(r.encryption);
      state.wifi.current.country = String(wf.country_code || wf.live_reg_country || 'CN');
      state.wifi.current.txpower = String(Math.round(Number(r.txpower ?? 23)));
      state.wifi.current.idleMin = String(wf.idle_off_min ?? 0);
      state.wifi.current.password = '';
      if (radios['2g']) {
        state.wifi.current.ch24 = cleanCh(radios['2g'].channel);
        state.wifi.current.w24 = String(radios['2g'].htmode || '40').replace(/\D+/g, '') || '40';
      }
      if (radios['5g']) {
        state.wifi.current.ch5 = cleanCh(radios['5g'].channel);
        state.wifi.current.w5 = String(radios['5g'].htmode || '160').replace(/\D+/g, '') || '160';
      }
      if (radios['6g']) {
        state.wifi.current.ch6 = cleanCh(radios['6g'].channel);
        state.wifi.current.w6 = String(radios['6g'].htmode || '320').replace(/\D+/g, '') || '320';
      }
      wifiHydratedOnce = true;
      if (!wasDirty) {
        state.form = { ...state.wifi.current, password: state.wifi.pwRevealed ? (state.wifi.revealedPsk || '') : '' };
        const wfRev = Number(wf?.config_rev || api?.getRev?.() || 0);
        if (wfRev >= 1) state.wifi.baseRev = wfRev;
      }
    }

    function applyBootstrapBundle(b) {
      if (!b || typeof b !== 'object') return;
      if (b.status) applyStatusPayload(b.status);
      const pwr = b.power || b.power_status;
      if (pwr) applyPowerPayload(pwr);
      if (b.power_history && Array.isArray(b.power_history.samples)) {
        const histWin = b.power_history.window || b.power_history.range || '24h';
        live.powerHistory[histWin] = b.power_history.samples;
        if (!live.power) live.power = {};
        live.power.history = b.power_history.samples;
      }

      const simObj = b.sim || b.sim_status;
      if (simObj && typeof simObj === 'object') {
        const slotNum = Number(simObj.active_sim_slot) === 2 ? 2 : 1;
        v3.sim.activeSlot = slotNum;
        v3.sim.slots[0].active = slotNum === 1;
        v3.sim.slots[1].active = slotNum === 2;
        const rb = simObj.watchdog?.rollback_left_s ?? simObj.sim_rollback_left_s ?? simObj.rollback_left_s;
        if (Number.isFinite(Number(rb))) { v3.sim.rollbackLeft = Math.max(0, Number(rb)); syncSimRollbackTimer(); }
        const pol = simObj.policy || simObj;
        if (typeof pol.auto_failover === 'boolean') v3.sim.autoFailover = pol.auto_failover;
        if (typeof (pol.auto_quota_switch ?? pol.quota_switch) === 'boolean') v3.sim.autoQuotaSwitch = !!(pol.auto_quota_switch ?? pol.quota_switch);
        if (typeof (pol.scheduled ?? simObj.scheduled_switch ?? pol.scheduled_switch) === 'boolean') v3.sim.scheduledSwitch = !!(pol.scheduled ?? simObj.scheduled_switch ?? pol.scheduled_switch);
        if (pol.day_time || simObj.day_time) v3.sim.daySwitchTime = String(pol.day_time || simObj.day_time);
        if (pol.night_time || simObj.night_time) v3.sim.nightSwitchTime = String(pol.night_time || simObj.night_time);
        const rawPinState = String(simObj.pin_state ?? simObj.sim?.pin_state ?? 'ok').toLowerCase();
        live.simPin = {
          mode: rawPinState.includes('puk') ? 'puk' : (rawPinState.includes('pin') && !rawPinState.includes('ready') && !rawPinState.includes('ok') ? 'pin' : 'ok'),
          pinRetries: Number(simObj.pin_retries ?? simObj.sim?.pin_retries ?? 3),
          pukRetries: Number(simObj.puk_retries ?? simObj.sim?.puk_retries ?? 10)
        };

        if (simObj.sim && typeof simObj.sim === 'object') {
          const hw = simObj.sim;
          const opZh = live.radio?.operator || '已插入 SIM';
          const opEn = live.radio?.operator ? fmtOperator(live.radio.operator, true) : 'SIM Inserted';
          v3.sim.slots[0].present = hw.has_external !== false;
          v3.sim.slots[0].masked = hw.ext_iccid_masked || (hw.has_external === false ? '—' : v3.sim.slots[0].masked);
          v3.sim.slots[0].carrierZh = v3.sim.slots[0].present ? opZh : '空槽 / 未插卡';
          v3.sim.slots[0].carrierEn = v3.sim.slots[0].present ? opEn : 'Empty / No SIM';

          v3.sim.slots[1].present = !!hw.has_internal;
          v3.sim.slots[1].masked = hw.has_internal ? (hw.int_iccid_masked || '—') : '—';
          v3.sim.slots[1].carrierZh = hw.has_internal ? opZh : '未检测到内置卡槽 / 空槽';
          v3.sim.slots[1].carrierEn = hw.has_internal ? opEn : 'Empty / No internal SIM';
        } else if (Array.isArray(simObj.slots)) {
          simObj.slots.forEach((sl, idx) => {
            if (!v3.sim.slots[idx]) return;
            v3.sim.slots[idx].present = !!sl.present;
            if (sl.carrier) { v3.sim.slots[idx].carrierZh = sl.carrier; v3.sim.slots[idx].carrierEn = sl.carrier; }
            v3.sim.slots[idx].masked = String(sl.iccid_masked || sl.iccid || '—');
          });
        }
      }

      const hstObj = b.hst || b.hst_status || simObj?.hst;
      if (hstObj && typeof hstObj === 'object') {
        if (typeof (hstObj.enhance_enabled ?? hstObj.enabled) === 'boolean') v3.tuning.hstEnhance = !!(hstObj.enhance_enabled ?? hstObj.enabled);
        if (typeof (hstObj.hst_detected ?? hstObj.hst_active ?? hstObj.force_active) === 'boolean') v3.hstActive = !!(hstObj.hst_detected || hstObj.hst_active || hstObj.force_active);
        if (typeof (hstObj.undo_available ?? hstObj.can_undo) === 'boolean') {
          live.bandCanUndo = !!(hstObj.undo_available ?? hstObj.can_undo);
          if (!live.bandCanUndo) v3.tuning.prevHistory = { nr: null, lte: null };
        }
        const parseBandStr = s => (!s || s === 'default' || s === 'auto' || s === 'keep') ? [] : String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
        const tDirty = isTuningDirty();
        if (!tDirty) {
          if (!v3._baseRev) v3._baseRev = {};
          const hRev = Number(hstObj.config_rev || api?.getRev?.() || 0);
          if (hRev >= 1) v3._baseRev.tuning = hRev;
        }
        if (Array.isArray(hstObj.nr_sa_locked)) v3.tuning.nrSaLocked = normalizeLockedBands(hstObj.nr_sa_locked, 'nr');
        else if (hstObj.nr_sa_bands !== undefined) v3.tuning.nrSaLocked = normalizeLockedBands(parseBandStr(hstObj.nr_sa_bands), 'nr');
        if (Array.isArray(hstObj.nr_nsa_locked)) v3.tuning.nrNsaLocked = normalizeLockedBands(hstObj.nr_nsa_locked, 'nr');
        else if (hstObj.nr_nsa_bands !== undefined) v3.tuning.nrNsaLocked = normalizeLockedBands(parseBandStr(hstObj.nr_nsa_bands), 'nr');
        if (Array.isArray(hstObj.nr_locked)) v3.tuning.nrLocked = normalizeLockedBands(hstObj.nr_locked, 'nr');
        else if (Array.isArray(hstObj.nr_sa_locked) || Array.isArray(hstObj.nr_nsa_locked) || hstObj.nr_sa_bands !== undefined || hstObj.nr_nsa_bands !== undefined) {
          v3.tuning.nrLocked = Array.from(new Set([...(v3.tuning.nrSaLocked || []), ...(v3.tuning.nrNsaLocked || [])])).sort((a, b) => a - b);
        }
        if (!tDirty) v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
        if (Array.isArray(hstObj.lte_locked)) {
          v3.tuning.lteLocked = normalizeLockedBands(hstObj.lte_locked, 'lte');
          if (!tDirty) v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
        } else if (hstObj.lte_bands !== undefined) {
          v3.tuning.lteLocked = normalizeLockedBands(parseBandStr(hstObj.lte_bands), 'lte');
          if (!tDirty) v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
        }
      }

      const ttlObj = b.ttl || b.ttl_get;
      if (ttlObj && typeof ttlObj === 'object') {
        if (ttlObj.ttl_mode || ttlObj.mode) v3.multiwan.ttlMode = String(ttlObj.ttl_mode || ttlObj.mode);
        if (Number.isFinite(Number(ttlObj.custom_ttl ?? ttlObj.ttl))) v3.multiwan.customTtl = Number(ttlObj.custom_ttl ?? ttlObj.ttl);
        if (typeof ttlObj.auto_restore === 'boolean') v3.multiwan.autoRestore = ttlObj.auto_restore;
        if (ttlObj.primary) v3.multiwan.primary = String(ttlObj.primary);
      }

      const wispObj = b.wisp || b.wisp_status;
      if (wispObj && typeof wispObj === 'object') {
        if (typeof (wispObj.enabled ?? wispObj.active) === 'boolean') {
          v3.wisp.enabled = !!(wispObj.enabled ?? wispObj.active);
          live.wisp.enabled = v3.wisp.enabled;
        }
        if (wispObj.wisp_state || wispObj.state) live.wisp.state = String(wispObj.wisp_state || wispObj.state);
        applyWispTelemetry(wispObj);
        if (wispObj.ssid !== undefined) live.wisp.ssid = String(wispObj.ssid || '');
        if (wispObj.band !== undefined) live.wisp.band = String(wispObj.band || '');
        if (wispObj.signal_dbm !== undefined) live.wisp.signalDbm = wispObj.signal_dbm;
        if (wispObj.ip || wispObj.ipv4) live.wisp.ipv4 = String(wispObj.ip || wispObj.ipv4 || '');
        if (wispObj.gw) live.wisp.gw = String(wispObj.gw || '');
        if (wispObj.dns) live.wisp.dns = String(wispObj.dns || '');
        if (typeof wispObj.auto_fallback_5g === 'boolean') v3.wisp.autoFallback5g = wispObj.auto_fallback_5g;
        if (typeof wispObj.portal_pending === 'boolean') v3.portalPending = wispObj.portal_pending;
        if (wispObj.portal_url !== undefined) v3.wisp.portalUrl = String(wispObj.portal_url || '');
        if (Array.isArray(wispObj.saved)) v3.wisp.saved = wispObj.saved;
      }

      const wf = b.wifi || b.wifi_status;
      if (wf && typeof wf === 'object') {
        live.wifi = wf;
        live.wifiRadios = wf.radios || {};
        if (wf.radios && typeof wf.radios === 'object') {
          const combo = inferWifiCombo(wf);
          const cb = comboBands(combo);
          state.wifi.enabled = wf.master_enabled !== undefined ? !!wf.master_enabled : !!(wf.radios['2g']?.enabled || wf.radios['5g']?.enabled || wf.radios['6g']?.enabled);
          state.wifi.radio1On = cb.r1 ? !!wf.radios[cb.r1]?.enabled : false;
          state.wifi.radio2On = cb.r2 ? !!wf.radios[cb.r2]?.enabled : false;
          const s2 = wf.radios['2g']?.ssid || '';
          const s5 = wf.radios['5g']?.ssid || '';
          const s6 = wf.radios['6g']?.ssid || '';
          state.wifi.bandSteering = wf.band_steering !== undefined ? !!wf.band_steering : Boolean(
            (wf.radios['2g']?.enabled && wf.radios['5g']?.enabled && s2 && s2 === s5) ||
            (wf.radios['5g']?.enabled && wf.radios['6g']?.enabled && s5 && s5 === s6) ||
            (wf.radios['2g']?.enabled && wf.radios['6g']?.enabled && s2 && s2 === s6)
          );
          state.wifi.mlo = !!wf.mlo;
          if (!wifiHydratedOnce) {
            if (cb.r1 === '6g' || (wf.radios['6g']?.enabled && !wf.radios['5g']?.enabled)) state.band = '6';
            else if (wf.radios['5g']?.enabled || cb.r1 === '5g') state.band = '5';
            else if (wf.radios['2g']?.enabled || cb.r2 === '2g') state.band = '24';
          }
          const pairMap = { '2g_5g': '24+5', '2g_6g': '24+6', '5g_6g': '5+6' };
          if (wf.prefer_pair && pairMap[wf.prefer_pair]) state.wifi.dualMac = pairMap[wf.prefer_pair];
          const tx = Number(wf.radios['5g']?.txpower || wf.radios['6g']?.txpower || wf.radios['2g']?.txpower || 23);
          state.wifi.coverage = tx >= 21 ? '100' : (tx >= 17 ? '80' : '40');
          syncWifiBandToForm(state.band);
        }
        if (typeof wf.nfc_enabled === 'boolean') state.wifi.nfc = wf.nfc_enabled;
        if (wf.idle_off_min !== undefined) state.wifi.idleSleep = Number(wf.idle_off_min) > 0;
        if (wf.repeater && typeof wf.repeater === 'object') {
          if (wf.repeater.enabled !== undefined) { v3.wisp.enabled = !!wf.repeater.enabled; live.wisp.enabled = v3.wisp.enabled; }
          if (wf.repeater.wisp_state) live.wisp.state = String(wf.repeater.wisp_state);
          applyWispTelemetry(wf.repeater);
          if (wf.repeater.ssid !== undefined) live.wisp.ssid = String(wf.repeater.ssid || '');
          if (wf.repeater.band !== undefined) live.wisp.band = String(wf.repeater.band || '');
          if (wf.repeater.signal_dbm !== undefined) live.wisp.signalDbm = wf.repeater.signal_dbm;
          if (wf.repeater.ipv4 !== undefined) live.wisp.ipv4 = String(wf.repeater.ipv4 || '');
          if (wf.repeater.gw !== undefined) live.wisp.gw = String(wf.repeater.gw || '');
          if (wf.repeater.dns !== undefined) live.wisp.dns = String(wf.repeater.dns || '');
          if (wf.repeater.auto_fallback_5g !== undefined) v3.wisp.autoFallback5g = !!wf.repeater.auto_fallback_5g;
          const rpConn = !!(wf.repeater.enabled && (wf.repeater.connected || wf.repeater.wisp_state === 'connected'));
          const rpList = Array.isArray(wf.repeater.saved) ? wf.repeater.saved : (Array.isArray(wf.repeater.known) ? wf.repeater.known : []);
          if (rpList.length) {
            v3.wisp.saved = rpList.map((x, idx) => ({
              id: x.id || ('wisp-' + idx),
              ssid: x.ssid || '',
              bssid: x.bssid || '',
              encryption: x.encryption || 'sae-mixed',
              hasKey: !!x.has_key,
              state: (wf.repeater.enabled && wf.repeater.ssid === x.ssid) ? (v3.portalPending ? 'portal' : (rpConn ? 'connected' : 'connecting')) : 'saved'
            }));
          } else if (wf.repeater.ssid) {
            v3.wisp.saved = [{
              id: 'wisp-active',
              ssid: wf.repeater.ssid,
              bssid: wf.repeater.bssid || '',
              encryption: wf.repeater.encryption || 'sae-mixed',
              hasKey: !!wf.repeater.has_key,
              state: wf.repeater.enabled ? (v3.portalPending ? 'portal' : (rpConn ? 'connected' : 'connecting')) : 'saved'
            }];
          }
        }
      }

      const snapRev = Number(b.config_rev || api?.getRev?.() || 0);
      const withSnapRev = obj => (snapRev >= 1 && !obj.config_rev) ? { config_rev: snapRev, ...obj } : obj;

      const lanObj = b.lan || b.lan_get;
      if (lanObj && typeof lanObj === 'object') {
        live.lan = { ...live.lan, ...withSnapRev(lanObj) };
      }

      const mwanObj = b.multiwan || b.multiwan_get;
      if (mwanObj && typeof mwanObj === 'object') {
        live.multiwan = { ...(live.multiwan || {}), ...withSnapRev(mwanObj) };
        if (mwanObj.primary) v3.multiwan.primary = String(mwanObj.primary);
        if (mwanObj.secondary) v3.multiwan.secondary = String(mwanObj.secondary);
        if (typeof mwanObj.auto_restore === 'boolean') v3.multiwan.autoRestore = mwanObj.auto_restore;
      }
      const ttlSlice = b.ttl || b.ttl_get;
      if (ttlSlice && typeof ttlSlice === 'object') {
        live.multiwan = {
          ...(live.multiwan || {}),
          ...(snapRev >= 1 && !live.multiwan?.config_rev ? { config_rev: Number(ttlSlice.config_rev || snapRev) } : {}),
          ttl_mode: ttlSlice.mode || (ttlSlice.ttl ? String(ttlSlice.ttl) : (live.multiwan?.ttl_mode || 'off')),
          ttl: ttlSlice.ttl,
          custom_ttl: ttlSlice.custom_ttl ?? ttlSlice.ttl
        };
        if (ttlSlice.mode) v3.multiwan.ttlMode = String(ttlSlice.mode);
        const nTtl = Number(ttlSlice.custom_ttl ?? ttlSlice.ttl);
        if (Number.isFinite(nTtl) && nTtl >= 32 && nTtl <= 255) v3.multiwan.customTtl = nTtl;
      }

      const rawClients = Array.isArray(b.clients) ? b.clients : (Array.isArray(b.clients_get?.clients) ? b.clients_get.clients : null);
      const wfClients = Array.isArray(wf?.clients) ? wf.clients : [];
      if (!live.wifiClientsByMac) live.wifiClientsByMac = new Map();
      if (wfClients.length) {
        live.wifiClientsByMac = new Map(wfClients.map(wc => [String(wc.mac || '').toLowerCase(), wc]));
      }
      if (rawClients || wfClients.length) {
        const wfByMac = live.wifiClientsByMac;
        const baseList = rawClients || wfClients;
        const trClientStr = (s) => {
          const v = String(s || '');
          if (v === 'USB-CDC-NCM 终端' || v === 'USB-CDC-NCM Client') return t('USB-CDC-NCM 终端', 'USB-CDC-NCM Client');
          if (v === '历史连接记录' || v === 'Historical lease') return t('历史连接记录', 'Historical lease');
          if (v === '离线' || v === 'Offline') return t('离线', 'Offline');
          if (v === '未知设备' || v === '未知终端' || v === 'Unknown client') return t(v === '未知终端' ? '未知终端' : '未知设备', 'Unknown client');
          return v;
        };
        clients.splice(0, clients.length, ...baseList.map((c, idx) => {
          const mac = String(c.mac || '').toLowerCase();
          const wfc = (c.online !== false) ? (wfByMac.get(mac) || {}) : {};
          const dlKbps = Number(c.down_kbps ?? ((c.limit_dl || c.limitDl || 0) * 1000));
          const ulKbps = Number(c.up_kbps ?? ((c.limit_ul || c.limitUl || 0) * 1000));
          const iface = c.iface || wfc.iface || '';
          const isOnline = c.online !== undefined ? Boolean(c.online) : Boolean(wfc.iface);
          const bandStr = trClientStr(c.band || wfc.band || (iface.includes('usb') ? 'USB-CDC-NCM' : (iface === 'wlan2' ? '5G' : (iface === 'wlan0' ? '2.4G' : (isOnline ? 'LAN' : t('离线', 'Offline'))))));
          const mediumStr = trClientStr(c.medium || (iface.includes('usb') ? 'USB-C NCM' : ((iface === 'wlan2' || iface === 'wlan0' || wfc.band) ? ('Wi-Fi 7 · ' + bandStr) : (isOnline ? ('LAN · ' + bandStr) : t('历史连接记录', 'Historical lease')))));
          return {
            id: String(c.id || mac || ('c-' + idx)),
            name: trClientStr(c.alias || c.hostname || wfc.hostname || c.name || c.ip || 'Client'),
            hostname: trClientStr(c.hostname || wfc.hostname || ''),
            kind: iface.includes('usb') ? 'laptop' : (/iphone|phone|pixel|android/i.test(c.hostname || wfc.hostname || '') ? 'phone' : 'laptop'),
            medium: mediumStr,
            band: bandStr,
            signal: c.signal || (wfc.signal_dbm != null ? (wfc.signal_dbm + ' dBm') : (wfc.rssi ? (wfc.rssi + ' dBm') : '—')),
            ip: c.ip || wfc.ip || '—',
            ipv6: c.ipv6 || '—',
            mac: c.mac || '—',
            access: c.expires ? ('DHCP #' + c.expires) : 'ARP',
            note: trClientStr(c.alias || c.note || ''),
            paused: !!c.paused,
            reserved: !!(c.static_ip || c.reserved),
            staticIp: c.static_ip || '',
            limitDl: Math.round(dlKbps / 1000),
            limitUl: Math.round(ulKbps / 1000),
            routePolicy: (!c.route_policy || c.route_policy === 'auto') ? 'follow' : c.route_policy,
            online: isOnline,
            targetId: c.mac || String(c.id || idx)
          };
        }));
      }

      const accObj = b.access || b.access_get;
      if (accObj && typeof accObj === 'object') {
        live.accessMode = accObj.mode || 'off';
        if (accObj.mode === 'allow' || accObj.mode === 'deny') accessLists.mode = accObj.mode;
        const rows = Array.isArray(accObj.entries)
          ? accObj.entries.map((e, i) => ({ id: 'acc-' + i + '-' + (e.mac || ''), name: e.name || e.mac || '', mac: e.mac || '', note: e.note || '' }))
          : (Array.isArray(accObj.macs) ? accObj.macs.map((m, i) => ({ id: 'acc-' + i + '-' + m, name: m, mac: m })) : null);
        if (rows) accessLists.rows[accessLists.mode] = rows;
      }

      const tf = b.traffic || b.traffic_get;
      if (tf && typeof tf === 'object') {
        if (typeof tf.enabled === 'boolean') v3.usage.enabled = tf.enabled;
        if (typeof tf.auto_cut === 'boolean') v3.usage.autoCut = tf.auto_cut;
        const dayGb = Number(tf.day_gb ?? ((Number(tf.today_bytes || 0)) / 1073741824));
        const monGb = Number(tf.month_gb ?? ((Number(tf.month_bytes || 0)) / 1073741824));
        if (Number.isFinite(dayGb)) v3.usage.dayGb = Number(dayGb.toFixed(2));
        if (Number.isFinite(monGb)) v3.usage.monthGb = Number(monGb.toFixed(2));
        if (Number.isFinite(Number(tf.quota_gb ?? tf.limit_gb))) v3.usage.limitGb = Number(tf.quota_gb ?? tf.limit_gb);
        if (Number.isFinite(Number(tf.warn_pct))) v3.usage.warnPct = Number(tf.warn_pct);
        if (Number.isFinite(Number(tf.reset_day))) v3.usage.resetDay = Number(tf.reset_day);
        if (Array.isArray(tf.recent_bytes)) live.traffic.recent_bytes = tf.recent_bytes;
        if (Array.isArray(tf.recent_labels)) live.traffic.recent_labels = tf.recent_labels;
        if (Array.isArray(tf.day_bars)) live.traffic.day_bars = tf.day_bars;
        if (Array.isArray(tf.week_bars)) live.traffic.week_bars = tf.week_bars;
        if (Array.isArray(tf.month_bars)) live.traffic.month_bars = tf.month_bars;
        const cbBytes = Number(tf.cleared_backup_bytes || 0);
        live.traffic.cleared_backup_bytes = cbBytes;
        v3.usage.clearedBackup = cbBytes > 0 ? Number((cbBytes / 1073741824).toFixed(2)) : null;
      }

      const ro = b.roaming || b.roaming_get;
      if (ro && typeof ro === 'object') {
        live.roaming = { ...live.roaming, ...ro };
        v3.cellular.roaming = !!ro.data_roaming;
      }

      const ap = b.apn || b.apn_get;
      if (ap && typeof ap === 'object') {
        live.apn = { ...live.apn, ...ap };
      }

      const nb = b.neighbors;
      if (nb && typeof nb === 'object') {
        v3.neighbors.scanning = !!nb.sweeping;
        if (nb.sweep_status && typeof nb.sweep_status === 'object') live.nbrSweepStatus = nb.sweep_status;
        else if (nb.sweeping === false && live.nbrSweepStatus && !live.nbrSweepStatus.finished_at) {
          live.nbrSweepStatus = { ...live.nbrSweepStatus, phase: 'completed', finished_at: new Date().toTimeString().slice(0, 8) };
        }
        if (Array.isArray(nb.cells)) {
          v3.neighbors.cells.nr = nb.cells.filter(c => /nr/i.test(String(c.rat || ''))).map(c => ({
            pci: c.pci, arfcn: c.arfcn ?? c.earfcn, band: c.band ? ('n' + String(c.band).replace(/^n/i, '')) : '—',
            rat: c.rat || '5G NR', rsrp: c.rsrp, rsrq: c.rsrq, sinr: c.sinr, serving: !!c.serving
          }));
          v3.neighbors.cells.lte = nb.cells.filter(c => !/nr/i.test(String(c.rat || ''))).map(c => ({
            pci: c.pci, arfcn: c.arfcn ?? c.earfcn, band: c.band ? ('B' + String(c.band).replace(/^b/i, '')) : '—',
            rat: c.rat || '4G LTE', rsrp: c.rsrp, rsrq: c.rsrq, sinr: c.sinr, serving: !!c.serving
          }));
        } else {
          if (Array.isArray(nb.nr)) v3.neighbors.cells.nr = nb.nr;
          if (Array.isArray(nb.lte)) v3.neighbors.cells.lte = nb.lte;
        }
        if (nb.cell_lock && typeof nb.cell_lock === 'object') {
          v3.neighbors.locked = parseCellLock(nb.cell_lock);
        } else if (nb.locked !== undefined) {
          v3.neighbors.locked = nb.locked;
        }
        if (v3.neighbors.scanning && typeof pollNbrSweep === 'function') {
          pollNbrSweep(false);
        }
      }

      const sm = b.sms || b.sms_list;
      if (sm && typeof sm === 'object' && sm.ok !== false) {
        live.smsUnavailable = false;
        if (Array.isArray(sm.messages)) {
          v3.sms.messages = sm.messages.map((m, i) => ({
            id: String(m.id || m.key || ('sms-' + i)),
            sender: m.sender || m.number || 'SMS',
            rawPhone: m.rawPhone || m.sender || '',
            maskedPhone: m.maskedPhone || null,
            time: m.time || '',
            unread: m.read === false || m.unread === true,
            concat: m.concat || null,
            otp: m.otp || null,
            body: m.text || m.body || ''
          }));
        }
        if (typeof sm.smart_clean === 'boolean') v3.sms.smartClean = sm.smart_clean;
      }

      const vs = b.voice || b.voice_status;
      if (vs && typeof vs === 'object') {
        live.voiceStatus = vs;
        if (typeof vs.iot_data_only === 'boolean') v3.calls.iotDataOnly = vs.iot_data_only;
        if (vs.call_state) v3.calls.callState = vs.call_state;
        if (vs.peer) { v3.calls.callPeer = vs.peer; v3.calls.callPeerMasked = vs.peer_masked || vs.peer; }
        if (Number.isFinite(Number(vs.call_seconds))) v3.calls.callSeconds = Number(vs.call_seconds);
        v3.calls.logs = Array.isArray(vs.history) ? vs.history : (Array.isArray(vs.logs) ? vs.logs : []);
        if (Array.isArray(vs.contacts)) v3.calls.contacts = normalizeContactList(vs.contacts);
        v3.voicemail.items = Array.isArray(vs.voicemails) ? vs.voicemails : [];
        if (vs.vm_auto_answer !== undefined || vs.vm_enabled !== undefined) v3.voicemail.autoAnswer = !!(vs.vm_auto_answer ?? vs.vm_enabled);
        if (vs.vm_custom_greeting !== undefined) v3.voicemail.customGreeting = !!vs.vm_custom_greeting;
        if (vs.vm_ring_seconds !== undefined || vs.vm_ring_sec !== undefined) v3.voicemail.ringSeconds = String(vs.vm_ring_seconds ?? vs.vm_ring_sec ?? 25);
        if (vs.vm_greeting_text !== undefined) v3.voicemail.greetingText = String(vs.vm_greeting_text || '');
        if (vs.sip_enabled !== undefined) v3.sip.enabled = !!vs.sip_enabled;
        if (vs.sip_lan_only !== undefined) v3.sip.lanOnly = !!vs.sip_lan_only;
        if (vs.sip_lan_trust !== undefined || vs.lan_trust !== undefined) v3.sip.lanTrust = !!(vs.sip_lan_trust ?? vs.lan_trust);
        if (vs.sip_user || vs.sip_ext) v3.sip.ext = String(vs.sip_user || vs.sip_ext);
        if (vs.sip_port) v3.sip.port = Number(vs.sip_port);
        if (vs.sip_pass_masked !== undefined) v3.sip.secretMasked = String(vs.sip_pass_masked || '');
        if (vs.sip_registered !== undefined) v3.sip.registered = !!vs.sip_registered;
        if (vs.sip_peer !== undefined) v3.sip.peer = String(vs.sip_peer || '');
      }

      const ct = b.contacts || b.contacts_get || b.contacts_list;
      if (Array.isArray(ct)) v3.calls.contacts = normalizeContactList(ct);
      else if (ct && Array.isArray(ct.contacts)) v3.calls.contacts = normalizeContactList(ct.contacts);

      const bk = b.bark || b.bark_status;
      if (bk && typeof bk === 'object') {
        live.bark = bk;
        v3.forwarding.enabled = (typeof bk.enabled === 'boolean')
          ? bk.enabled
          : !!(bk.bark_enabled || bk.tg_enabled || bk.wecom_enabled || bk.webhook_enabled);
        const fwdDirty = !!document.querySelector('[data-v3-form="forwarding"][data-v3-dirty="1"]');
        if (!fwdDirty) {
          let nextCh = bk.channel ? String(bk.channel).toLowerCase() : '';
          if (nextCh === 'tg') nextCh = 'telegram';
          if (nextCh) v3.forwarding.channel = nextCh;
          else if (bk.bark_enabled) v3.forwarding.channel = 'bark';
          else if (bk.tg_enabled) v3.forwarding.channel = 'telegram';
          else if (bk.wecom_enabled) v3.forwarding.channel = 'wecom';
          else if (bk.webhook_enabled) v3.forwarding.channel = 'webhook';
        }
        const ch = v3.forwarding.channel === 'tg' ? 'telegram' : v3.forwarding.channel;
        v3.forwarding.endpointMasked = (ch === 'telegram' ? bk.tg_bot_token_masked : ch === 'wecom' ? bk.wecom_webhook_masked : ch === 'webhook' ? bk.webhook_url_masked : bk.device_key_masked)
          || bk.device_key_masked || bk.tg_bot_token_masked || bk.wecom_webhook_masked || bk.webhook_url_masked || bk.endpoint_masked || '';
        if (bk.events && typeof bk.events === 'object' && !fwdDirty) {
          v3.forwarding.events = { ...v3.forwarding.events, ...bk.events };
        }
      }

      const iv6 = b.ipv6 || b.ipv6_get;
      if (iv6 && typeof iv6 === 'object') {
        live.ipv6 = { ...live.ipv6, ...withSnapRev(iv6) };
        if (iv6.enabled !== undefined) v3.ipv6.enabled = !!iv6.enabled;
        if (iv6.mode) v3.ipv6.mode = String(iv6.mode);
        if (iv6.ra_mode) v3.ipv6.raMode = String(iv6.ra_mode);
        if (iv6.mtu) v3.ipv6.mtu = Number(iv6.mtu);
        if (iv6.mss_clamp !== undefined) v3.ipv6.mssClamping = !!iv6.mss_clamp;
      }

      const fw = b.firewall || b.firewall_get;
      if (fw && typeof fw === 'object') {
        live.firewall = { ...live.firewall, ...withSnapRev(fw) };
        if (fw.syn_flood !== undefined) v3.firewall.synFlood = !!fw.syn_flood;
        if (fw.dmz_enabled !== undefined) v3.forward.dmzEnabled = !!fw.dmz_enabled;
        if (fw.dmz_ip !== undefined) v3.forward.dmzHost = String(fw.dmz_ip || '');
        if (fw.upnp_enabled !== undefined) v3.forward.upnpEnabled = !!fw.upnp_enabled;
        if (Array.isArray(fw.custom_rules)) v3.firewall.rules = fw.custom_rules;
        if (Array.isArray(fw.upnp_leases)) v3.forward.upnp = fw.upnp_leases;
      }

      const fwd = b.forward || b.forward_get;
      if (fwd && typeof fwd === 'object') {
        live.forward = { ...(live.forward || {}), ...withSnapRev(fwd) };
        if (Array.isArray(fwd.rules)) v3.forward.rules = fwd.rules;
      }

      const qos = b.qos || b.qos_get;
      if (qos && typeof qos === 'object') {
        live.qos = { ...live.qos, ...withSnapRev(qos) };
        if (qos.enabled !== undefined) v3.qos.enabled = !!qos.enabled;
        if (qos.ecn !== undefined) v3.qos.ecn = !!qos.ecn;
        if (qos.dl_mbps !== undefined) v3.qos.dlMbps = Number(qos.dl_mbps);
        else if (qos.dl_kbps !== undefined) v3.qos.dlMbps = Math.round(Number(qos.dl_kbps) / 1000);
        if (qos.up_mbps !== undefined) v3.qos.ulMbps = Number(qos.up_mbps);
        else if (qos.up_kbps !== undefined) v3.qos.ulMbps = Math.round(Number(qos.up_kbps) / 1000);
      }

      const tsk = b.tasks || b.tasks_get;
      if (tsk && typeof tsk === 'object') {
        live.tasks = { ...(Array.isArray(live.tasks) ? { tasks: live.tasks } : (live.tasks || {})), ...withSnapRev(tsk) };
      }

      const rec = b.recovery || b.recovery_get;
      if (rec && typeof rec === 'object') {
        live.recovery = { ...live.recovery, ...withSnapRev(rec) };
        if (rec.enabled !== undefined) v3.recovery.watchdogEnabled = !!rec.enabled;
        if (rec.interval_sec !== undefined) v3.recovery.probeInterval = Number(rec.interval_sec);
        if (Array.isArray(rec.ping_targets)) v3.recovery.probeTargets = rec.ping_targets.join(', ');
        v3.recovery.stage3RebootAllowed = (rec.action === 'reboot');
        if (rec.last_drill) v3.recovery.lastDrill = typeof rec.last_drill === 'string' ? rec.last_drill : JSON.stringify(rec.last_drill);
      }

      const usb = b.usb || b.usb_get;
      if (usb && typeof usb === 'object') {
        const usbSnap = withSnapRev(usb);
        v3.usb.proto = usbSnap.mode || v3.usb.proto;
        if (usbSnap.plug_drawer !== undefined || usbSnap.tether_auto !== undefined) {
          v3.usb.plugDrawer = !!(usbSnap.plug_drawer ?? usbSnap.tether_auto);
        }
        if (usbSnap.mac_clone !== undefined) {
          v3.usb.macClone = String(usbSnap.mac_clone || '');
        }
        live.usb = {
          ...live.usb,
          ...usbSnap,
          macClone: String(usbSnap.mac_clone !== undefined ? (usbSnap.mac_clone || '') : (v3.usb.macClone || '')),
          protocol: usbSnap.live_function || usbSnap.mode || live.usb.protocol,
          hostIp: usbSnap.host_ip || live.usb.hostIp,
          hostOs: usbSnap.host_name || (usbSnap.udc_state === 'configured' ? 'Host connected (' + usbSnap.udc_state + ')' : (usbSnap.udc_state || live.usb.hostOs))
        };
        v3.switches['v3:usb_drawer'] = !!(usbSnap.plug_drawer ?? usbSnap.tether_auto ?? v3.usb.plugDrawer);
        v3.switches['v3:usb_adb'] = !!usbSnap.adb_enabled;
      }

      const scrRaw = b.screen || b.screen_get;
      const scr = (scrRaw && typeof scrRaw === 'object' && scrRaw.screen && typeof scrRaw.screen === 'object' && scrRaw.rings === undefined)
        ? { ...scrRaw.screen, ...(scrRaw.config_rev != null ? { config_rev: scrRaw.config_rev } : {}) }
        : scrRaw;
      if (scr && typeof scr === 'object') {
        const scrSnap = withSnapRev(scr);
        const normRings = Array.isArray(scrSnap.rings)
          ? scrSnap.rings.map(r => (r === 'traffic' ? 'speed' : r))
          : live.screen.rings;
        const normPinAuto = scrSnap.pin_auto_lock === 'sleep' ? 0 : scrSnap.pin_auto_lock;
        const baseDomains = Array.isArray(v3.screen?.domains) ? v3.screen.domains : [];
        let normDomains = live.screen.domains;
        if (Array.isArray(scrSnap.domains) && scrSnap.domains.length) {
          normDomains = scrSnap.domains.map((d, idx) => {
            const baseDom = baseDomains.find(x => x.id === d.id) || baseDomains[idx] || {};
            const hasObjTiles = Array.isArray(d.tiles) && d.tiles.some(x => x && typeof x === 'object');
            const enabledSet = (!hasObjTiles && Array.isArray(d.tiles)) ? new Set(d.tiles) : null;
            const mergedTiles = hasObjTiles
              ? d.tiles
              : (Array.isArray(baseDom.tiles)
                ? baseDom.tiles.map(tItem => (tItem && typeof tItem === 'object')
                  ? { ...tItem, on: enabledSet ? enabledSet.has(tItem.id) : tItem.on !== false }
                  : tItem)
                : d.tiles);
            return {
              ...baseDom,
              ...d,
              id: String(d.id || baseDom.id || ('dom-' + idx)),
              labelZh: d.labelZh || d.titleZh || d.label || baseDom.titleZh || baseDom.labelZh || String(d.id || ''),
              labelEn: d.labelEn || d.titleEn || d.en || baseDom.titleEn || baseDom.labelEn || String(d.id || ''),
              titleZh: d.titleZh || d.labelZh || d.label || baseDom.titleZh || '',
              titleEn: d.titleEn || d.labelEn || d.en || baseDom.titleEn || '',
              enabled: d.enabled !== undefined ? !!d.enabled : baseDom.enabled !== false,
              ...(mergedTiles ? { tiles: mergedTiles } : {})
            };
          });
          if (baseDomains.length) {
            const byId = new Set(normDomains.map(d => d.id));
            v3.screen.domains = normDomains.concat(baseDomains.filter(bd => !byId.has(bd.id)));
          }
        }
        live.screen = {
          ...live.screen,
          ...scrSnap,
          rings: normRings,
          ...(normDomains ? { domains: normDomains } : {}),
          ...(normPinAuto !== undefined ? { pin_auto_lock: normPinAuto } : {})
        };
        const plugHubVal = (scrSnap.pluginHubEnabled ?? scrSnap.plugin_hub_enabled) !== false;
        v3.screen.pinEnabled = !!scrSnap.lock_enabled;
        v3.screen.pinConfigured = !!scrSnap.pin_configured;
        v3.screen.doubleTapWake = scrSnap.dt2w !== false;
        v3.screen.pluginPage = plugHubVal;
        v3.screen.pluginHubEnabled = plugHubVal;
        v3.screen.coverEnabled = scrSnap.cover_enabled !== false;
        if (scrSnap.lost_note !== undefined) {
          v3.screen.lost_note = String(scrSnap.lost_note || '');
          v3.screen.lostNote = v3.screen.lost_note;
        }
        v3.switches['v3:scr_pin'] = !!scrSnap.lock_enabled;
        v3.switches['v3:scr_p'] = plugHubVal;
        v3.switches['v3:scr_dt2w'] = scrSnap.dt2w !== false;
      }

      const perf = b.perf || b.perf_get;
      if (perf && typeof perf === 'object') {
        const perfSnap = withSnapRev(perf);
        live.perf = { ...live.perf, ...perfSnap };
        live.performance = { ...(live.performance || {}), ...perfSnap };
        if (perfSnap.profile) {
          const rp = String(perfSnap.profile).toLowerCase();
          v3.performance.thermalProfile = (rp === 'powersave' || rp === 'cool' || rp === 'quiet')
            ? 'cool'
            : ((rp === 'turbo' || rp === 'performance' || rp === 'throughput') ? 'throughput' : 'balanced');
        }
        if (perfSnap.s2idle_enabled !== undefined || perfSnap.s2idle !== undefined) {
          const s2En = Boolean(perfSnap.s2idle_enabled ?? perfSnap.s2idle);
          v3.performance.s2idleEnabled = s2En;
          v3.performance.s2idle_enabled = s2En;
          live.perf.s2idle_enabled = s2En;
          live.performance.s2idle_enabled = s2En;
          v3.switches['v3:perf_s2idle'] = s2En;
        }
        if (perfSnap.temps_c) {
          const tc = perfSnap.temps_c;
          const cpuT = tc.cpu ?? tc['cpuss-0'] ?? tc['cpuss-1'] ?? tc['nspss-0'];
          const skinT = tc.pmic ?? tc['sys-therm-1'] ?? tc['pm7550ba_tz'];
          const wifiT = tc.wifi ?? tc['sys-therm-3'] ?? tc['pa-therm-1'];
          if (cpuT !== undefined && Number.isFinite(Number(cpuT))) live.cpuTempC = Number(cpuT);
          if (skinT !== undefined && Number.isFinite(Number(skinT))) live.skinTempC = Number(skinT);
          if (wifiT !== undefined && Number.isFinite(Number(wifiT))) live.wifiTempC = Number(wifiT);
          if (live.battTempC === null && tc.battery !== undefined && Number.isFinite(Number(tc.battery))) live.battTempC = Number(tc.battery);
        }
        if (Number.isFinite(Number(perfSnap.s2idle_count))) {
          live.s2idleCount = Number(perfSnap.s2idle_count);
          live.s2idleText = String(perfSnap.s2idle_count) + t(' 次深睡进入', ' s2idle cycles');
        }
        const sfeEn = perfSnap.sfe_enabled !== undefined ? !!perfSnap.sfe_enabled : (perfSnap.sfe !== undefined ? !!perfSnap.sfe : true);
        const zramEn = perfSnap.zram_enabled !== undefined ? !!perfSnap.zram_enabled : (perfSnap.zram !== undefined ? !!perfSnap.zram : true);
        const irqEn = perfSnap.irq_affinity !== undefined ? !!perfSnap.irq_affinity : true;
        v3.performance.sfeEnabled = sfeEn;
        v3.performance.zramEnabled = zramEn;
        v3.performance.irqAffinity = irqEn;
        v3.switches['v3:perf_sfe'] = sfeEn;
        v3.switches['v3:perf_bbr'] = !!(perfSnap.bbr_enabled ?? perfSnap.bbr ?? (perfSnap.tcp_congestion === 'bbr'));
        v3.switches['v3:perf_zram'] = zramEn;
        v3.switches['v3:perf_irq'] = irqEn;
      }

      if (b.ca || b.ca_status) live.caStatus = b.ca || b.ca_status;
      if (b.time || b.time_status) {
        live.timeStatus = b.time || b.time_status;
        live.diag.time = { ...(live.diag.time || {}), ...live.timeStatus };
      }
      if (b.boot || b.boot_status) applyBootPayload(b.boot || b.boot_status);

      const spRaw = b.speedtest || b.speedtest_status;
      if (spRaw && typeof spRaw === 'object') {
        const spNorm = normalizeSpeedtestPayload(spRaw);
        live.speedtest = spNorm;
        live.diag.speedtest = spNorm;
        const spObj = spNorm.last || spNorm;
        if (spObj && (spObj.dl_mbps !== undefined || spObj.dl !== undefined)) {
          const rfRaw = spObj.rf_snapshot || spObj.rf;
          const fmtRfBand = (bStr, ratStr) => {
            const s = String(bStr || '').trim();
            if (!s) return '—';
            if (/^[nNbB]\d/.test(s) || s.includes('B') || s.includes('n')) return s;
            return (/5g|nr/i.test(String(ratStr || '')) ? 'n' : 'B') + s;
          };
          const rfFmt = (rfRaw && typeof rfRaw === 'object')
            ? [rfRaw.rat || '5G', fmtRfBand(rfRaw.band, rfRaw.rat), rfRaw.bw_mhz ? (rfRaw.bw_mhz + 'MHz') : null, rfRaw.pci != null ? ('PCI ' + rfRaw.pci) : null, rfRaw.rsrp != null ? ('RSRP ' + rfRaw.rsrp + 'dBm') : null, rfRaw.sinr != null ? ('SINR ' + rfRaw.sinr + 'dB') : null].filter(Boolean).join(' · ')
            : (rfRaw || '—');
          v3.diagnostics.speedResult = {
            dl: String(spObj.dl_mbps ?? spObj.dl ?? '—'),
            ul: String(spObj.ul_mbps ?? spObj.ul ?? '—'),
            tcpMs: String(spObj.tcp_ms ?? spObj.ping_ms ?? '—'),
            jitterMs: String(spObj.jitter_ms ?? '—'),
            mode: spObj.mode || v3.diagnostics.speedMode,
            rfSnapshot: rfFmt
          };
        }
      }
      const dLogs = b.diag_logs?.logs;
      if (Array.isArray(dLogs)) {
        live.diag.logs = dLogs;
        v3.diagnostics.logs = dLogs.map(x => typeof x === 'string' ? { tag: 'sys', line: x } : { tag: x.tag || 'sys', line: x.line || ((x.time ? x.time + ' ' : '') + (x.msg || '')) });
      }

      const ntf = b.notifs || b.notifs_get;
      if (ntf && ntf.lock_privacy) {
        v3.screen.notifPrivacy = ntf.lock_privacy === 'show_all' ? 'always' : (ntf.lock_privacy === 'shade_only' ? 'shade_only' : 'when_unlocked');
      }
      if ((b.prefs || b.prefs_get) && (!state.prefEpoch || b.forcePrefs === true)) {
        applyPreferences?.(b.prefs || b.prefs_get, { fromBackend: true });
      }
      const ota = b.ota || b.ota_status;
      if (ota && typeof ota === 'object') {
        const otaSnap = withSnapRev(ota);
        const fpRaw = String(otaSnap.device_fp_short || '').trim().replace(/\.\.\.$/, '');
        const fpNormalized = /^[0-9a-f]{12,64}$/i.test(fpRaw) ? (fpRaw.slice(0, 12).toLowerCase() + '...') : '';
        live.ota = {
          ...live.ota,
          ...otaSnap,
          channel: String(otaSnap.channel || live.ota?.channel || 'gateway'),
          gateway_url: otaSnap.gateway_url != null ? String(otaSnap.gateway_url) : String(live.ota?.gateway_url || ''),
          device_bound: otaSnap.device_bound != null ? Boolean(otaSnap.device_bound) : Boolean(live.ota?.device_bound),
          device_fp_short: otaSnap.device_fp_short != null ? fpNormalized : String(live.ota?.device_fp_short || '')
        };
        const canRb = otaSnap.rollback_available !== false && (otaSnap.rollback_available === true || otaSnap.can_rollback === true);
        Object.assign(v3.ota, {
          activeDir: otaSnap.current_dir || otaSnap.active_dir || v3.ota.activeDir,
          activeVer: otaSnap.active_version || otaSnap.current_version || otaSnap.active_ver || v3.ota.activeVer,
          standbyVer: canRb ? (otaSnap.prev_version || otaSnap.standby_ver || t('已就绪（只读保护）', 'Standby Ready')) : t('未检测到', 'Absent'),
          channel: live.ota.channel,
          gatewayUrl: live.ota.gateway_url,
          deviceBound: live.ota.device_bound,
          deviceFpShort: live.ota.device_fp_short
        });
        v3.switches['v3:ota_auto'] = !!(otaSnap.auto_check ?? otaSnap.autoCheck);
      }
      const plg = b.plugins || b.plugins_status;
      if (plg && typeof plg === 'object') {
        const list = Array.isArray(plg.plugins) ? plg.plugins : (Array.isArray(plg.catalog) ? plg.catalog : []);
        if (list.length) v3.plugins.catalog = list;
        const instList = Array.isArray(plg.installed) ? plg.installed : (Array.isArray(plg.installed_packages) ? plg.installed_packages : null);
        if (instList) {
          live.installedPackages = instList;
          live.apk.installed = instList;
          live.plugins.installed = instList;
        }
        if (Array.isArray(plg.daemons)) live.plugins.daemons = plg.daemons;
        if (Array.isArray(plg.luci_apps)) live.plugins.luci_apps = plg.luci_apps;
        if (plg.installed_packages_count !== undefined) live.apk.installed_count = Number(plg.installed_packages_count);
      }
      const lm = b.luci_menus;
      if (lm && Array.isArray(lm.items)) {
        const filteredMenus = luciSandbox?.filterMenus ? luciSandbox.filterMenus(lm.items) : lm.items;
        live.luciMenus = filteredMenus;
        live.plugins.luci_apps = filteredMenus;
        v3.plugins.openwrtPackages = filteredMenus.map(it => ({
          name: t(it.titleZh, it.titleEn) || it.name || it.route,
          titleZh: it.titleZh,
          titleEn: it.titleEn,
          luciRoute: it.path || it.url,
          installed: true
        }));
      }
      const apks = b.apk_sources || b.apk_sources_get;
      if (apks && typeof apks === 'object') {
        const apksSnap = withSnapRev(apks);
        live.apkSources = { ...live.apkSources, ...apksSnap };
        live.sources = { ...(live.sources || {}), ...apksSnap };
        if (apksSnap.mirror) v3.plugins.apkMirror = apksSnap.mirror;
        if (Array.isArray(apksSnap.custom_feeds)) v3.plugins.customFeeds = apksSnap.custom_feeds;
      }
      const acc = b.account || b.account_get;
      if (acc && typeof acc === 'object') {
        const accSnap = withSnapRev(acc);
        live.account = { ...live.account, ...accSnap };
        if (acc.host_keys || acc.host_keys_masked) {
          const hk = acc.host_keys_masked || acc.host_keys || {};
          live.account.hostKeys = {
            ssh22: hk.primary_22 || acc.fp_22_masked || acc.fp_22 || '—',
            rescue2222: hk.rescue_2222 || acc.fp_2222_masked || acc.fp_2222 || '—'
          };
          live.account.host_keys_masked = {
            primary_22: live.account.hostKeys.ssh22,
            rescue_2222: live.account.hostKeys.rescue2222
          };
        }
        if (Array.isArray(acc.ssh_keys)) {
          v3.account.sshKeys = acc.ssh_keys;
          live.account.ssh_keys = acc.ssh_keys;
        }
        if (acc.ssh_port) v3.account.sshPort = Number(acc.ssh_port);
        if (acc.session_ttl_sec !== undefined || acc.session_ttl !== undefined) {
          const ttlVal = Number(acc.session_ttl_sec ?? acc.session_ttl);
          if (Number.isFinite(ttlVal) && ttlVal > 0) {
            live.account.session_ttl_sec = ttlVal;
            v3.account.sessionTtlSec = ttlVal;
            v3.prefs.sessionTtl = String(ttlVal);
          }
        }
        if (typeof acc.ssh_password_auth === 'boolean') {
          v3.account.sshPasswordAuth = acc.ssh_password_auth;
          v3.prefs.sshPasswordAuth = acc.ssh_password_auth;
          v3.switches['v3:ssh_pw'] = acc.ssh_password_auth;
        } else if (typeof acc.password_auth === 'boolean') {
          v3.account.sshPasswordAuth = acc.password_auth;
          v3.prefs.sshPasswordAuth = acc.password_auth;
          v3.switches['v3:ssh_pw'] = acc.password_auth;
        }
      }
      if (b.ssh_keys?.keys && Array.isArray(b.ssh_keys.keys)) {
        v3.account.sshKeys = b.ssh_keys.keys;
        live.account.ssh_keys = b.ssh_keys.keys;
      }
      if (b.data_status && typeof b.data_status === 'object' && typeof b.data_status.enabled === 'boolean') {
        v3.cellular.dataEnabled = b.data_status.enabled;
      }
      if (b.nfc_status && typeof b.nfc_status === 'object' && typeof b.nfc_status.enabled === 'boolean') {
        state.wifi.nfc = b.nfc_status.enabled;
      }
      pagesAdv?.applyState?.(b);
      pagesSys?.applyState?.(b);
      syncScreenFrameTelemetry();
      pagesSys?.syncScreenFrame?.();
    }

    const RECONCILE_SLICE_KEYS = {
      lan: ['lan_get', 'lan'],
      ipv6: ['ipv6_get', 'ipv6'],
      multiwan: ['multiwan_get', 'multiwan'],
      ttl: ['ttl_get', 'ttl', 'multiwan_get', 'multiwan'],
      firewall: ['firewall_get', 'firewall'],
      forward: ['forward_get', 'forward'],
      qos: ['qos_get', 'qos'],
      tasks: ['tasks_get', 'tasks'],
      recovery: ['recovery_get', 'recovery'],
      wifi: ['wifi_status', 'wifi'],
      wisp: ['wisp_status', 'wisp'],
      access: ['access_get', 'access'],
      clients: ['clients_get', 'clients'],
      power: ['power_status', 'power'],
      sim: ['sim_status', 'sim'],
      apn: ['apn_get', 'apn'],
      roaming: ['roaming_get', 'roaming'],
      hst: ['hst_status', 'hst'],
      traffic: ['traffic_get', 'traffic'],
      notifs: ['notifs_get', 'notifs'],
      bark: ['bark_status', 'bark'],
      voice: ['voice_status', 'voice'],
      contacts: ['contacts_get', 'contacts'],
      sms: ['sms_list', 'sms'],
      usb: ['usb_get', 'usb'],
      screen: ['screen_get', 'screen'],
      perf: ['perf_get', 'perf'],
      ota: ['ota_status', 'ota'],
      boot: ['boot_status', 'boot'],
      apk_sources: ['apk_sources_get', 'apk_sources'],
      prefs: ['prefs_get', 'prefs'],
      account: ['account_get', 'account'],
      ssh_keys: ['ssh_keys_get', 'ssh_keys'],
      ca: ['ca_status', 'ca'],
      time: ['time_status', 'time'],
      neighbors: ['neighbors']
    };
    const ACTION_TO_SLICE = {
      lan_set: 'lan', ipv6_set: 'ipv6', multiwan_set: 'multiwan', ttl_set: 'ttl',
      firewall_set: 'firewall', upnp_lease_del: 'firewall', forward_set: 'forward',
      qos_set: 'qos', tasks_set: 'tasks', recovery_set: 'recovery',
      wifi_set: 'wifi', wifi_toggle: 'wifi', wifi_set_idle: 'wifi', wifi_idle_wake: 'wifi',
      repeater_toggle: 'wifi', repeater_set: 'wifi', repeater_forget: 'wifi', repeater_priority: 'wifi', nfc_set: 'wifi',
      wisp_set: 'wisp', wisp_probe: 'wisp', access_set: 'access', client_set: 'clients',
      power_set: 'power', sim_set: 'sim', set_sim: 'sim', apn_set: 'apn', roaming_set: 'roaming',
      hst_set: 'hst', hst_preset: 'hst', band_set: 'hst', band_preset: 'hst', band_undo: 'hst', band_lock: 'hst',
      traffic_set: 'traffic', notifs_sync: 'notifs', notifs_set: 'notifs', bark_set: 'bark',
      voice_set: 'voice', sip_set: 'voice', voice_dial: 'voice', voice_answer: 'voice',
      voice_hangup: 'voice', voice_mute: 'voice', vm_greeting: 'voice', vm_delete: 'voice',
      contacts_add: 'contacts', contacts_delete: 'contacts', sms_send: 'sms', sms_read: 'sms', sms_delete: 'sms',
      usb_set: 'usb', screen_set: 'screen', perf_set: 'perf', ota_set: 'ota',
      ota_apply: 'ota', ota_rollback: 'ota', return_stock: 'boot',
      apk_sources_set: 'apk_sources', prefs_set: 'prefs',
      account_set: 'account', account_passwd: 'account', account_ssh_set: 'account',
      ssh_keys_add: 'ssh_keys', ssh_keys_del: 'ssh_keys', ca_ensure: 'ca', time_sync: 'time',
      cell_lock: 'neighbors', band_scan: 'neighbors', neighbors_sweep: 'neighbors'
    };

    function isSliceReadbackOk(bundle, sliceName) {
      const keys = RECONCILE_SLICE_KEYS[sliceName];
      if (!keys) return true;
      let sawOk = false;
      for (const k of keys) {
        const v = bundle[k];
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          if (v.ok === false) return false;
          if (v.ok === true) sawOk = true;
        }
      }
      return sawOk;
    }

    function onBootstrap(bundle, meta = {}) {
      if (!bundle || typeof bundle !== 'object' || bundle.ok === false) {
        return { ok: false, error: 'invalid_bootstrap_bundle' };
      }
      const targetSlice = String(meta.reconcileSlice || ACTION_TO_SLICE[meta.reconcileAction] || '');
      if (targetSlice && !isSliceReadbackOk(bundle, targetSlice)) {
        return { ok: false, error: 'slice_readback_failed', slice: targetSlice };
      }
      if (meta.fromReconcile && state.scene && RECONCILE_SLICE_KEYS[state.scene]) {
        const sceneKeys = RECONCILE_SLICE_KEYS[state.scene];
        for (const k of sceneKeys) {
          const v = bundle[k];
          if (v && typeof v === 'object' && !Array.isArray(v) && v.ok === false) {
            return { ok: false, error: 'active_scene_readback_failed', slice: state.scene };
          }
        }
      }
      applyBootstrapBundle(bundle);
      if (targetSlice && state.scene === targetSlice) {
        sectionCacheLoaded.add(state.scene);
        const curRev = Number(bundle.config_rev || api?.getRev?.() || 0);
        if (curRev >= 1) sectionCacheRev.set(state.scene, curRev);
      }
      return { ok: true };
    }

    function isTuningDirty() {
      return Boolean(
        v3.tuning?.dirty ||
        document.querySelector('.band-lock-card[data-v3-dirty="1"], [data-page="tuning"] [data-v3-dirty="1"]')
      );
    }

    function clearTuningDirty() {
      if (v3.tuning) v3.tuning.dirty = false;
      document.querySelectorAll('.band-lock-card[data-v3-dirty="1"], [data-page="tuning"] [data-v3-dirty="1"]').forEach(el => {
        delete el.dataset.v3Dirty;
      });
    }

    function isSceneDirty(scene) {
      if (scene === 'wifi' && typeof deps.isWifiDirty === 'function' && deps.isWifiDirty()) return true;
      if (scene === 'tuning' && isTuningDirty()) return true;
      if (pagesAdv?.hasScene?.(scene) && pagesAdv.dirty?.(scene)) return true;
      if (document.querySelector('main form[data-v3-dirty="1"]')) return true;
      return false;
    }

    // Fetch live section-specific details on route navigation
    async function hydrateSection(scene, force = false) {
      if (activeHydrateAbort && (activeHydrateScene !== scene || force)) {
        activeHydrateAbort.abort();
        activeHydrateAbort = null;
        activeHydrateScene = '';
      }
      if (!force && activeHydrateAbort && activeHydrateScene === scene) {
        return;
      }

      const buildFetchMap = (hGet, signal) => ({
        cellular: async () => {
          const [st, ro] = await Promise.all([hGet('status'), hGet('roaming_get')]);
          if (st.ok) applyStatusPayload(st.data);
          if (ro.ok) applyBootstrapBundle({ roaming: ro.data });
        },
        usage: async () => {
          const tr = await hGet('traffic_get');
          if (tr.ok) applyBootstrapBundle({ traffic: tr.data });
        },
        power: async () => {
          const rng = ['1h', '6h', '24h', '7d'].includes(v3.power.chartRange) ? v3.power.chartRange : '24h';
          v3.power.chartRange = rng;
          const [ps, ph] = await Promise.all([
            hGet('power_status'),
            hGet('power_history', { window: rng })
          ]);
          if (ps.ok) applyPowerPayload(ps.data);
          if (ph.ok && ph.data) {
            const pts = ph.data.samples || ph.data.points || [];
            live.powerHistory[rng] = pts;
            if (!live.power) live.power = {};
            live.power.history = pts;
          }
        },
        sim: async () => {
          const [ss, ap] = await Promise.all([hGet('sim_status'), hGet('apn_get')]);
          if (ss.ok) applyBootstrapBundle({ sim: ss.data });
          if (ap.ok) applyBootstrapBundle({ apn: ap.data });
        },
        tuning: async () => {
          const hr = await hGet('hst_status');
          if (hr.ok) applyBootstrapBundle({ hst: hr.data });
        },
        neighbors: async () => {
          const nr = await hGet('neighbors');
          if (nr.ok && nr.data) applyBootstrapBundle({ neighbors: nr.data });
        },
        wifi: async () => {
          const wr = await hGet('wifi_status');
          if (wr.ok) applyBootstrapBundle({ wifi: wr.data });
        },
        relay: async () => {
          const [wr, wf] = await Promise.all([hGet('wisp_status'), hGet('wifi_status')]);
          if (wf.ok) applyBootstrapBundle({ wifi: wf.data });
          if (wr.ok) applyBootstrapBundle({ wisp: wr.data });
        },
        clients: async () => {
          const [cr, wf] = await Promise.all([hGet('clients_get'), hGet('wifi_status')]);
          applyBootstrapBundle({ clients: cr.ok ? cr.data?.clients : null, wifi: wf.ok ? wf.data : null });
        },
        access: async () => {
          const ar = await hGet('access_get');
          if (ar.ok && ar.data) applyBootstrapBundle({ access: ar.data });
        },
        sms: async () => {
          const sr = await hGet('sms_list');
          if (sr.ok && sr.data) applyBootstrapBundle({ sms: sr.data });
          else if (!signal.aborted) live.smsUnavailable = true;
        },
        calls: async () => {
          const [vr, cr, ca] = await Promise.all([
            hGet('voice_status'),
            hGet('contacts_list'),
            hGet('ca_status')
          ]);
          if (signal.aborted) return;
          if (vr.ok) applyBootstrapBundle({ voice: vr.data });
          if (cr.ok && Array.isArray(cr.data?.contacts)) v3.calls.contacts = normalizeContactList(cr.data.contacts);
          if (ca.ok) live.caStatus = ca.data;
          await audioVonr.refreshMicPermission();
          if (signal.aborted) return;
          if (window.isSecureContext && location.protocol === 'https:') {
            audioVonr.connectWebSocket(live.voiceStatus || {});
          }
        },
        voicemail: async () => {
          const vr = await hGet('voice_status');
          if (vr.ok) applyBootstrapBundle({ voice: vr.data });
        },
        forwarding: async () => {
          const br = await hGet('bark_status');
          if (br.ok) applyBootstrapBundle({ bark: br.data });
        },
        sip: async () => {
          const sr = await hGet('sip_status');
          if (sr.ok && sr.data) {
            Object.assign(v3.sip, sr.data);
            if (sr.data.sip_lan_trust !== undefined || sr.data.lan_trust !== undefined || sr.data.lanTrust !== undefined) {
              v3.sip.lanTrust = !!(sr.data.sip_lan_trust ?? sr.data.lan_trust ?? sr.data.lanTrust);
            }
          }
        },
        lan: async () => {
          const [lr, cr] = await Promise.all([hGet('lan_get'), hGet('clients_get')]);
          if (lr.ok) applyBootstrapBundle({ lan: lr.data });
          if (cr.ok && Array.isArray(cr.data?.clients)) applyBootstrapBundle({ clients: cr.data.clients });
        },
        ipv6: async () => {
          const ir = await hGet('ipv6_get');
          if (ir.ok) applyBootstrapBundle({ ipv6: ir.data });
        },
        multiwan: async () => {
          const [mw, tr] = await Promise.all([hGet('multiwan_get'), hGet('ttl_get')]);
          if (mw.ok && mw.data) applyBootstrapBundle({ multiwan: mw.data });
          if (tr.ok && tr.data) applyBootstrapBundle({ ttl: tr.data });
        },
        firewall: async () => {
          const fr = await hGet('firewall_get');
          if (fr.ok) applyBootstrapBundle({ firewall: fr.data });
        },
        forward: async () => {
          const [fw, pf] = await Promise.all([hGet('firewall_get'), hGet('forward_get')]);
          if (fw.ok) applyBootstrapBundle({ firewall: fw.data });
          if (pf.ok) applyBootstrapBundle({ forward: pf.data });
        },
        qos: async () => {
          const qr = await hGet('qos_get');
          if (qr.ok) applyBootstrapBundle({ qos: qr.data });
        },
        tasks: async () => {
          const tr = await hGet('tasks_get');
          if (tr.ok) applyBootstrapBundle({ tasks: tr.data });
        },
        recovery: async () => {
          const rr = await hGet('recovery_get');
          if (rr.ok) applyBootstrapBundle({ recovery: rr.data });
        },
        usb: async () => {
          const ur = await hGet('usb_get');
          if (ur.ok) applyBootstrapBundle({ usb: ur.data });
        },
        screen: async () => {
          const stripRev = obj => {
            const copy = { ...(obj || {}) };
            delete copy.config_rev;
            delete copy.snap_rev;
            delete copy._snapRev;
            return JSON.stringify(copy);
          };
          const prevScreenJson = !force ? stripRev(live.screen) : '';
          const sr = await hGet('screen_get');
          if (sr.ok) {
            applyBootstrapBundle({ screen: sr.data });
            if (
              !force &&
              prevScreenJson &&
              stripRev(live.screen) === prevScreenJson &&
              typeof document !== 'undefined' &&
              document.getElementById('screen-studio-frame')
            ) {
              afterRender(document.getElementById('main'));
              pagesSys?.syncScreenFrame?.();
              skipHydrateRefresh = true;
            }
          }
        },
        performance: async () => {
          const pr = await hGet('perf_get');
          if (pr.ok) applyBootstrapBundle({ perf: pr.data });
        },
        boot: async () => {
          const br = await hGet('boot_status');
          if (br.ok) applyBootPayload(br.data);
        },
        update: async () => {
          const or = await hGet('ota_status');
          if (or.ok) applyBootstrapBundle({ ota: or.data });
        },
        diagnostics: async () => {
          const [sp, ts, dl] = await Promise.all([
            hGet('speedtest_status'),
            hGet('time_status'),
            hGet('diag_logs', { tag: v3.diagnostics.logFilter })
          ]);
          if (sp.ok) applyBootstrapBundle({ speedtest: sp.data });
          if (ts.ok) applyBootstrapBundle({ time: ts.data });
          if (dl.ok && Array.isArray(dl.data?.logs)) {
            applyBootstrapBundle({ diag_logs: dl.data });
          }
        },
        backup: async () => {
          const br = await hGet('boot_status');
          if (br.ok) applyBootPayload(br.data);
        },
        installed: async () => {
          const [lm, ps] = await Promise.all([hGet('luci_menus'), hGet('plugins_status')]);
          if (signal.aborted) return;
          if (lm.ok) applyBootstrapBundle({ luci_menus: lm.data });
          if (ps.ok) applyBootstrapBundle({ plugins: ps.data });
          if (v3.plugins.luciSandboxOpen) {
            const installedLuciApps = v3.plugins.openwrtPackages.filter(p => p.installed && p.luciRoute);
            await luciSandbox.ensureSession(installedLuciApps);
          }
        },
        store: async () => {
          const [ps, sr] = await Promise.all([
            hGet('plugins_status'),
            hGet('apk_search', { q: live.apk.query, category: live.apk.category })
          ]);
          if (ps.ok) applyBootstrapBundle({ plugins: ps.data });
          if (sr.ok && sr.data) {
            live.apk.packages = Array.isArray(sr.data.packages) ? sr.data.packages : [];
            live.apk.installed_count = Number(sr.data.installed_count ?? live.apk.installed_count);
            live.apk.synced_at = sr.data.synced_at || live.apk.synced_at;
          }
        },
        sources: async () => {
          const ar = await hGet('apk_sources_get');
          if (ar.ok && ar.data) applyBootstrapBundle({ apk_sources: ar.data });
        },
        appearance: async () => {
          const ep = state.prefEpoch || 0;
          const pr = await hGet('prefs_get');
          if (signal.aborted || (state.prefEpoch || 0) !== ep) {
            skipHydrateRefresh = true;
            return;
          }
          if (pr.ok && pr.data) {
            const d = pr.data;
            const normMat = { frosted: 'A', solid: 'B', liquid: 'C', A: 'A', B: 'B', C: 'C' };
            const newLoc = d.locale || d.lang;
            const samePrefs = Boolean(
              !force &&
              live.prefs?.lang &&
              (!d.theme || d.theme === state.theme) &&
              (!d.material || normMat[d.material] === state.material) &&
              (!newLoc || newLoc === state.locale) &&
              (!d.accent || d.accent === (v3.prefs?.accent || state.accent)) &&
              (!d.units || d.units === (v3.prefs?.units || state.units)) &&
              (typeof d.reduced !== 'boolean' || d.reduced === state.reduced) &&
              (typeof d.sync_screen !== 'boolean' || d.sync_screen === Boolean(v3.prefs?.syncScreenAppearance))
            );
            if (samePrefs) {
              skipHydrateRefresh = true;
            } else {
              applyBootstrapBundle({ prefs: d, forcePrefs: true });
            }
          }
        },
        account: async () => {
          const [ac, sk] = await Promise.all([hGet('account_get'), hGet('ssh_keys_get')]);
          if (ac.ok && ac.data) applyBootstrapBundle({ account: ac.data });
          if (sk.ok && sk.data) applyBootstrapBundle({ ssh_keys: sk.data });
        }
      });

      const curApiRev = Number(api?.getRev?.() || 0);
      const cachedRev = sectionCacheRev.get(scene) || 0;
      const staleCache = curApiRev >= 1 && cachedRev !== curApiRev && !isSceneDirty(scene);
      const needsFetch = Boolean(force || !sectionCacheLoaded.has(scene) || staleCache);
      const ctrl = new AbortController();
      const hGet = (act, params = {}, opts = {}) => api.get(act, params, { ...opts, signal: ctrl.signal });
      const fetchMap = buildFetchMap(hGet, ctrl.signal);
      if (fetchMap[scene] && needsFetch) {
        activeHydrateAbort = ctrl;
        activeHydrateScene = scene;
        sectionCacheLoaded.delete(scene);
        sectionCacheRev.delete(scene);
        live._hydratingScene = scene;
        live._hydrateStartRev = curApiRev;
        var skipHydrateRefresh = false;
        try {
          await fetchMap[scene]();
          if (!ctrl.signal.aborted) {
            sectionCacheLoaded.add(scene);
            const nextRev = Number(api?.getRev?.() || curApiRev || 0);
            if (nextRev >= 1) sectionCacheRev.set(scene, nextRev);
          }
        } finally {
          if (activeHydrateAbort === ctrl) {
            activeHydrateAbort = null;
            activeHydrateScene = '';
          }
          if (live._hydratingScene === scene) live._hydratingScene = '';
          if (!ctrl.signal.aborted && state.scene === scene && !skipHydrateRefresh) scheduleHydrateRefresh(scene);
        }
      } else if (scene === 'calls') {
        await audioVonr.refreshMicPermission();
        if (window.isSecureContext && location.protocol === 'https:') {
          audioVonr.connectWebSocket(live.voiceStatus || {});
        }
      }
    }

    // ---- Production Render Overrides for Hardware/Telemetry Cards ----
    const POWER_STAGE_META = {
      b: { zh: '真零流旁路 (0 mA)', en: '0 mA Bypass', tone: 'is-ok' },
      f: { zh: 'PD 快充', en: 'PD Fast Charge', tone: 'is-ok' },
      s: { zh: '低温慢充', en: 'Cool Slow Charge', tone: 'is-ok' },
      d: { zh: '电池供电', en: 'On Battery', tone: 'is-warn' },
      o: { zh: 'OTG 反向供电', en: 'OTG Reverse Power', tone: 'is-warn' },
      z: { zh: 's2idle 低功耗休眠', en: 's2idle Deep Sleep', tone: '' }
    };

    function normalizePowerStageCode(rawStage, powerW) {
      const s = String(rawStage || '').toLowerCase();
      const map = { b: 'b', bypass: 'b', f: 'f', fast: 'f', s: 's', slow: 's', d: 'd', discharge: 'd', o: 'o', otg: 'o', z: 'z', s2idle: 'z' };
      if (map[s]) return map[s];
      if (Number.isFinite(powerW)) {
        if (Math.abs(powerW) < 0.05) return 'b';
        return powerW > 0 ? 'f' : 'd';
      }
      return 'd';
    }

    function fmtPowerWatts(pw) {
      if (pw === null || pw === undefined || !Number.isFinite(Number(pw))) return '—';
      const val = Number(pw);
      return (Math.abs(val) < 0.005 ? '0.00' : ((val > 0 ? '+' : '') + val.toFixed(2))) + ' W';
    }

    function fmtSampleTsLabel(pt, idx) {
      const rawTs = pt?.ts;
      if (typeof rawTs === 'number' && rawTs > 1000000000) {
        const dt = new Date(rawTs * 1000);
        const pad = n => String(n).padStart(2, '0');
        return pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) + ' ' + pad(dt.getHours()) + ':' + pad(dt.getMinutes());
      }
      if (typeof rawTs === 'string' && rawTs.trim()) return rawTs.trim();
      if (pt?.label) return String(pt.label);
      return '#' + idx;
    }

    function fmtHoursEtaZh(hours) {
      const totMin = Math.max(1, Math.round(hours * 60));
      const h = Math.floor(totMin / 60);
      const m = totMin % 60;
      if (h >= 24) return '约 ' + Math.floor(h / 24) + ' 天 ' + (h % 24) + ' 小时';
      if (h > 0) return m > 0 ? ('约 ' + h + ' 小时 ' + m + ' 分') : ('约 ' + h + ' 小时');
      return '约 ' + m + ' 分钟';
    }

    function fmtHoursEtaEn(hours) {
      const totMin = Math.max(1, Math.round(hours * 60));
      const h = Math.floor(totMin / 60);
      const m = totMin % 60;
      if (h >= 24) return '~' + Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
      if (h > 0) return m > 0 ? ('~' + h + 'h ' + m + 'm') : ('~' + h + 'h');
      return '~' + m + 'm';
    }

    function renderPowerProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const mode = ['full', 'custom', 'storage', 'slow'].includes(v3.power.mode) ? v3.power.mode : 'custom';
      const bypass = !!live.bypassVerified;
      const curMa = live.currentMa;
      const curStr = curMa === null ? '—' : ((curMa > 0 ? '+' : '') + curMa + ' mA');
      const livePwrW = live.powerW !== null
        ? live.powerW
        : (curMa !== null && live.voltageV !== null && Number.isFinite(Number(live.voltageV))
          ? Number(((curMa * Number(live.voltageV)) / 1000).toFixed(2))
          : null);
      const pwrStr = fmtPowerWatts(livePwrW);
      const rChg = live.restrictChg === null ? (bypass ? '1' : '0') : String(live.restrictChg);
      const rCur = live.restrictCurUa === null ? (bypass ? '0 µA' : '—') : (live.restrictCurUa + ' µA');
      const isOtgOut = !!(live.otgOut || live.power?.otg_out || live.power?.power_mode === 'otg' || (v3.power.otgMode && v3.power.otgMode !== 'off'));

      const curStageCode = normalizePowerStageCode(
        live.stageCode || live.power?.stage_code || live.power?.stage || (isOtgOut ? 'o' : bypass ? 'b' : (curMa !== null && curMa > 50 ? (mode === 'slow' ? 's' : 'f') : 'd')),
        livePwrW
      );
      const stageMeta = POWER_STAGE_META[curStageCode] || POWER_STAGE_META.b;

      const socVal = live.socPct !== null && Number.isFinite(live.socPct) ? Math.max(0, Math.min(100, Math.round(live.socPct))) : null;
      const capSub = live.fullMah !== null && live.designMah !== null
        ? (live.fullMah + ' / ' + live.designMah + ' mAh')
        : (live.fullMah !== null ? (live.fullMah + ' mAh') : '—');
      const capMah = (live.fullMah !== null && live.fullMah > 0)
        ? live.fullMah
        : ((live.designMah !== null && live.designMah > 0) ? live.designMah : null);

      let stateZh = '实时采样中';
      let stateEn = 'Sampling telemetry';
      if (isOtgOut) {
        const is18w = v3.power.otgMode === '18w';
        stateZh = is18w ? 'OTG 18W 反向供电' : 'OTG 5V 反向供电';
        stateEn = is18w ? 'OTG 18W reverse output' : 'OTG 5V reverse output';
      } else if (bypass) {
        stateZh = '真零流旁路直供';
        stateEn = 'Zero-current bypass';
      } else if (live.bypassFault) {
        stateZh = '待核验 · 仍有充电电流';
        stateEn = 'Charge current detected';
      } else if (curMa !== null && curMa > 50) {
        stateZh = mode === 'slow' ? '低温慢充' : 'PD 快充补电中';
        stateEn = mode === 'slow' ? 'Cool slow charge' : 'PD fast charging';
      } else if (curMa !== null && curMa < -25 && live.usbOnline === false) {
        stateZh = '电池独立供电';
        stateEn = 'On battery power';
      } else if (mode === 'slow') {
        stateZh = '低温慢充待命';
        stateEn = 'Cool slow standby';
      } else if (live.usbOnline === true) {
        stateZh = '外部供电平稳';
        stateEn = 'External power settled';
      }

      let etaZh = '—';
      let etaEn = '—';
      let etaSubZh = '等待硬件实时采样';
      let etaSubEn = 'Awaiting live sample';
      if (bypass) {
        etaZh = '外部 PD 直供';
        etaEn = 'External PD Direct';
        if (live.usbPowerW !== null && Number.isFinite(live.usbPowerW)) {
          etaSubZh = 'VSYS 直供 ' + live.usbPowerW.toFixed(1) + ' W · 电池 0 损耗';
          etaSubEn = 'VSYS ' + live.usbPowerW.toFixed(1) + ' W direct · 0 cycle wear';
        } else {
          etaSubZh = 'VSYS 直接供电 · 电池 0 损耗';
          etaSubEn = 'VSYS direct · 0 cycle wear';
        }
      } else if (curMa !== null && curMa < -25 && capMah && socVal !== null) {
        const remMah = (capMah * socVal) / 100;
        const hrs = remMah / Math.abs(curMa);
        const ratePct = (Math.abs(curMa) / capMah) * 100;
        etaZh = fmtHoursEtaZh(hrs);
        etaEn = fmtHoursEtaEn(hrs) + ' left';
        etaSubZh = (isOtgOut ? '对外输出中 · ~' : '耗电速度 ~') + ratePct.toFixed(1) + '%/h';
        etaSubEn = (isOtgOut ? 'OTG sourcing · ~' : 'Drain rate ~') + ratePct.toFixed(1) + '%/h';
      } else if (curMa !== null && curMa > 50 && capMah && socVal !== null) {
        const tgtPct = mode === 'storage' ? 60 : (mode === 'custom' ? v3.power.stopPct : 100);
        if (socVal >= tgtPct) {
          etaZh = '已达策略上限 (' + tgtPct + '%)';
          etaEn = 'Target ' + tgtPct + '% reached';
          etaSubZh = '准备切入零流旁路核验';
          etaSubEn = 'Entering bypass check';
        } else {
          const needMah = (capMah * (tgtPct - socVal)) / 100;
          const hrs = needMah / curMa;
          const ratePct = (curMa / capMah) * 100;
          etaZh = fmtHoursEtaZh(hrs) + ' (' + tgtPct + '%)';
          etaEn = fmtHoursEtaEn(hrs) + ' to ' + tgtPct + '%';
          etaSubZh = (mode === 'slow' ? '低温慢充 · +' : '充电速度 · +') + ratePct.toFixed(1) + '%/h';
          etaSubEn = (mode === 'slow' ? 'Slow charge · +' : 'Charge rate · +') + ratePct.toFixed(1) + '%/h';
        }
      } else if (curMa !== null) {
        etaZh = '静息低电流';
        etaEn = 'Low idle draw';
        etaSubZh = '当前电流 ' + curStr;
        etaSubEn = 'Current ' + curStr;
      }

      const healthSub = (live.sohPct !== null ? (t('健康度 SOH ', 'SOH ') + live.sohPct + '%') : t('SOH —', 'SOH —')) +
        ' · ' + (live.cycles !== null ? (live.cycles + ' ' + t('次循环', 'cycles')) : t('循环 —', 'cycles —'));

      const overviewCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('实时供电与电池状态', 'Live supply & battery vitals') + '</h2></div>' +
        '<span class="v3-capsule ' + stageMeta.tone + '">' + icon('bolt') + t(stageMeta.zh, stageMeta.en) + '</span></div>' +
        '<dl class="task-metrics v3-metrics-4 v3-power-vitals">' +
          '<div><dt>' + t('当前电量', 'Current SOC') + '</dt>' +
            '<dd><span class="v3-vital-num v3-mono">' + (socVal !== null ? (socVal + '%') : '—') + '</span>' +
            '<progress class="v3-soc-bar" value="' + (socVal ?? 0) + '" max="100"></progress>' +
            '<small class="v3-vital-sub v3-mono">' + esc(capSub) + '</small></dd></div>' +
          '<div><dt>' + t('供电状态', 'Power state') + '</dt>' +
            '<dd><span class="v3-vital-state">' + esc(t(stateZh, stateEn)) + '</span>' +
            '<small class="v3-vital-sub v3-mono">' + esc(pwrStr + ' (' + curStr + ')') + '</small></dd></div>' +
          '<div><dt>' + t('预计续航 / 充满', 'Est. runtime / to full') + '</dt>' +
            '<dd><span class="v3-vital-state">' + esc(t(etaZh, etaEn)) + '</span>' +
            '<small class="v3-vital-sub">' + esc(t(etaSubZh, etaSubEn)) + '</small></dd></div>' +
          '<div><dt>' + t('电池温度与健康', 'Battery temp & health') + '</dt>' +
            '<dd><span class="v3-vital-num v3-mono">' + (live.battTempC !== null ? (live.battTempC.toFixed(1) + ' <small>°C</small>') : '—') + '</span>' +
            '<small class="v3-vital-sub">' + esc(healthSub) + '</small></dd></div>' +
        '</dl></section>';

      const chargeLimitStr = live.chargeLimit !== null ? String(live.chargeLimit) : '—';
      const readbackBox = isOtgOut
        ? '<div class="v3-alert-box is-warn" role="status"><div><strong>' + icon('alert') + t('当前处于 Type-C 对外供电角色 ([source])，暂无法受电或进入旁路', 'Type-C currently in OTG source role ([source]); sink charging modes inactive') + '</strong>' +
          '<p class="v3-mono">power_role = [source] · current_now = ' + esc(curStr) + ' (' + esc(pwrStr) + ')</p>' +
          '<p>' + t('请确认下方 OTG 反向供电为“关闭”，系统将请求 PR_Swap 切回受电端 (sink) 后自动按所选充电策略运行。', 'Ensure OTG reverse power output is Off below; once PR_Swap switches to sink, selected charging mode activates automatically.') + '</p></div></div>'
        : bypass
          ? '<div class="v3-alert-box is-ok" role="status"><div><strong>' + icon('bolt') + t('PMIC GLink 真零流硬件旁路已读回核实生效', 'PMIC GLink zero-current hardware bypass verified') + '</strong>' +
            '<p class="v3-mono">qcom-battery/restrict_chg = ' + esc(rChg) + ' · restrict_cur = ' + esc(rCur) + ' · battery/current_now = ' + esc(curStr) + ' (≤ +50 mA)</p>' +
            '<p>' + t('外部 PD 电源正直接供给主板 VSYS；守护进程退出或切回原厂前将强制复位 restrict_chg = 0。', 'External PD supplies VSYS directly; restrict_chg = 0 resets automatically on exit or slot return.') + '</p></div></div>'
          : live.bypassFault
            ? '<div class="v3-alert-box is-warn" role="alert"><div><strong>' + icon('alert') + t('告警：检测到电池端仍有正向充电电流 (' + curStr + ')，未假报旁路成功！', 'Warning: Positive charge current (' + curStr + ') detected — bypass NOT falsely reported!') + '</strong>' +
              '<p class="v3-mono">qcom-battery/restrict_chg = ' + esc(rChg) + ' · charge_control_limit = ' + esc(chargeLimitStr) + ' · current_now = ' + esc(curStr) + '</p>' +
              '<p>' + t('系统遵循诚实读回铁律拒绝谎报停充；可尝试重新触发旁路直供并核对 PMIC 读回。', 'Per honest-telemetry rules, zero-current bypass is never reported unless current_now ≤ +50 mA.') + '</p></div></div>'
            : mode === 'slow'
              ? '<div class="v3-alert-box" role="status"><div><strong>' + t('PM7550B 温控阶梯慢充生效中（诚实读回：非停充态）', 'PM7550B thermal slow-charge active (honest readback: charging)') + '</strong>' +
                '<p class="v3-mono">qcom-battery/restrict_chg = ' + esc(rChg) + ' · battery/charge_control_limit = ' + esc(chargeLimitStr) + ' · current_now = ' + esc(curStr) + ' (' + esc(pwrStr) + ')</p>' +
                '<p>' + t('温控冷却限流档位仅用于压制大电流发热，不会谎报为旁路停充。', 'Thermal limit steps reduce peak current and heat; never falsely reported as zero-current bypass.') + '</p></div></div>'
              : '<div class="v3-alert-box" role="status"><div><strong>' + t('PM7550B 供电状态实时读回', 'PM7550B live charging readback') + '</strong>' +
                '<p class="v3-mono">qcom-battery/restrict_chg = ' + esc(rChg) + (live.chargeLimit !== null ? ' · charge_control_limit = ' + esc(chargeLimitStr) : '') + ' · current_now = ' + esc(curStr) + ' (' + esc(pwrStr) + ')</p></div></div>';

      const savedStop = v3.power.stopPct;
      const savedResume = Math.max(40, savedStop - 5);
      const modeDescMap = {
        full: t(
          '出行满充：解除充电上限直充至 100%，满足外出离电最长续航；您设定的 ' + savedStop + '% 自定义上限已保留。',
          'Full 100%: charges to 100% for maximum unplugged runtime; your ' + savedStop + '% custom limit remains saved.'
        ),
        custom: t(
          '自定义上限：充至 ' + savedStop + '% 自动锁存 PM7550B 真零流旁路，回落至 ' + savedResume + '%（5% 迟滞）以下才恢复补电。',
          'Custom limit: latches PM7550B zero-current bypass at ' + savedStop + '% and resumes charging only below ' + savedResume + '% (5% hysteresis).'
        ),
        storage: t(
          '长期插电养护（固定 CPE 推荐）：自动维持 50%–60% 活性区间并锁存真零流旁路（< 50% 温和补电至 55%）；' + savedStop + '% 自定义上限已保留。',
          'CPE storage (recommended for 24×7 plug-in): holds 50%–60% with zero-current bypass (gently replenishes < 50% to 55%); your ' + savedStop + '% custom limit remains saved.'
        ),
        slow: t(
          '夜间低温慢充：限制 PMIC 充电阶梯电流以压低电芯温升，平缓充至满电；您设定的 ' + savedStop + '% 自定义上限已保留。',
          'Cool slow charge: caps PMIC charging current to reduce cell temperature rise; your ' + savedStop + '% custom limit remains saved.'
        )
      };

      const modes = [
        ['full', t('出行满充', 'Full 100%')],
        ['custom', t('自定义上限', 'Custom limit')],
        ['storage', t('长期养护', 'CPE storage')],
        ['slow', t('低温慢充', 'Cool slow')]
      ];

      const sliderNote = v3.power.stopPct + '% ' + t('停充 · ', 'stop · ') + v3.power.resumePct + '% ' + t('恢复补电（5% 迟滞防抖）', 'resume (5% hysteresis)');

      const modeCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('四模态充电策略与硬件读回核验', '4-mode charging policy & hardware readback') + '</h2>' +
        '<div class="mode-row v3-power-mode-row"><div><strong>' + t('充电策略模式', 'Charging policy mode') + '</strong>' +
        '<p class="hint" data-power-mode-desc>' + esc(modeDescMap[mode] || modeDescMap.custom) + '</p></div>' +
        '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('充电模式选择', 'Charging mode') + '">' +
          modes.map(([id, lbl]) =>
            '<button type="button" data-v3-action="power-mode" data-mode="' + id + '" aria-pressed="' + (mode === id) + '"' + (edit ? '' : ' disabled') + '>' + esc(lbl) + '</button>'
          ).join('') +
        '</div></div>' +
        '<div class="v3-slider-box"' + (mode === 'custom' ? '' : ' hidden') + '>' +
          '<div class="v3-slider-head"><label for="v3-stop-pct">' + t('自定义停止充电上限', 'Stop charging limit') + '</label>' +
          '<strong class="v3-mono" data-power-stop-text>' + esc(sliderNote) + '</strong></div>' +
          '<input id="v3-stop-pct" type="range" min="50" max="95" step="5" value="' + v3.power.stopPct + '" data-v3-range="power-stop"' + (!edit || mode !== 'custom' ? ' disabled' : '') + '>' +
        '</div>' +
        readbackBox +
        '<p class="feedback" data-feedback="v3:power_mode" aria-live="polite"></p></section>';

      const usbPluggedIn = live.usbOnline !== false;
      const forceBypassNow = !!live.forceBypassNow;
      const wantBypass = !!live.wantBypass;
      const unpluggedOrOtg = !usbPluggedIn || isOtgOut;
      const policyAutoBypass = !unpluggedOrOtg && !forceBypassNow && (wantBypass || bypass);
      const bypassSwitchOn = unpluggedOrOtg ? false : (forceBypassNow || wantBypass || bypass);
      const bypassSwitchDisabled = !edit || unpluggedOrOtg || policyAutoBypass;
      const bypassHint = isOtgOut
        ? t('当前正在 OTG 反向供电输出，真零流旁路直供不可用。', 'OTG reverse charging is active; zero-current bypass is unavailable.')
        : !usbPluggedIn
          ? t('未连接外部 USB-C / PD 电源，插电后方可启用真零流旁路直供。', 'External USB-C / PD power is not connected; plug in to enable zero-current bypass.')
          : policyAutoBypass
            ? (!bypass
              ? t('当前已由策略请求真零流旁路，但 PMIC 电流读回尚未通过零流校验，请核查上方硬件告警。', 'Zero-current bypass is requested by policy, but PMIC current readback is not verified yet; check the hardware warning above.')
              : (mode === 'storage'
                ? t('当前已由「长期养护」策略自动接管真零流旁路（restrict_chg=1）；如需继续充电请切至出行满充或低温慢充。', 'Zero-current bypass (restrict_chg=1) is automatically active under CPE Storage policy; switch to Full 100% or Cool Slow to charge.')
                : t('当前已由「自定义上限」策略自动接管真零流旁路（restrict_chg=1）；如需继续充电请调高上限或切至出行满充/低温慢充。', 'Zero-current bypass (restrict_chg=1) is automatically active under Custom Limit policy; raise the limit or switch to Full 100% / Cool Slow to charge.')))
            : forceBypassNow
              ? (bypass
                ? t('已手动强制锁定真零流旁路（restrict_chg=1）；关闭此开关或切换充电档位即可恢复充电。', 'Manual zero-current bypass (restrict_chg=1) is locked on; turn off this switch or change charging mode to resume charging.')
                : t('已手动请求强制真零流旁路，但 PMIC 电流读回尚未通过零流校验；可关闭此开关恢复常规充电。', 'Manual zero-current bypass is requested, but PMIC current readback is not verified yet; turn off this switch to resume normal charging.'))
              : t('当前处于充电态；开启后将在当前电量立即置位 PMIC restrict_chg=1 进入真零流旁路并读回电流核验。', 'Currently charging; turn on to immediately assert PMIC restrict_chg=1 zero-current bypass at current SOC and verify current readback.');

      const otgOpts = [
        ['off', t('关闭反向供电', 'Off')],
        ['5v', t('5V 常规反向充电 (7.5W)', '5V standard OTG (7.5W)')],
        ['18w', t('18W PD 快充对外应急供电', '18W PD fast reverse charge')]
      ];
      const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('旁路与反向供电开关', 'Bypass & OTG switches') + '">' +
        '<div class="switch-row"><div><strong>' + t('一键立即进入真零流旁路直供', 'Enter zero-current bypass immediately') + '</strong>' +
        '<p class="hint" data-power-bypass-hint>' + esc(bypassHint) + '</p></div>' +
        ui.switchHtml({ key: 'v3:power_bypass', on: bypassSwitchOn, label: t('一键立即进入真零流旁路直供', 'Enter zero-current bypass immediately'), disabled: bypassSwitchDisabled, describedBy: 'fb-pwr-bp' }) + '</div>' +
        '<p class="feedback" id="fb-pwr-bp" data-feedback="v3:power_bypass" aria-live="polite"></p>' +
        '<div class="switch-row is-select"><div><strong>' + t('OTG 反向供电档位', 'OTG reverse power output') + '</strong><p class="hint">' + t('把 10000mAh 随身路由作为应急充电宝为手机供电。', 'Uses the 10000mAh battery as an emergency power bank.') + '</p></div>' +
        '<select class="pref-select" data-v3-select="otg_mode" aria-label="' + t('OTG 反向供电档位', 'OTG reverse power output') + '"' + (edit ? '' : ' disabled') + '>' +
          otgOpts.map(([k, lbl]) => '<option value="' + k + '"' + (v3.power.otgMode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>').join('') +
        '</select></div><p class="feedback" data-feedback="v3:otg_mode" aria-live="polite"></p></section>';

      const healthCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('电芯健康体检卡', 'Battery health diagnostics') + '</h2>' +
        '<dl class="v3-stat-grid v3-health-grid">' +
          '<div><dt>' + t('健康度 SOH (qcom-battery)', 'State of health (SOH)') + '</dt><dd class="v3-mono">' + (live.sohPct !== null ? live.sohPct + '%' : '—') + '</dd></div>' +
          '<div><dt>' + t('电芯内阻 (resistance)', 'Internal resistance') + '</dt><dd class="v3-mono">' + (live.resistanceMohm !== null ? live.resistanceMohm + ' mΩ' : '—') + '</dd></div>' +
          '<div><dt>' + t('累计充电循环', 'Cycle count') + '</dt><dd class="v3-mono">' + (live.cycles !== null ? live.cycles + ' ' + t('次', 'cycles') : '—') + '</dd></div>' +
          '<div><dt>' + t('实时端电压 (voltage_now)', 'Terminal voltage') + '</dt><dd class="v3-mono">' + (live.voltageV !== null ? live.voltageV + ' V' : '—') + '</dd></div>' +
          '<div><dt>' + t('电池温度 (temp)', 'Battery temperature') + '</dt><dd class="v3-mono">' + (live.battTempC !== null ? live.battTempC.toFixed(1) + ' °C' : '—') + '</dd></div>' +
          '<div><dt>' + t('满充 / 设计容量', 'Full / design capacity') + '</dt><dd class="v3-mono">' + (live.fullMah !== null && live.designMah !== null ? (live.fullMah + ' / ' + live.designMah + ' mAh') : '—') + '</dd>' +
        '</dl></section>';

      const rng = ['1h', '6h', '24h', '7d'].includes(v3.power.chartRange) ? v3.power.chartRange : '24h';
      const rawSamples = Array.isArray(live.powerHistory[rng]) ? live.powerHistory[rng] : [];
      const normPts = rawSamples.map((pt, idx) => {
        const voltRaw = Number(pt.volt_mv ?? pt.voltMv ?? pt.voltage_mv);
        const voltMv = Number.isFinite(voltRaw) && voltRaw > 0
          ? Math.round(voltRaw)
          : (live.voltageV !== null && Number.isFinite(Number(live.voltageV)) ? Math.round(Number(live.voltageV) * 1000) : 3850);
        let powerW = Number(pt.power_w ?? pt.powerW);
        if (!Number.isFinite(powerW)) {
          const cm = Number(pt.current_ma ?? pt.currentMa ?? pt.cur_ma);
          powerW = Number.isFinite(cm) ? Number(((cm * voltMv) / 1000000).toFixed(2)) : 0;
        } else {
          powerW = Number(powerW.toFixed(2));
        }
        const tempRaw = Number(pt.temp_c ?? pt.tempC ?? pt.temp);
        const tempC = Number.isFinite(tempRaw) ? Number(tempRaw.toFixed(1)) : (live.battTempC !== null ? Number(live.battTempC.toFixed(1)) : 32.0);
        const socRaw = Number(pt.soc ?? pt.capacity ?? pt.battery_pct);
        const soc = Number.isFinite(socRaw) ? Math.max(0, Math.min(100, Math.round(socRaw))) : (socVal ?? 0);
        return {
          ts: fmtSampleTsLabel(pt, idx),
          soc,
          powerW,
          tempC,
          voltMv,
          stage: normalizePowerStageCode(pt.stage, powerW)
        };
      });
      if (normPts.length === 1) {
        normPts.push({ ...normPts[0] });
      }

      let chartInner = '<p class="task-empty">' + t('暂无该窗口下的历史采样记录；守护进程每 2 分钟内存采样并原子写入 < 64 KB 环形库。', 'No history samples recorded yet for this window.') + '</p>';
      if (normPts.length >= 2) {
        const n = normPts.length;
        const L = 54, R = 626, W = R - L;
        const socTop = 18, socBot = 144, socH = socBot - socTop;
        const pwrTop = 172, pwrMid = 207, pwrBot = 242, pwrHalf = 35;
        const peakW = Math.max(2, ...normPts.map(p => Math.abs(p.powerW)));
        const maxAbsW = peakW > 20 ? 30 : peakW > 12 ? 20 : peakW > 6 ? 12 : peakW > 2.5 ? 6 : 3;
        const xOf = idx => +(L + (idx / Math.max(1, n - 1)) * W).toFixed(1);
        const ySoc = soc => +(socBot - (Math.max(0, Math.min(100, soc)) / 100) * socH).toFixed(1);
        const yTemp = tc => +(socBot - ((Math.max(15, Math.min(55, tc)) - 15) / 40) * socH).toFixed(1);
        const yPwr = pw => +(pwrMid - (Math.max(-maxAbsW, Math.min(maxAbsW, pw)) / maxAbsW) * pwrHalf).toFixed(1);

        const stageBands = [];
        let curBand = null;
        for (let i = 0; i < n; i++) {
          const st = normPts[i].stage;
          if (!curBand || curBand.stage !== st) {
            curBand = { stage: st, start: i, end: i };
            stageBands.push(curBand);
          } else {
            curBand.end = i;
          }
        }
        const bandRects = stageBands.filter(b => b.stage !== 'd').map(b => {
          const bx = xOf(b.start);
          const bxEnd = b.end >= n - 1 ? R : xOf(b.end + 1);
          const bw = Math.max(1.5, +(bxEnd - bx).toFixed(1));
          const fill = b.stage === 'b' ? 'var(--accent)' : (b.stage === 'f' || b.stage === 's') ? 'var(--ok)' : b.stage === 'o' ? 'var(--warn)' : 'var(--muted)';
          const fillOp = b.stage === 'b' ? '0.11' : b.stage === 'f' ? '0.12' : b.stage === 's' ? '0.07' : b.stage === 'o' ? '0.11' : '0.08';
          const capOp = b.stage === 'b' ? '0.82' : b.stage === 'f' ? '0.85' : b.stage === 's' ? '0.52' : b.stage === 'o' ? '0.80' : '0.35';
          return '<rect x="' + bx + '" y="' + socTop + '" width="' + bw + '" height="' + socH + '" fill="' + fill + '" fill-opacity="' + fillOp + '"/>' +
            '<rect x="' + bx + '" y="' + socTop + '" width="' + bw + '" height="3" fill="' + fill + '" fill-opacity="' + capOp + '"/>';
        }).join('');

        const socCoords = normPts.map((p, i) => [xOf(i), ySoc(p.soc)]);
        const tempCoords = normPts.map((p, i) => [xOf(i), yTemp(p.tempC)]);
        const socLinePath = socCoords.map((pt, i) => (i === 0 ? 'M' : 'L') + pt[0] + ' ' + pt[1]).join(' ');
        const socAreaPath = socLinePath + ' L' + R + ' ' + socBot + ' L' + L + ' ' + socBot + ' Z';
        const tempLinePath = tempCoords.map((pt, i) => (i === 0 ? 'M' : 'L') + pt[0] + ' ' + pt[1]).join(' ');

        const stopRefPct = mode === 'storage' ? 60 : (mode === 'custom' ? v3.power.stopPct : null);
        const stopRefLine = stopRefPct !== null
          ? '<line x1="' + L + '" y1="' + ySoc(stopRefPct) + '" x2="' + R + '" y2="' + ySoc(stopRefPct) + '" stroke="var(--accent)" stroke-width="1" stroke-opacity="0.55" stroke-dasharray="4 4"/>'
          : '';

        const barW = Math.max(1.0, Math.min(6.4, +((W / n) * 0.65).toFixed(2)));
        const pwrBars = normPts.map((p, i) => {
          const x = +(xOf(i) - barW / 2).toFixed(1);
          if (p.stage === 'b' || Math.abs(p.powerW) < 0.05) {
            return '<rect x="' + x + '" y="' + (pwrMid - 1) + '" width="' + barW + '" height="2" rx="1" fill="var(--accent)" fill-opacity="0.88"/>';
          }
          const h = Math.max(2, +((Math.min(maxAbsW, Math.abs(p.powerW)) / maxAbsW) * pwrHalf).toFixed(1));
          const y = p.powerW > 0 ? +(pwrMid - h).toFixed(1) : pwrMid;
          const clr = p.powerW > 0 ? 'var(--ok)' : 'var(--warn)';
          return '<rect x="' + x + '" y="' + y + '" width="' + barW + '" height="' + h + '" rx="1" fill="' + clr + '" fill-opacity="0.86"/>';
        }).join('');

        const gridLines = [0, 25, 50, 75, 100].map(pct => {
          const y = ySoc(pct);
          return '<line x1="' + L + '" y1="' + y + '" x2="' + R + '" y2="' + y + '" stroke="currentColor" stroke-opacity="' + (pct === 0 || pct === 100 ? '0.18' : '0.10') + '"' + (pct > 0 && pct < 100 ? ' stroke-dasharray="3 3"' : '') + '/>';
        }).join('');

        const xTickIndices = [0, Math.floor((n - 1) * 0.25), Math.floor((n - 1) * 0.5), Math.floor((n - 1) * 0.75), n - 1];
        const xTicksSvg = xTickIndices.map((idx, pos) => {
          const lbl = pos === 4 ? t('现在', 'Now') : normPts[idx].ts;
          const anchor = pos === 0 ? 'start' : pos === 4 ? 'end' : 'middle';
          const midCls = (pos === 1 || pos === 3) ? ' v3-svg-tick-mid' : '';
          return '<text x="' + xOf(idx) + '" y="268" text-anchor="' + anchor + '" class="v3-svg-axis' + midCls + '">' + esc(lbl) + '</text>';
        }).join('');

        const pinIdx = (Number.isInteger(v3.power.chartPinIdx) && v3.power.chartPinIdx >= 0 && v3.power.chartPinIdx < n)
          ? v3.power.chartPinIdx
          : null;
        if (v3.power.chartPinIdx !== pinIdx) v3.power.chartPinIdx = pinIdx;
        const initIdx = pinIdx !== null ? pinIdx : (n - 1);
        const initPt = normPts[initIdx];
        const initSt = POWER_STAGE_META[initPt.stage] || POWER_STAGE_META.b;
        const initPwrStr = fmtPowerWatts(initPt.powerW);
        const compactPts = normPts.map((p, i) => ({
          x: xOf(i), ys: ySoc(p.soc), yt: yTemp(p.tempC), yp: yPwr(p.powerW),
          ts: p.ts, soc: p.soc, pw: p.powerW, tc: p.tempC, mv: p.voltMv, s: p.stage
        }));

        chartInner = '<div class="v3-bchart-shell" data-bchart data-bchart-pts="' + esc(JSON.stringify(compactPts)) + '" data-bchart-pinned="' + (pinIdx !== null ? String(pinIdx) : '') + '">' +
          '<div class="v3-bchart-readout" aria-live="polite">' +
            '<div class="v3-bchart-head">' +
              '<strong class="v3-mono" data-bchart-ts>' + esc(initPt.ts) + '</strong>' +
              '<span class="v3-capsule ' + initSt.tone + '" data-bchart-stage>' + esc(t(initSt.zh, initSt.en)) + '</span>' +
              '<span class="v3-bchart-hint" data-bchart-hint>' + (pinIdx !== null ? t('已锁定 · 点按取消', 'Pinned · tap to release') : t('移动指针或点按查看时刻', 'Hover or tap to inspect')) + '</span>' +
            '</div>' +
            '<div class="v3-bchart-metrics">' +
              '<span><small>' + t('电量 ', 'SOC ') + '</small><strong class="v3-mono" data-bchart-soc>' + initPt.soc + '%</strong></span>' +
              '<span><small>' + t('净功率 ', 'Power ') + '</small><strong class="v3-mono" data-bchart-pwr>' + esc(initPwrStr) + '</strong></span>' +
              '<span><small>' + t('温度 ', 'Temp ') + '</small><strong class="v3-mono" data-bchart-temp>' + initPt.tempC.toFixed(1) + ' °C</strong></span>' +
              '<span><small>' + t('电压 ', 'Volt ') + '</small><strong class="v3-mono" data-bchart-volt>' + (initPt.voltMv / 1000).toFixed(2) + ' V</strong></span>' +
            '</div>' +
          '</div>' +
          '<div class="v3-bchart-wrap" tabindex="0" role="group" aria-label="' + t('双泳道多维电池与供电阶段历史图表', 'Dual-lane battery SOC, temp & net power history chart') + '">' +
            '<svg viewBox="0 0 680 282" class="v3-bchart-svg" role="img" aria-label="' + t('双泳道多维电池与供电阶段历史图表', 'Dual-lane battery SOC, temp & net power history chart') + '">' +
              '<defs><linearGradient id="v3-bchart-soc-area" x1="0" y1="0" x2="0" y2="1">' +
                '<stop offset="0%" stop-color="var(--ok)" stop-opacity="0.28"/>' +
                '<stop offset="100%" stop-color="var(--ok)" stop-opacity="0.02"/>' +
              '</linearGradient></defs>' +
              bandRects + gridLines + stopRefLine +
              '<text x="48" y="24" text-anchor="end" class="v3-svg-axis">100%</text>' +
              '<text x="48" y="85" text-anchor="end" class="v3-svg-axis">50%</text>' +
              '<text x="48" y="146" text-anchor="end" class="v3-svg-axis">0%</text>' +
              '<text x="632" y="24" text-anchor="start" class="v3-svg-axis">55°C</text>' +
              '<text x="632" y="85" text-anchor="start" class="v3-svg-axis">35°C</text>' +
              '<text x="632" y="146" text-anchor="start" class="v3-svg-axis">15°C</text>' +
              '<path d="' + socAreaPath + '" fill="url(#v3-bchart-soc-area)"/>' +
              '<path d="' + tempLinePath + '" fill="none" stroke="var(--warn)" stroke-width="1.7" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="' + socLinePath + '" fill="none" stroke="var(--ok)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<line x1="' + L + '" y1="' + pwrMid + '" x2="' + R + '" y2="' + pwrMid + '" stroke="currentColor" stroke-opacity="0.24"/>' +
              '<line x1="' + L + '" y1="' + pwrTop + '" x2="' + R + '" y2="' + pwrTop + '" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 3"/>' +
              '<line x1="' + L + '" y1="' + pwrBot + '" x2="' + R + '" y2="' + pwrBot + '" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 3"/>' +
              '<text x="48" y="' + (pwrTop + 4) + '" text-anchor="end" class="v3-svg-axis">+' + maxAbsW + 'W</text>' +
              '<text x="48" y="' + (pwrMid + 4) + '" text-anchor="end" class="v3-svg-axis">0W</text>' +
              '<text x="48" y="' + (pwrBot + 4) + '" text-anchor="end" class="v3-svg-axis">-' + maxAbsW + 'W</text>' +
              '<text x="' + (L + 2) + '" y="164" text-anchor="start" class="v3-svg-lane-tag">' + esc(t('电池净功率 (+充 / −放)', 'Net Power (+Chg / −Dis)')) + '</text>' +
              pwrBars +
              '<g class="v3-bchart-cursor" data-bchart-cursor>' +
                '<line data-bchart-line x1="' + compactPts[initIdx].x + '" y1="' + socTop + '" x2="' + compactPts[initIdx].x + '" y2="' + pwrBot + '" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3 3" stroke-opacity="0.85"/>' +
                '<circle data-bchart-dot-soc cx="' + compactPts[initIdx].x + '" cy="' + compactPts[initIdx].ys + '" r="4.5" fill="var(--ok)" stroke="var(--panel-strong)" stroke-width="1.8"/>' +
                '<circle data-bchart-dot-temp cx="' + compactPts[initIdx].x + '" cy="' + compactPts[initIdx].yt + '" r="3.5" fill="var(--warn)" stroke="var(--panel-strong)" stroke-width="1.5"/>' +
                '<circle data-bchart-dot-pwr cx="' + compactPts[initIdx].x + '" cy="' + compactPts[initIdx].yp + '" r="3.5" fill="var(--accent)" stroke="var(--panel-strong)" stroke-width="1.5"/>' +
              '</g>' +
              xTicksSvg +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<div class="v3-stage-legend">' +
          '<span><i class="v3-leg-dot is-ok"></i>' + t('电量 SOC (%)', 'SOC (%)') + '</span>' +
          '<span><i class="v3-leg-dot is-warn-dash"></i>' + t('电池温度 (°C)', 'Battery Temp (°C)') + '</span>' +
          '<span><i class="v3-leg-dot is-ok"></i>' + t('充电中 (+W)', 'Charging (+W)') + '</span>' +
          '<span><i class="v3-leg-dot is-accent"></i>' + t('真旁路 (0 mA)', 'Bypass (0 mA)') + '</span>' +
          '<span><i class="v3-leg-dot is-warn"></i>' + t('电池输出 / OTG (−W)', 'Discharge / OTG (−W)') + '</span>' +
        '</div>';
      }

      const historyCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('电量、温度与供电历史', 'Battery, temperature & power history') + '</h2>' +
        '<p class="hint">' + t('上泳道显示电量 (%) 与温度 (°C)，下泳道显示充入 (+W) 与输出 (−W) 净功率。', 'Upper lane shows SOC (%) & temp (°C); lower lane shows net charge (+W) & discharge (−W).') + '</p></div>' +
        '<div class="segmented v3-seg-inline-4" role="group" aria-label="' + t('历史窗口', 'History window') + '">' +
          [['1h', t('1 小时', '1h')], ['6h', t('6 小时', '6h')], ['24h', t('24 小时', '24h')], ['7d', t('7 天', '7d')]].map(([k, lbl]) =>
            '<button type="button" data-v3-action="power-range" data-range="' + k + '" aria-pressed="' + (rng === k) + '">' + esc(lbl) + '</button>'
          ).join('') + '</div></div>' +
        chartInner +
        '<p class="field-note">' + t('每 2 分钟内存采样，每 30 分钟及关机前自动持久化（支持 1h / 6h / 24h / 7d 窗口，< 64 KB）。', 'Sampled every 2m in RAM and persisted every 30m / on shutdown (1h / 6h / 24h / 7d ring, < 64 KB).') + '</p></section>';

      return pageWrap('power', () => overviewCard + modeCard + switchCard + historyCard + healthCard);
    }

    function renderBootProduction() {
      const b = live.boot;
      const protSlot = String(b.protected_slot || b.protectedSlot || b.selected_slot || b.selectedSlot || 'A').toUpperCase();
      const curSlot = String(b.current_slot || b.currentSlot || 'B').toUpperCase();
      const protPart = protSlot === 'B' ? 'system_b / mmcblk0p60' : 'system / mmcblk0p59';
      const curPart = curSlot === 'A' ? 'system / mmcblk0p59' : 'system_b / mmcblk0p60';
      const slotsCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('A/B 硬件槽位与 4096B recoveryinfo 实时读回', 'A/B hardware slots & 4096B recoveryinfo state') + '</h2>' +
        '<div class="v3-two-col">' +
          '<div class="v3-subbox' + (curSlot === protSlot ? ' is-active' : '') + '"><strong>' + esc(t('受保护原厂槽 P = ' + protSlot + ' (' + protPart + ')', 'Protected Stock Slot P = ' + protSlot + ' (' + protPart + ')')) + '</strong>' +
            '<p class="v3-mono">' + esc(b.stockVersion) + ' · selected = ' + esc(b.selectedSlot) + '</p>' +
            '<p class="hint">' + t('100% 原始无损零污染（只读保护）；硬件断电或连续试启动失败时自动回退至此稳定槽。', '100% untouched stock firmware; hardware bootloader falls back here on trial failure.') + '</p></div>' +
          '<div class="v3-subbox' + (curSlot !== protSlot ? ' is-active' : '') + '"><strong>' + esc(t('当前候选试验槽 C = ' + curSlot + ' (' + curPart + ')', 'Active Candidate Slot C = ' + curSlot + ' (' + curPart + ')')) + '</strong>' +
            '<p class="v3-mono">' + esc(b.customVersion) + ' · current=' + esc(curSlot) + ', selected=' + esc(b.selectedSlot) + ', target=' + esc(b.targetSlot) + ', trial=' + String(b.trial) + ' · failed=' + b.failedCount + '/' + b.maxFailed + '</p>' +
            '<p class="hint">' + t('软接管运行中（严禁自动 set_success）· /srv/pinn-rescue :' + b.rescuePort + ' 独立 Dropbear 救援通道' + (b.rescueActive ? '在线' : '待检') + '。', 'Running uncommitted trial (auto set_success blocked) · :' + b.rescuePort + ' rescue SSH ' + (b.rescueActive ? 'online' : 'standby') + '.') + '</p></div>' +
        '</div></section>';

      const returnCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + esc(t('安全切回原厂系统（P = ' + protSlot + ' · slotctl 托管）', 'Return to Stock OS (P = ' + protSlot + ' · Host slotctl)')) + '</h2>' +
        '<p class="hint">' + t('出厂基带备份核验：' + esc(b.nvBackupPath) + (b.nvBackupShaOk ? ' · SHA-256 校验通过' : ' · 请先核验备份'), 'Factory NV backup: ' + esc(b.nvBackupPath) + (b.nvBackupShaOk ? ' · SHA-256 OK' : ' · check required')) + '</p></div>' +
        '<button type="button" class="button" data-v3-action="boot-return-stock">' + esc(t('准备切回原厂系统 P = ' + protSlot + '（prepare-return-stock）', 'Prepare Return to Stock P = ' + protSlot)) + '</button></div>' +
        '<p class="field-note">' + esc(t(
          '安全边界说明：Web 端 u60-bootctl 负责执行前置基带与充电锁归零 prepare-return-stock，完整切槽写入 P = ' + protSlot + ' 与 4096B recoveryinfo 事务校验由宿主机 slotctl return-stock 通过 abctl 原子执行。',
          'Safety boundary: Web u60-bootctl runs prepare-return-stock (voice NV & PMIC zeroing); full P = ' + protSlot + ' cutover with 4096B recoveryinfo verification runs via host slotctl return-stock.'
        )) + '</p>' +
        '<p class="feedback" data-feedback="v3:boot_return" aria-live="polite"></p></section>';

      return pageWrap('boot', () => slotsCard + returnCard);
    }

    function renderDiagnosticsProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const sp = v3.diagnostics.speedResult;
      const dlNum = Number(sp.dl);
      const ulNum = Number(sp.ul);
      const hasSp = sp.dl !== undefined && sp.dl !== null && sp.dl !== '—' && sp.dl !== '' && Number.isFinite(dlNum);
      const hasUl = sp.ul !== undefined && sp.ul !== null && sp.ul !== '—' && sp.ul !== '' && Number.isFinite(ulNum);
      const dlFmt = products.v3.fmtRateParts(hasSp ? dlNum : 0, 'Mbps');
      const ulFmt = products.v3.fmtRateParts(hasUl ? ulNum : 0, 'Mbps');

      const speedCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('rmnet_data0 蜂窝真直连测速（含射频快照）', 'Direct rmnet_data0 cellular speedtest & RF snapshot') + '</h2>' +
        '<p class="hint">' + t('默认强制绑定蜂窝物理网卡绕过本机透明代理直测基站吞吐；测速期间与锁频/邻区扫描自动互斥。', 'Binds directly to rmnet_data0 bypassing local proxy; mutually exclusive with band/cell scans.') + '</p></div>' +
        '<div class="v3-inline-actions">' +
          '<div class="segmented" role="group" aria-label="' + t('测速出口', 'Speedtest egress') + '">' +
            '<button type="button" data-v3-action="speed-mode" data-mode="direct" aria-pressed="' + (v3.diagnostics.speedMode === 'direct') + '">' + t('强制直连 rmnet_data0', 'Direct rmnet_data0') + '</button>' +
            '<button type="button" data-v3-action="speed-mode" data-mode="proxy" aria-pressed="' + (v3.diagnostics.speedMode === 'proxy') + '">' + t('经当前代理对比', 'Via active proxy') + '</button>' +
          '</div>' +
          '<button type="button" class="button primary" data-v3-action="run-speedtest"' + (!edit || v3.diagnostics.runningSpeed ? ' disabled' : '') + '>' + (v3.diagnostics.runningSpeed ? t('测速采样中…', 'Testing…') : t('开始测速', 'Start speedtest')) + '</button>' +
        '</div></div>' +
        '<dl class="task-metrics v3-metrics-4">' +
          '<div><dt>' + t('实测下行吞吐', 'Download') + '</dt><dd class="v3-mono">' + (hasSp ? (dlFmt.num + ' <small>' + dlFmt.unit + '</small>') : '—') + '</dd></div>' +
          '<div><dt>' + t('实测上行吞吐', 'Upload') + '</dt><dd class="v3-mono">' + (hasUl ? (ulFmt.num + ' <small>' + ulFmt.unit + '</small>') : '—') + '</dd></div>' +
          '<div><dt>' + t('TCP / Ping 延迟', 'TCP / Ping latency') + '</dt><dd class="v3-mono">' + esc(sp.tcpMs || '—') + (sp.tcpMs && sp.tcpMs !== '—' ? ' <small>ms</small>' : '') + '</dd></div>' +
          '<div><dt>' + t('抖动 Jitter', 'Jitter') + '</dt><dd class="v3-mono">' + esc(sp.jitterMs || '—') + (sp.jitterMs && sp.jitterMs !== '—' ? ' <small>ms</small>' : '') + '</dd></div>' +
        '</dl>' +
        '<p class="v3-rf-snap"><strong>' + t('测速瞬间射频快照：', 'Instantaneous RF snapshot: ') + '</strong><span class="v3-mono">' + esc(sp.rfSnapshot || t('点击「开始测速」记录实时 Band/BW/PCI/ARFCN/RSRP/RSRQ/SINR', 'Start speedtest to capture live Band/BW/PCI/ARFCN/RSRP/RSRQ/SINR')) + '</span></p>' +
        '<p class="feedback" data-feedback="v3:speedtest" aria-live="polite"></p></section>';

      const timeStr = live.timeStatus
        ? (live.timeStatus.source === 'https_date'
          ? t('时钟同步：已通过 5G HTTPS Date 响应头校准 (' + (live.timeStatus.utc || '') + ')', 'Clock sync: calibrated via 5G HTTPS Date header')
          : t('时钟同步：' + (live.timeStatus.synced ? 'NTP 已同步' : '待校准') + ' (' + (live.timeStatus.source || 'ntp') + ')', 'Clock sync: ' + (live.timeStatus.synced ? 'synced' : 'pending')))
        : t('时钟同步：支持 NTP 与 UDP 123 封锁时自动回退 5G HTTPS Date 响应头校时', 'Clock sync: NTP with automatic 5G HTTPS Date header fallback');

      const toolsCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('连通性探测、只读白名单 AT 与时间同步', 'Ping/Traceroute, read-only AT & clock sync') + '</h2></div>' +
        '<button type="button" class="button" data-prod-action="time-sync"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('立即 HTTPS Date / NTP 校时', 'Sync clock now') + '</button></div>' +
        '<div class="v3-two-col">' +
          '<div class="v3-subbox"><strong>Ping / Traceroute</strong>' +
            '<div class="terminal-line"><label for="v3-ping-host" class="sr-only">' + t('探测目标', 'Target') + '</label>' +
            '<input id="v3-ping-host" type="text" value="' + esc(v3.diagnostics.pingTarget) + '"' + (edit ? '' : ' disabled') + '>' +
            '<button type="button" class="button" data-v3-action="run-ping"' + (edit ? '' : ' disabled') + '>Ping</button>' +
            '<button type="button" class="button" data-v3-action="run-traceroute"' + (edit ? '' : ' disabled') + '>' + t('路由追踪', 'Traceroute') + '</button></div>' +
            '<pre class="v3-mini-pre">' + esc(live.diagResults.ping || t('点击 Ping 或路由追踪执行实机探测', 'Run Ping or Traceroute to inspect live path')) + '</pre></div>' +
          '<div class="v3-subbox"><strong>' + t('只读射频状态 AT 查询（严禁写命令）', 'Read-only RF AT query (writes blocked)') + '</strong>' +
            '<div class="terminal-line"><label for="v3-at-sel" class="sr-only">AT</label><select id="v3-at-sel"' + (edit ? '' : ' disabled') + '><option value="AT+QNWINFO">AT+QNWINFO</option><option value="AT+CSQ">AT+CSQ</option><option value="AT+CGCONTRDP">AT+CGCONTRDP</option></select><button type="button" class="button" data-v3-action="run-at"' + (edit ? '' : ' disabled') + '>' + t('读取', 'Query') + '</button></div>' +
            '<pre class="v3-mini-pre">' + esc(live.diagResults.at || t('选择只读 AT 指令并点击读取', 'Select a read-only AT command and query')) + '</pre></div>' +
        '</div>' +
        '<p class="field-note">' + esc(timeStr) + '</p><p class="feedback" data-feedback="v3:time_sync" aria-live="polite"></p></section>';

      const logFilters = [
        ['all', t('全部', 'All')],
        ['qmi', t('蜂窝 QMI', 'Cellular QMI')],
        ['wifi', t('Wi-Fi 7', 'Wi-Fi 7')],
        ['pmic', t('电池 PMIC', 'Battery PMIC')],
        ['plugin', t('插件沙盒', 'Plugin sandbox')]
      ];
      const filteredLogs = (v3.diagnostics.logs || []).filter(x => v3.diagnostics.logFilter === 'all' || x.tag === v3.diagnostics.logFilter || (v3.diagnostics.logFilter === 'pmic' && x.tag === 'power'));
      const logsCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('系统与守护进程实时日志（自动脱敏环形缓冲）', 'System & daemon ring logs (auto-redacted)') + '</h2>' +
        '<p class="hint">' + t('自动遮蔽 ICCID / IMEI / 会话密钥与完整 MAC，可安全复制用于故障排查。', 'Automatically redacts ICCID, IMEI, tokens and full MAC addresses before display or copy.') + '</p></div>' +
        '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="diag-log-refresh">' + icon('refresh') + t('刷新日志', 'Refresh') + '</button>' +
          '<button type="button" class="button" data-v3-action="diag-log-copy">' + t('复制脱敏日志', 'Copy logs') + '</button>' +
        '</div></div>' +
        '<div class="mode-row v3-mode-compact"><div><strong>' + t('日志子系统筛选', 'Subsystem filter') + '</strong></div>' +
        '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('日志子系统筛选', 'Log subsystem filter') + '">' +
          logFilters.map(([k, lbl]) => '<button type="button" data-v3-action="diag-log-filter" data-filter="' + k + '" aria-pressed="' + (v3.diagnostics.logFilter === k) + '">' + esc(lbl) + '</button>').join('') +
        '</div></div>' +
        '<pre class="terminal-output">' + esc(filteredLogs.length ? filteredLogs.map(x => x.line).join('\n') : t('点击「刷新日志」从设备加载脱敏运行日志', 'Click Refresh to load redacted device logs')) + '</pre>' +
        '<p class="feedback" data-feedback="v3:diag_logs" aria-live="polite"></p></section>';

      const nineStates = ['normal', 'empty', 'missing', 'stale', 'offline', 'error', 'readonly', 'busy', 'unknown'];
      const previewCard = '<section class="panel glass content-surface task-content v3-diag-preview-box">' +
        '<details class="task-advanced"><summary>' + t('异常状态视图校验 (9 态自检开关)', 'UI exception state self-test (9 states)') + '</summary>' +
        '<p class="hint">' + t('用于验证弱网、空结果、未上报、断连、只读与未知写结果等 9 种界面状态；选择「normal」恢复实时设备态。', 'Verifies UI rendering across all 9 operational states; select “normal” to return to live telemetry.') + '</p>' +
        '<div class="v3-diag-state-pills" role="group" aria-label="' + t('界面状态预览', 'State preview') + '">' +
          nineStates.map(st => '<button type="button" class="button' + (state.status === st ? ' primary' : '') + '" data-diag-preview-state="' + st + '" aria-pressed="' + (state.status === st) + '">' + st + '</button>').join('') +
        '</div></details></section>';

      return pageWrap('diagnostics', () => speedCard + toolsCard + logsCard + previewCard);
    }

    function pluginRuntimeInfo(p) {
      const pid = String(p?.id || '');
      const daemonList = Array.isArray(live.plugins?.daemons) ? live.plugins.daemons : [];
      const dEntry = daemonList.find(d => d && (d.id === pid || d.name === pid));
      const explicitRun = dEntry?.running ?? dEntry?.active ?? p?.running ?? p?.active;
      if (explicitRun === false) {
        return { state: 'stopped', cls: 'is-stopped', badgeCls: 'is-err', label: t('未运行', 'Stopped') };
      }
      if (pid === 'u60-voiced') {
        if (v3.calls.iotDataOnly) return { state: 'paused', cls: 'is-standby', badgeCls: 'is-warn', label: t('IMS 已暂停', 'IMS paused') };
        if (live.voiceStatus?.ok === true) return { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Running') };
        return { state: 'unknown', cls: 'is-standby', badgeCls: '', label: t('待确认', 'Unverified') };
      }
      if (pid === 'u60-powerd') {
        if (explicitRun === true || live.power?.ok === true || live.socPct !== null) {
          return { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Running') };
        }
        return { state: 'unknown', cls: 'is-standby', badgeCls: '', label: t('待确认', 'Unverified') };
      }
      if (pid === 'u60-cell-mgr') {
        if (explicitRun === true || !!live.radio?.operator || !!live.status?.modem) {
          return { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Running') };
        }
        return { state: 'unknown', cls: 'is-standby', badgeCls: '', label: t('待确认', 'Unverified') };
      }
      if (pid === 'u60-bark') {
        return v3.forwarding.enabled
          ? { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Active') }
          : { state: 'standby', cls: 'is-standby', badgeCls: '', label: t('待命（未启用）', 'Standby') };
      }
      if (pid === 'mihomo-proxy') {
        return v3.plugins.mihomo?.enabled
          ? { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Active') }
          : { state: 'standby', cls: 'is-standby', badgeCls: '', label: t('待命（未启用）', 'Standby') };
      }
      if (explicitRun === true || p?.enabled === true) {
        return { state: 'active', cls: 'is-active', badgeCls: 'is-ok', label: t('运行中', 'Running') };
      }
      if (p?.enabled === false) {
        return { state: 'standby', cls: 'is-standby', badgeCls: '', label: t('待命', 'Standby') };
      }
      return { state: 'unknown', cls: 'is-standby', badgeCls: '', label: t('已安装', 'Installed') };
    }

    function renderInstalledProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const installedLuciApps = v3.plugins.openwrtPackages.filter(p => p.installed && p.luciRoute);
      const sandboxCard = luciSandbox.renderCard(v3.plugins.luciSandboxOpen, edit, installedLuciApps);
      const activePlugins = (v3.plugins.catalog || []).filter(p => p.installed);
      const pluginCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('已安装与内置系统扩展', 'Installed & built-in extensions') + '</h2>' +
        (activePlugins.length
          ? '<div class="apn-list">' + activePlugins.map(p => {
            const rt = pluginRuntimeInfo(p);
            return '<div class="apn-item"><div><strong>' + esc(state.locale === 'en' ? (p.name_en || p.name || p.id) : (p.name || p.id)) + ' <span class="v3-capsule ' + rt.badgeCls + '">' + esc((p.builtin ? t('内置守护 · ', 'Built-in · ') : ('Tier-' + (p.tier || 2) + ' · ')) + rt.label) + '</span></strong>' +
              '<p class="v3-mono">' + esc(p.id) + (p.source ? ' · ' + esc(p.source) : '') + '</p></div></div>';
          }).join('') + '</div>'
          : '<p class="hint">' + t('当前仅运行 OpenWrt 基础组件与内置纯 C 守护进程，尚未安装任何第三方扩展。', 'Running base OpenWrt & built-in C daemons; no third-party extensions installed.') + '</p>') +
        '</section>';
      const pkgs = (live.installedPackages || []).slice(0, 60);
      const apkCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('系统已装 APK 软件包清单', 'Installed APK packages') + ' <small class="v3-mono">(' + (live.apk.installed_count || pkgs.length) + ')</small></h2>' +
        '<p class="hint">' + t('实时读取自本机 /lib/apk/db/installed。', 'Read live from /lib/apk/db/installed.') + '</p></div>' +
        '<button type="button" class="button" data-route="store">' + t('前往检索更多包', 'Search packages') + '</button></div>' +
        (pkgs.length
          ? '<div class="apn-list">' + pkgs.map(p =>
            '<div class="apn-item"><div><strong class="v3-mono">' + esc(p.name) + '</strong> <small class="v3-mono">' + esc(p.version || '') + '</small>' +
            (p.description ? '<p class="hint">' + esc(p.description) + '</p>' : '') + '</div>' +
            '<span class="v3-capsule">' + esc(p.license || 'APK') + '</span></div>'
          ).join('') + '</div>'
          : '<p class="hint">' + t('点击进入插件商店或刷新索引读取 APK 清单。', 'Refresh to load APK package inventory.') + '</p>') +
        '</section>';
      return pageWrap('installed', () => pluginCard + sandboxCard + apkCard);
    }

    function renderUsbProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const protoOpts = [
        ['auto', t('自动自适应（macOS/Linux NCM · Windows RNDIS）', 'Auto-adaptive (macOS/Linux NCM · Win RNDIS)')],
        ['ncm', t('强制 CDC-NCM 零拷贝高速 (1.2 Gbps)', 'Force CDC-NCM high-speed (1.2 Gbps)')],
        ['ecm', t('强制 CDC-ECM 通用兼容', 'Force CDC-ECM')],
        ['rndis', t('强制 RNDIS (Windows 旧版驱动)', 'Force RNDIS (Windows)')]
      ];
      const statusCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('USB-C 有线网络实时协商状态', 'Live USB-C tethering negotiation') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('识别对端系统', 'Detected host OS') + '</dt><dd>' + esc(live.usb.hostOs) + '</dd></div>' +
          '<div><dt>' + t('当前生效协议', 'Active protocol') + '</dt><dd class="v3-mono">' + esc(live.usb.protocol) + '</dd></div>' +
          '<div><dt>' + t('协商链路速率', 'Negotiated speed') + '</dt><dd class="v3-mono">' + esc(live.usb.speed) + '</dd></div>' +
          '<div><dt>' + t('分配主机 IP', 'Host lease IP') + '</dt><dd class="v3-mono">' + esc(live.usb.hostIp) + '</dd></div>' +
        '</dl></section>';

      const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('USB 网卡设置', 'USB network settings') + '">' +
        '<div class="switch-row is-select"><div><strong>' + t('USB 网卡协议模式', 'USB NIC protocol mode') + '</strong><p class="hint">' + t('切换协议时 USB 虚拟网卡将重新枚举约 3 秒。', 'Changing protocol re-enumerates USB gadget (~3 s).') + '</p></div>' +
        '<select class="pref-select" data-v3-select="usb_proto" aria-label="' + t('USB 网卡协议模式', 'USB NIC protocol mode') + '"' + (edit ? '' : ' disabled') + '>' +
          protoOpts.map(([k, lbl]) => '<option value="' + k + '"' + (v3.usb.proto === k ? ' selected' : '') + '>' + esc(lbl) + '</option>').join('') +
        '</select></div><p class="feedback" data-feedback="v3:usb_proto" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('插线弹出机身小屏供电/联网角色抽屉', 'Show USB role drawer on 320×480 screen on plug-in') + '</strong>' +
        '<p class="hint">' + t('插入 Type-C 瞬间小屏底部滑出 5 秒自动收起的快捷单。', 'Pops up a 5s quick selector on the device screen when plugged in.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:usb_drawer', on: v3.usb.plugDrawer, label: t('插线弹出机身小屏供电/联网角色抽屉', 'Show USB role drawer on plug-in'), disabled: !edit, describedBy: 'fb-usb-drw' }) + '</div>' +
        '<p class="feedback" id="fb-usb-drw" data-feedback="v3:usb_drawer" aria-live="polite"></p></section>';

      const curMac = String(v3.usb.macClone ?? live.usb.mac_clone ?? '');
      const macCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('USB 虚拟网卡 MAC 克隆', 'USB NIC MAC address clone') + '</h2>' +
        '<p class="hint">' + t('覆盖或伪装本机 USB 网卡出厂 MAC（留空则恢复硬件默认地址）；保存时保持当前有线连接不断链，将于下次重插数据线或切换协议时生效。', 'Override USB gadget MAC (leave blank for factory default); keeps active USB link online and applies on next replug or protocol switch.') + '</p>' +
        '<form class="task-form" data-v3-form="usb-mac" novalidate>' +
          '<div class="task-field"><label for="v3-usb-mac">' + t('克隆 MAC 地址（单播 6 字节十六进制）', 'Cloned MAC address (unicast hex)') + '</label>' +
          '<input id="v3-usb-mac" class="v3-mono" name="mac_clone" type="text" maxlength="17" value="' + esc(curMac) + '" placeholder="02:52:50:00:03:01" data-user' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:usb_mac" aria-live="polite"></p><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="usb-mac-clear"' + (edit ? '' : ' disabled') + '>' + t('恢复出厂 MAC', 'Reset MAC') + '</button>' +
          '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存 MAC 克隆', 'Save MAC clone') + '</button>' +
          '</div></div></form></section>';

      return pageWrap('usb', () => statusCard + switchCard + macCard);
    }

    function renderPerformanceProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const s2idleCount = live.s2idleCount ?? live.perf?.s2idle_count;
      const s2idleDisp = Number.isFinite(Number(s2idleCount))
        ? (String(s2idleCount) + t(' 次深睡进入', ' s2idle cycles'))
        : (state.locale === 'en' ? String(live.s2idleText || '—').replace(/\s*次深睡进入/g, ' s2idle cycles') : String(live.s2idleText || '—'));
      const vitals = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('SoC 负载、多路热敏温控与 s2idle 深睡统计', 'SoC vitals, multi-zone thermal & s2idle sleep metrics') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('SDX75 SoC 温度', 'SoC temperature') + '</dt><dd class="v3-mono">' + (live.cpuTempC !== null ? live.cpuTempC.toFixed(1) + ' °C' : '—') + '</dd></div>' +
          '<div><dt>' + t('机身表皮 / Wi-Fi 7 温度', 'Skin / Wi-Fi 7 temp') + '</dt><dd class="v3-mono">' + ((live.skinTempC !== null || live.wifiTempC !== null) ? ((live.skinTempC ?? '—') + '°C / ' + (live.wifiTempC ?? '—') + '°C') : '—') + '</dd></div>' +
          '<div><dt>' + t('电池温度 (PM7550B)', 'Battery temperature') + '</dt><dd class="v3-mono">' + (live.battTempC !== null ? live.battTempC.toFixed(1) + ' °C' : '—') + '</dd></div>' +
          '<div><dt>' + t('CPU / 内存占用', 'CPU / RAM usage') + '</dt><dd class="v3-mono">' + (live.cpuPct !== null ? live.cpuPct + '%' : '—') + ' · ' + (live.memUsedMib !== null ? (live.memUsedMib + ' / ' + (live.memTotalMib || 1024) + ' MiB') : (live.memPct !== null ? live.memPct + '%' : '—')) + '</dd></div>' +
          '<div><dt>' + t('s2idle 累计浅/深睡眠', 'Cumulative s2idle sleep') + '</dt><dd class="v3-mono">' + esc(s2idleDisp) + '</dd></div>' +
          '<div><dt>' + t('健康看门狗时钟源', 'Watchdog clock source') + '</dt><dd class="v3-mono">' + esc(live.clockSource) + '</dd></div>' +
        '</dl></section>';

      const sfeOn = !!(live.performance?.sfe_enabled ?? live.perf?.sfe_enabled ?? v3.performance.sfeEnabled ?? true);
      const zramOn = !!(live.performance?.zram_enabled ?? live.perf?.zram_enabled ?? v3.performance.zramEnabled ?? true);
      const irqOn = !!(live.performance?.irq_affinity ?? live.perf?.irq_affinity ?? v3.performance.irqAffinity ?? true);
      const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('内核调度与温控开关', 'Kernel tuning & thermal switches') + '">' +
        '<div class="switch-row"><div><strong>' + t('Qualcomm SFE 快速转发引擎', 'Qualcomm SFE fast-path offload') + '</strong><p class="hint">' + t('加载高通 Shortcut-FE 内核快转模块；若启用了 TTL 改写将自动让行。', 'Enables Qualcomm Shortcut-FE offload; yields automatically when TTL rewrite is active.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:perf_sfe', on: sfeOn, label: t('Qualcomm SFE 快速转发引擎', 'Qualcomm SFE fast-path'), disabled: !edit, describedBy: 'fb-perf-sfe' }) + '</div>' +
        '<p class="feedback" id="fb-perf-sfe" data-feedback="v3:perf_sfe" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('ZRAM 内存压缩交换分区 (256 MiB)', 'ZRAM compressed swap (256 MiB)') + '</strong><p class="hint">' + t('使用 zstd 内存压缩池缓冲并发连接与插件开销，避免低内存 OOM。', 'Compresses idle pages with zstd to give bursts extra headroom.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:perf_zram', on: zramOn, label: t('ZRAM 内存压缩交换分区', 'ZRAM compressed swap'), disabled: !edit, describedBy: 'fb-perf-zram' }) + '</div>' +
        '<p class="feedback" id="fb-perf-zram" data-feedback="v3:perf_zram" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('四核网卡与 Wi-Fi 7 中断亲和调度', '4-core NIC & Wi-Fi 7 SMP IRQ affinity') + '</strong><p class="hint">' + t('将 WCN7851 / IPA / USB DWC3 中断与 RPS 队列分散到 4 个 Cortex-A55 核心。', 'Spreads WCN7851, IPA, and DWC3 IRQs across all 4 Cortex-A55 cores.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:perf_irq', on: irqOn, label: t('四核网卡与 Wi-Fi 7 中断亲和调度', '4-core SMP IRQ affinity'), disabled: !edit, describedBy: 'fb-perf-irq' }) + '</div>' +
        '<p class="feedback" id="fb-perf-irq" data-feedback="v3:perf_irq" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('空闲自动进入 s2idle 浅/深睡眠省电', 'Auto-enter s2idle low-power sleep when idle') + '</strong><p class="hint">' + t('无活跃转发流量且熄屏时降低总线功耗，收到基带寻呼或局域网包毫秒级唤醒。', 'Enters s2idle when screen off and idle; wakes instantly on cellular paging or LAN traffic.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:perf_s2idle', on: !!(live.performance?.s2idle_enabled ?? live.perf?.s2idle_enabled ?? v3.performance.s2idleEnabled), label: t('空闲自动进入 s2idle 浅/深睡眠省电', 'Auto-enter s2idle sleep'), disabled: !edit, describedBy: 'fb-perf-s2' }) + '</div>' +
        '<p class="feedback" id="fb-perf-s2" data-feedback="v3:perf_s2idle" aria-live="polite"></p>' +
        '<div class="switch-row is-select"><div><strong>' + t('温控与性能调度档位', 'Thermal & performance profile') + '</strong></div>' +
        '<select class="pref-select" data-v3-select="perf_profile" aria-label="' + t('温控与性能调度档位', 'Thermal profile') + '"' + (edit ? '' : ' disabled') + '>' +
          [['balanced', t('均衡温控（推荐）', 'Balanced (recommended)')], ['throughput', t('峰值吞吐优先', 'Peak throughput')], ['cool', t('低温静默优先', 'Cool & quiet')]].map(([k, lbl]) =>
            '<option value="' + k + '"' + (v3.performance.thermalProfile === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
          ).join('') +
        '</select></div><p class="feedback" data-feedback="v3:perf_profile" aria-live="polite"></p></section>';

      return pageWrap('performance', () => vitals + switchCard);
    }

    function renderCallsProduction() {
      return pageWrap('calls', () => audioVonr.renderCalls({
        v3,
        edit: ['normal', 'empty'].includes(state.status) && !state.loading,
        caStatus: live.caStatus,
        voiceStatus: live.voiceStatus
      }));
    }

    function renderVoicemailProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('自动答录设置', 'Voicemail settings') + '">' +
        '<div class="switch-row"><div><strong>' + t('无人接听自动转入本机语音留言箱', 'Auto-answer to local voicemail') + '</strong><p class="hint">' + t('录音保存在本地 /data 分区，不经过第三方服务器。', 'Recordings stay locally on /data with zero cloud upload.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:vm_on', on: v3.voicemail.autoAnswer, label: t('无人接听自动转入本机语音留言箱', 'Auto-answer to local voicemail'), disabled: !edit, describedBy: 'fb-vm-on' }) + '</div>' +
        '<p class="feedback" id="fb-vm-on" data-feedback="v3:vm_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('接听后播放自定义问候语', 'Play custom greeting') + '</strong><p class="hint">' + t('来电转入答录时先播报问候语音再开始录音。', 'Plays your greeting before recording the caller.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:vm_greet', on: v3.voicemail.customGreeting, label: t('接听后播放自定义问候语', 'Play custom greeting'), disabled: !edit, describedBy: 'fb-vm-gr' }) + '</div>' +
        '<p class="feedback" id="fb-vm-gr" data-feedback="v3:vm_greet" aria-live="polite"></p>' +
        '<div class="switch-row is-select"><div><strong>' + t('自动接管响铃时长', 'Auto-answer ring delay') + '</strong></div>' +
        '<select class="pref-select" data-v3-select="vm_rings" aria-label="' + t('自动接管响铃时长', 'Auto-answer ring delay') + '"' + (edit ? '' : ' disabled') + '>' +
          ['15', '25', '35'].map(s => '<option value="' + s + '"' + (String(v3.voicemail.ringSeconds) === s ? ' selected' : '') + '>' + s + t(' 秒', ' s') + '</option>').join('') +
        '</select></div><p class="feedback" data-feedback="v3:vm_rings" aria-live="polite"></p></section>';

      const items = Array.isArray(v3.voicemail.items) ? v3.voicemail.items : [];
      const listHtml = items.map(it => {
        const playing = v3.voicemail.playingId === it.id;
        const wavUrl = api.buildUrl('voicemail_wav', { id: it.id });
        const callerMasked = it.masked || it.caller_masked || it.caller || '—';
        return '<div class="apn-item"><div><strong>' +
          (String(callerMasked).includes('•') ? maskedValue('vm-num-' + it.id, it.caller || callerMasked, callerMasked, '来电号码', 'Caller') : '<span class="v3-mono">' + esc(callerMasked) + '</span>') +
          (it.unread ? ' <span class="v3-capsule is-ok">' + t('未听', 'New') + '</span>' : '') +
          '</strong><p>' + esc((it.time || '') + (it.length ? (' · ' + t('时长 ', 'Duration ') + it.length) : '')) + '</p>' +
          (playing ? '<audio class="v3-vm-audio" controls autoplay src="' + esc(wavUrl) + '"></audio>' : '') +
          '</div><div class="apn-item-actions">' +
            '<button type="button" class="button' + (playing ? ' primary' : '') + '" data-v3-action="vm-play" data-id="' + esc(it.id) + '">' + (playing ? t('停止播放', 'Stop') : t('播放录音', 'Play')) + '</button>' +
            '<button type="button" class="text-button danger-text" data-v3-action="vm-del" data-id="' + esc(it.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' +
          '</div></div>';
      }).join('');

      const vmCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('语音留言列表', 'Recorded voicemails') + '</h2>' +
        '<p class="feedback" data-feedback="v3:vm_list" aria-live="polite"></p>' +
        '<div class="apn-list">' + (listHtml || '<p class="task-empty">' + t('暂无语音留言录音。', 'No voicemail recordings.') + '</p>') + '</div>' +
        '<form class="task-form v3-top-sep" data-v3-form="vm-greeting" novalidate>' +
          '<h2>' + t('自定义答录问候语文本', 'Custom greeting script') + '</h2>' +
          '<div class="task-field"><label for="v3-vm-text">' + t('问候语内容', 'Greeting message') + '</label><textarea id="v3-vm-text" name="greeting" rows="2" maxlength="200" data-user' + (edit ? '' : ' disabled') + '>' + esc(v3.voicemail.greetingText || '') + '</textarea></div>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:vm_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
        '</form></section>';

      return pageWrap('voicemail', () => switchCard + vmCard);
    }

    function pageWrap(scene, renderBody) {
      const head = products.sectionNavigation(scene) + products.v3.conclusionStrip(scene) + deps.banner();
      if (state.loading) {
        return head + '<section class="panel glass content-surface loading-panel" role="status"><p>' + t('正在读取设备实时状态…', 'Reading live device status…') + '</p><span class="skeleton"></span></section>';
      }
      if (state.status === 'error') {
        return head + '<section class="panel glass content-surface error-panel"><strong>' + t('部分状态读取失败', 'Unable to read section state') + '</strong><p>' + t('绝不将读取失败伪装成空列表或零值。请重试恢复。', 'Read errors are never disguised as empty lists or zeros.') + '</p><button class="button" type="button" data-recover>' + icon('refresh') + t('重新读取', 'Retry') + '</button></section>';
      }
      if (state.status === 'missing') {
        return head + '<section class="panel glass content-surface task-content"><p class="task-empty">' + t('设备暂未上报此分区指标，绝不用 0 或默认关闭伪造状态。', 'Metrics not reported yet; never fabricated as zero or off.') + '</p></section>';
      }
      return head + '<div class="task-page-stack">' + renderBody() + '</div>';
    }

    const pageApi = {
      get: async (action, params) => {
        const res = await api.get(action, params);
        if (res?.ok && res.data) {
          if (action === 'speedtest_status' || action === 'speedtest_run') {
            res.data = normalizeSpeedtestPayload(res.data);
          } else if (action === 'power_history' && !Array.isArray(res.data.history) && Array.isArray(res.data.samples)) {
            res.data = { ...res.data, history: res.data.samples };
          }
        }
        return res;
      },
      post: async (action, body, opts) => {
        const res = await api.post(action, body, opts);
        if (res?.ok && res.data && (action === 'speedtest_run' || action === 'speedtest_status')) {
          res.data = normalizeSpeedtestPayload(res.data);
        }
        return res;
      },
      bootstrap: (...a) => api.bootstrap(...a),
      uploadApk: (...a) => api.uploadApk(...a),
      uploadOtaVerify: (...a) => api.uploadOtaVerify(...a),
      getRev: () => api.getRev?.() || 0,
      revealSecret: (...a) => api.revealSecret(...a),
      getRevealedSecret: (...a) => api.getRevealedSecret(...a),
      clearSecret: (...a) => api.clearSecret?.(...a),
      loadToken: (...a) => api.loadToken?.(...a),
      saveToken: (...a) => api.saveToken?.(...a),
      getCsrf: (...a) => api.getCsrf?.(...a)
    };

    const pageUi = {
      ...ui,
      badge: (tone, text) => {
        const mapped = tone === 'danger' ? 'err' : (tone === 'neutral' ? 'muted' : (tone || 'muted'));
        return '<span class="v3-capsule is-' + esc(mapped) + '">' + esc(text) + '</span>';
      },
      switchHtml: (keyOrOpts, on, label, disabled) => {
        if (keyOrOpts && typeof keyOrOpts === 'object') {
          return ui.switchHtml(keyOrOpts);
        }
        return ui.switchHtml({ key: keyOrOpts, on: !!on, label: label || keyOrOpts, disabled: !!disabled });
      },
      busyButton: (btn, text, asyncFn) => {
        const done = ui.busyButton(btn, text);
        if (typeof asyncFn !== 'function') return done;
        return (async () => {
          try {
            return await asyncFn();
          } finally {
            done();
          }
        })();
      },
      confirm: async (opts = {}) => {
        const rawBody = opts.body == null ? '' : String(opts.body);
        const htmlBody = rawBody.trim().startsWith('<') ? rawBody : ('<p>' + esc(rawBody) + '</p>');
        return ui.confirm({
          ...opts,
          body: htmlBody,
          ok: opts.ok || opts.confirm || t('确认', 'Confirm')
        });
      },
      commitSwitch: async (arg1, arg2, arg3, arg4) => {
        if (typeof arg3 === 'function') {
          const el = arg1;
          const key = arg2;
          const asyncFn = arg3;
          const prev = el ? el.getAttribute('aria-checked') === 'true' : !!v3.switches[key];
          if (el) {
            el.classList.add('is-pending');
            el.disabled = true;
          }
          try {
            const ok = await asyncFn();
            if (el) {
              el.setAttribute('aria-checked', ok ? String(!prev) : String(prev));
            }
            if (ok) v3.switches[key] = !prev;
            return !!ok;
          } finally {
            if (el) {
              el.classList.remove('is-pending');
              el.disabled = false;
            }
          }
        }
        const key = arg1;
        const action = arg2;
        const payload = arg3 || {};
        const opts = arg4 || {};
        const swEl = document.querySelector('.switch[data-switch-key="' + key + '"]');
        const before = swEl ? swEl.getAttribute('aria-checked') === 'true' : !!v3.switches[key];
        const target = !before;
        ui.clear(key);
        if (swEl) {
          swEl.classList.add('is-pending');
          swEl.disabled = true;
        }
        const res = await pageApi.post(action, payload);
        if (swEl) {
          swEl.classList.remove('is-pending');
          swEl.disabled = false;
        }
        if (res && res.ok) {
          v3.switches[key] = target;
          opts.onSuccess?.(res.data);
          refresh();
          ui.feedback(key, 'ok', t('已保存并生效', 'Saved & active'));
          return true;
        }
        if (res && res.unknownOutcome) {
          ui.feedback(key, 'unknown', t('结果未知：正在自动核对设备状态，不会重发写操作。', 'Outcome unknown: reconciling read-only without resending.'));
        } else if (!res?.conflict && !res?.authRequired) {
          ui.feedback(key, 'fail', t('未生效：', 'Not applied: ') + (res?.error || 'failed'));
        }
        refresh();
        return false;
      }
    };

    const pageCtx = {
      api: pageApi,
      state,
      v3,
      live,
      products,
      ui: pageUi,
      luciSandbox,
      esc,
      icon,
      t: (zh, enFb) => (state.locale === 'en' && enFb) ? enFb : products.t(zh, enFb),
      toast: msg => {
        toast(msg);
        if (state.scene === 'lan' && msg) ui.feedback('v3:lan_form', 'ok', msg);
      },
      showDialog,
      closeDialog,
      clearFormDirty,
      refresh,
      navigate,
      applyPreferences,
      pageWrap,
      maskedValue,
      applyBootstrapBundle,
      applyPowerPayload,
      applyBootPayload,
      hydrateSection: (scene, force = true) => hydrateSection(scene, force),
      clients,
      getClients: () => clients,
      isEditable: () => ['normal', 'empty'].includes(state.status) && !state.loading,
      fmtBytes: products.v3.fmtBytes
    };

    const flattenAdvRes = res => (res && res.data && typeof res.data === 'object' && !Array.isArray(res.data))
      ? { ...res.data, ...res, data: res.data }
      : res;
    const advApi = {
      ...pageApi,
      get: async (action, params) => flattenAdvRes(await pageApi.get(action, params)),
      post: async (action, body, opts) => flattenAdvRes(await pageApi.post(action, body, opts))
    };

    pagesAdv = window.PinnV3PagesAdvanced ? window.PinnV3PagesAdvanced.create({ ...pageCtx, api: advApi }) : null;
    pagesSys = window.PinnV3PagesSystem ? window.PinnV3PagesSystem.create(pageCtx) : null;

    function wifiComboLabel(combo) {
      const map = {
        '2g_5g': '2.4G + 5G',
        '2g_5g_mlo': '2.4G + 5G MLO',
        '2g_5g_split': t('2.4G + 5G 分立', '2.4G + 5G Split'),
        '2g_6g': '2.4G + 6G',
        '2g_6g_mlo': '2.4G + 6G MLO',
        '2g_6g_split': t('2.4G + 6G 分立', '2.4G + 6G Split'),
        '5g_6g': '5G + 6G',
        '5g': '5G',
        '6g': '6G 320M',
        '2g': '2.4G'
      };
      return map[combo] || 'Dual-MAC';
    }

    function topbarConclusionProduction(radio) {
      if (state.loading) {
        return { tone: 'idle', text: t('读取状态…', 'Reading status…') };
      }
      const wispOn = isWispActiveRoute();
      if ((!radio?.dataConnected && !wispOn) || ['offline', 'error'].includes(state.status)) {
        return { tone: 'offline', text: t('连接中断', 'Disconnected') };
      }
      if (v3.portalPending && v3.wisp.enabled) {
        return { tone: 'warn', text: t('Portal 待认证', 'Portal sign-in required') };
      }
      if (wispOn) {
        return { tone: 'ok', text: t('已联网 · WISP 中继', 'Online · Smart WISP') };
      }
      const modeStr = radio?.mode || '5G';
      if (v3.hstActive) {
        return { tone: 'hst', text: t('已联网 · ', 'Online · ') + modeStr + ' · ' + t('高铁 HST', 'HST mode') };
      }
      if (v3.tuning.hstEnhance) {
        return { tone: 'hst', text: t('已联网 · ', 'Online · ') + modeStr + ' · ' + t('HST 已开', 'HST Ready') };
      }
      return { tone: 'ok', text: t('已联网 · ', 'Online · ') + modeStr };
    }

    function conclusionStripProduction(scene) {
      if (state.loading) {
        return '<section class="v3-conclusion glass" role="status"><span class="skeleton" style="width:14px;height:14px;border-radius:99px"></span><span>' + t('正在同步设备实时状态…', 'Syncing live device state…') + '</span></section>';
      }
      const dest = products.destination(scene)?.id || 'overview';
      const r = live.radio || {};
      const onlineCnt = clients.filter(c => c.online && !c.paused).length;
      const lanIp = live.lan?.ipaddr || location.hostname || '192.168.0.1';
      const curStr = live.currentMa === null ? '' : ((live.currentMa > 0 ? '+' : '') + live.currentMa + ' mA');
      if (v3.portalPending && v3.wisp.enabled && (dest === 'overview' || dest === 'wifi')) {
        const upSsid = live.wisp.ssid || v3.wisp.saved?.[0]?.ssid || t('上游热点', 'Upstream Wi-Fi');
        const jump = dest === 'overview'
          ? '<button type="button" class="text-button" data-route="relay">' + t('前往认证', 'Authenticate') + '</button>'
          : '<button type="button" class="text-button" data-v3-action="open-portal-auth">' + t('打开认证窗', 'Open portal') + '</button>';
        return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
          '<span>' + esc(t('上游热点「', 'Upstream Wi-Fi “') + upSsid + t('」待网页认证', '” requires portal sign-in')) + '</span>' + jump + '</section>';
      }
      const wispOn = isWispActiveRoute();
      const map = {
        overview: () => wispOn
          ? '<section class="v3-conclusion glass" role="status">' + icon('wifi') +
            '<span>' + esc([
              t('已联网 · WISP 无线中继 (', 'Online · Smart WISP (') + (live.wisp.ssid || v3.wisp.saved?.[0]?.ssid || 'Wi-Fi') + ')' + t(' 默认路由生效 · 5G 热备待命', ' · 5G standby'),
              live.socPct !== null ? (t('电量 ', 'SOC ') + live.socPct + '%' + (live.bypassVerified ? ' · 0 mA Bypass' : (curStr ? ' · ' + curStr : ''))) : null,
              onlineCnt + t(' 台在线终端', ' online clients')
            ].filter(Boolean).join(' · ')) + '</span></section>'
          : '<section class="v3-conclusion glass" role="status">' + icon('signal') +
            '<span>' + esc([
              r.operator ? fmtOperator(r.operator) : t('运营商未上报', 'Carrier pending'),
              r.rat === 'nr_sa' ? '5G SA' : (r.rat === 'nr_nsa' ? '5G NSA' : (r.rat === 'lte' ? '4G LTE' : 'Cellular')),
              r.primaryBand ? ('Band ' + r.primaryBand) : null,
              v3.hstActive ? t('高铁 HST 激活', 'HST Active') : (v3.tuning.hstEnhance ? t('高铁增强已开', 'HST Ready') : null),
              live.socPct !== null ? (t('电量 ', 'SOC ') + live.socPct + '%' + (live.bypassVerified ? ' · 0 mA Bypass' : (curStr ? ' · ' + curStr : ''))) : null,
              onlineCnt + t(' 台在线终端', ' online clients')
            ].filter(Boolean).join(' · ')) + '</span></section>',
        cellular: () => '<section class="v3-conclusion glass" role="status">' + icon('signal') +
          '<span>' + (v3.hstActive
            ? t('5G 高铁增强与 15s 快速搜网已激活 · IPAv5.5 卸载在线', '5G HST Doppler compensation & 15s fast search active')
            : esc((r.operator ? fmtOperator(r.operator) : '5G') + ' · Band ' + (r.primaryBand || '—') + ' · IPv4 ' + v3.cellular.ipv4Wan + (v3.cellular.ipv6Wan !== '—' ? ' · IPv6 ' + v3.cellular.ipv6Wan : '') + (v3.tuning.hstEnhance ? t(' · 高铁增强已开', ' · HST Ready') : ''))) + '</span></section>',
        wifi: () => {
          const radios = Object.values(live.wifiRadios || {});
          const liveKnown = radios.length > 0 && radios.every(radio => typeof radio.active === 'boolean');
          const broadcasting = radios.some(radio => radio.active === true);
          const summary = !liveKnown ? t('正在读取射频状态 / 状态未知', 'Reading radio status / Unknown')
            : broadcasting ? (state.wifi.current.ssid || 'Wi-Fi') + ' ' + t('广播中', 'broadcasting')
            : t('Wi-Fi 射频未广播', 'Wi-Fi radios are not broadcasting');
          return '<section class="v3-conclusion glass" role="status">' + icon('wifi') +
            '<span>' + esc(summary + (live.wifi?.mlo_active === true ? ' · Wi-Fi 7 MLO' : '')) + '</span></section>';
        },
        clients: () => {
          const pausedCnt = clients.filter(c => c.online && c.paused).length;
          return '<section class="v3-conclusion glass" role="status">' + icon('devices') +
            '<span>' + esc(onlineCnt + t(' 台终端在线', ' online') + (pausedCnt ? (' · ' + pausedCnt + t(' 台已暂停', ' paused')) : '') + t(' / 共 ', ' / ') + clients.length + t(' 条记录 · MAC 防火墙联动', ' total · nftables ACL synced')) + '</span></section>';
        },
        comms: () => {
          const isHttps = location.protocol === 'https:' && window.isSecureContext;
          if (scene === 'calls' && !isHttps && !v3.calls.iotDataOnly) {
            return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
              '<span>' + t('当前为 HTTP 明文会话 · 浏览器禁用网页麦克风，请切入 HTTPS 开启 VoNR 通话', 'Plain HTTP session · Switch to HTTPS below to enable WebRTC mic for VoNR') + '</span></section>';
          }
          const unreadSms = (v3.sms.messages || []).filter(m => m.unread).length;
          const unreadVm = (v3.voicemail.items || []).filter(v => v.unread).length;
          return '<section class="v3-conclusion glass" role="status">' + icon('call') +
            '<span>' + esc((v3.calls.iotDataOnly
              ? t('纯流量物联卡模式 · IMS 语音已挂起', 'IoT data-only mode · IMS paused')
              : t('VoNR 状态: ', 'VoNR: ') + v3.calls.callState) + ' · ' + unreadSms + t(' 条未读短信 · ', ' unread SMS · ') + unreadVm + t(' 条留言', ' voicemails')) + '</span></section>';
        },
        lan: () => scene === 'ipv6'
          ? '<section class="v3-conclusion glass" role="status">' + icon('network') +
            '<span>' + (v3.ipv6.enabled
              ? esc(t('IPv6 双栈 ', 'IPv6 dual-stack ') + (v3.ipv6.wanAddr !== '—' ? ('(' + v3.ipv6.wanAddr + ')') : t('等待前缀下发', 'awaiting prefix')) + ' · MTU ' + v3.ipv6.mtu + (v3.ipv6.mssClamping ? t(' · MSS 钳制生效', ' · MSS clamping active') : ''))
              : t('IPv6 双栈已停用 · 仅运行 IPv4 单栈', 'IPv6 disabled · IPv4 only')) + '</span></section>'
          : '<section class="v3-conclusion glass" role="status">' + icon('network') +
            '<span>' + esc(t('LAN 网关 ', 'LAN gateway ') + lanIp + '/' + (live.lan.netmask || '255.255.255.0') +
            (live.lan.doh_active === true ? t(' · DoH 在线', ' · DoH active') : t(' · 原生 DNS', ' · Standard DNS')) +
            ' · TTL ' + (v3.multiwan.ttlMode === 'off' ? t('默认', 'Default') : (v3.multiwan.ttlMode === 'custom' ? v3.multiwan.customTtl : v3.multiwan.ttlMode))) + '</span></section>',
        security: () => '<section class="v3-conclusion glass" role="status">' + icon('shield') +
          '<span>' + esc(t('firewall4 运行中', 'firewall4 active') + (v3.qos.enabled ? ' · fq_codel ' + (v3.qos.ecn ? 'ECN' : 'NoECN') : t(' · SQM 已关闭', ' · SQM off'))) + '</span></section>',
        automation: () => {
          const tList = Array.isArray(live.tasks) ? live.tasks : (Array.isArray(live.tasks?.tasks) ? live.tasks.tasks : []);
          return '<section class="v3-conclusion glass" role="status">' + icon('automation') +
            '<span>' + esc(tList.length + t(' 条定时任务 · 自愈看门狗', ' scheduled tasks · watchdog ') + (v3.recovery.watchdogEnabled ? t('已启用', 'armed') : t('待命', 'standby'))) + '</span></section>';
        },
        device: () => {
          if (scene === 'screen') {
            return '<section class="v3-conclusion glass" role="status">' + icon('router') +
              '<span>' + esc(t('320×480 小屏配置亮度 ', '320×480 Screen brightness ') + live.screen.brightness + '% · ' + t('超时 ', 'timeout ') + live.screen.timeout_sec + 's') + '</span></section>';
          }
          if ((v3.power.mode === 'custom' || v3.power.mode === 'storage') && !live.bypassVerified && live.bypassFault) {
            return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
              '<span>' + esc(t('诚实电流读回告警：电池端仍有电流 (', 'Honest current readback: charge current still flowing (') + curStr + ')') + '</span></section>';
          }
          return '<section class="v3-conclusion glass" role="status">' + icon('bolt') +
            '<span>' + esc(t('电量 ', 'SOC ') + (live.socPct ?? '—') + '% · ' +
            (live.bypassVerified ? t('真零流旁路直供 (', 'Zero-current bypass (') : t('供电/充电中 (', 'Charging/Supply (')) + (curStr || '—') + ') · ' +
            (live.battTempC !== null ? live.battTempC.toFixed(1) + '°C' : '—')) + '</span></section>';
        },
        maintenance: () => '<section class="v3-conclusion glass" role="status">' + icon('wrench') +
          '<span>' + esc('C=' + live.boot.currentSlot + ' (trial=' + String(live.boot.trial) + ') · P=' + live.boot.selectedSlot + ' · :' + live.boot.rescuePort + t(' 独立救援在线', ' rescue SSH online')) + '</span></section>',
        plugins: () => {
          const optCnt = (v3.plugins.catalog || []).filter(p => p.installed && !p.builtin).length;
          return '<section class="v3-conclusion glass" role="status">' + icon('package') +
            '<span>' + esc(t('内置守护进程 + ', 'Built-in daemons + ') + optCnt + t(' 款已安装扩展 · mu5250-kernel-lock 已启用 · APK 包 ', ' extensions · mu5250-kernel-lock active · ') + (live.apk.installed_count || 0) + ' pkg') + '</span></section>';
        },
        settings: () => '<section class="v3-conclusion glass" role="status">' + icon('sliders') +
          '<span>' + esc(t('三轴外观 ', 'Theme ') + state.theme + '/' + state.material + t(' · root SHA-512 会话 · SSH :', ' · root SHA-512 auth · SSH :') + (v3.account.sshPort || 22) + '/:' + live.boot.rescuePort) + '</span></section>'
      };
      return (map[dest] || map.overview)();
    }

    function overviewPluginStripProduction() {
      const cat = Array.isArray(v3.plugins.catalog) ? v3.plugins.catalog : [];
      const optInstalled = cat.filter(p => p.installed && !p.builtin);
      const builtinItems = cat.filter(p => p.installed && p.builtin).slice(0, 3);
      const enNames = {
        'u60-voiced': '5G VoNR & Voicemail',
        'u60-powerd': 'PM7550B 0 mA Bypass',
        'u60-cell-mgr': 'Dual-SIM & HST Boost',
        'u60-bark': 'SMS / Call Bark Push',
        'mihomo-proxy': 'Mihomo Transparent Proxy',
        'tailscale': 'Tailscale Mesh VPN',
        'mu5250-imei-repair': 'IMEI Lookup & Repair'
      };
      const labelOf = p => state.locale === 'en' ? (p.name_en || enNames[p.id] || p.id) : (p.name || p.id);
      const renderPill = p => {
        const rt = pluginRuntimeInfo(p);
        return '<button type="button" class="v3-plugin-pill" data-route="installed">' +
          '<i class="v3-plugin-dot ' + rt.cls + '" aria-hidden="true"></i>' +
          '<span>' + esc(labelOf(p)) + '</span>' +
          '<small class="v3-plugin-state">' + esc(rt.label) + '</small>' +
          icon('arrow') + '</button>';
      };
      const itemsToShow = optInstalled.length ? optInstalled.concat(builtinItems) : builtinItems;
      const pills = itemsToShow.map(renderPill).join('') +
        (!optInstalled.length ? ('<button type="button" class="v3-plugin-pill" data-route="store">' + icon('package') + '<span>' + t('扩展商店', 'Plugin store') + '</span>' + icon('arrow') + '</button>') : '');
      return '<section class="v3-plugin-strip glass" aria-label="' + t('已安装扩展与守护状态', 'Installed extensions & daemons') + '">' +
        '<span class="v3-strip-label">' + icon('package') + t(optInstalled.length ? '守护与已装扩展' : '核心守护与扩展', optInstalled.length ? 'Daemons & Extensions' : 'Daemons & Store') + '</span>' +
        '<div class="v3-strip-pills">' + pills + '</div></section>';
    }

    const fmtNum = (n, d = 1) => Number.isFinite(Number(n)) ? Number(n).toFixed(d) : '—';

    function renderCellularProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const r = live.radio || {};
      const slotObj = v3.sim.slots[v3.sim.activeSlot - 1] || v3.sim.slots[0];
      const radio = typeof deps.radioSummary === 'function' ? deps.radioSummary() : { dataConnected: !!r.dataConnected, rows: [], aggregation: '—', bandwidth: '—', failed: false, stale: false };
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('移动数据连接 (rmnet_data0)', 'Mobile data (rmnet_data0)') + '</strong><p class="hint">' + t('控制 5G/4G QMI WDS 数据承载拨号，管理连接不断开。', 'Controls QMI WDS cellular packet bearer; admin stays up.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:cell_data', on: v3.cellular.dataEnabled, label: t('移动数据连接', 'Mobile data'), disabled: !edit, describedBy: 'fb-cell-data' }) + '</div><p class="feedback" id="fb-cell-data" data-feedback="v3:cell_data" aria-live="polite"></p>' +
        '<div class="switch-row is-select"><div><strong>' + t('网络制式偏好', 'Preferred network mode') + '</strong><p class="hint">' + t('切换制式将触发基带重新搜网驻留（约 10–20 秒）。', 'Changing network mode re-registers the modem (~10–20 s).') + '</p></div>' +
        '<select class="pref-select" data-v3-select="cell_mode"' + (edit ? '' : ' disabled') + '>' +
          [['nr_sa', t('仅 5G SA（独立组网）', '5G SA only')], ['nr_nsa', t('5G NSA / 5G+4G 混合', '5G NSA / Dual')], ['auto', t('5G / 4G 自动优选（推荐）', '5G / 4G Auto (recommended)')], ['lte', t('仅 4G LTE', '4G LTE only')]].map(([k, lbl]) =>
            '<option value="' + k + '"' + (v3.cellular.mode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
          ).join('') +
        '</select></div><p class="feedback" data-feedback="v3:cell_mode" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('数据漫游告警与策略记录', 'Data roaming policy & alert') + '</strong><p class="hint">' + t('保存漫游策略偏好与告警状态（不会单独据此强断基带 WDS 承载；漫游可能产生额外资费；当前网络：', 'Saves roaming policy & alert state (does not automatically cut modem WDS bearer; roaming may incur charges; live network: ') + (live.roaming?.live_roaming ? t('漫游中', 'Roaming') : t('本地网络', 'Home network')) + ')</p></div>' +
        ui.switchHtml({ key: 'v3:cell_roam', on: v3.cellular.roaming, label: t('数据漫游告警与策略记录', 'Data roaming policy & alert'), disabled: !edit, describedBy: 'fb-cell-roam' }) + '</div><p class="feedback" id="fb-cell-roam" data-feedback="v3:cell_roam" aria-live="polite"></p></section>';
      const bearerCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('蜂窝承载与 WAN 地址', 'Bearer QoS & WAN addresses') + '</h2>' +
        '<p class="hint">' + t('最近刷新：', 'Last refreshed: ') + esc(v3.cellular.ambrUpdated || '—') + '</p></div>' +
        '<button type="button" class="button" data-v3-action="refresh-ambr"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('刷新 5QI / AMBR', 'Refresh 5QI / AMBR') + '</button></div>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('当前活动卡槽 / 运营商', 'Active SIM / Carrier') + '</dt><dd>' + esc(t(slotObj.kindZh || 'SIM 1', slotObj.kindEn || 'SIM 1') + ' · ' + fmtOperator(r.operator)) + '</dd></div>' +
          '<div><dt>' + t('当前驻留频段 / PCI', 'Serving band / PCI') + '</dt><dd class="v3-mono">' + esc((r.primaryBand || '—') + (r.pci != null ? (' · PCI ' + r.pci) : '')) + '</dd></div>' +
          '<div><dt>' + t('服务质量等级 (5QI / QCI)', 'QoS Class (5QI/QCI)') + '</dt><dd class="v3-mono">' + esc(v3.cellular.qci) + '</dd></div>' +
          '<div><dt>' + t('签约 AMBR (下行 / 上行)', 'Subscribed AMBR (DL/UL)') + '</dt><dd class="v3-mono">' + (v3.cellular.ambrDl !== null ? (v3.cellular.ambrDl + ' / ' + (v3.cellular.ambrUl ?? '—') + ' Mbps') : t('运营商未在 QMI WDS 上报', 'Not reported by carrier')) + '</dd></div>' +
          '<div><dt>' + t('硬件加速数据面', 'Hardware offload') + '</dt><dd>IPAv5.5 · QMAPv5 (rmnet_data0)</dd></div>' +
          '<div><dt>' + t('WAN IPv4 / IPv6', 'WAN IPv4 / IPv6') + '</dt><dd class="v3-mono">' + esc(v3.cellular.ipv4Wan) + ' · ' + esc(v3.cellular.ipv6Wan) + '</dd></div>' +
        '</dl><p class="feedback" data-feedback="cellular:ambr" aria-live="polite"></p></section>';
      const carrierStates = { active: t('活动', 'Active'), configured: t('已配置 · 待调度', 'Configured, idle'), inactive: t('未活动', 'Inactive'), unknown: t('状态未知', 'Unknown') };
      const cRows = radio.rows || [];
      const carrierBody = radio.failed
        ? '<p class="task-empty">' + t('读取失败，暂不显示旧载波列表。', 'Read failed; previous carrier list is not shown.') + '</p>'
        : cRows.length
          ? '<ul class="carrier-list">' + cRows.map((c, idx) => {
              const ex = live.carrierExtras?.[c.id] || {};
              const rfExtra = (ex.rsrp != null ? (' · RSRP ' + Number(ex.rsrp).toFixed(1) + ' dBm') : '') + (ex.sinr != null ? (' · SINR ' + Number(ex.sinr).toFixed(1) + ' dB') : '');
              return '<li><div><strong>' + esc(c.rat + ' ' + c.role + ' (' + (idx === 0 ? 'PCC' : 'SCC ' + idx) + ')') + '</strong>' +
                '<span class="v3-mono">' + esc(c.band) + ' · ' + (c.width === null ? t('带宽未知', 'Width unknown') : c.width + ' MHz') +
                (c.pci != null ? (' · PCI ' + c.pci) : '') + (c.arfcn != null ? (' · ARFCN ' + c.arfcn) : '') + esc(rfExtra) + '</span></div>' +
                '<span class="carrier-state' + (c.status === 'active' ? ' is-active' : '') + '">' + (radio.stale ? t('上次：', 'Previously: ') : '') + (carrierStates[c.status] || c.status) + '</span></li>';
            }).join('') + '</ul>'
          : '<p class="task-empty">' + t('尚未取得载波摘要，不能据此判断未启用聚合。', 'No carrier summary yet; aggregation cannot be ruled out.') + '</p>';
      const carrierCard = '<section class="panel glass content-surface task-content carrier-card">' +
        '<header class="panel-header"><h2>' + t('主辅载波聚合明细 (PCC / SCC)', 'Carrier aggregation (PCC / SCC)') + '</h2><span class="carrier-total">' + esc(radio.aggregation + ' · ' + radio.bandwidth) + '</span></header>' +
        carrierBody +
        '<p class="field-note">' + t('同一频段可承载多条分量载波；已配置辅载波仅在突发大流量时由基站动态激活。', 'One band can carry multiple carriers; configured SCCs activate dynamically under traffic load.') + '</p></section>';
      return pageWrap('cellular', () => bearerCard + carrierCard + sw);
    }

    function renderSimProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const pinMode = live.simPin.mode;
      const puk = pinMode === 'puk';
      const pukRefused = puk && live.simPin.pukRetries <= 1;
      const pinSection = pinMode === 'ok'
        ? '<div class="pin-card"><h2>' + t('SIM PIN', 'SIM PIN') + '</h2><p class="hint">' + t('已解锁，可以正常上网。首版只提供解锁。', 'Unlocked. Only unlocking is offered in this release.') + '</p></div>'
        : '<div class="pin-card"><form class="task-form" data-v3-form="sim-pin" novalidate><h2>' + (puk ? t('SIM 已锁定，需要 PUK', 'SIM locked; PUK required') : t('SIM 需要 PIN', 'SIM PIN required')) + '</h2>' +
          '<p class="hint">' + t('剩余尝试 ', 'Attempts left: ') + (puk ? live.simPin.pukRetries : live.simPin.pinRetries) + t(' 次', '') + '</p>' +
          '<div class="task-field-grid">' +
            (puk ? '<div class="task-field"><label for="v3-sim-puk">' + t('PUK 码', 'PUK') + '</label><input id="v3-sim-puk" name="puk" type="password" inputmode="numeric" maxlength="8"' + (edit && !pukRefused ? '' : ' disabled') + '></div>' : '') +
            '<div class="task-field"><label for="v3-sim-pin">' + (puk ? t('新 PIN (4–8 位)', 'New PIN (4–8 digits)') : t('PIN 码 (4–8 位)', 'PIN (4–8 digits)')) + '</label><input id="v3-sim-pin" name="pin" type="password" inputmode="numeric" maxlength="8"' + (edit && !pukRefused ? '' : ' disabled') + '></div>' +
          '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:sim_pin" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit && !pukRefused ? '' : ' disabled') + '>' + t('解锁 SIM', 'Unlock SIM') + '</button></div></div></form></div>';
      const slotsCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('物理双卡槽切换 (QMI UIM)', 'Physical Dual-SIM Switcher (QMI UIM)') + '</h2>' +
        '<p class="hint">' + t('支持外置 Nano-SIM 卡槽 1 与主板内置贴片卡槽 2 热切换与 60s 无网自动回滚。', 'QMI UIM hot-switching between External Nano-SIM 1 & Embedded SIM 2 with 60s failsafe rollback.') + '</p></div>' +
        '<button type="button" class="text-button" data-route="installed">' + t('管理 lpac eSIM / 多网分身卡 →', 'Manage lpac eSIM / Multi-IMSI →') + '</button></div>' +
        (v3.sim.rollbackLeft > 0 ? '<div class="v3-alert-box is-warn" role="status"><strong>' + t('切卡健康巡检倒计时：', 'SIM switch health check: ') + v3.sim.rollbackLeft + 's</strong><p>' + t('若 60 秒内无法恢复驻网与连通性，看门狗将自动回滚原卡槽。', 'Automatically reverts if network check fails within 60s.') + '</p></div>' : '') +
        '<div class="v3-two-col">' +
        v3.sim.slots.map(sl => {
          const canSwitch = edit && sl.present && !sl.active && v3.sim.rollbackLeft === 0;
          return '<div class="v3-subbox v3-sim-box' + (sl.active ? ' is-active' : '') + '">' +
            '<div class="v3-sim-top"><strong>' + icon('sim') + esc(t(sl.kindZh || ('SIM ' + sl.slot), sl.kindEn || ('SIM ' + sl.slot))) + '</strong>' +
            '<span class="v3-capsule' + (sl.active ? ' is-ok' : '') + '">' + (sl.active ? t('当前在网', 'Active') : (!sl.present ? t('未插卡', 'Empty') : t('在位待命', 'Standby'))) + '</span></div>' +
            '<p>' + esc(state.locale === 'en' ? fmtOperator(sl.carrierEn || sl.carrierZh, true) : (sl.carrierZh || sl.carrierEn)) + '</p>' +
            '<p class="v3-mono">ICCID: ' + (sl.present ? maskedValue('iccid-' + sl.slot, sl.masked, sl.masked, 'ICCID', 'ICCID') : '—') + '</p>' +
            '<div class="v3-sim-foot"><button type="button" class="button' + (sl.active ? '' : ' primary') + '" data-v3-action="sim-switch" data-slot="' + sl.slot + '"' + (canSwitch ? '' : ' disabled') + '>' +
            (sl.active ? t('当前使用中', 'Currently active') : (!sl.present ? t('硬件空槽不可切换', 'Slot empty') : t('切换至此卡槽', 'Switch to Slot ' + sl.slot))) + '</button></div></div>';
        }).join('') + '</div>' +
        '<p class="feedback" data-feedback="v3:sim_switch" aria-live="polite"></p>' + pinSection + '</section>';
      const schedWindowHtml = v3.sim.scheduledSwitch
        ? '<div class="v3-sched-window">' +
            '<label class="v3-sched-item" for="v3-sim-day-time"><span>' + t('日间切入 SIM 1（外置卡）', 'Daytime → SIM 1 (External)') + '</span>' +
            '<input id="v3-sim-day-time" class="v3-mono" type="time" value="' + esc(v3.sim.daySwitchTime || '08:00') + '" data-v3-sim-time="day"' + (edit ? '' : ' disabled') + '></label>' +
            '<label class="v3-sched-item" for="v3-sim-night-time"><span>' + t('夜间切入 SIM 2（内置贴片卡）', 'Nighttime → SIM 2 (Embedded)') + '</span>' +
            '<input id="v3-sim-night-time" class="v3-mono" type="time" value="' + esc(v3.sim.nightSwitchTime || '23:00') + '" data-v3-sim-time="night"' + (edit ? '' : ' disabled') + '></label>' +
          '</div>'
        : '';
      const policyCard = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('断网故障自动切卡', 'Auto-failover on outage') + '</strong><p class="hint">' + t('连续失联达阈值时自动尝试备卡。', 'Switches to backup SIM when outage threshold is reached.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:sim_failover', on: v3.sim.autoFailover, label: t('断网故障自动切卡', 'Auto-failover'), disabled: !edit, describedBy: 'fb-sim-fo' }) + '</div><p class="feedback" id="fb-sim-fo" data-feedback="v3:sim_failover" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('月流量到量自动切卡', 'Monthly quota auto-switch') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:sim_quota', on: v3.sim.autoQuotaSwitch, label: t('月流量到量自动切卡', 'Quota auto-switch'), disabled: !edit, describedBy: 'fb-sim-qt' }) + '</div><p class="feedback" id="fb-sim-qt" data-feedback="v3:sim_quota" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('定时分时段切卡', 'Scheduled SIM switch') + '</strong><p class="hint">' + t('支持按日间/夜间时段自动轮换活动卡槽。', 'Rotates active SIM between daytime and nighttime windows.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:sim_sched', on: v3.sim.scheduledSwitch, label: t('定时分时段切卡', 'Scheduled SIM switch'), disabled: !edit, describedBy: 'fb-sim-sc' }) + '</div>' +
        schedWindowHtml + '<p class="feedback" id="fb-sim-sc" data-feedback="v3:sim_sched" aria-live="polite"></p></section>';
      const ap = live.apn || {};
      const profiles = Array.isArray(ap.profiles) ? ap.profiles : [];
      const manualApn = ap.mode === 'manual';
      const activeProf = manualApn ? (profiles.find(pr => pr.id === ap.active_id)?.name || ap.apn || t('未选择', 'None')) : t('运营商自动配置', 'Carrier automatic profile');
      const apnListHtml = manualApn
        ? (profiles.length ? profiles.map(pr => {
            const isDef = ap.active_id === pr.id;
            return '<div class="apn-item"><div><strong data-user>' + esc(pr.name || pr.apn) + '</strong>' +
              '<p class="v3-mono" data-user>' + esc((pr.apn || '') + ' · ' + (pr.pdp_type || 'IPV4V6') + ' · ' + (pr.auth || 'NONE')) +
              (pr.has_password ? (' · ' + maskedValue('apn-pass-' + pr.id, '', pr.password_masked || '••••••••', 'APN 密码', 'APN password')) : '') + '</p></div>' +
              '<div class="apn-item-actions">' +
                (isDef ? '<span class="apn-default">' + t('默认', 'Default') + '</span>' : '<button type="button" class="text-button" data-v3-action="apn-select" data-id="' + esc(pr.id) + '"' + (edit ? '' : ' disabled') + '>' + t('设为默认', 'Set default') + '</button>') +
                '<button type="button" class="button" data-v3-action="apn-edit" data-id="' + esc(pr.id) + '"' + (edit ? '' : ' disabled') + '>' + t('编辑', 'Edit') + '</button>' +
                '<button type="button" class="text-button danger-text" data-v3-action="apn-del" data-id="' + esc(pr.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' +
              '</div></div>';
          }).join('') : '<p class="task-empty">' + t('暂无手动 APN，可点击新增。', 'No manual APN yet. Add one to get started.') + '</p>')
        : '<div class="apn-item"><div><strong>' + t('运营商自动配置', 'Carrier automatic profile') + '</strong><p class="v3-mono">' + esc(ap.live_apn || ap.apn || 'auto') + ' · IPV4V6</p></div><span class="apn-default">' + t('只读', 'Read only') + '</span></div>';
      const apnCard = '<section class="panel glass content-surface task-content apn-card"><div class="apn-section">' +
        '<div class="apn-section-head"><div><h2>' + t('APN 配置', 'APN profiles') + '</h2><p>' + t('当前连接使用 ', 'Current connection uses ') + '<strong>' + esc(activeProf) + '</strong></p></div></div>' +
        '<div class="mode-row"><div><strong>' + t('APN 模式', 'APN mode') + '</strong><p class="hint">' + t('自动匹配运营商；手动使用选定的配置。', 'Match the carrier automatically or use a selected profile.') + '</p></div>' +
        '<div class="segmented" role="group" aria-label="' + t('APN 模式', 'APN mode') + '">' +
          '<button type="button" data-v3-action="apn-mode" data-mode="auto" aria-pressed="' + (!manualApn) + '"' + (edit ? '' : ' disabled') + '>' + t('自动', 'Automatic') + '</button>' +
          '<button type="button" data-v3-action="apn-mode" data-mode="manual" aria-pressed="' + manualApn + '"' + (edit && profiles.length ? '' : ' disabled') + '>' + t('手动', 'Manual') + '</button>' +
        '</div></div><p class="feedback" data-feedback="v3:apn_mode" aria-live="polite"></p>' +
        '<div class="apn-list-head"><h3>' + (manualApn ? t('手动配置', 'Manual profiles') : t('自动配置', 'Automatic profile')) + '</h3>' +
        '<button type="button" class="button" data-v3-action="apn-new"' + (edit ? '' : ' disabled') + '>' + t('新增手动 APN', 'Add manual APN') + '</button>' + '</div>' +
        '<div class="apn-list">' + apnListHtml + '</div><p class="feedback" data-feedback="v3:apn_form" aria-live="polite"></p></div></section>';
      return pageWrap('sim', () => slotsCard + policyCard + apnCard);
    }

    function renderUsageProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const qDay = products.v3.fmtQuotaParts(v3.usage.dayGb);
      const qMon = products.v3.fmtQuotaParts(v3.usage.monthGb);
      const qRem = products.v3.fmtQuotaParts(Math.max(0, v3.usage.limitGb - v3.usage.monthGb));
      const summary = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('流量账本概览', 'Traffic ledger summary') + '</h2>' +
        '<dl class="task-metrics v3-metrics-4">' +
          '<div><dt>' + t('今日已用', 'Today') + '</dt><dd class="v3-mono">' + qDay.num + ' <small>' + qDay.unit + '</small></dd></div>' +
          '<div><dt>' + t('本月已用', 'This month') + '</dt><dd class="v3-mono">' + qMon.num + ' <small>' + qMon.unit + '</small></dd></div>' +
          '<div><dt>' + t('本月剩余', 'Remaining') + '</dt><dd class="v3-mono">' + qRem.num + ' <small>' + qRem.unit + '</small></dd></div>' +
          '<div><dt>' + t('结算清零日', 'Reset day') + '</dt><dd class="v3-mono">' + (state.locale === 'en' ? ('Day ' + v3.usage.resetDay) : ('每月 ' + v3.usage.resetDay + ' 日')) + '</dd></div>' +
        '</dl><progress value="' + v3.usage.monthGb + '" max="' + Math.max(1, v3.usage.limitGb) + '"></progress></section>';
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用月度流量配额统计', 'Monthly quota tracking') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:usage_on', on: v3.usage.enabled, label: t('启用月度流量配额统计', 'Monthly quota tracking'), disabled: !edit, describedBy: 'fb-usg-on' }) + '</div><p class="feedback" id="fb-usg-on" data-feedback="v3:usage_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('达到套餐上限自动断网保护', 'Auto-cut data at limit') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:usage_cut', on: v3.usage.autoCut, label: t('达到套餐上限自动断网保护', 'Auto-cut data at limit'), disabled: !edit, describedBy: 'fb-usg-cut' }) + '</div><p class="feedback" id="fb-usg-cut" data-feedback="v3:usage_cut" aria-live="polite"></p></section>';
      const form = '<section class="panel glass content-surface task-content">' +
        '<form class="task-form" data-v3-form="usage-quota" novalidate><h2>' + t('月度套餐额度与清零日', 'Monthly quota & reset day') + '</h2>' +
        '<div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-quota-limit">' + t('月度套餐额度', 'Monthly quota') + ' <small>GB</small></label><input id="v3-quota-limit" name="limit" type="number" min="1" max="99999" value="' + v3.usage.limitGb + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-quota-day">' + t('每月结算清零日', 'Billing reset day') + ' <small>1–31</small></label><input id="v3-quota-day" name="day" type="number" min="1" max="31" value="' + v3.usage.resetDay + '"' + (edit ? '' : ' disabled') + '><p class="field-note">' + t('修改清零日若引发底层计数器重置，可在本页一键恢复原已用流量。', 'If changing reset day clears the counter, you can restore prior usage in one tap.') + '</p></div>' +
          '<div class="task-field"><label for="v3-quota-calib">' + t('人工校准本月已用', 'Manual usage calibration') + ' <small>GB</small></label><input id="v3-quota-calib" name="used" type="number" min="0" max="99999" step="0.01" value="' + v3.usage.monthGb.toFixed(2) + '"' + (edit ? '' : ' disabled') + '><p class="field-note">' + t('校准与「恢复清零前用量」仅调整本月累计总额，不回溯修改下方日/周历史柱状统计。', 'Calibration and restoring cleared usage only adjust the monthly total; daily/weekly bars below are unaffected.') + '</p></div>' +
          '<div class="task-field"><label for="v3-quota-warn">' + t('超额告警推送阈值', 'Alert threshold') + ' <small>%</small></label><input id="v3-quota-warn" name="warn" type="number" min="10" max="100" value="' + v3.usage.warnPct + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:usage_form" aria-live="polite"></p><div class="footer-actions">' +
        (v3.usage.clearedBackup !== null ? '<button type="button" class="button" data-v3-action="usage-restore">' + t('恢复清零前月总量', 'Restore monthly total') + ' (' + products.v3.fmtQuota(v3.usage.clearedBackup) + ')</button>' : '') +
        '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      const rng = ['day', 'week', 'month'].includes(v3.usage.range) ? v3.usage.range : 'day';
      const rawBars = rng === 'day' ? live.traffic.day_bars : (rng === 'month' ? live.traffic.month_bars : live.traffic.week_bars);
      const normBar = (item, i, len) => {
        if (item && typeof item === 'object') return item;
        const lbl = rng === 'day'
          ? t('今日', 'Today')
          : (rng === 'month'
            ? (t('第', 'W') + (i + 1) + (state.locale === 'en' ? '' : '周'))
            : ((live.traffic.recent_labels || [])[i] || ('D-' + (len - 1 - i))));
        return { label: lbl, bytes: Number(item || 0) };
      };
      let bars = Array.isArray(rawBars) && rawBars.length ? rawBars.map((item, i) => normBar(item, i, rawBars.length)) : [];
      if (!bars.length && rng === 'week' && Array.isArray(live.traffic.recent_bytes) && live.traffic.recent_bytes.length) {
        bars = live.traffic.recent_bytes.map((b, i) => ({ label: (live.traffic.recent_labels || [])[i] || ('D-' + (live.traffic.recent_bytes.length - 1 - i)), bytes: Number(b || 0) }));
      }
      const vals = bars.map(x => Number((Number(x.bytes || 0) / 1073741824).toFixed(2)));
      const maxV = Math.max(0.1, ...vals);
      const unitLabel = v3.prefs?.units === 'binary' ? 'GiB' : 'GB';
      const chart = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><h2>' + t('分时段流量趋势', 'Traffic history') + ' <small>(' + unitLabel + ')</small></h2>' +
        '<div class="segmented" role="group" aria-label="' + t('统计周期', 'Period') + '">' +
          [['day', t('日', 'Day')], ['week', t('周', 'Week')], ['month', t('月', 'Month')]].map(([k, lbl]) =>
            '<button type="button" data-v3-action="usage-range" data-range="' + k + '" aria-pressed="' + (rng === k) + '">' + lbl + '</button>'
          ).join('') + '</div></div>' +
        (bars.length
          ? '<div class="history-chart" aria-label="' + t('流量历史柱状图', 'Traffic bar chart') + '">' + bars.map((b, i) => '<div style="--bar:' + Math.max(4, Math.round((vals[i] / maxV) * 100)) + '%"><span class="v3-mono">' + vals[i].toFixed(2) + '</span><i></i><small>' + esc(b.label || '') + '</small></div>').join('') + '</div>'
          : '<p class="hint">' + t('该统计周期暂无实机记录样本。', 'No traffic samples recorded for this window yet.') + '</p>') +
        '<p class="field-note">' + t('环形账本落盘于 /srv/pinn-runtime/state/，断电重启不丢失；日/周柱状图为逐日实测增量样本，与上方手动校准/恢复的月度总量独立计数。', 'Persisted in /srv/pinn-runtime/state/. Daily/weekly bars reflect per-day sampled deltas, separate from manually calibrated/restored monthly totals.') + '</p></section>';
      return pageWrap('usage', () => summary + sw + form + chart);
    }

    function renderTuningProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const hstCard = '<section class="panel glass content-surface switch-card">' +
        '<div class="v3-hst-status"><div><strong>' + icon('train') + t('高通官方高铁服务 (/usr/bin/qms)', 'Qualcomm Mobility Service (/usr/bin/qms)') + '</strong>' +
        '<p class="hint">' + t('QMI NAS 多普勒指示：', 'QMI NAS HST status: ') + (v3.hstActive ? '<b class="v3-ok-text">HST=1</b>' : t('常规移动态', 'Normal mobility')) + '</p></div>' +
        '<button type="button" class="button" data-v3-action="hst-preset"' + (edit ? '' : ' disabled') + '>' + t('套用高铁黄金低频预设', 'Apply HST low-band preset') + '</button></div>' +
        '<div class="switch-row"><div><strong>' + t('高铁与高速出行主动增强', 'Active HST boost') + '</strong><p class="hint">' + t('将 4G→5G 回升搜网缩短至 15s 并开启 fq_codel ECN。', 'Tightens 4G→5G search to 15s and enables fq_codel ECN.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:hst_enhance', on: v3.tuning.hstEnhance, label: t('高铁增强', 'HST boost'), disabled: !edit, describedBy: 'fb-hst-enh' }) + '</div><p class="feedback" id="fb-hst-enh" data-feedback="v3:hst_enhance" aria-live="polite"></p></section>';
      const mergeBandList = (base, locked, active) => Array.from(new Set([...base, ...(locked || []), ...(active || [])])).filter(n => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
      const ratDefs = {
        nr: { label: '5G NR', prefix: 'n', bands: mergeBandList([1, 3, 5, 8, 20, 28, 41, 77, 78], v3.tuning.nrLocked, live.servingBands.nr), active: live.servingBands.nr, locked: v3.tuning.nrLocked },
        lte: { label: '4G LTE', prefix: 'B', bands: mergeBandList([1, 3, 5, 8, 34, 38, 39, 40, 41], v3.tuning.lteLocked, live.servingBands.lte), active: live.servingBands.lte, locked: v3.tuning.lteLocked }
      };
      const curRat = ratDefs[v3.tuning.ratTab] || ratDefs.nr;
      const draftSet = v3.tuning.draft[v3.tuning.ratTab] || new Set();
      const committedStr = curRat.locked.length ? curRat.locked.slice().sort((a, b) => a - b).map(b => curRat.prefix + b).join(' + ') : t('未锁定（全频段自动）', 'Unlocked (all bands auto)');
      const bandCard = '<section class="panel glass content-surface task-content band-lock-card"' + (v3.tuning.dirty ? ' data-v3-dirty="1"' : '') + '>' +
        '<h2>' + t('频段锁定与硬件掩码读回', 'Band lock & hardware mask readback') + '</h2>' +
        '<div class="segmented glass lock-rat" role="group">' + Object.entries(ratDefs).map(([id, def]) =>
          '<button type="button" data-v3-action="tuning-rat" data-rat="' + id + '" aria-pressed="' + (id === v3.tuning.ratTab) + '">' + def.label + '</button>'
        ).join('') + '</div>' +
        '<div class="band-current"><span>' + t('硬件读回掩码状态', 'Verified hardware mask') + '</span><strong class="v3-mono">' + esc(committedStr) + '</strong>' +
        '<span class="v3-legend-dot"><i class="v3-band-dot"></i>' + t('在用主/辅频段', 'Active serving/SCC') + '</span></div>' +
        '<fieldset class="band-grid"' + (edit ? '' : ' disabled') + '>' + curRat.bands.map(b => {
          const on = draftSet.has(b);
          const sv = curRat.active.includes(b);
          return '<label class="band-chip' + (on ? ' is-on' : '') + '"><input type="checkbox" data-v3-band="' + b + '"' + (on ? ' checked' : '') + (edit ? '' : ' disabled') + '><span>' + curRat.prefix + b + '</span>' + (sv ? '<i class="v3-band-dot" title="' + esc(t('当前在用', 'Active')) + '"></i>' : '') + '</label>';
        }).join('') + '</fieldset>' +
        '<p class="field-note">' + t('说明：5G SA 架构下，空闲态辅载波 (SCC) 由基站按需休眠隐藏，有突发流量时自动唤醒聚合，属 3GPP 正常节电机制。', 'Note: Under 5G SA, SCCs sleep during idle and wake on burst traffic per 3GPP power saving.') + '</p>' +
        '<div class="lock-footer"><p class="feedback" data-feedback="v3:bands" aria-live="polite"></p><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="band-undo"' + (!edit || (!live.bandCanUndo && v3.tuning.prevHistory[v3.tuning.ratTab] === null) ? ' disabled' : '') + '>' + icon('undo') + t('撤销上次锁频', 'Undo last lock') + '</button>' +
          '<button type="button" class="button" data-v3-action="band-unlock"' + (!edit || (!(v3.tuning.nrLocked || []).length && !(v3.tuning.lteLocked || []).length) ? ' disabled' : '') + '>' + t('恢复自动全频段', 'Unlock all') + '</button>' +
          '<button type="button" class="button primary" data-v3-action="band-apply"' + (edit ? '' : ' disabled') + '>' + t('保存并读回核验', 'Apply & verify') + '</button>' +
        '</div></div></section>';
      const scanRes = Array.isArray(v3.tuning.scanResults) ? v3.tuning.scanResults : [];
      const measuredScan = scanRes.filter(sr => sr.measured !== false);
      const capScan = scanRes.filter(sr => sr.measured === false);
      const renderScanRows = list => list.map(sr => {
        const isCap = sr.measured === false;
        const rsrpTxt = (!isCap && sr.rsrp !== null && sr.rsrp !== undefined && sr.rsrp !== '—') ? (sr.rsrp + ' dBm') : '—';
        const sinrTxt = (!isCap && sr.sinr !== null && sr.sinr !== undefined && sr.sinr !== '—') ? (sr.sinr + ' dB') : '—';
        const wVal = isCap ? '—' : (sr.width ?? (sr.width_mhz > 0 ? (sr.width_mhz + ' MHz') : '—'));
        const badge = isCap
          ? ' <span class="v3-capsule">' + t('仅硬件支持 · 未实测', 'Capability only · unmeasured') + '</span>'
          : ' <span class="v3-capsule is-ok">' + t('实测', 'Measured') + '</span>';
        const noteTxt = isCap ? t('仅硬件支持能力（本次扫描未测得信号）', 'Hardware capability only (unmeasured)') : (sr.note || sr.quality || '—');
        return '<tr><td class="v3-mono"><strong>' + esc(sr.band || sr.rat || '—') + '</strong></td><td class="v3-mono">' + esc(sr.pci ?? '—') + '</td><td class="v3-mono">' + esc(rsrpTxt) + '</td><td class="v3-mono">' + esc(sinrTxt) + '</td><td class="v3-mono">' + esc(wVal) + '</td><td>' + esc(noteTxt) + badge + '</td></tr>';
      }).join('');
      const scanCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('无损频段快速体检', 'Non-disruptive band health scan') + '</h2>' +
        '<p class="hint">' + t('快速遍历周边主流 5G/4G 频段信号质量（与蜂窝直连测速自动互斥防冲突）。', 'Quickly surveys nearby 5G/4G bands (mutually exclusive with direct speedtest).') + '</p></div>' +
        '<button type="button" class="button" data-v3-action="band-scan"' + (edit && !v3.diagnostics.runningSpeed ? '' : ' disabled') + '>' + icon('refresh') + t('开始快速体检', 'Run band scan') + '</button></div>' +
        (measuredScan.length ? '<div class="v3-table-wrap"><table class="v3-table"><thead><tr><th>' + t('频段', 'Band') + '</th><th>PCI</th><th>RSRP</th><th>SINR</th><th>' + t('带宽', 'Width') + '</th><th>' + t('评估与来源', 'Assessment & source') + '</th></tr></thead><tbody>' +
          renderScanRows(measuredScan) +
          '</tbody></table></div>' : '<p class="hint">' + (capScan.length ? t('本次体检暂无实测驻留或邻区频段信号样本。', 'No live measured band samples captured in this scan.') : t('点击「开始快速体检」汇总当前服务载波与 QSH 多频段实测指标。', 'Run scan to aggregate serving carriers and live QSH multi-band metrics.')) + '</p>') +
        (capScan.length ? '<details class="advanced v3-cap-details"><summary><span>' + t('查看其余硬件支持频段能力（仅能力清单 · 未实测 ', 'Hardware capability bands (unmeasured · ') + capScan.length + (state.locale === 'en' ? ')' : ' 个）') + '</span></summary><div class="v3-table-wrap"><table class="v3-table"><thead><tr><th>' + t('频段', 'Band') + '</th><th>PCI</th><th>RSRP</th><th>SINR</th><th>' + t('带宽', 'Width') + '</th><th>' + t('说明', 'Note') + '</th></tr></thead><tbody>' + renderScanRows(capScan) + '</tbody></table></div></details>' : '') +
        '<p class="feedback" data-feedback="v3:band_scan" aria-live="polite"></p></section>';
      return pageWrap('tuning', () => hstCard + bandCard + scanCard);
    }

    function renderNeighborsProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const kind = v3.neighbors.kind === 'lte' ? 'lte' : 'nr';
      const cells = v3.neighbors.cells[kind] || [];
      const lk = v3.neighbors.locked;
      const sw = live.nbrSweepStatus || {};
      const sweepDone = !v3.neighbors.scanning && (sw.phase === 'completed' || sw.status === 'completed' || !!sw.finished_at);
      const sweepBanner = v3.neighbors.scanning
        ? '<p class="field-note"><span class="v3-capsule is-warn">' + t('扫频进行中', 'Running') + '</span> ' + icon('refresh') + esc(t('后台多频段深度扫频进行中：', 'Multi-band background sweep in progress: ') + (sw.step || sw.phase || t('正在采样各频段…', 'sampling bands…')) + (sw.total ? (' (' + (sw.done || 0) + '/' + sw.total + ')') : '')) + '</p>'
        : (sweepDone
          ? '<p class="field-note"><span class="v3-capsule is-ok">' + t('扫频已完成', 'Completed') + '</span> ' + esc(t('最近深度扫频已完成', 'Last full-band sweep completed') + (sw.finished_at ? (' · ' + sw.finished_at) : '') + (sw.total ? (' · ' + (sw.done ?? sw.total) + '/' + sw.total) : '')) + '</p>'
          : (lk ? '<p class="field-note">' + esc(t('当前已启用零写盘锁小区，基带仅驻留锁定频点；「刷新列表」可随时读取实时电平，需跨频段深度扫频请先「解除锁小区」。', 'While cell lock is active, modem stays on the locked carrier. Refresh list anytime; unlock cell first for full-band sweep.')) + '</p>' : ''));
      const rows = cells.map(c => {
        const isLocked = isCellLockedMatch(lk, c, kind);
        return '<div class="cell-row' + (c.serving ? ' is-serving' : '') + (isLocked ? ' is-locked' : '') + '">' +
          '<div class="cell-id"><strong>PCI ' + esc(c.pci ?? '—') +
            (c.serving ? ' <small>' + t('服务小区', 'Serving') + '</small>' : '') +
            (isLocked ? ' <small class="cell-locked">' + t('已锁小区', 'Locked') + '</small>' : '') +
          '</strong><p class="v3-mono">' + esc((c.rat || (kind === 'lte' ? '4G LTE' : '5G NR')) + ' · ' + (c.band || '—') + ' · ARFCN ' + (c.arfcn ?? '—')) + '</p></div>' +
          '<dl class="cell-metrics"><div><dt>RSRP</dt><dd>' + esc(c.rsrp ?? '—') + ' dBm</dd></div><div><dt>RSRQ</dt><dd>' + esc(c.rsrq ?? '—') + ' dB</dd></div><div><dt>SINR</dt><dd>' + esc(c.sinr ?? '—') + ' dB</dd></div></dl>' +
          '<button type="button" class="button" data-v3-action="neighbor-lock" data-pci="' + esc(c.pci) + '" data-band="' + esc(c.band) + '" data-arfcn="' + esc(c.arfcn) + '"' + (!edit || isLocked ? ' disabled' : '') + '>' +
          (isLocked ? t('已锁定', 'Locked') : t('一键锁小区', 'Lock cell')) + '</button></div>';
      }).join('');
      const lockText = lk
        ? esc('PCI ' + lk.pci + ' · ' + (lk.band || (lk.kind === 'lte' ? 'LTE' : 'NR')) + (lk.arfcn ? ' (ARFCN ' + lk.arfcn + ')' : ''))
        : t('未锁定（网络自动切换）', 'Unlocked (network automatic handover)');
      const card = '<section class="panel glass content-surface task-content cell-lock-card">' +
        '<div class="v3-card-head"><div class="lock-head"><h2>' + t('实时邻区扫描与零写盘锁小区', 'Live neighbor scan & RAM-only cell lock') + '</h2>' +
        '<p>' + t('锁小区仅作用于基带运行时内存态，绝不擦写闪存 NV；重启设备即可自动恢复全网切换。', 'Cell lock is applied in volatile modem RAM with zero flash/NV wear.') + '</p></div>' +
        '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="neighbor-refresh"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('刷新列表', 'Refresh list') + '</button>' +
          '<button type="button" class="button" data-v3-action="neighbor-scan"' + (!edit || v3.neighbors.scanning || !!lk ? ' disabled' : '') + '>' + icon('signal') + (v3.neighbors.scanning ? t('扫频中…', 'Sweeping…') : t('深度扫频', 'Full sweep')) + '</button>' +
        '</div></div>' +
        '<div class="cell-current"><span>' + t('当前锁小区状态', 'Current cell lock') + '</span><strong class="v3-mono">' + lockText + '</strong></div>' +
        sweepBanner +
        '<div class="segmented glass lock-rat" role="group" aria-label="' + t('无线制式', 'RAT') + '">' +
          '<button type="button" data-v3-action="neighbor-kind" data-kind="nr" aria-pressed="' + (kind === 'nr') + '">5G NR</button>' +
          '<button type="button" data-v3-action="neighbor-kind" data-kind="lte" aria-pressed="' + (kind === 'lte') + '">4G LTE</button>' +
        '</div>' +
        '<div class="cell-list">' + (rows || '<p class="hint">' + t('点击「刷新列表」读取当前观测邻区，或「深度扫频」主动遍历多频段。', 'Click Refresh list for passive metrics, or Full sweep to survey all bands.') + '</p>') + '</div>' +
        '<div class="lock-footer"><p class="feedback" data-feedback="v3:neighbors" aria-live="polite"></p>' +
        '<div class="footer-actions"><button type="button" class="button" data-v3-action="neighbor-unlock"' + (!edit || !lk ? ' disabled' : '') + '>' + t('解除锁小区', 'Unlock cell') + '</button></div></div></section>';
      return pageWrap('neighbors', () => card);
    }

    function renderRelayProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用无线中继 (Smart WISP)', 'Enable Smart WISP repeater') + '</strong><p class="hint">' + t('连接酒店/家庭/办公室 Wi-Fi 卸载蜂窝流量，本机热点保持同时广播。', 'Offloads traffic to upstream Wi-Fi while keeping local AP broadcasting.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:wisp_on', on: v3.wisp.enabled, label: t('无线中继', 'Smart WISP'), disabled: !edit, describedBy: 'fb-wisp-on' }) + '</div><p class="feedback" id="fb-wisp-on" data-feedback="v3:wisp_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('上游断网自动回退 5G 蜂窝', 'Auto-fallback to 5G on upstream loss') + '</strong><p class="hint">' + t('通过 DoH 探测上游真实外网连通性，断流 3 秒内切回 5G 默认路由。', 'Verifies internet reachability over DoH and falls back to 5G on loss.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:wisp_fb', on: v3.wisp.autoFallback5g, label: t('自动回退 5G', 'Auto-fallback 5G'), disabled: !edit, describedBy: 'fb-wisp-fb' }) + '</div><p class="feedback" id="fb-wisp-fb" data-feedback="v3:wisp_fb" aria-live="polite"></p></section>';
      const portalBox = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-alert-box ' + (v3.portalPending ? 'is-warn' : 'is-ok') + '"><div><strong>' +
        (v3.portalPending ? t('检测到 Captive Portal 门户认证拦截 · 保持 5G 默认路由不断网', 'Captive portal detected · Keeping 5G default route active') : t('DoH 门户探测正常 · 未发现阻塞联网的网页 Portal 拦截', 'DoH captive-portal probe clear')) + '</strong>' +
        '<p>' + esc(v3.wisp.portalUrl ? (t('捕获跳转地址：', 'Redirect URL: ') + v3.wisp.portalUrl) : t('连接酒店或公共热点遇到网页登录拦截时，未完成认证前系统将隔离 WISP 默认路由保障不断网。', 'Captive portals are isolated until sign-in completes so LAN clients stay online over 5G.')) + '</p></div>' +
        '<div class="v3-inline-actions">' +
          (v3.portalPending ? '<button type="button" class="button primary" data-v3-action="open-portal-auth">' + t('打开 Portal 认证窗', 'Open Portal sign-in') + '</button>' : '') +
          '<button type="button" class="button" data-v3-action="wisp-probe"' + (edit ? '' : ' disabled') + '>' + t('探测门户状态', 'Probe portal') + '</button>' +
        '</div></div><p class="feedback" data-feedback="v3:wisp_portal" aria-live="polite"></p></section>';
      const scanList = Array.isArray(live.wispScanList) ? live.wispScanList : [];
      const listCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('已保存多上游 Wi-Fi 优先级列表', 'Saved upstream Wi-Fi priority list') + '</h2><p class="hint">' + t('设备按列表顺序自动优选已知热点连接。', 'Connects to known networks in priority order.') + '</p></div>' +
        '<div class="v3-inline-actions">' +
          '<button type="button" class="button" data-v3-action="wisp-scan"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('扫描热点', 'Scan') + '</button>' +
          '<button type="button" class="button primary" data-v3-action="wisp-add"' + (edit ? '' : ' disabled') + '>' + t('新增上游热点', 'Add network') + '</button>' +
        '</div></div>' +
        (v3.wisp.saved.length ? '<div class="apn-list">' + v3.wisp.saved.map((w, idx) =>
          '<div class="apn-item"><div><strong data-user>' + esc(w.ssid) + ' <span class="v3-capsule' + (w.state === 'connected' ? ' is-ok' : w.state === 'portal' ? ' is-warn' : '') + '">' + esc(w.state === 'connected' ? t('已连接 · 优先 #1', 'Connected · #1') : w.state === 'portal' ? t('待网页认证', 'Portal pending') : (t('优先级 #', 'Priority #') + (idx + 1))) + '</span></strong>' +
          '<p class="v3-mono">' + esc(w.encryption || '') + (w.bssid ? ' · ' + w.bssid : '') + (w.hasKey ? (' · PSK: ' + maskedValue('wisp-psk-' + encodeURIComponent(w.ssid), '', '••••••••', 'Wi-Fi 密钥', 'Wi-Fi PSK')) : '') + '</p></div>' +
          '<div class="apn-item-actions">' + (idx > 0 ? '<button type="button" class="button" data-v3-action="wisp-up" data-id="' + esc(w.id) + '"' + (edit ? '' : ' disabled') + '>' + icon('up') + t('上移', 'Move up') + '</button>' : '') +
          '<button type="button" class="text-button danger-text" data-v3-action="wisp-remove" data-id="' + esc(w.id) + '"' + (edit ? '' : ' disabled') + '>' + t('移除', 'Remove') + '</button></div></div>'
        ).join('') + '</div>' : '<p class="task-empty">' + t('暂无已保存上游 Wi-Fi。', 'No saved upstream Wi-Fi networks.') + '</p>') +
        (scanList.length ? '<h3 class="v3-top-sep">' + t('周边可中继热点', 'Nearby APs') + '</h3><div class="apn-list">' + scanList.slice(0, 15).map(ap =>
          '<div class="apn-item"><div><strong data-user>' + esc(ap.ssid || '(Hidden)') + '</strong><p class="v3-mono">Ch ' + esc(ap.channel ?? '—') + ' · ' + esc(ap.rssi ?? ap.signal ?? '—') + ' dBm · ' + esc(ap.security || ap.encryption || '') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="wisp-join" data-ssid="' + esc(ap.ssid || '') + '" data-bssid="' + esc(ap.bssid || '') + '" data-enc="' + esc(ap.encryption || 'sae-mixed') + '"' + (edit && ap.ssid ? '' : ' disabled') + '>' + t('连接', 'Connect') + '</button></div>'
        ).join('') + '</div>' : '') +
        '<p class="feedback" data-feedback="v3:wisp_list" aria-live="polite"></p></section>';
      return pageWrap('relay', () => sw + portalBox + listCard);
    }

    function renderSmsProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('短信存储策略', 'SMS storage policy') + '">' +
        '<div class="switch-row"><div><strong>' + t('SIM / 本地满额保未读智能清理', 'Keep-unread smart auto-cleanup') + '</strong><p class="hint">' + t('短信容量达 90% 时自动清理最早的已读通知短信，严格保留所有未读消息。', 'Purges oldest read SMS at 90% capacity while keeping unread messages.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:sms_clean', on: v3.sms.smartClean, label: t('SIM / 本地满额保未读智能清理', 'Keep-unread smart auto-cleanup'), disabled: !edit, describedBy: 'fb-sms-clean' }) + '</div>' +
        '<p class="feedback" id="fb-sms-clean" data-feedback="v3:sms_clean" aria-live="polite"></p></section>';
      const inboxCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><h2>' + t('短信会话列表', 'SMS conversations') + '</h2>' +
        '<button type="button" class="button" data-v3-action="sms-refresh">' + icon('refresh') + t('刷新收件箱', 'Refresh') + '</button></div>' +
        '<p class="feedback" data-feedback="v3:sms_list" aria-live="polite"></p>' +
        (live.smsUnavailable ? '<p class="task-empty" role="status">' +
          t('基带短信查询暂不可用，请刷新重试。', 'Modem SMS query unavailable. Refresh to retry.') + '</p>' : '') +
        '<div class="v3-stack-list">' + (v3.sms.messages.length
          ? v3.sms.messages.map(m => {
              const sHtml = m.maskedPhone
                ? maskedValue('sms-num-' + m.id, m.rawPhone || m.maskedPhone, m.maskedPhone, '手机号', 'Phone number')
                : '<strong data-user>' + esc(m.sender) + '</strong>';
              return '<div class="v3-sms-item' + (m.unread ? ' is-unread' : '') + '"><div class="v3-sms-meta"><div>' + sHtml +
                (m.unread ? ' <span class="v3-capsule is-ok">' + t('未读', 'Unread') + '</span>' : '') +
                (m.concat ? ' <span class="v3-capsule">' + t('长短信 ', 'Concat ') + esc(m.concat) + '</span>' : '') +
                '</div><small class="v3-mono">' + esc(m.time || '') + '</small></div>' +
                '<p class="v3-sms-body" data-user>' + esc(m.body) + '</p><div class="v3-inline-actions">' +
                (m.otp ? '<button type="button" class="button primary" data-v3-action="copy-otp" data-otp="' + esc(m.otp) + '">' + t('复制验证码 ', 'Copy OTP ') + esc(m.otp) + '</button>' : '') +
                (m.unread ? '<button type="button" class="button" data-v3-action="sms-read" data-id="' + esc(m.id) + '"' + (edit ? '' : ' disabled') + '>' + t('标为已读', 'Mark read') + '</button>' : '') +
                '<button type="button" class="text-button danger-text" data-v3-action="sms-del" data-id="' + esc(m.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button></div></div>';
            }).join('')
          : '<p class="task-empty">' + t('收件箱为空。', 'Inbox is empty.') + '</p>') + '</div>' +
        '<div class="sms-compose"><form class="task-form" data-v3-form="sms-send" novalidate>' +
          '<h2>' + t('发送短信', 'Send SMS') + '</h2>' +
          '<div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-sms-to">' + t('收件号码', 'Recipient number') + '</label><input id="v3-sms-to" name="to" type="text" maxlength="20" value="' + esc(v3.sms.draftTo || '') + '" placeholder="10086"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-sms-body">' + t('短信正文', 'Message') + '</label><textarea id="v3-sms-body" name="body" rows="2" maxlength="300" placeholder="' + esc(t('输入短信内容，超 70 字自动按长短信分片发送', 'Type message; auto-concatenated over 70 chars')) + '"' + (edit ? '' : ' disabled') + '>' + esc(v3.sms.draftBody || '') + '</textarea></div>' +
          '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:sms_send" aria-live="polite"></p><div class="footer-actions">' +
          '<p class="fee-note">' + t('按运营商标准资费计费，点击直接发送（不弹打断确认窗）', 'Standard carrier rates apply; sends immediately without modal interruption') + '</p>' +
          '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('发送', 'Send') + '</button></div></div></form></div></section>';
      return pageWrap('sms', () => switchCard + inboxCard);
    }

    function renderForwardingProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const bk = live.bark || {};
      const ch = v3.forwarding.channel || 'bark';
      const evs = v3.forwarding.events || {};
      const sw = '<section class="panel glass content-surface switch-card" aria-label="' + t('推送转发总开关', 'Push forwarding switch') + '">' +
        '<div class="switch-row"><div><strong>' + t('启用消息与设备健康告警推送', 'Enable message & health alert push') + '</strong><p class="hint">' + t('全部直连您自有的推送通道，零第三方中转留存。', 'Pushes directly to your own endpoint with zero third-party relay.') + '</p></div>' +
        ui.switchHtml({ key: 'v3:fwd_on', on: v3.forwarding.enabled, label: t('启用消息与设备健康告警推送', 'Enable message & health alert push'), disabled: !edit, describedBy: 'fb-fwd-on' }) + '</div>' +
        '<p class="feedback" id="fb-fwd-on" data-feedback="v3:fwd_on" aria-live="polite"></p></section>';
      const evDefs = [
        ['sms', t('新短信通知（含验证码提取）', 'New SMS (with OTP extraction)')],
        ['call', t('未接来电与新语音留言', 'Missed calls & new voicemail')],
        ['lowBat', t('低电量告警 (< 15%)', 'Low battery alert (< 15%)')],
        ['highTemp', t('机身高温告警 (> 52°C)', 'High temperature alert (> 52°C)')],
        ['chgDone', t('充满或进入旁路保电通知', 'Charge complete / bypass entered')],
        ['quota', t('月度流量超限预警', 'Monthly quota threshold alert')]
      ];
      const tokMasked = (ch === 'telegram' ? bk.tg_bot_token_masked : ch === 'wecom' ? bk.wecom_webhook_masked : ch === 'webhook' ? bk.webhook_url_masked : bk.device_key_masked) || '';
      const revealFld = ch === 'telegram' ? 'tg_bot_token' : ch === 'wecom' ? 'wecom_webhook' : ch === 'webhook' ? 'webhook_url' : 'bark_device_key';
      const secretLbl = ch === 'wecom'
        ? t('更新企业微信 Webhook URL / Key', 'Update WeCom Webhook URL / Key')
        : ch === 'webhook'
          ? t('更新 HTTPS Webhook URL', 'Update HTTPS Webhook URL')
          : ch === 'telegram'
            ? t('更新 Telegram Bot Token', 'Update Telegram Bot Token')
            : t('更新 Bark Device Key', 'Update Bark Device Key');
      const secretPh = tokMasked
        ? t('已配置，留空保持不变', 'Configured; leave blank to keep')
        : (ch === 'wecom'
          ? 'https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=...'
          : ch === 'webhook'
            ? 'https://example.com/webhook'
            : ch === 'telegram'
              ? '123456:ABC-DEF...'
              : t('输入 Bark 设备 Key', 'Enter Bark device key'));
      const extraField = ch === 'telegram'
        ? '<div class="task-field"><label for="v3-fwd-chat">Telegram Chat ID</label>' +
            '<input id="v3-fwd-chat" name="tg_chat_id" type="text" value="' + esc(bk.tg_chat_id || '') + '" placeholder="-1001234567890"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-fwd-tg-base">' + t('Telegram API 地址', 'Telegram API base') + '</label>' +
            '<input id="v3-fwd-tg-base" name="tg_api_base" type="url" value="' + esc(bk.tg_api_base || 'https://api.telegram.org') + '"' + (edit ? '' : ' disabled') + '></div>'
        : ch === 'wecom'
          ? '<div class="task-field"><label>' + t('请求格式说明', 'Payload format') + '</label>' +
              '<div class="v3-readonly-box"><span class="hint">' + t('支持完整企微机器人 Webhook URL 或仅填 key 参数（JSON text 格式直发）', 'Full WeCom bot URL or key string (direct JSON text post)') + '</span></div></div>'
          : ch === 'webhook'
            ? '<div class="task-field"><label for="v3-fwd-method">' + t('HTTP 请求方法', 'HTTP method') + '</label>' +
                '<select id="v3-fwd-method" name="webhook_method"' + (edit ? '' : ' disabled') + '>' +
                  ['POST', 'PUT', 'GET'].map(m => '<option value="' + m + '"' + ((bk.webhook_method || 'POST').toUpperCase() === m ? ' selected' : '') + '>' + m + '</option>').join('') +
                '</select></div>'
            : '<div class="task-field"><label for="v3-fwd-srv">' + t('Bark 服务器 URL', 'Bark server URL') + '</label>' +
                '<input id="v3-fwd-srv" name="server" type="url" value="' + esc(bk.server || 'https://api.day.app') + '"' + (edit ? '' : ' disabled') + '></div>';
      const formCard = '<section class="panel glass content-surface task-content">' +
        '<form class="task-form" data-v3-form="forwarding" novalidate>' +
          '<h2>' + t('推送通道与触发事件', 'Push channel & trigger events') + '</h2>' +
          '<div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-fwd-chan">' + t('推送通道类型', 'Channel type') + '</label>' +
              '<select id="v3-fwd-chan" name="channel"' + (edit ? '' : ' disabled') + '>' +
                [['bark', t('Bark (iOS 自建/官方)', 'Bark (iOS)')], ['telegram', 'Telegram Bot'], ['wecom', t('企业微信 Webhook', 'WeCom Webhook')], ['webhook', 'HTTPS Webhook']].map(([k, lbl]) =>
                  '<option value="' + k + '"' + (ch === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                ).join('') +
              '</select></div>' +
            '<div class="task-field"><label>' + t('当前已保存接口凭证', 'Saved endpoint / token') + '</label>' +
              '<div class="v3-readonly-box">' + (tokMasked ? maskedValue(revealFld, '', tokMasked, '推送密钥', 'Webhook token') : '<span class="hint">' + t('未配置', 'Not configured') + '</span>') + '</div></div>' +
            '<div class="task-field"><label for="v3-fwd-secret">' + secretLbl + '</label>' +
              '<input id="v3-fwd-secret" name="secret" type="password" placeholder="' + esc(secretPh) + '"' + (edit ? '' : ' disabled') + '></div>' +
            extraField +
          '</div>' +
          '<fieldset class="v3-check-fieldset"' + (edit ? '' : ' disabled') + '><legend>' + t('勾选需推送的事件类型', 'Events to push') + '</legend>' +
            '<div class="v3-check-grid">' + evDefs.map(([k, lbl]) =>
              '<label class="v3-check-item"><input type="checkbox" name="ev_' + k + '"' + (evs[k] !== false ? ' checked' : '') + '><span>' + esc(lbl) + '</span></label>'
            ).join('') + '</div></fieldset>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:fwd_form" aria-live="polite"></p><div class="footer-actions">' +
          '<button type="button" class="button" data-v3-action="fwd-test"' + (edit ? '' : ' disabled') + '>' + t('发送测试推送', 'Test push') + '</button>' +
          '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('forwarding', () => sw + formCard);
    }

    function renderSipProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const lanIp = live.lan?.ipaddr || '192.168.0.1';
      const statusText = !v3.sip.enabled
        ? t('服务已停止', 'Stopped')
        : (v3.sip.registered
          ? '<span class="v3-ok-text">' + esc(t('已启用 · 分机 ', 'Active · Ext ') + v3.sip.ext + t(' · 客户端已注册', ' · Client registered') + (v3.sip.peer ? (' (' + v3.sip.peer + ')') : '')) + '</span>'
          : '<span class="v3-ok-text">' + esc(t('已启用 · 分机 ', 'Active · Ext ') + v3.sip.ext + t(' · 等待客户端注册', ' · Awaiting client')) + '</span>');
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用标准 SIP 分机服务 (u60-voiced UAS)', 'Enable SIP UAS (u60-voiced)') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:sip_on', on: v3.sip.enabled, label: t('启用 SIP 分机', 'Enable SIP'), disabled: !edit, describedBy: 'fb-sip-on' }) + '</div><p class="feedback" id="fb-sip-on" data-feedback="v3:sip_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('内网监听与鉴权策略', 'LAN bind & auth policy') + '</strong><p class="hint">' + esc(t('u60-voiced 尽量绑定 br-lan 接口（若 br-lan 不可用将回退默认监听），并强制执行 Digest-MD5 密钥鉴权；当前阶段不支持通过开关切换接口。', 'u60-voiced attempts a best-effort br-lan bind (falling back if br-lan is unavailable) with Digest-MD5 authentication enforced; interface switching is read-only.')) + ' (' + esc(lanIp) + ':' + v3.sip.port + ')</p></div>' +
        (v3.sip.lanTrust === true
          ? '<span class="v3-capsule is-warn">' + t('存在遗留免鉴权标志 · 保存配置将清除', 'Legacy trust bypass active · Save to clear') + '</span>'
          : '<span class="v3-capsule is-ok">' + esc(t('尽量绑定 br-lan', 'Best-effort br-lan bind') + ' (UDP :' + v3.sip.port + ') · Digest-MD5') + '</span>') +
        '</div></section>';
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('SIP 分机状态与鉴权凭据', 'SIP status & credentials') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('当前状态', 'Status') + '</dt><dd>' + statusText + '</dd></div>' +
          '<div><dt>' + t('监听地址与端口', 'Listen endpoint') + '</dt><dd class="v3-mono">' + esc(lanIp) + ':' + v3.sip.port + ' (UDP · u60.lan)</dd></div>' +
          '<div><dt>' + t('分机鉴权密钥', 'SIP secret') + '</dt><dd>' + maskedValue('sip_secret', v3.sip.secretMasked, v3.sip.secretMasked || '••••••••', 'SIP 密钥', 'SIP secret') + '</dd></div>' +
          '<div><dt>' + t('音频编码', 'Codecs') + '</dt><dd>G.711 PCMU / PCMA (8kHz)</dd></div>' +
        '</dl>' +
        '<p class="field-note">' + t('内置 u60-voiced UDP SIP 服务端（Digest-MD5，realm="u60.lan"）。可在局域网任意软电话（如 Linphone / MicroSIP / Zoiper）填写上述主机、分机账号与密钥即可完成 REGISTER 注册；插入支持 VoLTE/VoNR 语音的 SIM 卡后可双向呼出与接听来电。', 'Embedded u60-voiced UDP SIP UAS (Digest-MD5, realm="u60.lan"). Any LAN softphone (Linphone / MicroSIP / Zoiper) can register right away; insert a voice-enabled SIM to place and receive cellular calls.') + '</p>' +
        '<form class="task-form v3-top-sep" data-v3-form="sip" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-sip-ext">' + t('分机账号', 'Extension ID') + '</label><input id="v3-sip-ext" name="ext" type="text" value="' + esc(v3.sip.ext) + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-sip-pw">' + t('重置鉴权密钥', 'Reset SIP secret') + '</label><input id="v3-sip-pw" name="secret" type="password" placeholder="' + esc(t('留空保持不变', 'Leave blank to keep')) + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:sip_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('sip', () => sw + card);
    }

    function renderLanProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const l = live.lan || {};
      const leaseHr = parseInt(String(l.leasetime || '12h'), 10) || 12;
      const bound = (clients || []).filter(c => c.reserved);
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('LAN 网关、DHCP 地址池与 DoH 加密 DNS', 'LAN gateway, DHCP pool & encrypted DNS') + '</h2>' +
        '<form class="task-form" data-v3-form="lan-cfg" novalidate>' +
          '<div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-lan-ip">' + t('LAN IP 地址', 'LAN IP') + '</label><input id="v3-lan-ip" class="v3-mono" name="ipaddr" type="text" value="' + esc(l.ipaddr || '192.168.0.1') + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-lan-mask">' + t('子网掩码', 'Netmask') + '</label><input id="v3-lan-mask" class="v3-mono" name="netmask" type="text" value="' + esc(l.netmask || '255.255.255.0') + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-lan-start">' + t('DHCP 起始尾号', 'DHCP start') + '</label><input id="v3-lan-start" name="dhcp_start" type="number" min="2" max="250" value="' + Number(l.dhcp_start || 100) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-lan-limit">' + t('DHCP 分配数量', 'DHCP limit') + '</label><input id="v3-lan-limit" name="dhcp_limit" type="number" min="1" max="240" value="' + Number(l.dhcp_limit || 150) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-lan-lease">' + t('租约时长 (小时)', 'Lease (hours)') + '</label><input id="v3-lan-lease" name="lease_hours" type="number" min="1" max="168" value="' + leaseHr + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-lan-dns">' + t('上游 DNS', 'Upstream DNS') + '</label><input id="v3-lan-dns" class="v3-mono" name="dns_servers" type="text" value="' + esc(l.dns_servers || '223.5.5.5,119.29.29.29') + '"' + (edit ? '' : ' disabled') + '></div>' +
          '</div><label class="check-inline"><input type="checkbox" name="doh_enabled"' + (l.doh_active === true ? ' checked' : '') + ' disabled' + '><span>' + t('启用 DNS-over-HTTPS (DoH) 防劫持', 'Enable DNS-over-HTTPS (DoH)') + '</span></label>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:lan_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存 LAN 设置', 'Save LAN') + '</button></div></div></form></section>';
      const leasesCard = '<section class="panel glass content-surface task-content"><h2>' + t('DHCP 静态地址绑定摘要', 'Static DHCP leases') + '</h2>' +
        (bound.length ? '<div class="apn-list">' + bound.map(c => {
          const rawNm = String(c.note || c.name || '');
          const dispNm = (rawNm === 'USB-CDC-NCM 终端' || rawNm === 'USB-CDC-NCM Client') ? t('USB-CDC-NCM 终端', 'USB-CDC-NCM Client') : ((rawNm === '未知设备' || rawNm === '未知终端' || rawNm === 'Unknown client') ? t('未知设备', 'Unknown client') : rawNm);
          return '<div class="apn-item"><div><strong data-user>' + esc(dispNm) + '</strong><p class="v3-mono">' + esc((c.staticIp || c.ip) + ' · ' + c.mac) + '</p></div><button type="button" class="button" data-client="' + esc(c.id) + '">' + t('管理', 'Manage') + '</button></div>';
        }).join('') + '</div>' : '<p class="hint">' + t('可在「客户端」详情中为任意终端勾选固定 DHCP 绑定。', 'Bind static DHCP leases in any client detail sheet.') + '</p>') + '</section>';
      return pageWrap('lan', () => card + leasesCard);
    }

    function renderIpv6Production() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const iv = live.ipv6 || {};
      const clampedMss = v3.ipv6.mssClamping ? (v3.ipv6.mtu - 60) : null;
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用 IPv6 双栈协议', 'Enable IPv6 dual-stack') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:ipv6_on', on: v3.ipv6.enabled, label: t('启用 IPv6', 'Enable IPv6'), disabled: !edit, describedBy: 'fb-ipv6-on' }) + '</div><p class="feedback" id="fb-ipv6-on" data-feedback="v3:ipv6_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('TCP SYN MSS 自动钳制', 'TCP SYN MSS clamping') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:ipv6_mss', on: v3.ipv6.mssClamping, label: t('TCP MSS 钳制', 'MSS clamping'), disabled: !edit, describedBy: 'fb-ipv6-mss' }) + '</div><p class="feedback" id="fb-ipv6-mss" data-feedback="v3:ipv6_mss" aria-live="polite"></p></section>';
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('IPv6 实时地址状态与下游分配', 'Live IPv6 telemetry & downstream mode') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>WAN IPv6</dt><dd class="v3-mono">' + (v3.ipv6.enabled ? esc(v3.ipv6.wanAddr) : t('已停用', 'Disabled')) + '</dd></div>' +
          '<div><dt>' + t('LAN 前缀 / ULA', 'LAN / ULA prefix') + '</dt><dd class="v3-mono">' + esc(iv.lan_ipv6 || iv.ula_prefix || 'fd00::/48') + '</dd></div>' +
          '<div><dt>' + t('MTU / 钳制 MSS', 'MTU / Clamped MSS') + '</dt><dd class="v3-mono">' + v3.ipv6.mtu + ' / ' + (clampedMss !== null ? clampedMss : t('关闭', 'Off')) + '</dd></div>' +
        '</dl>' +
        '<form class="task-form v3-top-sep" data-v3-form="ipv6" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-ipv6-mode">' + t('下发模式', 'Mode') + '</label><select id="v3-ipv6-mode" name="mode"' + (edit ? '' : ' disabled') + '>' +
            [['pd', t('DHCPv6-PD 前缀委派', 'DHCPv6-PD')], ['relay', t('NDP 中继透传', 'NDP Relay')], ['passthrough', t('直接桥接透传', 'Passthrough')], ['disabled', t('停用', 'Disabled')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.ipv6.mode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') + '</select></div>' +
          '<div class="task-field"><label for="v3-ipv6-ra">' + t('RA 通告模式', 'RA mode') + '</label><select id="v3-ipv6-ra" name="ra"' + (edit ? '' : ' disabled') + '>' +
            [['server', t('服务端 (SLAAC)', 'Server (SLAAC)')], ['relay', t('中继模式', 'Relay')], ['disabled', t('关闭', 'Disabled')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.ipv6.raMode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') + '</select></div>' +
          '<div class="task-field"><label for="v3-ipv6-mtu">WAN MTU</label><input id="v3-ipv6-mtu" class="v3-mono" name="mtu" type="number" min="1280" max="1500" value="' + v3.ipv6.mtu + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:ipv6_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('ipv6', () => sw + card);
    }

    function renderMultiwanProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('多上行故障转移与 TTL/HopLimit 防检测改写', 'Multi-WAN priority & TTL/HL mangle') + '</h2>' +
        '<div class="switch-row"><div><strong>' + t('主上行恢复自动回切', 'Primary WAN auto-failback') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:mwan_restore', on: v3.multiwan.autoRestore, label: t('主线恢复回切', 'Auto-failback'), disabled: !edit, describedBy: 'fb-mw-rs' }) + '</div><p class="feedback" id="fb-mw-rs" data-feedback="v3:mwan_restore" aria-live="polite"></p>' +
        '<form class="task-form v3-top-sep" data-v3-form="multiwan" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-mw-pri">' + t('首选上行接口', 'Primary WAN') + '</label><select id="v3-mw-pri" name="primary"' + (edit ? '' : ' disabled') + '><option value="wisp"' + (v3.multiwan.primary === 'wisp' ? ' selected' : '') + '>Smart WISP</option><option value="cellular"' + (v3.multiwan.primary !== 'wisp' ? ' selected' : '') + '>5G Cellular</option></select></div>' +
          '<div class="task-field"><label for="v3-mw-ttl">' + t('出站 TTL 模式', 'Outbound TTL') + '</label><select id="v3-mw-ttl" data-v3-select="ttl_mode" name="ttl_mode"' + (edit ? '' : ' disabled') + '>' +
            [['off', t('系统默认（不改写）', 'Default (off)')], ['65', t('固定 TTL=65', 'Fixed TTL=65')], ['64', t('固定 TTL=64', 'Fixed TTL=64')], ['custom', t('自定义 TTL', 'Custom')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.multiwan.ttlMode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') + '</select></div>' +
          '<div class="task-field"><label for="v3-mw-cttl">' + t('自定义 TTL 值', 'Custom TTL') + '</label><input id="v3-mw-cttl" name="customTtl" type="number" min="1" max="255" value="' + v3.multiwan.customTtl + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:mwan_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('multiwan', () => card);
    }

    function renderFirewallProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const fw = live.firewall || {};
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('SYN Flood 防御', 'SYN flood protection') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:fw_syn', on: v3.firewall.synFlood, label: t('SYN Flood 防御', 'SYN flood'), disabled: !edit, describedBy: 'fb-fw-syn' }) + '</div><p class="feedback" id="fb-fw-syn" data-feedback="v3:fw_syn" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('WAN NAT 伪装 (Masquerade)', 'WAN Masquerade') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:fw_masq', on: fw.wan_masq !== false, label: t('WAN Masquerade', 'WAN Masquerade'), disabled: !edit, describedBy: 'fb-fw-masq' }) + '</div><p class="feedback" id="fb-fw-masq" data-feedback="v3:fw_masq" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('允许 WAN ICMP Ping', 'Allow WAN Ping') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:fw_ping', on: fw.wan_ping !== false, label: t('允许 WAN Ping', 'WAN Ping'), disabled: !edit, describedBy: 'fb-fw-ping' }) + '</div><p class="feedback" id="fb-fw-ping" data-feedback="v3:fw_ping" aria-live="polite"></p></section>';
      const rules = Array.isArray(v3.firewall.rules) ? v3.firewall.rules : [];
      const rulesCard = '<section class="panel glass content-surface task-content"><h2>' + t('自定义 WAN 入站策略规则', 'Custom WAN firewall rules') + '</h2>' +
        (rules.length ? '<div class="apn-list">' + rules.map(r =>
          '<div class="apn-item"><div><strong data-user>' + esc(r.name) + '</strong><p class="v3-mono">' + esc(String(r.proto || '').toUpperCase() + ' WAN:' + r.dport + ' → ' + r.target) + '</p></div>' +
          '<button type="button" class="text-button danger-text" data-v3-action="fw-rule-del" data-id="' + esc(r.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button></div>'
        ).join('') + '</div>' : '<p class="hint">' + t('暂无自定义 WAN 入站规则（默认拒绝未放行入站流量）。', 'No custom WAN rules (inbound dropped by default).') + '</p>') +
        '<form class="task-form v3-top-sep" data-v3-form="firewall-rule" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-fw-name">' + t('规则名称', 'Name') + '</label><input id="v3-fw-name" name="name" type="text" placeholder="Allow WireGuard"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-fw-proto">' + t('协议', 'Protocol') + '</label><select id="v3-fw-proto" name="proto"' + (edit ? '' : ' disabled') + '><option value="tcp">TCP</option><option value="udp">UDP</option><option value="tcp+udp">TCP+UDP</option></select></div>' +
          '<div class="task-field"><label for="v3-fw-port">' + t('目标端口', 'Port') + '</label><input id="v3-fw-port" name="dport" type="number" min="1" max="65535" value="51820"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-fw-act">' + t('动作', 'Action') + '</label><select id="v3-fw-act" name="target"' + (edit ? '' : ' disabled') + '><option value="ACCEPT">ACCEPT</option><option value="DROP">DROP</option><option value="REJECT">REJECT</option></select></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:fw_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加规则', 'Add rule') + '</button></div></div></form></section>';
      return pageWrap('firewall', () => sw + rulesCard);
    }

    function renderForwardProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const lanBase = String(live.lan?.ipaddr || '192.168.0.1').split('.').slice(0, 3).join('.');
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('UPnP 自动端口映射', 'UPnP automatic port mapping') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:upnp_on', on: v3.forward.upnpEnabled, label: 'UPnP', disabled: !edit, describedBy: 'fb-upnp-on' }) + '</div><p class="feedback" id="fb-upnp-on" data-feedback="v3:upnp_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('DMZ 主机暴露', 'DMZ host') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:dmz_on', on: v3.forward.dmzEnabled, label: 'DMZ', disabled: !edit, describedBy: 'fb-dmz-on' }) + '</div><p class="feedback" id="fb-dmz-on" data-feedback="v3:dmz_on" aria-live="polite"></p></section>';
      const upnp = Array.isArray(v3.forward.upnp) ? v3.forward.upnp : [];
      const dmzCard = '<section class="panel glass content-surface task-content">' +
        '<form class="task-form" data-v3-form="dmz-host" novalidate><h2>' + t('DMZ 目标与活动 UPnP 映射', 'DMZ host & UPnP leases') + '</h2>' +
          '<div class="task-field"><label for="v3-dmz-ip">DMZ IP</label><input id="v3-dmz-ip" class="v3-mono" name="dmzHost" type="text" value="' + esc(v3.forward.dmzHost) + '" placeholder="' + esc(lanBase + '.20') + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:dmz_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存 DMZ', 'Save DMZ') + '</button></div></div></form>' +
        '<div class="v3-top-sep"><h3>' + t('当前 UPnP 活动租约', 'Active UPnP leases') + '</h3>' +
          (upnp.length ? '<div class="apn-list">' + upnp.map(l => '<div class="apn-item"><div><strong data-user>' + esc(l.desc || 'UPnP') + '</strong><p class="v3-mono">' + esc(l.proto + ' ' + l.ext_port + ' → ' + l.int_ip + ':' + l.int_port) + '</p></div></div>').join('') + '</div>' : '<p class="hint">' + t('暂无活动 UPnP 映射。', 'No active UPnP leases.') + '</p>') +
        '</div></section>';
      const rules = Array.isArray(v3.forward.rules) ? v3.forward.rules : [];
      const pfCard = '<section class="panel glass content-surface task-content"><h2>' + t('端口转发规则（含端口冲突校验）', 'Port forwarding rules') + '</h2>' +
        (rules.length ? '<div class="apn-list">' + rules.map(r =>
          '<div class="apn-item"><div><strong data-user>' + esc(r.name) + '</strong><p class="v3-mono">' + esc(String(r.proto || '').toUpperCase() + ' WAN:' + (r.src_dport ?? r.extPort) + ' → ' + (r.dest_ip ?? r.intIp) + ':' + (r.dest_port ?? r.intPort)) + '</p></div>' +
          '<button type="button" class="text-button danger-text" data-v3-action="fwd-rule-del" data-id="' + esc(r.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button></div>'
        ).join('') + '</div>' : '<p class="hint">' + t('暂无端口转发规则。', 'No port forwarding rules.') + '</p>') +
        '<form class="task-form v3-top-sep" data-v3-form="port-forward" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-pf-name">' + t('规则名称', 'Name') + '</label><input id="v3-pf-name" name="name" type="text" placeholder="Web Service"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-pf-proto">' + t('协议', 'Protocol') + '</label><select id="v3-pf-proto" name="proto"' + (edit ? '' : ' disabled') + '><option value="tcp">TCP</option><option value="udp">UDP</option><option value="tcp+udp">TCP+UDP</option></select></div>' +
          '<div class="task-field"><label for="v3-pf-ext">' + t('外部端口', 'External port') + '</label><input id="v3-pf-ext" name="extPort" type="number" min="1" max="65535" value="8080"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-pf-int">' + t('内网 IP:端口', 'Internal IP:port') + '</label><input id="v3-pf-int" name="target" type="text" placeholder="' + esc(lanBase + '.20:8080') + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:pf_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加规则', 'Add rule') + '</button></div></div></form></section>';
      return pageWrap('forward', () => sw + dmzCard + pfCard);
    }

    function renderQosProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用 fq_codel 智能队列 (SQM)', 'Enable fq_codel SQM') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:qos_on', on: v3.qos.enabled, label: 'fq_codel', disabled: !edit, describedBy: 'fb-qos-on' }) + '</div><p class="feedback" id="fb-qos-on" data-feedback="v3:qos_on" aria-live="polite"></p>' +
        '<div class="switch-row"><div><strong>' + t('启用双向 ECN 显式拥塞通知', 'Bidirectional ECN') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:qos_ecn', on: v3.qos.ecn, label: 'ECN', disabled: !edit, describedBy: 'fb-qos-ecn' }) + '</div><p class="feedback" id="fb-qos-ecn" data-feedback="v3:qos_ecn" aria-live="polite"></p></section>';
      const form = '<section class="panel glass content-surface task-content">' +
        '<form class="task-form" data-v3-form="qos" novalidate><h2>' + t('上下行整形阈值', 'Bandwidth limits') + '</h2>' +
        '<div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-qos-dl">' + t('下行上限 (Mbps, 0=不限)', 'DL cap (Mbps)') + '</label><input id="v3-qos-dl" name="dl" type="number" min="0" max="2000" value="' + Number(v3.qos.dlMbps || 0) + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-qos-ul">' + t('上行上限 (Mbps, 0=不限)', 'UL cap (Mbps)') + '</label><input id="v3-qos-ul" name="ul" type="number" min="0" max="500" value="' + Number(v3.qos.ulMbps || 0) + '"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:qos_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('qos', () => sw + form);
    }

    function renderTasksProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const tasks = Array.isArray(live.tasks) ? live.tasks : [];
      const listCard = '<section class="panel glass content-surface task-content"><h2>' + t('定时任务列表（cron 持久化）', 'Scheduled tasks (cron)') + '</h2>' +
        (tasks.length ? '<div class="apn-list">' + tasks.map(tk =>
          '<div class="apn-item"><div><strong data-user>' + esc(tk.name || tk.kind) + ' <span class="v3-capsule' + (tk.enabled ? ' is-ok' : '') + '">' + (tk.enabled ? t('已启用', 'Active') : t('暂停', 'Paused')) + '</span></strong>' +
          '<p class="v3-mono">' + esc(tk.kind + ' @ ' + tk.time_hhmm + ' (' + tk.days + ')') + '</p></div>' +
          '<div class="v3-inline-actions"><button type="button" class="button" data-v3-action="task-toggle" data-id="' + esc(tk.id) + '"' + (edit ? '' : ' disabled') + '>' + (tk.enabled ? t('暂停', 'Pause') : t('启用', 'Enable')) + '</button>' +
          '<button type="button" class="text-button danger-text" data-v3-action="task-del" data-id="' + esc(tk.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button></div></div>'
        ).join('') + '</div>' : '<p class="hint">' + t('暂无定时任务。', 'No scheduled tasks.') + '</p>') +
        '<form class="task-form v3-top-sep" data-v3-form="task-add" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-tk-name">' + t('任务名称', 'Name') + '</label><input id="v3-tk-name" name="name" type="text" placeholder="Daily Time Sync"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-tk-kind">' + t('执行动作', 'Action') + '</label><select id="v3-tk-kind" name="kind"' + (edit ? '' : ' disabled') + '>' +
            [['time_sync', t('时钟同步', 'Time sync')], ['wifi_off', t('关闭 Wi-Fi', 'Wi-Fi off')], ['wifi_on', t('开启 Wi-Fi', 'Wi-Fi on')], ['modem_reset', t('重启基带网络', 'Modem reset')], ['reboot', t('安全重启 (>=15min 保护)', 'Safe reboot (>=15m uptime)')]].map(([k, l]) => '<option value="' + k + '">' + esc(l) + '</option>').join('') +
          '</select></div>' +
          '<div class="task-field"><label for="v3-tk-time">' + t('执行时间', 'Time') + '</label><input id="v3-tk-time" name="time_hhmm" type="time" value="04:00"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:tasks_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加定时任务', 'Add task') + '</button></div></div></form></section>';
      const guardCard = '<section class="panel glass content-surface task-content"><h2>' + t('防死循环重启熔断保护', 'Reboot-loop circuit breaker') + '</h2>' +
        '<p class="hint">' + t('所有定时重启命令自动前置开机时长检查 (CLOCK_MONOTONIC ≥ 900s)，杜绝短时循环重启。', 'All scheduled reboots enforce ≥900s uptime guard before execution.') + '</p></section>';
      return pageWrap('tasks', () => listCard + guardCard);
    }

    function renderRecoveryProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const rc = live.recovery || {};
      const sw = '<section class="panel glass content-surface switch-card">' +
        '<div class="switch-row"><div><strong>' + t('启用蜂窝链路自愈看门狗', 'Enable self-heal watchdog') + '</strong></div>' +
        ui.switchHtml({ key: 'v3:rec_wd', on: v3.recovery.watchdogEnabled, label: t('自愈看门狗', 'Watchdog'), disabled: !edit, describedBy: 'fb-rec-wd' }) + '</div><p class="feedback" id="fb-rec-wd" data-feedback="v3:rec_wd" aria-live="polite"></p></section>';
      const form = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><h2>' + t('健康探测目标与升级动作', 'Probes & escalation') + '</h2>' +
        '<button type="button" class="button" data-v3-action="rec-drill"' + (edit ? '' : ' disabled') + '>' + t('立即执行无损探测演练', 'Run non-destructive drill') + '</button></div>' +
        '<form class="task-form" data-v3-form="recovery" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-rec-int">' + t('探测间隔 (秒)', 'Interval (s)') + '</label><input id="v3-rec-int" name="interval" type="number" min="15" max="600" value="' + Number(rc.interval_sec || 60) + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-rec-tgt">' + t('探测目标 (逗号分隔)', 'Ping targets') + '</label><input id="v3-rec-tgt" class="v3-mono" name="targets" type="text" value="' + esc((rc.ping_targets || ['223.5.5.5', '119.29.29.29']).join(', ')) + '"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-rec-act">' + t('升级动作', 'Escalation') + '</label><select id="v3-rec-act" name="action"' + (edit ? '' : ' disabled') + '><option value="redial"' + (rc.action === 'redial' ? ' selected' : '') + '>' + t('仅重拨 QMI', 'Redial QMI') + '</option><option value="cfun"' + (rc.action === 'cfun' ? ' selected' : '') + '>' + t('MPSS 基带复位', 'Modem SSR') + '</option><option value="reboot"' + (rc.action === 'reboot' ? ' selected' : '') + '>' + t('允许整机重启', 'Allow reboot') + '</option></select></div>' +
        '</div>' +
        (v3.recovery.lastDrill ? '<pre class="v3-mini-pre v3-top-sep">' + esc(v3.recovery.lastDrill) + '</pre>' : '') +
        '<div class="task-form-footer"><p class="feedback" data-feedback="v3:rec_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';
      return pageWrap('recovery', () => sw + form);
    }

    function renderScreenProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const sc = live.screen || {};
      const previewCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('机身 320×480 屏幕实时镜像与联动控制', '320×480 device screen live preview & controls') + '</h2>' +
        '<div class="v3-screen-layout">' +
          '<iframe class="v3-screen-iframe" title="MU5250 320x480 Screen" src="./screen/?embed=1&v=b5a1bc95" width="320" height="480" loading="lazy"></iframe>' +
          '<div class="v3-screen-ctrl">' +
            '<div class="switch-row"><div><strong>' + t('双击屏幕唤醒 (DT2W)', 'Double-tap to wake') + '</strong></div>' +
            ui.switchHtml({ key: 'v3:scr_dt2w', on: sc.dt2w !== false, label: 'DT2W', disabled: !edit, describedBy: 'fb-scr-dt2w' }) + '</div><p class="feedback" id="fb-scr-dt2w" data-feedback="v3:scr_dt2w" aria-live="polite"></p>' +
            '<div class="switch-row"><div><strong>' + t('屏幕 PIN 锁', 'Screen PIN lock') + '</strong></div>' +
            ui.switchHtml({ key: 'v3:scr_pin', on: !!sc.lock_enabled, label: 'PIN Lock', disabled: !edit, describedBy: 'fb-scr-pin' }) + '</div><p class="feedback" id="fb-scr-pin" data-feedback="v3:scr_pin" aria-live="polite"></p>' +
            '<form class="task-form v3-top-sep" data-v3-form="screen-pin" novalidate>' +
              '<div class="task-field"><label for="v3-scr-br">' + t('背光亮度 (%)', 'Brightness (%)') + '</label><input id="v3-scr-br" name="brightness" type="number" min="5" max="100" value="' + Number(sc.brightness || 65) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-scr-to">' + t('息屏超时 (秒)', 'Timeout (s)') + '</label><input id="v3-scr-to" name="timeout_sec" type="number" min="15" max="600" value="' + Number(sc.timeout_sec || 120) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-scr-pin-val">' + t('4 位解锁 PIN（留空不改）', '4-digit PIN (blank keeps)') + '</label><input id="v3-scr-pin-val" name="pin" type="password" inputmode="numeric" maxlength="4" placeholder="' + (sc.pin_configured ? '••••' : t('请设 4 位 PIN', 'Set 4 digits')) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-form-footer"><p class="feedback" data-feedback="v3:scr_pin_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存屏幕参数', 'Save screen') + '</button></div></div></form>' +
          '</div></div></section>';
      return pageWrap('screen', () => previewCard);
    }

    function renderUpdateProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const ota = live.ota || {};
      const mirrors = Array.isArray(v3.ota.mirrorSpeeds) ? v3.ota.mirrorSpeeds : [];
      const ch = ota.channel || 'gateway';
      const boundText = ota.device_bound === true ? t('已绑定设备密钥', 'Device Key Bound') : t('未绑定', 'Unbound');
      const fpText = ota.device_fp_short ? String(ota.device_fp_short) : t('未绑定', 'Unbound');
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('双版本原子签名 OTA 状态与源测速', 'Dual-version OTA state & mirror benchmark') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('当前活动版本', 'Current version') + '</dt><dd class="v3-mono">' + esc(ota.current_version || live.boot.customVersion) + '</dd></div>' +
          '<div><dt>' + t('A/B 版本目录', 'Version dirs') + '</dt><dd class="v3-mono">A=' + (ota.has_a ? 'OK' : '—') + ' · B=' + (ota.has_b ? 'OK' : '—') + '</dd></div>' +
          '<div><dt>' + t('在线更新通道', 'Channel') + '</dt><dd class="v3-mono">' + esc(ch + (ota.gateway_url ? (' · ' + ota.gateway_url) : '')) + '</dd></div>' +
          '<div><dt>' + t('设备密钥绑定', 'Device key binding') + '</dt><dd class="v3-mono">' + esc(boundText + (ota.device_fp_short ? (' · ' + fpText) : '')) + '</dd></div>' +
          '<div><dt>' + t('签名校验引擎', 'Signature engine') + '</dt><dd>' + t('ECDSA P-256 + SHA-256 原子切换就绪', 'ECDSA P-256 + SHA-256 atomic staging ready') + '</dd></div>' +
        '</dl>' +
        '<div class="v3-inline-actions v3-top-sep">' +
          '<button type="button" class="button" data-v3-action="ota-check"' + (edit ? '' : ' disabled') + '>' + t('检查版本状态', 'Check status') + '</button>' +
          '<button type="button" class="button" data-v3-action="ota-mirror-test"' + (edit ? '' : ' disabled') + '>' + t('测速上游镜像', 'Test mirrors') + '</button>' +
        '</div>' +
        (mirrors.length ? '<div class="apn-list v3-top-sep">' + mirrors.map(m => '<div class="apn-item"><strong class="v3-mono">' + esc(m.url) + '</strong><span class="v3-mono">' + (m.reachable ? (m.latency_ms + ' ms') : 'Timeout') + '</span></div>').join('') + '</div>' : '') +
        '<p class="feedback" data-feedback="v3:ota_rb" aria-live="polite"></p></section>';
      return pageWrap('update', () => card);
    }

    function renderBackupProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('配置导出、JSON 恢复与电源控制', 'Config backup/restore & device power') + '</h2>' +
        '<p class="hint">' + t('导出内容包含 /srv/pinn-runtime/state 与 UCI 核心网络配置，已排除私钥与口令。', 'Exports state and UCI configs without private keys or shadow hashes.') + '</p>' +
        '<div class="v3-inline-actions v3-top-sep">' +
          '<button type="button" class="button primary" data-v3-action="backup-export">' + t('导出配置备份 JSON', 'Export backup JSON') + '</button>' +
          '<label class="button">' + t('选择备份文件恢复', 'Restore from JSON') + '<input type="file" accept=".json,application/json" data-v3-backup-file hidden' + (edit ? '' : ' disabled') + '></label>' +
          '<button type="button" class="button" data-v3-action="device-reboot"' + (edit ? '' : ' disabled') + '>' + t('重启路由器', 'Reboot') + '</button>' +
          '<button type="button" class="button danger-outline" data-v3-action="device-poweroff"' + (edit ? '' : ' disabled') + '>' + t('安全关机', 'Power off') + '</button>' +
        '</div><p class="feedback" data-feedback="v3:power_act" aria-live="polite"></p></section>';
      return pageWrap('backup', () => card);
    }

    function renderStoreProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const pkgs = Array.isArray(live.apk.packages) ? live.apk.packages : [];
      const card = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('插件商店与 aarch64 APK 检索', 'Plugin store & APK package search') + '</h2>' +
        '<p class="hint">' + t('支持本机已装 APK、OpenWrt 国内高速镜像库检索与本地 .apk 签名安装。', 'Supports local APK inspection, OpenWrt CN mirror search, and signed installs.') + '</p></div>' +
        '<button type="button" class="button" data-v3-action="apk-sync-index"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('刷新本地索引', 'Sync index') + '</button></div>' +
        '<div class="terminal-line v3-top-sep"><input id="v3-store-q" type="search" value="' + esc(live.apk.query || '') + '" placeholder="' + esc(t('按包名或描述搜索，例如 dnsmasq / luci / voice…', 'Search package name or description…')) + '"><button type="button" class="button primary" data-v3-action="apk-search-btn">' + t('检索', 'Search') + '</button></div>' +
        '<div class="apn-list v3-top-sep">' + (pkgs.length ? pkgs.map(p =>
          '<div class="apn-item"><div><strong class="v3-mono">' + esc(p.name) + '</strong> <small class="v3-mono">' + esc(p.version || '') + '</small> ' +
          '<span class="v3-capsule' + (p.installed ? ' is-ok' : '') + '">' + (p.installed ? t('已安装', 'Installed') : t('可安装', 'Available')) + '</span>' +
          '<p class="hint">' + esc(p.description || '') + '</p></div></div>'
        ).join('') : '<p class="hint">' + t('没有匹配的软件包记录。', 'No matching packages.') + '</p>') + '</div>' +
        '<p class="feedback" data-feedback="v3:apk_mirror" aria-live="polite"></p></section>';
      return pageWrap('store', () => card);
    }

    function renderSourcesProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const as = live.apkSources || {};
      const mirrors = [
        ['OpenWrt Official', 'https://downloads.openwrt.org'],
        ['Tsinghua TUNA', 'https://mirrors.tuna.tsinghua.edu.cn/openwrt'],
        ['USTC Mirror', 'https://mirrors.ustc.edu.cn/openwrt'],
        ['Aliyun Mirror', 'https://mirrors.aliyun.com/openwrt']
      ];
      const lat = Array.isArray(v3.plugins.apkLatencies) ? v3.plugins.apkLatencies : [];
      const card = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('APK 软件源镜像与内核锁验证', 'APK feed mirrors & kernel-lock check') + '</h2>' +
        '<p class="v3-mono">' + esc(as.mirror || v3.plugins.apkMirror) + '</p></div>' +
        '<div class="v3-inline-actions"><button type="button" class="button" data-v3-action="apk-mirror-speed"' + (edit ? '' : ' disabled') + '>' + t('镜像测速', 'Speedtest mirrors') + '</button>' +
        '<button type="button" class="button primary" data-v3-action="test-kernel-lock"' + (edit ? '' : ' disabled') + '>' + t('验证 mu5250-kernel-lock', 'Verify kernel-lock') + '</button></div></div>' +
        '<div class="apn-list v3-top-sep">' + mirrors.map(([nm, url]) =>
          '<div class="apn-item"><div><strong>' + esc(nm) + (as.mirror === url ? ' <span class="v3-capsule is-ok">' + t('当前源', 'Active') + '</span>' : '') + '</strong><p class="v3-mono">' + esc(url) + '</p></div>' +
          '<button type="button" class="button" data-v3-action="apk-use-mirror" data-mirror="' + esc(url) + '"' + (edit ? '' : ' disabled') + '>' + t('切换使用', 'Use') + '</button></div>'
        ).join('') + '</div>' +
        (lat.length ? '<div class="apn-list v3-top-sep">' + lat.map(l => '<div class="apn-item"><strong class="v3-mono">' + esc(l.name || l.url) + '</strong><span class="v3-mono">' + (l.reachable ? (l.latency_ms + ' ms') : 'Unreachable') + '</span></div>').join('') + '</div>' : '') +
        (v3.plugins.kernelLockLog ? '<pre class="v3-mini-pre v3-top-sep">' + esc(v3.plugins.kernelLockLog) + '</pre>' : '') +
        '<p class="feedback" data-feedback="v3:apk_mirror" aria-live="polite"></p></section>';
      return pageWrap('sources', () => card);
    }

    function renderAppearanceProduction() {
      const card = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('正交三轴外观与语言偏好（实时持久化）', 'Orthogonal appearance & language settings') + '</h2>' +
        '<div class="task-field-grid">' +
          '<div class="task-field"><label>' + t('明暗主题', 'Theme') + '</label><div class="segmented"><button type="button" data-v3-action="pref-theme" data-theme="light" aria-pressed="' + (state.theme === 'light') + '">Light</button><button type="button" data-v3-action="pref-theme" data-theme="dark" aria-pressed="' + (state.theme === 'dark') + '">Dark</button></div></div>' +
          '<div class="task-field"><label>' + t('表面材质', 'Material') + '</label><div class="segmented"><button type="button" data-v3-action="pref-material" data-mat="A" aria-pressed="' + (state.material === 'A') + '">A 磨砂</button><button type="button" data-v3-action="pref-material" data-mat="B" aria-pressed="' + (state.material === 'B') + '">B 通透</button><button type="button" data-v3-action="pref-material" data-mat="C" aria-pressed="' + (state.material === 'C') + '">C 纯净</button></div></div>' +
          '<div class="task-field"><label>' + t('界面语言', 'Language') + '</label><div class="segmented"><button type="button" data-v3-action="pref-locale" data-loc="zh-CN" aria-pressed="' + (state.locale === 'zh-CN') + '">简体中文</button><button type="button" data-v3-action="pref-locale" data-loc="en" aria-pressed="' + (state.locale === 'en') + '">English</button></div></div>' +
        '</div></section>';
      return pageWrap('appearance', () => card);
    }

    function renderAccountProduction() {
      const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
      const keys = Array.isArray(v3.account.sshKeys) ? v3.account.sshKeys : [];
      const hk = live.account.hostKeys || {};
      const pwCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('唯一管理员 root 口令修改 ($6$ SHA-512)', 'Root password ($6$ SHA-512)') + '</h2>' +
        '<form class="task-form" data-v3-form="root-password" novalidate><div class="task-field-grid">' +
          '<div class="task-field"><label for="v3-pw-cur">' + t('当前口令', 'Current password') + '</label><input id="v3-pw-cur" name="cur" type="password" autocomplete="current-password"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-pw-next">' + t('新口令 (≥8位)', 'New password (≥8)') + '</label><input id="v3-pw-next" name="next" type="password" autocomplete="new-password"' + (edit ? '' : ' disabled') + '></div>' +
          '<div class="task-field"><label for="v3-pw-cfm">' + t('确认新口令', 'Confirm new password') + '</label><input id="v3-pw-cfm" name="confirm" type="password" autocomplete="new-password"' + (edit ? '' : ' disabled') + '></div>' +
        '</div><div class="task-form-footer"><p class="feedback" data-feedback="v3:root_pw" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('修改 root 口令', 'Update root password') + '</button></div></div></form></section>';
      const sshCard = '<section class="panel glass content-surface task-content">' +
        '<h2>' + t('SSH 公钥、端口与双 Dropbear 主机指纹', 'SSH keys, port & dual host fingerprints') + '</h2>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + t('主 SSH :22 主机指纹', 'Primary SSH :22') + '</dt><dd class="v3-mono">' + esc(hk.ssh22 || '—') + '</dd></div>' +
          '<div><dt>' + t('救援 SSH :2222 主机指纹', 'Rescue SSH :2222') + '</dt><dd class="v3-mono">' + esc(hk.rescue2222 || '—') + '</dd></div>' +
        '</dl>' +
        '<div class="apn-list v3-top-sep">' + (keys.length ? keys.map(k =>
          '<div class="apn-item"><div><strong class="v3-mono">' + esc(k.key_type + ' ' + k.fingerprint_hint) + (k.is_rescue ? ' <span class="v3-capsule is-ok">' + t('救援密钥锁定保护', 'Rescue protected') + '</span>' : '') + '</strong>' +
          '<p data-user>' + esc(k.comment || 'root') + '</p></div>' +
          '<button type="button" class="text-button danger-text" data-v3-action="ssh-key-del" data-id="' + esc(k.index ?? k.id) + '"' + (!edit || k.is_rescue ? ' disabled' : '') + '>' + (k.is_rescue ? t('受保护', 'Protected') : t('移除', 'Remove')) + '</button></div>'
        ).join('') : '<p class="hint">' + t('暂无已授权 SSH 公钥。', 'No authorized SSH keys.') + '</p>') + '</div>' +
        '<form class="task-form v3-top-sep" data-v3-form="ssh-key-add" novalidate><div class="task-field"><label for="v3-ssh-pub">' + t('新增 SSH 公钥', 'Add SSH public key') + '</label><input id="v3-ssh-pub" class="v3-mono" name="pubkey" type="text" placeholder="ssh-ed25519 AAAA..."' + (edit ? '' : ' disabled') + '></div>' +
        '<div class="task-form-footer"><p class="feedback" data-feedback="v3:ssh_key" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加公钥', 'Add key') + '</button></div></div></form></section>';
      return pageWrap('account', () => pwCard + sshCard);
    }

    function renderClientsProduction() {
      return pageWrap('clients', () => {
        const cv = v3.clientsView || { filter: 'all', query: '' };
        const filterBtns = [
          ['all', t('全部', 'All')],
          ['online', t('在线', 'Online')],
          ['offline', t('历史离线', 'Offline')],
          ['proxy', t('走代理', 'Proxied')]
        ].map(([k, lbl]) => '<button type="button" data-client-filter="' + k + '" aria-pressed="' + (cv.filter === k) + '">' + lbl + '</button>').join('');
        const list = deps.clientRows ? deps.clientRows({ filter: cv.filter, query: cv.query }) : '';
        return '<section class="panel glass content-surface task-content">' +
          '<header class="panel-header"><h2>' + t('已连终端与流控清单', 'Connected clients & traffic control') + '</h2>' +
            '<div class="segmented" role="group" aria-label="' + t('终端筛选', 'Client filter') + '">' + filterBtns + '</div></header>' +
          '<div class="v3-client-search"><label for="v3-client-q" class="sr-only">' + t('搜索终端', 'Search clients') + '</label>' +
            '<input id="v3-client-q" type="search" placeholder="' + esc(t('按设备名称、IP、MAC 或接入介质搜索…', 'Filter by name, IP, MAC or medium…')) + '" value="' + esc(cv.query || '') + '"></div>' +
          '<div class="client-list client-task-list">' + (list || '<p class="task-empty">' + t('没有匹配的终端记录。', 'No matching clients.') + '</p>') + '</div>' +
          '</section>';
      });
    }

    function renderAccessProduction() {
      return pageWrap('access', () => {
        const edit = ['normal', 'empty'].includes(state.status) && !state.loading;
        const mode = accessLists.mode === 'allow' ? 'allow' : 'deny';
        const rows = (accessLists.rows && Array.isArray(accessLists.rows[mode])) ? accessLists.rows[mode] : [];
        const items = rows.length ? rows.map(row => {
          const client = (clients || []).find(c => c.targetId === row.target || (row.mac && c.mac && c.mac.toLowerCase() === row.mac.toLowerCase()));
          const detail = client ? (client.ip + (client.online ? '' : (' · ' + t('离线', 'Offline')))) : (row.mac ? (row.online ? t('已接入', 'Connected') : t('尚未接入', 'Not connected yet')) : t('地址未知', 'Address unavailable'));
          return '<div class="apn-item"><div><strong data-user>' + esc(row.name || client?.name || row.mac || '—') + '</strong><p data-user>' + esc(row.mac ? (row.mac + ' · ' + detail) : detail) + '</p></div>' +
            '<button type="button" class="button" data-product="access-remove" data-id="' + esc(row.id) + '"' + (edit ? '' : ' disabled') + '>' + t('移除', 'Remove') + '</button></div>';
        }).join('') : '<p class="task-empty">' + (mode === 'deny' ? t('黑名单为空，所有终端都可以访问。', 'The blocklist is empty; every client has access.') : t('白名单为空，当前尚未下发拦截规则（添加至少 1 台设备后将仅放行名单内终端）。', 'The allowlist is empty; no MAC block rule is active until at least one client is added.')) + '</p>';
        const listName = mode === 'deny' ? t('黑名单', 'Blocklist') : t('白名单', 'Allowlist');
        const rule = mode === 'deny'
          ? t('当前生效：黑名单 · 列出的终端无法访问网络', 'Active: blocklist · listed clients cannot reach the network')
          : t('当前生效：白名单 · 只有列出的终端可以访问网络', 'Active: allowlist · only listed clients can reach the network');
        return '<section class="panel glass content-surface task-content apn-section">' +
          '<div class="apn-section-head"><div><h2>' + t('接入过滤（Wi-Fi）', 'Wi-Fi access filter') + '</h2><p>' + rule + '</p></div></div>' +
          '<div class="mode-row"><div><strong>' + t('名单模式', 'List mode') + '</strong><p class="hint">' + t('默认黑名单；切到白名单后，当前已接入的终端会自动纳入。', 'Blocklist by default; switching to the allowlist adds the clients connected now.') + '</p></div>' +
          '<div class="segmented" role="group" aria-label="' + t('名单模式', 'List mode') + '">' +
            '<button type="button" data-product="access-mode" data-mode="deny" aria-pressed="' + (mode === 'deny') + '"' + (edit ? '' : ' disabled') + '>' + t('黑名单', 'Blocklist') + '</button>' +
            '<button type="button" data-product="access-mode" data-mode="allow" aria-pressed="' + (mode === 'allow') + '"' + (edit ? '' : ' disabled') + '>' + t('白名单', 'Allowlist') + '</button>' +
          '</div></div>' +
          '<p class="feedback" data-feedback="access:mode" aria-live="polite"></p>' +
          '<div class="apn-list-head"><h3>' + listName + ' · ' + rows.length + '</h3><button type="button" class="button" data-product="access-new"' + (edit ? '' : ' disabled') + '>' + t('新增', 'Add') + '</button></div>' +
          '<div class="apn-list">' + items + '</div></section>';
      });
    }

    const SCENE_RENDERERS = {
      clients: renderClientsProduction,
      access: renderAccessProduction,
      cellular: renderCellularProduction,
      sim: renderSimProduction,
      usage: renderUsageProduction,
      tuning: renderTuningProduction,
      neighbors: renderNeighborsProduction,
      relay: renderRelayProduction,
      sms: renderSmsProduction,
      calls: renderCallsProduction,
      voicemail: renderVoicemailProduction,
      forwarding: renderForwardingProduction,
      sip: renderSipProduction,
      lan: renderLanProduction,
      ipv6: renderIpv6Production,
      multiwan: renderMultiwanProduction,
      firewall: renderFirewallProduction,
      forward: renderForwardProduction,
      qos: renderQosProduction,
      tasks: renderTasksProduction,
      recovery: renderRecoveryProduction,
      power: renderPowerProduction,
      usb: renderUsbProduction,
      performance: renderPerformanceProduction,
      screen: renderScreenProduction,
      boot: renderBootProduction,
      update: renderUpdateProduction,
      backup: renderBackupProduction,
      diagnostics: renderDiagnosticsProduction,
      store: renderStoreProduction,
      installed: renderInstalledProduction,
      sources: renderSourcesProduction,
      appearance: renderAppearanceProduction,
      account: renderAccountProduction
    };

    function renderScene(scene) {
      if (pagesAdv?.hasScene(scene)) return pagesAdv.render(scene);
      if (pagesSys?.hasScene(scene)) return pagesSys.render(scene);
      return SCENE_RENDERERS[scene] ? SCENE_RENDERERS[scene]() : '';
    }

    // Wrap v3-views & product strips cleanly
    function installRendererHooks() {
      const v3Mod = products.v3;
      if (!v3Mod.renderOrig) {
        v3Mod.renderOrig = v3Mod.render;
      }
      v3Mod.topbarConclusion = topbarConclusionProduction;
      v3Mod.conclusionStrip = conclusionStripProduction;
      v3Mod.overviewPluginStrip = overviewPluginStripProduction;
      v3Mod.render = scene => {
        if (pagesAdv?.hasScene(scene)) return pagesAdv.render(scene);
        if (pagesSys?.hasScene(scene)) return pagesSys.render(scene);
        return SCENE_RENDERERS[scene] ? SCENE_RENDERERS[scene]() : v3Mod.renderOrig(scene);
      };
    }

    function pollNbrSweep(announceDone = true) {
      clearTimeout(nbrSweepTimer);
      nbrSweepTimer = setTimeout(async () => {
        nbrSweepTimer = null;
        if (state.scene !== 'neighbors' && !v3.neighbors.scanning) return;
        const nr = await api.get('neighbors');
        if (nr.ok && nr.data) {
          applyBootstrapBundle({ neighbors: nr.data });
          if (nr.data.sweeping) {
            if (state.scene === 'neighbors') refresh();
            pollNbrSweep(announceDone);
          } else {
            v3.neighbors.scanning = false;
            live.nbrSweepStatus = { ...(nr.data.sweep_status || live.nbrSweepStatus || {}), phase: 'completed', finished_at: new Date().toTimeString().slice(0, 8) };
            if (state.scene === 'neighbors') {
              refresh();
              if (announceDone) ui.feedback('v3:neighbors', 'ok', t('多频段深度扫频已完成，邻区列表已更新', 'Full-band neighbor sweep completed'));
            }
          }
        } else {
          v3.neighbors.scanning = false;
          if (state.scene === 'neighbors') {
            refresh();
            ui.feedback('v3:neighbors', 'fail', nr.error || 'neighbors_poll_failed');
          }
        }
      }, 1500);
    }

    // ---- Real Backend Action Dispatchers ----
    async function handleSwitch(key, el) {
      if (pagesSys?.ownsSwitch(key)) {
        return pagesSys.handleSwitch(key);
      }
      if (pagesAdv && (
        key.startsWith('lan:') ||
        key.startsWith('row:tasks:') ||
        ['v3:ipv6_on', 'v3:ipv6_mss', 'v3:mwan_restore', 'v3:fw_syn', 'v3:fw_inv', 'v3:fw_icmp6', 'v3:fw_masq', 'v3:fw_ping', 'v3:upnp_on', 'v3:dmz_on', 'v3:qos_on', 'v3:qos_ecn', 'v3:rec_wd', 'v3:rec_ssr'].includes(key)
      )) {
        return pagesAdv.handleSwitch(key, el);
      }
      const map = {
        'v3:cell_data': {
          get: () => v3.cellular.dataEnabled,
          set: val => { v3.cellular.dataEnabled = val; },
          label: t('移动数据', 'Mobile data'),
          call: val => api.post('data_toggle', { enabled: val })
        },
        'v3:cell_roam': {
          get: () => v3.cellular.roaming,
          set: val => { v3.cellular.roaming = val; },
          label: t('数据漫游', 'Data roaming'),
          call: val => api.post('roaming_set', { data_roaming: val })
        },
        'v3:sim_failover': {
          get: () => v3.sim.autoFailover,
          set: val => { v3.sim.autoFailover = val; },
          label: t('断网故障自动切卡', 'Failover auto-switch'),
          call: val => api.post('sim_policy_set', { auto_failover: val })
        },
        'v3:sim_quota': {
          get: () => v3.sim.autoQuotaSwitch,
          set: val => { v3.sim.autoQuotaSwitch = val; },
          label: t('月流量到量自动切卡', 'Monthly quota auto-switch'),
          call: val => api.post('sim_policy_set', { quota_switch: val })
        },
        'v3:sim_sched': {
          get: () => v3.sim.scheduledSwitch,
          set: val => { v3.sim.scheduledSwitch = val; },
          label: t('定时分时段切卡', 'Scheduled SIM switch'),
          call: val => api.post('sim_policy_set', { scheduled: val, day_time: v3.sim.daySwitchTime, night_time: v3.sim.nightSwitchTime })
        },
        'v3:usage_on': {
          get: () => v3.usage.enabled,
          set: val => { v3.usage.enabled = val; },
          label: t('月度流量配额统计', 'Monthly quota tracking'),
          call: val => api.post('traffic_set', { enabled: val })
        },
        'v3:usage_cut': {
          get: () => v3.usage.autoCut,
          set: val => { v3.usage.autoCut = val; },
          label: t('达到套餐上限自动保护断网', 'Pause data at quota limit'),
          call: val => api.post('traffic_set', { auto_cut: val })
        },
        'v3:hst_enhance': {
          get: () => v3.tuning.hstEnhance,
          set: val => { v3.tuning.hstEnhance = val; },
          label: t('高铁与高速出行主动增强', 'Active HST boost'),
          call: val => api.post('hst_set', { enabled: val })
        },
        'v3:wisp_on': {
          get: () => v3.wisp.enabled,
          set: val => { v3.wisp.enabled = val; },
          label: t('无线中继 Smart WISP', 'Smart WISP'),
          call: val => api.post('repeater_toggle', { enabled: val })
        },
        'v3:wisp_fb': {
          get: () => v3.wisp.autoFallback5g,
          set: val => { v3.wisp.autoFallback5g = val; },
          label: t('上游断外网自动回退 5G', 'Auto-fallback to 5G'),
          call: val => api.post('repeater_set', { auto_fallback_5g: val })
        },
        'v3:sms_clean': {
          get: () => v3.sms.smartClean,
          set: val => { v3.sms.smartClean = val; },
          label: t('满额保未读智能清理', 'Smart SMS cleanup'),
          call: val => api.post('sms_policy_set', { smart_clean: val })
        },
        'v3:iot_data_only': {
          get: () => v3.calls.iotDataOnly,
          set: val => { v3.calls.iotDataOnly = val; },
          label: t('纯流量物联卡兼容模式', 'IoT data-only mode'),
          call: val => api.post('voice_set', { iot_data_only: val }, { noReconcile: true, timeoutMs: 20000 })
        },
        'v3:vm_on': {
          get: () => v3.voicemail.autoAnswer,
          set: val => { v3.voicemail.autoAnswer = val; },
          label: t('自动转入语音留言箱', 'Auto-answer voicemail'),
          call: val => api.post('voice_set', { voicemail_auto_answer: val })
        },
        'v3:vm_greet': {
          get: () => v3.voicemail.customGreeting,
          set: val => { v3.voicemail.customGreeting = val; },
          label: t('播放自定义问候语', 'Custom greeting'),
          call: val => api.post('voice_set', { custom_greeting: val })
        },
        'v3:fwd_on': {
          get: () => v3.forwarding.enabled,
          set: val => { v3.forwarding.enabled = val; },
          label: t('消息与健康告警推送', 'Push forwarding'),
          call: val => api.post('bark_set', { enabled: val })
        },
        'v3:sip_on': {
          get: () => v3.sip.enabled,
          set: val => { v3.sip.enabled = val; },
          label: t('标准 SIP 分机服务', 'SIP server'),
          validate: val => {
            if (val && !v3.sip.secretMasked) {
              return t('启用 SIP 分机前请先设置非空鉴权密钥', 'Set a non-empty SIP secret before enabling SIP');
            }
            return '';
          },
          call: val => api.post('sip_set', { enabled: val })
        },
        'v3:ipv6_on': {
          get: () => v3.ipv6.enabled,
          set: val => { v3.ipv6.enabled = val; },
          label: t('IPv6 双栈协议', 'IPv6 dual-stack'),
          call: val => api.post('ipv6_set', { enabled: val })
        },
        'v3:ipv6_mss': {
          get: () => v3.ipv6.mssClamping,
          set: val => { v3.ipv6.mssClamping = val; },
          label: t('TCP MSS 自动钳制', 'TCP MSS clamping'),
          call: val => api.post('ipv6_set', { mss_clamp: val })
        },
        'v3:fw_masq': {
          get: () => live.firewall.wan_masq !== false,
          set: val => { live.firewall.wan_masq = val; },
          label: t('WAN Masquerade', 'WAN Masquerade'),
          call: val => api.post('firewall_set', { wan_masq: val })
        },
        'v3:fw_ping': {
          get: () => live.firewall.wan_ping !== false,
          set: val => { live.firewall.wan_ping = val; },
          label: t('WAN Ping', 'WAN Ping'),
          call: val => api.post('firewall_set', { wan_ping: val })
        },
        'v3:mwan_restore': {
          get: () => v3.multiwan.autoRestore,
          set: val => { v3.multiwan.autoRestore = val; },
          label: t('主线路恢复自动回切', 'Primary WAN failback'),
          call: val => api.post('multiwan_set', { auto_restore: val })
        },
        'v3:fw_syn': {
          get: () => v3.firewall.synFlood,
          set: val => { v3.firewall.synFlood = val; },
          label: t('SYN Flood 洪水防御', 'SYN flood protection'),
          call: val => api.post('firewall_set', { syn_flood: val })
        },
        'v3:fw_inv': {
          get: () => v3.firewall.dropInvalid,
          set: val => { v3.firewall.dropInvalid = val; },
          label: t('丢弃无效连接状态包', 'Drop invalid packets'),
          call: val => api.post('firewall_set', { drop_invalid: val })
        },
        'v3:fw_icmp6': {
          get: () => v3.firewall.allowIcmpv6,
          set: val => { v3.firewall.allowIcmpv6 = val; },
          label: t('允许 WAN 侧 ICMPv6 协商', 'Allow WAN ICMPv6 ND/PMTU'),
          call: val => api.post('firewall_set', { allow_icmpv6: val })
        },
        'v3:upnp_on': {
          get: () => v3.forward.upnpEnabled,
          set: val => { v3.forward.upnpEnabled = val; },
          label: t('UPnP 自动端口映射', 'UPnP'),
          call: val => api.post('firewall_set', { upnp_enabled: val })
        },
        'v3:dmz_on': {
          get: () => v3.forward.dmzEnabled,
          set: val => { v3.forward.dmzEnabled = val; },
          label: t('DMZ 主机暴露', 'DMZ host'),
          notice: on => ({
            title: on ? t('开启 DMZ 主机暴露？', 'Enable DMZ host?') : t('关闭 DMZ 主机暴露？', 'Disable DMZ host?'),
            body: '<p>' + t('开启后所有未命中端口转发规则的入站流量都将转发至 ', 'Unmatched inbound WAN connections will be forwarded to ') + esc(v3.forward.dmzHost || 'LAN') + '</p>'
          }),
          call: val => api.post('firewall_set', { dmz_enabled: val, dmz_ip: v3.forward.dmzHost })
        },
        'v3:qos_on': {
          get: () => v3.qos.enabled,
          set: val => { v3.qos.enabled = val; },
          label: t('fq_codel 智能队列', 'fq_codel SQM'),
          call: val => api.post('qos_set', { enabled: val })
        },
        'v3:qos_ecn': {
          get: () => v3.qos.ecn,
          set: val => { v3.qos.ecn = val; },
          label: t('双向 ECN', 'Bidirectional ECN'),
          call: val => api.post('qos_set', { ecn: val })
        },
        'v3:rec_wd': {
          get: () => v3.recovery.watchdogEnabled,
          set: val => { v3.recovery.watchdogEnabled = val; },
          label: t('蜂窝自愈看门狗', 'Self-heal watchdog'),
          call: val => api.post('recovery_set', { watchdog_enabled: val })
        },
        'v3:rec_ssr': {
          get: () => v3.recovery.ssrEnabled,
          set: val => { v3.recovery.ssrEnabled = val; },
          label: t('MPSS 基带独立热复位', 'MPSS SSR hot-reset'),
          call: val => api.post('recovery_set', { ssr_enabled: val })
        },
        'v3:power_bypass': {
          get: () => Boolean(live.forceBypassNow),
          set: (val, data) => {
            if (data) applyPowerPayload(data);
            else {
              live.forceBypassNow = Boolean(val);
              live.wantBypass = Boolean(val);
              live.bypassVerified = Boolean(val);
              v3.power.forceBypassNow = Boolean(val);
              v3.bypassActive = Boolean(val);
            }
            products.v3.syncScreenFrame();
          },
          label: t('真零流旁路直供', 'Zero-current bypass'),
          call: val => api.post('power_set', {
            force_bypass_now: val,
            force_bypass: val,
            mode: ['full', 'custom', 'storage', 'slow'].includes(v3.power.mode) ? v3.power.mode : 'custom',
            stop_pct: v3.power.stopPct,
            limit_pct: v3.power.stopPct,
            hysteresis_pct: 5
          })
        },
        'v3:usb_drawer': {
          get: () => v3.usb.plugDrawer,
          set: val => { v3.usb.plugDrawer = val; products.v3.syncScreenFrame(); },
          label: t('插线弹小屏角色抽屉', 'USB plug-in drawer'),
          call: val => api.post('usb_set', { plug_drawer: val })
        },
        'v3:scr_pin': {
          get: () => !!(live.screen.lock_enabled ?? v3.screen.pinEnabled),
          set: (val, data) => {
            live.screen.lock_enabled = val;
            v3.screen.pinEnabled = val;
            const nextRev = Number(data?.config_rev || api?.getRev?.() || 0);
            if (nextRev >= 1) {
              live.screen.config_rev = nextRev;
              sectionCacheRev.set('screen', nextRev);
              pagesSys?.applyState?.({ screen: { ...live.screen, config_rev: nextRev }, config_rev: nextRev });
            }
            syncScreenFrameTelemetry();
          },
          label: t('机身屏幕解锁密码', 'Screen PIN lock'),
          validate: val => {
            if (val && !live.screen?.pin_configured)
              return t('请先设置有效 4 位数字 PIN（不可为 0000）后再开启屏幕锁', 'Set a valid 4-digit PIN (not 0000) before enabling screen lock');
            return '';
          },
          call: val => api.post('screen_set', { lock_enabled: val })
        },
        'v3:scr_p': {
          get: () => v3.screen.pluginPage,
          set: (val, data) => {
            const en = !!val;
            v3.screen.pluginPage = en;
            v3.screen.pluginHubEnabled = en;
            live.screen.pluginHubEnabled = en;
            live.screen.plugin_hub_enabled = en;
            const nextRev = Number(data?.config_rev || api?.getRev?.() || 0);
            if (nextRev >= 1) {
              live.screen.config_rev = nextRev;
              sectionCacheRev.set('screen', nextRev);
              pagesSys?.applyState?.({ screen: { ...live.screen, config_rev: nextRev }, config_rev: nextRev });
            }
            syncScreenFrameTelemetry();
          },
          label: t('展示独立插件专页 P', 'Plugin Hub page P'),
          call: val => api.post('screen_set', { pluginHubEnabled: val })
        },
        'v3:scr_dt2w': {
          get: () => live.screen.dt2w !== false,
          set: (val, data) => {
            live.screen.dt2w = val;
            v3.screen.doubleTapWake = val;
            const nextRev = Number(data?.config_rev || api?.getRev?.() || 0);
            if (nextRev >= 1) {
              live.screen.config_rev = nextRev;
              sectionCacheRev.set('screen', nextRev);
              pagesSys?.applyState?.({ screen: { ...live.screen, config_rev: nextRev }, config_rev: nextRev });
            }
            syncScreenFrameTelemetry();
          },
          label: t('双击屏幕唤醒', 'Double-tap to wake'),
          call: val => api.post('screen_set', { dt2w: val })
        },
        'v3:perf_sfe': {
          get: () => !!(live.performance?.sfe_enabled ?? live.perf?.sfe_enabled ?? v3.performance.sfeEnabled ?? true),
          set: (val, data) => {
            const nextVal = (data && typeof data.sfe_enabled === 'boolean') ? data.sfe_enabled : !!val;
            v3.performance.sfeEnabled = nextVal;
            if (!live.perf) live.perf = {};
            live.perf.sfe_enabled = nextVal;
            live.performance = { ...(live.performance || {}), ...(data && typeof data === 'object' ? data : {}), sfe_enabled: nextVal };
            if (pagesAdv?.applyState) pagesAdv.applyState({ multiwan: { sfe_pref: nextVal } });
          },
          label: t('Qualcomm SFE 快速转发引擎', 'Qualcomm SFE fast-path'),
          call: val => api.post('perf_set', { sfe_enabled: val })
        },
        'v3:perf_zram': {
          get: () => !!(live.performance?.zram_enabled ?? live.perf?.zram_enabled ?? v3.performance.zramEnabled ?? true),
          set: (val, data) => {
            const nextVal = (data && typeof data.zram_enabled === 'boolean') ? data.zram_enabled : !!val;
            v3.performance.zramEnabled = nextVal;
            if (!live.perf) live.perf = {};
            live.perf.zram_enabled = nextVal;
            live.performance = { ...(live.performance || {}), ...(data && typeof data === 'object' ? data : {}), zram_enabled: nextVal };
          },
          label: t('ZRAM 内存压缩交换分区', 'ZRAM compressed swap'),
          call: val => api.post('perf_set', { zram_enabled: val })
        },
        'v3:perf_irq': {
          get: () => !!(live.performance?.irq_affinity ?? live.perf?.irq_affinity ?? v3.performance.irqAffinity ?? true),
          set: (val, data) => {
            const nextVal = (data && typeof data.irq_affinity === 'boolean') ? data.irq_affinity : !!val;
            v3.performance.irqAffinity = nextVal;
            if (!live.perf) live.perf = {};
            live.perf.irq_affinity = nextVal;
            live.performance = { ...(live.performance || {}), ...(data && typeof data === 'object' ? data : {}), irq_affinity: nextVal };
          },
          label: t('四核 SMP 中断亲和调度', '4-core SMP IRQ affinity'),
          call: val => api.post('perf_set', { irq_affinity: val })
        },
        'v3:perf_s2idle': {
          get: () => !!(live.performance?.s2idle_enabled ?? live.perf?.s2idle_enabled ?? v3.performance.s2idleEnabled),
          set: (val, data) => {
            const nextVal = (data && typeof data.s2idle_enabled === 'boolean') ? data.s2idle_enabled : !!val;
            v3.performance.s2idleEnabled = nextVal;
            v3.performance.s2idle_enabled = nextVal;
            if (!live.perf) live.perf = {};
            live.perf.s2idle_enabled = nextVal;
            live.performance = { ...(live.performance || {}), ...(data && typeof data === 'object' ? data : {}), s2idle_enabled: nextVal };
          },
          label: t('s2idle 浅/深睡眠', 's2idle sleep'),
          call: val => api.post('perf_set', { s2idle_enabled: val })
        },
        'v3:mihomo_on': {
          get: () => v3.plugins.mihomo.enabled,
          set: val => { v3.plugins.mihomo.enabled = val; },
          label: t('Mihomo 透明代理', 'Mihomo proxy'),
          call: val => api.post('oc_toggle', { enabled: val })
        },
        'v3:mihomo_cn': {
          get: () => v3.plugins.mihomo.cnDirect,
          set: val => { v3.plugins.mihomo.cnDirect = val; },
          label: t('国内 IP 内核直通', 'CN-IP kernel bypass'),
          call: val => api.post('plugin_action', { id: 'mihomo', cn_direct: val })
        },
        'v3:adb_on': {
          get: () => v3.plugins.adblock.enabled,
          set: val => { v3.plugins.adblock.enabled = val; },
          label: t('AdBlock 去广告', 'AdBlock'),
          call: val => api.post('plugin_action', { id: 'adblock', enabled: val })
        },
        'v3:ts_subnet': {
          get: () => v3.plugins.tailscale.subnetRoute,
          set: val => { v3.plugins.tailscale.subnetRoute = val; },
          label: t('Tailscale 子网路由', 'Tailscale Subnet Router'),
          call: val => api.post('plugin_action', { id: 'tailscale', subnet_route: val })
        },
        'v3:ssh_pw': {
          get: () => v3.prefs.sshPasswordAuth,
          set: val => { v3.prefs.sshPasswordAuth = val; },
          label: t('SSH 口令登录', 'SSH password login'),
          call: val => api.post('account_ssh_set', { password_auth: val })
        },
        'v3:pref_reduced': {
          get: () => state.reduced,
          set: val => {
            state.reduced = val;
            applyPreferences?.({ reduced: val });
          },
          label: t('减少透明度', 'Reduce transparency'),
          call: val => api.post('prefs_set', { reduced: val })
        },
        'v3:pref_sync_scr': {
          get: () => v3.prefs.syncScreenAppearance,
          set: val => { v3.prefs.syncScreenAppearance = val; products.v3.syncScreenFrame(); },
          label: t('同步至 320×480 小屏', 'Sync appearance to 320×480 screen'),
          call: val => api.post('prefs_set', { sync_screen: val })
        }
      };

      const item = map[key];
      if (!item) return false;
      const before = item.get();
      const target = !before;
      if (typeof item.validate === 'function') {
        const valErr = item.validate(target);
        if (valErr) {
          ui.feedback(key, 'fail', valErr);
          return true;
        }
      }
      if (item.notice) {
        const c = item.notice(target);
        const yes = await ui.confirm({
          title: c.title,
          body: c.body,
          changes: [{ label: item.label, before: ui.stateText(before), after: ui.stateText(target) }],
          ok: t('应用', 'Apply')
        });
        if (!yes) return true;
      }
      ui.clear(key);
      const swEl = document.querySelector('.switch[data-switch-key="' + key + '"]');
      if (swEl) {
        swEl.classList.add('is-pending');
        swEl.disabled = true;
      }
      const res = await item.call(target);
      if (swEl) {
        swEl.classList.remove('is-pending');
        swEl.disabled = false;
      }
      if (res.ok) {
        item.set(target, res.data);
        refresh();
        const okMsg = (key === 'v3:power_bypass' && target && !live.bypassVerified)
          ? t('已保存 · 等待硬件旁路校验', 'Saved · awaiting hardware verification')
          : t('已保存并生效', 'Saved & active');
        ui.feedback(key, 'ok', okMsg);
      } else if (res.unknownOutcome) {
        ui.feedback(key, 'unknown', t('结果未知：正在自动核对设备状态，不会重发写操作。', 'Outcome unknown: reconciling read-only without resending.'));
      } else if (!res.conflict && !res.authRequired) {
        const errCode = res.error || res.data?.error || 'failed';
        const errMsg = errCode === 'sip_secret_required'
          ? t('启用 SIP 分机前请先设置非空鉴权密钥', 'Set a non-empty SIP secret before enabling SIP')
          : (t('未生效：', 'Not applied: ') + errCode);
        ui.feedback(key, 'fail', errMsg);
        toast(errMsg);
      }
      return true;
    }

    async function handleClick(el) {
      // 1. Real reveal_secret toggle (production data-prod-mask OR M0 data-mask-toggle)
      if (el.hasAttribute('data-prod-mask') || el.hasAttribute('data-mask-toggle')) {
        const field = el.dataset.prodMask || el.dataset.maskToggle;
        let apiField = field;
        if (field === 'iccid-1' || field === 'sim_1_iccid') apiField = 'iccid_slot0';
        else if (field === 'iccid-2' || field === 'sim_2_iccid') apiField = 'iccid_slot1';
        else if (field === 'sip-secret' || field === 'sip_secret') apiField = 'sip_secret';
        else if (field === 'fwd-token' || field === 'fwd_token') apiField = 'fwd_token';
        else if (field.startsWith('wisp-psk-')) apiField = 'wisp_psk:' + decodeURIComponent(field.slice(9));
        else if (field.startsWith('apn-pass-')) apiField = 'apn_password:' + field.slice(9);
        else if (field.startsWith('sms-num-')) apiField = 'sms_sender:' + field.slice(8);
        else if (field.startsWith('contact-')) apiField = 'contact:' + field.slice(8);
        else if (field.startsWith('call-log-')) apiField = 'call_log:' + field.slice(9);
        else if (field.startsWith('vm-num-')) apiField = 'vm_caller:' + field.slice(7);
        else if (!field.includes(':')) apiField = field.replace(/-/g, '_');
        const done = ui.busyButton(el, t('读取中…', 'Revealing…'));
        const res = await api.revealSecret(apiField, field);
        done();
        if (res.ok) {
          refresh();
          document.querySelector('[data-prod-mask="' + field + '"],[data-mask-toggle="' + field + '"]')?.focus({ preventScroll: true });
        } else {
          toast(t('无法读取明文：', 'Cannot reveal secret: ') + (res.error || 'not_found'));
        }
        return true;
      }

      // 2. 9-state verification toggle in #diagnostics
      if (el.hasAttribute('data-diag-preview-state')) {
        state.status = el.dataset.diagPreviewState;
        refresh();
        toast(t('界面状态切换为：', 'Previewing UI state: ') + state.status);
        return true;
      }

      // 3. VoNR Audio/WebSocket controls
      if (el.hasAttribute('data-vonr-action')) {
        return audioVonr.handleAction(el.dataset.vonrAction, el, v3, live.voiceStatus || {}, refresh);
      }

      // 4. LuCI Shellless SSO Sandbox controls
      if (el.hasAttribute('data-luci-action')) {
        const lact = el.dataset.luciAction;
        if (lact === 'toggle-open') {
          v3.plugins.luciSandboxOpen = !v3.plugins.luciSandboxOpen;
          if (!v3.installed) v3.installed = {};
          v3.installed.luciOpen = v3.plugins.luciSandboxOpen;
          if (v3.plugins.luciSandboxOpen) {
            const installedLuciApps = v3.plugins.openwrtPackages.filter(p => p.installed && p.luciRoute);
            const done = ui.busyButton(el, t('连接中…', 'Connecting…'));
            const ssoOk = await luciSandbox.ensureSession(installedLuciApps);
            done();
            if (!ssoOk) toast(t('建立 LuCI 同源会话失败', 'Failed to establish LuCI SSO session'));
          }
          refresh();
          luciSandbox.bindLoadedFrames();
          return true;
        }
        if (lact === 'connect') {
          const installedLuciApps = v3.plugins.openwrtPackages.filter(p => p.installed && p.luciRoute);
          const done = ui.busyButton(el, t('连接中…', 'Connecting…'));
          await luciSandbox.ensureSession(installedLuciApps);
          done();
          refresh();
          luciSandbox.bindLoadedFrames();
          return true;
        }
        if (lact === 'select') {
          luciSandbox.selectRoute(el.dataset.luciPath);
          refresh();
          luciSandbox.bindLoadedFrames();
          return true;
        }
        if (lact === 'reload') {
          luciSandbox.reload();
          return true;
        }
      }

      // 5. Production switches (Pages 1-12)
      if (el.matches('.switch[data-switch-key^="v3:"], .switch[data-switch-key^="lan:"], .switch[data-switch-key^="row:tasks:"]')) {
        return handleSwitch(el.dataset.switchKey, el);
      }

      // 5b. Pages 6-12 discard & v3-action delegation
      if (el.hasAttribute('data-discard') || el.hasAttribute('data-v3-discard')) {
        if (pagesAdv && await pagesAdv.handleClick(el)) return true;
      }
      if (el.dataset.v3Action === 'go-openwrt-store') {
        v3.store.tab = 'openwrt';
        v3.store.mode = 'openwrt';
        navigate('store');
        return true;
      }
      if (el.hasAttribute('data-v3-action')) {
        if (pagesAdv && await pagesAdv.handleClick(el)) return true;
        if (pagesSys && await pagesSys.handleClick(el)) return true;
      }

      // 6. Extra production buttons
      if (el.dataset.prodAction === 'time-sync') {
        const done = ui.busyButton(el, t('校时中…', 'Syncing…'));
        const res = await api.post('time_sync', { force_http_date: true }, { attachRev: false });
        done();
        if (res.ok) {
          live.timeStatus = res.data;
          refresh();
          ui.feedback('v3:time_sync', 'ok', t('时钟校准完成', 'Clock synchronized'));
        } else {
          ui.feedback('v3:time_sync', 'fail', t('校时失败：', 'Sync failed: ') + (res.error || 'failed'));
        }
        return true;
      }

      const act = el.dataset.v3Action;
      if (!act) return false;

      if (act === 'refresh-ambr') {
        const done = ui.busyButton(el, t('刷新中…', 'Refreshing…'));
        const res = await api.post('refresh_ambr', {}, { attachRev: false });
        done();
        if (res.ok) {
          applyStatusPayload(res.data);
          v3.cellular.ambrUpdated = new Date().toTimeString().slice(0, 8);
          refresh();
          ui.feedback('cellular:ambr', 'ok', t('已从基带 QMI WDS 读回最新 5QI 与签约 AMBR', 'Refreshed 5QI & AMBR via QMI WDS'));
        } else {
          ui.feedback('cellular:ambr', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'sim-switch') {
        const targetSlot = Number(el.dataset.slot);
        const prevSlot = v3.sim.activeSlot;
        const ok = await ui.confirm({
          title: t('切换物理 SIM 卡槽？', 'Switch physical SIM slot?'),
          body: '<p>' + t('将通过 QMI UIM 热切换活动卡槽，蜂窝数据会中断约 10–20 秒；本管理页面不断开。切换后启动 60 秒驻网与 Ping 健康看门狗，无网将自动回滚。', 'Hot-switches active SIM via QMI UIM (~10–20s data drop); 60s registration watchdog rolls back automatically if unreachable.') + '</p>',
          changes: [{ label: t('活动卡槽', 'Active SIM'), before: 'SIM ' + prevSlot, after: 'SIM ' + targetSlot }],
          ok: t('切换并启动 60s 巡检', 'Switch & start 60s check')
        });
        if (!ok) return true;
        const done = ui.busyButton(el, t('切换中…', 'Switching…'));
        const res = await api.post('sim_switch', { slot: targetSlot, rollback_timeout_s: 60 });
        done();
        if (res.ok) {
          v3.sim.activeSlot = targetSlot;
          v3.sim.rollbackLeft = Number(res.data?.rollback_timeout_s || 60);
          syncSimRollbackTimer();
          products.v3.syncScreenFrame();
          refresh();
          ui.feedback('v3:sim_switch', 'ok', t('已切换至卡槽 ', 'Switched to Slot ') + targetSlot + t('，60 秒健康看门狗已启动', ' (60s watchdog active)'));
        } else {
          ui.feedback('v3:sim_switch', 'fail', res.error || 'sim_switch_failed');
        }
        return true;
      }

      if (act === 'hst-preset') {
        const done = ui.busyButton(el, t('应用中…', 'Applying…'));
        const prevNr = (v3.tuning.nrLocked || []).slice();
        const prevLte = (v3.tuning.lteLocked || []).slice();
        const tuningRev = Number(v3._baseRev?.tuning || 0);
        const res = await api.post('hst_preset', { preset: 'golden_low_band' }, { noReconcile: true, timeoutMs: 25000, ...(tuningRev >= 1 ? { expectedRev: tuningRev } : {}) });
        done();
        if (res.ok) {
          clearFormDirty(document.querySelector('[data-page="tuning"] form'));
          clearTuningDirty();
          const undoOk = res.data?.undo_available === true;
          applyBootstrapBundle({
            hst: {
              ...res.data,
              nr_sa_bands: res.data?.nr_sa_bands || '28,41,78',
              nr_nsa_bands: res.data?.nr_nsa_bands || '28,41,78',
              lte_bands: res.data?.lte_bands || '3,8',
              enhance_enabled: true,
              undo_available: undoOk
            }
          });
          v3.tuning.nrLocked = normalizeLockedBands([28, 41, 78], 'nr');
          if (res.data?.nr_sa_bands) {
            const parseB = s => String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
            v3.tuning.nrSaLocked = normalizeLockedBands(parseB(res.data.nr_sa_bands), 'nr');
            v3.tuning.nrNsaLocked = normalizeLockedBands(parseB(res.data.nr_nsa_bands || res.data.nr_sa_bands), 'nr');
            v3.tuning.nrLocked = Array.from(new Set([...v3.tuning.nrSaLocked, ...v3.tuning.nrNsaLocked])).sort((a, b) => a - b);
            if (res.data.lte_bands) v3.tuning.lteLocked = normalizeLockedBands(parseB(res.data.lte_bands), 'lte');
          } else {
            v3.tuning.lteLocked = normalizeLockedBands([3, 8], 'lte');
          }
          v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
          v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
          v3.tuning.hstEnhance = true;
          live.bandCanUndo = undoOk;
          v3.tuning.prevHistory.nr = undoOk ? prevNr : null;
          v3.tuning.prevHistory.lte = undoOk ? prevLte : null;
          const hr = await api.get('hst_status');
          if (hr.ok) applyBootstrapBundle({ hst: hr.data });
          refresh();
          const readbackSkipped = !!(res.data?.readback_skipped || res.data?.verified === false || res.data?.atomic_verified === false);
          ui.feedback(
            'v3:bands',
            readbackSkipped ? 'warn' : 'ok',
            readbackSkipped
              ? t('高铁黄金预设已下发（底层跳过/未完成读回校验，请刷新确认）', 'HST preset sent (readback skipped/unverified; refresh to confirm)')
              : t('已套用高铁黄金低频预设 (n28 + n41 + n78 / B3 + B8) 并读回核验', 'Applied HST low-band preset (n28+n41+n78 / B3+B8) & verified')
          );
        } else {
          ui.feedback('v3:bands', 'fail', res.error || 'hst_preset_failed');
        }
        return true;
      }

      if (act === 'band-apply') {
        const tab = v3.tuning.ratTab === 'lte' ? 'lte' : 'nr';
        const next = Array.from(v3.tuning.draft[tab] || []).sort((a, b) => a - b);
        const ok = await ui.confirm({
          title: t('应用频段锁定并核验硬件掩码？', 'Apply band lock & verify hardware mask?'),
          body: '<p>' + t('锁频后基带仅在所选频段搜网，移动数据会重连约 10 秒；若目标频段无覆盖可使用「撤销上次锁频」恢复。', 'Modem registers only on selected bands (~10s data drop).') + '</p>',
          ok: t('应用', 'Apply')
        });
        if (!ok) return true;
        const done = ui.busyButton(el, t('下发并读回…', 'Applying…'));
        const spec = next.length ? next.join(',') : 'default';
        const payload = tab === 'nr'
          ? { lte: 'keep', nr_sa: spec, nr_nsa: spec }
          : { lte: spec, nr_sa: 'keep', nr_nsa: 'keep' };
        const tuningRev = Number(v3._baseRev?.tuning || 0);
        const res = await api.post('set_bands', payload, { noReconcile: true, timeoutMs: 25000, ...(tuningRev >= 1 ? { expectedRev: tuningRev } : {}) });
        done();
        if (res.ok) {
          clearTuningDirty();
          const parseCsv = s => (!s || s === 'default' || s === 'auto' || s === 'keep') ? [] : String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
          const prevLocked = (tab === 'nr' ? v3.tuning.nrLocked : v3.tuning.lteLocked).slice();
          const undoOk = res.data?.undo_available === true;
          v3.tuning.prevHistory[tab] = undoOk ? prevLocked : null;
          if (res.data?.nr_sa_bands !== undefined) v3.tuning.nrSaLocked = normalizeLockedBands(parseCsv(res.data.nr_sa_bands), 'nr');
          else if (tab === 'nr') v3.tuning.nrSaLocked = next.slice();
          if (res.data?.nr_nsa_bands !== undefined) v3.tuning.nrNsaLocked = normalizeLockedBands(parseCsv(res.data.nr_nsa_bands), 'nr');
          else if (tab === 'nr') v3.tuning.nrNsaLocked = next.slice();
          v3.tuning.nrLocked = Array.from(new Set([...(v3.tuning.nrSaLocked || []), ...(v3.tuning.nrNsaLocked || [])])).sort((a, b) => a - b);
          v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
          if (res.data?.lte_bands !== undefined) v3.tuning.lteLocked = normalizeLockedBands(parseCsv(res.data.lte_bands), 'lte');
          else if (tab === 'lte') v3.tuning.lteLocked = next.slice();
          v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
          live.bandCanUndo = undoOk;
          clearFormDirty(el.closest('form'));
          if (v3._baseRev) {
            const tr = Number(api?.getRev?.() || 0);
            if (tr >= 1) v3._baseRev.tuning = tr;
          }
          const hr = await api.get('hst_status');
          if (hr.ok) applyBootstrapBundle({ hst: hr.data });
          refresh();
          const readbackSkipped = !!(res.data?.readback_skipped || res.data?.verified === false || res.data?.atomic_verified === false);
          ui.feedback(
            'v3:bands',
            readbackSkipped ? 'warn' : 'ok',
            readbackSkipped
              ? t('频段掩码已下发（底层未完成或跳过读回校验，请刷新核对当前掩码）', 'Band mask sent (readback verification skipped/unverified; refresh to verify)')
              : t('硬件掩码已原子写入并读回核验', 'Hardware mask committed atomically & verified')
          );
        } else {
          ui.feedback('v3:bands', 'fail', res.error || 'set_bands_failed');
        }
        return true;
      }

      if (act === 'band-undo') {
        const done = ui.busyButton(el, t('撤销中…', 'Reverting…'));
        const tuningRev = Number(v3._baseRev?.tuning || 0);
        const res = await api.post('band_undo', {}, { noReconcile: true, timeoutMs: 25000, ...(tuningRev >= 1 ? { expectedRev: tuningRev } : {}) });
        done();
        if (res.ok) {
          clearTuningDirty();
          const parseCsv = s => (!s || s === 'default' || s === 'auto' || s === 'keep') ? [] : String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
          applyBootstrapBundle({ hst: res.data });
          live.bandCanUndo = res.data?.undo_available === true;
          if (!live.bandCanUndo) v3.tuning.prevHistory = { nr: null, lte: null };
          if (res.data?.nr_sa_bands !== undefined) v3.tuning.nrSaLocked = normalizeLockedBands(parseCsv(res.data.nr_sa_bands), 'nr');
          if (res.data?.nr_nsa_bands !== undefined) v3.tuning.nrNsaLocked = normalizeLockedBands(parseCsv(res.data.nr_nsa_bands), 'nr');
          v3.tuning.nrLocked = Array.from(new Set([...(v3.tuning.nrSaLocked || []), ...(v3.tuning.nrNsaLocked || [])])).sort((a, b) => a - b);
          v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
          if (res.data?.lte_bands !== undefined) { v3.tuning.lteLocked = normalizeLockedBands(parseCsv(res.data.lte_bands), 'lte'); v3.tuning.draft.lte = new Set(v3.tuning.lteLocked); }
          const hr = await api.get('hst_status');
          if (hr.ok) applyBootstrapBundle({ hst: hr.data });
          refresh();
          ui.feedback('v3:bands', 'ok', t('已撤销并还原为上一次频段掩码', 'Reverted to previous band lock mask'));
        } else {
          ui.feedback('v3:bands', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'band-unlock') {
        const ok = await ui.confirm({
          title: t('解除频段锁定？', 'Unlock all bands?'),
          body: '<p>' + t('解除后由网络自动选择频段；移动数据可能短暂中断，管理页面不受影响。', 'Modem chooses bands automatically; data may reconnect briefly.') + '</p>',
          ok: t('解除', 'Unlock')
        });
        if (!ok) return true;
        const done = ui.busyButton(el, t('解除中…', 'Unlocking…'));
        const payload = { lte: 'default', nr_sa: 'default', nr_nsa: 'default' };
        const tuningRev = Number(v3._baseRev?.tuning || 0);
        const res = await api.post('set_bands', payload, { noReconcile: true, timeoutMs: 25000, ...(tuningRev >= 1 ? { expectedRev: tuningRev } : {}) });
        done();
        if (res.ok) {
          clearTuningDirty();
          const parseCsv = s => (!s || s === 'default' || s === 'auto' || s === 'keep') ? [] : String(s).split(',').map(x => Number(x.replace(/\D+/g, ''))).filter(n => n > 0);
          const prevNr = (v3.tuning.nrLocked || []).slice();
          const prevLte = (v3.tuning.lteLocked || []).slice();
          const undoOk = res.data?.undo_available === true;
          v3.tuning.prevHistory.nr = undoOk ? prevNr : null;
          v3.tuning.prevHistory.lte = undoOk ? prevLte : null;
          v3.tuning.nrSaLocked = res.data?.nr_sa_bands !== undefined ? normalizeLockedBands(parseCsv(res.data.nr_sa_bands), 'nr') : [];
          v3.tuning.nrNsaLocked = res.data?.nr_nsa_bands !== undefined ? normalizeLockedBands(parseCsv(res.data.nr_nsa_bands), 'nr') : [];
          v3.tuning.nrLocked = Array.isArray(res.data?.nr_locked)
            ? normalizeLockedBands(res.data.nr_locked, 'nr')
            : Array.from(new Set([...v3.tuning.nrSaLocked, ...v3.tuning.nrNsaLocked])).sort((a, b) => a - b);
          v3.tuning.draft.nr = new Set(v3.tuning.nrLocked);
          v3.tuning.lteLocked = res.data?.lte_bands !== undefined ? normalizeLockedBands(parseCsv(res.data.lte_bands), 'lte') : [];
          v3.tuning.draft.lte = new Set(v3.tuning.lteLocked);
          live.bandCanUndo = undoOk;
          clearFormDirty(el.closest('form'));
          if (v3._baseRev) {
            const tr = Number(api?.getRev?.() || 0);
            if (tr >= 1) v3._baseRev.tuning = tr;
          }
          const hr = await api.get('hst_status');
          if (hr.ok) applyBootstrapBundle({ hst: hr.data });
          refresh();
          const readbackSkipped = !!(res.data?.readback_skipped || res.data?.verified === false || res.data?.atomic_verified === false);
          ui.feedback(
            'v3:bands',
            readbackSkipped ? 'warn' : 'ok',
            readbackSkipped
              ? t('已下发全频段恢复指令（读回校验跳过/未确认，请刷新核对）', 'Unlock sent (readback skipped/unverified; refresh to verify)')
              : t('已解除频段锁定，恢复全频段自动驻留', 'Unlocked all bands; automatic selection restored')
          );
        } else {
          ui.feedback('v3:bands', 'fail', res.error || 'set_bands_failed');
        }
        return true;
      }

      if (act === 'band-scan') {
        const done = ui.busyButton(el, t('体检扫描中…', 'Scanning…'));
        const res = await api.post('band_scan', {}, { attachRev: false, timeoutMs: 20000 });
        done();
        if (res.ok) {
          const rawBands = Array.isArray(res.data?.bands) ? res.data.bands : (Array.isArray(res.data?.results) ? res.data.results : []);
          const measuredRows = rawBands.filter(r => r && r.measured !== false && (r.rsrp != null || r.active || Number(r.pci) > 0));
          const capRows = rawBands.filter(r => r && (r.measured === false || (r.rsrp == null && !r.active && !(Number(r.pci) > 0))));
          const fmtMeasured = r => ({
            measured: true,
            band: String(r.band || r.rat || '—') + (r.freq_mhz ? (' (' + r.freq_mhz + 'M)') : ''),
            pci: Number(r.pci) > 0 ? Number(r.pci) : '—',
            rsrp: r.rsrp != null ? Number(r.rsrp).toFixed(1) : null,
            sinr: r.sinr != null ? Number(r.sinr).toFixed(1) : null,
            width: Number(r.width_mhz) > 0 ? (Number(r.width_mhz) + ' MHz') : (r.role === 'neighbor' ? t('邻区观测', 'Neighbor') : '—'),
            note: r.role === 'PCC' ? t('当前主载波 (PCC)', 'Active PCC')
              : (r.role === 'SCC' ? t('聚合辅载波 (SCC)', 'CA SCC')
              : (r.rsrp != null && Number(r.rsrp) >= -95 ? t('邻区可用 · 信号较强', 'Strong neighbor') : t('邻区观测 · 信号偏弱', 'Weak neighbor')))
          });
          const fmtCap = r => ({
            measured: false,
            band: String(r.band || r.rat || '—') + (r.freq_mhz ? (' (' + r.freq_mhz + 'M)') : ''),
            pci: '—',
            rsrp: null,
            sinr: null,
            width: '—',
            note: t('仅硬件支持能力（未实测）', 'Capability only (unmeasured)')
          });
          v3.tuning.scanResults = measuredRows.map(fmtMeasured).concat(capRows.map(fmtCap));
          refresh();
          ui.feedback('v3:band_scan', 'ok', t('体检完成：实测捕获 ', 'Scan complete: ') + measuredRows.length + t(' 个在网/邻区频段（另列 ', ' measured bands (') + capRows.length + t(' 个仅支持能力频段）', ' capability-only)'));
        } else {
          ui.feedback('v3:band_scan', 'fail', res.error || 'band_scan_failed');
        }
        return true;
      }

      if (act === 'neighbor-refresh') {
        const done = ui.busyButton(el, t('刷新中…', 'Refreshing…'));
        const nr = await api.get('neighbors');
        done();
        if (nr.ok && nr.data) {
          applyBootstrapBundle({ neighbors: nr.data });
          refresh();
          const cnt = (v3.neighbors.cells.nr?.length || 0) + (v3.neighbors.cells.lte?.length || 0);
          ui.feedback('v3:neighbors', 'ok', t('已刷新实机邻区（当前观测到 ', 'Refreshed live neighbors (') + cnt + t(' 条小区记录）', ' cells observed)'));
        } else {
          ui.feedback('v3:neighbors', 'fail', nr.error || 'neighbors_read_failed');
        }
        return true;
      }

      if (act === 'neighbor-scan') {
        if (v3.neighbors.locked) {
          ui.feedback('v3:neighbors', 'warn', t('当前已锁定小区，请先「解除锁小区」再启动全频段深度扫频。', 'Unlock the cell first before starting a full-band sweep.'));
          return true;
        }
        const done = ui.busyButton(el, t('启动扫频…', 'Starting sweep…'));
        const res = await api.post('neighbors_sweep', {}, { attachRev: false, timeoutMs: 20000 });
        done();
        if (res.ok && res.data) {
          applyBootstrapBundle({ neighbors: res.data });
          if (res.data.sweeping) {
            v3.neighbors.scanning = true;
            pollNbrSweep(true);
            refresh();
            ui.feedback('v3:neighbors', 'ok', t('已在后台启动多频段深度扫频，约 5–15 秒自动刷新结果…', 'Background multi-band sweep started; refreshing automatically…'));
          } else {
            refresh();
            ui.feedback('v3:neighbors', 'ok', t('深度扫频完成，邻区列表已更新', 'Neighbor sweep complete'));
          }
        } else if (res.error === 'rf_busy' || res.error === 'already_sweeping' || String(res.error || '').includes('busy')) {
          v3.neighbors.scanning = true;
          pollNbrSweep(true);
          refresh();
          ui.feedback('v3:neighbors', 'ok', t('基带正在后台遍历频段扫频中，将自动刷新结果…', 'Modem sweep already running; polling automatically…'));
        } else {
          ui.feedback('v3:neighbors', 'fail', res.error || 'neighbors_sweep_failed');
        }
        return true;
      }

      if (act === 'neighbor-lock') {
        const pci = Number(el.dataset.pci), band = el.dataset.band, arfcn = Number(el.dataset.arfcn);
        const ok = await ui.confirm({
          title: t('零写盘锁定至此小区？', 'Lock to this cell in RAM?'),
          body: '<p>' + t('仅写入基带内存态（零 NV 闪存磨损），移动数据短暂重连约 10 秒。', 'RAM-only lock (zero NV wear); mobile data reconnects for ~10s.') + '</p>',
          ok: t('锁定', 'Lock')
        });
        if (!ok) return true;
        const kind = v3.neighbors.kind === 'lte' ? 'lte' : 'nr';
        const rat = kind === 'lte' ? 'LTE' : 'NR5G';
        const bandNum = Number(String(band).replace(/\D/g, '')) || 0;
        const done = ui.busyButton(el, t('锁定中…', 'Locking…'));
        const res = await api.post('lock_cell', { rat, pci, arfcn, scs: 30, band: bandNum });
        done();
        if (res.ok) {
          v3.neighbors.locked = { kind, pci, band, arfcn };
          await hydrateSection('neighbors', true);
          refresh();
          ui.feedback('v3:neighbors', 'ok', t('已锁定至 PCI ', 'Locked to PCI ') + pci);
        } else {
          ui.feedback('v3:neighbors', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'neighbor-unlock') {
        const ok = await ui.confirm({
          title: t('解除小区锁定？', 'Unlock the cell?'),
          body: '<p>' + t('解除后由网络自动选择小区；本次小区锁会被清除，移动数据可能短暂中断。', 'Clears the cell lock and restores automatic handover.') + '</p>',
          ok: t('解除', 'Unlock')
        });
        if (!ok) return true;
        const done = ui.busyButton(el, t('解除中…', 'Unlocking…'));
        const res = await api.post('unlock_cell', {});
        done();
        const innerErr = res?.data?.lte?.ok === false
          ? (res.data.lte.error || 'lte_unlock_failed')
          : (res?.data?.nr?.ok === false ? (res.data.nr.error || 'nr_unlock_failed') : '');
        if (res && res.ok && !innerErr) {
          v3.neighbors.locked = null;
          await hydrateSection('neighbors', true);
          refresh();
          ui.feedback('v3:neighbors', 'ok', t('已解除小区锁定，恢复基站自动切换', 'Cell lock cleared'));
        } else {
          ui.feedback('v3:neighbors', 'fail', res?.error || innerErr || 'unlock_cell_failed');
        }
        return true;
      }

      if (act === 'tuning-rat') {
        v3.tuning.ratTab = el.dataset.rat === 'lte' ? 'lte' : 'nr';
        refresh();
        return true;
      }

      if (act === 'nbr-kind' || act === 'neighbor-kind') {
        v3.neighbors.kind = el.dataset.kind || 'nr';
        refresh();
        return true;
      }

      if (act === 'usage-range') {
        v3.usage.range = el.dataset.range || 'day';
        refresh();
        return true;
      }

      if (act === 'usage-restore') {
        const done = ui.busyButton(el, t('恢复中…', 'Restoring…'));
        const res = await api.post('traffic_set', { restore_cleared: true });
        done();
        if (res.ok && res.data) {
          applyBootstrapBundle({ traffic: res.data });
          refresh();
          ui.feedback('v3:usage_form', 'ok', t('已恢复清零前的本月累计流量（历史日/周柱状明细保持不变）', 'Restored previous monthly usage (daily/weekly history bars unchanged)'));
        } else {
          ui.feedback('v3:usage_form', 'fail', res.error || 'restore_failed');
        }
        return true;
      }

      if (act === 'apn-mode') {
        const nextMode = el.dataset.mode === 'manual' ? 'manual' : 'auto';
        if (nextMode === 'manual' && !live.apn.profiles?.length) return true;
        if (nextMode !== (live.apn.mode || 'auto')) {
          const ok = await ui.confirm({
            title: nextMode === 'manual' ? t('改用手动 APN？', 'Switch to manual APN?') : t('改回自动识别 APN？', 'Switch back to automatic APN?'),
            body: '<p>' + t('切换 APN 模式会使蜂窝数据短暂重新拨号，管理页面保持连接。', 'Switching APN mode briefly reconnects cellular data.') + '</p>',
            changes: [{ label: t('APN 模式', 'APN mode'), before: live.apn.mode === 'manual' ? t('手动', 'Manual') : t('自动', 'Automatic'), after: nextMode === 'manual' ? t('手动', 'Manual') : t('自动', 'Automatic') }],
            ok: t('应用', 'Apply')
          });
          if (!ok) return true;
          const done = ui.busyButton(el, t('切换中…', 'Switching…'));
          const res = await api.post('apn_set', { mode: nextMode });
          done();
          if (res.ok && res.data) {
            applyBootstrapBundle({ apn: res.data });
            refresh();
            ui.feedback('v3:apn_mode', 'ok', t('已切换 APN 模式', 'APN mode updated'));
          } else {
            ui.feedback('v3:apn_mode', 'fail', res.error || 'apn_set_failed');
          }
        }
        return true;
      }

      if (act === 'apn-new' || act === 'apn-edit') {
        const isEdit = act === 'apn-edit';
        const prof = isEdit ? (live.apn.profiles || []).find(p => String(p.id) === String(el.dataset.id)) : null;
        const pid = prof?.id || '';
        deps.showDialog?.('sheet:apn', isEdit ? t('编辑 · APN 配置', 'Edit APN profile') : t('新增 · APN 配置', 'Add APN profile'),
          '<form class="task-form sheet-form" data-v3-form="apn-save" novalidate>' +
            '<input type="hidden" name="id" value="' + esc(pid) + '">' +
            '<input type="hidden" name="mode" value="manual">' +
            '<input type="hidden" name="save_profile" value="1">' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-apn-name">' + t('配置名称', 'Profile name') + '</label><input id="v3-apn-name" name="name" type="text" maxlength="32" value="' + esc(prof?.name || '') + '" placeholder="' + esc(t('例如：专线 APN', 'e.g. Private APN')) + '"></div>' +
              '<div class="task-field"><label for="v3-apn-val">APN</label><input id="v3-apn-val" class="v3-mono" name="apn" type="text" value="' + esc(prof?.apn || '') + '" placeholder="cmnet / 3gnet / ctnet"></div>' +
              '<div class="task-field"><label for="v3-apn-pdp">' + t('承载协议', 'PDP Type') + '</label><select id="v3-apn-pdp" name="pdp_type">' + ['IPV4V6', 'IP', 'IPV6'].map(pt => '<option value="' + pt + '"' + ((prof?.pdp_type || 'IPV4V6') === pt ? ' selected' : '') + '>' + pt + '</option>').join('') + '</select></div>' +
              '<div class="task-field"><label for="v3-apn-auth">' + t('鉴权方式', 'Auth') + '</label><select id="v3-apn-auth" name="auth">' + ['NONE', 'PAP', 'CHAP', 'BOTH'].map(a => '<option value="' + a + '"' + ((prof?.auth || 'NONE') === a ? ' selected' : '') + '>' + a + '</option>').join('') + '</select></div>' +
              '<div class="task-field"><label for="v3-apn-user">' + t('用户名', 'Username') + '</label><input id="v3-apn-user" name="username" type="text" value="' + esc(prof?.username || '') + '"></div>' +
              '<div class="task-field"><label for="v3-apn-pass">' + t('密码（留空不改）', 'Password (blank keeps)') + '</label><input id="v3-apn-pass" name="password" type="password" placeholder="' + esc(prof?.has_password ? '••••••••' : '') + '"></div>' +
            '</div><p class="feedback" data-feedback="v3:apn_sheet" aria-live="polite"></p>' +
            '<div class="sheet-actions"><div class="footer-actions"><button type="button" class="text-button" data-close>' + t('取消', 'Cancel') + '</button><button type="submit" class="button primary">' + t('保存', 'Save') + '</button></div></div></form>', '', 'sheet');
        return true;
      }

      if (act === 'apn-select' || act === 'apn-del') {
        if (act === 'apn-del') {
          const ok = await ui.confirm({ title: t('删除此 APN 配置？', 'Delete this APN profile?'), body: '<p>' + t('删除后无法从列表恢复。', 'Removed permanently from saved profiles.') + '</p>', ok: t('删除', 'Delete'), danger: true });
          if (!ok) return true;
        }
        const done = ui.busyButton(el, act === 'apn-select' ? t('应用中…', 'Applying…') : t('删除中…', 'Deleting…'));
        const res = await api.post('apn_set', act === 'apn-select' ? { mode: 'manual', select_profile_id: el.dataset.id } : { delete_profile_id: el.dataset.id });
        done();
        if (res.ok && res.data) {
          applyBootstrapBundle({ apn: res.data });
          refresh();
          ui.feedback('v3:apn_form', 'ok', act === 'apn-select' ? t('已设为默认 APN 并应用', 'Set default & applied') : t('APN 配置已删除', 'APN profile deleted'));
        } else {
          ui.feedback('v3:apn_form', 'fail', res.error || 'apn_set_failed');
        }
        return true;
      }

      if (act === 'copy-otp') {
        const code = el.dataset.otp || '';
        let copied = false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(code);
            copied = true;
          }
        } catch {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = code;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch {}
        }
        if (copied) {
          toast(t('已提取并复制验证码：', 'Copied OTP code: ') + code);
        } else {
          toast(t('HTTP 环境下浏览器已拦截剪贴板，请手动复制或切换 HTTPS：', 'Clipboard blocked over HTTP; copy manually or switch to HTTPS: ') + code);
        }
        return true;
      }

      if (act === 'sms-refresh') {
        const done = ui.busyButton(el, t('刷新中…', 'Refreshing…'));
        sectionCacheLoaded.delete('sms');
        await hydrateSection('sms', true);
        done();
        return true;
      }

      if (act === 'usb-mac-clear') {
        const done = ui.busyButton(el, t('恢复中…', 'Resetting…'));
        const res = await api.post('usb_set', { mac_clone: '' });
        done();
        if (res.ok && res.data) {
          applyBootstrapBundle({ usb: res.data });
          const macForm = document.querySelector('form[data-v3-form="usb-mac"]');
          if (macForm) clearFormDirty(macForm);
          refresh();
          ui.feedback('v3:usb_mac', 'ok', t('已恢复出厂默认 USB MAC', 'Restored default USB MAC'));
        } else if (!res?.conflict && !res?.authRequired) {
          ui.feedback('v3:usb_mac', 'fail', res?.error || 'failed');
        }
        return true;
      }

      if (act === 'fw-rule-del') {
        const res = await api.post('firewall_set', { rule_op: 'delete', rule_id: el.dataset.id });
        if (res.ok && res.data) { applyBootstrapBundle({ firewall: res.data }); refresh(); }
        return true;
      }

      if (act === 'fwd-rule-del') {
        const res = await api.post('forward_set', { action_op: 'delete', id: el.dataset.id });
        if (res.ok && res.data) { applyBootstrapBundle({ forward: res.data }); refresh(); }
        return true;
      }

      if (act === 'task-toggle' || act === 'task-del') {
        const res = await api.post('tasks_set', { action_op: act === 'task-del' ? 'delete' : 'toggle', id: el.dataset.id });
        if (res.ok && res.data) { applyBootstrapBundle({ tasks: res.data }); refresh(); }
        return true;
      }

      if (act === 'ssh-key-del') {
        const done = ui.busyButton(el, t('删除中…', 'Deleting…'));
        const res = await api.post('ssh_keys_del', { id: Number(el.dataset.id) });
        done();
        if (res.ok && res.data) {
          applyBootstrapBundle({ ssh_keys: res.data });
          refresh();
          ui.feedback('v3:ssh_key', 'ok', t('SSH 公钥已移除', 'SSH key removed'));
        } else {
          ui.feedback('v3:ssh_key', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'apk-search-btn' && !el.closest('form[data-v3-form="store-search"]')) {
        const q = document.querySelector('#v3-store-q')?.value || '';
        live.apk.query = q;
        const done = ui.busyButton(el, t('检索中…', 'Searching…'));
        const res = await api.get('apk_search', { q, category: live.apk.category });
        done();
        if (res.ok && res.data) {
          live.apk.packages = res.data.packages || [];
          live.apk.installed_count = Number(res.data.installed_count ?? live.apk.installed_count);
          refresh();
        }
        return true;
      }

      if (act === 'wisp-scan') {
        const done = ui.busyButton(el, t('扫描中…', 'Scanning…'));
        const res = await api.get('wifi_scan', {}, { timeoutMs: 25000 });
        done();
        if (res.ok && res.data) {
          live.wispScanList = res.data.aps || res.data.networks || res.data.results || [];
          refresh();
          ui.feedback('v3:wisp_list', 'ok', t('周边 Wi-Fi 扫描完成（' + live.wispScanList.length + ' 个热点）', 'Wi-Fi scan complete (' + live.wispScanList.length + ' APs)'));
        } else {
          ui.feedback('v3:wisp_list', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'wisp-join') {
        const ssid = el.dataset.ssid || '';
        const bssid = el.dataset.bssid || '';
        const enc = el.dataset.enc || 'sae-mixed';
        deps.showDialog?.('wisp-join', t('连接上游 Wi-Fi：', 'Connect WISP: ') + esc(ssid),
          '<form class="task-form" data-v3-form="wisp-connect" novalidate>' +
            '<input type="hidden" name="ssid" value="' + esc(ssid) + '">' +
            '<input type="hidden" name="bssid" value="' + esc(bssid) + '">' +
            '<input type="hidden" name="encryption" value="' + esc(enc) + '">' +
            '<div class="task-field"><label for="v3-wisp-key">' + t('Wi-Fi 密码（开放网络留空）', 'Passphrase (blank if open)') + '</label>' +
            '<input id="v3-wisp-key" name="key" type="password" autocomplete="off"></div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:wisp_connect" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary">' + t('连接', 'Connect') + '</button></div></div></form>', '', 'sheet');
        return true;
      }

      if (act === 'wisp-up') {
        const idx = v3.wisp.saved.findIndex(x => x.id === el.dataset.id);
        if (idx > 0) {
          const nextSaved = v3.wisp.saved.slice();
          const [item] = nextSaved.splice(idx, 1);
          nextSaved.unshift(item);
          const ssids = nextSaved.map(x => x.ssid);
          const done = ui.busyButton(el, t('更新中…', 'Updating…'));
          const res = await api.post('repeater_priority', { action: 'reorder', ssids, order: ssids });
          done();
          if (res && res.ok) {
            v3.wisp.saved = nextSaved;
            refresh();
            ui.feedback('v3:wisp_list', 'ok', t('已更新上游 Wi-Fi 优先级', 'Updated upstream Wi-Fi priority'));
          } else {
            ui.feedback('v3:wisp_list', 'fail', res?.error || 'repeater_priority_failed');
          }
        }
        return true;
      }

      if (act === 'wisp-remove') {
        const item = v3.wisp.saved.find(x => x.id === el.dataset.id);
        if (item) {
          const done = ui.busyButton(el, t('移除中…', 'Removing…'));
          const res = await api.post('repeater_forget', { ssid: item.ssid });
          done();
          if (res && res.ok) {
            v3.wisp.saved = v3.wisp.saved.filter(x => x.id !== item.id);
            refresh();
            toast(t('已移除上游热点', 'Removed upstream Wi-Fi'));
            ui.feedback('v3:wisp_list', 'ok', t('已移除上游热点', 'Removed upstream Wi-Fi'));
          } else {
            const errMsg = res?.error || 'repeater_forget_failed';
            toast(t('移除上游热点失败：', 'Remove failed: ') + errMsg);
            ui.feedback('v3:wisp_list', 'fail', t('移除上游热点失败：', 'Remove failed: ') + errMsg);
          }
        }
        return true;
      }

      if (act === 'wisp-probe') {
        const done = ui.busyButton(el, t('探测中…', 'Probing…'));
        const res = await api.post('wisp_probe', {}, { attachRev: false });
        done();
        if (res.ok && res.data) applyBootstrapBundle({ wisp: res.data });
        refresh();
        if (!res.ok) {
          ui.feedback('v3:wisp_portal', 'fail', res.error || 'probe_failed');
        } else {
          const d = res.data || {};
          if (d.portal_pending || v3.portalPending) {
            ui.feedback('v3:wisp_portal', 'warn', t('检测到上游 Portal 拦截', 'Captive portal detected'));
          } else if (d.verified_online === false || d.doh_ok === false || (d.state && d.state !== 'verified_online')) {
            ui.feedback('v3:wisp_portal', 'warn', t('当前中继未通外网或正在重连，已保持 5G 兜底。', 'WISP uplink not verified online; keeping 5G fallback active.'));
          } else if (d.verified_online === true || d.doh_ok === true) {
            ui.feedback('v3:wisp_portal', 'ok', t('DoH 门户探测正常，上游外网畅通', 'Captive-portal probe clear'));
          } else {
            ui.feedback('v3:wisp_portal', 'warn', t('当前中继未通外网或正在重连，已保持 5G 兜底。', 'WISP uplink not verified online; keeping 5G fallback active.'));
          }
        }
        return true;
      }

      if (act === 'wisp-add') {
        deps.showDialog?.('sheet:wisp-add', t('新增上游 Wi-Fi 热点', 'Add upstream Wi-Fi'),
          '<form class="task-form sheet-form" data-v3-form="wisp-connect" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-wisp-ssid">SSID</label><input id="v3-wisp-ssid" name="ssid" type="text" maxlength="32" placeholder="' + esc(t('上游热点名称', 'Upstream SSID')) + '"></div>' +
              '<div class="task-field"><label for="v3-wisp-enc">' + t('加密方式', 'Security') + '</label><select id="v3-wisp-enc" name="encryption"><option value="sae-mixed">WPA2/WPA3 Mixed</option><option value="psk2">WPA2-PSK</option><option value="none">' + t('开放网络 (无密码)', 'Open') + '</option></select></div>' +
              '<div class="task-field"><label for="v3-wisp-key">' + t('Wi-Fi 密码（开放网络留空）', 'Passphrase (blank if open)') + '</label><input id="v3-wisp-key" name="key" type="password" autocomplete="off"></div>' +
            '</div><p class="feedback" data-feedback="v3:wisp_connect" aria-live="polite"></p>' +
            '<div class="sheet-actions"><div class="footer-actions"><button type="button" class="text-button" data-close>' + t('取消', 'Cancel') + '</button><button type="submit" class="button primary">' + t('保存并连接', 'Connect') + '</button></div></div></form>', '', 'sheet');
        return true;
      }

      if (act === 'open-portal-auth') {
        const pUrl = v3.wisp.portalUrl || '';
        deps.showDialog?.('portal-auth', t('酒店 / 公共热点网页 Portal 辅助认证', 'Captive Portal Sign-In Helper'),
          '<p>' + esc(pUrl ? (t('捕获门户跳转地址：', 'Captured redirect URL: ') + pUrl + '。') : '') + t('当前未完成认证，局域网终端保持走 5G 不断网。请在浏览器完成热点认证后点击下方核验放行。', 'Connected LAN clients stay online over 5G until you complete portal sign-in and verify below.') + '</p>' +
          (pUrl ? '<p><a class="button" href="' + esc(pUrl) + '" target="_blank" rel="noopener">' + t('在新标签页打开门户页面', 'Open portal page') + '</a></p>' : ''),
          '<button type="button" class="button" data-close>' + t('稍后认证（保持 5G）', 'Keep 5G for now') + '</button>' +
          '<button type="button" class="button primary" data-v3-action="complete-portal-auth">' + t('已完成认证并核验放行', 'Verify & clear portal') + '</button>');
        return true;
      }

      if (act === 'dial-clear') {
        v3.calls.dialInput = '';
        const inp = document.querySelector('#v3-dial-num');
        if (inp) inp.value = '';
        el.disabled = true;
        return true;
      }

      if (act === 'dial-fill') {
        let peer = el.dataset.peer || '';
        const revField = el.dataset.reveal;
        if ((!peer || peer.includes('•')) && revField) {
          const done = ui.busyButton(el, t('读取中…', 'Revealing…'));
          const r = await api.revealSecret(revField, revField);
          done();
          if (r.ok && r.value) peer = r.value;
        }
        v3.calls.dialInput = peer;
        const inp = document.querySelector('#v3-dial-num');
        if (inp) inp.value = peer;
        const clr = document.querySelector('[data-v3-action="dial-clear"]');
        if (clr) clr.disabled = !peer;
        inp?.focus({ preventScroll: true });
        return true;
      }

      if (act === 'contact-add-open') {
        deps.showDialog?.('contact-add', t('添加常用语音联系人', 'Add voice contact'),
          '<form class="task-form" id="v3-contact-form" data-v3-form="contact-add" novalidate><div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-ct-name">' + t('联系人姓名', 'Contact name') + '</label><input id="v3-ct-name" name="name" type="text" maxlength="32" placeholder="' + esc(t('例如：前台值班室', 'e.g. Front Desk')) + '"></div>' +
            '<div class="task-field"><label for="v3-ct-phone">' + t('电话号码', 'Phone number') + '</label><input id="v3-ct-phone" class="v3-mono" name="phone" type="tel" maxlength="20" placeholder="13800138000"></div>' +
          '</div></form>',
          '<button type="button" class="button" data-close>' + t('取消', 'Cancel') + '</button>' +
          '<button type="submit" form="v3-contact-form" class="button primary">' + t('保存联系人', 'Save contact') + '</button>');
        return true;
      }

      if (act === 'calls-ca-guide') {
        const lanHost = location.hostname || live.lan?.ipaddr || '192.168.0.1';
        deps.showDialog?.('calls-ca', t('本地 HTTPS 根证书与零警告语音向导', 'Local Root CA & Zero-Warning HTTPS Guide'),
          '<p>' + esc(t('浏览器要求 getUserMedia 麦克风采集运行于受信任 HTTPS 安全上下文。设备已在本地生成唯一 ECDSA P-256 根证书，一次安装即可消除 https://' + lanHost + ' 红标警告：', 'Browsers require a trusted HTTPS Secure Context for WebRTC microphone access. Install the device-unique local Root CA once to trust https://' + lanHost + ':')) + '</p>' +
          '<div class="v3-stack-list">' +
            '<div class="v3-subbox"><strong>1. macOS / Windows / Android · mu5250-local-ca.crt</strong><p>' + t('导入至系统「受信任的根证书颁发机构」，局域网 IP 零警告通行。', 'Import into System Trusted Root Certification Authorities.') + '</p></div>' +
            '<div class="v3-subbox"><strong>2. iOS / iPadOS · mu5250-pinn-https.mobileconfig</strong><p>' + t('下载描述文件并在「设置 → 通用 → VPN 与设备管理」安装，再到「关于本机 → 证书信任设置」开启完全信任。', 'Install profile and enable Full Trust in Certificate Trust Settings.') + '</p></div>' +
          '</div>',
          '<button type="button" class="button" data-close>' + t('关闭', 'Close') + '</button>' +
          '<a class="button" href="' + esc(api.buildUrl('mobileconfig_download')) + '" download="mu5250-pinn-https.mobileconfig">' + t('下载 iOS 描述文件 (.mobileconfig)', 'Download iOS .mobileconfig') + '</a>' +
          '<a class="button primary" href="' + esc(api.buildUrl('ca_download')) + '" download="mu5250-local-ca.crt">' + t('下载根证书 (.crt)', 'Download Root CA (.crt)') + '</a>');
        return true;
      }

      if (act === 'calls-switch-https') {
        await audioVonr.switchToHttps();
        return true;
      }

      if (act === 'complete-portal-auth') {
        const activeSsid = v3.wisp.saved.find(x => x.state === 'portal')?.ssid || '';
        const done = ui.busyButton(el, t('核验中…', 'Verifying…'));
        const res = await api.post('wisp_portal_clear', { ssid: activeSsid });
        done();
        if (res.ok) {
          v3.portalPending = false;
          products.v3.syncScreenFrame();
          deps.closeDialog(() => {
            refresh();
            toast(t('上游 Portal 认证已核验放行', 'Captive portal cleared'));
          }, true);
        } else {
          toast(t('Portal 核验失败：', 'Portal verify failed: ') + (res.error || 'failed'));
        }
        return true;
      }

      if (act === 'sms-read') {
        const done = ui.busyButton(el, t('处理中…', 'Updating…'));
        const res = await api.post('sms_read', { target: el.dataset.id });
        done();
        if (res && res.ok) {
          const m = v3.sms.messages.find(x => x.id === el.dataset.id);
          if (m) m.unread = false;
          refresh();
        } else {
          ui.feedback('v3:sms_list', 'fail', t('标记已读失败：', 'Mark read failed: ') + (res?.error || 'sms_read_failed'));
        }
        return true;
      }

      if (act === 'sms-del') {
        const done = ui.busyButton(el, t('删除中…', 'Deleting…'));
        const res = await api.post('sms_delete', { ids: el.dataset.id });
        done();
        if (res && res.ok) {
          v3.sms.messages = v3.sms.messages.filter(x => x.id !== el.dataset.id);
          refresh();
          toast(t('短信已删除', 'Message deleted'));
          ui.feedback('v3:sms_list', 'ok', t('短信已删除', 'Message deleted'));
        } else {
          const errMsg = res?.error || 'sms_delete_failed';
          toast(t('删除短信失败：', 'Delete SMS failed: ') + errMsg);
          ui.feedback('v3:sms_list', 'fail', t('删除短信失败：', 'Delete SMS failed: ') + errMsg);
        }
        return true;
      }

      if (act === 'vm-play') {
        const id = el.dataset.id;
        const nextPlayId = v3.voicemail.playingId === id ? null : id;
        if (nextPlayId) {
          const vm = v3.voicemail.items.find(x => x.id === id);
          if (vm && vm.unread) {
            const done = ui.busyButton(el, t('读取中…', 'Loading…'));
            const res = await api.post('voice_vm_read', { id });
            done();
            if (res && res.ok) {
              vm.unread = false;
            } else {
              ui.feedback('v3:vm_list', 'fail', t('标记已读失败：', 'Failed to mark voicemail read: ') + (res?.error || 'voice_vm_read_failed'));
            }
          }
        }
        v3.voicemail.playingId = nextPlayId;
        refresh();
        return true;
      }

      if (act === 'vm-del') {
        const id = el.dataset.id;
        const done = ui.busyButton(el, t('删除中…', 'Deleting…'));
        const res = await api.post('voice_vm_delete', { id });
        done();
        if (res && res.ok) {
          v3.voicemail.items = v3.voicemail.items.filter(x => x.id !== id);
          if (v3.voicemail.playingId === id) v3.voicemail.playingId = null;
          refresh();
          ui.feedback('v3:vm_list', 'ok', t('语音留言已删除', 'Voicemail deleted'));
        } else {
          ui.feedback('v3:vm_list', 'fail', t('删除语音留言失败：', 'Delete voicemail failed: ') + (res?.error || 'voice_vm_delete_failed'));
        }
        return true;
      }

      if (act === 'fwd-test') {
        const form = el.closest('form') || document.querySelector('[data-v3-form="forwarding"]');
        const ch = form?.elements?.channel?.value || v3.forwarding.channel || 'bark';
        const secVal = form?.elements?.secret?.value?.trim() || '';
        const isMaskedVal = !secVal || secVal.includes('••') || /^[•*]+$/.test(secVal);
        const bk = live.bark || {};
        const tokMasked = (ch === 'telegram' ? bk.tg_bot_token_masked : ch === 'wecom' ? bk.wecom_webhook_masked : ch === 'webhook' ? bk.webhook_url_masked : bk.device_key_masked) || '';
        if (isMaskedVal && !tokMasked) {
          ui.feedback('v3:fwd_form', 'fail', t('请先填写当前通道所需的密钥或 Webhook URL 后再测试。', 'Enter credentials or Webhook URL for this channel first.'));
          return true;
        }
        const testPayload = { channel: ch };
        if (!isMaskedVal) {
          if (ch === 'telegram') testPayload.tg_bot_token = secVal;
          else if (ch === 'wecom') testPayload.wecom_webhook = secVal;
          else if (ch === 'webhook') testPayload.webhook_url = secVal;
          else testPayload.device_key = secVal;
        }
        if (ch === 'bark' && form?.elements?.server) testPayload.server = form.elements.server.value.trim();
        if (ch === 'telegram') {
          if (form?.elements?.tg_chat_id) testPayload.tg_chat_id = form.elements.tg_chat_id.value.trim();
          if (form?.elements?.tg_api_base) testPayload.tg_api_base = form.elements.tg_api_base.value.trim();
        }
        if (ch === 'webhook' && form?.elements?.webhook_method) testPayload.webhook_method = form.elements.webhook_method.value;
        const done = ui.busyButton(el, t('推送测试中…', 'Testing…'));
        const res = await api.post('bark_test', testPayload, { attachRev: false, noReconcile: true, timeoutMs: 20000 });
        done();
        const ok = !!(res && res.ok && res.data?.ok !== false && res.data?.sent !== false);
        const errMsg = res?.error || res?.data?.error || res?.data?.detail || res?.data?.message || t('推送测试失败', 'Test notification failed');
        ui.feedback('v3:fwd_form', ok ? 'ok' : 'fail', ok ? (res.data?.message || t('已发送测试告警推送', 'Test notification sent')) : errMsg);
        return true;
      }

      if (act === 'power-mode') {
        const m = el.dataset.mode;
        const limitPct = v3.power.stopPct;
        v3.power.chartPinIdx = null;
        const done = ui.busyButton(el, t('应用中…', 'Applying…'));
        const res = await api.post('power_set', {
          mode: m,
          stop_pct: limitPct,
          limit_pct: limitPct,
          hysteresis_pct: 5,
          force_bypass_now: false,
          force_bypass: false,
          slow_charge: m === 'slow'
        });
        done();
        if (res.ok) {
          v3.power.mode = m;
          applyPowerPayload(res.data);
          products.v3.syncScreenFrame();
          refresh();
          ui.feedback('v3:power_mode', 'ok', t('充电策略已保存并核验读回', 'Charging mode saved & verified'));
        } else {
          ui.feedback('v3:power_mode', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'power-range') {
        const rng = ['1h', '6h', '24h', '7d'].includes(el.dataset.range) ? el.dataset.range : '24h';
        v3.power.chartRange = rng;
        v3.power.chartPinIdx = null;
        const done = ui.busyButton(el, t('加载中…', 'Loading…'));
        const ph = await api.get('power_history', { window: rng });
        done();
        if (ph.ok && ph.data) {
          live.powerHistory[rng] = ph.data.samples || ph.data.points || [];
        } else {
          toast(ph.error || t('读取功耗历史失败', 'Failed to load power history'));
        }
        refresh();
        return true;
      }

      if (act === 'run-speedtest') {
        v3.diagnostics.runningSpeed = true;
        refresh();
        const res = await api.post('speedtest_run', { mode: v3.diagnostics.speedMode }, { attachRev: false, timeoutMs: 45000 });
        v3.diagnostics.runningSpeed = false;
        if (res.ok && res.data) {
          applyBootstrapBundle({ speedtest: res.data });
          ui.feedback('v3:speedtest', 'ok', t('实机测速完成并记录射频快照', 'Speedtest complete with RF snapshot'));
        } else {
          const spErr = t('测速失败：', 'Speedtest failed: ') + (res.error || 'failed');
          ui.feedback('v3:speedtest', 'fail', spErr);
          toast(spErr);
        }
        refresh();
        return true;
      }

      if (act === 'run-ping' || act === 'run-traceroute') {
        const host = document.querySelector('#v3-ping-host')?.value?.trim() || '223.5.5.5';
        v3.diagnostics.pingTarget = host;
        const done = ui.busyButton(el, t('探测中…', 'Probing…'));
        const res = await api.post(act === 'run-ping' ? 'diag_ping' : 'diag_traceroute', { host }, { attachRev: false, timeoutMs: 25000 });
        done();
        live.diagResults.ping = res.ok ? (res.data?.output || JSON.stringify(res.data, null, 2)) : (res.error || 'probe_failed');
        if (!res.ok) {
          const errMsg = t('网络探测失败：', 'Probe failed: ') + (res.error || 'failed');
          ui.feedback('v3:time_sync', 'fail', errMsg);
          toast(errMsg);
        }
        refresh();
        return true;
      }

      if (act === 'run-at') {
        const cmd = document.querySelector('#v3-at-sel')?.value || 'AT+QNWINFO';
        const done = ui.busyButton(el, t('读取中…', 'Querying…'));
        const res = await api.post('at', { cmd }, { attachRev: false });
        done();
        live.diagResults.at = res.ok ? (res.data?.response || res.data?.raw || JSON.stringify(res.data)) : (res.error || 'at_failed');
        if (!res.ok) {
          const errMsg = t('AT 查询失败：', 'AT query failed: ') + (res.error || 'failed');
          ui.feedback('v3:time_sync', 'fail', errMsg);
          toast(errMsg);
        }
        refresh();
        return true;
      }

      if (act === 'boot-return-stock') {
        const protSlot = String(live.boot.protected_slot || live.boot.protectedSlot || live.boot.selected_slot || live.boot.selectedSlot || 'A').toUpperCase();
        const msg = t(
          '前置准备可通过 #boot 执行 prepare-return-stock；完整切槽回退 P = ' + protSlot + ' 请在宿主机通过 slotctl return-stock（abctl）原子执行。',
          'Run prepare-return-stock via #boot first, then complete P = ' + protSlot + ' slot cutover with host slotctl return-stock.'
        );
        ui.feedback('v3:boot_return', 'warn', msg);
        toast(msg);
        return true;
      }

      if (act === 'device-reboot' || act === 'device-poweroff') {
        const isReboot = act === 'device-reboot';
        const ok = await ui.confirm({
          title: isReboot ? t('确认重启设备？', 'Confirm reboot?') : t('确认关闭设备？', 'Confirm power off?'),
          body: '<p>' + (isReboot ? t('重启约需 50–60 秒，期间所有网络断开。', 'Reboot takes ~50–60s.') : t('关机后需要短按机身物理电源键重新开机。', 'Requires physical power button press to turn back on.')) + '</p>',
          ok: isReboot ? t('重启', 'Restart') : t('关机', 'Power off'),
          danger: true
        });
        if (!ok) return true;
        const res = await api.post(isReboot ? 'reboot' : 'poweroff', { confirm: true }, { attachRev: false });
        ui.feedback('v3:power_act', res.ok ? 'ok' : 'fail', res.ok ? (isReboot ? t('重启指令已下发', 'Rebooting…') : t('关机指令已下发', 'Powering off…')) : (res.error || 'failed'));
        return true;
      }

      if (act === 'backup-export') {
        window.location.assign(api.buildUrl('backup_export'));
        return true;
      }

      if (act === 'ota-check' || act === 'ota-mirror-test' || act === 'ota-rollback') {
        const rpc = act === 'ota-check' ? 'ota_check' : (act === 'ota-mirror-test' ? 'ota_mirror_test' : 'ota_rollback');
        const done = ui.busyButton(el, t('执行中…', 'Running…'));
        const res = await api.post(rpc, {}, { attachRev: rpc === 'ota_rollback' });
        done();
        if (res.ok && res.data) {
          if (res.data.message) v3.ota.lastCheckMsg = res.data.message;
          if (res.data.speeds) v3.ota.mirrorSpeeds = res.data.speeds;
          applyBootstrapBundle({ ota: res.data });
          refresh();
          ui.feedback('v3:ota_rb', 'ok', res.data.message || t('操作完成', 'Done'));
        } else {
          ui.feedback('v3:ota_rb', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'rec-drill') {
        const done = ui.busyButton(el, t('自愈执行中…', 'Running…'));
        const res = await api.post('recovery_drill', { stage: 1 }, { attachRev: false });
        done();
        v3.recovery.lastDrill = res.ok ? (res.data?.log || JSON.stringify(res.data)) : (res.error || 'failed');
        refresh();
        return true;
      }

      if (act === 'pkg-toggle' || act === 'opkg-toggle') {
        const pkgName = el.dataset.id || el.dataset.pkg;
        const done = ui.busyButton(el, t('处理中…', 'Working…'));
        const res = await api.post(act === 'pkg-toggle' ? 'plugin_action' : 'apk_install', { pkg: pkgName, id: pkgName });
        done();
        if (res.ok) {
          toast(t('软件包状态已更新：', 'Package updated: ') + pkgName);
          sectionCacheLoaded.delete('installed');
          refresh();
        } else {
          ui.feedback('v3:store_opkg', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'apk-mirror-speed' || act === 'apk-use-mirror' || act === 'test-kernel-lock' || act === 'apk-sync-index') {
        const rpcMap = {
          'apk-mirror-speed': 'apk_mirror_speed',
          'apk-use-mirror': 'apk_sources_set',
          'test-kernel-lock': 'apk_lock_verify',
          'apk-sync-index': 'apk_sync'
        };
        const payload = act === 'apk-use-mirror' ? { mirror: el.dataset.mirror } : {};
        const done = ui.busyButton(el, t('执行中…', 'Running…'));
        const res = await api.post(rpcMap[act], payload, act === 'apk-use-mirror' ? {} : { attachRev: false });
        done();
        if (res.ok && res.data) {
          if (res.data.latencies) v3.plugins.apkLatencies = res.data.latencies;
          if (res.data.mirror) {
            v3.plugins.apkMirror = res.data.mirror;
            live.apkSources.mirror = res.data.mirror;
          }
          if (res.data.log) v3.plugins.kernelLockLog = res.data.log;
          if (Array.isArray(res.data.packages)) live.apk.packages = res.data.packages;
          refresh();
          ui.feedback('v3:apk_mirror', 'ok', res.data.message || t('已完成', 'Done'));
        } else {
          ui.feedback('v3:apk_mirror', 'fail', res.error || 'failed');
        }
        return true;
      }

      if (act === 'pref-theme' || act === 'pref-material' || act === 'pref-accent' || act === 'pref-locale' || act === 'pref-units') {
        const nextPrefs = {};
        if (act === 'pref-theme') nextPrefs.theme = el.dataset.theme;
        if (act === 'pref-material') nextPrefs.material = el.dataset.mat;
        if (act === 'pref-accent') nextPrefs.accent = el.dataset.accent;
        if (act === 'pref-locale') nextPrefs.locale = el.dataset.loc;
        if (act === 'pref-units') nextPrefs.units = el.dataset.units;
        const done = ui.busyButton(el, t('应用中…', 'Applying…'));
        const res = await api.post('prefs_set', nextPrefs);
        done();
        if (res.ok) {
          applyPreferences?.(nextPrefs);
        } else {
          toast(res.error || t('偏好设置保存失败', 'Failed to save preferences'));
        }
        refresh();
        return true;
      }

      if (act === 'diag-log-copy') {
        const logsSrc = (v3.diagnostics.logs && v3.diagnostics.logs.length)
          ? v3.diagnostics.logs
          : (live.diag?.logs || []).map(x => typeof x === 'string' ? { tag: 'sys', line: x } : { tag: x.tag || 'sys', line: x.line || ((x.time ? x.time + ' ' : '') + (x.msg || '')) });
        const filtered = logsSrc.filter(x => v3.diagnostics.logFilter === 'all' || x.tag === v3.diagnostics.logFilter || (v3.diagnostics.logFilter === 'pmic' && x.tag === 'power'));
        const text = filtered.map(x => x.line).join('\n');
        if (!text) {
          ui.feedback('v3:diag_logs', 'warn', t('暂无匹配日志可复制，请先点击刷新。', 'No matching logs to copy; click Refresh first.'));
          return true;
        }
        let copied = false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch {}
        if (!copied) {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch {}
        }
        if (copied) {
          toast(t('已复制脱敏日志至剪贴板', 'Copied redacted logs to clipboard'));
          ui.feedback('v3:diag_logs', 'ok', t('已复制 ' + filtered.length + ' 行脱敏日志', 'Copied ' + filtered.length + ' redacted log lines'));
        } else {
          ui.feedback('v3:diag_logs', 'warn', t('浏览器未授权剪贴板，请手动选中文本框复制。', 'Clipboard permission unavailable; copy manually.'));
        }
        return true;
      }

      if (act === 'diag-log-refresh' || act === 'diag-log-filter') {
        if (act === 'diag-log-filter') v3.diagnostics.logFilter = el.dataset.filter || 'all';
        const done = ui.busyButton(el, t('加载日志…', 'Loading…'));
        const res = await api.get('diag_logs', { tag: v3.diagnostics.logFilter });
        done();
        if (res.ok && Array.isArray(res.data?.logs)) {
          v3.diagnostics.logs = res.data.logs.map(x => ({ tag: x.tag || 'sys', line: x.line || ((x.time ? x.time + ' ' : '') + (x.msg || '')) }));
          refresh();
          if (act === 'diag-log-refresh') ui.feedback('v3:diag_logs', 'ok', t('已刷新脱敏日志', 'Refreshed redacted logs'));
        } else {
          const msg = res.error || t('刷新脱敏日志失败', 'Failed to refresh redacted logs');
          ui.feedback('v3:diag_logs', 'fail', msg);
          toast(msg);
          refresh();
        }
        return true;
      }

      if (act === 'speed-mode') {
        v3.diagnostics.speedMode = el.dataset.mode || 'direct';
        refresh();
        return true;
      }

      return false;
    }

    async function handleInput(el) {
      if (pagesAdv && await pagesAdv.handleInput(el)) return true;
      if (pagesSys && await pagesSys.handleInput(el)) return true;
      if (el.id === 'v3-sms-to') { v3.sms.draftTo = el.value || ''; return true; }
      if (el.id === 'v3-sms-body') { v3.sms.draftBody = el.value || ''; return true; }
      if (el.id === 'v3-dial-num') {
        v3.calls.dialInput = String(el.value || '').slice(0, 20);
        const clr = document.querySelector('[data-v3-action="dial-clear"]');
        if (clr) clr.disabled = !v3.calls.dialInput;
        return true;
      }
      if (el.id === 'v3-fwd-chan') {
        v3.forwarding.channel = el.value || 'bark';
        const f = el.closest('form');
        refresh();
        const nextForm = document.querySelector('[data-v3-form="forwarding"]');
        if (nextForm && f) nextForm.dataset.v3Dirty = '1';
        return true;
      }
      if (el.hasAttribute('data-v3-sim-time')) {
        if (el.dataset.v3SimTime === 'day') v3.sim.daySwitchTime = el.value || '08:00';
        else v3.sim.nightSwitchTime = el.value || '23:00';
        el.disabled = true;
        el.setAttribute('aria-busy', 'true');
        let res;
        try {
          res = await api.post('sim_policy_set', { scheduled: v3.sim.scheduledSwitch, day_time: v3.sim.daySwitchTime, night_time: v3.sim.nightSwitchTime });
        } finally {
          el.disabled = false;
          el.removeAttribute('aria-busy');
        }
        ui.feedback('v3:sim_sched', res?.ok ? 'ok' : 'fail', res?.ok ? t('定时切卡时段已保存', 'Schedule saved') : (res?.error || 'failed'));
        return true;
      }
      if (el.hasAttribute('data-vonr-volume')) {
        el.setAttribute('aria-busy', 'true');
        try {
          await audioVonr.setVolume(el.value);
        } finally {
          el.removeAttribute('aria-busy');
        }
        return true;
      }
      if (el.hasAttribute('data-v3-backup-file')) {
        const file = el.files?.[0];
        if (!file) return true;
        try {
          const txt = await file.text();
          const parsed = JSON.parse(txt);
          const res = await api.post('backup_restore', parsed);
          ui.feedback('v3:power_act', res.ok ? 'ok' : 'fail', res.ok ? t('备份已恢复（需视配置重载）', 'Backup restored') : (res.error || 'restore_failed'));
        } catch (err) {
          ui.feedback('v3:power_act', 'fail', t('备份 JSON 无效：', 'Invalid backup JSON: ') + err.message);
        }
        return true;
      }
      if (el.hasAttribute('data-v3-band')) {
        const b = Number(el.dataset.v3Band);
        const set = v3.tuning.draft[v3.tuning.ratTab];
        if (set) {
          if (el.checked) set.add(b); else set.delete(b);
          el.closest('.band-chip')?.classList.toggle('is-on', el.checked);
          v3.tuning.dirty = true;
          const card = el.closest('.band-lock-card');
          if (card) card.dataset.v3Dirty = '1';
        }
        return true;
      }
      if (el.dataset.v3Range === 'power-stop') {
        if (v3.power.mode !== 'custom') return false;
        const pct = Math.min(95, Math.max(50, Number(el.value || 80)));
        v3.power.stopPct = pct;
        v3.power.resumePct = Math.max(40, pct - 5);
        v3.power.mode = 'custom';
        const sliderBox = el.closest('.v3-slider-box');
        if (sliderBox) {
          sliderBox.hidden = false;
          sliderBox.classList.remove('is-standby');
        }
        const stopTxt = document.querySelector('[data-power-stop-text]');
        if (stopTxt) stopTxt.textContent = pct + '% ' + t('停充 · ', 'stop · ') + v3.power.resumePct + '% ' + t('恢复补电（5% 迟滞防抖）', 'resume (5% hysteresis)');
        document.querySelectorAll('[data-v3-action="power-mode"]').forEach(btn => {
          btn.setAttribute('aria-pressed', btn.dataset.mode === 'custom' ? 'true' : 'false');
        });
        const modeDesc = document.querySelector('[data-power-mode-desc]');
        if (modeDesc) modeDesc.textContent = t(
          '自定义上限：充至 ' + pct + '% 自动锁存 PM7550B 真零流旁路，回落至 ' + v3.power.resumePct + '%（5% 迟滞）以下才恢复补电。',
          'Custom limit: latches PM7550B zero-current bypass at ' + pct + '% and resumes charging only below ' + v3.power.resumePct + '% (5% hysteresis).'
        );
        clearTimeout(powerStopTimer);
        el.setAttribute('aria-busy', 'true');
        if (sliderBox) sliderBox.classList.add('is-busy');
        powerStopTimer = setTimeout(async () => {
          powerStopTimer = null;
          let res;
          try {
            res = await api.post('power_set', { mode: 'custom', stop_pct: pct, limit_pct: pct, hysteresis_pct: 5, force_bypass_now: false, force_bypass: false });
            if (res.ok && res.data) {
              applyPowerPayload(res.data);
              products.v3.syncScreenFrame();
            }
            refresh();
            if (res.ok) ui.feedback('v3:power_mode', 'ok', t('充电策略已保存并核验读回', 'Charging mode saved & verified'));
            else if (!res.conflict && !res.authRequired) ui.feedback('v3:power_mode', 'fail', res.error || 'failed');
          } finally {
            el.removeAttribute('aria-busy');
            if (sliderBox) sliderBox.classList.remove('is-busy');
            const curEl = document.querySelector('[data-v3-range="power-stop"]');
            if (curEl) {
              curEl.removeAttribute('aria-busy');
              curEl.closest('.v3-slider-box')?.classList.remove('is-busy');
            }
          }
        }, 120);
        return true;
      }
      if (el.dataset.v3Select) {
        const k = el.dataset.v3Select;
        const val = el.value;
        if (k === 'cell_mode') {
          const prev = v3.cellular.mode;
          const ok = await ui.confirm({
            title: t('更改网络制式？', 'Change network mode?'),
            body: '<p>' + t('切换制式会让移动网络重新注册，移动数据会中断约 10–20 秒；管理页面不受影响。', 'Modem re-registers; cellular data drops for ~10–20 s while admin stays up.') + '</p>',
            changes: [{ label: t('网络制式', 'Network mode'), before: prev, after: val }],
            ok: t('应用', 'Apply')
          });
          if (!ok) { el.value = prev; return true; }
          const modePayload = val === 'nr_sa' ? '5g_sa' : (val === 'nr_nsa' ? '5g_4g' : (val === 'lte' ? '4g_only' : 'auto'));
          el.disabled = true;
          el.setAttribute('aria-busy', 'true');
          let res;
          try {
            res = await api.post('set_mode', { mode: modePayload });
          } finally {
            el.disabled = false;
            el.removeAttribute('aria-busy');
          }
          if (res?.ok) { v3.cellular.mode = val; ui.feedback('v3:cell_mode', 'ok', t('网络制式已切换', 'Network mode updated')); }
          else { el.value = prev; ui.feedback('v3:cell_mode', 'fail', res?.error || 'failed'); }
          return true;
        }
        if (k === 'usb_proto') {
          const prev = v3.usb.proto || 'ncm';
          if (val === prev) return true;
          const ok = await ui.confirm({
            title: t('切换 USB 网卡协议？', 'Switch USB NIC protocol?'),
            body: '<p>' + t('切换 USB Gadget 驱动协议会重建有线网卡连接（约 2–3 秒），管理页面稍后自动恢复。', 'Switching USB gadget protocol re-enumerates the USB NIC (~2–3 s); admin reconnects automatically.') + '</p>',
            changes: [{ label: t('USB 网卡协议', 'USB protocol'), before: prev.toUpperCase(), after: val.toUpperCase() }],
            ok: t('应用', 'Apply')
          });
          if (!ok) { el.value = prev; return true; }
          el.disabled = true;
          el.setAttribute('aria-busy', 'true');
          let res;
          try {
            res = await api.post('usb_set', { mode: val, proto: val });
          } finally {
            el.disabled = false;
            el.removeAttribute('aria-busy');
          }
          if (res?.ok) {
            v3.usb.proto = val;
            live.usb.protocol = val;
            toast(t('USB 协议已保存并重建枚举', 'USB protocol saved'));
            refresh();
          } else {
            el.value = prev;
            if (!res?.conflict && !res?.authRequired) toast(t('保存失败：', 'Save failed: ') + (res?.error || 'failed'));
          }
          return true;
        }
        if (k === 'otg_mode') {
          const prev = v3.power.otgMode || 'off';
          if (val !== 'off' && val !== prev) {
            const okOtg = await ui.confirm({
              title: t('开启 Type-C 反向供电？', 'Enable Type-C reverse OTG power?'),
              body: '<p>' + t('切换至 OTG 对外供电（PR_Swap）会断开有线供电与 USB-C 有线网卡管理连接。确认继续？', 'Switching to OTG output (PR_Swap) disconnects USB power and USB-C networking. Continue?') + '</p>',
              changes: [{ label: t('OTG 模式', 'OTG mode'), before: prev, after: val }],
              ok: t('确认切换', 'Enable OTG'),
              danger: true
            });
            if (!okOtg) { el.value = prev; return true; }
          }
        }
        const selMap = {
          otg_mode: () => api.post('reverse_charge', { mode: val === '18w' ? 2 : (val === '5v' ? 1 : 0) }),
          ttl_mode: () => api.post('ttl_set', { mode: val, ttl: val === '65' ? 65 : (val === '64' ? 64 : v3.multiwan.customTtl) }),
          perf_profile: () => api.post('perf_set', { profile: val === 'cool' ? 'powersave' : (val === 'throughput' ? 'turbo' : 'balanced') }),
          vm_rings: () => api.post('voice_set', { ring_seconds: Number(val) }),
          scr_timeout: () => api.post('screen_set', { timeout_sec: Number(val) }),
          ota_channel: () => api.post('ota_set', { channel: val }),
          sess_ttl: () => api.post('account_ssh_set', { session_ttl_sec: Number(val) })
        };
        if (selMap[k]) {
          el.disabled = true;
          el.setAttribute('aria-busy', 'true');
          let res;
          try {
            res = await selMap[k]();
          } finally {
            el.disabled = false;
            el.removeAttribute('aria-busy');
          }
          if (res?.ok) {
            if (k === 'otg_mode') {
              v3.power.otgMode = val;
              if (res.data) applyPowerPayload(res.data);
              ui.feedback('v3:otg_mode', 'ok', val === 'off' ? t('已切换为受电优先 (等待 PR_Swap 至 sink)', 'OTG disabled (requesting PR_Swap to sink)') : t('OTG 对外供电档位已更新', 'OTG output mode updated'));
              refresh();
            }
            if (k === 'ttl_mode') v3.multiwan.ttlMode = val;
            if (k === 'perf_profile') {
              if (res.data) applyBootstrapBundle({ perf: res.data });
              v3.performance.thermalProfile = val;
              ui.feedback('v3:perf_profile', 'ok', t('温控与调度档位已应用', 'Thermal & performance profile applied'));
              refresh();
            }
            if (k === 'vm_rings') v3.voicemail.ringSeconds = String(val);
            toast(t('设置已保存', 'Saved'));
          } else if (!res?.conflict && !res?.authRequired) {
            toast(t('保存失败：', 'Save failed: ') + (res?.error || 'failed'));
          }
          return true;
        }
      }
      return false;
    }

    async function handleSubmit(form) {
      if (pagesAdv && await pagesAdv.handleSubmit(form)) return true;
      if (pagesSys && await pagesSys.handleSubmit(form)) return true;
      const kind = form.dataset?.v3Form;
      if (!kind) return false;

      const submitBtn = (form.id && document.querySelector('button[form="' + form.id + '"][type="submit"]')) || form.querySelector('[type="submit"]');
      const formBaseRev = Number(form.dataset?.baseRev || v3._baseRev?.[kind] || 0);
      const revOpt = (Number.isInteger(formBaseRev) && formBaseRev >= 1) ? { expectedRev: formBaseRev } : {};
      if (kind === 'usb-mac') {
        const macVal = String(form.elements.mac_clone?.value || '').trim();
        if (macVal) {
          if (!/^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(macVal)) {
            ui.feedback('v3:usb_mac', 'fail', t('MAC 地址格式无效（须为 AA:BB:CC:DD:EE:FF）', 'Invalid MAC format (expected AA:BB:CC:DD:EE:FF)'));
            return true;
          }
          const firstOctet = parseInt(macVal.slice(0, 2), 16);
          if ((firstOctet & 1) !== 0 || macVal === '00:00:00:00:00:00') {
            ui.feedback('v3:usb_mac', 'fail', t('须使用单播非全零 MAC 地址（首字节最低位为 0）', 'Must be a non-zero unicast MAC address'));
            return true;
          }
        }
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('usb_set', { mac_clone: macVal ? macVal.toUpperCase() : '' }, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          if (res.data) applyBootstrapBundle({ usb: res.data });
          else { v3.usb.macClone = macVal ? macVal.toUpperCase() : ''; live.usb.macClone = v3.usb.macClone; }
          refresh();
          ui.feedback('v3:usb_mac', 'ok', macVal ? t('USB MAC 克隆已保存', 'USB MAC clone saved') : t('已恢复出厂默认 USB MAC', 'Restored default USB MAC'));
        } else if (!res?.conflict && !res?.authRequired) {
          ui.feedback('v3:usb_mac', 'fail', res.error || 'invalid_mac');
        }
        return true;
      }
      if (kind === 'sim-pin') {
        const pinVal = (form.elements.pin?.value || '').trim();
        const pukVal = (form.elements.puk?.value || '').trim();
        const slot = Number(v3.sim.activeSlot || 1);
        const pinPayload = pukVal ? { slot, puk: pukVal, new_pin: pinVal, pin: pinVal } : { slot, pin: pinVal };
        const done = ui.busyButton(submitBtn, t('解锁中…', 'Unlocking…'));
        const res = await api.post('sim_pin_unlock', pinPayload, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          live.simPin.mode = 'ok';
          refresh();
          ui.feedback('v3:sim_pin', 'ok', t('SIM 解锁成功', 'SIM unlocked'));
        } else {
          if (res.data?.pin_retries !== undefined) live.simPin.pinRetries = Number(res.data.pin_retries);
          ui.feedback('v3:sim_pin', 'fail', res.error || 'pin_unlock_failed');
        }
        return true;
      }
      if (kind === 'usage-quota') {
        const newDay = Number(form.elements.day?.value);
        if (Number.isFinite(newDay) && newDay !== v3.usage.resetDay) {
          const ok = await ui.confirm({
            title: t('修改清零日？', 'Change the reset day?'),
            body: '<p>' + t('修改清零日后，设备可能清零本月已用流量（当前 ', 'After the reset day changes, the device may clear this month’s usage (now ') + v3.usage.monthGb.toFixed(1) + ' GB' + t('）。如果被清零，可以在本页恢复本月用量。', '). If cleared, you can restore it on this page.') + '</p>',
            changes: [{ label: t('每月结算清零日', 'Reset day'), before: String(v3.usage.resetDay), after: String(newDay) }],
            ok: t('保存', 'Save')
          });
          if (!ok) return true;
        }
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('traffic_set', {
          quota_gb: Number(form.elements.limit?.value),
          reset_day: newDay,
          used_gb: Number(form.elements.used?.value),
          warn_pct: Number(form.elements.warn?.value)
        }, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          if (res.data) applyBootstrapBundle({ traffic: res.data });
          refresh();
        }
        ui.feedback('v3:usage_form', res.ok ? 'ok' : 'fail', res.ok ? t('流量配额与账期已保存', 'Quota & billing cycle saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'apn-save') {
        const fbKey = form.closest('#overlay') ? 'v3:apn_sheet' : 'v3:apn_form';
        const apnVal = (form.elements.apn?.value || '').trim();
        const modeVal = form.elements.mode?.value || 'manual';
        if (modeVal === 'manual' && (!apnVal || !/^[A-Za-z0-9._-]{1,62}$/.test(apnVal))) {
          const msg = t('请输入合法的 APN 名称（1–62 位字母、数字、点或连字符）', 'Enter a valid APN (1-62 chars: A-Z, 0-9, . _ -)');
          ui.feedback(fbKey, 'fail', msg);
          toast(msg);
          return true;
        }
        const passVal = form.elements.password?.value || '';
        if (passVal && (passVal.includes('••') || /^[•*]+$/.test(passVal))) {
          const msg = t('请直接输入新的 APN 密码（留空表示保持不变），不可提交掩码占位符', 'Enter a real APN password (or leave blank to keep), not masked placeholders');
          ui.feedback(fbKey, 'fail', msg);
          toast(msg);
          return true;
        }
        const apnPayload = {
          id: form.elements.id?.value || undefined,
          name: form.elements.name?.value?.trim() || undefined,
          mode: modeVal,
          apn: apnVal,
          pdp_type: form.elements.pdp_type?.value || 'IPV4V6',
          auth: form.elements.auth?.value || 'NONE',
          username: form.elements.username?.value?.trim() || '',
          save_profile: form.elements.save_profile ? (form.elements.save_profile.value === '1' || !!form.elements.save_profile.checked) : true
        };
        if (passVal) apnPayload.password = passVal;
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('apn_set', apnPayload, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          if (res.data) applyBootstrapBundle({ apn: res.data });
          if (form.closest('#overlay')) {
            deps.closeDialog?.(() => { refresh(); ui.feedback('v3:apn_form', 'ok', t('APN 配置已保存', 'APN saved')); }, true);
          } else {
            refresh();
            ui.feedback('v3:apn_form', 'ok', t('APN 配置已保存并应用', 'APN saved & applied'));
          }
        } else {
          const code = res.error || res.data?.error || 'failed';
          const errMsg = code === 'invalid_apn'
            ? t('请输入合法的 APN 名称（1–62 位字母、数字、点或连字符）', 'Enter a valid APN (1-62 chars: A-Z, 0-9, . _ -)')
            : (code === 'masked_secret_rejected'
              ? t('不可提交脱敏密码占位符，请留空或输入真实密码', 'Masked password placeholder rejected; leave blank or enter real password')
              : code);
          ui.feedback(fbKey, 'fail', errMsg);
          toast(errMsg);
        }
        return true;
      }
      if (kind === 'wisp-connect') {
        const keyVal = form.elements.key?.value || '';
        if (keyVal && (/^[•*]+$/.test(keyVal) || keyVal.includes('••'))) {
          ui.feedback('v3:wisp_connect', 'fail', t('请输入完整 Wi-Fi 密码，不可提交脱敏占位符', 'Enter the real Wi-Fi password, not masked placeholders'));
          return true;
        }
        const done = ui.busyButton(submitBtn, t('连接中…', 'Connecting…'));
        const res = await api.post('repeater_set', {
          enabled: true,
          ssid: form.elements.ssid?.value || '',
          bssid: form.elements.bssid?.value || '',
          encryption: form.elements.encryption?.value || 'sae-mixed',
          key: keyVal
        }, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          deps.closeDialog?.(() => {
            sectionCacheLoaded.delete('relay');
            hydrateSection('relay');
            toast(t('正在连接上游 Wi-Fi…', 'Connecting upstream Wi-Fi…'));
          }, true);
        } else {
          ui.feedback('v3:wisp_connect', 'fail', res.error || 'failed');
        }
        return true;
      }
      if (kind === 'sms-send') {
        const number = (form.elements.to?.value || '').trim();
        const text = (form.elements.body?.value || '').trim();
        if (number.replace(/[^0-9+]/g, '').length < 3 || !text) {
          const msg = t('请输入有效的收件号码与短信正文', 'Enter a valid recipient number and message');
          ui.feedback('v3:sms_send', 'fail', msg);
          toast(msg);
          return true;
        }
        const done = ui.busyButton(submitBtn, t('发送中…', 'Sending…'));
        const res = await api.post('sms_send', { number, text }, { noReconcile: true, timeoutMs: 25000 });
        done();
        if (res.ok) {
          clearFormDirty(form);
          form.elements.body.value = '';
          v3.sms.draftBody = '';
          ui.feedback('v3:sms_send', 'ok', t('短信已发送', 'SMS sent'));
          sectionCacheLoaded.delete('sms');
          hydrateSection('sms');
        } else if (res.unknownOutcome) {
          ui.feedback('v3:sms_send', 'unknown', t('短信发送请求超时（结果未知）：可能已提交至运营商网关，请先向收件人确认后再决定是否重发。', 'SMS request timed out (outcome unknown): confirm receipt with the recipient before retrying to avoid duplicate billing.'));
        } else {
          const code = res.error || res.data?.error || 'sms_send_failed';
          const errMsg = code === 'invalid_sms_params'
            ? t('请输入有效的收件号码与短信正文', 'Enter a valid recipient number and message')
            : code;
          ui.feedback('v3:sms_send', 'fail', errMsg);
          toast(errMsg);
        }
        return true;
      }
      if (kind === 'contact-add') {
        const name = (form.elements.name?.value || '').trim();
        const phone = (form.elements.phone?.value || '').trim();
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('contacts_add', { name, phone }, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          const item = normalizeContactList([res.data?.contact || { id: res.data?.id || ('ct-' + Date.now()), name, phone, phone_masked: res.data?.phone_masked || '' }])[0];
          v3.calls.contacts.unshift(item);
          deps.closeDialog(() => { refresh(); toast(t('联系人已保存', 'Contact saved')); }, true);
        } else {
          toast(res.error || 'failed');
        }
        return true;
      }
      if (kind === 'vm-greeting') {
        const text = (form.elements.greeting?.value || '').trim();
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('voice_set', { greeting_text: text, vm_greeting_text: text }, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          if (res.data) applyBootstrapBundle({ voice: res.data });
        }
        ui.feedback('v3:vm_form', res.ok ? 'ok' : 'fail', res.ok ? t('语音留言问候语已保存', 'Greeting script saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'forwarding') {
        const ch = form.elements.channel?.value || v3.forwarding.channel || 'bark';
        v3.forwarding.channel = ch;
        const events = {};
        for (const ek of ['sms', 'call', 'lowBat', 'highTemp', 'chgDone', 'quota']) {
          const inp = form.elements['ev_' + ek];
          if (inp) { events[ek] = !!inp.checked; v3.forwarding.events[ek] = events[ek]; }
        }
        const body = { channel: ch, events };
        if (ch === 'telegram') {
          if (form.elements.tg_chat_id) body.tg_chat_id = form.elements.tg_chat_id.value.trim();
          if (form.elements.tg_api_base) body.tg_api_base = form.elements.tg_api_base.value.trim();
        } else if (ch === 'webhook') {
          if (form.elements.webhook_method) body.webhook_method = form.elements.webhook_method.value;
        } else if (ch === 'bark' && form.elements.server) {
          body.server = form.elements.server.value.trim();
        }
        const secVal = form.elements.secret?.value?.trim();
        if (secVal && !secVal.includes('••') && !/^[•*]+$/.test(secVal)) {
          if (ch === 'telegram') body.tg_bot_token = secVal;
          else if (ch === 'wecom') body.wecom_webhook = secVal;
          else if (ch === 'webhook') body.webhook_url = secVal;
          else body.device_key = secVal;
        }
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('bark_set', body, revOpt);
        done();
        if (res.ok && res.data) applyBootstrapBundle({ bark: res.data });
        if (res.ok) {
          clearFormDirty(form);
          if (form.elements.secret) form.elements.secret.value = '';
        }
        refresh();
        ui.feedback('v3:fwd_form', res.ok ? 'ok' : 'fail', res.ok ? t('推送配置已保存', 'Push settings saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'sip') {
        const extVal = (form.elements.ext?.value || '').trim();
        if (!/^[A-Za-z0-9_.-]{1,32}$/.test(extVal)) {
          const msg = t('SIP 分机账号需为 1–32 位字母、数字或 _.-', 'SIP extension must be 1-32 chars (A-Z, 0-9, _.-)');
          ui.feedback('v3:sip_form', 'fail', msg);
          toast(msg);
          return true;
        }
        const payload = { ext: extVal, lan_trust: false };
        const sec = form.elements.secret?.value || '';
        if (sec && (sec.includes('••') || /^[•*]+$/.test(sec.trim()))) {
          const msg = t('请输入新的 SIP 鉴权密钥（留空表示保持不变），不可提交掩码占位符', 'Enter a real SIP secret (or leave blank to keep), not masked placeholders');
          ui.feedback('v3:sip_form', 'fail', msg);
          toast(msg);
          return true;
        }
        if (sec.length > 0 && sec.trim().length === 0) {
          const msg = t('SIP 鉴权密钥不可全为空格', 'SIP secret cannot be only whitespace');
          ui.feedback('v3:sip_form', 'fail', msg);
          toast(msg);
          return true;
        }
        const cleanSec = sec.trim();
        if (cleanSec) payload.secret = cleanSec;
        const enablingSip = !!form.elements.enabled?.checked || v3.sip.enabled;
        if (enablingSip && !v3.sip.secretMasked && !payload.secret) {
          const msg = t('启用 SIP 分机前请先设置非空鉴权密钥', 'Set a non-empty SIP secret before enabling SIP');
          ui.feedback('v3:sip_form', 'fail', msg);
          toast(msg);
          return true;
        }
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('sip_set', payload, revOpt);
        done();
        if (res.ok) {
          clearFormDirty(form);
          v3.sip.ext = payload.ext || v3.sip.ext;
          v3.sip.lanTrust = false;
          if (payload.secret) v3.sip.secretMasked = '••••••••';
          if (form.elements.secret) form.elements.secret.value = '';
          const sr = await api.get('sip_status');
          if (sr.ok && sr.data) {
            Object.assign(v3.sip, sr.data);
            if (sr.data.sip_lan_trust !== undefined || sr.data.lan_trust !== undefined || sr.data.lanTrust !== undefined) {
              v3.sip.lanTrust = !!(sr.data.sip_lan_trust ?? sr.data.lan_trust ?? sr.data.lanTrust);
            }
          }
          refresh();
        }
        const code = res.error || res.data?.error || 'failed';
        const sipErr = code === 'sip_secret_required'
          ? t('启用 SIP 分机前请先设置非空鉴权密钥', 'Set a non-empty SIP secret before enabling SIP')
          : (code === 'invalid_sip_ext'
            ? t('SIP 分机账号需为 1–32 位字母、数字或 _.-', 'SIP extension must be 1-32 chars (A-Z, 0-9, _.-)')
            : code);
        ui.feedback('v3:sip_form', res.ok ? 'ok' : 'fail', res.ok ? t('SIP 分机配置已保存', 'SIP settings saved') : sipErr);
        if (!res.ok) toast(sipErr);
        return true;
      }
      if (kind === 'lan-cfg') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('lan_set', {
          ipaddr: form.elements.ipaddr?.value?.trim(),
          netmask: form.elements.netmask?.value?.trim(),
          dhcp_start: Number(form.elements.dhcp_start?.value || 100),
          dhcp_limit: Number(form.elements.dhcp_limit?.value || 150),
          leasetime: String(form.elements.lease_hours?.value || '12') + 'h',
          dns_servers: form.elements.dns_servers?.value?.trim()
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ lan: res.data }); refresh(); }
        ui.feedback('v3:lan_form', res.ok ? 'ok' : 'fail', res.ok ? t('LAN 配置已保存', 'LAN saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'ipv6') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('ipv6_set', {
          mode: form.elements.mode?.value,
          ra_mode: form.elements.ra?.value,
          mtu: Number(form.elements.mtu?.value)
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ ipv6: res.data }); refresh(); }
        ui.feedback('v3:ipv6_form', res.ok ? 'ok' : 'fail', res.ok ? t('IPv6 配置已保存', 'IPv6 settings saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'multiwan') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('multiwan_set', {
          primary: form.elements.primary?.value,
          ttl_mode: form.elements.ttl_mode?.value,
          custom_ttl: form.elements.customTtl ? Number(form.elements.customTtl.value) : undefined
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ ttl: res.data }); refresh(); }
        ui.feedback('v3:mwan_form', res.ok ? 'ok' : 'fail', res.ok ? t('多上行与 TTL 策略已保存', 'Multi-WAN saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'qos') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('qos_set', {
          dl_mbps: Number(form.elements.dl?.value),
          ul_mbps: Number(form.elements.ul?.value)
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ qos: res.data }); refresh(); }
        ui.feedback('v3:qos_form', res.ok ? 'ok' : 'fail', res.ok ? t('QoS 整形参数已保存', 'QoS limits saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'task-add') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('tasks_set', {
          action_op: 'add',
          name: form.elements.name?.value?.trim() || form.elements.kind?.value,
          kind: form.elements.kind?.value || 'time_sync',
          time_hhmm: form.elements.time_hhmm?.value || '04:00',
          days: '*'
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ tasks: res.data }); refresh(); }
        ui.feedback('v3:tasks_form', res.ok ? 'ok' : 'fail', res.ok ? t('定时任务已添加并写入 cron', 'Task saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'recovery') {
        const tgts = String(form.elements.targets?.value || '').split(/[,\s]+/).filter(Boolean);
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('recovery_set', {
          interval_sec: Number(form.elements.interval?.value || 60),
          ping_targets: tgts,
          action: form.elements.action?.value || 'redial'
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ recovery: res.data }); refresh(); }
        ui.feedback('v3:rec_form', res.ok ? 'ok' : 'fail', res.ok ? t('自愈参数已保存', 'Recovery settings saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'screen-pin') {
        const body = {
          brightness: Number(form.elements.brightness?.value || 65),
          timeout_sec: Number(form.elements.timeout_sec?.value || 120)
        };
        const pinVal = (form.elements.pin?.value || '').trim();
        if (pinVal) {
          if (!/^\d{4}$/.test(pinVal) || pinVal === '0000') {
            ui.feedback('v3:scr_pin_form', 'fail', t('请输入有效 4 位数字 PIN（不可使用默认 0000）', 'Enter a valid 4-digit PIN (0000 is disallowed)'));
            return true;
          }
          body.pin = pinVal;
          body.lock_enabled = true;
        }
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('screen_set', body, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ screen: res.data }); refresh(); }
        ui.feedback('v3:scr_pin_form', res.ok ? 'ok' : 'fail', res.ok ? t('屏幕参数已同步并持久化', 'Screen settings saved') : (res.error === 'pin_required' ? t('请先设置 4 位数字 PIN 后再开启屏幕锁', 'Set a 4-digit PIN before enabling screen lock') : (res.error || 'failed')));
        return true;
      }
      if (kind === 'root-password') {
        const cur = form.elements.cur.value, next = form.elements.next.value, cfm = form.elements.confirm.value;
        if (next.length < 8 || next !== cfm) {
          ui.feedback('v3:root_pw', 'fail', t('新口令需不少于 8 位且两次一致', 'New passwords must match (≥ 8 chars)'));
          return true;
        }
        const done = ui.busyButton(submitBtn, t('更新中…', 'Updating…'));
        const res = await api.post('account_passwd', { current_password: cur, new_password: next }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); form.reset(); }
        ui.feedback('v3:root_pw', res.ok ? 'ok' : 'fail', res.ok ? t('root 口令已更新，其余会话已注销', 'root password updated') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'ssh-key-add') {
        const pubkey = (form.elements.pubkey?.value || '').trim();
        const done = ui.busyButton(submitBtn, t('添加中…', 'Adding…'));
        const res = await api.post('ssh_keys_add', { pubkey }, revOpt);
        done();
        if (res.ok && res.data) {
          clearFormDirty(form);
          form.reset();
          applyBootstrapBundle({ ssh_keys: res.data });
          refresh();
          ui.feedback('v3:ssh_key', 'ok', t('SSH 公钥已添加', 'SSH key added'));
        } else {
          ui.feedback('v3:ssh_key', 'fail', res.error || 'failed');
        }
        return true;
      }
      if (kind === 'firewall-rule') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('firewall_set', {
          rule_op: 'add',
          name: form.elements.name?.value?.trim() || 'WAN Rule',
          proto: form.elements.proto?.value || 'tcp',
          dport: Number(form.elements.dport?.value || 0),
          target: form.elements.target?.value || 'ACCEPT'
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ firewall: res.data }); refresh(); }
        ui.feedback('v3:fw_form', res.ok ? 'ok' : 'fail', res.ok ? t('规则已下发至 firewall4', 'Applied to firewall4') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'dmz-host') {
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('firewall_set', { dmz_ip: form.elements.dmzHost?.value?.trim() || '' }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ firewall: res.data }); refresh(); }
        ui.feedback('v3:dmz_form', res.ok ? 'ok' : 'fail', res.ok ? t('DMZ 主机已保存', 'DMZ host saved') : (res.error || 'failed'));
        return true;
      }
      if (kind === 'port-forward') {
        const tgt = String(form.elements.target?.value || '').trim().split(':');
        const extPort = Number(form.elements.extPort?.value || 0);
        const done = ui.busyButton(submitBtn, t('保存中…', 'Saving…'));
        const res = await api.post('forward_set', {
          action_op: 'add',
          name: form.elements.name?.value?.trim() || ('Rule ' + extPort),
          proto: form.elements.proto?.value || 'tcp',
          src_dport: extPort,
          dest_ip: tgt[0] || '',
          dest_port: Number(tgt[1] || extPort)
        }, revOpt);
        done();
        if (res.ok) { clearFormDirty(form); if (res.data) applyBootstrapBundle({ forward: res.data }); refresh(); }
        ui.feedback('v3:pf_form', res.ok ? 'ok' : 'fail', res.ok ? t('端口转发规则已保存', 'Forwarding rule saved') : (res.error || 'port_conflict'));
        return true;
      }
      return false;
    }

    function bindBatteryChartProduction(root) {
      const shell = root?.querySelector?.('[data-bchart]');
      if (!shell || shell._bchartBound) return;
      let pts = [];
      try { pts = JSON.parse(shell.dataset.bchartPts || '[]'); } catch {}
      if (!pts.length) return;
      shell._bchartBound = true;
      const wrap = shell.querySelector('.v3-bchart-wrap');
      const svg = shell.querySelector('.v3-bchart-svg');
      const line = shell.querySelector('[data-bchart-line]');
      const dotSoc = shell.querySelector('[data-bchart-dot-soc]');
      const dotTemp = shell.querySelector('[data-bchart-dot-temp]');
      const dotPwr = shell.querySelector('[data-bchart-dot-pwr]');
      const elTs = shell.querySelector('[data-bchart-ts]');
      const elStage = shell.querySelector('[data-bchart-stage]');
      const elSoc = shell.querySelector('[data-bchart-soc]');
      const elPwr = shell.querySelector('[data-bchart-pwr]');
      const elTemp = shell.querySelector('[data-bchart-temp]');
      const elVolt = shell.querySelector('[data-bchart-volt]');
      const elHint = shell.querySelector('[data-bchart-hint]');
      let activeIdx = Number.isInteger(v3.power.chartPinIdx) ? Math.max(0, Math.min(pts.length - 1, v3.power.chartPinIdx)) : (pts.length - 1);

      const applyIdx = idx => {
        const i = Math.max(0, Math.min(pts.length - 1, idx));
        activeIdx = i;
        const pt = pts[i];
        const sm = POWER_STAGE_META[pt.s] || POWER_STAGE_META.b;
        if (line) { line.setAttribute('x1', String(pt.x)); line.setAttribute('x2', String(pt.x)); }
        if (dotSoc) { dotSoc.setAttribute('cx', String(pt.x)); dotSoc.setAttribute('cy', String(pt.ys)); }
        if (dotTemp) { dotTemp.setAttribute('cx', String(pt.x)); dotTemp.setAttribute('cy', String(pt.yt)); }
        if (dotPwr) { dotPwr.setAttribute('cx', String(pt.x)); dotPwr.setAttribute('cy', String(pt.yp)); }
        if (elTs) elTs.textContent = pt.ts;
        if (elStage) {
          elStage.textContent = t(sm.zh, sm.en);
          elStage.className = 'v3-capsule' + (sm.tone ? (' ' + sm.tone) : '');
        }
        if (elSoc) elSoc.textContent = pt.soc + '%';
        if (elPwr) elPwr.textContent = fmtPowerWatts(pt.pw);
        if (elTemp) elTemp.textContent = Number(pt.tc).toFixed(1) + ' °C';
        if (elVolt) elVolt.textContent = (Number(pt.mv) / 1000).toFixed(2) + ' V';
        if (elHint) {
          elHint.textContent = Number.isInteger(v3.power.chartPinIdx)
            ? t('已锁定 · 点按取消', 'Pinned · tap to release')
            : t('移动指针或点按查看时刻', 'Hover or tap to inspect');
        }
      };

      const indexFromClientX = clientX => {
        const rect = svg?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return pts.length - 1;
        const svgX = ((clientX - rect.left) / rect.width) * 680;
        const ratio = Math.max(0, Math.min(1, (svgX - 54) / 572));
        return Math.round(ratio * (pts.length - 1));
      };

      if (wrap) {
        wrap.addEventListener('pointermove', e => {
          if (Number.isInteger(v3.power.chartPinIdx) && e.buttons === 0) return;
          applyIdx(indexFromClientX(e.clientX));
        });
        wrap.addEventListener('pointerdown', e => {
          const idx = indexFromClientX(e.clientX);
          if (e.pointerType === 'touch') {
            v3.power.chartPinIdx = idx;
          }
          applyIdx(idx);
        });
        wrap.addEventListener('click', e => {
          if (e.detail === 0) return;
          const idx = indexFromClientX(e.clientX);
          if (v3.power.chartPinIdx === idx) {
            v3.power.chartPinIdx = null;
            applyIdx(pts.length - 1);
          } else {
            v3.power.chartPinIdx = idx;
            applyIdx(idx);
          }
        });
        wrap.addEventListener('pointerleave', () => {
          applyIdx(Number.isInteger(v3.power.chartPinIdx) ? v3.power.chartPinIdx : (pts.length - 1));
        });
        wrap.addEventListener('keydown', e => {
          const step = e.shiftKey ? 5 : 1;
          if (e.key === 'ArrowLeft') { e.preventDefault(); v3.power.chartPinIdx = Math.max(0, activeIdx - step); applyIdx(v3.power.chartPinIdx); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); v3.power.chartPinIdx = Math.min(pts.length - 1, activeIdx + step); applyIdx(v3.power.chartPinIdx); }
          else if (e.key === 'Home') { e.preventDefault(); v3.power.chartPinIdx = 0; applyIdx(0); }
          else if (e.key === 'End') { e.preventDefault(); v3.power.chartPinIdx = null; applyIdx(pts.length - 1); }
        });
      }
    }

    function afterRender(rootEl) {
      const root = rootEl || document;
      bindBatteryChartProduction(root);
      const lanForm = root.querySelector('form[data-v3-form="lan-cfg"]');
      if (lanForm) {
        const meta = lanForm.querySelector('.form-footer-meta');
        if (meta && !lanForm.querySelector('[data-feedback="v3:lan_form"]')) {
          const p = document.createElement('p');
          p.className = 'feedback';
          p.setAttribute('data-feedback', 'v3:lan_form');
          p.setAttribute('aria-live', 'polite');
          meta.appendChild(p);
        }
      }
      pagesAdv?.afterRender?.(root);
      pagesSys?.afterRender?.(root);
      const curApiRev = Number(api?.getRev?.() || 0);
      if (curApiRev >= 1) {
        if (!v3._baseRev) v3._baseRev = {};
        root.querySelectorAll('form[data-v3-form], form[data-client-note], form[data-access-add]').forEach(f => {
          if (f.dataset.v3Dirty !== '1') {
            const fk = f.dataset.v3Form;
            if (f.dataset.revSource === 'snapshot' || (fk && (pagesSys?.ownsForm?.(fk) || pagesAdv?.ownsForm?.(fk)))) {
              if (fk && f.dataset.baseRev) v3._baseRev[fk] = Number(f.dataset.baseRev);
              return;
            }
            f.dataset.baseRev = String(curApiRev);
            if (fk) v3._baseRev[fk] = curApiRev;
          }
        });
      }
      ui.paint?.(root);
    }

    function discardDirty(scene) {
      if (scene === 'tuning') {
        clearTuningDirty();
        if (v3.tuning) {
          v3.tuning.draft = {
            nr: new Set(v3.tuning.nrLocked || []),
            lte: new Set(v3.tuning.lteLocked || [])
          };
        }
      }
      if (pagesAdv?.hasScene(scene)) pagesAdv.discard(scene);
    }

    return {
      live,
      isPointerBusyInMain,
      isWispActiveRoute,
      resetMockDefaults,
      syncWifiBandToForm,
      syncScreenFrameTelemetry,
      renderScene,
      maskedValue,
      applyStatusPayload,
      applyPowerPayload,
      applyBootPayload,
      applyBootstrapBundle,
      onBootstrap,
      hydrateSection,
      installRendererHooks,
      handleSwitch,
      handleClick,
      handleInput,
      handleSubmit,
      afterRender,
      discardDirty,
      resetSectionCache: () => {
        sectionCacheLoaded.clear();
        sectionCacheRev.clear();
      }
    };
  }

  window.PinnV3Bridge = { create };
})();
