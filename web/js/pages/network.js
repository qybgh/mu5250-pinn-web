// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Network Optimization Page (#network)
 * 3-Way Operating Mode (throughput / auto / low_latency), Live Data Path & Queue Readback,
 * On-Demand Region-Agnostic Dual-Stack Reflector Probe, Advanced CAKE/RPS Parameters,
 * Read-Only Transparent Proxy Extension Readiness Slot.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.network = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VALID_MODES = ["throughput", "auto", "low_latency"];
  const VALID_STATES = ["hw_offload", "auto_idle_hw", "auto_active_sw", "sw_shaping", "degraded"];
  const VALID_PATHS = ["ipa_hw", "sw_cake_ul", "sw_cake_bidir", "sw_unshaped"];
  const VALID_REASONS = ["idle", "manual", "congestion_rtt", "load_burst", "hysteresis_hold", "degraded"];
  const VALID_PROBE_STATUS = ["idle", "probing", "ready", "unavailable"];

  let advOpen = false;
  let advDraft = null;
  let hashWatcherBound = false;
  let netSessionGen = 0;
  const subscribedNetApis = typeof WeakSet === "function" ? new WeakSet() : new Set();

  function isNetworkHash() {
    if (typeof window === "undefined" || !window.location) return true;
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return raw === "network";
  }

  function resetDraft() {
    advDraft = null;
    advOpen = false;
  }

  function invalidateNetSession() {
    netSessionGen += 1;
    resetDraft();
  }

  function ensureRouteLeaveWatcher() {
    if (hashWatcherBound || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    hashWatcherBound = true;
    window.addEventListener("hashchange", () => {
      if (!isNetworkHash()) {
        resetDraft();
      }
    });
  }

  function ensureNetLifecycleWatchers(Api) {
    ensureRouteLeaveWatcher();
    if (Api && typeof Api.subscribe === "function" && !subscribedNetApis.has(Api)) {
      subscribedNetApis.add(Api);
      Api.subscribe((st) => {
        if (!st || !st.authenticated) {
          invalidateNetSession();
        }
      });
    }
  }

  function normalizeNetwork(raw) {
    const hasNet = Boolean(raw && typeof raw === "object" && !Array.isArray(raw));
    const net = hasNet ? raw : {};
    const probe = (net.probe && typeof net.probe === "object" && !Array.isArray(net.probe)) ? net.probe : {};
    const hasCaps = Boolean(net.capabilities && typeof net.capabilities === "object" && !Array.isArray(net.capabilities));
    const caps = hasCaps ? net.capabilities : {};

    const mode = hasNet && VALID_MODES.includes(net.mode) ? net.mode : (hasNet ? "throughput" : "");
    const effectiveState = hasNet && VALID_STATES.includes(net.effective_state) ? net.effective_state : (hasNet ? "hw_offload" : "");
    const dataPath = hasNet && VALID_PATHS.includes(net.data_path) ? net.data_path : (hasNet ? "ipa_hw" : "");
    const reason = hasNet && VALID_REASONS.includes(net.auto_trigger_reason) ? net.auto_trigger_reason : (hasNet ? "idle" : "");
    const probeStatus = VALID_PROBE_STATUS.includes(probe.status) ? probe.status : "idle";

    const ulMbps = Number.isInteger(net.ul_mbps) && net.ul_mbps >= 1 ? net.ul_mbps : 150;
    const dlMbps = Number.isInteger(net.dl_mbps) && net.dl_mbps >= 10 ? net.dl_mbps : 180;
    const liveUlMbps = Number.isFinite(Number(net.live_ul_mbps)) && Number(net.live_ul_mbps) > 0
      ? Math.round(Number(net.live_ul_mbps)) : ulMbps;
    const liveDlMbps = Number.isFinite(Number(net.live_dl_mbps)) && Number(net.live_dl_mbps) > 0
      ? Math.round(Number(net.live_dl_mbps)) : dlMbps;
    const rttMs = Number.isInteger(net.rtt_ms) && net.rtt_ms >= 60 ? net.rtt_ms : 120;

    const capTriState = (key) => (hasCaps && typeof caps[key] === "boolean" ? caps[key] : null);
    const boostOnSwRaw = hasNet && typeof net.cpu_boost_on_sw === "boolean" ? net.cpu_boost_on_sw : null;
    const boostActiveRaw = hasNet && typeof net.cpu_boost_active === "boolean" ? net.cpu_boost_active : null;

    return {
      present: hasNet,
      mode,
      effective_state: effectiveState,
      data_path: dataPath,
      shaping_active: Boolean(net.shaping_active),
      ifb_ul_active: Boolean(net.ifb_ul_active),
      ifb_dl_active: Boolean(net.ifb_dl_active),
      dl_shaping: Boolean(net.dl_shaping),
      autorate: typeof net.autorate === "boolean" ? net.autorate : true,
      rps_multicore: typeof net.rps_multicore === "boolean" ? net.rps_multicore : true,
      rps_applied: Boolean(net.rps_applied),
      cpu_boost_known: boostOnSwRaw !== null,
      cpu_boost_on_sw_raw: boostOnSwRaw,
      cpu_boost_active_raw: boostActiveRaw,
      cpu_boost_on_sw: boostOnSwRaw === true,
      cpu_boost_active: boostActiveRaw === true,
      ul_mbps: ulMbps,
      dl_mbps: dlMbps,
      live_ul_mbps: liveUlMbps,
      live_dl_mbps: liveDlMbps,
      reflectors: typeof net.reflectors === "string" ? net.reflectors : "",
      rtt_ms: rttMs,
      auto_trigger_reason: reason,
      stock_override_active: Boolean(net.stock_override_active),
      probe: {
        status: probeStatus,
        base_rtt_ms: Number(probe.base_rtt_ms) || 0,
        last_rtt_ms: Number(probe.last_rtt_ms) || 0,
        delta_rtt_ms: Number(probe.delta_rtt_ms) || 0,
        jitter_ms: Number(probe.jitter_ms) || 0,
        loss_pct: Number(probe.loss_pct) || 0,
        last_probe_ts: Number(probe.last_probe_ts) || 0,
        active_reflectors: Array.isArray(probe.active_reflectors) ? probe.active_reflectors.map(String) : [],
        ipv4_ready: Boolean(probe.ipv4_ready),
        ipv6_ready: Boolean(probe.ipv6_ready),
      },
      capabilities_known: hasCaps,
      capabilities_raw: {
        cake: capTriState("cake"),
        ifb: capTriState("ifb"),
        tproxy_ready: capTriState("tproxy_ready"),
        ctnetlink: capTriState("ctnetlink"),
      },
      capabilities: {
        cake: capTriState("cake") === true,
        ifb: capTriState("ifb") === true,
        tproxy_ready: capTriState("tproxy_ready") === true,
        ctnetlink: capTriState("ctnetlink") === true,
      },
    };
  }

  function extractAdvBase(net) {
    return {
      dl_shaping: Boolean(net.dl_shaping),
      autorate: Boolean(net.autorate),
      rps_multicore: Boolean(net.rps_multicore),
      cpu_boost_known: Boolean(net.cpu_boost_known),
      cpu_boost_on_sw: net.cpu_boost_known ? Boolean(net.cpu_boost_on_sw) : false,
      ul_mbps: net.ul_mbps,
      dl_mbps: net.dl_mbps,
      reflectors: net.reflectors,
      rtt_ms: net.rtt_ms,
    };
  }

  function sameAdvBase(a, b) {
    if (!a || !b) return false;
    return (
      a.dl_shaping === Boolean(b.dl_shaping) &&
      a.autorate === Boolean(b.autorate) &&
      a.rps_multicore === Boolean(b.rps_multicore) &&
      Boolean(a.cpu_boost_known) === Boolean(b.cpu_boost_known) &&
      (!a.cpu_boost_known || a.cpu_boost_on_sw === Boolean(b.cpu_boost_on_sw)) &&
      a.ul_mbps === b.ul_mbps &&
      a.dl_mbps === b.dl_mbps &&
      a.reflectors === b.reflectors &&
      a.rtt_ms === b.rtt_ms
    );
  }

  function readLiveRev(Api, ctx, snap) {
    const st = (Api && typeof Api.getState === "function" && Api.getState()) || (ctx && ctx.apiState) || {};
    if (typeof st.currentRev === "number") return st.currentRev;
    if (typeof st.rev === "number") return st.rev;
    if (st.snapshot && typeof st.snapshot.rev === "number") return st.snapshot.rev;
    return Number((snap && snap.rev) || 0);
  }

  function readSnapshotRev(snap, ctx, Api) {
    if (snap && typeof snap.rev === "number") return snap.rev;
    return readLiveRev(Api, ctx, snap);
  }

  function statePillTone(effectiveState) {
    if (!effectiveState) return "";
    if (effectiveState === "degraded") return "warn";
    if (effectiveState === "sw_shaping" || effectiveState === "auto_active_sw") return "accent";
    return "ok";
  }

  function parseIntStrict(raw) {
    const s = String(raw ?? "").trim();
    if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toggleSwitch, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    ensureNetLifecycleWatchers(Api);
    const t = I18n.t;
    const snap = ctx.snapshot;
    if (!snap) return;

    const liveApiState = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if ((ctx.apiState && ctx.apiState.authenticated === false) || (liveApiState && liveApiState.authenticated === false)) {
      invalidateNetSession();
    }

    const net = normalizeNetwork(snap.network);
    const probe = net.probe;
    const capsRaw = net.capabilities_raw;
    const mutateRpc = (cmd, params) => (Api.rpcMutate || Api.rpcWrite).call(Api, cmd, params);

    const markPageDirty = () => {
      if (rootEl && rootEl.dataset) rootEl.dataset.dirty = "true";
      if (rootEl && typeof rootEl.setAttribute === "function") rootEl.setAttribute("data-dirty", "true");
      if (typeof ctx.markDirty === "function") ctx.markDirty();
    };

    const clearPageDirty = () => {
      if (rootEl && rootEl.dataset) delete rootEl.dataset.dirty;
      if (rootEl && typeof rootEl.removeAttribute === "function") rootEl.removeAttribute("data-dirty");
    };

    const baseRevInit = readSnapshotRev(snap, ctx, Api);
    if (!advDraft || !advDraft.dirty) {
      advDraft = {
        dirty: false,
        editSeq: 0,
        baseRev: baseRevInit,
        baseValues: extractAdvBase(net),
        dl_shaping: net.dl_shaping,
        autorate: net.autorate,
        rps_multicore: net.rps_multicore,
        cpu_boost_on_sw: net.cpu_boost_on_sw,
        ul_mbps: String(net.ul_mbps),
        dl_mbps: String(net.dl_mbps),
        reflectors: net.reflectors,
        rtt_ms: String(net.rtt_ms),
      };
    } else {
      markPageDirty();
    }

    let dlShapingVal = Boolean(advDraft.dl_shaping);
    let autorateVal = Boolean(advDraft.autorate);
    let rpsVal = Boolean(advDraft.rps_multicore);
    let cpuBoostVal = Boolean(advDraft.cpu_boost_on_sw);
    let ulInp = null;
    let dlInp = null;
    let reflectorsInp = null;
    let rttInp = null;

    function syncDraftFromControls(forceDirty) {
      if (!advDraft || !ulInp || !dlInp || !rttInp || !reflectorsInp) return;
      const mutated =
        advDraft.dl_shaping !== dlShapingVal ||
        advDraft.autorate !== autorateVal ||
        advDraft.rps_multicore !== rpsVal ||
        advDraft.cpu_boost_on_sw !== cpuBoostVal ||
        advDraft.ul_mbps !== ulInp.value ||
        advDraft.dl_mbps !== dlInp.value ||
        advDraft.reflectors !== reflectorsInp.value ||
        advDraft.rtt_ms !== rttInp.value;
      advDraft.dl_shaping = dlShapingVal;
      advDraft.autorate = autorateVal;
      advDraft.rps_multicore = rpsVal;
      advDraft.cpu_boost_on_sw = cpuBoostVal;
      advDraft.ul_mbps = ulInp.value;
      advDraft.dl_mbps = dlInp.value;
      advDraft.reflectors = reflectorsInp.value;
      advDraft.rtt_ms = rttInp.value;
      if (forceDirty || mutated) {
        advDraft.editSeq = (advDraft.editSeq || 0) + 1;
      }
      const b = advDraft.baseValues;
      const hasDiff =
        dlShapingVal !== b.dl_shaping ||
        autorateVal !== b.autorate ||
        rpsVal !== b.rps_multicore ||
        (net.cpu_boost_known && Boolean(b.cpu_boost_known) && cpuBoostVal !== b.cpu_boost_on_sw) ||
        ulInp.value.trim() !== String(b.ul_mbps) ||
        dlInp.value.trim() !== String(b.dl_mbps) ||
        reflectorsInp.value.trim() !== b.reflectors ||
        rttInp.value.trim() !== String(b.rtt_ms);
      if (forceDirty || hasDiff) {
        advDraft.dirty = true;
        markPageDirty();
      }
    }

    // 1. Card 1 · Operating Mode (3-Way Segmented Control + Mode Explanations)
    const stateTone = statePillTone(net.effective_state);
    const modeSeg = segmentedControl({
      full: true,
      value: net.mode,
      options: VALID_MODES.map((m) => ({
        value: m,
        label: t("network.mode." + m),
      })),
      onChange: async (nextMode, segEl) => {
        if (nextMode === net.mode) return;
        syncDraftFromControls(false);
        const reqSessionGen = netSessionGen;
        const preRev = readLiveRev(Api, ctx, snap);
        const draftWasAligned = Boolean(advDraft && advDraft.baseRev === preRev);
        const res = await mutateRpc("network.set_config", { mode: nextMode });
        if (reqSessionGen !== netSessionGen) return;
        if (!res || !res.ok) {
          if (segEl && typeof segEl.selectValue === "function") segEl.selectValue(net.mode, false);
          if (res && res.data && res.data.network) snap.network = res.data.network;
          toast(I18n.errText(res && res.error), "danger");
          ctx.rerender();
          return;
        }
        const returnedNet = (res.data && res.data.network)
          || (Api.getState && Api.getState().snapshot && Api.getState().snapshot.network)
          || null;
        if (returnedNet) {
          snap.network = returnedNet;
        } else if (snap.network && typeof snap.network === "object") {
          snap.network = { ...snap.network, mode: nextMode };
        }
        const liveSnapAfterMode = Api.getState && Api.getState().snapshot;
        if (liveSnapAfterMode && liveSnapAfterMode.device && liveSnapAfterMode.device.cpu_freq && snap.device) {
          snap.device.cpu_freq = liveSnapAfterMode.device.cpu_freq;
        }
        if (typeof res.rev === "number") snap.rev = res.rev;
        const postRev = typeof res.rev === "number" ? res.rev : readLiveRev(Api, ctx, snap);
        if (advDraft && advDraft.dirty && draftWasAligned) {
          const normAfter = normalizeNetwork(snap.network);
          if (sameAdvBase(advDraft.baseValues, normAfter)) {
            advDraft.baseRev = postRev;
          }
        }
        const latest = normalizeNetwork((res.data && res.data.network) || snap.network);
        if (latest.effective_state === "degraded") {
          toast(t("network.degradedBanner"), "warn");
        } else {
          toast(t("common.saved"), "ok");
        }
        ctx.rerender();
      },
    });
    modeSeg.setAttribute("aria-label", t("network.modeTitle"));

    const modePanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("network.modeTitle") }),
        el("span", { className: stateTone ? `pill ${stateTone}` : "pill" }, [
          el("span", { className: stateTone ? `status-dot ${stateTone}` : "status-dot" }),
          el("span", { text: net.present && net.effective_state ? t("network.state." + net.effective_state) : t("common.unknown") }),
        ]),
      ]),
      modeSeg,
      el("div", { className: "list-rows" }, VALID_MODES.map((m) => {
        const isCurrent = net.present && m === net.mode;
        return el("div", { className: "list-row" }, [
          el("div", { className: "row-label" }, [
            el("div", { className: "btn-row" }, [
              el("span", { className: `status-dot ${isCurrent ? "accent" : ""}` }),
              el("span", { className: "row-title", text: t("network.mode." + m) }),
            ]),
            el("span", { className: "row-desc", text: t("network.modeDesc." + m) }),
          ]),
        ]);
      })),
    ]);
    rootEl.appendChild(modePanel);

    // 2. Card 2 · Live Data Path & Runtime State Readback
    const liveBwText = !net.present
      ? t("common.unknown")
      : net.ifb_ul_active && net.ifb_dl_active
        ? t("network.liveBwBidir", { ul: net.live_ul_mbps, dl: net.live_dl_mbps })
        : net.ifb_ul_active
          ? t("network.liveBwUlOnly", { ul: net.live_ul_mbps, dl: net.live_dl_mbps })
          : t("network.liveBwBypass", { ul: net.live_ul_mbps, dl: net.live_dl_mbps });

    const statusPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("network.statusTitle") }),
        el("span", {
          className: net.present ? `pill ${net.shaping_active ? "accent" : "ok"}` : "pill",
          text: net.present && net.data_path ? t("network.path." + net.data_path) : t("common.unknown"),
        }),
      ]),
      net.effective_state === "degraded"
        ? el("div", { className: "notice warn" }, [
            el("span", { text: t("network.degradedBanner") }),
          ])
        : null,
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.effectiveState") }),
          el("span", {
            className: "row-value",
            text: net.present && net.effective_state ? t("network.state." + net.effective_state) : t("common.unknown"),
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.dataPath") }),
          el("span", {
            className: "row-value",
            text: net.present && net.data_path ? t("network.path." + net.data_path) : t("common.unknown"),
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.queueState") }),
          net.present
            ? el("div", { className: "btn-row", style: "justify-content:flex-end" }, [
                el("span", {
                  className: `pill ${net.ifb_ul_active ? "ok" : ""}`,
                  text: t("network.ulQueuePill", { state: t(net.ifb_ul_active ? "network.queueActive" : "network.queueInactive") }),
                }),
                el("span", {
                  className: `pill ${net.ifb_dl_active ? "ok" : ""}`,
                  text: t("network.dlQueuePill", { state: t(net.ifb_dl_active ? "network.queueActive" : "network.queueInactive") }),
                }),
              ])
            : el("span", { className: "row-value", text: t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.liveBwCap") }),
          el("span", { className: "row-value num-tabular", text: liveBwText }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.rpsState") }),
          el("span", {
            className: net.present && net.rps_applied ? "pill ok" : "pill",
            text: !net.present ? t("common.unknown") : t(net.rps_applied ? "network.rpsApplied" : "network.rpsIdle"),
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.cpuBoostState") }),
          el("span", {
            className: !net.present
              ? "pill"
              : net.cpu_boost_active_raw === true
                ? "pill accent"
                : net.cpu_boost_on_sw_raw === false
                  ? "pill"
                  : (net.cpu_boost_on_sw_raw === true && net.cpu_boost_active_raw === false)
                    ? "pill ok"
                    : "pill",
            text: !net.present
              ? t("common.unknown")
              : net.cpu_boost_active_raw === true
                ? t("network.cpuBoostPillActive")
                : net.cpu_boost_on_sw_raw === false
                  ? t("network.cpuBoostPillOff")
                  : (net.cpu_boost_on_sw_raw === true && net.cpu_boost_active_raw === false)
                    ? t("network.cpuBoostPillStandby")
                    : t("common.unknown"),
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("network.triggerReason") }),
          el("span", {
            className: "row-value",
            text: net.present && net.auto_trigger_reason ? t("network.reason." + net.auto_trigger_reason) : t("common.unknown"),
          }),
        ]),
      ]),
    ]);

    // 3. Card 3 · Global Dual-Stack Quality Probe (P2-02: strict ready && last_probe_ts > 0)
    const hasSample = probe.status === "ready" && probe.last_probe_ts > 0;
    const fmtMs = (v) => (hasSample ? `${v} ms` : t("common.unknown"));
    const fmtDeltaMs = (v) => (hasSample ? `${v > 0 ? "+" : ""}${v} ms` : t("common.unknown"));
    const fmtLoss = (v) => (hasSample ? `${v}%` : t("common.unknown"));
    const probeTone = probe.status === "ready" ? "ok" : probe.status === "probing" ? "accent" : probe.status === "unavailable" ? "warn" : "";

    const probePanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("network.probeTitle") }),
        el("div", { className: "btn-row" }, [
          el("span", { className: `pill ${probeTone}`, text: t("network.probeStatus." + probe.status) }),
          el("button", {
            type: "button",
            className: "btn btn-primary btn-compact",
            disabled: probe.status === "probing",
            onClick: async () => {
              syncDraftFromControls(false);
              const reqSessionGen = netSessionGen;
              const res = await Api.rpcRead("network.probe_now", {});
              if (reqSessionGen !== netSessionGen) return;
              if (!res || !res.ok) {
                toast(I18n.errText(res && res.error), "danger");
                return;
              }
              if (res.data && res.data.network) {
                snap.network = res.data.network;
              }
              if (typeof Api.fetchSnapshot === "function") {
                const fresh = await Api.fetchSnapshot(true);
                if (reqSessionGen !== netSessionGen) return;
                if (fresh && fresh.network) snap.network = fresh.network;
              }
              const latestProbeNet = normalizeNetwork((res.data && res.data.network) || snap.network);
              if (latestProbeNet.probe.status === "ready" && latestProbeNet.probe.last_probe_ts > 0) {
                toast(t("network.probeDone"), "ok");
              } else {
                toast(t("network.probeUnavailableToast"), "warn");
              }
              ctx.rerender();
            },
          }, [Icons.svgIcon("refresh", "icon-sm"), el("span", { text: t("network.probeBtn") })]),
        ]),
      ]),
      el("div", { className: "btn-row" }, [
        el("span", {
          className: `pill ${probe.ipv4_ready ? "ok" : ""}`,
          text: t(probe.ipv4_ready ? "network.ipv4Ready" : "network.ipv4Idle"),
        }),
        el("span", {
          className: `pill ${probe.ipv6_ready ? "ok" : ""}`,
          text: t(probe.ipv6_ready ? "network.ipv6Ready" : "network.ipv6Idle"),
        }),
      ]),
      el("div", { className: "metric-strip" }, [
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("network.baseRtt") }),
          el("span", { className: "metric-v", text: fmtMs(probe.base_rtt_ms) }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("network.lastRtt") }),
          el("span", { className: "metric-v", text: fmtMs(probe.last_rtt_ms) }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("network.deltaRtt") }),
          el("span", { className: "metric-v", text: fmtDeltaMs(probe.delta_rtt_ms) }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("network.jitter") }),
          el("span", { className: "metric-v", text: fmtMs(probe.jitter_ms) }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("network.lossPct") }),
          el("span", { className: "metric-v", text: fmtLoss(probe.loss_pct) }),
        ]),
      ]),
      el("div", { className: "field" }, [
        el("span", { className: "field-label", text: t("network.reflectorsLabel") }),
        probe.active_reflectors.length > 0
          ? el("div", { className: "btn-row" }, probe.active_reflectors.map((addr) =>
              el("span", {
                className: "pill mono",
                style: "max-width:100%;overflow:hidden;text-overflow:ellipsis",
                text: addr,
              })
            ))
          : el("span", { className: "row-desc", text: t("network.reflectorsEmpty") }),
        el("span", { className: "field-hint", text: t("network.reflectorsHint") }),
      ]),
    ]);

    rootEl.appendChild(el("div", { className: "grid-2" }, [statusPanel, probePanel]));

    // 4. Card 4 · Advanced Flow Control Parameters (Draft-Preserved, Diff-Only CAS Guarded)
    ulInp = el("input", {
      type: "text",
      inputMode: "numeric",
      className: "input num-tabular",
      value: String(advDraft.ul_mbps),
      "aria-label": t("network.ulMbps"),
      onInput: () => { syncDraftFromControls(true); updateAdvSummary(); },
      onChange: () => { syncDraftFromControls(true); updateAdvSummary(); },
    });

    dlInp = el("input", {
      type: "text",
      inputMode: "numeric",
      className: "input num-tabular",
      value: String(advDraft.dl_mbps),
      disabled: !dlShapingVal,
      "aria-label": t("network.dlMbps"),
      onInput: () => { syncDraftFromControls(true); updateAdvSummary(); },
      onChange: () => { syncDraftFromControls(true); updateAdvSummary(); },
    });

    rttInp = el("input", {
      type: "text",
      inputMode: "numeric",
      className: "input num-tabular",
      value: String(advDraft.rtt_ms),
      "aria-label": t("network.rttMs"),
      onInput: () => { syncDraftFromControls(true); updateAdvSummary(); },
      onChange: () => { syncDraftFromControls(true); updateAdvSummary(); },
    });

    reflectorsInp = el("input", {
      type: "text",
      className: "input",
      value: advDraft.reflectors,
      maxLength: 255,
      placeholder: "1.1.1.1, 223.5.5.5",
      "aria-label": t("network.customReflectors"),
      onInput: () => syncDraftFromControls(true),
      onChange: () => syncDraftFromControls(true),
    });

    const dlHint = el("span", {
      className: "field-hint",
      style: dlShapingVal ? "display:none" : "",
      text: t("network.dlMbpsDisabledHint"),
    });
    const dlField = el("label", {
      className: "field",
      style: dlShapingVal ? "" : "opacity:0.65",
    }, [
      el("span", { className: "field-label", text: t("network.dlMbps") }),
      dlInp,
      dlHint,
    ]);

    const advSummaryEl = el("span", { className: "adv-summary num-tabular" });
    function updateAdvSummary() {
      const ulText = ulInp.value.trim() || String(net.ul_mbps);
      const dlText = dlInp.value.trim() || String(net.dl_mbps);
      const rttText = rttInp.value.trim() || String(net.rtt_ms);
      advSummaryEl.textContent = dlShapingVal
        ? t("network.advSummaryBidir", { ul: ulText, dl: dlText, rtt: rttText })
        : t("network.advSummaryUl", { ul: ulText, rtt: rttText });
    }
    updateAdvSummary();

    const advDetails = el("details", {
      className: "adv-details",
      open: advOpen,
      style: "border:none;background:transparent",
      onToggle: (ev) => {
        advOpen = Boolean(ev.currentTarget.open);
      },
    }, [
      el("summary", { style: "padding:4px 0;min-height:44px" }, [
        el("span", { className: "panel-title", text: t("network.advTitle") }),
        advSummaryEl,
        Icons.svgIcon("arrow", "icon-sm"),
      ]),
      el("div", { style: "display:flex;flex-direction:column;gap:16px;padding-top:10px" }, [
        el("div", { className: "list-rows" }, [
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("network.dlShaping") }),
              el("span", { className: "row-desc", text: t("network.dlShapingDesc") }),
            ]),
            toggleSwitch({
              checked: dlShapingVal,
              ariaLabel: t("network.dlShaping"),
              onChange: (v) => {
                dlShapingVal = Boolean(v);
                dlInp.disabled = !dlShapingVal;
                dlField.setAttribute("style", dlShapingVal ? "" : "opacity:0.65");
                dlHint.setAttribute("style", dlShapingVal ? "display:none" : "");
                syncDraftFromControls(true);
                updateAdvSummary();
              },
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("network.autorate") }),
              el("span", { className: "row-desc", text: t("network.autorateDesc") }),
            ]),
            toggleSwitch({
              checked: autorateVal,
              ariaLabel: t("network.autorate"),
              onChange: (v) => {
                autorateVal = Boolean(v);
                syncDraftFromControls(true);
              },
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("network.rpsMulticore") }),
              el("span", { className: "row-desc", text: t("network.rpsMulticoreDesc") }),
            ]),
            toggleSwitch({
              checked: rpsVal,
              ariaLabel: t("network.rpsMulticore"),
              onChange: (v) => {
                rpsVal = Boolean(v);
                syncDraftFromControls(true);
              },
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("div", { className: "row-label" }, [
              el("span", { className: "row-title", text: t("network.cpuBoostOnSw") }),
              el("span", { className: "row-desc", text: t("network.cpuBoostOnSwDesc") }),
            ]),
            toggleSwitch({
              checked: net.cpu_boost_known ? cpuBoostVal : false,
              disabled: !net.cpu_boost_known,
              ariaLabel: t("network.cpuBoostOnSw"),
              onChange: (v) => {
                if (!net.cpu_boost_known) return;
                cpuBoostVal = Boolean(v);
                syncDraftFromControls(true);
              },
            }),
          ]),
        ]),
        el("div", { className: "form-grid", style: "padding:0" }, [
          el("label", { className: "field" }, [
            el("span", { className: "field-label", text: t("network.ulMbps") }),
            ulInp,
          ]),
          dlField,
          el("label", { className: "field field-full" }, [
            el("span", { className: "field-label", text: t("network.rttMs") }),
            rttInp,
          ]),
          el("label", { className: "field field-full" }, [
            el("span", { className: "field-label", text: t("network.customReflectors") }),
            reflectorsInp,
            el("span", { className: "field-hint", text: t("network.customReflectorsHint") }),
          ]),
        ]),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: t("network.saveAdv"),
            onClick: async () => {
              syncDraftFromControls(false);
              const base = advDraft ? advDraft.baseValues : extractAdvBase(net);
              const baseRev = advDraft ? advDraft.baseRev : baseRevInit;
              const liveRev = readLiveRev(Api, ctx, snap);

              // P1-01(2): Forbid silent stale overwrite if rev advanced in background
              if (liveRev !== baseRev) {
                const reqSessionGen = netSessionGen;
                advDraft = null;
                clearPageDirty();
                if (typeof Api.fetchSnapshot === "function") {
                  const fresh = await Api.fetchSnapshot(true);
                  if (reqSessionGen !== netSessionGen) return;
                  if (fresh && typeof fresh === "object") {
                    if (typeof fresh.rev === "number") snap.rev = fresh.rev;
                    if ("network" in fresh) snap.network = fresh.network;
                  }
                }
                toast(I18n.errText("rev_mismatch"), "warn");
                ctx.rerender();
                return;
              }

              const ulVal = parseIntStrict(ulInp.value);
              if (!Number.isInteger(ulVal) || ulVal < 1 || ulVal > 500) {
                toast(I18n.errText("invalid_bandwidth"), "warn");
                return;
              }
              const dlEdited = dlInp.value.trim() !== String(base.dl_mbps);
              const dlVal = (dlShapingVal || dlEdited) ? parseIntStrict(dlInp.value) : base.dl_mbps;
              if (!Number.isInteger(dlVal) || dlVal < 10 || dlVal > 1500) {
                toast(I18n.errText("invalid_bandwidth"), "warn");
                return;
              }
              const rttVal = parseIntStrict(rttInp.value);
              if (!Number.isInteger(rttVal) || rttVal < 60 || rttVal > 300) {
                toast(I18n.errText("invalid_rtt"), "warn");
                return;
              }

              // P1-01(1): Submit ONLY fields that actually changed from baseValues
              const diffPayload = {};
              if (dlShapingVal !== base.dl_shaping) diffPayload.dl_shaping = dlShapingVal;
              if (autorateVal !== base.autorate) diffPayload.autorate = autorateVal;
              if (rpsVal !== base.rps_multicore) diffPayload.rps_multicore = rpsVal;
              if (net.cpu_boost_known && Boolean(base.cpu_boost_known) && cpuBoostVal !== base.cpu_boost_on_sw) {
                diffPayload.cpu_boost_on_sw = cpuBoostVal;
              }
              if (ulVal !== base.ul_mbps) diffPayload.ul_mbps = ulVal;
              if (dlVal !== base.dl_mbps && (dlShapingVal || dlEdited)) diffPayload.dl_mbps = dlVal;
              const reflectors = reflectorsInp.value.trim();
              if (reflectors !== base.reflectors) diffPayload.reflectors = reflectors;
              if (rttVal !== base.rtt_ms) diffPayload.rtt_ms = rttVal;

              if (Object.keys(diffPayload).length === 0) {
                advDraft = null;
                clearPageDirty();
                toast(t("network.noAdvChanges"), "ok");
                ctx.rerender();
                return;
              }

              const reqSessionGen = netSessionGen;
              const reqDraft = advDraft;
              const reqSeq = reqDraft ? reqDraft.editSeq : -1;
              const res = await mutateRpc("network.set_config", diffPayload);
              if (reqSessionGen !== netSessionGen) return;
              if (!res || !res.ok) {
                const hasNetReadback = Boolean(res && res.data && res.data.network);
                if (hasNetReadback) snap.network = res.data.network;
                if (res && typeof res.rev === "number" && res.state !== "conflict") {
                  snap.rev = res.rev;
                  if (advDraft === reqDraft && advDraft) advDraft.baseRev = res.rev;
                }
                toast(I18n.errText(res && res.error), "danger");
                if (res && res.state === "conflict") {
                  if (advDraft === reqDraft && advDraft && advDraft.editSeq === reqSeq) {
                    advDraft = null;
                    clearPageDirty();
                  }
                  ctx.rerender();
                } else if (hasNetReadback || (res && res.state === "unknown")) {
                  ctx.rerender();
                }
                return;
              }

              const returnedNet = (res.data && res.data.network)
                || (Api.getState && Api.getState().snapshot && Api.getState().snapshot.network)
                || null;
              if (returnedNet) snap.network = returnedNet;
              const liveSnapAfterSave = Api.getState && Api.getState().snapshot;
              if (liveSnapAfterSave && liveSnapAfterSave.device && liveSnapAfterSave.device.cpu_freq && snap.device) {
                snap.device.cpu_freq = liveSnapAfterSave.device.cpu_freq;
              }
              if (typeof res.rev === "number") snap.rev = res.rev;

              const latest = normalizeNetwork((res.data && res.data.network) || snap.network);
              if (advDraft === reqDraft && advDraft && advDraft.editSeq === reqSeq) {
                advDraft = null;
                clearPageDirty();
              } else if (advDraft) {
                const nextRev = typeof res.rev === "number" ? res.rev : readLiveRev(Api, ctx, snap);
                if (advDraft === reqDraft || advDraft.baseRev === baseRev) {
                  advDraft.baseRev = nextRev;
                  advDraft.baseValues = extractAdvBase(latest);
                }
                advDraft.dirty = true;
                markPageDirty();
              }
              // P2-03: Honest degraded warning toast on save
              if (latest.effective_state === "degraded") {
                toast(t("network.degradedBanner"), "warn");
              } else {
                toast(t("common.saved"), "ok");
              }
              ctx.rerender();
            },
          }),
          el("button", {
            type: "button",
            className: "btn",
            text: t("network.resetAdv"),
            onClick: () => {
              advDraft = null;
              clearPageDirty();
              ctx.rerender();
            },
          }),
        ]),
      ]),
    ]);
    if (advOpen) advDetails.open = true;

    const advPanel = el("section", { className: "panel surface" }, [advDetails]);
    rootEl.appendChild(advPanel);

    // 5. Card 5 · Transparent Proxy Extension Slot (P2-01: Honest Capability Readback)
    const capBadges = [
      ["CAKE", capsRaw.cake],
      ["IFB", capsRaw.ifb],
      ["Conntrack", capsRaw.ctnetlink],
      ["TPROXY", capsRaw.tproxy_ready],
    ];

    const tproxyState = capsRaw.tproxy_ready;
    const tproxyBadgeClass = tproxyState === true ? "pill ok" : "pill";
    const tproxyBadgeText = tproxyState === true
      ? t("network.tproxyReadyBadge")
      : tproxyState === false
        ? t("network.tproxyPendingBadge")
        : t("network.tproxyUnknownBadge");
    const tproxyDescText = tproxyState === true
      ? t("network.tproxyReadyDesc")
      : tproxyState === false
        ? t("network.tproxyPendingDesc")
        : t("network.tproxyUnknownDesc");

    const tproxyPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("network.tproxyTitle") }),
        el("span", { className: tproxyBadgeClass, text: tproxyBadgeText }),
      ]),
      el("p", { className: "panel-sub", text: tproxyDescText }),
      el("div", { className: "btn-row" }, capBadges.map(([name, state]) =>
        el("span", {
          className: state === true ? "pill mono ok" : "pill mono",
          text: state === true
            ? name
            : state === false
              ? t("network.capOff", { name })
              : t("network.capUnknown", { name }),
        })
      )),
      el("span", { className: "field-hint", text: t("network.tproxySharedNote") }),
    ]);
    rootEl.appendChild(tproxyPanel);
  }

  return {
    render,
    normalizeNetwork,
    resetDraft,
  };
});
