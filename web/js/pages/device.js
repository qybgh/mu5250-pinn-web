// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Device Page (#device)
 * Direct Power, Reverse Powerbank, Type-C PR_Swap, USB Mode (1.5s debounce),
 * Screen 4-digit PIN lock, Dynamic 3C Regulatory Plate, Safe Reboot / Poweroff.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.device = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VALID_CPU_MODES = ["auto", "balanced", "performance", "powersave"];
  const VALID_CPU_REASONS = [
    "idle_dynamic", "sw_net_boost", "balanced", "performance", "powersave",
    "battery_fallback", "thermal_guard", "unavailable", "degraded",
  ];
  const VALID_THERMAL_PROFILES = ["cool", "stock", "performance", "custom"];
  const VALID_CHARGE_STATES = ["stock", "limited", "direct_bypass", "degraded", "unavailable"];
  const THERMAL_PRESET_TARGETS = {
    cool: { cpu_trip_c: 68, battery_trip_c: 40, rf_offset_c: -5, charge_limit: 4 },
    stock: { cpu_trip_c: 75, battery_trip_c: 44, rf_offset_c: 0, charge_limit: 0 },
    performance: { cpu_trip_c: 80, battery_trip_c: 46, rf_offset_c: 5, charge_limit: 0 },
  };

  let usbDebounceUntil = 0;
  let activePinCleanup = null;
  let activeThermalModalCleanup = null;
  let thermalModalGen = 0;
  let cpuAdvOpen = false;
  let cpuAdvDraft = null;
  let thermalCustomOpen = false;
  let thermalCustomCollapsed = false;
  let thermalSegPreviewCustom = false;
  let thermalCustomDraft = null;
  let cpuHashWatcherBound = false;
  let cpuSessionGen = 0;
  const subscribedCpuApis = typeof WeakSet === "function" ? new WeakSet() : new Set();

  function isDeviceHash() {
    if (typeof window === "undefined" || !window.location) return true;
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return raw === "device";
  }

  function isLiveOffline(Api, ctx) {
    const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if (liveSt && typeof liveSt.offlineActive === "boolean") return liveSt.offlineActive;
    return Boolean(ctx && ctx.apiState && ctx.apiState.offlineActive === true);
  }

  function canSubmitThermalNow(Api, ctx, reqSessionGen) {
    if (reqSessionGen !== undefined && reqSessionGen !== cpuSessionGen) return false;
    if (!isDeviceHash()) return false;
    const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if ((liveSt && liveSt.authenticated === false) || (ctx && ctx.apiState && ctx.apiState.authenticated === false)) {
      return false;
    }
    if (isLiveOffline(Api, ctx)) return false;
    return true;
  }

  function dismissThermalRiskModal() {
    thermalModalGen += 1;
    const closeFn = activeThermalModalCleanup;
    activeThermalModalCleanup = null;
    if (typeof closeFn === "function") {
      closeFn();
    }
  }

  function resetCpuDraft() {
    cpuAdvDraft = null;
    cpuAdvOpen = false;
  }

  function resetThermalDraft() {
    thermalCustomDraft = null;
    thermalCustomOpen = false;
    thermalCustomCollapsed = false;
    thermalSegPreviewCustom = false;
  }

  function invalidateCpuSession() {
    cpuSessionGen += 1;
    dismissThermalRiskModal();
    resetCpuDraft();
    resetThermalDraft();
  }

  function syncPageDirtyAttr(rootEl, ctx) {
    const anyDirty = Boolean(
      (cpuAdvDraft && cpuAdvDraft.dirty) ||
      (thermalCustomDraft && thermalCustomDraft.dirty)
    );
    if (anyDirty) {
      if (rootEl && rootEl.dataset) rootEl.dataset.dirty = "true";
      if (rootEl && typeof rootEl.setAttribute === "function") rootEl.setAttribute("data-dirty", "true");
      if (ctx && typeof ctx.markDirty === "function") ctx.markDirty();
    } else {
      if (rootEl && rootEl.dataset) delete rootEl.dataset.dirty;
      if (rootEl && typeof rootEl.removeAttribute === "function") rootEl.removeAttribute("data-dirty");
    }
  }

  function ensureCpuRouteLeaveWatcher() {
    if (cpuHashWatcherBound || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    cpuHashWatcherBound = true;
    window.addEventListener("hashchange", () => {
      if (!isDeviceHash()) {
        dismissThermalRiskModal();
        resetCpuDraft();
        resetThermalDraft();
      }
    });
  }

  function ensureCpuLifecycleWatchers(Api) {
    ensureCpuRouteLeaveWatcher();
    if (Api && typeof Api.subscribe === "function" && !subscribedCpuApis.has(Api)) {
      subscribedCpuApis.add(Api);
      Api.subscribe((st) => {
        if (!st || !st.authenticated) {
          invalidateCpuSession();
        }
      });
    }
  }

  function fmtFreqKhz(khz) {
    const n = Number(khz);
    if (!Number.isFinite(n) || n <= 0) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)} GHz`;
    return `${Math.round(n / 1e3)} MHz`;
  }

  function normalizeCpuFreq(rawCpu, devObj) {
    const hasCpu = Boolean(rawCpu && typeof rawCpu === "object" && !Array.isArray(rawCpu));
    const raw = hasCpu ? rawCpu : {};
    const dev = devObj && typeof devObj === "object" ? devObj : {};
    const availableKhz = Array.isArray(raw.available_khz)
      ? raw.available_khz.filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const available = hasCpu && raw.available === true && availableKhz.length > 0;
    const mode = hasCpu && VALID_CPU_MODES.includes(raw.mode) ? raw.mode : (hasCpu ? "auto" : "");
    const acOnlyKnown = hasCpu && typeof raw.ac_only === "boolean";
    const minKhz = hasCpu && Number.isInteger(raw.min_khz) && raw.min_khz >= 0 ? raw.min_khz : 0;
    const maxKhz = hasCpu && Number.isInteger(raw.max_khz) && raw.max_khz >= 0 ? raw.max_khz : 0;
    const curKhz = hasCpu && Number.isInteger(raw.cur_khz) && raw.cur_khz > 0 ? raw.cur_khz : 0;
    const curMinKhz = hasCpu && Number.isInteger(raw.cur_min_khz) && raw.cur_min_khz > 0 ? raw.cur_min_khz : 0;
    const curMaxKhz = hasCpu && Number.isInteger(raw.cur_max_khz) && raw.cur_max_khz > 0 ? raw.cur_max_khz : 0;
    const governor = hasCpu && typeof raw.governor === "string" && raw.governor.trim() ? raw.governor.trim() : "";
    const reason = hasCpu && VALID_CPU_REASONS.includes(raw.effective_reason)
      ? raw.effective_reason
      : (hasCpu && raw.available === false ? "unavailable" : "");

    const cpuTemp = hasCpu && raw.thermal_cpu_c != null && Number.isFinite(Number(raw.thermal_cpu_c))
      ? Number(raw.thermal_cpu_c)
      : (dev.cpu_temp_c != null && Number.isFinite(Number(dev.cpu_temp_c)) ? Number(dev.cpu_temp_c) : null);
    const batTemp = hasCpu && raw.thermal_battery_c != null && Number.isFinite(Number(raw.thermal_battery_c))
      ? Number(raw.thermal_battery_c)
      : (dev.battery_temp_c != null && Number.isFinite(Number(dev.battery_temp_c)) ? Number(dev.battery_temp_c) : null);

    return {
      present: hasCpu,
      available,
      mode,
      ac_only_known: acOnlyKnown,
      ac_only: acOnlyKnown ? raw.ac_only : false,
      min_khz: minKhz,
      max_khz: maxKhz,
      available_khz: availableKhz,
      cur_khz: curKhz,
      cur_min_khz: curMinKhz,
      cur_max_khz: curMaxKhz,
      governor,
      boost_active: Boolean(hasCpu && raw.boost_active),
      thermal_guard_active: Boolean(hasCpu && raw.thermal_guard_active),
      thermal_cpu_c: cpuTemp,
      thermal_battery_c: batTemp,
      thermal_cpu_trip_c: hasCpu && Number.isInteger(raw.thermal_cpu_trip_c) && raw.thermal_cpu_trip_c > 0
        ? raw.thermal_cpu_trip_c : null,
      thermal_battery_trip_c: hasCpu && Number.isInteger(raw.thermal_battery_trip_c) && raw.thermal_battery_trip_c > 0
        ? raw.thermal_battery_trip_c : null,
      effective_reason: reason,
      degraded: Boolean(hasCpu && raw.degraded),
    };
  }

  function extractCpuAdvBase(cpu) {
    return {
      min_khz: cpu.min_khz,
      max_khz: cpu.max_khz,
    };
  }

  function sameCpuAdvBase(a, b) {
    if (!a || !b) return false;
    return a.min_khz === b.min_khz && a.max_khz === b.max_khz;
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

  function parseIntStrict(raw) {
    const s = String(raw ?? "").trim();
    if (!/^\d+$/.test(s)) return NaN;
    return Number(s);
  }

  function parseSignedIntStrict(raw) {
    const s = String(raw ?? "").trim();
    if (!/^-?\d+$/.test(s) || s === "-0" || /^-?0\d+$/.test(s)) return NaN;
    return Number(s);
  }

  function fmtSignedOffsetC(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return "—";
    return n > 0 ? `+${n}°C` : `${n}°C`;
  }

  function normalizeThermal(rawThermal) {
    const hasThermal = Boolean(rawThermal && typeof rawThermal === "object" && !Array.isArray(rawThermal));
    const raw = hasThermal ? rawThermal : {};
    const available = Boolean(hasThermal && raw.available === true);
    const profile = available && VALID_THERMAL_PROFILES.includes(raw.profile) ? raw.profile : "";
    const suspended = Boolean(available && raw.suspended === true);
    const degraded = Boolean(available && raw.degraded === true);

    const cpuTripMin = available && Number.isInteger(raw.cpu_trip_min_c) ? raw.cpu_trip_min_c : 60;
    const cpuTripMax = available && Number.isInteger(raw.cpu_trip_max_c) ? raw.cpu_trip_max_c : 85;
    const cpuDefaultTrip = available && Number.isInteger(raw.cpu_default_trip_c) ? raw.cpu_default_trip_c : 75;
    const cpuHyst = available && Number.isInteger(raw.cpu_hyst_c) && raw.cpu_hyst_c > 0 ? raw.cpu_hyst_c : 7;
    const cpuTrip = available && Number.isInteger(raw.cpu_trip_c) ? raw.cpu_trip_c : cpuDefaultTrip;
    const cpuGuardActive = Boolean(available && raw.cpu_guard_active === true);

    const batTripMin = available && Number.isInteger(raw.battery_trip_min_c) ? raw.battery_trip_min_c : 38;
    const batTripMax = available && Number.isInteger(raw.battery_trip_max_c) ? raw.battery_trip_max_c : 48;
    const batDefaultTrip = available && Number.isInteger(raw.battery_default_trip_c) ? raw.battery_default_trip_c : 44;
    const batHyst = available && Number.isInteger(raw.battery_hyst_c) && raw.battery_hyst_c > 0 ? raw.battery_hyst_c : 3;
    const batTrip = available && Number.isInteger(raw.battery_trip_c) ? raw.battery_trip_c : batDefaultTrip;

    const rfOffsetMin = available && Number.isInteger(raw.rf_offset_min_c) ? raw.rf_offset_min_c : -10;
    const rfOffsetMax = available && Number.isInteger(raw.rf_offset_max_c) ? raw.rf_offset_max_c : 10;
    const rfOffset = available && Number.isInteger(raw.rf_offset_c) ? raw.rf_offset_c : 0;
    const rfWritable = Boolean(available && raw.rf_writable === true);
    const rfZoneCount = available && Number.isInteger(raw.rf_zone_count) && raw.rf_zone_count >= 0 ? raw.rf_zone_count : 0;

    const paTempKnown = Boolean(available && raw.pa_temp_known === true && raw.pa_temp_c != null && Number.isFinite(Number(raw.pa_temp_c)));
    const paTemp = paTempKnown ? Number(raw.pa_temp_c) : null;
    const chassisTempKnown = Boolean(available && raw.chassis_temp_known === true && raw.chassis_temp_c != null && Number.isFinite(Number(raw.chassis_temp_c)));
    const chassisTemp = chassisTempKnown ? Number(raw.chassis_temp_c) : null;
    const chargerTempKnown = Boolean(available && raw.charger_temp_known === true && raw.charger_temp_c != null && Number.isFinite(Number(raw.charger_temp_c)));
    const chargerTemp = chargerTempKnown ? Number(raw.charger_temp_c) : null;

    const cleanTrips = (arr) => (available && Array.isArray(arr)
      ? arr.filter((n) => Number.isFinite(Number(n))).map(Number)
      : []);
    const paTripBase = cleanTrips(raw.pa_trip_base_c);
    const paTripLive = cleanTrips(raw.pa_trip_live_c);
    const chassisTripBase = cleanTrips(raw.chassis_trip_base_c);
    const chassisTripLive = cleanTrips(raw.chassis_trip_live_c);

    const rfThrottleKnown = Boolean(available && raw.rf_throttle_known === true);
    const rfThrottled = Boolean(rfThrottleKnown && raw.rf_throttled === true);
    const rfThrottleCur = rfThrottleKnown && Number.isInteger(raw.rf_throttle_cur) && raw.rf_throttle_cur >= 0
      ? raw.rf_throttle_cur : null;
    const rfThrottleMax = rfThrottleKnown && Number.isInteger(raw.rf_throttle_max) && raw.rf_throttle_max > 0
      ? raw.rf_throttle_max : null;

    const chargeLimitKnown = Boolean(available && raw.charge_limit_known === true);
    const chargeLimitMax = chargeLimitKnown && Number.isInteger(raw.charge_limit_max) && raw.charge_limit_max >= 0
      ? Math.min(raw.charge_limit_max, 10) : 10;
    const chargeLimit = available && Number.isInteger(raw.charge_limit) && raw.charge_limit >= 0
      ? Math.min(raw.charge_limit, 10) : 0;
    const chargeLimitCur = chargeLimitKnown && Number.isInteger(raw.charge_limit_cur) && raw.charge_limit_cur >= 0
      ? raw.charge_limit_cur : null;
    const chargeState = available && chargeLimitKnown && VALID_CHARGE_STATES.includes(raw.charge_state)
      ? raw.charge_state : "unavailable";

    const wifiThrottleKnown = Boolean(available && raw.wifi_throttle_known === true);
    const wifiThrottled = Boolean(wifiThrottleKnown && raw.wifi_throttled === true);
    const wifiThrottleCur = wifiThrottleKnown && Number.isInteger(raw.wifi_throttle_cur) && raw.wifi_throttle_cur >= 0
      ? raw.wifi_throttle_cur : null;
    const wifiThrottleMax = wifiThrottleKnown && Number.isInteger(raw.wifi_throttle_max) && raw.wifi_throttle_max > 0
      ? raw.wifi_throttle_max : null;

    const hwCriticalKnown = Boolean(
      available && raw.hw_critical_known === true &&
      Number.isInteger(raw.hw_critical_c) && raw.hw_critical_c > 0
    );
    const hwCriticalLocked = Boolean(hwCriticalKnown && raw.hw_critical_locked === true);
    const hwCriticalC = hwCriticalKnown ? raw.hw_critical_c : null;

    const isRelaxed = Boolean(
      available && (
        raw.is_relaxed === true ||
        profile === "performance" ||
        cpuTrip > cpuDefaultTrip ||
        batTrip > batDefaultTrip ||
        rfOffset > 0
      )
    );
    const anyThrottled = Boolean(
      available && (
        raw.any_throttled === true ||
        cpuGuardActive ||
        rfThrottled ||
        (chargeLimitKnown && chargeState === "limited" && chargeLimitCur > 0) ||
        wifiThrottled
      )
    );

    return {
      present: hasThermal,
      available,
      profile,
      is_relaxed: isRelaxed,
      degraded,
      suspended,
      cpu_trip_c: cpuTrip,
      cpu_hyst_c: cpuHyst,
      cpu_default_trip_c: cpuDefaultTrip,
      cpu_trip_min_c: cpuTripMin,
      cpu_trip_max_c: cpuTripMax,
      cpu_guard_active: cpuGuardActive,
      battery_trip_c: batTrip,
      battery_hyst_c: batHyst,
      battery_default_trip_c: batDefaultTrip,
      battery_trip_min_c: batTripMin,
      battery_trip_max_c: batTripMax,
      rf_offset_c: rfOffset,
      rf_offset_min_c: rfOffsetMin,
      rf_offset_max_c: rfOffsetMax,
      rf_writable: rfWritable,
      rf_zone_count: rfZoneCount,
      pa_temp_known: paTempKnown,
      pa_temp_c: paTemp,
      chassis_temp_known: chassisTempKnown,
      chassis_temp_c: chassisTemp,
      charger_temp_known: chargerTempKnown,
      charger_temp_c: chargerTemp,
      pa_trip_base_c: paTripBase,
      pa_trip_live_c: paTripLive,
      chassis_trip_base_c: chassisTripBase,
      chassis_trip_live_c: chassisTripLive,
      rf_throttle_known: rfThrottleKnown,
      rf_throttled: rfThrottled,
      rf_throttle_cur: rfThrottleCur,
      rf_throttle_max: rfThrottleMax,
      charge_limit_known: chargeLimitKnown,
      charge_limit: chargeLimit,
      charge_limit_cur: chargeLimitCur,
      charge_limit_max: chargeLimitMax,
      charge_state: chargeState,
      wifi_throttle_known: wifiThrottleKnown,
      wifi_throttled: wifiThrottled,
      wifi_throttle_cur: wifiThrottleCur,
      wifi_throttle_max: wifiThrottleMax,
      hw_critical_known: hwCriticalKnown,
      hw_critical_locked: hwCriticalLocked,
      hw_critical_c: hwCriticalC,
      any_throttled: anyThrottled,
    };
  }

  function extractThermalCustomBase(th) {
    return {
      cpu_trip_c: th.cpu_trip_c,
      battery_trip_c: th.battery_trip_c,
      rf_offset_c: th.rf_offset_c,
      charge_limit: th.charge_limit,
    };
  }

  function sameThermalCustomBase(a, b) {
    if (!a || !b) return false;
    return (
      a.cpu_trip_c === b.cpu_trip_c &&
      a.battery_trip_c === b.battery_trip_c &&
      a.rf_offset_c === b.rf_offset_c &&
      a.charge_limit === b.charge_limit
    );
  }

  function mergeThermalReadbackIntoSnapshot(targetSnap, th, cf, nextRev) {
    if (!targetSnap || typeof targetSnap !== "object") return;
    targetSnap.device = (targetSnap.device && typeof targetSnap.device === "object") ? targetSnap.device : {};
    if (th && typeof th === "object" && !Array.isArray(th)) {
      targetSnap.device.thermal = th;
      if (typeof th.rf_throttle_known === "boolean") {
        targetSnap.device.rf_throttle_known = th.rf_throttle_known;
        targetSnap.device.rf_throttled = Boolean(th.rf_throttle_known && th.rf_throttled);
      }
    }
    if (cf && typeof cf === "object" && !Array.isArray(cf)) {
      mergeCpuReadbackIntoSnapshot(targetSnap, cf, nextRev);
    } else if (typeof nextRev === "number") {
      targetSnap.rev = nextRev;
    }
  }

  function cpuReasonTone(reason, boostActive) {
    if (!reason) return "";
    if (reason === "thermal_guard" || reason === "unavailable" || reason === "degraded") return "warn";
    if (reason === "sw_net_boost" || reason === "performance" || boostActive) return "accent";
    return "ok";
  }

  function syncNetBoostFromCpu(targetSnap, cf) {
    if (!targetSnap || typeof targetSnap !== "object" || !cf || typeof cf !== "object") return;
    if (targetSnap.network && typeof targetSnap.network === "object" && !Array.isArray(targetSnap.network)) {
      const active = Boolean(cf.boost_active && cf.effective_reason === "sw_net_boost");
      if (typeof targetSnap.network.cpu_boost_active === "boolean" || "cpu_boost_on_sw" in targetSnap.network || active) {
        targetSnap.network.cpu_boost_active = active;
      }
    }
  }

  function mergeCpuReadbackIntoSnapshot(targetSnap, cf, nextRev) {
    if (!targetSnap || typeof targetSnap !== "object" || !cf || typeof cf !== "object") return;
    targetSnap.device = (targetSnap.device && typeof targetSnap.device === "object") ? targetSnap.device : {};
    targetSnap.device.cpu_freq = cf;
    if (typeof nextRev === "number") targetSnap.rev = nextRev;
    syncNetBoostFromCpu(targetSnap, cf);
  }

  function buildCpuPanel(rootEl, dev, snap, ctx) {
    const { el, segmentedControl, toggleSwitch, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    ensureCpuLifecycleWatchers(Api);
    const t = I18n.t;
    const mutateRpc = (cmd, params) => (Api.rpcMutate || Api.rpcWrite).call(Api, cmd, params);

    const liveApiState = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if ((ctx.apiState && ctx.apiState.authenticated === false) || (liveApiState && liveApiState.authenticated === false)) {
      invalidateCpuSession();
    }

    const cpu = normalizeCpuFreq(dev.cpu_freq, dev);

    const markPageDirty = () => syncPageDirtyAttr(rootEl, ctx);
    const clearPageDirty = () => syncPageDirtyAttr(rootEl, ctx);

    const initMinKhz = cpu.min_khz > 0 && cpu.available_khz.includes(cpu.min_khz) ? cpu.min_khz : 0;
    const initMaxKhz = cpu.max_khz > 0 && cpu.available_khz.includes(cpu.max_khz) ? cpu.max_khz : 0;
    const baseRevInit = readSnapshotRev(snap, ctx, Api);
    if (!cpuAdvDraft || !cpuAdvDraft.dirty) {
      cpuAdvDraft = {
        dirty: false,
        editSeq: 0,
        baseRev: baseRevInit,
        baseValues: extractCpuAdvBase(cpu),
        min_khz: String(initMinKhz),
        max_khz: String(initMaxKhz),
      };
    } else {
      markPageDirty();
    }

    let minSel = null;
    let maxSel = null;

    function syncCpuDraftFromControls(forceDirty) {
      if (!cpuAdvDraft || !minSel || !maxSel) return;
      const mutated = cpuAdvDraft.min_khz !== minSel.value || cpuAdvDraft.max_khz !== maxSel.value;
      cpuAdvDraft.min_khz = minSel.value;
      cpuAdvDraft.max_khz = maxSel.value;
      if (forceDirty || mutated) {
        cpuAdvDraft.editSeq = (cpuAdvDraft.editSeq || 0) + 1;
      }
      const b = cpuAdvDraft.baseValues;
      const hasDiff =
        minSel.value.trim() !== String(b.min_khz) ||
        maxSel.value.trim() !== String(b.max_khz);
      if (forceDirty || (mutated && hasDiff)) {
        cpuAdvDraft.dirty = true;
        markPageDirty();
      }
    }

    function applyCpuReadback(res, preRev, draftWasAligned) {
      const apiSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
      const liveSnap = apiSt && apiSt.snapshot;
      const liveCpu = (
        liveSnap && liveSnap.device && typeof liveSnap.device === "object" &&
        liveSnap.device.cpu_freq && typeof liveSnap.device.cpu_freq === "object" &&
        !Array.isArray(liveSnap.device.cpu_freq)
      ) ? liveSnap.device.cpu_freq : null;
      const resCpu = (
        res && res.data && res.data.cpu_freq &&
        typeof res.data.cpu_freq === "object" && !Array.isArray(res.data.cpu_freq)
      ) ? res.data.cpu_freq : null;

      const resRev = (res && typeof res.rev === "number") ? res.rev : undefined;
      const liveSnapRev = (liveSnap && typeof liveSnap.rev === "number") ? liveSnap.rev : undefined;

      // Never downgrade a newer snapshot already fetched by Api.rpcMutate
      const useLiveSnap = Boolean(
        liveCpu && liveSnapRev !== undefined && (
          resRev === undefined ||
          liveSnapRev > resRev ||
          (liveSnap !== snap && liveSnapRev >= resRev)
        )
      );

      let adoptedRev;
      if (useLiveSnap) {
        adoptedRev = liveSnapRev;
        snap.rev = liveSnapRev;
        snap.device = liveSnap.device;
        if ("network" in liveSnap) snap.network = liveSnap.network;
      } else {
        adoptedRev = resRev !== undefined ? resRev : readLiveRev(Api, ctx, snap);
        const chosenCpu = resCpu || liveCpu;
        if (chosenCpu) {
          mergeCpuReadbackIntoSnapshot(snap, chosenCpu, adoptedRev);
          if (liveSnap && liveSnap !== snap && (liveSnapRev === undefined || liveSnapRev <= adoptedRev)) {
            mergeCpuReadbackIntoSnapshot(liveSnap, chosenCpu, adoptedRev);
          }
        }
        if (liveSnap && liveSnap.network && (liveSnapRev === undefined || liveSnapRev <= adoptedRev)) {
          snap.network = liveSnap.network;
          if (chosenCpu) syncNetBoostFromCpu(snap, chosenCpu);
        }
        if (typeof adoptedRev === "number") snap.rev = adoptedRev;
      }

      const normAfter = normalizeCpuFreq(snap.device && snap.device.cpu_freq, snap.device);
      if (cpuAdvDraft && cpuAdvDraft.dirty && draftWasAligned) {
        if (sameCpuAdvBase(cpuAdvDraft.baseValues, normAfter)) {
          cpuAdvDraft.baseRev = adoptedRev;
        }
      }
      if (thermalCustomDraft && thermalCustomDraft.dirty && thermalCustomDraft.baseRev === preRev) {
        const normTh = normalizeThermal(snap.device && snap.device.thermal);
        if (sameThermalCustomBase(thermalCustomDraft.baseValues, normTh)) {
          thermalCustomDraft.baseRev = adoptedRev;
        }
      }
      return normAfter;
    }

    async function handleCpuWriteFailure(res, opts) {
      const { reqSessionGen, baseRev, reqDraft, reqSeq, clearDraftOnConflict, revertControl } = opts;
      if (reqSessionGen !== cpuSessionGen) return;
      if (typeof revertControl === "function") revertControl();

      const isConflict = Boolean(res && res.state === "conflict");
      const isUnknown = Boolean(res && (res.state === "unknown" || res.error === "write_outcome_unknown"));
      const trustedCpu = (
        res && res.data && res.data.cpu_freq &&
        typeof res.data.cpu_freq === "object" && !Array.isArray(res.data.cpu_freq)
      ) ? res.data.cpu_freq : null;
      const explicitRev = (!isConflict && res && typeof res.rev === "number") ? res.rev : undefined;
      const targetRev = explicitRev !== undefined ? explicitRev : baseRev;

      if (trustedCpu && !isConflict) {
        mergeCpuReadbackIntoSnapshot(snap, trustedCpu, explicitRev);
        const apiSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
        const liveSnap = apiSt && apiSt.snapshot;
        if (liveSnap && liveSnap !== snap) {
          const liveSnapRev = typeof liveSnap.rev === "number" ? liveSnap.rev : apiSt.currentRev;
          if (typeof liveSnapRev !== "number" || liveSnapRev === targetRev) {
            mergeCpuReadbackIntoSnapshot(liveSnap, trustedCpu, explicitRev);
          }
        }
      }

      toast(I18n.errText(res && res.error), "danger");

      if (isConflict) {
        if (clearDraftOnConflict && reqDraft && cpuAdvDraft === reqDraft && cpuAdvDraft.editSeq === reqSeq) {
          cpuAdvDraft = null;
          clearPageDirty();
        }
        ctx.rerender();
        return;
      }

      if (!isUnknown && res && res.error !== "unauthorized" && Api && typeof Api.fetchSnapshot === "function") {
        const apiStBefore = typeof Api.getState === "function" ? Api.getState() : null;
        if (!apiStBefore || (!apiStBefore.conflictActive && !apiStBefore.unknownWriteOp)) {
          try {
            const fresh = await Api.fetchSnapshot(true);
            if (reqSessionGen !== cpuSessionGen) return;
            const hasFreshCpu = Boolean(
              fresh && typeof fresh === "object" &&
              fresh.device && typeof fresh.device === "object" &&
              fresh.device.cpu_freq && typeof fresh.device.cpu_freq === "object" &&
              !Array.isArray(fresh.device.cpu_freq)
            );
            if (hasFreshCpu) {
              const freshRev = typeof fresh.rev === "number" ? fresh.rev : undefined;
              if (freshRev === undefined || freshRev >= targetRev) {
                if (freshRev !== undefined) snap.rev = freshRev;
                snap.device = fresh.device;
                if ("network" in fresh) snap.network = fresh.network;
                const apiStAfter = typeof Api.getState === "function" ? Api.getState() : null;
                const liveAfter = apiStAfter && apiStAfter.snapshot;
                if (liveAfter && liveAfter !== fresh && liveAfter !== snap) {
                  const liveAfterRev = typeof liveAfter.rev === "number" ? liveAfter.rev : undefined;
                  if (liveAfterRev === undefined || (freshRev !== undefined && liveAfterRev <= freshRev)) {
                    if (freshRev !== undefined) liveAfter.rev = freshRev;
                    liveAfter.device = fresh.device;
                    if ("network" in fresh) liveAfter.network = fresh.network;
                  }
                }
              }
            } else if (fresh && typeof fresh === "object" && trustedCpu) {
              const freshRev = typeof fresh.rev === "number" ? fresh.rev : targetRev;
              if (freshRev === targetRev) {
                mergeCpuReadbackIntoSnapshot(fresh, trustedCpu, explicitRev);
              }
            }
          } catch (_err) {
            if (reqSessionGen !== cpuSessionGen) return;
          }
        }
      }

      ctx.rerender();
    }

    const modeSeg = segmentedControl({
      full: true,
      value: cpu.available ? cpu.mode : "",
      options: VALID_CPU_MODES.map((m) => ({
        value: m,
        label: t("device.cpuMode." + m),
        disabled: !cpu.available,
      })),
      onChange: async (nextMode, segEl) => {
        if (!cpu.available || nextMode === cpu.mode) return;
        syncCpuDraftFromControls(false);
        const reqSessionGen = cpuSessionGen;
        const preRev = readLiveRev(Api, ctx, snap);
        const draftWasAligned = Boolean(cpuAdvDraft && cpuAdvDraft.baseRev === preRev);
        const res = await mutateRpc("device.set_cpu_freq", { mode: nextMode });
        if (reqSessionGen !== cpuSessionGen) return;
        if (!res || !res.ok) {
          await handleCpuWriteFailure(res, {
            reqSessionGen,
            baseRev: preRev,
            clearDraftOnConflict: false,
            revertControl: () => {
              if (segEl && typeof segEl.selectValue === "function") segEl.selectValue(cpu.mode, false);
            },
          });
          return;
        }
        const latest = applyCpuReadback(res, preRev, draftWasAligned);
        if (latest.degraded) {
          toast(t("device.cpuDegradedBanner"), "warn");
        } else {
          toast(t("common.saved"), "ok");
        }
        ctx.rerender();
      },
    });
    if (typeof modeSeg.setAttribute === "function") {
      modeSeg.setAttribute("aria-label", t("device.cpuTitle"));
    }

    const reasonTone = cpuReasonTone(cpu.effective_reason, cpu.boost_active);
    const reasonText = cpu.present && cpu.effective_reason
      ? t("device.cpuReason." + cpu.effective_reason)
      : t("common.unknown");
    const curFreqText = cpu.cur_khz > 0 ? fmtFreqKhz(cpu.cur_khz) : t("common.unknown");
    const rangeText = cpu.cur_min_khz > 0 && cpu.cur_max_khz > 0
      ? `${fmtFreqKhz(cpu.cur_min_khz)} – ${fmtFreqKhz(cpu.cur_max_khz)}`
      : t("common.unknown");
    const govText = cpu.governor || t("common.unknown");
    const tempText = cpu.thermal_cpu_c != null || cpu.thermal_battery_c != null
      ? `${cpu.thermal_cpu_c != null ? `${cpu.thermal_cpu_c}°C` : t("common.unknown")} / ${cpu.thermal_battery_c != null ? `${cpu.thermal_battery_c}°C` : t("common.unknown")}`
      : t("common.unknown");

    const buildFreqOptions = (selectedStr) => {
      const opts = [
        el("option", {
          value: "0",
          selected: selectedStr === "0",
          text: t("device.cpuFreqAuto"),
        }),
      ];
      for (const khz of cpu.available_khz) {
        const valStr = String(khz);
        opts.push(el("option", {
          value: valStr,
          selected: selectedStr === valStr,
          text: fmtFreqKhz(khz),
        }));
      }
      return opts;
    };

    const advSummaryEl = el("span", { className: "adv-summary num-tabular" });
    function updateCpuAdvSummary() {
      if (!cpu.available) {
        advSummaryEl.textContent = t("common.unknown");
        return;
      }
      if (!minSel || !maxSel) return;
      const minNum = parseIntStrict(minSel.value) || 0;
      const maxNum = parseIntStrict(maxSel.value) || 0;
      if (minNum === 0 && maxNum === 0) {
        advSummaryEl.textContent = t("device.cpuAdvSummaryAuto");
      } else {
        advSummaryEl.textContent = t("device.cpuAdvSummaryCustom", {
          min: minNum > 0 ? fmtFreqKhz(minNum) : t("device.cpuFreqAuto"),
          max: maxNum > 0 ? fmtFreqKhz(maxNum) : t("device.cpuFreqAuto"),
        });
      }
    }

    minSel = el("select", {
      className: "select num-tabular",
      disabled: !cpu.available,
      "aria-label": t("device.cpuMinFreq"),
      onChange: () => { syncCpuDraftFromControls(true); updateCpuAdvSummary(); },
    }, buildFreqOptions(String(cpuAdvDraft.min_khz)));

    maxSel = el("select", {
      className: "select num-tabular",
      disabled: !cpu.available,
      "aria-label": t("device.cpuMaxFreq"),
      onChange: () => { syncCpuDraftFromControls(true); updateCpuAdvSummary(); },
    }, buildFreqOptions(String(cpuAdvDraft.max_khz)));

    updateCpuAdvSummary();

    const advDetails = el("details", {
      className: "adv-details",
      open: cpuAdvOpen,
      onToggle: (ev) => {
        cpuAdvOpen = Boolean(ev.currentTarget.open);
      },
    }, [
      el("summary", { style: "min-height:44px" }, [
        el("span", { className: "row-title", text: t("device.cpuAdvTitle") }),
        advSummaryEl,
        Icons.svgIcon("arrow", "icon-sm"),
      ]),
      el("div", { style: "display:flex;flex-direction:column;gap:14px;padding:0 12px 14px" }, [
        el("div", { className: "form-grid", style: "padding:0" }, [
          el("label", { className: "field" }, [
            el("span", { className: "field-label", text: t("device.cpuMinFreq") }),
            minSel,
          ]),
          el("label", { className: "field" }, [
            el("span", { className: "field-label", text: t("device.cpuMaxFreq") }),
            maxSel,
          ]),
        ]),
        el("span", { className: "field-hint", text: t("device.cpuAdvHint") }),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            disabled: !cpu.available,
            text: t("device.cpuSaveAdv"),
            onClick: async () => {
              if (!cpu.available) return;
              syncCpuDraftFromControls(false);
              const base = cpuAdvDraft ? cpuAdvDraft.baseValues : extractCpuAdvBase(cpu);
              const baseRev = cpuAdvDraft ? cpuAdvDraft.baseRev : baseRevInit;
              const liveRev = readLiveRev(Api, ctx, snap);

              if (liveRev !== baseRev) {
                const reqSessionGen = cpuSessionGen;
                cpuAdvDraft = null;
                clearPageDirty();
                if (typeof Api.fetchSnapshot === "function") {
                  const fresh = await Api.fetchSnapshot(true);
                  if (reqSessionGen !== cpuSessionGen) return;
                  if (fresh && typeof fresh === "object") {
                    if (typeof fresh.rev === "number") snap.rev = fresh.rev;
                    if (fresh.device && typeof fresh.device === "object") snap.device = fresh.device;
                  }
                }
                toast(I18n.errText("rev_mismatch"), "warn");
                ctx.rerender();
                return;
              }

              const minVal = parseIntStrict(minSel.value);
              const maxVal = parseIntStrict(maxSel.value);
              if (
                !Number.isInteger(minVal) || minVal < 0 || (minVal !== 0 && !cpu.available_khz.includes(minVal)) ||
                !Number.isInteger(maxVal) || maxVal < 0 || (maxVal !== 0 && !cpu.available_khz.includes(maxVal)) ||
                (minVal > 0 && maxVal > 0 && minVal > maxVal)
              ) {
                toast(I18n.errText("invalid_freq"), "warn");
                return;
              }

              const diffPayload = {};
              if (minVal !== base.min_khz) diffPayload.min_khz = minVal;
              if (maxVal !== base.max_khz) diffPayload.max_khz = maxVal;

              if (Object.keys(diffPayload).length === 0) {
                cpuAdvDraft = null;
                clearPageDirty();
                toast(t("device.cpuNoAdvChanges"), "ok");
                ctx.rerender();
                return;
              }

              const reqSessionGen = cpuSessionGen;
              const reqDraft = cpuAdvDraft;
              const reqSeq = reqDraft ? reqDraft.editSeq : -1;
              const res = await mutateRpc("device.set_cpu_freq", diffPayload);
              if (reqSessionGen !== cpuSessionGen) return;
              if (!res || !res.ok) {
                await handleCpuWriteFailure(res, {
                  reqSessionGen,
                  baseRev,
                  reqDraft,
                  reqSeq,
                  clearDraftOnConflict: true,
                });
                return;
              }

              const latest = applyCpuReadback(res, baseRev, false);
              if (cpuAdvDraft === reqDraft && cpuAdvDraft && cpuAdvDraft.editSeq === reqSeq) {
                cpuAdvDraft = null;
                clearPageDirty();
              } else if (cpuAdvDraft) {
                const adoptedRev = typeof snap.rev === "number" ? snap.rev : readLiveRev(Api, ctx, snap);
                if (cpuAdvDraft === reqDraft || cpuAdvDraft.baseRev === baseRev) {
                  const expectedAfterSave = {
                    min_khz: "min_khz" in diffPayload ? diffPayload.min_khz : base.min_khz,
                    max_khz: "max_khz" in diffPayload ? diffPayload.max_khz : base.max_khz,
                  };
                  if (sameCpuAdvBase(expectedAfterSave, latest)) {
                    cpuAdvDraft.baseRev = adoptedRev;
                    cpuAdvDraft.baseValues = extractCpuAdvBase(latest);
                  }
                }
                cpuAdvDraft.dirty = true;
                markPageDirty();
              }
              if (latest.degraded) {
                toast(t("device.cpuDegradedBanner"), "warn");
              } else {
                toast(t("common.saved"), "ok");
              }
              ctx.rerender();
            },
          }),
          el("button", {
            type: "button",
            className: "btn",
            disabled: !cpu.available,
            text: t("device.cpuResetAdv"),
            onClick: () => {
              cpuAdvDraft = null;
              clearPageDirty();
              ctx.rerender();
            },
          }),
        ]),
      ]),
    ]);
    if (cpuAdvOpen) advDetails.open = true;

    return el("section", { className: "panel surface cpu-freq-panel" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.cpuTitle") }),
        el("div", { className: "btn-row" }, [
          cpu.cur_khz > 0
            ? el("span", { className: "pill mono num-tabular", text: curFreqText })
            : null,
          el("span", { className: reasonTone ? `pill ${reasonTone}` : "pill" }, [
            el("span", { className: reasonTone ? `status-dot ${reasonTone}` : "status-dot" }),
            el("span", { text: reasonText }),
          ]),
        ]),
      ]),
      cpu.thermal_guard_active
        ? el("div", { className: "notice warn" }, [
            el("span", {
              text: t("device.cpuThermalBanner", {
                cpu: cpu.thermal_cpu_trip_c != null ? cpu.thermal_cpu_trip_c : t("common.unknown"),
                bat: cpu.thermal_battery_trip_c != null ? cpu.thermal_battery_trip_c : t("common.unknown"),
              }),
            }),
          ])
        : null,
      !cpu.available
        ? el("div", { className: "notice warn" }, [
            el("span", { text: t("device.cpuUnavailableBanner") }),
          ])
        : (!cpu.thermal_guard_active && cpu.degraded
            ? el("div", { className: "notice warn" }, [
                el("span", { text: t("device.cpuDegradedBanner") }),
              ])
            : null),
      el("div", { className: "field" }, [
        modeSeg,
        cpu.available && cpu.mode
          ? el("span", { className: "row-desc", text: t("device.cpuModeDesc." + cpu.mode) })
          : null,
      ]),
      el("div", { className: "metric-strip" }, [
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("device.cpuCurFreq") }),
          el("span", { className: "metric-v", text: curFreqText }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("device.cpuGovernor") }),
          el("span", { className: "metric-v mono", text: govText }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("device.cpuEffectiveRange") }),
          el("span", { className: "metric-v", text: rangeText }),
        ]),
        el("div", { className: "metric-cell" }, [
          el("span", { className: "metric-k", text: t("device.cpuTemps") }),
          el("span", { className: "metric-v", text: tempText }),
        ]),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.cpuEffectiveReason") }),
          el("span", { className: reasonTone ? `pill ${reasonTone}` : "pill", text: reasonText }),
        ]),
        el("div", { className: "list-row" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("device.cpuAcOnly") }),
            el("span", { className: "row-desc", text: t("device.cpuAcOnlyDesc") }),
          ]),
          toggleSwitch({
            checked: cpu.available && cpu.ac_only_known ? Boolean(cpu.ac_only) : false,
            disabled: !cpu.available,
            ariaLabel: t("device.cpuAcOnly"),
            onChange: async (v, inputEl) => {
              if (!cpu.available) return;
              syncCpuDraftFromControls(false);
              const reqSessionGen = cpuSessionGen;
              const preRev = readLiveRev(Api, ctx, snap);
              const draftWasAligned = Boolean(cpuAdvDraft && cpuAdvDraft.baseRev === preRev);
              const res = await mutateRpc("device.set_cpu_freq", { ac_only: Boolean(v) });
              if (reqSessionGen !== cpuSessionGen) return;
              if (!res || !res.ok) {
                await handleCpuWriteFailure(res, {
                  reqSessionGen,
                  baseRev: preRev,
                  clearDraftOnConflict: false,
                  revertControl: () => {
                    if (inputEl) inputEl.checked = Boolean(cpu.ac_only);
                  },
                });
                return;
              }
              const latest = applyCpuReadback(res, preRev, draftWasAligned);
              if (latest.degraded) {
                toast(t("device.cpuDegradedBanner"), "warn");
              } else {
                toast(t("common.saved"), "ok");
              }
              ctx.rerender();
            },
          }),
        ]),
      ]),
      advDetails,
    ]);
  }

  function openThermalRiskModal(UI, I18n, stockSpec, targetSpec, modalOpts, onConfirm, onCancel) {
    const { el, openModal } = UI;
    const t = I18n.t;
    const opts = modalOpts || {};
    dismissThermalRiskModal();
    const myModalGen = thermalModalGen;
    let settled = false;
    let close = () => {};

    const fmtCharge = (lv) => (lv === 0
      ? t("device.thermalChargeStock")
      : t("device.thermalChargeLevel", { lv }));

    const rows = [
      {
        label: t("device.thermalRiskRowCpu"),
        stock: `${stockSpec.cpu_trip_c}°C`,
        target: `${targetSpec.cpu_trip_c}°C`,
        relaxed: targetSpec.cpu_trip_c > stockSpec.cpu_trip_c,
      },
      {
        label: t("device.thermalRiskRowBat"),
        stock: `${stockSpec.battery_trip_c}°C`,
        target: `${targetSpec.battery_trip_c}°C`,
        relaxed: targetSpec.battery_trip_c > stockSpec.battery_trip_c,
      },
      {
        label: t("device.thermalRiskRowRf"),
        stock: fmtSignedOffsetC(stockSpec.rf_offset_c),
        target: fmtSignedOffsetC(targetSpec.rf_offset_c),
        relaxed: targetSpec.rf_offset_c > stockSpec.rf_offset_c,
      },
      {
        label: t("device.thermalRiskRowCharge"),
        stock: fmtCharge(stockSpec.charge_limit),
        target: fmtCharge(targetSpec.charge_limit),
        relaxed: false,
      },
    ];

    let checkInp = null;
    const confirmBtn = el("button", {
      type: "button",
      className: "btn btn-danger",
      disabled: true,
      text: t("device.thermalRiskConfirmBtn"),
      onClick: async () => {
        if (myModalGen !== thermalModalGen) return;
        if (!checkInp || !checkInp.checked) return;
        if (typeof opts.canConfirm === "function" && !opts.canConfirm()) {
          settled = true;
          close();
          if (typeof opts.onBlocked === "function") opts.onBlocked();
          return;
        }
        settled = true;
        const okToClose = await onConfirm();
        if (okToClose !== false && myModalGen === thermalModalGen) close();
      },
    });

    checkInp = el("input", {
      type: "checkbox",
      className: "thermal-risk-check-input",
      checked: false,
      "aria-label": t("device.thermalRiskCheck"),
      onChange: (ev) => {
        if (myModalGen !== thermalModalGen) return;
        const checked = Boolean(ev && ev.currentTarget ? ev.currentTarget.checked : checkInp.checked);
        confirmBtn.disabled = !checked;
      },
    });

    const table = el("table", { className: "thermal-risk-table num-tabular" }, [
      el("thead", {}, [
        el("tr", {}, [
          el("th", { text: t("device.thermalRiskColItem") }),
          el("th", { text: t("device.thermalRiskColStock") }),
          el("th", { text: t("device.thermalRiskColTarget") }),
        ]),
      ]),
      el("tbody", {}, rows.map((r) => el("tr", {}, [
        el("td", { text: r.label }),
        el("td", { text: r.stock }),
        el("td", {
          className: r.relaxed ? "thermal-risk-target is-relaxed" : "thermal-risk-target",
          text: `${r.stock} → ${r.target}`,
        }),
      ]))),
    ]);

    const riskDescText = opts.hwLockVerified
      ? t("device.thermalRiskDescLocked", { temp: opts.hwCriticalC })
      : t("device.thermalRiskDesc");

    const body = el("div", { style: "display:flex;flex-direction:column;gap:14px" }, [
      el("div", { className: "notice danger" }, [
        el("span", { text: riskDescText }),
      ]),
      table,
      el("label", { className: "thermal-risk-check" }, [
        checkInp,
        el("span", { text: t("device.thermalRiskCheck") }),
      ]),
    ]);

    close = openModal({
      title: t("device.thermalRiskTitle"),
      body,
      actions: [
        el("button", {
          type: "button",
          className: "btn",
          text: t("common.cancel"),
          onClick: () => close(),
        }),
        confirmBtn,
      ],
      onClose: () => {
        if (activeThermalModalCleanup === close) {
          activeThermalModalCleanup = null;
        }
        if (!settled && myModalGen === thermalModalGen && typeof onCancel === "function") {
          onCancel();
        }
      },
    });
    activeThermalModalCleanup = close;

    return close;
  }

  function buildThermalPanel(rootEl, dev, snap, ctx) {
    const UI = window.PinnUI;
    const { el, segmentedControl, toast } = UI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    ensureCpuLifecycleWatchers(Api);
    const t = I18n.t;
    const unknown = t("common.unknown");
    const mutateRpc = (cmd, params) => (Api.rpcMutate || Api.rpcWrite).call(Api, cmd, params);

    const liveApiState = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if ((ctx.apiState && ctx.apiState.authenticated === false) || (liveApiState && liveApiState.authenticated === false)) {
      invalidateCpuSession();
    }

    const offlineNow = isLiveOffline(Api, ctx);
    if (offlineNow || !isDeviceHash()) {
      dismissThermalRiskModal();
    }
    const th = normalizeThermal(offlineNow ? null : dev.thermal);
    const hwLockVerified = Boolean(
      th.available &&
      th.hw_critical_known &&
      th.hw_critical_locked &&
      th.hw_critical_c != null
    );
    const writeAllowed = Boolean(!offlineNow && th.available && !th.suspended);
    const rfEditable = Boolean(writeAllowed && th.rf_writable);
    const chargeEditable = Boolean(
      writeAllowed &&
      th.charge_limit_known &&
      th.charge_state !== "degraded" &&
      th.charge_state !== "unavailable"
    );
    const effChargeMax = Math.max(0, Math.min(10, th.charge_limit_max));

    const baseRevInit = readSnapshotRev(snap, ctx, Api);
    if (!thermalCustomDraft || !thermalCustomDraft.dirty) {
      thermalCustomDraft = {
        dirty: false,
        editSeq: 0,
        baseRev: baseRevInit,
        baseValues: extractThermalCustomBase(th),
        cpu_trip_c: String(th.cpu_trip_c),
        battery_trip_c: String(th.battery_trip_c),
        rf_offset_c: String(th.rf_writable ? th.rf_offset_c : 0),
        charge_limit: String(th.charge_limit_known ? Math.min(th.charge_limit, effChargeMax) : 0),
      };
    }
    syncPageDirtyAttr(rootEl, ctx);

    let cpuInp = null;
    let batInp = null;
    let rfInp = null;
    let chgInp = null;

    function syncThermalDraftFromControls(forceDirty) {
      if (!thermalCustomDraft || !cpuInp || !batInp || !rfInp || !chgInp) return;
      const nextCpu = cpuInp.value;
      const nextBat = batInp.value;
      const nextRf = th.rf_writable ? rfInp.value : "0";
      const nextChg = (th.charge_limit_known && th.charge_state !== "degraded" && th.charge_state !== "unavailable")
        ? chgInp.value : "0";
      const mutated = (
        thermalCustomDraft.cpu_trip_c !== nextCpu ||
        thermalCustomDraft.battery_trip_c !== nextBat ||
        thermalCustomDraft.rf_offset_c !== nextRf ||
        thermalCustomDraft.charge_limit !== nextChg
      );
      thermalCustomDraft.cpu_trip_c = nextCpu;
      thermalCustomDraft.battery_trip_c = nextBat;
      thermalCustomDraft.rf_offset_c = nextRf;
      thermalCustomDraft.charge_limit = nextChg;
      if (forceDirty || mutated) {
        thermalCustomDraft.editSeq = (thermalCustomDraft.editSeq || 0) + 1;
      }
      const b = thermalCustomDraft.baseValues;
      const hasDiff = (
        nextCpu.trim() !== String(b.cpu_trip_c) ||
        nextBat.trim() !== String(b.battery_trip_c) ||
        nextRf.trim() !== String(b.rf_offset_c) ||
        nextChg.trim() !== String(b.charge_limit)
      );
      if (forceDirty || (mutated && hasDiff)) {
        thermalCustomDraft.dirty = true;
        syncPageDirtyAttr(rootEl, ctx);
      }
    }

    function applyThermalReadback(res, preRev, preserveCustomDraftIfAligned) {
      const apiSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
      const liveSnap = apiSt && apiSt.snapshot;
      const liveTh = (
        liveSnap && liveSnap.device && typeof liveSnap.device === "object" &&
        liveSnap.device.thermal && typeof liveSnap.device.thermal === "object" &&
        !Array.isArray(liveSnap.device.thermal)
      ) ? liveSnap.device.thermal : null;
      const resTh = (
        res && res.data && res.data.thermal &&
        typeof res.data.thermal === "object" && !Array.isArray(res.data.thermal)
      ) ? res.data.thermal : null;
      const resCpu = (
        res && res.data && res.data.cpu_freq &&
        typeof res.data.cpu_freq === "object" && !Array.isArray(res.data.cpu_freq)
      ) ? res.data.cpu_freq : null;
      const liveCpu = (
        liveSnap && liveSnap.device && typeof liveSnap.device === "object" &&
        liveSnap.device.cpu_freq && typeof liveSnap.device.cpu_freq === "object" &&
        !Array.isArray(liveSnap.device.cpu_freq)
      ) ? liveSnap.device.cpu_freq : null;

      const resRev = (res && typeof res.rev === "number") ? res.rev : undefined;
      const liveSnapRev = (liveSnap && typeof liveSnap.rev === "number") ? liveSnap.rev : undefined;

      const useLiveSnap = Boolean(
        liveTh && liveSnapRev !== undefined && (
          resRev === undefined ||
          liveSnapRev > resRev ||
          (liveSnap !== snap && liveSnapRev >= resRev)
        )
      );

      let adoptedRev;
      if (useLiveSnap) {
        adoptedRev = liveSnapRev;
        snap.rev = liveSnapRev;
        snap.device = liveSnap.device;
        if ("network" in liveSnap) snap.network = liveSnap.network;
      } else {
        adoptedRev = resRev !== undefined ? resRev : readLiveRev(Api, ctx, snap);
        const chosenTh = resTh || liveTh;
        const chosenCpu = resCpu || liveCpu;
        if (chosenTh || chosenCpu) {
          mergeThermalReadbackIntoSnapshot(snap, chosenTh, chosenCpu, adoptedRev);
          if (liveSnap && liveSnap !== snap && (liveSnapRev === undefined || liveSnapRev <= adoptedRev)) {
            mergeThermalReadbackIntoSnapshot(liveSnap, chosenTh, chosenCpu, adoptedRev);
          }
        }
        if (liveSnap && liveSnap.network && (liveSnapRev === undefined || liveSnapRev <= adoptedRev)) {
          snap.network = liveSnap.network;
          if (chosenCpu) syncNetBoostFromCpu(snap, chosenCpu);
        }
        if (typeof adoptedRev === "number") snap.rev = adoptedRev;
      }

      const normThAfter = normalizeThermal(snap.device && snap.device.thermal);
      const normCpuAfter = normalizeCpuFreq(snap.device && snap.device.cpu_freq, snap.device);
      if (cpuAdvDraft && cpuAdvDraft.dirty && cpuAdvDraft.baseRev === preRev) {
        if (sameCpuAdvBase(cpuAdvDraft.baseValues, normCpuAfter)) {
          cpuAdvDraft.baseRev = adoptedRev;
        }
      }
      if (preserveCustomDraftIfAligned && thermalCustomDraft && thermalCustomDraft.dirty) {
        if (sameThermalCustomBase(thermalCustomDraft.baseValues, normThAfter)) {
          thermalCustomDraft.baseRev = adoptedRev;
        }
      }
      return normThAfter;
    }

    async function handleThermalWriteFailure(res, opts) {
      const { reqSessionGen, baseRev, reqDraft, reqSeq, clearDraftOnConflict, revertControl } = opts;
      if (reqSessionGen !== cpuSessionGen) return;
      if (typeof revertControl === "function") revertControl();

      const isConflict = Boolean(res && res.state === "conflict");
      const isUnknown = Boolean(res && (res.state === "unknown" || res.error === "write_outcome_unknown"));
      const trustedTh = (
        res && res.data && res.data.thermal &&
        typeof res.data.thermal === "object" && !Array.isArray(res.data.thermal)
      ) ? res.data.thermal : null;
      const trustedCpu = (
        res && res.data && res.data.cpu_freq &&
        typeof res.data.cpu_freq === "object" && !Array.isArray(res.data.cpu_freq)
      ) ? res.data.cpu_freq : null;
      const explicitRev = (!isConflict && res && typeof res.rev === "number") ? res.rev : undefined;
      const targetRev = explicitRev !== undefined ? explicitRev : baseRev;

      if ((trustedTh || trustedCpu) && !isConflict) {
        mergeThermalReadbackIntoSnapshot(snap, trustedTh, trustedCpu, explicitRev);
        const apiSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
        const liveSnap = apiSt && apiSt.snapshot;
        if (liveSnap && liveSnap !== snap) {
          const liveSnapRev = typeof liveSnap.rev === "number" ? liveSnap.rev : apiSt.currentRev;
          if (typeof liveSnapRev !== "number" || liveSnapRev === targetRev) {
            mergeThermalReadbackIntoSnapshot(liveSnap, trustedTh, trustedCpu, explicitRev);
          }
        }
      }

      toast(I18n.errText(res && res.error), "danger");

      if (isConflict) {
        if (clearDraftOnConflict && reqDraft && thermalCustomDraft === reqDraft && thermalCustomDraft.editSeq === reqSeq) {
          resetThermalDraft();
          syncPageDirtyAttr(rootEl, ctx);
        }
        ctx.rerender();
        return;
      }

      if (!isUnknown && res && res.error !== "unauthorized" && Api && typeof Api.fetchSnapshot === "function") {
        const apiStBefore = typeof Api.getState === "function" ? Api.getState() : null;
        if (!apiStBefore || (!apiStBefore.conflictActive && !apiStBefore.unknownWriteOp)) {
          try {
            const fresh = await Api.fetchSnapshot(true);
            if (reqSessionGen !== cpuSessionGen) return;
            const hasFreshTh = Boolean(
              fresh && typeof fresh === "object" &&
              fresh.device && typeof fresh.device === "object" &&
              fresh.device.thermal && typeof fresh.device.thermal === "object" &&
              !Array.isArray(fresh.device.thermal)
            );
            if (hasFreshTh) {
              const freshRev = typeof fresh.rev === "number" ? fresh.rev : undefined;
              if (freshRev === undefined || freshRev >= targetRev) {
                if (freshRev !== undefined) snap.rev = freshRev;
                snap.device = fresh.device;
                if ("network" in fresh) snap.network = fresh.network;
                const apiStAfter = typeof Api.getState === "function" ? Api.getState() : null;
                const liveAfter = apiStAfter && apiStAfter.snapshot;
                if (liveAfter && liveAfter !== fresh && liveAfter !== snap) {
                  const liveAfterRev = typeof liveAfter.rev === "number" ? liveAfter.rev : undefined;
                  if (liveAfterRev === undefined || (freshRev !== undefined && liveAfterRev <= freshRev)) {
                    if (freshRev !== undefined) liveAfter.rev = freshRev;
                    liveAfter.device = fresh.device;
                    if ("network" in fresh) liveAfter.network = fresh.network;
                  }
                }
              }
            } else if (fresh && typeof fresh === "object" && (trustedTh || trustedCpu)) {
              const freshRev = typeof fresh.rev === "number" ? fresh.rev : targetRev;
              if (freshRev === targetRev) {
                mergeThermalReadbackIntoSnapshot(fresh, trustedTh, trustedCpu, explicitRev);
              }
            }
          } catch (_err) {
            if (reqSessionGen !== cpuSessionGen) return;
          }
        }
      }

      ctx.rerender();
    }

    const activeSegProfile = !th.available
      ? ""
      : (thermalSegPreviewCustom ? "custom" : th.profile);
    const stockBaselineSpec = {
      cpu_trip_c: th.cpu_default_trip_c || 75,
      battery_trip_c: th.battery_default_trip_c || 44,
      rf_offset_c: 0,
      charge_limit: 0,
    };

    async function submitPresetProfile(nextProfile, riskConfirmed, revertFn) {
      const reqSessionGen = cpuSessionGen;
      if (!canSubmitThermalNow(Api, ctx, reqSessionGen)) {
        if (typeof revertFn === "function") revertFn();
        if (isDeviceHash()) ctx.rerender();
        return true;
      }
      const preRev = readLiveRev(Api, ctx, snap);
      const reqDraft = thermalCustomDraft;
      const reqSeq = reqDraft ? (reqDraft.editSeq || 0) : -1;
      const payload = riskConfirmed
        ? { profile: nextProfile, risk_confirm: true }
        : { profile: nextProfile };
      const res = await mutateRpc("device.set_thermal_policy", payload);
      if (reqSessionGen !== cpuSessionGen) return true;
      if (!res || !res.ok) {
        await handleThermalWriteFailure(res, {
          reqSessionGen,
          baseRev: preRev,
          clearDraftOnConflict: false,
          revertControl: revertFn,
        });
        return true;
      }
      const latest = applyThermalReadback(res, preRev, false);
      const editedDuringFlight = Boolean(
        thermalCustomDraft &&
        thermalCustomDraft.dirty &&
        (thermalCustomDraft !== reqDraft || (thermalCustomDraft.editSeq || 0) !== reqSeq)
      );
      if (!editedDuringFlight) {
        resetThermalDraft();
      } else {
        thermalCustomOpen = true;
        thermalCustomCollapsed = false;
        thermalSegPreviewCustom = false;
        const adoptedRev = typeof snap.rev === "number" ? snap.rev : readLiveRev(Api, ctx, snap);
        const liveRevAfter = readLiveRev(Api, ctx, snap);
        const expectedPresetSpec = THERMAL_PRESET_TARGETS[nextProfile];
        const presetStillCurrent = Boolean(
          typeof res.rev === "number" &&
          adoptedRev === res.rev &&
          liveRevAfter === res.rev &&
          expectedPresetSpec &&
          latest.profile === nextProfile &&
          sameThermalCustomBase(expectedPresetSpec, latest)
        );
        if (thermalCustomDraft.baseRev === preRev && presetStillCurrent) {
          thermalCustomDraft.baseRev = res.rev;
          thermalCustomDraft.baseValues = extractThermalCustomBase(latest);
        }
        thermalCustomDraft.dirty = true;
      }
      syncPageDirtyAttr(rootEl, ctx);
      if (latest.degraded) {
        toast(t("device.thermalDegradedBanner"), "warn");
      } else {
        toast(t("common.saved"), "ok");
      }
      ctx.rerender();
      return true;
    }

    const profileSeg = segmentedControl({
      full: true,
      value: activeSegProfile,
      options: VALID_THERMAL_PROFILES.map((p) => ({
        value: p,
        label: t("device.thermalProfile." + p),
        disabled: !writeAllowed,
      })),
      onChange: async (nextProfile, segEl) => {
        const reqSessionGen = cpuSessionGen;
        const revertToActiveProfile = () => {
          thermalSegPreviewCustom = false;
          if (segEl && typeof segEl.selectValue === "function") {
            segEl.selectValue(th.profile || "", false);
          }
        };
        if (!writeAllowed || !canSubmitThermalNow(Api, ctx, reqSessionGen)) {
          revertToActiveProfile();
          if (isDeviceHash()) ctx.rerender();
          return;
        }
        if (nextProfile === "custom") {
          thermalCustomOpen = true;
          thermalCustomCollapsed = false;
          thermalSegPreviewCustom = true;
          ctx.rerender();
          return;
        }
        if (nextProfile === th.profile) {
          if (thermalCustomOpen || thermalSegPreviewCustom) {
            resetThermalDraft();
            syncPageDirtyAttr(rootEl, ctx);
            ctx.rerender();
          }
          return;
        }
        syncThermalDraftFromControls(false);
        if (nextProfile === "performance") {
          openThermalRiskModal(
            UI,
            I18n,
            stockBaselineSpec,
            THERMAL_PRESET_TARGETS.performance,
            {
              hwLockVerified,
              hwCriticalC: th.hw_critical_c,
              canConfirm: () => canSubmitThermalNow(Api, ctx, reqSessionGen),
              onBlocked: () => {
                revertToActiveProfile();
                if (isDeviceHash()) ctx.rerender();
              },
            },
            () => submitPresetProfile("performance", true, revertToActiveProfile),
            () => revertToActiveProfile()
          );
          return;
        }
        await submitPresetProfile(nextProfile, false, revertToActiveProfile);
      },
    });
    if (typeof profileSeg.setAttribute === "function") {
      profileSeg.setAttribute("aria-label", t("device.thermalTitle"));
    }

    // 4 Subsystem Live Status Blocks (strictly checking *_known booleans & offline state)
    const cpuTempLive = (!offlineNow && dev.cpu_temp_c != null && Number.isFinite(Number(dev.cpu_temp_c)))
      ? `${Number(dev.cpu_temp_c)}°C` : unknown;
    const cpuSubBlock = el("div", { className: "thermal-sub-item" }, [
      el("div", { className: "thermal-sub-head" }, [
        el("span", { className: "row-title", text: t("device.thermalSub.cpuTitle") }),
        !th.available
          ? el("span", { className: "pill", text: unknown })
          : el("span", { className: th.cpu_guard_active ? "pill warn" : "pill ok" }, [
              el("span", { className: th.cpu_guard_active ? "status-dot warn" : "status-dot ok" }),
              el("span", { text: t(th.cpu_guard_active ? "device.thermalSub.cpuActive" : "device.thermalSub.cpuStandby") }),
            ]),
      ]),
      el("div", { className: "thermal-sub-val", text: cpuTempLive }),
      el("div", {
        className: "thermal-sub-meta num-tabular",
        text: th.available
          ? t("device.thermalSub.cpuDetail", {
              trip: th.cpu_trip_c,
              clear: th.cpu_trip_c - th.cpu_hyst_c,
              hyst: th.cpu_hyst_c,
            })
          : unknown,
      }),
    ]);

    const paTempText = th.pa_temp_known ? `${th.pa_temp_c}°C` : unknown;
    const chassisTempText = th.chassis_temp_known ? `${th.chassis_temp_c}°C` : unknown;
    const rfTripsDetail = (th.available && (th.pa_trip_live_c.length > 0 || th.chassis_trip_live_c.length > 0))
      ? t("device.thermalSub.rfTrips", {
          paTrips: th.pa_trip_live_c.length > 0 ? th.pa_trip_live_c.map((n) => `${n}°`).join("/") : unknown,
          chassisTrips: th.chassis_trip_live_c.length > 0 ? th.chassis_trip_live_c.map((n) => `${n}°`).join("/") : unknown,
        })
      : null;
    const rfSubBlock = el("div", { className: "thermal-sub-item" }, [
      el("div", { className: "thermal-sub-head" }, [
        el("span", { className: "row-title", text: t("device.thermalSub.rfTitle") }),
        (!th.available || !th.rf_throttle_known)
          ? el("span", { className: "pill", text: unknown })
          : el("span", { className: th.rf_throttled ? "pill warn" : "pill ok" }, [
              el("span", { className: th.rf_throttled ? "status-dot warn" : "status-dot ok" }),
              el("span", { text: t(th.rf_throttled ? "device.thermalThrottle.rf" : "device.thermalSub.rfStandby") }),
            ]),
      ]),
      el("div", {
        className: "thermal-sub-val",
        text: t("device.thermalSub.rfTemps", { pa: paTempText, chassis: chassisTempText }),
      }),
      el("div", {
        className: "thermal-sub-meta num-tabular",
        text: !th.available
          ? unknown
          : (th.rf_throttle_known && th.rf_throttle_cur != null && th.rf_throttle_max != null
              ? t("device.thermalSub.rfOffsetLive", {
                  offset: fmtSignedOffsetC(th.rf_offset_c),
                  cur: th.rf_throttle_cur,
                  max: th.rf_throttle_max,
                })
              : t("device.thermalSub.rfOffsetOnly", { offset: fmtSignedOffsetC(th.rf_offset_c) })),
      }),
      rfTripsDetail ? el("div", { className: "thermal-sub-meta num-tabular", text: rfTripsDetail }) : null,
      th.available && !th.rf_writable
        ? el("div", { className: "thermal-sub-meta", text: t("device.thermalSub.rfReadOnlyHint") })
        : null,
    ]);

    const batTempText = (!offlineNow && dev.battery_temp_c != null && Number.isFinite(Number(dev.battery_temp_c)))
      ? `${Number(dev.battery_temp_c)}°C` : unknown;
    const chgTempText = th.charger_temp_known ? `${th.charger_temp_c}°C` : unknown;
    let batStatusPill;
    if (!th.available || !th.charge_limit_known || th.charge_state === "unavailable") {
      batStatusPill = el("span", { className: "pill", text: unknown });
    } else if (th.charge_state === "degraded") {
      batStatusPill = el("span", { className: "pill warn", text: t("device.thermalChargeState.degraded") });
    } else if (th.charge_state === "limited") {
      batStatusPill = el("span", {
        className: "pill warn num-tabular",
        text: t("device.thermalChargeState.limited", {
          cur: th.charge_limit_cur != null ? th.charge_limit_cur : th.charge_limit,
          max: effChargeMax,
        }),
      });
    } else if (th.charge_state === "direct_bypass") {
      batStatusPill = el("span", { className: "pill ok", text: t("device.thermalChargeState.direct_bypass") });
    } else {
      batStatusPill = el("span", { className: "pill ok", text: t("device.thermalChargeState.stock") });
    }
    const batSubBlock = el("div", { className: "thermal-sub-item" }, [
      el("div", { className: "thermal-sub-head" }, [
        el("span", { className: "row-title", text: t("device.thermalSub.batTitle") }),
        batStatusPill,
      ]),
      el("div", {
        className: "thermal-sub-val",
        text: t("device.thermalSub.batTemps", { bat: batTempText, chg: chgTempText }),
      }),
      el("div", {
        className: "thermal-sub-meta num-tabular",
        text: th.available
          ? t("device.thermalSub.batTripDetail", {
              trip: th.battery_trip_c,
              clear: th.battery_trip_c - th.battery_hyst_c,
              limit: th.charge_limit_known ? `Lv.${th.charge_limit}` : unknown,
            })
          : unknown,
      }),
    ]);

    let wifiStatusPill;
    if (!th.available || !th.wifi_throttle_known) {
      wifiStatusPill = el("span", { className: "pill", text: unknown });
    } else if (th.wifi_throttled) {
      wifiStatusPill = el("span", {
        className: "pill warn num-tabular",
        text: t("device.thermalThrottle.wifi", {
          cur: th.wifi_throttle_cur != null ? th.wifi_throttle_cur : 0,
          max: th.wifi_throttle_max != null ? th.wifi_throttle_max : 5,
        }),
      });
    } else {
      wifiStatusPill = el("span", {
        className: "pill ok num-tabular",
        text: t("device.thermalSub.wifiNormal", {
          cur: th.wifi_throttle_cur != null ? th.wifi_throttle_cur : 0,
          max: th.wifi_throttle_max != null ? th.wifi_throttle_max : 5,
        }),
      });
    }
    const hwCriticalText = (th.hw_critical_known && th.hw_critical_c != null)
      ? (th.hw_critical_locked
          ? t("device.thermalSub.hwLocked", { temp: th.hw_critical_c })
          : `${th.hw_critical_c}°C`)
      : t("device.thermalSub.hwUnknown");
    const wifiHwSubBlock = el("div", { className: "thermal-sub-item" }, [
      el("div", { className: "thermal-sub-head" }, [
        el("span", { className: "row-title", text: t("device.thermalSub.wifiHwTitle") }),
        wifiStatusPill,
      ]),
      el("div", { className: "thermal-sub-val", text: hwCriticalText }),
      (th.hw_critical_known && th.hw_critical_locked)
        ? el("div", { className: "thermal-sub-meta", text: t("device.thermalSub.hwNote") })
        : null,
    ]);

    // Collapsible Custom Controls with baseRev / editSeq draft protection
    const cpuValBadge = el("span", { className: "pill mono num-tabular" });
    const batValBadge = el("span", { className: "pill mono num-tabular" });
    const rfValBadge = el("span", { className: "pill mono num-tabular" });
    const chgValBadge = el("span", { className: "pill mono num-tabular" });
    const customSummaryEl = el("span", { className: "adv-summary num-tabular" });

    function updateCustomReadouts() {
      if (!th.available) {
        customSummaryEl.textContent = unknown;
        cpuValBadge.textContent = unknown;
        batValBadge.textContent = unknown;
        rfValBadge.textContent = unknown;
        chgValBadge.textContent = unknown;
        return;
      }
      if (!cpuInp || !batInp || !rfInp || !chgInp) return;
      const cv = parseSignedIntStrict(cpuInp.value);
      const bv = parseSignedIntStrict(batInp.value);
      const rv = th.rf_writable ? parseSignedIntStrict(rfInp.value) : 0;
      const lv = (th.charge_limit_known && th.charge_state !== "degraded" && th.charge_state !== "unavailable")
        ? parseSignedIntStrict(chgInp.value) : 0;
      cpuValBadge.textContent = Number.isInteger(cv) ? `${cv}°C` : unknown;
      batValBadge.textContent = Number.isInteger(bv) ? `${bv}°C` : unknown;
      rfValBadge.textContent = Number.isInteger(rv) ? fmtSignedOffsetC(rv) : unknown;
      chgValBadge.textContent = th.charge_limit_known && Number.isInteger(lv) ? `Lv.${lv}` : unknown;
      customSummaryEl.textContent = t("device.thermalCustomSummary", {
        cpu: Number.isInteger(cv) ? cv : unknown,
        bat: Number.isInteger(bv) ? bv : unknown,
        rf: Number.isInteger(rv) ? fmtSignedOffsetC(rv) : unknown,
        chg: th.charge_limit_known && Number.isInteger(lv) ? lv : unknown,
      });
    }

    const cpuFieldLabel = t("device.thermalFieldCpu", { min: th.cpu_trip_min_c, max: th.cpu_trip_max_c });
    const batFieldLabel = t("device.thermalFieldBat", { min: th.battery_trip_min_c, max: th.battery_trip_max_c });
    const rfFieldLabel = t("device.thermalFieldRf", { min: th.rf_offset_min_c, max: th.rf_offset_max_c });
    const chgFieldLabel = t("device.thermalFieldCharge", { max: effChargeMax });

    const onCustomControlEdit = () => {
      syncThermalDraftFromControls(true);
      updateCustomReadouts();
    };

    cpuInp = el("input", {
      type: "range",
      className: "thermal-range",
      min: String(th.cpu_trip_min_c),
      max: String(th.cpu_trip_max_c),
      step: "1",
      value: String(thermalCustomDraft.cpu_trip_c),
      disabled: !writeAllowed,
      "aria-label": cpuFieldLabel,
      onInput: onCustomControlEdit,
      onChange: onCustomControlEdit,
    });

    batInp = el("input", {
      type: "range",
      className: "thermal-range",
      min: String(th.battery_trip_min_c),
      max: String(th.battery_trip_max_c),
      step: "1",
      value: String(thermalCustomDraft.battery_trip_c),
      disabled: !writeAllowed,
      "aria-label": batFieldLabel,
      onInput: onCustomControlEdit,
      onChange: onCustomControlEdit,
    });

    rfInp = el("input", {
      type: "range",
      className: "thermal-range",
      min: String(th.rf_offset_min_c),
      max: String(th.rf_offset_max_c),
      step: "1",
      value: String(th.rf_writable ? thermalCustomDraft.rf_offset_c : 0),
      disabled: !rfEditable,
      "aria-label": rfFieldLabel,
      onInput: onCustomControlEdit,
      onChange: onCustomControlEdit,
    });

    chgInp = el("input", {
      type: "range",
      className: "thermal-range",
      min: "0",
      max: String(effChargeMax),
      step: "1",
      value: String(chargeEditable ? thermalCustomDraft.charge_limit : 0),
      disabled: !chargeEditable,
      "aria-label": chgFieldLabel,
      onInput: onCustomControlEdit,
      onChange: onCustomControlEdit,
    });

    updateCustomReadouts();

    async function executeCustomSave(diffPayload, targetSpec, base, baseRev, reqDraft, reqSeq, riskConfirmed) {
      const reqSessionGen = cpuSessionGen;
      if (!canSubmitThermalNow(Api, ctx, reqSessionGen)) {
        if (isDeviceHash()) ctx.rerender();
        return true;
      }
      const liveRevNow = readLiveRev(Api, ctx, snap);
      if (liveRevNow !== baseRev) {
        resetThermalDraft();
        syncPageDirtyAttr(rootEl, ctx);
        if (typeof Api.fetchSnapshot === "function") {
          const fresh = await Api.fetchSnapshot(true);
          if (reqSessionGen !== cpuSessionGen) return true;
          if (fresh && typeof fresh === "object") {
            if (typeof fresh.rev === "number") snap.rev = fresh.rev;
            if (fresh.device && typeof fresh.device === "object") snap.device = fresh.device;
          }
        }
        toast(I18n.errText("rev_mismatch"), "warn");
        ctx.rerender();
        return true;
      }

      const rpcPayload = { profile: "custom", ...diffPayload };
      if (riskConfirmed) rpcPayload.risk_confirm = true;
      const res = await mutateRpc("device.set_thermal_policy", rpcPayload);
      if (reqSessionGen !== cpuSessionGen) return true;
      if (!res || !res.ok) {
        await handleThermalWriteFailure(res, {
          reqSessionGen,
          baseRev,
          reqDraft,
          reqSeq,
          clearDraftOnConflict: true,
        });
        return true;
      }

      const latest = applyThermalReadback(res, baseRev, false);
      if (thermalCustomDraft === reqDraft && thermalCustomDraft && thermalCustomDraft.editSeq === reqSeq) {
        thermalCustomDraft = null;
        thermalCustomOpen = true;
        thermalCustomCollapsed = false;
        thermalSegPreviewCustom = false;
        syncPageDirtyAttr(rootEl, ctx);
      } else if (thermalCustomDraft) {
        thermalSegPreviewCustom = false;
        const adoptedRev = typeof snap.rev === "number" ? snap.rev : readLiveRev(Api, ctx, snap);
        const liveRevAfter = readLiveRev(Api, ctx, snap);
        if (
          (thermalCustomDraft === reqDraft || thermalCustomDraft.baseRev === baseRev) &&
          typeof res.rev === "number" &&
          adoptedRev === res.rev &&
          liveRevAfter === res.rev &&
          sameThermalCustomBase(targetSpec, latest)
        ) {
          thermalCustomDraft.baseRev = res.rev;
          thermalCustomDraft.baseValues = extractThermalCustomBase(latest);
        }
        thermalCustomDraft.dirty = true;
        syncPageDirtyAttr(rootEl, ctx);
      }
      if (latest.degraded) {
        toast(t("device.thermalDegradedBanner"), "warn");
      } else {
        toast(t("common.saved"), "ok");
      }
      ctx.rerender();
      return true;
    }

    const detailsOpen = Boolean(
      thermalCustomOpen ||
      (th.available && th.profile === "custom" && !thermalCustomCollapsed)
    );
    const customDetails = el("details", {
      className: "adv-details thermal-custom-details",
      open: detailsOpen,
      onToggle: (ev) => {
        const openNow = Boolean(ev.currentTarget.open);
        thermalCustomOpen = openNow;
        thermalCustomCollapsed = !openNow;
      },
    }, [
      el("summary", { style: "min-height:44px" }, [
        el("span", { className: "row-title", text: t("device.thermalCustomTitle") }),
        customSummaryEl,
        Icons.svgIcon("arrow", "icon-sm"),
      ]),
      el("div", { style: "display:flex;flex-direction:column;gap:14px;padding:0 12px 14px" }, [
        el("div", { className: "form-grid", style: "padding:0" }, [
          el("label", { className: "thermal-slider-field" }, [
            el("div", { className: "thermal-slider-head" }, [
              el("span", { className: "field-label", text: cpuFieldLabel }),
              cpuValBadge,
            ]),
            cpuInp,
          ]),
          el("label", { className: "thermal-slider-field" }, [
            el("div", { className: "thermal-slider-head" }, [
              el("span", { className: "field-label", text: batFieldLabel }),
              batValBadge,
            ]),
            batInp,
          ]),
          el("label", { className: "thermal-slider-field" }, [
            el("div", { className: "thermal-slider-head" }, [
              el("span", { className: "field-label", text: rfFieldLabel }),
              rfValBadge,
            ]),
            rfInp,
            !th.rf_writable && th.available
              ? el("span", { className: "field-hint", text: t("device.thermalFieldRfDisabled") })
              : null,
          ]),
          el("label", { className: "thermal-slider-field" }, [
            el("div", { className: "thermal-slider-head" }, [
              el("span", { className: "field-label", text: chgFieldLabel }),
              chgValBadge,
            ]),
            chgInp,
            th.available && (!th.charge_limit_known || th.charge_state === "degraded" || th.charge_state === "unavailable")
              ? el("span", { className: "field-hint", text: t("device.thermalFieldChargeDisabled") })
              : (th.available && th.charge_state === "direct_bypass"
                  ? el("span", { className: "field-hint", text: t("device.thermalFieldChargeBypassHint") })
                  : null),
          ]),
        ]),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            disabled: !writeAllowed,
            text: t("device.thermalApplyCustom"),
            onClick: async () => {
              const reqSessionGen = cpuSessionGen;
              if (!writeAllowed || !canSubmitThermalNow(Api, ctx, reqSessionGen)) {
                if (isDeviceHash()) ctx.rerender();
                return;
              }
              syncThermalDraftFromControls(false);
              const base = thermalCustomDraft ? thermalCustomDraft.baseValues : extractThermalCustomBase(th);
              const baseRev = thermalCustomDraft ? thermalCustomDraft.baseRev : baseRevInit;
              const liveRev = readLiveRev(Api, ctx, snap);

              if (liveRev !== baseRev) {
                resetThermalDraft();
                syncPageDirtyAttr(rootEl, ctx);
                if (typeof Api.fetchSnapshot === "function") {
                  const fresh = await Api.fetchSnapshot(true);
                  if (reqSessionGen !== cpuSessionGen) return;
                  if (fresh && typeof fresh === "object") {
                    if (typeof fresh.rev === "number") snap.rev = fresh.rev;
                    if (fresh.device && typeof fresh.device === "object") snap.device = fresh.device;
                  }
                }
                toast(I18n.errText("rev_mismatch"), "warn");
                ctx.rerender();
                return;
              }

              const cpuVal = parseSignedIntStrict(cpuInp.value);
              const batVal = parseSignedIntStrict(batInp.value);
              const rfVal = th.rf_writable ? parseSignedIntStrict(rfInp.value) : 0;
              const chgVal = chargeEditable ? parseSignedIntStrict(chgInp.value) : 0;
              if (
                !Number.isInteger(cpuVal) || cpuVal < th.cpu_trip_min_c || cpuVal > th.cpu_trip_max_c ||
                !Number.isInteger(batVal) || batVal < th.battery_trip_min_c || batVal > th.battery_trip_max_c ||
                !Number.isInteger(rfVal) || rfVal < th.rf_offset_min_c || rfVal > th.rf_offset_max_c ||
                !Number.isInteger(chgVal) || chgVal < 0 || chgVal > effChargeMax
              ) {
                toast(I18n.errText("invalid_thermal_params"), "warn");
                return;
              }

              const diffPayload = {};
              if (cpuVal !== base.cpu_trip_c) diffPayload.cpu_trip_c = cpuVal;
              if (batVal !== base.battery_trip_c) diffPayload.battery_trip_c = batVal;
              if (th.rf_writable && rfVal !== base.rf_offset_c) diffPayload.rf_offset_c = rfVal;
              if (chargeEditable && chgVal !== base.charge_limit) diffPayload.charge_limit = chgVal;

              if (Object.keys(diffPayload).length === 0) {
                thermalCustomDraft = null;
                syncPageDirtyAttr(rootEl, ctx);
                toast(t("device.thermalNoChanges"), "ok");
                ctx.rerender();
                return;
              }

              const targetSpec = {
                cpu_trip_c: cpuVal,
                battery_trip_c: batVal,
                rf_offset_c: rfVal,
                charge_limit: chgVal,
              };
              const isRelaxed = (
                cpuVal > stockBaselineSpec.cpu_trip_c ||
                batVal > stockBaselineSpec.battery_trip_c ||
                rfVal > 0
              );
              const reqDraft = thermalCustomDraft;
              const reqSeq = reqDraft ? reqDraft.editSeq : -1;

              if (isRelaxed) {
                openThermalRiskModal(
                  UI,
                  I18n,
                  stockBaselineSpec,
                  targetSpec,
                  {
                    hwLockVerified,
                    hwCriticalC: th.hw_critical_c,
                    canConfirm: () => canSubmitThermalNow(Api, ctx, reqSessionGen),
                    onBlocked: () => {
                      if (isDeviceHash()) ctx.rerender();
                    },
                  },
                  () => executeCustomSave(diffPayload, targetSpec, base, baseRev, reqDraft, reqSeq, true),
                  () => {
                    thermalSegPreviewCustom = false;
                    if (th.profile && th.profile !== "custom" && profileSeg && typeof profileSeg.selectValue === "function") {
                      profileSeg.selectValue(th.profile, false);
                    }
                  }
                );
                return;
              }
              await executeCustomSave(diffPayload, targetSpec, base, baseRev, reqDraft, reqSeq, false);
            },
          }),
          el("button", {
            type: "button",
            className: "btn",
            disabled: !writeAllowed,
            text: t("device.thermalResetDraft"),
            onClick: () => {
              thermalCustomDraft = null;
              syncPageDirtyAttr(rootEl, ctx);
              ctx.rerender();
            },
          }),
        ]),
      ]),
    ]);
    if (detailsOpen) customDetails.open = true;

    let headStatePill;
    if (!th.available) {
      headStatePill = el("span", { className: "pill", text: unknown });
    } else if (th.suspended) {
      headStatePill = el("span", { className: "pill warn" }, [
        el("span", { className: "status-dot warn" }),
        el("span", { text: t("device.thermalSuspendedBadge") }),
      ]);
    } else if (th.degraded) {
      headStatePill = el("span", { className: "pill warn" }, [
        el("span", { className: "status-dot warn" }),
        el("span", { text: t("device.thermalDegradedBadge") }),
      ]);
    } else if (th.any_throttled) {
      headStatePill = el("span", { className: "pill warn" }, [
        el("span", { className: "status-dot warn" }),
        el("span", { text: t("device.thermalThrottlingBadge") }),
      ]);
    } else {
      headStatePill = el("span", { className: "pill ok" }, [
        el("span", { className: "status-dot ok" }),
        el("span", { text: t("device.thermalNormalBadge") }),
      ]);
    }

    const restoreStockBtn = el("button", {
      type: "button",
      className: "btn btn-compact",
      disabled: !writeAllowed || th.profile === "stock",
      text: t("device.thermalRestoreStock"),
      onClick: async () => {
        if (!writeAllowed || th.profile === "stock" || !canSubmitThermalNow(Api, ctx, cpuSessionGen)) {
          if (isDeviceHash() && isLiveOffline(Api, ctx)) ctx.rerender();
          return;
        }
        await submitPresetProfile("stock", false, null);
      },
    });

    const activeDescText = !th.available || !activeSegProfile
      ? ""
      : (activeSegProfile === "performance"
          ? (hwLockVerified
              ? t("device.thermalProfileDesc.performanceLocked", { temp: th.hw_critical_c })
              : t("device.thermalProfileDesc.performance"))
          : t("device.thermalProfileDesc." + activeSegProfile));

    return el("section", { className: "panel surface thermal-policy-panel" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.thermalTitle") }),
        el("div", { className: "btn-row" }, [
          th.available && th.is_relaxed
            ? el("span", { className: "pill accent", text: t("device.thermalRelaxedBadge") })
            : null,
          headStatePill,
          restoreStockBtn,
        ]),
      ]),
      !th.available
        ? el("div", { className: "notice warn" }, [
            el("span", { text: t("device.thermalUnavailableBanner") }),
          ])
        : (th.suspended
            ? el("div", { className: "notice warn" }, [
                el("span", { text: t("device.thermalSuspendedBanner") }),
              ])
            : (th.degraded
                ? el("div", { className: "notice warn" }, [
                    el("span", { text: t("device.thermalDegradedBanner") }),
                  ])
                : null)),
      el("div", { className: "field" }, [
        profileSeg,
        activeDescText
          ? el("span", { className: "row-desc", text: activeDescText })
          : null,
      ]),
      el("div", { className: "thermal-sub-grid" }, [
        cpuSubBlock,
        rfSubBlock,
        batSubBlock,
        wifiHwSubBlock,
      ]),
      customDetails,
    ]);
  }

  function chargingState(dev) {
    const kind = dev.battery_eta?.kind;
    const status = dev.battery_status?.trim().toLowerCase();
    if (dev.charger_connect && (dev.direct_power_supply || kind === "direct_supply")) return "device.directHold";
    if (status === "full") return "device.full";
    if (status === "charging") return "device.charging";
    if (dev.charger_connect === false) return "device.onBattery";
    if (status === "not charging" || status === "discharging")
      return dev.charger_connect ? "device.external" : "device.onBattery";
    if (kind === "reached_target") return "device.full";
    if (kind === "charging_eta" || [1, 3].includes(Number(dev.charge_status))) return "device.charging";
    if (dev.charger_connect) return "device.external";
    return kind === "discharging_eta" ? "device.onBattery" : "common.unknown";
  }

  function render(rootEl, ctx) {
    activePinCleanup?.();
    const { el, segmentedControl, toggleSwitch, toast, confirmModal } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;
    const en = I18n.isEn();
    const snap = ctx.snapshot;
    if (!snap) return;

    const dev = snap.device || {};
    const reg = dev.regulatory || {};
    const curMa = dev.battery_current_ua != null ? `${Math.round(dev.battery_current_ua / 1000)} mA` : t("common.unknown");
    const voltV = dev.battery_voltage_uv != null ? `${(dev.battery_voltage_uv / 1e6).toFixed(2)} V` : t("common.unknown");

    function refreshAfterPowerChange() {
      for (const delay of [1500, 4000]) setTimeout(ctx.refreshPower, delay);
    }
    const protocol = String(dev.usb_net_type || "").toUpperCase();
    const link = typeof dev.usb_connected === "boolean"
      ? t(dev.usb_connected ? "device.connected" : "device.disconnected") : t("common.unknown");

    const unknown = t("common.unknown");
    const temp = (name, value) => value != null ? `${name} ${value}°C` : `${name} —`;
    const healthKeys = { Good: "good", Overheat: "hot", Cold: "cold", Dead: "aged" };
    const rawHealth = dev.battery_health && dev.battery_health !== "Unknown" ? dev.battery_health : "";
    const healthKey = Object.prototype.hasOwnProperty.call(healthKeys, rawHealth) && healthKeys[rawHealth];
    const health = [
      healthKey ? t("device." + healthKey) : rawHealth,
      Number.isInteger(dev.battery_cycle_count) && dev.battery_cycle_count >= 0 && t("device.cycles", { n: dev.battery_cycle_count }),
    ].filter(Boolean).join(" · ");
    const capacity = dev.battery_full_uah > 0 && dev.battery_design_uah > 0
      ? `${Math.round(dev.battery_full_uah / 1000)} / ${Math.round(dev.battery_design_uah / 1000)} mAh` : "";
    const powerRow = (key, value, detail) => el("div", { className: "list-row" }, [
      el("span", { className: "row-desc", text: t("device." + key) }),
      el("div", { className: "row-value num-tabular" }, [
        el("span", { text: value || unknown }),
        detail && el("div", { className: "row-desc", text: detail }),
      ]),
    ]);

    function hardwarePanel() {
      const offlineNow = isLiveOffline(Api, ctx);
      const ghz = mhz => (mhz / 1000).toFixed(2);
      const freq = dev.cpu_freq_known && ghz(dev.cpu_freq_mhz);
      const gov = dev.cpu_governor;
      const throttled = !offlineNow && dev.rf_throttled === true;
      const summary = throttled ? t("device.throttled") :
        freq && [freq + " GHz", gov].filter(Boolean).join(" · ");
      const cpuDetails = [
        freq && `${t("device.clock")} ${freq}${dev.cpu_freq_max_mhz ? " / " + ghz(dev.cpu_freq_max_mhz) : ""} GHz`,
        gov && `${t("device.governor")} ${gov}`,
        dev.load_known && `${t("device.load")} ${dev.load_1m} / ${dev.load_5m} / ${dev.load_15m}`,
      ].filter(Boolean).join(" · ");
      const size = kb => kb >= 1048576 ? (kb / 1048576).toFixed(2) + " GiB"
        : (kb / 1024).toFixed(kb < 102400 ? 1 : 0) + " MiB";
      function meter(label, value, pct, detail) {
        return el("div", { className: "hardware-meter" }, [
          el("div", { className: "hardware-line" }, [
            el("span", { className: "row-title", text: label }),
            el("span", { className: "row-value num-tabular", text: value }),
          ]),
          el("div", { className: "progress-track" }, el("div", {
            className: "progress-fill accent", style: `width:${Math.min(100, Math.max(0, Number(pct) || 0))}%`,
          })),
          detail && el("div", { className: "row-desc num-tabular", text: detail }),
        ]);
      }
      const capacityMeter = (label, disk) => meter(label, disk?.known
        ? `${size(disk.used_kb)} / ${size(disk.total_kb)} · ${disk.used_pct}%` : unknown,
        disk?.known && disk.used_pct);
      const temps = [temp("CPU", dev.cpu_temp_c), temp(t("device.modem"), dev.modem_temp_known ? dev.modem_temp_c : null),
        temp(t("device.port"), dev.usb_temp_known ? dev.usb_temp_c : null),
        temp(t("device.battery"), dev.battery_temp_c)].join(" · ");
      const thSummary = normalizeThermal(offlineNow ? null : dev.thermal);
      const activeThrottlePills = [];
      if (thSummary.available) {
        if (thSummary.rf_throttled) {
          activeThrottlePills.push(el("span", { className: "pill warn", text: t("device.thermalThrottle.rf") }));
        }
        if (thSummary.cpu_guard_active) {
          activeThrottlePills.push(el("span", { className: "pill warn", text: t("device.thermalThrottle.cpu") }));
        }
        if (thSummary.charge_limit_known && thSummary.charge_state === "limited" && thSummary.charge_limit_cur > 0) {
          activeThrottlePills.push(el("span", {
            className: "pill warn num-tabular",
            text: t("device.thermalThrottle.charge", { lv: thSummary.charge_limit_cur }),
          }));
        }
        if (thSummary.wifi_throttled) {
          activeThrottlePills.push(el("span", {
            className: "pill warn num-tabular",
            text: t("device.thermalThrottle.wifi", {
              cur: thSummary.wifi_throttle_cur != null ? thSummary.wifi_throttle_cur : 0,
              max: thSummary.wifi_throttle_max != null ? thSummary.wifi_throttle_max : 5,
            }),
          }));
        }
      }
      const thermalSummaryRow = el("div", { className: "hardware-thermal-summary" }, [
        el("span", { className: "row-desc", text: t("device.thermalSummaryLabel") }),
        !thSummary.available
          ? el("span", { className: "row-value num-tabular", text: unknown })
          : el("div", { className: "hardware-thermal-pills" }, [
              el("span", {
                className: thSummary.is_relaxed ? "pill accent" : "pill",
                text: t("device.thermalProfile." + thSummary.profile),
              }),
              ...(activeThrottlePills.length > 0
                ? activeThrottlePills
                : [el("span", {
                    className: thSummary.degraded ? "pill warn" : "pill ok",
                    text: t(thSummary.degraded ? "device.thermalDegradedBadge" : "device.thermalSummaryNormal"),
                  })]),
            ]),
      ]);
      return el("section", { className: "panel surface hardware-panel" }, [
        el("div", { className: "panel-head" }, [
          el("h2", { className: "panel-title", text: t("device.hardware") }),
          summary && el("span", { className: throttled ? "pill warn" : "pill num-tabular", text: summary }),
        ]),
        el("div", { className: "grid-2" }, [
          el("div", { className: "hardware-group" }, [
            meter("CPU", dev.cpu_usage_known ? dev.cpu_usage_pct + "%" : t("device.sampling"),
              dev.cpu_usage_known && dev.cpu_usage_pct, cpuDetails),
            capacityMeter(t("device.ram"), { known: dev.mem_known, used_kb: dev.mem_used_kb,
              total_kb: dev.mem_total_kb, used_pct: dev.mem_used_pct }),
            el("div", { className: "row-title", text: t("device.thermal") }),
            el("div", { className: "row-desc num-tabular", text: temps }),
            thermalSummaryRow,
          ]),
          el("div", { className: "hardware-group" }, [
            el("div", { className: "row-title", text: t("device.storage") }),
            ...["data", "tmp", "overlay"].map(k => capacityMeter(t("device.disk." + k), dev.storage?.[k])),
          ]),
        ]),
        throttled && el("div", { className: "hardware-warning", text: t("device.rfHint") }),
      ]);
    }

    // 1. Power & Charging Card
    const powerPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.powerTitle") }),
        el("span", { className: "pill num-tabular", text: temp(`${dev.battery_pct ?? "—"}% ·`, dev.battery_temp_c) }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("device.chargeState") }),
          el("span", { className: "row-value", text: t(chargingState(dev)) }),
        ]),
        el("div", { className: "list-row" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("device.directPower") }),
            el("span", { className: "row-desc", text: t("device.directPowerDesc") }),
          ]),
          toggleSwitch({
            checked: Boolean(dev.direct_power_supply),
            ariaLabel: t("device.directPower"),
            onChange: async (v) => {
              const res = await Api.rpcMutate("device.set_direct_power", { enable: v });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
              if (res.ok) refreshAfterPowerChange();
            },
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("device.powerbank") }),
            el("span", { className: "row-desc", text: t("device.powerbankDesc") }),
          ]),
          toggleSwitch({
            checked: Boolean(dev.powerbank_enabled),
            ariaLabel: t("device.powerbank"),
            onChange: async (v) => {
              const res = await Api.rpcMutate("device.set_powerbank", { enable: v });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              ctx.rerender();
              if (res.ok) refreshAfterPowerChange();
            },
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.current") }),
          el("span", { className: "row-value num-tabular", text: curMa }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.voltage") }),
          el("span", { className: "row-value num-tabular", text: voltV }),
        ]),
        powerRow("watts", dev.battery_power_known ? (dev.battery_power_mw / 1000).toFixed(2) + " W" : unknown),
        powerRow("health", health, capacity),
      ]),
    ]);

    // 2. USB & Type-C Control Card
    const current = dev.usb_mode || "user";
    const currentRole = dev.typec_power_role;
    let base = current === "charging" ? "charging" : "user";
    let debug = current === "debug";
    let role = currentRole;
    const mode = () => debug ? "debug" : base;
    const apply = el("button", {
      type: "button", className: "btn", disabled: true, text: t("device.usbApply"),
      onClick: async () => {
        const target = mode();
        const direction = role;
        if (target !== current && Date.now() < usbDebounceUntil)
          return toast(t("device.usbDebounceNote"), "warn");
        usbPanel.inert = true;
        try {
          let res = { ok: true };
          if (target !== current) {
            usbDebounceUntil = Date.now() + 1500;
            res = await Api.rpcMutate("device.set_usb_mode", { mode: target });
          }
          if (res.ok && direction !== currentRole)
            res = await Api.rpcMutate("device.typec_pr_swap", { role: direction });
          toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
          ctx.rerender();
        } finally {
          usbPanel.inert = false;
        }
      },
    });
    function updateDraft() {
      const changed = mode() !== current || role !== currentRole;
      apply.disabled = !changed;
      apply.classList.toggle("btn-primary", changed);
      usbPanel.toggleAttribute("data-dirty", changed);
      purpose.inert = debug;
    }
    const purpose = segmentedControl({
      value: base, full: true,
      options: [
        { value: "user", label: t("device.usbUser") },
        { value: "charging", label: t("device.usbCharging") },
      ],
      onChange: value => { base = value; updateDraft(); },
    });
    const badge = !dev.typec_attached ? "device.disconnected" :
      currentRole === "source" ? "device.supplying" : currentRole === "sink" ? "device.receiving" : "device.connected";
    const usbPanel = el("section", { className: "panel surface usb-panel" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.usbTitle") }),
        el("span", { className: "pill num-tabular", text: [protocol, dev.usb_speed, link].filter(Boolean).join(" · ") }),
        el("span", { className: "pill", text: t(badge) }),
      ]),
      el("div", { className: "field" }, [
        el("span", { className: "field-label", text: t("device.usbMode") }), purpose,
      ]),
      el("div", { className: "list-row" }, [
        el("div", { className: "row-label" }, [
          el("span", { className: "row-title", text: t("device.usbDebug") }),
          el("span", { className: "row-desc", text: t("device.adbHint") }),
        ]),
        toggleSwitch({ checked: debug, ariaLabel: t("device.usbDebug"),
          onChange: value => { debug = value; updateDraft(); } }),
      ]),
      el("div", { className: "field" }, [
        el("span", { className: "field-label", text: t("device.typecRole") }),
        el("span", { className: "field-hint", text: t("device.typecRoleHint") }),
        segmentedControl({
          value: role, full: true,
          options: [
            { value: "sink", label: t("device.sink"), disabled: !dev.typec_attached },
            { value: "source", label: t("device.source"), disabled: !dev.typec_attached },
          ],
          onChange: value => { role = value; updateDraft(); },
        }),
      ]),
      el("div", { className: "btn-row" }, apply),
    ]);
    updateDraft();
    rootEl.appendChild(el("div", { className: "grid-2" }, [powerPanel, usbPanel]));
    rootEl.appendChild(hardwarePanel());

    // 2.5. CPU Performance & Frequency Card
    rootEl.appendChild(buildCpuPanel(rootEl, dev, snap, ctx));

    // 2.6. Thermal Policy Management Card
    rootEl.appendChild(buildThermalPanel(rootEl, dev, snap, ctx));

    // 3. Screen 4-digit PIN Lock + Dynamic 3C Regulatory Plate
    const configured = Boolean(dev.screen_pin_configured);
    let pendingEnableNeedsPin = false;
    const newPinInp = el("input", {
      type: "password", inputMode: "numeric", maxLength: 4, autocomplete: "off",
      className: "input mono", placeholder: t("device.fourDigits"), onInput: updatePinDraft,
    });
    function updatePinDraft() {
      pinSwitchInput.checked = Boolean(dev.screen_pin_enabled || pendingEnableNeedsPin);
      saveBtn.textContent = t(configured && !pendingEnableNeedsPin ? "device.pinUpdateBtn" : "device.pinSaveEnableBtn");
      pinPanel.toggleAttribute("data-dirty", Boolean(newPinInp.value || pendingEnableNeedsPin));
    }

    const mask = configured ? "••••" : t("device.pinUnset");
    const displayed = el("span", { className: "mono", style: "letter-spacing:0.14em", text: mask });
    const countdown = el("span", { className: "pill warn num-tabular", hidden: true });
    const revealLabel = el("span", { text: t("common.reveal") });
    let wipePin = null;
    let ticker;

    function registerPinCleanup() {
      wipePin = Api.registerEphemeralSecret(clearPinSecret, 15000);
      activePinCleanup = wipePin;
      return wipePin;
    }

    function clearPinSecret() {
      if (activePinCleanup === wipePin) activePinCleanup = null;
      wipePin = null;
      clearInterval(ticker);
      displayed.textContent = mask;
      countdown.hidden = true;
      countdown.textContent = "";
      revealLabel.textContent = t("common.reveal");
      pinPanel.removeAttribute("data-revealed");
    }

    async function toggleReveal() {
      if (wipePin) return wipePin();
      // Invalidate late reads even if the window loses focus during the RPC.
      const cancel = registerPinCleanup();
      const res = await Api.rpcRead("screen.get_pin", {});
      const data = res.data;
      try {
        if (wipePin !== cancel || !pinPanel.isConnected || document.hidden) return cancel();
        if (!res.ok || !data?.configured || typeof data.pin !== "string" || !/^\d{4}$/.test(data.pin)) {
          cancel();
          return toast(I18n.errText(res.error || "uci_read_failed"), "danger");
        }
        cancel();
        registerPinCleanup();
        displayed.textContent = data.pin;
        revealLabel.textContent = t("common.hide");
        pinPanel.toggleAttribute("data-revealed", true);
        countdown.hidden = false;
        const expires = Date.now() + 15000;
        const tick = () => {
          const sec = Math.ceil((expires - Date.now()) / 1000);
          if (!pinPanel.isConnected || sec <= 0) return wipePin?.();
          countdown.textContent = t("device.pinCountdown", { sec });
        };
        ticker = setInterval(tick, 1000);
        tick();
      } finally {
        if (data) data.pin = "";
      }
    }

    function requestEnablePin() {
      pendingEnableNeedsPin = true;
      updatePinDraft();
      newPinInp.focus();
      toast(t("device.pinNeedNewFirst"), "warn");
    }

    async function savePin(payload) {
      wipePin?.();
      pinPanel.inert = true;
      let res;
      try {
        res = await Api.rpcMutate("screen.set_pin", payload);
      } finally {
        pinPanel.inert = false;
      }
      if (!res.ok) {
        // A configured legacy PIN can still be too weak to enable.
        if (payload.enabled && !payload.pin && res.error === "invalid_pin") return requestEnablePin();
        updatePinDraft();
        return toast(I18n.errText(res.error), "danger");
      }
      newPinInp.value = "";
      pendingEnableNeedsPin = false;
      updatePinDraft();
      toast(t("common.saved"), "ok");
      ctx.rerender();
    }

    function submitNewPin(enabled) {
      const pin = newPinInp.value;
      if (!/^\d{4}$/.test(pin) || pin === "0000") {
        updatePinDraft();
        return toast(pin === "0000" ? t("device.pinWeakZero") : I18n.errText("invalid_pin"), "warn");
      }
      return savePin({ enabled, pin });
    }

    function togglePin(enabled) {
      if (!enabled && pendingEnableNeedsPin) {
        pendingEnableNeedsPin = false;
        return updatePinDraft();
      }
      if (enabled && newPinInp.value) return submitNewPin(true);
      if (enabled && !configured) return requestEnablePin();
      return savePin({ enabled });
    }

    const pinSwitch = toggleSwitch({
      checked: dev.screen_pin_enabled, ariaLabel: t("device.pinEnable"), onChange: togglePin,
    });
    const pinSwitchInput = pinSwitch.querySelector("input");
    const saveBtn = el("button", {
      type: "button", className: "btn btn-primary",
      onClick: () => submitNewPin(Boolean(dev.screen_pin_enabled || pendingEnableNeedsPin || !configured)),
    });
    const pinPanel = el("section", { className: "panel surface pin-panel" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.pinTitle") }),
        el("span", { className: `pill ${dev.screen_pin_enabled ? "ok" : ""}`, text: dev.screen_pin_enabled ? t("common.enabled") : t("common.disabled") }),
      ]),
      el("div", { className: "panel-sub", text: t("device.pinHint") }),
      el("div", { className: "list-row", style: "border-top:none" }, [
        el("span", { className: "row-title", text: t("device.pinEnable") }),
        pinSwitch,
      ]),
      el("div", { className: "list-row pin-readback" }, [
        el("span", { className: "row-title", text: t("device.pinLock") }),
        el("div", { className: "pin-actions" }, [
          displayed, countdown,
          configured ? el("button", { type: "button", className: "btn btn-compact", onClick: toggleReveal },
            [Icons.svgIcon("eye", "icon-sm"), revealLabel]) : null,
        ]),
      ]),
      el("label", { className: "field" }, [
        el("span", { className: "field-label", text: t(configured ? "device.pinChange" : "device.pinSetNew") }), newPinInp,
      ]),
      el("div", { className: "btn-row" }, saveBtn),
    ]);
    updatePinDraft();

    const regPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.regTitle") }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.regModel") }),
          el("span", { className: "row-value", text: reg.model_display || t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.regCategory") }),
          el("span", { className: "row-value", text: (en ? reg.category_en : reg.category_zh) || t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.regCmiit") }),
          el("span", { className: "row-value mono", text: reg.cmiit_id || t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.regRated") }),
          el("span", { className: "row-value num-tabular", text: (en ? reg.rated_spec_en : reg.rated_spec_zh) || reg.rated_wh || t("common.unknown") }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("device.regTypical") }),
          el("span", { className: "row-value num-tabular", text: (en ? reg.typical_spec_en : reg.typical_spec_zh) || t("common.unknown") }),
        ]),
      ]),
    ]);
    rootEl.appendChild(el("div", { className: "grid-2" }, [pinPanel, regPanel]));

    // 4. Safe Reboot / Poweroff (Tier-2 Confirm)
    const actionsPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("device.powerActionsTitle") }),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn",
          onClick: () => confirmModal({
            title: t("device.reboot"),
            message: t("device.rebootConfirm"),
            confirmLabel: t("device.reboot"),
            danger: true,
            onConfirm: async () => {
              const res = await Api.rpcMutate("device.reboot", { confirm: true });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            },
          }),
        }, [Icons.svgIcon("refresh", "icon-sm"), el("span", { text: t("device.reboot") })]),
        el("button", {
          type: "button",
          className: "btn btn-danger",
          onClick: () => confirmModal({
            title: t("device.poweroff"),
            message: t("device.poweroffConfirm"),
            confirmLabel: t("device.poweroff"),
            danger: true,
            onConfirm: async () => {
              const res = await Api.rpcMutate("device.poweroff", { confirm: true });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            },
          }),
        }, [Icons.svgIcon("power", "icon-sm"), el("span", { text: t("device.poweroff") })]),
      ]),
    ]);
    rootEl.appendChild(actionsPanel);
  }

  return {
    render,
    chargingState,
    fmtFreqKhz,
    normalizeCpuFreq,
    normalizeThermal,
    resetCpuDraft,
    resetThermalDraft,
  };
});
