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

  const apnUtf8Encoder = typeof TextEncoder === "function" ? new TextEncoder() : null;
  const subscribedApnApis = new Map();
  const hookedRefreshBtns = typeof WeakSet === "function" ? new WeakSet() : new Set();

  let apnState = null;
  let apnDraft = null;
  let apnExpanded = false;
  let apnFocusNameNextRender = false;
  let apnRouteActive = false;
  let apnHashWatcherBound = false;
  let apnSessionGen = 0;
  let apnFetchGen = 0;
  let apnFetchInFlight = false;
  let apnFetchPromise = null;
  let apnNeedsRefresh = false;
  let apnResyncBlockedKey = null;
  let apnLastSyncedRev = null;
  let apnLastSimSlot = null;
  let apnFetchedForSimSlot = null;
  let apnWasSimSwitching = false;
  let apnSawConflict = false;
  let apnSawOffline = false;
  let apnSawUnknownWrite = false;
  let activeApnModalClose = null;
  let apnModalGen = 0;
  let otherCellularDirty = false;
  let mountedRootEl = null;
  let mountedApnPanelEl = null;
  let mountedCtx = null;

  function utf8ByteLength(str) {
    const s = String(str ?? "");
    if (apnUtf8Encoder) return apnUtf8Encoder.encode(s).length;
    if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
      return Buffer.byteLength(s, "utf8");
    }
    return unescape(encodeURIComponent(s)).length;
  }

  function hasForbiddenApnSeq(str) {
    const s = String(str ?? "");
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code < 0x20 || code === 0x7f) return true;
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

  function validateApnFormInput(draft, manuList) {
    if (!draft || typeof draft !== "object") return "cellular.apnErrName";
    const name = String(draft.profile_name ?? "");
    const nameBytes = utf8ByteLength(name);
    if (!name.trim() || nameBytes < 1 || nameBytes > 32 || hasForbiddenApnSeq(name)) {
      return "cellular.apnErrName";
    }
    if (
      Array.isArray(manuList) &&
      manuList.some((m) => m && m.profile_id !== draft.profile_id && m.profile_name === name)
    ) {
      return "cellular.apnErrDuplicateName";
    }
    const apn = String(draft.apn ?? "");
    const apnBytes = utf8ByteLength(apn);
    if (
      apnBytes < 1 ||
      apnBytes > 63 ||
      !/^[A-Za-z0-9._-]+$/.test(apn) ||
      apn.startsWith(".") ||
      apn.endsWith(".") ||
      apn.includes("..")
    ) {
      return "cellular.apnErrApn";
    }
    const user = String(draft.username ?? "");
    if (utf8ByteLength(user) > 64 || hasForbiddenApnSeq(user)) {
      return "cellular.apnErrUser";
    }
    if (!draft.clear_password) {
      const pass = String(draft.password ?? "");
      if (utf8ByteLength(pass) > 64 || hasForbiddenApnSeq(pass)) {
        return "cellular.apnErrPass";
      }
    }
    return "";
  }

  function normalizeApnState(raw, fallbackSlot) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const slot = (src.sim_slot === 1 || src.sim_slot === 2)
      ? src.sim_slot
      : (fallbackSlot === 2 ? 2 : 1);
    const available = src.available === true;
    const mode = (src.mode === "auto" || src.mode === "manual") ? src.mode : "auto";
    const rawAct = src.active && typeof src.active === "object" && !Array.isArray(src.active) ? src.active : {};
    const activeValid = Boolean(available && rawAct.valid === true);
    const active = {
      valid: activeValid,
      profile_id: activeValid && typeof rawAct.profile_id === "string" ? rawAct.profile_id : "",
      profile_name: activeValid && typeof rawAct.profile_name === "string" ? rawAct.profile_name : "",
      apn: activeValid && typeof rawAct.apn === "string" ? rawAct.apn : "",
      pdp_type: activeValid && Number.isInteger(rawAct.pdp_type) ? rawAct.pdp_type : 0,
      roaming_pdp_type: activeValid && Number.isInteger(rawAct.roaming_pdp_type) ? rawAct.roaming_pdp_type : 0,
      auth_mode: activeValid && Number.isInteger(rawAct.auth_mode) ? rawAct.auth_mode : 0,
      username: activeValid && typeof rawAct.username === "string" ? rawAct.username : "",
      has_password: Boolean(activeValid && rawAct.has_password === true),
    };
    const autoList = available && Array.isArray(src.auto_list)
      ? src.auto_list.filter((x) => x && typeof x === "object").map((x) => ({
          profile_id: typeof x.profile_id === "string" ? x.profile_id : "",
          profile_name: typeof x.profile_name === "string" ? x.profile_name : "",
          apn: typeof x.apn === "string" ? x.apn : "",
          pdp_type: Number.isInteger(x.pdp_type) ? x.pdp_type : 3,
          roaming_pdp_type: Number.isInteger(x.roaming_pdp_type) ? x.roaming_pdp_type : 0,
          auth_mode: Number.isInteger(x.auth_mode) ? x.auth_mode : 0,
          username: typeof x.username === "string" ? x.username : "",
          has_password: Boolean(x.has_password === true),
          enabled: Boolean(x.enabled === true),
        }))
      : [];
    const manuList = available && Array.isArray(src.manu_list)
      ? src.manu_list.filter((x) => x && typeof x === "object").map((x) => ({
          profile_id: typeof x.profile_id === "string" ? x.profile_id : "",
          profile_name: typeof x.profile_name === "string" ? x.profile_name : "",
          apn: typeof x.apn === "string" ? x.apn : "",
          pdp_type: Number.isInteger(x.pdp_type) ? x.pdp_type : 3,
          roaming_pdp_type: Number.isInteger(x.roaming_pdp_type) ? x.roaming_pdp_type : 0,
          auth_mode: Number.isInteger(x.auth_mode) ? x.auth_mode : 0,
          username: typeof x.username === "string" ? x.username : "",
          has_password: Boolean(x.has_password === true),
          enabled: Boolean(x.enabled === true),
          is_default: Boolean(x.is_default === true || x.profile_id === "manu1"),
        }))
      : [];
    return {
      available,
      sim_slot: slot,
      sim_switching: Boolean(src.sim_switching === true),
      mode,
      enabled_manu_id: typeof src.enabled_manu_id === "string" ? src.enabled_manu_id : "manu1",
      max_manual_profiles: Number.isInteger(src.max_manual_profiles) && src.max_manual_profiles > 0
        ? src.max_manual_profiles
        : 16,
      active,
      auto_list: autoList,
      manu_list: manuList,
      synced_rev: typeof src.synced_rev === "number" ? src.synced_rev : null,
    };
  }

  function isNodeInside(container, target) {
    if (!container || !target) return false;
    if (container === target) return true;
    if (typeof container.contains === "function") return container.contains(target);
    let cur = target;
    while (cur) {
      if (cur === container) return true;
      cur = cur.parent || cur.parentNode || null;
    }
    return false;
  }

  function clearFocusedApnInput() {
    if (typeof document === "undefined" || !document.activeElement || !mountedApnPanelEl) return;
    if (isNodeInside(mountedApnPanelEl, document.activeElement)) {
      if (typeof document.activeElement.blur === "function") document.activeElement.blur();
      if (document.activeElement && isNodeInside(mountedApnPanelEl, document.activeElement)) {
        document.activeElement = null;
      }
    }
  }

  function wipeApnDraft() {
    if (apnDraft) {
      apnDraft.password = "";
      apnDraft.username = "";
      apnDraft.profile_name = "";
      apnDraft.apn = "";
      apnDraft = null;
    }
    apnFocusNameNextRender = false;
  }

  function dismissApnModal() {
    apnModalGen += 1;
    const closeFn = activeApnModalClose;
    activeApnModalClose = null;
    if (typeof closeFn === "function") {
      closeFn();
    }
  }

  function syncCellularDirtyAttr(targetRoot) {
    if (!targetRoot) return;
    const shouldDirty = Boolean(apnDraft || otherCellularDirty);
    if (shouldDirty) {
      if (targetRoot.dataset) targetRoot.dataset.dirty = "true";
      if (typeof targetRoot.setAttribute === "function") targetRoot.setAttribute("data-dirty", "true");
    } else {
      if (targetRoot.dataset) delete targetRoot.dataset.dirty;
      if (typeof targetRoot.removeAttribute === "function") targetRoot.removeAttribute("data-dirty");
    }
  }

  function hasNonApnUnsavedEdits(targetRoot) {
    if (otherCellularDirty) return true;
    if (!targetRoot || apnDraft) return false;
    const domDirty = Boolean(
      (targetRoot.dataset && targetRoot.dataset.dirty === "true") ||
      (typeof targetRoot.getAttribute === "function" && targetRoot.getAttribute("data-dirty") === "true")
    );
    return domDirty;
  }

  function replaceMountedNode(parentEl, oldEl, newEl) {
    if (!parentEl || !oldEl || !newEl) return false;
    if (typeof parentEl.replaceChild === "function" && oldEl.parentNode === parentEl) {
      parentEl.replaceChild(newEl, oldEl);
      return true;
    }
    if (Array.isArray(parentEl.children)) {
      const idx = parentEl.children.indexOf(oldEl);
      if (idx >= 0) {
        newEl.parent = parentEl;
        parentEl.children[idx] = newEl;
        oldEl.parent = null;
        return true;
      }
    }
    return false;
  }

  function handleApnSlotChange(nextSlot) {
    apnFetchGen += 1;
    apnFetchInFlight = false;
    apnFetchPromise = null;
    apnResyncBlockedKey = null;
    dismissApnModal();
    clearFocusedApnInput();
    wipeApnDraft();
    apnState = null;
    apnLastSyncedRev = null;
    apnFetchedForSimSlot = null;
    apnLastSimSlot = nextSlot;
    apnNeedsRefresh = true;
  }

  function wipeApnRuntimeState() {
    apnFetchGen += 1;
    apnFetchInFlight = false;
    apnFetchPromise = null;
    apnNeedsRefresh = false;
    apnResyncBlockedKey = null;
    apnLastSyncedRev = null;
    apnLastSimSlot = null;
    apnFetchedForSimSlot = null;
    apnWasSimSwitching = false;
    apnExpanded = false;
    otherCellularDirty = false;
    dismissApnModal();
    clearFocusedApnInput();
    wipeApnDraft();
    apnState = null;
    mountedRootEl = null;
    mountedApnPanelEl = null;
    mountedCtx = null;
  }

  function invalidateApnSession() {
    apnSessionGen += 1;
    apnRouteActive = false;
    apnSawConflict = false;
    apnSawOffline = false;
    apnSawUnknownWrite = false;
    wipeApnRuntimeState();
  }

  function resetApnModuleState() {
    for (const unsub of subscribedApnApis.values()) {
      if (typeof unsub === "function") {
        try { unsub(); } catch (_err) { /* ignore */ }
      }
    }
    subscribedApnApis.clear();
    invalidateApnSession();
  }

  function isCellularHash() {
    if (typeof window === "undefined" || !window.location) return true;
    const raw = String(window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return raw === "cellular";
  }

  function isLiveOffline(Api, ctx) {
    const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if (liveSt && typeof liveSt.offlineActive === "boolean") return liveSt.offlineActive;
    return Boolean(ctx && ctx.apiState && ctx.apiState.offlineActive === true);
  }

  function getSnapshotSimSlot(snap) {
    const raw = snap && snap.cellular && snap.cellular.sim ? snap.cellular.sim.current_slot : 1;
    return raw === 2 ? 2 : 1;
  }

  function getLiveRev(Api, ctx, fallbackSnap) {
    const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
    if (liveSt && typeof liveSt.rev === "number" && liveSt.rev > 0) {
      if (liveSt.snapshot && typeof liveSt.snapshot.rev === "number" && liveSt.snapshot.rev > liveSt.rev) {
        return liveSt.snapshot.rev;
      }
      return liveSt.rev;
    }
    if (liveSt && liveSt.snapshot && typeof liveSt.snapshot.rev === "number") return liveSt.snapshot.rev;
    if (fallbackSnap && typeof fallbackSnap.rev === "number") return fallbackSnap.rev;
    if (ctx && ctx.snapshot && typeof ctx.snapshot.rev === "number") return ctx.snapshot.rev;
    return null;
  }

  function isApnSyncedNow(Api, ctx) {
    if (apnFetchInFlight || !apnState || !apnState.available) return false;
    const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
    const liveSnap = (liveSt && liveSt.snapshot) || (ctx && ctx.snapshot) || null;
    const liveSlot = getSnapshotSimSlot(liveSnap);
    if (apnState.sim_slot !== liveSlot) return false;
    const snapRev = typeof liveSnap?.rev === "number" ? liveSnap.rev : null;
    const stateRev = (liveSt && typeof liveSt.rev === "number" && liveSt.rev > 0) ? liveSt.rev : snapRev;
    if (snapRev !== null && apnLastSyncedRev !== snapRev) return false;
    if (stateRev !== null && apnLastSyncedRev !== stateRev) return false;
    return true;
  }

  let buildApnPanelForMounted = null;

  function replaceMountedApnPanel() {
    if (!mountedRootEl || !mountedApnPanelEl || !mountedCtx || typeof buildApnPanelForMounted !== "function") {
      return false;
    }
    const nextPanel = buildApnPanelForMounted(mountedRootEl, mountedCtx);
    if (!nextPanel) return false;
    const ok = replaceMountedNode(mountedRootEl, mountedApnPanelEl, nextPanel);
    if (ok) {
      mountedApnPanelEl = nextPanel;
      syncCellularDirtyAttr(mountedRootEl);
    }
    return ok;
  }

  function updateApnUiAfterFetch(ctx) {
    if (mountedRootEl && mountedApnPanelEl && hasNonApnUnsavedEdits(mountedRootEl)) {
      if (replaceMountedApnPanel()) return;
    }
    if (ctx && typeof ctx.rerender === "function") {
      ctx.rerender();
    } else {
      replaceMountedApnPanel();
    }
  }

  function ensureApnLifecycleWatchers(Api) {
    if (!apnHashWatcherBound && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      apnHashWatcherBound = true;
      window.addEventListener("hashchange", () => {
        if (!isCellularHash()) {
          apnRouteActive = false;
          wipeApnRuntimeState();
        }
      });
    }
    if (Api && typeof Api.subscribe === "function" && !subscribedApnApis.has(Api)) {
      const unsub = Api.subscribe((st) => {
        if (!st || !st.authenticated) {
          invalidateApnSession();
          return;
        }
        if (st.offlineActive) {
          apnSawOffline = true;
          dismissApnModal();
        } else if (apnSawOffline) {
          apnSawOffline = false;
          apnNeedsRefresh = true;
          apnResyncBlockedKey = null;
        }
        if (st.conflictActive) apnSawConflict = true;
        else if (apnSawConflict) {
          apnSawConflict = false;
          apnNeedsRefresh = true;
          apnResyncBlockedKey = null;
        }
        if (st.unknownWriteOp) apnSawUnknownWrite = true;
        else if (apnSawUnknownWrite) {
          apnSawUnknownWrite = false;
          apnNeedsRefresh = true;
          apnResyncBlockedKey = null;
        }
        if (st.snapshot && st.snapshot.cellular && st.snapshot.cellular.sim) {
          const snapSlot = getSnapshotSimSlot(st.snapshot);
          const prevSlot = apnLastSimSlot !== null
            ? apnLastSimSlot
            : (apnState ? apnState.sim_slot : null);
          if (prevSlot !== null && snapSlot !== prevSlot) {
            handleApnSlotChange(snapSlot);
            syncCellularDirtyAttr(mountedRootEl);
            if (apnRouteActive && mountedRootEl && mountedCtx) {
              const nextCtx = { ...mountedCtx, snapshot: st.snapshot, apiState: st };
              mountedCtx = nextCtx;
              replaceMountedApnPanel();
              const rawSw = Boolean(
                simSwitchVerifying ||
                st.snapshot.cellular.sim.switch_status === "switching"
              );
              if (!st.offlineActive && !rawSw) {
                fetchApnState(Api, nextCtx);
              }
            }
          }
        }
      });
      subscribedApnApis.set(Api, unsub);
    }
  }

  function hookTopbarRefreshButton() {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    const run = () => {
      const appRoot = document.getElementById("app");
      if (!appRoot) return;
      let btn = null;
      if (typeof appRoot.all === "function") {
        btn = appRoot.all().find((n) => String(n.className || "").split(" ").includes("refresh-button")) || null;
      } else if (typeof appRoot.querySelector === "function") {
        btn = appRoot.querySelector(".refresh-button");
      }
      if (!btn || hookedRefreshBtns.has(btn)) return;
      hookedRefreshBtns.add(btn);
      if (btn.events && typeof btn.events.click === "function") {
        const prev = btn.events.click;
        btn.events.click = (ev) => {
          apnNeedsRefresh = true;
          apnResyncBlockedKey = null;
          return prev(ev);
        };
      } else if (typeof btn.addEventListener === "function") {
        btn.addEventListener("click", () => {
          apnNeedsRefresh = true;
          apnResyncBlockedKey = null;
        }, true);
      }
    };
    if (typeof queueMicrotask === "function") queueMicrotask(run);
    else Promise.resolve().then(run);
  }

  function fetchApnState(Api, ctx, opts) {
    const options = opts || {};
    if (!Api || typeof Api.rpcRead !== "function") return Promise.resolve(false);
    if (isLiveOffline(Api, ctx)) return Promise.resolve(false);
    const myGen = ++apnFetchGen;
    const mySession = apnSessionGen;
    apnFetchInFlight = true;
    apnNeedsRefresh = false;
    apnResyncBlockedKey = null;

    const runAttempt = async (resyncAttempt) => {
      const reqSt = typeof Api.getState === "function" ? Api.getState() : null;
      const reqSnap = (reqSt && reqSt.snapshot) || (ctx && ctx.snapshot) || null;
      const reqSlot = getSnapshotSimSlot(reqSnap);
      const reqRev = getLiveRev(Api, ctx, reqSnap);

      const res = await Api.rpcRead("cellular.apn_get", {});
      if (mySession !== apnSessionGen || !apnRouteActive || myGen !== apnFetchGen) {
        if (myGen === apnFetchGen) {
          apnFetchInFlight = false;
          apnFetchPromise = null;
        }
        return false;
      }

      const liveSt = typeof Api.getState === "function" ? Api.getState() : null;
      if (liveSt && liveSt.authenticated === false) {
        if (myGen === apnFetchGen) {
          apnFetchInFlight = false;
          apnFetchPromise = null;
        }
        return false;
      }
      const liveSnap = (liveSt && liveSt.snapshot) || (ctx && ctx.snapshot) || null;
      const liveSlot = getSnapshotSimSlot(liveSnap);
      const liveRev = getLiveRev(Api, ctx, liveSnap);
      const liveSimSwitching = Boolean(
        simSwitchVerifying ||
        (liveSnap && liveSnap.cellular && liveSnap.cellular.sim && liveSnap.cellular.sim.switch_status === "switching")
      );

      const respHasSlot = Boolean(
        res && res.ok && res.data && typeof res.data === "object" && Number.isInteger(res.data.sim_slot)
      );
      const respHasRev = Boolean(res && typeof res.rev === "number");
      const slotMismatch = (reqSlot !== liveSlot) || (respHasSlot && res.data.sim_slot !== liveSlot);
      const revMismatch = Boolean(respHasRev && liveRev !== null && res.rev !== liveRev);

      if (slotMismatch || revMismatch) {
        // W13-B-P1-05: Discard mismatched APN payload and bound resync to at most 1 snapshot refresh + retry.
        apnState = null;
        apnLastSyncedRev = null;
        apnFetchedForSimSlot = null;
        apnLastSimSlot = liveSlot;

        const canRetryOnce = Boolean(
          resyncAttempt === 0 &&
          mySession === apnSessionGen &&
          apnRouteActive &&
          myGen === apnFetchGen &&
          !isLiveOffline(Api, ctx) &&
          !liveSimSwitching
        );
        if (canRetryOnce) {
          if (typeof Api.fetchSnapshot === "function") {
            try {
              await Api.fetchSnapshot(true);
            } catch (_err) {
              // Fall through to bounded attempt 1 / stop
            }
          }
          if (mySession !== apnSessionGen || !apnRouteActive || myGen !== apnFetchGen) {
            if (myGen === apnFetchGen) {
              apnFetchInFlight = false;
              apnFetchPromise = null;
            }
            return false;
          }
          const postSt = typeof Api.getState === "function" ? Api.getState() : null;
          const postSnap = (postSt && postSt.snapshot) || (ctx && ctx.snapshot) || null;
          const postSwitching = Boolean(
            simSwitchVerifying ||
            (postSnap && postSnap.cellular && postSnap.cellular.sim && postSnap.cellular.sim.switch_status === "switching")
          );
          if ((!postSt || postSt.authenticated !== false) && !isLiveOffline(Api, ctx) && !postSwitching) {
            return runAttempt(1);
          }
        }

        // Still mismatched at resyncAttempt >= 1 (or unable to retry): STOP immediately!
        const stopSt = typeof Api.getState === "function" ? Api.getState() : null;
        const stopSnap = (stopSt && stopSt.snapshot) || (ctx && ctx.snapshot) || null;
        const stopSlot = getSnapshotSimSlot(stopSnap);
        const stopRev = getLiveRev(Api, ctx, stopSnap);
        apnResyncBlockedKey = `${stopSlot}:${stopRev ?? "null"}`;
        apnLastSimSlot = stopSlot;
        apnNeedsRefresh = false;
        if (myGen === apnFetchGen) {
          apnFetchInFlight = false;
          apnFetchPromise = null;
        }
        if (!options.skipRerender) {
          updateApnUiAfterFetch(ctx);
        }
        return false;
      }

      apnResyncBlockedKey = null;
      const syncedRev = respHasRev ? res.rev : (liveRev !== null ? liveRev : reqRev);
      if (res && res.ok && res.data && typeof res.data === "object") {
        apnState = normalizeApnState(res.data, liveSlot);
      } else {
        apnState = normalizeApnState({ available: false, sim_slot: liveSlot }, liveSlot);
      }
      apnState.synced_rev = syncedRev;
      apnFetchedForSimSlot = liveSlot;
      apnLastSimSlot = liveSlot;
      apnLastSyncedRev = syncedRev;
      if (myGen === apnFetchGen) {
        apnFetchInFlight = false;
        apnFetchPromise = null;
      }
      if (!options.skipRerender) {
        updateApnUiAfterFetch(ctx);
      }
      return Boolean(apnState && apnState.available);
    };

    const runPromise = runAttempt(Number(options.resyncAttempt || 0));
    apnFetchPromise = runPromise;
    return runPromise;
  }

  function fmtPdpLabel(pdp, t) {
    if (pdp === 1 || pdp === 2 || pdp === 3) return t(`cellular.apnPdp.${pdp}`);
    return t("common.unknown");
  }

  function fmtRoamPdpLabel(pdp, t) {
    if (pdp === 0 || pdp === 1 || pdp === 2 || pdp === 3) return t(`cellular.apnPdp.${pdp}`);
    return t("common.unknown");
  }

  function fmtAuthLabel(auth, t) {
    if (auth === 0 || auth === 1 || auth === 2 || auth === 3) return t(`cellular.apnAuth.${auth}`);
    return t("common.unknown");
  }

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

    apnRouteActive = true;
    otherCellularDirty = false;
    mountedRootEl = rootEl;
    mountedCtx = ctx;
    ensureApnLifecycleWatchers(Api);
    hookTopbarRefreshButton();

    const markOtherPanelDirty = () => {
      otherCellularDirty = true;
      syncCellularDirtyAttr(rootEl);
      if (typeof ctx.markDirty === "function") ctx.markDirty();
    };

    const curSimSlot = getSnapshotSimSlot(snap);
    const offlineActive = isLiveOffline(Api, ctx);
    if (offlineActive) {
      apnSawOffline = true;
      dismissApnModal();
    }
    if (ctx.apiState && ctx.apiState.conflictActive) apnSawConflict = true;
    if (ctx.apiState && ctx.apiState.unknownWriteOp) apnSawUnknownWrite = true;

    const slotChanged = (apnLastSimSlot !== null && curSimSlot !== apnLastSimSlot) ||
      (apnState !== null && curSimSlot !== apnState.sim_slot && apnFetchedForSimSlot !== curSimSlot);
    if (slotChanged) {
      handleApnSlotChange(curSimSlot);
    } else if (apnLastSimSlot === null) {
      apnLastSimSlot = curSimSlot;
    }

    const rawSimSwitching = Boolean(simSwitchVerifying || sim.switch_status === "switching");
    if (apnWasSimSwitching && !rawSimSwitching) {
      apnNeedsRefresh = true;
      apnResyncBlockedKey = null;
    }
    apnWasSimSwitching = rawSimSwitching;

    const liveRevForRender = getLiveRev(Api, ctx, snap);
    const curBlockKey = `${curSimSlot}:${liveRevForRender ?? "null"}`;
    if (apnResyncBlockedKey !== null && (apnNeedsRefresh || slotChanged || apnResyncBlockedKey !== curBlockKey)) {
      apnResyncBlockedKey = null;
    }
    const revChangedWhileIdle = Boolean(
      !apnDraft &&
      apnState !== null &&
      apnLastSyncedRev !== null &&
      liveRevForRender !== null &&
      liveRevForRender !== apnLastSyncedRev
    );
    const shouldFetchApn = Boolean(
      !offlineActive &&
      !rawSimSwitching &&
      !apnFetchInFlight &&
      apnResyncBlockedKey === null &&
      (apnState === null || apnNeedsRefresh || slotChanged || revChangedWhileIdle)
    );
    if (shouldFetchApn) {
      fetchApnState(Api, ctx);
    }

    syncCellularDirtyAttr(rootEl);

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
    const ratSelect = el("select", { className: "select", onChange: () => markOtherPanelDirty() }, ratModes.map((m) =>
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

    // 2.5. Cellular APN Management Panel (below QoS+Data grid-2, above Band Lock; ZERO nested .panel)
    buildApnPanelForMounted = function buildApnPanel(panelRootEl, panelCtx) {
      const liveSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
      const liveSnap = (liveSt && liveSt.snapshot) || (panelCtx && panelCtx.snapshot) || snap;
      const liveSim = (liveSnap && liveSnap.cellular && liveSnap.cellular.sim) || sim;
      const panelSlot = getSnapshotSimSlot(liveSnap);
      const panelOffline = isLiveOffline(Api, panelCtx);
      const isApnSimSwitching = Boolean(
        (apnState && apnState.sim_switching) ||
        simSwitchVerifying ||
        liveSim.switch_status === "switching"
      );
      const apnAvailable = Boolean(!panelOffline && apnState && apnState.available && apnState.sim_slot === panelSlot);
      const apnSynced = isApnSyncedNow(Api, panelCtx);
      const apnBaseDisabled = Boolean(panelOffline || !apnAvailable || isApnSimSwitching);
      const apnWritesDisabled = Boolean(apnBaseDisabled || !apnSynced);
      // Keep open draft form inputs editable while background rev syncs; Save enforces fresh sync before confirming/writing.
      const apnFormControlsDisabled = Boolean(apnBaseDisabled || apnFetchInFlight);
      const apnTargetSlot = apnAvailable ? apnState.sim_slot : panelSlot;
      const apnAutoList = apnAvailable ? apnState.auto_list : [];
      const apnManuList = apnAvailable ? apnState.manu_list : [];
      const apnMaxManual = (apnState && apnState.max_manual_profiles) || 16;

      function canExecuteApnWriteNow() {
        if (!apnRouteActive) return false;
        const curSt = Api && typeof Api.getState === "function" ? Api.getState() : null;
        if ((curSt && curSt.authenticated === false) || (panelCtx.apiState && panelCtx.apiState.authenticated === false)) {
          return false;
        }
        if (isLiveOffline(Api, panelCtx)) return false;
        const curSnap = (curSt && curSt.snapshot) || panelCtx.snapshot;
        const curSim = (curSnap && curSnap.cellular && curSnap.cellular.sim) || {};
        if (!apnState || !apnState.available || apnState.sim_switching || simSwitchVerifying || curSim.switch_status === "switching") {
          return false;
        }
        if (!isApnSyncedNow(Api, panelCtx)) return false;
        return true;
      }

      function openApnConfirmModal({ title, message, confirmLabel, danger, onConfirm }) {
        dismissApnModal();
        const myModalGen = ++apnModalGen;
        const mySession = apnSessionGen;
        const closeFn = window.PinnUI.confirmModal({
          title,
          message,
          confirmLabel,
          danger,
          onConfirm: async () => {
            if (myModalGen !== apnModalGen || mySession !== apnSessionGen) return false;
            if (!canExecuteApnWriteNow()) {
              dismissApnModal();
              updateApnUiAfterFetch(panelCtx);
              return false;
            }
            activeApnModalClose = null;
            await onConfirm();
            return true;
          },
        });
        activeApnModalClose = closeFn;
      }

      async function executeApnMutation(cmd, payload, mutOpts) {
        const options = mutOpts || {};
        const mySession = apnSessionGen;
        if (!canExecuteApnWriteNow()) {
          updateApnUiAfterFetch(panelCtx);
          return { ok: false, error: "agent_unavailable" };
        }
        const res = await Api.rpcMutate(cmd, payload);
        if (mySession !== apnSessionGen || !apnRouteActive) return res;

        if (res && res.ok) {
          if (options.clearDraftOnOk) wipeApnDraft();
          if (options.deletedProfileId && apnDraft && apnDraft.profile_id === options.deletedProfileId) {
            wipeApnDraft();
          }
          toast(t("common.saved"), "ok");
          await fetchApnState(Api, panelCtx, { skipRerender: true });
          updateApnUiAfterFetch(panelCtx);
          return res;
        }

        const errCode = (res && res.error) || "rpc_failed";
        if (errCode === "apn_state_uncertain") {
          toast(I18n.errText("apn_state_uncertain"), "warn");
          await Api.fetchSnapshot(true);
          if (mySession !== apnSessionGen || !apnRouteActive) return res;
          await fetchApnState(Api, panelCtx, { skipRerender: true });
          updateApnUiAfterFetch(panelCtx);
          return res;
        }
        if (errCode === "apn_slot_mismatch") {
          wipeApnDraft();
          toast(I18n.errText("apn_slot_mismatch"), "warn");
          await Api.fetchSnapshot(true);
          if (mySession !== apnSessionGen || !apnRouteActive) return res;
          await fetchApnState(Api, panelCtx, { skipRerender: true });
          updateApnUiAfterFetch(panelCtx);
          return res;
        }
        if (res && (res.state === "conflict" || errCode === "rev_mismatch" || res.state === "unknown" || errCode === "write_outcome_unknown")) {
          toast(I18n.errText(errCode), "warn");
          updateApnUiAfterFetch(panelCtx);
          return res;
        }

        toast(I18n.errText(errCode), "danger");
        if (!isLiveOffline(Api, panelCtx)) {
          await fetchApnState(Api, panelCtx, { skipRerender: true });
        }
        updateApnUiAfterFetch(panelCtx);
        return res;
      }

      function openCreateApnDraft() {
        apnExpanded = true;
        apnDraft = {
          mode: "create",
          sim_slot: apnTargetSlot,
          profile_id: "",
          has_saved_password: false,
          profile_name: "",
          apn: "",
          pdp_type: 3,
          roaming_pdp_type: 3,
          auth_mode: 0,
          username: "",
          password: "",
          clear_password: false,
        };
        apnFocusNameNextRender = true;
      }

      function openEditApnDraft(item) {
        apnExpanded = true;
        const initPdp = [1, 2, 3].includes(item.pdp_type) ? item.pdp_type : 3;
        const rawRoam = item.roaming_pdp_type || item.pdp_type || 3;
        const initRoam = [1, 2, 3].includes(rawRoam) ? rawRoam : 3;
        const initAuth = [0, 1, 2, 3].includes(item.auth_mode) ? item.auth_mode : 0;
        apnDraft = {
          mode: "edit",
          sim_slot: apnTargetSlot,
          profile_id: item.profile_id,
          has_saved_password: Boolean(item.has_password),
          profile_name: item.profile_name || "",
          apn: item.apn || "",
          pdp_type: initPdp,
          roaming_pdp_type: initRoam,
          auth_mode: initAuth,
          username: item.username || "",
          password: "",
          clear_password: false,
        };
        apnFocusNameNextRender = true;
      }

      function rerenderApnView() {
        syncCellularDirtyAttr(panelRootEl);
        if (hasNonApnUnsavedEdits(panelRootEl) && replaceMountedApnPanel()) return;
        panelCtx.rerender();
      }

      const apnSegValue = apnAvailable ? apnState.mode : "";
      let apnModeSeg = null;
      apnModeSeg = segmentedControl({
        value: apnSegValue,
        options: [
          { value: "auto", label: t("cellular.apnModeAuto"), disabled: apnWritesDisabled },
          { value: "manual", label: t("cellular.apnModeManual"), disabled: apnWritesDisabled },
        ],
        onChange: (nextMode, segWrap) => {
          if (apnWritesDisabled || !apnState || !apnState.available) {
            segWrap.selectValue(apnSegValue, false);
            return;
          }
          if (nextMode === apnState.mode) return;
          if (nextMode === "manual" && apnState.mode === "auto") {
            const enabledItem = apnManuList.find((m) => m.profile_id === apnState.enabled_manu_id) ||
              apnManuList.find((m) => m.enabled);
            const targetItem = enabledItem && typeof enabledItem.apn === "string" && enabledItem.apn.trim()
              ? enabledItem
              : apnManuList.find((m) => m && typeof m.apn === "string" && m.apn.trim());
            if (!targetItem) {
              segWrap.selectValue("auto", false);
              toast(t("cellular.apnNeedManualFirst"), "warn");
              openCreateApnDraft();
              rerenderApnView();
              return;
            }
            segWrap.selectValue(apnState.mode, false);
            openApnConfirmModal({
              title: t("cellular.apnConfirmTitle"),
              message: t("cellular.apnConfirmToManual", {
                name: targetItem.profile_name,
                apn: targetItem.apn,
              }),
              onConfirm: () => executeApnMutation("cellular.apn_set_mode", {
                expected_sim_slot: apnTargetSlot,
                mode: "manual",
                profile_id: targetItem.profile_id,
              }),
            });
            return;
          }
          if (nextMode === "auto" && apnState.mode === "manual") {
            segWrap.selectValue(apnState.mode, false);
            openApnConfirmModal({
              title: t("cellular.apnConfirmTitle"),
              message: t("cellular.apnConfirmToAuto"),
              onConfirm: () => executeApnMutation("cellular.apn_set_mode", {
                expected_sim_slot: apnTargetSlot,
                mode: "auto",
              }),
            });
          }
        },
      });

      const apnModePillText = !apnAvailable
        ? t("common.unknown")
        : (apnState.mode === "manual" ? t("cellular.apnModeShortManual") : t("cellular.apnModeShortAuto"));
      const apnModePillClass = !apnAvailable
        ? "pill"
        : (apnState.mode === "manual" ? "pill accent" : "pill ok");
      const apnActiveSummaryText = (apnAvailable && apnState.active && apnState.active.valid)
        ? `${apnState.active.profile_name || t("common.unknown")} · ${apnState.active.apn || t("cellular.apnEmptyValue")} · ${fmtPdpLabel(apnState.active.pdp_type, t)} · ${fmtAuthLabel(apnState.active.auth_mode, t)}`
        : t("common.unknown");

      function fmtApnAuthAccount(item) {
        const parts = [fmtAuthLabel(item.auth_mode, t)];
        if (item.username) parts.push(item.username);
        if (item.has_password) parts.push(t("cellular.apnBadgeSavedPwd"));
        return parts.join(" · ");
      }

      function fmtApnPdpPair(item) {
        return `${fmtPdpLabel(item.pdp_type, t)} / ${fmtRoamPdpLabel(item.roaming_pdp_type, t)}`;
      }

      function autoStatusNode(item) {
        const inUse = apnAvailable && apnState.mode === "auto" && (
          (apnState.active.valid && apnState.active.profile_id === item.profile_id) ||
          (!apnState.active.profile_id && item.enabled)
        );
        return inUse
          ? el("span", { className: "pill ok", text: t("cellular.apnBadgeInUse") })
          : el("span", { className: "field-hint", text: t("common.unknown") });
      }

      function manuStatusNode(item) {
        const inUse = apnAvailable && apnState.mode === "manual" && item.profile_id === apnState.enabled_manu_id;
        if (inUse) return el("span", { className: "pill accent", text: t("cellular.apnBadgeInUse") });
        if (apnAvailable && item.profile_id === apnState.enabled_manu_id && item.apn) {
          return el("span", { className: "pill", text: t("cellular.apnBadgeSelected") });
        }
        return el("span", { className: "field-hint", text: t("common.unknown") });
      }

      function buildManuActionButtons(item) {
        const isDefault = Boolean(item.is_default || item.profile_id === "manu1");
        const isBlank = !item.apn;
        const isActiveManual = Boolean(apnAvailable && apnState.mode === "manual" && item.profile_id === apnState.enabled_manu_id);

        const enableTip = isBlank
          ? t("cellular.apnEnableBlankTip")
          : (isActiveManual ? t("cellular.apnEnableActiveTip") : undefined);
        const editTip = isDefault ? t("cellular.apnEditDefaultTip") : undefined;
        const deleteTip = isDefault
          ? t("cellular.apnDeleteDefaultTip")
          : (isActiveManual ? t("cellular.apnDeleteActiveTip") : undefined);

        return el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-compact",
            disabled: apnWritesDisabled || isBlank || isActiveManual,
            title: enableTip,
            text: t("cellular.apnEnableBtn"),
            onClick: () => {
              if (apnModeSeg) apnModeSeg.selectValue(apnState.mode, false);
              openApnConfirmModal({
                title: t("cellular.apnConfirmTitle"),
                message: t("cellular.apnConfirmToManual", {
                  name: item.profile_name,
                  apn: item.apn,
                }),
                onConfirm: () => executeApnMutation("cellular.apn_set_mode", {
                  expected_sim_slot: apnTargetSlot,
                  mode: "manual",
                  profile_id: item.profile_id,
                }),
              });
            },
          }),
          el("button", {
            type: "button",
            className: "btn btn-compact",
            disabled: apnWritesDisabled || isDefault,
            title: editTip,
            text: t("common.edit"),
            onClick: () => {
              openEditApnDraft(item);
              rerenderApnView();
            },
          }),
          el("button", {
            type: "button",
            className: "btn btn-compact",
            disabled: apnWritesDisabled || isDefault || isActiveManual,
            title: deleteTip,
            text: t("common.delete"),
            onClick: () => {
              openApnConfirmModal({
                title: t("cellular.apnDeleteConfirmTitle"),
                message: t("cellular.apnDeleteConfirmDesc", {
                  name: item.profile_name,
                  apn: item.apn || t("cellular.apnEmptyValue"),
                }),
                confirmLabel: t("common.delete"),
                danger: true,
                onConfirm: () => executeApnMutation("cellular.apn_delete", {
                  expected_sim_slot: apnTargetSlot,
                  profile_id: item.profile_id,
                }, { deletedProfileId: item.profile_id }),
              });
            },
          }),
        ]);
      }

      const autoSectionNodes = [
        el("div", { className: "apn-section-head" }, [
          el("h3", { className: "apn-section-title", text: t("cellular.apnAutoListTitle") }),
        ]),
      ];
      if (!apnAvailable) {
        autoSectionNodes.push(el("div", { className: "field-hint", text: t("common.unknown") }));
      } else if (apnAutoList.length === 0) {
        autoSectionNodes.push(el("div", { className: "field-hint", text: t("cellular.apnAutoEmpty") }));
      } else {
        autoSectionNodes.push(
          el("div", { className: "table-wrap apn-desktop" }, el("table", { className: "data-table" }, [
            el("thead", {}, el("tr", {}, [
              el("th", { text: t("cellular.apnColName") }),
              el("th", { text: t("cellular.apnColApn") }),
              el("th", { text: t("cellular.apnColPdp") }),
              el("th", { text: t("cellular.apnColAuth") }),
              el("th", { text: t("cellular.apnColStatus") }),
            ])),
            el("tbody", {}, apnAutoList.map((item) => el("tr", {}, [
              el("td", { className: "apn-cell-wrap", style: "font-weight:600", text: item.profile_name || t("common.unknown") }),
              el("td", { className: "mono apn-cell-wrap", text: item.apn || t("cellular.apnEmptyValue") }),
              el("td", { text: fmtApnPdpPair(item) }),
              el("td", { className: "apn-cell-wrap", text: fmtApnAuthAccount(item) }),
              el("td", {}, autoStatusNode(item)),
            ]))),
          ])),
          el("div", { className: "apn-mobile-list" }, apnAutoList.map((item) => el("article", { className: "apn-mobile-card" }, [
            el("div", { className: "apn-mobile-head" }, [
              el("strong", { text: item.profile_name || t("common.unknown") }),
              autoStatusNode(item),
            ]),
            el("dl", {}, [
              el("div", {}, [el("dt", { text: t("cellular.apnColApn") }), el("dd", { className: "mono", text: item.apn || t("cellular.apnEmptyValue") })]),
              el("div", {}, [el("dt", { text: t("cellular.apnColPdp") }), el("dd", { text: fmtApnPdpPair(item) })]),
              el("div", {}, [el("dt", { text: t("cellular.apnColAuth") }), el("dd", { text: fmtApnAuthAccount(item) })]),
            ]),
          ])))
        );
      }

      const manuSectionNodes = [
        el("div", { className: "apn-section-head" }, [
          el("h3", { className: "apn-section-title" }, [
            el("span", { text: t("cellular.apnManualListTitle") }),
            apnAvailable
              ? el("span", { className: "pill num-tabular", text: t("cellular.apnManualCount", { count: apnManuList.length, max: apnMaxManual }) })
              : null,
          ]),
          el("button", {
            type: "button",
            className: "btn btn-primary btn-compact",
            disabled: apnWritesDisabled || apnManuList.length >= apnMaxManual,
            text: t("cellular.apnNewBtn"),
            onClick: () => {
              openCreateApnDraft();
              rerenderApnView();
            },
          }),
        ]),
      ];

      if (!apnAvailable) {
        manuSectionNodes.push(el("div", { className: "field-hint", text: t("common.unknown") }));
      } else {
        manuSectionNodes.push(
          el("div", { className: "table-wrap apn-desktop" }, el("table", { className: "data-table" }, [
            el("thead", {}, el("tr", {}, [
              el("th", { text: t("cellular.apnColName") }),
              el("th", { text: t("cellular.apnColApn") }),
              el("th", { text: t("cellular.apnColPdp") }),
              el("th", { text: t("cellular.apnColAuth") }),
              el("th", { text: t("cellular.apnColStatus") }),
              el("th", { text: t("clients.actions") }),
            ])),
            el("tbody", {}, apnManuList.map((item) => el("tr", {}, [
              el("td", { className: "apn-cell-wrap" }, el("div", { className: "btn-row" }, [
                el("strong", { text: item.profile_name || t("common.unknown") }),
                (item.is_default || item.profile_id === "manu1")
                  ? el("span", { className: "pill", text: t("cellular.apnBadgeDefault") })
                  : null,
              ])),
              el("td", { className: "mono apn-cell-wrap", text: item.apn || t("cellular.apnEmptyValue") }),
              el("td", { text: fmtApnPdpPair(item) }),
              el("td", { className: "apn-cell-wrap", text: fmtApnAuthAccount(item) }),
              el("td", {}, manuStatusNode(item)),
              el("td", {}, buildManuActionButtons(item)),
            ]))),
          ])),
          el("div", { className: "apn-mobile-list" }, apnManuList.map((item) => el("article", { className: "apn-mobile-card" }, [
            el("div", { className: "apn-mobile-head" }, [
              el("strong", { text: item.profile_name || t("common.unknown") }),
              (item.is_default || item.profile_id === "manu1")
                ? el("span", { className: "pill", text: t("cellular.apnBadgeDefault") })
                : null,
              manuStatusNode(item),
            ]),
            el("dl", {}, [
              el("div", {}, [el("dt", { text: t("cellular.apnColApn") }), el("dd", { className: "mono", text: item.apn || t("cellular.apnEmptyValue") })]),
              el("div", {}, [el("dt", { text: t("cellular.apnColPdp") }), el("dd", { text: fmtApnPdpPair(item) })]),
              el("div", {}, [el("dt", { text: t("cellular.apnColAuth") }), el("dd", { text: fmtApnAuthAccount(item) })]),
            ]),
            el("div", { className: "apn-mobile-actions" }, buildManuActionButtons(item)),
          ])))
        );
      }

      let apnFormNode = null;
      if (apnDraft) {
        const isEditDraft = apnDraft.mode === "edit";
        const markPageDirty = () => {
          syncCellularDirtyAttr(panelRootEl);
          if (typeof panelCtx.markDirty === "function") panelCtx.markDirty();
        };

        const nameInp = el("input", {
          type: "text",
          className: "input",
          "aria-label": t("cellular.apnFieldName"),
          placeholder: t("cellular.apnFieldNamePlaceholder"),
          value: apnDraft.profile_name,
          disabled: apnFormControlsDisabled,
          onInput: (ev) => {
            if (!apnDraft) return;
            apnDraft.profile_name = ev.target.value;
            markPageDirty();
          },
        });
        const apnInp = el("input", {
          type: "text",
          className: "input mono",
          "aria-label": t("cellular.apnFieldApn"),
          placeholder: t("cellular.apnFieldApnPlaceholder"),
          value: apnDraft.apn,
          disabled: apnFormControlsDisabled,
          onInput: (ev) => {
            if (!apnDraft) return;
            apnDraft.apn = ev.target.value;
            markPageDirty();
          },
        });
        const pdpOpts = [1, 2, 3].map((v) => ({ value: String(v), label: t(`cellular.apnPdp.${v}`) }));
        const pdpSel = el("select", {
          className: "select",
          "aria-label": t("cellular.apnFieldPdp"),
          disabled: apnFormControlsDisabled,
          onChange: (ev) => {
            if (!apnDraft) return;
            apnDraft.pdp_type = Number(ev.target.value);
            markPageDirty();
          },
        }, pdpOpts.map((o) => el("option", {
          value: o.value,
          text: o.label,
          selected: String(apnDraft.pdp_type) === o.value,
        })));
        const roamPdpSel = el("select", {
          className: "select",
          "aria-label": t("cellular.apnFieldRoamPdp"),
          disabled: apnFormControlsDisabled,
          onChange: (ev) => {
            if (!apnDraft) return;
            apnDraft.roaming_pdp_type = Number(ev.target.value);
            markPageDirty();
          },
        }, pdpOpts.map((o) => el("option", {
          value: o.value,
          text: o.label,
          selected: String(apnDraft.roaming_pdp_type) === o.value,
        })));
        const authOpts = [0, 1, 2, 3].map((v) => ({ value: String(v), label: t(`cellular.apnAuth.${v}`) }));
        const authSel = el("select", {
          className: "select",
          "aria-label": t("cellular.apnFieldAuth"),
          disabled: apnFormControlsDisabled,
          onChange: (ev) => {
            if (!apnDraft) return;
            apnDraft.auth_mode = Number(ev.target.value);
            markPageDirty();
          },
        }, authOpts.map((o) => el("option", {
          value: o.value,
          text: o.label,
          selected: String(apnDraft.auth_mode) === o.value,
        })));
        const userInp = el("input", {
          type: "text",
          className: "input mono",
          "aria-label": t("cellular.apnFieldUser"),
          autocomplete: "off",
          value: apnDraft.username,
          disabled: apnFormControlsDisabled,
          onInput: (ev) => {
            if (!apnDraft) return;
            apnDraft.username = ev.target.value;
            markPageDirty();
          },
        });
        const passPlaceholder = isEditDraft
          ? t("cellular.apnPassSavedPlaceholder")
          : t("cellular.apnPassNewPlaceholder");
        let clearPassChk = null;
        const passInp = el("input", {
          type: "password",
          className: "input mono",
          "aria-label": t("cellular.apnFieldPass"),
          autocomplete: "new-password",
          placeholder: passPlaceholder,
          value: apnDraft.password,
          disabled: apnFormControlsDisabled || Boolean(isEditDraft && apnDraft.clear_password),
          onInput: (ev) => {
            if (!apnDraft) return;
            apnDraft.password = ev.target.value;
            if (apnDraft.password.length > 0 && apnDraft.clear_password) {
              apnDraft.clear_password = false;
              if (clearPassChk) clearPassChk.checked = false;
            }
            markPageDirty();
          },
        });
        if (isEditDraft) {
          clearPassChk = el("input", {
            type: "checkbox",
            className: "apn-check-input",
            "aria-label": t("cellular.apnClearSavedPass"),
            checked: Boolean(apnDraft.clear_password),
            disabled: apnFormControlsDisabled,
            onChange: (ev) => {
              if (!apnDraft) return;
              const checked = Boolean(ev.target.checked);
              apnDraft.clear_password = checked;
              if (checked) {
                apnDraft.password = "";
                passInp.value = "";
              }
              passInp.disabled = apnFormControlsDisabled || checked;
              markPageDirty();
            },
          });
        }

        if (apnFocusNameNextRender) {
          apnFocusNameNextRender = false;
          if (typeof queueMicrotask === "function") {
            queueMicrotask(() => { if (nameInp && typeof nameInp.focus === "function") nameInp.focus(); });
          } else if (typeof nameInp.focus === "function") {
            nameInp.focus();
          }
        }

        apnFormNode = el("div", { className: "apn-form-box" }, [
          el("div", { className: "apn-form-head" }, [
            el("h4", {
              className: "apn-form-title",
              text: isEditDraft
                ? t("cellular.apnFormEditTitle", { name: apnDraft.profile_name || apnDraft.profile_id })
                : t("cellular.apnFormCreateTitle"),
            }),
          ]),
          el("div", { className: "form-grid" }, [
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldName") }), nameInp]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldApn") }), apnInp]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldPdp") }), pdpSel]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldRoamPdp") }), roamPdpSel]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldAuth") }), authSel]),
            el("label", { className: "field" }, [el("span", { className: "field-label", text: t("cellular.apnFieldUser") }), userInp]),
            el("label", { className: "field field-full" }, [
              el("span", { className: "field-label", text: t("cellular.apnFieldPass") }),
              passInp,
              isEditDraft
                ? el("label", { className: "apn-check-row" }, [
                    clearPassChk,
                    el("span", { text: t("cellular.apnClearSavedPass") }),
                  ])
                : null,
            ]),
          ]),
          el("div", { className: "btn-row" }, [
            el("button", {
              type: "button",
              className: "btn btn-primary",
              disabled: apnFormControlsDisabled,
              text: isEditDraft ? t("cellular.apnSaveEditBtn") : t("cellular.apnSaveCreateBtn"),
              onClick: async () => {
                const mySession = apnSessionGen;
                if (!apnDraft || apnBaseDisabled) return;
                apnDraft.profile_name = nameInp.value;
                apnDraft.apn = apnInp.value;
                apnDraft.pdp_type = Number(pdpSel.value);
                apnDraft.roaming_pdp_type = Number(roamPdpSel.value);
                apnDraft.auth_mode = Number(authSel.value);
                apnDraft.username = userInp.value;
                apnDraft.password = passInp.value;
                if (clearPassChk) apnDraft.clear_password = Boolean(clearPassChk.checked);

                const syntaxErr = validateApnFormInput(apnDraft, []);
                if (syntaxErr) {
                  toast(t(syntaxErr), "warn");
                  return;
                }

                // W13-B-P1-01 & W13-B-P1-05: Force bounded apn_get sync whenever in-flight or synced_rev !== live rev
                let didSyncBeforeEvaluate = false;
                if (!isApnSyncedNow(Api, panelCtx)) {
                  didSyncBeforeEvaluate = true;
                  const syncOk = (apnFetchInFlight && apnFetchPromise)
                    ? Boolean(await apnFetchPromise)
                    : Boolean(await fetchApnState(Api, panelCtx, { skipRerender: true }));
                  if (mySession !== apnSessionGen || !apnRouteActive || !apnDraft) return;
                  if (!syncOk || !isApnSyncedNow(Api, panelCtx)) {
                    toast(I18n.errText("rev_mismatch"), "warn");
                    updateApnUiAfterFetch(panelCtx);
                    return;
                  }
                }

                if (!canExecuteApnWriteNow() || !apnState || !apnState.available) {
                  updateApnUiAfterFetch(panelCtx);
                  return;
                }

                const freshManuList = apnState.manu_list || [];
                if (isEditDraft && !freshManuList.some((m) => m.profile_id === apnDraft.profile_id)) {
                  wipeApnDraft();
                  toast(I18n.errText("apn_not_found"), "danger");
                  updateApnUiAfterFetch(panelCtx);
                  return;
                }

                const errKey = validateApnFormInput(apnDraft, freshManuList);
                if (errKey) {
                  if (didSyncBeforeEvaluate) replaceMountedApnPanel();
                  toast(t(errKey), "warn");
                  return;
                }

                const verifiedSlot = apnState.sim_slot;
                const payload = {
                  expected_sim_slot: verifiedSlot,
                  profile_name: apnDraft.profile_name,
                  apn: apnDraft.apn,
                  pdp_type: apnDraft.pdp_type,
                  roaming_pdp_type: apnDraft.roaming_pdp_type,
                  auth_mode: apnDraft.auth_mode,
                  username: apnDraft.username,
                };
                if (isEditDraft) {
                  payload.profile_id = apnDraft.profile_id;
                  if (apnDraft.clear_password) {
                    payload.clear_password = true;
                  } else if (apnDraft.password.length > 0) {
                    payload.password = apnDraft.password;
                  } else {
                    payload.keep_password = true;
                  }
                } else {
                  payload.password = apnDraft.password;
                }

                const affectsActiveManual = Boolean(
                  isEditDraft &&
                  apnState.available &&
                  apnState.mode === "manual" &&
                  apnDraft.profile_id === apnState.enabled_manu_id
                );
                if (affectsActiveManual) {
                  if (didSyncBeforeEvaluate) replaceMountedApnPanel();
                  if (apnModeSeg) apnModeSeg.selectValue(apnState.mode, false);
                  openApnConfirmModal({
                    title: t("cellular.apnConfirmTitle"),
                    message: t("cellular.apnConfirmSaveActive", { name: payload.profile_name }),
                    onConfirm: () => executeApnMutation("cellular.apn_save", payload, { clearDraftOnOk: true }),
                  });
                  return;
                }
                await executeApnMutation("cellular.apn_save", payload, { clearDraftOnOk: true });
              },
            }),
            el("button", {
              type: "button",
              className: "btn",
              text: t("common.cancel"),
              onClick: () => {
                clearFocusedApnInput();
                wipeApnDraft();
                rerenderApnView();
              },
            }),
          ]),
        ]);
      }

      const isApnExpanded = Boolean(apnExpanded || apnDraft);
      const apnToggleBtn = el("button", {
        type: "button",
        className: "btn btn-compact apn-toggle-btn",
        "aria-expanded": isApnExpanded ? "true" : "false",
        disabled: Boolean(apnDraft),
        text: t(isApnExpanded ? "common.collapse" : "common.expand"),
        onClick: () => {
          if (apnDraft) return;
          if (hasNonApnUnsavedEdits(panelRootEl)) {
            otherCellularDirty = true;
          }
          apnExpanded = !isApnExpanded;
          if (!replaceMountedApnPanel()) {
            panelCtx.rerender();
          }
        },
      });

      if (!isApnExpanded) {
        let collapsedSummaryText = t("common.unknown");
        let collapsedSummaryTone = "";
        if (!panelOffline && isApnSimSwitching) {
          collapsedSummaryText = t("cellular.apnSwitchingBadge");
          collapsedSummaryTone = " warn";
        } else if (apnAvailable) {
          const activeApnShort = (apnState.active && apnState.active.valid)
            ? (apnState.active.apn || t("cellular.apnEmptyValue"))
            : t("common.unknown");
          collapsedSummaryText = `${t("cellular.apnSimBadge", { slot: apnTargetSlot })} · ${apnModePillText} · ${activeApnShort}`;
          collapsedSummaryTone = apnState.mode === "manual"
            ? " accent"
            : ((apnState.active && apnState.active.valid) ? " ok" : "");
        }
        return el("section", { className: "panel surface apn-panel" }, [
          el("div", { className: "panel-head" }, [
            el("h2", { className: "panel-title", text: t("cellular.apnTitle") }),
            el("div", { className: "btn-row apn-head-actions" }, [
              el("span", {
                className: `pill${collapsedSummaryTone} apn-collapse-pill`,
                text: collapsedSummaryText,
              }),
              apnToggleBtn,
            ]),
          ]),
        ]);
      }

      return el("section", { className: "panel surface apn-panel" }, [
        el("div", { className: "panel-head" }, [
          el("h2", { className: "panel-title", text: t("cellular.apnTitle") }),
          el("div", { className: "btn-row apn-head-actions" }, [
            apnModeSeg,
            apnToggleBtn,
          ]),
        ]),
        el("div", { className: "field-hint", text: t("cellular.apnReconnectHint") }),
        el("div", { className: "apn-summary-row" }, [
          el("div", { className: "apn-summary-pills" }, [
            el("span", { className: "pill", text: t("cellular.apnSimBadge", { slot: apnTargetSlot }) }),
            el("span", { className: apnModePillClass, text: apnModePillText }),
          ]),
          el("div", { className: "apn-summary-active" }, [
            el("span", { className: "apn-summary-label", text: `${t("cellular.apnActiveLabel")}:` }),
            el("span", { className: "apn-summary-val mono", text: apnActiveSummaryText }),
          ]),
        ]),
        isApnSimSwitching
          ? el("div", { className: "field-hint", text: t("cellular.apnSwitchingHint") })
          : (!panelOffline && ((apnState && !apnState.available) || apnResyncBlockedKey !== null)
              ? el("div", { className: "field-hint", text: t("cellular.apnUnavailableHint") })
              : null),
        el("div", { className: "apn-section-block" }, autoSectionNodes),
        el("div", { className: "apn-section-block" }, [...manuSectionNodes, apnFormNode]),
      ]);
    };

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
            markOtherPanelDirty();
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
            markOtherPanelDirty();
            selectedMap[activeBandTab] = new Set(list);
            renderBandChips();
          },
        }),
        el("button", {
          type: "button", className: "btn", text: t("cellular.cnCommon"),
          onClick: () => {
            markOtherPanelDirty();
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
    const cellRatSel = el("select", { className: "select", onChange: () => markOtherPanelDirty() }, [
      el("option", { value: "NR", text: "5G NR" }),
      el("option", { value: "LTE", text: "4G LTE" }),
    ]);
    const cellPciInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "282" }), onInput: () => markOtherPanelDirty() });
    const cellArfcnInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "627264" }), onInput: () => markOtherPanelDirty() });
    const cellBandInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "78" }), onInput: () => markOtherPanelDirty() });
    const cellScsInp = el("input", { type: "text", className: "input mono", inputMode: "numeric", placeholder: t("common.example", { n: "30" }), onInput: () => markOtherPanelDirty() });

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
            markOtherPanelDirty();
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
          dismissApnModal();
          wipeApnDraft();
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
                apnNeedsRefresh = true;
                apnResyncBlockedKey = null;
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
            apnNeedsRefresh = true;
            apnResyncBlockedKey = null;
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

    // 7. Cellular APN Management Panel (very bottom of #cellular, default collapsed; ZERO nested .panel)
    const apnPanel = buildApnPanelForMounted(rootEl, ctx);
    mountedApnPanelEl = apnPanel;
    rootEl.appendChild(apnPanel);
  }

  return {
    render,
    utf8ByteLength,
    hasForbiddenApnSeq,
    validateApnFormInput,
    normalizeApnState,
    resetApnState: resetApnModuleState,
    _getApnExpandedForTest: () => Boolean(apnExpanded),
    _getApnDraftForTest: () => (apnDraft ? { ...apnDraft } : null),
    _getApnStateForTest: () => (apnState ? JSON.parse(JSON.stringify(apnState)) : null),
  };
});
