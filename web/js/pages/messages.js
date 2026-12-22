// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Messages Page (#messages)
 * 50-PDU full-box bar & high-water alert, Inbox/OTP copy/mark read/delete,
 * Compose with GSM-7/UCS-2 segment counter, Local /data Archive, Lightweight Forwarding.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.messages = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  let activeTab = "inbox";
  let inboxCache = null;
  let archiveCache = null;
  let forwardCache = null;
  let loadingTab = false;

  async function loadTabData(tab, rerender) {
    const Api = window.PinnApi;
    if (loadingTab) return;
    loadingTab = true;
    try {
      if (tab === "inbox") {
        const res = await Api.rpcRead("sms.list", {});
        if (res.ok && res.data) inboxCache = res.data;
      } else if (tab === "archive") {
        const res = await Api.rpcRead("sms.archive_list", {});
        if (res.ok && res.data) archiveCache = res.data;
      } else if (tab === "forward") {
        const res = await Api.rpcRead("sms.get_forward_config", {});
        if (res.ok && res.data) forwardCache = res.data;
      }
    } finally {
      loadingTab = false;
      rerender();
    }
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toggleSwitch, toast, copyText, confirmModal } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;
    const snap = ctx.snapshot;
    if (!snap) return;

    const msg = snap.messages || {};
    const used = Number((inboxCache && inboxCache.est_pdu_used) ?? msg.nv_used ?? 0);
    const limit = Number((inboxCache && inboxCache.pdu_limit) ?? msg.nv_total ?? 50);
    const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
    const isHighWater = Boolean(msg.high_water_warn || (inboxCache && inboxCache.high_water_warn) || pct >= (msg.warn_threshold_pct || 75));

    if ((activeTab === "inbox" || activeTab === "sent") && !inboxCache && !loadingTab) {
      loadTabData("inbox", ctx.rerender);
    } else if (activeTab === "archive" && !archiveCache && !loadingTab) {
      loadTabData("archive", ctx.rerender);
    } else if (activeTab === "forward" && !forwardCache && !loadingTab) {
      loadTabData("forward", ctx.rerender);
    }

    // 1. 50-PDU Capacity Bar
    const capPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("messages.boxCapacity") }),
        el("span", { className: `pill num-tabular ${isHighWater ? "warn" : "ok"}`, text: `${used} / ${limit} PDU (${pct}%)` }),
      ]),
      el("div", { className: "progress-track" }, el("div", {
        className: `progress-fill ${pct >= 90 ? "danger" : isHighWater ? "warn" : "ok"}`,
        style: `width:${pct}%`,
      })),
      isHighWater ? el("div", { className: "notice warn", text: t("messages.highWater") }) : null,
    ]);
    rootEl.appendChild(capPanel);

    // 2. Main Tabbed SMS Panel
    const tabPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        segmentedControl({
          value: activeTab,
          options: [
            { value: "inbox", label: t("messages.inboxTab") },
            { value: "sent", label: t("messages.sentTab") },
            { value: "compose", label: t("messages.composeTab") },
            { value: "archive", label: t("messages.archiveTab") },
            { value: "forward", label: t("messages.forwardTab") },
          ],
          onChange: (v) => {
            activeTab = v;
            if (v === "inbox" || v === "sent") inboxCache = null;
            if (v === "archive") archiveCache = null;
            if (v === "forward") forwardCache = null;
            ctx.rerender();
          },
        }),
        (activeTab === "inbox" || activeTab === "sent")
          ? el("button", {
              type: "button",
              className: "btn btn-compact",
              onClick: () => {
                inboxCache = null;
                loadTabData("inbox", ctx.rerender);
              },
            }, [Icons.svgIcon("refresh", "icon-sm"), el("span", { text: t("common.refresh") })])
          : null,
      ]),
    ]);

    if (activeTab === "inbox" || activeTab === "sent") {
      const isSent = activeTab === "sent";
      const allMsgs = (inboxCache && Array.isArray(inboxCache.messages)) ? inboxCache.messages : [];
      const list = allMsgs.filter((m) => (isSent ? Number(m.tag || 0) >= 2 : Number(m.tag || 0) < 2));
      if (!inboxCache) {
        tabPanel.appendChild(el("div", { className: "field-hint", text: t("common.loading") }));
      } else if (list.length === 0) {
        tabPanel.appendChild(el("div", { className: "field-hint", text: t(isSent ? "messages.emptySent" : "messages.emptyInbox") }));
      } else {
        const rows = el("div", { className: "list-rows" }, list.map((item) => {
          const otp = isSent ? "" : I18n.extractOtp(item.content);
          return el("article", { className: "sms-item" }, [
            el("div", { className: "sms-head" }, [
              el("div", { className: "sms-sender" }, [
                !isSent && item.unread ? el("span", { className: "status-dot accent" }) : null,
                el("span", { className: "mono", text: item.number || t("common.unknown") }),
                isSent
                  ? el("span", { className: "pill", text: t("messages.sentBadge") })
                  : (item.unread ? el("span", { className: "pill accent", text: t("messages.unread") }) : null),
              ]),
              el("span", { className: "field-hint mono", text: item.date || "" }),
            ]),
            el("p", { className: "sms-body", text: item.content || "" }),
            el("div", { className: "btn-row" }, [
              otp
                ? el("button", {
                    type: "button",
                    className: "btn btn-primary btn-compact",
                    onClick: () => copyText(otp),
                  }, [Icons.svgIcon("copy", "icon-sm"), el("span", { text: t("messages.copyOtp", { code: otp }) })])
                : null,
              !isSent && item.unread
                ? el("button", {
                    type: "button",
                    className: "btn btn-compact",
                    text: t("messages.markRead"),
                    onClick: async () => {
                      const res = await Api.rpcMutate("sms.mark_read", { id: item.id });
                      toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                      inboxCache = null;
                      ctx.rerender();
                    },
                  })
                : null,
              el("button", {
                type: "button",
                className: "btn btn-ghost btn-compact",
                onClick: async () => {
                  const res = await Api.rpcMutate("sms.delete", { id: item.id });
                  toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                  inboxCache = null;
                  ctx.rerender();
                },
              }, [Icons.svgIcon("trash", "icon-sm"), el("span", { text: t("common.delete") })]),
            ]),
          ]);
        }));
        tabPanel.appendChild(rows);
      }
    } else if (activeTab === "compose") {
      const numInp = el("input", { type: "tel", className: "input mono", placeholder: t("messages.recipientPlaceholder") });
      const bodyInp = el("textarea", { className: "textarea", placeholder: t("messages.bodyPlaceholder") });
      const segCounter = el("div", { className: "field-hint num-tabular", text: t("messages.segStats", { enc: "GSM-7", chars: 0, segs: 0 }) });
      bodyInp.addEventListener("input", () => {
        const info = I18n.smsSegmentInfo(bodyInp.value);
        segCounter.textContent = t("messages.segStats", info);
      });

      tabPanel.append(
        el("div", { className: "form-grid" }, [
          el("label", { className: "field field-full" }, [el("span", { className: "field-label", text: t("messages.recipient") }), numInp]),
          el("label", { className: "field field-full" }, [el("span", { className: "field-label", text: t("messages.body") }), bodyInp, segCounter]),
        ]),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            onClick: async () => {
              const number = numInp.value.trim();
              const message = bodyInp.value;
              if (!number || !message) return;
              const res = await Api.rpcMutate("sms.send", { number, message });
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              if (res.ok) {
                numInp.value = "";
                bodyInp.value = "";
                inboxCache = null;
                activeTab = "inbox";
                ctx.rerender();
              }
            },
          }, [Icons.svgIcon("send", "icon-sm"), el("span", { text: t("messages.sendBtn") })]),
        ])
      );
    } else if (activeTab === "archive") {
      let includeUnread = false;
      const archList = (archiveCache && Array.isArray(archiveCache.messages)) ? archiveCache.messages : [];
      tabPanel.append(
        el("div", { className: "list-rows" }, [
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("messages.archiveAuto") }),
            toggleSwitch({
              checked: Boolean(msg.archive_enabled),
              ariaLabel: t("messages.archiveAuto"),
              onChange: async (v) => {
                const res = await Api.rpcMutate("config.set_delta", { sms_archive_enabled: v });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              },
            }),
          ]),
          el("div", { className: "list-row" }, [
            el("span", { className: "row-title", text: t("messages.archiveIncludeUnread") }),
            toggleSwitch({ checked: includeUnread, ariaLabel: t("messages.archiveIncludeUnread"), onChange: (v) => { includeUnread = v; } }),
          ]),
        ]),
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            onClick: () => confirmModal({
              title: t("messages.archiveNow"),
              message: t("messages.highWater"),
              onConfirm: async () => {
                const res = await Api.rpcMutate("sms.archive", { confirm: true, include_unread: includeUnread, target_pdu: 16 });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                inboxCache = null;
                archiveCache = null;
                ctx.rerender();
              },
            }),
          }, [Icons.svgIcon("archive", "icon-sm"), el("span", { text: t("messages.archiveNow") })]),
        ]),
        !archiveCache
          ? el("div", { className: "field-hint", text: t("common.loading") })
          : archList.length === 0
            ? el("div", { className: "field-hint", text: t("messages.archiveEmpty") })
            : el("div", { className: "list-rows" }, archList.map((m) => el("article", { className: "sms-item" }, [
                el("div", { className: "sms-head" }, [
                  el("span", { className: "sms-sender mono", text: m.number || "—" }),
                  el("span", { className: "field-hint mono", text: m.date || "" }),
                ]),
                el("p", { className: "sms-body", text: m.content || "" }),
              ])))
      );
    } else if (activeTab === "forward") {
      const cfg = forwardCache || {
        enabled: Boolean(msg.forward_enabled),
        type: "webhook",
        url_configured: false,
        url_masked: "",
        secret_configured: false,
        secret_masked: "",
        target: "",
        last_error: "",
      };
      let fwdEnabled = Boolean(cfg.enabled);
      let clearUrl = false;
      let clearSecret = false;
      const providers = [
        { value: "webhook", label: "Webhook" },
        { value: "bark", label: "Bark" },
        { value: "wecom", label: "WeCom" },
        { value: "feishu", label: "Feishu" },
        { value: "telegram", label: "Telegram" },
      ];
      const typeSel = el("select", { className: "select" }, providers.map((p) =>
        el("option", { value: p.value, text: p.label, selected: cfg.type === p.value })
      ));
      const urlInp = el("input", {
        type: "url",
        className: "input mono",
        value: "",
        placeholder: cfg.url_configured ? (cfg.url_masked || t("messages.fwdKeepHint")) : "https://...",
      });
      const secretInp = el("input", {
        type: "password",
        className: "input mono",
        value: "",
        placeholder: cfg.secret_configured ? (cfg.secret_masked || t("messages.fwdKeepHint")) : t("messages.fwdKeepHint"),
      });
      const targetInp = el("input", { type: "text", className: "input mono", value: cfg.target || "", placeholder: "chat_id" });

      tabPanel.append(...[
        cfg.last_error ? el("div", { className: "notice warn", text: t("messages.fwdLastError", { err: I18n.errText(cfg.last_error) }) }) : null,
        el("div", { className: "list-row", style: "border-top:none" }, [
          el("span", { className: "row-title", text: t("messages.fwdEnable") }),
          toggleSwitch({ checked: fwdEnabled, ariaLabel: t("messages.fwdEnable"), onChange: (v) => { fwdEnabled = v; } }),
        ]),
        el("div", { className: "form-grid" }, [
          el("label", { className: "field" }, [el("span", { className: "field-label", text: t("messages.fwdType") }), typeSel]),
          el("label", { className: "field" }, [el("span", { className: "field-label", text: t("messages.fwdTarget") }), targetInp]),
          el("label", { className: "field field-full" }, [
            el("span", { className: "field-label", text: t("messages.fwdUrl") }),
            urlInp,
            el("span", {
              className: "field-hint",
              text: cfg.url_configured ? t("messages.fwdConfigured", { val: cfg.url_masked || "****" }) : t("messages.fwdUnset"),
            }),
          ]),
          el("label", { className: "field field-full" }, [
            el("span", { className: "field-label", text: t("messages.fwdSecret") }),
            secretInp,
            el("span", {
              className: "field-hint",
              text: cfg.secret_configured ? t("messages.fwdConfigured", { val: cfg.secret_masked || "****" }) : t("messages.fwdUnset"),
            }),
          ]),
        ]),
        (cfg.url_configured || cfg.secret_configured)
          ? el("div", { className: "list-rows" }, [
              cfg.url_configured
                ? el("div", { className: "list-row" }, [
                    el("span", { className: "row-desc", text: t("messages.fwdClearUrl") }),
                    toggleSwitch({ checked: clearUrl, ariaLabel: t("messages.fwdClearUrl"), onChange: (v) => { clearUrl = v; urlInp.disabled = v; } }),
                  ])
                : null,
              cfg.secret_configured
                ? el("div", { className: "list-row" }, [
                    el("span", { className: "row-desc", text: t("messages.fwdClearSecret") }),
                    toggleSwitch({ checked: clearSecret, ariaLabel: t("messages.fwdClearSecret"), onChange: (v) => { clearSecret = v; secretInp.disabled = v; } }),
                  ])
                : null,
            ])
          : null,
        el("div", { className: "btn-row" }, [
          el("button", {
            type: "button",
            className: "btn btn-primary",
            text: t("common.save"),
            onClick: async () => {
              const rawUrl = urlInp.value.trim();
              const rawSec = secretInp.value;
              const payload = {
                enabled: fwdEnabled,
                type: typeSel.value,
                url: clearUrl ? "" : (rawUrl || (cfg.url_configured ? "__KEEP__" : "")),
                secret: clearSecret ? "" : (rawSec || (cfg.secret_configured ? "__KEEP__" : "")),
                target: targetInp.value.trim(),
              };
              const res = await Api.rpcMutate("sms.set_forward_config", payload);
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
              forwardCache = null;
              ctx.rerender();
            },
          }),
          el("button", {
            type: "button",
            className: "btn",
            text: t("messages.fwdTest"),
            onClick: async () => {
              const res = await Api.rpcRead("sms.test_forward", {});
              toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            },
          }),
        ])
      ].filter(Boolean));
    }

    rootEl.appendChild(tabPanel);
  }

  return { render };
});
