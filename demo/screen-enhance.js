// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Interactive Screen Studio — Web 24-bit True-Color & Chassis UX Enhancement
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  const proto = window.__pinnProto;
  if (!proto || !proto.engine || !proto.gfx) return;

  const { engine, gfx } = proto;

  const STUDIO_COPY = {
    zh: {
      title: "OpenWrt-PINN · 机身小屏交互体验",
      subtitle: "拟真机身外壳 · 光学玻璃材质 · 支持触控滑动与侧边电源键交互",
      backBtn: "← 返回控制台",
      brightHdr: "屏幕背光调节",
      pwrAria: "机身侧边电源键：短按亮屏或息屏，长按打开电源菜单",
      pwrStrong: "电源键",
      pwrShort: "短按亮/息屏",
      pwrHold: "长按电源菜单",
    },
    en: {
      title: "OpenWrt-PINN · Interactive Screen Studio",
      subtitle:
        "Realistic Hardware Chassis · Optical Glass Materials · Touch Gestures & Side Power Key",
      backBtn: "← Web Console",
      brightHdr: "Screen Brightness",
      pwrAria: "Side Power Key: tap to wake or sleep, hold for Power Menu",
      pwrStrong: "Power Key",
      pwrShort: "Tap Wake/Sleep",
      pwrHold: "Hold Power Menu",
    },
  };

  // 1. Force smooth 24-bit true-color optical rendering on web (disable per-pixel 16-bit dither)
  engine.prefs.rgb565Dither = false;
  gfx.rgb565Mode = false;
  Object.defineProperty(engine, "rgb565Mode", {
    get() {
      return Boolean(this.prefs.rgb565Dither);
    },
    set(val) {
      const flag = Boolean(val);
      this.prefs.rgb565Dither = flag;
      gfx.rgb565Mode = flag;
    },
    configurable: true,
    enumerable: true,
  });
  engine.rgb565Mode = false;

  // 1b. WebKit / iOS Safari Canvas 2D Metal texture race guard:
  // Reusing one offCanvas for multiple putImageData -> drawImage calls within a single
  // frame causes deferred GPU rasterization races & black-backdrop / chroma corruption
  // on iOS Safari. Use a per-frame pool of isolated willReadFrequently 2D canvases.
  const flushPool = [];
  let flushPoolIdx = 0;

  function acquireFlushSurface(w, h) {
    let slot = flushPool[flushPoolIdx++];
    if (!slot) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx2d = c.getContext("2d", { willReadFrequently: true });
      slot = { canvas: c, ctx: ctx2d, imgData: ctx2d ? ctx2d.createImageData(w, h) : null };
      flushPool.push(slot);
    }
    return slot;
  }

  if (typeof gfx.beginFrame === "function") {
    const origBeginFrame = gfx.beginFrame.bind(gfx);
    gfx.beginFrame = function (pal) {
      flushPoolIdx = 0;
      return origBeginFrame(pal, Boolean(engine.rgb565Mode));
    };
  }

  if (typeof gfx.flushLayer === "function") {
    const W = proto.Gfx.GFX_W || 320;
    const H = proto.Gfx.GFX_H || 480;
    gfx.flushLayer = function () {
      if (this.layerDirty && this.ctx && this.layerRgba) {
        const slot = acquireFlushSurface(W, H);
        if (slot.ctx && slot.imgData) {
          slot.imgData.data.set(this.layerRgba);
          slot.ctx.putImageData(slot.imgData, 0, 0);
          this.ctx.save();
          this.ctx.setTransform(1, 0, 0, 1, 0, 0);
          this.ctx.imageSmoothingEnabled = false;
          this.ctx.drawImage(
            slot.canvas,
            0,
            0,
            W,
            H,
            0,
            0,
            W * this.dpr,
            H * this.dpr
          );
          this.ctx.restore();
        }
      }
      if (this.layerRgba) this.layerRgba.fill(0);
      this.layerDirty = false;

      if (this.drawOps && this.drawOps.length > 0) {
        if (this.ctx) {
          for (let i = 0; i < this.drawOps.length; i++) {
            const op = this.drawOps[i];
            this.ctx.save();
            this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            if (op.cx0 > 0 || op.cy0 > 0 || op.cx1 < W || op.cy1 < H) {
              this.ctx.beginPath();
              this.ctx.rect(op.cx0, op.cy0, op.cx1 - op.cx0, op.cy1 - op.cy0);
              this.ctx.clip();
            }
            op.fn(this.ctx);
            this.ctx.restore();
          }
        }
        this.drawOps.length = 0;
      }
    };
  }

  // 2. Mark internal developer controls & snapshot inspector hidden for older browsers
  const chk565 = document.getElementById("chkRgb565");
  if (chk565) {
    chk565.checked = false;
    const row = chk565.closest(".wb-switch-row");
    if (row) row.classList.add("is-hidden-debug");
  }
  const chkRedact = document.getElementById("chkRedact");
  if (chkRedact) {
    const row = chkRedact.closest(".wb-switch-row");
    if (row) row.classList.add("is-hidden-debug");
  }
  const secInspect = document.getElementById("secInspectTitle");
  if (secInspect) {
    const sec = secInspect.closest(".wb-section");
    if (sec) sec.classList.add("is-hidden-debug");
  }

  // 3. Inject tactile side power-key callout badge inside .device-chassis
  const chassis = document.getElementById("deviceChassis");
  const hwPwrBtn = document.getElementById("hwPowerBtn");
  const deviceLed = document.getElementById("deviceLed");

  let pwrHintEl = document.getElementById("hwPowerHint");
  if (chassis && !pwrHintEl) {
    pwrHintEl = document.createElement("div");
    pwrHintEl.id = "hwPowerHint";
    pwrHintEl.className = "device-pwr-hint";
    pwrHintEl.setAttribute("aria-hidden", "true");

    const dot = document.createElement("span");
    dot.className = "pwr-hint-dot";

    const txtWrap = document.createElement("span");
    txtWrap.className = "pwr-hint-text";
    const strongEl = document.createElement("strong");
    strongEl.id = "hwPowerHintStrong";
    const sep1 = document.createElement("span");
    sep1.className = "pwr-hint-sep";
    sep1.textContent = " · ";
    const shortEl = document.createElement("span");
    shortEl.id = "hwPowerHintShort";
    const sep2 = document.createElement("span");
    sep2.className = "pwr-hint-sep";
    sep2.textContent = " · ";
    const holdEl = document.createElement("span");
    holdEl.id = "hwPowerHintHold";
    txtWrap.append(strongEl, sep1, shortEl, sep2, holdEl);

    const arrow = document.createElement("span");
    arrow.className = "pwr-hint-arrow";
    arrow.textContent = "↴";

    pwrHintEl.append(dot, txtWrap, arrow);
    chassis.appendChild(pwrHintEl);
  }

  // 4. Sync localized studio titles, power callout copy, and screen-on/off chassis reflections
  function syncStudioEnhancements() {
    if (engine.rgb565Mode !== false) {
      engine.rgb565Mode = false;
    }
    const copy = engine.isEn() ? STUDIO_COPY.en : STUDIO_COPY.zh;

    if (document.title !== copy.title) {
      document.title = copy.title;
    }
    const elTitle = document.getElementById("wbTitle");
    if (elTitle && elTitle.textContent !== copy.title) {
      elTitle.textContent = copy.title;
    }
    const elSubtitle = document.getElementById("wbSubtitle");
    if (elSubtitle && elSubtitle.textContent !== copy.subtitle) {
      elSubtitle.textContent = copy.subtitle;
    }
    const elBack = document.getElementById("btnBackConsole");
    if (elBack && elBack.textContent !== copy.backBtn) {
      elBack.textContent = copy.backBtn;
    }
    const elHwHdr = document.getElementById("secHwTitle");
    if (elHwHdr && elHwHdr.textContent !== copy.brightHdr) {
      elHwHdr.textContent = copy.brightHdr;
    }
    if (hwPwrBtn) {
      hwPwrBtn.setAttribute("aria-label", copy.pwrAria);
      hwPwrBtn.setAttribute(
        "title",
        `${copy.pwrStrong} · ${copy.pwrShort} · ${copy.pwrHold}`
      );
    }
    const elStrong = document.getElementById("hwPowerHintStrong");
    if (elStrong && elStrong.textContent !== copy.pwrStrong) {
      elStrong.textContent = copy.pwrStrong;
    }
    const elShort = document.getElementById("hwPowerHintShort");
    if (elShort && elShort.textContent !== copy.pwrShort) {
      elShort.textContent = copy.pwrShort;
    }
    const elHold = document.getElementById("hwPowerHintHold");
    if (elHold && elHold.textContent !== copy.pwrHold) {
      elHold.textContent = copy.pwrHold;
    }

    const sleeping = !engine.screenOn;
    if (chassis) {
      chassis.classList.toggle("is-screen-off", sleeping);
    }
    if (deviceLed) {
      deviceLed.classList.toggle("is-sleeping", sleeping);
    }
  }

  // Wrap engine.onStateChange so every engine state mutation preserves enhanced copy & chassis state
  const prevOnStateChange = engine.onStateChange;
  engine.onStateChange = function (inspectorState) {
    if (typeof prevOnStateChange === "function") {
      prevOnStateChange(inspectorState);
    }
    syncStudioEnhancements();
  };

  // Catch direct workbench UI updates (locale switch, material/wallpaper buttons, brightness slider)
  const btnLocale = document.getElementById("btnToggleLocale");
  if (btnLocale) {
    btnLocale.addEventListener("click", () => {
      syncStudioEnhancements();
    });
  }
  const wbShell = document.querySelector(".wb-shell");
  if (wbShell) {
    ["click", "input", "change"].forEach((evt) => {
      wbShell.addEventListener(evt, () => {
        syncStudioEnhancements();
      });
    });
  }

  // 5. Tactile physical side power key press state (.is-pressed) & synthetic .click() compatibility
  if (hwPwrBtn) {
    let handledViaPointer = false;

    hwPwrBtn.addEventListener("pointerdown", () => {
      handledViaPointer = true;
      hwPwrBtn.classList.add("is-pressed");
    });

    const releasePress = () => {
      hwPwrBtn.classList.remove("is-pressed");
      syncStudioEnhancements();
      setTimeout(() => {
        handledViaPointer = false;
      }, 0);
    };

    const cancelPress = () => {
      handledViaPointer = false;
      hwPwrBtn.classList.remove("is-pressed");
      syncStudioEnhancements();
    };

    hwPwrBtn.addEventListener("pointerup", releasePress);
    hwPwrBtn.addEventListener("pointerleave", cancelPress);
    hwPwrBtn.addEventListener("pointercancel", cancelPress);

    hwPwrBtn.addEventListener("click", () => {
      if (handledViaPointer) {
        handledViaPointer = false;
        syncStudioEnhancements();
        return;
      }
      // Fallback for keyboard Enter/Space or programmatic el.click() without pointerdown
      hwPwrBtn.classList.add("is-pressed");
      engine.pressPowerKey(false);
      engine.render(performance.now());
      syncStudioEnhancements();
      setTimeout(() => {
        hwPwrBtn.classList.remove("is-pressed");
      }, 110);
    });
  }

  // 6. Lock mobile touch gestures on #screenCanvas to prevent accidental page scrolling
  const canvas = document.getElementById("screenCanvas");
  if (canvas) {
    canvas.style.touchAction = "none";
    const blockPageScroll = (ev) => {
      if (ev.cancelable) ev.preventDefault();
    };
    canvas.addEventListener("touchstart", blockPageScroll, { passive: false });
    canvas.addEventListener("touchmove", blockPageScroll, { passive: false });
  }

  // Apply immediately and trigger synchronous 24-bit full-color redraw
  syncStudioEnhancements();
  engine.render(performance.now());
})();
