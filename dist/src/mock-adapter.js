/* SPDX-License-Identifier: Apache-2.0 */
/*
 * PINN Pure-Frontend Static Demo Adapter (Layer 3 — Apache-2.0)
 *
 * Strictly isolated from production device builds (`web/scripts/build-web.mjs`).
 * Injected ONLY into static interactive demo builds by `tools/export_public_web.mjs`
 * to serve `/cgi-bin/u60-api` and shellless `/cgi-bin/luci/` previews in-browser
 * using synthetic redacted telemetry.
 */
(function (global) {
  'use strict';

  if (global.__PINN_STATIC_MOCK_INSTALLED__) return;
  global.__PINN_STATIC_MOCK_INSTALLED__ = true;

  var SILENT_WAV_DATA_URI = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
  var RFC_DEMO_KEY_FP = 'SHA256:DemoSynthKeyPrint9b12e408c1a0';
  var DEMO_CSRF = 'd'.repeat(64);
  var TIER1_DEFAULT_URL = 'https://feed.luoran.cc/mu5250/v1';
  var GATEWAY_DEFAULT_URL = 'https://mu5250-ota.luoran.cc';

  var configRev = 12;
  var authed = true;
  var luciAuthed = true;
  var startEpochMs = Date.now() - 1245 * 1000;

  var prefsState = {
    theme: 'dark',
    material: 'B',
    accent: 'graphite',
    lang: 'zh-CN',
    units: 'decimal',
    reduced: false,
    sync_screen: true,
    session_ttl_sec: 86400,
    refresh_interval_ms: 4000,
    compact_cards: false
  };

  function isEn() {
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang === 'en') {
      return true;
    }
    return prefsState.lang === 'en';
  }

  function tx(zh, en) {
    return isEn() ? en : zh;
  }

  function isValidIpv4(s) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || '').trim());
    if (!m) return false;
    for (var i = 1; i <= 4; i++) {
      var n = Number(m[i]);
      if (!Number.isInteger(n) || n < 0 || n > 255) return false;
    }
    return true;
  }

  var modemState = {
    online: true,
    registered: true,
    rat: '5G SA',
    band: 'n78',
    bw_mhz: 100,
    bandwidth_mhz: 100,
    signal_bars: 4,
    pci: 412,
    arfcn: 632628,
    rsrp: -81.4,
    rsrq: -10.2,
    sinr: 18.6,
    operator: 'China Mobile',
    operator_short: 'China Mobile',
    ambr_dl_mbps: 1000,
    ambr_ul_mbps: 300,
    carriers: [
      { id: 'cc-0-n78', rat: 'NR', role: 'serving', band: 'n78', bandwidth_mhz: 100, pci: 412, arfcn: 632628, rsrp: -81.4, sinr: 18.6, state: 2, ul: true },
      { id: 'cc-1-n41', rat: 'NR', role: 'secondary', band: 'n41', bandwidth_mhz: 90, pci: 413, arfcn: 504990, rsrp: -84.1, sinr: 15.8, state: 2, ul: false }
    ]
  };

  var hstState = {
    enhance_enabled: true,
    hst_detected: false,
    qms_running: true,
    can_undo: true,
    irat_timer_s: 15
  };

  var bandState = {
    nr_sa_bands: '28,41,78',
    nr_nsa_bands: '41,78',
    lte_bands: '1,3,8,39,40,41',
    mode_pref: 'auto'
  };

  var neighborsState = {
    sweeping: false,
    locked_cell: null,
    serving: { rat: 'NR-SA', pci: 412, arfcn: 632628, band: 'n78', rsrp: -81.4, rsrq: -10.2, sinr: 18.6 },
    cells: [
      { rat: 'NR-SA', pci: 412, arfcn: 632628, band: 'n78', rsrp: -81.4, rsrq: -10.2, sinr: 18.6, serving: true },
      { rat: 'NR-SA', pci: 218, arfcn: 504990, band: 'n41', rsrp: -86.9, rsrq: -11.4, sinr: 13.2, serving: false },
      { rat: 'LTE', pci: 107, earfcn: 1850, band: 'B3', rsrp: -88.0, rsrq: -12.0, sinr: 11.5, serving: false }
    ]
  };

  var simState = {
    active_sim_slot: 1,
    sim_rollback_left_s: 0,
    data_enabled: true,
    roaming_enabled: false,
    sim: {
      has_external: true,
      has_internal: true,
      ext_iccid_masked: '8986••••••0019',
      int_iccid_masked: '8986••••••0027'
    },
    policy: {
      auto_failover: true,
      auto_quota_switch: false,
      daily_quota_gb: 20,
      sim_sched_enabled: true
    }
  };

  var apnState = {
    auto_mode: true,
    active_name: 'cmnet',
    profiles: [
      { id: 'apn-cmnet', name: 'China Mobile 5G', apn: 'cmnet', auth: 'none', ip_type: 'ipv4v6', active: true },
      { id: 'apn-ims', name: 'China Mobile IMS', apn: 'ims', auth: 'none', ip_type: 'ipv4v6', active: false }
    ]
  };

  var trafficState = {
    enabled: true,
    auto_cut: false,
    today_bytes: 1825361100,
    month_bytes: 21474836480,
    quota_gb: 300,
    warn_pct: 80,
    reset_day: 1,
    recent_bytes: [1288490188, 1610612736, 1073741824, 1932735283, 1503238553, 2147483648, 1825361100],
    recent_labels: ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'D-1', 'Today']
  };

  var wifiState = {
    ok: true,
    master_enabled: true,
    radio_mode: '2g_5g',
    band_steering: true,
    mlo: false,
    nfc_enabled: true,
    idle_min: 0,
    ssid: 'PINN-U60-Demo',
    hidden: false,
    isolate: false,
    encryption: 'sae-mixed',
    radios: {
      '2g': { enabled: true, ssid: 'PINN-U60-Demo', channel: 6, htmode: 'HE40', txpower: 20, encryption: 'sae-mixed' },
      '5g': { enabled: true, ssid: 'PINN-U60-Demo', channel: 36, htmode: 'EHT160', txpower: 23, encryption: 'sae-mixed' },
      '6g': { enabled: false, ssid: 'PINN-U60-Demo-6G', channel: 37, htmode: 'EHT320', txpower: 20, encryption: 'sae' }
    }
  };

  var wispState = {
    ok: true,
    active: false,
    connected_ssid: '',
    portal_pending: false,
    auto_failover: true,
    repeater: { enabled: false, ssid: '' },
    saved: [
      { ssid: 'Studio-Fiber-6G', priority: 1, band: '6 GHz', rssi: -52, security: 'WPA3-SAE' },
      { ssid: 'Office-Mesh-5G', priority: 2, band: '5 GHz', rssi: -64, security: 'WPA2/WPA3' },
      { ssid: 'Cafe-Public-WiFi', priority: 3, band: '2.4 GHz', rssi: -71, security: 'OWE' }
    ],
    scan: [
      { ssid: 'Studio-Fiber-6G', band: '6 GHz', channel: 37, rssi: -52, security: 'WPA3-SAE' },
      { ssid: 'Office-Mesh-5G', band: '5 GHz', channel: 149, rssi: -64, security: 'WPA2/WPA3' },
      { ssid: 'Cafe-Public-WiFi', band: '2.4 GHz', channel: 11, rssi: -71, security: 'OWE' }
    ]
  };

  var clientsList = [
    { id: 'c1', name: 'Studio MacBook Pro', hostname: 'studio-mbp', mac: '02:00:5E:10:00:01', ip: '192.168.0.101', medium: 'USB-CDC-NCM', online: true, is_host: true, rx_mbps: 428.4, tx_mbps: 92.1, static_ip: '192.168.0.101' },
    { id: 'c2', name: 'iPhone 16 Pro', hostname: 'iphone-demo', mac: '02:00:5E:10:00:02', ip: '192.168.0.118', medium: 'Wi-Fi 7 · 5 GHz', online: true, rx_mbps: 184.2, tx_mbps: 46.5, signal_dbm: -49 },
    { id: 'c3', name: 'ThinkPad X1 Carbon', hostname: 'thinkpad-demo', mac: '02:00:5E:10:00:03', ip: '192.168.0.132', medium: 'Wi-Fi 7 · 5 GHz', online: true, rx_mbps: 96.0, tx_mbps: 28.4, signal_dbm: -56 },
    { id: 'c4', name: 'Lab Tablet Demo', hostname: 'tablet-demo', mac: '02:00:5E:10:00:04', ip: '192.168.0.149', medium: 'Wi-Fi 6 · 5 GHz', online: false, last_seen: '2h ago' }
  ];

  var accessPolicy = {
    mode: 'deny',
    deny: [{ name: 'DemoBlockedGuest', mac: '02:00:5E:10:00:99' }],
    allow: [
      { name: 'Studio MacBook Pro', mac: '02:00:5E:10:00:01' },
      { name: 'iPhone 16 Pro', mac: '02:00:5E:10:00:02' }
    ]
  };

  var smsMessages = [
    { id: 's1', dir: 'in', peer: '10086', peer_masked: '10086', time: 'Today 10:12', unread: true, body: 'China Mobile 5G SA Demo: Current month 5G package allowance 300 GB, 21.5 GB used.' },
    { id: 's2', dir: 'in', peer: '10001', peer_masked: '10001', time: 'Yesterday 18:40', unread: false, body: 'Carrier notice (synthetic demo): Dual-SIM standby ready, VoNR voice enabled.' }
  ];
  var smsPolicy = { auto_clean: false, auto_clean_days: 30, forward_bark: true };

  var voiceState = {
    ok: true,
    ims_registered: true,
    iot_data_only: false,
    call_state: 'idle',
    peer: '',
    peer_masked: '',
    call_seconds: 0,
    muted: false,
    volume: 80,
    wss_port: 8444,
    greeting_text: 'Synthetic VoNR Voicemail Greeting (Demo)',
    history: [
      { id: 'cl1', dir: 'in', peer: '10086', peer_masked: '10086', time: '11:20', duration: '01:24', codec: 'EVS-SWB' },
      { id: 'cl2', dir: 'missed', peer: '400••••8888', peer_masked: '400••••8888', time: 'Yesterday', duration: 'Sent to voicemail', codec: 'EVS' }
    ],
    voicemails: [
      { id: 'vm1', peer: '400••••8888', peer_masked: '400••••8888', time: 'Yesterday 19:05', duration_s: 14, unread: true, audio_url: '/cgi-bin/u60-api?action=voicemail_wav&id=vm1', summary: 'Synthetic demo voicemail clip' }
    ]
  };

  var contactsList = [
    { id: 'ct1', name: 'Carrier Care', number: '10086', number_masked: '10086' },
    { id: 'ct2', name: 'Studio Desk', number: '1000', number_masked: '1000' }
  ];

  var barkState = {
    ok: true,
    enabled: false,
    channel: 'bark',
    url: 'https://push.mu5250.example/demo-key',
    events: { sms: true, missed_call: true, low_bat: true, sim_failover: true, ota: false, thermal: true }
  };

  var sipState = {
    ok: true,
    enabled: false,
    lan_only: true,
    ext: '1001',
    port: 5060,
    secret_masked: '••••••••',
    registrar: 'sip.mu5250.example'
  };

  var lanState = {
    ipaddr: '192.168.0.1',
    active_ipaddr: '192.168.0.1',
    netmask: '255.255.255.0',
    active_netmask: '255.255.255.0',
    dhcp_enabled: true,
    pool_start: '192.168.0.100',
    pool_end: '192.168.0.199',
    lease_hours: 12,
    dns_fallback: '223.5.5.5, 119.29.29.29',
    doh_enabled: true,
    doh_provider: 'alidns',
    doh_url: 'https://dns.alidns.com/dns-query',
    handoff_state: 'ok'
  };

  var ipv6State = {
    enabled: true,
    mss_clamp: true,
    mode: 'pd',
    ra_mode: 'server',
    mtu: 1440,
    dns_mode: 'auto',
    ula_prefix: 'fd00:5250::/64',
    slaac: true,
    wan_ipv6: '2409:8900:5250::1a/64',
    lan_ipv6: '2409:8900:5250:10::/64'
  };

  var multiwanState = {
    auto_restore: true,
    ttl_mode: '65',
    custom_ttl: 65,
    primary: 'cellular',
    secondary: 'wisp',
    sfe_pref: true,
    sfe_enabled: false
  };

  var firewallState = {
    syn_flood: true,
    drop_invalid: true,
    allow_icmpv6: true,
    wan_masq: true,
    wan_ping: false,
    upnp_enabled: true,
    dmz_enabled: false,
    dmz_ip: '192.168.0.50',
    custom_rules: [
      { id: 'sys-ssh-22', name: 'LAN Admin SSH', src: 'lan', dst: 'device', proto: 'tcp', dport: '22', target: 'ACCEPT', builtin: true, enabled: true },
      { id: 'sys-rescue-2222', name: 'Slot Rescue Dropbear', src: 'lan', dst: 'device', proto: 'tcp', dport: '2222', target: 'ACCEPT', builtin: true, enabled: true },
      { id: 'fw-wg', name: 'Allow WireGuard Demo', src: 'wan', dst: 'device', proto: 'udp', dport: '51820', target: 'ACCEPT', builtin: false, enabled: true }
    ],
    upnp_leases: [
      { id: 'tcp:3074', proto: 'tcp', ext_port: 3074, int_ip: '192.168.0.118', int_port: 3074, desc: 'Game Console NAT-PMP' }
    ]
  };

  var forwardRules = [
    { id: 'fwd-demo-1', name: 'Studio NAS HTTPS', proto: 'tcp', src_dport: 8443, dest_ip: '192.168.0.101', dest_port: 8443, enabled: true }
  ];

  var qosState = {
    enabled: true,
    ecn: true,
    tc_available: true,
    shaping_supported: true,
    iface: 'rmnet_data0',
    dl_mbps: 850,
    ul_mbps: 240,
    priority_mode: 'balanced'
  };

  var tasksState = [
    { id: 'tk1', name: 'Morning NTP Sync', kind: 'time_sync', time_hhmm: '04:00', days: '*', enabled: true },
    { id: 'tk2', name: 'Weekly Controlled Check', kind: 'ota_check', time_hhmm: '03:30', days: '0,6', enabled: true }
  ];

  var recoveryState = {
    enabled: true,
    ssr_enabled: true,
    interval_sec: 60,
    fail_threshold: 3,
    cooldown_min: 15,
    ping_targets: '223.5.5.5, 119.29.29.29',
    stage3_reboot_allowed: false,
    last_drill: ''
  };

  var powerState = {
    usb_online: true,
    otg_out: false,
    otg_mode: 'off',
    mode: 'custom',
    stop_pct: 80,
    limit_pct: 80,
    resume_threshold_pct: 75,
    hysteresis_pct: 5,
    force_bypass_now: true,
    want_bypass: true,
    bypass_verified: true,
    bypass_fault: false,
    restrict_chg: 1,
    restrict_cur_ua: 0,
    charge_control_limit: 0,
    current_ma: -2,
    current_now_ma: -2,
    capacity: 82,
    soc_pct: 82,
    battery_pct: 82,
    voltage_mv: 4120,
    temp_c: 31.4,
    pmic_temp_c: 31.4,
    power_w: -0.01,
    usb_power_w: 4.85,
    power_mode: 'direct',
    stage: 'bypass',
    stage_code: 'b',
    soh_pct: 99,
    resistance_mohm: 42,
    cycles: 14,
    full_mah: 9890,
    design_mah: 10000,
    policy: { mode: 'custom', stop_pct: 80, hysteresis_pct: 5, force_bypass_now: true }
  };

  function recomputePower() {
    var usbOk = powerState.usb_online !== false && !powerState.otg_out;
    var fb = !!powerState.force_bypass_now;
    var cap = Number(powerState.capacity || 82);
    var stop = Number(powerState.stop_pct || 80);
    var wantBp = false;
    if (usbOk) {
      if (fb) wantBp = true;
      else if (powerState.mode === 'custom' && cap >= stop) wantBp = true;
      else if (powerState.mode === 'storage' && cap >= 50) wantBp = true;
    }
    powerState.want_bypass = wantBp;
    powerState.bypass_verified = wantBp;
    powerState.bypass_fault = false;
    powerState.restrict_chg = wantBp ? 1 : 0;
    powerState.restrict_cur_ua = wantBp ? 0 : (powerState.mode === 'slow' ? 650000 : 1850000);
    powerState.current_ma = powerState.otg_out ? -1200 : (!usbOk ? -480 : (wantBp ? -2 : (powerState.mode === 'slow' ? 650 : 1850)));
    powerState.current_now_ma = powerState.current_ma;
    powerState.power_w = Number(((powerState.current_ma * Number(powerState.voltage_mv || 4120)) / 1000000).toFixed(2));
    powerState.power_mode = powerState.otg_out ? 'otg' : (!usbOk ? 'battery' : (wantBp ? 'direct' : 'charging'));
    powerState.stage = powerState.otg_out ? 'otg' : (!usbOk ? 'discharge' : (wantBp ? 'bypass' : (powerState.mode === 'slow' ? 'slow' : 'fast')));
    powerState.stage_code = powerState.otg_out ? 'o' : (!usbOk ? 'd' : (wantBp ? 'b' : (powerState.mode === 'slow' ? 's' : 'f')));
    powerState.policy = {
      mode: powerState.mode,
      stop_pct: powerState.stop_pct,
      hysteresis_pct: 5,
      force_bypass_now: !!powerState.force_bypass_now
    };
  }

  function makePowerHistory(rng) {
    var counts = { '1h': 12, '6h': 18, '24h': 24, '7d': 28, '30d': 30 };
    var stepsMs = { '1h': 300e3, '6h': 1200e3, '24h': 3600e3, '7d': 21600e3, '30d': 86400e3 };
    var n = counts[rng] || 24;
    var step = stepsMs[rng] || 3600e3;
    var now = Date.now();
    var out = [];
    for (var i = 0; i < n; i++) {
      var ts = now - (n - 1 - i) * step;
      var wave = Math.sin((i / n) * Math.PI * 2);
      var soc = Math.max(52, Math.min(86, Math.round(78 + wave * 6)));
      var voltMv = Math.round(4080 + wave * 45);
      var curMa = i >= n - 4 && powerState.bypass_verified ? -2 : Math.round(320 + wave * 280);
      out.push({
        ts_ms: ts,
        volt_mv: voltMv,
        current_ma: curMa,
        power_w: Number(((voltMv * curMa) / 1000000).toFixed(2)),
        temp_c: Number((31.2 + Math.cos(i * 0.4) * 1.4).toFixed(1)),
        soc: soc
      });
    }
    return out;
  }

  var usbState = {
    mode: 'ncm',
    protocol: 'CDC-NCM',
    host_os: 'macOS Sequoia (Demo)',
    speed: 'USB 3.2 Gen 2 (10 Gbps)',
    host_ip: '192.168.0.101',
    host_mac: '02:00:5E:10:00:10',
    rndis_fallback: false,
    charge_only: false,
    gadget_enabled: true
  };

  var screenState = {
    brightness: 72,
    timeout_sec: 120,
    lock_enabled: false,
    pin_configured: true,
    pin_auto_lock: 'sleep',
    screen_sleep_policy: 'dim_sleep',
    dt2w: true,
    theme: 0,
    cover_enabled: true,
    pluginHubEnabled: true,
    plugin_hub_enabled: true,
    installedPlugins: ['mihomo', 'adblock', 'arcade'],
    unit_mb_s: false,
    show_bat_pct: true,
    layout: 'standard',
    accent: 'pinn',
    wallpaper: 'aurora',
    frosted_glass: true,
    lost_qr: true,
    lock_notifs: true,
    dim_schedule: false,
    notif_privacy: 'when_unlocked',
    notifs_lock_privacy: 'when_unlocked',
    lost_note: '拾获请联系 owner@demo.invalid',
    lostNote: '拾获请联系 owner@demo.invalid',
    rings: ['speed', 'signal', 'battery'],
    domains: [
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
        enabled: true,
        tiles: [
          { id: 'direct-speed', zh: 'rmnet_data0 真测速', en: 'Direct speedtest', on: true },
          { id: 'ota-revert', zh: '一键回退上一版本', en: 'Instant OTA rollback', on: true }
        ]
      }
    ]
  };

  var perfState = {
    sfe_enabled: true,
    ipa_offload: true,
    cpu_governor: 'schedutil',
    thermal_profile: 'balanced',
    temps_c: { cpu: 46.5, modem: 48.2, pmic: 31.4, wifi: 43.0 },
    ipa_stats: { ipv4_rules: 18, ipv6_rules: 9, hw_packets: 1482040 }
  };

  var otaState = {
    current_version: '25.12.6-v3-seal',
    active_version: '25.12.6-v3-seal',
    active_dir: 'versions/A',
    standby_dir: 'versions/B',
    prev_version: '25.12.6-v3-prev',
    channel: 'gateway',
    gateway_url: GATEWAY_DEFAULT_URL,
    device_bound: true,
    device_fp_short: 'a4f19c08e2b7...',
    custom_url: 'https://ota.example.invalid/mu5250/manifest.json',
    mirror: GATEWAY_DEFAULT_URL,
    auto_check: true,
    has_a: true,
    has_b: true,
    can_rollback: true,
    rollback_available: true,
    update_available: false,
    latest_version: '25.12.6-v3-seal',
    message: '静态演示态 · 已模拟绑定生产 ECDSA 公钥与双版本目录',
    message_en: 'Static demo · Simulated bound ECDSA gateway & dual-dir A/B ready',
    last_check: Math.floor(Date.now() / 1000) - 3600
  };

  var bootState = {
    current_slot: 'B',
    selected_slot: 'A',
    protected_slot: 'A',
    target_slot: 'B',
    trial: true,
    failed_count: 1,
    max_failed: 7,
    boot_mode: 'persistent',
    last_boot_status: 'HEALTHY',
    active_userspace: 'OpenWrt 25.12.6 (Demo)',
    stock_version: 'B29 Stock 5.15.194-perf',
    custom_version: '25.12.6-v3-seal',
    nv_backup_path: '/srv/pinn-nv-backup/qcn_factory.bin',
    nv_backup_present: true,
    nv_backup_sha_ok: true,
    rescue_port: 2222,
    rescue_active: true,
    rescue_ssh_ready: true,
    host_return_stock_cmd: 'slotctl return-stock --host 192.168.0.1 --operation-dir <host-workdir>/return-stock'
  };

  var pluginsCatalog = [
    { id: 'u60-voiced', name: '5G VoNR 通话', name_en: '5G VoNR Voice', description: 'WebRTC + WSS 浏览器通话与语音留言', description_en: 'WebRTC + WSS browser calls & voicemail', category: 'builtin', builtin: true, installed: true, protected: true, running: true, version: '3.0.0' },
    { id: 'u60-screend', name: '320×480 小屏引擎', name_en: '320x480 Screen Engine', description: '1+N+P C/FreeType 60fps 触控屏引擎', description_en: '1+N+P C/FreeType 60fps touchscreen UI', category: 'builtin', builtin: true, installed: true, protected: true, running: true, version: '3.0.0' },
    { id: 'mu5250-passwall2', name: 'Passwall2 代理控制台', name_en: 'Passwall2 Proxy Suite', description: 'OpenWrt 多协议智能分流与 LuCI 管理面板', description_en: 'Multi-protocol routing with shellless LuCI dashboard', category: 'curated', builtin: false, installed: true, running: true, version: '26.1.0-demo', luci_path: '/cgi-bin/luci/admin/services/passwall2' },
    { id: 'mu5250-lucky', name: 'Lucky 内网穿透与证书', name_en: 'Lucky Reverse Proxy & DDNS', description: '自动端口转发、DDNS 与 TLS 证书续期', description_en: 'Automated DDNS, reverse proxy & TLS renewal', category: 'curated', builtin: false, installed: true, running: true, version: '2.14.2-demo', luci_path: '/cgi-bin/luci/admin/services/lucky' },
    { id: 'mu5250-tailscale', name: 'Tailscale 零配置组网', name_en: 'Tailscale Mesh VPN', description: 'WireGuard 跨网段异地组网客户端', description_en: 'Zero-config WireGuard mesh VPN client', category: 'curated', builtin: false, installed: false, running: false, version: '1.78.1-demo' },
    { id: 'mu5250-imei-repair', name: 'IMEI 查询与修复', name_en: 'IMEI Query & Repair', description: '仅限合法售后维修：先备份出厂 NV 550，支持一键还原', description_en: 'Authorized repair only: auto factory NV 550 backup & one-click restore', category: 'curated', builtin: false, installed: false, running: false, version: '1.0.0-demo', requires_disclaimer: true }
  ];

  var openwrtPkgs = [
    { name: 'dnsmasq-full', version: '2.90-r3', installed: true, protected: true, category: 'openwrt', description: 'DNS/DHCP resolver with DNSSEC & nftset (Baseline Protected)' },
    { name: 'luci-app-passwall2', version: '26.1.0', installed: true, protected: false, category: 'openwrt', description: 'Shellless LuCI module for Passwall2 proxy routing' },
    { name: 'luci-app-lucky', version: '2.14.2', installed: true, protected: false, category: 'openwrt', description: 'Shellless LuCI module for Lucky DDNS & reverse proxy' },
    { name: 'htop', version: '3.3.0-r1', installed: false, protected: false, category: 'openwrt', description: 'Interactive process viewer for OpenWrt ARM64' },
    { name: 'iperf3', version: '3.17.1-r1', installed: false, protected: false, category: 'openwrt', description: 'Active TCP/UDP throughput benchmark utility' },
    { name: 'tcpdump', version: '4.99.5-r1', installed: false, protected: false, category: 'openwrt', description: 'Packet capture and diagnostic analyzer' }
  ];

  var apkSourcesState = {
    arch: 'aarch64_cortex-a53',
    kernel_uname: '5.15.194-perf',
    kernel_lock_active: true,
    tier1: {
      pinned: true,
      pubkey: '/etc/pinn-config/keys/plugin-store.pub',
      pubkey_sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      url: TIER1_DEFAULT_URL,
      default_url: TIER1_DEFAULT_URL,
      custom: false,
      cached: true
    },
    active_mirror: 'tuna',
    mirrors: [
      { id: 'tuna', name: 'Tsinghua TUNA Mirror', url: 'https://mirrors.tuna.tsinghua.edu.cn/openwrt', latency_ms: 18 },
      { id: 'ustc', name: 'USTC OpenWrt Mirror', url: 'https://mirrors.ustc.edu.cn/openwrt', latency_ms: 23 },
      { id: 'bfsu', name: 'BFSU OpenWrt Mirror', url: 'https://mirrors.bfsu.edu.cn/openwrt', latency_ms: 26 },
      { id: 'aliyun', name: 'Alibaba Cloud Mirror', url: 'https://mirrors.aliyun.com/openwrt', latency_ms: 21 },
      { id: 'openwrt', name: 'OpenWrt Official CDN', url: 'https://downloads.openwrt.org/releases/25.12.6', latency_ms: 118 }
    ],
    custom_feeds: [
      { name: 'studio-lab-feed', url: 'https://feed.mu5250.example/custom/aarch64' }
    ]
  };

  var accountState = {
    username: 'root',
    password_configured: true,
    ssh_password_auth: true,
    ssh_port: 22,
    dropbear_port: 22,
    rescue_port: 2222,
    session_ttl_sec: 86400,
    host_keys_masked: {
      primary_22: 'SHA256:••••••7a9c',
      rescue_2222: 'SHA256:••••••3e10'
    },
    fp_22_masked: 'SHA256:••••••7a9c',
    fp_2222_masked: 'SHA256:••••••3e10'
  };

  var sshKeys = [
    { id: 'k1', label: 'Demo Workstation Key', comment: 'demo@mu5250.example', type: 'ssh-ed25519', fingerprint: 'SHA256:••••••d8f1', masked: 'ssh-ed25519 AAAA••••demo' }
  ];

  var speedtestState = {
    running: false,
    last: {
      dl_mbps: 612.8,
      ul_mbps: 142.4,
      ping_ms: 18.4,
      jitter_ms: 2.1,
      mode: 'single',
      iface: 'rmnet_data0',
      timestamp: Math.floor(Date.now() / 1000) - 600,
      rf_snapshot: { rat: '5G SA', band: 'n78', bw_mhz: 190, rsrp: -81.4, sinr: 18.6 }
    }
  };

  var timeState = {
    epoch: Math.floor(Date.now() / 1000),
    timezone: 'CST-8',
    zonename: 'Asia/Shanghai',
    ntp_servers: ['ntp.aliyun.com', 'ntp.tencent.com'],
    synced: true
  };

  var diagLogs = [
    { time: '12:04:01', tag: 'qmi', level: 'info', line: '12:04:01 u60-modemd: QRTR node 3 rmnet_data0 online, ICCID=8986••••••0019' },
    { time: '12:04:12', tag: 'wifi', level: 'info', line: '12:04:12 hostapd: wlan2 5GHz EHT160 ch36 ready' },
    { time: '12:04:30', tag: 'power', level: 'info', line: '12:04:30 u60-powerd: PM7550B restrict_chg=1 verified current_now=-2mA' },
    { time: '12:04:45', tag: 'screen', level: 'info', line: '12:04:45 u60-screend: 320x480 DRM FreeType 60fps ring frame steady' }
  ];

  function buildLuciMenus() {
    var list = [
      { title: '系统概览', title_en: 'System Overview', path: '/cgi-bin/luci/admin/status/overview' },
      { title: '接口与路由', title_en: 'Interfaces & Routes', path: '/cgi-bin/luci/admin/network/network' }
    ];
    for (var i = 0; i < pluginsCatalog.length; i++) {
      var p = pluginsCatalog[i];
      if (p.installed && p.luci_path) {
        list.push({ title: p.name, title_en: p.name_en || p.name, path: p.luci_path });
      }
    }
    return list;
  }

  function buildStatusPayload() {
    var up = Math.max(950, Math.floor((Date.now() - startEpochMs) / 1000));
    return {
      ok: true,
      demo_mode: true,
      config_rev: configRev,
      device_name: 'ZTE U60 Pro (Demo)',
      serial_masked: 'SYNTH-DEMO-01',
      firmware_version: 'OpenWrt 25.12.6 v3-Demo',
      uptime_s: up,
      imei: '860••••••••0025',
      iccid: simState.active_sim_slot === 2 ? simState.sim.int_iccid_masked : simState.sim.ext_iccid_masked,
      imsi: '460••••••••0001',
      msisdn: '138••••0000',
      active_sim_slot: simState.active_sim_slot,
      data_connected: simState.data_enabled,
      roaming: simState.roaming_enabled,
      nr_sa_bands: bandState.nr_sa_bands,
      nr_nsa_bands: bandState.nr_nsa_bands,
      lte_bands: bandState.lte_bands,
      mode_pref: bandState.mode_pref,
      dl_mbps: 148.6,
      ul_mbps: 34.2,
      rx_mbps: 148.6,
      tx_mbps: 34.2,
      operator: 'China Mobile',
      signal_bars: 4,
      bars: 4,
      primary_width_mhz: 100,
      cpu_pct: 14,
      mem_pct: 38,
      mem_used_mib: 192,
      mem_total_mib: 512,
      cpu_temp_c: perfState.temps_c.cpu,
      batt_temp_c: powerState.temp_c,
      soc_pct: powerState.soc_pct,
      current_ma: powerState.current_ma,
      bypass_verified: powerState.bypass_verified,
      hst_active: hstState.hst_detected,
      hst_enhance: hstState.enhance_enabled,
      modem: modemState,
      usb: usbState,
      boot: bootState,
      conclusion: {
        topbar: tx(
          '5G SA n78 · 旁路已核实 (' + powerState.current_ma + ' mA)',
          '5G SA n78 · Bypass Verified (' + powerState.current_ma + ' mA)'
        ),
        severity: 'ok'
      }
    };
  }

  function buildPluginsPayload() {
    return {
      ok: true,
      kernel_lock_active: apkSourcesState.kernel_lock_active,
      plugins: pluginsCatalog.map(function (p) { return Object.assign({}, p); }),
      installed_packages_count: openwrtPkgs.filter(function (x) { return x.installed; }).length,
      installed_packages: openwrtPkgs.filter(function (x) { return x.installed; }),
      luci_apps: buildLuciMenus()
    };
  }

  function buildBootstrapPayload() {
    var st = buildStatusPayload();
    var pwr = Object.assign({ ok: true }, powerState);
    var accCur = accessPolicy[accessPolicy.mode] || [];
    return {
      ok: true,
      demo_mode: true,
      config_rev: configRev,
      https: true,
      status: st,
      conclusion: st.conclusion,
      power_status: pwr,
      power: pwr,
      power_history: { ok: true, window: '24h', samples: makePowerHistory('24h') },
      sim_status: Object.assign({ ok: true }, simState),
      apn_get: Object.assign({ ok: true }, apnState),
      roaming_get: { ok: true, enabled: simState.roaming_enabled },
      hst_status: Object.assign({ ok: true }, hstState),
      neighbors: Object.assign({ ok: true }, neighborsState),
      wifi_status: Object.assign({ ok: true }, wifiState),
      wisp_status: Object.assign({ ok: true }, wispState),
      lan_get: Object.assign({ ok: true, config_rev: configRev }, lanState),
      lan: Object.assign({ ok: true, config_rev: configRev }, lanState),
      ipv6_get: Object.assign({ ok: true }, ipv6State),
      ipv6: Object.assign({ ok: true }, ipv6State),
      multiwan_get: Object.assign({ ok: true, config_rev: configRev }, multiwanState),
      multiwan: Object.assign({ ok: true, config_rev: configRev }, multiwanState),
      ttl_get: Object.assign({ ok: true, config_rev: configRev }, multiwanState),
      firewall_get: Object.assign({ ok: true }, firewallState),
      firewall: Object.assign({ ok: true }, firewallState),
      forward_get: { ok: true, rules: forwardRules },
      forward: { ok: true, rules: forwardRules },
      qos_get: Object.assign({ ok: true }, qosState),
      qos: Object.assign({ ok: true }, qosState),
      tasks_get: { ok: true, uptime_s: st.uptime_s, reboot_guard_ready: true, clock_synced: true, consecutive_reboots: 0, tasks: tasksState },
      tasks: { ok: true, uptime_s: st.uptime_s, reboot_guard_ready: true, clock_synced: true, consecutive_reboots: 0, tasks: tasksState },
      recovery_get: Object.assign({ ok: true }, recoveryState),
      recovery: Object.assign({ ok: true }, recoveryState),
      usb_get: Object.assign({ ok: true }, usbState),
      usb: Object.assign({ ok: true }, usbState),
      screen_get: Object.assign({ ok: true }, screenState),
      screen: Object.assign({ ok: true }, screenState),
      perf_get: Object.assign({ ok: true }, perfState),
      perf: Object.assign({ ok: true }, perfState),
      ota_status: Object.assign({ ok: true, config_rev: configRev }, otaState),
      ota: Object.assign({ ok: true, config_rev: configRev }, otaState),
      boot_status: Object.assign({ ok: true, config_rev: configRev }, bootState),
      boot: Object.assign({ ok: true, config_rev: configRev }, bootState),
      ca_status: { ok: true, ca_present: true, tls_ready: true },
      notifs_get: { ok: true, lock_privacy: screenState.notifs_lock_privacy, unread_sms: smsMessages.filter(function (m) { return m.unread; }).length },
      traffic_get: Object.assign({ ok: true }, trafficState),
      speedtest_status: Object.assign({ ok: true }, speedtestState),
      prefs_get: Object.assign({ ok: true }, prefsState),
      prefs: Object.assign({ ok: true }, prefsState),
      voice_status: Object.assign({ ok: true }, voiceState),
      bark_status: Object.assign({ ok: true }, barkState),
      sip_status: Object.assign({ ok: true }, sipState),
      contacts_list: { ok: true, contacts: contactsList },
      sms_list: { ok: true, messages: smsMessages, policy: smsPolicy },
      plugins_status: buildPluginsPayload(),
      plugins: buildPluginsPayload(),
      luci_menus: { ok: true, items: buildLuciMenus(), apps: buildLuciMenus() },
      apk_sources_get: Object.assign({ ok: true }, apkSourcesState),
      apk_sources: Object.assign({ ok: true }, apkSourcesState),
      account_get: Object.assign({ ok: true, ssh_keys: sshKeys }, accountState),
      account: Object.assign({ ok: true, ssh_keys: sshKeys }, accountState),
      ssh_keys_get: { ok: true, keys: sshKeys },
      clients_get: { ok: true, clients: clientsList },
      clients: clientsList,
      access_get: {
        ok: true,
        mode: accessPolicy.mode,
        macs: accCur.map(function (e) { return e.mac; }),
        entries: accCur,
        lists: { deny: accessPolicy.deny, allow: accessPolicy.allow }
      },
      time_status: Object.assign({ ok: true, epoch: Math.floor(Date.now() / 1000) }, timeState)
    };
  }

  function jsonResponse(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }

  function handleApi(action, method, urlObj, body, binarySize) {
    if (action === 'auth_status') {
      return jsonResponse({
        ok: true,
        demo_mode: true,
        authenticated: authed,
        username: 'root',
        csrf_token: authed ? DEMO_CSRF : '',
        config_rev: configRev,
        https: true,
        password_configured: true
      });
    }
    if (action === 'login') {
      if (!body || !String(body.password || '').trim()) {
        return jsonResponse({ ok: false, error: 'invalid_password' }, 401);
      }
      authed = true;
      return jsonResponse({ ok: true, username: 'root', csrf_token: DEMO_CSRF, config_rev: configRev, expires_in: prefsState.session_ttl_sec });
    }
    if (action === 'logout') {
      authed = false;
      return jsonResponse({ ok: true });
    }
    if (!authed) {
      return jsonResponse({ ok: false, auth_required: true, error: 'auth_required' }, 401);
    }

    if (method === 'POST' && body && body.expected_rev !== undefined && Number(body.expected_rev) !== configRev) {
      return jsonResponse({ ok: false, conflict: true, error: 'config_rev_conflict', expected_rev: Number(body.expected_rev), current_rev: configRev }, 409);
    }

    switch (action) {
      case 'status': return jsonResponse(buildStatusPayload());
      case 'conclusion': return jsonResponse(Object.assign({ ok: true }, buildStatusPayload().conclusion));
      case 'bootstrap': return jsonResponse(buildBootstrapPayload());
      case 'notifs_get': return jsonResponse({ ok: true, lock_privacy: screenState.notifs_lock_privacy, unread_sms: smsMessages.filter(function (m) { return m.unread; }).length });
      case 'notifs_set':
      case 'notifs_sync':
        if (body.lock_privacy) screenState.notifs_lock_privacy = String(body.lock_privacy);
        configRev += 1;
        return jsonResponse({ ok: true, config_rev: configRev, lock_privacy: screenState.notifs_lock_privacy });

      case 'prefs_get': return jsonResponse(Object.assign({ ok: true }, prefsState));
      case 'prefs_set':
        if (body.theme) prefsState.theme = String(body.theme);
        if (body.material) prefsState.material = String(body.material);
        if (body.accent) prefsState.accent = String(body.accent);
        if (body.lang || body.locale) prefsState.lang = String(body.lang || body.locale);
        if (body.units) prefsState.units = String(body.units);
        if (body.reduced !== undefined) prefsState.reduced = !!body.reduced;
        if (body.sync_screen !== undefined) prefsState.sync_screen = !!body.sync_screen;
        if (body.session_ttl_sec !== undefined) prefsState.session_ttl_sec = Number(body.session_ttl_sec);
        configRev += 1;
        syncBadgeLang();
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, prefsState));

      case 'reveal_secret': {
        var f = String((body && body.field) || urlObj.searchParams.get('field') || '');
        if (f.indexOf('ssh_fp') === 0) return jsonResponse({ ok: true, field: f, value: RFC_DEMO_KEY_FP });
        return jsonResponse({ ok: true, field: f, value: 'SYNTH-DEMO-REDACTED' });
      }

      case 'sim_status': return jsonResponse(Object.assign({ ok: true }, simState));
      case 'sim_switch':
        simState.active_sim_slot = Number(body.slot) === 2 ? 2 : 1;
        simState.sim_rollback_left_s = 0;
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, simState));
      case 'sim_policy_set':
        Object.assign(simState.policy, body);
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, simState));
      case 'sim_pin_unlock':
        configRev += 1;
        return jsonResponse({ ok: true, config_rev: configRev, unlocked: true });
      case 'apn_get': return jsonResponse(Object.assign({ ok: true }, apnState));
      case 'apn_set':
        if (body.auto_mode !== undefined) apnState.auto_mode = !!body.auto_mode;
        if (body.apn) apnState.active_name = String(body.apn);
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, apnState));
      case 'roaming_get': return jsonResponse({ ok: true, enabled: simState.roaming_enabled });
      case 'roaming_set':
        if (body.enabled !== undefined) simState.roaming_enabled = !!body.enabled;
        configRev += 1;
        return jsonResponse({ ok: true, config_rev: configRev, enabled: simState.roaming_enabled });
      case 'data_toggle':
        simState.data_enabled = body.enabled !== undefined ? !!body.enabled : !simState.data_enabled;
        configRev += 1;
        return jsonResponse({ ok: true, config_rev: configRev, enabled: simState.data_enabled });
      case 'traffic_get': return jsonResponse(Object.assign({ ok: true }, trafficState));
      case 'traffic_set':
        if (body.quota_gb !== undefined) trafficState.quota_gb = Number(body.quota_gb);
        if (body.warn_pct !== undefined) trafficState.warn_pct = Number(body.warn_pct);
        if (body.reset_day !== undefined) trafficState.reset_day = Number(body.reset_day);
        if (body.auto_cut !== undefined) trafficState.auto_cut = !!body.auto_cut;
        if (body.enabled !== undefined) trafficState.enabled = !!body.enabled;
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, trafficState));
      case 'refresh_ambr':
        modemState.ambr_dl_mbps = 1000;
        modemState.ambr_ul_mbps = 300;
        return jsonResponse({ ok: true, ambr_dl_mbps: modemState.ambr_dl_mbps, ambr_ul_mbps: modemState.ambr_ul_mbps });

      case 'hst_status': return jsonResponse(Object.assign({ ok: true }, hstState));
      case 'hst_set':
        hstState.hst_detected = !!body.enabled;
        hstState.irat_timer_s = hstState.hst_detected ? 15 : 30;
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, hstState));
      case 'hst_preset':
        configRev += 1;
        bandState.nr_sa_bands = '28,41,78';
        bandState.nr_nsa_bands = '28,41,78';
        bandState.lte_bands = '3,8';
        hstState.can_undo = true;
        return jsonResponse({ ok: true, config_rev: configRev, enhance_enabled: true, can_undo: true, undo_available: true, nr_sa_bands: bandState.nr_sa_bands, nr_nsa_bands: bandState.nr_nsa_bands, lte_bands: bandState.lte_bands });
      case 'set_bands':
        configRev += 1;
        bandState.nr_sa_bands = body.nr_sa === 'default' ? '' : String(body.nr_sa || '');
        bandState.nr_nsa_bands = body.nr_nsa === 'default' ? '' : String(body.nr_nsa || '');
        if (body.lte !== 'keep') bandState.lte_bands = body.lte === 'default' ? '' : String(body.lte || '');
        return jsonResponse({ ok: true, config_rev: configRev, can_undo: hstState.can_undo, undo_available: hstState.can_undo, nr_sa_bands: bandState.nr_sa_bands, nr_nsa_bands: bandState.nr_nsa_bands, lte_bands: bandState.lte_bands });
      case 'band_undo':
        configRev += 1;
        bandState.nr_sa_bands = '28,41,78';
        bandState.lte_bands = '1,3,8,39,40,41';
        return jsonResponse({ ok: true, config_rev: configRev, restored: true, nr_sa_bands: bandState.nr_sa_bands, lte_bands: bandState.lte_bands });
      case 'band_scan':
        return jsonResponse({ ok: true, bands: ['n78', 'n41', 'n28', 'B3', 'B8'] });
      case 'set_mode':
        configRev += 1;
        bandState.mode_pref = String(body.mode || 'auto');
        return jsonResponse({ ok: true, config_rev: configRev, mode_pref: bandState.mode_pref });
      case 'neighbors': return jsonResponse(Object.assign({ ok: true }, neighborsState));
      case 'neighbors_sweep':
        neighborsState.sweeping = false;
        return jsonResponse(Object.assign({ ok: true, swept: true }, neighborsState));
      case 'lock_cell':
        configRev += 1;
        neighborsState.locked_cell = { pci: body.pci, arfcn: body.arfcn || 632628 };
        return jsonResponse({ ok: true, config_rev: configRev, locked_cell: neighborsState.locked_cell });
      case 'unlock_cell':
        configRev += 1;
        neighborsState.locked_cell = null;
        return jsonResponse({ ok: true, config_rev: configRev, locked_cell: null });

      case 'wifi_status': return jsonResponse(Object.assign({ ok: true }, wifiState));
      case 'wifi_set':
        configRev += 1;
        if (body.master_enabled !== undefined) wifiState.master_enabled = !!body.master_enabled;
        if (body.ssid) {
          wifiState.ssid = String(body.ssid);
          wifiState.radios['2g'].ssid = wifiState.ssid;
          wifiState.radios['5g'].ssid = wifiState.ssid;
        }
        if (body.hidden !== undefined) wifiState.hidden = !!body.hidden;
        if (body.broadcast !== undefined) wifiState.hidden = !body.broadcast;
        if (body.isolate !== undefined) wifiState.isolate = !!body.isolate;
        if (body.radio_mode) {
          wifiState.radio_mode = String(body.radio_mode);
          var rm = wifiState.radio_mode;
          wifiState.radios['2g'].enabled = rm.indexOf('2g') >= 0;
          wifiState.radios['5g'].enabled = rm.indexOf('5g') >= 0;
          wifiState.radios['6g'].enabled = rm.indexOf('6g') >= 0;
        }
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, wifiState));
      case 'wifi_set_idle':
        configRev += 1;
        wifiState.idle_min = Number(body.idle_min || 0);
        return jsonResponse({ ok: true, config_rev: configRev, idle_min: wifiState.idle_min });
      case 'wifi_scan': return jsonResponse({ ok: true, networks: wispState.scan });
      case 'nfc_toggle':
        configRev += 1;
        wifiState.nfc_enabled = body.enabled !== undefined ? !!body.enabled : !wifiState.nfc_enabled;
        return jsonResponse({ ok: true, config_rev: configRev, enabled: wifiState.nfc_enabled });
      case 'wisp_status': return jsonResponse(Object.assign({ ok: true }, wispState));
      case 'wisp_set':
      case 'repeater_toggle':
      case 'repeater_set':
        configRev += 1;
        if (body.enabled !== undefined) {
          wispState.active = !!body.enabled;
          wispState.repeater.enabled = !!body.enabled;
        }
        if (body.ssid) {
          wispState.connected_ssid = String(body.ssid);
          wispState.repeater.ssid = String(body.ssid);
        }
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, wispState));
      case 'wisp_probe': return jsonResponse({ ok: true, reachable: true, portal_pending: false, latency_ms: 14 });
      case 'wisp_portal_clear':
        wispState.portal_pending = false;
        return jsonResponse(Object.assign({ ok: true }, wispState));
      case 'repeater_forget':
        wispState.saved = wispState.saved.filter(function (s) { return s.ssid !== body.ssid; });
        return jsonResponse(Object.assign({ ok: true }, wispState));
      case 'repeater_priority': return jsonResponse(Object.assign({ ok: true }, wispState));

      case 'clients_get': return jsonResponse({ ok: true, clients: clientsList });
      case 'client_set':
        configRev += 1;
        for (var ci = 0; ci < clientsList.length; ci++) {
          if (clientsList[ci].id === body.id || clientsList[ci].mac === body.mac) {
            if (body.name) clientsList[ci].name = String(body.name);
            if (body.static_ip !== undefined) clientsList[ci].static_ip = String(body.static_ip || '');
          }
        }
        return jsonResponse({ ok: true, config_rev: configRev, clients: clientsList });
      case 'client_delete':
        configRev += 1;
        clientsList = clientsList.filter(function (c) { return c.id !== body.id && c.mac !== body.mac; });
        return jsonResponse({ ok: true, config_rev: configRev, clients: clientsList });

      case 'access_get': {
        var acList = accessPolicy[accessPolicy.mode] || [];
        return jsonResponse({ ok: true, config_rev: configRev, mode: accessPolicy.mode, macs: acList.map(function (e) { return e.mac; }), entries: acList, lists: { deny: accessPolicy.deny, allow: accessPolicy.allow } });
      }
      case 'access_set': {
        configRev += 1;
        if (body.mode === 'allow' || body.mode === 'deny') accessPolicy.mode = body.mode;
        if (Array.isArray(body.entries)) {
          accessPolicy[accessPolicy.mode] = body.entries.map(function (e) { return { name: String(e.name || 'Client'), mac: String(e.mac || '').toUpperCase() }; });
        } else if (body.op === 'add' && body.mac) {
          accessPolicy[accessPolicy.mode].push({ name: String(body.name || 'Client'), mac: String(body.mac).toUpperCase() });
        } else if (body.op === 'remove' && body.mac) {
          accessPolicy[accessPolicy.mode] = accessPolicy[accessPolicy.mode].filter(function (e) { return e.mac.toLowerCase() !== String(body.mac).toLowerCase(); });
        }
        var curAc = accessPolicy[accessPolicy.mode] || [];
        return jsonResponse({ ok: true, config_rev: configRev, mode: accessPolicy.mode, macs: curAc.map(function (e) { return e.mac; }), entries: curAc, lists: { deny: accessPolicy.deny, allow: accessPolicy.allow } });
      }

      case 'sms_list': return jsonResponse({ ok: true, messages: smsMessages, policy: smsPolicy });
      case 'sms_send':
        smsMessages.unshift({ id: 's-' + Date.now(), dir: 'out', peer: String(body.to || '10086'), peer_masked: String(body.to || '10086'), time: 'Just now', unread: false, body: String(body.text || body.body || '') });
        return jsonResponse({ ok: true, messages: smsMessages });
      case 'sms_read':
        smsMessages.forEach(function (m) { if (!body.id || m.id === body.id) m.unread = false; });
        return jsonResponse({ ok: true, messages: smsMessages });
      case 'sms_delete':
        smsMessages = smsMessages.filter(function (m) { return m.id !== body.id; });
        return jsonResponse({ ok: true, messages: smsMessages });
      case 'sms_policy_set':
        Object.assign(smsPolicy, body);
        return jsonResponse({ ok: true, policy: smsPolicy });

      case 'voice_status': return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_set':
        configRev += 1;
        if (body.iot_data_only !== undefined) voiceState.iot_data_only = !!body.iot_data_only;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, voiceState));
      case 'voice_dial':
      case 'voice_answer':
        voiceState.call_state = action === 'voice_answer' ? 'connected' : 'dialing';
        voiceState.peer = String(body.number || '10086');
        voiceState.peer_masked = voiceState.peer;
        voiceState.call_seconds = 1;
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_hangup':
        voiceState.call_state = 'idle';
        voiceState.peer = '';
        voiceState.peer_masked = '';
        voiceState.call_seconds = 0;
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_mute':
        voiceState.muted = !!body.muted;
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_dtmf': return jsonResponse({ ok: true, digit: String(body.digit || '') });
      case 'voice_volume':
        voiceState.volume = Number(body.volume || 80);
        return jsonResponse({ ok: true, volume: voiceState.volume });
      case 'voice_divert_vm':
        voiceState.call_state = 'idle';
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_vm_read':
        voiceState.voicemails.forEach(function (v) { if (!body.id || v.id === body.id) v.unread = false; });
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'voice_vm_delete':
        voiceState.voicemails = voiceState.voicemails.filter(function (v) { return v.id !== body.id; });
        return jsonResponse(Object.assign({ ok: true }, voiceState));
      case 'contacts_list': return jsonResponse({ ok: true, contacts: contactsList });
      case 'contacts_add':
        contactsList.push({ id: 'ct-' + Date.now(), name: String(body.name || 'Contact'), number: String(body.number || ''), number_masked: String(body.number || '') });
        return jsonResponse({ ok: true, contacts: contactsList });
      case 'contacts_delete':
        contactsList = contactsList.filter(function (c) { return c.id !== body.id; });
        return jsonResponse({ ok: true, contacts: contactsList });
      case 'ca_status': return jsonResponse({ ok: true, ca_present: true, tls_ready: true });
      case 'ca_ensure': return jsonResponse({ ok: true, ca_present: true, tls_ready: true });

      case 'bark_status': return jsonResponse(barkState);
      case 'bark_set':
        configRev += 1;
        Object.assign(barkState, body);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, barkState));
      case 'bark_test':
        return jsonResponse({ ok: true, channel: body.channel || 'bark', http_code: 200, message: tx('演示推送成功 (HTTP 200)', 'Demo push delivered (HTTP 200)') });

      case 'sip_status': return jsonResponse(sipState);
      case 'sip_set':
        configRev += 1;
        if (body.enabled !== undefined) sipState.enabled = !!body.enabled;
        if (body.lan_only !== undefined) sipState.lan_only = !!body.lan_only;
        if (body.ext) sipState.ext = String(body.ext);
        if (body.port) sipState.port = Number(body.port);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, sipState));

      case 'lan_get': return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, lanState));
      case 'lan_set':
        if (body.ipaddr && !isValidIpv4(body.ipaddr)) return jsonResponse({ ok: false, error: 'invalid_ipaddr' }, 400);
        configRev += 1;
        Object.assign(lanState, body);
        lanState.active_ipaddr = lanState.ipaddr;
        lanState.active_netmask = lanState.netmask;
        lanState.handoff_state = 'ok';
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, lanState));

      case 'ipv6_get': return jsonResponse(Object.assign({ ok: true }, ipv6State));
      case 'ipv6_set':
        configRev += 1;
        Object.assign(ipv6State, body);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, ipv6State));

      case 'multiwan_get':
      case 'ttl_get':
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, multiwanState));
      case 'multiwan_set':
      case 'ttl_set':
        configRev += 1;
        if (body.auto_restore !== undefined) multiwanState.auto_restore = !!body.auto_restore;
        if (body.ttl_mode !== undefined) multiwanState.ttl_mode = String(body.ttl_mode);
        if (body.custom_ttl !== undefined) multiwanState.custom_ttl = Number(body.custom_ttl);
        if (body.primary) multiwanState.primary = String(body.primary);
        if (body.secondary) multiwanState.secondary = String(body.secondary);
        multiwanState.sfe_enabled = multiwanState.ttl_mode === 'off' && multiwanState.sfe_pref;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, multiwanState));

      case 'firewall_get': return jsonResponse(Object.assign({ ok: true }, firewallState));
      case 'firewall_set':
        configRev += 1;
        if (body.action_op === 'add_rule' && body.rule) {
          firewallState.custom_rules.push(Object.assign({ id: 'fw-' + Date.now(), enabled: true }, body.rule));
        } else if (body.action_op === 'del_rule') {
          firewallState.custom_rules = firewallState.custom_rules.filter(function (r) { return r.id !== body.id; });
        } else {
          Object.assign(firewallState, body);
        }
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, firewallState));
      case 'upnp_lease_del':
        configRev += 1;
        firewallState.upnp_leases = firewallState.upnp_leases.filter(function (l) { return l.id !== body.id; });
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, firewallState));

      case 'forward_get': return jsonResponse({ ok: true, rules: forwardRules });
      case 'forward_set': {
        configRev += 1;
        var op = body.action_op || '';
        if (op === 'add') {
          var dup = forwardRules.some(function (r) { return Number(r.src_dport) === Number(body.src_dport) && r.proto === (body.proto || 'tcp'); });
          if (dup) return jsonResponse({ ok: false, error: 'port_conflict', message: tx('外部端口已被现有规则占用', 'External port already mapped') }, 409);
          forwardRules.push({
            id: 'fwd-' + Date.now(),
            name: String(body.name || 'Port Forward'),
            proto: String(body.proto || 'tcp'),
            src_dport: Number(body.src_dport),
            dest_ip: String(body.dest_ip || '192.168.0.100'),
            dest_port: Number(body.dest_port || body.src_dport),
            enabled: true
          });
        } else if (op === 'toggle') {
          forwardRules.forEach(function (r) { if (r.id === body.id) r.enabled = !r.enabled; });
        } else if (op === 'del') {
          forwardRules = forwardRules.filter(function (r) { return r.id !== body.id; });
        }
        return jsonResponse({ ok: true, config_rev: configRev, rules: forwardRules });
      }

      case 'qos_get': return jsonResponse(Object.assign({ ok: true }, qosState));
      case 'qos_set':
        configRev += 1;
        Object.assign(qosState, body);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, qosState));

      case 'tasks_get':
        return jsonResponse({ ok: true, uptime_s: 1245, reboot_guard_ready: true, clock_synced: true, consecutive_reboots: 0, tasks: tasksState });
      case 'tasks_set': {
        configRev += 1;
        var tOp = body.action_op || '';
        if (tOp === 'add' || tOp === 'save') {
          var item = body.task || body;
          var idx = tasksState.findIndex(function (x) { return x.id === item.id; });
          if (idx >= 0) tasksState[idx] = Object.assign({}, tasksState[idx], item);
          else tasksState.push(Object.assign({ id: 'tk-' + Date.now(), enabled: true }, item));
        } else if (tOp === 'toggle') {
          tasksState.forEach(function (x) { if (x.id === body.id) x.enabled = !x.enabled; });
        } else if (tOp === 'del') {
          tasksState = tasksState.filter(function (x) { return x.id !== body.id; });
        }
        return jsonResponse({ ok: true, config_rev: configRev, uptime_s: 1245, reboot_guard_ready: true, clock_synced: true, consecutive_reboots: 0, tasks: tasksState });
      }

      case 'recovery_get': return jsonResponse(Object.assign({ ok: true }, recoveryState));
      case 'recovery_set':
        configRev += 1;
        Object.assign(recoveryState, body);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, recoveryState));
      case 'recovery_drill':
        recoveryState.last_drill = new Date().toISOString() + ' Stage-1 reconnect dry-run OK (demo)';
        return jsonResponse(Object.assign({ ok: true, log: recoveryState.last_drill }, recoveryState));

      case 'power_status': return jsonResponse(Object.assign({ ok: true }, powerState));
      case 'power_set':
        configRev += 1;
        if (body.mode) powerState.mode = String(body.mode) === 'limit80' ? 'custom' : String(body.mode);
        if (body.limit_pct !== undefined || body.stop_pct !== undefined) {
          powerState.stop_pct = Number(body.stop_pct !== undefined ? body.stop_pct : body.limit_pct);
          powerState.limit_pct = powerState.stop_pct;
          powerState.resume_threshold_pct = Math.max(40, powerState.stop_pct - 5);
        }
        if (body.force_bypass_now !== undefined) powerState.force_bypass_now = !!body.force_bypass_now;
        else if (body.mode && body.mode !== 'custom' && body.mode !== 'storage') powerState.force_bypass_now = false;
        recomputePower();
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, powerState));
      case 'charge_suspend':
        configRev += 1;
        powerState.force_bypass_now = body.suspend !== false;
        recomputePower();
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, powerState));
      case 'reverse_charge':
        configRev += 1;
        powerState.otg_mode = String(body.mode || (body.enabled ? '5v' : 'off'));
        powerState.otg_out = powerState.otg_mode !== 'off';
        recomputePower();
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, powerState));
      case 'power_history': {
        var win = String(urlObj.searchParams.get('window') || '24h');
        return jsonResponse({ ok: true, window: win, samples: makePowerHistory(win) });
      }

      case 'usb_get': return jsonResponse(Object.assign({ ok: true }, usbState));
      case 'usb_set':
        configRev += 1;
        if (body.mode) usbState.mode = String(body.mode);
        if (body.charge_only !== undefined) usbState.charge_only = !!body.charge_only;
        if (body.rndis_fallback !== undefined) usbState.rndis_fallback = !!body.rndis_fallback;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, usbState));

      case 'screen_get': return jsonResponse(Object.assign({ ok: true }, screenState));
      case 'screen_set':
        configRev += 1;
        Object.assign(screenState, body);
        if (body.lost_note !== undefined || body.lostNote !== undefined) {
          var ln = String(body.lost_note != null ? body.lost_note : body.lostNote).slice(0, 96);
          screenState.lost_note = ln;
          screenState.lostNote = ln;
        }
        if (body.notif_privacy !== undefined) {
          screenState.notif_privacy = String(body.notif_privacy);
          screenState.notifs_lock_privacy = screenState.notif_privacy;
        }
        if (body.pluginHubEnabled !== undefined || body.plugin_hub_enabled !== undefined) {
          var ph = !!(body.pluginHubEnabled !== undefined ? body.pluginHubEnabled : body.plugin_hub_enabled);
          screenState.pluginHubEnabled = ph;
          screenState.plugin_hub_enabled = ph;
        }
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, screenState));

      case 'perf_get': return jsonResponse(Object.assign({ ok: true }, perfState));
      case 'perf_set':
        configRev += 1;
        Object.assign(perfState, body);
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, perfState));

      case 'ota_status': return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, otaState));
      case 'ota_set':
        configRev += 1;
        if (body.channel) otaState.channel = String(body.channel);
        if (body.custom_url !== undefined) otaState.custom_url = String(body.custom_url);
        if (body.auto_check !== undefined) otaState.auto_check = !!body.auto_check;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, otaState));
      case 'ota_check':
        otaState.last_check = Math.floor(Date.now() / 1000);
        return jsonResponse({
          ok: true,
          update_available: false,
          current_version: otaState.current_version,
          latest_version: otaState.latest_version,
          channel: otaState.channel,
          message: tx('当前演示版本已是最新签名版本', 'Demo build is up to date (signed ECDSA P-256)')
        });
      case 'ota_mirror_test':
        return jsonResponse({
          ok: true,
          speeds: 'Gateway 24ms · TUNA 18ms · USTC 23ms',
          results: [
            { url: GATEWAY_DEFAULT_URL, reachable: true, http_code: 200, latency_ms: 24 },
            { url: 'https://mirrors.tuna.tsinghua.edu.cn', reachable: true, http_code: 200, latency_ms: 18 }
          ]
        });
      case 'ota_verify': {
        var isUpload = u.searchParams.get('upload') === '1';
        var pkgChoice = String(body.pkg_choice || u.searchParams.get('pkg_choice') || 'tampered');
        return jsonResponse({
          ok: false,
          verified: false,
          staged_ready: false,
          sig_valid: false,
          error: isUpload ? 'ota_demo_upload_verification_unavailable' : 'ota_signature_verification_failed',
          detail: isUpload
            ? tx(
                '纯前端静态演示模式不包含设备端 ECDSA P-256 验签守护进程，已按 Fail-Closed 拒绝放行本地安装包。',
                'Static demo lacks device ECDSA P-256 verification daemon and rejects local bundle uploads fail-closed.'
              )
            : tx(
                'ECDSA P-256 验签拒绝：测试样本 "' + pkgChoice + '" 签名无效或清单 SHA-256 不匹配（staged_ready=false）。',
                'ECDSA P-256 verification rejected: sample "' + pkgChoice + '" failed signature/digest check (staged_ready=false).'
              )
        }, 400);
      }
      case 'ota_apply':
        return jsonResponse({ ok: true, simulated: true, target_dir: otaState.standby_dir, message: tx('演示模式：已模拟原子写入备用目录（未触及实机存储）', 'Demo mode: simulated atomic staging (no hardware write)') });
      case 'ota_rollback':
        configRev += 1;
        return jsonResponse({ ok: true, config_rev: configRev, simulated: true, restored_dir: otaState.standby_dir, message: tx('演示模式：已模拟秒级回滚切换预览', 'Demo mode: simulated instant directory rollback') });

      case 'boot_status': return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, bootState));
      case 'return_stock':
        return jsonResponse({ ok: true, simulated: true, message: tx('演示模式：已校验 /data NV 备份，静态演示不执行实机切槽重启', 'Demo mode: /data NV backup verified; no real reboot performed') });

      case 'speedtest_status': return jsonResponse(Object.assign({ ok: true }, speedtestState));
      case 'speedtest_run':
        speedtestState.last.timestamp = Math.floor(Date.now() / 1000);
        return jsonResponse(Object.assign({ ok: true }, speedtestState));

      case 'diag_ping':
        return jsonResponse({
          ok: true,
          target: String(body.target || urlObj.searchParams.get('target') || '223.5.5.5'),
          raw: 'PING 223.5.5.5 (223.5.5.5): 56 data bytes\n64 bytes from 223.5.5.5: seq=0 ttl=54 time=18.4 ms\n64 bytes from 223.5.5.5: seq=1 ttl=54 time=17.9 ms\n--- 223.5.5.5 ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss'
        });
      case 'diag_traceroute':
        return jsonResponse({
          ok: true,
          target: String(body.target || urlObj.searchParams.get('target') || '223.5.5.5'),
          raw: '1  10.16.0.1 (10.16.0.1)  6.1 ms\n2  223.5.5.5 (223.5.5.5)  18.2 ms'
        });
      case 'at': {
        var cmd = String(body.cmd || urlObj.searchParams.get('cmd') || 'ATI').trim();
        return jsonResponse({ ok: true, cmd: cmd, raw: cmd + '\nManufacturer: ZTE Demo\nModel: MU5250 SDX75\nRevision: OpenWrt-Demo\nOK' });
      }
      case 'diag_logs':
        return jsonResponse({ ok: true, lines: diagLogs });

      case 'time_status': return jsonResponse(Object.assign({ ok: true, epoch: Math.floor(Date.now() / 1000) }, timeState));
      case 'time_sync':
        timeState.synced = true;
        return jsonResponse(Object.assign({ ok: true, epoch: Math.floor(Date.now() / 1000) }, timeState));

      case 'backup_export':
        return jsonResponse({ ok: true, format: 'mu5250-pinn-backup-v1', exported_at: Math.floor(Date.now() / 1000), state: { 'web-prefs.json': JSON.stringify(prefsState) }, uci: { network: '# Synthetic redacted demo UCI snapshot' } });
      case 'backup_restore':
        return jsonResponse({ ok: true, simulated: true, message: tx('演示模式：配置归档语法校验通过', 'Demo mode: backup archive schema validated') });

      case 'reboot':
      case 'poweroff':
        return jsonResponse({ ok: true, simulated: true, message: tx('演示模式：已拦截危险设备电源动作', 'Demo mode: hardware power action safely simulated') });

      case 'plugins_status': return jsonResponse(buildPluginsPayload());
      case 'apk_search': {
        var q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
        var cat = String(urlObj.searchParams.get('category') || 'all');
        var list = openwrtPkgs.filter(function (p) {
          if (cat === 'installed' && !p.installed) return false;
          if (!q) return true;
          return p.name.toLowerCase().indexOf(q) >= 0 || p.description.toLowerCase().indexOf(q) >= 0;
        });
        return jsonResponse({ ok: true, packages: list, synced_at: Math.floor(Date.now() / 1000) });
      }
      case 'apk_sync':
        return jsonResponse({ ok: true, synced_at: Math.floor(Date.now() / 1000), count: openwrtPkgs.length });
      case 'apk_local_preflight':
        return jsonResponse({ ok: true, pkg: 'demo-local.apk', arch: 'aarch64_cortex-a53', size_bytes: binarySize || 4096, valid: true, depends_ok: true });
      case 'apk_install': {
        configRev += 1;
        var pkgName = String((body && (body.pkg || body.name)) || urlObj.searchParams.get('pkg') || 'demo-local.apk');
        pluginsCatalog.forEach(function (p) { if (p.id === pkgName) { p.installed = true; p.running = true; } });
        openwrtPkgs.forEach(function (p) { if (p.name === pkgName) p.installed = true; });
        return jsonResponse({ ok: true, config_rev: configRev, installed: true, pkg: pkgName });
      }
      case 'apk_uninstall': {
        configRev += 1;
        var uPkg = String((body && (body.pkg || body.name)) || '');
        var prot = openwrtPkgs.some(function (p) { return p.name === uPkg && p.protected; });
        if (prot) return jsonResponse({ ok: false, error: 'protected_baseline_package' }, 400);
        pluginsCatalog.forEach(function (p) { if (p.id === uPkg) { p.installed = false; p.running = false; } });
        openwrtPkgs.forEach(function (p) { if (p.name === uPkg) p.installed = false; });
        return jsonResponse({ ok: true, config_rev: configRev, uninstalled: true, pkg: uPkg });
      }
      case 'plugin_action': {
        configRev += 1;
        var pid = String(body.id || body.pkg || '');
        var pact = String(body.op || body.action_op || '');
        if (pid === 'mu5250-imei-repair' && pact === 'install') {
          pluginsCatalog.forEach(function (p) { if (p.id === pid) p.installed = true; });
        } else if (pact === 'restore_factory') {
          return jsonResponse({ ok: true, config_rev: configRev, restored: true, imei_masked: '860••••••••0025' });
        }
        return jsonResponse({ ok: true, config_rev: configRev, id: pid, op: pact });
      }
      case 'oc_toggle':
        configRev += 1;
        pluginsCatalog.forEach(function (p) {
          if (p.id === body.id || p.id === body.plugin) p.running = body.enabled !== undefined ? !!body.enabled : !p.running;
        });
        return jsonResponse({ ok: true, config_rev: configRev });

      case 'apk_sources_get': return jsonResponse(Object.assign({ ok: true }, apkSourcesState));
      case 'apk_sources_set': {
        configRev += 1;
        if (body.action_op === 'set_tier1') {
          var t1u = String(body.url || '').trim();
          if (t1u.indexOf('https://') !== 0) {
            return jsonResponse({ ok: false, error: 'https_required', detail: 'https_required: HTTPS required for Tier 1 feed' }, 400);
          }
          apkSourcesState.tier1.url = t1u;
          apkSourcesState.tier1.custom = t1u !== apkSourcesState.tier1.default_url;
        } else if (body.action_op === 'reset_tier1') {
          apkSourcesState.tier1.url = apkSourcesState.tier1.default_url;
          apkSourcesState.tier1.custom = false;
        } else if (body.action_op === 'add_custom') {
          var cfUrl = String(body.url || '').trim();
          if (cfUrl.indexOf('https://') !== 0) {
            return jsonResponse({ ok: false, error: 'https_required', detail: 'https_required: HTTPS URL required' }, 400);
          }
          apkSourcesState.custom_feeds.push({ name: String(body.name || 'custom'), url: cfUrl });
        } else if (body.action_op === 'del_custom') {
          apkSourcesState.custom_feeds = apkSourcesState.custom_feeds.filter(function (c) { return c.name !== body.name && c.url !== body.url; });
        } else if (body.mirror) {
          apkSourcesState.active_mirror = String(body.mirror);
        }
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, apkSourcesState));
      }
      case 'apk_mirror_speed':
        return jsonResponse({ ok: true, results: apkSourcesState.mirrors.map(function (m) { return { id: m.id, latency_ms: m.latency_ms, ok: true }; }) });
      case 'apk_lock_verify':
        return jsonResponse({ ok: true, kernel_uname: apkSourcesState.kernel_uname, lock_active: true, log: 'kernel=5.15.194-perf lock_active=true (mu5250-kernel-lock verified)' });

      case 'luci_sso':
        luciAuthed = true;
        return jsonResponse({ ok: true, authenticated: true });
      case 'luci_menus':
        return jsonResponse({ ok: true, items: buildLuciMenus(), apps: buildLuciMenus() });

      case 'account_get':
      case 'account_status':
        return jsonResponse(Object.assign({ ok: true, ssh_keys: sshKeys }, accountState));
      case 'account_set':
      case 'account_ssh_set':
        if (body.ssh_port !== undefined) {
          var sp = Number(body.ssh_port);
          if (!Number.isInteger(sp) || sp < 22 || sp > 65535 || sp === 2222 || sp === 80 || sp === 443) {
            return jsonResponse({ ok: false, error: 'ssh_port_conflict' }, 400);
          }
          accountState.ssh_port = sp;
        }
        if (body.ssh_password_auth !== undefined) accountState.ssh_password_auth = !!body.ssh_password_auth;
        if (body.session_ttl_sec !== undefined) accountState.session_ttl_sec = Number(body.session_ttl_sec);
        configRev += 1;
        return jsonResponse(Object.assign({ ok: true, config_rev: configRev }, accountState));
      case 'account_passwd':
        return jsonResponse({ ok: true, simulated: true, message: tx('演示模式：口令修改流程校验通过（未修改实机 shadow）', 'Demo mode: password policy validated') });
      case 'ssh_keys_get': return jsonResponse({ ok: true, keys: sshKeys });
      case 'ssh_keys_add': {
        var pub = String(body.pubkey || body.key || '').trim();
        if (!/^(ssh-ed25519|ssh-rsa|ecdsa-sha2-nistp256)\s+[A-Za-z0-9+/=]+/.test(pub)) {
          return jsonResponse({ ok: false, error: 'invalid_ssh_public_key' }, 400);
        }
        sshKeys.push({ id: 'k-' + Date.now(), label: String(body.label || 'Added Demo Key'), comment: 'demo@workstation', type: pub.split(/\s+/)[0], fingerprint: 'SHA256:••••••demo', masked: pub.slice(0, 18) + '••••' });
        return jsonResponse({ ok: true, keys: sshKeys });
      }
      case 'ssh_keys_del':
        sshKeys = sshKeys.filter(function (k) { return k.id !== body.id; });
        return jsonResponse({ ok: true, keys: sshKeys });

      default:
        return jsonResponse({ ok: true, config_rev: configRev, action: action, demo: true });
    }
  }

  var origFetch = global.fetch ? global.fetch.bind(global) : null;
  if (origFetch) {
    global.fetch = async function mockAwareFetch(input, init) {
      var rawUrl = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      var u;
      try { u = new URL(rawUrl, global.location.href); } catch (_) { return origFetch(input, init); }
      var pn = u.pathname || '';
      if (pn.endsWith('/cgi-bin/u60-api')) {
        var action = u.searchParams.get('action') || 'status';
        var method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        var bodyObj = {};
        var binLen = 0;
        var rawBody = init && init.body !== undefined ? init.body : null;
        if (rawBody !== null && rawBody !== undefined) {
          if (typeof rawBody === 'string') {
            try { bodyObj = JSON.parse(rawBody || '{}'); } catch (_) { bodyObj = {}; }
          } else if (typeof ArrayBuffer !== 'undefined' && (rawBody instanceof ArrayBuffer || ArrayBuffer.isView(rawBody))) {
            binLen = rawBody.byteLength || 0;
          } else if (typeof Blob !== 'undefined' && rawBody instanceof Blob) {
            binLen = rawBody.size || 0;
          } else if (typeof FormData !== 'undefined' && rawBody instanceof FormData) {
            rawBody.forEach(function (val, key) {
              if (typeof Blob !== 'undefined' && val instanceof Blob) binLen += val.size || 0;
              else bodyObj[key] = val;
            });
          }
        }
        return handleApi(action, method, u, bodyObj, binLen);
      }
      if (pn.indexOf('/cgi-bin/luci/') >= 0) {
        return new Response('<!doctype html><html><body>LuCI Demo Sandbox Active</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
      return origFetch(input, init);
    };
  }

  function renderLuciDemoBody(selectedPath) {
    var en = isEn();
    var p = String(selectedPath || '/cgi-bin/luci/admin/status/overview');
    var modLabel = p.split('/').filter(Boolean).slice(-2).join(' / ');
    return '' +
      '<div class="v3-luci-demo-placeholder v3-subbox" role="region" aria-label="' + (en ? 'Shellless LuCI Demo Card' : '无壳 LuCI 沙盒演示卡片') + '">' +
        '<div class="v3-card-head">' +
          '<div>' +
            '<strong>' + (en ? 'Shellless LuCI Sandbox (Static Demo Preview)' : '无壳 LuCI 沙盒容器（静态演示预览）') + '</strong>' +
            '<p class="hint">' + (en
              ? 'On the device, this embeds live OpenWrt LuCI via same-origin HttpOnly SSO cookie without opening external backend tabs.'
              : '实机运行时此处通过同源 HttpOnly SSO Cookie 内嵌原生 OpenWrt LuCI 页面；纯前端演示模式展示合成模块概览而不请求外部后台。') + '</p>' +
          '</div>' +
          '<span class="v3-capsule is-ok">' + (en ? 'Route Active · ' : '沙盒路由就绪 · ') + modLabel + '</span>' +
        '</div>' +
        '<dl class="v3-stat-grid">' +
          '<div><dt>' + (en ? 'Mounted Path' : '当前挂载路由') + '</dt><dd class="v3-mono">' + p.replace(/</g, '&lt;') + '</dd></div>' +
          '<div><dt>' + (en ? 'Theme Sync' : '主题联动') + '</dt><dd class="v3-mono">' + (prefsState.theme + ' / Material ' + prefsState.material) + '</dd></div>' +
          '<div><dt>' + (en ? 'Target Runtime' : '底层系统环境') + '</dt><dd class="v3-mono">OpenWrt 25.12.6 · SDX75 ARM64</dd></div>' +
        '</dl>' +
      '</div>';
  }

  if (global.PinnLuciSandbox && typeof global.PinnLuciSandbox.create === 'function') {
    var origLuciCreate = global.PinnLuciSandbox.create;
    global.PinnLuciSandbox.create = function wrapLuciCreate(deps) {
      var inst = origLuciCreate(deps);
      var origRenderCard = inst.renderCard.bind(inst);
      var origReload = inst.reload ? inst.reload.bind(inst) : null;
      return Object.assign({}, inst, {
        bindLoadedFrames: function () {},
        pushThemeToFrame: function () {},
        reload: function () {
          if (origReload) return origReload();
        },
        renderCard: function (open, edit, installedLuciApps) {
          var html = origRenderCard(open, edit, installedLuciApps);
          if (!open) return html;
          var sel = inst.getSelectedPath ? inst.getSelectedPath() : '/cgi-bin/luci/admin/status/overview';
          html = html.replace(/<iframe\b[^>]*class="v3-luci-sandbox-frame"[^>]*>[\s\S]*?<\/iframe>/i, renderLuciDemoBody(sel));
          html = html.replace(/<a\b([^>]*href="\/cgi-bin\/luci\/[^"]*"[^>]*)>([\s\S]*?)<\/a>/gi, function (_m, _attrs, label) {
            return '<button type="button" class="button" data-luci-action="reload">' + label + '</button>';
          });
          return html;
        }
      });
    };
  }

  function triggerBlobDownload(filename, mime, content) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    } catch (_) {}
  }

  function installDomHooks() {
    if (typeof document === 'undefined') return;

    if (!document.getElementById('pinn-demo-mode-style')) {
      var st = document.createElement('style');
      st.id = 'pinn-demo-mode-style';
      st.textContent = [
        '.demo-mode-badge {',
        '  display: inline-flex; align-items: center; gap: 6px;',
        '  padding: 2px 10px; border-radius: var(--radius-pill);',
        '  border: 1px solid var(--line); background: var(--inset-surface);',
        '  color: var(--muted); font-size: var(--font-11); font-weight: 500;',
        '  line-height: 1.5; white-space: nowrap;',
        '}',
        '.demo-mode-badge::before {',
        '  content: ""; width: 6px; height: 6px; border-radius: var(--radius-pill);',
        '  background: var(--ok); flex-shrink: 0;',
        '}',
        '.demo-author-trigger {',
        '  display: inline-flex; align-items: center; gap: 6px;',
        '  padding: 2px 11px; min-height: 28px; border-radius: var(--radius-pill);',
        '  border: 1px solid var(--line); background: var(--inset-surface);',
        '  color: var(--accent); font-size: var(--font-11); font-weight: 600;',
        '  line-height: 1.5; white-space: nowrap; cursor: pointer;',
        '  transition: border-color var(--dur-fast) var(--ease-out), background var(--dur-fast) var(--ease-out);',
        '}',
        '.demo-author-trigger:hover { border-color: var(--accent); }',
        '.demo-author-overlay {',
        '  position: fixed; inset: 0; z-index: 2147483000;',
        '  display: grid; place-items: center; padding: 16px;',
        '  background: var(--scrim);',
        '  backdrop-filter: var(--scrim-blur); -webkit-backdrop-filter: var(--scrim-blur);',
        '}',
        '.demo-author-overlay[hidden] { display: none !important; }',
        '.demo-author-card {',
        '  width: min(504px, 100%); max-height: calc(100dvh - 32px); overflow: auto;',
        '  border-radius: var(--radius-md); padding: 22px 22px 18px;',
        '  background: var(--panel-strong); color: var(--text);',
        '  border: 1px solid var(--edge);',
        '  box-shadow: var(--shadow-overlay), var(--rim);',
        '  font-family: var(--font-sans);',
        '}',
        '.demo-author-eyebrow {',
        '  display: inline-flex; align-items: center; gap: 6px;',
        '  padding: 3px 10px; border-radius: var(--radius-pill);',
        '  background: var(--inset-surface); border: 1px solid var(--line);',
        '  color: var(--accent); font-size: var(--font-11); font-weight: 600;',
        '  letter-spacing: 0.02em;',
        '}',
        '.demo-author-eyebrow::before {',
        '  content: ""; width: 6px; height: 6px; border-radius: var(--radius-pill);',
        '  background: var(--accent); flex-shrink: 0;',
        '}',
        '.demo-author-title {',
        '  margin: 12px 0 6px; font-size: var(--font-20); font-weight: 700;',
        '  line-height: 1.3; color: var(--text);',
        '}',
        '.demo-author-bio {',
        '  margin: 0 0 16px; font-size: var(--font-13); line-height: 1.65;',
        '  color: var(--muted);',
        '}',
        '.demo-author-list {',
        '  display: grid; gap: 10px; margin: 0 0 16px; padding: 0; list-style: none;',
        '}',
        '.demo-author-item {',
        '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
        '  padding: 11px 13px; border-radius: var(--radius-sm);',
        '  background: var(--inset-surface); border: 1px solid var(--line);',
        '}',
        '.demo-author-meta { display: grid; gap: 2px; min-width: 0; }',
        '.demo-author-label { font-size: var(--font-11); color: var(--muted); font-weight: 600; }',
        '.demo-author-val {',
        '  font-size: var(--font-14); font-weight: 600; color: var(--text);',
        '  font-family: var(--font-mono); overflow-wrap: anywhere;',
        '}',
        '.demo-author-link {',
        '  color: var(--accent); text-decoration: none; font-family: var(--font-mono);',
        '  font-size: var(--font-14); font-weight: 600; overflow-wrap: anywhere;',
        '}',
        '.demo-author-link:hover { text-decoration: underline; }',
        '.demo-author-actions { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }',
        '.demo-author-chip {',
        '  display: inline-flex; align-items: center; justify-content: center;',
        '  min-height: 32px; padding: 0 11px; border-radius: var(--radius-pill);',
        '  border: 1px solid var(--line); background: var(--panel);',
        '  color: var(--text); font-size: var(--font-12); font-weight: 600;',
        '  text-decoration: none; cursor: pointer; white-space: nowrap;',
        '  transition: border-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);',
        '}',
        '.demo-author-chip:hover { border-color: var(--accent); color: var(--accent); }',
        '.demo-author-chip.copied { border-color: var(--ok); color: var(--ok); }',
        '.demo-author-progress {',
        '  height: 3px; border-radius: var(--radius-pill); background: var(--line);',
        '  overflow: hidden; margin-bottom: 12px;',
        '}',
        '.demo-author-progress-bar {',
        '  height: 100%; width: 0%; background: var(--accent);',
        '  transition: width 1s linear;',
        '}',
        '.demo-author-enter {',
        '  width: 100%; min-height: 44px; padding: 0 16px; border: 0;',
        '  border-radius: var(--radius-sm); background: var(--accent-fill);',
        '  color: var(--on-accent); font-size: var(--font-14); font-weight: 600;',
        '  cursor: pointer;',
        '  transition: opacity var(--dur-fast) var(--ease-out), filter var(--dur-fast) var(--ease-out);',
        '}',
        '.demo-author-enter:hover:not(:disabled) { filter: brightness(1.06); }',
        '.demo-author-enter:disabled { opacity: 0.56; cursor: not-allowed; }',
        '@media (max-width: 480px) {',
        '  .demo-author-card { padding: 18px 16px 16px; }',
        '  .demo-author-item { flex-direction: column; align-items: stretch; gap: 8px; }',
        '  .demo-author-actions { justify-content: flex-end; }',
        '}',
        '.v3-luci-demo-placeholder { padding: 14px; margin-top: 8px; }'
      ].join('\n');
      (document.head || document.documentElement).appendChild(st);
    }

    document.addEventListener('click', function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.indexOf('action=ca_download') >= 0) {
        ev.preventDefault();
        triggerBlobDownload('pinn-demo-root-ca-notice.txt', 'text/plain;charset=utf-8',
          'PINN Static Demo Mode\nSynthetic sample Root CA placeholder (not a real TLS certificate).\n');
      } else if (href.indexOf('action=mobileconfig_download') >= 0) {
        ev.preventDefault();
        triggerBlobDownload('pinn-demo-profile.mobileconfig', 'application/x-apple-aspen-config',
          '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>PayloadDisplayName</key><string>PINN Demo Profile</string></dict></plist>');
      } else if (href.indexOf('/cgi-bin/luci/') >= 0) {
        ev.preventDefault();
      }
    }, true);

    var scrubAudio = function (root) {
      if (!root || !root.querySelectorAll) return;
      root.querySelectorAll('audio[src*="voicemail_wav"]').forEach(function (el) {
        el.src = SILENT_WAV_DATA_URI;
      });
    };

    var mo = new MutationObserver(function () {
      ensureFooterBadge();
      syncBadgeLang();
      scrubAudio(document);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['lang'] });
    ensureFooterBadge();
    syncBadgeLang();
    if (shouldShowDemoAuthorModal()) {
      openDemoAuthorModal(true);
    }
  }

  function shouldShowDemoAuthorModal() {
    if (typeof document === 'undefined') return false;
    if (document.querySelector('script[data-pinn-demo-modal="1"]')) return true;
    try {
      return typeof location !== 'undefined' && location.hostname === 'pinn.luoran.cc';
    } catch (_) {
      return false;
    }
  }

  function copyDemoText(text, btn, origLabel) {
    var done = function () {
      if (!btn) return;
      btn.classList.add('copied');
      btn.textContent = tx('已复制 ✓', 'Copied ✓');
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(function () {
        btn.classList.remove('copied');
        btn.textContent = origLabel();
      }, 1800);
    };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.pointerEvents = 'none';
        (document.body || document.documentElement).appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (_) {}
    };
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  var authorModalState = {
    el: null,
    timer: null,
    remaining: 0,
    mandatory: false,
    prevOverflow: '',
    keyHandler: null,
    syncText: null
  };

  function closeDemoAuthorModal() {
    if (authorModalState.timer) {
      clearInterval(authorModalState.timer);
      authorModalState.timer = null;
    }
    if (authorModalState.keyHandler) {
      document.removeEventListener('keydown', authorModalState.keyHandler, true);
      authorModalState.keyHandler = null;
    }
    if (authorModalState.el) {
      authorModalState.el.hidden = true;
    }
    if (document.body) {
      document.body.style.overflow = authorModalState.prevOverflow;
    }
    authorModalState.mandatory = false;
    authorModalState.remaining = 0;
  }

  function openDemoAuthorModal(mandatory) {
    if (typeof document === 'undefined' || !document.body) return;
    if (authorModalState.timer) {
      clearInterval(authorModalState.timer);
      authorModalState.timer = null;
    }
    var overlay = authorModalState.el;
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'pinn-demo-author-modal';
      overlay.className = 'demo-author-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-labelledby', 'pinn-demo-author-title');

      var card = document.createElement('div');
      card.className = 'demo-author-card';

      var eyebrow = document.createElement('div');
      eyebrow.className = 'demo-author-eyebrow';

      var title = document.createElement('h2');
      title.id = 'pinn-demo-author-title';
      title.className = 'demo-author-title';

      var bio = document.createElement('p');
      bio.className = 'demo-author-bio';

      var list = document.createElement('ul');
      list.className = 'demo-author-list';

      var contacts = [
        {
          id: 'coolapk',
          labelZh: '酷安 ID',
          labelEn: 'Coolapk ID',
          display: 'LuoranYau',
          copyValue: 'LuoranYau',
          copyZh: '复制 ID',
          copyEn: 'Copy ID',
          href: ''
        },
        {
          id: 'qqgroup',
          labelZh: 'QQ 交流群 1',
          labelEn: 'QQ Group 1',
          display: '1019849819',
          copyValue: '1019849819',
          copyZh: '复制群号',
          copyEn: 'Copy No.',
          href: ''
        },
        {
          id: 'github',
          labelZh: 'GitHub',
          labelEn: 'GitHub',
          display: 'github.com/qybgh',
          copyValue: 'https://github.com/qybgh',
          copyZh: '复制链接',
          copyEn: 'Copy URL',
          href: 'https://github.com/qybgh'
        },
        {
          id: 'repo',
          labelZh: 'Web 前端开源仓库 (Apache-2.0)',
          labelEn: 'Open-Source Web Frontend (Apache-2.0)',
          display: 'github.com/qybgh/mu5250-pinn-web',
          copyValue: 'https://github.com/qybgh/mu5250-pinn-web',
          copyZh: '复制仓库',
          copyEn: 'Copy Repo',
          href: 'https://github.com/qybgh/mu5250-pinn-web'
        }
      ];

      var rowRefs = contacts.map(function (item) {
        var li = document.createElement('li');
        li.className = 'demo-author-item';

        var meta = document.createElement('div');
        meta.className = 'demo-author-meta';
        var lbl = document.createElement('span');
        lbl.className = 'demo-author-label';
        meta.appendChild(lbl);

        if (item.href) {
          var linkEl = document.createElement('a');
          linkEl.className = 'demo-author-link';
          linkEl.href = item.href;
          linkEl.target = '_blank';
          linkEl.rel = 'noopener noreferrer';
          linkEl.textContent = item.display;
          meta.appendChild(linkEl);
        } else {
          var valEl = document.createElement('span');
          valEl.className = 'demo-author-val';
          valEl.textContent = item.display;
          meta.appendChild(valEl);
        }

        var actions = document.createElement('div');
        actions.className = 'demo-author-actions';

        var openLink = null;
        if (item.href) {
          openLink = document.createElement('a');
          openLink.className = 'demo-author-chip';
          openLink.href = item.href;
          openLink.target = '_blank';
          openLink.rel = 'noopener noreferrer';
          actions.appendChild(openLink);
        }

        var copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'demo-author-chip';
        copyBtn.setAttribute('data-demo-copy', item.id);
        copyBtn.addEventListener('click', function () {
          copyDemoText(item.copyValue, copyBtn, function () {
            return tx(item.copyZh, item.copyEn);
          });
        });
        actions.appendChild(copyBtn);

        li.appendChild(meta);
        li.appendChild(actions);
        list.appendChild(li);
        return { item: item, lbl: lbl, openLink: openLink, copyBtn: copyBtn };
      });

      var progress = document.createElement('div');
      progress.className = 'demo-author-progress';
      var progressBar = document.createElement('div');
      progressBar.className = 'demo-author-progress-bar';
      progress.appendChild(progressBar);

      var enterBtn = document.createElement('button');
      enterBtn.type = 'button';
      enterBtn.id = 'pinn-demo-author-enter';
      enterBtn.className = 'demo-author-enter';
      enterBtn.addEventListener('click', function () {
        if (authorModalState.remaining > 0) return;
        closeDemoAuthorModal();
      });

      card.appendChild(eyebrow);
      card.appendChild(title);
      card.appendChild(bio);
      card.appendChild(list);
      card.appendChild(progress);
      card.appendChild(enterBtn);
      overlay.appendChild(card);

      overlay.addEventListener('click', function (ev) {
        if (ev.target === overlay && !authorModalState.mandatory) {
          closeDemoAuthorModal();
        }
      });

      document.body.appendChild(overlay);
      authorModalState.el = overlay;
      authorModalState.syncText = function () {
        var setTxt = function (el, val) {
          if (el && el.textContent !== val) el.textContent = val;
        };
        setTxt(eyebrow, tx('MU5250 · OpenWrt PINN 演示站', 'MU5250 · OpenWrt PINN Demo'));
        setTxt(title, tx('作者简介与联系方式', 'Author & Contact'));
        setTxt(bio, tx(
          '面向中兴 U60 Pro（MU5250）的 OpenWrt · PINN 融合系统交互演示站，可完整体验响应式 Web 控制台与 320×480 小屏工坊；欢迎进群交流与反馈建议。',
          'Interactive frontend demo of OpenWrt · PINN for ZTE U60 Pro (MU5250), previewing the responsive Web console and 320×480 screen studio. Feedback and discussions are welcome.'
        ));
        for (var i = 0; i < rowRefs.length; i++) {
          var r = rowRefs[i];
          setTxt(r.lbl, tx(r.item.labelZh, r.item.labelEn));
          if (r.openLink) setTxt(r.openLink, tx('打开', 'Open'));
          if (!r.copyBtn.classList.contains('copied')) {
            setTxt(r.copyBtn, tx(r.item.copyZh, r.item.copyEn));
          }
        }
        var hideProg = !authorModalState.mandatory;
        if (progress.hidden !== hideProg) progress.hidden = hideProg;
        if (authorModalState.remaining > 0) {
          if (!enterBtn.disabled) enterBtn.disabled = true;
          setTxt(enterBtn, tx(
            '请先阅读简介与联系方式（' + authorModalState.remaining + 's）',
            'Please read before entering (' + authorModalState.remaining + 's)'
          ));
        } else {
          if (enterBtn.disabled) enterBtn.disabled = false;
          setTxt(enterBtn, authorModalState.mandatory
            ? tx('我知道了，进入体验', 'Got it, Enter Demo')
            : tx('关闭', 'Close'));
        }
      };
      authorModalState.progressBar = progressBar;
    }

    authorModalState.mandatory = Boolean(mandatory);
    authorModalState.remaining = mandatory ? 5 : 0;
    authorModalState.prevOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
    overlay.hidden = false;

    if (authorModalState.keyHandler) {
      document.removeEventListener('keydown', authorModalState.keyHandler, true);
    }
    authorModalState.keyHandler = function (ev) {
      if (overlay.hidden) return;
      if (ev.key === 'Escape') {
        if (authorModalState.mandatory) {
          ev.preventDefault();
          ev.stopPropagation();
        } else {
          ev.preventDefault();
          closeDemoAuthorModal();
        }
      }
    };
    document.addEventListener('keydown', authorModalState.keyHandler, true);

    if (authorModalState.progressBar) {
      authorModalState.progressBar.style.transition = 'none';
      authorModalState.progressBar.style.width = mandatory ? '0%' : '100%';
      void authorModalState.progressBar.offsetWidth;
      authorModalState.progressBar.style.transition = 'width 1s linear';
    }
    authorModalState.syncText();

    if (mandatory) {
      var total = 5;
      authorModalState.timer = setInterval(function () {
        authorModalState.remaining = Math.max(0, authorModalState.remaining - 1);
        if (authorModalState.progressBar) {
          var pct = Math.min(100, Math.round(((total - authorModalState.remaining) / total) * 100));
          authorModalState.progressBar.style.width = pct + '%';
        }
        authorModalState.syncText();
        if (authorModalState.remaining <= 0) {
          clearInterval(authorModalState.timer);
          authorModalState.timer = null;
        }
      }, 1000);
    }
  }

  function ensureFooterBadge() {
    if (typeof document === 'undefined') return null;
    var footer = document.querySelector('.app-footer');
    if (!footer) return null;
    var badge = document.getElementById('pinn-demo-mode-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.id = 'pinn-demo-mode-badge';
      badge.className = 'demo-mode-badge';
      badge.setAttribute('role', 'status');
      footer.appendChild(badge);
    }
    if (shouldShowDemoAuthorModal()) {
      var trigger = document.getElementById('pinn-demo-author-trigger');
      if (!trigger) {
        trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.id = 'pinn-demo-author-trigger';
        trigger.className = 'demo-author-trigger';
        trigger.addEventListener('click', function () {
          openDemoAuthorModal(false);
        });
        footer.appendChild(trigger);
      }
      var repoLink = document.getElementById('pinn-demo-repo-link');
      if (!repoLink) {
        repoLink = document.createElement('a');
        repoLink.id = 'pinn-demo-repo-link';
        repoLink.className = 'demo-author-trigger';
        repoLink.href = 'https://github.com/qybgh/mu5250-pinn-web';
        repoLink.target = '_blank';
        repoLink.rel = 'noopener noreferrer';
        repoLink.style.textDecoration = 'none';
        footer.appendChild(repoLink);
      }
      var trademarkLink = document.getElementById('pinn-demo-trademark-link');
      if (!trademarkLink) {
        trademarkLink = document.createElement('a');
        trademarkLink.id = 'pinn-demo-trademark-link';
        trademarkLink.className = 'demo-author-trigger';
        trademarkLink.href = './trademark.html';
        repoLink.after(trademarkLink);
      }
      var label = tx('品牌与商标声明', 'Brand & Trademark');
      if (trademarkLink.textContent !== label) trademarkLink.textContent = label;
    }
    return badge;
  }

  function syncBadgeLang() {
    var badge = ensureFooterBadge();
    if (badge) {
      var text = tx('静态互动演示模式 · 合成脱敏数据', 'Interactive Static Demo · Synthetic Redacted Data');
      if (badge.textContent !== text) badge.textContent = text;
    }
    var trigger = document.getElementById('pinn-demo-author-trigger');
    if (trigger) {
      var tText = tx('作者与交流', 'Author & Contact');
      if (trigger.textContent !== tText) trigger.textContent = tText;
    }
    var repoLink = document.getElementById('pinn-demo-repo-link');
    if (repoLink) {
      var rText = tx('前端开源仓库', 'Open-Source Repo');
      if (repoLink.textContent !== rText) repoLink.textContent = rText;
    }
    if (authorModalState.syncText && authorModalState.el && !authorModalState.el.hidden) {
      authorModalState.syncText();
    }
  }

  var OrigWebSocket = global.WebSocket;
  function DemoVoiceWebSocket(url, protocols) {
    var self = this;
    this.url = String(url || '');
    this.protocol = Array.isArray(protocols) ? String(protocols[0] || '') : String(protocols || '');
    this.extensions = '';
    this.binaryType = 'arraybuffer';
    this.bufferedAmount = 0;
    this.readyState = 0;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    this._listeners = {};
    this._openTimer = setTimeout(function () {
      if (self.readyState !== 0) return;
      self.readyState = 1;
      self._emit('open', { type: 'open', target: self });
    }, 8);
  }
  DemoVoiceWebSocket.CONNECTING = 0;
  DemoVoiceWebSocket.OPEN = 1;
  DemoVoiceWebSocket.CLOSING = 2;
  DemoVoiceWebSocket.CLOSED = 3;
  DemoVoiceWebSocket.prototype = {
    CONNECTING: 0,
    OPEN: 1,
    CLOSING: 2,
    CLOSED: 3,
    addEventListener: function (type, fn) {
      if (typeof fn !== 'function') return;
      if (!this._listeners[type]) this._listeners[type] = [];
      if (this._listeners[type].indexOf(fn) < 0) this._listeners[type].push(fn);
    },
    removeEventListener: function (type, fn) {
      var list = this._listeners[type];
      if (!list) return;
      this._listeners[type] = list.filter(function (item) { return item !== fn; });
    },
    dispatchEvent: function (ev) {
      this._emit(ev && ev.type, ev);
      return true;
    },
    _emit: function (type, ev) {
      if (!type) return;
      var evt = ev || { type: type, target: this };
      var handler = this['on' + type];
      if (typeof handler === 'function') {
        try { handler.call(this, evt); } catch (_) {}
      }
      var list = (this._listeners[type] || []).slice();
      for (var i = 0; i < list.length; i++) {
        try { list[i].call(this, evt); } catch (_) {}
      }
    },
    send: function (data) {
      if (this.readyState !== 1) return;
      if (typeof data === 'string' && data.indexOf('"ping"') >= 0) {
        var self = this;
        setTimeout(function () {
          if (self.readyState === 1) {
            self._emit('message', { type: 'message', data: JSON.stringify({ type: 'pong' }), target: self });
          }
        }, 5);
      }
    },
    close: function (code, reason) {
      if (this.readyState === 3) return;
      if (this._openTimer) {
        clearTimeout(this._openTimer);
        this._openTimer = null;
      }
      this.readyState = 3;
      this._emit('close', {
        type: 'close',
        code: typeof code === 'number' ? code : 1000,
        reason: String(reason || 'demo closed'),
        wasClean: true,
        target: this
      });
    }
  };
  if (typeof OrigWebSocket === 'function' || typeof global.WebSocket === 'undefined') {
    var MockAwareWebSocket = function MockAwareWebSocket(url, protocols) {
      var raw = String(url || '');
      if (/\/ws-voice\b|:8444\b/i.test(raw)) {
        return new DemoVoiceWebSocket(raw, protocols);
      }
      if (typeof OrigWebSocket === 'function') {
        return protocols !== undefined ? new OrigWebSocket(url, protocols) : new OrigWebSocket(url);
      }
      return new DemoVoiceWebSocket(raw, protocols);
    };
    MockAwareWebSocket.CONNECTING = 0;
    MockAwareWebSocket.OPEN = 1;
    MockAwareWebSocket.CLOSING = 2;
    MockAwareWebSocket.CLOSED = 3;
    if (OrigWebSocket && OrigWebSocket.prototype) {
      MockAwareWebSocket.prototype = OrigWebSocket.prototype;
    }
    global.WebSocket = MockAwareWebSocket;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', installDomHooks);
    } else {
      installDomHooks();
    }
  }
})(window);
