// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Dedicated Theme & Appearance Page (#theme)
 *
 * Unifies all optical appearance & preference controls in a dedicated System page:
 * - Live interactive Liquid Glass preview strip + active optical engine badge
 * - Polarity segmented control (Dark / Light / Follow System)
 * - 3 visual Optical Material showcase cards (Liquid / Silk / Prism)
 * - 5 visual Sculptural Wallpaper swatch cards (Glacier / Amber / Obsidian / Crimson / Mist)
 * - Interface Preferences: Language (zh-CN / EN), Reduced Transparency, Restore Default Theme
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnPages = root.PinnPages || {};
    root.PinnPages.theme = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function render(rootEl, ctx) {
    const { el, segmentedControl, toggleSwitch, toast } = window.PinnUI;
    const I18n = window.PinnI18n;
    const Icons = window.PinnIcons;
    const Optics = window.PinnOptics;
    const t = I18n.t;
    const opt = Optics.getState();

    const engineLabel = opt.opticsMode === "svg-sdf"
      ? t("theme.engineSvg")
      : opt.opticsMode === "reduced-transparency"
        ? t("theme.engineSolid")
        : t("theme.engineCss");
    const engineTone = opt.opticsMode === "svg-sdf" ? "ok" : opt.opticsMode === "reduced-transparency" ? "warn" : "accent";

    // 1. Top Live Interactive Optical Glass Preview Stage
    const stageMesh = el("canvas", { className: "optics-preview-mesh", width: 320, height: 140 });
    Optics.renderWallpaperToCanvas(stageMesh, opt.wallpaper, opt.effectivePolarity === "light");

    const previewStage = el("section", { className: "optics-preview-stage" }, [
      stageMesh,
      el("div", { className: "optics-preview-content" }, [
        el("div", { className: "optic optic-showcase optic-interactive optics-preview-lens-pill" }, [
          el("div", { className: "pinn-emblem-badge" }, Icons.emblemSvg(30)),
          el("div", {}, [
            el("div", { className: "panel-title", text: t("theme.previewTitle") }),
            el("div", { className: "panel-sub", text: `${t(`theme.mat.${opt.material}.name`)} · ${t(`theme.wp.${opt.wallpaper}`)}` }),
          ]),
        ]),
        el("div", { className: "optic optic-pill optic-interactive", style: "padding:10px 16px;display:inline-flex;align-items:center;gap:8px" }, [
          el("span", { className: `status-dot ${engineTone}` }),
          el("span", { style: "font-size:12.5px;font-weight:600", text: engineLabel }),
        ]),
      ]),
      el("div", { className: "optics-preview-content" }, [
        el("div", { className: "btn-row" }, [
          el("span", { className: "rat-badge is-5ga", text: "5GA (SA)" }),
          el("span", { className: "pill accent num-tabular", text: "2CC · 200 MHz" }),
          el("span", { className: "pill num-tabular", text: "284.6 Mbps" }),
        ]),
      ]),
    ]);
    rootEl.appendChild(previewStage);

    // 2. Polarity (Dark / Light / Follow System)
    const polarityPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("theme.polarityTitle") }),
        segmentedControl({
          value: opt.polarity,
          options: [
            { value: "dark", label: t("theme.polDark") },
            { value: "light", label: t("theme.polLight") },
            { value: "system", label: t("theme.polSystem") },
          ],
          onChange: (val) => {
            Optics.setPrefs({ polarity: val });
            ctx.rerender();
          },
        }),
      ]),
    ]);
    rootEl.appendChild(polarityPanel);

    // 3. 3 Visual Optical Material Showcase Cards (Liquid / Silk / Prism)
    const materialDefs = [
      { id: "liquid", swatchClass: "material-swatch-liquid", pillClass: "liquid", dot: false },
      { id: "silk", swatchClass: "material-swatch-silk", pillClass: "silk", dot: false },
      { id: "prism", swatchClass: "material-swatch-prism", pillClass: "prism", dot: true },
    ];

    const materialPanel = el("section", { className: "theme-section" }, [
      el("div", { className: "theme-section-head" }, [
        el("h2", { className: "panel-title", text: t("theme.materialTitle") }),
      ]),
      el("div", { className: "grid-3" }, materialDefs.map((m) => {
        const selected = opt.material === m.id;
        return el("button", {
          type: "button",
          className: `material-card surface optic-interactive${selected ? " selected" : ""}`,
          "aria-pressed": selected ? "true" : "false",
          onClick: () => {
            Optics.setPrefs({ material: m.id });
            ctx.rerender();
          },
        }, [
          el("div", { className: `material-swatch ${m.swatchClass}` }, [
            el("span", { className: `material-mini-pill ${m.pillClass}` }, [
              m.dot ? el("span", { className: "material-prism-dot" }) : null,
              el("span", { text: m.id.toUpperCase() }),
            ]),
          ]),
          el("div", { className: "panel-head" }, [
            el("span", { className: "row-title", text: t(`theme.mat.${m.id}.name`) }),
            selected ? Icons.svgIcon("check", "icon-sm") : null,
          ]),
          el("div", { className: "row-desc", text: t(`theme.mat.${m.id}.desc`) }),
        ]);
      })),
    ]);
    rootEl.appendChild(materialPanel);

    // 4. 5 Visual Sculptural Wallpaper Swatch Cards
    const wpPanel = el("section", { className: "theme-section" }, [
      el("div", { className: "theme-section-head" }, [
        el("h2", { className: "panel-title", text: t("theme.wallpaperTitle") }),
      ]),
      el("div", { className: "grid-5-swatches" }, Optics.WALLPAPERS.map((wpId) => {
        const selected = opt.wallpaper === wpId;
        const swatch = el("canvas", { className: "wp-preview-canvas", width: 160, height: 84 });
        Optics.renderWallpaperToCanvas(swatch, wpId, opt.effectivePolarity === "light");
        return el("button", {
          type: "button",
          className: `wp-card surface${selected ? " selected" : ""}`,
          "aria-pressed": selected ? "true" : "false",
          onClick: () => {
            Optics.setPrefs({ wallpaper: wpId });
            ctx.rerender();
          },
        }, [
          swatch,
          el("div", { className: "wp-card-name" }, [
            el("span", { text: t(`theme.wp.${wpId}`) }),
            selected ? Icons.svgIcon("check", "icon-sm") : null,
          ]),
        ]);
      })),
    ]);
    rootEl.appendChild(wpPanel);

    // 5. Interface Preferences (Language, Reduced Transparency, Restore Defaults)
    const prefsPanel = el("section", { className: "panel surface" }, [
      el("div", { className: "panel-head" }, [
        el("h2", { className: "panel-title", text: t("theme.prefsTitle") }),
      ]),
      el("div", { className: "list-rows" }, [
        el("div", { className: "list-row" }, [
          el("span", { className: "row-title", text: t("theme.langLabel") }),
          segmentedControl({
            value: opt.lang,
            options: [
              { value: "zh-CN", label: "简体中文" },
              { value: "en", label: "English" },
            ],
            onChange: (lang) => {
              I18n.setLang(lang);
              Optics.setPrefs({ lang });
              ctx.rerender();
            },
          }),
        ]),
        el("div", { className: "list-row" }, [
          el("div", { className: "row-label" }, [
            el("span", { className: "row-title", text: t("theme.reducedTrans") }),
            el("span", { className: "row-desc", text: t("theme.reducedTransDesc") }),
          ]),
          toggleSwitch({
            checked: Boolean(opt.reducedTransparency),
            ariaLabel: t("theme.reducedTrans"),
            onChange: (v) => {
              Optics.setPrefs({ reducedTransparency: v });
              ctx.rerender();
            },
          }),
        ]),
      ]),
      el("div", { className: "btn-row" }, [
        el("button", {
          type: "button",
          className: "btn",
          onClick: () => {
            Optics.resetDefaults();
            toast(t("common.saved"), "ok");
            ctx.rerender();
          },
        }, [Icons.svgIcon("undo", "icon-sm"), el("span", { text: t("theme.resetDefaults") })]),
      ]),
    ]);
    rootEl.appendChild(prefsPanel);
  }

  return { render };
});
