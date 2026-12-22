// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Clients Page (#clients)
 * Online / Blocked tabs, masked MAC with per-row reveal, rename, Wi-Fi block/unblock, delete offline.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.clients = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  let activeTab = "online";
  const revealedMacs = new Set();
  let macWipeGen = 0;

  function revealMacTemp(key, rerender) {
    revealedMacs.add(key);
    const gen = ++macWipeGen;
    window.PinnApi.registerEphemeralSecret(() => {
      if (gen !== macWipeGen) return;
      if (revealedMacs.size > 0) {
        revealedMacs.clear();
        rerender();
      }
    }, 15000);
    rerender();
  }

  function openRenameModal(client, ctx) {
    const { el, openModal, closeModal, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Api = window.PinnApi;
    const t = I18n.t;

    const inp = el("input", {
      type: "text",
      className: "input",
      maxLength: 48,
      value: client.hostname || "",
    });

    openModal({
      title: t("clients.renamePrompt"),
      body: el("label", { className: "field" }, [
        el("span", { className: "field-label", text: t("clients.hostname") }),
        inp,
      ]),
      actions: [
        el("button", { type: "button", className: "btn", text: t("common.cancel"), onClick: closeModal }),
        el("button", {
          type: "button",
          className: "btn btn-primary",
          text: t("common.save"),
          onClick: async () => {
            const name = inp.value.trim();
            if (!name) return;
            const res = await Api.rpcMutate("clients.set_hostname", { mac: client.mac, hostname: name });
            toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
            closeModal();
            ctx.rerender();
          },
        }),
      ],
    });
  }

  function render(rootEl, ctx) {
    const { el, segmentedControl, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Api = window.PinnApi;
    const t = I18n.t;
    const snap = ctx.snapshot;
    if (!snap) return;

    const cl = snap.clients || {};
    const list = Array.isArray(cl.list) ? cl.list : [];
    const blocked = Array.isArray(cl.blocked_list) ? cl.blocked_list : [];

    const panel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("nav.clients") }),
        segmentedControl({
          value: activeTab,
          options: [
            { value: "online", label: `${t("clients.onlineTab")} (${list.length})` },
            { value: "blocked", label: `${t("clients.blockedTab")} (${blocked.length})` },
          ],
          onChange: (v) => {
            activeTab = v;
            ctx.rerender();
          },
        }),
      ]),
    ]);

    if (activeTab === "online") {
      if (list.length === 0) {
        panel.appendChild(el("div", { className: "field-hint", text: t("clients.emptyOnline") }));
      } else {
        const buildName = (c) => [
          c.hostname || t("common.unknown"),
          c.is_self === true ? el("span", {
            className: "pill accent",
            style: "margin-inline-start:6px",
            text: t("clients.thisDevice"),
          }) : null,
        ];

        const buildMacCell = (c, key, isRevealed) =>
          el("div", { className: "btn-row" }, [
            el("span", { className: "mono", text: isRevealed ? c.mac : I18n.maskMac(c.mac) }),
            el("button", {
              type: "button",
              className: "btn btn-ghost btn-icon",
              "aria-label": isRevealed ? t("common.hide") : t("common.reveal"),
              onClick: () => {
                if (isRevealed) {
                  revealedMacs.delete(key);
                  ctx.rerender();
                } else {
                  revealMacTemp(key, ctx.rerender);
                }
              },
            }, Icons.svgIcon(isRevealed ? "eyeOff" : "eye", "icon-sm")),
          ]);

        const buildActions = (c, extraClass) =>
          el("div", { className: extraClass ? `btn-row ${extraClass}` : "btn-row" }, [
            el("button", {
              type: "button",
              className: "btn btn-compact",
              text: t("clients.rename"),
              onClick: () => openRenameModal(c, ctx),
            }),
            el("button", {
              type: "button",
              className: "btn btn-compact",
              disabled: c.is_self === true || c.blockable === false,
              title: c.is_self === true ? t("clients.selfNoBlock") : c.blockable === false ? t("clients.lanNoBlock") : "",
              text: t("clients.block"),
              onClick: async () => {
                if (c.is_self) return toast(t("clients.selfNoBlock"), "danger");
                const res = await Api.rpcMutate("clients.set_block", {
                  client_id: c.client_id,
                  mac: c.mac,
                  blocked: true,
                });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              },
            }),
            c.online === false
              ? el("button", {
                  type: "button",
                  className: "btn btn-compact",
                  text: t("clients.deleteOffline"),
                  onClick: async () => {
                    const res = await Api.rpcMutate("clients.delete_offline", { mac: c.mac });
                    toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                    ctx.rerender();
                  },
                })
              : null,
          ]);

        panel.appendChild(el("div", { className: "table-wrap clients-desktop" }, el("table", { className: "data-table" }, [
          el("thead", {}, el("tr", {}, [
            el("th", { text: t("clients.hostname") }),
            el("th", { text: t("clients.ip") }),
            el("th", { text: t("clients.band") }),
            el("th", { text: t("clients.mac") }),
            el("th", { text: t("clients.duration") }),
            el("th", { text: t("clients.actions") }),
          ])),
          el("tbody", {}, list.map((c) => {
            const key = c.client_id || c.mac;
            const isRevealed = revealedMacs.has(key);
            return el("tr", {}, [
              el("td", { style: "font-weight:600" }, buildName(c)),
              el("td", { className: "mono", text: c.ipv4 || t("common.unknown") }),
              el("td", {}, el("span", { className: "pill", text: c.band || c.dev || "LAN" })),
              el("td", {}, buildMacCell(c, key, isRevealed)),
              el("td", { className: "num-tabular", text: I18n.fmtDuration(c.duration_sec) }),
              el("td", {}, buildActions(c, "")),
            ]);
          })),
        ])));

        panel.appendChild(el("div", { className: "clients-mobile-list" }, list.map((c) => {
          const key = c.client_id || c.mac;
          const isRevealed = revealedMacs.has(key);
          return el("article", { className: "client-mobile-card" }, [
            el("div", { className: "client-mobile-head" }, [
              el("span", { style: "font-weight:600" }, buildName(c)),
              el("span", { className: "pill", text: c.band || c.dev || "LAN" }),
            ]),
            el("dl", {}, [
              el("div", {}, [
                el("dt", { text: t("clients.ip") }),
                el("dd", { className: "mono", text: c.ipv4 || t("common.unknown") }),
              ]),
              el("div", {}, [
                el("dt", { text: t("clients.duration") }),
                el("dd", { className: "num-tabular", text: I18n.fmtDuration(c.duration_sec) }),
              ]),
              el("div", { className: "client-mobile-mac" }, [
                el("dt", { text: t("clients.mac") }),
                el("dd", {}, buildMacCell(c, key, isRevealed)),
              ]),
            ]),
            buildActions(c, "client-mobile-actions"),
          ]);
        })));
      }
    } else {
      if (blocked.length === 0) {
        panel.appendChild(el("div", { className: "field-hint", text: t("clients.emptyBlocked") }));
      } else {
        panel.appendChild(el("div", { className: "list-rows" }, blocked.map((b) => {
          const key = b.client_id || b.mac;
          const isRevealed = revealedMacs.has(key);
          return el("div", { className: "list-row" }, [
            el("div", { className: "btn-row" }, [
              el("span", { className: "mono", text: isRevealed ? b.mac : I18n.maskMac(b.mac) }),
              el("button", {
                type: "button",
                className: "btn btn-ghost btn-icon",
                "aria-label": isRevealed ? t("common.hide") : t("common.reveal"),
                onClick: () => {
                  if (isRevealed) {
                    revealedMacs.delete(key);
                    ctx.rerender();
                  } else {
                    revealMacTemp(key, ctx.rerender);
                  }
                },
              }, Icons.svgIcon(isRevealed ? "eyeOff" : "eye", "icon-sm")),
            ]),
            el("button", {
              type: "button",
              className: "btn btn-compact",
              text: t("clients.unblock"),
              onClick: async () => {
                const res = await Api.rpcMutate("clients.set_block", {
                  client_id: b.client_id,
                  mac: b.mac,
                  blocked: false,
                });
                toast(res.ok ? t("common.saved") : I18n.errText(res.error), res.ok ? "ok" : "danger");
                ctx.rerender();
              },
            }),
          ]);
        })));
      }
    }

    rootEl.appendChild(panel);
  }

  return { render };
});
