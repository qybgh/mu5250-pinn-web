// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Safe DOM Primitives, Liquid Modals, QR Dialogs & Toasts
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./icons.js"), require("./i18n.js"), require("./qrcode.js"), require("./optics.js"));
  } else {
    root.PinnUI = factory(root.PinnIcons, root.PinnI18n, root.PinnQR, root.PinnOptics);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (Icons, I18n, QR, Optics) {
  "use strict";

  const t = (k, v) => I18n.t(k, v);

  const pending = new WeakSet();
  function withBusy(control, run) {
    if (pending.has(control) || control.disabled) return;
    pending.add(control);
    let result;
    try {
      result = run();
    } catch (error) {
      pending.delete(control);
      throw error;
    }
    if (!result || typeof result.then !== "function") {
      pending.delete(control);
      return result;
    }
    control.disabled = true;
    control.classList.add("is-busy");
    control.setAttribute("aria-busy", "true");
    return Promise.resolve(result).finally(() => {
      pending.delete(control);
      control.disabled = false;
      control.classList.remove("is-busy");
      control.removeAttribute("aria-busy");
    });
  }

  function el(tag, props, children) {
    const node = document.createElement(tag);
    if (props && typeof props === "object") {
      for (const [k, v] of Object.entries(props)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "className") node.className = String(v);
        else if (k === "text") node.textContent = String(v);
        else if (k === "dataset" && typeof v === "object") {
          for (const [dk, dv] of Object.entries(v)) node.dataset[dk] = String(dv);
        } else if (k.startsWith("on") && typeof v === "function") {
          const guarded = (tag === "button" && k === "onClick") ||
            (props.type === "checkbox" && k === "onChange");
          node.addEventListener(k.slice(2).toLowerCase(), guarded ? ev => withBusy(node, () => v(ev)) : v);
        } else if (k === "checked" || k === "disabled" || k === "selected" || k === "value" || k === "readOnly") {
          node[k] = v;
        } else {
          node.setAttribute(k, v === true ? "" : String(v));
        }
      }
    }
    if (children !== undefined && children !== null) {
      const list = Array.isArray(children) ? children : [children];
      for (const child of list) {
        if (child === undefined || child === null || child === false) continue;
        if (typeof child === "string" || typeof child === "number") {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      }
    }
    return node;
  }

  function clear(node) {
    if (node) node.textContent = "";
  }

  // Toast capsule
  function toast(message, tone) {
    if (tone === "danger" && (message === I18n.errText("rev_mismatch") ||
        window.PinnApi?.getState().unknownWriteOp)) {
      if (document.getElementById("modal-root")?.hasChildNodes()) return;
      tone = "warn";
    }
    const rootEl = document.getElementById("toast-root");
    if (!rootEl) return;
    const dot = el("span", { className: `status-dot ${tone || "ok"}` });
    const pill = el("div", { className: "toast-pill optic optic-pill" }, [dot, el("span", { text: message })]);
    rootEl.appendChild(pill);
    setTimeout(() => {
      pill.style.opacity = "0";
      pill.style.transform = "translateY(8px)";
      pill.style.transition = "opacity 180ms ease, transform 180ms ease";
      setTimeout(() => pill.remove(), 200);
    }, 3200);
  }

  // Copy text cleanly
  async function copyText(str) {
    const text = String(str ?? "");
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (_err) {
      // Some browsers expose the Clipboard API but reject writes.
    }
    if (!copied) {
      const previous = document.activeElement;
      const ta = el("textarea", {
        readOnly: true, value: text, style: "position:fixed;left:-9999px;top:0;opacity:0",
      });
      try {
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        copied = document.execCommand("copy");
      } catch (_err) {
        copied = false;
      } finally {
        ta.remove();
        previous?.focus?.({ preventScroll: true });
      }
    }
    toast(t(copied ? "common.copied" : "common.copyFailed"), copied ? "ok" : "warn");
  }

  // Render QR canvas on pure #FFFFFF quiet zone frame
  function renderQrCanvas(text, sizePx) {
    const sz = sizePx || 184;
    const canvas = el("canvas", { width: sz, height: sz });
    if (QR && typeof QR.encodeText === "function") {
      const qr = QR.encodeText(String(text || ""), QR.ECC_MEDIUM || 1);
      const ctx = canvas.getContext("2d");
      if (ctx && qr) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sz, sz);
        const quiet = 3;
        const cells = qr.size + quiet * 2;
        const scale = Math.floor(sz / cells) || 1;
        const offset = Math.floor((sz - qr.size * scale) / 2);
        ctx.fillStyle = "#111318";
        for (let y = 0; y < qr.size; y++) {
          for (let x = 0; x < qr.size; x++) {
            if (qr.get(x, y)) {
              ctx.fillRect(offset + x * scale, offset + y * scale, scale, scale);
            }
          }
        }
      }
    }
    return el("div", { className: "qr-frame" }, canvas);
  }

  // Modal manager
  let activeModalClose = null;

  function closeModal() {
    const rootEl = document.getElementById("modal-root");
    if (rootEl) rootEl.textContent = "";
    activeModalClose = null;
  }

  function openModal({ title, body, actions, onClose }) {
    closeModal();
    const rootEl = document.getElementById("modal-root");
    if (!rootEl) return () => {};

    const doClose = () => {
      if (activeModalClose !== doClose) return;
      if (typeof onClose === "function") onClose();
      closeModal();
    };
    activeModalClose = doClose;

    const head = el("div", { className: "modal-head" }, [
      el("h3", { className: "modal-title", text: title }),
      el("button", {
        type: "button",
        className: "btn btn-ghost btn-icon",
        "aria-label": t("common.close"),
        onClick: doClose,
      }, Icons.svgIcon("close")),
    ]);

    const card = el("div", {
      className: "modal-card optic optic-dialog",
      role: "dialog",
      "aria-modal": "true",
      onClick: (e) => e.stopPropagation(),
    }, [
      head,
      el("div", { className: "modal-body" }, body),
      actions ? el("div", { className: "modal-actions" }, actions) : null,
    ]);

    const backdrop = el("div", {
      className: "modal-backdrop",
      onClick: doClose,
    }, card);

    rootEl.appendChild(backdrop);
    requestAnimationFrame(() => Optics.syncSegmentedThumbs(card));
    return doClose;
  }

  function confirmModal({ title, message, bodyEl, confirmLabel, danger, onConfirm }) {
    let busy = false;
    const close = openModal({
      title,
      body: bodyEl || el("p", { style: "margin:0;color:var(--text-secondary)", text: message }),
      actions: [
        el("button", { type: "button", className: "btn", text: t("common.cancel"), onClick: () => closeModal() }),
        el("button", {
          type: "button",
          className: `btn ${danger ? "btn-danger" : "btn-primary"}`,
          text: confirmLabel || t("common.confirm"),
          onClick: async (ev) => {
            if (busy) return;
            busy = true;
            ev.currentTarget.disabled = true;
            try {
              if (await onConfirm() !== false) close();
            } finally {
              busy = false;
            }
          },
        }),
      ],
    });
    return close;
  }

  // Segmented Control with spring sliding Liquid Glass thumb
  function segmentedControl({ options, value, full, onChange }) {
    const thumb = el("span", { className: "seg-thumb", "aria-hidden": "true" });
    const wrap = el("div", {
      className: `seg-control optic-interactive${full ? " seg-full" : ""}`,
      role: "tablist",
    }, [thumb]);

    const buttons = options.map((opt) => {
      const btn = el("button", {
        type: "button",
        role: "tab",
        className: `seg-btn${opt.value === value ? " active" : ""}`,
        "aria-selected": opt.value === value ? "true" : "false",
        disabled: Boolean(opt.disabled),
        text: opt.label,
        onClick: () => {
          if (opt.disabled) return;
          wrap.selectValue(opt.value, true);
          if (typeof onChange === "function") return onChange(opt.value, wrap);
        },
      });
      wrap.appendChild(btn);
      return btn;
    });

    wrap.selectValue = (key, smooth = false) => {
      buttons.forEach((button, i) => {
        const selected = options[i].value === key;
        button.classList.toggle("active", selected);
        button.setAttribute("aria-selected", String(selected));
      });
      Optics.syncSegmentedThumbs(wrap, { smooth });
    };
    wrap.addEventListener("scroll", () => Optics.updateSegmentFades(wrap), { passive: true });
    requestAnimationFrame(() => Optics.syncSegmentedThumbs(wrap, { smooth: false }));
    return wrap;
  }

  // Optical Toggle Switch
  function toggleSwitch({ checked, disabled, ariaLabel, onChange }) {
    const input = el("input", {
      type: "checkbox",
      className: "switch-input",
      checked: Boolean(checked),
      disabled: Boolean(disabled),
      "aria-label": ariaLabel || "",
      onChange: (ev) => {
        if (typeof onChange === "function") return onChange(ev.target.checked, ev.target);
      },
    });
    return el("label", { className: "switch-wrap" }, [
      input,
      el("span", { className: "switch-track" }, el("span", { className: "switch-knob" })),
    ]);
  }

  // Feedback & Community QR Modal (M2_BRAND_AND_ABOUT_CONTRACT §四.5)
  function openFeedbackModal() {
    const channels = [
      { id: "docs", label: t("feedback.tabDocs"), short: "pinn.luoran.cc", url: "https://pinn.luoran.cc" },
      { id: "issues", label: t("feedback.tabIssues"), short: "GitHub Issues", url: "https://github.com/qybgh/mu5250-pinn-web/issues" },
      { id: "group", label: t("feedback.tabGroup"), short: "QQ 1019849819", url: "https://qm.qq.com/q/jHfxTnecjm" },
    ];
    let active = "docs";
    const qrSlot = el("div", { style: "display:flex;flex-direction:column;align-items:center;gap:12px" });

    function renderTab() {
      clear(qrSlot);
      const ch = channels.find((c) => c.id === active) || channels[0];
      qrSlot.appendChild(renderQrCanvas(ch.url, 188));
      const rows = el("div", { className: "list-rows", style: "width:100%" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: ch.label }),
          el("button", {
            type: "button",
            className: "btn btn-ghost btn-compact",
            onClick: () => copyText(ch.id === "group" ? "1019849819" : ch.url),
          }, [el("span", { className: "mono", text: ch.short }), Icons.svgIcon("copy", "icon-sm")]),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("feedback.author") }),
          el("span", { className: "row-value", text: "LuoranYau" }),
        ]),
        el("div", { className: "list-row" }, [
          el("span", { className: "row-desc", text: t("feedback.email") }),
          el("button", {
            type: "button",
            className: "btn btn-ghost btn-compact",
            onClick: () => copyText("luoran.yau@linux.do"),
          }, [el("span", { className: "mono", text: "luoran.yau@linux.do" }), Icons.svgIcon("copy", "icon-sm")]),
        ]),
      ]);
      qrSlot.appendChild(rows);
      qrSlot.appendChild(el("div", { className: "field-hint", style: "text-align:center", text: t("feedback.privacy") }));
    }

    const seg = segmentedControl({
      options: channels.map((c) => ({ value: c.id, label: c.label })),
      value: active,
      full: true,
      onChange: (v) => {
        active = v;
        renderTab();
      },
    });
    renderTab();

    openModal({
      title: t("feedback.title"),
      body: el("div", { style: "display:flex;flex-direction:column;gap:14px" }, [seg, qrSlot]),
      actions: [el("button", { type: "button", className: "btn btn-primary", text: t("common.close"), onClick: closeModal })],
    });
  }

  // CA 2-Step Trust Guide Modal
  function openCaTrustGuide(caSha256) {
    const body = el("div", { style: "display:flex;flex-direction:column;gap:14px" }, [
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row", style: "flex-direction:column;align-items:flex-start;gap:4px" }, [
          el("div", { className: "row-title", text: t("caGuide.step1Title") }),
          el("div", { className: "row-desc", text: t("caGuide.step1Desc") }),
        ]),
        el("div", { className: "list-row", style: "flex-direction:column;align-items:flex-start;gap:4px" }, [
          el("div", { className: "row-title", text: t("caGuide.step2Title") }),
          el("div", { className: "row-desc", text: t("caGuide.step2Desc") }),
        ]),
        caSha256
          ? el("div", { className: "list-row", style: "flex-direction:column;align-items:flex-start;gap:4px" }, [
              el("div", { className: "row-desc", text: t("caGuide.fingerprint") }),
              el("code", { className: "mono", style: "font-size:12px;word-break:break-all", text: caSha256 }),
            ])
          : null,
      ]),
      el("div", { className: "btn-row" }, [
        el("a", { className: "btn btn-primary", href: "/api/v1/ca/mobileconfig", download: "pinn-ca.mobileconfig" }, [
          Icons.svgIcon("download", "icon-sm"),
          el("span", { text: t("maint.caProfileBtn") }),
        ]),
        el("a", { className: "btn", href: "/api/v1/ca/cert", download: "pinn-root-ca.crt" }, [
          Icons.svgIcon("download", "icon-sm"),
          el("span", { text: t("maint.caCertBtn") }),
        ]),
      ]),
    ]);

    openModal({
      title: t("caGuide.title"),
      body,
      actions: [el("button", { type: "button", className: "btn", text: t("common.close"), onClick: closeModal })],
    });
  }

  if (typeof document !== "undefined") {
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && activeModalClose) {
        activeModalClose();
      }
    });
  }

  return {
    el,
    withBusy,
    clear,
    toast,
    copyText,
    renderQrCanvas,
    openModal,
    closeModal,
    confirmModal,
    segmentedControl,
    toggleSwitch,
    openFeedbackModal,
    openCaTrustGuide,
  };
});
