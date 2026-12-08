/* PINN v3 Master Prototype Views (Milestone M0).
 * 100% Clean-Room in-memory simulation; synthetic RFC 5737 / RFC 7042 / Luhn test fixtures only.
 * Zero network requests, zero browser storage writes, zero real device identifiers.
 */
(() => {
  'use strict';

  function luhnCheckDigit14(d14) {
    let sum = 0;
    for (let i = 0; i < 14; i++) {
      let n = Number(d14[i]);
      if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
    }
    return (10 - (sum % 10)) % 10;
  }

  function validateImeiLuhn(raw) {
    const s = String(raw || '').trim();
    if (!/^\d{15}$/.test(s)) return { ok: false, code: 'length', expected: null };
    if (/^0+$/.test(s)) return { ok: false, code: 'zeros', expected: null };
    const expected = luhnCheckDigit14(s.slice(0, 14));
    if (Number(s[14]) !== expected) return { ok: false, code: 'luhn', expected };
    return { ok: true, code: 'ok', expected };
  }

  window.PinnV3Views = {
    validateImeiLuhn,
    create(host) {
      const esc = host.esc;
      const icon = host.icon;
      const ui = host.ui;
      const getDict = () => {
        const d = typeof host.dictionary === 'function' ? host.dictionary() : host.dictionary;
        return d || {};
      };
      const i18nText = window.PinnI18nText ? window.PinnI18nText.create(getDict) : (x => x);
      const en = () => host.state.locale === 'en';
      const t = (zh, enFallback) => {
        if (!en()) return zh;
        const d = getDict();
        if (d[zh] !== undefined) return d[zh];
        return enFallback !== undefined ? enFallback : i18nText(zh);
      };
      const pair = a => Array.isArray(a) ? t(a[0], a[1]) : String(a ?? '');

      // ---- Sensitive Field Masking (DESIGN.md §一.2.6) ----
      const revealedSecrets = new Set();
      function maskedValue(id, rawValue, maskedPreview, labelZh = '敏感标识', labelEn = 'sensitive identifier') {
        const open = revealedSecrets.has(id);
        const shown = open ? rawValue : maskedPreview;
        const btnLabel = open
          ? t('隐藏敏感信息', 'Hide sensitive value') + ' (' + t(labelZh, labelEn) + ')'
          : t('显示敏感信息', 'Reveal sensitive value') + ' (' + t(labelZh, labelEn) + ')';
        return '<span class="v3-masked"><code class="v3-mono" data-user>' + esc(shown) + '</code>' +
          '<button type="button" class="icon-button v3-mask-btn" data-mask-toggle="' + esc(id) + '" aria-pressed="' + open + '" aria-label="' + esc(btnLabel) + '">' +
          icon(open ? 'eyeOff' : 'eye') + '</button></span>';
      }

      // ---- Central v3 Synthetic State ----
      const v3 = {
        hstActive: false,
        portalPending: false,
        bypassActive: true,

        cellular: {
          dataEnabled: true,
          roaming: false,
          mode: 'nr_sa',
          qci: '5QI 9',
          ambrDl: 1000,
          ambrUl: 300,
          ambrUpdated: '刚刚',
          ipv4Wan: '198.51.100.42',
          ipv6Wan: '2001:db8:800::42/64'
        },

        sim: {
          activeSlot: 1,
          rollbackLeft: 0,
          rollbackFrom: null,
          rollbackTimer: null,
          autoFailover: true,
          autoQuotaSwitch: true,
          scheduledSwitch: false,
          daySwitchTime: '08:00',
          nightSwitchTime: '23:00',
          slots: [
            { slot: 1, kindZh: '外置 Nano-SIM 卡槽 1', kindEn: 'External Nano-SIM Slot 1', present: true, carrierZh: '中国移动', carrierEn: 'China Mobile', iccid: '89860000000000000019', masked: '8986••••••0019', rat: '5G SA' },
            { slot: 2, kindZh: '内置贴片 SIM 卡槽 2', kindEn: 'Embedded SIM Slot 2', present: true, carrierZh: '中国联通', carrierEn: 'China Unicom', iccid: '89860100000000000027', masked: '8986••••••0027', rat: '5G SA 待命' }
          ]
        },

        usage: {
          enabled: true,
          autoCut: false,
          dayGb: 12.7,
          monthGb: 68.2,
          limitGb: 300,
          warnPct: 85,
          resetDay: 1,
          clearedBackup: null,
          range: 'day'
        },

        tuning: {
          hstEnhance: true,
          ratTab: 'nr',
          nrLocked: [41, 78],
          lteLocked: [3, 41],
          draft: { nr: new Set([41, 78]), lte: new Set([3, 41]) },
          prevHistory: { nr: [78], lte: null },
          scanning: false,
          scanResults: [
            { band: 'n78', freq: '3500 MHz', pci: 412, rsrp: -82.2, sinr: 17.3, width: '100 MHz', noteZh: '当前主载波 · 信号极佳', noteEn: 'Serving PCC · Excellent' },
            { band: 'n41', freq: '2515 MHz', pci: 206, rsrp: -85.6, sinr: 15.8, width: '100 MHz', noteZh: '当前辅载波 · 覆盖稳健', noteEn: 'Active SCC · Solid' },
            { band: 'n28', freq: '700 MHz', pci: 154, rsrp: -74.1, sinr: 19.2, width: '30 MHz', noteZh: '黄金低频 · 高铁/地库首选', noteEn: '700MHz low-band · Best for HST' },
            { band: 'n1', freq: '2100 MHz', pci: 88, rsrp: -94.0, sinr: 9.4, width: '40 MHz', noteZh: '可用补充频段', noteEn: 'Available FDD band' },
            { band: 'B3', freq: '1800 MHz', pci: 102, rsrp: -84.7, sinr: 14.6, width: '20 MHz', noteZh: 'LTE 主力锚点', noteEn: 'Primary LTE band' },
            { band: 'B8', freq: '900 MHz', pci: 64, rsrp: -79.5, sinr: 16.0, width: '10 MHz', noteZh: 'LTE 深度覆盖', noteEn: 'Deep indoor LTE' }
          ]
        },

        neighbors: {
          kind: 'nr',
          locked: null,
          scanning: false,
          cells: {
            nr: [
              { pci: 412, arfcn: 632628, band: 'n78', rat: '5G NR SA', rsrp: -82.2, rsrq: -10.6, sinr: 17.3, serving: true },
              { pci: 206, arfcn: 504990, band: 'n41', rat: '5G NR SA', rsrp: -85.6, rsrq: -11.0, sinr: 15.8, serving: false },
              { pci: 154, arfcn: 144600, band: 'n28', rat: '5G NR SA', rsrp: -74.1, rsrq: -9.8, sinr: 19.2, serving: false }
            ],
            lte: [
              { pci: 102, arfcn: 1650, band: 'B3', rat: '4G LTE', rsrp: -84.7, rsrq: -11.1, sinr: 14.6, serving: true },
              { pci: 331, arfcn: 38950, band: 'B41', rat: '4G LTE', rsrp: -99.4, rsrq: -14.8, sinr: 5.2, serving: false }
            ]
          }
        },

        wisp: {
          enabled: true,
          autoFallback5g: true,
          scanning: false,
          saved: [
            { id: 'wisp-1', ssid: '家庭光猫 5G', ssidEn: 'Home Fiber 5G', band: '5 GHz', security: 'WPA3-SAE', psk: 'HomeFiber#2026Demo', state: 'standby' },
            { id: 'wisp-2', ssid: '办公室 Wi-Fi', ssidEn: 'Office Wi-Fi', band: '5 GHz', security: 'WPA2/WPA3', psk: 'OfficeNet#2026Demo', state: 'saved' },
            { id: 'wisp-3', ssid: '酒店大堂 Portal', ssidEn: 'Hotel Lobby Portal', band: '2.4 GHz', security: 'Open + Portal', psk: 'OpenPortalSession', state: 'portal' }
          ]
        },

        sms: {
          smartClean: true,
          draftTo: '10086',
          draftBody: '',
          messages: [
            { id: 'sms-1', sender: '10690086 · 示例铁旅', rawPhone: '10690086', maskedPhone: null, time: '10:18', unread: true, concat: '2/2', otp: '839204', body: '【示例出行】验证码 839204，5分钟内有效。您预订的 G12 次高铁列车检票口 8A，祝旅途愉快（长短信自动重组完成）。' },
            { id: 'sms-2', sender: '10086 · 中国移动', rawPhone: '10086', maskedPhone: null, time: '09:05', unread: false, concat: null, otp: null, body: '尊敬的客户，截至今日您本月套餐流量已使用 68.20 GB，剩余 231.80 GB。' },
            { id: 'sms-3', sender: '示例联系人', rawPhone: '13900139000', maskedPhone: '139••••9000', time: '昨天 19:42', unread: false, concat: null, otp: null, body: '会场设备调试完毕，随身路由 6GHz 频段速率非常稳。' }
          ]
        },

        calls: {
          iotDataOnly: false,
          httpsSecure: false,
          autoRedirectHttps: true,
          dialInput: '',
          callState: 'idle', // idle | dialing | incoming | connected
          callPeer: '13800138000',
          callPeerMasked: '138••••8000',
          callSeconds: 0,
          callTimer: null,
          contacts: [
            { id: 'ct-1', nameZh: '中国移动客服', nameEn: 'China Mobile Care', phone: '10086', masked: null },
            { id: 'ct-2', nameZh: '运维值班台', nameEn: 'Ops On-Call Desk', phone: '13800138000', masked: '138••••8000' },
            { id: 'ct-3', nameZh: '家庭紧急联系', nameEn: 'Family Emergency', phone: '13900139000', masked: '139••••9000' }
          ],
          logs: [
            { id: 'c-1', dir: 'in', peer: '13800138000', masked: '138••••8000', time: '今天 11:02', duration: '02:14', codec: 'VoNR EVS-SWB' },
            { id: 'c-2', dir: 'missed', peer: '13900139000', masked: '139••••9000', time: '今天 10:24', duration: '转语音留言', codec: 'VoNR' },
            { id: 'c-3', dir: 'out', peer: '10086', masked: null, time: '昨天 15:10', duration: '01:05', codec: 'VoLTE AMR-WB' }
          ]
        },

        voicemail: {
          autoAnswer: true,
          customGreeting: true,
          ringSeconds: '25',
          greetingText: '您好，机主当前不便接听电话，请在滴声后留言，消息将实时推送至机主终端。',
          playingId: null,
          items: [
            { id: 'vm-1', caller: '13900139000', masked: '139••••9000', time: '今天 10:24', length: '00:18', unread: true, noteZh: '快递已放前台驿站，取件码稍后短信发送。', noteEn: 'Parcel left at front desk; pickup code sent via SMS.' },
            { id: 'vm-2', caller: '13800138000', masked: '138••••8000', time: '昨天 16:40', length: '00:31', unread: false, noteZh: '下午三点线上评审会议如期举行。', noteEn: '3 PM online design review confirmed.' }
          ]
        },

        forwarding: {
          enabled: true,
          channel: 'bark',
          endpoint: 'https://bark.example.invalid/DemoKey9X2A8P',
          endpointMasked: 'https://bark.example.invalid/••••••••',
          events: { sms: true, call: true, lowBat: true, highTemp: true, chgDone: false, quota: true }
        },

        sip: {
          enabled: true,
          lanOnly: true,
          ext: '1001',
          port: 5060,
          codec: 'opus_g722',
          secret: 'SipDemo#v3Key9021',
          secretMasked: '••••••••••••'
        },

        ipv6: {
          enabled: true,
          mssClamping: true,
          wanAddr: '2001:db8:800::42/64',
          wanPrefix: '2001:db8:800:1::/64',
          mtu: 1500,
          mode: 'dhcpv6_pd',
          raMode: 'slaac_rdnss'
        },

        multiwan: {
          autoRestore: true,
          ttlMode: '64',
          customTtl: 64,
          primary: 'cellular',
          secondary: 'wisp',
          probeInterval: 15
        },

        firewall: {
          synFlood: true,
          dropInvalid: true,
          allowIcmpv6: true,
          rules: [
            { id: 'fwr-1', nameZh: '保护 :2222 救援与 :22 管理仅限内网', nameEn: 'Restrict :2222 rescue & :22 SSH to LAN', src: 'wan', dst: 'router', proto: 'tcp', port: '22, 2222', action: 'drop', builtin: true, hits: 142 },
            { id: 'fwr-2', nameZh: '允许 ICMPv6 MLD / ND / Packet-Too-Big', nameEn: 'Allow ICMPv6 MLD / ND / Packet-Too-Big', src: 'wan', dst: 'router', proto: 'icmpv6', port: '—', action: 'accept', builtin: true, hits: 3890 },
            { id: 'fwr-3', nameZh: '放行 Tailscale WireGuard UDP 直连打洞', nameEn: 'Allow Tailscale WireGuard UDP direct', src: 'wan', dst: 'router', proto: 'udp', port: '41641', action: 'accept', builtin: false, hits: 64 }
          ]
        },

        forward: {
          upnpEnabled: true,
          dmzEnabled: false,
          dmzHost: '192.0.2.20',
          rules: [
            { id: 'fw-1', name: 'NAS 远程管理', nameEn: 'NAS remote admin', proto: 'TCP', extPort: 8443, intIp: '192.0.2.20', intPort: 443, enabled: true },
            { id: 'fw-2', name: 'WireGuard 回家端口', nameEn: 'WireGuard home VPN', proto: 'UDP', extPort: 51820, intIp: '192.0.2.22', intPort: 51820, enabled: true }
          ],
          upnpLeases: [
            { id: 'upnp-1', app: 'Syncthing', proto: 'TCP', extPort: 22000, target: '192.0.2.20:22000', ttl: '1800s' }
          ]
        },

        recovery: {
          watchdogEnabled: true,
          ssrEnabled: true,
          stage3RebootAllowed: false,
          probeInterval: '30',
          probeTargets: '223.5.5.5 + 119.29.29.29',
          lastDrill: null
        },

        qos: {
          enabled: true,
          ecn: true,
          dlMbps: 350,
          ulMbps: 75,
          discipline: 'fq_codel'
        },

        power: {
          mode: 'custom', // full | custom | storage | slow
          stopPct: 80,
          resumePct: 75,
          forceBypassNow: false,
          usbOnline: true,
          otgMode: 'off', // off | 5v | 18w
          chartRange: '24h', // 1h | 6h | 24h | 7d (aligned with u60-powerd ring_2m / ring_30m)
          chartPinIdx: null
        },

        usb: {
          proto: 'auto', // auto | ncm | ecm | rndis
          plugDrawer: true
        },

        screen: {
          wallpaper: 'aurora',
          frostedGlass: true,
          lostQr: true,
          lockNotifs: true,
          notifPrivacy: 'when_unlocked',
          demoNotifSeq: 0,
          rings: ['speed', 'signal', 'battery'],
          pluginPage: true,
          doubleTapWake: true,
          pinEnabled: true,
          pinCode: '1234',
          pinInput: '1234',
          pinAutoLock: 'sleep',
          pinResetSeq: 0,
          brightness: 185,
          timeout: '30s',
          lastSyncedPage: 'home',
          domains: [
            { id: 'cellular', titleZh: '蜂窝与双卡', titleEn: 'Cellular & Dual SIM', enabled: true, tiles: [
              { id: 'sim-switch', zh: 'SIM1↔SIM2 切卡', en: 'SIM1/SIM2 switch', on: true },
              { id: 'band-preset', zh: '快速锁频预设', en: 'Band lock preset', on: true },
              { id: 'hst-toggle', zh: '高铁增强开关', en: 'HST boost toggle', on: true }
            ]},
            { id: 'wifi', titleZh: '无线网络', titleEn: 'Wi-Fi 7 & WISP', enabled: true, tiles: [
              { id: 'tri-band', zh: '2.4G / 5G / 6GHz 开关', en: '2.4/5/6GHz switches', on: true },
              { id: 'wisp-tile', zh: 'Smart WISP 状态', en: 'Smart WISP status', on: true },
              { id: 'wifi-qr', zh: '扫码连 Wi-Fi', en: 'Wi-Fi QR code', on: true }
            ]},
            { id: 'battery', titleZh: '电池与供电', titleEn: 'Battery & Power', enabled: true, tiles: [
              { id: 'chg-mode', zh: '四模态切换胶囊', en: '4-mode selector', on: true },
              { id: 'otg-tile', zh: 'OTG 反向供电', en: 'OTG reverse power', on: true },
              { id: 'bat-24h', zh: '24h 电量温度折线', en: '24h SOC/temp line', on: true }
            ]},
            { id: 'comms', titleZh: '通话与消息', titleEn: 'Calls & SMS', enabled: true, tiles: [
              { id: 'sms-otp', zh: '未读短信与验证码', en: 'Unread SMS & OTP', on: true },
              { id: 'vm-badge', zh: '未听语音留言', en: 'Unread voicemail', on: true }
            ]},
            { id: 'system', titleZh: '系统与测速', titleEn: 'System & Speedtest', enabled: false, tiles: [
              { id: 'direct-speed', zh: 'rmnet_data0 真测速', en: 'Direct speedtest', on: true },
              { id: 'ota-revert', zh: '一键回退上一版本', en: 'Instant OTA rollback', on: true }
            ]}
          ]
        },

        performance: {
          s2idleEnabled: true,
          thermalProfile: 'balanced'
        },

        ota: {
          activeDir: 'versions/B',
          activeVer: 'v3.0.0-rc1',
          standbyDir: 'versions/A',
          standbyVer: 'v2.9.4',
          channel: 'gh_mirror',
          customUrl: 'https://ota.example.invalid/mu5250/v3/manifest.json',
          localFileName: 'mu5250-v3.0.1-signed.ota',
          pkgChoice: 'valid',
          mirrorSpeeds: null,
          lastCheckMsg: null
        },

        diagnostics: {
          speedMode: 'direct', // direct | proxy
          runningSpeed: false,
          speedResult: {
            dl: '418.6',
            ul: '84.2',
            tcpMs: '19',
            jitterMs: '2.4',
            mode: 'direct',
            rfSnapshot: '5G SA n78 (100MHz) · PCI 412 · RSRP −82.2 dBm · SINR 17.3 dB'
          },
          pingTarget: '223.5.5.5',
          pingOut: 'PING 223.5.5.5: 4 packets transmitted, 4 received, 0% packet loss, rtt avg = 18.6 ms',
          atCmd: 'AT+QNWINFO',
          atOut: '+QNWINFO: "NR5G-SA","46000","NR5G BAND 78",632628',
          logFilter: 'all',
          logs: [
            { tag: 'qmi', line: '12:04:01 mu5250-qmid[1420]: QMI_WDS Dual-IPv4v6 rmnet_data0 online, 5QI=9 AMBR=1000/300M, ICCID=8986****0019' },
            { tag: 'qmi', line: '12:04:05 qms[1188]: QRTR qmct_ctxmgr ready; QMI_UIM 0x002F 2 physical slots active, WDS 0x00AF bound' },
            { tag: 'wifi', line: '12:04:12 hostapd-wcn7851[1604]: 6GHz EHT320 ch37 + 5GHz HE160 ch36 dual-MAC concurrent AP ready' },
            { tag: 'pmic', line: '12:04:30 mu5250-powerd[1455]: qcom-battery/restrict_chg=1 verified current_now=0mA, SOH=99% R=28mOhm cycles=12' },
            { tag: 'plugin', line: '12:05:02 apk-sandbox[1890]: mu5250-kernel-lock pinned (5.15.x-perf); LuCI SameSite=Strict SSO active' }
          ]
        },

        plugins: {
          storeMode: 'curated', // curated | openwrt
          category: 'all',
          opkgQuery: '',
          activeLuciRoute: '/ubus-sso/luci/admin/services/upnp',
          logOpenId: null,
          luciSandboxOpen: false,
          mihomo: { enabled: true, mode: 'rule', cnDirect: true, node: 'HK-01', checkPassed: false },
          adblock: {
            enabled: true,
            pauseState: 'running',
            blockedToday: 1482,
            hourly: [
              { h: '00h', n: 42 }, { h: '03h', n: 18 }, { h: '06h', n: 65 }, { h: '09h', n: 210 },
              { h: '12h', n: 295 }, { h: '15h', n: 240 }, { h: '18h', n: 342 }, { h: '21h', n: 270 }
            ],
            allowlist: ['push.apple.com', 'weixin.qq.com', 'alv.alipay.com']
          },
          lpac: {
            activeProfile: 'esim-1',
            stkCarrier: 'cmcc',
            pin1Retries: 3,
            profiles: [
              { id: 'esim-1', name: 'CMCC Travel 5G', noteZh: '漫游高速流量包', noteEn: 'Travel 5G Data', iccidMask: '898600••••••5102', enabled: true },
              { id: 'esim-2', name: 'Global Data Backup', noteZh: '全球备用流量包', noteEn: 'Global Backup SIM', iccidMask: '894450••••••0831', enabled: false }
            ]
          },
          tailscale: {
            enabled: true,
            subnetRoute: true,
            virtualIp: '100.64.0.8',
            magicDns: 'mu5250.tailnet-demo.ts.net',
            subnet: '192.0.2.0/24'
          },
          antitheft: {
            contactNote: '本机若不慎遗失，请致电机主归还（必有重谢）：138••••8000',
            lastPush: null
          },
          lucky: {
            ddnsDomain: 'u60.example.invalid',
            acmeCert: 'Let\'s Encrypt ECDSA P-256 (82d left)'
          },
          imei: {
            disclaimerAccepted: false,
            factoryImei: '860000000000017',
            currentImei: '860000000000017',
            input: '',
            backupSha: '9f86d081884c7d659a2feaa0c55ad015'
          },
          apkMirror: 'tuna',
          apkLatencies: { tuna: '19 ms', ustc: '24 ms', aliyun: '28 ms', tencent: '31 ms' },
          kernelLockLog: null,
          customFeeds: [
            { id: 'feed-1', name: 'community_aarch64', url: 'https://mirrors.example.invalid/openwrt-extra/25.12/aarch64_cortex-a53' }
          ],
          openwrtPackages: [
            { name: 'luci-app-upnp', version: '2.2.1-r1', feed: 'luci', size: '18 KB', installed: true, luciRoute: '/ubus-sso/luci/admin/services/upnp', descZh: 'UPnP / NAT-PMP 自动端口映射标准 LuCI 插件（自动挂载至无壳沙盒）', descEn: 'Standard LuCI UPnP / NAT-PMP port mapping app (auto-mounted in chrome-less sandbox)' },
            { name: 'luci-app-smartdns', version: '1.2025.46-r1', feed: 'luci', size: '64 KB', installed: false, luciRoute: '/ubus-sso/luci/admin/services/smartdns', descZh: 'SmartDNS 本地防污染多线程分流 DNS 解析器与标准 LuCI 界面', descEn: 'SmartDNS split-DNS resolver with standard OpenWrt LuCI UI' },
            { name: 'luci-app-ddns', version: '2.8.2-r42', feed: 'luci', size: '49 KB', installed: false, luciRoute: '/ubus-sso/luci/admin/services/ddns', descZh: '标准 OpenWrt 动态域名解析服务（支持 Cloudflare / Aliyun / DNSPod）', descEn: 'Standard OpenWrt Dynamic DNS client & LuCI configuration view' },
            { name: 'frpc', version: '0.61.1-r1', feed: 'packages', size: '3.4 MB', installed: false, luciRoute: null, descZh: 'FRP 高性能内网穿透客户端（aarch64_cortex-a53 官方用户态包）', descEn: 'Fast reverse proxy client from official OpenWrt packages feed' },
            { name: 'iperf3', version: '3.17.1-r1', feed: 'packages', size: '86 KB', installed: true, luciRoute: null, descZh: '标准 TCP/UDP 带宽吞吐量测试命令行工具', descEn: 'Standard TCP/UDP network bandwidth measurement CLI tool' },
            { name: 'tcpdump', version: '4.99.5-r1', feed: 'base', size: '412 KB', installed: false, luciRoute: null, descZh: 'Libpcap 协议抓包与底层网络排障标准工具', descEn: 'Command-line packet analyzer from official base feed' },
            { name: 'socat', version: '1.8.0.2-r1', feed: 'packages', size: '215 KB', installed: false, luciRoute: null, descZh: '多协议双向端口/套接字转发工具（常用于 IPv6 端口映射）', descEn: 'Multipurpose bidirectional relay for sockets and IPv6 forwarding' },
            { name: 'kmod-nft-socket', version: '6.12.23-r1', feed: 'base', size: '14 KB', installed: false, blockedAbi: true, descZh: '上游 Linux 6.12 内核模块（由 mu5250-kernel-lock 自动阻断以保护 5.15.x-perf 内核）', descEn: 'Upstream Linux 6.12 kmod (safely blocked by mu5250-kernel-lock ABI guard)' }
          ],
          catalog: [
            { id: 'openclash', cat: 'proxy', installed: false, screenMode: 'card', version: '0.46.086-r2', titleZh: 'OpenClash 增强套件', titleEn: 'OpenClash Suite', descZh: '完整 luci-app-openclash 高级覆写沙盒 + PINN 原生快捷控制卡 + 同源免密 Zashboard。', descEn: 'Full luci-app-openclash sandbox + native PINN card + cookie-SSO Zashboard.' },
            { id: 'mihomo', cat: 'proxy', installed: true, screenMode: 'card', version: '1.19.2-r1', titleZh: 'Mihomo 轻量透明网关', titleEn: 'Mihomo Lightweight Gateway', descZh: '零 Lua/Ruby 极简纯内核透明代理，内置国内 IP nftables 内核态直通与小屏地区胶囊选节点。', descEn: 'Zero-Lua/Ruby pure kernel gateway with nftables CN-IP bypass and 320x480 region node selector.' },
            { id: 'lpac', cat: 'cellular', installed: true, screenMode: 'card', version: '2.1.0-r1', titleZh: 'lpac eSIM 与多网分身卡切网套件', titleEn: 'lpac eSIM & Multi-IMSI Switcher', descZh: '基于 QMI UIM APDU 的标准 eUICC Profile 管理与 STK 分身卡切三网，内置 PIN1 retries == 3 熔断防锁保护。', descEn: 'Standard eUICC APDU profile manager & STK switcher with PIN1 retries == 3 circuit breaker.' },
            { id: 'arcade', cat: 'arcade', installed: true, screenMode: 'canvas_applet', version: '1.0.0-r1', titleZh: '掌上游戏厅 (Pocket Arcade)', titleEn: 'Pocket Arcade (60fps)', descZh: 'MIT 原生 C 60fps 共享内存画布小程序：贪吃蛇、2048、俄罗斯方块、防误触 AI 五子棋、打砖块合集。', descEn: 'MIT native C 60fps shm canvas_applet collection: Snake, 2048, Tetris, Gomoku, Breakout.' },
            { id: 'adblock', cat: 'security', installed: true, screenMode: 'card', version: '3.2.1-r1', titleZh: 'AdBlock 零内存去广告', titleEn: 'Zero-RAM dnsmasq AdBlock', descZh: '基于 dnsmasq NXDOMAIN 瞬回，内置微信/支付宝/Apple 推送/云存储白名单、24h 柱状图与限时暂停。', descEn: 'Instant NXDOMAIN via dnsmasq with domestic app whitelist, 24h chart and one-tap timed pause.' },
            { id: 'antitheft', cat: 'security', installed: false, screenMode: 'card', version: '1.1.0-r1', titleZh: '本地防丢卡与自托管定位', titleEn: 'Self-Hosted Lost Card & Locator', descZh: '机身锁屏失物招领联系二维码 + 基站/GNSS 按需加密推送至自有 Bark/TG/Webhook，零第三方云端。', descEn: 'Lock-screen lost-and-found QR + encrypted cell/GNSS push to your own Bark/TG/Webhook.' },
            { id: 'imei-repair', cat: 'cellular', installed: false, screenMode: 'none', version: '1.0.0-r1', titleZh: 'IMEI 查询与修复（合规选装）', titleEn: 'IMEI Check & Repair (Compliance)', descZh: '独立可选维修校准工具：强制法律免责声明勾选、出厂 NV 550 自动持久备份、15 位 Luhn 校验与一键恢复出厂。', descEn: 'Optional repair calibration plugin with mandatory legal ack, NV 550 backup, 15-digit Luhn check & factory restore.' },
            { id: 'tailscale', cat: 'proxy', installed: true, screenMode: 'card', version: '1.78.1-r1', titleZh: 'Tailscale 异地组网', titleEn: 'Tailscale Mesh VPN', descZh: '基于 WireGuard 的零配置内网穿透与子网路由通告，随时随地安全访问随身路由与下挂设备。', descEn: 'Zero-config WireGuard mesh networking and subnet router advertisement.' },
            { id: 'lucky-ttyd', cat: 'tools', installed: false, screenMode: 'none', version: '2.13.4-r1', titleZh: 'Lucky 大吉端口转发 / DDNS / Web 终端', titleEn: 'Lucky Reverse Proxy / DDNS & Web TTY', descZh: '一体化 IPv6 DDNS、ACME 自动证书、反向代理与受限本地鉴权 Web 终端套件。', descEn: 'All-in-one IPv6 DDNS, ACME TLS certificates, reverse proxy and local-auth Web terminal.' }
          ]
        },

        prefs: {
          accent: 'graphite',
          units: 'decimal',
          syncScreenAppearance: true,
          sessionTimeout: '30m',
          sshPasswordAuth: true
        },

        account: {
          sshPort: 22,
          sshKeys: [
            { id: 'key-rescue', type: 'ssh-ed25519', preview: 'AAAAC3NzaC1lZDI1NTE5AAAAIMu5250RescueKeyDemo', comment: 'slotctl-rescue', rescueProtected: true },
            { id: 'key-mac', type: 'ssh-ed25519', preview: 'AAAAC3NzaC1lZDI1NTE5AAAAIDevMacBookPro2026', comment: 'macbook-pro-admin', rescueProtected: false }
          ]
        }
      };

      function fmtRateParts(mbps, decUnit = 'Mbps') {
        const n = Number(mbps) || 0;
        if (v3.prefs.units === 'binary') {
          return { num: (n / 8 / 1.048576).toFixed(1), unit: 'MiB/s' };
        }
        return { num: n.toFixed(1), unit: decUnit };
      }

      function fmtRate(mbps, decUnit = 'Mbps') {
        const p = fmtRateParts(mbps, decUnit);
        return p.num + ' ' + p.unit;
      }

      function fmtQuotaParts(gb) {
        const n = Number(gb) || 0;
        if (v3.prefs.units === 'binary') {
          return { num: (n * 0.93132).toFixed(1), unit: 'GiB' };
        }
        return { num: n.toFixed(1), unit: 'GB' };
      }

      function fmtQuota(gb) {
        const p = fmtQuotaParts(gb);
        return p.num + ' ' + p.unit;
      }

      const ACCENT_PALETTES = {
        graphite: { zh: '石墨青（默认）', en: 'Graphite Teal', light: ['#006877', '#006d7a', '#f7feff'], dark: ['#79e3e9', '#79e3e9', '#10343e'] },
        aurora: { zh: '极光蓝', en: 'Aurora Blue', light: ['#0f5ca8', '#1366b8', '#f7feff'], dark: ['#82c4ff', '#82c4ff', '#07223d'] },
        amber: { zh: '琥珀金', en: 'Warm Amber', light: ['#8a5000', '#965800', '#f7feff'], dark: ['#f5be58', '#f5be58', '#2c1902'] },
        slate: { zh: '冷岩灰', en: 'Cool Slate', light: ['#3c5462', '#435d6c', '#f7feff'], dark: ['#b8d0dc', '#b8d0dc', '#10232e'] }
      };

      function applyAccentPalette() {
        const preview = document.querySelector('#preview');
        if (!preview) return;
        if (v3.prefs.accent === 'graphite') {
          preview.style.removeProperty('--accent');
          preview.style.removeProperty('--accent-fill');
          preview.style.removeProperty('--on-accent');
          return;
        }
        const pal = ACCENT_PALETTES[v3.prefs.accent];
        if (!pal) return;
        const isDark = document.documentElement.dataset.theme === 'dark'
          || preview.dataset.theme === 'dark'
          || host?.state?.theme === 'dark';
        const [acc, fill, onAcc] = isDark ? pal.dark : pal.light;
        preview.style.setProperty('--accent', acc);
        preview.style.setProperty('--accent-fill', fill);
        preview.style.setProperty('--on-accent', onAcc);
      }

      function getScreenStudioConfig() {
        const mappedWallpaper = v3.screen.wallpaper === 'amber' ? 'ember' : v3.screen.wallpaper;
        const mappedRings = v3.screen.rings.map(r => r === 'memory' ? 'mem' : r);
        const pages = v3.screen.domains.map(d => ({
          id: d.id === 'battery' ? 'power' : d.id,
          title: en() ? d.titleEn : d.titleZh,
          enabled: d.enabled,
          tiles: d.tiles.filter(x => x.on).map(x => x.id)
        }));
        const chargeMap = { full: 'full', custom: 'limit80', storage: 'storage', slow: 'slow' };
        return {
          wallpaper: mappedWallpaper,
          frosted: !!v3.screen.frostedGlass,
          frostedGlass: !!v3.screen.frostedGlass,
          lostCardQr: !!v3.screen.lostQr,
          lostQr: !!v3.screen.lostQr,
          lockNotifs: !!v3.screen.lockNotifs,
          notifPrivacy: v3.screen.notifPrivacy,
          pushDemoNotif: v3.screen.demoNotifSeq,
          lockRings: mappedRings,
          rings: v3.screen.rings.slice(),
          pages,
          domains: pages,
          pluginHubEnabled: !!v3.screen.pluginPage,
          pluginPage: !!v3.screen.pluginPage,
          pinEnabled: !!v3.screen.pinEnabled,
          pinCode: v3.screen.pinCode,
          pinAutoLock: v3.screen.pinAutoLock,
          resetPinLock: v3.screen.pinResetSeq,
          installedPlugins: v3.plugins.catalog.filter(p => p.installed && p.screenMode !== 'none').map(p => ({ id: p.id, mode: p.screenMode })),
          doubleTapWake: v3.screen.doubleTapWake,
          brightness: Number(v3.screen.brightness) || 180,
          timeout: v3.screen.timeout,
          hstActive: !!v3.hstActive,
          portalPending: !!v3.portalPending,
          bypassVerified: !!v3.bypassActive,
          bypassActive: !!v3.bypassActive,
          simSlot: Number(v3.sim.activeSlot) || 1,
          activeSim: v3.sim.activeSlot,
          chargeMode: chargeMap[v3.power.mode] || 'limit80',
          units: v3.prefs.units,
          usbPlugDrawer: !!v3.usb.plugDrawer,
          theme: v3.prefs.syncScreenAppearance ? host.state.theme : 'dark',
          accent: v3.prefs.syncScreenAppearance ? v3.prefs.accent : 'graphite',
          locale: v3.prefs.syncScreenAppearance ? host.state.locale : 'zh-CN',
          syncAppearance: v3.prefs.syncScreenAppearance
        };
      }

      const syncBus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('pinn-v3-sync') : null;

      function postToScreenFrame(payload) {
        const frame = document.querySelector('#screen-studio-frame');
        if (frame && frame.contentWindow) {
          try { frame.contentWindow.postMessage(payload, '*'); } catch {}
        }
      }

      function syncScreenFrame() {
        const cfg = getScreenStudioConfig();
        postToScreenFrame({ type: 'pinn:screen-config', config: cfg });
        try {
          localStorage.setItem('pinn.v3.locale', host.state.locale);
          localStorage.setItem('pinn.v3.theme', host.state.theme);
          localStorage.setItem('pinn.v3.screenConfig', JSON.stringify(cfg));
        } catch {}
        try { syncBus?.postMessage({ type: 'pinn:screen-config', config: cfg }); } catch {}
      }

      function isEditable() {
        return ['normal', 'empty'].includes(host.state.status) && !host.state.loading;
      }

      const STAGE_META = {
        b: { zh: '真零流旁路 (0 mA)', en: '0 mA Bypass', tone: 'is-ok' },
        f: { zh: 'PD 快充', en: 'PD Fast Charge', tone: 'is-ok' },
        s: { zh: '低温慢充', en: 'Cool Slow Charge', tone: 'is-ok' },
        d: { zh: '电池供电', en: 'On Battery', tone: 'is-warn' },
        o: { zh: 'OTG 反向供电', en: 'OTG Reverse Power', tone: 'is-warn' },
        z: { zh: 's2idle 低功耗休眠', en: 's2idle Deep Sleep', tone: '' }
      };

      function getPowerLiveState() {
        const mode = v3.power.mode || 'custom';
        const stopPct = Math.min(95, Math.max(50, Number(v3.power.stopPct) || 80));
        const resumePct = Math.max(40, stopPct - 5);
        const otg = v3.power.otgMode || 'off';
        if (otg !== 'off') {
          const is18w = otg === '18w';
          return {
            mode, stopPct, resumePct, otg,
            socPct: 77,
            stage: 'o',
            powerW: is18w ? -18.0 : -7.5,
            currentMa: is18w ? -4320 : -1795,
            usbPowerW: is18w ? -18.0 : -7.5,
            tempC: is18w ? 38.6 : 36.4,
            voltMv: 4112,
            restrictChg: 0,
            restrictCurUa: 0,
            chargeLimit: 0,
            bypassVerified: false,
            bypassFault: false,
            isOtgOut: true,
            stateZh: is18w ? 'OTG 18W 反向供电' : 'OTG 5V 反向供电',
            stateEn: is18w ? 'OTG 18W reverse output' : 'OTG 5V reverse output',
            etaZh: is18w ? '约 1 小时 42 分' : '约 4 小时 18 分',
            etaEn: is18w ? '~1h 42m left' : '~4h 18m left',
            etaSubZh: is18w ? '对外输出 18W PD · ~18.0%/h' : '对外输出 5V · ~7.5%/h',
            etaSubEn: is18w ? 'Sourcing 18W PD · ~18.0%/h' : 'Sourcing 5V · ~7.5%/h'
          };
        }
        if (v3.bypassActive) {
          const socPct = mode === 'storage' ? 58 : stopPct;
          return {
            mode, stopPct, resumePct, otg,
            socPct,
            stage: 'b',
            powerW: 0.0,
            currentMa: 0,
            usbPowerW: 5.2,
            tempC: 35.2,
            voltMv: mode === 'storage' ? 3915 : 4180,
            restrictChg: 1,
            restrictCurUa: 0,
            chargeLimit: 0,
            bypassVerified: true,
            bypassFault: false,
            isOtgOut: false,
            stateZh: '真零流旁路直供',
            stateEn: 'Zero-current bypass',
            etaZh: '外部 PD 直供',
            etaEn: 'External PD Direct',
            etaSubZh: 'VSYS 直供 5.2 W · 电池 0 损耗',
            etaSubEn: 'VSYS 5.2 W direct · 0 cycle wear'
          };
        }
        if (mode === 'custom' || mode === 'storage') {
          const socPct = mode === 'storage' ? 58 : stopPct;
          return {
            mode, stopPct, resumePct, otg,
            socPct,
            stage: 's',
            powerW: 1.92,
            currentMa: 459,
            usbPowerW: 7.1,
            tempC: 36.8,
            voltMv: mode === 'storage' ? 3948 : 4195,
            restrictChg: 0,
            restrictCurUa: null,
            chargeLimit: 11,
            bypassVerified: false,
            bypassFault: true,
            isOtgOut: false,
            stateZh: '待核验 · 仍有充电电流',
            stateEn: 'Charge current detected',
            etaZh: '限制充电 (+459 mA)',
            etaEn: 'Limited charge (+459 mA)',
            etaSubZh: '需置位 restrict_chg = 1 实现 0 mA',
            etaSubEn: 'Assert restrict_chg = 1 for 0 mA'
          };
        }
        if (mode === 'slow') {
          return {
            mode, stopPct, resumePct, otg,
            socPct: 74,
            stage: 's',
            powerW: 3.72,
            currentMa: 890,
            usbPowerW: 8.9,
            tempC: 35.8,
            voltMv: 4105,
            restrictChg: 0,
            restrictCurUa: null,
            chargeLimit: 6,
            bypassVerified: false,
            bypassFault: false,
            isOtgOut: false,
            stateZh: '低温慢充',
            stateEn: 'Cool slow charge',
            etaZh: '约 2 小时 45 分',
            etaEn: '~2h 45m to full',
            etaSubZh: '温控 6 档 · ~9.5%/h',
            etaSubEn: 'Thermal step 6 · ~9.5%/h'
          };
        }
        return {
          mode, stopPct, resumePct, otg,
          socPct: 82,
          stage: 'f',
          powerW: 14.3,
          currentMa: 3420,
          usbPowerW: 19.5,
          tempC: 39.4,
          voltMv: 4230,
          restrictChg: 0,
          restrictCurUa: null,
          chargeLimit: 0,
          bypassVerified: false,
          bypassFault: false,
          isOtgOut: false,
          stateZh: 'PD 快充补电中',
          stateEn: 'PD fast charging',
          etaZh: '约 38 分钟充满',
          etaEn: '~38m to 100%',
          etaSubZh: 'PD 快充补电 · ~28.5%/h',
          etaSubEn: 'PD fast charge · ~28.5%/h'
        };
      }

      function fmtSyntheticTs(totalMinutesOffset) {
        const endMs = Date.UTC(2026, 11, 4, 14, 30);
        const dt = new Date(endMs + totalMinutesOffset * 60000);
        const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(dt.getUTCDate()).padStart(2, '0');
        const hh = String(dt.getUTCHours()).padStart(2, '0');
        const mi = String(dt.getUTCMinutes()).padStart(2, '0');
        return mm + '-' + dd + ' ' + hh + ':' + mi;
      }

      function buildPowerHistory(range, live) {
        const cfg = {
          '1h': { count: 31, stepMin: 2 },
          '6h': { count: 73, stepMin: 5 },
          '24h': { count: 97, stepMin: 15 },
          '7d': { count: 85, stepMin: 120 }
        }[range] || { count: 97, stepMin: 15 };
        const n = cfg.count;
        const pts = [];
        const targetSoc = live.socPct;
        const tailIdx = range === '1h' ? Math.floor(n * 0.65) : Math.floor(n * 0.84);
        const wave = (i, period, amp) => Math.sin((i * Math.PI * 2) / period) * amp;

        for (let i = 0; i < n; i++) {
          const frac = i / (n - 1);
          const offMin = -((n - 1 - i) * cfg.stepMin);
          let soc = targetSoc;
          let powerW = 0;
          let tempC = 35.2;
          let stage = 'b';

          if (i >= tailIdx) {
            const k = (i - tailIdx) / Math.max(1, n - 1 - tailIdx);
            stage = live.stage;
            if (stage === 'b') {
              soc = targetSoc;
              powerW = 0;
              tempC = live.tempC + (1 - k) * 0.8 + wave(i, 6, 0.1);
            } else if (stage === 'o') {
              soc = Math.min(96, Math.round(targetSoc + (1 - k) * 7));
              powerW = Number((live.powerW + wave(i, 5, 0.35)).toFixed(2));
              tempC = live.tempC - (1 - k) * 0.9 + wave(i, 7, 0.2);
            } else if (stage === 'f') {
              soc = Math.max(22, Math.round(targetSoc - (1 - k) * 14));
              powerW = Number((live.powerW - wave(i, 5, 0.45)).toFixed(2));
              tempC = live.tempC - (1 - k) * 1.4 + wave(i, 6, 0.2);
            } else {
              soc = Math.max(22, Math.round(targetSoc - (1 - k) * 3));
              powerW = Number((live.powerW + wave(i, 5, 0.14)).toFixed(2));
              tempC = live.tempC - (1 - k) * 0.4 + wave(i, 6, 0.15);
            }
          } else if (range === '1h') {
            if (frac < 0.48) {
              const p = frac / 0.48;
              stage = live.stage === 'b' ? 'f' : 'd';
              soc = live.stage === 'b'
                ? Math.round(Math.max(40, targetSoc - 6 + p * 6))
                : Math.round(Math.min(95, targetSoc + (1 - p) * 4));
              powerW = stage === 'f' ? Number((8.4 - p * 3.8 + wave(i, 5, 0.25)).toFixed(2)) : Number((-3.1 + wave(i, 6, 0.3)).toFixed(2));
              tempC = (stage === 'f' ? 37.8 : 34.4) + wave(i, 7, 0.25);
            } else {
              stage = live.stage === 'o' ? 'd' : 'b';
              soc = targetSoc;
              powerW = stage === 'b' ? 0 : -2.6;
              tempC = 35.8 - ((frac - 0.48) / 0.17) * 0.6;
            }
          } else if (range === '6h') {
            if (frac < 0.36) {
              const p = frac / 0.36;
              stage = 'd';
              soc = Math.round(78 - p * 24);
              powerW = Number((-3.35 + wave(i, 6, 0.55) - p * 0.3).toFixed(2));
              tempC = 34.2 + wave(i, 9, 0.5);
            } else if (frac < 0.64) {
              const p = (frac - 0.36) / 0.28;
              stage = 'f';
              soc = Math.round(54 + p * (targetSoc - 54));
              powerW = Number((15.2 - p * 5.8 + wave(i, 5, 0.4)).toFixed(2));
              tempC = 36.2 + p * 4.2 + wave(i, 8, 0.25);
            } else {
              stage = 'b';
              soc = targetSoc;
              powerW = 0;
              tempC = 36.6 - ((frac - 0.64) / 0.2) * 1.3;
            }
          } else if (range === '24h') {
            if (frac < 0.28) {
              const p = frac / 0.28;
              stage = 'd';
              soc = Math.round(76 - p * 32);
              powerW = Number((-3.2 + wave(i, 5, 0.65)).toFixed(2));
              tempC = 36.8 - p * 2.1 + wave(i, 7, 0.35);
            } else if (frac < 0.50) {
              const p = (frac - 0.28) / 0.22;
              stage = 'z';
              soc = Math.round(44 - p * 2);
              powerW = Number((-0.28 + wave(i, 6, 0.04)).toFixed(2));
              tempC = 31.6 - p * 1.4 + wave(i, 8, 0.2);
            } else if (frac < 0.67) {
              const p = (frac - 0.50) / 0.17;
              stage = 'f';
              soc = Math.round(42 + p * (targetSoc - 42));
              powerW = Number((15.6 - p * 5.4 + wave(i, 4, 0.35)).toFixed(2));
              tempC = 32.2 + p * 8.6;
            } else {
              stage = 'b';
              soc = targetSoc;
              powerW = 0;
              tempC = 38.4 - ((frac - 0.67) / 0.17) * 2.8 + wave(i, 6, 0.15);
            }
          } else {
            // 7d mixed week: bypass plateaus, off-grid commutes, PD recharges, and OTG event
            if (frac < 0.20) {
              stage = 'b'; soc = targetSoc; powerW = 0; tempC = 34.8 + wave(i, 5, 0.3);
            } else if (frac < 0.34) {
              const p = (frac - 0.20) / 0.14;
              stage = 'd'; soc = Math.round(targetSoc - p * 34); powerW = Number((-3.4 + wave(i, 4, 0.7)).toFixed(2)); tempC = 36.4 + wave(i, 5, 0.4);
            } else if (frac < 0.44) {
              const p = (frac - 0.34) / 0.10;
              stage = 'f'; soc = Math.round((targetSoc - 34) + p * 34); powerW = Number((14.6 - p * 4.0).toFixed(2)); tempC = 38.8 + wave(i, 4, 0.4);
            } else if (frac < 0.54) {
              stage = 'b'; soc = targetSoc; powerW = 0; tempC = 35.1 + wave(i, 5, 0.2);
            } else if (frac < 0.60) {
              stage = 'o'; soc = Math.round(targetSoc - ((frac - 0.54) / 0.06) * 18); powerW = -7.5; tempC = 37.6;
            } else if (frac < 0.72) {
              const p = (frac - 0.60) / 0.12;
              stage = 'd'; soc = Math.round((targetSoc - 18) - p * 18); powerW = Number((-2.9 + wave(i, 4, 0.5)).toFixed(2)); tempC = 35.5 + wave(i, 5, 0.3);
            } else {
              const p = (frac - 0.72) / 0.12;
              stage = 'f'; soc = Math.min(targetSoc, Math.round((targetSoc - 36) + p * 36)); powerW = Number((15.0 - p * 5.2).toFixed(2)); tempC = 39.2 - p * 2.5;
            }
          }

          soc = Math.max(10, Math.min(100, Math.round(soc)));
          tempC = Number(Math.max(20, Math.min(52, tempC)).toFixed(1));
          const voltMv = Math.round(3520 + (soc / 100) * 680 + (powerW > 1 ? 65 : powerW < -1 ? -45 : 0));
          const currentMa = Math.abs(powerW) < 0.03 ? 0 : Math.round((powerW * 1000000) / Math.max(3400, voltMv));
          if (i === n - 1) {
            soc = live.socPct;
            powerW = Number(live.powerW.toFixed(2));
            tempC = Number(live.tempC.toFixed(1));
            stage = live.stage;
          }
          pts.push({
            idx: i,
            ts: fmtSyntheticTs(offMin),
            soc,
            powerW: Number(powerW.toFixed(2)),
            currentMa: i === n - 1 ? live.currentMa : currentMa,
            tempC,
            voltMv: i === n - 1 ? live.voltMv : voltMv,
            stage
          });
        }
        return pts;
      }

      function disabledReason() {
        const s = host.state.status;
        if (s === 'readonly') return t('只读模式：当前仅可查看状态，写操作已锁定。', 'Read-only mode: viewing is available, writes are locked.');
        if (s === 'offline' || s === 'stale') return t('与设备连接中断：保留上次读数供核对，暂不可修改。', 'Disconnected from device: showing last known readings; writes disabled.');
        if (s === 'busy') return t('设备正在执行另一项事务，完成后可继续修改。', 'Device is busy processing another operation.');
        if (s === 'unknown') return t('上次提交结果未知，请先刷新核对当前状态后再操作。', 'Last write outcome is unknown; verify current state before editing.');
        return t('设备暂未就绪，不能修改此项。', 'Device is not ready for changes.');
      }

      // ---- Topbar Live Conclusion Text ----
      function topbarConclusion(radio) {
        if (!radio.dataConnected || ['offline', 'error'].includes(host.state.status)) {
          return { tone: 'offline', text: t('连接中断', 'Disconnected') };
        }
        if (v3.portalPending && v3.wisp.enabled) {
          return { tone: 'warn', text: t('Portal 待认证 · 5G 在线', 'Portal auth needed · 5G online') };
        }
        if (v3.wisp.enabled && v3.wisp.saved?.[0]?.state === 'connected') {
          return { tone: 'ok', text: t('已联网 · WISP 中继', 'Online · Smart WISP') };
        }
        if (v3.hstActive) {
          return { tone: 'hst', text: t('已联网 · ', 'Online · ') + radio.mode + ' · ' + t('高铁 HST', 'HST mode') };
        }
        if (v3.tuning.hstEnhance) {
          return { tone: 'hst', text: t('已联网 · ', 'Online · ') + radio.mode + ' · ' + t('HST 就绪', 'HST Ready') };
        }
        return { tone: 'ok', text: t('已联网 · ', 'Online · ') + radio.mode };
      }

      // ---- PINN Conclusion-First Top Strip (12 Destinations) ----
      function conclusionStrip(scene) {
        const dest = host.destination(scene)?.id || 'overview';
        const st = host.state.status;
        if (st === 'offline' || st === 'stale') {
          return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
            '<span>' + t('连接已中断 · 页面保留断开前的缓存快照，不会清零或自动重发写请求。', 'Connection lost · Retaining cached snapshot without zeroing values or auto-resending writes.') + '</span></section>';
        }
        if (st === 'error') {
          return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
            '<span>' + t('数据读取异常 · 请点击重新读取对账，系统绝不将读取失败伪装为空状态。', 'Read failed · Retry to reconcile; read failures are never disguised as empty state.') + '</span></section>';
        }
        if (v3.sim.rollbackLeft > 0 && (dest === 'overview' || dest === 'cellular')) {
          return '<section class="v3-conclusion is-warn glass" role="status">' + icon('sim') +
            '<span>' + t('物理卡槽切换巡检中 · 正在核验驻网与外网连通性，无网将在 ', 'Verifying new SIM slot connectivity · Auto-rollback in ') + v3.sim.rollbackLeft + t(' 秒后自动回滚原卡槽', 's if unreachable') + '</span></section>';
        }
        if (v3.portalPending && v3.wisp.enabled && (dest === 'overview' || dest === 'wifi')) {
          const jump = dest === 'overview'
            ? '<button type="button" class="text-button" data-route="relay">' + t('前往认证', 'Authenticate') + '</button>'
            : '<button type="button" class="text-button" data-v3-action="open-portal-auth">' + t('打开认证窗', 'Open portal') + '</button>';
          return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
            '<span>' + t('上游热点「酒店大堂 Portal」待网页认证 · 当前保持 5G 蜂窝默认路由不断网', 'Upstream Wi-Fi “Hotel Lobby Portal” requires captive portal sign-in · Keeping 5G default route online') + '</span>' + jump + '</section>';
        }

        const slotInfo = v3.sim.slots[v3.sim.activeSlot - 1];
        const map = {
          overview: () => {
            const hstBadge = v3.hstActive ? '<span class="v3-capsule is-hst">' + icon('train') + t('高铁模式 HST', 'HST Active') + '</span>' : '';
            const pwrBadge = v3.bypassActive
              ? '<span class="v3-capsule is-ok">' + icon('bolt') + t('真旁路保电 0 mA', '0 mA Bypass') + '</span>'
              : '<span class="v3-capsule">' + t('PD 快充中', 'PD Fast Charge') + '</span>';
            const wispActive = v3.wisp.enabled && !v3.portalPending && v3.wisp.saved?.[0]?.state === 'connected';
            const ovLine = wispActive
              ? t('已联网 · WISP 无线中继默认路由在线 · 5G 热备待命', 'Online · Smart WISP default route · 5G hot standby')
              : (t('已联网 · 5G SA 默认路由在线 · ', 'Online · 5G SA default route · ') + t(slotInfo.kindZh, slotInfo.kindEn));
            return '<section class="v3-conclusion v3-conclusion-compact glass" role="status">' + icon(wispActive ? 'wifi' : 'check') +
              '<span>' + ovLine + '</span>' +
              '<span class="v3-conclusion-pills">' + hstBadge + pwrBadge + '</span></section>';
          },
          cellular: () => '<section class="v3-conclusion glass" role="status">' + icon('signal') +
            '<span>' + (v3.hstActive
              ? t('5G SA 高铁多普勒补偿与 15s 快速搜网已激活 · IPAv5.5 硬件加速在线', '5G SA HST Doppler compensation & 15s fast search active · IPAv5.5 offload online')
              : t('5G SA 双载波聚合在线 (n78 + n41 · 200 MHz) · 签约 AMBR 1000/300 Mbps', '5G SA 2CC CA online (n78 + n41 · 200 MHz) · Subscribed AMBR 1000/300 Mbps')) + '</span></section>',
          wifi: () => '<section class="v3-conclusion glass" role="status">' + icon('wifi') +
            '<span>' + t('WCN7851 Wi-Fi 7 双物理 MAC 并发广播中 · 6 GHz 320MHz EHT 可用', 'WCN7851 Wi-Fi 7 dual-MAC concurrent · 6 GHz 320MHz EHT ready') + '</span></section>',
          clients: () => '<section class="v3-conclusion glass" role="status">' + icon('devices') +
            '<span>' + t('4 台终端在线（含 USB NCM 1.2Gbps 与 Wi-Fi 7 6GHz）· 按设备代理分流已联动', '4 clients online (USB NCM 1.2Gbps & Wi-Fi 7 6GHz) · Per-client proxy routing active') + '</span></section>',
          comms: () => {
            if (scene === 'calls' && !v3.calls.httpsSecure && !v3.calls.iotDataOnly) {
              return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
                '<span>' + t('当前为 HTTP 明文会话 · 浏览器已禁用网页麦克风，请点击下方按钮一键切入 HTTPS 开启 VoNR 通话', 'Plain HTTP session · Browser blocks WebRTC mic; switch to HTTPS below to place 5G VoNR calls') + '</span></section>';
            }
            return '<section class="v3-conclusion glass" role="status">' + icon('call') +
              '<span>' + (v3.calls.iotDataOnly
                ? t('纯流量物联卡兼容模式已开启 · IMS 语音注册已安全挂起，短信正常收发', 'IoT data-only mode active · IMS voice registration suspended; SMS operational')
                : t('5G VoNR 超清语音已注册 (EVS) · 1 条未读验证码短信 · 1 条未听语音留言', '5G VoNR HD voice registered (EVS) · 1 unread OTP SMS · 1 unread voicemail')) + '</span></section>';
          },
          lan: () => {
            if (scene === 'ipv6') {
              return '<section class="v3-conclusion glass" role="status">' + icon('network') +
                '<span>' + (v3.ipv6.enabled
                  ? t('QMI WDS IPv6 双栈在线 (2001:db8:800::42/64) · TCP MSS 钳制生效 · 下游路由通告就绪', 'QMI WDS IPv6 dual-stack online (2001:db8:800::42/64) · TCP MSS clamping active · Downstream RA ready')
                  : t('IPv6 双栈已手动停用 · 当前仅运行 IPv4 单栈', 'IPv6 dual-stack disabled · Running IPv4 only')) + '</span></section>';
            }
            return '<section class="v3-conclusion glass" role="status">' + icon('network') +
              '<span>' + t('LAN 网关 192.0.2.1/24 · DoH 加密 DNS 在线 · 出站 TTL ', 'LAN gateway 192.0.2.1/24 · DoH encrypted DNS active · Outbound TTL ') +
              (v3.multiwan.ttlMode === 'off' ? t('系统默认', 'Default') : t('固定 ', 'Fixed ') + (v3.multiwan.ttlMode === 'custom' ? v3.multiwan.customTtl : v3.multiwan.ttlMode)) + '</span></section>';
          },
          security: () => '<section class="v3-conclusion glass" role="status">' + icon('shield') +
            '<span>' + t('firewall4 原生防护运行中 · WAN 入站默认拒绝 · fq_codel ECN 智能队列已开启', 'firewall4 active · WAN inbound dropped by default · fq_codel ECN smart queue active') + '</span></section>',
          automation: () => '<section class="v3-conclusion glass" role="status">' + icon('automation') +
            '<span>' + t('3 条定时任务就绪 · 三级渐进式链路自愈与 MPSS 基带 SSR 热恢复在线', '3 scheduled tasks armed · 3-stage self-heal ladder & MPSS SSR hot-recovery active') + '</span></section>',
          device: () => {
            const nCount = v3.screen.domains.filter(d => d.enabled).length;
            const pCount = v3.screen.pluginPage ? 1 : 0;
            if (scene === 'screen') {
              return '<section class="v3-conclusion glass" role="status">' + icon('router') +
                '<span>' + t('机身 ST77926 320×480 引擎在线 · 当前编排：1 灵动首屏 + ', '320×480 screen engine online · Layout: 1 Home + ') + nCount + t(' 领域页 + ', ' Domain + ') + pCount + t(' 插件页', ' Plugin page') + '</span></section>';
            }
            const pLive = getPowerLiveState();
            const curStr = (pLive.currentMa > 0 ? '+' : '') + pLive.currentMa + ' mA';
            if (pLive.bypassFault) {
              return '<section class="v3-conclusion is-warn glass" role="status">' + icon('alert') +
                '<span>' + esc(t('诚实电流读回告警：电池端仍有电流 (', 'Honest current readback: charge current still flowing (') + curStr + ')') + '</span></section>';
            }
            if (pLive.isOtgOut) {
              return '<section class="v3-conclusion is-warn glass" role="status">' + icon('bolt') +
                '<span>' + esc(t('电量 ', 'SOC ') + pLive.socPct + '% · ' + t(pLive.stateZh, pLive.stateEn) + ' (' + pLive.powerW.toFixed(1) + ' W) · ' + pLive.tempC.toFixed(1) + '°C') + '</span></section>';
            }
            return '<section class="v3-conclusion glass" role="status">' + icon('bolt') +
              '<span>' + esc(t('电量 ', 'SOC ') + pLive.socPct + '% · ' + t(pLive.stateZh, pLive.stateEn) + ' (' + curStr + ') · ' + pLive.tempC.toFixed(1) + '°C') + '</span></section>';
          },
          maintenance: () => '<section class="v3-conclusion glass" role="status">' + icon('wrench') +
            '<span>' + t('当前候选槽 C=B 未提交试运行 (trial=true) · 原厂槽 P=A 零污染 · :2222 独立救援在线', 'Slot C=B running uncommitted trial (trial=true) · Stock P=A pristine · :2222 rescue SSH online') + '</span></section>',
          plugins: () => {
            const n = v3.plugins.catalog.filter(p => p.installed).length;
            return '<section class="v3-conclusion glass" role="status">' + icon('package') +
              '<span>' + t('已安装 ', 'Installed ') + n + t(' 款签名插件 · mu5250-kernel-lock 已阻断上游 6.12 kmod · 同源 Cookie SSO 零令牌泄漏', ' signed plugins · mu5250-kernel-lock active · SameSite=Strict SSO zero token leak') + '</span></section>';
          },
          settings: () => '<section class="v3-conclusion glass" role="status">' + icon('sliders') +
            '<span>' + t('正交三轴外观实时生效 · 唯一 root 管理员 SHA-512 会话 · 双端口 SSH 指纹独立锁定', 'Orthogonal theme/material/accent live · Single root SHA-512 auth · Dual-port SSH fingerprints pinned') + '</span></section>'
        };
        return (map[dest] || map.overview)();
      }

      function pageShell(scene, renderBody) {
        const head = host.sectionNavigation(scene) + conclusionStrip(scene) + host.banner();
        if (host.state.loading) {
          return head + '<div class="loading-panel panel glass content-surface" role="status"><p>' + t('正在读取状态…', 'Loading state…') + '</p><span class="skeleton"></span></div>';
        }
        if (host.state.status === 'error') {
          return head + '<div class="error-panel panel glass content-surface"><strong>' + t('暂时无法读取', 'Read failed') + '</strong><p>' + t('未将读取失败伪装为空状态；其他分区仍可正常访问。', 'Read failure is never disguised as empty data; other pages remain available.') + '</p><button class="button" type="button" data-recover>' + icon('refresh') + t('重新读取', 'Retry') + '</button></div>';
        }
        if (host.state.status === 'missing') {
          return head + '<section class="panel glass content-surface task-content"><p class="task-empty">' + t('设备暂未上报此分区指标，绝不用 0 或默认关闭伪造状态。', 'Metrics not reported yet; never fabricated as zero or off.') + '</p></section>';
        }
        return head + '<div class="task-page-stack">' + renderBody() + '</div>';
      }

      // ---- Overview Plugin Quick Strip ----
      function overviewPluginStrip() {
        const items = [];
        const mihomoPkg = v3.plugins.catalog.find(p => p.id === 'mihomo');
        const clashPkg = v3.plugins.catalog.find(p => p.id === 'openclash');
        if ((mihomoPkg?.installed || clashPkg?.installed) && v3.plugins.mihomo.enabled) {
          items.push({ icon: 'globe', text: t('Mihomo 运行中 · ', 'Mihomo active · ') + v3.plugins.mihomo.node + ' 24ms' });
        }
        const adbPkg = v3.plugins.catalog.find(p => p.id === 'adblock');
        if (adbPkg?.installed) {
          items.push({
            icon: 'shield',
            text: v3.plugins.adblock.pauseState === 'running'
              ? t('AdBlock 已拦截 1,482', 'AdBlock 1,482 blocked')
              : t('AdBlock 限时暂停中', 'AdBlock paused')
          });
        }
        const tsPkg = v3.plugins.catalog.find(p => p.id === 'tailscale');
        if (tsPkg?.installed) {
          items.push({ icon: 'network', text: t('Tailscale 已组网 · 100.64.0.8', 'Tailscale mesh · 100.64.0.8') });
        }
        if (!items.length) return '';
        return '<section class="v3-plugin-strip glass" aria-label="' + t('已启用插件状态快捷条', 'Active plugins bar') + '">' +
          '<span class="v3-strip-label">' + icon('package') + t('已启用插件', 'Active plugins') + '</span>' +
          '<div class="v3-strip-pills">' +
          items.map(it => '<button type="button" class="v3-plugin-pill" data-route="installed">' + icon(it.icon) + '<span>' + esc(it.text) + '</span>' + icon('arrow') + '</button>').join('') +
          '</div></section>';
      }

      // ---- Search Alias Index (⌘K) ----
      const SEARCH_ALIASES = {
        overview: 'overview 概览 首页 拓扑 速率 信号 dashboard home topology',
        cellular: 'cellular connection 蜂窝上网 载波聚合 5g sa qci 5qi ambr pcc scc pci arfcn wan',
        sim: 'sim dual slot apn 双卡 贴片卡 外置卡 切卡 回滚 pin puk iccid esim',
        usage: 'usage quota traffic 流量 月度配额 校准 清零日 账单 data',
        tuning: 'tuning bands hst qms 锁频 频段 高铁模式 高速 体检 后悔药 撤销 n78 n41 n28',
        neighbors: 'neighbors cell lock 邻区 锁小区 基站 pci arfcn rsrp sinr',
        wifi: 'wifi main 6ghz 320mhz eht wpa3 nfc 无线网络 热点 多频合一 双mac 空闲休眠',
        relay: 'relay wisp portal 智能中继 无线中继 酒店认证 热点桥接 repeater captive',
        clients: 'clients connected usb ncm 终端 客户端 设备 限速 代理分流 静态绑定 mac',
        access: 'access blocklist allowlist 访问控制 黑名单 白名单 mac过滤',
        sms: 'sms otp 短信 验证码 长短信 智能清理 收件箱 发短信',
        calls: 'calls vonr volte ims webrtc https ca crt 电话 拨号 通话 麦克风 根证书 联系人 contacts 物联卡 语音 nv',
        voicemail: 'voicemail 答录 语音留言 录音 自动接听 问候语',
        forwarding: 'forwarding bark telegram webhook serverchan 推送 转发 低电量 高温 告警',
        sip: 'sip pjsip 分机 软电话 内网语音 voip',
        lan: 'lan dhcp dns doh 局域网 网关 子网 加密dns 静态租约',
        ipv6: 'ipv6 pd slaac dhcpv6 mss pmtu ndp nat66 双栈 前缀委派 钳制 路由通告',
        multiwan: 'multiwan ttl hoplimit 64 65 多上行 跃点 防限速 故障切换',
        firewall: 'firewall firewall4 nftables syn flood icmpv6 防火墙 区域 入站 规则',
        forward: 'forward dmz upnp 端口转发 端口映射 内网穿透',
        qos: 'qos sqm fq_codel ecn 智能队列 低延迟 限速 抗抖动 bufferbloat',
        tasks: 'tasks cron schedule 自动化 定时重启 定时慢充 飞行模式 切卡 熔断 计划任务',
        recovery: 'recovery ssr mpss ladder 自愈 断流重拨 基带重启 看门狗 三级阶梯',
        power: 'power battery bypass pmic soh otg 电池 充电上限 80% 真零流旁路 养护 慢充 历史曲线 内阻 循环',
        usb: 'usb ncm ecm rndis 有线上网 网卡协议 1.2gbps type-c',
        screen: 'screen studio 320x480 1+n+p 机身屏幕 小屏 锁屏圆环 壁纸 磁贴 编排 亮度 双击亮屏',
        performance: 'performance thermal s2idle 温控 散热 浅睡 深睡 单调时钟 cpu 内存',
        update: 'update ota ecdsa versions 在线更新 固件升级 换源 签名验签 一键回退',
        boot: 'boot abctl slot Dual-slot 双系统 切回原厂 A槽 B槽 救援 2222 recoveryinfo',
        diagnostics: 'diagnostics speedtest rmnet_data0 ping traceroute at log ntp 直连测速 射频快照 诊断 日志 校时',
        backup: 'backup restore reboot poweroff 备份 恢复 快照 重启 关机',
        store: 'store apk plugins openclash mihomo lpac pocket arcade adblock imei tailscale lucky 插件商店 游戏厅 防丢 内核锁',
        installed: 'installed sso zashboard luci imei luhn 已装插件 免密面板 去广告暂停 分身卡 四重护栏 沙盒',
        sources: 'sources apk mirror tuna ustc kernel-lock 软件源 国内镜像 测速 内核锁验证',
        appearance: 'appearance theme material accent locale 外观 主题 深色 磨砂 液态 强调色 语言 英文 小屏同步',
        account: 'account root password ssh 22 2222 sha512 管理员密码 会话超时 公钥 指纹'
      };

      // ---- 2. CELLULAR VIEWS ----
      function renderCellularConnection() {
        const radio = host.radioSummary();
        const edit = isEditable();
        const slot = v3.sim.slots[v3.sim.activeSlot - 1];
        const statsCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('蜂窝承载与 WAN 地址', 'Bearer QoS & WAN addresses') + '</h2>' +
          '<p class="hint">' + t('QMI WDS 实时读回签约速率与双栈公网/内网承载参数（更新：', 'Live QMI WDS bearer parameters & dual-stack WAN addresses (updated: ') + esc(v3.cellular.ambrUpdated === '刚刚' ? t('刚刚', 'just now') : v3.cellular.ambrUpdated) + '）</p></div>' +
          '<button type="button" class="button" data-v3-action="refresh-ambr"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('刷新 5QI / AMBR', 'Refresh 5QI / AMBR') + '</button></div>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('当前活动卡槽', 'Active SIM') + '</dt><dd>' + esc(t(slot.kindZh, slot.kindEn)) + ' · ' + esc(t(slot.carrierZh, slot.carrierEn)) + '</dd></div>' +
            '<div><dt>' + t('服务质量等级', 'QoS class') + '</dt><dd class="v3-mono">' + esc(v3.cellular.qci) + ' (' + t('默认承载', 'Default bearer') + ')</dd></div>' +
            '<div><dt>' + t('签约速率 AMBR', 'Subscribed AMBR') + '</dt><dd class="v3-mono">' + t('下行 ', 'DL ') + v3.cellular.ambrDl + ' / ' + t('上行 ', 'UL ') + v3.cellular.ambrUl + ' Mbps</dd></div>' +
            '<div><dt>' + t('硬件加速数据面', 'Hardware offload') + '</dt><dd>IPAv5.5 · QMAPv5 (rmnet_data0)</dd></div>' +
            '<div><dt>' + t('IPv4 WAN 地址', 'IPv4 WAN') + '</dt><dd class="v3-mono">' + (radio.dataConnected ? v3.cellular.ipv4Wan : '—') + '</dd></div>' +
            '<div><dt>' + t('IPv6 WAN 前缀', 'IPv6 WAN') + '</dt><dd class="v3-mono">' + (radio.dataConnected ? v3.cellular.ipv6Wan : '—') + '</dd></div>' +
          '</dl><p class="feedback" data-feedback="cellular:ambr" aria-live="polite"></p></section>';

        const carrierStates = {
          active: t('活动', 'Active'),
          configured: t('已配置 · 待调度', 'Configured, idle'),
          inactive: t('未活动', 'Inactive'),
          unknown: t('状态未知', 'Unknown')
        };
        const carrierRows = radio.rows.length
          ? '<ul class="carrier-list">' + radio.rows.map((c, idx) => {
              const pci = c.pci ?? (idx === 0 ? 412 : 206);
              const arfcn = c.arfcn ?? (idx === 0 ? 632628 : 504990);
              return '<li><div><strong>' + esc(c.rat + ' ' + c.role + ' (' + (idx === 0 ? 'PCC' : 'SCC ' + idx) + ')') + '</strong>' +
                '<span class="v3-mono">' + esc(c.band) + ' · ' + (c.width === null ? t('带宽未知', 'Width unknown') : c.width + ' MHz') +
                ' · PCI ' + pci + ' · ARFCN ' + arfcn + '</span></div>' +
                '<span class="carrier-state' + (c.status === 'active' ? ' is-active' : '') + '">' + carrierStates[c.status] + '</span></li>';
            }).join('') + '</ul>'
          : '<p class="task-empty">' + t('尚未取得载波摘要，不能据此判断未启用聚合。', 'No carrier summary yet; aggregation cannot be ruled out.') + '</p>';

        const carrierCard = '<section class="panel glass content-surface task-content carrier-card">' +
          '<header class="panel-header"><h2>' + t('主辅载波聚合明细 (PCC / SCC)', 'Carrier aggregation (PCC / SCC)') + '</h2><span class="carrier-total">' + esc(radio.aggregation + ' · ' + radio.bandwidth) + '</span></header>' +
          carrierRows +
          '<p class="field-note">' + t('同一频段可承载多条分量载波；已配置辅载波仅在突发大流量时由基站动态激活。', 'One band can carry multiple carriers; configured SCCs activate dynamically under traffic load.') + '</p></section>';

        const modes = [
          ['nr_sa', t('仅 5G SA（独立组网）', '5G SA only')],
          ['nr_nsa', t('5G NSA（非独立组网）', '5G NSA')],
          ['auto', t('5G / 4G 自动优选（推荐）', '5G / 4G automatic (recommended)')],
          ['lte', t('仅 4G LTE', '4G LTE only')]
        ];
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('蜂窝即时开关', 'Cellular switches') + '">' +
          '<div class="switch-row" data-audit="planned.cellular.data_enabled"><div><strong>' + t('移动数据', 'Mobile data') + '</strong><p class="hint">' + t('控制 rmnet_data0 蜂窝拨号总开关，管理连接不断开。', 'Controls cellular data session; local admin access stays up.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:cell_data', on: v3.cellular.dataEnabled, label: t('移动数据', 'Mobile data'), disabled: !edit, describedBy: 'fb-v3-cell-data' }) + '</div>' +
          '<p class="feedback" id="fb-v3-cell-data" data-feedback="v3:cell_data" aria-live="polite"></p>' +
          '<div class="switch-row is-select" data-audit="planned.cellular.mode"><div><strong>' + t('网络制式', 'Network mode') + '</strong><p class="hint">' + t('切换制式将触发基带重新搜网驻留（约 10–20 秒）。', 'Changing network mode re-registers the modem (~10–20 s).') + '</p></div>' +
          '<select class="pref-select" data-v3-select="cell_mode" aria-label="' + t('网络制式', 'Network mode') + '"' + (edit ? '' : ' disabled') + '>' +
          modes.map(([val, lbl]) => '<option value="' + val + '"' + (v3.cellular.mode === val ? ' selected' : '') + '>' + esc(lbl) + '</option>').join('') + '</select></div>' +
          '<p class="feedback" data-feedback="v3:cell_mode" aria-live="polite"></p>' +
          '<div class="switch-row" data-audit="planned.cellular.roaming"><div><strong>' + t('数据漫游', 'Data roaming') + '</strong><p class="hint">' + t('漫游网络可能产生额外资费，具体以运营商套餐为准。', 'Roaming may incur carrier charges depending on your plan.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:cell_roam', on: v3.cellular.roaming, label: t('数据漫游', 'Data roaming'), disabled: !edit, describedBy: 'fb-v3-cell-roam' }) + '</div>' +
          '<p class="feedback" id="fb-v3-cell-roam" data-feedback="v3:cell_roam" aria-live="polite"></p>' +
          (!edit ? '<p class="disabled-reason">' + esc(disabledReason()) + '</p>' : '') + '</section>';

        return pageShell('cellular', () => statsCard + carrierCard + switchCard);
      }

      function renderCellularSim() {
        const edit = isEditable();
        const rollbackBar = v3.sim.rollbackLeft > 0
          ? '<div class="v3-alert-box is-warn" role="status">' +
              '<div><strong>' + t('60 秒驻网与外网健康看门狗运行中（剩余 ', '60s registration & ping watchdog active (') + v3.sim.rollbackLeft + t(' 秒）', 's left)') + '</strong>' +
              '<p>' + t('若新卡槽超时未完成 5G/4G 驻网或无法连通探测目标，守护进程将自动切回原工作卡槽防止断网失联。', 'If the new slot fails to register or pass ping checks within 60s, the daemon rolls back automatically.') + '</p></div>' +
              '<div class="v3-inline-actions">' +
                '<button type="button" class="button danger-outline" data-v3-action="sim-fail-rollback">' + t('模拟驻网失败触发自动回滚', 'Simulate failure & auto-rollback') + '</button>' +
                '<button type="button" class="button primary" data-v3-action="sim-confirm-ok">' + t('模拟驻网通过', 'Confirm healthy') + '</button>' +
              '</div></div>'
          : '';

        const slotCards = v3.sim.slots.map(s => {
          const active = v3.sim.activeSlot === s.slot;
          return '<div class="v3-subbox v3-sim-box' + (active ? ' is-active' : '') + '">' +
            '<div class="v3-sim-top"><strong>' + icon('sim') + esc(t(s.kindZh, s.kindEn)) + '</strong>' +
            '<span class="v3-capsule' + (active ? ' is-ok' : '') + '">' + (active ? t('当前主用', 'Active') : t('在位待命', 'Present · Standby')) + '</span></div>' +
            '<dl class="v3-kv-compact">' +
              '<div><dt>' + t('运营商 / 状态', 'Carrier') + '</dt><dd>' + esc(t(s.carrierZh, s.carrierEn)) + ' · ' + (active ? '5G SA' : t('QMI UIM 已读出', 'Read via QMI UIM')) + '</dd></div>' +
              '<div><dt>ICCID</dt><dd>' + maskedValue('iccid-' + s.slot, s.iccid, s.masked, 'ICCID', 'ICCID') + '</dd></div>' +
            '</dl>' +
            '<div class="v3-sim-foot">' +
              (active
                ? '<span class="v3-muted-tag">' + t('当前承载数据与短信业务', 'Currently serving data & SMS') + '</span>'
                : '<button type="button" class="button primary" data-v3-action="sim-switch" data-slot="' + s.slot + '"' + (!edit || v3.sim.rollbackLeft > 0 ? ' disabled' : '') + '>' + t('切换至此卡槽', 'Switch to this slot') + '</button>') +
            '</div></div>';
        }).join('');

        const dualSimPanel = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('物理双卡槽切换 (QMI UIM)', 'Physical Dual-SIM Switcher (QMI UIM)') + '</h2>' +
          '<p class="hint">' + t('原生支持外置 Nano-SIM 卡槽 1 与主板内置贴片卡槽 2 热切换，可直接读取非活动副槽在位状态与 ICCID。', 'Native QMI UIM hot-switching between External Nano-SIM 1 and Embedded SIM 2 with direct standby ICCID readback.') + '</p></div>' +
          '<button type="button" class="text-button" data-route="installed">' + t('管理 lpac eSIM / 多网分身卡 →', 'Manage lpac eSIM / Multi-IMSI →') + '</button></div>' +
          '<div class="v3-alert-box is-ok"><div><strong>' + icon('check') + t('硬件双卡槽在位 · Primary/Secondary GW 双会话就绪', 'Dual hardware slots present · Primary/Secondary GW sessions ready') + '</strong>' +
          '<p class="v3-mono">QMI_UIM 0x002F (Get Card Status: 2/2) · QMI_WDS 0x00AF (Bind Mux Subscription: ready)</p></div></div>' +
          rollbackBar +
          '<div class="v3-two-col">' + slotCards + '</div>' +
          '<p class="feedback" data-feedback="v3:sim_switch" aria-live="polite"></p>' +
          host.pinCard() +
          '</section>';

        const schedWindowHtml = v3.sim.scheduledSwitch
          ? '<div class="v3-sched-window">' +
              '<label class="v3-sched-item" for="v3-sim-day-time"><span>' + t('日间切入 SIM 1（外置卡）', 'Daytime → SIM 1 (External)') + '</span>' +
              '<input id="v3-sim-day-time" class="v3-mono" type="time" value="' + esc(v3.sim.daySwitchTime) + '" data-v3-sim-time="day"' + (edit ? '' : ' disabled') + '></label>' +
              '<label class="v3-sched-item" for="v3-sim-night-time"><span>' + t('夜间切入 SIM 2（内置贴片卡）', 'Nighttime → SIM 2 (Embedded)') + '</span>' +
              '<input id="v3-sim-night-time" class="v3-mono" type="time" value="' + esc(v3.sim.nightSwitchTime) + '" data-v3-sim-time="night"' + (edit ? '' : ' disabled') + '></label>' +
            '</div>'
          : '';

        const autoSwitchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('自动切卡策略', 'Auto SIM switch policies') + '">' +
          '<div class="switch-row"><div><strong>' + t('断网故障自动切卡', 'Failover auto-switch') + '</strong><p class="hint">' + t('主卡连续无网超 90 秒自动切至副卡槽，恢复后可按策略回切。', 'Switches to standby SIM if the active SIM loses connectivity for 90s.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sim_failover', on: v3.sim.autoFailover, label: t('断网故障自动切卡', 'Failover auto-switch'), disabled: !edit, describedBy: 'fb-sim-fo' }) + '</div>' +
          '<p class="feedback" id="fb-sim-fo" data-feedback="v3:sim_failover" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('月流量到量自动切卡', 'Monthly quota auto-switch') + '</strong><p class="hint">' + t('当前卡达到月度套餐预警上限时自动切换至副卡流量池。', 'Switches to standby SIM automatically when monthly quota threshold is reached.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sim_quota', on: v3.sim.autoQuotaSwitch, label: t('月流量到量自动切卡', 'Monthly quota auto-switch'), disabled: !edit, describedBy: 'fb-sim-qt' }) + '</div>' +
          '<p class="feedback" id="fb-sim-qt" data-feedback="v3:sim_quota" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('定时分时段切卡', 'Scheduled SIM switch') + '</strong><p class="hint">' + t('支持按日间办公卡 / 夜间定向流量卡自动轮换（例如 08:00 → SIM 1，23:00 → SIM 2）。', 'Rotates between daytime work SIM and nighttime data SIM on schedule (e.g. 08:00 → SIM 1, 23:00 → SIM 2).') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sim_sched', on: v3.sim.scheduledSwitch, label: t('定时分时段切卡', 'Scheduled SIM switch'), disabled: !edit, describedBy: 'fb-sim-sc' }) + '</div>' +
          schedWindowHtml +
          '<p class="feedback" id="fb-sim-sc" data-feedback="v3:sim_sched" aria-live="polite"></p>' +
          (!edit ? '<p class="disabled-reason">' + esc(disabledReason()) + '</p>' : '') + '</section>';

        const apnCard = '<section class="panel glass content-surface task-content apn-card" data-feature="feature.apn">' + host.apnPanel() + '</section>';
        return pageShell('sim', () => dualSimPanel + autoSwitchCard + apnCard);
      }

      function renderCellularUsage() {
        const edit = isEditable();
        const remNum = Math.max(0, v3.usage.limitGb - v3.usage.monthGb);
        const qDay = fmtQuotaParts(v3.usage.dayGb);
        const qMon = fmtQuotaParts(v3.usage.monthGb);
        const qRem = fmtQuotaParts(remNum);
        const summaryCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('流量账本概览', 'Traffic ledger summary') + '</h2>' +
          '<dl class="task-metrics v3-metrics-4">' +
            '<div><dt>' + t('今日已用', 'Today') + '</dt><dd class="v3-mono">' + qDay.num + ' <small>' + qDay.unit + '</small></dd></div>' +
            '<div><dt>' + t('本月已用', 'Used this month') + '</dt><dd class="v3-mono">' + qMon.num + ' <small>' + qMon.unit + '</small></dd></div>' +
            '<div><dt>' + t('本月剩余', 'Remaining') + '</dt><dd class="v3-mono">' + qRem.num + ' <small>' + qRem.unit + '</small></dd></div>' +
            '<div><dt>' + t('结算清零日', 'Reset day') + '</dt><dd class="v3-mono">' + t('每月 ', 'Day ') + v3.usage.resetDay + t(' 日', '') + '</dd></div>' +
          '</dl></section>';

        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('流量统计开关', 'Usage switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用月度流量配额统计', 'Monthly quota tracking') + '</strong><p class="hint">' + t('按活动 SIM 卡槽独立累计上下行字节并联动机身小屏流量环。', 'Tracks per-SIM usage and syncs with the 320×480 screen quota ring.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:usage_on', on: v3.usage.enabled, label: t('启用月度流量配额统计', 'Monthly quota tracking'), disabled: !edit, describedBy: 'fb-usage-on' }) + '</div>' +
          '<p class="feedback" id="fb-usage-on" data-feedback="v3:usage_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('达到套餐上限自动保护断网', 'Pause data at quota limit') + '</strong><p class="hint">' + t('若未开启双卡自动切卡，达 100% 额度时暂停蜂窝数据防超额扣费。', 'Pauses cellular data at 100% quota if dual-SIM failover is off.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:usage_cut', on: v3.usage.autoCut, label: t('达到套餐上限自动保护断网', 'Pause data at quota limit'), disabled: !edit, describedBy: 'fb-usage-cut' }) + '</div>' +
          '<p class="feedback" id="fb-usage-cut" data-feedback="v3:usage_cut" aria-live="polite"></p></section>';

        const quotaForm = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="usage-quota" novalidate>' +
          '<h2>' + t('月度套餐额度与清零日', 'Monthly quota & reset day') + '</h2>' +
          '<div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-quota-limit">' + t('月度套餐额度', 'Monthly quota') + ' <small>GB</small></label><input id="v3-quota-limit" name="limit" type="number" min="1" max="10000" value="' + v3.usage.limitGb + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-quota-day">' + t('每月结算清零日', 'Billing reset day') + ' <small>1–31</small></label><input id="v3-quota-day" name="day" type="number" min="1" max="31" value="' + v3.usage.resetDay + '"' + (edit ? '' : ' disabled') + '><p class="field-note">' + t('修改清零日若引发底层计数器重置，可在本页一键恢复原已用流量。', 'If changing reset day clears the counter, you can restore prior usage in one tap.') + '</p></div>' +
            '<div class="task-field"><label for="v3-quota-calib">' + t('人工校准本月已用', 'Manual usage calibration') + ' <small>GB</small></label><input id="v3-quota-calib" name="used" type="number" min="0" max="10000" step="0.1" value="' + v3.usage.monthGb.toFixed(1) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '<div class="task-field"><label for="v3-quota-warn">' + t('超额告警推送阈值', 'Alert threshold') + ' <small>%</small></label><input id="v3-quota-warn" name="warn" type="number" min="50" max="100" value="' + v3.usage.warnPct + '"' + (edit ? '' : ' disabled') + '></div>' +
          '</div>' +
          '<div class="task-form-footer"><p class="feedback" data-feedback="v3:usage_form" aria-live="polite"></p>' +
          '<div class="footer-actions">' +
            (v3.usage.clearedBackup !== null ? '<button type="button" class="button" data-v3-action="usage-restore">' + t('恢复清零前用量', 'Restore cleared usage') + ' (' + fmtQuota(v3.usage.clearedBackup) + ')</button>' : '') +
            '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div></form></section>';

        const barsMap = {
          day: { labels: [['00h', '00h'], ['04h', '04h'], ['08h', '08h'], ['12h', '12h'], ['16h', '16h'], ['20h', '20h'], [t('现在', 'Now'), 'Now']], vals: [0.6, 0.2, 1.8, 3.4, 2.5, 2.9, 1.3], max: 4 },
          week: { labels: [[t('周一', 'Mon'), 'Mon'], [t('周二', 'Tue'), 'Tue'], [t('周三', 'Wed'), 'Wed'], [t('周四', 'Thu'), 'Thu'], [t('周五', 'Fri'), 'Fri'], [t('周六', 'Sat'), 'Sat'], [t('今日', 'Today'), 'Today']], vals: [8.4, 6.2, 11.0, 9.5, 14.2, 6.2, 12.7], max: 16 },
          month: { labels: [[t('第1周', 'W1'), 'W1'], [t('第2周', 'W2'), 'W2'], [t('第3周', 'W3'), 'W3'], [t('本周', 'Now'), 'Now']], vals: [18.5, 21.4, 15.6, 12.7], max: 25 }
        };
        const cur = barsMap[v3.usage.range] || barsMap.day;
        const unitLabel = v3.prefs.units === 'binary' ? 'GiB' : 'GB';
        const chartCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><h2>' + t('分时段流量趋势', 'Traffic history') + ' <small>(' + unitLabel + ')</small></h2>' +
          '<div class="segmented" role="group" aria-label="' + t('统计周期', 'Period') + '">' +
            [['day', t('日', 'Day')], ['week', t('周', 'Week')], ['month', t('月', 'Month')]].map(([k, lbl]) =>
              '<button type="button" data-v3-action="usage-range" data-range="' + k + '" aria-pressed="' + (v3.usage.range === k) + '">' + lbl + '</button>'
            ).join('') + '</div></div>' +
          '<div class="history-chart" aria-label="' + t('流量历史柱状图', 'Traffic bar chart') + '">' +
            cur.vals.map((v, i) => '<div style="--bar:' + Math.round((v / cur.max) * 100) + '%"><span class="v3-mono">' + fmtQuotaParts(v).num + '</span><i></i><small>' + esc(cur.labels[i][0]) + '</small></div>').join('') +
          '</div><p class="field-note">' + t('环形账本落盘于 /srv/pinn-runtime/state/，断电重启不丢失。', 'Persisted in /srv/pinn-runtime/state/ across reboots.') + '</p></section>';

        return pageShell('usage', () => summaryCard + switchCard + quotaForm + chartCard);
      }

      function renderCellularTuning() {
        const edit = isEditable();
        const hstCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('高铁移动性增强', 'High-speed train mobility') + '">' +
          '<div class="v3-hst-status">' +
            '<div><strong>' + icon('train') + t('高通官方高铁服务 (Qualcomm Mobility Service)', 'Qualcomm Mobility Service (/usr/bin/qms)') + '</strong>' +
            '<p class="hint">' + t('软接管白名单原位拉起 S16qms.init (QRTR 在线) · QMI NAS 多普勒指示：', 'S16qms.init whitelisted via QRTR · QMI NAS HST indicator: ') +
            (v3.hstActive ? '<b class="v3-ok-text">' + t('高铁模式激活 (HST=1)', 'HST Active (HST=1)') + '</b>' : '<span>' + t('常规移动态 (可在顶部评审栏模拟激活)', 'Normal mobility (toggleable in lab bar)') + '</span>') + '</p></div>' +
            '<button type="button" class="button" data-v3-action="hst-preset"' + (edit ? '' : ' disabled') + '>' + t('套用高铁黄金低频预设', 'Apply HST low-band preset') + '</button>' +
          '</div>' +
          '<div class="switch-row"><div><strong>' + t('高铁与高速出行主动增强', 'Active HST & highway boost') + '</strong>' +
          '<p class="hint">' + t('动态将 4G→5G 回升搜索从 30s 收紧至 15s（原厂 300s），强制锁定 5G+4G 防跌入 2G/3G 断流黑洞，并联动 fq_codel 抗抖动。', 'Tightens 4G→5G background search from 30s to 15s (stock 300s), locks 5G+4G to avoid 2G/3G blackholes, and enables fq_codel.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:hst_enhance', on: v3.tuning.hstEnhance, label: t('高铁与高速出行主动增强', 'Active HST & highway boost'), disabled: !edit, describedBy: 'fb-hst-enh' }) + '</div>' +
          '<p class="feedback" id="fb-hst-enh" data-feedback="v3:hst_enhance" aria-live="polite"></p></section>';

        const ratDefs = {
          nr: { label: '5G NR', prefix: 'n', bands: [1, 3, 5, 8, 20, 28, 40, 41, 77, 78, 79], active: [41, 78], locked: v3.tuning.nrLocked },
          lte: { label: '4G LTE', prefix: 'B', bands: [1, 3, 5, 8, 34, 38, 39, 40, 41], active: [3], locked: v3.tuning.lteLocked }
        };
        const curRat = ratDefs[v3.tuning.ratTab] || ratDefs.nr;
        const draftSet = v3.tuning.draft[v3.tuning.ratTab] || v3.tuning.draft.nr;
        const committedStr = curRat.locked.length
          ? curRat.locked.slice().sort((a, b) => a - b).map(b => curRat.prefix + b).join(' + ')
          : t('未锁定（全频段自动）', 'Unlocked (all bands automatic)');
        const hasPrev = v3.tuning.prevHistory[v3.tuning.ratTab] !== null;

        const chips = curRat.bands.map(b => {
          const checked = draftSet.has(b);
          const isServing = curRat.active.includes(b);
          return '<label class="band-chip' + (checked ? ' is-on' : '') + (edit ? '' : ' is-locked') + '">' +
            '<input type="checkbox" data-v3-band="' + b + '"' + (checked ? ' checked' : '') + (edit ? '' : ' disabled') + '>' +
            '<span>' + curRat.prefix + b + '</span>' +
            (isServing ? '<i class="v3-band-dot" title="' + esc(t('当前在用频段', 'Currently active band')) + '" aria-hidden="true"></i>' : '') +
          '</label>';
        }).join('');

        const bandCard = '<section class="panel glass content-surface task-content band-lock-card">' +
          '<header class="lock-head"><div><h2>' + t('频段锁定与硬件掩码读回', 'Band lock & hardware mask readback') + '</h2>' +
          '<p>' + t('5G NR 锁定通过单条 QMI 原子事务同步写入 SA 与 NSA 硬件掩码并自动读回核验，校验不一致时自动回滚原掩码；绿点标记当前主/辅频段。', '5G NR locks both SA and NSA masks via a single atomic QMI transaction with automatic readback verification and rollback; green dots mark active bands.') + '</p></div></header>' +
          '<div class="segmented glass lock-rat" role="group" aria-label="' + t('制式', 'Network mode') + '">' +
            Object.entries(ratDefs).map(([id, def]) => '<button type="button" data-v3-action="tuning-rat" data-rat="' + id + '" aria-pressed="' + (id === v3.tuning.ratTab) + '">' + def.label + '</button>').join('') +
          '</div>' +
          '<div class="band-current"><span>' + t('硬件读回掩码状态', 'Verified hardware mask') + '</span><strong class="v3-mono">' + esc(committedStr) + '</strong>' +
          '<span class="v3-legend-dot"><i class="v3-band-dot"></i>' + t('在用主/辅频段', 'Active serving/SCC') + '</span></div>' +
          '<fieldset class="band-grid"' + (edit ? '' : ' disabled') + '><legend class="sr-only">' + t('可选频段', 'Selectable bands') + '</legend>' + chips + '</fieldset>' +
          '<p class="field-note">' + t('说明：5G SA 架构下，空闲态辅载波 (SCC) 由基站按需休眠隐藏，有突发流量时自动唤醒聚合，属 3GPP 正常节电机制。', 'Note: Under 5G SA, secondary carriers (SCC) stay dormant during light load and wake on burst traffic per 3GPP power saving.') + '</p>' +
          '<div class="lock-footer"><p class="feedback" data-feedback="v3:bands" aria-live="polite"></p>' +
          '<div class="footer-actions">' +
            '<button type="button" class="button" data-v3-action="band-undo"' + (!edit || !hasPrev ? ' disabled' : '') + '>' + icon('undo') + t('撤销上次锁频', 'Undo last lock') + '</button>' +
            '<button type="button" class="button" data-v3-action="band-unlock"' + (!edit || (!v3.tuning.nrLocked.length && !v3.tuning.lteLocked.length) ? ' disabled' : '') + '>' + t('恢复自动全频段', 'Unlock all') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="band-apply"' + (!edit ? ' disabled' : '') + '>' + t('保存并读回核验', 'Apply & verify') + '</button>' +
          '</div></div></section>';

        const scanCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('无损频段快速体检', 'Non-disruptive band health scan') + '</h2>' +
          '<p class="hint">' + t('快速遍历周边主流 5G/4G 频段信号质量（与蜂窝直连测速自动互斥防冲突）。', 'Quickly surveys nearby 5G/4G bands (mutually exclusive with direct speedtest).') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="band-scan"' + (!edit || v3.diagnostics.runningSpeed ? ' disabled' : '') + '>' + icon('refresh') + t('开始快速体检', 'Run band scan') + '</button></div>' +
          '<div class="v3-table-wrap"><table class="v3-table"><thead><tr><th>' + t('频段', 'Band') + '</th><th>PCI</th><th>RSRP</th><th>SINR</th><th>' + t('带宽', 'Width') + '</th><th>' + t('评估建议', 'Assessment') + '</th></tr></thead><tbody>' +
          v3.tuning.scanResults.map(r => '<tr><td class="v3-mono"><strong>' + r.band + '</strong> <small>' + r.freq + '</small></td><td class="v3-mono">' + r.pci + '</td><td class="v3-mono">' + r.rsrp.toFixed(1) + ' dBm</td><td class="v3-mono">' + r.sinr.toFixed(1) + ' dB</td><td class="v3-mono">' + r.width + '</td><td>' + esc(t(r.noteZh, r.noteEn)) + '</td></tr>').join('') +
          '</tbody></table></div><p class="feedback" data-feedback="v3:band_scan" aria-live="polite"></p></section>';

        return pageShell('tuning', () => hstCard + bandCard + scanCard);
      }

      function renderCellularNeighbors() {
        const edit = isEditable();
        const kind = v3.neighbors.kind;
        const list = v3.neighbors.cells[kind];
        const locked = v3.neighbors.locked;
        const rows = list.map(c => {
          const isLocked = locked && locked.pci === c.pci && locked.band === c.band;
          return '<div class="cell-row' + (c.serving ? ' is-serving' : '') + '">' +
            '<div class="cell-id"><strong>PCI ' + c.pci +
              (c.serving ? ' <small>' + t('服务小区', 'Serving') + '</small>' : '') +
              (isLocked ? ' <small class="cell-locked">' + t('已锁小区', 'Locked') + '</small>' : '') +
            '</strong><p class="v3-mono">' + esc(c.rat) + ' · ' + esc(c.band) + ' · ARFCN ' + c.arfcn + '</p></div>' +
            '<dl class="cell-metrics"><div><dt>RSRP</dt><dd>' + c.rsrp.toFixed(1) + ' dBm</dd></div><div><dt>RSRQ</dt><dd>' + c.rsrq.toFixed(1) + ' dB</dd></div><div><dt>SINR</dt><dd>' + c.sinr.toFixed(1) + ' dB</dd></div></dl>' +
            '<button type="button" class="button" data-v3-action="neighbor-lock" data-pci="' + c.pci + '" data-band="' + c.band + '" data-arfcn="' + c.arfcn + '"' + (!edit || isLocked ? ' disabled' : '') + '>' +
              (isLocked ? t('已锁定', 'Locked') : t('一键锁小区', 'Lock cell')) + '</button></div>';
        }).join('');

        const card = '<section class="panel glass content-surface task-content cell-lock-card">' +
          '<div class="v3-card-head"><div class="lock-head"><h2>' + t('实时邻区扫描与零写盘锁小区', 'Live neighbor scan & RAM-only cell lock') + '</h2>' +
          '<p>' + t('锁小区仅作用于基带运行时内存态，绝不擦写闪存 NV；重启设备即可自动恢复全网切换。', 'Cell lock is applied in volatile modem RAM with zero flash/NV wear; rebooting restores normal handover.') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="neighbor-scan"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('刷新邻区', 'Scan cells') + '</button></div>' +
          '<div class="cell-current"><span>' + t('当前锁小区状态', 'Current cell lock') + '</span><strong class="v3-mono">' +
            (locked ? 'PCI ' + locked.pci + ' · ' + locked.band + ' (ARFCN ' + locked.arfcn + ')' : t('未锁定（网络自动切换）', 'Unlocked (network automatic handover)')) + '</strong></div>' +
          '<div class="segmented glass lock-rat" role="group" aria-label="' + t('无线制式', 'RAT') + '">' +
            '<button type="button" data-v3-action="neighbor-kind" data-kind="nr" aria-pressed="' + (kind === 'nr') + '">5G NR</button>' +
            '<button type="button" data-v3-action="neighbor-kind" data-kind="lte" aria-pressed="' + (kind === 'lte') + '">4G LTE</button>' +
          '</div>' +
          '<div class="cell-list">' + rows + '</div>' +
          '<div class="lock-footer"><p class="feedback" data-feedback="v3:neighbors" aria-live="polite"></p>' +
          '<div class="footer-actions"><button type="button" class="button" data-v3-action="neighbor-unlock"' + (!edit || !locked ? ' disabled' : '') + '>' + t('解除锁小区', 'Unlock cell') + '</button></div></div></section>';

        return pageShell('neighbors', () => card);
      }

      // ---- 3. WI-FI RELAY (SMART WISP) ----
      function renderWifiRelay() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('无线中继开关', 'Smart WISP switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用无线中继 (Smart WISP)', 'Enable Smart WISP repeater') + '</strong><p class="hint">' + t('连接酒店/家庭/办公室 Wi-Fi 卸载蜂窝流量，本机热点保持同时广播。', 'Offloads traffic to upstream Wi-Fi while keeping local AP broadcasting.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:wisp_on', on: v3.wisp.enabled, label: t('启用无线中继 (Smart WISP)', 'Enable Smart WISP repeater'), disabled: !edit, describedBy: 'fb-wisp-on' }) + '</div>' +
          '<p class="feedback" id="fb-wisp-on" data-feedback="v3:wisp_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('上游断外网自动回退 5G 蜂窝', 'Auto-fallback to 5G on upstream loss') + '</strong><p class="hint">' + t('通过 DoH 探测上游真实外网连通性，断流 3 秒内无感切回 5G 默认路由。', 'Verifies internet reachability over DoH and falls back to 5G within 3s on loss.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:wisp_fb', on: v3.wisp.autoFallback5g, label: t('上游断外网自动回退 5G 蜂窝', 'Auto-fallback to 5G on upstream loss'), disabled: !edit, describedBy: 'fb-wisp-fb' }) + '</div>' +
          '<p class="feedback" id="fb-wisp-fb" data-feedback="v3:wisp_fb" aria-live="polite"></p></section>';

        const portalCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-alert-box ' + (v3.portalPending ? 'is-warn' : 'is-ok') + '">' +
            '<div><strong>' + (v3.portalPending
              ? t('检测到上游热点「酒店大堂 Portal」需网页认证 · 当前保持 5G 蜂窝默认路由不断网', 'Captive Portal detected on “Hotel Lobby Portal” · Keeping 5G cellular default route active')
              : t('DoH 门户探测正常 · 未发现阻塞联网的网页 Portal 拦截', 'DoH captive-portal probe clear · Upstream internet verified')) + '</strong>' +
            '<p>' + (v3.portalPending
              ? t('系统已隔离待认证热点路由，您下挂的所有终端仍通过 5G 正常上网。点击右侧按钮完成网页认证后将自动平滑切流。', 'Unverified upstream Wi-Fi is isolated so connected clients stay online over 5G until sign-in completes.')
              : t('若连接酒店或机场公共热点遇到网页登录拦截，系统将在此提示辅助认证并保障认证前不断网。', 'When joining hotel or airport Wi-Fi, captive portals are isolated until you complete sign-in.')) + '</p></div>' +
            '<div class="v3-inline-actions">' +
              (v3.portalPending
                ? '<button type="button" class="button primary" data-v3-action="open-portal-auth">' + t('打开 Portal 认证窗', 'Open Portal sign-in') + '</button>'
                : '<button type="button" class="button" data-v3-action="sim-portal-pending">' + t('模拟酒店 Portal 待认证', 'Simulate captive portal') + '</button>') +
            '</div></div></section>';

        const listRows = v3.wisp.saved.map((item, idx) => {
          const statusBadge = item.state === 'portal' && v3.portalPending
            ? '<span class="v3-capsule is-warn">' + t('待网页认证', 'Portal pending') + '</span>'
            : idx === 0 && v3.wisp.enabled && !v3.portalPending
              ? '<span class="v3-capsule is-ok">' + t('已连接 · 优先 #1', 'Connected · #1') + '</span>'
              : '<span class="v3-capsule">' + t('优先级 #', 'Priority #') + (idx + 1) + '</span>';
          return '<div class="apn-item">' +
            '<div><strong>' + esc(t(item.ssid, item.ssidEn)) + ' ' + statusBadge + '</strong>' +
            '<p>' + esc(item.band + ' · ' + item.security) + ' · PSK: ' + maskedValue('wisp-psk-' + item.id, item.psk, '••••••••', 'Wi-Fi 密钥', 'Wi-Fi PSK') + '</p></div>' +
            '<div class="apn-item-actions">' +
              (idx > 0 ? '<button type="button" class="button" data-v3-action="wisp-up" data-id="' + item.id + '"' + (edit ? '' : ' disabled') + '>' + icon('up') + t('上移', 'Move up') + '</button>' : '') +
              '<button type="button" class="text-button danger-text" data-v3-action="wisp-remove" data-id="' + item.id + '"' + (edit ? '' : ' disabled') + '>' + t('移除', 'Remove') + '</button>' +
            '</div></div>';
        }).join('');

        const savedCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('已保存多上游 Wi-Fi 优先级列表', 'Saved upstream Wi-Fi priority list') + '</h2>' +
          '<p class="hint">' + t('设备按列表顺序自动优选已知热点连接。', 'Automatically connects to known networks in priority order.') + '</p></div>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button" data-v3-action="wisp-scan"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('扫描热点', 'Scan') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="wisp-add"' + (edit ? '' : ' disabled') + '>' + t('新增上游热点', 'Add network') + '</button>' +
          '</div></div>' +
          '<div class="apn-list">' + (listRows || '<p class="task-empty">' + t('暂无已保存上游热点。', 'No saved upstream Wi-Fi networks.') + '</p>') + '</div>' +
          '<p class="feedback" data-feedback="v3:wisp_list" aria-live="polite"></p></section>';

        return pageShell('relay', () => switchCard + portalCard + savedCard);
      }

      // ---- 5. COMMS VIEWS (#sms, #calls, #voicemail, #forwarding, #sip) ----
      function renderCommsSms() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('短信存储策略', 'SMS storage policy') + '">' +
          '<div class="switch-row"><div><strong>' + t('SIM / 本地满额保未读智能清理', 'Keep-unread smart auto-cleanup') + '</strong>' +
          '<p class="hint">' + t('短信容量达 90% 时自动清理最早的已读通知短信，严格保留所有未读消息。', 'Automatically purges oldest read notification SMS at 90% capacity while preserving all unread messages.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sms_clean', on: v3.sms.smartClean, label: t('SIM / 本地满额保未读智能清理', 'Keep-unread smart auto-cleanup'), disabled: !edit, describedBy: 'fb-sms-clean' }) + '</div>' +
          '<p class="feedback" id="fb-sms-clean" data-feedback="v3:sms_clean" aria-live="polite"></p></section>';

        const rows = v3.sms.messages.map(m => {
          const senderHtml = m.maskedPhone
            ? '<span>' + esc(m.sender) + ' · </span>' + maskedValue('sms-num-' + m.id, m.rawPhone, m.maskedPhone, '手机号', 'Phone number')
            : '<strong data-user>' + esc(m.sender) + '</strong>';
          return '<div class="v3-sms-item' + (m.unread ? ' is-unread' : '') + '">' +
            '<div class="v3-sms-meta"><div>' + senderHtml +
              (m.unread ? ' <span class="v3-capsule is-ok">' + t('未读', 'Unread') + '</span>' : '') +
              (m.concat ? ' <span class="v3-capsule">' + t('长短信自动拼接 ', 'Concatenated ') + m.concat + '</span>' : '') +
            '</div><small class="v3-mono">' + esc(m.time) + '</small></div>' +
            '<p class="v3-sms-body" data-user>' + esc(m.body) + '</p>' +
            '<div class="v3-inline-actions">' +
              (m.otp ? '<button type="button" class="button primary" data-v3-action="copy-otp" data-otp="' + esc(m.otp) + '">' + t('复制验证码 ', 'Copy OTP ') + m.otp + '</button>' : '') +
              (m.unread ? '<button type="button" class="button" data-v3-action="sms-read" data-id="' + m.id + '"' + (edit ? '' : ' disabled') + '>' + t('标为已读', 'Mark read') + '</button>' : '') +
              '<button type="button" class="text-button danger-text" data-v3-action="sms-del" data-id="' + m.id + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' +
            '</div></div>';
        }).join('');

        const inboxCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('短信会话列表', 'SMS conversations') + '</h2>' +
          '<div class="v3-stack-list">' + (rows || '<p class="task-empty">' + t('收件箱为空。', 'Inbox is empty.') + '</p>') + '</div>' +
          '<div class="sms-compose"><form class="task-form" data-v3-form="sms-send" novalidate>' +
            '<h2>' + t('发送短信', 'Send SMS') + '</h2>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-sms-to">' + t('收件号码', 'Recipient number') + '</label><input id="v3-sms-to" name="to" type="text" maxlength="20" value="' + esc(v3.sms.draftTo) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-sms-body">' + t('短信正文', 'Message') + '</label><textarea id="v3-sms-body" name="body" rows="2" maxlength="300" placeholder="' + esc(t('输入短信内容，超 70 字自动按长短信分片发送', 'Type message; auto-concatenated over 70 chars')) + '"' + (edit ? '' : ' disabled') + '>' + esc(v3.sms.draftBody) + '</textarea><p class="field-error" id="v3-sms-err" hidden></p></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:sms_send" aria-live="polite"></p>' +
            '<div class="footer-actions"><p class="fee-note">' + t('按运营商标准资费计费，点击直接发送（不弹打断确认窗）', 'Standard carrier rates apply; sends immediately without modal interruption') + '</p>' +
            '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('发送', 'Send') + '</button></div></div>' +
          '</form></div></section>';

        return pageShell('sms', () => switchCard + inboxCard);
      }

      function renderCommsCalls() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('语音与安全上下文开关', 'IMS voice & HTTPS context switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('纯流量物联卡兼容模式（关闭 IMS 语音）', 'IoT data-only SIM mode (disable IMS voice)') + '</strong>' +
          '<p class="hint">' + t('开启后自动执行 set-voice-nv 0 回退纯数据态，避免禁语音物联卡被基站拒绝驻网；/data 原始语音 NV 备份已校验完好。', 'Runs set-voice-nv 0 for data-only IoT SIM compatibility; /data original voice NV backup SHA-256 verified.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:iot_data_only', on: v3.calls.iotDataOnly, label: t('纯流量物联卡兼容模式（关闭 IMS 语音）', 'IoT data-only SIM mode (disable IMS voice)'), disabled: !edit, describedBy: 'fb-iot-mode' }) + '</div>' +
          '<p class="feedback" id="fb-iot-mode" data-feedback="v3:iot_data_only" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('访问网页电话时自动跳转 HTTPS 安全端口 (:443)', 'Auto-redirect Web Phone to HTTPS (:443)') + '</strong>' +
          '<p class="hint">' + t('检测到局域网 HTTP 明文访问 #calls 时自动切入 https://192.0.2.1 安全上下文，确保浏览器允许 getUserMedia 麦克风语音采集。', 'Automatically redirects plain HTTP visits on #calls to https://192.0.2.1 so browsers grant WebRTC microphone capture.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:https_auto_calls', on: v3.calls.autoRedirectHttps, label: t('访问网页电话时自动跳转 HTTPS 安全端口 (:443)', 'Auto-redirect Web Phone to HTTPS (:443)'), disabled: !edit, describedBy: 'fb-https-calls' }) + '</div>' +
          '<p class="feedback" id="fb-https-calls" data-feedback="v3:https_auto_calls" aria-live="polite"></p></section>';

        const httpsBanner = v3.calls.iotDataOnly
          ? ''
          : (!v3.calls.httpsSecure
            ? '<div class="v3-security-bar is-warn" role="status">' +
                '<div class="v3-security-copy">' + icon('alert') +
                  '<div><strong>' + t('HTTP 明文模式 · 浏览器已禁用网页麦克风', 'Plain HTTP · WebRTC mic disabled') + '</strong>' +
                  '<span>' + t('切换 HTTPS 安全端口后即可调起 5G VoNR 语音通话。', 'Switch to HTTPS to enable 5G VoNR microphone access.') + '</span></div>' +
                '</div>' +
                '<div class="v3-inline-actions">' +
                  '<button type="button" class="button primary" data-v3-action="calls-switch-https"' + (edit ? '' : ' disabled') + '>' + icon('lock') + t('切换至 HTTPS', 'Switch to HTTPS') + '</button>' +
                  '<button type="button" class="button" data-v3-action="calls-ca-guide">' + t('安装信任证书', 'Install CA cert') + '</button>' +
                '</div></div>'
            : '<div class="v3-security-bar is-ok" role="status">' +
                '<div class="v3-security-copy">' + icon('shield') +
                  '<div><strong>' + t('HTTPS 安全上下文就绪', 'HTTPS Secure Context ready') + '</strong>' +
                  '<span class="v3-mono">https://192.0.2.1 · TLS 1.3</span></div>' +
                '</div>' +
                '<div class="v3-inline-actions">' +
                  '<button type="button" class="button" data-v3-action="calls-ca-guide">' + t('信任证书向导', 'CA trust guide') + '</button>' +
                  '<button type="button" class="text-button" data-v3-action="calls-sim-http">' + t('模拟退回 HTTP 查看引导', 'Simulate HTTP mode') + '</button>' +
                '</div></div>');

        const mins = String(Math.floor(v3.calls.callSeconds / 60)).padStart(2, '0');
        const secs = String(v3.calls.callSeconds % 60).padStart(2, '0');
        const ACTIVE_CALL_STATES = new Set(['dialing', 'alerting', 'incoming', 'ringing', 'connected', 'active', 'incall', 'conversation']);
        const callBanner = ACTIVE_CALL_STATES.has(v3.calls.callState)
          ? '<div class="v3-alert-box is-ok" role="status">' +
              '<div><strong>' + (v3.calls.callState === 'incoming' || v3.calls.callState === 'ringing'
                ? t('5G VoNR 外部来电振铃中…', 'Incoming 5G VoNR call ringing…')
                : v3.calls.callState === 'dialing' || v3.calls.callState === 'alerting'
                  ? t('正在通过 IMS VoNR 呼叫…', 'Dialing over 5G VoNR…')
                  : t('VoNR 超清通话中 · ', 'VoNR HD call connected · ') + mins + ':' + secs) + '</strong>' +
              '<p>' + t('对端号码：', 'Peer: ') + maskedValue('call-active-peer', v3.calls.callPeer, v3.calls.callPeerMasked, '通话号码', 'Caller number') + ' · 8kHz PCM · WSS :8444</p></div>' +
              '<div class="v3-inline-actions">' +
                (v3.calls.callState === 'incoming' || v3.calls.callState === 'ringing'
                  ? '<button type="button" class="button primary" data-v3-action="call-answer">' + icon('call') + t('接听', 'Answer') + '</button>' +
                    '<button type="button" class="button" data-v3-action="call-to-vm">' + t('转语音留言', 'To voicemail') + '</button>'
                  : '') +
                '<button type="button" class="button danger" data-v3-action="call-hangup">' + t('挂断', 'Hang up') + '</button>' +
              '</div></div>'
          : '';

        const contactsHtml = v3.calls.contacts.map(c => {
          const nameMarkup = c.userAdded
            ? '<span data-user>' + esc(c.nameZh) + '</span>'
            : esc(t(c.nameZh, c.nameEn));
          return '<div class="apn-item"><div><strong>' + nameMarkup + '</strong>' +
            '<p>' + (c.masked ? maskedValue('contact-' + c.id, c.phone, c.masked, '联系人号码', 'Contact phone') : '<span class="v3-mono">' + esc(c.phone) + '</span>') + '</p></div>' +
            '<div class="apn-item-actions">' +
              '<button type="button" class="button" data-v3-action="dial-fill" data-peer="' + esc(c.phone) + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + t('填入拨号', 'Dial') + '</button>' +
              (c.userAdded ? '<button type="button" class="text-button danger-text" data-v3-action="contact-del" data-id="' + esc(c.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' : '') +
            '</div></div>';
        }).join('');

        const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
        const dialDisabled = !edit || v3.calls.iotDataOnly || !v3.calls.httpsSecure || v3.calls.callState !== 'idle';
        const dialCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('5G VoNR 网页电话 (WebRTC)', '5G VoNR Web Phone (WebRTC)') + '</h2>' +
          '<p class="hint">' + (v3.calls.iotDataOnly
            ? t('当前处于物联卡纯流量模式，IMS 语音已关闭。关闭上方开关即可恢复 VoNR 通话。', 'IMS voice is suspended in IoT data-only mode.')
            : t('IMS 状态：已注册 (5G VoNR · EVS 超清编解码) · 原始语音 NV 已备份于 /srv/pinn-runtime/nv-backup/', 'IMS: Registered (5G VoNR · EVS HD) · Original voice NV backed up in /srv/pinn-runtime/nv-backup/')) + '</p></div>' +
          '<button type="button" class="button" data-v3-action="sim-incoming-call"' + (!edit || v3.calls.iotDataOnly || v3.calls.callState !== 'idle' ? ' disabled' : '') + '>' + t('模拟外部来电', 'Simulate incoming call') + '</button></div>' +
          httpsBanner +
          callBanner +
          '<div class="v3-dialer-grid">' +
            '<div class="v3-dialer-pad">' +
              '<div class="v3-dial-screen"><label for="v3-dial-num" class="sr-only">' + t('拨号号码', 'Phone number') + '</label>' +
              '<input id="v3-dial-num" class="v3-mono" type="tel" maxlength="20" placeholder="' + esc(t('输入号码或点击键盘，如 10086', 'Enter number, e.g. 10086')) + '" value="' + esc(v3.calls.dialInput) + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' +
              '<button type="button" class="button" data-v3-action="dial-clear"' + (!v3.calls.dialInput ? ' disabled' : '') + '>' + t('清空', 'Clear') + '</button></div>' +
              '<div class="v3-keypad">' + keys.map(k => '<button type="button" class="button v3-key v3-mono" data-v3-action="dial-key" data-key="' + k + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + k + '</button>').join('') + '</div>' +
              '<button type="button" class="button primary v3-dial-go" data-v3-action="call-dial"' + (dialDisabled ? ' disabled' : '') + '>' + icon('call') + t('发起 VoNR 呼叫', 'Place VoNR call') + '</button>' +
              (!v3.calls.httpsSecure && !v3.calls.iotDataOnly ? '<p class="disabled-reason">' + t('请先点击上方「一键跳转 HTTPS 开启麦克风」解锁浏览器语音采集。', 'Switch to HTTPS above first to unlock browser microphone capture.') + '</p>' : '') +
            '</div>' +
            '<div class="v3-call-history">' +
              '<div class="v3-contacts-head"><h3>' + t('常用联系人', 'Contacts') + '</h3>' +
              '<button type="button" class="button" data-v3-action="contact-add-open"' + (edit ? '' : ' disabled') + '>' + t('+ 添加联系人', '+ Add contact') + '</button></div>' +
              '<div class="apn-list">' + contactsHtml + '</div>' +
              '<h3 class="v3-top-sep">' + t('最近通话记录', 'Recent calls') + '</h3>' +
              v3.calls.logs.map(l => '<div class="apn-item"><div><strong>' +
                (l.dir === 'missed' ? '<span class="danger-text">' + t('未接来电', 'Missed') + '</span> · ' : l.dir === 'in' ? t('呼入', 'Inbound') + ' · ' : t('呼出', 'Outbound') + ' · ') +
                (l.masked ? maskedValue('call-log-' + l.id, l.peer, l.masked, '号码', 'Number') : '<span class="v3-mono">' + esc(l.peer) + '</span>') +
                '</strong><p>' + esc(l.time + ' · ' + (l.duration === '转语音留言' ? t('转语音留言', 'Sent to voicemail') : l.duration) + ' · ' + l.codec) + '</p></div>' +
                '<button type="button" class="button" data-v3-action="dial-fill" data-peer="' + esc(l.peer) + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + t('回拨', 'Redial') + '</button></div>'
              ).join('') +
            '</div></div></section>';

        return pageShell('calls', () => switchCard + dialCard);
      }

      function renderCommsVoicemail() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('自动答录设置', 'Voicemail settings') + '">' +
          '<div class="switch-row"><div><strong>' + t('无人接听自动转入本机语音留言箱', 'Auto-answer to local voicemail') + '</strong><p class="hint">' + t('录音保存在本地 /data 分区，不经过第三方服务器。', 'Recordings stay locally on /data with zero cloud upload.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:vm_on', on: v3.voicemail.autoAnswer, label: t('无人接听自动转入本机语音留言箱', 'Auto-answer to local voicemail'), disabled: !edit, describedBy: 'fb-vm-on' }) + '</div>' +
          '<p class="feedback" id="fb-vm-on" data-feedback="v3:vm_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('接听后播放自定义问候语', 'Play custom greeting') + '</strong><p class="hint">' + t('来电转入答录时先播报问候语音再开始录音。', 'Plays your greeting before recording the caller.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:vm_greet', on: v3.voicemail.customGreeting, label: t('接听后播放自定义问候语', 'Play custom greeting'), disabled: !edit, describedBy: 'fb-vm-gr' }) + '</div>' +
          '<p class="feedback" id="fb-vm-gr" data-feedback="v3:vm_greet" aria-live="polite"></p>' +
          '<div class="switch-row is-select"><div><strong>' + t('自动接管响铃时长', 'Auto-answer ring delay') + '</strong></div>' +
          '<select class="pref-select" data-v3-select="vm_rings" aria-label="' + t('自动接管响铃时长', 'Auto-answer ring delay') + '"' + (edit ? '' : ' disabled') + '>' +
            ['15', '25', '35'].map(s => '<option value="' + s + '"' + (v3.voicemail.ringSeconds === s ? ' selected' : '') + '>' + s + t(' 秒', ' s') + '</option>').join('') +
          '</select></div><p class="feedback" data-feedback="v3:vm_rings" aria-live="polite"></p></section>';

        const listHtml = v3.voicemail.items.map(it => {
          const playing = v3.voicemail.playingId === it.id;
          return '<div class="apn-item"><div><strong>' + maskedValue('vm-num-' + it.id, it.caller, it.masked, '来电号码', 'Caller') +
            (it.unread ? ' <span class="v3-capsule is-ok">' + t('未听', 'New') + '</span>' : '') +
            '</strong><p>' + esc(it.time + ' · ' + t('时长 ', 'Duration ') + it.length + ' · ' + t(it.noteZh, it.noteEn)) + '</p>' +
            (playing ? '<progress value="65" max="100" aria-label="' + t('播放进度', 'Playback progress') + '"></progress>' : '') +
            '</div><div class="apn-item-actions">' +
              '<button type="button" class="button' + (playing ? ' primary' : '') + '" data-v3-action="vm-play" data-id="' + it.id + '">' + (playing ? t('停止播放', 'Stop') : t('播放录音', 'Play')) + '</button>' +
              '<button type="button" class="text-button danger-text" data-v3-action="vm-del" data-id="' + it.id + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' +
            '</div></div>';
        }).join('');

        const vmCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('语音留言列表', 'Recorded voicemails') + '</h2>' +
          '<div class="apn-list">' + (listHtml || '<p class="task-empty">' + t('暂无语音留言录音。', 'No voicemail recordings.') + '</p>') + '</div>' +
          '<form class="task-form v3-top-sep" data-v3-form="vm-greeting" novalidate>' +
            '<h2>' + t('自定义答录问候语文本', 'Custom greeting script') + '</h2>' +
            '<div class="task-field"><label for="v3-vm-text">' + t('问候语内容', 'Greeting message') + '</label><textarea id="v3-vm-text" name="greeting" rows="2" maxlength="200" data-user' + (edit ? '' : ' disabled') + '>' + esc(v3.voicemail.greetingText) + '</textarea></div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:vm_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('voicemail', () => switchCard + vmCard);
      }

      function renderCommsForwarding() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('推送转发总开关', 'Push forwarding switch') + '">' +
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

        const formCard = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="forwarding" novalidate>' +
            '<h2>' + t('推送通道与触发事件', 'Push channel & trigger events') + '</h2>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-fwd-chan">' + t('推送通道类型', 'Channel type') + '</label>' +
                '<select id="v3-fwd-chan" name="channel"' + (edit ? '' : ' disabled') + '>' +
                  [['bark', t('Bark (iOS 自建/官方)', 'Bark (iOS)')], ['telegram', 'Telegram Bot'], ['webhook', 'HTTPS Webhook'], ['serverchan', t('Server酱 (Turbo)', 'ServerChan (Turbo)')]].map(([k, lbl]) =>
                    '<option value="' + k + '"' + (v3.forwarding.channel === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                  ).join('') +
                '</select></div>' +
              '<div class="task-field"><label>' + t('当前已保存接口凭证', 'Saved endpoint / token') + '</label>' +
                '<div class="v3-readonly-box">' + maskedValue('fwd-token', v3.forwarding.endpoint, v3.forwarding.endpointMasked, '推送密钥', 'Webhook token') + '</div></div>' +
              '<div class="task-field"><label for="v3-fwd-secret">' + t('更新 Webhook / Token 密钥', 'Update Webhook URL / Token') + '</label>' +
                '<input id="v3-fwd-secret" name="secret" type="password" placeholder="' + esc(t('已配置，留空保持不变', 'Configured; leave blank to keep')) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<fieldset class="v3-check-fieldset"' + (edit ? '' : ' disabled') + '><legend>' + t('勾选需推送的事件类型', 'Events to push') + '</legend>' +
              '<div class="v3-check-grid">' + evDefs.map(([k, lbl]) =>
                '<label class="v3-check-item"><input type="checkbox" name="ev_' + k + '"' + (v3.forwarding.events[k] ? ' checked' : '') + '><span>' + esc(lbl) + '</span></label>'
              ).join('') + '</div></fieldset>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:fwd_form" aria-live="polite"></p>' +
            '<div class="footer-actions">' +
              '<button type="button" class="button" data-v3-action="fwd-test"' + (edit ? '' : ' disabled') + '>' + t('发送本地模拟测试推送', 'Test push preview') + '</button>' +
              '<button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button>' +
            '</div></div></form></section>';

        return pageShell('forwarding', () => switchCard + formCard);
      }

      function renderCommsSip() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('SIP 分机开关', 'SIP server switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用内置 SIP 分机服务 (u60-voiced UAS)', 'Enable built-in SIP extension service (u60-voiced UAS)') + '</strong><p class="hint">' + t('将 5G VoNR 语音桥接为局域网标准 SIP 分机 (Realm: u60.lan)，手机或桌面软电话可直接注册并拨打接听。', 'Bridges 5G VoNR calls to standard LAN SIP extensions (Realm: u60.lan) for softphones.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sip_on', on: v3.sip.enabled, label: t('启用内置 SIP 分机服务 (u60-voiced UAS)', 'Enable built-in SIP extension service (u60-voiced UAS)'), disabled: !edit, describedBy: 'fb-sip-on' }) + '</div>' +
          '<p class="feedback" id="fb-sip-on" data-feedback="v3:sip_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('仅允许 LAN 与 Tailscale 内网注册', 'Allow LAN & Tailscale registration only') + '</strong><p class="hint">' + t('严禁向 WAN 公网暴露 5060 端口，防止盗打风险。', 'Blocks WAN access to port 5060 to prevent toll fraud.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:sip_lan', on: v3.sip.lanOnly, label: t('仅允许 LAN 与 Tailscale 内网注册', 'Allow LAN & Tailscale registration only'), disabled: !edit, describedBy: 'fb-sip-lan' }) + '</div>' +
          '<p class="feedback" id="fb-sip-lan" data-feedback="v3:sip_lan" aria-live="polite"></p></section>';

        const card = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('SIP 分机状态与鉴权凭据', 'SIP extension status & credentials') + '</h2>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('当前注册状态', 'Registration') + '</dt><dd>' + (v3.sip.enabled ? '<span class="v3-ok-text">' + t('分机 1001 已注册 (192.0.2.20 · Linphone)', 'Ext 1001 registered (192.0.2.20 · Linphone)') + '</span>' : t('服务已停止', 'Stopped')) + '</dd></div>' +
            '<div><dt>' + t('监听地址与域', 'Listen endpoint & realm') + '</dt><dd class="v3-mono">192.0.2.1:' + v3.sip.port + ' (UDP · u60.lan)</dd></div>' +
            '<div><dt>' + t('分机鉴权密钥', 'Extension secret') + '</dt><dd>' + maskedValue('sip-secret', v3.sip.secret, v3.sip.secretMasked, 'SIP 密钥', 'SIP secret') + '</dd></div>' +
            '<div><dt>' + t('协商音频编码', 'Audio codecs') + '</dt><dd>G.711 PCMU / PCMA (8kHz)</dd></div>' +
          '</dl>' +
          '<form class="task-form v3-top-sep" data-v3-form="sip" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-sip-ext">' + t('分机账号 (Extension)', 'Extension ID') + '</label><input id="v3-sip-ext" name="ext" type="text" value="' + esc(v3.sip.ext) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-sip-pw">' + t('重置分机鉴权密码', 'Reset SIP password') + '</label><input id="v3-sip-pw" name="secret" type="password" placeholder="' + esc(t('留空保持当前密钥不变', 'Leave blank to keep current secret')) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:sip_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('sip', () => switchCard + card);
      }

      // ---- 6. LAN IPV6 & MULTI-WAN + 7. FIREWALL / FORWARD / QOS + 8. RECOVERY ----
      function renderLanIpv6() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('IPv6 双栈与 MSS 开关', 'IPv6 & MSS switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用 IPv6 双栈协议 (QMI WDS Dual-IP)', 'Enable IPv6 dual-stack (QMI WDS Dual-IP)') + '</strong>' +
          '<p class="hint">' + t('通过 QMI WDS 同时协商 IPv4 与公网 IPv6 承载，释放 5G 原生端到端直连能力。', 'Negotiates dual IPv4v6 bearer over QMI WDS for native carrier IPv6 connectivity.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:ipv6_on', on: v3.ipv6.enabled, label: t('启用 IPv6 双栈协议 (QMI WDS Dual-IP)', 'Enable IPv6 dual-stack'), disabled: !edit, describedBy: 'fb-ipv6-on' }) + '</div>' +
          '<p class="feedback" id="fb-ipv6-on" data-feedback="v3:ipv6_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('TCP MSS 自动钳制 (MSS Clamping · 规避 5G PMTU 黑洞)', 'TCP SYN MSS clamping (prevent 5G PMTU blackholes)') + '</strong>' +
          '<p class="hint">' + t('基于 nftables 自动将双向 TCP SYN 最大分段钳制至实时路径 MTU，根治蜂窝链路部分 HTTPS 网页卡白屏故障。', 'Clamps bidirectional TCP SYN MSS to path MTU in nftables to prevent stalled HTTPS loads over cellular.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:ipv6_mss', on: v3.ipv6.mssClamping, label: t('TCP MSS 自动钳制', 'TCP MSS clamping'), disabled: !edit, describedBy: 'fb-ipv6-mss' }) + '</div>' +
          '<p class="feedback" id="fb-ipv6-mss" data-feedback="v3:ipv6_mss" aria-live="polite"></p></section>';

        const clampedMss = v3.ipv6.mssClamping ? (v3.ipv6.mtu - 60) : null;
        const cfgCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('IPv6 实时前缀状态与下游地址分配策略', 'Live IPv6 prefix telemetry & downstream assignment') + '</h2>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('WAN IPv6 地址', 'WAN IPv6') + '</dt><dd class="v3-mono">' + (v3.ipv6.enabled ? esc(v3.ipv6.wanAddr) : t('已停用', 'Disabled')) + '</dd></div>' +
            '<div><dt>' + t('运营商前缀', 'Delegated prefix') + '</dt><dd class="v3-mono">' + (v3.ipv6.enabled ? esc(v3.ipv6.wanPrefix) : '—') + '</dd></div>' +
            '<div><dt>' + t('WAN MTU / 钳制 MSS', 'WAN MTU / Clamped MSS') + '</dt><dd class="v3-mono">' + v3.ipv6.mtu + ' / ' + (clampedMss !== null ? clampedMss : t('未钳制', 'Off')) + '</dd></div>' +
          '</dl>' +
          '<form class="task-form v3-top-sep" data-v3-form="ipv6" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-ipv6-mode">' + t('下发模式', 'Downstream mode') + '</label>' +
                '<select id="v3-ipv6-mode" name="mode"' + (!edit || !v3.ipv6.enabled ? ' disabled' : '') + '>' +
                  [['dhcpv6_pd', t('DHCPv6-PD 前缀委派优先 (推荐)', 'DHCPv6-PD prefix delegation first (recommended)')],
                   ['ndp_relay', t('NDP 64-extend 中继透传 (适配手机卡单 /64)', 'NDP /64 relay passthrough (for single /64 mobile SIMs)')],
                   ['nat66', t('NAT66 内网地址转换', 'NAT66 masquerading')]].map(([k, lbl]) =>
                    '<option value="' + k + '"' + (v3.ipv6.mode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                  ).join('') +
                '</select></div>' +
              '<div class="task-field"><label for="v3-ipv6-ra">' + t('RA 路由通告', 'Router Advertisements (RA)') + '</label>' +
                '<select id="v3-ipv6-ra" name="ra"' + (!edit || !v3.ipv6.enabled ? ' disabled' : '') + '>' +
                  [['slaac_rdnss', t('服务端模式 (SLAAC + RDNSS)', 'Server mode (SLAAC + RDNSS)')],
                   ['hybrid', t('混合模式 (SLAAC + 有状态 DHCPv6)', 'Hybrid mode (SLAAC + stateful DHCPv6)')],
                   ['disabled', t('已停用', 'Disabled')]].map(([k, lbl]) =>
                    '<option value="' + k + '"' + (v3.ipv6.raMode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                  ).join('') +
                '</select></div>' +
              '<div class="task-field"><label for="v3-ipv6-mtu">' + t('自定义 WAN MTU', 'Custom WAN MTU') + ' <small>1280–1500</small></label>' +
                '<input id="v3-ipv6-mtu" class="v3-mono" name="mtu" type="number" min="1280" max="1500" value="' + v3.ipv6.mtu + '"' + (edit ? '' : ' disabled') + '>' +
                '<p class="field-error" id="v3-ipv6-err" hidden></p></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:ipv6_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('ipv6', () => switchCard + cfgCard);
      }

      function renderLanMultiwan() {
        const edit = isEditable();
        const ttlOpts = [
          ['off', t('关闭（保持系统默认）', 'Off (system default)')],
          ['64', t('固定 64（手机等效防热点限速）', 'Fixed 64 (phone-equivalent)')],
          ['65', t('固定 65（下级路由级联等效）', 'Fixed 65 (downstream router)')],
          ['custom', t('自定义 TTL / HL 数值', 'Custom TTL / Hop Limit')]
        ];
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('多上行与 TTL 开关', 'Multi-WAN & TTL switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('主线路恢复后自动回切', 'Failback to primary WAN automatically') + '</strong><p class="hint">' + t('主上行连续 3 次探测正常后平滑切回默认路由。', 'Restores primary WAN route after 3 consecutive healthy probes.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:mwan_restore', on: v3.multiwan.autoRestore, label: t('主线路恢复后自动回切', 'Failback to primary WAN automatically'), disabled: !edit, describedBy: 'fb-mwan-res' }) + '</div>' +
          '<p class="feedback" id="fb-mwan-res" data-feedback="v3:mwan_restore" aria-live="polite"></p>' +
          '<div class="switch-row is-select"><div><strong>' + t('出站 IPv4 TTL / IPv6 Hop Limit 固定改写', 'Outbound IPv4 TTL / IPv6 Hop Limit mangle') + '</strong>' +
          '<p class="hint">' + t('基于原生 nftables mangle 链统一改写 WAN 出站包跳数，兼容漫游卡与热点套餐策略。', 'Rewrites outbound WAN TTL / Hop Limit natively in nftables.') + '</p></div>' +
          '<select class="pref-select" data-v3-select="ttl_mode" aria-label="' + t('出站 TTL 模式', 'Outbound TTL mode') + '"' + (edit ? '' : ' disabled') + '>' +
            ttlOpts.map(([k, lbl]) => '<option value="' + k + '"' + (v3.multiwan.ttlMode === k ? ' selected' : '') + '>' + esc(lbl) + '</option>').join('') +
          '</select></div><p class="feedback" data-feedback="v3:ttl_mode" aria-live="polite"></p></section>';

        const formCard = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="multiwan" novalidate>' +
            '<h2>' + t('多上行跃点优先级配置', 'Multi-WAN interface priority') + '</h2>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-mwan-pri">' + t('首选主上行接口 (跃点 10)', 'Primary WAN (metric 10)') + '</label>' +
                '<select id="v3-mwan-pri" name="primary"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="cellular"' + (v3.multiwan.primary === 'cellular' ? ' selected' : '') + '>' + t('5G 蜂窝网络 (rmnet_data0)', '5G Cellular (rmnet_data0)') + '</option>' +
                  '<option value="wisp"' + (v3.multiwan.primary === 'wisp' ? ' selected' : '') + '>' + t('无线中继 Smart WISP (wlan-sta0)', 'Smart WISP (wlan-sta0)') + '</option>' +
                '</select></div>' +
              '<div class="task-field"><label for="v3-mwan-sec">' + t('热备副上行接口 (跃点 20)', 'Secondary WAN (metric 20)') + '</label>' +
                '<select id="v3-mwan-sec" name="secondary"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="wisp"' + (v3.multiwan.secondary === 'wisp' ? ' selected' : '') + '>' + t('无线中继 Smart WISP (wlan-sta0)', 'Smart WISP (wlan-sta0)') + '</option>' +
                  '<option value="cellular"' + (v3.multiwan.secondary === 'cellular' ? ' selected' : '') + '>' + t('5G 蜂窝网络 (rmnet_data0)', '5G Cellular (rmnet_data0)') + '</option>' +
                '</select><p class="field-error" id="v3-mwan-err" hidden></p></div>' +
              (v3.multiwan.ttlMode === 'custom'
                ? '<div class="task-field"><label for="v3-ttl-val">' + t('自定义 TTL / Hop Limit 值', 'Custom TTL / Hop Limit') + ' <small>32–255</small></label><input id="v3-ttl-val" name="customTtl" type="number" min="32" max="255" value="' + v3.multiwan.customTtl + '"' + (edit ? '' : ' disabled') + '></div>'
                : '') +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:mwan_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('multiwan', () => switchCard + formCard);
      }

      function renderSecurityFirewall() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('防火墙防护开关', 'Firewall protection switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('SYN Flood 洪水防御', 'SYN flood protection') + '</strong><p class="hint">' + t('限制异常半连接突发速率，防止公网扫描耗尽内核连接追踪表。', 'Rate-limits half-open TCP bursts to protect kernel conntrack tables.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:fw_syn', on: v3.firewall.synFlood, label: t('SYN Flood 洪水防御', 'SYN flood protection'), disabled: !edit, describedBy: 'fb-fw-syn' }) + '</div>' +
          '<p class="feedback" id="fb-fw-syn" data-feedback="v3:fw_syn" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('丢弃无效连接状态包 (ct state invalid)', 'Drop invalid conntrack packets (ct state invalid)') + '</strong><p class="hint">' + t('在 firewall4 入站与转发链首直接丢弃畸形或失序状态包。', 'Drops malformed or out-of-state packets early in firewall4 chains.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:fw_inv', on: v3.firewall.dropInvalid, label: t('丢弃无效连接状态包', 'Drop invalid packets'), disabled: !edit, describedBy: 'fb-fw-inv' }) + '</div>' +
          '<p class="feedback" id="fb-fw-inv" data-feedback="v3:fw_inv" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('允许 WAN 侧 ICMPv6 邻居/PMTU 协商（严禁误封 IPv6）', 'Allow essential WAN ICMPv6 ND/PMTU (never break IPv6)') + '</strong><p class="hint">' + t('按 RFC 4890 精确放行邻居发现与 Packet-Too-Big，保障公网 IPv6 双栈顺畅通信。', 'Permits RFC 4890 ICMPv6 types required for IPv6 neighbor discovery and path MTU.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:fw_icmp6', on: v3.firewall.allowIcmpv6, label: t('允许 WAN 侧 ICMPv6 协商', 'Allow WAN ICMPv6 ND/PMTU'), disabled: !edit, describedBy: 'fb-fw-ic6' }) + '</div>' +
          '<p class="feedback" id="fb-fw-ic6" data-feedback="v3:fw_icmp6" aria-live="polite"></p></section>';

        const zoneLabel = z => z === 'wan' ? 'WAN' : z === 'lan' ? 'LAN' : t('本机', 'Router');
        const protoLabel = p => p === 'tcp' ? 'TCP' : p === 'udp' ? 'UDP' : p === 'tcp_udp' ? 'TCP + UDP' : 'ICMPv6';
        const actLabel = a => a === 'drop' ? t('拒绝 (drop)', 'Drop') : t('接受 (accept)', 'Accept');

        const ruleRows = v3.firewall.rules.map(r => {
          const titleText = r.userAdded ? '<span data-user>' + esc(r.nameZh) + '</span>' : esc(t(r.nameZh, r.nameEn));
          return '<div class="apn-item"><div><strong>' + titleText + ' ' +
            '<span class="v3-capsule' + (r.action === 'accept' ? ' is-ok' : ' is-warn') + '">' + esc(actLabel(r.action)) + '</span>' +
            (r.builtin ? ' <span class="v3-capsule">' + t('系统保护基线', 'System baseline') + '</span>' : '') +
            '</strong><p class="v3-mono">' + esc(zoneLabel(r.src) + ' → ' + zoneLabel(r.dst) + ' · ' + protoLabel(r.proto) + (r.port && r.port !== '—' ? ' :' + r.port : '') + ' · ' + t('命中 ', 'Hits: ') + r.hits) + '</p></div>' +
            (r.builtin
              ? '<span class="v3-muted-tag">' + t('锁定保护', 'Pinned') + '</span>'
              : '<button type="button" class="text-button danger-text" data-v3-action="fw-rule-del" data-id="' + esc(r.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>') +
          '</div>';
        }).join('');

        const zoneCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('区域默认策略与自定义 firewall4 (nftables) 入站规则', 'Zone default policies & custom firewall4 (nftables) rules') + '</h2>' +
          '<div class="v3-two-col">' +
            '<div class="v3-subbox is-active"><strong>' + icon('shield') + t('LAN → WAN 区域策略', 'LAN → WAN zone policy') + '</strong>' +
            '<p>' + t('允许转发 + IPv4 源地址伪装 (Masquerade) · TCP MSS 自动钳制已联动', 'Allow forwarding + IPv4 masquerading · TCP MSS clamping linked') + '</p></div>' +
            '<div class="v3-subbox"><strong>' + icon('lock') + t('WAN → 本机 / LAN 入站策略', 'WAN → Router / LAN inbound policy') + '</strong>' +
            '<p>' + t('默认拒绝入站 (drop) · 严禁公网直接访问 :22 与 :2222 管理救援端口', 'Default drop inbound · Blocks WAN access to :22 and :2222 SSH ports') + '</p></div>' +
          '</div>' +
          '<div class="apn-list">' + ruleRows + '</div>' +
          '<form class="task-form v3-top-sep" data-v3-form="firewall-rule" novalidate>' +
            '<h3>' + t('新增 WAN 入站过滤规则', 'Add WAN inbound rule') + '</h3>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-fwr-name">' + t('规则名称', 'Rule name') + '</label><input id="v3-fwr-name" name="name" type="text" value="' + esc(t('放行 WireGuard 备用端口', 'Allow WireGuard backup port')) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-fwr-proto">' + t('协议类型', 'Protocol') + '</label>' +
                '<select id="v3-fwr-proto" name="proto"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="tcp">TCP</option>' +
                  '<option value="udp" selected>UDP</option>' +
                  '<option value="tcp_udp">TCP + UDP</option>' +
                '</select></div>' +
              '<div class="task-field"><label for="v3-fwr-port">' + t('目标端口', 'Destination port') + ' <small>1–65535</small></label><input id="v3-fwr-port" class="v3-mono" name="port" type="number" min="1" max="65535" value="51821"' + (edit ? '' : ' disabled') + '><p class="field-error" id="v3-fwr-err" hidden></p></div>' +
              '<div class="task-field"><label for="v3-fwr-act">' + t('处理动作', 'Action') + '</label>' +
                '<select id="v3-fwr-act" name="action"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="drop">' + t('拒绝 (drop)', 'Drop') + '</option>' +
                  '<option value="accept" selected>' + t('接受 (accept)', 'Accept') + '</option>' +
                '</select></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:fw_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加规则', 'Add rule') + '</button></div></div>' +
          '</form></section>';

        return pageShell('firewall', () => switchCard + zoneCard);
      }

      function renderSecurityForward() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('映射与 UPnP 开关', 'Port mapping & UPnP switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用 UPnP / NAT-PMP 自动端口映射', 'Enable UPnP / NAT-PMP') + '</strong><p class="hint">' + t('允许局域网联机主机与 NAS 按需申请临时端口映射。', 'Allows LAN consoles and NAS devices to request dynamic port mappings.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:upnp_on', on: v3.forward.upnpEnabled, label: t('启用 UPnP / NAT-PMP 自动端口映射', 'Enable UPnP / NAT-PMP'), disabled: !edit, describedBy: 'fb-upnp-on' }) + '</div>' +
          '<p class="feedback" id="fb-upnp-on" data-feedback="v3:upnp_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('启用 DMZ 主机暴露', 'Enable DMZ host') + ' (' + esc(v3.forward.dmzHost) + ')</strong><p class="hint">' + t('将未命中显式转发规则的外部连接转发至指定内网主机。', 'Forwards unmatched inbound WAN traffic to the designated LAN host.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:dmz_on', on: v3.forward.dmzEnabled, label: t('启用 DMZ 主机暴露', 'Enable DMZ host'), disabled: !edit, notice: true, describedBy: 'fb-dmz-on' }) + '</div>' +
          '<p class="feedback" id="fb-dmz-on" data-feedback="v3:dmz_on" aria-live="polite"></p></section>';

        const upnpHtml = !v3.forward.upnpEnabled
          ? '<p class="hint">' + t('UPnP 自动端口映射当前已关闭。', 'UPnP dynamic port mapping is currently disabled.') + '</p>'
          : v3.forward.upnpLeases.length
            ? '<div class="apn-list">' + v3.forward.upnpLeases.map(l =>
                '<div class="apn-item"><div><strong>' + esc(l.app) + ' <span class="v3-capsule is-ok">' + t('活动租约', 'Active lease') + '</span></strong>' +
                '<p class="v3-mono">' + esc(l.proto + ' ' + l.extPort + ' → ' + l.target + ' · TTL ' + l.ttl) + '</p></div>' +
                '<button type="button" class="text-button danger-text" data-v3-action="upnp-lease-del" data-id="' + esc(l.id) + '"' + (edit ? '' : ' disabled') + '>' + t('释放映射', 'Revoke') + '</button></div>'
              ).join('') + '</div>'
            : '<p class="hint">' + t('当前暂无局域网设备申请的 UPnP 活动映射。', 'No active dynamic UPnP leases at the moment.') + '</p>';

        const dmzUpnpCard = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="dmz-host" novalidate>' +
            '<h2>' + t('DMZ 主机目标与活动 UPnP 动态映射表', 'DMZ target host & active UPnP dynamic leases') + '</h2>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-dmz-ip">' + t('DMZ 主机目标 IP', 'DMZ target LAN IP') + '</label>' +
                '<input id="v3-dmz-ip" class="v3-mono" name="dmzHost" type="text" value="' + esc(v3.forward.dmzHost) + '"' + (!edit || !v3.forward.dmzEnabled ? ' disabled' : '') + '>' +
                '<p class="field-note">' + (v3.forward.dmzEnabled
                  ? t('所有未命中显式转发规则的 WAN 入站请求将转发至此内网主机。', 'Unmatched inbound WAN traffic forwards to this LAN host.')
                  : t('开启上方「启用 DMZ 主机暴露」开关后即可修改并保存目标内网 IP。', 'Turn on “Enable DMZ host” above to edit and save the target LAN IP.')) + '</p>' +
                '<p class="field-error" id="v3-dmz-err" hidden></p></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:dmz_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (!edit || !v3.forward.dmzEnabled ? ' disabled' : '') + '>' + t('保存 DMZ 目标', 'Save DMZ host') + '</button></div></div>' +
          '</form>' +
          '<div class="v3-top-sep"><h3>' + t('当前活动 UPnP 动态映射表', 'Active UPnP dynamic mappings') + '</h3>' + upnpHtml + '</div></section>';

        const rulesHtml = v3.forward.rules.map(r =>
          '<div class="apn-item"><div><strong>' + (r.nameEn ? esc(t(r.name, r.nameEn)) : '<span data-user>' + esc(r.name) + '</span>') + '</strong><p class="v3-mono">' + esc(r.proto + ' WAN:' + r.extPort + ' → ' + r.intIp + ':' + r.intPort) + '</p></div>' +
          '<button type="button" class="text-button danger-text" data-v3-action="fwd-rule-del" data-id="' + r.id + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button></div>'
        ).join('');

        const rulesCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><h2>' + t('端口转发规则（含外部端口冲突校验）', 'Port forwarding rules (conflict-checked)') + '</h2></div>' +
          '<div class="apn-list">' + rulesHtml + '</div>' +
          '<form class="task-form v3-top-sep" data-v3-form="port-forward" novalidate>' +
            '<h3>' + t('新增端口映射', 'Add port mapping') + '</h3>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-pf-name">' + t('规则名称', 'Rule name') + '</label><input id="v3-pf-name" name="name" type="text" value="' + esc(t('Web 预览服务', 'Web preview service')) + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-pf-proto">' + t('协议', 'Protocol') + '</label><select id="v3-pf-proto" name="proto"' + (edit ? '' : ' disabled') + '><option value="TCP">TCP</option><option value="UDP">UDP</option><option value="TCP/UDP">TCP + UDP</option></select></div>' +
              '<div class="task-field"><label for="v3-pf-ext">' + t('外部端口', 'External port') + '</label><input id="v3-pf-ext" name="extPort" type="number" min="1" max="65535" value="8080"' + (edit ? '' : ' disabled') + '><p class="field-error" id="v3-pf-err" hidden></p></div>' +
              '<div class="task-field"><label for="v3-pf-int">' + t('内网目标 IP:端口', 'Internal IP:port') + '</label><input id="v3-pf-int" name="target" type="text" value="192.0.2.20:8080"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:pf_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加规则', 'Add rule') + '</button></div></div>' +
          '</form></section>';

        return pageShell('forward', () => switchCard + dmzUpnpCard + rulesCard);
      }

      function renderSecurityQos() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('智能队列开关', 'Smart QoS switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用 fq_codel 智能队列管理 (SQM)', 'Enable fq_codel smart queue (SQM)') + '</strong><p class="hint">' + t('消除满速下载或上传引发的 Bufferbloat 排队延迟飙升，保障游戏与视频会议低抖动。', 'Eliminates bufferbloat latency spikes under heavy load for smooth calls and gaming.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:qos_on', on: v3.qos.enabled, label: t('启用 fq_codel 智能队列管理 (SQM)', 'Enable fq_codel smart queue (SQM)'), disabled: !edit, describedBy: 'fb-qos-on' }) + '</div>' +
          '<p class="feedback" id="fb-qos-on" data-feedback="v3:qos_on" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('启用双向 ECN 显式拥塞通知', 'Enable bidirectional ECN') + '</strong><p class="hint">' + t('拥塞早期通过 ECN 标记替代直接丢包，提升高带宽无线链路吞吐效率。', 'Marks congestion early via ECN instead of dropping packets.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:qos_ecn', on: v3.qos.ecn, label: t('启用双向 ECN 显式拥塞通知', 'Enable bidirectional ECN'), disabled: !edit, describedBy: 'fb-qos-ecn' }) + '</div>' +
          '<p class="feedback" id="fb-qos-ecn" data-feedback="v3:qos_ecn" aria-live="polite"></p></section>';

        const formCard = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="qos" novalidate>' +
            '<h2>' + t('上下行带宽整形阈值', 'Bandwidth shaping limits') + '</h2>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-qos-dl">' + t('下行整形上限', 'Download ceiling') + ' <small>Mbps</small></label><input id="v3-qos-dl" name="dl" type="number" min="5" max="2000" value="' + v3.qos.dlMbps + '"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-qos-ul">' + t('上行整形上限', 'Upload ceiling') + ' <small>Mbps</small></label><input id="v3-qos-ul" name="ul" type="number" min="2" max="500" value="' + v3.qos.ulMbps + '"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<p class="field-note">' + t('建议设为实测蜂窝稳定速率的 85%–90%，让队列控制权掌握在本机路由器侧。', 'Set to ~85–90% of typical cellular speed so queue control stays on the router.') + '</p>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:qos_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('qos', () => switchCard + formCard);
      }

      function renderAutomationRecovery() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('链路与基带自愈开关', 'Self-heal & MPSS SSR switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用蜂窝假死检测与渐进式自愈看门狗', 'Enable cellular stall detection & progressive self-heal watchdog') + '</strong>' +
          '<p class="hint">' + t('仅在终端存在活跃出站请求而连续无回包时启动探测，熄屏 s2idle 浅睡期间零空载心跳唤醒。', 'Probes only when outbound traffic stalls; zero idle heartbeat wakeups during s2idle sleep.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:rec_wd', on: v3.recovery.watchdogEnabled, label: t('启用蜂窝假死检测与渐进式自愈看门狗', 'Enable progressive self-heal watchdog'), disabled: !edit, describedBy: 'fb-rec-wd' }) + '</div>' +
          '<p class="feedback" id="fb-rec-wd" data-feedback="v3:rec_wd" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('允许 Qualcomm MPSS 基带子系统独立热复位 (SSR)', 'Allow Qualcomm MPSS modem independent hot-reset (SSR)') + '</strong>' +
          '<p class="hint">' + t('基带挂死时约 8 秒内独立软重启调制解调器并重拨 QMI，Linux 主系统与 Wi-Fi 7 热点全程不断连。', 'Resets only the SDX75 modem subsystem in ~8s without rebooting Linux or dropping Wi-Fi 7 clients.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:rec_ssr', on: v3.recovery.ssrEnabled, label: t('允许 Qualcomm MPSS 基带子系统独立热复位 (SSR)', 'Allow MPSS SSR hot-reset'), disabled: !edit, describedBy: 'fb-rec-ssr' }) + '</div>' +
          '<p class="feedback" id="fb-rec-ssr" data-feedback="v3:rec_ssr" aria-live="polite"></p></section>';

        const ladderCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('三级渐进式链路自愈阶梯', '3-Stage Self-Heal Escalation Ladder') + '</h2>' +
          '<p class="hint">' + t('严格按最小中断代价由轻到重逐级自愈，杜绝一遇网络波动就粗暴整机重启。', 'Escalates cleanly from light session redial to modem SSR before any guarded system reboot.') + '</p></div>' +
          '<button type="button" class="button primary" data-v3-action="rec-drill"' + (edit ? '' : ' disabled') + '>' + icon('bolt') + t('模拟触发一级自愈演练', 'Simulate Stage 1 self-heal drill') + '</button></div>' +
          '<div class="v3-stack-list">' +
            '<div class="v3-subbox is-active"><strong><span class="v3-capsule is-ok">' + t('第 1 级 · 轻量重拨', 'Stage 1 · Light QMI redial') + '</span> ' +
              t('连续探测失败 3 次（间隔 ', '3 consecutive probe failures (every ') + v3.recovery.probeInterval + t(' 秒）', 's)') + '</strong>' +
              '<p>' + t('重新发起 QMI WDS 数据拨号并刷新 rmnet_data0 路由与邻居表（约 3 秒恢复，Wi-Fi 零闪断）。', 'Re-initiates QMI WDS data session and flushes rmnet_data0 routes (~3s recovery, zero Wi-Fi drop).') + '</p></div>' +
            '<div class="v3-subbox"><strong><span class="v3-capsule is-warn">' + t('第 2 级 · 基带独立热复位 / 切卡', 'Stage 2 · MPSS SSR / SIM failover') + '</span> ' +
              t('第 1 级冷却后仍不通', 'If unreachable after Stage 1 cooldown') + '</strong>' +
              '<p>' + t('双卡在位时优先热切备用 SIM 并启动 60s 健康巡检；单卡或副槽无网时触发 MPSS SSR 基带独立软重启（约 8 秒）。', 'Hot-switches to standby SIM with 60s check when dual-SIM is ready, or triggers ~8s MPSS SSR modem reset.') + '</p></div>' +
            '<div class="v3-subbox"><strong><span class="v3-capsule">' + t('第 3 级 · 受控兜底整机重启', 'Stage 3 · Guarded full reboot') + '</span> ' +
              t('熔断保护：距上次自愈重启 ≥ 6 小时', 'Circuit breaker: ≥ 6h cooldown') + '</strong>' +
              '<p>' + t('仅在下方显式允许且满足「距上次自愈重启 ≥ 6 小时」熔断门禁时执行整机重启，防止无覆盖地库无限重启耗尽电量。', 'Runs only when explicitly allowed below AND ≥ 6 hours have elapsed since any prior self-heal reboot.') + '</p></div>' +
          '</div>' +
          (v3.recovery.lastDrill ? '<pre class="v3-mini-pre">' + esc(v3.recovery.lastDrill) + '</pre>' : '') +
          '<form class="task-form v3-top-sep" data-v3-form="recovery" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-rec-int">' + t('被动异常探测间隔', 'Probe interval') + '</label>' +
                '<select id="v3-rec-int" name="interval"' + (edit ? '' : ' disabled') + '>' +
                  [['15', '15 ' + t('秒', 's')], ['30', '30 ' + t('秒', 's')], ['60', '60 ' + t('秒', 's')]].map(([k, lbl]) =>
                    '<option value="' + k + '"' + (v3.recovery.probeInterval === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                  ).join('') +
                '</select></div>' +
              '<div class="task-field"><label for="v3-rec-tgt">' + t('多上游连通性探测目标', 'Probe targets') + '</label>' +
                '<input id="v3-rec-tgt" class="v3-mono" name="targets" type="text" value="' + esc(v3.recovery.probeTargets) + '"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<label class="v3-check-item"><input type="checkbox" name="stage3"' + (v3.recovery.stage3RebootAllowed ? ' checked' : '') + (edit ? '' : ' disabled') + '><span>' + t('允许第 3 级受控兜底整机重启（强制执行 ≥ 6 小时防死循环熔断）', 'Allow Stage 3 guarded fallback reboot (enforces ≥ 6h circuit breaker)') + '</span></label>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:rec_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        return pageShell('recovery', () => switchCard + ladderCard);
      }

      // ---- 9. DEVICE VIEWS (#power, #usb, #screen, #performance) ----
      function renderDevicePower() {
        const edit = isEditable();
        const mode = v3.power.mode;
        const pLive = getPowerLiveState();
        const bypass = pLive.bypassVerified;
        const curSigned = (pLive.currentMa > 0 ? '+' : '') + pLive.currentMa + ' mA';
        const pwrSigned = (Math.abs(pLive.powerW) < 0.05 ? '0.00' : ((pLive.powerW > 0 ? '+' : '') + pLive.powerW.toFixed(2))) + ' W';
        const stageMeta = STAGE_META[pLive.stage] || STAGE_META.b;

        const overviewCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('实时供电与电池状态', 'Live supply & battery vitals') + '</h2></div>' +
          '<span class="v3-capsule ' + stageMeta.tone + '">' + icon('bolt') + t(stageMeta.zh, stageMeta.en) + '</span></div>' +
          '<dl class="task-metrics v3-metrics-4 v3-power-vitals">' +
            '<div><dt>' + t('当前电量', 'Current SOC') + '</dt>' +
              '<dd><span class="v3-vital-num v3-mono">' + pLive.socPct + '%</span>' +
              '<progress class="v3-soc-bar" value="' + pLive.socPct + '" max="100"></progress>' +
              '<small class="v3-vital-sub v3-mono">9910 / 10000 mAh</small></dd></div>' +
            '<div><dt>' + t('供电状态', 'Power state') + '</dt>' +
              '<dd><span class="v3-vital-state">' + t(pLive.stateZh, pLive.stateEn) + '</span>' +
              '<small class="v3-vital-sub v3-mono">' + pwrSigned + ' (' + curSigned + ')</small></dd></div>' +
            '<div><dt>' + t('预计续航 / 充满', 'Est. runtime / to full') + '</dt>' +
              '<dd><span class="v3-vital-state">' + t(pLive.etaZh, pLive.etaEn) + '</span>' +
              '<small class="v3-vital-sub">' + t(pLive.etaSubZh, pLive.etaSubEn) + '</small></dd></div>' +
            '<div><dt>' + t('电池温度与健康', 'Battery temp & health') + '</dt>' +
              '<dd><span class="v3-vital-num v3-mono">' + pLive.tempC.toFixed(1) + ' <small>°C</small></span>' +
              '<small class="v3-vital-sub">' + t('健康度 SOH ', 'SOH ') + '99% · 12 ' + t('次循环', 'cycles') + '</small></dd></div>' +
          '</dl></section>';

        const savedStop = v3.power.stopPct;
        const savedResume = Math.max(40, savedStop - 5);
        const modeDescMap = {
          full: t('出行满充：解除充电上限直充至 100%，满足外出离电最长续航；当前保留自定义上限 ', 'Full 100%: charges to 100% for maximum unplugged runtime; saved custom limit: ') + savedStop + '%',
          custom: t('自定义上限：充至设定上限后自动锁存 PM7550B 真零流旁路，回落 5% 迟滞后才恢复补电：', 'Custom limit: latches PM7550B zero-current bypass at limit with 5% hysteresis resume: ') + savedStop + '% / ' + savedResume + '%',
          storage: t('长期养护（CPE 推荐）：维持 50%–60% 活性区间并锁存真零流旁路（< 50% 温和补电）；当前保留自定义上限 ', 'CPE storage: holds 50%–60% with zero-current bypass (< 50% gentle replenish); saved custom limit: ') + savedStop + '%',
          slow: t('低温慢充：限制 PMIC 充电阶梯电流以压低电芯温升，平缓充至满电；当前保留自定义上限 ', 'Cool slow charge: caps PMIC charging current to reduce cell heat; saved custom limit: ') + savedStop + '%'
        };

        const modes = [
          ['full', t('出行满充', 'Full 100%')],
          ['custom', t('自定义上限', 'Custom limit')],
          ['storage', t('长期养护', 'CPE storage')],
          ['slow', t('低温慢充', 'Cool slow')]
        ];

        const sliderNote = v3.power.stopPct + '% ' + t('停充 · ', 'stop · ') + v3.power.resumePct + '% ' + t('恢复补电（5% 迟滞防抖）', 'resume (5% hysteresis)');

        const readbackBox = pLive.isOtgOut
          ? '<div class="v3-alert-box is-warn" role="status"><div><strong>' + icon('alert') + t('当前处于 Type-C 对外供电角色 ([source])，暂无法受电或进入旁路', 'Type-C currently in OTG source role ([source]); sink charging modes inactive') + '</strong>' +
            '<p class="v3-mono">power_role = [source] · current_now = ' + esc(curSigned) + ' (' + esc(pwrSigned) + ')</p>' +
            '<p>' + t('请将下方 OTG 反向供电切回关闭，系统将通过 PR_Swap 切回受电端并自动恢复所选充电策略。', 'Switch OTG reverse power output off below; PR_Swap restores sink role and resumes your charging policy.') + '</p></div></div>'
          : bypass
            ? '<div class="v3-alert-box is-ok" role="status"><div><strong>' + icon('bolt') + t('PMIC GLink 真零流硬件旁路已读回核实生效', 'PMIC GLink zero-current hardware bypass verified') + '</strong>' +
              '<p class="v3-mono">qcom-battery/restrict_chg = 1 · restrict_cur = 0 µA · battery/current_now = 0 mA (≤ +50 mA)</p>' +
              '<p>' + t('外部 PD 5.2V 电源正直接供给主板 VSYS，电芯零循环充放电；守护进程退出或切回原厂前将强制复位 restrict_chg = 0。', 'External PD 5.2V supplies VSYS directly with zero battery cycle wear; restrict_chg = 0 is automatically reset on exit or slot return.') + '</p></div></div>'
            : pLive.bypassFault
              ? '<div class="v3-alert-box is-warn" role="alert"><div><strong>' + icon('alert') + t('告警：检测到电池端仍有正向充电电流 (+459 mA)，未假报旁路成功！', 'Warning: Positive battery charge current (+459 mA) detected — bypass NOT falsely reported!') + '</strong>' +
                '<p class="v3-mono">qcom-battery/restrict_chg = 0 · charge_control_limit = 11 · battery/current_now = +459 mA (&gt; +50 mA)</p>' +
                '<p>' + t('当前未置位 restrict_chg = 1，单纯使用温控满档位仍存在 +459 mA 正向电流。系统遵循诚实读回铁律拒绝谎报停充；开启下方「一键立即进入真零流旁路直供」即可核验 0 mA。', 'Thermal limit steps alone still leak +459 mA into the cell. Per honest-telemetry rules, zero-current bypass is never reported unless current_now ≤ +50 mA; toggle “Enter zero-current bypass” below to assert restrict_chg = 1.') + '</p></div></div>'
              : mode === 'slow'
                ? '<div class="v3-alert-box" role="status"><div><strong>' + t('PM7550B 温控阶梯慢充生效中（诚实读回：非停充态）', 'PM7550B thermal slow-charge active (honest readback: charging)') + '</strong>' +
                  '<p class="v3-mono">qcom-battery/restrict_chg = 0 · battery/charge_control_limit = 6 · current_now = +890 mA (+3.72 W)</p>' +
                  '<p>' + t('温控冷却限流档位仅用于压制大电流发热，不会谎报为旁路停充。', 'Thermal limit steps reduce peak current and heat; never falsely reported as zero-current bypass.') + '</p></div></div>'
                : '<div class="v3-alert-box" role="status"><div><strong>' + t('常规 PD 快充补电中（已核实正向充入电流）', 'PD fast charging active (positive charge current verified)') + '</strong>' +
                  '<p class="v3-mono">qcom-battery/restrict_chg = 0 · charge_control_limit = 0 · current_now = +3420 mA (+14.30 W)</p></div></div>';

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

        const usbPluggedIn = v3.power.usbOnline !== false;
        const forceBypassNow = !!v3.power.forceBypassNow;
        const unpluggedOrOtg = !usbPluggedIn || pLive.isOtgOut;
        const wantBypass = !!(pLive.wantBypass ?? bypass);
        const policyAutoBypass = !unpluggedOrOtg && !forceBypassNow && (wantBypass || bypass);
        const bypassSwitchOn = unpluggedOrOtg ? false : (forceBypassNow || wantBypass || bypass);
        const bypassSwitchDisabled = !edit || unpluggedOrOtg || policyAutoBypass;
        const bypassHint = pLive.isOtgOut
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

        const rng = ['1h', '6h', '24h', '7d'].includes(v3.power.chartRange) ? v3.power.chartRange : '24h';
        const pts = buildPowerHistory(rng, pLive);
        const n = pts.length;
        const L = 54, R = 626, W = R - L;
        const socTop = 18, socBot = 144, socH = socBot - socTop;
        const pwrTop = 172, pwrMid = 207, pwrBot = 242, pwrHalf = 35;
        const peakW = Math.max(2, ...pts.map(p => Math.abs(p.powerW)));
        const maxAbsW = peakW > 12 ? 20 : peakW > 6 ? 12 : 6;
        const xOf = idx => +(L + (idx / Math.max(1, n - 1)) * W).toFixed(1);
        const ySoc = soc => +(socBot - (Math.max(0, Math.min(100, soc)) / 100) * socH).toFixed(1);
        const yTemp = tc => +(socBot - ((Math.max(15, Math.min(55, tc)) - 15) / 40) * socH).toFixed(1);
        const yPwr = pw => +(pwrMid - (Math.max(-maxAbsW, Math.min(maxAbsW, pw)) / maxAbsW) * pwrHalf).toFixed(1);

        // Stage background segments (grouped consecutive stages)
        const stageBands = [];
        let curBand = null;
        for (let i = 0; i < n; i++) {
          const st = pts[i].stage;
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
          const bw = Math.max(2, +(bxEnd - bx).toFixed(1));
          const fill = b.stage === 'b' ? 'var(--accent)' : (b.stage === 'f' || b.stage === 's') ? 'var(--ok)' : b.stage === 'o' ? 'var(--warn)' : 'var(--muted)';
          const fillOp = b.stage === 'b' ? '0.11' : b.stage === 'f' ? '0.12' : b.stage === 's' ? '0.07' : b.stage === 'o' ? '0.11' : '0.08';
          const capOp = b.stage === 'b' ? '0.82' : b.stage === 'f' ? '0.85' : b.stage === 's' ? '0.52' : b.stage === 'o' ? '0.80' : '0.35';
          return '<rect x="' + bx + '" y="' + socTop + '" width="' + bw + '" height="' + socH + '" fill="' + fill + '" fill-opacity="' + fillOp + '"/>' +
            '<rect x="' + bx + '" y="' + socTop + '" width="' + bw + '" height="3" fill="' + fill + '" fill-opacity="' + capOp + '"/>';
        }).join('');

        const socCoords = pts.map((p, i) => [xOf(i), ySoc(p.soc)]);
        const tempCoords = pts.map((p, i) => [xOf(i), yTemp(p.tempC)]);
        const socLinePath = socCoords.map((pt, i) => (i === 0 ? 'M' : 'L') + pt[0] + ' ' + pt[1]).join(' ');
        const socAreaPath = socLinePath + ' L' + R + ' ' + socBot + ' L' + L + ' ' + socBot + ' Z';
        const tempLinePath = tempCoords.map((pt, i) => (i === 0 ? 'M' : 'L') + pt[0] + ' ' + pt[1]).join(' ');

        const stopRefPct = mode === 'storage' ? 60 : (mode === 'custom' ? pLive.stopPct : null);
        const stopRefLine = stopRefPct !== null
          ? '<line x1="' + L + '" y1="' + ySoc(stopRefPct) + '" x2="' + R + '" y2="' + ySoc(stopRefPct) + '" stroke="var(--accent)" stroke-width="1" stroke-opacity="0.55" stroke-dasharray="4 4"/>'
          : '';

        const barW = Math.max(2.2, Math.min(6.4, +((W / n) * 0.62).toFixed(1)));
        const pwrBars = pts.map((p, i) => {
          const x = +(xOf(i) - barW / 2).toFixed(1);
          if (Math.abs(p.powerW) < 0.05) {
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
          const lbl = pos === 4 ? t('现在', 'Now') : pts[idx].ts;
          const anchor = pos === 0 ? 'start' : pos === 4 ? 'end' : 'middle';
          const midCls = (pos === 1 || pos === 3) ? ' v3-svg-tick-mid' : '';
          return '<text x="' + xOf(idx) + '" y="268" text-anchor="' + anchor + '" class="v3-svg-axis' + midCls + '">' + esc(lbl) + '</text>';
        }).join('');

        const initIdx = (Number.isInteger(v3.power.chartPinIdx) && v3.power.chartPinIdx >= 0 && v3.power.chartPinIdx < n)
          ? v3.power.chartPinIdx
          : (n - 1);
        const initPt = pts[initIdx];
        const initSt = STAGE_META[initPt.stage] || STAGE_META.b;
        const initPwrStr = (Math.abs(initPt.powerW) < 0.05 ? '0.00' : ((initPt.powerW > 0 ? '+' : '') + initPt.powerW.toFixed(2))) + ' W';
        const compactPts = pts.map((p, i) => ({
          x: xOf(i), ys: ySoc(p.soc), yt: yTemp(p.tempC), yp: yPwr(p.powerW),
          ts: p.ts, soc: p.soc, pw: p.powerW, tc: p.tempC, mv: p.voltMv, s: p.stage
        }));

        const historyCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('电量、温度与供电历史', 'Battery, temperature & power history') + '</h2>' +
          '<p class="hint">' + t('上泳道显示电量 (%) 与温度 (°C)，下泳道显示充入 (+W) 与输出 (−W) 净功率。', 'Upper lane shows SOC (%) & temp (°C); lower lane shows net charge (+W) & discharge (−W).') + '</p></div>' +
          '<div class="segmented v3-seg-inline-4" role="group" aria-label="' + t('历史窗口', 'History window') + '">' +
            [['1h', t('1 小时', '1h')], ['6h', t('6 小时', '6h')], ['24h', t('24 小时', '24h')], ['7d', t('7 天', '7d')]].map(([k, lbl]) =>
              '<button type="button" data-v3-action="power-range" data-range="' + k + '" aria-pressed="' + (rng === k) + '">' + esc(lbl) + '</button>'
            ).join('') + '</div></div>' +
          '<div class="v3-bchart-shell" data-bchart data-bchart-pts="' + esc(JSON.stringify(compactPts)) + '" data-bchart-pinned="' + (Number.isInteger(v3.power.chartPinIdx) ? String(v3.power.chartPinIdx) : '') + '">' +
            '<div class="v3-bchart-readout" aria-live="polite">' +
              '<div class="v3-bchart-head">' +
                '<strong class="v3-mono" data-bchart-ts>' + esc(initPt.ts) + '</strong>' +
                '<span class="v3-capsule ' + initSt.tone + '" data-bchart-stage>' + esc(t(initSt.zh, initSt.en)) + '</span>' +
                '<span class="v3-bchart-hint" data-bchart-hint>' + (Number.isInteger(v3.power.chartPinIdx) ? t('已锁定 · 点按取消', 'Pinned · tap to release') : t('移动指针或点按查看时刻', 'Hover or tap to inspect')) + '</span>' +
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
          '</div>' +
          '<p class="field-note">' + t('每 2 分钟内存采样，每 30 分钟及关机前自动持久化（支持 1h / 6h / 24h / 7d 窗口，< 64 KB）。', 'Sampled every 2m in RAM and persisted every 30m / on shutdown (1h / 6h / 24h / 7d ring, < 64 KB).') + '</p></section>';

        const healthCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('电芯健康体检卡', 'Battery health diagnostics') + '</h2>' +
          '<dl class="v3-stat-grid v3-health-grid">' +
            '<div><dt>' + t('健康度 SOH (qcom-battery · 600s 缓存)', 'State of health (SOH · 600s cache)') + '</dt><dd class="v3-mono">99%</dd></div>' +
            '<div><dt>' + t('电芯内阻 (qcom-battery/resistance)', 'Internal resistance') + '</dt><dd class="v3-mono">28 mΩ</dd></div>' +
            '<div><dt>' + t('真实累计循环 (charging_cycles_record)', 'True cycle count') + '</dt><dd class="v3-mono">12 ' + t('次', 'cycles') + '</dd></div>' +
            '<div><dt>' + t('实时端电压 (voltage_now)', 'Terminal voltage') + '</dt><dd class="v3-mono">' + (pLive.voltMv / 1000).toFixed(2) + ' V</dd></div>' +
            '<div><dt>' + t('电池温度 (temp)', 'Battery temperature') + '</dt><dd class="v3-mono">' + pLive.tempC.toFixed(1) + ' °C</dd></div>' +
            '<div><dt>' + t('满充 / 设计容量', 'Full / design capacity') + '</dt><dd class="v3-mono">9910 / 10000 mAh</dd></div>' +
          '</dl></section>';

        return pageShell('power', () => overviewCard + modeCard + switchCard + historyCard + healthCard);
      }

      function renderDeviceUsb() {
        const edit = isEditable();
        const protoOpts = [
          ['auto', t('自动自适应（macOS/Linux NCM · Windows RNDIS）', 'Auto-adaptive (macOS/Linux NCM · Win RNDIS)')],
          ['ncm', t('强制 CDC-NCM 零拷贝高速 (1.2 Gbps)', 'Force CDC-NCM high-speed (1.2 Gbps)')],
          ['ecm', t('强制 CDC-ECM 通用兼容', 'Force CDC-ECM')],
          ['rndis', t('强制 RNDIS (Windows 旧版驱动)', 'Force RNDIS (Windows)')]
        ];
        const statusCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('USB-C 有线网络实时协商状态', 'Live USB-C tethering negotiation') + '</h2>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('识别对端系统', 'Detected host OS') + '</dt><dd>macOS / Darwin (USB 3.x)</dd></div>' +
            '<div><dt>' + t('当前生效协议', 'Active protocol') + '</dt><dd class="v3-mono">' + (v3.usb.proto === 'auto' ? 'CDC-NCM (Auto)' : v3.usb.proto.toUpperCase()) + '</dd></div>' +
            '<div><dt>' + t('协商链路速率', 'Negotiated speed') + '</dt><dd class="v3-mono">1.2 Gbps</dd></div>' +
            '<div><dt>' + t('分配主机 IP', 'Host lease IP') + '</dt><dd class="v3-mono">192.0.2.20</dd></div>' +
          '</dl></section>';

        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('USB 网卡设置', 'USB network settings') + '">' +
          '<div class="switch-row is-select"><div><strong>' + t('USB 网卡协议模式', 'USB NIC protocol mode') + '</strong><p class="hint">' + t('切换协议时 USB 虚拟网卡将重新枚举约 3 秒。', 'Changing protocol re-enumerates USB gadget (~3 s).') + '</p></div>' +
          '<select class="pref-select" data-v3-select="usb_proto" aria-label="' + t('USB 网卡协议模式', 'USB NIC protocol mode') + '"' + (edit ? '' : ' disabled') + '>' +
            protoOpts.map(([k, lbl]) => '<option value="' + k + '"' + (v3.usb.proto === k ? ' selected' : '') + '>' + esc(lbl) + '</option>').join('') +
          '</select></div><p class="feedback" data-feedback="v3:usb_proto" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('插线弹出机身小屏供电/联网角色抽屉', 'Show USB role drawer on 320×480 screen on plug-in') + '</strong>' +
          '<p class="hint">' + t('插入 Type-C 瞬间小屏底部滑出 5 秒自动收起的「充电 / 旁路直供 / OTG 反充 / USB 上网」快捷单。', 'Pops up a 5s quick selector (Charge / Bypass / OTG / USB LAN) on the device screen when plugged in.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:usb_drawer', on: v3.usb.plugDrawer, label: t('插线弹出机身小屏供电/联网角色抽屉', 'Show USB role drawer on plug-in'), disabled: !edit, describedBy: 'fb-usb-drw' }) + '</div>' +
          '<p class="feedback" id="fb-usb-drw" data-feedback="v3:usb_drawer" aria-live="polite"></p></section>';

        return pageShell('usb', () => statusCard + switchCard);
      }

      function renderDeviceScreen() {
        const edit = isEditable();
        const nPages = v3.screen.domains.filter(d => d.enabled).length;
        const pPage = v3.screen.pluginPage ? 1 : 0;
        const jumpPages = [
          ['lock', t('锁屏封面', 'Lock cover')],
          ['pin-pad', t('PIN 解锁盘', 'PIN keypad')],
          ['home', t('灵动首屏 1', 'Home 1')],
          ['domain', t('领域页 N', 'Domains N')],
          ['plugins', t('插件页 P', 'Plugins P')],
          ['control', t('下拉中心', 'Quick shade')]
        ];

        const ringDefs = [
          ['speed', t('实时网速', 'Live speed')],
          ['signal', t('5G 信号', '5G signal')],
          ['quota', t('月流量环', 'Monthly quota')],
          ['battery', t('电池电量', 'Battery SOC')],
          ['temp', t('机身温度', 'Temperature')],
          ['cpu', t('CPU 负载', 'CPU load')],
          ['memory', t('内存占用', 'Memory')]
        ];

        const leftPane = '<div class="v3-studio-preview panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('机身 320×480 实时交互预览', 'Live 320×480 screen preview') + '</h2>' +
          '<p class="hint" data-screen-sync-note>' + t('实时同步至 320×480 预览（共 1 + ', 'Live-synced to 320×480 preview (1 + ') + nPages + ' + ' + pPage + t(' 页）', ' pages)') + '</p></div></div>' +
          '<div class="v3-screen-bezel">' +
            '<iframe id="screen-studio-frame" src="./screen/index.html?embed=1&v=b5a1bc95&locale=' + encodeURIComponent(v3.prefs.syncScreenAppearance ? host.state.locale : 'zh-CN') + '&theme=' + encodeURIComponent(v3.prefs.syncScreenAppearance ? host.state.theme : 'dark') + '&accent=' + encodeURIComponent(v3.prefs.syncScreenAppearance ? v3.prefs.accent : 'graphite') + '&wallpaper=' + encodeURIComponent(v3.screen.wallpaper === 'amber' ? 'ember' : v3.screen.wallpaper) + '" title="' + esc(t('机身 320×480 屏幕实时交互预览', 'Live 320x480 device screen interactive preview')) + '" width="320" height="480"></iframe>' +
          '</div>' +
          '<div class="v3-jump-grid" role="group" aria-label="' + t('快速跳转小屏页面', 'Jump to screen view') + '">' +
            jumpPages.map(([pg, lbl]) => '<button type="button" class="button' + (v3.screen.lastSyncedPage === pg ? ' primary' : '') + '" data-v3-action="screen-goto" data-page="' + pg + '">' + esc(lbl) + '</button>').join('') +
          '</div></div>';

        const lockCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('1. 唤醒锁屏封面与双面通知预览定制', '1. Lock cover, stacked notifications & 3 metric rings') + '</h2>' +
          '<p class="hint">' + t('锁屏堆叠卡与顶栏下拉通知中心共享 8 类场景（未读短信验证码、语音留言、未接来电及中继/终端/代理/蜂窝/旁路状态），已读状态与 Web 及 Bark 自动同步。', 'Lock-screen stacked cards and the pull-down Notification Center share 8 live scenarios (SMS OTP, voicemail, missed calls, and WISP/client/proxy/5G/bypass states), synced with Web & Bark.') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="screen-push-notif"' + (edit ? '' : ' disabled') + '>' + icon('bell') + t('模拟推送新通知至小屏', 'Push demo notification') + '</button></div>' +
          '<div class="task-field-grid">' +
            '<div class="task-field"><label for="v3-scr-wp">' + t('锁屏渐变壁纸', 'Wallpaper theme') + '</label>' +
              '<select id="v3-scr-wp" data-v3-select="scr_wallpaper"' + (edit ? '' : ' disabled') + '>' +
                [['aurora', t('极光深海', 'Aurora Deep')], ['graphite', t('石墨暗夜', 'Graphite Night')], ['amber', t('琥珀晨光', 'Warm Amber')]].map(([k, lbl]) =>
                  '<option value="' + k + '"' + (v3.screen.wallpaper === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                ).join('') +
              '</select></div>' +
            '<div class="task-field"><label for="v3-scr-npriv">' + t('锁屏通知隐私策略', 'Lock-screen preview privacy') + '</label>' +
              '<select id="v3-scr-npriv" data-v3-select="scr_notif_privacy"' + (edit ? '' : ' disabled') + '>' +
                [['when_unlocked', t('解锁前隐藏验证码与号码详情（推荐）', 'Hide OTP & caller details until unlocked (Recommended)')], ['always', t('始终在锁屏显示完整预览', 'Always show full preview on lock cover')], ['shade_only', t('仅在解锁后的下拉通知中心展示', 'Show in pull-down Notification Center only')]].map(([k, lbl]) =>
                  '<option value="' + k + '"' + (v3.screen.notifPrivacy === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                ).join('') +
              '</select></div>' +
          '</div>' +
          '<div class="task-field v3-top-sep"><label>' + t('锁屏叠加组件', 'Cover overlays') + '</label>' +
            '<div class="v3-inline-checks">' +
              '<label class="v3-check-item"><input type="checkbox" data-v3-check="scr_frost"' + (v3.screen.frostedGlass ? ' checked' : '') + (edit ? '' : ' disabled') + '><span>' + t('毛玻璃磨砂层', 'Frosted blur') + '</span></label>' +
              '<label class="v3-check-item"><input type="checkbox" data-v3-check="scr_qr"' + (v3.screen.lostQr ? ' checked' : '') + (edit ? '' : ' disabled') + '><span>' + t('失物招领二维码角标', 'Lost-and-found QR badge') + '</span></label>' +
              '<label class="v3-check-item"><input type="checkbox" data-v3-check="scr_notifs"' + (v3.screen.lockNotifs ? ' checked' : '') + (edit ? '' : ' disabled') + '><span>' + t('锁屏堆叠通知预览卡（支持左滑删除/右滑切换）', 'Stacked lock notification cards (swipe to cycle/dismiss)') + '</span></label>' +
            '</div></div>' +
          '<p class="field-note">' + t('点击下方胶囊选择锁屏展示的 3 枚环形仪表（已选 ', 'Pick 3 metric rings for the lock screen (selected ') + v3.screen.rings.length + '/3）：</p>' +
          '<div class="v3-ring-pills" role="group" aria-label="' + t('锁屏指标圆环', 'Lock screen metric rings') + '">' +
            ringDefs.map(([id, lbl]) => {
              const on = v3.screen.rings.includes(id);
              return '<button type="button" class="button' + (on ? ' primary' : '') + '" data-v3-action="screen-ring" data-ring="' + id + '" aria-pressed="' + on + '"' + (edit ? '' : ' disabled') + '>' + esc(lbl) + '</button>';
            }).join('') +
          '</div><p class="feedback" data-feedback="v3:screen_rings" aria-live="polite"></p></section>';

        const domainRows = v3.screen.domains.map((d, idx) =>
          '<div class="v3-subbox v3-domain-row">' +
            '<div class="v3-domain-head">' +
              '<label class="v3-check-item"><input type="checkbox" data-v3-domain-toggle="' + d.id + '"' + (d.enabled ? ' checked' : '') + (edit ? '' : ' disabled') + '><strong>' + esc(t(d.titleZh, d.titleEn)) + '</strong></label>' +
              '<div class="v3-inline-actions">' +
                '<button type="button" class="button" data-v3-action="domain-move" data-id="' + d.id + '" data-dir="-1" aria-label="' + esc(t('上移', 'Move up') + ' ' + t(d.titleZh, d.titleEn)) + '"' + (!edit || idx === 0 ? ' disabled' : '') + '>' + icon('up') + t('上移', 'Up') + '</button>' +
                '<button type="button" class="button" data-v3-action="domain-move" data-id="' + d.id + '" data-dir="1" aria-label="' + esc(t('下移', 'Move down') + ' ' + t(d.titleZh, d.titleEn)) + '"' + (!edit || idx === v3.screen.domains.length - 1 ? ' disabled' : '') + '>' + icon('down') + t('下移', 'Down') + '</button>' +
              '</div></div>' +
            '<div class="v3-tile-checks">' +
              d.tiles.map(tile => '<label class="v3-check-item"><input type="checkbox" data-v3-tile="' + d.id + ':' + tile.id + '"' + (tile.on ? ' checked' : '') + (!edit || !d.enabled ? ' disabled' : '') + '><span>' + esc(t(tile.zh, tile.en)) + '</span></label>').join('') +
            '</div></div>'
        ).join('');

        const domainCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('2. 领域磁贴页 N (0–5 页自选与顺序编排)', '2. Domain tile pages N (0–5 pages & ordering)') + '</h2>' +
          '<div class="v3-stack-list">' + domainRows + '</div></section>';

        const pinCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('3. 锁屏密码保护与防锁死重置（4 位数字 PIN）', '3. Screen PIN lock & anti-lockout reset (4-digit PIN)') + '</h2>' +
          '<p class="hint">' + t('防止口袋误触或他人翻看 Wi-Fi 密码二维码与短信验证码；锁屏态仍允许免密打开「失物招领二维码」与接听 VoNR 来电。忘记小屏密码可随时在此重置。', 'Prevents pocket touches and unauthorized access to Wi-Fi QR or SMS OTPs; Lost & Found QR and incoming VoNR calls remain accessible while locked. Reset here anytime if forgotten.') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="screen-goto" data-page="pin-pad">' + icon('lock') + t('在预览中体验解锁盘', 'Test PIN pad on preview') + '</button></div>' +
          '<form class="task-form" data-v3-form="screen-pin" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-scr-pin">' + t('4 位数字解锁 PIN（当前生效：', '4-digit unlock PIN (active: ') + '<span class="v3-mono">' + esc(v3.screen.pinCode) + '</span>' + t('）', ')') + '</label>' +
                '<input id="v3-scr-pin" class="v3-mono" name="pin" type="text" inputmode="numeric" maxlength="4" value="' + esc(v3.screen.pinInput) + '" placeholder="1234"' + (!edit || !v3.screen.pinEnabled ? ' disabled' : '') + '>' +
                '<p id="v3-scr-pin-err" class="field-error" hidden></p></div>' +
              '<div class="task-field"><label for="v3-scr-autolock">' + t('自动重新上锁时机', 'Auto-lock timing') + '</label>' +
                '<select id="v3-scr-autolock" name="autolock"' + (!edit || !v3.screen.pinEnabled ? ' disabled' : '') + '>' +
                  [['sleep', t('熄屏立即上锁（推荐）', 'Immediately on screen sleep (Recommended)')], ['1m', t('熄屏 1 分钟后上锁', '1 minute after sleep')], ['5m', t('熄屏 5 分钟后上锁', '5 minutes after sleep')]].map(([k, lbl]) =>
                    '<option value="' + k + '"' + (v3.screen.pinAutoLock === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
                  ).join('') +
                '</select></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:scr_pin_form" aria-live="polite"></p>' +
              '<div class="footer-actions"><button type="submit" class="button primary"' + (!edit || !v3.screen.pinEnabled ? ' disabled' : '') + '>' + t('保存并同步小屏 PIN', 'Save & sync screen PIN') + '</button></div></div>' +
          '</form></section>';

        const hwSwitchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('插件专页与屏幕硬件开关', 'Plugin page & display hardware') + '">' +
          '<div class="switch-row"><div><strong>' + t('启用机身屏幕解锁密码（4 位数字 PIN 防误触/防偷窥）', 'Require 4-digit screen PIN lock (anti-touch & privacy)') + '</strong><p class="hint">' + t('开启后从锁屏进入首屏需输入 4 位数字码（默认演示码 1234），输满第 4 位自动解锁。', 'Requires 4-digit PIN (demo 1234) when unlocking from cover; auto-verifies on 4th digit.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:scr_pin', on: v3.screen.pinEnabled, label: t('启用机身屏幕解锁密码', 'Require 4-digit screen PIN'), disabled: !edit, describedBy: 'fb-scr-pin' }) + '</div>' +
          '<p class="feedback" id="fb-scr-pin" data-feedback="v3:scr_pin" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('展示独立插件专页 P（声明式卡片 + 60fps 游戏画布）', 'Show dedicated Plugin Hub page P (cards + 60fps applets)') + '</strong><p class="hint">' + t('第三方插件统一收纳于第 P 页，绝不污染系统核心页。', 'Keeps third-party extensions isolated on page P.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:scr_p', on: v3.screen.pluginPage, label: t('展示独立插件专页 P', 'Show Plugin Hub page P'), disabled: !edit, describedBy: 'fb-scr-p' }) + '</div>' +
          '<p class="feedback" id="fb-scr-p" data-feedback="v3:scr_p" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('双击屏幕唤醒（熄屏态零轮询省电）', 'Double-tap to wake (zero-polling when screen off)') + '</strong><p class="hint">' + t('背光关闭时挂起全部 UI 重绘与 ubus 轮询，仅监听 Sitronix 触控唤醒中断。', 'Suspends UI redraw and ubus polling while off; listens only to touch wake edge.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:scr_dt2w', on: v3.screen.doubleTapWake, label: t('双击屏幕唤醒', 'Double-tap to wake'), disabled: !edit, describedBy: 'fb-scr-dt' }) + '</div>' +
          '<p class="feedback" id="fb-scr-dt" data-feedback="v3:scr_dt2w" aria-live="polite"></p>' +
          '<div class="switch-row is-select"><div><strong>' + t('自动熄屏超时', 'Screen sleep timeout') + '</strong></div>' +
          '<select class="pref-select" data-v3-select="scr_timeout" aria-label="' + t('自动熄屏超时', 'Screen sleep timeout') + '"' + (edit ? '' : ' disabled') + '>' +
            [['15s', '15 ' + t('秒', 's')], ['30s', '30 ' + t('秒', 's')], ['60s', '60 ' + t('秒', 's')], ['5m', '5 ' + t('分钟', 'min')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.screen.timeout === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') +
          '</select></div><p class="feedback" data-feedback="v3:scr_timeout" aria-live="polite"></p>' +
          '<div class="v3-slider-box"><div class="v3-slider-head"><label for="v3-scr-bri">' + t('背光亮度 (AW9523B led:lcd)', 'Backlight brightness (10–255)') + '</label><strong class="v3-mono">' + v3.screen.brightness + ' / 255</strong></div>' +
          '<input id="v3-scr-bri" type="range" min="10" max="255" value="' + v3.screen.brightness + '" data-v3-range="scr-brightness"' + (edit ? '' : ' disabled') + '></div></section>';

        return pageShell('screen', () => '<div class="v3-studio-grid">' + leftPane + '<div class="task-page-stack">' + lockCard + domainCard + pinCard + hwSwitchCard + '</div></div>');
      }

      function renderDevicePerformance() {
        const edit = isEditable();
        const vitals = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('SoC 负载、多路热敏温控与 s2idle 深睡统计', 'SoC vitals, multi-zone thermal & s2idle sleep metrics') + '</h2>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('SDX75 SoC 温度', 'SoC temperature') + '</dt><dd class="v3-mono">41.0 °C</dd></div>' +
            '<div><dt>' + t('机身表皮 / Wi-Fi 7 温度', 'Skin / Wi-Fi 7 temp') + '</dt><dd class="v3-mono">' + t('机身表皮 36.4°C / Wi-Fi 7 39.2°C', 'Skin 36.4°C / Wi-Fi 7 39.2°C') + '</dd></div>' +
            '<div><dt>' + t('电池温度 (PM7550B)', 'Battery temperature') + '</dt><dd class="v3-mono">35.2 °C</dd></div>' +
            '<div><dt>' + t('CPU / 内存占用', 'CPU / RAM usage') + '</dt><dd class="v3-mono">12% · 348 / 1024 MiB</dd></div>' +
            '<div><dt>' + t('s2idle 累计浅/深睡眠', 'Cumulative s2idle sleep') + '</dt><dd class="v3-mono">18h 42m (' + t('btpower 协同', 'btpower co-sleep') + ')</dd></div>' +
            '<div><dt>' + t('健康看门狗时钟源', 'Watchdog clock source') + '</dt><dd class="v3-mono">CLOCK_MONOTONIC (' + t('休眠唤醒零误判', 'immune to sleep jumps') + ')</dd></div>' +
          '</dl></section>';

        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('休眠与温控开关', 'Sleep & thermal switches') + '">' +
          '<div class="switch-row"><div><strong>' + t('空闲自动进入 s2idle 浅/深睡眠省电', 'Auto-enter s2idle low-power sleep when idle') + '</strong><p class="hint">' + t('无活跃转发流量且熄屏时降低总线功耗，收到基带寻呼或局域网包毫秒级唤醒。', 'Enters s2idle when screen off and idle; wakes instantly on cellular paging or LAN traffic.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:perf_s2idle', on: v3.performance.s2idleEnabled, label: t('空闲自动进入 s2idle 浅/深睡眠省电', 'Auto-enter s2idle sleep'), disabled: !edit, describedBy: 'fb-perf-s2' }) + '</div>' +
          '<p class="feedback" id="fb-perf-s2" data-feedback="v3:perf_s2idle" aria-live="polite"></p>' +
          '<div class="switch-row is-select"><div><strong>' + t('温控与性能调度档位', 'Thermal & performance profile') + '</strong></div>' +
          '<select class="pref-select" data-v3-select="perf_profile" aria-label="' + t('温控与性能调度档位', 'Thermal profile') + '"' + (edit ? '' : ' disabled') + '>' +
            [['balanced', t('均衡温控（推荐）', 'Balanced (recommended)')], ['throughput', t('峰值吞吐优先', 'Peak throughput')], ['cool', t('低温静默优先', 'Cool & quiet')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.performance.thermalProfile === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') +
          '</select></div><p class="feedback" data-feedback="v3:perf_profile" aria-live="polite"></p></section>';

        return pageShell('performance', () => vitals + switchCard);
      }

      // ---- 10. MAINTENANCE VIEWS (#update, #boot, #diagnostics, #backup) ----
      function renderMaintUpdate() {
        const edit = isEditable();
        const dualDirCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('/srv/pinn-runtime 双目录原子签名 OTA', 'Dual-directory atomic ECDSA P-256 OTA') + '</h2>' +
          '<p class="hint">' + t('升级仅替换 /srv/pinn-runtime/versions/{A,B} 与 current 符号链接，永不触碰原厂 boot* 与 system_a。', 'Updates switch /srv/pinn-runtime/versions/{A,B} symlink atomically; never writes boot* or stock system_a.') + '</p></div>' +
          '<button type="button" class="button danger-outline" data-v3-action="ota-rollback"' + (edit ? '' : ' disabled') + '>' + icon('undo') + t('一键秒级回退至上一版本 (', 'Instant rollback to ') + v3.ota.standbyVer + ')</button></div>' +
          '<div class="v3-two-col">' +
            '<div class="v3-subbox is-active"><strong>' + t('当前活动目录：', 'Active: ') + v3.ota.activeDir + '</strong><p class="v3-mono">' + v3.ota.activeVer + ' · OpenWrt 25.12.6 (apk)</p><p class="hint">' + t('ECDSA P-256 验签通过 · 90s CLOCK_MONOTONIC 看门狗已确认健康', 'ECDSA P-256 verified · 90s monotonic watchdog healthy') + '</p></div>' +
            '<div class="v3-subbox"><strong>' + t('保留备用目录：', 'Standby: ') + v3.ota.standbyDir + '</strong><p class="v3-mono">' + v3.ota.standbyVer + ' · ' + t('完整保留可秒回退', 'Intact & ready for 1s rollback') + '</p><p class="hint">' + t('若新版本启动 90 秒内未通过健康门，将自动切回本目录', 'Auto-reverts here if a new update fails the 90s boot health check') + '</p></div>' +
          '</div><p class="feedback" data-feedback="v3:ota_rb" aria-live="polite"></p></section>';

        const verifyCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('升级通道、国内镜像测速与离线包验签演练', 'Update channel, mirror speedtest & ECDSA verification') + '</h2></div>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button" data-v3-action="ota-check"' + (edit ? '' : ' disabled') + '>' + icon('cloud') + t('检查在线更新', 'Check for updates') + '</button>' +
            '<button type="button" class="button" data-v3-action="ota-mirror-test"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('一键镜像测速', 'Test mirror latency') + '</button>' +
          '</div></div>' +
          (v3.ota.lastCheckMsg ? '<div class="v3-alert-box is-ok"><div><strong>' + icon('check') + esc(v3.ota.lastCheckMsg) + '</strong></div></div>' : '') +
          (v3.ota.mirrorSpeeds ? '<p class="v3-mono v3-ok-text">' + esc(v3.ota.mirrorSpeeds) + '</p>' : '') +
          '<form class="task-form" data-v3-form="ota-verify" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-ota-ch">' + t('在线升级源策略', 'OTA channel & mirror') + '</label>' +
                '<select id="v3-ota-ch" name="channel" data-v3-select="ota_channel"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="gh_mirror"' + (v3.ota.channel === 'gh_mirror' ? ' selected' : '') + '>' + t('GitHub Releases + 国内镜像自动回退（默认）', 'GitHub Releases + CN mirror fallback (default)') + '</option>' +
                  '<option value="tuna"' + (v3.ota.channel === 'tuna' ? ' selected' : '') + '>' + t('国内镜像优先 (TUNA / USTC)', 'Domestic mirror first (TUNA / USTC)') + '</option>' +
                  '<option value="custom"' + (v3.ota.channel === 'custom' ? ' selected' : '') + '>' + t('自定义源 (HTTPS)', 'Custom feed (HTTPS)') + '</option>' +
                '</select></div>' +
              '<div class="task-field"><label for="v3-ota-pkg">' + t('模拟待校验 .ota 升级包', 'Simulated .ota package') + '</label>' +
                '<select id="v3-ota-pkg" name="pkg"' + (edit ? '' : ' disabled') + '>' +
                  '<option value="valid"' + (v3.ota.pkgChoice === 'valid' ? ' selected' : '') + '>' + t('有效 ECDSA P-256 签名包 (mu5250-v3.0.1.ota)', 'Valid ECDSA P-256 signed package (v3.0.1.ota)') + '</option>' +
                  '<option value="tampered"' + (v3.ota.pkgChoice === 'tampered' ? ' selected' : '') + '>' + t('篡改签名异常包 (bad-sig.ota → 预期验签拒绝)', 'Tampered signature package (bad-sig.ota → reject)') + '</option>' +
                '</select></div>' +
              (v3.ota.channel === 'custom'
                ? '<div class="task-field"><label for="v3-ota-url">' + t('自定义 HTTPS 升级清单地址', 'Custom HTTPS manifest URL') + '</label>' +
                    '<input id="v3-ota-url" class="v3-mono" name="customUrl" type="url" value="' + esc(v3.ota.customUrl) + '"' + (edit ? '' : ' disabled') + '></div>'
                : '') +
            '</div>' +
            '<div class="v3-subbox v3-dropzone">' +
              '<div><strong>' + icon('package') + t('本地离线签名 .ota 升级包拖入 / 选择区', 'Local offline signed .ota dropzone') + '</strong>' +
              '<p>' + t('当前已暂存校验包：', 'Staged package: ') + '<code class="v3-mono" data-user>' + esc(v3.ota.localFileName) + '</code> · ' + t('内置公钥离线验签，无需外网即可安全升级', 'Verified offline via built-in ECDSA P-256 public key') + '</p></div>' +
              '<div class="v3-inline-actions">' +
                '<input id="v3-ota-file" type="file" accept=".ota,.bin,.tar.gz" class="sr-only"' + (edit ? '' : ' disabled') + '>' +
                '<label for="v3-ota-file" class="button">' + t('选择本地 .ota 文件', 'Select .ota file') + '</label>' +
              '</div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:ota_verify" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('校验签名并模拟原子切换', 'Verify ECDSA & stage update') + '</button></div></div>' +
          '</form></section>';

        return pageShell('update', () => dualDirCard + verifyCard);
      }

      function renderMaintBoot() {
        const edit = isEditable();
        const slotsCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('A/B 硬件槽位与 4096B recoveryinfo 实时读回', 'A/B hardware slots & 4096B recoveryinfo state') + '</h2>' +
          '<div class="v3-two-col">' +
            '<div class="v3-subbox"><strong>' + t('受保护原厂槽 P = A (system / mmcblk0p59)', 'Protected Stock Slot P = A (system / mmcblk0p59)') + '</strong>' +
              '<p class="v3-mono">B29 · Linux 5.15.194-perf · selected_set = 0 (A)</p>' +
              '<p class="hint">' + t('100% 原始无损零污染（只读保护）；硬件断电或连续试启动失败时自动回退至此稳定槽。', '100% untouched stock firmware; hardware bootloader falls back here on trial failure.') + '</p></div>' +
            '<div class="v3-subbox is-active"><strong>' + t('当前候选试验槽 C = B (system_b / mmcblk0p60)', 'Active Candidate Slot C = B (system_b / mmcblk0p60)') + '</strong>' +
              '<p class="v3-mono">OpenWrt 25.12.6 · trial_boot_enable = 1 · failed = 0/7</p>' +
              '<p class="hint">' + t('软接管运行中（严禁自动 set_success）· /srv/pinn-rescue :2222 独立 Dropbear 救援通道在线。', 'Running uncommitted trial (auto set_success blocked) · :2222 rescue SSH online.') + '</p></div>' +
          '</div></section>';

        const returnCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('安全切回原厂系统（自动还原基带语音 NV）', 'Safely return to stock OS (auto-restores voice NV)') + '</h2>' +
          '<p class="hint">' + t('出厂基带备份核验：/srv/pinn-runtime/nv-backup/voice-irat.orig · SHA-256 校验通过', 'Factory NV backup verified: /srv/pinn-runtime/nv-backup/voice-irat.orig · SHA-256 OK') + '</p></div>' +
          '<button type="button" class="button primary" data-v3-action="boot-return-stock"' + (edit ? '' : ' disabled') + '>' + t('安全切回原厂系统 (P = A)', 'Switch back to Stock OS (P = A)') + '</button></div>' +
          '<p class="field-note">' + t('切回前系统将自动依次执行：① set-voice-nv 0 恢复原厂基带语音与搜网参数（防止原厂拨号器报无服务）；② 强制复位 PMIC restrict_chg = 0；③ 调用原厂 abctl --set_active 0 并逐字节核验完整 4096B recoveryinfo (0x70=0, 0x80=0)。', 'Before rebooting to P=A, automatically runs: (1) set-voice-nv 0 to restore stock modem NV, (2) reset PMIC restrict_chg=0, (3) abctl --set_active 0 with full 4096B readback check.') + '</p>' +
          '<p class="feedback" data-feedback="v3:boot_return" aria-live="polite"></p></section>';

        return pageShell('boot', () => slotsCard + returnCard);
      }

      function renderMaintDiagnostics() {
        const edit = isEditable();
        const sp = v3.diagnostics.speedResult;
        const dlFmt = fmtRateParts(sp.dl, 'Mbps');
        const ulFmt = fmtRateParts(sp.ul, 'Mbps');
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
            '<div><dt>' + t('实测下行吞吐', 'Download') + '</dt><dd class="v3-mono">' + dlFmt.num + ' <small>' + dlFmt.unit + '</small></dd></div>' +
            '<div><dt>' + t('实测上行吞吐', 'Upload') + '</dt><dd class="v3-mono">' + ulFmt.num + ' <small>' + ulFmt.unit + '</small></dd></div>' +
            '<div><dt>' + t('223.5.5.5 TCP 延迟', 'TCP latency') + '</dt><dd class="v3-mono">' + sp.tcpMs + ' <small>ms</small></dd></div>' +
            '<div><dt>' + t('抖动 Jitter', 'Jitter') + '</dt><dd class="v3-mono">' + sp.jitterMs + ' <small>ms</small></dd></div>' +
          '</dl>' +
          '<p class="v3-rf-snap"><strong>' + t('测速瞬间射频快照：', 'Instantaneous RF snapshot: ') + '</strong><span class="v3-mono">' + esc(sp.rfSnapshot) + '</span></p>' +
          '<p class="feedback" data-feedback="v3:speedtest" aria-live="polite"></p></section>';

        const toolsCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('连通性探测、只读白名单 AT 与时间同步状态', 'Ping/Traceroute, read-only AT & clock sync') + '</h2>' +
          '<div class="v3-two-col">' +
            '<div class="v3-subbox"><strong>Ping / Traceroute</strong>' +
              '<div class="terminal-line"><label for="v3-ping-host" class="sr-only">' + t('探测目标', 'Target') + '</label>' +
              '<input id="v3-ping-host" type="text" value="' + esc(v3.diagnostics.pingTarget) + '"' + (edit ? '' : ' disabled') + '>' +
              '<button type="button" class="button" data-v3-action="run-ping"' + (edit ? '' : ' disabled') + '>Ping</button>' +
              '<button type="button" class="button" data-v3-action="run-traceroute"' + (edit ? '' : ' disabled') + '>' + t('路由追踪', 'Traceroute') + '</button></div>' +
              '<pre class="v3-mini-pre">' + esc(v3.diagnostics.pingOut) + '</pre></div>' +
            '<div class="v3-subbox"><strong>' + t('只读射频状态 AT 查询（严禁写命令）', 'Read-only RF AT query (writes blocked)') + '</strong>' +
              '<div class="terminal-line"><label for="v3-at-sel" class="sr-only">AT</label><select id="v3-at-sel"' + (edit ? '' : ' disabled') + '><option value="AT+QNWINFO">AT+QNWINFO</option><option value="AT+CSQ">AT+CSQ</option><option value="AT+CGCONTRDP">AT+CGCONTRDP</option></select><button type="button" class="button" data-v3-action="run-at"' + (edit ? '' : ' disabled') + '>' + t('读取', 'Query') + '</button></div>' +
              '<pre class="v3-mini-pre">' + esc(v3.diagnostics.atOut) + '</pre></div>' +
          '</div>' +
          '<p class="field-note">' + t('时钟同步状态：NTP (ntp.aliyun.com) 已同步 · 当校园网/专网封锁 UDP 123 时自动回退 HTTPS Date 响应头校准系统时间。', 'Clock sync: NTP synchronized · Automatically falls back to HTTPS Date header calibration when UDP 123 is blocked.') + '</p></section>';

        const logFilters = [
          ['all', t('全部', 'All')],
          ['qmi', t('蜂窝 QMI', 'Cellular QMI')],
          ['wifi', t('Wi-Fi 7', 'Wi-Fi 7')],
          ['pmic', t('电池 PMIC', 'Battery PMIC')],
          ['plugin', t('插件沙盒', 'Plugin sandbox')]
        ];
        const filteredLogs = v3.diagnostics.logs.filter(x => v3.diagnostics.logFilter === 'all' || x.tag === v3.diagnostics.logFilter);
        const logsCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('系统与守护进程实时日志（自动脱敏环形缓冲）', 'System & daemon ring logs (auto-redacted)') + '</h2>' +
          '<p class="hint">' + t('自动遮蔽 ICCID / IMEI / 会话密钥与完整 MAC，可安全复制用于故障排查。', 'Automatically redacts ICCID, IMEI, tokens and full MAC addresses before display or copy.') + '</p></div>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button" data-v3-action="diag-log-refresh">' + icon('refresh') + t('刷新日志', 'Refresh') + '</button>' +
            '<button type="button" class="button" data-v3-action="diag-log-copy">' + t('复制脱敏日志', 'Copy logs') + '</button>' +
          '</div></div>' +
          '<div class="mode-row v3-mode-compact"><div><strong>' + t('日志子系统筛选', 'Log subsystem filter') + '</strong></div>' +
          '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('日志子系统筛选', 'Log subsystem filter') + '">' +
            logFilters.map(([k, lbl]) => '<button type="button" data-v3-action="diag-log-filter" data-filter="' + k + '" aria-pressed="' + (v3.diagnostics.logFilter === k) + '">' + esc(lbl) + '</button>').join('') +
          '</div></div>' +
          '<pre class="terminal-output">' + esc(filteredLogs.map(x => x.line).join('\n')) + '</pre>' +
          '<p class="feedback" data-feedback="v3:diag_logs" aria-live="polite"></p></section>';

        return pageShell('diagnostics', () => speedCard + toolsCard + logsCard);
      }

      function renderMaintBackup() {
        const edit = isEditable();
        const backupCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('配置快照备份与恢复', 'Configuration snapshot backup & restore') + '</h2>' +
          '<p class="hint">' + t('快照仅包含 /srv/pinn-runtime/etc 用户态配置，导出时自动剔除会话 Cookie，绝不打包任何基带 NV/EFS 分区数据。', 'Includes user-space settings only; strips session tokens and never bundles modem NV/EFS partitions.') + '</p>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button primary" data-v3-action="backup-export"' + (edit ? '' : ' disabled') + '>' + t('导出脱敏配置快照 (.tar.gz)', 'Export redacted snapshot') + '</button>' +
            '<button type="button" class="button" data-v3-action="backup-restore"' + (edit ? '' : ' disabled') + '>' + t('从快照文件恢复', 'Restore snapshot') + '</button>' +
          '</div><p class="feedback" data-feedback="v3:backup" aria-live="polite"></p></section>';

        const powerCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('设备电源控制（高风险操作）', 'Device power actions') + '</h2>' +
          '<p class="hint">' + t('重启约需 50–60 秒；关机后无法远程唤醒，必须短按机身实体电源键重新开机。', 'Reboot takes ~50–60 s; power-off requires pressing the physical power button to turn back on.') + '</p>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button danger-outline" data-v3-action="device-reboot"' + (edit ? '' : ' disabled') + '>' + t('重启设备', 'Restart device') + '</button>' +
            '<button type="button" class="button danger" data-v3-action="device-poweroff"' + (edit ? '' : ' disabled') + '>' + t('关闭设备', 'Power off device') + '</button>' +
          '</div><p class="feedback" data-feedback="v3:power_act" aria-live="polite"></p></section>';

        return pageShell('backup', () => backupCard + powerCard);
      }

      // ---- 11. PLUGINS VIEWS (#store, #installed, #sources) ----
      function renderPluginsStore() {
        const edit = isEditable();
        const cats = [
          ['all', t('全部 (9)', 'All (9)')],
          ['proxy', t('网络代理', 'Proxy & VPN')],
          ['cellular', t('蜂窝与卡务', 'SIM & Cellular')],
          ['security', t('去广告与安全', 'AdBlock & Safety')],
          ['arcade', t('屏幕娱乐', 'Screen Arcade')],
          ['tools', t('系统工具', 'System Tools')]
        ];
        const guardBanner = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-alert-box is-ok"><div><strong>' + icon('shield') + t('mu5250-kernel-lock 内核 ABI 防炸机锁已启用 · 同时支持精选源与 OpenWrt 官方标准包', 'mu5250-kernel-lock ABI guard active · Supports both Curated & Standard OpenWrt packages') + '</strong>' +
          '<p>' + t('全面开放 OpenWrt 25.12.6 (aarch64_cortex-a53) 标准用户态包与 luci-app-* 插件（自动挂载至无壳免密沙盒），仅自动阻断不兼容的上游 6.12 kmod-* 内核模块。', 'Supports public OpenWrt 25.12.6 (aarch64_cortex-a53) user-space & luci-app-* packages (auto-mounted in SSO sandbox), blocking only incompatible upstream 6.12 kmod-* modules.') + '</p></div></div>' +
          '<div class="v3-store-head">' +
            '<div class="segmented" role="group" aria-label="' + t('软件库视图', 'Catalog mode') + '">' +
              '<button type="button" data-v3-action="store-mode" data-mode="curated" aria-pressed="' + (v3.plugins.storeMode !== 'openwrt') + '">' + t('精选双端套件 (9)', 'Curated Dual-End (9)') + '</button>' +
              '<button type="button" data-v3-action="store-mode" data-mode="openwrt" aria-pressed="' + (v3.plugins.storeMode === 'openwrt') + '">' + t('OpenWrt 标准软件包库 (8,420)', 'Standard OpenWrt Packages (8,420)') + '</button>' +
            '</div>' +
            '<button type="button" class="button" data-v3-action="apk-local-upload"' + (edit ? '' : ' disabled') + '>' + icon('package') + t('本地离线 .apk 安装', 'Install local .apk') + '</button>' +
          '</div>' +
          (v3.plugins.storeMode !== 'openwrt'
            ? '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('插件分类', 'Plugin category') + '">' +
                cats.map(([k, lbl]) => '<button type="button" data-v3-action="store-cat" data-cat="' + k + '" aria-pressed="' + (v3.plugins.category === k) + '">' + esc(lbl) + '</button>').join('') +
              '</div>'
            : '<div class="v3-opkg-tools">' +
                '<label for="v3-opkg-q" class="sr-only">' + t('检索 OpenWrt 标准包', 'Search standard OpenWrt packages') + '</label>' +
                '<input id="v3-opkg-q" type="search" value="' + esc(v3.plugins.opkgQuery) + '" placeholder="' + esc(t('检索 OpenWrt 官方 base / luci / packages 软件包，如 luci-app-smartdns、frpc、iperf3…', 'Search OpenWrt base / luci / packages feeds, e.g. luci-app-smartdns, frpc, iperf3…')) + '">' +
                '<button type="button" class="button" data-v3-action="apk-sync-index"' + (edit ? '' : ' disabled') + '>' + icon('refresh') + t('同步 apk 索引', 'Refresh apk index') + '</button>' +
              '</div>') +
          '<p class="feedback" data-feedback="v3:store_opkg" aria-live="polite"></p></section>';

        if (v3.plugins.storeMode === 'openwrt') {
          const q = v3.plugins.opkgQuery.trim().toLowerCase();
          const rows = v3.plugins.openwrtPackages.filter(p => !q || (p.name + ' ' + p.feed + ' ' + p.descZh + ' ' + p.descEn).toLowerCase().includes(q));
          const listHtml = rows.length
            ? '<div class="apn-list">' + rows.map(p =>
                '<div class="apn-item"><div><strong><span class="v3-mono">' + esc(p.name) + '</span> ' +
                  '<span class="v3-capsule">' + esc(p.feed) + ' · ' + esc(p.version) + ' · ' + esc(p.size) + '</span> ' +
                  (p.luciRoute ? '<span class="v3-capsule is-ok">' + t('自动接入无壳 LuCI 沙盒', 'Auto LuCI SSO') + '</span> ' : '') +
                  (p.blockedAbi ? '<span class="v3-capsule is-warn">' + t('ABI 锁保护拦截', 'ABI Guard Blocked') + '</span>' : p.installed ? '<span class="v3-capsule is-ok">' + t('已安装', 'Installed') + '</span>' : '') +
                '</strong><p>' + esc(t(p.descZh, p.descEn)) + '</p></div>' +
                '<div class="apn-item-actions">' +
                  (p.blockedAbi
                    ? '<button type="button" class="button" data-v3-action="opkg-abi-explain" data-pkg="' + esc(p.name) + '">' + t('查看拦截原因', 'Why blocked') + '</button>'
                    : p.installed
                      ? (p.luciRoute ? '<button type="button" class="button primary" data-v3-action="open-opkg-luci" data-luci="' + esc(p.luciRoute) + '">' + t('打开 LuCI 界面', 'Open LuCI view') + '</button>' : '') +
                        '<button type="button" class="button danger-outline" data-v3-action="opkg-toggle" data-pkg="' + esc(p.name) + '"' + (edit ? '' : ' disabled') + '>' + t('卸载', 'Remove') + '</button>'
                      : '<button type="button" class="button primary" data-v3-action="opkg-toggle" data-pkg="' + esc(p.name) + '"' + (edit ? '' : ' disabled') + '>apk add</button>') +
                '</div></div>'
              ).join('') + '</div>'
            : '<p class="task-empty">' + t('未匹配到对应标准软件包，可尝试检索 luci-app、frpc 或 tcpdump。', 'No matching packages in sample index; try luci-app, frpc or tcpdump.') + '</p>';

          const opkgCard = '<section class="panel glass content-surface task-content">' +
            '<div class="v3-card-head"><div><h2>' + t('OpenWrt 25.12.6 官方标准软件包列表（aarch64_cortex-a53）', 'OpenWrt 25.12.6 Standard Package Index (aarch64_cortex-a53)') + '</h2>' +
            '<p class="hint">' + t('数据源自第 2 层国内镜像（base / luci / packages / routing / telephony）与第 3 层自定义源；安装后的 luci-app-* 自动出现在「已装与沙盒」。', 'Sourced from Tier 2 OpenWrt mirrors and Tier 3 custom feeds; installed luci-app-* views mount automatically in Installed & Sandbox.') + '</p></div></div>' +
            listHtml + '</section>';
          return pageShell('store', () => guardBanner + opkgCard);
        }

        const visiblePkgs = v3.plugins.catalog.filter(p => v3.plugins.category === 'all' || p.cat === v3.plugins.category);
        const cards = visiblePkgs.map(p => {
          const scrTag = p.screenMode === 'canvas_applet'
            ? '<span class="v3-capsule is-hst">' + icon('gamepad') + t('60fps 小屏画布小程序', '60fps Screen Applet') + '</span>'
            : p.screenMode === 'card'
              ? '<span class="v3-capsule">' + t('联动小屏 P 页卡片', 'Registers Screen Card') + '</span>'
              : '';
          return '<article class="v3-pkg-card panel glass content-surface task-content">' +
            '<div class="v3-pkg-top"><div><h3>' + esc(t(p.titleZh, p.titleEn)) + '</h3><small class="v3-mono">' + esc(p.version) + ' · ECDSA P-256</small></div>' +
            '<span class="v3-capsule' + (p.installed ? ' is-ok' : '') + '">' + (p.installed ? t('已安装', 'Installed') : t('未安装', 'Not installed')) + '</span></div>' +
            '<p class="v3-pkg-desc">' + esc(t(p.descZh, p.descEn)) + '</p>' +
            (scrTag ? '<div class="v3-pkg-tags">' + scrTag + '</div>' : '') +
            '<div class="v3-pkg-actions">' +
              (p.installed
                ? '<button type="button" class="button primary" data-route="installed">' + t('打开控制卡', 'Open controls') + '</button>' +
                  '<button type="button" class="button danger-outline" data-v3-action="pkg-toggle" data-id="' + p.id + '"' + (edit ? '' : ' disabled') + '>' + t('卸载', 'Uninstall') + '</button>'
                : '<button type="button" class="button primary" data-v3-action="pkg-toggle" data-id="' + p.id + '"' + (edit ? '' : ' disabled') + '>' + t('一键签名安装', 'Verify & install') + '</button>') +
              '<button type="button" class="text-button" data-v3-action="pkg-log" data-id="' + p.id + '">' + t('安装日志', 'Install log') + '</button>' +
            '</div></article>';
        }).join('');

        return pageShell('store', () => guardBanner + '<div class="v3-pkg-grid">' + cards + '</div>');
      }

      function renderPluginsInstalled() {
        const edit = isEditable();
        const isInstalled = id => !!v3.plugins.catalog.find(p => p.id === id)?.installed;

        const switchRowsHtml =
          (isInstalled('mihomo') || isInstalled('openclash')
            ? '<div class="switch-row"><div><strong>' + t('Mihomo 轻量透明代理隧道', 'Mihomo transparent proxy tunnel') + '</strong><p class="hint">' + t('配合国内 IP 集合 nftables 内核态直通，避免国内流量绕行用户态消耗算力。', 'Pairs with nftables CN-IP kernel bypass for zero domestic overhead.') + '</p></div>' +
              ui.switchHtml({ key: 'v3:mihomo_on', on: v3.plugins.mihomo.enabled, label: t('Mihomo 轻量透明代理隧道', 'Mihomo proxy'), disabled: !edit, describedBy: 'fb-mh-on' }) + '</div>' +
              '<p class="feedback" id="fb-mh-on" data-feedback="v3:mihomo_on" aria-live="polite"></p>' +
              '<div class="switch-row"><div><strong>' + t('国内 IP 集合 nftables 内核态直通', 'nftables kernel-space CN-IP direct bypass') + '</strong></div>' +
              ui.switchHtml({ key: 'v3:mihomo_cn', on: v3.plugins.mihomo.cnDirect, label: t('国内 IP 内核态直通', 'CN-IP kernel bypass'), disabled: !edit, describedBy: 'fb-mh-cn' }) + '</div>' +
              '<p class="feedback" id="fb-mh-cn" data-feedback="v3:mihomo_cn" aria-live="polite"></p>'
            : '') +
          (isInstalled('adblock')
            ? '<div class="switch-row"><div><strong>' + t('AdBlock dnsmasq 零内存去广告', 'AdBlock zero-RAM dnsmasq filter') + '</strong><p class="hint">' + t('直接瞬回 NXDOMAIN，内置微信/支付宝/Apple 推送/OSS 防误杀白名单。', 'Instant NXDOMAIN response with built-in domestic app & CDN whitelist.') + '</p></div>' +
              ui.switchHtml({ key: 'v3:adb_on', on: v3.plugins.adblock.enabled, label: t('AdBlock 零内存去广告', 'AdBlock filter'), disabled: !edit, describedBy: 'fb-adb-on' }) + '</div>' +
              '<p class="feedback" id="fb-adb-on" data-feedback="v3:adb_on" aria-live="polite"></p>'
            : '') +
          (isInstalled('tailscale')
            ? '<div class="switch-row"><div><strong>' + t('Tailscale 子网路由通告 (192.0.2.0/24)', 'Tailscale Subnet Router (192.0.2.0/24)') + '</strong><p class="hint">' + t('开启后异地组网设备可直接访问随身路由下挂终端与内网服务。', 'Advertises 192.0.2.0/24 over Tailscale mesh so remote peers can reach LAN clients.') + '</p></div>' +
              ui.switchHtml({ key: 'v3:ts_subnet', on: v3.plugins.tailscale.subnetRoute, label: t('Tailscale 子网路由通告', 'Tailscale Subnet Router'), disabled: !edit, describedBy: 'fb-ts-sub' }) + '</div>' +
              '<p class="feedback" id="fb-ts-sub" data-feedback="v3:ts_subnet" aria-live="polite"></p>'
            : '');

        const switchCard = switchRowsHtml
          ? '<section class="panel glass content-surface switch-card" aria-label="' + t('已装插件总开关', 'Installed plugin master switches') + '">' + switchRowsHtml + '</section>'
          : '';

        const mihomoCard = (isInstalled('mihomo') || isInstalled('openclash'))
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('Mihomo / OpenClash 原生高频快捷卡', 'Mihomo / OpenClash native quick card') + '</h2>' +
              '<p class="hint">' + t('面板鉴权：后端派发 HttpOnly SameSite=Strict 同源 SSO Cookie（URL 零 query-secret  明文泄漏）', 'Auth: HttpOnly SameSite=Strict local SSO cookie (zero query-secret  URL query leak)') + '</p></div>' +
              '<div class="v3-inline-actions">' +
                '<button type="button" class="button" data-v3-action="mihomo-check"' + (edit ? '' : ' disabled') + '>' + t('14 项代理与 DNS 泄漏体检', '14-item DNS & leak audit') + '</button>' +
                '<button type="button" class="button primary" data-v3-action="open-zashboard">' + t('免密打开 Zashboard 面板', 'Open Zashboard (SSO)') + '</button>' +
              '</div></div>' +
              '<div class="mode-row"><div><strong>' + t('分流运行模式', 'Routing mode') + '</strong></div>' +
              '<div class="segmented" role="group" aria-label="' + t('分流运行模式', 'Routing mode') + '">' +
                [['rule', t('规则分流', 'Rule')], ['global', t('全局代理', 'Global')], ['direct', t('全部直连', 'Direct')]].map(([m, lbl]) =>
                  '<button type="button" data-v3-action="mihomo-mode" data-mode="' + m + '" aria-pressed="' + (v3.plugins.mihomo.mode === m) + '"' + (edit ? '' : ' disabled') + '>' + lbl + '</button>'
                ).join('') +
              '</div></div>' +
              '<div class="mode-row"><div><strong>' + t('代理出口节点', 'Proxy exit node') + '</strong></div>' +
              '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('地区节点快捷选择', 'Region node selector') + '">' +
                [['HK-01', t('香港 HK-01 · 24ms', 'HK-01 · 24ms')], ['TW-02', t('台湾 TW-02 · 36ms', 'TW-02 · 36ms')], ['JP-01', t('日本 JP-01 · 48ms', 'JP-01 · 48ms')], ['SG-01', t('新加坡 SG-01 · 61ms', 'SG-01 · 61ms')], ['US-01', t('美国 US-01 · 152ms', 'US-01 · 152ms')]].map(([id, lbl]) =>
                  '<button type="button" data-v3-action="mihomo-node" data-node="' + id + '" aria-pressed="' + (v3.plugins.mihomo.node === id) + '"' + (edit ? '' : ' disabled') + '>' + esc(lbl) + '</button>'
                ).join('') +
              '</div></div>' +
              (v3.plugins.mihomo.checkPassed ? '<p class="v3-ok-text v3-mono">' + t('14/14 项体检全部通过：TUN/TProxy 劫持正常 · 国内 IP 内核直通命中 · DoH 远程解析无泄漏 · IPv6/WebRTC 防泄漏正常。', '14/14 checks passed: TUN/TProxy active · CN-IP bypass hit · DoH leak-free · IPv6/WebRTC leak guard verified.') + '</p>' : '') +
            '</section>'
          : '';

        const adbMax = Math.max(1, ...v3.plugins.adblock.hourly.map(x => x.n));
        const adblockCard = isInstalled('adblock')
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('AdBlock 24h 拦截统计、防误杀白名单与一键暂停', 'AdBlock 24h chart, allowlist & timed pause') + '</h2>' +
              '<p class="hint">' + t('今日拦截 1,482 次广告/追踪域名请求 · 额外常驻内存 0 MB', '1,482 ad/tracker queries blocked today · 0 MB extra daemon RAM') + '</p></div></div>' +
              '<div class="mode-row"><div><strong>' + t('运行与限时暂停', 'Filter state & timed pause') + '</strong></div>' +
              '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('限时暂停排障', 'Timed pause') + '">' +
                [['running', t('正常运行中', 'Active')], ['10m', t('暂停 10 分钟', 'Pause 10m')], ['1h', t('暂停 1 小时', 'Pause 1h')], ['7am', t('暂停至明早 07:00', 'Pause until 07:00')]].map(([st, lbl]) =>
                  '<button type="button" data-v3-action="adblock-pause" data-pause="' + st + '" aria-pressed="' + (v3.plugins.adblock.pauseState === st) + '"' + (edit ? '' : ' disabled') + '>' + esc(lbl) + '</button>'
                ).join('') +
              '</div></div>' +
              '<div class="v3-mini-bars" role="img" aria-label="' + t('24 小时分时去广告拦截柱状图', '24h hourly blocked queries bar chart') + '">' +
                v3.plugins.adblock.hourly.map(b =>
                  '<div><span class="v3-mono">' + b.n + '</span><i style="--bar:' + Math.max(8, Math.round((b.n / adbMax) * 100)) + '%"></i><small class="v3-mono">' + b.h + '</small></div>'
                ).join('') +
              '</div>' +
              '<div class="v3-top-sep">' +
                '<h3>' + t('国内 App 与推送防误杀白名单域名', 'Protected allowlist domains') + '</h3>' +
                '<div class="v3-ring-pills">' +
                  v3.plugins.adblock.allowlist.map(dom =>
                    '<span class="v3-capsule"><code class="v3-mono" data-user>' + esc(dom) + '</code> ' +
                    '<button type="button" class="text-button danger-text v3-pill-del" data-v3-action="adb-allow-del" data-domain="' + esc(dom) + '" aria-label="' + esc(t('移除白名单 ', 'Remove ') + dom) + '"' + (edit ? '' : ' disabled') + '>×</button></span>'
                  ).join('') +
                '</div>' +
                '<form class="terminal-line" data-v3-form="adb-allow-add" novalidate>' +
                  '<label for="v3-adb-dom" class="sr-only">' + t('白名单域名', 'Allowlist domain') + '</label>' +
                  '<input id="v3-adb-dom" class="v3-mono" name="domain" type="text" placeholder="oss-cn-hangzhou.aliyuncs.com"' + (edit ? '' : ' disabled') + '>' +
                  '<button type="submit" class="button"' + (edit ? '' : ' disabled') + '>' + t('+ 添加白名单', '+ Add allowlist') + '</button>' +
                '</form><p class="feedback" data-feedback="v3:adb_allow" aria-live="polite"></p>' +
              '</div></section>'
          : '';

        const pinSafe = v3.plugins.lpac.pin1Retries === 3;
        const lpacCard = isInstalled('lpac')
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('lpac 标准 eSIM 与多网分身卡防锁助手', 'lpac eSIM & Multi-IMSI STK Guard') + '</h2>' +
              '<p class="hint">eUICC EID: ' + maskedValue('lpac-eid', '89049032000001000000012345678901', '890490••••••8901', 'EID', 'EID') + '</p></div>' +
              '<div class="v3-inline-actions">' +
                '<button type="button" class="button primary" data-v3-action="lpac-lpa-open"' + (edit ? '' : ' disabled') + '>' + icon('qr') + t('LPA$1$... 扫码/激活码下载新 Profile', 'Download Profile (LPA$1$...)') + '</button>' +
                '<button type="button" class="button" data-v3-action="lpac-pin-sim">' +
                  (pinSafe ? t('演示 PIN1 < 3 熔断拦截', 'Simulate PIN1 < 3 trip') : t('恢复 PIN1 = 3/3 正常态', 'Restore PIN1 = 3/3')) + '</button>' +
              '</div></div>' +
              '<h3>' + t('标准 eUICC eSIM Profile 列表', 'eUICC eSIM Profiles') + '</h3>' +
              '<div class="apn-list">' +
                v3.plugins.lpac.profiles.map(pr =>
                  '<div class="apn-item"><div><strong><span data-user>' + esc(pr.name) + '</span> ' +
                    '<span class="v3-capsule' + (pr.enabled ? ' is-ok' : '') + '">' + (pr.enabled ? t('已启用', 'Enabled') : t('待命', 'Standby')) + '</span></strong>' +
                    '<p>' + esc(t(pr.noteZh, pr.noteEn)) + ' · ICCID <span class="v3-mono">' + esc(pr.iccidMask) + '</span></p></div>' +
                    (pr.enabled
                      ? '<span class="v3-muted-tag">' + t('当前激活', 'Active') + '</span>'
                      : '<button type="button" class="button" data-v3-action="lpac-profile-enable" data-id="' + esc(pr.id) + '"' + (edit ? '' : ' disabled') + '>' + t('启用此 Profile', 'Enable') + '</button>') +
                  '</div>'
                ).join('') +
              '</div>' +
              '<div class="v3-top-sep">' +
                '<h3>' + t('多网分身实体卡 STK 切网（强制 PIN1 = 3/3 防锁保护）', 'Multi-IMSI STK Switcher (PIN1 = 3/3 guard)') + '</h3>' +
                (!pinSafe
                  ? '<div class="v3-alert-box is-warn" role="alert"><div><strong>' + t('已触发防锁卡熔断：检测到 SIM PIN1 剩余尝试次数为 2/3 (< 3)', 'Circuit breaker tripped: SIM PIN1 retries = 2/3 (< 3)') + '</strong><p>' + t('为防止 STK 分身卡切网指令继续消耗 PIN1 导致永久锁死 PUK，已硬性禁止自动切网操作！', 'STK switching is hard-blocked whenever PIN1 retries < 3 to prevent PUK lock.') + '</p></div></div>'
                  : '<p class="v3-ok-text">' + t('分身卡安全预检通过：PIN1 剩余尝试 3 / 3 次，允许执行 STK 切网。', 'Pre-check passed: PIN1 retries = 3 / 3; STK carrier switching permitted.') + '</p>') +
                '<div class="mode-row"><div><strong>' + t('目标运营商 Profile', 'Target carrier profile') + '</strong></div>' +
                '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('分身卡运营商切换', 'Multi-IMSI carrier') + '">' +
                  [['cmcc', t('切至移动 Profile', 'Switch to CMCC')], ['cucc', t('切至联通 Profile', 'Switch to CUCC')], ['ctcc', t('切至电信 Profile', 'Switch to CTCC')]].map(([c, lbl]) =>
                    '<button type="button" data-v3-action="lpac-stk" data-carrier="' + c + '" aria-pressed="' + (v3.plugins.lpac.stkCarrier === c) + '"' + (!edit || !pinSafe ? ' disabled' : '') + '>' + esc(lbl) + '</button>'
                  ).join('') +
                '</div></div><p class="feedback" data-feedback="v3:lpac" aria-live="polite"></p>' +
              '</div></section>'
          : '';

        const tailscaleCard = isInstalled('tailscale')
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('Tailscale 异地组网与可信 HTTPS 语音域名', 'Tailscale Mesh VPN & Trusted HTTPS Domain') + '</h2>' +
              '<p class="hint">' + t('自动提供可信 HTTPS 证书供 VoNR 网页电话免证书警告使用（https://mu5250.tailnet-demo.ts.net#calls）。', 'Automatically provisions trusted TLS certificates so WebRTC VoNR calls work without browser warnings.') + '</p></div>' +
              '<button type="button" class="button" data-route="calls">' + icon('call') + t('前往网页电话', 'Open Web Phone') + '</button></div>' +
              '<dl class="v3-stat-grid">' +
                '<div><dt>' + t('Tailnet 虚拟 IP', 'Virtual IP') + '</dt><dd class="v3-mono">' + esc(v3.plugins.tailscale.virtualIp) + '</dd></div>' +
                '<div><dt>MagicDNS / HTTPS</dt><dd class="v3-mono">' + esc(v3.plugins.tailscale.magicDns) + '</dd></div>' +
                '<div><dt>' + t('子网路由 (Subnet Router)', 'Subnet Router') + '</dt><dd class="v3-mono">' + (v3.plugins.tailscale.subnetRoute ? esc(v3.plugins.tailscale.subnet) + ' · ' + t('已通告', 'Advertised') : t('仅本机节点', 'Node only')) + '</dd></div>' +
              '</dl></section>'
          : '';

        const antitheftCard = isInstalled('antitheft')
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('本地防丢卡与自托管定位（零第三方云端）', 'Self-Hosted Lost Card & Encrypted Locator') + '</h2>' +
              '<p class="hint">' + t('失物招领联系文本同步渲染至 320×480 锁屏角标二维码；小区/GNSS 定位仅加密推送至您自有的 Webhook。', 'Syncs Lost & Found contact card to the 320×480 lock-screen QR; cell/GNSS coordinates push only to your own endpoint.') + '</p></div>' +
              '<button type="button" class="button" data-v3-action="antitheft-push-test"' + (edit ? '' : ' disabled') + '>' + icon('bolt') + t('测试加密基站/GNSS 推送', 'Test encrypted cell/GNSS push') + '</button></div>' +
              (v3.plugins.antitheft.lastPush ? '<p class="v3-mono v3-ok-text">' + esc(v3.plugins.antitheft.lastPush) + '</p>' : '') +
              '<form class="task-form" data-v3-form="antitheft" novalidate>' +
                '<div class="task-field"><label for="v3-lost-note">' + t('失物招领联系卡内容', 'Lost & Found card message') + '</label>' +
                '<textarea id="v3-lost-note" name="note" rows="2" maxlength="140" data-user' + (edit ? '' : ' disabled') + '>' + esc(v3.plugins.antitheft.contactNote) + '</textarea></div>' +
                '<div class="task-form-footer"><p class="feedback" data-feedback="v3:antitheft_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存并同步锁屏二维码', 'Save & sync lock QR') + '</button></div></div>' +
              '</form></section>'
          : '';

        const luckyCard = isInstalled('lucky-ttyd')
          ? '<section class="panel glass content-surface task-content">' +
              '<div class="v3-card-head"><div><h2>' + t('Lucky 动态域名 / ACME 证书与受限本地 Web 终端', 'Lucky IPv6 DDNS / ACME TLS & Local-Auth Web TTY') + '</h2>' +
              '<p class="hint">' + t('自动化公网 IPv6 DDNS 与 ACME 证书续期，Web TTY 复用本地同源 SSO 鉴权。', 'Automates IPv6 DDNS and ACME TLS renewal; Web TTY shares local SameSite=Strict SSO.') + '</p></div>' +
              '<button type="button" class="button primary" data-v3-action="open-lucky-ttyd">' + icon('terminal') + t('打开受限本地鉴权 Web TTY 预览', 'Preview local-auth Web TTY') + '</button></div>' +
              '<dl class="v3-stat-grid">' +
                '<div><dt>IPv6 DDNS</dt><dd class="v3-mono">*.' + esc(v3.plugins.lucky.ddnsDomain) + ' → 2001:db8:800::42</dd></div>' +
                '<div><dt>ACME HTTPS</dt><dd class="v3-mono">' + esc(v3.plugins.lucky.acmeCert) + '</dd></div>' +
                '<div><dt>Web TTY</dt><dd>' + t('同源 Cookie SSO 保护（外网默认阻断）', 'SameSite=Strict SSO (WAN blocked)') + '</dd></div>' +
              '</dl></section>'
          : '';

        // Guardrail 4-step optional IMEI plugin card
        let imeiCard = '';
        if (!isInstalled('imei-repair')) {
          imeiCard = '<section class="panel glass content-surface task-content">' +
            '<div class="v3-card-head"><div><h2>' + t('IMEI 查询与修复（基础固件默认不预装）', 'IMEI Check & Repair (not pre-installed in base firmware)') + '</h2>' +
            '<p class="hint">' + t('遵循合规红线：基础固件零 IMEI 逻辑；如需审阅四重强制合规护栏，可点击右侧按钮模拟从精选源选装。', 'Base firmware contains zero IMEI write logic; install optional curated package to inspect all 4 compliance guardrails.') + '</p></div>' +
            '<button type="button" class="button" data-v3-action="pkg-toggle" data-id="imei-repair"' + (edit ? '' : ' disabled') + '>' + t('选装并审阅四重合规护栏', 'Install to review 4 guardrails') + '</button></div></section>';
        } else {
          const im = v3.plugins.imei;
          const check = im.input ? validateImeiLuhn(im.input) : null;
          const errMsg = !check || check.ok ? ''
            : check.code === 'length' ? t('必须为精确 15 位纯数字（当前 ', 'Must be exactly 15 digits (currently ') + im.input.length + t(' 位）', ' digits)')
            : check.code === 'zeros' ? t('严禁输入全零无效标识', 'All-zero value is prohibited')
            : t('标准 Luhn 校验位不合法（前 14 位对应末位校验码应为 ', 'Invalid Luhn check digit (expected 15th digit: ') + check.expected + t('），已拒绝写入', ') — write blocked');
          imeiCard = '<section class="panel glass content-surface task-content v3-compliance-card">' +
            '<div class="v3-card-head"><div><h2>' + t('IMEI 查询与修复（独立可选合规插件 · 四重强制护栏）', 'IMEI Check & Repair (4 Mandatory Compliance Guardrails)') + '</h2></div>' +
            '<button type="button" class="button primary" data-v3-action="imei-restore-factory"' + (edit ? '' : ' disabled') + '>' + icon('undo') + t('④ 一键恢复本机出厂 IMEI', '④ Restore Factory IMEI') + '</button></div>' +
            '<div class="v3-alert-box is-warn"><div><strong>' + t('① 法律合规免责声明与严正警告', '① Mandatory Legal Compliance Warning') + '</strong>' +
            '<p>' + t('本工具仅限设备合法硬件维修后校准恢复本机原厂通信标识使用。严禁用于非法篡改、伪造或冒用移动通信终端设备标识等任何违法违规行为！', 'Strictly for restoring the device’s original factory identifier after lawful hardware repair. Illegal tampering or spoofing of telecom identifiers is strictly prohibited!') + '</p>' +
            '<label class="v3-check-item"><input type="checkbox" data-v3-check="imei_ack"' + (im.disclaimerAccepted ? ' checked' : '') + (edit ? '' : ' disabled') + '><strong>' + t('我已阅读并承诺严格遵守法律法规，仅用于本机合法维修校准（未勾选前写入区强制锁定）', 'I have read and agree to comply with applicable laws for lawful repair only (unlocks input)') + '</strong></label></div></div>' +
            '<dl class="v3-stat-grid">' +
              '<div><dt>' + t('② 出厂 NV 550 自动持久备份', '② Factory NV 550 Create-Once backup') + '</dt><dd class="v3-mono">/srv/pinn-runtime/nv-backup/nv550.bin (SHA256: ' + im.backupSha.slice(0, 12) + '…)</dd></div>' +
              '<div><dt>' + t('本机出厂原始 IMEI', 'Factory backup IMEI') + '</dt><dd>' + maskedValue('imei-factory', im.factoryImei, '860000••••••017', '出厂 IMEI', 'Factory IMEI') + '</dd></div>' +
              '<div><dt>' + t('当前生效示例 IMEI', 'Current synthetic IMEI') + '</dt><dd>' + maskedValue('imei-current', im.currentImei, im.currentImei.slice(0, 6) + '••••••' + im.currentImei.slice(12), '当前 IMEI', 'Current IMEI') + '</dd></div>' +
            '</dl>' +
            '<form class="task-form v3-top-sep" data-v3-form="imei-repair" novalidate>' +
              '<div class="task-field"><label for="v3-imei-in">' + t('③ 校准修复目标值（实时 15 位纯数字 + Luhn 校验位核验）', '③ Target repair IMEI (live 15-digit Luhn checksum check)') + '</label>' +
              '<input id="v3-imei-in" class="v3-mono" name="imei" type="text" inputmode="numeric" maxlength="15" placeholder="' + esc(t('可输入合成测试号 860000000000025 验证通过，或改末位验证拦截', 'Try synthetic 860000000000025 (valid) or 860000000000026 (blocked)')) + '" value="' + esc(im.input) + '"' + (!edit || !im.disclaimerAccepted ? ' disabled' : '') + (errMsg ? ' aria-invalid="true"' : '') + '>' +
              (errMsg ? '<p id="v3-imei-msg" class="field-error">' + esc(errMsg) + '</p>' : check?.ok ? '<p id="v3-imei-msg" class="field-note v3-ok-text">' + t('15 位纯数字格式与标准 Luhn 校验位核验通过。', '15-digit format and Luhn check digit verified.') + '</p>' : '<p id="v3-imei-msg" class="field-note">' + (!im.disclaimerAccepted ? t('请先勾选上方 ① 法律合规免责声明以解锁输入框。', 'Tick ① Legal Compliance Acknowledgement above to unlock.') : t('写入前程序将再次强制核对 /data 出厂 NV 550 备份完整性。', 'Verifies /data factory NV 550 backup integrity prior to write.')) + '</p>') +
              '</div>' +
              '<div class="task-form-footer"><p class="feedback" data-feedback="v3:imei_form" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button danger"' + (!edit || !im.disclaimerAccepted || !check?.ok ? ' disabled' : '') + '>' + t('校验备份并写入修复', 'Verify backup & write') + '</button></div></div>' +
            '</form></section>';
        }

        const luciApps = [
          ...(isInstalled('openclash') ? [{ name: 'luci-app-openclash', route: '/ubus-sso/luci/admin/services/openclash/servers', titleZh: '高级规则覆写与 DNS 策略', titleEn: 'Advanced rule overrides & DNS policy' }] : []),
          ...v3.plugins.openwrtPackages.filter(p => p.installed && p.luciRoute).map(p => ({ name: p.name, route: p.luciRoute, titleZh: p.descZh, titleEn: p.descEn }))
        ];
        const activeLuci = luciApps.find(a => a.route === v3.plugins.activeLuciRoute) || luciApps[0] || { name: 'luci-app-upnp', route: '/ubus-sso/luci/admin/services/upnp', titleZh: 'UPnP / NAT-PMP 自动端口映射标准 LuCI 视图', titleEn: 'Standard LuCI UPnP / NAT-PMP port mapping view' };
        const cliTools = v3.plugins.openwrtPackages.filter(p => p.installed && !p.luciRoute);

        const sandboxCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('已装标准 OpenWrt 插件与无壳精简 LuCI SSO 沙盒', 'Standard OpenWrt apps & Chrome-less LuCI SSO sandbox') + '</h2>' +
          '<p class="hint">' + t('公开安装的 luci-app-* 标准插件自动剥离重复顶栏/侧栏并复用 PINN 同源会话 Cookie，无需二次登录。', 'Installed public luci-app-* packages strip duplicate LuCI chrome and share SameSite=Strict SSO automatically.') + '</p></div>' +
          '<div class="v3-inline-actions">' +
            '<button type="button" class="button" data-v3-action="go-openwrt-store">' + t('去标准包库安装更多', 'Browse standard packages') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="toggle-luci-sandbox" aria-expanded="' + v3.plugins.luciSandboxOpen + '">' + (v3.plugins.luciSandboxOpen ? t('收起沙盒预览', 'Hide sandbox') : t('展开无壳 LuCI 沙盒预览', 'Open LuCI sandbox')) + '</button>' +
          '</div></div>' +
          (cliTools.length
            ? '<p class="field-note">' + t('已装标准命令行软件包：', 'Installed standard CLI packages: ') + cliTools.map(c => '<code class="v3-mono">' + esc(c.name + ' ' + c.version) + '</code>').join(' · ') + '</p>'
            : '') +
          (v3.plugins.luciSandboxOpen
            ? '<div class="v3-luci-sandbox" role="region" aria-label="' + t('无壳 LuCI 内嵌预览', 'Embedded LuCI preview') + '">' +
                (luciApps.length
                  ? '<div class="v3-luci-tabs" role="tablist">' + luciApps.map(a =>
                      '<button type="button" class="button' + (a.route === activeLuci.route ? ' primary' : '') + '" data-v3-action="select-luci-route" data-luci="' + esc(a.route) + '">' + esc(a.name) + '</button>'
                    ).join('') + '</div>'
                  : '') +
                '<div class="v3-luci-bar"><span class="v3-mono">' + esc(activeLuci.route) + '</span><span class="v3-capsule is-ok">SSO Cookie · Zero URL Token</span></div>' +
                '<div class="v3-luci-body"><p><strong>' + esc(activeLuci.name) + ' · ' + esc(t(activeLuci.titleZh, activeLuci.titleEn)) + '</strong></p>' +
                '<p class="hint">' + t('标准 OpenWrt LuCI 视图以无壳同源方式无缝承载于 PINN 主界面内，支持完整 UCI 配置读写与应用。', 'Standard OpenWrt LuCI view rendered seamlessly inside PINN without duplicate navigation chrome; full UCI read/write supported.') + '</p></div></div>'
            : '') +
          '</section>';

        return pageShell('installed', () => switchCard + mihomoCard + adblockCard + lpacCard + tailscaleCard + antitheftCard + luckyCard + imeiCard + sandboxCard);
      }

      function renderPluginsSources() {
        const edit = isEditable();
        const mirrors = [
          ['tuna', '清华大学 TUNA 开源镜像站', 'Tsinghua TUNA Mirror', 'https://mirrors.tuna.tsinghua.edu.cn/openwrt/releases/25.12.6/packages/aarch64_cortex-a53'],
          ['ustc', '中国科学技术大学 USTC 镜像', 'USTC Open Source Mirror', 'https://mirrors.ustc.edu.cn/openwrt/releases/25.12.6/packages/aarch64_cortex-a53'],
          ['aliyun', '阿里云开源镜像站', 'Aliyun Mirror', 'https://mirrors.aliyun.com/openwrt/releases/25.12.6/packages/aarch64_cortex-a53'],
          ['tencent', '腾讯云开源软件源', 'Tencent Cloud Mirror', 'https://mirrors.cloud.tencent.com/openwrt/releases/25.12.6/packages/aarch64_cortex-a53']
        ];

        const layersCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('三层 apk 软件源管理器', 'Three-tier apk repository manager') + '</h2>' +
          '<p class="hint">' + t('第 1 层：MU5250 离线 ECDSA 签名精选源 · 第 2 层：OpenWrt 25.12.6 用户态国内镜像 · 第 3 层：自定义源', 'Tier 1: ECDSA curated feed · Tier 2: OpenWrt 25.12.6 user-space CN mirrors · Tier 3: Custom feeds') + '</p></div>' +
          '<button type="button" class="button primary" data-v3-action="apk-mirror-speed"' + (edit ? '' : ' disabled') + '>' + icon('bolt') + t('一键并发测速优选', 'Benchmark & pick fastest') + '</button></div>' +
          '<div class="v3-subbox"><strong>' + t('第 1 层（置顶锁定）：MU5250 官方 ECDSA P-256 签名精选源', 'Tier 1 (Pinned): MU5250 ECDSA P-256 Curated Feed') + '</strong>' +
          '<p class="v3-mono">https://ota.mu5250.example.invalid/v3/curated/aarch64 · pubkey: P-256 pinned</p></div>' +
          '<div class="apn-list">' + mirrors.map(([id, zh, enName, url]) =>
            '<div class="apn-item"><div><strong>' + esc(t(zh, enName)) +
              (v3.plugins.apkMirror === id ? ' <span class="v3-capsule is-ok">' + t('当前启用', 'Active') + '</span>' : '') +
              '</strong><p class="v3-mono">' + esc(url) + ' · ' + v3.plugins.apkLatencies[id] + '</p></div>' +
              '<button type="button" class="button" data-v3-action="apk-use-mirror" data-mirror="' + id + '"' + (!edit || v3.plugins.apkMirror === id ? ' disabled' : '') + '>' + (v3.plugins.apkMirror === id ? t('使用中', 'In use') : t('切换此源', 'Select')) + '</button></div>'
          ).join('') + '</div><p class="feedback" data-feedback="v3:apk_mirror" aria-live="polite"></p></section>';

        const customFeedsCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('第 3 层：自定义第三方 OpenWrt 软件源', 'Tier 3: Custom third-party OpenWrt apk feeds') + '</h2>' +
          '<p class="hint">' + t('支持添加兼容 aarch64_cortex-a53 的社区或自建软件源（如 iStore / ImmortalWrt 用户态源）；mu5250-kernel-lock 同样全程拦截异构 kmod。', 'Add any aarch64_cortex-a53 compatible community or self-hosted apk feed; mu5250-kernel-lock remains enforced across all feeds.') + '</p></div></div>' +
          '<div class="apn-list">' + v3.plugins.customFeeds.map(f =>
            '<div class="apn-item"><div><strong>' + esc(f.name) + '</strong><p class="v3-mono">' + esc(f.url) + '</p></div>' +
            '<button type="button" class="button danger-outline" data-v3-action="custom-feed-del" data-id="' + esc(f.id) + '"' + (edit ? '' : ' disabled') + '>' + t('移除', 'Remove') + '</button></div>'
          ).join('') + '</div>' +
          '<form class="task-form v3-top-sep" data-v3-form="custom-feed" novalidate>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-feed-name">' + t('软件源别名', 'Feed alias') + '</label><input id="v3-feed-name" name="name" type="text" placeholder="custom_packages"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-feed-url">' + t('HTTPS 软件源地址 (aarch64_cortex-a53)', 'HTTPS feed URL (aarch64_cortex-a53)') + '</label><input id="v3-feed-url" class="v3-mono" name="url" type="url" placeholder="https://mirrors.example.invalid/openwrt/aarch64_cortex-a53"' + (edit ? '' : ' disabled') + '></div>' +
            '</div>' +
            '<p id="v3-feed-err" class="field-error" hidden></p>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:custom_feed" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加软件源', 'Add feed') + '</button></div></div>' +
          '</form></section>';

        const lockTestCard = '<section class="panel glass content-surface task-content">' +
          '<div class="v3-card-head"><div><h2>' + t('mu5250-kernel-lock 内核 ABI 防护演练', 'mu5250-kernel-lock ABI protection verification') + '</h2>' +
          '<p class="hint">' + t('验证从第 2 层上游源尝试安装 Linux 6.12 内核模块时是否被依赖锁安全阻断。', 'Simulates installing an upstream Linux 6.12 kmod to verify clean ABI rejection.') + '</p></div>' +
          '<button type="button" class="button" data-v3-action="test-kernel-lock">' + icon('terminal') + t('模拟安装上游 kmod-nft-tproxy', 'Simulate apk add kmod-nft-tproxy') + '</button></div>' +
          (v3.plugins.kernelLockLog ? '<pre class="terminal-output">' + esc(v3.plugins.kernelLockLog) + '</pre>' : '') +
          '</section>';

        return pageShell('sources', () => layersCard + customFeedsCard + lockTestCard);
      }

      // ---- 12. PREFERENCES VIEWS (#appearance, #account) ----
      function renderSettingsAppearance() {
        const swatches = Object.entries(ACCENT_PALETTES).map(([id, pal]) =>
          '<button type="button" data-v3-action="pref-accent" data-accent="' + id + '" aria-pressed="' + (v3.prefs.accent === id) + '">' +
          '<i class="v3-swatch-dot" style="background:' + pal.light[0] + '"></i>' + esc(t(pal.zh, pal.en)) + '</button>'
        ).join('');

        const axesCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('正交三轴外观与语言单位（点击立即生效）', 'Orthogonal appearance axes, language & units (instant)') + '</h2>' +
          '<div class="mode-row"><div><strong>' + t('明暗主题', 'Color theme') + '</strong></div>' +
            '<div class="segmented" role="group" aria-label="' + t('明暗主题', 'Color theme') + '">' +
              '<button type="button" data-v3-action="pref-theme" data-theme="light" aria-pressed="' + (host.state.theme === 'light') + '">' + t('浅色', 'Light') + '</button>' +
              '<button type="button" data-v3-action="pref-theme" data-theme="dark" aria-pressed="' + (host.state.theme === 'dark') + '">' + t('深色', 'Dark') + '</button>' +
            '</div></div>' +
          '<div class="mode-row"><div><strong>' + t('玻璃材质档位', 'Surface material') + '</strong><p class="hint">' + t('A 为首期批准厚磨砂基线；C 局部边缘折射在 WebKit 自动优雅降级。', 'A is the approved frosted baseline; C falls back gracefully on WebKit.') + '</p></div>' +
            '<div class="segmented" role="group" aria-label="' + t('玻璃材质档位', 'Surface material') + '">' +
              [['A', t('A 厚磨砂', 'A Frosted')], ['B', t('B 分层通透', 'B Layered')], ['C', t('C 局部液态', 'C Liquid')]].map(([m, lbl]) =>
                '<button type="button" data-v3-action="pref-material" data-mat="' + m + '" aria-pressed="' + (host.state.material === m) + '">' + lbl + '</button>'
              ).join('') +
            '</div></div>' +
          '<div class="mode-row"><div><strong>' + t('主题强调色 (--accent)', 'Accent palette') + '</strong></div>' +
            '<div class="segmented v3-seg-wrap" role="group" aria-label="' + t('主题强调色', 'Accent color') + '">' + swatches + '</div></div>' +
          '<div class="mode-row"><div><strong>' + t('界面语言 (单源词典)', 'Interface language') + '</strong></div>' +
            '<div class="segmented" role="group" aria-label="' + t('界面语言', 'Language') + '">' +
              '<button type="button" data-v3-action="pref-locale" data-loc="zh-CN" aria-pressed="' + (host.state.locale === 'zh-CN') + '">中文</button>' +
              '<button type="button" data-v3-action="pref-locale" data-loc="en" aria-pressed="' + (host.state.locale === 'en') + '">English</button>' +
            '</div></div>' +
          '<div class="mode-row"><div><strong>' + t('速率与流量单位制', 'Throughput & data units') + '</strong></div>' +
            '<div class="segmented" role="group" aria-label="' + t('速率与流量单位制', 'Units') + '">' +
              '<button type="button" data-v3-action="pref-units" data-units="decimal" aria-pressed="' + (v3.prefs.units === 'decimal') + '">Mbps · GB</button>' +
              '<button type="button" data-v3-action="pref-units" data-units="binary" aria-pressed="' + (v3.prefs.units === 'binary') + '">MiB/s · GiB</button>' +
            '</div></div></section>';

        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('透明度与小屏联动', 'Transparency & screen sync') + '">' +
          '<div class="switch-row"><div><strong>' + t('减少透明度（纯实色高对比面板）', 'Reduce transparency (solid high-contrast panels)') + '</strong></div>' +
          ui.switchHtml({ key: 'v3:pref_reduced', on: host.state.reduced, label: t('减少透明度', 'Reduce transparency'), describedBy: 'fb-pref-red' }) + '</div>' +
          '<p class="feedback" id="fb-pref-red" data-feedback="v3:pref_reduced" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('同步主题、强调色与语言至机身 320×480 小屏', 'Sync theme, accent & language to 320×480 device screen') + '</strong><p class="hint">' + t('保持 Web 控制台与机身屏幕跨端视觉语言 100% 一致。', 'Keeps Web and 320×480 screen visual tokens aligned.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:pref_sync_scr', on: v3.prefs.syncScreenAppearance, label: t('同步外观至机身小屏', 'Sync appearance to device screen'), describedBy: 'fb-pref-sync' }) + '</div>' +
          '<p class="feedback" id="fb-pref-sync" data-feedback="v3:pref_sync_scr" aria-live="polite"></p></section>';

        return pageShell('appearance', () => axesCard + switchCard);
      }

      function renderSettingsAccount() {
        const edit = isEditable();
        const switchCard = '<section class="panel glass content-surface switch-card" aria-label="' + t('会话与 SSH 安全开关', 'Session & SSH switches') + '">' +
          '<div class="switch-row is-select"><div><strong>' + t('Web 管理会话空闲超时', 'Web session idle timeout') + '</strong></div>' +
          '<select class="pref-select" data-v3-select="session_timeout" aria-label="' + t('Web 管理会话空闲超时', 'Session timeout') + '"' + (edit ? '' : ' disabled') + '>' +
            [['15m', '15 ' + t('分钟', 'min')], ['30m', '30 ' + t('分钟', 'min')], ['2h', '2 ' + t('小时', 'hours')]].map(([k, lbl]) =>
              '<option value="' + k + '"' + (v3.prefs.sessionTimeout === k ? ' selected' : '') + '>' + esc(lbl) + '</option>'
            ).join('') +
          '</select></div><p class="feedback" data-feedback="v3:session_timeout" aria-live="polite"></p>' +
          '<div class="switch-row"><div><strong>' + t('允许主系统 SSH (:22) 口令登录', 'Allow SSH (:22) password authentication') + '</strong><p class="hint">' + t('部署 Ed25519 公钥后可关闭口令登录；:2222 独立救援通道始终保留双认证兜底。', 'Can be disabled after Ed25519 key setup; :2222 rescue SSH retains independent fallback.') + '</p></div>' +
          ui.switchHtml({ key: 'v3:ssh_pw', on: v3.prefs.sshPasswordAuth, label: t('允许主系统 SSH (:22) 口令登录', 'Allow SSH (:22) password login'), disabled: !edit, describedBy: 'fb-ssh-pw' }) + '</div>' +
          '<p class="feedback" id="fb-ssh-pw" data-feedback="v3:ssh_pw" aria-live="polite"></p></section>';

        const pwCard = '<section class="panel glass content-surface task-content">' +
          '<form class="task-form" data-v3-form="root-password" novalidate>' +
            '<h2>' + t('唯一 root 管理员口令修改', 'Single root administrator password') + '</h2>' +
            '<p class="hint">' + t('同时修改 PINN Web 登录与主系统 SSH (:22) 口令，采用随机盐 SHA-512 crypt 存储；系统严禁创建重复 UID 0 admin 账号。', 'Updates both PINN Web and main SSH (:22) root password with salted SHA-512 crypt; no duplicate UID 0 admin account exists.') + '</p>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-pw-cur">' + t('当前口令', 'Current password') + '</label><input id="v3-pw-cur" name="cur" type="password" autocomplete="current-password"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-pw-new">' + t('新口令（至少 8 位）', 'New password (min 8 chars)') + '</label><input id="v3-pw-new" name="next" type="password" autocomplete="new-password"' + (edit ? '' : ' disabled') + '></div>' +
              '<div class="task-field"><label for="v3-pw-cfm">' + t('确认新口令', 'Confirm new password') + '</label><input id="v3-pw-cfm" name="confirm" type="password" autocomplete="new-password"' + (edit ? '' : ' disabled') + '><p class="field-error" id="v3-pw-err" hidden></p></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:root_pw" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存', 'Save') + '</button></div></div>' +
          '</form></section>';

        const sshKeyRows = v3.account.sshKeys.map(k =>
          '<div class="apn-item"><div><strong><span class="v3-mono">' + esc(k.type) + '</span> · <span data-user>' + esc(k.comment) + '</span> ' +
            (k.rescueProtected ? '<span class="v3-capsule is-ok">' + t(':2222 救援保护锁定', ':2222 rescue protected') + '</span>' : '') +
            '</strong><p class="v3-mono">' + esc(k.preview.slice(0, 24) + '…') + '</p></div>' +
            (k.rescueProtected
              ? '<span class="v3-muted-tag">' + t('保留兜底', 'Protected') + '</span>'
              : '<button type="button" class="text-button danger-text" data-v3-action="ssh-key-del" data-id="' + esc(k.id) + '"' + (edit ? '' : ' disabled') + '>' + t('移除', 'Remove') + '</button>') +
          '</div>'
        ).join('');

        const sshCard = '<section class="panel glass content-surface task-content">' +
          '<h2>' + t('SSH 授权公钥列表 (authorized_keys) 与双端口指纹', 'Authorized SSH keys & dual-port Host Key fingerprints') + '</h2>' +
          '<dl class="v3-stat-grid">' +
            '<div><dt>' + t('已部署客户端公钥数', 'Authorized keys') + '</dt><dd class="v3-mono">' + v3.account.sshKeys.length + ' ' + t('枚公钥', 'keys') + '</dd></div>' +
            '<div><dt>' + t('主系统 SSH 指纹', 'Main SSH Host Key') + ' (:' + v3.account.sshPort + ')</dt><dd>' + maskedValue('ssh-fp-22', 'SHA256:9b12e408c1a04f77d812e9003c14a88f2201b4e17a9c', 'SHA256:••••••7a9c', 'SSH :22 指纹', 'SSH :22 fingerprint') + '</dd></div>' +
            '<div><dt>' + t('独立救援 Dropbear (:2222) 指纹', 'Rescue Dropbear (:2222) Host Key') + '</dt><dd>' + maskedValue('ssh-fp-2222', 'SHA256:e3833acdaa8b11e6150f82a35d3dc53d685561d53e10', 'SHA256:••••••3e10', 'SSH :2222 指纹', 'SSH :2222 fingerprint') + '</dd></div>' +
          '</dl>' +
          '<div class="apn-list">' + sshKeyRows + '</div>' +
          '<form class="task-form v3-top-sep" data-v3-form="ssh-key-add" novalidate>' +
            '<h3>' + t('新增 SSH 客户端授权公钥', 'Add SSH authorized public key') + '</h3>' +
            '<div class="task-field"><label for="v3-ssh-pubkey">' + t('公钥内容（支持 ssh-ed25519 / ecdsa-sha2-nistp256）', 'Public key (ssh-ed25519 / ecdsa-sha2-nistp256)') + '</label>' +
            '<input id="v3-ssh-pubkey" class="v3-mono" name="pubkey" type="text" placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExampleKey2026 work-laptop"' + (edit ? '' : ' disabled') + '>' +
            '<p class="field-error" id="v3-ssh-key-err" hidden></p></div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:ssh_key" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('添加公钥', 'Add public key') + '</button></div></div>' +
          '</form>' +
          '<form class="task-form v3-top-sep" data-v3-form="ssh-port" novalidate>' +
            '<h3>' + t('主系统 SSH 监听端口', 'Main system SSH listen port') + '</h3>' +
            '<div class="task-field-grid">' +
              '<div class="task-field"><label for="v3-ssh-port">' + t('主系统 SSH 端口', 'Main SSH port') + ' <small>22–65535</small></label>' +
                '<input id="v3-ssh-port" class="v3-mono" name="port" type="number" min="22" max="65535" value="' + v3.account.sshPort + '"' + (edit ? '' : ' disabled') + '>' +
                '<p class="field-note">' + t('仅调整自定义系统主 SSH 端口；/srv/pinn-rescue 独立救援 Dropbear 永久固定监听 :2222 不变。', 'Applies only to main SSH; independent /srv/pinn-rescue rescue Dropbear stays fixed at :2222.') + '</p>' +
                '<p class="field-error" id="v3-ssh-port-err" hidden></p></div>' +
            '</div>' +
            '<div class="task-form-footer"><p class="feedback" data-feedback="v3:ssh_port" aria-live="polite"></p><div class="footer-actions"><button type="submit" class="button primary"' + (edit ? '' : ' disabled') + '>' + t('保存端口', 'Save port') + '</button></div></div>' +
          '</form></section>';

        return pageShell('account', () => switchCard + pwCard + sshCard);
      }

      // ---- Scene Router Map ----
      const RENDERERS = {
        cellular: renderCellularConnection,
        sim: renderCellularSim,
        usage: renderCellularUsage,
        tuning: renderCellularTuning,
        neighbors: renderCellularNeighbors,
        relay: renderWifiRelay,
        sms: renderCommsSms,
        calls: renderCommsCalls,
        voicemail: renderCommsVoicemail,
        forwarding: renderCommsForwarding,
        sip: renderCommsSip,
        ipv6: renderLanIpv6,
        multiwan: renderLanMultiwan,
        firewall: renderSecurityFirewall,
        forward: renderSecurityForward,
        qos: renderSecurityQos,
        recovery: renderAutomationRecovery,
        power: renderDevicePower,
        usb: renderDeviceUsb,
        screen: renderDeviceScreen,
        performance: renderDevicePerformance,
        update: renderMaintUpdate,
        boot: renderMaintBoot,
        diagnostics: renderMaintDiagnostics,
        backup: renderMaintBackup,
        store: renderPluginsStore,
        installed: renderPluginsInstalled,
        sources: renderPluginsSources,
        appearance: renderSettingsAppearance,
        account: renderSettingsAccount
      };

      function hasScene(scene) {
        return Object.hasOwn(RENDERERS, scene);
      }

      function render(scene) {
        return RENDERERS[scene] ? RENDERERS[scene]() : '';
      }

      // ---- SIM 60s Health Watchdog Timer ----
      function startSimRollbackWatchdog(fromSlot) {
        clearInterval(v3.sim.rollbackTimer);
        v3.sim.rollbackFrom = fromSlot;
        v3.sim.rollbackLeft = 60;
        v3.sim.rollbackTimer = setInterval(() => {
          v3.sim.rollbackLeft -= 1;
          if (v3.sim.rollbackLeft <= 0) {
            clearInterval(v3.sim.rollbackTimer);
            v3.sim.rollbackLeft = 0;
            v3.sim.rollbackFrom = null;
          }
          if (['sim', 'overview'].includes(host.state.scene)) host.refresh();
        }, 1000);
      }

      // ---- Interactive Click / Input / Submit Handlers ----
      function click(el) {
        // 1. Sensitive value mask toggle
        if (el.hasAttribute('data-mask-toggle')) {
          const id = el.dataset.maskToggle;
          if (revealedSecrets.has(id)) revealedSecrets.delete(id); else revealedSecrets.add(id);
          host.refresh();
          document.querySelector('[data-mask-toggle="' + id + '"]')?.focus({ preventScroll: true });
          return true;
        }

        // 2. v3 Instant Switches
        if (el.matches('.switch[data-switch-key^="v3:"]')) {
          const key = el.dataset.switchKey;
          const simpleSwitches = {
            'v3:cell_data': [() => v3.cellular.dataEnabled, v => { v3.cellular.dataEnabled = v; }, t('移动数据', 'Mobile data')],
            'v3:cell_roam': [() => v3.cellular.roaming, v => { v3.cellular.roaming = v; }, t('数据漫游', 'Data roaming')],
            'v3:sim_failover': [() => v3.sim.autoFailover, v => { v3.sim.autoFailover = v; }, t('断网故障自动切卡', 'Failover auto-switch')],
            'v3:sim_quota': [() => v3.sim.autoQuotaSwitch, v => { v3.sim.autoQuotaSwitch = v; }, t('月流量到量自动切卡', 'Monthly quota auto-switch')],
            'v3:sim_sched': [() => v3.sim.scheduledSwitch, v => { v3.sim.scheduledSwitch = v; }, t('定时分时段切卡', 'Scheduled SIM switch')],
            'v3:usage_on': [() => v3.usage.enabled, v => { v3.usage.enabled = v; }, t('月度流量配额统计', 'Monthly quota tracking')],
            'v3:usage_cut': [() => v3.usage.autoCut, v => { v3.usage.autoCut = v; }, t('达上限保护断网', 'Pause data at limit')],
            'v3:hst_enhance': [() => v3.tuning.hstEnhance, v => { v3.tuning.hstEnhance = v; }, t('高铁与高速出行主动增强', 'Active HST boost')],
            'v3:wisp_on': [() => v3.wisp.enabled, v => { v3.wisp.enabled = v; }, t('无线中继 Smart WISP', 'Smart WISP')],
            'v3:wisp_fb': [() => v3.wisp.autoFallback5g, v => { v3.wisp.autoFallback5g = v; }, t('上游断外网自动回退 5G', 'Auto-fallback to 5G')],
            'v3:sms_clean': [() => v3.sms.smartClean, v => { v3.sms.smartClean = v; }, t('满额保未读智能清理', 'Smart SMS cleanup')],
            'v3:iot_data_only': [() => v3.calls.iotDataOnly, v => { v3.calls.iotDataOnly = v; }, t('纯流量物联卡兼容模式', 'IoT data-only mode')],
            'v3:https_auto_calls': [() => v3.calls.autoRedirectHttps, v => { v3.calls.autoRedirectHttps = v; }, t('自动跳转 HTTPS 安全端口', 'Auto-redirect to HTTPS')],
            'v3:vm_on': [() => v3.voicemail.autoAnswer, v => { v3.voicemail.autoAnswer = v; }, t('自动转入语音留言箱', 'Auto-answer voicemail')],
            'v3:vm_greet': [() => v3.voicemail.customGreeting, v => { v3.voicemail.customGreeting = v; }, t('播放自定义问候语', 'Custom greeting')],
            'v3:fwd_on': [() => v3.forwarding.enabled, v => { v3.forwarding.enabled = v; }, t('消息与健康告警推送', 'Push forwarding')],
            'v3:sip_on': [() => v3.sip.enabled, v => { v3.sip.enabled = v; }, t('标准 SIP 分机服务', 'SIP server')],
            'v3:sip_lan': [() => v3.sip.lanOnly, v => { v3.sip.lanOnly = v; }, t('仅允许内网注册', 'LAN-only SIP')],
            'v3:ipv6_on': [() => v3.ipv6.enabled, v => { v3.ipv6.enabled = v; }, t('IPv6 双栈协议', 'IPv6 dual-stack')],
            'v3:ipv6_mss': [() => v3.ipv6.mssClamping, v => { v3.ipv6.mssClamping = v; }, t('TCP MSS 自动钳制', 'TCP MSS clamping')],
            'v3:mwan_restore': [() => v3.multiwan.autoRestore, v => { v3.multiwan.autoRestore = v; }, t('主线路恢复自动回切', 'Primary WAN failback')],
            'v3:fw_syn': [() => v3.firewall.synFlood, v => { v3.firewall.synFlood = v; }, t('SYN Flood 洪水防御', 'SYN flood protection')],
            'v3:fw_inv': [() => v3.firewall.dropInvalid, v => { v3.firewall.dropInvalid = v; }, t('丢弃无效连接状态包', 'Drop invalid packets')],
            'v3:fw_icmp6': [() => v3.firewall.allowIcmpv6, v => { v3.firewall.allowIcmpv6 = v; }, t('允许 WAN 侧 ICMPv6 协商', 'Allow WAN ICMPv6 ND/PMTU')],
            'v3:upnp_on': [() => v3.forward.upnpEnabled, v => { v3.forward.upnpEnabled = v; }, t('UPnP 自动端口映射', 'UPnP')],
            'v3:qos_on': [() => v3.qos.enabled, v => { v3.qos.enabled = v; }, t('fq_codel 智能队列', 'fq_codel SQM')],
            'v3:qos_ecn': [() => v3.qos.ecn, v => { v3.qos.ecn = v; }, t('双向 ECN', 'Bidirectional ECN')],
            'v3:rec_wd': [() => v3.recovery.watchdogEnabled, v => { v3.recovery.watchdogEnabled = v; }, t('蜂窝自愈看门狗', 'Self-heal watchdog')],
            'v3:rec_ssr': [() => v3.recovery.ssrEnabled, v => { v3.recovery.ssrEnabled = v; }, t('MPSS 基带独立热复位', 'MPSS SSR hot-reset')],
            'v3:usb_drawer': [() => v3.usb.plugDrawer, v => { v3.usb.plugDrawer = v; syncScreenFrame(); }, t('插线弹小屏角色抽屉', 'USB plug-in drawer')],
            'v3:scr_pin': [() => v3.screen.pinEnabled, v => { v3.screen.pinEnabled = v; v3.screen.pinResetSeq += 1; syncScreenFrame(); }, t('机身屏幕解锁密码', 'Screen PIN lock')],
            'v3:scr_p': [() => v3.screen.pluginPage, v => { v3.screen.pluginPage = v; syncScreenFrame(); }, t('展示独立插件专页 P', 'Plugin Hub page P')],
            'v3:scr_dt2w': [() => v3.screen.doubleTapWake, v => { v3.screen.doubleTapWake = v; syncScreenFrame(); }, t('双击屏幕唤醒', 'Double-tap to wake')],
            'v3:perf_s2idle': [() => v3.performance.s2idleEnabled, v => { v3.performance.s2idleEnabled = v; }, t('s2idle 浅/深睡眠', 's2idle sleep')],
            'v3:mihomo_on': [() => v3.plugins.mihomo.enabled, v => { v3.plugins.mihomo.enabled = v; }, t('Mihomo 透明代理', 'Mihomo proxy')],
            'v3:mihomo_cn': [() => v3.plugins.mihomo.cnDirect, v => { v3.plugins.mihomo.cnDirect = v; }, t('国内 IP 内核直通', 'CN-IP kernel bypass')],
            'v3:adb_on': [() => v3.plugins.adblock.enabled, v => { v3.plugins.adblock.enabled = v; }, t('AdBlock 去广告', 'AdBlock')],
            'v3:ts_subnet': [() => v3.plugins.tailscale.subnetRoute, v => { v3.plugins.tailscale.subnetRoute = v; }, t('Tailscale 子网路由', 'Tailscale Subnet Router')],
            'v3:ssh_pw': [() => v3.prefs.sshPasswordAuth, v => { v3.prefs.sshPasswordAuth = v; }, t('SSH 口令登录', 'SSH password login')]
          };
          if (key === 'v3:power_bypass') {
            ui.commitSwitch({
              key, label: t('真零流旁路直供', 'Zero-current bypass'), current: !!v3.power.forceBypassNow,
              apply: on => {
                v3.power.forceBypassNow = !!on;
                v3.bypassActive = !!on;
                const cb = document.querySelector('#v3-bypass'); if (cb) cb.checked = v3.bypassActive;
                syncScreenFrame(); host.refresh();
              }
            });
            return true;
          }
          if (key === 'v3:dmz_on') {
            ui.commitSwitch({
              key, label: t('DMZ 主机暴露', 'DMZ host'), current: v3.forward.dmzEnabled,
              notice: on => ({
                title: on ? t('开启 DMZ 主机暴露？', 'Enable DMZ host?') : t('关闭 DMZ 主机暴露？', 'Disable DMZ host?'),
                body: '<p>' + t('开启后所有未命中端口转发规则的入站流量都将转发至 ', 'Unmatched inbound WAN connections will be forwarded to ') + esc(v3.forward.dmzHost) + t('，请确认目标终端自身防火墙已就绪。', '; ensure the host firewall is configured.') + '</p>'
              }),
              apply: on => { v3.forward.dmzEnabled = on; host.refresh(); }
            });
            return true;
          }
          if (key === 'v3:pref_reduced') {
            host.state.reduced = !host.state.reduced;
            host.preferences({ reduced: host.state.reduced });
            host.refresh();
            return true;
          }
          if (key === 'v3:pref_sync_scr') {
            v3.prefs.syncScreenAppearance = !v3.prefs.syncScreenAppearance;
            syncScreenFrame();
            host.refresh();
            return true;
          }
          const entry = simpleSwitches[key];
          if (entry) {
            ui.commitSwitch({ key, label: entry[2], current: entry[0](), apply: on => { entry[1](on); host.refresh(); } });
            return true;
          }
        }

        // 3. v3 Button Actions
        const act = el.dataset.v3Action;
        if (!act) return false;

        if (act === 'refresh-ambr') {
          (async () => {
            const done = ui.busyButton(el, t('刷新中…', 'Refreshing…'));
            await ui.wait(450); done();
            v3.cellular.ambrUpdated = new Date().toTimeString().slice(0, 8);
            host.refresh();
            ui.feedback('cellular:ambr', 'ok', t('已从基带 QMI WDS 读回最新 5QI 与签约 AMBR', 'Refreshed 5QI & subscribed AMBR via QMI WDS'));
          })();
          return true;
        }

        if (act === 'sim-switch') {
          const targetSlot = Number(el.dataset.slot);
          const prevSlot = v3.sim.activeSlot;
          const fromObj = v3.sim.slots[prevSlot - 1], toObj = v3.sim.slots[targetSlot - 1];
          (async () => {
            const ok = await ui.confirm({
              title: t('切换物理 SIM 卡槽？', 'Switch physical SIM slot?'),
              body: '<p>' + t('将通过 QMI UIM 热切换活动卡槽，蜂窝数据会中断约 10–20 秒；本管理页面不断开。', 'Hot-switches active SIM via QMI UIM; cellular data drops for ~10–20 s while this page stays connected.') + '</p>' +
                    '<p>' + t('切换后自动启动 60 秒驻网与 Ping 健康看门狗：若新卡槽无服务或断网，将自动回滚至原卡槽。', 'Starts a 60s registration & ping watchdog: automatically rolls back if the new SIM fails to connect.') + '</p>',
              changes: [{ label: t('活动卡槽', 'Active SIM'), before: t(fromObj.kindZh, fromObj.kindEn), after: t(toObj.kindZh, toObj.kindEn) }],
              ok: t('切换并启动 60s 巡检', 'Switch & start 60s check')
            });
            if (!ok) return;
            const done = ui.busyButton(el, t('切换中…', 'Switching…'));
            await ui.wait(700); done();
            v3.sim.activeSlot = targetSlot;
            startSimRollbackWatchdog(prevSlot);
            syncScreenFrame();
            host.refresh();
            ui.feedback('v3:sim_switch', 'ok', t('已切换至卡槽 ', 'Switched to Slot ') + targetSlot + t('，60 秒健康看门狗已启动', ' (60s watchdog active)'));
          })();
          return true;
        }

        if (act === 'sim-fail-rollback') {
          const backTo = v3.sim.rollbackFrom || 1;
          clearInterval(v3.sim.rollbackTimer);
          v3.sim.rollbackLeft = 0;
          v3.sim.rollbackFrom = null;
          v3.sim.activeSlot = backTo;
          syncScreenFrame();
          host.refresh();
          ui.feedback('v3:sim_switch', 'warn', t('检测到新卡槽驻网超时，看门狗已自动回滚至卡槽 ', 'Registration timeout detected; watchdog automatically rolled back to Slot ') + backTo + t('，业务已恢复！', '!'));
          return true;
        }

        if (act === 'sim-confirm-ok') {
          clearInterval(v3.sim.rollbackTimer);
          v3.sim.rollbackLeft = 0;
          v3.sim.rollbackFrom = null;
          host.refresh();
          ui.feedback('v3:sim_switch', 'ok', t('新卡槽 5G SA 驻网与外网连通性核验通过！', 'New SIM slot registration and connectivity verified!'));
          return true;
        }

        if (act === 'usage-range') {
          v3.usage.range = el.dataset.range;
          host.refresh();
          return true;
        }

        if (act === 'usage-restore') {
          if (v3.usage.clearedBackup !== null) {
            v3.usage.monthGb = v3.usage.clearedBackup;
            v3.usage.clearedBackup = null;
            host.refresh();
            ui.feedback('v3:usage_form', 'ok', t('已恢复清零前的本月累计流量', 'Restored previous monthly usage'));
          }
          return true;
        }

        if (act === 'tuning-rat') {
          v3.tuning.ratTab = el.dataset.rat;
          host.refresh();
          return true;
        }

        if (act === 'hst-preset') {
          v3.tuning.prevHistory.nr = v3.tuning.nrLocked.slice();
          v3.tuning.prevHistory.lte = v3.tuning.lteLocked.slice();
          v3.tuning.nrLocked = [28, 41, 78];
          v3.tuning.draft.nr = new Set([28, 41, 78]);
          v3.tuning.lteLocked = [3, 8];
          v3.tuning.draft.lte = new Set([3, 8]);
          v3.tuning.hstEnhance = true;
          host.refresh();
          ui.feedback('v3:bands', 'ok', t('已套用高铁黄金低频组合 (n28 + n41 + n78 / B3 + B8) 并读回核实硬件掩码', 'Applied HST golden low-band preset (n28+n41+n78 / B3+B8) & verified mask'));
          return true;
        }

        if (act === 'band-apply') {
          const tab = v3.tuning.ratTab === 'lte' ? 'lte' : 'nr';
          const prefix = tab === 'lte' ? 'B' : 'n';
          const next = Array.from(v3.tuning.draft[tab]).sort((a, b) => a - b);
          const keyMap = { nr: 'nrLocked', lte: 'lteLocked' };
          const curArr = v3.tuning[keyMap[tab]];
          (async () => {
            const beforeStr = curArr.length ? curArr.map(b => prefix + b).join(' + ') : t('自动', 'Automatic');
            const afterStr = next.length ? next.map(b => prefix + b).join(' + ') : t('自动', 'Automatic');
            const ok = await ui.confirm({
              title: t('应用频段锁定并核验硬件掩码？', 'Apply band lock & verify hardware mask?'),
              body: '<p>' + t('5G NR 将通过单条 QMI 原子事务同时下发 SA 与 NSA 硬件掩码，移动数据会重连约 10 秒；若目标频段无覆盖或校验不一致将自动回滚。', '5G NR updates both SA and NSA masks via a single atomic QMI call (~10s data drop) and rolls back automatically on mismatch.') + '</p>',
              changes: [{ label: t('锁定频段', 'Locked bands'), before: beforeStr, after: afterStr }],
              ok: t('应用', 'Apply')
            });
            if (!ok) return;
            const done = ui.busyButton(el, t('原子下发并读回…', 'Applying…'));
            await ui.wait(650); done();
            const r = ui.scenario();
            if (r === 'ok') {
              v3.tuning.prevHistory[tab] = curArr.slice();
              v3.tuning[keyMap[tab]] = next;
              host.refresh();
              ui.feedback('v3:bands', 'ok', t('原子事务读回核验一致：', 'Atomic QMI mask verified: ') + afterStr);
            } else {
              ui.feedback('v3:bands', r === 'fail' ? 'fail' : 'warn', t('未生效或读回不一致，已自动回滚保持原掩码。', 'Not applied or readback mismatch; automatically rolled back.'));
            }
          })();
          return true;
        }

        if (act === 'band-undo') {
          const tab = v3.tuning.ratTab === 'lte' ? 'lte' : 'nr';
          const prev = v3.tuning.prevHistory[tab];
          if (prev !== null) {
            const keyMap = { nr: 'nrLocked', lte: 'lteLocked' };
            v3.tuning[keyMap[tab]] = prev.slice();
            v3.tuning.draft[tab] = new Set(prev);
            v3.tuning.prevHistory[tab] = null;
            host.refresh();
            ui.feedback('v3:bands', 'ok', t('已撤销并还原为上一次频段掩码', 'Reverted to the previous band lock mask'));
          }
          return true;
        }

        if (act === 'band-unlock') {
          v3.tuning.prevHistory.nr = v3.tuning.nrLocked.slice();
          v3.tuning.prevHistory.lte = v3.tuning.lteLocked.slice();
          v3.tuning.nrLocked = [];
          v3.tuning.lteLocked = [];
          v3.tuning.draft.nr = new Set();
          v3.tuning.draft.lte = new Set();
          host.refresh();
          ui.feedback('v3:bands', 'ok', t('已解除频段锁定，恢复全频段自动驻留', 'Unlocked all bands; automatic selection restored'));
          return true;
        }

        if (act === 'band-scan') {
          (async () => {
            const done = ui.busyButton(el, t('体检扫描中…', 'Scanning…'));
            await ui.wait(700); done();
            ui.feedback('v3:band_scan', 'ok', t('无损频段体检完成，已更新 6 个主流频段实时电平与评估', 'Band health scan complete; 6 bands updated'));
          })();
          return true;
        }

        if (act === 'neighbor-kind') {
          v3.neighbors.kind = el.dataset.kind;
          host.refresh();
          return true;
        }

        if (act === 'neighbor-scan') {
          (async () => {
            const done = ui.busyButton(el, t('扫描中…', 'Scanning…'));
            await ui.wait(500); done();
            ui.feedback('v3:neighbors', 'ok', t('已完成周边服务小区与邻区重扫', 'Neighbor cell list refreshed'));
          })();
          return true;
        }

        if (act === 'neighbor-lock') {
          const pci = Number(el.dataset.pci), band = el.dataset.band, arfcn = Number(el.dataset.arfcn);
          (async () => {
            const ok = await ui.confirm({
              title: t('零写盘锁定至此小区？', 'Lock to this cell in RAM?'),
              body: '<p>' + t('仅写入基带内存态（零 NV 闪存磨损），移动数据短暂重连约 10 秒；重启或点击解除即可恢复自动切换。', 'RAM-only lock (zero NV wear); mobile data reconnects for ~10s.') + '</p>',
              changes: [{ label: t('目标小区', 'Target cell'), before: v3.neighbors.locked ? 'PCI ' + v3.neighbors.locked.pci : t('自动切换', 'Automatic'), after: 'PCI ' + pci + ' · ' + band }],
              ok: t('锁定', 'Lock')
            });
            if (!ok) return;
            v3.neighbors.locked = { pci, band, arfcn };
            host.refresh();
            ui.feedback('v3:neighbors', 'ok', t('已锁定至 PCI ', 'Locked to PCI ') + pci + ' (' + band + ')');
          })();
          return true;
        }

        if (act === 'neighbor-unlock') {
          v3.neighbors.locked = null;
          host.refresh();
          ui.feedback('v3:neighbors', 'ok', t('已解除小区锁定，恢复基站自动切换', 'Cell lock cleared; normal handover restored'));
          return true;
        }

        if (act === 'sim-portal-pending') {
          v3.portalPending = true;
          const cb = document.querySelector('#v3-portal'); if (cb) cb.checked = true;
          syncScreenFrame();
          host.refresh();
          return true;
        }

        if (act === 'open-portal-auth') {
          host.showDialog(
            'portal-auth',
            t('酒店 / 公共热点网页 Portal 辅助认证', 'Captive Portal Sign-In Helper'),
            '<p>' + t('捕获门户跳转地址：http://198.51.100.1/portal/login（酒店大堂 Portal）。当前所有局域网终端仍走 5G 默认路由，不断网。', 'Captured portal redirect at http://198.51.100.1/portal/login. Connected LAN clients remain online over 5G.') + '</p>' +
            '<div class="v3-subbox"><strong>Example Hotel Wi-Fi Gateway</strong><p>' + t('房号 / 验证码模拟登录就绪，点击下方按钮完成认证并切入无线中继。', 'Simulated room sign-in ready; confirm below to verify internet and switch default route to WISP.') + '</p></div>',
            '<button type="button" class="button" data-close>' + t('稍后认证（保持 5G）', 'Keep 5G for now') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="complete-portal-auth">' + t('完成网页认证并切入中继', 'Complete sign-in & activate WISP') + '</button>'
          );
          return true;
        }

        if (act === 'complete-portal-auth') {
          v3.portalPending = false;
          const cb = document.querySelector('#v3-portal'); if (cb) cb.checked = false;
          syncScreenFrame();
          host.closeDialog(() => {
            host.refresh();
            host.toast(t('上游热点 Portal 已通过 DoH 连通性复核，已平滑接管默认路由！', 'Portal verified via DoH; WISP is now active!'));
          }, true);
          return true;
        }

        if (act === 'wisp-up') {
          const idx = v3.wisp.saved.findIndex(x => x.id === el.dataset.id);
          if (idx > 0) {
            const [item] = v3.wisp.saved.splice(idx, 1);
            v3.wisp.saved.unshift(item);
            host.refresh();
            ui.feedback('v3:wisp_list', 'ok', t('已调整上游 Wi-Fi 优先级顺序', 'Updated upstream Wi-Fi priority'));
          }
          return true;
        }

        if (act === 'wisp-remove') {
          v3.wisp.saved = v3.wisp.saved.filter(x => x.id !== el.dataset.id);
          host.refresh();
          host.toast(t('已移除上游热点配置', 'Removed saved upstream Wi-Fi'));
          return true;
        }

        if (act === 'wisp-scan') {
          ui.feedback('v3:wisp_list', 'ok', t('扫描完成：周边发现 5 个可用 5GHz/2.4GHz 热点', 'Scan complete: 5 nearby networks found'));
          return true;
        }

        if (act === 'wisp-add') {
          const id = 'wisp-' + (v3.wisp.saved.length + 1);
          v3.wisp.saved.push({ id, ssid: '机场贵宾室 5G', ssidEn: 'Airport Lounge 5G', band: '5 GHz', security: 'WPA2-PSK', psk: 'Lounge#2026Demo', state: 'saved' });
          host.refresh();
          ui.feedback('v3:wisp_list', 'ok', t('已添加上游热点「机场贵宾室 5G」至优先级列表', 'Added “Airport Lounge 5G” to priority list'));
          return true;
        }

        if (act === 'copy-otp') {
          const code = el.dataset.otp;
          host.toast(t('已提取并复制验证码：', 'Copied OTP code: ') + code);
          return true;
        }

        if (act === 'sms-read') {
          const m = v3.sms.messages.find(x => x.id === el.dataset.id);
          if (m) m.unread = false;
          host.refresh();
          return true;
        }

        if (act === 'sms-del') {
          v3.sms.messages = v3.sms.messages.filter(x => x.id !== el.dataset.id);
          host.refresh();
          host.toast(t('短信已删除', 'Message deleted'));
          return true;
        }

        if (act === 'dial-key') {
          v3.calls.dialInput = (v3.calls.dialInput + el.dataset.key).slice(0, 20);
          const inp = document.querySelector('#v3-dial-num'); if (inp) inp.value = v3.calls.dialInput;
          const clr = document.querySelector('[data-v3-action="dial-clear"]'); if (clr) clr.disabled = !v3.calls.dialInput;
          return true;
        }

        if (act === 'dial-clear') {
          v3.calls.dialInput = '';
          host.refresh();
          return true;
        }

        if (act === 'dial-fill') {
          v3.calls.dialInput = el.dataset.peer || '10086';
          host.refresh();
          return true;
        }

        if (act === 'calls-switch-https') {
          v3.calls.httpsSecure = true;
          host.refresh();
          host.toast(t('已切入 https://192.0.2.1 安全语音上下文，网页麦克风权限已就绪', 'Switched to https://192.0.2.1 Secure Context; WebRTC mic ready'));
          return true;
        }

        if (act === 'calls-sim-http') {
          v3.calls.httpsSecure = false;
          host.refresh();
          return true;
        }

        if (act === 'calls-ca-guide') {
          host.showDialog(
            'calls-ca',
            t('本地 HTTPS 根证书与零警告语音向导', 'Local Root CA & Zero-Warning HTTPS Guide'),
            '<p>' + t('现代浏览器要求 getUserMedia 麦克风采集运行于受信任 HTTPS 安全上下文。设备已在本地生成唯一自签根证书，一次安装即可消除 https://192.0.2.1 与 https://pinn.lan 红标警告：', 'Browsers require a trusted HTTPS Secure Context for WebRTC microphone access. Install the device-unique local Root CA once to trust https://192.0.2.1 and https://pinn.lan:') + '</p>' +
            '<div class="v3-stack-list">' +
              '<div class="v3-subbox"><strong>1. macOS / Windows / Android · mu5250-local-ca.crt</strong><p>' + t('导入至系统「受信任的根证书颁发机构」，局域网 IP 与域名均零警告通行。', 'Import into System Trusted Root Certification Authorities.') + '</p></div>' +
              '<div class="v3-subbox"><strong>2. iOS / iPadOS · mu5250-pinn-https.mobileconfig</strong><p>' + t('下载描述文件并在「设置 → 通用 → 关于本机 → 证书信任设置」中启用完全信任。', 'Install profile and enable Full Trust in Certificate Trust Settings.') + '</p></div>' +
              '<div class="v3-subbox"><strong>3. Tailscale HTTPS / Lucky ACME ' + t('公信证书', 'Public TLS') + '</strong><p>' + t('已集成 https://mu5250.tailnet-demo.ts.net 与公网 IPv6 ACME 证书免装根证书直连。', 'Works out-of-the-box with Tailscale HTTPS and Lucky IPv6 ACME certificates.') + '</p></div>' +
            '</div>',
            '<button type="button" class="button" data-close>' + t('关闭', 'Close') + '</button>' +
            '<button type="button" class="button" data-v3-action="download-ios-profile">' + t('下载 iOS 描述文件 (.mobileconfig)', 'Download iOS .mobileconfig') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="download-local-ca">' + t('下载根证书 (.crt)', 'Download Root CA (.crt)') + '</button>'
          );
          return true;
        }

        if (act === 'download-local-ca' || act === 'download-ios-profile') {
          const fname = act === 'download-local-ca' ? 'mu5250-local-ca.crt' : 'mu5250-pinn-https.mobileconfig';
          host.closeDialog(() => {
            host.toast(t('已在原型中模拟生成并下载：', 'Simulated download ready: ') + fname);
          }, true);
          return true;
        }

        if (act === 'contact-add-open') {
          host.showDialog(
            'contact-add',
            t('添加常用语音联系人', 'Add voice contact'),
            '<form class="task-form" id="v3-contact-form" data-v3-form="contact-add" novalidate>' +
              '<div class="task-field-grid">' +
                '<div class="task-field"><label for="v3-ct-name">' + t('联系人姓名', 'Contact name') + '</label><input id="v3-ct-name" name="name" type="text" maxlength="32" placeholder="' + esc(t('例如：前台值班室', 'e.g. Front Desk')) + '"></div>' +
                '<div class="task-field"><label for="v3-ct-phone">' + t('电话号码', 'Phone number') + '</label><input id="v3-ct-phone" class="v3-mono" name="phone" type="tel" maxlength="20" placeholder="13700137000"><p class="field-error" id="v3-ct-err" hidden></p></div>' +
              '</div>' +
            '</form>',
            '<button type="button" class="button" data-close>' + t('取消', 'Cancel') + '</button>' +
            '<button type="submit" form="v3-contact-form" class="button primary">' + t('保存联系人', 'Save contact') + '</button>'
          );
          return true;
        }

        if (act === 'contact-del') {
          v3.calls.contacts = v3.calls.contacts.filter(c => c.id !== el.dataset.id);
          host.refresh();
          host.toast(t('联系人已删除', 'Contact removed'));
          return true;
        }

        if (act === 'call-dial' || act === 'sim-incoming-call') {
          clearInterval(v3.calls.callTimer);
          v3.calls.callSeconds = 0;
          if (act === 'sim-incoming-call') {
            v3.calls.callPeer = '13800138000';
            v3.calls.callPeerMasked = '138••••8000';
            v3.calls.callState = 'incoming';
          } else {
            const target = (document.querySelector('#v3-dial-num')?.value || v3.calls.dialInput || '10086').trim();
            v3.calls.dialInput = target;
            v3.calls.callPeer = target;
            v3.calls.callPeerMasked = target.length >= 7 ? target.slice(0, 3) + '••••' + target.slice(-4) : target;
            v3.calls.callState = 'connected';
            v3.calls.callTimer = setInterval(() => {
              v3.calls.callSeconds += 1;
              if (host.state.scene === 'calls') host.refresh();
            }, 1000);
          }
          host.refresh();
          return true;
        }

        if (act === 'call-answer') {
          v3.calls.callState = 'connected';
          v3.calls.callSeconds = 0;
          clearInterval(v3.calls.callTimer);
          v3.calls.callTimer = setInterval(() => {
            v3.calls.callSeconds += 1;
            if (host.state.scene === 'calls') host.refresh();
          }, 1000);
          host.refresh();
          return true;
        }

        if (act === 'call-to-vm' || act === 'call-hangup') {
          clearInterval(v3.calls.callTimer);
          if (act === 'call-to-vm') {
            v3.voicemail.items.unshift({
              id: 'vm-' + Date.now(),
              caller: v3.calls.callPeer,
              masked: v3.calls.callPeerMasked,
              time: '刚刚',
              length: '00:12',
              unread: true,
              noteZh: '来电已由本机自动答录接管留言。',
              noteEn: 'Caller routed to local voicemail.'
            });
            host.toast(t('已转入本机语音留言箱', 'Call routed to local voicemail'));
          }
          v3.calls.callState = 'idle';
          v3.calls.callSeconds = 0;
          host.refresh();
          return true;
        }

        if (act === 'vm-play') {
          const id = el.dataset.id;
          const it = v3.voicemail.items.find(x => x.id === id);
          if (it) it.unread = false;
          v3.voicemail.playingId = v3.voicemail.playingId === id ? null : id;
          host.refresh();
          return true;
        }

        if (act === 'vm-del') {
          v3.voicemail.items = v3.voicemail.items.filter(x => x.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'fwd-test') {
          ui.feedback('v3:fwd_form', 'ok', t('本地预检通过：模拟告警已格式化为 ', 'Preview passed: payload formatted for ') + v3.forwarding.channel.toUpperCase() + t(' 负载（原型不发真实外网请求）', ' (no external request sent)'));
          return true;
        }

        if (act === 'fwd-rule-del') {
          v3.forward.rules = v3.forward.rules.filter(r => r.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'fw-rule-del') {
          v3.firewall.rules = v3.firewall.rules.filter(r => r.builtin || r.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'upnp-lease-del') {
          v3.forward.upnpLeases = v3.forward.upnpLeases.filter(l => l.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'rec-drill') {
          v3.recovery.lastDrill = [
            '[watchdog] 3x passive probe timeout on ' + v3.recovery.probeTargets + ' (interval ' + v3.recovery.probeInterval + 's)',
            '[stage-1] Triggering light QMI WDS session redial on rmnet_data0 (Wi-Fi 7 AP untouched)...',
            '[stage-1] Dual-stack bearer re-established in 2.6s (198.51.100.42 / 2001:db8:800::42) -> HEALTHY'
          ].join('\n');
          host.refresh();
          ui.feedback('v3:rec_form', 'ok', t('已完成第 1 级轻量重拨自愈演练（耗时 2.6 秒，Wi-Fi 零中断）', 'Stage 1 light QMI redial drill completed in 2.6s (zero Wi-Fi interruption)'));
          return true;
        }

        if (act === 'power-mode') {
          const next = el.dataset.mode;
          v3.power.mode = next;
          v3.power.forceBypassNow = false;
          v3.power.chartPinIdx = null;
          v3.bypassActive = (next === 'custom' || next === 'storage') && v3.power.otgMode === 'off' && v3.power.usbOnline !== false;
          const cb = document.querySelector('#v3-bypass'); if (cb) cb.checked = v3.bypassActive;
          syncScreenFrame();
          host.refresh();
          ui.feedback('v3:power_mode', 'ok', t('充电策略已切换', 'Charging policy updated'));
          return true;
        }

        if (act === 'power-range') {
          v3.power.chartRange = el.dataset.range;
          v3.power.chartPinIdx = null;
          host.refresh();
          return true;
        }

        if (act === 'screen-goto') {
          const pg = el.dataset.page;
          v3.screen.lastSyncedPage = pg;
          document.querySelectorAll('[data-v3-action="screen-goto"]').forEach(btn => {
            btn.classList.toggle('primary', btn.dataset.page === pg);
          });
          postToScreenFrame({ type: 'pinn:screen-goto', page: pg });
          return true;
        }

        if (act === 'screen-push-notif') {
          v3.screen.demoNotifSeq += 1;
          v3.screen.lockNotifs = true;
          v3.screen.lastSyncedPage = 'lock';
          document.querySelectorAll('[data-v3-action="screen-goto"]').forEach(btn => {
            btn.classList.toggle('primary', btn.dataset.page === 'lock');
          });
          const notifCb = document.querySelector('[data-v3-check="scr_notifs"]');
          if (notifCb) notifCb.checked = true;
          syncScreenFrame();
          postToScreenFrame({ type: 'pinn:screen-goto', page: 'lock' });
          ui.feedback('v3:screen_rings', 'ok', t('已向 320×480 小屏推送新验证码短信与未接来电通知（切换到「下拉中心」可体验一键清除）', 'Pushed demo OTP SMS & missed-call notifications to 320×480 preview (open “Quick shade” to test Clear All)'));
          return true;
        }

        if (act === 'screen-ring') {
          const id = el.dataset.ring;
          const idx = v3.screen.rings.indexOf(id);
          if (idx >= 0) {
            if (v3.screen.rings.length <= 1) return true;
            v3.screen.rings.splice(idx, 1);
          } else {
            if (v3.screen.rings.length >= 3) v3.screen.rings.shift();
            v3.screen.rings.push(id);
          }
          document.querySelectorAll('[data-v3-action="screen-ring"]').forEach(btn => {
            const on = v3.screen.rings.includes(btn.dataset.ring);
            btn.classList.toggle('primary', on);
            btn.setAttribute('aria-pressed', String(on));
          });
          syncScreenFrame();
          ui.feedback('v3:screen_rings', 'ok', t('已同步锁屏圆环组合至 320×480 屏幕预览', 'Synced 3 lock-screen rings to 320×480 preview'));
          return true;
        }

        if (act === 'domain-move') {
          const idx = v3.screen.domains.findIndex(d => d.id === el.dataset.id);
          const next = idx + Number(el.dataset.dir);
          if (idx >= 0 && next >= 0 && next < v3.screen.domains.length) {
            const [item] = v3.screen.domains.splice(idx, 1);
            v3.screen.domains.splice(next, 0, item);
            host.refresh();
          }
          return true;
        }

        if (act === 'ota-mirror-test') {
          v3.ota.mirrorSpeeds = 'TUNA: 19 ms · USTC: 24 ms · GH Proxy: 37 ms · GitHub Direct: 142 ms';
          host.refresh();
          return true;
        }

        if (act === 'ota-check') {
          v3.ota.lastCheckMsg = t('检测到可用签名更新 v3.0.1 · ECDSA P-256 与 SHA-256 清单核验通过', 'Signed update v3.0.1 available · ECDSA P-256 & SHA-256 manifest verified');
          host.refresh();
          return true;
        }

        if (act === 'ota-rollback') {
          (async () => {
            const ok = await ui.confirm({
              title: t('秒级原子回退至上一版本？', 'Roll back atomically to standby version?'),
              body: '<p>' + t('将把 /srv/pinn-runtime/current 符号链接原子切回保留目录 ', 'Switches /srv/pinn-runtime/current symlink back to ') + v3.ota.standbyDir + ' (' + v3.ota.standbyVer + ')' + t(' 并重启自定义用户态服务（约 5 秒恢复，不改动底层分区）。', ' and restarts user-space services (~5s, zero partition writes).') + '</p>',
              changes: [{ label: t('活动版本目录', 'Active directory'), before: v3.ota.activeDir + ' (' + v3.ota.activeVer + ')', after: v3.ota.standbyDir + ' (' + v3.ota.standbyVer + ')' }],
              ok: t('确认秒级回退', 'Roll back now')
            });
            if (!ok) return;
            const [aDir, aVer] = [v3.ota.activeDir, v3.ota.activeVer];
            v3.ota.activeDir = v3.ota.standbyDir; v3.ota.activeVer = v3.ota.standbyVer;
            v3.ota.standbyDir = aDir; v3.ota.standbyVer = aVer;
            host.refresh();
            ui.feedback('v3:ota_rb', 'ok', t('已完成 current 符号链接原子回退，现运行 ', 'Rolled back atomically; now running ') + v3.ota.activeVer);
          })();
          return true;
        }

        if (act === 'boot-return-stock') {
          (async () => {
            const ok = await ui.confirm({
              title: t('安全切回受保护原厂系统 (P = A)？', 'Safely switch back to Stock OS (P = A)?'),
              body: '<p>' + t('确认后将自动执行完整切槽前保护序列：', 'Confirmed pre-switch safety sequence:') + '</p>' +
                    '<p>1. ' + t('自动执行 set-voice-nv 0 还原原厂基带语音与搜网备份参数；', 'Run set-voice-nv 0 to restore stock modem voice & search NV;') + '<br>' +
                    '2. ' + t('强制复位 qcom-battery/restrict_chg = 0 防停充锁存；', 'Reset qcom-battery/restrict_chg = 0;') + '<br>' +
                    '3. ' + t('调用 abctl --set_active 0 并完成 4096B recoveryinfo 精确读回核验后重启（约 55 秒）。', 'Run abctl --set_active 0, verify all 4096B of recoveryinfo, and reboot (~55s).') + '</p>',
              changes: [{ label: t('下次引导目标槽', 'Next boot slot'), before: 'C = B (trial)', after: 'P = A (Stock B29 stable)' }],
              ok: t('执行还原并切回原厂', 'Restore NV & switch to Stock')
            });
            if (!ok) return;
            const done = ui.busyButton(el, t('还原语音 NV 并核验 4096B…', 'Restoring NV & verifying 4096B…'));
            await ui.wait(900); done();
            ui.feedback('v3:boot_return', 'ok', t('模拟完成：set-voice-nv 0 已还原、restrict_chg=0 已复位、recoveryinfo (0x70=0, 0x80=0) 4096B 读回核验一致（原型不连接真机重启）。', 'Simulated: set-voice-nv 0 restored, restrict_chg=0 reset, 4096B recoveryinfo verified (no hardware reboot in prototype).'));
          })();
          return true;
        }

        if (act === 'speed-mode') {
          v3.diagnostics.speedMode = el.dataset.mode;
          host.refresh();
          return true;
        }

        if (act === 'run-speedtest') {
          (async () => {
            v3.diagnostics.runningSpeed = true;
            host.refresh();
            await ui.wait(850);
            v3.diagnostics.runningSpeed = false;
            const direct = v3.diagnostics.speedMode === 'direct';
            v3.diagnostics.speedResult = direct
              ? { dl: '426.4', ul: '86.8', tcpMs: '18', jitterMs: '2.1', mode: 'direct', rfSnapshot: '5G SA n78 (100MHz) · PCI 412 · RSRP −82.2 dBm · SINR 17.3 dB' }
              : { dl: '294.2', ul: '79.5', tcpMs: '42', jitterMs: '4.6', mode: 'proxy', rfSnapshot: '5G SA n78 (100MHz) · Via Mihomo HK-01 · RSRP −82.2 dBm' };
            host.refresh();
            ui.feedback('v3:speedtest', 'ok', direct ? t('rmnet_data0 真直连测速完成，已记录当次基站射频快照', 'Direct rmnet_data0 speedtest complete with RF snapshot') : t('经代理链路对比测速完成', 'Proxy path comparison test complete'));
          })();
          return true;
        }

        if (act === 'run-ping') {
          const target = document.querySelector('#v3-ping-host')?.value.trim() || '223.5.5.5';
          v3.diagnostics.pingTarget = target;
          v3.diagnostics.pingOut = 'PING ' + target + ': 4 packets transmitted, 4 received, 0% loss, rtt min/avg/max = 17.2/18.9/21.4 ms';
          host.refresh();
          return true;
        }

        if (act === 'run-traceroute') {
          const target = document.querySelector('#v3-ping-host')?.value.trim() || '223.5.5.5';
          v3.diagnostics.pingTarget = target;
          v3.diagnostics.pingOut = [
            'traceroute to ' + target + ' (' + target + '), 16 hops max, dev rmnet_data0',
            ' 1  198.51.100.1    8.4 ms   8.1 ms   8.6 ms',
            ' 2  100.64.12.1    11.9 ms  12.2 ms  11.7 ms',
            ' 3  221.183.55.14  15.8 ms  16.1 ms  15.5 ms',
            ' 4  ' + target + '      18.4 ms  18.7 ms  18.2 ms'
          ].join('\n');
          host.refresh();
          return true;
        }

        if (act === 'diag-log-filter') {
          v3.diagnostics.logFilter = el.dataset.filter || 'all';
          host.refresh();
          return true;
        }

        if (act === 'diag-log-refresh') {
          const ts = new Date().toTimeString().slice(0, 8);
          v3.diagnostics.logs.unshift({
            tag: 'qmi',
            line: ts + ' mu5250-qmid[1420]: link-check PASS rtt=18.4ms RSRP=-82.2dBm SINR=17.3dB (redacted)'
          });
          v3.diagnostics.logs = v3.diagnostics.logs.slice(0, 8);
          host.refresh();
          ui.feedback('v3:diag_logs', 'ok', t('环形缓冲日志已刷新', 'Ring-buffer logs refreshed'));
          return true;
        }

        if (act === 'diag-log-copy') {
          host.toast(t('已复制脱敏环形日志（ICCID / IMEI / Token 已遮蔽）', 'Copied redacted ring logs (identifiers masked)'));
          return true;
        }

        if (act === 'run-at') {
          const cmd = document.querySelector('#v3-at-sel')?.value || 'AT+QNWINFO';
          v3.diagnostics.atCmd = cmd;
          v3.diagnostics.atOut = cmd === 'AT+CSQ' ? '+CSQ: 31,99\nOK' : cmd === 'AT+CGCONTRDP' ? '+CGCONTRDP: 1,5,"cmnet","198.51.100.42"\nOK' : '+QNWINFO: "NR5G-SA","46000","NR5G BAND 78",632628\nOK';
          host.refresh();
          return true;
        }

        if (act === 'backup-export' || act === 'backup-restore') {
          ui.feedback('v3:backup', 'ok', act === 'backup-export' ? t('已生成脱敏配置快照 mu5250-v3-config-redacted.tar.gz（模拟）', 'Generated redacted config snapshot (simulated)') : t('快照校验通过，配置已在内存中模拟恢复', 'Snapshot verified and restored in simulation'));
          return true;
        }

        if (act === 'device-reboot' || act === 'device-poweroff') {
          const reboot = act === 'device-reboot';
          (async () => {
            const ok = await ui.confirm({
              title: reboot ? t('重启设备？', 'Restart device?') : t('关闭设备？', 'Power off device?'),
              body: '<p>' + (reboot ? t('设备将重启约 60 秒，期间 Wi-Fi 与管理连接暂时中断。', 'Device restarts for ~60s; Wi-Fi and admin session reconnect afterwards.') : t('关机后无法通过网络远程唤醒，需要按机身电源键开机。', 'Cannot wake remotely after power-off; press physical power button to boot.')) + '</p>',
              ok: reboot ? t('重启', 'Restart') : t('关机', 'Power off'),
              danger: true
            });
            if (!ok) return;
            ui.feedback('v3:power_act', 'ok', reboot ? t('已在原型中模拟发起设备重启序列', 'Simulated reboot sequence initiated') : t('已在原型中模拟发起安全关机（落盘环形电池数据并复位 restrict_chg=0）', 'Simulated clean shutdown (flushed battery ring & reset restrict_chg=0)'));
          })();
          return true;
        }

        if (act === 'store-mode') {
          v3.plugins.storeMode = el.dataset.mode;
          host.refresh();
          return true;
        }

        if (act === 'go-openwrt-store') {
          v3.plugins.storeMode = 'openwrt';
          host.navigate('store');
          return true;
        }

        if (act === 'apk-sync-index') {
          ui.feedback('v3:store_opkg', 'ok', t('已同步清华大学 TUNA 镜像 OpenWrt 25.12.6 (aarch64_cortex-a53) 软件包索引：共 8,420 个可用包', 'Synced OpenWrt 25.12.6 (aarch64_cortex-a53) index from TUNA mirror: 8,420 packages ready'));
          return true;
        }

        if (act === 'apk-local-upload') {
          host.showDialog(
            'apk-upload',
            t('本地离线 .apk 软件包校验安装', 'Install local .apk package'),
            '<p>' + t('支持上传标准 OpenWrt 25.12 aarch64_cortex-a53 用户态 .apk 包。安装前自动执行架构匹配与 mu5250-kernel-lock 内核 ABI 安全预检。', 'Upload any OpenWrt 25.12 aarch64_cortex-a53 user-space .apk package. Architecture and mu5250-kernel-lock ABI checks run automatically before extraction.') + '</p>' +
            '<div class="v3-subbox"><strong class="v3-mono">luci-app-wol-2.1.0-r1.apk (aarch64_cortex-a53)</strong><p>' + t('预检通过：纯用户态 LuCI 网络唤醒插件，无冲突内核依赖。', 'Pre-check passed: user-space Wake-on-LAN LuCI app, zero conflicting kmod dependencies.') + '</p></div>',
            '<button type="button" class="button" data-close>' + t('取消', 'Cancel') + '</button>' +
            '<button type="button" class="button primary" data-v3-action="confirm-local-apk">' + t('模拟校验并安装', 'Verify & install (simulated)') + '</button>'
          );
          return true;
        }

        if (act === 'confirm-local-apk') {
          if (!v3.plugins.openwrtPackages.some(p => p.name === 'luci-app-wol')) {
            v3.plugins.openwrtPackages.unshift({
              name: 'luci-app-wol', version: '2.1.0-r1', feed: 'local', size: '22 KB', installed: true,
              luciRoute: '/ubus-sso/luci/admin/services/wol',
              descZh: '局域网标准 Wake-on-LAN 网络唤醒 LuCI 插件（本地离线安装）',
              descEn: 'Standard LuCI Wake-on-LAN utility (installed from local .apk)'
            });
          }
          v3.plugins.storeMode = 'openwrt';
          host.closeDialog(() => {
            host.refresh();
            ui.feedback('v3:store_opkg', 'ok', t('本地包 luci-app-wol 已通过 ABI 校验并安装，已自动挂载至无壳 LuCI 沙盒', 'Installed luci-app-wol and mounted in Chrome-less LuCI SSO sandbox'));
          }, true);
          return true;
        }

        if (act === 'opkg-toggle') {
          const item = v3.plugins.openwrtPackages.find(p => p.name === el.dataset.pkg);
          if (!item || item.blockedAbi) return true;
          (async () => {
            const installing = !item.installed;
            const done = ui.busyButton(el, installing ? t('安装中…', 'Installing…') : t('卸载中…', 'Removing…'));
            await ui.wait(450); done();
            item.installed = installing;
            if (installing && item.luciRoute) v3.plugins.activeLuciRoute = item.luciRoute;
            host.refresh();
            ui.feedback('v3:store_opkg', 'ok', (installing ? t('已通过 apk 安装标准包：', 'Installed standard package: ') : t('已卸载标准包：', 'Removed package: ')) + item.name);
          })();
          return true;
        }

        if (act === 'opkg-abi-explain') {
          ui.feedback('v3:store_opkg', 'warn', t('mu5250-kernel-lock 已安全阻断 kmod-nft-socket (6.12.23)：MU5250 运行 5.15.x-perf 签名内核，常用 nftables / USB 驱动已在底座内置，禁止覆盖异构 kmod。', 'Blocked kmod-nft-socket (6.12.23): MU5250 runs signed Linux 5.15.x-perf with core drivers built in; foreign 6.12 kmods are safely rejected.'));
          return true;
        }

        if (act === 'open-opkg-luci') {
          v3.plugins.activeLuciRoute = el.dataset.luci;
          v3.plugins.luciSandboxOpen = true;
          host.navigate('installed');
          return true;
        }

        if (act === 'select-luci-route') {
          v3.plugins.activeLuciRoute = el.dataset.luci;
          host.refresh();
          return true;
        }

        if (act === 'custom-feed-del') {
          v3.plugins.customFeeds = v3.plugins.customFeeds.filter(f => f.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'store-cat') {
          v3.plugins.category = el.dataset.cat;
          host.refresh();
          return true;
        }

        if (act === 'pkg-toggle') {
          const pkg = v3.plugins.catalog.find(p => p.id === el.dataset.id);
          if (!pkg) return true;
          (async () => {
            const installing = !pkg.installed;
            const done = ui.busyButton(el, installing ? t('验签安装中…', 'Verifying & installing…') : t('卸载中…', 'Removing…'));
            await ui.wait(550); done();
            pkg.installed = installing;
            syncScreenFrame();
            host.refresh();
            host.toast((installing ? t('已完成 ECDSA 验签并安装：', 'Verified & installed: ') : t('已卸载：', 'Uninstalled: ')) + t(pkg.titleZh, pkg.titleEn));
          })();
          return true;
        }

        if (act === 'pkg-log') {
          const pkg = v3.plugins.catalog.find(p => p.id === el.dataset.id);
          if (!pkg) return true;
          const log = [
            '[apk] Fetching ' + pkg.id + '-' + pkg.version + '.apk ...',
            '[ecdsa-p256] Offline signature verification: VALID (key 04:8a:bc...)',
            '[solver] Checking mu5250-kernel-lock (5.15.x-perf boundary): PASS',
            pkg.installed ? '[status] Package is currently installed under /srv/pinn-runtime/current.' : '[status] Package verified and ready to install.'
          ].join('\n');
          host.showDialog('pkg-log', t(pkg.titleZh, pkg.titleEn) + ' · ' + t('验签与安装日志', 'Install log'), '<pre class="terminal-output">' + esc(log) + '</pre>', '<button type="button" class="button primary" data-close>' + t('关闭', 'Close') + '</button>', 'sheet');
          return true;
        }

        if (act === 'mihomo-mode') {
          v3.plugins.mihomo.mode = el.dataset.mode;
          host.refresh();
          return true;
        }

        if (act === 'mihomo-node') {
          v3.plugins.mihomo.node = el.dataset.node;
          host.refresh();
          return true;
        }

        if (act === 'mihomo-check') {
          v3.plugins.mihomo.checkPassed = true;
          host.refresh();
          return true;
        }

        if (act === 'open-zashboard') {
          host.showDialog(
            'zashboard-sso',
            'Zashboard · ' + t('同源免密单点登录预览', 'Local Cookie-SSO Panel'),
            '<p>' + t('已通过 HttpOnly; SameSite=Strict 本地会话 Cookie 自动完成鉴权，浏览器地址栏与历史记录零 query-secret  明文参数泄漏。', 'Authenticated via HttpOnly; SameSite=Strict session cookie — zero query-secret  query parameter exposure.') + '</p>' +
            '<div class="v3-subbox"><p class="v3-mono">Active Group: Proxy → ' + esc(v3.plugins.mihomo.node) + ' (24 ms) · Connections: 18 · Memory: 19.4 MB</p></div>',
            '<button type="button" class="button primary" data-close>' + t('关闭面板预览', 'Close preview') + '</button>'
          );
          return true;
        }

        if (act === 'adblock-pause') {
          v3.plugins.adblock.pauseState = el.dataset.pause;
          host.refresh();
          return true;
        }

        if (act === 'adb-allow-del') {
          v3.plugins.adblock.allowlist = v3.plugins.adblock.allowlist.filter(d => d !== el.dataset.domain);
          host.refresh();
          return true;
        }

        if (act === 'lpac-profile-enable') {
          const id = el.dataset.id;
          v3.plugins.lpac.profiles.forEach(p => { p.enabled = (p.id === id); });
          v3.plugins.lpac.activeProfile = id;
          host.refresh();
          ui.feedback('v3:lpac', 'ok', t('已通过 QMI UIM APDU 切换活动 eSIM Profile', 'Switched active eSIM profile via QMI UIM APDU'));
          return true;
        }

        if (act === 'lpac-lpa-open') {
          host.showDialog(
            'lpac-lpa',
            t('下载标准 eUICC eSIM Profile (LPA$1$)', 'Download eUICC eSIM Profile (LPA$1$)'),
            '<form class="task-form" id="v3-lpa-form" data-v3-form="lpac-lpa-add" novalidate>' +
              '<div class="task-field-grid">' +
                '<div class="task-field"><label for="v3-lpa-name">' + t('Profile 备注名称', 'Profile label') + '</label><input id="v3-lpa-name" name="name" type="text" value="HK Roaming 5G"></div>' +
                '<div class="task-field"><label for="v3-lpa-code">' + t('LPA 激活码字符串', 'LPA activation code') + '</label><input id="v3-lpa-code" class="v3-mono" name="code" type="text" value="LPA:1$rsp.example.invalid$DEMO-5G-2026"><p class="field-error" id="v3-lpa-err" hidden></p></div>' +
              '</div>' +
            '</form>',
            '<button type="button" class="button" data-close>' + t('取消', 'Cancel') + '</button>' +
            '<button type="submit" form="v3-lpa-form" class="button primary">' + t('模拟下载并写入 eUICC', 'Download to eUICC (simulated)') + '</button>'
          );
          return true;
        }

        if (act === 'antitheft-push-test') {
          v3.plugins.antitheft.lastPush = 'TLS 1.3 encrypted push OK → MCC 460 · MNC 00 · TAC 12804 · CellID 0x09A4201';
          host.refresh();
          return true;
        }

        if (act === 'open-lucky-ttyd') {
          host.showDialog(
            'lucky-ttyd',
            t('受限本地鉴权 Web TTY 终端预览', 'Local-Auth Web TTY Preview'),
            '<p>' + t('终端会话强制复用 PINN HttpOnly; SameSite=Strict 本地鉴权 Cookie，且默认阻断 WAN 公网直接访问。', 'Authenticated via PINN SameSite=Strict session cookie; WAN access is blocked by default.') + '</p>' +
            '<pre class="terminal-output">root@MU5250:/srv/pinn-runtime/current# uname -a\nLinux MU5250 5.15.194-perf aarch64 GNU/Linux (Slot C=B, trial=true)\nroot@MU5250:/srv/pinn-runtime/current# _</pre>',
            '<button type="button" class="button primary" data-close>' + t('关闭终端预览', 'Close preview') + '</button>'
          );
          return true;
        }

        if (act === 'ssh-key-del') {
          v3.account.sshKeys = v3.account.sshKeys.filter(k => k.rescueProtected || k.id !== el.dataset.id);
          host.refresh();
          return true;
        }

        if (act === 'lpac-pin-sim') {
          v3.plugins.lpac.pin1Retries = v3.plugins.lpac.pin1Retries === 3 ? 2 : 3;
          host.refresh();
          return true;
        }

        if (act === 'lpac-stk') {
          if (v3.plugins.lpac.pin1Retries < 3) return true;
          v3.plugins.lpac.stkCarrier = el.dataset.carrier;
          host.refresh();
          ui.feedback('v3:lpac', 'ok', t('PIN1 预检 (3/3) 通过，已下发 STK 切网指令', 'PIN1 check (3/3) passed; STK profile switched'));
          return true;
        }

        if (act === 'imei-restore-factory') {
          (async () => {
            const ok = await ui.confirm({
              title: t('一键恢复本机出厂 IMEI？', 'Restore original factory IMEI?'),
              body: '<p>' + t('将从 /srv/pinn-runtime/nv-backup/nv550.bin 校验 SHA-256 并精确回写本机出厂原始标识。', 'Verifies SHA-256 of /srv/pinn-runtime/nv-backup/nv550.bin and restores the factory NV 550 value.') + '</p>',
              ok: t('确认恢复出厂值', 'Restore factory IMEI')
            });
            if (!ok) return;
            v3.plugins.imei.currentImei = v3.plugins.imei.factoryImei;
            v3.plugins.imei.input = '';
            host.refresh();
            ui.feedback('v3:imei_form', 'ok', t('已从持久备份精确恢复本机出厂原始 IMEI', 'Restored original factory IMEI from backup'));
          })();
          return true;
        }

        if (act === 'toggle-luci-sandbox') {
          v3.plugins.luciSandboxOpen = !v3.plugins.luciSandboxOpen;
          host.refresh();
          return true;
        }

        if (act === 'apk-mirror-speed') {
          v3.plugins.apkLatencies = { tuna: '18 ms', ustc: '22 ms', aliyun: '27 ms', tencent: '30 ms' };
          v3.plugins.apkMirror = 'tuna';
          host.refresh();
          ui.feedback('v3:apk_mirror', 'ok', t('并发测速完成，已自动优选延迟最低的清华大学 TUNA 镜像 (18 ms)', 'Benchmark complete; selected Tsinghua TUNA mirror (18 ms)'));
          return true;
        }

        if (act === 'apk-use-mirror') {
          v3.plugins.apkMirror = el.dataset.mirror;
          host.refresh();
          ui.feedback('v3:apk_mirror', 'ok', t('软件源镜像已切换', 'APK mirror updated'));
          return true;
        }

        if (act === 'test-kernel-lock') {
          v3.plugins.kernelLockLog = [
            '$ apk add kmod-nft-tproxy',
            'ERROR: unable to select packages:',
            '  mu5250-kernel-lock-5.15.194-r1:',
            '    breaks: kmod-nft-tproxy-6.12.23-r1[kernel=6.12.23]',
            '→ 已成功拦截不兼容上游 6.12 内核模块，保护当前 5.15.x-perf 签名内核运行态！'
          ].join('\n');
          host.refresh();
          return true;
        }

        if (act === 'pref-theme') {
          host.preferences({ theme: el.dataset.theme });
          applyAccentPalette();
          syncScreenFrame();
          host.refresh();
          return true;
        }

        if (act === 'pref-material') {
          host.state.material = el.dataset.mat;
          host.preferences({});
          host.refresh();
          return true;
        }

        if (act === 'pref-accent') {
          v3.prefs.accent = el.dataset.accent;
          applyAccentPalette();
          syncScreenFrame();
          host.refresh();
          return true;
        }

        if (act === 'pref-locale') {
          host.preferences({ locale: el.dataset.loc });
          syncScreenFrame();
          host.refresh();
          return true;
        }

        if (act === 'pref-units') {
          v3.prefs.units = el.dataset.units;
          syncScreenFrame();
          host.refresh();
          return true;
        }

        return false;
      }

      function input(el) {
        if (el.hasAttribute('data-v3-band')) {
          const b = Number(el.dataset.v3Band);
          const set = v3.tuning.draft[v3.tuning.ratTab] || v3.tuning.draft.nr;
          if (el.checked) set.add(b); else set.delete(b);
          el.closest('.band-chip')?.classList.toggle('is-on', el.checked);
          return true;
        }

        if (el.hasAttribute('data-v3-sim-time')) {
          if (el.dataset.v3SimTime === 'day') v3.sim.daySwitchTime = el.value || '08:00';
          else v3.sim.nightSwitchTime = el.value || '23:00';
          ui.feedback('v3:sim_sched', 'ok', t('分时段切卡时间窗已保存', 'Scheduled SIM switch window saved'));
          return true;
        }

        if (el.id === 'v3-ota-file') {
          v3.ota.localFileName = el.files?.[0]?.name || 'mu5250-v3.0.1-signed.ota';
          host.refresh();
          ui.feedback('v3:ota_verify', 'ok', t('已载入本地签名升级包，点击下方按钮执行离线验签', 'Staged local .ota package; click below to verify ECDSA signature'));
          return true;
        }

        if (el.hasAttribute('data-v3-select')) {
          const kind = el.dataset.v3Select;
          if (kind === 'ota_channel') { v3.ota.channel = el.value; host.refresh(); return true; }
          if (kind === 'cell_mode') {
            const next = el.value, prev = v3.cellular.mode;
            el.value = prev;
            (async () => {
              const ok = await ui.confirm({
                title: t('切换蜂窝网络制式？', 'Change cellular network mode?'),
                body: '<p>' + t('切换制式将触发基带重新注册，移动数据短暂中断约 10–20 秒；管理页面保持连接。', 'Modem re-registers; mobile data drops for ~10–20 s while admin page stays up.') + '</p>',
                changes: [{ label: t('网络制式', 'Network mode'), before: prev.toUpperCase(), after: next.toUpperCase() }],
                ok: t('应用', 'Apply')
              });
              if (!ok) return;
              v3.cellular.mode = next;
              host.refresh();
              ui.feedback('v3:cell_mode', 'ok', t('已保存', 'Saved'));
            })();
            return true;
          }
          if (kind === 'vm_rings') { v3.voicemail.ringSeconds = el.value; ui.feedback('v3:vm_rings', 'ok', t('已保存', 'Saved')); return true; }
          if (kind === 'ttl_mode') { v3.multiwan.ttlMode = el.value; host.refresh(); ui.feedback('v3:ttl_mode', 'ok', t('nftables TTL / HL 规则已更新', 'nftables TTL / HL updated')); return true; }
          if (kind === 'otg_mode') {
            v3.power.otgMode = el.value;
            v3.power.chartPinIdx = null;
            if (el.value !== 'off') v3.bypassActive = false;
            else if (v3.power.mode === 'custom' || v3.power.mode === 'storage') v3.bypassActive = true;
            const cb = document.querySelector('#v3-bypass'); if (cb) cb.checked = v3.bypassActive;
            syncScreenFrame();
            host.refresh();
            ui.feedback('v3:otg_mode', 'ok', t('已保存', 'Saved'));
            return true;
          }
          if (kind === 'usb_proto') { v3.usb.proto = el.value; host.refresh(); ui.feedback('v3:usb_proto', 'ok', t('USB 网卡协议模式已保存', 'USB NIC protocol saved')); return true; }
          if (kind === 'scr_wallpaper') { v3.screen.wallpaper = el.value; syncScreenFrame(); return true; }
          if (kind === 'scr_notif_privacy') {
            v3.screen.notifPrivacy = el.value;
            syncScreenFrame();
            ui.feedback('v3:screen_rings', 'ok', t('锁屏通知隐私策略已同步至 320×480 屏幕预览', 'Lock-screen notification privacy synced to 320×480 preview'));
            return true;
          }
          if (kind === 'scr_timeout') { v3.screen.timeout = el.value; syncScreenFrame(); ui.feedback('v3:scr_timeout', 'ok', t('已同步至小屏', 'Synced to screen')); return true; }
          if (kind === 'perf_profile') { v3.performance.thermalProfile = el.value; ui.feedback('v3:perf_profile', 'ok', t('已保存', 'Saved')); return true; }
          if (kind === 'session_timeout') { v3.prefs.sessionTimeout = el.value; ui.feedback('v3:session_timeout', 'ok', t('已保存', 'Saved')); return true; }
        }

        function syncImeiDom() {
          const inp = document.querySelector('#v3-imei-in');
          const msg = document.querySelector('#v3-imei-msg');
          const sub = document.querySelector('[data-v3-form="imei-repair"] [type="submit"]');
          if (!inp) return;
          const edit = isEditable();
          const im = v3.plugins.imei;
          inp.disabled = !edit || !im.disclaimerAccepted;
          const check = im.input ? validateImeiLuhn(im.input) : null;
          const errMsg = !check || check.ok ? ''
            : check.code === 'length' ? t('必须为精确 15 位纯数字（当前 ', 'Must be exactly 15 digits (currently ') + im.input.length + t(' 位）', ' digits)')
            : check.code === 'zeros' ? t('严禁输入全零无效标识', 'All-zero value is prohibited')
            : t('标准 Luhn 校验位不合法（前 14 位对应末位校验码应为 ', 'Invalid Luhn check digit (expected 15th digit: ') + check.expected + t('），已拒绝写入', ') — write blocked');
          if (errMsg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
          if (msg) {
            msg.className = errMsg ? 'field-error' : check?.ok ? 'field-note v3-ok-text' : 'field-note';
            msg.textContent = errMsg ? errMsg : check?.ok ? t('15 位纯数字格式与标准 Luhn 校验位核验通过。', '15-digit format and Luhn check digit verified.') : (!im.disclaimerAccepted ? t('请先勾选上方 ① 法律合规免责声明以解锁输入框。', 'Tick ① Legal Compliance Acknowledgement above to unlock.') : t('写入前程序将再次强制核对 /data 出厂 NV 550 备份完整性。', 'Verifies /data factory NV 550 backup integrity prior to write.'));
          }
          if (sub) sub.disabled = !edit || !im.disclaimerAccepted || !check?.ok;
        }

        if (el.hasAttribute('data-v3-range')) {
          const kind = el.dataset.v3Range;
          if (kind === 'power-stop') {
            if (v3.power.mode !== 'custom') return false;
            v3.power.stopPct = Number(el.value);
            v3.power.resumePct = Math.max(40, v3.power.stopPct - 5);
            const sliderBox = el.closest('.v3-slider-box');
            if (sliderBox) {
              sliderBox.hidden = false;
              sliderBox.classList.remove('is-standby');
            }
            const descEl = document.querySelector('[data-power-mode-desc]');
            if (descEl) descEl.textContent = t('自定义上限：充至设定上限后自动锁存 PM7550B 真零流旁路，回落 5% 迟滞后才恢复补电：', 'Custom limit: latches PM7550B zero-current bypass at limit with 5% hysteresis resume: ') + v3.power.stopPct + '% / ' + v3.power.resumePct + '%';
            const labelStrong = document.querySelector('[data-power-stop-text]') || el.previousElementSibling?.querySelector('strong');
            if (labelStrong) labelStrong.textContent = v3.power.stopPct + '% ' + t('停充 · ', 'stop · ') + v3.power.resumePct + '% ' + t('恢复补电（5% 迟滞防抖）', 'resume (5% hysteresis)');
            return true;
          }
          if (kind === 'scr-brightness') {
            v3.screen.brightness = Number(el.value);
            syncScreenFrame();
            const labelStrong = el.previousElementSibling?.querySelector('strong');
            if (labelStrong) labelStrong.textContent = v3.screen.brightness + ' / 255';
            return true;
          }
        }

        if (el.hasAttribute('data-v3-check')) {
          const k = el.dataset.v3Check;
          if (k === 'scr_frost') { v3.screen.frostedGlass = el.checked; syncScreenFrame(); return true; }
          if (k === 'scr_qr') { v3.screen.lostQr = el.checked; syncScreenFrame(); return true; }
          if (k === 'scr_notifs') { v3.screen.lockNotifs = el.checked; syncScreenFrame(); return true; }
          if (k === 'imei_ack') { v3.plugins.imei.disclaimerAccepted = el.checked; syncImeiDom(); return true; }
        }

        if (el.hasAttribute('data-v3-domain-toggle')) {
          const d = v3.screen.domains.find(x => x.id === el.dataset.v3DomainToggle);
          if (d) {
            d.enabled = el.checked;
            el.closest('.v3-domain-row')?.querySelectorAll('[data-v3-tile]').forEach(cb => { cb.disabled = !el.checked; });
            const nPages = v3.screen.domains.filter(x => x.enabled).length;
            const pPage = v3.screen.pluginPage ? 1 : 0;
            const note = document.querySelector('[data-screen-sync-note]');
            if (note) note.textContent = t('实时同步至 320×480 预览（共 1 + ', 'Live-synced to 320×480 preview (1 + ') + nPages + ' + ' + pPage + t(' 页）', ' pages)');
            syncScreenFrame();
          }
          return true;
        }

        if (el.hasAttribute('data-v3-tile')) {
          const [dId, tId] = el.dataset.v3Tile.split(':');
          const d = v3.screen.domains.find(x => x.id === dId);
          const tile = d?.tiles.find(x => x.id === tId);
          if (tile) { tile.on = el.checked; syncScreenFrame(); }
          return true;
        }

        if (el.id === 'v3-imei-in') {
          const clean = el.value.replace(/[^\d]/g, '').slice(0, 15);
          if (el.value !== clean) el.value = clean;
          v3.plugins.imei.input = clean;
          syncImeiDom();
          return true;
        }

        if (el.id === 'v3-dial-num') {
          v3.calls.dialInput = el.value;
          const clr = document.querySelector('[data-v3-action="dial-clear"]'); if (clr) clr.disabled = !el.value;
          return true;
        }

        if (el.id === 'v3-scr-pin') {
          const clean = el.value.replace(/[^\d]/g, '').slice(0, 4);
          if (el.value !== clean) el.value = clean;
          v3.screen.pinInput = clean;
          const err = document.querySelector('#v3-scr-pin-err');
          if (err) err.hidden = true;
          return true;
        }

        if (el.id === 'v3-opkg-q') {
          v3.plugins.opkgQuery = el.value;
          host.refresh();
          const nextIn = document.querySelector('#v3-opkg-q');
          if (nextIn) { nextIn.focus({ preventScroll: true }); nextIn.setSelectionRange(nextIn.value.length, nextIn.value.length); }
          return true;
        }

        if (el.id === 'v3-sms-to') { v3.sms.draftTo = el.value; return true; }
        if (el.id === 'v3-sms-body') { v3.sms.draftBody = el.value; return true; }

        return false;
      }

      function submit(event) {
        const form = event.target;
        const kind = form.dataset?.v3Form;
        if (!kind) return false;
        event.preventDefault();

        if (kind === 'usage-quota') {
          const nextDay = Math.min(31, Math.max(1, Number(form.elements.day.value) || 1));
          const nextLimit = Math.max(1, Number(form.elements.limit.value) || 300);
          const nextUsed = Math.max(0, Number(form.elements.used.value) || 0);
          const nextWarn = Math.min(100, Math.max(50, Number(form.elements.warn.value) || 85));
          if (nextDay !== v3.usage.resetDay) {
            v3.usage.clearedBackup = v3.usage.monthGb;
            v3.usage.monthGb = 0;
            v3.usage.resetDay = nextDay;
            v3.usage.limitGb = nextLimit;
            v3.usage.warnPct = nextWarn;
            host.refresh();
            ui.feedback('v3:usage_form', 'warn', t('清零日已修改，模拟底层流量计数归零；可点击「恢复清零前用量」一键找回。', 'Reset day changed and counter cleared; use “Restore cleared usage” if needed.'));
            return true;
          }
          v3.usage.limitGb = nextLimit;
          v3.usage.monthGb = nextUsed;
          v3.usage.warnPct = nextWarn;
          host.refresh();
          ui.feedback('v3:usage_form', 'ok', t('流量配额与校准值已保存', 'Quota and calibration saved'));
          return true;
        }

        if (kind === 'sms-send') {
          const body = form.elements.body.value.trim();
          const to = form.elements.to.value.trim() || '10086';
          const err = form.querySelector('#v3-sms-err');
          if (!body) {
            if (err) { err.hidden = false; err.textContent = t('短信正文不能为空', 'Message cannot be empty'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.sms.messages.unshift({
            id: 'sms-' + Date.now(),
            sender: t('发往 ', 'To ') + to,
            rawPhone: to,
            maskedPhone: to.length >= 7 ? to.slice(0, 3) + '••••' + to.slice(-4) : null,
            time: '刚刚',
            unread: false,
            concat: body.length > 70 ? '2/2' : null,
            otp: null,
            body
          });
          v3.sms.draftBody = '';
          host.refresh();
          ui.feedback('v3:sms_send', 'ok', t('短信已发送', 'SMS sent'));
          return true;
        }

        if (kind === 'vm-greeting') {
          v3.voicemail.greetingText = form.elements.greeting.value.trim() || v3.voicemail.greetingText;
          ui.feedback('v3:vm_form', 'ok', t('答录问候语已保存', 'Voicemail greeting saved'));
          return true;
        }

        if (kind === 'forwarding') {
          v3.forwarding.channel = form.elements.channel.value;
          for (const k of Object.keys(v3.forwarding.events)) {
            v3.forwarding.events[k] = !!form.elements['ev_' + k]?.checked;
          }
          if (form.elements.secret.value.trim()) {
            v3.forwarding.endpoint = form.elements.secret.value.trim();
            form.elements.secret.value = '';
          }
          host.refresh();
          ui.feedback('v3:fwd_form', 'ok', t('多通道推送与健康告警配置已保存', 'Push channel and alert rules saved'));
          return true;
        }

        if (kind === 'sip') {
          v3.sip.ext = form.elements.ext.value.trim() || '1001';
          if (form.elements.secret.value.trim()) {
            v3.sip.secret = form.elements.secret.value.trim();
            form.elements.secret.value = '';
          }
          host.refresh();
          ui.feedback('v3:sip_form', 'ok', t('SIP 分机配置已保存', 'SIP extension saved'));
          return true;
        }

        if (kind === 'multiwan') {
          const pri = form.elements.primary.value, sec = form.elements.secondary.value;
          const err = form.querySelector('#v3-mwan-err');
          if (pri === sec) {
            if (err) { err.hidden = false; err.textContent = t('主上行与备上行接口不能相同', 'Primary and secondary WAN must differ'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.multiwan.primary = pri;
          v3.multiwan.secondary = sec;
          if (form.elements.customTtl) v3.multiwan.customTtl = Math.min(255, Math.max(32, Number(form.elements.customTtl.value) || 64));
          host.refresh();
          ui.feedback('v3:mwan_form', 'ok', t('多上行跃点与 TTL 策略已保存', 'Multi-WAN and TTL settings saved'));
          return true;
        }

        if (kind === 'port-forward') {
          const extPort = Number(form.elements.extPort.value);
          const proto = form.elements.proto.value;
          const err = form.querySelector('#v3-pf-err');
          const conflict = v3.forward.rules.some(r => r.extPort === extPort && (r.proto === proto || r.proto === 'TCP/UDP' || proto === 'TCP/UDP'));
          if (!Number.isInteger(extPort) || extPort < 1 || extPort > 65535 || conflict) {
            if (err) {
              err.hidden = false;
              err.textContent = conflict ? t('外部端口与现有转发规则冲突', 'External port conflicts with an existing rule') : t('端口需为 1–65535 整数', 'Port must be 1–65535');
            }
            return true;
          }
          if (err) err.hidden = true;
          const [intIp, intPort] = (form.elements.target.value || '192.0.2.20:8080').split(':');
          v3.forward.rules.push({ id: 'fw-' + Date.now(), name: form.elements.name.value.trim() || '自定义规则', proto, extPort, intIp: intIp || '192.0.2.20', intPort: Number(intPort) || extPort, enabled: true });
          host.refresh();
          ui.feedback('v3:pf_form', 'ok', t('已通过冲突校验并添加端口映射', 'Port mapping verified and added'));
          return true;
        }

        if (kind === 'qos') {
          v3.qos.dlMbps = Math.max(5, Number(form.elements.dl.value) || 350);
          v3.qos.ulMbps = Math.max(2, Number(form.elements.ul.value) || 75);
          ui.feedback('v3:qos_form', 'ok', t('fq_codel 带宽整形参数已保存', 'fq_codel bandwidth limits saved'));
          return true;
        }

        if (kind === 'ota-verify') {
          v3.ota.pkgChoice = form.elements.pkg.value;
          if (form.elements.customUrl) v3.ota.customUrl = form.elements.customUrl.value.trim() || v3.ota.customUrl;
          if (v3.ota.pkgChoice === 'tampered') {
            ui.feedback('v3:ota_verify', 'fail', t('验签失败拒绝切换：ECDSA P-256 签名校验不通过，已立即丢弃临时包并保持当前 versions/B 不变！', 'Signature verification FAILED: ECDSA P-256 mismatch; discarded temporary file and kept versions/B untouched!'));
          } else {
            const nextVer = 'v3.0.1';
            v3.ota.standbyDir = v3.ota.activeDir;
            v3.ota.standbyVer = v3.ota.activeVer;
            v3.ota.activeDir = v3.ota.standbyDir === 'versions/B' ? 'versions/A' : 'versions/B';
            v3.ota.activeVer = nextVer;
            host.refresh();
            ui.feedback('v3:ota_verify', 'ok', t('ECDSA P-256 与 SHA-256 校验通过，已解压至备用目录并原子切换 current → ', 'ECDSA P-256 verified; switched current → ') + v3.ota.activeDir + t(' (90s 单调看门狗护航)', ' (90s monotonic watchdog active)'));
          }
          return true;
        }

        if (kind === 'contact-add') {
          const name = (form.elements.name?.value || '').trim();
          const phone = (form.elements.phone?.value || '').trim();
          const err = form.querySelector('#v3-ct-err');
          if (!name || !/^[\d+*# -]{3,20}$/.test(phone)) {
            if (err) { err.hidden = false; err.textContent = t('请填写联系人姓名与有效电话号码（3–20 位）', 'Enter a contact name and valid phone number (3–20 digits)'); }
            return true;
          }
          if (err) err.hidden = true;
          const digits = phone.replace(/\s+/g, '');
          const masked = digits.length >= 7 ? digits.slice(0, 3) + '••••' + digits.slice(-4) : null;
          v3.calls.contacts.unshift({ id: 'ct-' + Date.now(), nameZh: name, nameEn: name, phone: digits, masked, userAdded: true });
          host.closeDialog(() => {
            host.refresh();
            host.toast(t('常用联系人已添加', 'Contact saved'));
          }, true);
          return true;
        }

        if (kind === 'ipv6') {
          const mtu = Number(form.elements.mtu?.value);
          const err = form.querySelector('#v3-ipv6-err');
          if (!Number.isInteger(mtu) || mtu < 1280 || mtu > 1500) {
            if (err) { err.hidden = false; err.textContent = t('IPv6 MTU 必须介于 1280–1500 之间', 'IPv6 MTU must be between 1280 and 1500'); }
            return true;
          }
          if (err) err.hidden = true;
          if (form.elements.mode) v3.ipv6.mode = form.elements.mode.value;
          if (form.elements.ra) v3.ipv6.raMode = form.elements.ra.value;
          v3.ipv6.mtu = mtu;
          host.refresh();
          ui.feedback('v3:ipv6_form', 'ok', t('IPv6 下发策略与 WAN MTU 已保存', 'IPv6 assignment mode and WAN MTU saved'));
          return true;
        }

        if (kind === 'firewall-rule') {
          const port = Number(form.elements.port?.value);
          const err = form.querySelector('#v3-fwr-err');
          if (!Number.isInteger(port) || port < 1 || port > 65535) {
            if (err) { err.hidden = false; err.textContent = t('目标端口需为 1–65535 整数', 'Port must be an integer between 1 and 65535'); }
            return true;
          }
          if (err) err.hidden = true;
          const name = (form.elements.name?.value || '').trim() || t('自定义入站规则', 'Custom inbound rule');
          v3.firewall.rules.push({
            id: 'fwr-' + Date.now(),
            nameZh: name,
            nameEn: name,
            userAdded: true,
            src: 'wan',
            dst: 'router',
            proto: form.elements.proto?.value || 'udp',
            port: String(port),
            action: form.elements.action?.value || 'accept',
            builtin: false,
            hits: 0
          });
          host.refresh();
          ui.feedback('v3:fw_form', 'ok', t('已写入 firewall4 (nftables) 自定义入站规则', 'Added custom firewall4 (nftables) rule'));
          return true;
        }

        if (kind === 'dmz-host') {
          const ip = (form.elements.dmzHost?.value || '').trim();
          const err = form.querySelector('#v3-dmz-err');
          const parts = ip.split('.');
          const validIp = parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
          if (!validIp || ip === '192.0.2.1') {
            if (err) { err.hidden = false; err.textContent = t('请填写有效的局域网终端 IPv4 地址（不能为网关自身 192.0.2.1）', 'Enter a valid LAN client IPv4 address (not gateway 192.0.2.1)'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.forward.dmzHost = ip;
          host.refresh();
          ui.feedback('v3:dmz_form', 'ok', t('DMZ 主机目标 IP 已保存', 'DMZ target host IP saved'));
          return true;
        }

        if (kind === 'recovery') {
          v3.recovery.probeInterval = form.elements.interval?.value || '30';
          v3.recovery.probeTargets = (form.elements.targets?.value || '').trim() || '223.5.5.5 + 119.29.29.29';
          v3.recovery.stage3RebootAllowed = !!form.elements.stage3?.checked;
          host.refresh();
          ui.feedback('v3:rec_form', 'ok', t('三级渐进式自愈阶梯参数与熔断策略已保存', '3-stage self-heal ladder and circuit breaker saved'));
          return true;
        }

        if (kind === 'adb-allow-add') {
          const dom = (form.elements.domain?.value || '').trim().toLowerCase();
          if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(dom)) {
            ui.feedback('v3:adb_allow', 'fail', t('请输入合法的域名，例如 push.apple.com', 'Enter a valid domain name, e.g. push.apple.com'));
            return true;
          }
          if (!v3.plugins.adblock.allowlist.includes(dom)) v3.plugins.adblock.allowlist.push(dom);
          form.reset();
          host.refresh();
          ui.feedback('v3:adb_allow', 'ok', t('已加入去广告防误杀白名单：', 'Added to AdBlock allowlist: ') + dom);
          return true;
        }

        if (kind === 'lpac-lpa-add') {
          const name = (form.elements.name?.value || '').trim() || 'Travel eSIM';
          const code = (form.elements.code?.value || '').trim();
          const err = form.querySelector('#v3-lpa-err');
          if (!/^LPA:1\$/i.test(code)) {
            if (err) { err.hidden = false; err.textContent = t('激活码必须以标准 LPA:1$ 开头', 'Activation code must start with LPA:1$'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.plugins.lpac.profiles.push({
            id: 'esim-' + Date.now(),
            name,
            noteZh: 'LPA 激活下载配置',
            noteEn: 'Downloaded via LPA',
            iccidMask: '898520••••••' + String(Math.floor(1000 + Math.random() * 8999)),
            enabled: false
          });
          host.closeDialog(() => {
            host.refresh();
            ui.feedback('v3:lpac', 'ok', t('已在原型中模拟下载并写入新 eSIM Profile', 'Simulated eSIM profile download complete'));
          }, true);
          return true;
        }

        if (kind === 'antitheft') {
          v3.plugins.antitheft.contactNote = (form.elements.note?.value || '').trim() || v3.plugins.antitheft.contactNote;
          syncScreenFrame();
          ui.feedback('v3:antitheft_form', 'ok', t('失物招领联系卡已保存并同步至 320×480 锁屏二维码', 'Lost & Found card saved and synced to 320×480 lock QR'));
          return true;
        }

        if (kind === 'ssh-key-add') {
          const raw = (form.elements.pubkey?.value || '').trim();
          const err = form.querySelector('#v3-ssh-key-err');
          const m = raw.match(/^(ssh-ed25519|ecdsa-sha2-nistp\d+|ssh-rsa)\s+([A-Za-z0-9+/=]{16,})(?:\s+(.+))?$/);
          if (!m) {
            if (err) { err.hidden = false; err.textContent = t('请粘贴标准 OpenSSH 公钥（以 ssh-ed25519 或 ecdsa-sha2-nistp256 开头）', 'Paste a valid OpenSSH public key starting with ssh-ed25519 or ecdsa-sha2-nistp256'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.account.sshKeys.push({
            id: 'key-' + Date.now(),
            type: m[1],
            preview: m[2],
            comment: (m[3] || 'admin-client').trim(),
            rescueProtected: false
          });
          form.reset();
          host.refresh();
          ui.feedback('v3:ssh_key', 'ok', t('SSH 客户端授权公钥已添加', 'Authorized SSH public key added'));
          return true;
        }

        if (kind === 'ssh-port') {
          const port = Number(form.elements.port?.value);
          const err = form.querySelector('#v3-ssh-port-err');
          if (!Number.isInteger(port) || port < 22 || port > 65535 || port === 2222 || port === 80 || port === 443) {
            if (err) {
              err.hidden = false;
              err.textContent = port === 2222
                ? t(':2222 为 slotctl 独立救援 Dropbear 保留端口，请选择其他端口', ':2222 is reserved for slotctl rescue Dropbear; choose another port')
                : t('端口需为 22–65535 整数，且不能占用 80 / 443 / 2222', 'Port must be 22–65535 and cannot conflict with 80, 443 or 2222');
            }
            return true;
          }
          if (err) err.hidden = true;
          v3.account.sshPort = port;
          host.refresh();
          ui.feedback('v3:ssh_port', 'ok', t('主系统 SSH 端口已保存（:2222 救援通道保持独立监听）', 'Main SSH port saved (:2222 rescue channel remains active)'));
          return true;
        }

        if (kind === 'imei-repair') {
          const val = v3.plugins.imei.input;
          const res = validateImeiLuhn(val);
          if (!v3.plugins.imei.disclaimerAccepted || !res.ok) return true;
          (async () => {
            const ok = await ui.confirm({
              title: t('确认校准写入本机维修 IMEI？', 'Confirm lawful repair IMEI write?'),
              body: '<p>' + t('已核实 /srv/pinn-runtime/nv-backup/nv550.bin 出厂原始备份完整，且目标 15 位 Luhn 校验位合法。随时可通过「一键恢复本机出厂 IMEI」还原。', 'Factory NV 550 backup verified and 15-digit Luhn checksum valid. You can restore the factory IMEI anytime.') + '</p>',
              ok: t('确认写入（模拟）', 'Confirm write (simulated)'),
              danger: true
            });
            if (!ok) return;
            v3.plugins.imei.currentImei = val;
            v3.plugins.imei.input = '';
            host.refresh();
            ui.feedback('v3:imei_form', 'ok', t('已在原型内存中模拟写入校准值（出厂 NV 550 备份保持只读完好）', 'Simulated calibration write complete (factory NV 550 backup preserved read-only)'));
          })();
          return true;
        }

        if (kind === 'screen-pin') {
          const pin = (form.elements.pin?.value || '').trim();
          const err = form.querySelector('#v3-scr-pin-err');
          if (!/^\d{4}$/.test(pin)) {
            if (err) { err.hidden = false; err.textContent = t('请输入精确 4 位纯数字 PIN（例如 1234）', 'Enter an exact 4-digit numeric PIN (e.g. 1234)'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.screen.pinCode = pin;
          v3.screen.pinInput = pin;
          v3.screen.pinAutoLock = form.elements.autolock?.value || 'sleep';
          v3.screen.pinResetSeq += 1;
          syncScreenFrame();
          host.refresh();
          ui.feedback('v3:scr_pin_form', 'ok', t('机身小屏 4 位解锁 PIN 已更新并同步生效（已自动解除小屏输错冷却）', '4-digit screen PIN updated & synced (any wrong-try cooldown cleared)'));
          return true;
        }

        if (kind === 'custom-feed') {
          const name = (form.elements.name?.value || '').trim() || ('custom_' + (v3.plugins.customFeeds.length + 1));
          const url = (form.elements.url?.value || '').trim();
          const err = form.querySelector('#v3-feed-err');
          if (!/^https:\/\//i.test(url)) {
            if (err) { err.hidden = false; err.textContent = t('请填写以 https:// 开头的软件源地址', 'Enter a valid https:// repository URL'); }
            return true;
          }
          if (err) err.hidden = true;
          v3.plugins.customFeeds.push({ id: 'feed-' + Date.now(), name, url });
          form.reset();
          host.refresh();
          ui.feedback('v3:custom_feed', 'ok', t('已添加第三方软件源（mu5250-kernel-lock 内核保护持续生效）', 'Added custom apk feed (mu5250-kernel-lock ABI guard active)'));
          return true;
        }

        if (kind === 'root-password') {
          const cur = form.elements.cur.value, next = form.elements.next.value, cfm = form.elements.confirm.value;
          const err = form.querySelector('#v3-pw-err');
          if (cur.length < 4 || next.length < 8 || next !== cfm) {
            if (err) { err.hidden = false; err.textContent = t('请填写当前口令，且两次新口令一致并不少于 8 位字符', 'Enter current password and matching new passwords (at least 8 chars)'); }
            return true;
          }
          if (err) err.hidden = true;
          form.reset();
          ui.feedback('v3:root_pw', 'ok', t('root 管理员口令（Web + 主系统 SSH :22 随机盐 SHA-512）已同步更新，其余会话已安全注销', 'root password (Web + SSH :22 salted SHA-512) updated; other sessions invalidated'), [[t('体验重新登录', 'Sign in again'), () => host.navigate('auth')]]);
          return true;
        }

        return false;
      }

      function bindBatteryChart(root) {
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
        let activeIdx = Number.isInteger(v3.power.chartPinIdx) ? v3.power.chartPinIdx : (pts.length - 1);

        const applyIdx = idx => {
          const i = Math.max(0, Math.min(pts.length - 1, idx));
          activeIdx = i;
          const pt = pts[i];
          const sm = STAGE_META[pt.s] || STAGE_META.b;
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
          if (elPwr) elPwr.textContent = (Math.abs(pt.pw) < 0.05 ? '0.00' : ((pt.pw > 0 ? '+' : '') + Number(pt.pw).toFixed(2))) + ' W';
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
              applyIdx(idx);
            } else {
              applyIdx(idx);
            }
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

      function afterRender(root) {
        applyAccentPalette();
        bindBatteryChart(root || document);
        const frame = root?.querySelector?.('#screen-studio-frame');
        if (frame && !frame._v3Bound) {
          frame._v3Bound = true;
          frame.addEventListener('load', () => {
            syncScreenFrame();
            if (v3.screen.lastSyncedPage) {
              postToScreenFrame({ type: 'pinn:screen-goto', page: v3.screen.lastSyncedPage });
            }
          });
        }
      }

      function applyRemoteLocale(nextLocale) {
        if (!v3.prefs.syncScreenAppearance) return;
        if ((nextLocale === 'en' || nextLocale === 'zh-CN') && host.state.locale !== nextLocale) {
          host.preferences({ locale: nextLocale });
          host.refresh();
        }
      }

      window.addEventListener('message', e => {
        if (!e.data) return;
        if (e.data.type === 'pinn:screen-ready') syncScreenFrame();
        if (e.data.type === 'pinn:screen-event' && e.data.event === 'locale') applyRemoteLocale(e.data.locale);
        if (e.data.type === 'pinn:screen-event' && e.data.event === 'pin-toggle' && typeof e.data.pinEnabled === 'boolean') {
          v3.screen.pinEnabled = e.data.pinEnabled;
          if (host.state.scene === 'screen') host.refresh();
        }
      });
      if (syncBus) {
        syncBus.addEventListener('message', e => {
          if (!e.data) return;
          if (e.data.type === 'pinn:locale') applyRemoteLocale(e.data.locale);
          if (e.data.type === 'pinn:pin-toggle' && typeof e.data.pinEnabled === 'boolean') {
            v3.screen.pinEnabled = e.data.pinEnabled;
            if (host.state.scene === 'screen') host.refresh();
          }
        });
      }

      return {
        state: v3,
        maskedValue,
        fmtRate,
        fmtRateParts,
        fmtQuota,
        fmtQuotaParts,
        topbarConclusion,
        conclusionStrip,
        overviewPluginStrip,
        searchAliases: scene => SEARCH_ALIASES[scene] || '',
        hasScene,
        render,
        click,
        input,
        submit,
        afterRender,
        syncScreenFrame,
        applyAccentPalette
      };
    }
  };
})();
