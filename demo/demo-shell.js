// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Static Interactive Demo — Enhancement Shell
 * Loaded only in static demo dist/index.html (after js/api.js, before js/app.js).
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  // 1. Force offline mock mode & hard-block any accidental real /api/v1/* network fallback
  window.__PINN_MOCK__ = true;
  if (typeof window.fetch === "function") {
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      let pathname = "";
      try {
        const raw =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.href
              : (input && input.url) || "";
        pathname = new URL(raw, window.location.href).pathname;
      } catch (_err) {
        pathname = "";
      }
      if (/\/api\/v1\//i.test(pathname)) {
        const body = JSON.stringify({
          ok: false,
          error: "demo_mock_unavailable",
          message: "Offline demo simulator is required; live /api/v1/* network calls are disabled.",
        });
        if (typeof Response === "function") {
          return Promise.resolve(
            new Response(body, {
              status: 503,
              headers: { "Content-Type": "application/json; charset=utf-8" },
            })
          );
        }
        return Promise.reject(new Error("demo_mock_unavailable"));
      }
      return origFetch(input, init);
    };
  }

  // 2. Subpath trailing-slash safety guard:
  // Prevent app.js (/^\/[^/]+$/) from mistaking a single-segment subpath (e.g. /repo-name)
  // without trailing slash for an alias route and rewriting pathname to "/".
  try {
    const loc = window.location;
    if (loc.protocol !== "file:" && /^\/[^/.]+$/.test(loc.pathname)) {
      window.history.replaceState(
        null,
        "",
        loc.pathname + "/" + (loc.search || "") + (loc.hash || "")
      );
    }
  } catch (_err) {
    // Ignore history errors in restricted sandboxes
  }

  // Resolve base prefix injected on script[data-pinn-base]
  const currentScript =
    document.currentScript || document.querySelector("script[data-pinn-base]");
  const rawBase = (currentScript && currentScript.getAttribute("data-pinn-base")) || "./";
  const BASE_PREFIX = rawBase.endsWith("/") ? rawBase : rawBase + "/";

  const WELCOMED_KEY = "pinn.demo.welcomed";
  const REPO_URL = "https://github.com/qybgh/mu5250-pinn-web";
  const GITHUB_PROFILE_URL = "https://github.com/qybgh";
  const SVG_NS = "http://www.w3.org/2000/svg";

  // 3. Default passwordless direct entry while preserving explicit ?authed=0 & real logout/login
  if (window.PinnApi && typeof window.PinnApi.initFromLocation === "function") {
    const origInit = window.PinnApi.initFromLocation.bind(window.PinnApi);
    window.PinnApi.initFromLocation = function (searchStr) {
      const raw =
        typeof searchStr === "string" ? searchStr : window.location.search || "";
      const params = new URLSearchParams(raw);
      if (!params.has("authed")) {
        params.set("authed", "1");
      }
      const qs = params.toString();
      return origInit(qs ? "?" + qs : "");
    };
  }

  const SCENARIOS = [
    { id: "default", zh: "5G-A (默认)", en: "5G-A (Default)" },
    { id: "5g_plus", zh: "5G+ (SA)", en: "5G+ (SA)" },
    { id: "lte_plus", zh: "4G+ (LTE-A)", en: "4G+ (LTE-A)" },
    { id: "endc_dual", zh: "EN-DC 双连接", en: "EN-DC Dual" },
    { id: "weak_signal", zh: "弱网信号", en: "Weak Signal" },
    { id: "sms_full", zh: "满箱短信预警", en: "SMS Full Warning" },
    { id: "no_sim", zh: "无 SIM 卡", en: "No SIM" },
    { id: "stock_web", zh: "原厂 Web 提示", en: "Stock Web Notice" },
    { id: "conflict", zh: "并发冲突 (409)", en: "Conflict (409)" },
    { id: "offline", zh: "连接断开态", en: "Offline State" },
  ];

  const SCENARIO_IDS = new Set(SCENARIOS.map((s) => s.id));

  const COPY = {
    "zh-CN": {
      badge: "静态互动演示 · 合成脱敏数据",
      scenarioLabel: "演示场景",
      scenarioAria: "切换演示场景",
      screenStudio: "320×480 小屏工坊",
      screenStudioSub: "1:1 实时光学仿真",
      studioBtn: "小屏工坊",
      download: "安装器下载",
      aboutBtn: "关于与交流",
      repoLink: "前端开源仓库",
      trademarkLink: "品牌与商标声明",
      modalTitle: "OpenWrt-PINN 互动体验站",
      modalLead:
        "本站运行于全本地浏览器沙盒，所有指标、配置读写与诊断状态均由合成脱敏模拟引擎实时驱动，零后端依赖、零真实设备隐私数据。",
      modalTip1:
        "可在页面底部演示栏一键切换 10 种典型蜂窝与系统状态场景；点击左下角退出图标可体验完整登录鉴权（提示密码 pinn-demo）。",
      modalTip2:
        "内置 320×480 机身屏幕 1:1 交互工坊，支持三种光学玻璃材质、五款雕塑壁纸与 RGB565 蓝噪声抖动实时体验。",
      authorLabel: "作者",
      coolapkLabel: "酷安 ID",
      qqGroupLabel: "QQ 交流群 1",
      githubLabel: "GitHub",
      repoRowLabel: "开源仓库",
      copyHint: "点击复制",
      copied: "已复制到剪贴板",
      copyFailed: "复制失败，请手动复制",
      enterBtn: "立即进入体验",
      closeAria: "关闭弹窗",
      demoHttpsNotice: "静态演示模式：当前运行于浏览器本地沙盒，实机环境可切换 HTTPS :8443",
      demoCaNotice: "静态演示模式：已导出合成占位说明文件（非真实设备证书）",
    },
    en: {
      badge: "Interactive Static Demo · Synthetic Redacted Data",
      scenarioLabel: "Scenario",
      scenarioAria: "Switch demo scenario",
      screenStudio: "320×480 Screen Studio",
      screenStudioSub: "1:1 Live Optical Sim",
      studioBtn: "Screen Studio",
      download: "Installer Download",
      aboutBtn: "About & Community",
      repoLink: "Open-Source Repo",
      trademarkLink: "Brand & Trademark",
      modalTitle: "OpenWrt-PINN Interactive Demo",
      modalLead:
        "Running 100% locally in your browser with synthetic redacted telemetry and full offline state simulation—zero backend calls and zero private device data.",
      modalTip1:
        "Switch across 10 cellular and resilience scenarios anytime from the demo footer, or sign out to test authentication (demo password: pinn-demo).",
      modalTip2:
        "Explore the 1:1 320×480 Screen Studio featuring 3 optical materials, 5 sculptural wallpapers, and live RGB565 blue-noise dithering.",
      authorLabel: "Author",
      coolapkLabel: "Coolapk ID",
      qqGroupLabel: "QQ Group 1",
      githubLabel: "GitHub",
      repoRowLabel: "Open-Source Repo",
      copyHint: "Click to copy",
      copied: "Copied to clipboard",
      copyFailed: "Copy failed, please copy manually",
      enterBtn: "Start Exploring",
      closeAria: "Close dialog",
      demoHttpsNotice: "Static Demo: running in local browser sandbox; live devices support HTTPS :8443",
      demoCaNotice: "Static Demo: downloaded synthetic placeholder file (not a real device CA)",
    },
  };

  function isEn() {
    if (window.PinnI18n && typeof window.PinnI18n.isEn === "function") {
      return Boolean(window.PinnI18n.isEn());
    }
    return /^en/i.test(document.documentElement.lang || "");
  }

  function tr(key) {
    const dict = isEn() ? COPY.en : COPY["zh-CN"];
    return dict[key] || key;
  }

  function getActiveScenario() {
    const params = new URLSearchParams(window.location.search || "");
    const raw = params.get("scenario") || "default";
    return SCENARIO_IDS.has(raw) ? raw : "default";
  }

  function markWelcomed() {
    try {
      window.sessionStorage.setItem(WELCOMED_KEY, "1");
    } catch (_err) {
      // Ignore storage restrictions
    }
  }

  function isAlreadyWelcomed() {
    try {
      if (new URLSearchParams(window.location.search || "").get("nowelcome") === "1") {
        return true;
      }
      return window.sessionStorage.getItem(WELCOMED_KEY) === "1";
    } catch (_err) {
      return false;
    }
  }

  function switchScenario(nextScenario) {
    const target = SCENARIO_IDS.has(nextScenario) ? nextScenario : "default";
    markWelcomed();
    const params = new URLSearchParams(window.location.search || "");
    params.delete("_r");
    if (target === "default") {
      params.delete("scenario");
    } else {
      params.set("scenario", target);
    }
    const qs = params.toString();
    const nextUrl =
      window.location.pathname +
      (qs ? "?" + qs : "") +
      (window.location.hash || "");
    const curUrl =
      window.location.pathname +
      (window.location.search || "") +
      (window.location.hash || "");
    if (nextUrl === curUrl) {
      window.location.reload();
    } else {
      window.location.assign(nextUrl);
    }
  }

  function makeSvg(pathData, sizePx) {
    const sz = sizePx || 16;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(sz));
    svg.setAttribute("height", String(sz));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "pinn-demo-icon");
    const p = document.createElementNS(SVG_NS, "path");
    p.setAttribute("d", pathData);
    svg.appendChild(p);
    return svg;
  }

  const ICON_PATHS = {
    download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
    screen: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm3 16h4",
    info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm0-6v-4m0-4h.01",
    code: "m16 18 6-6-6-6M8 6l-6 6 6 6",
    shield: "m12 3 8 3v6c0 4-5 8-8 10-3-2-8-6-8-10V6zm-4 9 3 3 5-6",
    arrow: "M5 12h14m-5-5 5 5-5 5",
    copy: "M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
    close: "m6 6 12 12M6 18 18 6",
  };

  async function copyValue(value) {
    if (window.PinnUI && typeof window.PinnUI.copyText === "function") {
      await window.PinnUI.copyText(value);
      return;
    }
    try {
      await navigator.clipboard.writeText(String(value));
      if (window.PinnUI && typeof window.PinnUI.toast === "function") {
        window.PinnUI.toast(tr("copied"), "ok");
      }
    } catch (_err) {
      if (window.PinnUI && typeof window.PinnUI.toast === "function") {
        window.PinnUI.toast(tr("copyFailed"), "warn");
      }
    }
  }

  function injectStyles() {
    if (document.getElementById("pinn-demo-shell-styles")) return;
    const style = document.createElement("style");
    style.id = "pinn-demo-shell-styles";
    style.textContent = `
      .login-stage {
        flex-direction: column;
        gap: 18px;
      }
      .pinn-demo-icon {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.85;
        stroke-linecap: round;
        stroke-linejoin: round;
        flex-shrink: 0;
      }
      .pinn-demo-sidebar-studio {
        display: flex;
        align-items: center;
        gap: 10px;
        min-height: var(--tap-min, 44px);
        padding: 8px 11px;
        border-radius: var(--radius-md, 14px);
        background: var(--accent-soft);
        border: 1px solid var(--accent-border);
        color: var(--text-primary);
        text-decoration: none;
        width: 100%;
        min-width: 0;
        transition: background var(--dur-fast, 160ms) var(--ease-out, ease),
                    border-color var(--dur-fast, 160ms) var(--ease-out, ease),
                    transform var(--dur-fast, 160ms) var(--ease-spring, ease);
      }
      .pinn-demo-sidebar-studio:hover {
        background: var(--surface-bg-hover);
        border-color: var(--accent);
      }
      .pinn-demo-sidebar-studio:active {
        transform: scale(0.98);
      }
      .pinn-demo-sidebar-icon {
        color: var(--accent-text);
        display: inline-flex;
      }
      .pinn-demo-sidebar-copy {
        display: flex;
        flex-direction: column;
        min-width: 0;
        flex: 1;
        gap: 1px;
      }
      .pinn-demo-sidebar-title {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.25;
        color: var(--text-primary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pinn-demo-sidebar-sub {
        font-size: 11px;
        color: var(--text-secondary);
        line-height: 1.2;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .pinn-demo-footer {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        margin-top: 6px;
        padding: 13px 16px;
        border-radius: var(--radius-lg, 20px);
        background: var(--surface-bg);
        border: 1px solid var(--surface-border);
        box-shadow: var(--surface-shadow);
        -webkit-backdrop-filter: blur(var(--surface-blur, 18px)) saturate(145%);
        backdrop-filter: blur(var(--surface-blur, 18px)) saturate(145%);
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      html[data-reduced-transparency="true"] .pinn-demo-footer {
        background: var(--solid-surface-bg);
        border-color: var(--solid-border);
        -webkit-backdrop-filter: none;
        backdrop-filter: none;
      }
      .pinn-demo-footer.is-login-footer {
        width: min(760px, 100%);
      }
      .pinn-demo-footer-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px 14px;
        flex-wrap: wrap;
        min-width: 0;
      }
      .pinn-demo-badge {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 4px 11px;
        border-radius: var(--radius-pill, 999px);
        background: var(--accent-soft);
        border: 1px solid var(--accent-border);
        color: var(--accent-text);
        font-size: 12px;
        font-weight: 600;
        line-height: 1.35;
        max-width: 100%;
        overflow-wrap: anywhere;
      }
      .pinn-demo-scenario-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        max-width: 100%;
      }
      .pinn-demo-scenario-lbl {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-secondary);
        white-space: nowrap;
      }
      .pinn-demo-select {
        min-height: 38px;
        padding: 6px 11px;
        border-radius: var(--radius-md, 14px);
        background: var(--input-bg);
        border: 1px solid var(--input-border);
        color: var(--text-primary);
        font-family: var(--font-ui);
        font-size: 13px;
        font-weight: 600;
        min-width: 0;
        max-width: 100%;
        cursor: pointer;
      }
      .pinn-demo-select:focus {
        outline: none;
        border-color: var(--accent);
        box-shadow: 0 0 0 3px var(--input-focus-ring);
      }
      .pinn-demo-footer-links {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px 14px;
        padding-top: 9px;
        border-top: 1px solid var(--surface-divider);
        min-width: 0;
      }
      .pinn-demo-link {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-height: 34px;
        padding: 3px 2px;
        border: 0;
        background: transparent;
        color: var(--text-secondary);
        font-family: var(--font-ui);
        font-size: 12.5px;
        font-weight: 500;
        text-decoration: none;
        cursor: pointer;
        max-width: 100%;
        overflow-wrap: anywhere;
        transition: color var(--dur-fast, 160ms) var(--ease-out, ease);
      }
      .pinn-demo-link:hover {
        color: var(--text-primary);
      }
      .pinn-demo-link-accent {
        color: var(--accent-text);
        font-weight: 600;
      }
      #pinn-demo-trademark-link {
        text-decoration: none;
      }
      .pinn-demo-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 90;
        background: rgba(5, 8, 16, 0.62);
        -webkit-backdrop-filter: blur(8px);
        backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .pinn-demo-modal-card {
        width: min(520px, 100%);
        max-height: calc(100vh - 32px);
        padding: 22px 22px 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .pinn-demo-modal-body {
        flex: 1 1 auto;
        min-height: 0;
        /* Leave room for focus rings inside the scrollport. */
        margin: -4px;
        padding: 4px;
        overflow-y: auto;
        overflow-x: hidden;
        display: grid;
        grid-auto-rows: max-content;
        gap: 14px;
      }
      .pinn-demo-modal-card .modal-actions .btn {
        padding-inline: 10px;
        gap: 5px;
        font-size: 13px;
      }
      .pinn-demo-modal-lead {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.55;
        color: var(--text-primary);
      }
      .pinn-demo-modal-tips {
        margin: 0;
        padding-left: 18px;
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 12.5px;
        line-height: 1.5;
        color: var(--text-secondary);
      }
      .pinn-demo-community {
        display: flex;
        flex-direction: column;
        border-radius: var(--radius-md, 14px);
        border: 1px solid var(--surface-border);
        background: var(--surface-subtle);
        padding: 2px 12px;
      }
      .pinn-demo-comm-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 0;
        border-top: 1px solid var(--surface-divider);
        min-height: 42px;
        flex-wrap: wrap;
      }
      .pinn-demo-comm-row:first-child {
        border-top: 0;
      }
      .pinn-demo-comm-k {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--text-secondary);
      }
      .pinn-demo-comm-v {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        max-width: 100%;
      }
      .pinn-demo-copy-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 34px;
        padding: 4px 10px;
        border-radius: var(--radius-pill, 999px);
        border: 1px solid var(--surface-border-strong);
        background: var(--surface-bg);
        color: var(--text-primary);
        font-family: var(--font-mono);
        font-size: 12px;
        cursor: pointer;
        max-width: 100%;
        overflow-wrap: anywhere;
        text-decoration: none;
      }
      .pinn-demo-copy-chip:hover {
        background: var(--surface-bg-hover);
        border-color: var(--accent);
      }
      @media (max-width: 600px) {
        .pinn-demo-footer {
          padding: 12px 13px;
        }
        .pinn-demo-scenario-wrap {
          width: 100%;
        }
        .pinn-demo-select {
          flex: 1;
          min-height: var(--tap-min, 44px);
        }
        .pinn-demo-link {
          min-height: 38px;
        }
        .pinn-demo-modal-card .modal-actions .btn {
          flex: 1 1 0;
          white-space: normal;
          text-align: center;
        }
        .pinn-demo-modal-card .modal-actions .btn-primary {
          flex-basis: 100%;
        }
        .pinn-demo-modal-backdrop {
          align-items: flex-end;
          padding: 0;
        }
        .pinn-demo-modal-card {
          width: 100%;
          border-radius: var(--radius-xl, 26px) var(--radius-xl, 26px) 0 0;
          max-height: 90vh;
          padding: 20px 16px 18px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  let modalRoot = null;
  let modalOpen = false;

  function closeAboutModal() {
    modalOpen = false;
    markWelcomed();
    if (modalRoot) {
      modalRoot.textContent = "";
    }
  }

  function renderAboutModalContent() {
    if (!modalOpen) return;
    if (!modalRoot) {
      modalRoot = document.createElement("div");
      modalRoot.id = "pinn-demo-modal-root";
      document.body.appendChild(modalRoot);
    }
    modalRoot.textContent = "";

    const backdrop = document.createElement("div");
    backdrop.className = "pinn-demo-modal-backdrop";
    backdrop.addEventListener("click", closeAboutModal);

    const card = document.createElement("div");
    card.className = "pinn-demo-modal-card optic optic-dialog";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-label", tr("modalTitle"));
    card.addEventListener("click", (ev) => ev.stopPropagation());

    const head = document.createElement("div");
    head.className = "modal-head";
    const title = document.createElement("h3");
    title.className = "modal-title";
    title.textContent = tr("modalTitle");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "btn btn-ghost btn-icon";
    closeBtn.setAttribute("aria-label", tr("closeAria"));
    closeBtn.appendChild(makeSvg(ICON_PATHS.close, 18));
    closeBtn.addEventListener("click", closeAboutModal);
    head.append(title, closeBtn);

    const lead = document.createElement("p");
    lead.className = "pinn-demo-modal-lead";
    lead.textContent = tr("modalLead");

    const tips = document.createElement("ul");
    tips.className = "pinn-demo-modal-tips";
    for (const k of ["modalTip1", "modalTip2"]) {
      const li = document.createElement("li");
      li.textContent = tr(k);
      tips.appendChild(li);
    }

    const repoDisplay = REPO_URL.replace(/^https:\/\//, "");
    const ghDisplay = GITHUB_PROFILE_URL.replace(/^https:\/\//, "");

    const rowsSpec = [
      { label: tr("authorLabel"), display: "LuoranYau", copy: "LuoranYau" },
      { label: tr("coolapkLabel"), display: "LuoranYau", copy: "LuoranYau" },
      { label: tr("qqGroupLabel"), display: "1019849819", copy: "1019849819" },
      { label: tr("githubLabel"), display: ghDisplay, copy: GITHUB_PROFILE_URL, href: GITHUB_PROFILE_URL },
      { label: tr("repoRowLabel"), display: repoDisplay, copy: REPO_URL, href: REPO_URL },
    ];

    const comm = document.createElement("div");
    comm.className = "pinn-demo-community";
    for (const item of rowsSpec) {
      const row = document.createElement("div");
      row.className = "pinn-demo-comm-row";
      const kEl = document.createElement("span");
      kEl.className = "pinn-demo-comm-k";
      kEl.textContent = item.label;

      const vWrap = document.createElement("div");
      vWrap.className = "pinn-demo-comm-v";

      if (item.href) {
        const ext = document.createElement("a");
        ext.className = "pinn-demo-copy-chip";
        ext.href = item.href;
        ext.target = "_blank";
        ext.rel = "noopener noreferrer";
        ext.textContent = item.display;
        vWrap.appendChild(ext);
      }

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "pinn-demo-copy-chip";
      copyBtn.title = tr("copyHint");
      copyBtn.setAttribute("aria-label", item.label + " " + tr("copyHint"));
      if (!item.href) {
        const txt = document.createElement("span");
        txt.textContent = item.display;
        copyBtn.appendChild(txt);
      }
      copyBtn.appendChild(makeSvg(ICON_PATHS.copy, 13));
      copyBtn.addEventListener("click", () => copyValue(item.copy));
      vWrap.appendChild(copyBtn);

      row.append(kEl, vWrap);
      comm.appendChild(row);
    }

    const actions = document.createElement("div");
    actions.className = "modal-actions";

    const studioLink = document.createElement("a");
    studioLink.className = "btn";
    studioLink.href = BASE_PREFIX + "screen/";
    studioLink.append(makeSvg(ICON_PATHS.screen, 16), document.createTextNode(tr("studioBtn")));

    const enterBtn = document.createElement("button");
    enterBtn.type = "button";
    enterBtn.className = "btn btn-primary";
    enterBtn.textContent = tr("enterBtn");
    enterBtn.addEventListener("click", closeAboutModal);

    const body = document.createElement("div");
    body.className = "pinn-demo-modal-body";
    body.append(lead, tips, comm);
    actions.append(studioLink, buildDownloadLink("btn", 16), enterBtn);
    card.append(head, body, actions);
    backdrop.appendChild(card);
    modalRoot.appendChild(backdrop);
  }

  function openAboutModal() {
    modalOpen = true;
    renderAboutModalContent();
  }

  function buildDownloadLink(className, iconSize) {
    const link = document.createElement("a");
    link.className = className;
    link.href = BASE_PREFIX + "download/";
    const label = document.createElement("span");
    label.dataset.demoI18n = "download";
    label.textContent = tr("download");
    link.append(makeSvg(ICON_PATHS.download, iconSize), label);
    return link;
  }

  function buildSidebarStudioCta() {
    const link = document.createElement("a");
    link.className = "pinn-demo-sidebar-studio";
    link.href = BASE_PREFIX + "screen/";

    const iconWrap = document.createElement("span");
    iconWrap.className = "pinn-demo-sidebar-icon";
    iconWrap.appendChild(makeSvg(ICON_PATHS.screen, 18));

    const copyCol = document.createElement("span");
    copyCol.className = "pinn-demo-sidebar-copy";
    const tEl = document.createElement("span");
    tEl.className = "pinn-demo-sidebar-title";
    tEl.dataset.demoI18n = "screenStudio";
    tEl.textContent = tr("screenStudio");
    const sEl = document.createElement("span");
    sEl.className = "pinn-demo-sidebar-sub";
    sEl.dataset.demoI18n = "screenStudioSub";
    sEl.textContent = tr("screenStudioSub");
    copyCol.append(tEl, sEl);

    const arrowWrap = document.createElement("span");
    arrowWrap.className = "pinn-demo-sidebar-icon";
    arrowWrap.appendChild(makeSvg(ICON_PATHS.arrow, 14));

    link.append(iconWrap, copyCol, arrowWrap);
    return link;
  }

  function populateScenarioOptions(selectEl) {
    const active = getActiveScenario();
    const en = isEn();
    selectEl.textContent = "";
    for (const sc of SCENARIOS) {
      const opt = document.createElement("option");
      opt.value = sc.id;
      opt.textContent = en ? sc.en : sc.zh;
      if (sc.id === active) opt.selected = true;
      selectEl.appendChild(opt);
    }
    selectEl.value = active;
    selectEl.setAttribute("aria-label", tr("scenarioAria"));
  }

  function buildDemoFooter(isLogin) {
    const footer = document.createElement("footer");
    footer.className = "pinn-demo-footer" + (isLogin ? " is-login-footer" : "");

    const top = document.createElement("div");
    top.className = "pinn-demo-footer-top";

    const badge = document.createElement("div");
    badge.className = "pinn-demo-badge";
    const dot = document.createElement("span");
    dot.className = "status-dot accent";
    const badgeTxt = document.createElement("span");
    badgeTxt.dataset.demoI18n = "badge";
    badgeTxt.textContent = tr("badge");
    badge.append(dot, badgeTxt);

    const scWrap = document.createElement("label");
    scWrap.className = "pinn-demo-scenario-wrap";
    const scLbl = document.createElement("span");
    scLbl.className = "pinn-demo-scenario-lbl";
    scLbl.dataset.demoI18n = "scenarioLabel";
    scLbl.textContent = tr("scenarioLabel");
    const select = document.createElement("select");
    select.className = "pinn-demo-select";
    populateScenarioOptions(select);
    select.addEventListener("input", (ev) => ev.stopPropagation());
    select.addEventListener("change", (ev) => {
      ev.stopPropagation();
      switchScenario(select.value);
    });
    scWrap.append(scLbl, select);

    top.append(badge, scWrap);

    const links = document.createElement("div");
    links.className = "pinn-demo-footer-links";

    const screenLink = document.createElement("a");
    screenLink.className = "pinn-demo-link pinn-demo-link-accent";
    screenLink.href = BASE_PREFIX + "screen/";
    const screenSpan = document.createElement("span");
    screenSpan.dataset.demoI18n = "screenStudio";
    screenSpan.textContent = tr("screenStudio");
    screenLink.append(makeSvg(ICON_PATHS.screen, 15), screenSpan);

    const aboutBtn = document.createElement("button");
    aboutBtn.type = "button";
    aboutBtn.className = "pinn-demo-link";
    const aboutSpan = document.createElement("span");
    aboutSpan.dataset.demoI18n = "aboutBtn";
    aboutSpan.textContent = tr("aboutBtn");
    aboutBtn.append(makeSvg(ICON_PATHS.info, 15), aboutSpan);
    aboutBtn.addEventListener("click", openAboutModal);

    const repoLink = document.createElement("a");
    repoLink.className = "pinn-demo-link";
    repoLink.href = REPO_URL;
    repoLink.target = "_blank";
    repoLink.rel = "noopener noreferrer";
    const repoSpan = document.createElement("span");
    repoSpan.dataset.demoI18n = "repoLink";
    repoSpan.textContent = tr("repoLink");
    repoLink.append(makeSvg(ICON_PATHS.code, 15), repoSpan);

    const tmLink = document.createElement("a");
    tmLink.className = "pinn-demo-link";
    tmLink.id = "pinn-demo-trademark-link";
    tmLink.href = BASE_PREFIX + "trademark.html";
    const tmSpan = document.createElement("span");
    tmSpan.dataset.demoI18n = "trademarkLink";
    tmSpan.textContent = tr("trademarkLink");
    tmLink.append(makeSvg(ICON_PATHS.shield, 15), tmSpan);

    links.append(screenLink, buildDownloadLink("pinn-demo-link", 15), aboutBtn, repoLink, tmLink);
    footer.append(top, links);
    return footer;
  }

  function refreshDemoLocale() {
    document.querySelectorAll("[data-demo-i18n]").forEach((node) => {
      const key = node.dataset.demoI18n;
      if (key) node.textContent = tr(key);
    });
    document.querySelectorAll(".pinn-demo-select").forEach((sel) => {
      populateScenarioOptions(sel);
    });
    if (modalOpen) {
      renderAboutModalContent();
    }
  }

  function ensureDemoChrome() {
    const nav = document.querySelector(".sidebar-nav");
    if (nav && !nav.querySelector(".pinn-demo-download")) {
      nav.appendChild(buildDownloadLink("nav-item pinn-demo-download", 18));
    }

    const sidebarFooter = document.querySelector(".sidebar-footer");
    if (sidebarFooter && !sidebarFooter.querySelector(".pinn-demo-sidebar-studio")) {
      sidebarFooter.insertBefore(buildSidebarStudioCta(), sidebarFooter.firstChild);
    }

    const pageContent = document.querySelector(".page-content");
    if (pageContent) {
      const existing = pageContent.querySelector(":scope > .pinn-demo-footer");
      if (!existing) {
        pageContent.appendChild(buildDemoFooter(false));
      } else if (pageContent.lastElementChild !== existing) {
        pageContent.appendChild(existing);
      }
    }

    const loginStage = document.querySelector(".login-stage");
    if (loginStage) {
      const existing = loginStage.querySelector(":scope > .pinn-demo-footer");
      if (!existing) {
        loginStage.appendChild(buildDemoFooter(true));
      } else if (loginStage.lastElementChild !== existing) {
        loginStage.appendChild(existing);
      }
    }
  }

  function initDemoShell() {
    injectStyles();
    ensureDemoChrome();

    const appRoot = document.getElementById("app") || document.body;
    const domObserver = new MutationObserver(() => {
      ensureDemoChrome();
    });
    domObserver.observe(appRoot, { childList: true, subtree: true });

    const langObserver = new MutationObserver(() => {
      refreshDemoLocale();
    });
    langObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && modalOpen) {
        closeAboutModal();
      }
    });

    // Intercept device-only HTTPS origin & /api/v1/ca/* download links in static demo
    document.addEventListener(
      "click",
      (ev) => {
        const a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
        if (!a) return;
        const href = a.getAttribute("href") || "";
        const notify = (msg) => {
          if (window.PinnUI && typeof window.PinnUI.toast === "function") {
            window.PinnUI.toast(msg, "info");
          }
        };
        if (href.includes("/api/v1/ca/")) {
          ev.preventDefault();
          const isMobileconfig = href.includes("mobileconfig");
          const filename = isMobileconfig
            ? "pinn-demo-ca-placeholder.mobileconfig"
            : "pinn-demo-ca-placeholder.txt";
          const mime = isMobileconfig
            ? "application/x-apple-aspen-config"
            : "text/plain;charset=utf-8";
          const payload = isMobileconfig
            ? '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>PayloadDisplayName</key><string>OpenWrt-PINN Static Demo Placeholder (Not a real CA)</string></dict></plist>\n'
            : "OpenWrt-PINN Static Demo Mode\nSynthetic Root CA placeholder (not a real TLS certificate).\n";
          try {
            const blob = new Blob([payload], { type: mime });
            const url = URL.createObjectURL(blob);
            const dl = document.createElement("a");
            dl.href = url;
            dl.download = filename;
            document.body.appendChild(dl);
            dl.click();
            dl.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
          } catch (_err) {
            // ignore download fallback errors
          }
          notify(tr("demoCaNotice"));
        } else if (href.startsWith("https://pinn.lan:8443")) {
          ev.preventDefault();
          notify(tr("demoHttpsNotice"));
        }
      },
      true
    );

    if (!isAlreadyWelcomed()) {
      openAboutModal();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDemoShell);
  } else {
    initDemoShell();
  }
})();
