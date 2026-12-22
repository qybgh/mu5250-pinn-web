// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Wi-Fi Page (#wifi)
 * Master/2.4G/5G/LBD/Guest/NFC switches, 2.4G/5G/Guest config form, Ephemeral QR + Passphrase modal,
 * Country Code selector + regdom readback, fq_codel and power-save controls.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.wifi = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  let activeTab = "5g";
  let rfEnhExpanded = false;
  let hashWatcherBound = false;
  const subscribedWifiApis = typeof WeakSet === "function" ? new WeakSet() : new Set();
  let deltaCache = null;
  let deltaRev = -1;
  let deltaLoading = false;
  let deltaReconciledSnapRev = null;
  let countryBusy = false;
  let mountedReloadControls = {
    countryBtn: null,
    countryIdleText: "",
    ccSel: null,
    rfEnhToggleBtn: null,
  };

  function isWifiHash() {
    if (typeof window === "undefined" || !window.location) return true;
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return raw === "wifi";
  }

  function ensureWifiLifecycleWatchers(Api) {
    if (!hashWatcherBound && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      hashWatcherBound = true;
      window.addEventListener("hashchange", () => {
        if (!isWifiHash()) {
          rfEnhExpanded = false;
        }
      });
    }
    if (Api && typeof Api.subscribe === "function" && !subscribedWifiApis.has(Api)) {
      subscribedWifiApis.add(Api);
      Api.subscribe((st) => {
        if (!st || !st.authenticated) {
          rfEnhExpanded = false;
        }
      });
    }
  }

  function resetState() {
    activeTab = "5g";
    rfEnhExpanded = false;
    deltaCache = null;
    deltaRev = -1;
    deltaLoading = false;
    deltaReconciledSnapRev = null;
    countryBusy = false;
    mountedReloadControls = {
      countryBtn: null,
      countryIdleText: "",
      ccSel: null,
      rfEnhToggleBtn: null,
    };
  }

  function markButtonBusy(node, busyLabel) {
    if (!node) return;
    node.disabled = true;
    if (node.classList && typeof node.classList.add === "function") node.classList.add("is-busy");
    if (typeof node.setAttribute === "function") node.setAttribute("aria-busy", "true");
    if (busyLabel) node.textContent = busyLabel;
  }

  function resetButtonBusy(node, idleLabel) {
    if (!node) return;
    node.disabled = false;
    if (node.classList && typeof node.classList.remove === "function") node.classList.remove("is-busy");
    if (typeof node.removeAttribute === "function") node.removeAttribute("aria-busy");
    if (idleLabel) node.textContent = idleLabel;
  }

  function clearMountedReloadBusy() {
    resetButtonBusy(mountedReloadControls.countryBtn, mountedReloadControls.countryIdleText);
    if (mountedReloadControls.ccSel) mountedReloadControls.ccSel.disabled = false;
    if (mountedReloadControls.rfEnhToggleBtn) mountedReloadControls.rfEnhToggleBtn.disabled = false;
  }

  function safeRerender(ctx) {
    if (!ctx || typeof ctx.rerender !== "function") return;
    try {
      ctx.rerender();
    } catch (_err) {
      // Preserve clean control state even if a page rerender callback fails.
    }
  }

  function isReloadDisconnectResult(res) {
    if (!res) return true;
    if (res.state === "unknown") return true;
    return [
      "write_outcome_unknown",
      "network_error",
      "offline",
      "connect_failed",
      "timeout",
    ].includes(res.error);
  }

  const COVERAGE_POWER = { eco: 30, standard: 70, wall: 100 };
  function coverageFor(power) {
    return Object.keys(COVERAGE_POWER).find(key => COVERAGE_POWER[key] === power) || "custom";
  }

  const CH_2G = ["auto", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13"];
  const CH_5G = ["auto", "36", "40", "44", "48", "52", "56", "60", "64", "100", "104", "108", "112", "116", "120", "124", "128", "132", "136", "140", "144", "149", "153", "157", "161", "165"];
  const HT_2G = ["HT20", "HT40", "HE20", "HE40", "EHT20", "EHT40"];
  const HT_5G = ["VHT20", "VHT40", "VHT80", "VHT160", "HE20", "HE40", "HE80", "HE160", "EHT20", "EHT40", "EHT80", "EHT160", "EHT320"];

  async function openQrSecretModal(band) {
    const { el, openModal, closeModal, renderQrCanvas, toast, copyText } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;

    const res = await Api.rpcRead("wifi.get_qr", { band });
    if (!res.ok || !res.data) {
      toast(I18n.errText(res.error), "danger");
      return;
    }

    const secret = res.data;
    let remaining = 15;
    let showPlain = false;
    let intervalId = null;

    const countdownPill = el("span", { className: "pill warn num-tabular", text: t("wifi.qrCountdown", { sec: remaining }) });
    const passVal = el("span", { className: "row-value mono", text: secret.key ? "••••••••••••" : t("common.disabled") });

    const cleanup = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
      secret.key = "";
      secret.payload = "";
      closeModal();
    };

    const unregister = Api.registerEphemeralSecret(cleanup, 15000);
    intervalId = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        unregister();
      } else {
        countdownPill.textContent = t("wifi.qrCountdown", { sec: remaining });
      }
    }, 1000);

    const body = el("div", { style: "display:flex;flex-direction:column;align-items:center;gap:14px" }, [
      countdownPill,
      renderQrCanvas(secret.payload, 196),
      el("div", { className: "list-rows", style: "width:100%" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: "SSID" }),
          el("span", { className: "row-value", text: secret.ssid }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("wifi.password") }),
          el("div", { className: "btn-row" }, [
            passVal,
            secret.key
              ? el("button", {
                  type: "button",
                  className: "btn btn-ghost btn-icon",
                  "aria-label": t("common.reveal"),
                  onClick: () => {
                    showPlain = !showPlain;
                    passVal.textContent = showPlain ? secret.key : "••••••••••••";
                  },
                }, Icons.svgIcon("eye", "icon-sm"))
              : null,
            secret.key
              ? el("button", {
                  type: "button",
                  className: "btn btn-ghost btn-icon",
                  "aria-label": t("common.copy"),
                  onClick: () => copyText(secret.key),
                }, Icons.svgIcon("copy", "icon-sm"))
              : null,
          ]),
        ]),
      ]),
    ]);

    openModal({
      title: `${t("wifi.qrTitle")} · ${secret.ssid}`,
      body,
      onClose: () => {
        if (intervalId) clearInterval(intervalId);
        secret.key = "";
        secret.payload = "";
      },
      actions: [
        el("button", { type: "button", className: "btn btn-primary", text: t("common.close"), onClick: unregister }),
      ],
    });
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toggleSwitch, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;
    const snap = ctx.snapshot;
    if (!snap) return;
    ensureWifiLifecycleWatchers(Api);

    const wf = snap.wifi || {};
    const b2 = wf.band_2g || {};
    const b5 = wf.band_5g || {};
    const gst = wf.guest || {};

    const snapRev = typeof ctx.apiState?.rev === "number"
      ? ctx.apiState.rev
      : (typeof snap.rev === "number" ? snap.rev : -1);
    if ((!deltaCache || deltaRev !== snapRev) && !deltaLoading) {
      deltaLoading = true;
      Api.rpcRead("config.get", {}).then(async (res) => {
        let shouldRerender = false;
        try {
          if (res && res.ok && res.data) {
            deltaCache = res.data.delta || res.data;
            const resRev = typeof res.rev === "number"
              ? res.rev
              : (typeof res.data.rev === "number" ? res.data.rev : snapRev);
            deltaRev = snapRev;
            shouldRerender = true;
            if (resRev !== snapRev && deltaReconciledSnapRev !== snapRev && typeof Api.fetchSnapshot === "function") {
              deltaReconciledSnapRev = snapRev;
              try {
                const refreshed = await Api.fetchSnapshot(true);
                const nextState = typeof Api.getState === "function" ? Api.getState() : ctx.apiState;
                const alignedRev = typeof nextState?.rev === "number"
                  ? nextState.rev
                  : (typeof refreshed?.rev === "number" ? refreshed.rev : snapRev);
                if (alignedRev === resRev) {
                  deltaRev = resRev;
                }
              } catch (_e) {
                // Keep deltaRev = snapRev so skew never triggers a config.get loop.
              }
            }
          }
        } finally {
          deltaLoading = false;
        }
        if (shouldRerender) safeRerender(ctx);
      }).catch(() => {
        deltaLoading = false;
      });
    }

    async function mutateWifi(params) {
      const res = await Api.rpcMutate("wifi.set_basic", params);
      toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
      ctx.rerender();
    }

    function radioLabel(band, title) {
      const label = el("span", { className: "row-title", text: title });
      if (!band.enabled || !band.hidden) return label;
      return el("div", { className: "row-label" }, [
        el("div", { className: "btn-row" }, [
          label, el("span", { className: "pill warn", text: t("wifi.hiddenBadge") }),
        ]),
        el("span", { className: "row-desc", text: t("wifi.hiddenDesc") }),
      ]);
    }

    // 1. Quick Master & Radio Toggles
    const sleepModes = [-1, 5, 10, 20, 30, 60, 120];
    const sleepKnown = wf.auto_sleep_known && sleepModes.includes(wf.auto_sleep_min);
    const sleepSel = el("select", {
      className: "select num-tabular",
      "aria-label": t("wifi.autoSleep"),
      disabled: !wf.wifi_onoff,
      onChange: () => {
        if (!sleepSel.value) return;
        const minutes = Number(sleepSel.value);
        if (!sleepModes.includes(minutes)) return;
        return window.PinnUI.withBusy(sleepSel, async () => {
          const res = await Api.rpcMutate("wifi.set_sleep", { minutes });
          toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
          ctx.rerender();
        });
      },
    }, [
      !sleepKnown && el("option", { value: "", disabled: true, selected: true, text: t("wifi.sleepUnknown") }),
      ...sleepModes.map(minutes => el("option", {
        value: String(minutes),
        selected: sleepKnown && minutes === wf.auto_sleep_min,
        text: t(minutes === -1 ? "wifi.sleepAlways" : "wifi.sleep" + minutes),
      })),
    ]);

    const togglesPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("wifi.togglesTitle") }),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-compact",
            disabled: !wf.wifi_onoff || !b5.enabled,
            onClick: () => openQrSecretModal("5g"),
          }, [Icons.svgIcon("qr", "icon-sm"), el("span", { text: t("wifi.qrBtn5g") })]),
          el("button", {
            type: "button",
            className: "btn btn-compact",
            disabled: !wf.wifi_onoff || !b2.enabled,
            onClick: () => openQrSecretModal("2g"),
          }, [Icons.svgIcon("qr", "icon-sm"), el("span", { text: t("wifi.qrBtn2g") })]),
        ]),
      ]),
      el("div", { className: "grid-2" }, [
        el("div", { className: "list-rows" }, [
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("wifi.master") }),
            toggleSwitch({ checked: wf.wifi_onoff, ariaLabel: t("wifi.master"), onChange: (v) => mutateWifi({ wifi_onoff: v }) }),
          ]),
          el("div", { className: "list-row" }, [
            radioLabel(b2, t("wifi.band2g")),
            toggleSwitch({ checked: b2.enabled, disabled: !wf.wifi_onoff, ariaLabel: t("wifi.band2g"), onChange: (v) => mutateWifi({ enabled_2g: v }) }),
          ]),
          el("div", { className: "list-row" }, [
            radioLabel(b5, t("wifi.band5g")),
            toggleSwitch({ checked: b5.enabled, disabled: !wf.wifi_onoff, ariaLabel: t("wifi.band5g"), onChange: (v) => mutateWifi({ enabled_5g: v }) }),
          ]),
        ]),
        el("div", { className: "list-rows" }, [
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("wifi.lbd") }),
            toggleSwitch({ checked: wf.lbd_enabled, disabled: !wf.wifi_onoff, ariaLabel: t("wifi.lbd"), onChange: (v) => mutateWifi({ lbd_enabled: v }) }),
          ]),
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("wifi.guest") }),
            toggleSwitch({
              checked: Boolean(gst.enabled_2g || gst.enabled_5g),
              disabled: !wf.wifi_onoff,
              ariaLabel: t("wifi.guest"),
              onChange: (v) => mutateWifi({ guest_enabled: v }),
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("wifi.nfc") }),
            toggleSwitch({
              checked: Boolean(wf.nfc_enabled),
              disabled: !wf.nfc_valid,
              ariaLabel: t("wifi.nfc"),
              onChange: async (v) => {
                const res = await Api.rpcMutate("wifi.set_nfc", { enable: v });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              },
            }),
          ]),
        ]),
      ]),
      el("div", { className: "list-row wifi-sleep" }, [
        el("div", { className: "row-label" }, [
          el("span", { className: "row-title", text: t("wifi.autoSleep") }),
          el("span", { className: "row-desc", text: t("wifi.autoSleepDesc") }),
        ]),
        sleepSel,
      ]),
    ]);
    rootEl.appendChild(togglesPanel);

    // 2. Segmented 2.4G / 5G / Guest Config Form
    const formContainer = el("div", { style: "display:flex;flex-direction:column;gap:14px" });

    function renderConfigForm() {
      formContainer.textContent = "";
      if (activeTab === "2g" || activeTab === "5g") {
        const is5 = activeTab === "5g";
        const band = is5 ? b5 : b2;
        const ssidInp = el("input", { type: "text", className: "input", value: band.ssid || "", maxLength: 32 });
        const keyInp = el("input", { type: "password", className: "input", placeholder: t("wifi.passwordPlaceholder"), maxLength: 63 });
        let hiddenVal = Boolean(band.hidden);
        const power = Math.min(100, Math.max(10, Math.round((band.txpower_pct || 100) / 10) * 10));
        const txInp = el("select", { className: "select num-tabular" }, Array.from({ length: 10 }, (_, i) => {
          const pct = (i + 1) * 10;
          return el("option", { value: String(pct), text: pct + "%", selected: power === pct });
        }));
        const curCh = band.channel_cfg === "0" || !band.channel_cfg ? "auto" : String(band.channel_cfg);
        const chSel = el("select", { className: "select" }, (is5 ? CH_5G : CH_2G).map((c) =>
          el("option", { value: c, text: c === "auto" ? t("wifi.auto") : `CH ${c}`, selected: curCh === c })
        ));
        const htSel = el("select", { className: "select" }, (is5 ? HT_5G : HT_2G).map((h) =>
          el("option", { value: h, text: h, selected: (band.htmode_cfg || "") === h })
        ));

        const summary = el("span", { className: "adv-summary num-tabular" });
        function updateSummary() {
          const ch = chSel.value === "auto" ? t("wifi.auto") : `CH ${chSel.value}`;
          summary.textContent = `${ch} · ${htSel.value} · ${txInp.value || "—"}%`;
        }
        const coverage = segmentedControl({
          full: true,
          value: coverageFor(Number(txInp.value)),
          options: [...Object.keys(COVERAGE_POWER), "custom"].map((value) => ({ value, label: t(`wifi.${value}`) })),
          onChange: (value) => {
            if (value === "custom") {
              txInp.closest("details").open = true;
              txInp.focus();
              return;
            }
            txInp.value = String(COVERAGE_POWER[value]);
            updateSummary();
          },
        });
        coverage.setAttribute("aria-label", t("wifi.coverage"));
        txInp.addEventListener("change", () => {
          if (txInp.value) coverage.selectValue(coverageFor(Number(txInp.value)));
          updateSummary();
        });
        chSel.addEventListener("change", updateSummary);
        htSel.addEventListener("change", updateSummary);
        updateSummary();

        formContainer.append(
          el("div", { className: "notice" }, [
            el("span", { text: `${t("wifi.liveMeta")}: CH ${band.channel_live || "—"} · ${band.htmode_cfg || "—"} · ${band.encryption || "—"}` }),
            el("div", { className: "btn-row" }, [
              el("span", { className: "pill", text: band.ifname || activeTab }),
              ...(band.hidden ? [el("span", { className: "pill warn", text: t("wifi.hiddenLive") })] : []),
            ]),
          ]),
          ...(wf.lbd_enabled ? [el("div", { className: "notice", text: t("wifi.lbdSync") })] : []),
          el("div", { className: "form-grid" }, [
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("wifi.ssid") }), ssidInp]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("wifi.password") }), keyInp]),
          ]),
          el("div", { className: "field" }, [
            el("span", { className: "field-label", text: t("wifi.coverage") }),
            coverage,
          ]),
          el("details", { className: "adv-details" }, [
            el("summary", {}, [
              el("strong", { text: t("wifi.advanced") }), summary, Icons.svgIcon("arrow", "icon-sm"),
            ]),
            el("div", { className: "form-grid" }, [
              el("label", { className: "field" }, [el("span", { className: "field-label", text: t("wifi.channel") }), chSel]),
              el("label", { className: "field" }, [el("span", { className: "field-label", text: t("wifi.htmode") }), htSel]),
              el("label", { className: "field" }, [el("span", { className: "field-label", text: t("wifi.txpower") }), txInp]),
            ]),
          ]),
          el("div", { className: "list-row", style: "border-top:none;align-self:end" }, [
            el("span", { className: "row-title", text: t("wifi.hidden") }),
            toggleSwitch({ checked: hiddenVal, ariaLabel: t("wifi.hidden"), onChange: (v) => { hiddenVal = v; } }),
          ]),
          el("div", { className: "btn-row" }, [
            el("button", {
              type: "button",
              className: "btn btn-primary",
              text: t("common.save"),
              onClick: async () => {
                const payload = is5
                  ? {
                      ssid_5g: ssidInp.value.trim(),
                      hidden_5g: hiddenVal,
                      txpower_5g_pct: Math.max(10, Math.min(100, Number(txInp.value || 100))),
                      channel_5g: chSel.value,
                      htmode_5g: htSel.value,
                    }
                  : {
                      ssid_2g: ssidInp.value.trim(),
                      hidden_2g: hiddenVal,
                      txpower_2g_pct: Math.max(10, Math.min(100, Number(txInp.value || 100))),
                      channel_2g: chSel.value,
                      htmode_2g: htSel.value,
                    };
                if (keyInp.value) payload[is5 ? "key_5g" : "key_2g"] = keyInp.value;
                await mutateWifi(payload);
              },
            }),
          ])
        );
      } else {
        let g2En = Boolean(gst.enabled_2g);
        let g5En = Boolean(gst.enabled_5g);
        let gIso = Boolean(gst.isolate);
        let g2Open = false;
        let g5Open = false;
        const g2Ssid = el("input", { type: "text", className: "input", value: gst.ssid_2g || "", maxLength: 32 });
        const g2Key = el("input", { type: "password", className: "input", placeholder: t("wifi.guestPasswordPlaceholder"), maxLength: 63 });
        const g5Ssid = el("input", { type: "text", className: "input", value: gst.ssid_5g || "", maxLength: 32 });
        const g5Key = el("input", { type: "password", className: "input", placeholder: t("wifi.guestPasswordPlaceholder"), maxLength: 63 });

        formContainer.append(
          el("div", { className: "list-rows" }, [
            el("div", { className: "list-row" }, [
              el("span", { className: "row-title", text: t("wifi.guestEnable5g") }),
              toggleSwitch({ checked: g5En, ariaLabel: t("wifi.guestEnable5g"), onChange: (v) => { g5En = v; } }),
            ]),
            el("div", { className: "list-row" }, [
              el("span", { className: "row-title", text: t("wifi.guestEnable2g") }),
              toggleSwitch({ checked: g2En, ariaLabel: t("wifi.guestEnable2g"), onChange: (v) => { g2En = v; } }),
            ]),
            el("div", { className: "list-row" }, [
              el("span", { className: "row-title", text: t("wifi.guestIsolate") }),
              toggleSwitch({ checked: gIso, ariaLabel: t("wifi.guestIsolate"), onChange: (v) => { gIso = v; } }),
            ]),
            el("div", { className: "list-row" }, [
              el("span", { className: "row-title", text: t("wifi.guestOpen5g") }),
              toggleSwitch({ checked: g5Open, ariaLabel: t("wifi.guestOpen5g"), onChange: (v) => { g5Open = v; g5Key.disabled = v; } }),
            ]),
            el("div", { className: "list-row" }, [
              el("span", { className: "row-title", text: t("wifi.guestOpen2g") }),
              toggleSwitch({ checked: g2Open, ariaLabel: t("wifi.guestOpen2g"), onChange: (v) => { g2Open = v; g2Key.disabled = v; } }),
            ]),
          ]),
          el("div", { className: "form-grid" }, [
            el("label", { className: "field" }, [el("span", { className: "field-label", text: `5G ${t("wifi.ssid")}` }), g5Ssid]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: `5G ${t("wifi.password")}` }), g5Key]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: `2.4G ${t("wifi.ssid")}` }), g2Ssid]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: `2.4G ${t("wifi.password")}` }), g2Key]),
          ]),
          el("div", { className: "btn-row" }, [
            el("button", {
              type: "button",
              className: "btn btn-primary",
              text: t("common.save"),
              onClick: async () => {
                const payload = {
                  guest_enabled_2g: g2En,
                  guest_enabled_5g: g5En,
                  guest_isolate: gIso,
                  guest_ssid_2g: g2Ssid.value.trim(),
                  guest_ssid_5g: g5Ssid.value.trim(),
                };
                if (g2Open) payload.guest_key_2g = "";
                else if (g2Key.value !== "") payload.guest_key_2g = g2Key.value;
                if (g5Open) payload.guest_key_5g = "";
                else if (g5Key.value !== "") payload.guest_key_5g = g5Key.value;
                await mutateWifi(payload);
              },
            }),
            el("button", {
              type: "button",
              className: "btn",
              disabled: !wf.wifi_onoff || !b5.enabled || !gst.enabled_5g,
              onClick: () => openQrSecretModal("guest_5g"),
            }, [Icons.svgIcon("qr", "icon-sm"), el("span", { text: t("wifi.qrBtnGuest5g") })]),
            el("button", {
              type: "button",
              className: "btn",
              disabled: !wf.wifi_onoff || !b2.enabled || !gst.enabled_2g,
              onClick: () => openQrSecretModal("guest_2g"),
            }, [Icons.svgIcon("qr", "icon-sm"), el("span", { text: t("wifi.qrBtnGuest2g") })]),
          ])
        );
      }
    }
    renderConfigForm();

    const configPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("wifi.configTitle") }),
        segmentedControl({
          value: activeTab,
          options: [
            { value: "2g", label: t("wifi.tab2g") },
            { value: "5g", label: t("wifi.tab5g") },
            { value: "guest", label: t("wifi.tabGuest") },
          ],
          onChange: (v) => {
            activeTab = v;
            renderConfigForm();
          },
        }),
      ]),
      formContainer,
    ]);
    rootEl.appendChild(configPanel);

    // 3. Country Code + Structured RF Enhancements (default collapsed; 2-group split: Instant vs Reload-Required)
    const isRfEnhExpanded = Boolean(rfEnhExpanded || countryBusy);
    const rfEnhToggleBtn = el("button", {
      type: "button",
      className: "btn btn-compact",
      "aria-expanded": isRfEnhExpanded ? "true" : "false",
      disabled: countryBusy,
      text: t(isRfEnhExpanded ? "common.collapse" : "common.expand"),
      onClick: () => {
        if (countryBusy) return;
        rfEnhExpanded = !isRfEnhExpanded;
        safeRerender(ctx);
      },
    });
    const regdomPill = el("span", {
      className: `pill mono${wf.country_paused_conflict ? " warn" : ""}`,
      text: `${t("wifi.countryLive")}: ${wf.regdom_country || "—"}`,
    });
    const enhPanelHead = el("div", { className: "panel-head" }, [
      el("h2", { className: "panel-title", text: t("wifi.countryTitle") }),
      el("div", { className: "btn-row" }, [
        regdomPill,
        rfEnhToggleBtn,
      ]),
    ]);

    if (!isRfEnhExpanded) {
      mountedReloadControls = {
        countryBtn: null,
        countryIdleText: "",
        ccSel: null,
        rfEnhToggleBtn,
      };
      rootEl.appendChild(el("section", { className: "panel surface" }, [
        enhPanelHead,
      ]));
      return;
    }

    const countries = ["CN", "US", "JP", "GB", "DE", "SG", "AU", "KR", "TW", "HK"];
    const ccSel = el("select", {
      className: "select",
      "aria-label": t("wifi.countrySelect"),
      disabled: countryBusy,
    }, countries.map((c) =>
      el("option", { value: c, text: c, selected: (wf.country_cfg || "CN") === c })
    ));

    const fq = Number(b2.fq_codel_leaves || 0) + Number(b5.fq_codel_leaves || 0);
    const total = Number(b2.mq_total_leaves || 0) + Number(b5.mq_total_leaves || 0);
    const powerState = (band) => band.power_save_known === false || typeof band.power_save_off !== "boolean"
      ? t("common.unknown") : t(band.power_save_off ? "common.on" : "common.off");

    const fqChecked = Boolean(
      deltaCache && typeof deltaCache.wifi_fq_codel === "boolean"
        ? deltaCache.wifi_fq_codel
        : fq > 0
    );
    const fqLiveText = total ? t("wifi.leaves", { count: `${fq} / ${total}` }) : t("common.unknown");
    const psChecked = Boolean(
      deltaCache && typeof deltaCache.wifi_power_save_off === "boolean"
        ? deltaCache.wifi_power_save_off
        : Boolean(b2.power_save_off || b5.power_save_off)
    );
    const psLiveText = `2.4G: ${powerState(b2)} · 5G: ${powerState(b5)}`;

    async function setRuntimeDelta(key, value) {
      try {
        const res = await Api.rpcMutate("config.set_delta", { [key]: value });
        if (res && res.ok) {
          deltaCache = res.data?.delta || { ...(deltaCache || {}), [key]: value };
          if (typeof Api.fetchSnapshot === "function") await Api.fetchSnapshot(true);
          const curState = typeof Api.getState === "function" ? Api.getState() : ctx.apiState;
          if (typeof curState?.rev === "number") deltaRev = curState.rev;
          toast(t("common.saved"), "ok");
        } else {
          toast(I18n.errText(res && res.error), "danger");
        }
      } catch (_err) {
        toast(I18n.errText("network_error"), "danger");
      } finally {
        safeRerender(ctx);
      }
    }

    async function runWifiReload(btn, idleText, rpcCall) {
      if (countryBusy) return;
      countryBusy = true;
      const busyText = t("wifi.reloadingBtn");
      markButtonBusy(btn, busyText);
      markButtonBusy(mountedReloadControls.countryBtn, busyText);
      if (ccSel) ccSel.disabled = true;
      if (mountedReloadControls.ccSel) mountedReloadControls.ccSel.disabled = true;
      if (rfEnhToggleBtn) rfEnhToggleBtn.disabled = true;
      if (mountedReloadControls.rfEnhToggleBtn) mountedReloadControls.rfEnhToggleBtn.disabled = true;
      try {
        const res = await rpcCall();
        if (res && res.ok) {
          const curState = typeof Api.getState === "function" ? Api.getState() : ctx.apiState;
          if (typeof curState?.rev === "number") deltaRev = curState.rev;
          toast(t("common.saved"), "ok");
        } else if (isReloadDisconnectResult(res)) {
          toast(t("wifi.reloadDisconnectToast"), "warn");
        } else {
          toast(I18n.errText(res && res.error), "danger");
        }
      } catch (_err) {
        toast(t("wifi.reloadDisconnectToast"), "warn");
      } finally {
        countryBusy = false;
        resetButtonBusy(btn, idleText);
        if (ccSel) ccSel.disabled = false;
        if (rfEnhToggleBtn) rfEnhToggleBtn.disabled = false;
        clearMountedReloadBusy();
        if (typeof ctx.rerender === "function") {
          try {
            ctx.rerender();
          } catch (_rerenderErr) {
            clearMountedReloadBusy();
          }
        }
      }
    }

    const countryIdleText = t("common.apply");
    const countryApplyBtn = el("button", {
      type: "button",
      className: `btn btn-primary${countryBusy ? " is-busy" : ""}`,
      disabled: countryBusy,
      "aria-busy": countryBusy ? "true" : false,
      text: countryBusy ? t("wifi.reloadingBtn") : countryIdleText,
      onClick: () => {
        if (countryBusy) return;
        const targetCountry = ccSel.value;
        const startReload = () => runWifiReload(countryApplyBtn, countryIdleText, () =>
          Api.rpcMutate("wifi.set_country", { country: targetCountry })
        );
        if (typeof window.PinnUI.confirmModal === "function") {
          window.PinnUI.confirmModal({
            title: t("wifi.countryConfirmTitle"),
            message: t("wifi.countryConfirmDesc", { country: targetCountry }),
            confirmLabel: countryIdleText,
            onConfirm: async () => {
              if (typeof window.PinnUI.closeModal === "function") window.PinnUI.closeModal();
              await startReload();
              return true;
            },
          });
          return;
        }
        return startReload();
      },
    });

    mountedReloadControls = {
      countryBtn: countryApplyBtn,
      countryIdleText,
      ccSel,
      rfEnhToggleBtn,
    };

    const enhPanel = el("section", { className: "panel surface" }, [
      enhPanelHead,
      wf.country_paused_conflict
        ? el("div", { className: "notice warn" }, [
            el("span", { text: t("wifi.countryConflict") }),
            el("button", {
              type: "button",
              className: "btn btn-compact",
              text: t("common.apply"),
              onClick: async () => {
                try {
                  const res = await Api.rpcMutate("config.set_delta", { clear_country_conflict: true });
                  toast(res && res.ok ? t("common.saved") : I18n.errText(res && res.error), res && res.ok ? "ok" : "danger");
                } catch (_err) {
                  toast(I18n.errText("network_error"), "danger");
                } finally {
                  safeRerender(ctx);
                }
              },
            }),
          ])
        : null,
      el("div", { className: "apn-section-block", dataset: { wifiEnhGroup: "instant" } }, [
        el("div", { className: "apn-section-head" }, [
          el("h3", { className: "apn-section-title", text: t("wifi.instantGroupTitle") }),
          el("span", { className: "pill ok", text: t("wifi.instantGroupBadge") }),
        ]),
        el("div", { className: "list-rows" }, [
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("wifi.fqCodel") }),
              el("span", { className: "row-desc", text: t("wifi.fqCodelHint") }),
              el("span", {
                className: "row-desc num-tabular",
                text: t("wifi.instantLiveStatus", { live: fqLiveText }),
              }),
            ]),
            toggleSwitch({
              checked: fqChecked,
              ariaLabel: t("wifi.fqCodel"),
              onChange: (v) => setRuntimeDelta("wifi_fq_codel", v),
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("wifi.powerSaveOff") }),
              el("span", { className: "row-desc", text: t("wifi.powerSaveHint") }),
              el("span", {
                className: "row-desc",
                text: t("wifi.instantLiveStatus", { live: psLiveText }),
              }),
            ]),
            toggleSwitch({
              checked: psChecked,
              ariaLabel: t("wifi.powerSaveOff"),
              onChange: (v) => setRuntimeDelta("wifi_power_save_off", v),
            }),
          ]),
        ]),
      ]),
      el("div", { className: "apn-section-block", dataset: { wifiEnhGroup: "reload" } }, [
        el("div", { className: "apn-section-head" }, [
          el("h3", { className: "apn-section-title", text: t("wifi.reloadGroupTitle") }),
          el("span", { className: "pill warn", text: t("wifi.reloadGroupBadge") }),
        ]),
        el("div", { className: "notice" }, [
          el("span", { text: t("wifi.reloadGroupNotice") }),
        ]),
        el("div", { className: "field" }, [
          el("span", { className: "field-label", text: t("wifi.countrySelect") }),
          el("div", { className: "input-group" }, [
            ccSel,
            countryApplyBtn,
          ]),
        ]),
      ]),
    ]);
    rootEl.appendChild(enhPanel);
  }

  return {
    render,
    coverageFor,
    COVERAGE_POWER,
    resetState,
    _getRfEnhExpandedForTest: () => Boolean(rfEnhExpanded),
  };
});
