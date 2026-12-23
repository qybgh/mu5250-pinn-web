// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Full Interactive ?mock=1 Simulator
 *
 * Implements all /api/v1/* endpoints and all 62 pinn-agent web-role RPCs offline:
 * - Demo password: "pinn-demo", wrong -> 401, 5x consecutive -> 429 (60s lockout)
 * - Query params:
 *   ?mock=1
 *   ?mock=1&authed=1
 *   ?mock=1&auth_mode=memory_token
 *   ?mock=1&scenario=conflict|offline|error|ota_key_missing|5ga_cmcc|5g_plus|us_att|us_tmo|us_vzw|lte_plus|sms_full|stock_web|weak_signal|no_sim|endc_dual
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./cellular-meta.js"));
  } else {
    root.PinnMock = factory(root.PinnCellularMeta);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (CellMeta) {
  "use strict";

  const ALL_53_WEB_CMDS = [
    "ping", "capabilities.get", "snapshot.get", "subscribe", "config.get", "op.status", "doctor",
    "wifi.set_basic", "wifi.set_nfc", "wifi.set_sleep", "wifi.set_country", "wifi.apply_enhancements", "wifi.get_qr",
    "cellular.set_data", "cellular.set_rat", "cellular.set_band_lock", "cellular.set_cell_lock",
    "cellular.reset_locks", "cellular.plmn_scan", "cellular.plmn_status", "cellular.plmn_select",
    "cellular.switch_sim", "cellular.get_identity",
    "clients.set_hostname", "clients.set_block", "clients.delete_offline",
    "sms.list", "sms.send", "sms.mark_read", "sms.delete", "sms.archive", "sms.archive_list",
    "sms.get_forward_config", "sms.set_forward_config", "sms.test_forward",
    "traffic.set_month_limit", "traffic.set_clear_day", "traffic.clear_stats",
    "device.set_powerbank", "device.typec_pr_swap", "device.set_usb_mode", "device.set_direct_power",
    "device.reboot", "device.poweroff",
    "screen.get_pin", "screen.set_pin",
    "config.set_delta",
    "maintenance.switch_to_protected", "maintenance.set_ui_mode", "maintenance.set_web_mode",
    "maintenance.get_changelog", "maintenance.check_update", "maintenance.reset_pinn_prefs",
    "maintenance.export_diag", "maintenance.install_update", "maintenance.ota_status",
    "network.set_config", "network.probe_now",
    "device.set_cpu_freq",
    "device.set_thermal_policy",
    "cellular.apn_get", "cellular.apn_set_mode", "cellular.apn_save", "cellular.apn_delete",
  ];

  function randHex64(seed) {
    const base = "0123456789abcdef";
    let out = "";
    let x = (seed || Date.now()) >>> 0;
    for (let i = 0; i < 64; i++) {
      x = (Math.imul(x ^ (i * 2654435761), 1664525) + 1013904223) >>> 0;
      out += base[x & 15];
    }
    return out;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeCarrier(rat, index, band, pci, arfcn, bw, rsrp, rsrq, sinr, rssi) {
    return {
      rat,
      role: index === 0 ? "PCC" : "SCC",
      index,
      band,
      state: "active",
      pci,
      arfcn,
      bw_mhz: String(bw),
      ul_configured: index === 0,
      rsrp: String(rsrp),
      rsrq: String(rsrq),
      sinr: String(sinr),
      rssi: String(rssi),
    };
  }

  function createBaseSnapshot() {
    return {
      rev: 12,
      config_gen: 4,
      overview: {
        network_type: "5G SA",
        rat_display: "5GA",
        rat_tech: "SA",
        is_5ga: true,
        is_5g_plus: false,
        is_4g_plus: false,
        ca_cc_count: 2,
        total_bw_mhz: 200,
        signal_bars: 4,
        operator: "中国移动",
        roam: "home",
        active_band: "n78",
        bandwidth_mhz: 100,
        ca_active: true,
        cell_id: 148291073,
        pci: 282,
        arfcn: 627264,
        rssi: -56,
        rsrp: -84,
        rsrq: -10,
        sinr: "18.5",
        wan_connected: true,
        ipv4_connected: true,
        ipv6_connected: true,
        traffic_valid: true,
        traffic_speed_valid: true,
        traffic_session_valid: true,
        dl_bps: 284600000,
        ul_bps: 46200000,
        session_rx_bytes: 2450000000,
        session_tx_bytes: 320000000,
        session_time_sec: 12840,
        traffic_month_valid: true,
        month_rx_bytes: 38400000000,
        month_tx_bytes: 4800000000,
        month_time_sec: 168420,
        clearday_valid: true,
        clearday_enable: true,
        clearday: 1,
        month_limit_enabled: true,
        month_limit_bytes: 200000000000,
        month_limit_ratio: 80,
        month_limit_overflow: false,
        month_limit_auto_disconn: false,
        battery_pct: 82,
        battery_temp_c: 33,
        cpu_temp_c: 41,
        direct_power_supply: true,
        clients_online: 3,
        clients_2g: 1,
        clients_5g: 2,
        clients_lan: 0,
        uptime_sec: 46280,
        battery_eta: {
          state: "ready",
          kind: "direct_slow_drain",
          minutes: null,
          avg_current_ua: -18000,
        },
        diagnosis: {
          level: "ok",
          headline: "网络连接正常",
          suggestion: "双栈硬件加速与原厂通信栈运行稳定",
        },
      },
      cellular: {
        qos: {
          valid: true,
          qci: 8,
          qci2: 0,
          ambr_dl_mbps: 500,
          ambr_ul_mbps: 100,
          dnn: "cmnet",
          source: "qrtr_0x100",
        },
        sim: {
          modem_state: "registered",
          sim_state: "ready",
          current_slot: 1,
          dual_sim_supported: true,
          switch_status: "idle",
          operator: "中国移动",
          mcc: "460",
          mnc: "00",
          ct_roam_sim: false,
          iccid_masked: "898600****0021",
        },
        radio: {
          net_select: "WL_AND_5G",
          net_select_mode: "auto_select",
          network_type: "5G SA",
          rat_display: "5GA",
          rat_tech: "SA",
          nr_5ga_policy: "cn_cmcc_cbn",
          is_5ga: true,
          is_5g_plus: false,
          is_4g_plus: false,
          ca_cc_count: 2,
          total_bw_mhz: 200,
          nr_scc_count: 1,
          nr_total_bw_mhz: 200,
          lte_scc_count: 0,
          lte_total_bw_mhz: 0,
          plmn: "46000",
          rmcc: 460,
          rmnc: 0,
          operator_fullname: "China Mobile",
          active_band: "n78",
          bandwidth_mhz: 100,
          cell_id: 148291073,
          pci: 282,
          arfcn: 627264,
          rsrp: -84,
          rsrq: -10,
          sinr: "18.5",
          rssi: -56,
          rrc_state: "rrc_connect",
          domain_stat: "PS_ONLY",
          lac_code: 24810,
          lteca_state: "ca_deconfigured",
          carriers: [
            makeCarrier("NR", 0, "n78", 282, 627264, 100, -84, -10, 18.5, -56),
            makeCarrier("NR", 1, "n41", 146, 513000, 100, -88, -11, 15.0, -60),
          ],
        },
        locks: {
          nr_sa_band_lock: CellMeta.NR_BANDS.join(","),
          nr_nsa_band_lock: CellMeta.NR_BANDS.join(","),
          lte_band: CellMeta.LTE_BANDS.join(","),
          lock_nr_cell: "",
          lock_lte_cell: "0,0",
        },
        pdu: {
          connect_status: "ipv4_ipv6_connected",
          connect_mode: 1,
          data_enable: true,
          roam_enable: false,
          ipv4_dev: "rmnet_data0",
          ipv4_addr: "10.68.14.92",
          ipv4_dns1: "223.5.5.5",
          ipv4_dns2: "119.29.29.29",
          ipv6_dev: "rmnet_data0",
          ipv6_addr: "2409:891e:620:4::1a",
          ipv6_dns1: "2400:3200::1",
          ipv6_dns2: "",
        },
      },
      wifi: {
        wifi_onoff: true,
        wifi_onoff_by_user: true,
        lbd_enabled: false,
        nfc_valid: true,
        nfc_enabled: true,
        nfc_flag: 2,
        auto_sleep_known: true,
        auto_sleep_min: 10,
        country_cfg: "CN",
        regdom_country: "CN",
        country_override: "",
        country_paused_conflict: false,
        band_6g_available: false,
        band_2g: {
          ifname: "wlan0",
          enabled: true,
          state: "up",
          ssid: "PINN-2.4G-8A2F",
          encryption: "sae-mixed",
          hidden: false,
          channel_cfg: "auto",
          channel_live: 6,
          htmode_cfg: "HE40",
          txpower_pct: 100,
          maxassoc: 32,
          fq_codel_leaves: 17,
          mq_total_leaves: 17,
          power_save_off: false,
        },
        band_5g: {
          ifname: "wlan2",
          enabled: true,
          state: "up",
          ssid: "PINN-5G-8A2F",
          encryption: "sae-mixed",
          hidden: false,
          channel_cfg: "149",
          channel_live: 149,
          htmode_cfg: "EHT160",
          txpower_pct: 100,
          maxassoc: 32,
          fq_codel_leaves: 17,
          mq_total_leaves: 17,
          power_save_off: false,
        },
        guest: {
          enabled_2g: false,
          enabled_5g: true,
          ssid_2g: "PINN-Guest-2G",
          ssid_5g: "PINN-Guest",
          isolate: true,
        },
      },
      clients: {
        online_count: 3,
        blocked_count: 1,
        list: [
          {
            client_id: "a1b2c3d4e5f60109",
            mac: "02:00:5e:10:00:01",
            hostname: "MacBook-Pro",
            ipv4: "192.168.0.102",
            ipv6: "fd00::102",
            dev: "wlan2",
            band: "5G",
            duration_sec: 7420,
            online: true,
            blocked: false,
            blockable: true,
            is_self: true,
          },
          {
            client_id: "b2c3d4e5f607042e",
            mac: "02:00:5e:10:00:02",
            hostname: "iPhone-16-Pro",
            ipv4: "192.168.0.108",
            ipv6: "fd00::108",
            dev: "wlan2",
            band: "5G",
            duration_sec: 3210,
            online: true,
            blocked: false,
            blockable: true,
          },
          {
            client_id: "c3d4e5f60708051b",
            mac: "02:00:5e:10:00:03",
            hostname: "Kindle-Paperwhite",
            ipv4: "192.168.0.115",
            ipv6: "",
            dev: "wlan0",
            band: "2.4G",
            duration_sec: 910,
            online: true,
            blocked: false,
            blockable: true,
          },
        ],
        blocked_list: [
          {
            client_id: "d4e5f6070809077a",
            mac: "02:00:5e:10:00:04",
            blocked: true,
          },
        ],
      },
      messages: {
        wms_ready: true,
        nv_total: 50,
        nv_used: 12,
        nv_unread: 1,
        sim_total: 30,
        sim_used: 0,
        sim_unread: 0,
        mem_store: 1,
        warn_threshold_pct: 75,
        high_water_warn: false,
        archive_enabled: false,
        forward_enabled: false,
      },
      device: {
        regulatory: {
          valid: true,
          cmiit_id: "2026CP1084A2",
          model_display: "5G Pocket Router",
          category_zh: "5G 无线数据终端",
          category_en: "5G Mobile Wi-Fi",
          rated_wh: "38.32Wh",
          rated_spec_zh: "38.32Wh (9800mAh · 3.91V)",
          rated_spec_en: "38.32Wh (9800mAh · 3.91V)",
          typical_spec_zh: "10000mAh (39.1Wh 典型)",
          typical_spec_en: "10000mAh (39.1Wh Typ.)",
        },
        direct_power_supply: true,
        charger_connect: true,
        charge_status: 0,
        otg_state: 0,
        battery_online: true,
        battery_pct: 82,
        battery_temp_c: 33,
        cpu_temp_c: 41,
        "cpu_usage_known": true,
        "cpu_usage_pct": 12,
        "cpu_freq_known": true,
        "cpu_freq_mhz": 1651,
        "cpu_freq_max_mhz": 2208,
        "cpu_governor": "schedutil",
        "load_known": true,
        "load_1m": "2.59",
        "load_5m": "2.53",
        "load_15m": "2.55",
        "mem_known": true,
        "mem_total_kb": 1628160,
        "mem_avail_kb": 818176,
        "mem_used_kb": 809984,
        "mem_used_pct": 49,
        "battery_health": "Good",
        "battery_cycle_count": 2,
        "battery_full_uah": 10586000,
        "battery_design_uah": 10440000,
        "battery_power_mw": 70,
        "battery_power_known": true,
        "modem_temp_known": true,
        "modem_temp_c": 39,
        "usb_temp_known": true,
        "usb_temp_c": 36,
        "rf_throttle_known": true,
        "rf_throttled": false,
        "storage": {
            "data": {
                "known": true,
                "total_kb": 1887436,
                "used_kb": 134144,
                "avail_kb": 1753292,
                "used_pct": 7
            },
            "tmp": {
                "known": true,
                "total_kb": 814080,
                "used_kb": 11059,
                "avail_kb": 803021,
                "used_pct": 1
            },
            "overlay": {
                "known": true,
                "total_kb": 96666,
                "used_kb": 4096,
                "avail_kb": 92570,
                "used_pct": 4
            }
        },
        battery_current_ua: -18000,
        battery_voltage_uv: 3910000,
        screen_pin_enabled: false,
        screen_pin_configured: false,
        screen_pin_gen: 1,
        powerbank_enabled: false,
        typec_power_role: "sink",
        typec_data_role: "device",
        typec_attached: true,
        usb_mode: "user",
        usb_attached: true,
        usb_connected: true,
        usb_net_type: "ecm",
        battery_eta: {
          state: "ready",
          kind: "direct_slow_drain",
          minutes: null,
          avg_current_ua: -18000,
        },
        cpu_freq: {
          available: true,
          mode: "auto",
          ac_only: true,
          min_khz: 0,
          max_khz: 0,
          hw_min_khz: 691200,
          hw_max_khz: 2208000,
          powersave_cap_khz: 1516800,
          available_khz: [
            691200, 825600, 960000, 1113600, 1248000, 1324800,
            1516800, 1651200, 1804800, 1958400, 2092800, 2208000,
          ],
          available_governors: ["conservative", "powersave", "performance", "schedutil"],
          cur_khz: 691200,
          cur_min_khz: 691200,
          cur_max_khz: 2208000,
          governor: "schedutil",
          boost_active: false,
          thermal_guard_active: false,
          thermal_cpu_c: 41,
          thermal_battery_c: 33,
          thermal_cpu_trip_c: 75,
          thermal_battery_trip_c: 44,
          effective_reason: "idle_dynamic",
          degraded: false,
        },
        thermal: {
          available: true,
          profile: "stock",
          is_relaxed: false,
          degraded: false,
          suspended: false,
          cpu_trip_c: 75,
          cpu_hyst_c: 7,
          cpu_default_trip_c: 75,
          cpu_trip_min_c: 60,
          cpu_trip_max_c: 85,
          cpu_guard_active: false,
          battery_trip_c: 44,
          battery_hyst_c: 3,
          battery_default_trip_c: 44,
          battery_trip_min_c: 38,
          battery_trip_max_c: 48,
          rf_offset_c: 0,
          rf_offset_min_c: -10,
          rf_offset_max_c: 10,
          rf_writable: true,
          rf_zone_count: 3,
          pa_temp_known: true,
          pa_temp_c: 24,
          chassis_temp_known: true,
          chassis_temp_c: 26,
          charger_temp_known: true,
          charger_temp_c: 25,
          pa_trip_base_c: [60, 65, 69, 80],
          pa_trip_live_c: [60, 65, 69, 80],
          chassis_trip_base_c: [60, 63, 67, 80],
          chassis_trip_live_c: [60, 63, 67, 80],
          rf_throttle_known: true,
          rf_throttled: false,
          rf_throttle_cur: 0,
          rf_throttle_max: 255,
          charge_limit_known: true,
          charge_limit: 0,
          charge_limit_cur: 0,
          charge_limit_max: 10,
          charge_state: "stock",
          wifi_throttle_known: true,
          wifi_throttled: false,
          wifi_throttle_cur: 0,
          wifi_throttle_max: 5,
          hw_critical_known: true,
          hw_critical_locked: true,
          hw_critical_c: 115,
          any_throttled: false,
        },
      },
      maintenance: {
        bootctl_ok: true,
        active_userspace: "pinn-sidecar",
        sidecar_mode: "route2",
        ui_owner: "pinn",
        ui_mode: "pinn",
        web_mode: "pinn",
        web_running: true,
        web_port: 8443,
        web_host: "pinn.lan",
        web_takeover_active: true,
        active_release: "89c1eb02f4d8a71e09234b5c6d7e8f90",
        release_version: "0.1.0-pre.2",
        release_channel: "beta",
        release_build_date: "2026-12-20",
        release_short_id: "89c1eb02",
        update_cache: {
          status: "idle",
          checked_at: 0,
          latest_version: "",
          channel: "beta",
          notes_zh: [],
          notes_en: [],
          ota_install_supported: true,
          installer_required: false,
          plaintext_size: 0,
        },
        ota: {
          state: "idle",
          stage: "idle",
          percent: 0,
          bytes_done: 0,
          bytes_total: 0,
          target_version: "",
          pending_release: "",
          error: "",
          installer_required: false,
          reboot_required: false,
          updated_at: 0,
        },
        current_slot: "A",
        selected_slot: "A",
        protected_slot: "B",
        candidate_slot: "A",
        trial_boot: true,
        failed_attempts: 1,
        max_attempts: 7,
        rescue_active: true,
        can_commit: false,
        commit_block_reason: "manual_gate_only",
        flash_protect_open: true,
        barrier: { synced: true, no_sync_module: "", no_reg_module: "" },
        config_layer: { rev: 12, config_gen: 4, has_paused_conflict: false },
      },
      network: {
        mode: "throughput",
        effective_state: "hw_offload",
        data_path: "ipa_hw",
        shaping_active: false,
        ifb_ul_active: false,
        ifb_dl_active: false,
        dl_shaping: false,
        autorate: true,
        rps_multicore: true,
        rps_applied: false,
        ul_mbps: 150,
        dl_mbps: 180,
        live_ul_mbps: 150,
        live_dl_mbps: 180,
        reflectors: "",
        rtt_ms: 120,
        auto_trigger_reason: "idle",
        stock_override_active: false,
        cpu_boost_on_sw: true,
        cpu_boost_active: false,
        probe: {
          status: "idle",
          base_rtt_ms: 0,
          last_rtt_ms: 0,
          delta_rtt_ms: 0,
          jitter_ms: 0,
          loss_pct: 0,
          last_probe_ts: 0,
          active_reflectors: [],
          ipv4_ready: false,
          ipv6_ready: false,
        },
        capabilities: {
          cake: true,
          ifb: true,
          tproxy_ready: true,
          ctnetlink: true,
        },
      },
    };
  }

  function applyCellularPreset(snap, presetId) {
    const radio = snap.cellular.radio;
    const ov = snap.overview;
    const sim = snap.cellular.sim;

    const applyCarriers = (plmn, opZh, opEn, tech, carriers) => {
      const meta = CellMeta.evaluate5ga(plmn, tech, carriers);
      const pcc = carriers.find((c) => c.rat === "NR") || carriers[0];
      radio.plmn = plmn;
      radio.rmcc = Number(plmn.slice(0, 3));
      radio.rmnc = Number(plmn.slice(3));
      radio.operator_fullname = opEn;
      sim.operator = opZh;
      ov.operator = opZh;
      radio.network_type = tech === "LTE" ? "LTE_CA" : tech === "NSA" ? "ENDC" : "5G SA";
      radio.carriers = carriers;
      radio.active_band = pcc.band;
      radio.bandwidth_mhz = Number(pcc.bw_mhz);
      radio.pci = pcc.pci;
      radio.arfcn = pcc.arfcn;
      radio.rsrp = Number(pcc.rsrp);
      radio.rsrq = Number(pcc.rsrq);
      radio.sinr = pcc.sinr;
      radio.rssi = Number(pcc.rssi);
      radio.lteca_state = tech === "LTE" && carriers.length > 1 ? "ca_activated" : "ca_deconfigured";
      Object.assign(radio, meta);
      Object.assign(ov, meta, {
        network_type: radio.network_type,
        active_band: pcc.band,
        bandwidth_mhz: Number(pcc.bw_mhz),
        pci: pcc.pci,
        arfcn: pcc.arfcn,
        rsrp: Number(pcc.rsrp),
        rsrq: Number(pcc.rsrq),
        sinr: pcc.sinr,
        rssi: Number(pcc.rssi),
        ca_active: carriers.length > 1,
      });
    };

    if (presetId === "5ga_cmcc" || presetId === "cmcc160") {
      const bw2 = presetId === "cmcc160" ? 60 : 100;
      applyCarriers("46000", "中国移动", "China Mobile", "SA", [
        makeCarrier("NR", 0, "n78", 282, 627264, 100, -84, -10, 18.5, -56),
        makeCarrier("NR", 1, "n41", 146, 513000, bw2, -88, -11, 15.0, -60),
      ]);
    } else if (presetId === "5g_plus") {
      applyCarriers("46011", "中国电信", "China Telecom", "SA", [
        makeCarrier("NR", 0, "n78", 310, 633984, 100, -86, -10, 16.4, -58),
        makeCarrier("NR", 1, "n1", 310, 428000, 60, -91, -11, 12.2, -64),
      ]);
    } else if (presetId === "us_att") {
      applyCarriers("310410", "AT&T", "AT&T", "SA", [
        makeCarrier("NR", 0, "n77", 412, 650000, 80, -89, -11, 14.8, -61),
      ]);
    } else if (presetId === "us_tmo") {
      applyCarriers("310260", "T-Mobile", "T-Mobile", "SA", [
        makeCarrier("NR", 0, "n41", 518, 520000, 100, -85, -10, 17.6, -57),
      ]);
    } else if (presetId === "us_vzw") {
      applyCarriers("311480", "Verizon", "Verizon", "SA", [
        makeCarrier("NR", 0, "n77", 622, 652000, 100, -87, -10, 16.0, -59),
      ]);
    } else if (presetId === "sa_three") {
      applyCarriers("46000", "中国移动", "China Mobile", "SA", [
        makeCarrier("NR", 0, "n41", 282, 504990, 100, -83, -9, 19.2, -55),
        makeCarrier("NR", 1, "n78", 282, 627264, 100, -86, -10, 16.5, -58),
        makeCarrier("NR", 2, "n28", 480, 152650, 30, -80, -9, 20.1, -52),
      ]);
    } else if (presetId === "sa_two") {
      applyCarriers("46000", "中国移动", "China Mobile", "SA", [
        makeCarrier("NR", 0, "n41", 282, 504990, 100, -85, -10, 16.2, -58),
        makeCarrier("NR", 1, "n28", 480, 152650, 30, -82, -10, 18.0, -56),
      ]);
    } else if (presetId === "lte_plus") {
      applyCarriers("46000", "中国移动", "China Mobile", "LTE", [
        makeCarrier("LTE", 0, "B3", 345, 1650, 20, -92, -11, 11.4, -67),
        makeCarrier("LTE", 1, "B1", 120, 300, 20, -96, -12, 9.2, -71),
      ]);
    } else if (presetId === "endc_dual") {
      applyCarriers("46000", "中国移动", "China Mobile", "NSA", [
        makeCarrier("NR", 0, "n78", 191, 632000, 100, -89, -11, 14.0, -61),
        makeCarrier("LTE", 0, "B3", 345, 1650, 20, -94, -12, 8.7, -71),
        makeCarrier("LTE", 1, "B1", 120, 300, 20, -98, -13, 6.4, -75),
      ]);
    }
  }

  function createMockServer(opts) {
    const cfg = opts || {};
    const scenario = cfg.scenario || "default";
    const authTransport = cfg.authMode === "memory_token" ? "memory_token" : "cookie";

    let snap = createBaseSnapshot();
    let authed = Boolean(cfg.authed);
    let currentPassword = "pinn-demo";
    let hasCustomPassword = false;
    let failedAttempts = 0;
    let lockoutUntil = 0;
    let csrfToken = authed ? randHex64(101) : "";
    let sessionToken = authed && authTransport === "memory_token" ? randHex64(202) : "";
    let forceConflictNext = scenario === "conflict";
    let forceOffline = scenario === "offline";
    let forceError = scenario === "error";

    const caSha256 = "9f4b2c18a6d0e37481c5f9b2a4d7e0138c6a9f2d4e1b7c3a8d5f0e2c6b9a1d4f";
    let screenPinValue = "";
    let lbdBackup = null;
    const qrSecrets = {
      "2g": "PinnOptical2026",
      "5g": "PinnOptical2026",
      guest_2g: "",
      guest_5g: "GuestAccess26",
    };

    function syncWifiRuntime() {
      for (const band of [snap.wifi.band_2g, snap.wifi.band_5g]) {
        band.fq_codel_leaves = deltaConfig.wifi_fq_codel ? band.mq_total_leaves : 0;
        band.power_save_off = deltaConfig.wifi_power_save_off;
      }
    }

    const deltaConfig = {
      wifi_fq_codel: true,
      wifi_power_save_off: false,
      wifi_country_override: "",
      wifi_country_paused_conflict: false,
      sms_warn_pct: 75,
      sms_archive_enabled: false,
      sms_forward_enabled: false,
      net_opt_mode: "throughput",
      net_opt_dl_shaping: false,
      net_opt_ul_mbps: 150,
      net_opt_dl_mbps: 180,
      net_opt_autorate: true,
      net_opt_reflectors: "",
      net_opt_rtt_ms: 120,
      net_opt_rps_multicore: true,
      net_opt_cpu_boost: true,
      cpu_mode: "auto",
      cpu_ac_only: true,
      cpu_min_khz: 0,
      cpu_max_khz: 0,
      thermal_profile: "stock",
      thermal_cpu_trip_c: 75,
      thermal_battery_trip_c: 44,
      thermal_rf_offset_c: 0,
      thermal_charge_limit: 0,
    };

    const THERMAL_PRESETS = {
      cool: { cpu_trip_c: 68, battery_trip_c: 40, rf_offset_c: -5, charge_limit: 4 },
      stock: { cpu_trip_c: 75, battery_trip_c: 44, rf_offset_c: 0, charge_limit: 0 },
      performance: { cpu_trip_c: 80, battery_trip_c: 46, rf_offset_c: 5, charge_limit: 0 },
    };

    let probeSeq = 0;
    let otaStep = 0;
    const OTA_PROGRESS_STEPS = [
      { stage: "manifest", percent: 15, frac: 0.0 },
      { stage: "download", percent: 45, frac: 0.55 },
      { stage: "decrypt", percent: 70, frac: 1.0 },
      { stage: "verify", percent: 82, frac: 1.0 },
      { stage: "extract", percent: 92, frac: 1.0 },
      { stage: "stage", percent: 97, frac: 1.0 },
      { stage: "staged", percent: 100, frac: 1.0 },
    ];
    let forceCpuApplyFail = scenario === "cpu_apply_failed";
    let forceThermalApplyFail = scenario === "thermal_apply_failed";
    let thermalActualBypassOverride = null;
    let thermalChargeDegraded = scenario === "thermal_charge_degraded";
    let thermalHwLiveChargeLimit = 0;

    function computeTripChainLive(baseArrC, offsetC) {
      if (!Array.isArray(baseArrC) || baseArrC.length === 0) return [];
      const n = baseArrC.length;
      const baseMc = baseArrC.map((c) => Math.round(Number(c) * 1000));
      const target = new Array(n);
      for (let i = 0; i < n; i++) {
        const hi = i === 0 ? 72000 : 85000;
        const raw = baseMc[i] + offsetC * 1000;
        target[i] = Math.max(45000, Math.min(hi, raw));
      }
      for (let i = n - 2; i >= 0; i--) {
        const minStep = Math.max(1000, Math.min(baseMc[i + 1] - baseMc[i], 2000));
        if (target[i] > target[i + 1] - minStep) {
          target[i] = Math.max(45000, target[i + 1] - minStep);
        }
      }
      return target.map((mc) => Math.round(mc / 1000));
    }

    function recomputeThermalAnyThrottled(th) {
      if (!th || !th.available) {
        if (th) th.any_throttled = false;
        return;
      }
      th.any_throttled = Boolean(
        th.cpu_guard_active ||
        (th.rf_throttle_known && th.rf_throttled) ||
        (th.charge_limit_known && th.charge_state === "limited" && th.charge_limit_cur > 0) ||
        (th.wifi_throttle_known && th.wifi_throttled)
      );
    }

    function syncThermalRuntime() {
      const th = snap.device && snap.device.thermal;
      if (!th || typeof th !== "object") return;

      const cpuTrip = Math.max(60, Math.min(85, Number.isInteger(deltaConfig.thermal_cpu_trip_c) ? deltaConfig.thermal_cpu_trip_c : 75));
      const batTrip = Math.max(38, Math.min(48, Number.isInteger(deltaConfig.thermal_battery_trip_c) ? deltaConfig.thermal_battery_trip_c : 44));
      const rfOffset = Math.max(-10, Math.min(10, Number.isInteger(deltaConfig.thermal_rf_offset_c) ? deltaConfig.thermal_rf_offset_c : 0));
      const effChargeMax = Math.max(0, Math.min(10, Number.isInteger(th.charge_limit_max) ? th.charge_limit_max : 10));
      const desiredCharge = Math.max(0, Math.min(10, Number.isInteger(deltaConfig.thermal_charge_limit) ? deltaConfig.thermal_charge_limit : 0));
      const profile = ["cool", "stock", "performance", "custom"].includes(deltaConfig.thermal_profile)
        ? deltaConfig.thermal_profile
        : "stock";

      th.profile = profile;
      th.cpu_trip_c = cpuTrip;
      th.battery_trip_c = batTrip;
      th.rf_offset_c = th.rf_writable ? rfOffset : 0;
      th.charge_limit = desiredCharge;
      th.charge_limit_max = effChargeMax;
      th.is_relaxed = Boolean(
        th.available && (
          profile === "performance" ||
          cpuTrip > (th.cpu_default_trip_c || 75) ||
          batTrip > (th.battery_default_trip_c || 44) ||
          th.rf_offset_c > 0
        )
      );

      if (!th.available) {
        th.cpu_guard_active = false;
        th.charge_state = "unavailable";
        th.charge_limit_cur = 0;
        th.any_throttled = false;
        return;
      }

      const actualBypass = typeof thermalActualBypassOverride === "boolean"
        ? thermalActualBypassOverride
        : Boolean(snap.device.direct_power_supply && snap.device.charger_connect);

      if (th.suspended) {
        th.pa_trip_live_c = Array.isArray(th.pa_trip_base_c) ? th.pa_trip_base_c.slice() : [];
        th.chassis_trip_live_c = Array.isArray(th.chassis_trip_base_c) ? th.chassis_trip_base_c.slice() : [];
        if (!th.charge_limit_known) {
          th.charge_state = "unavailable";
          th.charge_limit_cur = 0;
        } else if (thermalChargeDegraded || thermalHwLiveChargeLimit > effChargeMax || thermalHwLiveChargeLimit < 0) {
          th.charge_state = "degraded";
          th.degraded = true;
        } else if (actualBypass) {
          th.charge_state = "direct_bypass";
          th.charge_limit_cur = 0;
        } else {
          th.charge_state = "stock";
          th.charge_limit_cur = Math.max(0, Math.min(thermalHwLiveChargeLimit, effChargeMax));
        }
      } else {
        if (th.rf_writable) {
          th.pa_trip_live_c = computeTripChainLive(th.pa_trip_base_c, th.rf_offset_c);
          th.chassis_trip_live_c = computeTripChainLive(th.chassis_trip_base_c, th.rf_offset_c);
        } else {
          th.pa_trip_live_c = Array.isArray(th.pa_trip_base_c) ? th.pa_trip_base_c.slice() : [];
          th.chassis_trip_live_c = Array.isArray(th.chassis_trip_base_c) ? th.chassis_trip_base_c.slice() : [];
        }

        if (!th.charge_limit_known) {
          th.charge_state = "unavailable";
          th.charge_limit_cur = 0;
        } else if (thermalChargeDegraded || thermalHwLiveChargeLimit > effChargeMax || thermalHwLiveChargeLimit < 0) {
          th.charge_state = "degraded";
          th.degraded = true;
        } else if (actualBypass) {
          th.charge_state = "direct_bypass";
          th.charge_limit_cur = 0;
        } else if (desiredCharge > 0) {
          const applied = Math.min(desiredCharge, effChargeMax);
          th.charge_state = "limited";
          th.charge_limit_cur = Math.max(applied, Math.min(thermalHwLiveChargeLimit, effChargeMax));
        } else {
          th.charge_state = "stock";
          th.charge_limit_cur = Math.max(0, Math.min(thermalHwLiveChargeLimit, effChargeMax));
        }
      }

      snap.device.rf_throttle_known = Boolean(th.rf_throttle_known);
      snap.device.rf_throttled = Boolean(th.rf_throttle_known && th.rf_throttled);

      if (!th.hw_critical_known) {
        th.hw_critical_locked = false;
        th.hw_critical_c = 0;
      }

      const cf = snap.device.cpu_freq;
      if (cf && typeof cf === "object") {
        cf.thermal_cpu_trip_c = cpuTrip;
        cf.thermal_battery_trip_c = batTrip;
        th.cpu_guard_active = Boolean(cf.thermal_guard_active);
      }
      recomputeThermalAnyThrottled(th);
    }

    function computePowersaveCapKhz(availList) {
      if (!Array.isArray(availList) || availList.length === 0) return 0;
      const hwMin = availList[0];
      const hwMax = availList[availList.length - 1];
      const threshold = hwMin + Math.floor(((hwMax - hwMin) * 55) / 100);
      let cap = hwMin;
      for (const f of availList) {
        if (f <= threshold) cap = f;
      }
      return cap;
    }

    function syncCpuFreqRuntime() {
      const cf = snap.device && snap.device.cpu_freq;
      if (!cf || typeof cf !== "object") return;

      cf.mode = deltaConfig.cpu_mode;
      cf.ac_only = Boolean(deltaConfig.cpu_ac_only);
      cf.min_khz = deltaConfig.cpu_min_khz;
      cf.max_khz = deltaConfig.cpu_max_khz;

      const cpuTemp = Number.isFinite(Number(snap.device.cpu_temp_c))
        ? Number(snap.device.cpu_temp_c)
        : cf.thermal_cpu_c;
      const batTemp = Number.isFinite(Number(snap.device.battery_temp_c))
        ? Number(snap.device.battery_temp_c)
        : cf.thermal_battery_c;
      cf.thermal_cpu_c = cpuTemp;
      cf.thermal_battery_c = batTemp;
      const cpuTrip = Number.isInteger(deltaConfig.thermal_cpu_trip_c)
        ? deltaConfig.thermal_cpu_trip_c
        : (Number.isInteger(cf.thermal_cpu_trip_c) ? cf.thermal_cpu_trip_c : 75);
      const batTrip = Number.isInteger(deltaConfig.thermal_battery_trip_c)
        ? deltaConfig.thermal_battery_trip_c
        : (Number.isInteger(cf.thermal_battery_trip_c) ? cf.thermal_battery_trip_c : 44);
      cf.thermal_cpu_trip_c = cpuTrip;
      cf.thermal_battery_trip_c = batTrip;
      const cpuHyst = (snap.device.thermal && Number.isInteger(snap.device.thermal.cpu_hyst_c))
        ? snap.device.thermal.cpu_hyst_c : 7;
      const batHyst = (snap.device.thermal && Number.isInteger(snap.device.thermal.battery_hyst_c))
        ? snap.device.thermal.battery_hyst_c : 3;

      if (cpuTemp >= cpuTrip || batTemp >= batTrip) {
        cf.thermal_guard_active = true;
      } else if (cf.thermal_guard_active && cpuTemp <= (cpuTrip - cpuHyst) && batTemp <= (batTrip - batHyst)) {
        cf.thermal_guard_active = false;
      }
      if (snap.device.thermal && typeof snap.device.thermal === "object") {
        snap.device.thermal.cpu_guard_active = Boolean(snap.device.thermal.available && cf.thermal_guard_active);
        recomputeThermalAnyThrottled(snap.device.thermal);
      }

      const availList = Array.isArray(cf.available_khz)
        ? cf.available_khz.filter((n) => Number.isInteger(n) && n > 0)
        : [];

      if (!cf.available || availList.length === 0) {
        cf.available = false;
        cf.boost_active = false;
        cf.effective_reason = "unavailable";
        cf.degraded = true;
        if (snap.network) {
          snap.network.cpu_boost_on_sw = Boolean(deltaConfig.net_opt_cpu_boost);
          snap.network.cpu_boost_active = false;
        }
        return;
      }

      const hwMin = availList[0];
      const hwMax = availList[availList.length - 1];
      const psCap = computePowersaveCapKhz(availList);
      cf.hw_min_khz = hwMin;
      cf.hw_max_khz = hwMax;
      cf.powersave_cap_khz = psCap;

      let effMin = cf.min_khz ? cf.min_khz : hwMin;
      let effMax = cf.max_khz ? cf.max_khz : hwMax;
      if (effMin > effMax) effMin = effMax;

      const govs = Array.isArray(cf.available_governors) ? cf.available_governors : ["schedutil", "performance"];
      const hasPerfGov = govs.includes("performance");
      const chargerConnected = Boolean(snap.device.charger_connect);
      const swShapingActive = Boolean(snap.network && snap.network.shaping_active);

      let targetGov = "schedutil";
      let targetMin = effMin;
      let targetMax = effMax;
      let boostActive = false;
      let reason = "idle_dynamic";

      if (cf.thermal_guard_active) {
        targetGov = "schedutil";
        targetMin = hwMin;
        targetMax = cf.mode === "powersave" ? Math.min(effMax, psCap) : effMax;
        boostActive = false;
        reason = "thermal_guard";
      } else if (cf.mode === "performance" && cf.ac_only && !chargerConnected) {
        targetGov = "schedutil";
        targetMin = effMin;
        targetMax = effMax;
        boostActive = false;
        reason = "battery_fallback";
      } else if (cf.mode === "performance") {
        targetGov = hasPerfGov ? "performance" : "schedutil";
        targetMin = hasPerfGov ? (cf.min_khz ? effMin : effMax) : effMax;
        targetMax = effMax;
        boostActive = true;
        reason = "performance";
      } else if (cf.mode === "auto" && swShapingActive && deltaConfig.net_opt_cpu_boost) {
        targetGov = hasPerfGov ? "performance" : "schedutil";
        targetMin = hasPerfGov ? (cf.min_khz ? effMin : effMax) : effMax;
        targetMax = effMax;
        boostActive = true;
        reason = "sw_net_boost";
      } else if (cf.mode === "auto") {
        targetGov = "schedutil";
        targetMin = effMin;
        targetMax = effMax;
        boostActive = false;
        reason = "idle_dynamic";
      } else if (cf.mode === "balanced") {
        targetGov = "schedutil";
        targetMin = effMin;
        targetMax = effMax;
        boostActive = false;
        reason = "balanced";
      } else if (cf.mode === "powersave") {
        const cap = cf.max_khz ? cf.max_khz : psCap;
        targetGov = "schedutil";
        targetMin = (cf.min_khz && cf.min_khz <= cap) ? cf.min_khz : hwMin;
        targetMax = cap;
        boostActive = false;
        reason = "powersave";
      }

      cf.governor = targetGov;
      cf.cur_min_khz = targetMin;
      cf.cur_max_khz = targetMax;
      cf.cur_khz = boostActive ? targetMax : targetMin;
      cf.boost_active = boostActive;
      cf.effective_reason = reason;
      cf.degraded = false;

      if (snap.network) {
        snap.network.cpu_boost_on_sw = Boolean(deltaConfig.net_opt_cpu_boost);
        snap.network.cpu_boost_active = Boolean(cf.boost_active && cf.effective_reason === "sw_net_boost");
      }
    }

    function syncNetworkRuntime() {
      const net = snap.network;
      net.mode = deltaConfig.net_opt_mode;
      net.dl_shaping = Boolean(deltaConfig.net_opt_dl_shaping);
      net.ul_mbps = deltaConfig.net_opt_ul_mbps;
      net.dl_mbps = deltaConfig.net_opt_dl_mbps;
      net.autorate = Boolean(deltaConfig.net_opt_autorate);
      net.rtt_ms = deltaConfig.net_opt_rtt_ms;
      if (net.reflectors !== deltaConfig.net_opt_reflectors) {
        net.reflectors = deltaConfig.net_opt_reflectors;
        net.probe = { status: "idle", active_reflectors: [], last_probe_ts: 0, loss_pct: 0,
          ipv4_ready: false, ipv6_ready: false, base_rtt_ms: 0, last_rtt_ms: 0, delta_rtt_ms: 0, jitter_ms: 0 };
      }
      net.rps_multicore = Boolean(deltaConfig.net_opt_rps_multicore);
      net.live_ul_mbps = net.ul_mbps;
      net.live_dl_mbps = net.dl_mbps;

      if (scenario === "net_degraded" && net.mode !== "throughput") {
        net.effective_state = "degraded";
        net.data_path = "ipa_hw";
        net.shaping_active = false;
        net.ifb_ul_active = false;
        net.ifb_dl_active = false;
        net.rps_applied = false;
        net.auto_trigger_reason = "degraded";
        net.stock_override_active = false;
      } else if (net.mode === "low_latency") {
        net.effective_state = "sw_shaping";
        net.data_path = net.dl_shaping ? "sw_cake_bidir" : "sw_cake_ul";
        net.shaping_active = true;
        net.ifb_ul_active = true;
        net.ifb_dl_active = net.dl_shaping;
        net.rps_applied = net.rps_multicore;
        net.auto_trigger_reason = "manual";
        net.stock_override_active = true;
      } else if (net.mode === "auto") {
        const congested = scenario === "net_congested";
        if (congested) {
          net.effective_state = "auto_active_sw";
          net.data_path = net.dl_shaping ? "sw_cake_bidir" : "sw_cake_ul";
          net.shaping_active = true;
          net.ifb_ul_active = true;
          net.ifb_dl_active = net.dl_shaping;
          net.rps_applied = net.rps_multicore;
          net.auto_trigger_reason = "congestion_rtt";
        } else {
          net.effective_state = "auto_idle_hw";
          net.data_path = "ipa_hw";
          net.shaping_active = false;
          net.ifb_ul_active = false;
          net.ifb_dl_active = false;
          net.rps_applied = false;
          net.auto_trigger_reason = "idle";
        }
        net.stock_override_active = true;
      } else {
        net.effective_state = "hw_offload";
        net.data_path = "ipa_hw";
        net.shaping_active = false;
        net.ifb_ul_active = false;
        net.ifb_dl_active = false;
        net.rps_applied = false;
        net.auto_trigger_reason = "idle";
        net.stock_override_active = false;
      }

      if (!["weak_signal", "no_sim"].includes(scenario) && snap.overview.wan_connected) {
        if (net.effective_state === "degraded") {
          snap.overview.diagnosis = {
            level: "warn",
            headline: "网络优化暂未生效",
            suggestion: "当前已回退标准硬件转发路径",
          };
        } else if (net.data_path === "sw_cake_ul" || net.data_path === "sw_cake_bidir") {
          snap.overview.diagnosis = {
            level: "ok",
            headline: "网络连接正常",
            suggestion: "低延迟软件队列整形运行中（多核协同）",
          };
        } else {
          snap.overview.diagnosis = {
            level: "ok",
            headline: "网络连接正常",
            suggestion: "双栈硬件加速与原厂通信栈运行稳定",
          };
        }
      }
      syncCpuFreqRuntime();
    }

    const forwardStore = {
      enabled: false,
      type: "webhook",
      url: "",
      secret: "",
      target: "",
      seeded: false,
      last_forwarded_id: 0,
      uncertain_id: 0,
      last_error: "",
    };

    function publicForwardConfig() {
      const maskTail = (s) => (!s ? "" : s.length <= 4 ? "****" : `****${s.slice(-4)}`);
      const maskUrl = (u) => {
        if (!u) return "";
        try {
          const parsed = new URL(u);
          return `${parsed.protocol}//${parsed.host}/****`;
        } catch (_e) {
          return "****";
        }
      };
      return {
        enabled: forwardStore.enabled,
        type: forwardStore.type,
        url_configured: Boolean(forwardStore.url),
        url_masked: maskUrl(forwardStore.url),
        secret_configured: Boolean(forwardStore.secret),
        secret_masked: maskTail(forwardStore.secret),
        target: forwardStore.target,
        seeded: forwardStore.seeded,
        last_forwarded_id: forwardStore.last_forwarded_id,
        uncertain_id: forwardStore.uncertain_id,
        last_error: forwardStore.last_error,
      };
    }

    let smsList = [
      {
        id: 201,
        tag: 1,
        unread: true,
        pdu_segments: 1,
        number: "10659800",
        date: "2026-12-20 09:42:15",
        content: "【安全中心】您的登录验证码为 582914，5 分钟内有效，请勿泄露给他人。",
      },
      {
        id: 200,
        tag: 0,
        unread: false,
        pdu_segments: 1,
        number: "10086",
        date: "2026-12-19 18:20:00",
        content: "尊敬的客户，您本月通用流量已用 43.20 GB，剩余 156.80 GB。",
      },
      {
        id: 199,
        tag: 2,
        unread: false,
        pdu_segments: 1,
        number: "10086",
        date: "2026-12-19 18:19:40",
        content: "CXLL",
      },
    ];

    let archivedSms = [
      {
        id: 188,
        number: "10086",
        date: "2026-12-01 08:05:12",
        content: "本月账单已生成，点击官方渠道查询明细。",
      },
    ];

    let plmnState = {
      scan_gen: 0,
      scan_status: "idle",
      stock_scanning: false,
      can_cancel: false,
      reg_gen: 0,
      reg_status: "idle",
      operators: [
        { plmn: "46000", name: "CMCC", rat: 11, rat_label: "5G", state: "current", selectable: true },
        { plmn: "46000", name: "CMCC", rat: 7, rat_label: "4G", state: "available", selectable: true },
        { plmn: "46001", name: "CUCC", rat: 11, rat_label: "5G", state: "available", selectable: true },
        { plmn: "46011", name: "CTCC", rat: 11, rat_label: "5G", state: "forbidden", selectable: false },
      ],
    };

    const ops = {};
    const opCache = new Map();
    const apnOpRing = new Map();
    const APN_WRITE_CMDS = new Set([
      "cellular.apn_set_mode",
      "cellular.apn_save",
      "cellular.apn_delete",
    ]);
    const APN_OP_RING_MAX = 32;

    function lookupCachedOp(id, cmdName) {
      const entry = apnOpRing.get(id) || opCache.get(id);
      if (!entry) return null;
      if (entry.cmd !== cmdName) {
        return jsonRes(400, {
          ok: false,
          rev: snap.rev,
          state: "failed",
          error: "op_id_reused_mismatch",
          data: {},
        });
      }
      return clone(entry.res);
    }

    function recordCachedOp(id, cmdName, resObj) {
      if (APN_WRITE_CMDS.has(cmdName)) {
        if (!apnOpRing.has(id) && apnOpRing.size >= APN_OP_RING_MAX) {
          const oldestId = apnOpRing.keys().next().value;
          apnOpRing.delete(oldestId);
          delete ops[oldestId];
        }
        apnOpRing.set(id, { cmd: cmdName, res: resObj });
      } else {
        opCache.set(id, { cmd: cmdName, res: resObj });
      }
    }

    const apnUtf8Encoder = new TextEncoder();
    const apnEnv = {
      available: scenario !== "apn_unavailable",
      forceApplyFail: scenario === "apn_apply_failed",
      forceUncertain: scenario === "apn_state_uncertain",
    };

    const apnSlots = {
      1: {
        mode: "auto",
        enabled_manu_id: "manu1",
        next_seq: 2,
        auto_list: [
          {
            profile_id: "auto9000011",
            profile_name: "China Mobile",
            apn: "cmiot",
            pdp_type: 3,
            roaming_pdp_type: 0,
            auth_mode: 0,
            username: "",
            _password: "",
            enabled: true,
          },
          {
            profile_id: "auto9000012",
            profile_name: "China Mobile Net",
            apn: "cmnet",
            pdp_type: 3,
            roaming_pdp_type: 0,
            auth_mode: 0,
            username: "",
            _password: "",
            enabled: false,
          },
        ],
        manu_list: [
          {
            profile_id: "manu1",
            profile_name: "Default",
            apn: "",
            pdp_type: 3,
            roaming_pdp_type: 3,
            auth_mode: 0,
            username: "",
            _password: "",
            enabled: true,
            is_default: true,
          },
        ],
      },
      2: {
        mode: "auto",
        enabled_manu_id: "manu1",
        next_seq: 2,
        auto_list: [],
        manu_list: [
          {
            profile_id: "manu1",
            profile_name: "Default",
            apn: "",
            pdp_type: 3,
            roaming_pdp_type: 3,
            auth_mode: 0,
            username: "",
            _password: "",
            enabled: true,
            is_default: true,
          },
        ],
      },
    };

    function isStrictApnInt(v) {
      return typeof v === "number" && Number.isInteger(v) && !Object.is(v, -0);
    }

    function apnUtf8Len(str) {
      return apnUtf8Encoder.encode(String(str ?? "")).length;
    }

    function hasForbiddenApnChars(str) {
      const s = String(str ?? "");
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        if (c < 0x20 || c === 0x7f) return true;
      }
      return (
        s.includes("'") ||
        s.includes('"') ||
        s.includes("\\") ||
        s.includes(";") ||
        s.includes("--") ||
        s.includes("/*") ||
        s.includes("*/") ||
        s.includes("($)")
      );
    }

    function isValidApnToken(apn) {
      if (typeof apn !== "string") return false;
      const len = apnUtf8Len(apn);
      if (len < 1 || len > 63) return false;
      if (!/^[A-Za-z0-9._-]+$/.test(apn)) return false;
      if (apn.startsWith(".") || apn.endsWith(".") || apn.includes("..")) return false;
      return true;
    }

    function emptyApnActive() {
      return {
        valid: false,
        profile_id: "",
        profile_name: "",
        apn: "",
        pdp_type: 0,
        roaming_pdp_type: 0,
        auth_mode: 0,
        username: "",
        has_password: false,
      };
    }

    function sanitizeApnAutoItem(item) {
      return {
        profile_id: item.profile_id,
        profile_name: item.profile_name,
        apn: item.apn,
        pdp_type: item.pdp_type,
        roaming_pdp_type: item.roaming_pdp_type,
        auth_mode: item.auth_mode,
        username: item.username,
        has_password: Boolean(item._password),
        enabled: Boolean(item.enabled),
      };
    }

    function sanitizeApnManuItem(item, slotSt) {
      return {
        profile_id: item.profile_id,
        profile_name: item.profile_name,
        apn: item.apn,
        pdp_type: item.pdp_type,
        roaming_pdp_type: item.roaming_pdp_type,
        auth_mode: item.auth_mode,
        username: item.username,
        has_password: Boolean(item._password),
        enabled: item.profile_id === slotSt.enabled_manu_id,
        is_default: Boolean(item.is_default),
      };
    }

    function buildApnGetPayload() {
      const sim = snap.cellular.sim || {};
      const curSlot = sim.current_slot === 2 ? 2 : (sim.current_slot === 1 ? 1 : 0);
      const simSwitching = sim.switch_status === "switching";
      const slotSt = apnSlots[curSlot] || apnSlots[1];
      if (!apnEnv.available || (curSlot !== 1 && curSlot !== 2)) {
        return {
          available: false,
          sim_slot: curSlot || 1,
          sim_switching: simSwitching,
          mode: slotSt.mode,
          enabled_manu_id: slotSt.enabled_manu_id,
          max_manual_profiles: 16,
          active: emptyApnActive(),
          auto_list: [],
          manu_list: [],
        };
      }
      let active = emptyApnActive();
      if (sim.sim_state !== "absent") {
        if (slotSt.mode === "manual") {
          const hit = slotSt.manu_list.find((m) => m.profile_id === slotSt.enabled_manu_id);
          if (hit && hit.apn) {
            active = {
              valid: true,
              profile_id: hit.profile_id,
              profile_name: hit.profile_name,
              apn: hit.apn,
              pdp_type: hit.pdp_type,
              roaming_pdp_type: hit.roaming_pdp_type,
              auth_mode: hit.auth_mode,
              username: hit.username,
              has_password: Boolean(hit._password),
            };
          }
        } else {
          const hit = slotSt.auto_list.find((a) => a.enabled) || slotSt.auto_list[0];
          if (hit && hit.apn) {
            active = {
              valid: true,
              profile_id: hit.profile_id,
              profile_name: hit.profile_name,
              apn: hit.apn,
              pdp_type: hit.pdp_type,
              roaming_pdp_type: hit.roaming_pdp_type,
              auth_mode: hit.auth_mode,
              username: hit.username,
              has_password: Boolean(hit._password),
            };
          }
        }
      }
      return {
        available: true,
        sim_slot: curSlot,
        sim_switching: simSwitching,
        mode: slotSt.mode,
        enabled_manu_id: slotSt.enabled_manu_id,
        max_manual_profiles: 16,
        active,
        auto_list: slotSt.auto_list.map(sanitizeApnAutoItem),
        manu_list: slotSt.manu_list.map((m) => sanitizeApnManuItem(m, slotSt)),
      };
    }

    // Apply initial scenario overrides
    if (["5ga_cmcc", "cmcc160", "5g_plus", "us_att", "us_tmo", "us_vzw", "sa_three", "sa_two", "lte_plus", "endc_dual"].includes(scenario)) {
      applyCellularPreset(snap, scenario);
    } else if (scenario === "sms_full") {
      snap.messages.nv_used = 44;
      snap.messages.nv_unread = 3;
      snap.messages.high_water_warn = true;
    } else if (scenario === "stock_web") {
      snap.maintenance.web_mode = "stock";
      snap.maintenance.web_takeover_active = false;
    } else if (scenario === "weak_signal") {
      snap.overview.signal_bars = 1;
      snap.overview.rsrp = -116;
      snap.overview.rsrq = -17;
      snap.overview.sinr = "-2.0";
      snap.overview.diagnosis = {
        level: "warn",
        headline: "蜂窝信号偏弱",
        suggestion: "建议靠近窗边或使用蜂窝锁频稳网",
      };
    } else if (scenario === "no_sim") {
      snap.overview.network_type = "No SIM";
      snap.overview.rat_display = "No SIM";
      snap.overview.signal_bars = 0;
      snap.overview.wan_connected = false;
      snap.overview.dl_bps = 0;
      snap.overview.ul_bps = 0;
      snap.cellular.sim.sim_state = "absent";
      snap.cellular.radio.carriers = [];
      snap.overview.diagnosis = {
        level: "danger",
        headline: "未检测到可用 SIM 卡",
        suggestion: "请检查 SIM 卡槽或切换卡槽",
      };
    } else if (scenario === "net_degraded") {
      deltaConfig.net_opt_mode = "low_latency";
      syncNetworkRuntime();
    } else if (scenario === "cpu_unavailable") {
      snap.device.cpu_freq.available = false;
      snap.device.cpu_freq.available_khz = [];
      syncThermalRuntime();
      syncCpuFreqRuntime();
    } else if (scenario === "thermal_unavailable") {
      snap.device.thermal.available = false;
      syncThermalRuntime();
      syncCpuFreqRuntime();
    } else {
      syncThermalRuntime();
      syncCpuFreqRuntime();
    }

    function jsonRes(status, body) {
      return { status, ok: status >= 200 && status < 300, body: clone(body) };
    }

    function bumpRev() {
      snap.rev += 1;
      snap.maintenance.config_layer.rev = snap.rev;
    }

    function checkAuth(method, headers) {
      if (!authed) return { ok: false, res: jsonRes(401, { ok: false, error: "unauthorized" }) };
      const authHdr = (headers && (headers.Authorization || headers.authorization)) || "";
      if (authTransport === "memory_token") {
        if (authHdr !== `PinnToken ${sessionToken}.${csrfToken}`) {
          return { ok: false, res: jsonRes(401, { ok: false, error: "invalid_token" }) };
        }
      } else if (method !== "GET" && method !== "HEAD") {
        if (authHdr !== `PinnCsrf ${csrfToken}`) {
          return { ok: false, res: jsonRes(403, { ok: false, error: "csrf_required" }) };
        }
      }
      return { ok: true };
    }

    const archives = new Map();

    // Single-member tar for the preview. Hash the same gzip bytes that the user downloads.
    async function mockArchive(l1) {
      const encoder = new TextEncoder();
      const payload = encoder.encode(JSON.stringify(l1));
      const header = new Uint8Array(512);
      const write = (offset, value) => header.set(encoder.encode(value), offset);
      write(0, "01_l1_snapshot.json");
      write(100, "0000600");
      write(124, payload.length.toString(8).padStart(11, "0"));
      write(148, "        0");
      write(148, header.reduce((a, b) => a + b, 0).toString(8).padStart(6, "0") + "\0 ");
      const pad = new Uint8Array(1024 + (512 - payload.length % 512) % 512);
      const tar = new Blob([header, payload, pad]);
      return new Response(tar.stream().pipeThrough(new CompressionStream("gzip"))).blob();
    }

    async function handleRpc(req) {
      const cmd = String(req.cmd || "");
      const opId = String(req.id || "");
      const params = (req.params && typeof req.params === "object") ? req.params : {};

      if (forceOffline) {
        return jsonRes(503, { ok: false, error: "agent_unavailable" });
      }
      if (forceError && cmd !== "snapshot.get") {
        return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "mock_injected_error", data: {} });
      }
      if (!ALL_53_WEB_CMDS.includes(cmd)) {
        return jsonRes(403, { ok: false, rev: snap.rev, state: "failed", error: "method_not_allowed", data: {} });
      }

      // Read-only RPCs
      if (cmd === "ping") return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { pong: true } });
      if (cmd === "capabilities.get") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { role: "web", commands: ALL_53_WEB_CMDS } });
      }
      if (cmd === "snapshot.get") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: snap });
      }
      if (cmd === "config.get") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { delta: deltaConfig, rev: snap.rev } });
      }
      if (cmd === "doctor") {
        const checks = {
          ubus_reachable: true,
          barrier_16_synced: Boolean(snap.maintenance.barrier && snap.maintenance.barrier.synced),
          bootctl_status_ok: Boolean(snap.maintenance.bootctl_ok),
          rescue_ssh_2222_ok: Boolean(snap.maintenance.rescue_active),
          wms_ready: Boolean(snap.messages.wms_ready),
          flash_protect_open: Boolean(snap.maintenance.flash_protect_open),
          config_store_ready: true,
          has_paused_conflict: Boolean(snap.wifi.country_paused_conflict),
        };
        const healthy = checks.ubus_reachable && checks.barrier_16_synced &&
          checks.bootctl_status_ok && checks.rescue_ssh_2222_ok && checks.config_store_ready;
        return jsonRes(healthy ? 200 : 400, {
          ok: healthy,
          rev: snap.rev,
          state: healthy ? "confirmed" : "failed",
          error: healthy ? "" : "doctor_check_failed",
          data: {
            healthy,
            rev: snap.rev,
            config_gen: snap.config_gen,
            checks,
            slot: {
              current: snap.maintenance.current_slot,
              selected: snap.maintenance.selected_slot,
              protected: snap.maintenance.protected_slot,
              candidate: snap.maintenance.candidate_slot,
              trial_boot: snap.maintenance.trial_boot,
              failed_attempts: snap.maintenance.failed_attempts,
              max_attempts: snap.maintenance.max_attempts,
            },
          },
        });
      }
      if (cmd === "op.status") {
        const rec = ops[String(params.op_id || "")];
        if (!rec) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "op_not_found", data: {} });
        if (rec.state === "verifying") {
          rec.state = "confirmed";
          bumpRev();
          rec.rev = snap.rev;
          snap.cellular.sim.switch_status = "idle";
        }
        return jsonRes(200, { ok: true, rev: snap.rev, state: rec.state, error: "", data: rec });
      }
      if (cmd === "screen.get_pin") {
        if (Object.keys(params).length) return jsonRes(400, { ok: false, error: "invalid_params", data: {} });
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: {
          enabled: snap.device.screen_pin_enabled, configured: snap.device.screen_pin_configured,
          pin: snap.device.screen_pin_configured ? screenPinValue : "", gen: snap.device.screen_pin_gen,
        } });
      }
      if (cmd === "wifi.get_qr") {
        const band = String(params.band || "5g");
        const isGuest = band.startsWith("guest_");
        const ssid = band === "2g" ? snap.wifi.band_2g.ssid
          : band === "5g" ? snap.wifi.band_5g.ssid
          : band === "guest_2g" ? snap.wifi.guest.ssid_2g
          : snap.wifi.guest.ssid_5g;
        const key = qrSecrets[band] || "";
        const authType = key ? "WPA" : "nopass";
        const hidden = band === "2g" ? snap.wifi.band_2g.hidden : band === "5g" ? snap.wifi.band_5g.hidden : false;
        const payload = authType === "nopass"
          ? `WIFI:T:nopass;S:${ssid};H:${hidden};;`
          : `WIFI:T:WPA;S:${ssid};P:${key};H:${hidden};;`;
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: { band, ssid, auth_type: authType, encryption: isGuest && !key ? "none" : "sae-mixed", hidden, key, payload },
        });
      }
      if (cmd === "cellular.get_identity") {
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: {
            imei: "860000000000018",
            imei2: "860000000000026",
            imsi: "460000000010248",
            iccid: "89860000000000000021",
            msisdn: "+86 13800007421",
          },
        });
      }
      if (cmd === "cellular.apn_get") {
        if (Array.isArray(params) || ("params" in req && params !== req.params) || Object.keys(params).length > 0) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: buildApnGetPayload(),
        });
      }
      if (cmd === "cellular.plmn_status") {
        if (plmnState.scan_status === "scanning") {
          plmnState.scan_status = "done";
          plmnState.stock_scanning = false;
        }
        if (plmnState.reg_status === "registering") {
          plmnState.reg_status = "success";
        }
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: {
            ...plmnState,
            net_select_mode: snap.cellular.radio.net_select_mode,
            net_select: snap.cellular.radio.net_select,
            connect_mode: snap.cellular.pdu.connect_mode,
            connect_status: snap.cellular.pdu.connect_status,
            data_enable: snap.cellular.pdu.data_enable,
          },
        });
      }
      if (cmd === "sms.list") {
        const estPdu = scenario === "sms_full" ? 44 : smsList.reduce((a, m) => a + (m.pdu_segments || 1), 0);
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: {
            count: smsList.length,
            est_pdu_used: estPdu,
            pdu_limit: 50,
            high_water_warn: estPdu >= 35,
            messages: smsList,
          },
        });
      }
      if (cmd === "sms.archive_list") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { count: archivedSms.length, messages: archivedSms } });
      }
      if (cmd === "sms.get_forward_config") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: publicForwardConfig() });
      }
      if (cmd === "sms.test_forward") {
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { delivered: true } });
      }
      if (cmd === "network.probe_now") {
        if (Array.isArray(params) || ("params" in req && params !== req.params) || Object.keys(params).length > 0) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const nowSec = Math.max(1, Math.floor(Date.now() / 1000));
        if (!snap.overview.wan_connected) {
          snap.network.probe = {
            status: "unavailable",
            base_rtt_ms: 0,
            last_rtt_ms: 0,
            delta_rtt_ms: 0,
            jitter_ms: 0,
            loss_pct: 0,
            last_probe_ts: nowSec,
            active_reflectors: [],
            ipv4_ready: false,
            ipv6_ready: false,
          };
          return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { network: snap.network } });
        }
        probeSeq += 1;
        const v4Ready = Boolean(snap.overview.ipv4_connected);
        const v6Ready = Boolean(snap.overview.ipv6_connected);
        const pdu = snap.cellular.pdu;
        const ready = ip => ip && (ip.includes(":") ? v6Ready : v4Ready);
        const targets = new Set([...snap.network.reflectors.split(","), pdu.ipv4_dns1, pdu.ipv4_dns2,
          pdu.ipv6_dns1, pdu.ipv6_dns2].filter(ready));
        if (targets.size < 2) {
          ["1.1.1.1", "2606:4700:4700::1111", "223.5.5.5", "2400:3200::1", "9.9.9.9", "119.29.29.29"]
            .filter(ready).forEach(ip => { if (targets.size < 2) targets.add(ip); });
        }
        const reflectors = [...targets].slice(0, 4);
        const baseRtt = 26;
        const deltaRtt = snap.network.shaping_active ? 3 : (4 + (probeSeq % 3));
        snap.network.probe = {
          status: (v4Ready || v6Ready) ? "ready" : "unavailable",
          base_rtt_ms: baseRtt,
          last_rtt_ms: baseRtt + deltaRtt,
          delta_rtt_ms: deltaRtt,
          jitter_ms: snap.network.shaping_active ? 2 : 5,
          loss_pct: 0,
          last_probe_ts: nowSec,
          active_reflectors: reflectors,
          ipv4_ready: reflectors.some(ip => !ip.includes(":")),
          ipv6_ready: reflectors.some(ip => ip.includes(":")),
        };
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { network: snap.network } });
      }
      if (cmd === "maintenance.get_changelog") {
        return jsonRes(200, {
          ok: true,
          rev: snap.rev,
          state: "confirmed",
          error: "",
          data: {
            version: snap.maintenance.release_version,
            entries: [
              {
                version: "0.1.0-pre.2",
                date: "2026-12-20",
                zh: ["新增 独立认证 HTTPS Web 控制台与液态玻璃主题系统", "新增 运行态官方入口接管切换 (web_mode)", "完善 M2.5-C 5GA/5G+ 运营商制式与全量 53 项控制能力"],
                en: ["Added independent authenticated HTTPS Liquid Glass console", "Added reversible official entrypoint takeover (web_mode)", "Full M2.5-C 5GA/5G+ semantics & 53 web capabilities"],
              },
              {
                version: "0.1.0-pre.1",
                date: "2026-12-19",
                zh: ["新增 关于 PINN、离线更新日志与 6 态检查更新", "新增 稳网诊断 QCI / 5QI 与签约速率 AMBR"],
                en: ["Added About PINN, offline changelog & 6-state update check", "Added QCI / 5QI & subscribed AMBR diagnostics"],
              },
            ],
          },
        });
      }
      if (cmd === "maintenance.check_update") {
        if (!snap.overview.wan_connected) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "offline", data: { ota_install_supported: true, installer_required: false, plaintext_size: 0 } });
        }
        if (scenario === "ota_key_missing") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "device_key_missing", data: { ota_install_supported: true } });
        }
        const upd = {
          status: "update_available",
          latest_version: "0.1.0-pre.3",
          channel: snap.maintenance.release_channel,
          checked_at: Math.floor(Date.now() / 1000),
          ota_install_supported: true,
          installer_required: false,
          plaintext_size: 8388608,
          notes_zh: ["优化 液态玻璃折射性能与移动端抽屉动画", "增强 L2 离线诊断包归档下载"],
          notes_en: ["Refined Liquid Glass refraction & mobile drawer motion", "Enhanced L2 diagnostic archive download"],
        };
        snap.maintenance.update_cache = upd;
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: upd });
      }
      if (cmd === "maintenance.ota_status") {
        if (Array.isArray(params) || ("params" in req && params !== req.params) || Object.keys(params).length > 0) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const ota = snap.maintenance.ota;
        if (ota.state === "running") {
          const step = OTA_PROGRESS_STEPS[Math.min(otaStep, OTA_PROGRESS_STEPS.length - 1)];
          otaStep += 1;
          ota.stage = step.stage;
          ota.percent = step.percent;
          ota.bytes_done = Math.round((ota.bytes_total || 8388608) * step.frac);
          ota.updated_at = Math.floor(Date.now() / 1000);
          if (step.stage === "staged") {
            ota.state = "staged";
            ota.pending_release = randHex64(777);
            ota.reboot_required = true;
          }
        }
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: clone(ota) });
      }
      if (cmd === "maintenance.export_diag") {
        const { level = "l1", diag_id: id } = params;
        if (Array.isArray(params) || ("params" in req && params !== req.params) ||
            Object.keys(params).some(k => !["level", "diag_id"].includes(k)) ||
            !["l1", "l2", "l2_delete"].includes(level) ||
            ((level === "l2_delete" || "diag_id" in params) &&
              (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,96}$/.test(id)))) {
          return jsonRes(400, { ok: false, error: "invalid_params", state: "failed", rev: snap.rev, data: {} });
        }
        for (const [key, item] of archives) if (item.expires <= Date.now()) archives.delete(key);
        const { web_mode, web_running, web_takeover_active } = snap.maintenance;
        const l1 = {
          schema_version: 1, rev: snap.rev, config_gen: snap.config_gen ?? 1,
          uptime_sec: snap.overview.uptime_sec ?? 0, health: { ubus_ok: true, bootctl_ok: true },
          slot: { current: snap.maintenance.current_slot, trial: snap.maintenance.trial_boot },
          radio_summary: {}, power_thermal: {}, config_delta: clone(deltaConfig),
          ipa_tethering_excerpt: "", recent_ops: [],
          ramdump: { present: false, count: 0, latest: "" },
          thermal_throttle: { pa_nr_cur: 0, pa_nr_max: 4, modem_pa_cur: 0, modem_pa_max: 4, throttled: false },
          web_status: { web_mode, web_running, web_takeover_active },
        };
        let data = l1;
        if (level === "l2_delete") data = { level, diag_id: id, deleted: archives.delete(id) };
        if (level === "l2") {
          const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
          const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-");
          const diag_id = "pinn-diag-" + stamp + "-" + hex(crypto.getRandomValues(new Uint8Array(4)));
          const blob = await mockArchive(l1);
          const sha256 = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())));
          archives.set(diag_id, { blob, expires: Date.now() + 1800000 });
          if (archives.size > 3) archives.delete(archives.keys().next().value);
          data = { level, diag_id, filename: diag_id + ".tar.gz", size_bytes: blob.size,
            sha256, ttl_sec: 1800, redacted: true, l1 };
        }
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data });
      }

      // Mutating RPCs: require id + expected_rev
      if (!opId) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "missing_op_id", data: {} });
      const cachedReplay = lookupCachedOp(opId, cmd);
      if (cachedReplay) return cachedReplay;

      if (forceConflictNext || typeof req.expected_rev !== "number" || req.expected_rev !== snap.rev) {
        if (forceConflictNext) {
          forceConflictNext = false;
          bumpRev();
        }
        return jsonRes(409, { ok: false, rev: snap.rev, state: "conflict", error: "rev_mismatch", data: snap });
      }

      let customData = null;
      let nextState = "confirmed";

      if (cmd === "wifi.set_basic") {
        const wf = snap.wifi;
        const mirrorEdits = wf.lbd_enabled && (!("lbd_enabled" in params) || params.lbd_enabled === true);
        const shared = ["ssid", "encryption", "hidden", "key"];
        const bands = ["2g", "5g"];
        const readBand = id => {
          const {ssid, encryption, hidden} = wf["band_" + id];
          return {ssid, encryption, hidden, key: qrSecrets[id]};
        };
        const applyBand = (id, fields) => {
          const {key, ...visible} = fields;
          Object.assign(wf["band_" + id], visible);
          qrSecrets[id] = key;
        };
        if (typeof params.lbd_enabled === "boolean" && params.lbd_enabled !== wf.lbd_enabled) {
          wf.lbd_enabled = params.lbd_enabled;
          const low = wf.band_2g, high = wf.band_5g;
          if (wf.lbd_enabled) {
            lbdBackup = bands.map(readBand);
            const preferHigh = low.hidden !== high.hidden ? low.hidden : high.ssid.endsWith("_5G");
            const useHigh = !low.ssid || (high.enabled && high.ssid && (!low.enabled || preferHigh));
            const masterOn = typeof params.wifi_onoff === "boolean" ? params.wifi_onoff : wf.wifi_onoff;
            const source = {...lbdBackup[useHigh ? 1 : 0]};
            source.hidden = low.enabled || high.enabled
              ? (!low.enabled || low.hidden) && (!high.enabled || high.hidden)
              : low.hidden && high.hidden;
            if (useHigh && source.ssid.length > 3) source.ssid = source.ssid.replace(/_5G$/, "");
            for (const id of bands) {
              applyBand(id, source);
              if (masterOn) wf["band_" + id].enabled = true;
            }
          } else if (lbdBackup) {
            bands.forEach((id, i) => applyBand(id, lbdBackup[i]));
            lbdBackup = null;
          } else {
            if (high.ssid === low.ssid && !high.ssid.endsWith("_5G")) high.ssid += "_5G";
            if (low.hidden !== high.hidden) low.hidden = high.hidden = false;
          }
        }
        for (const id of bands) {
          const fields = readBand(id);
          for (const field of shared) {
            const own = field + "_" + id;
            const other = field + (id === "2g" ? "_5g" : "_2g");
            const mirror = mirrorEdits && !(own in params);
            const value = params[mirror ? other : own];
            if (typeof value === (field === "hidden" ? "boolean" : "string")) fields[field] = value;
          }
          applyBand(id, fields);
        }
        if (typeof params.wifi_onoff === "boolean") wf.wifi_onoff = params.wifi_onoff;
        if (typeof params.enabled_2g === "boolean") wf.band_2g.enabled = params.enabled_2g;
        if (typeof params.enabled_5g === "boolean") wf.band_5g.enabled = params.enabled_5g;
        if (typeof params.guest_enabled === "boolean") {
          wf.guest.enabled_2g = params.guest_enabled;
          wf.guest.enabled_5g = params.guest_enabled;
        }
        if (typeof params.guest_enabled_2g === "boolean") wf.guest.enabled_2g = params.guest_enabled_2g;
        if (typeof params.guest_enabled_5g === "boolean") wf.guest.enabled_5g = params.guest_enabled_5g;
        if (typeof params.guest_isolate === "boolean") wf.guest.isolate = params.guest_isolate;
        if (typeof params.guest_ssid_2g === "string") wf.guest.ssid_2g = params.guest_ssid_2g;
        if (typeof params.guest_ssid_5g === "string") wf.guest.ssid_5g = params.guest_ssid_5g;
        if (typeof params.guest_key_2g === "string") qrSecrets.guest_2g = params.guest_key_2g;
        if (typeof params.guest_key_5g === "string") qrSecrets.guest_5g = params.guest_key_5g;
        if (typeof params.txpower_2g_pct === "number") wf.band_2g.txpower_pct = params.txpower_2g_pct;
        if (typeof params.txpower_5g_pct === "number") wf.band_5g.txpower_pct = params.txpower_5g_pct;
        if (typeof params.channel_2g === "string") {
          wf.band_2g.channel_cfg = params.channel_2g;
          if (params.channel_2g !== "auto" && params.channel_2g !== "0") wf.band_2g.channel_live = Number(params.channel_2g);
        }
        if (typeof params.channel_5g === "string") {
          wf.band_5g.channel_cfg = params.channel_5g;
          if (params.channel_5g !== "auto" && params.channel_5g !== "0") wf.band_5g.channel_live = Number(params.channel_5g);
        }
        if (typeof params.htmode_2g === "string") wf.band_2g.htmode_cfg = params.htmode_2g;
        if (typeof params.htmode_5g === "string") wf.band_5g.htmode_cfg = params.htmode_5g;
      } else if (cmd === "wifi.set_nfc") {
        snap.wifi.nfc_enabled = Boolean(params.enable);
      } else if (cmd === "wifi.set_sleep") {
        if (Object.keys(params).length !== 1 || ![-1, 5, 10, 20, 30, 60, 120].includes(params.minutes)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_sleep_params", data: {} });
        }
        snap.wifi.auto_sleep_known = true;
        snap.wifi.auto_sleep_min = params.minutes;
      } else if (cmd === "wifi.set_country") {
        const cc = String(params.country || "CN").toUpperCase();
        snap.wifi.country_cfg = cc;
        snap.wifi.regdom_country = cc;
        snap.wifi.country_override = cc;
        snap.wifi.country_paused_conflict = false;
        deltaConfig.wifi_country_override = cc;
      } else if (cmd === "wifi.apply_enhancements") {
        syncWifiRuntime();
      } else if (cmd === "config.set_delta") {
        const forbiddenThermalDeltaKeys = [
          "thermal_profile",
          "thermal_cpu_trip_c",
          "thermal_battery_trip_c",
          "thermal_rf_offset_c",
          "thermal_charge_limit",
        ];
        if (forbiddenThermalDeltaKeys.some((k) => k in params)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if ("wifi_fq_codel" in params && typeof params.wifi_fq_codel !== "boolean")
          return jsonRes(400, { ok: false, error: "invalid_wifi_fq_codel" });
        if ("wifi_power_save_off" in params && typeof params.wifi_power_save_off !== "boolean")
          return jsonRes(400, { ok: false, error: "invalid_wifi_power_save_off" });
        for (const k of Object.keys(deltaConfig)) if (k in params) deltaConfig[k] = params[k];
        if (typeof params.sms_archive_enabled === "boolean") snap.messages.archive_enabled = params.sms_archive_enabled;
        if (typeof params.sms_warn_pct === "number") snap.messages.warn_threshold_pct = params.sms_warn_pct;
        syncWifiRuntime();
        syncThermalRuntime();
        syncNetworkRuntime();
        if (params.clear_country_conflict) snap.wifi.country_paused_conflict = false;
        customData = { delta: deltaConfig };
      } else if (cmd === "cellular.set_data") {
        if (typeof params.enable === "boolean") {
          snap.cellular.pdu.data_enable = params.enable;
          snap.overview.wan_connected = params.enable;
          snap.cellular.pdu.connect_status = params.enable ? "ipv4_ipv6_connected" : "disconnected";
        }
        if (typeof params.roam_enable === "boolean") snap.cellular.pdu.roam_enable = params.roam_enable;
        if (typeof params.connect_mode === "number") snap.cellular.pdu.connect_mode = params.connect_mode;
      } else if (cmd === "cellular.set_rat") {
        snap.cellular.radio.net_select = String(params.net_select || "WL_AND_5G");
      } else if (cmd === "cellular.set_band_lock") {
        if (params.nr_sa_bands) snap.cellular.locks.nr_sa_band_lock = String(params.nr_sa_bands);
        if (params.nr_nsa_bands) snap.cellular.locks.nr_nsa_band_lock = String(params.nr_nsa_bands);
        if (params.lte_bands) snap.cellular.locks.lte_band = String(params.lte_bands);
      } else if (cmd === "cellular.set_cell_lock") {
        if (params.rat === "NR") snap.cellular.locks.lock_nr_cell = `${params.pci},${params.arfcn},${params.band}`;
        else snap.cellular.locks.lock_lte_cell = `${params.pci},${params.arfcn}`;
      } else if (cmd === "cellular.reset_locks") {
        snap.cellular.locks.nr_sa_band_lock = CellMeta.NR_BANDS.join(",");
        snap.cellular.locks.nr_nsa_band_lock = CellMeta.NR_BANDS.join(",");
        snap.cellular.locks.lte_band = CellMeta.LTE_BANDS.join(",");
        if (params.scope !== "band") {
          snap.cellular.locks.lock_nr_cell = "";
          snap.cellular.locks.lock_lte_cell = "0,0";
        }
      } else if (cmd === "cellular.plmn_scan") {
        plmnState.scan_gen += 1;
        plmnState.scan_status = "scanning";
        plmnState.stock_scanning = true;
        customData = { scan_gen: plmnState.scan_gen, scan_status: "scanning", can_cancel: false };
      } else if (cmd === "cellular.plmn_select") {
        if (params.mode === "auto") {
          snap.cellular.radio.net_select_mode = "auto_select";
          plmnState.reg_status = "idle";
          customData = { mode: "auto", net_select: snap.cellular.radio.net_select };
        } else {
          snap.cellular.radio.net_select_mode = "manual_select";
          plmnState.reg_gen += 1;
          plmnState.reg_status = "registering";
          customData = { mode: "manual", plmn: params.plmn, rat: params.rat, reg_gen: plmnState.reg_gen, reg_status: "registering" };
        }
      } else if (cmd === "cellular.switch_sim") {
        snap.cellular.sim.current_slot = Number(params.slot) === 2 ? 2 : 1;
        snap.cellular.sim.switch_status = "switching";
        nextState = "verifying";
      } else if (cmd === "cellular.apn_set_mode" || cmd === "cellular.apn_save" || cmd === "cellular.apn_delete") {
        if (Array.isArray(params) || ("params" in req && params !== req.params)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const failApnOp = (error, advanceRev) => {
          if (advanceRev) bumpRev();
          const failRec = { op_id: opId, cmd, state: "failed", rev: snap.rev, error };
          ops[opId] = failRec;
          const failOut = jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error, data: {} });
          recordCachedOp(opId, cmd, failOut);
          return clone(failOut);
        };

        if (cmd === "cellular.apn_set_mode") {
          const allowed = new Set(["expected_sim_slot", "mode", "profile_id"]);
          const keys = Object.keys(params);
          if (
            keys.some((k) => !allowed.has(k)) ||
            !isStrictApnInt(params.expected_sim_slot) ||
            typeof params.mode !== "string" ||
            ("profile_id" in params && typeof params.profile_id !== "string")
          ) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
          }
          if (snap.cellular.sim.switch_status === "switching") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "sim_switch_in_progress", data: {} });
          }
          if (params.expected_sim_slot !== 1 && params.expected_sim_slot !== 2) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const curSlot = snap.cellular.sim.current_slot;
          if ((curSlot !== 1 && curSlot !== 2) || curSlot !== params.expected_sim_slot) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_slot_mismatch", data: {} });
          }
          if (params.mode !== "auto" && params.mode !== "manual") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const slotSt = apnSlots[curSlot];
          if (params.mode === "auto") {
            if ("profile_id" in params) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            if (!apnEnv.available || apnEnv.forceApplyFail) return failApnOp("apn_apply_failed", false);
            if (apnEnv.forceUncertain) {
              slotSt.mode = "auto";
              return failApnOp("apn_state_uncertain", true);
            }
            slotSt.mode = "auto";
            customData = { mode: "auto", target_profile_id: "", reconnect_expected: true };
          } else {
            let targetPid = slotSt.enabled_manu_id;
            if ("profile_id" in params) {
              if (!/^manu[0-9]{1,16}$/.test(params.profile_id)) {
                return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
              }
              targetPid = params.profile_id;
            } else if (!/^manu[0-9]{1,16}$/.test(targetPid)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_not_found", data: {} });
            }
            const target = slotSt.manu_list.find((m) => m.profile_id === targetPid);
            if (!target) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_not_found", data: {} });
            }
            if (!target.apn || target.apn === "") {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            if (!apnEnv.available || apnEnv.forceApplyFail) return failApnOp("apn_apply_failed", false);
            if (apnEnv.forceUncertain) {
              slotSt.enabled_manu_id = target.profile_id;
              slotSt.manu_list.forEach((m) => { m.enabled = m.profile_id === target.profile_id; });
              return failApnOp("apn_state_uncertain", true);
            }
            slotSt.enabled_manu_id = target.profile_id;
            slotSt.manu_list.forEach((m) => { m.enabled = m.profile_id === target.profile_id; });
            slotSt.mode = "manual";
            if (snap.cellular.qos && snap.cellular.qos.valid) snap.cellular.qos.dnn = target.apn;
            customData = { mode: "manual", target_profile_id: target.profile_id, reconnect_expected: true };
          }
        } else if (cmd === "cellular.apn_save") {
          const allowed = new Set([
            "expected_sim_slot", "profile_id", "profile_name", "apn",
            "pdp_type", "roaming_pdp_type", "auth_mode",
            "username", "password", "keep_password", "clear_password",
          ]);
          const keys = Object.keys(params);
          if (
            keys.some((k) => !allowed.has(k)) ||
            !isStrictApnInt(params.expected_sim_slot) ||
            typeof params.profile_name !== "string" ||
            typeof params.apn !== "string" ||
            !isStrictApnInt(params.pdp_type) ||
            !isStrictApnInt(params.auth_mode) ||
            ("profile_id" in params && typeof params.profile_id !== "string") ||
            ("roaming_pdp_type" in params && !isStrictApnInt(params.roaming_pdp_type)) ||
            ("username" in params && typeof params.username !== "string") ||
            ("password" in params && typeof params.password !== "string") ||
            ("keep_password" in params && typeof params.keep_password !== "boolean") ||
            ("clear_password" in params && typeof params.clear_password !== "boolean")
          ) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
          }
          if (snap.cellular.sim.switch_status === "switching") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "sim_switch_in_progress", data: {} });
          }
          if (params.expected_sim_slot !== 1 && params.expected_sim_slot !== 2) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const curSlot = snap.cellular.sim.current_slot;
          if ((curSlot !== 1 && curSlot !== 2) || curSlot !== params.expected_sim_slot) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_slot_mismatch", data: {} });
          }

          const profName = params.profile_name;
          const profNameBytes = apnUtf8Len(profName);
          if (!profName.trim() || profNameBytes < 1 || profNameBytes > 32 || hasForbiddenApnChars(profName)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          if (!isValidApnToken(params.apn)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          if (![1, 2, 3].includes(params.pdp_type)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const roamPdp = "roaming_pdp_type" in params ? params.roaming_pdp_type : params.pdp_type;
          if (![1, 2, 3].includes(roamPdp)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          if (![0, 1, 2, 3].includes(params.auth_mode)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const username = "username" in params ? params.username : "";
          if (apnUtf8Len(username) > 64 || hasForbiddenApnChars(username)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const rawPw = "password" in params ? params.password : "";
          if (apnUtf8Len(rawPw) > 64 || hasForbiddenApnChars(rawPw)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }

          const keepPw = params.keep_password === true;
          const clearPw = params.clear_password === true;
          const hasPwInput = rawPw.length > 0;
          const slotSt = apnSlots[curSlot];

          if (!("profile_id" in params)) {
            if (keepPw || (clearPw && hasPwInput)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            if (slotSt.manu_list.length >= 16) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_limit_reached", data: {} });
            }
            if (slotSt.manu_list.some((m) => m.profile_name === profName)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            if (!apnEnv.available || apnEnv.forceApplyFail) return failApnOp("apn_apply_failed", false);
            const newId = `manu${slotSt.next_seq++}`;
            const created = {
              profile_id: newId,
              profile_name: profName,
              apn: params.apn,
              pdp_type: params.pdp_type,
              roaming_pdp_type: roamPdp,
              auth_mode: params.auth_mode,
              username,
              _password: clearPw ? "" : rawPw,
              enabled: false,
              is_default: false,
            };
            slotSt.manu_list.push(created);
            if (apnEnv.forceUncertain) return failApnOp("apn_state_uncertain", true);
            customData = { saved_profile_id: newId, reconnect_expected: false };
          } else {
            const pid = params.profile_id;
            if (!/^manu[0-9]{1,16}$/.test(pid)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            const item = slotSt.manu_list.find((m) => m.profile_id === pid);
            if (!item) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_not_found", data: {} });
            }
            if (item.is_default || item.profile_id === "manu1") {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_default_protected", data: {} });
            }
            if ((keepPw && clearPw) || (keepPw && hasPwInput) || (clearPw && hasPwInput)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            if (slotSt.manu_list.some((m) => m.profile_id !== pid && m.profile_name === profName)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
            }
            let nextPw = "";
            if (clearPw) {
              nextPw = "";
            } else if (hasPwInput) {
              nextPw = rawPw;
            } else {
              const oldPw = String(item._password ?? "");
              if (item._corrupt_password || apnUtf8Len(oldPw) > 64 || hasForbiddenApnChars(oldPw)) {
                return failApnOp("apn_apply_failed", false);
              }
              nextPw = oldPw;
            }
            if (!apnEnv.available || apnEnv.forceApplyFail) return failApnOp("apn_apply_failed", false);
            item.profile_name = profName;
            item.apn = params.apn;
            item.pdp_type = params.pdp_type;
            item.roaming_pdp_type = roamPdp;
            item.auth_mode = params.auth_mode;
            item.username = username;
            item._password = nextPw;
            const reconnectExpected = Boolean(slotSt.mode === "manual" && pid === slotSt.enabled_manu_id);
            if (reconnectExpected && snap.cellular.qos && snap.cellular.qos.valid) {
              snap.cellular.qos.dnn = params.apn;
            }
            if (apnEnv.forceUncertain) return failApnOp("apn_state_uncertain", true);
            customData = { saved_profile_id: pid, reconnect_expected: reconnectExpected };
          }
        } else {
          // cellular.apn_delete
          const allowed = new Set(["expected_sim_slot", "profile_id"]);
          const keys = Object.keys(params);
          if (
            keys.some((k) => !allowed.has(k)) ||
            !isStrictApnInt(params.expected_sim_slot) ||
            typeof params.profile_id !== "string"
          ) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
          }
          if (snap.cellular.sim.switch_status === "switching") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "sim_switch_in_progress", data: {} });
          }
          if (params.expected_sim_slot !== 1 && params.expected_sim_slot !== 2) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const curSlot = snap.cellular.sim.current_slot;
          if ((curSlot !== 1 && curSlot !== 2) || curSlot !== params.expected_sim_slot) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_slot_mismatch", data: {} });
          }
          const pid = params.profile_id;
          if (!/^manu[0-9]{1,16}$/.test(pid)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_apn_params", data: {} });
          }
          const slotSt = apnSlots[curSlot];
          const idx = slotSt.manu_list.findIndex((m) => m.profile_id === pid);
          if (idx < 0) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_not_found", data: {} });
          }
          const item = slotSt.manu_list[idx];
          if (item.is_default || pid === "manu1") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_default_protected", data: {} });
          }
          if (slotSt.mode === "manual" && pid === slotSt.enabled_manu_id) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "apn_delete_active_forbidden", data: {} });
          }
          if (!apnEnv.available || apnEnv.forceApplyFail) return failApnOp("apn_apply_failed", false);
          slotSt.manu_list.splice(idx, 1);
          if (slotSt.enabled_manu_id === pid) {
            slotSt.enabled_manu_id = "manu1";
            slotSt.manu_list.forEach((m) => { m.enabled = m.profile_id === "manu1"; });
          }
          if (apnEnv.forceUncertain) return failApnOp("apn_state_uncertain", true);
          customData = { deleted_profile_id: pid };
        }
      } else if (cmd === "clients.set_hostname") {
        const hit = snap.clients.list.find((c) => c.mac.toLowerCase() === String(params.mac || "").toLowerCase());
        if (hit) hit.hostname = String(params.hostname || hit.hostname);
      } else if (cmd === "clients.set_block") {
        const blk = Boolean(params.blocked);
        const cid = params.client_id;
        const mac = String(params.mac || "").toLowerCase();
        if (blk) {
          const idx = snap.clients.list.findIndex((c) => mac ? c.mac.toLowerCase() === mac : c.client_id === cid);
          if (snap.clients.list[idx]?.is_self) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "cannot_block_self", data: {} });
          }
          if (idx >= 0) {
            const [item] = snap.clients.list.splice(idx, 1);
            snap.clients.blocked_list.push({ client_id: item.client_id, mac: item.mac, blocked: true });
          }
        } else {
          snap.clients.blocked_list = snap.clients.blocked_list.filter((b) => !((cid && b.client_id === cid) || (mac && b.mac.toLowerCase() === mac)));
        }
        snap.clients.online_count = snap.clients.list.length;
        snap.clients.blocked_count = snap.clients.blocked_list.length;
        snap.overview.clients_online = snap.clients.online_count;
      } else if (cmd === "clients.delete_offline") {
        const mac = String(params.mac || "").toLowerCase();
        snap.clients.list = snap.clients.list.filter((c) => c.mac.toLowerCase() !== mac);
        snap.clients.online_count = snap.clients.list.length;
        snap.overview.clients_online = snap.clients.online_count;
      } else if (cmd === "sms.mark_read") {
        const ids = new Set(Array.isArray(params.ids) ? params.ids : [params.id]);
        for (const m of smsList) {
          if (ids.has(m.id)) {
            m.unread = false;
            m.tag = 0;
          }
        }
        snap.messages.nv_unread = smsList.filter((m) => m.unread).length;
      } else if (cmd === "sms.delete") {
        const ids = new Set(Array.isArray(params.ids) ? params.ids : [params.id]);
        smsList = smsList.filter((m) => !ids.has(m.id));
        snap.messages.nv_used = smsList.length;
        snap.messages.nv_unread = smsList.filter((m) => m.unread).length;
      } else if (cmd === "sms.send") {
        const nextId = smsList.reduce((mx, m) => Math.max(mx, m.id), 200) + 1;
        smsList.unshift({
          id: nextId,
          tag: 2,
          unread: false,
          pdu_segments: 1,
          number: String(params.number || ""),
          date: "2026-12-20 10:30:00",
          content: String(params.message || ""),
        });
        snap.messages.nv_used = smsList.length;
      } else if (cmd === "sms.archive") {
        const moved = smsList.filter((m) => params.include_unread || !m.unread);
        for (const m of moved) archivedSms.unshift({ id: m.id, number: m.number, date: m.date, content: m.content });
        smsList = smsList.filter((m) => !(params.include_unread || !m.unread));
        snap.messages.nv_used = smsList.length;
        snap.messages.high_water_warn = false;
        customData = { archived_count: moved.length };
      } else if (cmd === "sms.set_forward_config") {
        if (typeof params.enabled === "boolean") forwardStore.enabled = params.enabled;
        if (typeof params.type === "string") forwardStore.type = params.type;
        if (typeof params.url === "string" && params.url !== "__KEEP__") forwardStore.url = params.url;
        if (typeof params.secret === "string" && params.secret !== "__KEEP__") forwardStore.secret = params.secret;
        if (typeof params.target === "string") forwardStore.target = params.target;
        snap.messages.forward_enabled = forwardStore.enabled;
        customData = publicForwardConfig();
      } else if (cmd === "traffic.set_month_limit") {
        snap.overview.month_limit_enabled = Boolean(params.enable);
        snap.overview.month_limit_bytes = Number(params.value_bytes || 0);
        snap.overview.month_limit_ratio = Number(params.ratio || 80);
        snap.overview.month_limit_auto_disconn = Boolean(params.overflow_auto_disconn);
      } else if (cmd === "traffic.set_clear_day") {
        snap.overview.clearday_enable = Boolean(params.enable);
        snap.overview.clearday = Number(params.clearday || 1);
      } else if (cmd === "traffic.clear_stats") {
        if (params.type === 1 || params.type === 3) {
          snap.overview.session_rx_bytes = 0;
          snap.overview.session_tx_bytes = 0;
          snap.overview.session_time_sec = 0;
        }
        if (params.type === 2 || params.type === 3) {
          snap.overview.month_rx_bytes = 0;
          snap.overview.month_tx_bytes = 0;
          snap.overview.month_time_sec = 0;
        }
      } else if (cmd === "device.set_direct_power") {
        snap.device.direct_power_supply = Boolean(params.enable);
        snap.overview.direct_power_supply = Boolean(params.enable);
        syncThermalRuntime();
        syncCpuFreqRuntime();
      } else if (cmd === "device.set_thermal_policy") {
        const allowedKeys = new Set([
          "profile", "cpu_trip_c", "battery_trip_c", "rf_offset_c", "charge_limit", "risk_confirm",
        ]);
        const numericKeys = ["cpu_trip_c", "battery_trip_c", "rf_offset_c", "charge_limit"];
        if (Array.isArray(params) || ("params" in req && params !== req.params)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const keys = Object.keys(params);
        if (keys.length === 0 || keys.some((k) => !allowedKeys.has(k))) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if ("profile" in params && typeof params.profile !== "string") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if ("risk_confirm" in params && typeof params.risk_confirm !== "boolean") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        for (const nk of numericKeys) {
          if (nk in params) {
            const nv = params[nk];
            if (typeof nv !== "number" || !Number.isInteger(nv) || Object.is(nv, -0)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
            }
          }
        }
        const hasNumericKey = numericKeys.some((nk) => nk in params);
        if (!("profile" in params) && !hasNumericKey) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        let targetProfile = "custom";
        if ("profile" in params) {
          if (!["cool", "stock", "performance", "custom"].includes(params.profile)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_thermal_profile", data: {} });
          }
          targetProfile = params.profile;
        }
        if ("profile" in params && targetProfile !== "custom" && hasNumericKey) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_thermal_params", data: {} });
        }

        let candCpu;
        let candBat;
        let candRf;
        let candChg;
        if (targetProfile !== "custom") {
          const preset = THERMAL_PRESETS[targetProfile];
          candCpu = preset.cpu_trip_c;
          candBat = preset.battery_trip_c;
          candRf = preset.rf_offset_c;
          candChg = preset.charge_limit;
        } else {
          candCpu = "cpu_trip_c" in params ? params.cpu_trip_c : deltaConfig.thermal_cpu_trip_c;
          candBat = "battery_trip_c" in params ? params.battery_trip_c : deltaConfig.thermal_battery_trip_c;
          candRf = "rf_offset_c" in params ? params.rf_offset_c : deltaConfig.thermal_rf_offset_c;
          candChg = "charge_limit" in params ? params.charge_limit : deltaConfig.thermal_charge_limit;
        }

        const th = snap.device.thermal || {};
        const effHwMax = Math.max(0, Math.min(10, Number.isInteger(th.charge_limit_max) ? th.charge_limit_max : 10));
        if (
          candCpu < 60 || candCpu > 85 ||
          candBat < 38 || candBat > 48 ||
          candRf < -10 || candRf > 10 ||
          candChg < 0 || candChg > 10 ||
          (th.charge_limit_known && candChg > effHwMax)
        ) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_thermal_params", data: {} });
        }

        const failThermalApply = () => {
          const failRec = { op_id: opId, cmd, state: "failed", rev: snap.rev, error: "thermal_apply_failed" };
          ops[opId] = failRec;
          const failOut = jsonRes(400, {
            ok: false,
            rev: snap.rev,
            state: "failed",
            error: "thermal_apply_failed",
            data: { thermal: snap.device.thermal, cpu_freq: snap.device.cpu_freq },
          });
          recordCachedOp(opId, cmd, failOut);
          return clone(failOut);
        };

        if ((!th.charge_limit_known && candChg > 0) || (!th.rf_writable && candRf !== 0)) {
          return failThermalApply();
        }

        const isRelaxed = (
          targetProfile === "performance" ||
          candCpu > 75 ||
          candBat > 44 ||
          candRf > 0
        );
        if (isRelaxed && params.risk_confirm !== true) {
          return jsonRes(400, {
            ok: false,
            rev: snap.rev,
            state: "failed",
            error: "thermal_risk_confirm_required",
            data: {},
          });
        }

        if (
          !th.available ||
          th.suspended ||
          forceThermalApplyFail ||
          (candChg > 0 && (thermalChargeDegraded || th.charge_state === "degraded"))
        ) {
          return failThermalApply();
        }

        deltaConfig.thermal_profile = targetProfile;
        deltaConfig.thermal_cpu_trip_c = candCpu;
        deltaConfig.thermal_battery_trip_c = candBat;
        deltaConfig.thermal_rf_offset_c = candRf;
        deltaConfig.thermal_charge_limit = candChg;
        syncThermalRuntime();
        syncCpuFreqRuntime();
        syncThermalRuntime();
        customData = { thermal: snap.device.thermal, cpu_freq: snap.device.cpu_freq };
      } else if (cmd === "device.set_cpu_freq") {
        const allowedKeys = new Set(["mode", "ac_only", "min_khz", "max_khz"]);
        if (Array.isArray(params) || ("params" in req && params !== req.params)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const keys = Object.keys(params);
        if (keys.length === 0 || keys.some((k) => !allowedKeys.has(k))) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if ("mode" in params && !["auto", "balanced", "performance", "powersave"].includes(params.mode)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_mode", data: {} });
        }
        if ("ac_only" in params && typeof params.ac_only !== "boolean") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const cf = snap.device.cpu_freq;
        const availList = (cf && cf.available && Array.isArray(cf.available_khz))
          ? cf.available_khz.filter((n) => Number.isInteger(n) && n > 0)
          : [];
        for (const fk of ["min_khz", "max_khz"]) {
          if (fk in params) {
            const fv = params[fk];
            if (typeof fv !== "number" || !Number.isInteger(fv)) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
            }
            if (fv < 0 || (fv !== 0 && !availList.includes(fv))) {
              return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_freq", data: {} });
            }
          }
        }
        const nextMin = "min_khz" in params ? params.min_khz : deltaConfig.cpu_min_khz;
        const nextMax = "max_khz" in params ? params.max_khz : deltaConfig.cpu_max_khz;
        if (nextMin > 0 && nextMax > 0 && nextMin > nextMax) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_freq", data: {} });
        }
        if (forceCpuApplyFail) {
          cf.degraded = true;
          cf.effective_reason = "degraded";
          cf.boost_active = false;
          if (snap.network) snap.network.cpu_boost_active = false;
          const failRec = { op_id: opId, cmd, state: "failed", rev: snap.rev, error: "cpu_freq_apply_failed" };
          ops[opId] = failRec;
          const failOut = jsonRes(400, {
            ok: false,
            rev: snap.rev,
            state: "failed",
            error: "cpu_freq_apply_failed",
            data: { cpu_freq: cf },
          });
          recordCachedOp(opId, cmd, failOut);
          return clone(failOut);
        }
        if ("mode" in params) deltaConfig.cpu_mode = params.mode;
        if ("ac_only" in params) deltaConfig.cpu_ac_only = params.ac_only;
        if ("min_khz" in params) deltaConfig.cpu_min_khz = params.min_khz;
        if ("max_khz" in params) deltaConfig.cpu_max_khz = params.max_khz;
        syncCpuFreqRuntime();
        customData = { cpu_freq: snap.device.cpu_freq };
      } else if (cmd === "device.set_powerbank") {
        snap.device.powerbank_enabled = Boolean(params.enable);
      } else if (cmd === "device.typec_pr_swap") {
        snap.device.typec_power_role = params.role === "source" ? "source" : "sink";
      } else if (cmd === "device.set_usb_mode") {
        snap.device.usb_mode = String(params.mode || "user");
      } else if (cmd === "screen.set_pin") {
        const valid = value => typeof value === "string" && /^\d{4}$/.test(value);
        const fail = error => jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error, data: {} });
        if (typeof params.enabled !== "boolean" || Object.keys(params).some(k => !["enabled", "pin", "current_pin"].includes(k)))
          return fail("invalid_params");
        if ("current_pin" in params && params.current_pin !== "" && !valid(params.current_pin)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_current_pin", data: {} });
        }
        if (("pin" in params && params.pin !== "" && !valid(params.pin)) || params.pin === "0000" ||
            (params.enabled && !params.pin && (!screenPinValue || screenPinValue === "0000")))
          return fail("invalid_pin");
        if (params.pin) screenPinValue = params.pin;
        snap.device.screen_pin_enabled = Boolean(params.enabled);
        snap.device.screen_pin_configured = Boolean(screenPinValue);
        snap.device.screen_pin_gen += 1;
        customData = { enabled: snap.device.screen_pin_enabled, configured: snap.device.screen_pin_configured, gen: snap.device.screen_pin_gen };
      } else if (cmd === "maintenance.set_ui_mode") {
        if (!params.confirm) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        snap.maintenance.ui_mode = String(params.ui_mode || "pinn");
      } else if (cmd === "maintenance.set_web_mode") {
        if (!params.confirm) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        const mode = String(params.web_mode || "pinn");
        snap.maintenance.web_mode = mode;
        snap.maintenance.web_takeover_active = mode === "pinn";
      } else if (cmd === "maintenance.reset_pinn_prefs") {
        if (!params.confirm) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        deltaConfig.wifi_power_save_off = false;
        deltaConfig.wifi_fq_codel = true;
        deltaConfig.net_opt_mode = "throughput";
        deltaConfig.net_opt_dl_shaping = false;
        deltaConfig.net_opt_ul_mbps = 150;
        deltaConfig.net_opt_dl_mbps = 180;
        deltaConfig.net_opt_autorate = true;
        deltaConfig.net_opt_reflectors = "";
        deltaConfig.net_opt_rtt_ms = 120;
        deltaConfig.net_opt_rps_multicore = true;
        deltaConfig.net_opt_cpu_boost = true;
        deltaConfig.cpu_mode = "auto";
        deltaConfig.cpu_ac_only = true;
        deltaConfig.cpu_min_khz = 0;
        deltaConfig.cpu_max_khz = 0;
        deltaConfig.thermal_profile = "stock";
        deltaConfig.thermal_cpu_trip_c = 75;
        deltaConfig.thermal_battery_trip_c = 44;
        deltaConfig.thermal_rf_offset_c = 0;
        deltaConfig.thermal_charge_limit = 0;
        syncWifiRuntime();
        syncThermalRuntime();
        syncNetworkRuntime();
        snap.wifi.country_override = "";
        snap.wifi.country_paused_conflict = false;
        snap.messages.archive_enabled = false;
        snap.messages.warn_threshold_pct = 70;
        customData = { reset_delta: true };
      } else if (cmd === "network.set_config") {
        const allowedKeys = new Set(["mode", "dl_shaping", "ul_mbps", "dl_mbps", "autorate", "rtt_ms", "rps_multicore", "cpu_boost_on_sw", "reflectors"]);
        if (Array.isArray(params) || ("params" in req && params !== req.params)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const keys = Object.keys(params);
        if (keys.length === 0 || keys.some((k) => !allowedKeys.has(k))) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if ("mode" in params && !["throughput", "auto", "low_latency"].includes(params.mode)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_mode", data: {} });
        }
        for (const bk of ["dl_shaping", "autorate", "rps_multicore", "cpu_boost_on_sw"]) {
          if (bk in params && typeof params[bk] !== "boolean") {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
          }
        }
        if ("ul_mbps" in params && (typeof params.ul_mbps !== "number" || !Number.isInteger(params.ul_mbps) || params.ul_mbps < 1 || params.ul_mbps > 500)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_bandwidth", data: {} });
        }
        if ("dl_mbps" in params && (typeof params.dl_mbps !== "number" || !Number.isInteger(params.dl_mbps) || params.dl_mbps < 10 || params.dl_mbps > 1500)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_bandwidth", data: {} });
        }
        if ("rtt_ms" in params && (typeof params.rtt_ms !== "number" || !Number.isInteger(params.rtt_ms) || params.rtt_ms < 60 || params.rtt_ms > 300)) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_rtt", data: {} });
        }
        if ("reflectors" in params) {
          const raw = params.reflectors;
          const ips = typeof raw === "string" ? raw.split(/[ ,]+/).filter(Boolean) : [];
          const normalized = new Set();
          for (const ip of ips) {
            if (/^[23][\da-f]{3}:[\da-f:]+$/i.test(ip)) {
              try {
                const addr = new URL("file://[" + ip + "]").hostname.slice(1, -1);
                if (!/^(2001:(?:0|[\da-f]{1,2}|1[\da-f]{2}|db8):|2001::|2002:|3fff:(?:[\da-f]{0,3}):)/.test(addr)) normalized.add(addr);
              } catch { /* invalid IPv6 */ }
            } else if (/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip)) {
              const [a, b, c, last] = ip.split(".").map(Number);
              if (Math.max(b, c, last) > 255 || !a || a >= 224 || a === 10 || a === 127 ||
                  (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
                  (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 ||
                  (!b && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
                  (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
                  (a === 203 && !b && c === 113)) continue;
              normalized.add(ip);
            }
          }
          if (raw !== "" && (!ips.length || ips.length > 4 || normalized.size !== ips.length || raw.length > 255)) {
            return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_reflectors", data: {} });
          }
          deltaConfig.net_opt_reflectors = [...normalized].join(",");
        }
        if ("mode" in params) deltaConfig.net_opt_mode = params.mode;
        if ("dl_shaping" in params) deltaConfig.net_opt_dl_shaping = params.dl_shaping;
        if ("ul_mbps" in params) deltaConfig.net_opt_ul_mbps = params.ul_mbps;
        if ("dl_mbps" in params) deltaConfig.net_opt_dl_mbps = params.dl_mbps;
        if ("autorate" in params) deltaConfig.net_opt_autorate = params.autorate;
        if ("rtt_ms" in params) deltaConfig.net_opt_rtt_ms = params.rtt_ms;
        if ("rps_multicore" in params) deltaConfig.net_opt_rps_multicore = params.rps_multicore;
        if ("cpu_boost_on_sw" in params) deltaConfig.net_opt_cpu_boost = params.cpu_boost_on_sw;
        syncNetworkRuntime();
        customData = { network: snap.network };
      } else if (cmd === "maintenance.install_update") {
        if (Array.isArray(params) || !("params" in req) || params !== req.params) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        const keys = Object.keys(params);
        if (keys.length !== 1 || keys[0] !== "confirm" || typeof params.confirm !== "boolean") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "invalid_params", data: {} });
        }
        if (params.confirm !== true) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        }
        if (!snap.overview.wan_connected) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "offline", data: {} });
        }
        if (snap.maintenance.ota && (snap.maintenance.ota.state === "running" || snap.maintenance.ota.state === "staged")) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "busy", data: {} });
        }
        const uc = snap.maintenance.update_cache || {};
        if (uc.installer_required) {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "installer_required", data: {} });
        }
        if (uc.status !== "update_available") {
          return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "ota_not_available", data: {} });
        }
        otaStep = 0;
        snap.maintenance.ota = {
          state: "running",
          stage: "request",
          percent: 5,
          bytes_done: 0,
          bytes_total: uc.plaintext_size || 0,
          target_version: uc.latest_version || "",
          pending_release: "",
          error: "",
          installer_required: false,
          reboot_required: false,
          updated_at: Math.floor(Date.now() / 1000),
        };
        customData = { ota: clone(snap.maintenance.ota) };
      } else if (cmd === "maintenance.switch_to_protected") {
        if (!params.confirm) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        if (snap.device.thermal && snap.device.thermal.available) {
          snap.device.thermal.pa_trip_live_c = snap.device.thermal.pa_trip_base_c.slice();
          snap.device.thermal.chassis_trip_live_c = snap.device.thermal.chassis_trip_base_c.slice();
          if (snap.device.thermal.charge_state === "limited") {
            snap.device.thermal.charge_limit_cur = 0;
            snap.device.thermal.charge_state = "stock";
          }
          snap.device.thermal.suspended = true;
          recomputeThermalAnyThrottled(snap.device.thermal);
        }
        customData = { slot_switched: true, rebooted: Boolean(params.reboot) };
      } else if (cmd === "device.reboot" || cmd === "device.poweroff") {
        if (!params.confirm) return jsonRes(400, { ok: false, rev: snap.rev, state: "failed", error: "confirm_required", data: {} });
        customData = { accepted: true };
      }

      if (nextState === "confirmed") bumpRev();
      const rec = { op_id: opId, cmd, state: nextState, rev: snap.rev, error: "" };
      ops[opId] = rec;
      const out = jsonRes(200, { ok: true, rev: snap.rev, state: nextState, error: "", data: customData || snap });
      recordCachedOp(opId, cmd, out);
      return clone(out);
    }

    async function request(method, path, body, headers) {
      const m = String(method || "GET").toUpperCase();
      const cleanPath = String(path || "").split("?")[0];

      if (cleanPath === "/api/v1/health") {
        return jsonRes(200, {
          ok: true,
          service: "pinn-web",
          authenticated: authed,
          auth_transport: authTransport,
          recommended_origin: "https://pinn.lan:8443",
          web_mode: snap.maintenance.web_mode,
          release_version: snap.maintenance.release_version,
          release_channel: snap.maintenance.release_channel,
          ca_sha256: caSha256,
        });
      }

      if (cleanPath === "/api/v1/session/status") {
        return jsonRes(200, {
          ok: true,
          authenticated: authed,
          auth_transport: authTransport,
          csrf_token: authed ? csrfToken : "",
          has_custom_password: hasCustomPassword,
          idle_ttl_sec: authTransport === "memory_token" ? 900 : 1800,
          expires_at: Math.floor(Date.now() / 1000) + (authTransport === "memory_token" ? 7200 : 43200),
          recommended_origin: "https://pinn.lan:8443",
          ca_sha256: caSha256,
        });
      }

      if (cleanPath === "/api/v1/session/login" && m === "POST") {
        const now = Math.floor(Date.now() / 1000);
        if (lockoutUntil > now) {
          return jsonRes(429, { ok: false, error: "rate_limited", retry_after_sec: lockoutUntil - now });
        }
        const pw = body && typeof body.password === "string" ? body.password : "";
        if (pw !== currentPassword) {
          failedAttempts += 1;
          if (failedAttempts >= 5) {
            lockoutUntil = now + 60;
            failedAttempts = 0;
            return jsonRes(429, { ok: false, error: "rate_limited", retry_after_sec: 60 });
          }
          return jsonRes(401, { ok: false, error: "invalid_credentials" });
        }
        failedAttempts = 0;
        authed = true;
        csrfToken = randHex64(Date.now() + 7);
        sessionToken = authTransport === "memory_token" ? randHex64(Date.now() + 19) : "";
        const payload = {
          ok: true,
          authenticated: true,
          auth_transport: authTransport,
          csrf_token: csrfToken,
          has_custom_password: hasCustomPassword,
          expires_at: now + (authTransport === "memory_token" ? 7200 : 43200),
        };
        if (authTransport === "memory_token") payload.session_token = sessionToken;
        return jsonRes(200, payload);
      }

      if (cleanPath === "/api/v1/session/logout" && m === "POST") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        authed = false;
        csrfToken = "";
        sessionToken = "";
        return jsonRes(200, { ok: true, authenticated: false });
      }

      if (cleanPath === "/api/v1/session/password" && m === "POST") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        const cur = body && typeof body.current_password === "string" ? body.current_password : "";
        if (cur !== currentPassword) {
          return jsonRes(401, { ok: false, error: "invalid_credentials" });
        }
        if (body && body.reset_to_root) {
          currentPassword = "pinn-demo";
          hasCustomPassword = false;
        } else {
          const nw = body && typeof body.new_password === "string" ? body.new_password : "";
          if (nw.length < 8) return jsonRes(400, { ok: false, error: "invalid_password" });
          currentPassword = nw;
          hasCustomPassword = true;
        }
        csrfToken = randHex64(Date.now() + 31);
        const resp = { ok: true, has_custom_password: hasCustomPassword, csrf_token: csrfToken };
        if (authTransport === "memory_token") {
          sessionToken = randHex64(Date.now() + 43);
          resp.session_token = sessionToken;
        }
        return jsonRes(200, resp);
      }

      if (cleanPath === "/api/v1/snapshot") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        if (forceOffline) return jsonRes(503, { ok: false, error: "agent_unavailable" });
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: snap });
      }

      if (cleanPath === "/api/v1/capabilities") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        return jsonRes(200, { ok: true, rev: snap.rev, state: "confirmed", error: "", data: { role: "web", commands: ALL_53_WEB_CMDS } });
      }

      if (cleanPath === "/api/v1/rpc" && m === "POST") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        return handleRpc(body || {});
      }

      if (cleanPath === "/api/v1/ca/cert" || cleanPath === "/api/v1/ca/mobileconfig") {
        return jsonRes(200, { ok: true, mock_download: cleanPath });
      }

      if (cleanPath === "/api/v1/diag/download") {
        const gate = checkAuth(m, headers);
        if (!gate.ok) return gate.res;
        const id = new URLSearchParams(path.split("?")[1]).get("id");
        const entry = archives.get(id);
        if (!entry || entry.expires <= Date.now()) return jsonRes(404, { ok: false, error: "diag_not_ready" });
        return jsonRes(200, { ok: true, mock_download: id + ".tar.gz" });
      }

      return jsonRes(404, { ok: false, error: "not_found" });
    }

    return {
      request,
      downloadDiagArchive(id) {
        const entry = archives.get(id);
        return entry && entry.expires > Date.now()
          ? { ok: true, blob: entry.blob, filename: id + ".tar.gz" }
          : { ok: false, error: "diag_not_ready" };
      },
      setPreset(id) {
        applyCellularPreset(snap, id);
        bumpRev();
      },
      setOffline(flag) {
        forceOffline = Boolean(flag);
      },
      triggerNextConflict() {
        forceConflictNext = true;
      },
      setCpuEnvironment({ cpuTempC, batteryTempC, chargerConnect, available, availableGovernors, forceApplyFail } = {}) {
        let envChanged = false;
        if (typeof cpuTempC === "number") {
          snap.device.cpu_temp_c = cpuTempC;
          snap.overview.cpu_temp_c = cpuTempC;
          envChanged = true;
        }
        if (typeof batteryTempC === "number") {
          snap.device.battery_temp_c = batteryTempC;
          snap.overview.battery_temp_c = batteryTempC;
          envChanged = true;
        }
        if (typeof chargerConnect === "boolean") {
          snap.device.charger_connect = chargerConnect;
          envChanged = true;
        }
        if (typeof available === "boolean") {
          snap.device.cpu_freq.available = available;
          if (!available) snap.device.cpu_freq.available_khz = [];
          envChanged = true;
        }
        if (Array.isArray(availableGovernors)) {
          snap.device.cpu_freq.available_governors = availableGovernors.slice();
          envChanged = true;
        }
        if (typeof forceApplyFail === "boolean") {
          forceCpuApplyFail = forceApplyFail;
        }
        if (envChanged) {
          syncCpuFreqRuntime();
          syncThermalRuntime();
        }
      },
      setThermalEnvironment(env = {}) {
        const th = snap.device.thermal;
        if (!th || typeof th !== "object") return;
        if (typeof env.available === "boolean") th.available = env.available;
        if (typeof env.suspended === "boolean") th.suspended = env.suspended;
        if (typeof env.degraded === "boolean") th.degraded = env.degraded;
        if (typeof env.rfWritable === "boolean") th.rf_writable = env.rfWritable;
        if (typeof env.paTempKnown === "boolean") th.pa_temp_known = env.paTempKnown;
        if (typeof env.paTempC === "number") th.pa_temp_c = env.paTempC;
        if (typeof env.chassisTempKnown === "boolean") th.chassis_temp_known = env.chassisTempKnown;
        if (typeof env.chassisTempC === "number") th.chassis_temp_c = env.chassisTempC;
        if (typeof env.chargerTempKnown === "boolean") th.charger_temp_known = env.chargerTempKnown;
        if (typeof env.chargerTempC === "number") th.charger_temp_c = env.chargerTempC;
        if (typeof env.rfThrottleKnown === "boolean") th.rf_throttle_known = env.rfThrottleKnown;
        if (typeof env.rfThrottled === "boolean") th.rf_throttled = env.rfThrottled;
        if (typeof env.rfThrottleCur === "number") th.rf_throttle_cur = env.rfThrottleCur;
        if (typeof env.rfThrottleMax === "number") th.rf_throttle_max = env.rfThrottleMax;
        if (typeof env.chargeLimitKnown === "boolean") th.charge_limit_known = env.chargeLimitKnown;
        if (typeof env.chargeLimitMax === "number") th.charge_limit_max = Math.min(10, Math.max(0, env.chargeLimitMax));
        if (typeof env.chargeDegraded === "boolean") thermalChargeDegraded = env.chargeDegraded;
        if (typeof env.hwLiveChargeLimit === "number") thermalHwLiveChargeLimit = env.hwLiveChargeLimit;
        if (env.actualDirectBypass === null || typeof env.actualDirectBypass === "boolean") {
          thermalActualBypassOverride = env.actualDirectBypass;
        }
        if (typeof env.wifiThrottleKnown === "boolean") th.wifi_throttle_known = env.wifiThrottleKnown;
        if (typeof env.wifiThrottled === "boolean") th.wifi_throttled = env.wifiThrottled;
        if (typeof env.wifiThrottleCur === "number") th.wifi_throttle_cur = env.wifiThrottleCur;
        if (typeof env.wifiThrottleMax === "number") th.wifi_throttle_max = env.wifiThrottleMax;
        if (typeof env.hwCriticalKnown === "boolean") th.hw_critical_known = env.hwCriticalKnown;
        if (typeof env.hwCriticalLocked === "boolean") th.hw_critical_locked = env.hwCriticalLocked;
        if (typeof env.hwCriticalC === "number") th.hw_critical_c = env.hwCriticalC;
        if (typeof env.forceApplyFail === "boolean") forceThermalApplyFail = env.forceApplyFail;
        syncThermalRuntime();
        syncCpuFreqRuntime();
        syncThermalRuntime();
      },
      setApnEnvironment(env = {}) {
        if (typeof env.available === "boolean") apnEnv.available = env.available;
        if (typeof env.forceApplyFail === "boolean") apnEnv.forceApplyFail = env.forceApplyFail;
        if (typeof env.forceUncertain === "boolean") apnEnv.forceUncertain = env.forceUncertain;
        if (env.slot === 1 || env.slot === 2) {
          const st = apnSlots[env.slot];
          if (typeof env.corruptProfileId === "string") {
            const hit = st.manu_list.find((m) => m.profile_id === env.corruptProfileId);
            if (hit) hit._password = "bad($)delim";
          }
          if (typeof env.roamingZeroProfileId === "string") {
            const hit = st.manu_list.find((m) => m.profile_id === env.roamingZeroProfileId);
            if (hit) hit.roaming_pdp_type = 0;
          }
        }
      },
      _getApnRawPassword(slot, profileId) {
        const st = apnSlots[slot];
        const hit = st && st.manu_list.find((m) => m.profile_id === profileId);
        return hit ? hit._password : undefined;
      },
      getSnapshot() {
        return clone(snap);
      },
    };
  }

  return {
    ALL_53_WEB_CMDS,
    createMockServer,
    applyCellularPreset,
  };
});
