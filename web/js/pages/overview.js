// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Operator 4-Band Overview Page (#overview)
 *
 * Band 0: 1-line live conclusion strip (diagnosis, battery, clients, network mode and WAN)
 * Band 1 (1.45fr : 1fr): Cellular Signal Hero Card + 2x3 Real System Telemetry Card
 * Band 2 (1.45fr : 1fr): 4-KPI Grid (DL / UL / Battery / Clients) + 3-Col Traffic & Quota Card
 * Band 3 (1.45fr : 1fr): Interactive Dynamic SVG Network Topology + Connected Clients Quick List
 * 100% dynamic from snapshot.get — ZERO hardcoded device model, stock firmware version, or legacy codenames.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.overview = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function formatEta(eta, I18n) {
    if (!eta || eta.state !== "ready") return I18n.t("overview.etaCalibrating");
    if (eta.kind === "charging" && eta.minutes != null) {
      return I18n.t("overview.etaCharging", { min: eta.minutes });
    }
    if (eta.kind === "discharging" && eta.minutes != null) {
      return I18n.t("overview.etaDischarging", { min: eta.minutes });
    }
    if (eta.kind === "direct_hold") return I18n.t("overview.etaDirectHold");
    if (eta.kind === "direct_slow_drain") return I18n.t("overview.etaDirectDrain");
    return I18n.t("common.unknown");
  }

  function splitSpeed(bps, valid) {
    if (!valid || bps == null || !Number.isFinite(Number(bps))) return { num: "—", unit: "" };
    const n = Number(bps);
    if (n <= 0) return { num: "0", unit: "Mbps" };
    if (n < 1e6) return { num: (n / 1e3).toFixed(1), unit: "Kbps" };
    if (n < 1e9) return { num: (n / 1e6).toFixed(1), unit: "Mbps" };
    return { num: (n / 1e9).toFixed(2), unit: "Gbps" };
  }

  function renderSignalBars(bars, warn) {
    const { el } = window.PinnUI;
    const heights = [6, 10, 14, 18, 22];
    const lit = Math.max(0, Math.min(5, Number(bars || 0)));
    return el("div", { className: "signal-bars", "aria-label": `${lit}/5` }, heights.map((h, i) =>
      el("span", {
        className: `signal-bar${i < lit ? " lit" : ""}${i < lit && warn ? " warn" : ""}`,
        style: `height:${h}px`,
      })
    ));
  }

  function openQuotaModal(snap, ctx) {
    const { el, openModal, closeModal, toast, toggleSwitch } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Api = window.PinnApi;
    const t = I18n.t;
    const ov = snap.overview || {};

    let limitEnabled = Boolean(ov.month_limit_enabled);
    let autoDisc = Boolean(ov.month_limit_auto_disconn);
    let clearDayEn = Boolean(ov.clearday_enable);

    const gbVal = ov.month_limit_bytes > 0
      ? Number((ov.month_limit_bytes / 1e9).toFixed(2)).toString()
      : "200";
    const gbInput = el("input", {
      type: "number",
      className: "input num-tabular",
      min: "0",
      step: "0.1",
      value: gbVal,
    });
    const ratioInput = el("input", {
      type: "number",
      className: "input num-tabular",
      min: "10",
      max: "100",
      value: String(ov.month_limit_ratio || 80),
    });
    const clearDayInput = el("input", {
      type: "number",
      className: "input num-tabular",
      min: "1",
      max: "31",
      value: String(ov.clearday || 1),
    });

    const body = el("div", { style: "display:flex;flex-direction:column;gap:14px" }, [
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("overview.quotaEnable") }),
          toggleSwitch({ checked: limitEnabled, ariaLabel: t("overview.quotaEnable"), onChange: (v) => { limitEnabled = v; } }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("overview.quotaAutoDisc") }),
          toggleSwitch({ checked: autoDisc, ariaLabel: t("overview.quotaAutoDisc"), onChange: (v) => { autoDisc = v; } }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("overview.clearDayEnable") }),
          toggleSwitch({ checked: clearDayEn, ariaLabel: t("overview.clearDayEnable"), onChange: (v) => { clearDayEn = v; } }),
        ]),
      ]),
      el("div", { className: "form-grid" }, [
        el("label", { className: "field" }, [
          el("span", { className: "field-label", text: t("overview.quotaLimitGb") }),
          gbInput,
        ]),
        el("label", { className: "field" }, [
          el("span", { className: "field-label", text: t("overview.quotaRatio") }),
          ratioInput,
        ]),
        el("label", { className: "field field-full" }, [
          el("span", { className: "field-label", text: t("overview.clearDay") }),
          clearDayInput,
        ]),
      ]),
      el("div", { className: "btn-row", style: "padding-top:4px" }, [
        el("button", {
          type: "button",
          className: "btn btn-compact",
          text: t("overview.clearSession"),
          onClick: async () => {
            const res = await Api.rpcMutate("traffic.clear_stats", { type: 1 });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
        el("button", {
          type: "button",
          className: "btn btn-compact",
          text: t("overview.clearMonth"),
          onClick: async () => {
            const res = await Api.rpcMutate("traffic.clear_stats", { type: 2 });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
      ]),
    ]);

    openModal({
      title: t("overview.quotaEdit"),
      body,
      actions: [
        el("button", { type: "button", className: "btn", text: t("common.cancel"), onClick: closeModal }),
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: t("common.save"),
          onClick: async () => {
            const gbNum = Math.max(0, Number(gbInput.value || 0));
            const valueBytes = Math.round(gbNum * 1e9);
            const ratio = Math.max(0, Math.min(100, Math.round(Number(ratioInput.value || 80))));
            const day = Math.max(1, Math.min(31, Math.round(Number(clearDayInput.value || 1))));
            const r1 = await Api.rpcMutate("traffic.set_month_limit", {
              enable: limitEnabled,
              value_bytes: valueBytes,
              ratio,
              overflow_auto_disconn: autoDisc,
            });
            if (!r1.ok) {
              toast(I18n.errText(r1.error), "danger");
              return;
            }
            const r2 = await Api.rpcMutate("traffic.set_clear_day", {
              enable: clearDayEn,
              clearday: day,
            });
            if (!r2.ok) {
              toast(I18n.errText(r2.error), "danger");
              return;
            }
            toast(t("common.saved"), "ok");
            closeModal();
            ctx.rerender();
          },
        }),
      ],
    });
  }

  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const c of Array.isArray(children) ? children : [children]) {
        if (c) node.appendChild(c);
      }
    }
    return node;
  }

  function clientIconName(c) {
    if (/^(ecm|rndis|ncm|usb|cdc)/i.test(c.dev || "") || c.band === "USB") return "usb";
    const name = String(c.hostname || "").toLowerCase();
    if (/iphone|phone|android|pixel|xiaomi|huawei|oppo|vivo/.test(name)) return "phone";
    if (/ipad|tablet|kindle/.test(name)) return "tablet";
    return "laptop";
  }

  function buildTopologySvg(snap, ratText, ctx) {
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const t = I18n.t;
    const m = snap.maintenance || {};
    const reg = (snap.device && snap.device.regulatory) || {};
    const clients = ((snap.clients && snap.clients.list) || []).slice(0, 4);

    // Strictly dynamic router label & version — zero hardcoded model or stock version
    const routerLabel = reg.model_display || t("app.short");
    const routerVer = m.release_version ? m.release_version.split("+")[0] : t("app.name");

    const W = 560;
    const H = 266;
    const cx = W / 2;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "topo-svg", role: "img", "aria-label": t("overview.topology") });

    // Link: Internet (top) -> Router (middle)
    svg.appendChild(svgEl("path", {
      d: `M ${cx} 56 L ${cx} 102`,
      class: "topo-link",
    }));

    // Links: Router (middle) -> Online Clients (bottom row, up to 4)
    const count = clients.length;
    const clientXs = count === 1 ? [cx]
      : count === 2 ? [170, 390]
      : count === 3 ? [104, cx, 456]
      : [76, 208, 352, 484];

    for (let i = 0; i < count; i++) {
      const tx = clientXs[i];
      svg.appendChild(svgEl("path", {
        d: `M ${cx} 150 C ${cx} 182, ${tx} 166, ${tx} 192`,
        class: "topo-link",
      }));
    }

    // Node 1: Internet (clicks -> #cellular)
    const netNode = svgEl("g", { class: "topo-node", tabindex: "0", role: "link" }, [
      svgEl("rect", { x: cx - 22, y: 12, width: 44, height: 44, rx: 14, class: "topo-node-box" }),
      svgEl("g", { transform: `translate(${cx - 10}, 24) scale(0.84)`, stroke: "currentColor", fill: "none", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" }, [
        svgEl("path", { d: Icons.PATHS.cloud }),
      ]),
      svgEl("text", { x: cx, y: 72, class: "topo-label" }),
      svgEl("text", { x: cx, y: 86, class: "topo-sub" }),
    ]);
    netNode.querySelectorAll("text")[0].textContent = t("overview.internet");
    netNode.querySelectorAll("text")[1].textContent = ratText;
    netNode.addEventListener("click", () => ctx.navigate("cellular"));
    svg.appendChild(netNode);

    // Node 2: Router Center Node (monochrome RF emblem + dynamic model/version, clicks -> #device)
    const routerNode = svgEl("g", { class: "topo-node topo-node-router", tabindex: "0", role: "link" }, [
      svgEl("rect", { x: cx - 26, y: 102, width: 52, height: 48, rx: 15, class: "topo-node-box" }),
      svgEl("g", { transform: `translate(${cx - 14}, 112) scale(0.88)` }, [
        svgEl("path", { d: "M8.2 21.8 A11 11 0 1 1 23.8 21.8", fill: "none", stroke: "currentColor", "stroke-width": "2.1", "stroke-linecap": "round" }),
        svgEl("path", { d: "M11.2 19.3 A6.6 6.6 0 1 1 20.8 19.3", fill: "none", stroke: "currentColor", "stroke-width": "2.1", "stroke-linecap": "round" }),
        svgEl("circle", { cx: "16", cy: "14.8", r: "2.5", class: "pinn-emblem-dot" }),
        svgEl("line", { x1: "16", y1: "19.4", x2: "16", y2: "27.2", stroke: "currentColor", "stroke-width": "2.1", "stroke-linecap": "round" }),
      ]),
      svgEl("text", { x: cx, y: 166, class: "topo-label" }),
      svgEl("text", { x: cx, y: 180, class: "topo-sub" }),
    ]);
    routerNode.querySelectorAll("text")[0].textContent = routerLabel.slice(0, 22);
    routerNode.querySelectorAll("text")[1].textContent = routerVer;
    routerNode.addEventListener("click", () => ctx.navigate("device"));
    svg.appendChild(routerNode);

    // Client Nodes (up to 4, click -> #clients)
    if (count === 0) {
      const emptyTxt = svgEl("text", { x: cx, y: 224, class: "topo-sub" });
      emptyTxt.textContent = t("overview.clientsEmpty");
      svg.appendChild(emptyTxt);
    } else {
      for (let i = 0; i < count; i++) {
        const c = clients[i];
        const tx = clientXs[i];
        const iconKey = clientIconName(c);
        const rawName = c.hostname || I18n.maskMac(c.mac);
        const label = rawName.length > 14 ? `${rawName.slice(0, 13)}…` : rawName;
        const sub = c.band || c.dev || "LAN";
        const cNode = svgEl("g", { class: "topo-node", tabindex: "0", role: "link" }, [
          svgEl("rect", { x: tx - 21, y: 192, width: 42, height: 42, rx: 13, class: "topo-node-box" }),
          svgEl("g", { transform: `translate(${tx - 9.5}, 203.5) scale(0.8)`, stroke: "currentColor", fill: "none", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" }, [
            svgEl("path", { d: Icons.PATHS[iconKey] || Icons.PATHS.laptop }),
          ]),
          svgEl("text", { x: tx, y: 249, class: "topo-label" }),
          svgEl("text", { x: tx, y: 262, class: "topo-sub" }),
        ]);
        cNode.querySelectorAll("text")[0].textContent = label;
        cNode.querySelectorAll("text")[1].textContent = sub;
        cNode.addEventListener("click", () => ctx.navigate("clients"));
        svg.appendChild(cNode);
      }
    }

    return svg;
  }

  function wiredClientText(list, total) {
    const wired = Array.isArray(list)
      ? ["USB", "LAN"].map((band) => [band, list.filter((c) => c.band === band).length])
      : [["USB/LAN", total]];
    return wired.filter(([, count]) => count > 0).map(([band, count]) => ` · ${band}: ${count}`).join("");
  }

  function networkMode(net, t) {
    if (net.effective_state === "degraded") return { text: t("overview.netOpt.degraded"), tone: "warn" };
    if (net.mode === "low_latency" || net.effective_state === "sw_shaping") {
      return { text: t("overview.netOpt.lowLatency"), tone: "accent" };
    }
    if (net.mode === "auto") {
      return net.effective_state === "auto_active_sw" || net.shaping_active === true
        ? { text: t("overview.netOpt.autoActive"), tone: "accent" }
        : { text: t("overview.netOpt.autoIdle"), tone: "ok" };
    }
    return { text: t("overview.netOpt.throughput"), tone: "ok" };
  }

  function render(rootEl, ctx) {
    const { el } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const CellMeta = window.PinnCellularMeta;
    const t = I18n.t;
    const en = I18n.isEn();
    const snap = ctx.snapshot;
    if (!snap) return;

    const ov = snap.overview || {};
    const dev = snap.device || {};
    const m = snap.maintenance || {};
    const cell = snap.cellular || {};
    const sim = cell.sim || {};
    const radio = cell.radio || {};
    const qos = cell.qos || {};
    const pdu = cell.pdu || {};
    const diag = I18n.localizeDiagnosis(ov.diagnosis, ov);
    const clientsList = snap.clients?.list || [];
    const wiredText = wiredClientText(snap.clients?.list, ov.clients_lan);
    const diagLvl = diag.level === "danger" ? "danger" : diag.level === "warn" ? "warn" : "ok";

    const opLabel = CellMeta.operatorState(snap, en);
    const ratText = CellMeta.ratDetailed(snap, en);
    const ratCls = CellMeta.ratBadgeClass(snap);
    const caText = CellMeta.caState(snap, en);
    const batPct = Number(ov.battery_pct ?? dev.battery_pct ?? 0);
    const curMa = dev.battery_current_ua != null ? `${Math.round(dev.battery_current_ua / 1000)} mA` : "";
    const directLabel = ov.direct_power_supply
      ? `${t("overview.directPower")}${curMa ? ` · ${curMa}` : ""}`
      : (curMa || formatEta(ov.battery_eta || dev.battery_eta, I18n));

    // ---- BAND 0: 1-Line Live Conclusion Strip ----
    const net = snap.network && typeof snap.network === "object" && !Array.isArray(snap.network)
      ? snap.network : null;
    const mode = net && networkMode(net, t);
    const battery = t("overview.batPct", { pct: batPct });
    const stack = ov.ipv4_connected
      ? (ov.ipv6_connected ? "both" : "v4Only")
      : (ov.ipv6_connected ? "v6Only" : "offline");
    const band0 = el("section", { className: `ov-summary-bar diag-bar level-${diagLvl}` }, [
      el("div", { className: "ov-summary-left" }, [
        el("span", { className: `status-dot ${diagLvl}` }),
        el("span", { className: "ov-summary-headline", text: diag.headline || t(`overview.diag${diagLvl[0].toUpperCase()}${diagLvl.slice(1)}`) }),
        el("span", { className: "ov-summary-item num-tabular",
          text: ov.direct_power_supply ? `${battery} · ${t("overview.directPower")}` : battery }),
        el("span", { className: "ov-summary-item num-tabular", text: t("overview.onlineCount", { n: ov.clients_online || 0 }) }),
      ]),
      el("div", { className: "btn-row ov-summary-pills" }, [
        mode ? el("a", {
          href: "#network", className: `pill pill-link ${mode.tone}`,
          "aria-label": t("overview.netOptAria"),
          onClick: (ev) => {
            if (ctx && typeof ctx.navigate === "function") {
              ev.preventDefault();
              ctx.navigate("network");
            }
          },
        }, [Icons.svgIcon("bolt", "icon-xs"), el("span", { text: mode.text })]) : null,
        el("span", { className: `pill ${stack === "offline" ? "warn" : "ok"}`, text: t(`overview.dualStack.${stack}`) }),
      ]),
    ]);
    rootEl.appendChild(band0);

    // ---- BAND 1 (1.45fr : 1fr): Cellular Signal Hero + 2x3 Real System Telemetry ----
    const carriersCount = Array.isArray(radio.carriers) ? radio.carriers.length : (ov.ca_cc_count || 0);
    const qosSummary = qos.valid
      ? `QCI ${qos.qci}${qos.qci2 ? `/${qos.qci2}` : ""} · ↓${I18n.fmtAmbr(qos.ambr_dl_mbps)} / ↑${I18n.fmtAmbr(qos.ambr_ul_mbps)}`
      : t("common.unknown");

    const band1Left = el("section", { className: "panel surface" }, [
      el("div", { className: "hero-header" }, [
        el("div", { className: "hero-operator" }, [
          el("span", { className: ratCls, text: ratText }),
          renderSignalBars(ov.signal_bars, ov.signal_bars <= 1),
          el("span", { className: "hero-op-inline", text: opLabel }),
          el("span", { className: "pill", text: `${t("overview.simLabel", { slot: sim.current_slot || 1 })}${sim.modem_state === "registered" ? ` · ${t("overview.registered")}` : ""}` }),
        ]),
        el("a", { href: "#cellular", className: "btn btn-ghost btn-compact hero-action-link" }, [
          el("span", { text: t("nav.cellular") }),
          Icons.svgIcon("arrow", "icon-sm"),
        ]),
      ]),
      el("div", { className: "ov-signal-grid" }, [
        el("div", { className: "ov-signal-col" }, [
          el("span", { className: "metric-k", text: "RSRP" }),
          el("div", { className: "ov-signal-val" }, [
            el("span", { text: ov.rsrp ? String(ov.rsrp) : "—" }),
            ov.rsrp ? el("span", { className: "ov-signal-unit", text: "dBm" }) : null,
          ]),
        ]),
        el("div", { className: "ov-signal-col" }, [
          el("span", { className: "metric-k", text: "RSRQ" }),
          el("div", { className: "ov-signal-val" }, [
            el("span", { text: ov.rsrq ? String(ov.rsrq) : "—" }),
            ov.rsrq ? el("span", { className: "ov-signal-unit", text: "dB" }) : null,
          ]),
        ]),
        el("div", { className: "ov-signal-col" }, [
          el("span", { className: "metric-k", text: "SINR" }),
          el("div", { className: "ov-signal-val" }, [
            el("span", { text: ov.sinr !== "" && ov.sinr != null ? String(ov.sinr) : "—" }),
            ov.sinr !== "" && ov.sinr != null ? el("span", { className: "ov-signal-unit", text: "dB" }) : null,
          ]),
        ]),
      ]),
      el("div", { className: "panel-head" }, [
        el("div", { className: "row-label" }, [
          el("span", { className: "row-title num-tabular", text: `${carriersCount > 0 ? t("overview.carriersActive", { n: carriersCount }) : ""} · ${caText}`.replace(/^\s*·\s*/, "") }),
          el("span", { className: "row-desc num-tabular", text: `${t("overview.qosSummary")}: ${qosSummary}` }),
        ]),
      ]),
    ]);

    const cpuTemp = ov.cpu_temp_c ?? dev.cpu_temp_c;
    const batTemp = ov.battery_temp_c ?? dev.battery_temp_c;
    const throttled = dev.rf_throttled === true;
    const tempSub = throttled ? t("device.throttled")
      : dev.modem_temp_known && dev.modem_temp_c != null ? `${t("device.modem")} ${dev.modem_temp_c}°C`
      : `${t("overview.tempCpu")} / ${t("overview.tempBat")}`;
    const cpuDetail = [
      dev.cpu_freq_known && dev.cpu_freq_mhz > 0 && (dev.cpu_freq_mhz / 1000).toFixed(2) + " GHz",
      dev.cpu_governor,
    ].filter(Boolean).join(" · ");
    const size = kb => kb >= 1048576 ? (kb / 1048576).toFixed(2) + " GiB"
      : (kb / 1024).toFixed(kb < 102400 ? 1 : 0) + " MiB";
    const memDetail = dev.mem_known === true && dev.mem_used_kb != null && dev.mem_total_kb > 0
      ? size(dev.mem_used_kb) + " / " + size(dev.mem_total_kb) : t("common.unknown");
    const usageCell = (label, pct, detail) => el("div", { className: "ov-tel-cell" }, [
      el("span", { className: "metric-k", text: label }),
      el("div", { className: "ov-tel-val" }, pct == null ? [el("span", { text: "—" })] : [
        el("span", { text: String(pct) }),
        el("span", { className: "ov-signal-unit", text: "%" }),
      ]),
      el("span", { className: "ov-tel-sub num-tabular", text: detail }),
    ]);
    const degraded = net?.effective_state === "degraded";
    const shaping = net?.shaping_active === true || net?.effective_state === "sw_shaping" ||
      net?.effective_state === "auto_active_sw";
    const uptimeSub = diagLvl !== "ok" ? diag.suggestion || diag.headline
      : degraded ? t("overview.uptimeSub.degraded")
      : shaping ? t("overview.uptimeSub.sw")
      : net ? t("overview.uptimeSub.hw") : t("overview.uptimeSub.steady");

    const band1Right = el("section", { className: "panel surface" }, [
      el("div", { className: "ov-telemetry-grid" }, [
        usageCell(t("overview.cpuUsage"), dev.cpu_usage_known === true ? dev.cpu_usage_pct : null,
          cpuDetail || t(dev.cpu_usage_known === true ? "common.unknown" : "device.sampling")),
        usageCell(t("overview.memUsage"), dev.mem_known === true ? dev.mem_used_pct : null, memDetail),
        el("div", { className: "ov-tel-cell" }, [
          el("span", { className: "metric-k", text: t("overview.tempPair") }),
          el("div", { className: "ov-tel-val" }, [
            el("span", { text: cpuTemp != null ? `${cpuTemp}°` : "—" }),
            batTemp != null ? el("span", { className: "ov-signal-unit", text: `/ ${batTemp}°C` }) : null,
          ]),
          el("span", { className: throttled ? "ov-tel-sub is-warn" : "ov-tel-sub", text: tempSub }),
        ]),
        el("div", { className: "ov-tel-cell" }, [
          el("span", { className: "metric-k", text: t("overview.uptime") }),
          el("div", { className: "ov-tel-val", text: I18n.fmtDuration(ov.uptime_sec) }),
          el("span", { className: diagLvl !== "ok" || degraded ? "ov-tel-sub is-warn" : "ov-tel-sub", text: uptimeSub }),
        ]),
        el("div", { className: "ov-tel-cell" }, [
          el("span", { className: "metric-k", text: t("overview.activeSlot") }),
          el("div", { className: "ov-tel-val", text: t("common.slotLabel", { slot: m.current_slot || "—" }) }),
          el("span", { className: "ov-tel-sub num-tabular", text: m.trial_boot ? `${t("common.slotTrial", { slot: m.current_slot || "—" })} (${m.failed_attempts ?? 0}/${m.max_attempts ?? 7})` : t("common.online") }),
        ]),
        el("div", { className: "ov-tel-cell" }, [
          el("span", { className: "metric-k", text: t("overview.wanBearer") }),
          el("div", { className: "ov-tel-val mono", text: pdu.ipv4_addr || t("common.unknown") }),
          el("span", { className: "ov-tel-sub mono", text: `${pdu.ipv4_dev || "wan"} · ${ov.ipv6_connected ? "IPv4 + IPv6" : ov.ipv4_connected ? "IPv4" : t("common.offline")}` }),
        ]),
      ]),
    ]);
    rootEl.appendChild(el("div", { className: "grid-asymmetric" }, [band1Left, band1Right]));

    // ---- BAND 2 (1.45fr : 1fr): 4-KPI Grid + 3-Col Traffic & Quota Card ----
    const dlSp = splitSpeed(ov.dl_bps, ov.traffic_speed_valid);
    const ulSp = splitSpeed(ov.ul_bps, ov.traffic_speed_valid);
    const kpiGrid = el("div", { className: "grid-4-kpi" }, [
      el("div", { className: "kpi-tile surface" }, [
        el("div", { className: "kpi-tile-head" }, [el("span", { text: t("overview.dl") }), Icons.svgIcon("down", "icon-sm")]),
        el("div", { className: "kpi-tile-val" }, [el("span", { text: dlSp.num }), dlSp.unit ? el("span", { className: "kpi-tile-unit", text: dlSp.unit }) : null]),
        el("div", { className: "kpi-tile-sub", text: pdu.ipv4_dev || (ov.wan_connected ? t("common.online") : t("common.offline")) }),
      ]),
      el("div", { className: "kpi-tile surface" }, [
        el("div", { className: "kpi-tile-head" }, [el("span", { text: t("overview.ul") }), Icons.svgIcon("up", "icon-sm")]),
        el("div", { className: "kpi-tile-val" }, [el("span", { text: ulSp.num }), ulSp.unit ? el("span", { className: "kpi-tile-unit", text: ulSp.unit }) : null]),
        el("div", { className: "kpi-tile-sub", text: ov.active_band || t("common.unknown") }),
      ]),
      el("div", { className: "kpi-tile surface" }, [
        el("div", { className: "kpi-tile-head" }, [el("span", { text: t("overview.battery") }), Icons.svgIcon("battery", "icon-sm")]),
        el("div", { className: "kpi-tile-val" }, [el("span", { text: String(batPct) }), el("span", { className: "kpi-tile-unit", text: "%" })]),
        el("div", { className: "kpi-tile-sub", text: directLabel }),
      ]),
      el("div", { className: "kpi-tile surface" }, [
        el("div", { className: "kpi-tile-head" }, [el("span", { text: t("overview.clientsCard") }), Icons.svgIcon("devices", "icon-sm")]),
        el("div", { className: "kpi-tile-val", text: String(ov.clients_online || 0) }),
        el("div", { className: "kpi-tile-sub num-tabular", text: `5G: ${ov.clients_5g || 0} · 2.4G: ${ov.clients_2g || 0}${wiredText}` }),
      ]),
    ]);

    const sessionTotal = (ov.session_rx_bytes || 0) + (ov.session_tx_bytes || 0);
    const monthTotal = (ov.month_rx_bytes || 0) + (ov.month_tx_bytes || 0);
    const hasLimit = Boolean(ov.month_limit_enabled && ov.month_limit_bytes > 0);
    const remainBytes = hasLimit ? Math.max(0, ov.month_limit_bytes - monthTotal) : -1;
    const limitPct = hasLimit ? Math.min(100, Math.round((monthTotal / ov.month_limit_bytes) * 100)) : 0;
    const limitTone = limitPct >= 95 ? "danger" : limitPct >= (ov.month_limit_ratio || 80) ? "warn" : "ok";

    const trafficCard = el("section", { className: "panel surface", style: "justify-content:space-between" }, [
      el("div", { className: "ov-traffic-cols" }, [
        el("div", { className: "ov-traffic-col" }, [
          el("span", { className: "metric-k", text: t("overview.sessionTraffic") }),
          el("span", { className: "ov-traffic-val", text: ov.traffic_session_valid ? I18n.fmtBytes(sessionTotal) : "—" }),
        ]),
        el("div", { className: "ov-traffic-col" }, [
          el("span", { className: "metric-k", text: t("overview.monthTraffic") }),
          el("span", { className: "ov-traffic-val", text: ov.traffic_month_valid ? I18n.fmtBytes(monthTotal) : "—" }),
        ]),
        el("div", { className: "ov-traffic-col" }, [
          el("span", { className: "metric-k", text: t("overview.monthRemain") }),
          el("span", { className: "ov-traffic-val", text: hasLimit ? I18n.fmtBytes(remainBytes) : t("overview.unlimited") }),
        ]),
      ]),
      el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
        el("div", { className: "progress-track" }, el("div", { className: `progress-fill ${hasLimit ? limitTone : "accent"}`, style: `width:${hasLimit ? limitPct : 100}%` })),
        el("div", { className: "panel-head" }, [
          el("span", {
            className: "field-hint num-tabular",
            text: hasLimit
              ? (ov.clearday_enable
                  ? t("overview.quotaSummary", { limit: I18n.fmtBytes(ov.month_limit_bytes), day: ov.clearday || 1 })
                  : t("overview.quotaSummaryNoDay", { limit: I18n.fmtBytes(ov.month_limit_bytes) }))
              : t("overview.unlimited"),
          }),
          el("button", {
            type: "button",
            className: "btn btn-ghost btn-compact",
            text: t("overview.quotaEdit"),
            onClick: () => openQuotaModal(snap, ctx),
          }),
        ]),
      ]),
    ]);
    rootEl.appendChild(el("div", { className: "grid-asymmetric" }, [kpiGrid, trafficCard]));

    // ---- BAND 3 (1.45fr : 1fr): Interactive Dynamic SVG Topology + Connected Clients Quick List ----
    const topoPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("overview.topology") }),
        el("span", { className: "pill num-tabular", text: `${clientsList.length} ${t("overview.clientsCard")}` }),
      ]),
      el("div", { className: "topo-wrap" }, buildTopologySvg(snap, ratText, ctx)),
    ]);

    const clientsQuick = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("overview.connectedClients") }),
        el("a", { href: "#clients", className: "btn btn-ghost btn-compact" }, [
          el("span", { text: t("overview.allClients") }),
          Icons.svgIcon("arrow", "icon-sm"),
        ]),
      ]),
      clientsList.length === 0
        ? el("div", { className: "field-hint", text: t("overview.clientsEmpty") })
        : el("div", { className: "list-rows" }, clientsList.slice(0, 5).map((c) =>
            el("a", {
              href: "#clients",
              className: "client-quick-row",
              onClick: (ev) => {
                ev.preventDefault();
                ctx.navigate("clients");
              },
            }, [
              el("div", { className: "row-label" }, [
                el("span", { className: "row-title", text: c.hostname || I18n.maskMac(c.mac) }),
                el("span", { className: "row-desc mono", text: c.ipv4 || t("common.unknown") }),
              ]),
              el("div", { className: "client-quick-right" }, [
                el("span", { style: "font-size:12px;font-weight:600;color:var(--ok-text)", text: t("common.online") }),
                el("span", { className: "row-desc", text: c.band === "5G" ? "5 GHz" : c.band === "2.4G" ? "2.4 GHz" : (c.band || c.dev || "LAN") }),
              ]),
            ])
          )),
    ]);

    rootEl.appendChild(el("div", { className: "grid-asymmetric" }, [topoPanel, clientsQuick]));
  }

  return { render, wiredClientText };
});
