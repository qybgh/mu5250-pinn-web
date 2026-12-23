// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Main Application Shell, Router & Auth Gate
 *
 * 9 Routes:
 *   Core (6): #overview, #cellular, #network, #wifi, #clients, #messages
 *   System (3): #device, #theme, #maintenance
 * Zero perpetual RAF loops; visibility-aware snapshot refresh (paused when hidden).
 */
(function () {
  "use strict";

  const Optics = window.PinnOptics;
  const I18n = window.PinnI18n;
  const Icons = window.PinnIcons;
  const Api = window.PinnApi;
  const UI = window.PinnUI;
  const Pages = window.PinnPages || {};

  const ROUTES = [
    { id: "overview", group: "core", icon: "grid", labelKey: "nav.overview" },
    { id: "cellular", group: "core", icon: "signal", labelKey: "nav.cellular" },
    { id: "network", group: "core", icon: "bolt", labelKey: "nav.network" },
    { id: "wifi", group: "core", icon: "wifi", labelKey: "nav.wifi" },
    { id: "clients", group: "core", icon: "devices", labelKey: "nav.clients" },
    { id: "messages", group: "core", icon: "message", labelKey: "nav.messages" },
    { id: "device", group: "system", icon: "sliders", labelKey: "nav.device" },
    { id: "theme", group: "system", icon: "palette", labelKey: "nav.theme" },
    { id: "maintenance", group: "system", icon: "wrench", labelKey: "nav.maintenance" },
  ];

  const VALID_IDS = new Set(ROUTES.map((r) => r.id));

  let activeRoute = "overview";
  let drawerOpen = false;
  let refreshTimer = null;
  let lastActivityTs = Date.now();
  let mountedShell = null;
  let renderedSignature = null;
  let backdropSyncRafId = 0;

  function scheduleFirstFrameBackdropSync() {
    const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : window.requestAnimationFrame;
    if (typeof raf !== "function") return;
    const caf = typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : window.cancelAnimationFrame;
    if (backdropSyncRafId && typeof caf === "function") {
      caf(backdropSyncRafId);
    }
    let handle = 0;
    handle = raf(() => {
      if (backdropSyncRafId === handle) backdropSyncRafId = 0;
      Optics.paintBackdrop?.();
    });
    backdropSyncRafId = handle || 0;
  }

  function parseRouteFromHash() {
    const raw = (window.location.hash || "").replace(/^#\/?/, "").split("?")[0].trim();
    return VALID_IDS.has(raw) ? raw : "overview";
  }

  function navigate(routeId) {
    if (!VALID_IDS.has(routeId)) routeId = "overview";
    drawerOpen = false;
    if (window.location.hash !== `#${routeId}`) {
      window.location.hash = `#${routeId}`;
    } else {
      activeRoute = routeId;
      render();
    }
  }

  function renderLoginView(rootEl, state) {
    const { el } = UI;
    const t = I18n.t;
    const opt = Optics.getState();

    const pwInput = el("input", {
      type: "password",
      className: "input",
      placeholder: t("auth.passwordPlaceholder"),
      autocomplete: "current-password",
      required: true,
    });
    const errBox = el("div", { className: "notice danger", style: "display:none" });
    const submitBtn = el("button", { type: "submit", className: "btn btn-primary", style: "width:100%", text: t("auth.submit") });

    const form = el("form", {
      style: "display:flex;flex-direction:column;gap:14px",
      onSubmit: async (ev) => {
        ev.preventDefault();
        errBox.style.display = "none";
        submitBtn.disabled = true;
        const res = await Api.login(pwInput.value);
        submitBtn.disabled = false;
        if (!res.ok) {
          if (res.status === 429) {
            errBox.textContent = t("auth.errRateLimited", { sec: res.retryAfterSec || 60 });
          } else if (res.status === 401) {
            errBox.textContent = t("auth.errInvalid");
          } else {
            errBox.textContent = t("auth.errNetwork");
          }
          errBox.style.display = "flex";
          pwInput.focus();
          return;
        }
        pwInput.value = "";
        render();
      },
    }, [
      el("label", { className: "field" }, [
        el("span", { className: "field-label", text: t("auth.passwordLabel") }),
        pwInput,
        state.mockMode ? el("span", { className: "field-hint mono", text: t("auth.demoHint") }) : null,
      ]),
      errBox,
      submitBtn,
    ]);

    const card = el("div", { className: "login-card optic optic-dialog optic-interactive" }, [
      el("div", { className: "login-brand" }, [
        el("div", { className: "pinn-emblem-badge" }, Icons.emblemSvg(44)),
        el("h1", { className: "login-title", text: t("auth.title") }),
        el("p", { className: "login-sub", text: t("auth.subtitle") }),
      ]),
      form,
      el("div", { className: "btn-row", style: "justify-content:center;padding-top:4px" }, [
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-icon",
          "aria-label": t("common.toggleTheme"),
          onClick: () => {
            Optics.setPrefs({ polarity: opt.effectivePolarity === "dark" ? "light" : "dark" });
            render();
          },
        }, Icons.svgIcon(opt.effectivePolarity === "dark" ? "sun" : "moon")),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-compact",
          text: I18n.isEn() ? "中文" : "EN",
          onClick: () => {
            const next = I18n.isEn() ? "zh-CN" : "en";
            I18n.setLang(next);
            Optics.setPrefs({ lang: next });
            render();
          },
        }),
      ]),
    ]);

    rootEl.appendChild(el("main", { className: "login-stage" }, card));
    scheduleFirstFrameBackdropSync();
  }

  let wasAuthenticated = false;
  let noticeId = "";
  let dismissNotice;
  let reconcileTimer;
  let checking = false;

  async function checkPending() {
    if (checking || !Api.getState().unknownWriteOp) return;
    checking = true;
    try {
      const res = await Api.reconcileUnknownWrite();
      if (!res.ok) return;
      const key = ["confirmed", "failed", "verifying"].includes(res.outcome) ? res.outcome : "notRecorded";
      UI.toast(I18n.t("reconcile." + key, { err: I18n.errText(res.error) }),
        key === "confirmed" ? "ok" : key === "failed" ? "danger" : "warn");
      render();
    } finally {
      checking = false;
    }
  }

  async function syncLatest() {
    if (!await Api.fetchSnapshot(true)) UI.toast(I18n.t("banner.offline.title"), "warn");
    render();
  }

  function pendingDescription(op) {
    return I18n.t(op.cmd.startsWith("wifi.") ? "banner.unknownWrite.wifi" : "banner.unknownWrite.desc");
  }

  function scheduleChecks() {
    clearInterval(reconcileTimer);
    const state = Api.getState();
    if (!document.hidden && state.authenticated && state.unknownWriteOp)
      reconcileTimer = setInterval(checkPending, 2000);
  }

  function trackNotice(state) {
    const signedOut = wasAuthenticated && !state.authenticated;
    wasAuthenticated = state.authenticated;
    if (signedOut) {
      clearInterval(reconcileTimer);
      noticeId = "";
      dismissNotice = null;
      render();
      return;
    }
    const op = state.unknownWriteOp;
    const id = state.authenticated ? op?.opId || (state.conflictActive ? "conflict" : "") : "";
    if (id === noticeId) return;
    noticeId = id;
    scheduleChecks();
    dismissNotice?.();
    dismissNotice = null;
    if (!id) return;
    // Let the initiating action finish closing its own dialog first.
    setTimeout(() => {
      if (noticeId !== id) return;
      render();
      const { el } = UI;
      const t = I18n.t;
      dismissNotice = UI.openModal({
        title: t(op ? "banner.unknownWrite.title" : "banner.conflict.title"),
        body: el("p", { text: op ? pendingDescription(op) : t("banner.conflict.desc") }),
        actions: [
          el("button", { type: "button", className: "btn", text: t("common.later"), onClick: UI.closeModal }),
          el("button", { type: "button", className: "btn btn-primary",
            text: t(op ? "banner.unknownWrite.btn" : "common.syncNow"),
            onClick: op ? checkPending : syncLatest }),
        ],
      });
    }, 0);
  }

  function renderBanners(state) {
    const { el } = UI;
    const t = I18n.t;
    const banners = [];
    const m = (state.snapshot && state.snapshot.maintenance) || {};

    if (state.conflictActive) {
      banners.push(el("div", { className: "notice warn" }, [
        el("div", {}, [
          el("strong", { text: t("banner.conflict.title") }),
          el("div", { text: t("banner.conflict.desc") }),
        ]),
        el("button", {
          type: "button",
          className: "btn btn-primary btn-compact",
          text: t("common.syncNow"),
          onClick: syncLatest,
        }),
      ]));
    }

    if (state.unknownWriteOp) {
      banners.push(el("div", { className: "notice danger" }, [
        el("div", {}, [
          el("strong", { text: t("banner.unknownWrite.title") }),
          el("div", { text: pendingDescription(state.unknownWriteOp) }),
        ]),
        el("button", {
          type: "button",
          className: "btn btn-primary btn-compact",
          text: t("banner.unknownWrite.btn"),
          onClick: checkPending,
        }),
      ]));
    } else if (state.offlineActive) {
      banners.push(el("div", { className: "notice danger" }, [
        el("div", {}, [
          el("strong", { text: t("banner.offline.title") }),
          el("div", { text: t("banner.offline.desc") }),
        ]),
        el("button", {
          type: "button",
          className: "btn btn-compact",
          text: t("common.retry"),
          onClick: async () => {
            await Api.fetchSnapshot(true);
            render();
          },
        }),
      ]));
    }

    if (m.web_mode && m.web_mode !== "pinn") {
      banners.push(el("div", { className: "notice accent" }, [
        el("div", {}, [
          el("strong", { text: t("banner.stockWeb.title") }),
          el("div", { text: t("banner.stockWeb.desc") }),
        ]),
        el("a", { href: "#maintenance", className: "btn btn-compact", text: t("nav.maintenance") }),
      ]));
    }

    if (!banners.length) return null;
    return el("div", { className: "banner-stack" }, banners);
  }

  function renderAppShell(rootEl, state) {
    const { el } = UI;
    const t = I18n.t;
    const opt = Optics.getState();
    const messagesBadge = el("span", { className: "nav-badge" });
    const clientsBadge = el("span", { className: "nav-badge" });
    const versionPill = el("span", { className: "brand-ver-pill num-tabular" });
    const sidebarDot = el("span", { className: "status-dot" });
    const slotLabel = el("span", { className: "num-tabular" });
    const topbarDot = el("span", { className: "status-dot" });
    const diagnosisLabel = el("span");
    const statusPill = el("span", { className: "pill topbar-status-pill" }, [topbarDot, diagnosisLabel]);

    function updateShell(next) {
      const m = next.snapshot?.maintenance || {};
      const ov = next.snapshot?.overview || {};
      const msg = next.snapshot?.messages || {};
      const { level, headline } = I18n.localizeDiagnosis(ov.diagnosis, ov);
      const version = m.release_version ? m.release_version.split("+")[0] : "";
      function updateText(node, text) {
        if (node.textContent !== text) node.textContent = text;
      }
      updateText(versionPill, version);
      versionPill.hidden = !version;
      updateText(messagesBadge, msg.nv_unread > 0 ? String(msg.nv_unread) : "");
      messagesBadge.hidden = !(msg.nv_unread > 0);
      messagesBadge.className = `nav-badge${msg.high_water_warn ? " warn" : ""}`;
      updateText(clientsBadge, ov.clients_online > 0 ? String(ov.clients_online) : "");
      clientsBadge.hidden = !(ov.clients_online > 0);
      sidebarDot.className = `status-dot ${next.offlineActive ? "danger" : level}`;
      updateText(slotLabel, t(m.trial_boot ? "common.slotTrial" : "common.slotLabel", { slot: m.current_slot || "—" }));
      statusPill.className = `pill topbar-status-pill ${level}`;
      topbarDot.className = `status-dot ${level}`;
      updateText(diagnosisLabel, headline);
    }
    updateShell(state);

    const buildNavGroup = (groupId, groupLabel) => el("div", { className: "nav-group" }, [
      el("div", { className: "nav-group-label", text: groupLabel }),
      ...ROUTES.filter((r) => r.group === groupId).map((r) => {
        const badge = r.id === "messages" ? messagesBadge : r.id === "clients" ? clientsBadge : null;
        return el("a", {
          href: `#${r.id}`,
          className: `nav-item${activeRoute === r.id ? " active" : ""}`,
          "aria-current": activeRoute === r.id ? "page" : null,
          onClick: (ev) => {
            ev.preventDefault();
            navigate(r.id);
          },
        }, [Icons.svgIcon(r.icon), el("span", { text: t(r.labelKey) }), badge]);
      }),
    ]);

    const sidebar = el("aside", { className: `sidebar optic optic-sidebar${drawerOpen ? " open" : ""}`, "aria-label": "Navigation" }, [
      el("div", { className: "sidebar-brand" }, [
        el("div", { className: "pinn-emblem-badge" }, Icons.emblemSvg(28)),
        el("div", { className: "brand-meta" }, [
          el("div", { className: "brand-wordmark" }, [
            el("span", { text: t("app.short") }),
            versionPill,
          ]),
          state.mockMode
            ? el("span", { className: "brand-sub", text: t("common.mockBadge") })
            : el("span", { className: "brand-sub", text: t("app.name") }),
        ]),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-icon sidebar-close-btn",
          "aria-label": t("common.close"),
          onClick: () => {
            drawerOpen = false;
            render();
          },
        }, Icons.svgIcon("close")),
      ]),
      el("nav", { className: "sidebar-nav" }, [
        buildNavGroup("core", t("nav.group.core")),
        buildNavGroup("system", t("nav.group.system")),
      ]),
      el("div", { className: "sidebar-footer" }, [
        el("div", { className: "sidebar-status" }, [
          el("div", { className: "sidebar-status-left" }, [
            sidebarDot,
            slotLabel,
          ]),
          el("button", {
            type: "button",
            className: "btn btn-ghost btn-icon",
            "aria-label": t("common.logout"),
            title: t("common.logout"),
            onClick: async () => {
              await Api.logout();
              render();
            },
          }, Icons.svgIcon("logout", "icon-sm")),
        ]),
      ]),
    ]);

    const drawerBackdrop = el("div", {
      className: `drawer-backdrop${drawerOpen ? " open" : ""}`,
      onClick: () => {
        drawerOpen = false;
        render();
      },
    });

    const curRouteObj = ROUTES.find((r) => r.id === activeRoute) || ROUTES[0];
    function refreshLabel() {
      const { lastSnapshotAt } = Api.getState();
      const seconds = Math.floor((Date.now() - lastSnapshotAt) / 1000);
      return t("common.manualRefresh") + (lastSnapshotAt ? " · " +
        (seconds < 5 ? t("common.justUpdated") : t("common.updatedAgo", { seconds })) : "");
    }
    const refreshButton = el("button", {
      type: "button", className: "btn btn-ghost btn-icon refresh-button",
      title: refreshLabel(), "aria-label": refreshLabel(),
      disabled: Boolean(state.unknownWriteOp),
      onMouseenter: updateLabel, onFocus: updateLabel,
      onClick: syncLatest,
    }, Icons.svgIcon("refresh", "icon-sm"));
    function updateLabel() {
      refreshButton.title = refreshLabel();
      refreshButton.setAttribute("aria-label", refreshButton.title);
    }
    const topbar = el("header", { className: "topbar optic optic-topbar optic-interactive" }, [
      el("div", { className: "topbar-left" }, [
        el("button", {
          type: "button",
          className: "menu-btn",
          "aria-label": t("common.menu"),
          onClick: () => {
            drawerOpen = true;
            render();
          },
        }, Icons.svgIcon("menu")),
        el("h1", { className: "topbar-title", text: t(curRouteObj.labelKey) }),
      ]),
      el("div", { className: "topbar-right" }, [
        refreshButton,
        statusPill,
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-icon",
          "aria-label": t("common.toggleTheme"),
          title: t("common.toggleTheme"),
          onClick: () => {
            Optics.setPrefs({ polarity: opt.effectivePolarity === "dark" ? "light" : "dark" });
            render();
          },
        }, Icons.svgIcon(opt.effectivePolarity === "dark" ? "sun" : "moon")),
        el("button", {
          type: "button",
          className: "btn btn-ghost btn-compact",
          "aria-label": t("common.toggleLang"),
          text: I18n.isEn() ? "中文" : "EN",
          onClick: () => {
            const next = I18n.isEn() ? "zh-CN" : "en";
            I18n.setLang(next);
            Optics.setPrefs({ lang: next });
            render();
          },
        }),
      ]),
    ]);

    const pageMount = el("main", { className: "page-content" });
    const route = activeRoute;
    const markDirty = event => {
      if (!event?.target.closest(".usb-panel, .pin-panel")) pageMount.dataset.dirty = "true";
    };
    if (["cellular", "network", "device"].includes(route)) {
      pageMount.addEventListener("input", markDirty);
      pageMount.addEventListener("change", markDirty);
    }
    const rendered = renderPageContent(pageMount, state, route, markDirty);
    const mainCol = el("div", { className: "main-col" }, [topbar, pageMount]);
    rootEl.append(drawerBackdrop, el("div", { className: "app-shell" }, [sidebar, mainCol]));
    document.title = `${t(curRouteObj.labelKey)} · ${t("app.name")}`;
    scheduleFirstFrameBackdropSync();
    requestAnimationFrame(() => Optics.syncSegmentedThumbs(rootEl, { smooth: false }));
    mountedShell = { route, pageMount, markDirty, updateShell, structure: shellStructure(state) };
    return rendered;
  }

  function renderPageContent(pageMount, state, route, markDirty) {
    const { el } = UI;
    const t = I18n.t;
    const banners = renderBanners(state);
    if (banners) pageMount.appendChild(banners);
    const pageMod = Pages[route];
    try {
      if (typeof pageMod?.render !== "function") throw new Error("Missing page: " + route);
      pageMod.render(pageMount, {
        snapshot: state.snapshot,
        apiState: state,
        rerender: render,
        markDirty,
        refreshPower: () => refreshPage(route, true),
        navigate,
      });
    } catch (err) {
      UI.clear(pageMount);
      if (banners) pageMount.appendChild(banners);
      const action = (key, onClick) => el("button", {
        type: "button", className: "btn", text: t("errBoundary." + key), onClick,
      });
      pageMount.appendChild(el("section", { className: "card", "data-pinn-error-boundary": "page" }, [
        el("h2", { text: t("errBoundary.title") }),
        el("p", { text: t("errBoundary.pageDesc") }),
        el("div", { className: "notice danger", text: errorSummary(err) }),
        el("div", { className: "btn-row" }, [
          action("retry", render),
          route !== "overview" && action("backOverview", () => navigate("overview")),
          action("reload", hardReload),
        ]),
      ]));
      return false;
    }
    return true;
  }

  function cleanSearch(search) {
    const query = (search || "").replace(/^\?/, "").split("&")
      .filter(part => part && !/^_r(?:=|$)/.test(part)).join("&");
    return query ? "?" + query : "";
  }

  function buildHardReloadUrl(loc) {
    const query = cleanSearch(loc.search);
    return loc.pathname + query + (query ? "&" : "?") + "_r=" + Date.now() + (loc.hash || "");
  }

  function hardReload() {
    window.location.replace(buildHardReloadUrl(window.location));
  }

  function errorSummary(err) {
    return String(err && err.message ? err.message : err || "").slice(0, 200);
  }

  function renderFatalFallback(rootEl, err, phase) {
    if (!rootEl || typeof document === "undefined" || typeof document.createElement !== "function") return;
    const zh = /^zh/i.test(window.navigator?.language || "en");
    function label(key, chinese, english) {
      const id = "errBoundary." + key;
      try {
        const value = I18n?.t?.(id);
        if (value && value !== id) return value;
      } catch { /* Translation initialization may itself have failed. */ }
      return zh ? chinese : english;
    }
    const card = document.createElement("section");
    card.setAttribute("data-pinn-error-boundary", "fatal");
    card.setAttribute("style", "position:fixed;inset:10% 6%;overflow:auto;overflow-wrap:anywhere;padding:24px;border-radius:16px;background:#192232;color:white;font:16px/1.6 system-ui;z-index:1000");
    function line(tag, text) {
      const node = document.createElement(tag);
      node.textContent = text;
      card.appendChild(node);
      return node;
    }
    line("h2", phase === "boot"
      ? label("bootTitle", "控制台启动异常", "Console failed to start")
      : label("title", "页面加载异常", "Page failed to render"));
    line("p", label("bootDesc", "前端脚本或缓存可能未同步，请强制刷新。", "Console scripts or cached assets may be out of sync. Please force reload below."));
    line("p", errorSummary(err));
    const button = line("button", label("reload", "强制刷新", "Force Reload"));
    button.setAttribute("style", "background:white;color:#192232;padding:12px 18px;border-radius:10px;font:inherit");
    button.addEventListener("click", hardReload);
    rootEl.textContent = "";
    rootEl.appendChild(card);
  }

  function shellStructure(state) {
    const op = state.unknownWriteOp;
    const webMode = state.snapshot?.maintenance?.web_mode;
    return JSON.stringify([
      state.authenticated, state.mockMode, Boolean(state.conflictActive),
      op?.opId, op?.cmd, Boolean(state.offlineActive), Boolean(state.stale),
      Boolean(webMode && webMode !== "pinn"),
    ]);
  }

  function snapshotSignature(state, structure) {
    try {
      return JSON.stringify([activeRoute, structure, state.rev, state.snapshot]);
    } catch {
      return null;
    }
  }

  function render() {
    const rootEl = document.getElementById("app");
    if (!rootEl) return;
    mountedShell = null;
    renderedSignature = null;
    try {
      UI.clear(rootEl);
      const state = Api.getState();
      if (!state.authenticated) {
        UI.closeModal();
        document.title = I18n.t("app.name");
        renderLoginView(rootEl, state);
      } else {
        const signature = snapshotSignature(state, shellStructure(state));
        if (renderAppShell(rootEl, state)) renderedSignature = signature;
      }
    } catch (err) {
      renderFatalFallback(rootEl, err, "render");
    }
  }

  function canRefresh(route, st) {
    if (document.hidden || st.mutating) return false;
    if (route !== activeRoute || !["overview", "cellular", "network", "clients", "device"].includes(route)) return false;
    if (document.getElementById("modal-root")?.hasChildNodes()) return false;
    if (document.activeElement?.matches("input, select, textarea")) return false;
    return !document.querySelector('.page-content[data-dirty], .usb-panel[data-dirty], .pin-panel[data-dirty], .pin-panel[data-revealed], [aria-busy="true"]');
  }

  let refreshing = false;
  async function refreshPage(route, force) {
    const before = Api.getState();
    if (refreshing || !before.authenticated || before.conflictActive || before.unknownWriteOp ||
        !canRefresh(route, before)) return;
    refreshing = true;
    try {
      await Api.fetchSnapshot(force);
      // Recheck after I/O. The user may have started editing while the GET was in flight.
      const state = Api.getState();
      if (!canRefresh(route, state)) return;
      const rootEl = document.getElementById("app");
      if (!rootEl) return;
      const structure = shellStructure(state);
      const signature = snapshotSignature(state, structure);
      const shell = mountedShell;
      if (!state.authenticated || shell?.route !== route || shell.structure !== structure ||
          rootEl.querySelector(".page-content") !== shell.pageMount) {
        render();
        return;
      }
      if (!force && signature !== null && signature === renderedSignature) return;

      try {
        renderedSignature = null;
        UI.clear(shell.pageMount);
        const rendered = renderPageContent(shell.pageMount, state, route, shell.markDirty);
        shell.updateShell(state);
        if (rendered) renderedSignature = signature;
        requestAnimationFrame(() => Optics.syncSegmentedThumbs(shell.pageMount, { smooth: false }));
      } catch (err) {
        mountedShell = null;
        renderedSignature = null;
        renderFatalFallback(rootEl, err, "render");
      }
    } finally {
      refreshing = false;
    }
  }

  function startActivityRefresh() {
    const markActive = () => { lastActivityTs = Date.now(); };
    for (const event of ["pointerdown", "keydown", "scroll"])
      window.addEventListener(event, markActive, { passive: true });
    function restart() {
      clearInterval(refreshTimer);
      if (document.hidden) return;
      markActive();
      refreshTimer = setInterval(() => {
        if (Date.now() - lastActivityTs <= 30000) refreshPage(activeRoute, false);
      }, 5000);
    }
    document.addEventListener("visibilitychange", restart);
    restart();
  }

  async function boot() {
    try {
      const { protocol, pathname, search, hash } = window.location;
      if (protocol !== "file:") {
        const alias = pathname !== "/index.html" && /^\/[^/]+$/.test(pathname);
        const query = cleanSearch(search);
        if (alias || query !== (search || "")) {
          window.history.replaceState(null, "", (alias ? "/" : pathname) + query + (hash || (alias ? "#overview" : "")));
        }
      }
      if (!Optics || !I18n || !Api) throw new Error("Missing console dependencies");
      Optics.init();
      I18n.setLang(Optics.getState().lang);
      await Api.initFromLocation(window.location.search);
      activeRoute = parseRouteFromHash();

      window.addEventListener("hashchange", () => {
        activeRoute = parseRouteFromHash();
        lastActivityTs = Date.now();
        drawerOpen = false;
        render();
      });

      window.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && drawerOpen) {
          drawerOpen = false;
          render();
        }
      });

      if (!Icons || !UI) throw new Error("Missing UI dependencies");
      let bootWaitTimer = null;
      let bootLoadingEl = null;
      const bootRoot = document.getElementById?.("app");
      if (bootRoot && typeof setTimeout === "function") {
        bootWaitTimer = setTimeout(() => {
          bootWaitTimer = null;
          if (!bootRoot || bootLoadingEl) return;
          bootLoadingEl = UI.el("div", {
            className: "pinn-boot-loading",
            role: "status",
            "aria-live": "polite",
            "data-pinn-boot-loading": "true",
          }, [
            UI.el("span", { className: "pinn-boot-spinner", "aria-hidden": "true" }),
          ]);
          bootRoot.appendChild(bootLoadingEl);
        }, 120);
      }
      try {
        await Api.bootstrapAuth();
      } finally {
        if (bootWaitTimer !== null && typeof clearTimeout === "function") {
          clearTimeout(bootWaitTimer);
          bootWaitTimer = null;
        }
        if (bootLoadingEl) {
          bootLoadingEl.remove?.();
          bootLoadingEl = null;
        }
      }
      wasAuthenticated = Api.getState().authenticated;
      render();
      Api.subscribe(trackNotice);
      document.addEventListener("visibilitychange", scheduleChecks);
      startActivityRefresh();
    } catch (err) {
      renderFatalFallback(document.getElementById?.("app"), err, "boot");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
