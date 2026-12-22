// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Cellular Page (#cellular)
 * Carriers PCC+SCC, QoS, Data/Roaming/Dial, RAT, Band Lock, Cell Lock, PLMN Scan/Select,
 * Dual-SIM verifying tracker, Read-Only Ephemeral Identity Reveal (ZERO IMEI write UI!).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.cellular = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  let identitySecret = null;
  let identityCountdown = 0;
  let identityTimer = null;
  let plmnData = null;
  let plmnPollTimer = null;
  let plmnReconnect = true;
  let simSwitchVerifying = false;
  let simPollTimer = null;
  let activeBandTab = "nr_sa";

  function clearIdentityState(rerender) {
    identitySecret = null;
    identityCountdown = 0;
    if (identityTimer) {
      clearInterval(identityTimer);
      identityTimer = null;
    }
    if (typeof rerender === "function") rerender();
  }

  function parseBandSet(csv) {
    const set = new Set();
    String(csv || "").split(",").forEach((s) => {
      const n = Number(s.trim());
      if (Number.isInteger(n) && n > 0) set.add(n);
    });
    return set;
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toggleSwitch, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const CellMeta = window.PinnCellularMeta;
    const Api = window.PinnApi;
    const t = I18n.t;
    const en = I18n.isEn();
    const snap = ctx.snapshot;
    if (!snap) return;

    const cell = snap.cellular || {};
    const radio = cell.radio || {};
    const sim = cell.sim || {};
    const qos = cell.qos || {};
    const pdu = cell.pdu || {};
    const locks = cell.locks || {};
    const carriers = Array.isArray(radio.carriers) ? radio.carriers : [];

    function mobileCarrier(c) {
      const signal = (n, unit) => n == null || n === "" ? "—" : `${n} ${unit}`;
      const state = c.state === "active" || c.state === "inactive" ? t(`cellular.${c.state}`) : "—";
      const metrics = [
        [t("cellular.pci"), c.pci >= 0 && c.pci != null ? c.pci : "—"],
        [t("cellular.arfcn"), c.arfcn >= 0 && c.arfcn != null ? c.arfcn : "—"],
        [t("cellular.state"), state],
        ["RSRP", signal(c.rsrp, "dBm")], ["RSRQ", signal(c.rsrq, "dB")], ["SINR", signal(c.sinr, "dB")],
      ];
      return el("article", { className: "carrier-mobile-card num-tabular" }, [
        el("div", { className: "carrier-heading" }, [
          el("span", { className: "pill", text: c.role || "—" }),
          el("strong", { text: c.rat || "—" }), el("strong", { text: c.band || "—" }),
          el("span", { text: signal(c.bw_mhz, "MHz") }),
        ]),
        el("dl", {}, metrics.map(([label, value]) => el("div", {}, [
          el("dt", { text: label }), el("dd", { text: value }),
        ]))),
      ]);
    }
    const policyKey = `cellular.policy.${radio.nr_5ga_policy}`;
    const policy = I18n.DICT[en ? "en" : "zh-CN"][policyKey] ? t(policyKey) : t("common.unknown");

    // 1. Dynamic Carriers Table (PCC + SCC)
    const carrierPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.carriers") }),
        el("div", { className: "btn-row" }, [
          el("span", { className: CellMeta.ratBadgeClass(snap), text: CellMeta.ratDetailed(snap, en) }),
          el("span", { className: "pill", text: CellMeta.operatorState(snap, en) }),
          CellMeta.aggregateBw(snap) ? el("span", { className: "pill accent", text: CellMeta.aggregateBw(snap) }) : null,
        ]),
      ]),
      carriers.length === 0
        ? el("div", { className: "field-hint", text: t("cellular.noCarriers") })
        : el("div", { className: "table-wrap carrier-desktop" }, el("table", { className: "data-table" }, [
            el("thead", {}, el("tr", {}, [
              el("th", { text: t("cellular.role") }),
              el("th", { text: t("cellular.rat") }),
              el("th", { text: t("cellular.band") }),
              el("th", { text: t("cellular.bw") }),
              el("th", { text: t("cellular.pci") }),
              el("th", { text: t("cellular.arfcn") }),
              el("th", { text: "RSRP" }),
              el("th", { text: "RSRQ" }),
              el("th", { text: "SINR" }),
            ])),
            el("tbody", {}, carriers.map((c) => el("tr", {}, [
              el("td", {}, el("span", { className: `pill ${c.role === "PCC" ? "accent" : ""}`, text: c.role || "SCC" })),
              el("td", { className: "num-tabular", text: c.rat || "—" }),
              el("td", { className: "num-tabular", style: "font-weight:700", text: c.band || "—" }),
              el("td", { className: "num-tabular", text: c.bw_mhz ? `${c.bw_mhz} MHz` : "—" }),
              el("td", { className: "mono", text: c.pci != null ? String(c.pci) : "—" }),
              el("td", { className: "mono", text: c.arfcn != null ? String(c.arfcn) : "—" }),
              el("td", { className: "num-tabular", text: c.rsrp ? `${c.rsrp} dBm` : "—" }),
              el("td", { className: "num-tabular", text: c.rsrq ? `${c.rsrq} dB` : "—" }),
              el("td", { className: "num-tabular", text: c.sinr ? `${c.sinr} dB` : "—" }),
            ]))),
          ])),
      carriers.length ? el("div", { className: "carrier-mobile-list" }, carriers.map(mobileCarrier)) : null,
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row carrier-reading" }, [
          el("span", { className: "row-title", text: t("cellular.policy") }),
          el("span", { text: policy }),
        ]),
        el("div", { className: "list-row carrier-reading" }, [
          el("span", { className: "row-title", text: t("cellular.ca") }),
          el("span", { text: CellMeta.caState(snap, en) }),
        ]),
      ]),
    ]);
    rootEl.appendChild(carrierPanel);

    // 2. QoS + Data / Roaming / Dial / RAT Grid
    const qosPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.qosTitle") }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("cellular.qci") }),
          el("span", { className: "row-value num-tabular", text: qos.valid && qos.qci ? `${qos.qci}${qos.qci2 ? ` / ${qos.qci2}` : ""}` : t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("cellular.ambrDl") }),
          el("span", { className: "row-value num-tabular", text: qos.valid ? I18n.fmtAmbr(qos.ambr_dl_mbps) : t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("cellular.ambrUl") }),
          el("span", { className: "row-value num-tabular", text: qos.valid ? I18n.fmtAmbr(qos.ambr_ul_mbps) : t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("cellular.dnn") }),
          el("span", { className: "row-value mono", text: (qos.valid && qos.dnn) || t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: `${t("cellular.ipInfo")} (IPv4)` }),
          el("span", { className: "row-value mono", text: pdu.ipv4_addr ? `${pdu.ipv4_addr} (${pdu.ipv4_dev || "wan"})` : t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: `${t("cellular.ipInfo")} (IPv6)` }),
          el("span", { className: "row-value mono", style: "font-size:12px", text: pdu.ipv6_addr || t("common.unknown") }),
        ]),
      ]),
    ]);

    const ratModes = ["WL_AND_5G", "Only_5G", "Only_LTE", "LTE_AND_5G", "WCDMA_AND_LTE", "Only_WCDMA"]
      .map(value => ({ value, label: t("cellular.mode." + value) }));
    const ratSelect = el("select", { className: "select" }, ratModes.map((m) =>
      el("option", { value: m.value, text: m.label, selected: radio.net_select === m.value })
    ));

    const dataPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.dataTitle") }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("cellular.dataEnable") }),
          toggleSwitch({
            checked: Boolean(pdu.data_enable),
            ariaLabel: t("cellular.dataEnable"),
            onChange: async (v) => {
              const res = await Api.rpcMutate("cellular.set_data", { enable: v });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
            },
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("cellular.roamEnable") }),
          toggleSwitch({
            checked: Boolean(pdu.roam_enable),
            ariaLabel: t("cellular.roamEnable"),
            onChange: async (v) => {
              const res = await Api.rpcMutate("cellular.set_data", { roam_enable: v });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
            },
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("cellular.dialMode") }),
          segmentedControl({
            value: pdu.connect_mode === 2 ? "manual" : "auto",
            options: [
              { value: "auto", label: t("cellular.dialAuto") },
              { value: "manual", label: t("cellular.dialManual") },
            ],
            onChange: async (val) => {
              const res = await Api.rpcMutate("cellular.set_data", { connect_mode: val === "manual" ? 2 : 1 });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
            },
          }),
        ]),
      ]),
      el("div", { className: "field" }, [
        el("span", { className: "field-label", text: t("cellular.ratTitle") }),
        el("span", { className: "field-hint", text: t("cellular.ratHint") }),
        el("div", { className: "input-group" }, [
          ratSelect,
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: t("common.apply"),
            onClick: async () => {
              const res = await Api.rpcMutate("cellular.set_rat", { net_select: ratSelect.value });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
            },
          }),
        ]),
      ]),
    ]);
    rootEl.appendChild(el("div", { className: "grid-2" }, [qosPanel, dataPanel]));

    // 3. Band Lock Chips + Cell Lock
    const selectedMap = {
      nr_sa: parseBandSet(locks.nr_sa_band_lock),
      nr_nsa: parseBandSet(locks.nr_nsa_band_lock),
      lte: parseBandSet(locks.lte_band),
    };
    const chipsBox = el("div", { className: "chip-grid" });

    function renderBandChips() {
      chipsBox.textContent = "";
      const list = activeBandTab === "lte" ? CellMeta.LTE_BANDS : CellMeta.NR_BANDS;
      const prefix = activeBandTab === "lte" ? "B" : "n";
      const curSet = selectedMap[activeBandTab];
      for (const b of list) {
        const isSel = curSet.has(b);
        chipsBox.appendChild(el("button", {
          type: "button",
          className: `chip-btn${isSel ? " selected" : ""}`,
          text: `${prefix}${b}`,
          onClick: () => {
            ctx.markDirty();
            if (curSet.has(b)) curSet.delete(b);
            else curSet.add(b);
            renderBandChips();
          },
        }));
      }
    }
    renderBandChips();

    const bandPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.bandLockTitle") }),
        segmentedControl({
          value: activeBandTab,
          options: [
            { value: "nr_sa", label: t("cellular.bandNrSa") },
            { value: "nr_nsa", label: t("cellular.bandNrNsa") },
            { value: "lte", label: t("cellular.bandLte") },
          ],
          onChange: (v) => {
            activeBandTab = v;
            renderBandChips();
          },
        }),
      ]),
      chipsBox,
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn",
          text: t("cellular.selectAll"),
          onClick: () => {
            const list = activeBandTab === "lte" ? CellMeta.LTE_BANDS : CellMeta.NR_BANDS;
            ctx.markDirty();
            selectedMap[activeBandTab] = new Set(list);
            renderBandChips();
          },
        }),
        el("button", {
          type: "button", className: "btn", text: t("cellular.cnCommon"),
          onClick: () => {
            ctx.markDirty();
            selectedMap[activeBandTab] = new Set(activeBandTab === "lte" ?
              [1, 3, 5, 8, 34, 38, 39, 40, 41] : [1, 3, 5, 8, 28, 41, 78, 79]);
            renderBandChips();
          },
        }),
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: t("cellular.applyBands"),
          onClick: async () => {
            const cur = Array.from(selectedMap[activeBandTab]).sort((a, b) => a - b);
            if (!cur.length) {
              toast(I18n.errText("missing_band_lock_fields"), "warn");
              return;
            }
            const key = activeBandTab === "nr_sa" ? "nr_sa_bands" : activeBandTab === "nr_nsa" ? "nr_nsa_bands" : "lte_bands";
            const res = await Api.rpcMutate("cellular.set_band_lock", { [key]: cur.join(",") });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
        el("button", {
          type: "button",
          className: "btn",
          text: t("cellular.resetBandLocks"),
          onClick: async () => {
            const res = await Api.rpcMutate("cellular.reset_locks", { scope: "band" });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
        el("button", {
          type: "button",
          className: "btn",
          text: t("cellular.resetAllLocks"),
          onClick: async () => {
            const res = await Api.rpcMutate("cellular.reset_locks", { scope: "all" });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
      ]),
    ]);
    rootEl.appendChild(bandPanel);

    // 4. Cell Lock + Dual-SIM Switch
    const cellRatSel = el("select", { className: "select" }, [
      el("option", { value: "NR", text: "5G NR" }),
      el("option", { value: "LTE", text: "4G LTE" }),
    ]);
    const cellPciInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "282" }) });
    const cellArfcnInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "627264" }) });
    const cellBandInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "78" }) });
    const cellScsInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "30" }) });

    const pcc = carriers.find(c => c.role === "PCC" && ["NR", "LTE"].includes(c.rat));
    const cellLockPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.cellLockTitle") }),
        el("span", { className: "pill mono", text: `NR: ${locks.lock_nr_cell || "—"} · LTE: ${locks.lock_lte_cell || "—"}` }),
      ]),
      el("div", { className: "form-grid" }, [
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.cellRat") }), cellRatSel]),
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.cellPci") }), cellPciInp]),
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.cellArfcn") }), cellArfcnInp]),
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.cellBand") }), cellBandInp]),
        el("label", { className: "field field-full" }, [el("span", { className: "field-label", text: t("cellular.cellScs") }), cellScsInp]),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: t("cellular.fillPcc"),
          disabled: !pcc,
          onClick: () => {
            cellRatSel.value = pcc.rat;
            cellPciInp.value = pcc.pci >= 0 && pcc.pci != null ? String(pcc.pci) : "";
            cellArfcnInp.value = pcc.arfcn > 0 ? String(pcc.arfcn) : "";
            cellBandInp.value = String(pcc.band || "").replace(/^[nB]/i, "");
            cellScsInp.value = "";
            ctx.markDirty();
          },
        }),
        el("button", {
          type: "button", className: "btn btn-primary",
          text: t("cellular.lockCell"),
          onClick: async () => {
            const payload = {
              rat: cellRatSel.value,
              pci: cellPciInp.value.trim(),
              arfcn: cellArfcnInp.value.trim(),
            };
            if (!/^\d{1,4}$/.test(payload.pci) || Number(payload.pci) > (payload.rat === "NR" ? 1007 : 503))
              return toast(I18n.errText("invalid_pci"), "warn");
            if (!/^\d{1,10}$/.test(payload.arfcn) || !Number(payload.arfcn))
              return toast(I18n.errText("invalid_arfcn"), "warn");
            if (payload.rat === "NR") {
              if (!/^\d{1,3}$/.test(cellBandInp.value.trim()) || !Number(cellBandInp.value))
                return toast(I18n.errText("invalid_band"), "warn");
              if (cellScsInp.value.trim() && !/^\d{2,3}$/.test(cellScsInp.value.trim()))
                return toast(I18n.errText("invalid_scs"), "warn");
              payload.band = cellBandInp.value.trim();
              if (cellScsInp.value.trim()) payload.scs = cellScsInp.value.trim();
            }
            const res = await Api.rpcMutate("cellular.set_cell_lock", payload);
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          },
        }),
      ]),
    ]);

    const simPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.simTitle") }),
        el("span", { className: `pill ${simSwitchVerifying ? "warn" : "accent"}`, text: simSwitchVerifying ? t("common.verifying") : `${t("cellular.simCurrent")}: ${sim.current_slot || 1}` }),
      ]),
      simSwitchVerifying
        ? el("div", { className: "notice warn", text: t("cellular.simSwitching") })
        : null,
      segmentedControl({
        value: String(sim.current_slot || 1),
        full: true,
        options: [
          { value: "1", label: t("cellular.simSlot1"), disabled: simSwitchVerifying },
          { value: "2", label: t("cellular.simSlot2"), disabled: !sim.dual_sim_supported || simSwitchVerifying },
        ],
        onChange: async (val) => {
          const slot = Number(val);
          if (slot === sim.current_slot) return;
          simSwitchVerifying = true;
          ctx.rerender();
          const res = await Api.rpcMutate("cellular.switch_sim", { slot });
          if (res.ok && res.state === "verifying") {
            const opId = res.id || (res.data && res.data.op_id);
            const deadline = Date.now() + 28000;
            clearTimeout(simPollTimer);
            const pollSim = async () => {
              if (!Api.getState().authenticated) {
                simSwitchVerifying = false;
                return;
              }
              let terminalState = "";
              let terminalErr = "";
              if (opId) {
                const st = await Api.rpcRead("op.status", { op_id: opId });
                const recState = (st && st.data && st.data.state) || (st && st.state) || "";
                if (recState === "confirmed") {
                  terminalState = "confirmed";
                } else if (recState === "failed" || (st && st.error && st.error !== "op_not_found")) {
                  terminalState = "failed";
                  terminalErr = (st && st.data && st.data.error) || (st && st.error) || "sim_switch_failed";
                }
              }
              if (terminalState || Date.now() >= deadline) {
                await Api.fetchSnapshot(true);
                simSwitchVerifying = false;
                if (terminalState === "confirmed") {
                  toast(t("common.saved"), "ok");
                } else if (terminalState === "failed") {
                  toast(I18n.errText(terminalErr), "danger");
                } else {
                  toast(I18n.errText("sim_wan_verify_timeout"), "warn");
                }
                ctx.rerender();
                return;
              }
              simPollTimer = setTimeout(pollSim, 1800);
            };
            simPollTimer = setTimeout(pollSim, 1800);
          } else {
            simSwitchVerifying = false;
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            ctx.rerender();
          }
        },
      }),
    ]);

    // 5. Read-Only Ephemeral Identity Reveal Card (ZERO IMEI Write UI!)
    const idRows = [
      { k: "IMEI 1", v: identitySecret ? identitySecret.imei : "86•• •••• •••• •••" },
      { k: "IMEI 2", v: identitySecret ? identitySecret.imei2 : "86•• •••• •••• •••" },
      { k: "ICCID", v: identitySecret ? identitySecret.iccid : (sim.iccid_masked || t("common.unknown")) },
      { k: "IMSI", v: identitySecret ? identitySecret.imsi : "460• •••• •••• •••" },
      { k: "MSISDN", v: identitySecret ? (identitySecret.msisdn || t("common.unknown")) : "•••• ••••" },
    ];

    const identityPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.identityTitle") }),
        identitySecret
          ? el("span", { className: "pill warn num-tabular", text: t("cellular.identityCountdown", { sec: identityCountdown }) })
          : null,
      ]),
      el("p", { className: "panel-sub", text: t("cellular.identityNote") }),
      el("div", { className: "list-rows" }, idRows.map((r) =>
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: r.k }),
          el("span", { className: "row-value mono", text: r.v || t("common.unknown") }),
        ])
      )),
      el("div", { className: "btn-row" }, [
        identitySecret
          ? el("button", {
              type: "button",
              className: "btn",
              onClick: () => clearIdentityState(ctx.rerender),
            }, [Icons.svgIcon("eyeOff", "icon-sm"), el("span", { text: t("common.hide") })])
          : el("button", {
              type: "button",
              className: "btn btn-primary",
              onClick: async () => {
                const res = await Api.rpcRead("cellular.get_identity", {});
                if (!res.ok || !res.data) {
                  toast(I18n.errText(res.error), "danger");
                  return;
                }
                identitySecret = res.data;
                identityCountdown = 15;
                if (identityTimer) clearInterval(identityTimer);
                Api.registerEphemeralSecret(() => clearIdentityState(ctx.rerender), 15000);
                identityTimer = setInterval(() => {
                  identityCountdown -= 1;
                  if (identityCountdown <= 0) clearIdentityState(ctx.rerender);
                  else ctx.rerender();
                }, 1000);
                ctx.rerender();
              },
            }, [Icons.svgIcon("eye", "icon-sm"), el("span", { text: t("cellular.identityReveal") })]),
      ]),
    ]);

    rootEl.appendChild(el("div", { className: "grid-2" }, [
      cellLockPanel,
      el("div", { style: "display:flex;flex-direction:column;gap:16px" }, [simPanel, identityPanel]),
    ]));

    // 6. Manual PLMN Scan & Register (plmnReconnect hoisted to module scope)
    const isScanning = plmnData && plmnData.scan_status === "scanning";
    const plmnOps = (plmnData && Array.isArray(plmnData.operators)) ? plmnData.operators : [];

    async function pollPlmnStatus() {
      const res = await Api.rpcRead("cellular.plmn_status", {});
      if (res.ok && res.data) {
        plmnData = res.data;
        ctx.rerender();
        if (plmnData.scan_status === "scanning" || plmnData.reg_status === "registering") {
          clearTimeout(plmnPollTimer);
          plmnPollTimer = setTimeout(pollPlmnStatus, 1800);
        }
      }
    }

    const plmnPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("cellular.plmnTitle") }),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            disabled: isScanning,
            text: t("cellular.plmnScan"),
            onClick: async () => {
              const res = await Api.rpcMutate("cellular.plmn_scan", {});
              if (!res.ok) {
                toast(I18n.errText(res.error), "danger");
                return;
              }
              plmnData = { ...(plmnData || {}), scan_status: "scanning", operators: [] };
              ctx.rerender();
              setTimeout(pollPlmnStatus, 800);
            },
          }),
          el("button", {
            type: "button",
            className: "btn",
            text: t("cellular.plmnAuto"),
            onClick: async () => {
              const res = await Api.rpcMutate("cellular.plmn_select", { mode: "auto", reconnect: true });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              await pollPlmnStatus();
              ctx.rerender();
            },
          }),
        ]),
      ]),
      el("div", { className: "list-row", style: "border-top:none;padding:2px 0" }, [
        el("span", { className: "row-desc", text: t("cellular.plmnReconnect") }),
        toggleSwitch({ checked: plmnReconnect, ariaLabel: t("cellular.plmnReconnect"), onChange: (v) => { plmnReconnect = v; } }),
      ]),
      isScanning ? el("div", { className: "notice warn", text: t("cellular.plmnScanning") }) : null,
      plmnOps.length === 0
        ? el("div", { className: "field-hint", text: t("cellular.plmnEmpty") })
        : el("div", { className: "table-wrap plmn-results" }, el("table", { className: "data-table" }, [
            el("thead", {}, el("tr", {}, [
              el("th", { text: "PLMN" }),
              el("th", { text: t("cellular.rat") }),
              el("th", { text: t("cellular.state") }),
              el("th", { text: t("clients.actions") }),
            ])),
            el("tbody", {}, plmnOps.map((op) => el("tr", {}, [
              el("td", {}, `${CellMeta.localizeOperator(op.name, en, op.plmn)} (${op.plmn})`),
              el("td", {}, el("span", { className: "pill", text: op.rat_label || String(op.rat) })),
              el("td", {}, el("span", { className: `pill ${op.state === "current" ? "ok" : op.state === "forbidden" ? "danger" : ""}`, text: t("cellular.plmn." + (["current", "available", "forbidden"].includes(op.state) ? op.state : "unknown")) })),
              el("td", {}, el("button", {
                type: "button",
                className: "btn btn-compact",
                disabled: !op.selectable || isScanning,
                text: t("cellular.plmnRegister"),
                onClick: async () => {
                  const res = await Api.rpcMutate("cellular.plmn_select", {
                    mode: "manual",
                    plmn: op.plmn,
                    rat: op.rat,
                    reconnect: plmnReconnect,
                  });
                  toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                  setTimeout(pollPlmnStatus, 800);
                },
              })),
            ]))),
          ])),
    ]);
    rootEl.appendChild(plmnPanel);
  }

  return { render };
});
