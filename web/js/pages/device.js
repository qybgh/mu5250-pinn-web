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

  let usbDebounceUntil = 0;
  let activePinCleanup = null;
  let cpuAdvOpen = false;
  let cpuAdvDraft = null;
  let cpuHashWatcherBound = false;
  let cpuSessionGen = 0;
  const subscribedCpuApis = typeof WeakSet === "function" ? new WeakSet() : new Set();

  function isDeviceHash() {
    if (typeof window === "undefined" || !window.location) return true;
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return raw === "device";
  }

  function resetCpuDraft() {
    cpuAdvDraft = null;
    cpuAdvOpen = false;
  }

  function invalidateCpuSession() {
    cpuSessionGen += 1;
    resetCpuDraft();
  }

  function ensureCpuRouteLeaveWatcher() {
    if (cpuHashWatcherBound || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    cpuHashWatcherBound = true;
    window.addEventListener("hashchange", () => {
      if (!isDeviceHash()) {
        resetCpuDraft();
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

    const markPageDirty = () => {
      if (rootEl && rootEl.dataset) rootEl.dataset.dirty = "true";
      if (rootEl && typeof rootEl.setAttribute === "function") rootEl.setAttribute("data-dirty", "true");
      if (typeof ctx.markDirty === "function") ctx.markDirty();
    };

    const clearPageDirty = () => {
      if (rootEl && rootEl.dataset) delete rootEl.dataset.dirty;
      if (rootEl && typeof rootEl.removeAttribute === "function") rootEl.removeAttribute("data-dirty");
    };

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
      const ghz = mhz => (mhz / 1000).toFixed(2);
      const freq = dev.cpu_freq_known && ghz(dev.cpu_freq_mhz);
      const gov = dev.cpu_governor;
      const throttled = dev.rf_throttled === true;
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

  return { render, chargingState, fmtFreqKhz, normalizeCpuFreq, resetCpuDraft };
});
