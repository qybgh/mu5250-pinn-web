// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Maintenance & About Page (#maintenance)
 *
 * Brand plaque (dynamic version/channel/build, ZERO stock version), Check Update 6-state flow,
 * Offline Changelog, Feedback QR modal, Dual-slot read-only status + doctor 7/7 (ZERO auto-commit),
 * ui_mode & web_mode Official Entrypoint Takeover switchers, Web Password & CA 2-step Trust Guide,
 * L1 Health Snapshot & L2 Diagnostic Download, Reset PINN Enhancements (2-col), Mode A Slot P return.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.maintenance = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  let updateState = "idle"; // idle | checking | up_to_date | update_available | offline | error
  let updateErrorCode = "";
  let updateData = null;
  let otaData = null;
  let otaBusy = false;
  let otaPollTimer = null;
  let otaPollMount = null;
  let otaHashHooked = false;
  let pollInFlight = false;
  let pollEpoch = 0;
  let pollErrorStreak = 0;
  let pollHalted = false;
  let manualRecheckAt = 0;
  let lastSnapUpdateCache = null;
  let lastSnapOta = null;
  let changelogCache = null;
  let changelogLoading = false;
  let doctorResult = null;
  let diagL1Result = null;
  let archive = null;
  let diagBusy = "";

  const OTA_STAGE_ALIAS = {
    idle: "idle",
    request: "request",
    requesting: "request",
    manifest: "manifest",
    download: "download",
    downloading: "download",
    decrypt: "decrypt",
    decrypting: "decrypt",
    verify: "verify",
    verifying: "verify",
    extract: "extract",
    extracting: "extract",
    stage: "stage",
    staging: "stage",
    staged: "staged",
    failed: "failed",
  };

  function otaStageText(stage, t) {
    const norm = OTA_STAGE_ALIAS[String(stage || "request")];
    return t(norm ? `maint.otaStage.${norm}` : "maint.otaStage.unknown");
  }

  function normalizeOtaState(raw, m) {
    const ota = (raw && typeof raw === "object") ? raw : { state: "idle", stage: "idle", percent: 0 };
    if (ota.state === "staged") {
      const sameActive = Boolean(ota.pending_release && m && m.active_release && ota.pending_release === m.active_release);
      if (sameActive || ota.reboot_required === false) {
        return {
          ...ota,
          state: "idle",
          stage: "idle",
          percent: 0,
          reboot_required: false,
        };
      }
    }
    return ota;
  }

  function isRecheckedOverFailed(ota, uc) {
    if (!ota || ota.state !== "failed") return false;
    if (!uc || uc.status !== "update_available" || uc.installer_required) return false;
    if (manualRecheckAt > 0) return true;
    const otaTs = Number(ota.updated_at) || 0;
    const chkTs = Number(uc.checked_at) || 0;
    return otaTs > 0 && chkTs > otaTs && ota.error !== "rollback";
  }

  function effectiveInstallerRequired(ota, uc) {
    if (isRecheckedOverFailed(ota, uc)) return Boolean(uc && uc.installer_required);
    return Boolean((uc && uc.installer_required) || (ota && ota.installer_required));
  }

  function stopOtaPoll() {
    if (otaPollTimer !== null) {
      clearInterval(otaPollTimer);
      otaPollTimer = null;
    }
    pollEpoch += 1;
    pollInFlight = false;
    pollErrorStreak = 0;
    otaPollMount = null;
  }

  function ensureHashCleanup() {
    if (otaHashHooked || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    otaHashHooked = true;
    window.addEventListener("hashchange", () => {
      if (window.location && window.location.hash && window.location.hash !== "#maintenance") {
        stopOtaPoll();
      }
    });
  }

  function startOtaPoll(mountEl, ctx, Api, toast, t) {
    ensureHashCleanup();
    otaPollMount = mountEl;
    if (otaPollTimer !== null) return;
    const myEpoch = pollEpoch;
    otaPollTimer = setInterval(async () => {
      if (myEpoch !== pollEpoch) {
        stopOtaPoll();
        return;
      }
      const leftHash = typeof window !== "undefined" && window.location && window.location.hash &&
        window.location.hash !== "#maintenance";
      const detached = otaPollMount && otaPollMount.isConnected === false;
      const st = Api.getState ? Api.getState() : null;
      const unauthed = Boolean(st && st.authenticated === false);
      if (leftHash || detached || unauthed) {
        stopOtaPoll();
        return;
      }
      if (pollInFlight) return;
      pollInFlight = true;
      try {
        const res = await Api.rpcRead("maintenance.ota_status", {});
        const leftHashAfter = typeof window !== "undefined" && window.location && window.location.hash &&
          window.location.hash !== "#maintenance";
        const detachedAfter = otaPollMount && otaPollMount.isConnected === false;
        const stAfter = Api.getState ? Api.getState() : null;
        const unauthedAfter = Boolean(stAfter && stAfter.authenticated === false);
        if (myEpoch !== pollEpoch || leftHashAfter || detachedAfter || unauthedAfter) {
          stopOtaPoll();
          return;
        }
        if (res && res.ok && res.data && typeof res.data === "object") {
          pollErrorStreak = 0;
          const next = res.data;
          const curTs = Number(otaData && otaData.updated_at) || 0;
          const nextTs = Number(next.updated_at) || 0;
          if (curTs > 0 && nextTs > 0 && nextTs < curTs) return;
          otaData = next;
          if (next.state !== "running") stopOtaPoll();
          ctx.rerender();
        } else {
          pollErrorStreak += 1;
          const fatal = res && (res.error === "agent_unavailable" || res.error === "offline" || res.error === "unauthorized");
          if (fatal || pollErrorStreak >= 3) {
            pollHalted = true;
            stopOtaPoll();
            if (toast && t) toast(t("maint.otaPollError"), "warn");
            ctx.rerender();
          }
        }
      } catch (_err) {
        if (myEpoch !== pollEpoch) return;
        pollErrorStreak += 1;
        if (pollErrorStreak >= 3) {
          pollHalted = true;
          stopOtaPoll();
          if (toast && t) toast(t("maint.otaPollError"), "warn");
          ctx.rerender();
        }
      } finally {
        if (myEpoch === pollEpoch) pollInFlight = false;
      }
    }, 1000);
  }

  function resetState() {
    stopOtaPoll();
    pollHalted = false;
    manualRecheckAt = 0;
    updateState = "idle";
    updateErrorCode = "";
    updateData = null;
    otaData = null;
    otaBusy = false;
    lastSnapUpdateCache = null;
    lastSnapOta = null;
  }

  function evaluateDoctorRows(doc, t) {
    const ch = (doc && doc.checks && typeof doc.checks === "object" && !Array.isArray(doc.checks))
      ? doc.checks
      : null;
    if (!ch) return [];
    return [
      { key: "ubus_reachable", label: t("maint.doc.ubus_reachable"), ok: Boolean(ch.ubus_reachable) },
      { key: "barrier_16_synced", label: t("maint.doc.barrier_16_synced"), ok: Boolean(ch.barrier_16_synced) },
      { key: "bootctl_status_ok", label: t("maint.doc.bootctl_status_ok"), ok: Boolean(ch.bootctl_status_ok) },
      { key: "rescue_ssh_2222_ok", label: t("maint.doc.rescue_ssh_2222_ok"), ok: Boolean(ch.rescue_ssh_2222_ok) },
      { key: "wms_ready", label: t("maint.doc.wms_ready"), ok: Boolean(ch.wms_ready) },
      { key: "flash_protect_ok", ok: ch.flash_protect_open === true,
        label: t(ch.flash_protect_open === true ? "maint.doc.flash_protect_ok" : "maint.doc.flash_protect_unlocked") },
      { key: "config_store_ready", label: t("maint.doc.config_store_ready"), ok: Boolean(ch.config_store_ready) },
      ...(typeof ch.has_paused_conflict === "boolean"
        ? [{ key: "no_country_conflict", label: t("maint.doc.no_country_conflict"), ok: ch.has_paused_conflict === false, advisory: true }]
        : []),
    ];
  }

  function doctorHealthy(doc) {
    return Boolean(doc && doc.healthy && doc.checks && doc.checks.flash_protect_open === true);
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toast, confirmModal, copyText, openFeedbackModal, openCaTrustGuide } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;
    const en = I18n.isEn();
    const snap = ctx.snapshot;
    if (!snap) return;

    const m = snap.maintenance || {};
    const apiState = Api.getState();

    if (!changelogCache && !changelogLoading) {
      changelogLoading = true;
      Api.rpcRead("maintenance.get_changelog", {}).then((res) => {
        changelogLoading = false;
        if (res.ok && res.data) changelogCache = res.data;
        ctx.rerender();
      });
    }

    // Sync cached update & OTA status from incoming snapshot
    if (m.update_cache && m.update_cache !== lastSnapUpdateCache) {
      lastSnapUpdateCache = m.update_cache;
      if (updateState !== "checking") {
        updateErrorCode = m.update_cache.error || "";
        if (m.update_cache.status && m.update_cache.status !== "idle") {
          updateState = m.update_cache.status;
          updateData = m.update_cache;
        } else {
          updateState = "idle";
          updateData = m.update_cache;
        }
      }
    }
    if (m.ota && m.ota !== lastSnapOta) {
      lastSnapOta = m.ota;
      pollHalted = false;
      if (m.ota.state === "failed") manualRecheckAt = 0;
      if (!(otaPollTimer !== null && m.ota.state === "idle" && otaData && otaData.state === "running")) {
        otaData = m.ota;
      }
    }

    const chKey = m.release_channel === "beta" ? "app.channel.beta"
      : m.release_channel === "dev" ? "app.channel.dev"
      : m.release_channel === "stable" ? "app.channel.stable" : "";
    const verDisplay = m.release_version ? m.release_version.split("+")[0] : t("common.unknown");

    // 1. Brand Plaque & About PINN
    const aboutPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "brand-plaque" }, [
        el("div", { className: "pinn-emblem-badge" }, Icons.emblemSvg(48)),
        el("div", { className: "brand-plaque-info" }, [
          el("div", { className: "brand-plaque-title" }, [
            el("span", { text: t("app.short") }),
            el("span", { className: "pill accent num-tabular", text: verDisplay }),
            chKey ? el("span", { className: "pill", text: t(chKey) }) : null,
          ]),
          el("div", { className: "row-desc", text: `${t("app.name")} · ${t("app.tagline")}` }),
          el("div", { className: "field-hint mono", text: t("maint.buildMeta", { id: m.release_short_id || "—", date: m.release_build_date || "—" }) }),
        ]),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn btn-primary",
          onClick: openFeedbackModal,
        }, [Icons.svgIcon("qr", "icon-sm"), el("span", { text: t("maint.feedbackBtn") })]),
      ]),
    ]);
    rootEl.appendChild(aboutPanel);

    // 2. Check Update (6-state flow) + Encrypted OTA Upgrade + Offline Changelog
    const rawOta = otaData || m.ota || { state: "idle", stage: "idle", percent: 0 };
    const ota = normalizeOtaState(rawOta, m);
    const recheckedFresh = isRecheckedOverFailed(ota, updateData);
    const otaState = recheckedFresh ? "idle" : (ota.state || "idle");

    function openInstallConfirm() {
      const frozenVersion = (updateData && updateData.latest_version) || "";
      confirmModal({
        title: t("maint.otaConfirmTitle"),
        message: t("maint.otaConfirmBody"),
        confirmLabel: t("maint.otaInstallBtn"),
        onConfirm: async () => {
          if (otaBusy) return;
          // T3-P1-05: re-validate latest snapshot/cache state & frozen version at confirm time
          const curApiSnap = (Api.getState && Api.getState().snapshot) || null;
          const latestM = (curApiSnap && curApiSnap.maintenance) || m || {};
          const latestUc = (updateData && Number(updateData.checked_at || 0) >= Number((latestM.update_cache && latestM.update_cache.checked_at) || 0))
            ? updateData
            : (latestM.update_cache || updateData || {});
          const latestOta = normalizeOtaState(otaData || latestM.ota, latestM);
          if (latestOta.state === "running" || latestOta.state === "staged") {
            toast(I18n.errText("busy"), "warn");
            ctx.rerender();
            return;
          }
          if (effectiveInstallerRequired(latestOta, latestUc)) {
            toast(I18n.errText("installer_required"), "warn");
            ctx.rerender();
            return;
          }
          if (latestUc.status !== "update_available" && latestOta.state !== "failed") {
            toast(I18n.errText("ota_not_available"), "warn");
            ctx.rerender();
            return;
          }
          if (frozenVersion && latestUc.latest_version && latestUc.latest_version !== frozenVersion) {
            toast(I18n.errText("rev_mismatch"), "warn");
            ctx.rerender();
            return;
          }
          otaBusy = true;
          pollHalted = false;
          manualRecheckAt = 0;
          stopOtaPoll();
          ctx.rerender();
          try {
            const res = await Api.rpcMutate("maintenance.install_update", { confirm: true });
            const payload = (res && res.ok && res.data)
              ? ((res.data.ota && typeof res.data.ota === "object") ? res.data.ota : res.data)
              : null;
            if (payload && typeof payload === "object" && payload.state) {
              otaData = payload;
              if (payload.state === "running") startOtaPoll(rootEl, ctx, Api, toast, t);
            } else {
              const errCode = (res && res.error) || "stage_failed";
              otaData = {
                state: "failed",
                stage: "failed",
                percent: 0,
                bytes_done: 0,
                bytes_total: 0,
                target_version: (updateData && updateData.latest_version) || "",
                pending_release: "",
                error: errCode,
                installer_required: errCode === "installer_required",
                reboot_required: false,
                updated_at: Math.floor(Date.now() / 1000),
              };
              toast(I18n.errText(errCode), "danger");
            }
          } finally {
            otaBusy = false;
            ctx.rerender();
          }
        },
      });
    }

    let updateStatusNode = null;
    if (otaState === "running") {
      if (apiState && apiState.authenticated === false) {
        stopOtaPoll();
      } else if (!pollHalted) {
        startOtaPoll(rootEl, ctx, Api, toast, t);
      }
      const pct = Math.max(0, Math.min(100, Number(ota.percent) || 0));
      const stageLabel = otaStageText(ota.stage || "request", t);
      const bytesText = (Number(ota.bytes_total) > 0)
        ? `${I18n.fmtBytes(ota.bytes_done || 0)} / ${I18n.fmtBytes(ota.bytes_total)}`
        : "";
      updateStatusNode = el("div", { className: "ota-progress-wrap", style: "display:flex;flex-direction:column;gap:8px" }, [
        el("div", { style: "display:flex;justify-content:space-between;align-items:center;gap:8px" }, [
          el("span", { className: "pill accent", text: stageLabel }),
          el("span", { className: "num-tabular mono", text: bytesText ? `${pct}% · ${bytesText}` : `${pct}%` }),
        ]),
        el("div", {
          className: "ota-progress-track",
          style: "height:8px;border-radius:999px;background:var(--surface-divider);overflow:hidden",
        }, [
          el("div", {
            className: "ota-progress-bar",
            style: `height:100%;width:${pct}%;background:var(--accent);transition:width 0.25s ease`,
          }),
        ]),
        el("div", { className: "field-hint", text: t("maint.otaRunningHint") }),
      ]);
    } else {
      stopOtaPoll();
      if (otaState === "staged") {
        const targetVer = ota.target_version || (updateData && updateData.latest_version) || "—";
        updateStatusNode = el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
          el("div", { className: "notice ok", text: t("maint.otaStaged", { ver: targetVer }) }),
          el("div", { className: "btn-row" }, [
            el("button", {
              type: "button",
              className: "btn btn-primary",
              text: t("maint.otaRebootBtn"),
              onClick: () => {
                confirmModal({
                  title: t("maint.otaRebootBtn"),
                  message: t("maint.otaRebootConfirm"),
                  confirmLabel: t("maint.otaRebootBtn"),
                  onConfirm: async () => {
                    const res = await Api.rpcMutate("device.reboot", { confirm: true });
                    toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                    ctx.rerender();
                  },
                });
              },
            }),
          ]),
        ]);
      } else if (otaState === "failed") {
        const reason = I18n.errText(ota.error || "stage_failed");
        const needInstaller = Boolean(ota.installer_required || (updateData && updateData.installer_required));
        updateStatusNode = el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
          el("div", { className: "notice danger", text: t("maint.otaFailedPrefix", { reason }) }),
          needInstaller
            ? el("div", { className: "notice warn", text: t("maint.otaInstallerRequired") })
            : el("div", { className: "btn-row" }, [
                el("button", {
                  type: "button",
                  className: "btn btn-primary",
                  disabled: otaBusy,
                  text: t("maint.otaRetryBtn"),
                  onClick: openInstallConfirm,
                }),
              ]),
        ]);
      } else if (updateState === "checking") {
        updateStatusNode = el("div", { className: "notice accent", text: t("maint.updateChecking") });
      } else if (updateState === "up_to_date") {
        updateStatusNode = el("div", { className: "notice ok", text: `${t("maint.updateUpToDate")} (${verDisplay})` });
      } else if (updateState === "update_available") {
        const preferred = updateData && (en ? updateData.notes_en : updateData.notes_zh);
        const notes = Array.isArray(preferred) && preferred.length ? preferred
          : updateData && (en ? updateData.notes_zh : updateData.notes_en);
        const canInstall = Boolean(updateData && updateData.ota_install_supported === true);
        const needInstaller = Boolean(updateData && updateData.installer_required === true);
        updateStatusNode = el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
          el("div", { className: "notice accent", text: t("maint.updateAvailable", { ver: (updateData && updateData.latest_version) || "—" }) }),
          Array.isArray(notes) && notes.length
            ? el("ul", { style: "margin:0;padding-left:18px;color:var(--text-secondary)" }, notes.slice(0, 4).map((n) => el("li", { text: n })))
            : null,
          canInstall
            ? (needInstaller
                ? el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
                    el("div", { className: "notice warn", text: t("maint.otaInstallerRequired") }),
                    el("div", { className: "btn-row" }, [
                      el("button", {
                        type: "button",
                        className: "btn btn-primary",
                        disabled: true,
                        text: t("maint.otaInstallBtn"),
                      }),
                    ]),
                  ])
                : el("div", { className: "btn-row" }, [
                    el("button", {
                      type: "button",
                      className: "btn btn-primary",
                      disabled: otaBusy,
                      text: t("maint.otaInstallBtn"),
                      onClick: openInstallConfirm,
                    }),
                  ]))
            : el("div", { className: "field-hint", text: t("maint.updateGuide") }),
        ]);
      } else if (updateState === "offline") {
        updateStatusNode = el("div", { className: "notice warn", text: t("maint.updateOffline") });
      } else if (updateState === "error") {
        const errorKey = "err." + updateErrorCode;
        const hint = updateErrorCode && updateErrorCode !== "unknown" && t(errorKey) !== errorKey
          ? I18n.errText(updateErrorCode) : t("maint.updateError");
        updateStatusNode = el("div", { className: "notice danger", text: hint });
      } else {
        updateStatusNode = el("div", { className: "field-hint", text: t("maint.updateIdle") });
      }
    }

    const updatePanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.updateTitle") }),
        el("button", {
          type: "button",
          className: "btn btn-compact",
          disabled: updateState === "checking" || otaState === "running",
          text: updateState === "error" ? t("common.retry") : t("maint.checkUpdateBtn"),
          onClick: async () => {
            updateState = "checking";
            updateErrorCode = "";
            ctx.rerender();
            const res = await Api.rpcRead("maintenance.check_update", {});
            if (res.ok && res.data) {
              updateErrorCode = "";
              updateData = res.data;
              updateState = res.data.status === "update_available" ? "update_available" : "up_to_date";
              manualRecheckAt = updateState === "update_available" ? Date.now() : 0;
            } else if (res.error === "offline") {
              updateState = "offline";
            } else {
              updateState = "error";
              updateErrorCode = res.error || "";
            }
            ctx.rerender();
          },
        }),
      ]),
      updateStatusNode,
    ]);

    const entries = (changelogCache && Array.isArray(changelogCache.entries)) ? changelogCache.entries.slice(0, 3) : [];
    const changelogPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.changelogTitle") }),
      ]),
      entries.length === 0
        ? el("div", { className: "field-hint", text: t("maint.changelogEmpty") })
        : el("div", { className: "list-rows" }, entries.map((entry) => {
            const bullets = en ? (entry.en || entry.zh || []) : (entry.zh || entry.en || []);
            return el("div", { className: "list-row", style: "flex-direction:column;align-items:flex-start;gap:6px" }, [
              el("div", { className: "btn-row" }, [
                el("span", { className: "pill accent num-tabular", text: entry.version }),
                el("span", { className: "field-hint mono", text: entry.date || "" }),
              ]),
              el("ul", { style: "margin:0;padding-left:18px;color:var(--text-secondary)" }, bullets.slice(0, 5).map((b) => el("li", { text: b }))),
            ]);
          })),
    ]);
    rootEl.appendChild(el("div", { className: "grid-2" }, [updatePanel, changelogPanel]));

    // 3. Official Entrypoint Takeover (web_mode) & On-Device Screen Mode (ui_mode)
    const entryPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.entryTitle") }),
        el("span", { className: `pill ${m.web_takeover_active ? "ok" : "warn"}`, text: `${m.web_host || "pinn.lan"}:${m.web_port || 8443}` }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row", style: "flex-wrap:wrap" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("maint.webMode") }),
            el("span", { className: "row-desc", text: t("maint.webModeDesc") + " " + t("maint.restoreHint") }),
          ]),
          segmentedControl({
            value: m.web_mode || "pinn",
            options: [
              { value: "pinn", label: t("maint.modePinn") },
              { value: "stock_once", label: t("maint.modeStockOnce") },
              { value: "stock", label: t("maint.modeStock") },
            ],
            onChange: (mode, control) => {
              const current = m.web_mode || "pinn";
              if (mode === current) return;
              const apply = async () => {
                const res = await Api.rpcMutate("maintenance.set_web_mode", { web_mode: mode, confirm: true });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              };
              if (mode === "pinn") return apply();
              control.selectValue(current);
              const returnUrl = "http://" + (window.location.hostname || "pinn.lan") + ":8080";
              confirmModal({
                title: t("maint.webMode"),
                bodyEl: el("div", { className: "stock-warning" }, [
                  el("p", { text: t("maint.webConfirm") }),
                  el("strong", { text: t("maint.returnPinn", { returnUrl }) }),
                ]),
                onConfirm: apply,
              });
            },
          }),
        ]),
        el("div", { className: "list-row", style: "flex-wrap:wrap" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("maint.uiMode") }),
            el("span", { className: "row-desc", text: t("maint.uiModeDesc") + " " + t("maint.restoreHint") }),
          ]),
          segmentedControl({
            value: m.ui_mode || "pinn",
            options: [
              { value: "pinn", label: t("maint.modePinn") },
              { value: "stock_once", label: t("maint.modeStockOnce") },
              { value: "stock", label: t("maint.modeStock") },
            ],
            onChange: (mode, control) => {
              const current = m.ui_mode || "pinn";
              if (mode === current) return;
              const apply = async () => {
                const res = await Api.rpcMutate("maintenance.set_ui_mode", { ui_mode: mode, confirm: true });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              };
              if (mode === "pinn") return apply();
              control.selectValue(current);
              confirmModal({
                title: t("maint.uiMode"),
                message: t("maint.uiConfirm"),
                onConfirm: apply,
              });
            },
          }),
        ]),
      ]),
    ]);
    rootEl.appendChild(entryPanel);

    // 4. Dual-Slot Read-Only Status + Doctor 7/7 (ZERO Auto-Commit Button!) & Diagnostics
    const barrierSynced = Boolean(m.barrier && m.barrier.synced);

    const docRows = evaluateDoctorRows(doctorResult, t);
    const coreRows = docRows.filter((r) => !r.advisory);
    const docPassCount = coreRows.filter((r) => r.ok).length;

    const slotPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.slotsTitle") }),
        el("button", {
          type: "button",
          className: "btn btn-compact",
          text: t("maint.doctorBtn"),
          onClick: async () => {
            const res = await Api.rpcRead("doctor", {});
            // Preserve res.data even on HTTP 400 (doctor_check_failed) so per-check failures render honestly
            if (res && res.data && typeof res.data.checks === "object") {
              doctorResult = res.data;
            } else {
              doctorResult = { healthy: false, checks: null };
            }
            const healthy = doctorHealthy(doctorResult);
            toast(healthy ? t("maint.doctorPass") : I18n.errText(res && res.error ? res.error : "doctor_check_failed"), healthy ? "ok" : "warn");
            ctx.rerender();
          },
        }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("maint.slotCurrent") }),
          el("span", { className: "row-value", text: `Slot ${m.current_slot || "—"}` }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("maint.slotProtected") }),
          el("span", { className: "row-value", text: `Slot ${m.protected_slot || "—"}` }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("maint.slotTrial") }),
          el("span", { className: `pill num-tabular ${m.trial_boot ? "warn" : "ok"}`, text: m.trial_boot ? `Trial · ${m.failed_attempts ?? 0}/${m.max_attempts ?? 7}` : "Committed" }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("maint.slotBarrier") }),
          el("span", { className: `pill ${barrierSynced ? "ok" : "warn"}`, text: barrierSynced ? "Synced" : "Pending" }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("maint.slotRescue") }),
          el("span", { className: `pill ${m.rescue_active ? "ok" : "warn"}`, text: m.rescue_active ? ":2222 Active" : "Inactive" }),
        ]),
      ]),
      doctorResult
        ? el("div", { style: "display:flex;flex-direction:column;gap:8px" }, [
            el("div", { className: `notice ${doctorHealthy(doctorResult) ? "ok" : "warn"}` }, [
              el("span", { text: `${doctorHealthy(doctorResult) ? t("maint.doctorPass") : t("maint.doctorFail")} (${docPassCount}/${coreRows.length || 7})` }),
            ]),
            docRows.length > 0
              ? el("div", { className: "btn-row" }, docRows.map((r) =>
                  el("span", { className: `pill ${r.ok ? "ok" : "danger"}` }, [
                    el("span", { className: `status-dot ${r.ok ? "ok" : "danger"}` }),
                    el("span", { text: r.label }),
                  ])
                ))
              : null,
          ])
        : null,
      el("div", { className: "field-hint", text: t("maint.slotNoAutoCommit") }),
    ]);

    async function runDiag(level) {
      if (diagBusy) return;
      diagBusy = level;
      ctx.rerender();
      try {
        const res = level === "l2_delete"
          ? await Api.rpcRead("maintenance.export_diag", { level: "l2_delete", diag_id: archive.diag_id })
          : level === "l2"
            ? await Api.rpcRead("maintenance.export_diag", { level: "l2" })
            : await Api.rpcRead("maintenance.export_diag", { level: "l1" });
        if (!res.ok) return toast(I18n.errText(res.error), "danger");
        if (level === "l2_delete") archive = null;
        else if (level === "l2") {
          archive = res.data;
          diagL1Result = archive.l1;
        } else diagL1Result = res.data;
      } finally {
        diagBusy = "";
        ctx.rerender();
      }
    }

    const diagButton = (level, key) => el("button", {
      type: "button", className: level === "l2" ? "btn btn-primary" : "btn",
      disabled: Boolean(diagBusy), text: t(diagBusy === level ? "common.loading" : key),
      onClick: () => runDiag(level),
    });
    const pill = (key, warn) => el("span", { className: warn ? "pill warn" : "pill ok", text: t(key) });
    const { ramdump, thermal_throttle: thermal, web_status: web } = diagL1Result || {};
    const snapshotJson = diagL1Result && JSON.stringify(diagL1Result, null, 2);
    const diagPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.diagTitle") }),
      ]),
      el("p", { className: "panel-sub", text: t("maint.diagNote") }),
      el("div", { className: "btn-row" }, [
        diagButton("l1", "maint.diagL1Btn"), diagButton("l2", "maint.diagL2Btn"),
      ]),
      diagL1Result && el("div", { className: "btn-row" }, [
        ramdump && pill(ramdump.present ? "maint.dump" : "maint.noDump", ramdump.present),
        thermal && (thermal.pa_nr_cur < 0 && thermal.modem_pa_cur < 0
          ? pill("maint.thermalUnknown", true)
          : pill(thermal.throttled ? "maint.hot" : "maint.cool", thermal.throttled)),
        web && pill(web.web_takeover_active ? "maint.taken" : "maint.notTaken", !web.web_takeover_active),
      ]),
      diagL1Result && el("details", {}, [
        el("summary", { text: t("maint.details") }),
        el("pre", { className: "mono", style: "overflow:auto;max-height:180px;font-size:12px",
          text: snapshotJson }),
      ]),
      diagL1Result && el("div", { className: "btn-row" }, [
        el("button", { type: "button", className: "btn", onClick: () => copyText(snapshotJson) },
          [Icons.svgIcon("copy", "icon-sm"), el("span", { text: t("maint.diagCopyBtn") })]),
      ]),
      archive && el("div", { style: "overflow-wrap:anywhere" }, [
        el("p", { text: archive.filename + " · " + I18n.fmtBytes(archive.size_bytes) }),
        el("code", { className: "mono", text: "SHA-256 " + archive.sha256 }),
        el("p", { className: "field-hint", text: t("maint.ttl") }),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button", className: "btn", disabled: Boolean(diagBusy), text: t("maint.download"),
            onClick: async () => {
              const { diag_id, filename } = archive;
              const dl = await Api.downloadDiagArchive(diag_id);
              if (!dl.ok) return toast(I18n.errText(dl.error || "diag_not_ready"), "warn");
              const url = URL.createObjectURL(dl.blob);
              const a = el("a", { href: url, download: filename });
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 5000);
            },
          }),
          diagButton("l2_delete", "maint.cleanup"),
        ]),
      ]),
      el("p", { className: "field-hint", text: t("maint.diagFeedbackHint") }),
      el("div", { className: "btn-row" }, [
        el("button", { type: "button", className: "btn", onClick: openFeedbackModal },
          [Icons.svgIcon("message", "icon-sm"), el("span", { text: t("maint.diagFeedbackBtn") })]),
      ]),
    ]);
    rootEl.appendChild(el("div", { className: "grid-2" }, [slotPanel, diagPanel]));

    // 5. Web Password & HTTPS Local Root CA
    const curPwInp = el("input", { type: "password", className: "input", autocomplete: "current-password" });
    const newPwInp = el("input", { type: "password", className: "input", autocomplete: "new-password" });

    const isHttps = window.location.protocol === "https:";
    const secPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.securityTitle") }),
        el("span", { className: isHttps ? "pill ok" : "pill", text: isHttps ? "HTTPS" : "HTTP" }),
      ]),
      el("div", { className: "form-grid" }, [
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("maint.curPass") }), curPwInp]),
        el("label", { className: "field" }, [el("span", { className: "field-label", text: t("maint.newPass") }), newPwInp]),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: t("maint.changePassBtn"),
          onClick: async () => {
            const res = await Api.changePassword({ current_password: curPwInp.value, new_password: newPwInp.value });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            if (res.ok) {
              curPwInp.value = "";
              newPwInp.value = "";
              ctx.rerender();
            }
          },
        }),
        apiState.hasCustomPassword
          ? el("button", {
              type: "button",
              className: "btn",
              text: t("maint.resetRootPassBtn"),
              onClick: async () => {
                const res = await Api.changePassword({ current_password: curPwInp.value, reset_to_root: true });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                if (res.ok) {
                  curPwInp.value = "";
                  ctx.rerender();
                }
              },
            })
          : null,
      ]),
      el("div", { style: "padding-top:8px;border-top:1px solid var(--surface-divider);display:flex;flex-direction:column;gap:10px" }, [
        el("div", { className: "row-desc", text: t("maint.caDesc") }),
        el("div", { className: "btn-row" }, [
          apiState.recommendedOrigin?.startsWith("https://") && apiState.recommendedOrigin !== window.location.origin
            ? el("a", { className: "btn btn-compact", href: apiState.recommendedOrigin, text: t("maint.openHttps") })
            : null,
          el("a", { className: "btn btn-compact", href: "/api/v1/ca/cert", download: "pinn-root-ca.crt" }, [
            Icons.svgIcon("download", "icon-sm"),
            el("span", { text: t("maint.caCertBtn") }),
          ]),
          el("a", { className: "btn btn-compact", href: "/api/v1/ca/mobileconfig", download: "pinn-ca.mobileconfig" }, [
            Icons.svgIcon("download", "icon-sm"),
            el("span", { text: t("maint.caProfileBtn") }),
          ]),
          el("button", {
            type: "button",
            className: "btn btn-compact",
            text: t("maint.caGuideBtn"),
            onClick: () => openCaTrustGuide(apiState.caSha256),
          }),
        ]),
      ]),
    ]);
    rootEl.appendChild(secPanel);

    // 6. Reset PINN Enhancements (2-Column Confirm) & Mode A Switch Back to Protected Stock Slot P
    const dangerPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("maint.dangerTitle") }),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn",
          text: t("maint.resetPrefsBtn"),
          onClick: () => {
            const compareEl = el("div", { className: "reset-compare" }, [
              el("div", { className: "reset-col" }, [
                el("h4", { text: t("maint.resetWillTitle") }),
                el("ul", {}, t("maint.resetWillItems").split("|").map((s) => el("li", { text: s }))),
              ]),
              el("div", { className: "reset-col" }, [
                el("h4", { text: t("maint.resetKeepTitle") }),
                el("ul", {}, t("maint.resetKeepItems").split("|").map((s) => el("li", { text: s }))),
              ]),
            ]);
            confirmModal({
              title: t("maint.resetPrefsBtn"),
              bodyEl: compareEl,
              confirmLabel: t("maint.resetPrefsBtn"),
              danger: true,
              onConfirm: async () => {
                const res = await Api.rpcMutate("maintenance.reset_pinn_prefs", { confirm: true });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              },
            });
          },
        }),
        el("button", {
          type: "button",
          className: "btn btn-danger",
          text: t("maint.switchProtectedBtn"),
          onClick: () => {
            window.PinnUI.openModal({
              title: t("maint.switchProtectedBtn"),
              body: el("p", { style: "margin:0;color:var(--text-secondary)", text: t("maint.switchProtectedDesc") }),
              actions: [
                el("button", { type: "button", className: "btn", text: t("common.cancel"), onClick: window.PinnUI.closeModal }),
                el("button", {
                  type: "button",
                  className: "btn",
                  text: t("maint.switchOnly"),
                  onClick: async () => {
                    const res = await Api.rpcMutate("maintenance.switch_to_protected", { confirm: true, reboot: false });
                    toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                    window.PinnUI.closeModal();
                    ctx.rerender();
                  },
                }),
                el("button", {
                  type: "button",
                  className: "btn btn-danger",
                  text: t("maint.switchAndReboot"),
                  onClick: async () => {
                    const res = await Api.rpcMutate("maintenance.switch_to_protected", { confirm: true, reboot: true });
                    toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                    window.PinnUI.closeModal();
                    ctx.rerender();
                  },
                }),
              ],
            });
          },
        }),
      ]),
    ]);
    rootEl.appendChild(dangerPanel);
  }

  return { render, evaluateDoctorRows, doctorHealthy, stopOtaPoll, resetState };
});
