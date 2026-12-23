// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — True Optical Liquid Glass Engine
 *
 * 1. Continuous-curvature convex-bevel (squircle) SDF SVG <feDisplacementMap> generator
 *    with neutral (128,128) interior (0 distortion on text/numbers) + R/G/B edge chromatic
 *    dispersion (±1.2px) for Chromium backdrop-filter: url(#pinn-lens-*).
 * 2. Graceful Safari/Firefox CSS multi-layer Fresnel specular glass fallback.
 * 3. Exact 5 sculptural multi-lobe wallpapers (Glacier, Amber, Obsidian, Crimson, Mist)
 *    ported from design/prototype/screen-v2/gfx.js — rendered statically on theme change
 *    (zero perpetual requestAnimationFrame loops!).
 * 4. Pointer-reactive specular highlight (--mx / --my) & spring segmented thumb positioning.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnOptics = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "pinn.web.theme";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const MATERIALS = ["liquid", "silk", "prism"];
  const WALLPAPERS = ["glacier", "amber", "obsidian", "crimson", "mist"];
  const POLARITIES = ["dark", "light", "system"];

  const DEFAULT_PREFS = {
    material: "liquid",
    wallpaper: "glacier",
    polarity: "dark",
    reducedTransparency: false,
    lang: "zh-CN",
  };

  // Exact multi-lobe sculptural wallpaper definitions from design/prototype/screen-v2/gfx.js
  // (Glacier dark upper/left lobes gently lifted for vivid Liquid Glass chrome refraction)
  const WP_SPEC = {
    dark: {
      glacier: {
        b: [[12, 19, 38], [18, 32, 64], [8, 12, 24]],
        lobes: [
          { cx: 0.84, cy: 0.14, rx: 0.60, ry: 0.44, cr: 206, cg: 226, cb: 255, hr: 106, hg: 152, hb: 224, alpha: 0.76, add: 0 },
          { cx: 0.12, cy: 0.24, rx: 0.54, ry: 0.42, cr: 148, cg: 194, cb: 252, hr: 68, hg: 112, hb: 196, alpha: 0.52, add: 0 },
          { cx: 0.14, cy: 0.74, rx: 0.64, ry: 0.48, cr: 76, cg: 122, cb: 208, hr: 34, hg: 56, hb: 120, alpha: 0.72, add: 0 },
          { cx: 0.56, cy: 0.48, rx: 0.48, ry: 0.36, cr: 222, cg: 234, cb: 252, hr: 138, hg: 168, hb: 226, alpha: 0.28, add: 1 },
          { cx: 0.90, cy: 0.88, rx: 0.50, ry: 0.38, cr: 138, cg: 168, cb: 234, hr: 64, hg: 96, hb: 168, alpha: 0.40, add: 0 },
        ],
      },
      amber: {
        b: [[20, 12, 8], [38, 22, 13], [12, 7, 5]],
        lobes: [
          { cx: 0.78, cy: 0.18, rx: 0.58, ry: 0.42, cr: 244, cg: 186, cb: 122, hr: 188, hg: 106, hb: 52, alpha: 0.66, add: 0 },
          { cx: 0.12, cy: 0.76, rx: 0.64, ry: 0.48, cr: 176, cg: 98, cb: 48, hr: 78, hg: 38, hb: 18, alpha: 0.64, add: 0 },
          { cx: 0.52, cy: 0.46, rx: 0.46, ry: 0.36, cr: 255, cg: 222, cb: 178, hr: 220, hg: 152, hb: 92, alpha: 0.22, add: 1 },
          { cx: 0.88, cy: 0.90, rx: 0.52, ry: 0.38, cr: 212, cg: 146, cb: 84, hr: 136, hg: 76, hb: 38, alpha: 0.34, add: 0 },
        ],
      },
      obsidian: {
        b: [[6, 6, 8], [20, 22, 27], [5, 5, 7]],
        lobes: [
          { cx: 0.82, cy: 0.18, rx: 0.54, ry: 0.38, cr: 214, cg: 218, cb: 228, hr: 128, hg: 134, hb: 148, alpha: 0.40, add: 0 },
          { cx: 0.16, cy: 0.78, rx: 0.60, ry: 0.46, cr: 132, cg: 138, cb: 154, hr: 58, hg: 62, hb: 74, alpha: 0.38, add: 0 },
          { cx: 0.50, cy: 0.42, rx: 0.44, ry: 0.34, cr: 240, cg: 242, cb: 248, hr: 180, hg: 184, hb: 198, alpha: 0.12, add: 1 },
          { cx: 0.88, cy: 0.86, rx: 0.46, ry: 0.36, cr: 152, cg: 158, cb: 174, hr: 68, hg: 72, hb: 84, alpha: 0.24, add: 0 },
        ],
      },
      crimson: {
        b: [[18, 6, 11], [36, 12, 22], [9, 4, 7]],
        lobes: [
          { cx: 0.80, cy: 0.18, rx: 0.56, ry: 0.40, cr: 238, cg: 142, cb: 138, hr: 162, hg: 54, hb: 72, alpha: 0.62, add: 0 },
          { cx: 0.14, cy: 0.78, rx: 0.62, ry: 0.48, cr: 134, cg: 38, cb: 66, hr: 56, hg: 16, hb: 36, alpha: 0.68, add: 0 },
          { cx: 0.52, cy: 0.46, rx: 0.46, ry: 0.36, cr: 242, cg: 168, cb: 176, hr: 178, hg: 72, hb: 92, alpha: 0.16, add: 1 },
          { cx: 0.86, cy: 0.88, rx: 0.50, ry: 0.38, cr: 208, cg: 112, cb: 92, hr: 122, hg: 46, hb: 52, alpha: 0.34, add: 0 },
        ],
      },
      mist: {
        b: [[18, 26, 34], [31, 43, 54], [14, 20, 26]],
        lobes: [
          { cx: 0.78, cy: 0.16, rx: 0.60, ry: 0.42, cr: 178, cg: 198, cb: 212, hr: 96, hg: 122, hb: 142, alpha: 0.52, add: 0 },
          { cx: 0.16, cy: 0.80, rx: 0.64, ry: 0.48, cr: 138, cg: 152, cb: 164, hr: 62, hg: 76, hb: 88, alpha: 0.54, add: 0 },
          { cx: 0.52, cy: 0.48, rx: 0.48, ry: 0.36, cr: 214, cg: 224, cb: 232, hr: 140, hg: 156, hb: 168, alpha: 0.16, add: 1 },
          { cx: 0.86, cy: 0.84, rx: 0.48, ry: 0.36, cr: 148, cg: 168, cb: 178, hr: 70, hg: 88, hb: 98, alpha: 0.30, add: 0 },
        ],
      },
    },
    light: {
      glacier: {
        b: [[220, 234, 248], [236, 244, 252], [214, 228, 244]],
        lobes: [
          { cx: 0.82, cy: 0.16, rx: 0.60, ry: 0.42, cr: 154, cg: 196, cb: 244, hr: 192, hg: 218, hb: 246, alpha: 0.62, add: 0 },
          { cx: 0.14, cy: 0.74, rx: 0.64, ry: 0.48, cr: 168, cg: 206, cb: 242, hr: 202, hg: 224, hb: 246, alpha: 0.56, add: 0 },
          { cx: 0.54, cy: 0.48, rx: 0.48, ry: 0.38, cr: 252, cg: 254, cb: 255, hr: 238, hg: 246, hb: 254, alpha: 0.54, add: 0 },
          { cx: 0.88, cy: 0.88, rx: 0.50, ry: 0.38, cr: 176, cg: 208, cb: 244, hr: 206, hg: 226, hb: 246, alpha: 0.40, add: 0 },
        ],
      },
      amber: {
        b: [[246, 236, 224], [251, 244, 236], [241, 227, 211]],
        lobes: [
          { cx: 0.80, cy: 0.16, rx: 0.60, ry: 0.42, cr: 246, cg: 202, cb: 158, hr: 248, hg: 224, hb: 198, alpha: 0.62, add: 0 },
          { cx: 0.14, cy: 0.78, rx: 0.64, ry: 0.48, cr: 238, cg: 194, cb: 156, hr: 244, hg: 220, hb: 196, alpha: 0.56, add: 0 },
          { cx: 0.52, cy: 0.48, rx: 0.48, ry: 0.38, cr: 255, cg: 252, cb: 246, hr: 252, hg: 246, hb: 238, alpha: 0.52, add: 0 },
          { cx: 0.86, cy: 0.88, rx: 0.50, ry: 0.38, cr: 242, cg: 210, cb: 178, hr: 246, hg: 228, hb: 208, alpha: 0.40, add: 0 },
        ],
      },
      obsidian: {
        b: [[229, 232, 238], [239, 241, 245], [221, 225, 232]],
        lobes: [
          { cx: 0.82, cy: 0.18, rx: 0.58, ry: 0.40, cr: 196, cg: 204, cb: 218, hr: 216, hg: 222, hb: 232, alpha: 0.56, add: 0 },
          { cx: 0.16, cy: 0.76, rx: 0.62, ry: 0.48, cr: 186, cg: 194, cb: 210, hr: 212, hg: 218, hb: 228, alpha: 0.52, add: 0 },
          { cx: 0.50, cy: 0.46, rx: 0.48, ry: 0.38, cr: 252, cg: 253, cb: 255, hr: 242, hg: 244, hb: 248, alpha: 0.54, add: 0 },
          { cx: 0.86, cy: 0.86, rx: 0.46, ry: 0.36, cr: 202, cg: 208, cb: 220, hr: 222, hg: 226, hb: 234, alpha: 0.38, add: 0 },
        ],
      },
      crimson: {
        b: [[245, 230, 235], [250, 240, 243], [239, 220, 227]],
        lobes: [
          { cx: 0.80, cy: 0.16, rx: 0.58, ry: 0.42, cr: 240, cg: 184, cb: 194, hr: 246, hg: 212, hb: 218, alpha: 0.60, add: 0 },
          { cx: 0.14, cy: 0.80, rx: 0.64, ry: 0.48, cr: 232, cg: 178, cb: 196, hr: 242, hg: 210, hb: 220, alpha: 0.56, add: 0 },
          { cx: 0.52, cy: 0.48, rx: 0.48, ry: 0.38, cr: 255, cg: 250, cb: 252, hr: 252, hg: 244, hb: 246, alpha: 0.52, add: 0 },
          { cx: 0.86, cy: 0.86, rx: 0.48, ry: 0.38, cr: 238, cg: 194, cb: 196, hr: 244, hg: 218, hb: 220, alpha: 0.38, add: 0 },
        ],
      },
      mist: {
        b: [[232, 238, 246], [244, 242, 241], [230, 234, 242]],
        lobes: [
          { cx: 0.84, cy: 0.14, rx: 0.60, ry: 0.42, cr: 168, cg: 200, cb: 244, hr: 198, hg: 218, hb: 246, alpha: 0.64, add: 0 },
          { cx: 0.12, cy: 0.82, rx: 0.64, ry: 0.48, cr: 246, cg: 206, cb: 186, hr: 246, hg: 224, hb: 212, alpha: 0.62, add: 0 },
          { cx: 0.56, cy: 0.52, rx: 0.50, ry: 0.40, cr: 255, cg: 255, cb: 255, hr: 250, hg: 251, hb: 253, alpha: 0.54, add: 0 },
          { cx: 0.16, cy: 0.22, rx: 0.48, ry: 0.36, cr: 214, cg: 226, cb: 248, hr: 232, hg: 238, hb: 246, alpha: 0.35, add: 0 },
        ],
      },
    },
  };

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function clamp255(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  function paintCanvasWallpaper(canvas, wpId, isLight, targetW, targetH) {
    if (!canvas || typeof canvas.getContext !== "function") return false;
    let ctx = null;
    try {
      // Keep default transparent backing store (alpha: true) so uninitialized or
      // recently reset WebKit GPU surfaces stay rgba(0,0,0,0) and expose CSS fallback
      // gradients rather than opaque black rgba(0,0,0,1).
      ctx = canvas.getContext("2d");
    } catch (_err) {
      ctx = null;
    }
    if (!ctx || typeof ctx.createImageData !== "function" || typeof ctx.putImageData !== "function") {
      return false;
    }
    if (targetW > 0 && targetH > 0 && (canvas.width !== targetW || canvas.height !== targetH)) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const pol = isLight ? "light" : "dark";
    const spec = (WP_SPEC[pol] && WP_SPEC[pol][wpId]) || WP_SPEC[pol].glacier;
    const w = canvas.width;
    const h = canvas.height;
    if (w <= 0 || h <= 0) return false;

    try {
      const img = ctx.createImageData(w, h);
      const data = img.data;
      const [b0, b1, b2] = spec.b;
      const lobes = spec.lobes;

      for (let y = 0; y < h; y++) {
        const fy = h > 1 ? y / (h - 1) : 0;
        for (let x = 0; x < w; x++) {
          const fx = w > 1 ? x / (w - 1) : 0;
          const t = clamp01(0.68 * fy + 0.32 * fx);
          let r, g, b;
          if (t < 0.5) {
            const u = t * 2;
            r = b0[0] + (b1[0] - b0[0]) * u;
            g = b0[1] + (b1[1] - b0[1]) * u;
            b = b0[2] + (b1[2] - b0[2]) * u;
          } else {
            const u = (t - 0.5) * 2;
            r = b1[0] + (b2[0] - b1[0]) * u;
            g = b1[1] + (b2[1] - b1[1]) * u;
            b = b1[2] + (b2[2] - b1[2]) * u;
          }

          for (let k = 0; k < lobes.length; k++) {
            const lb = lobes[k];
            const dx = (fx - lb.cx) / lb.rx;
            const dy = (fy - lb.cy) / lb.ry;
            const d2 = dx * dx + dy * dy;
            if (d2 >= 2.8) continue;
            const weight = Math.exp(-d2 * 1.45);
            const coreT = Math.exp(-d2 * 3.4);
            const lr = lb.hr + (lb.cr - lb.hr) * coreT;
            const lg = lb.hg + (lb.cg - lb.hg) * coreT;
            const lbv = lb.hb + (lb.cb - lb.hb) * coreT;
            const a = clamp01(weight * lb.alpha);
            if (lb.add) {
              r = r + (255 - r) * (lr / 255) * a;
              g = g + (255 - g) * (lg / 255) * a;
              b = b + (255 - b) * (lbv / 255) * a;
            } else {
              r = r * (1 - a) + lr * a;
              g = g * (1 - a) + lg * a;
              b = b * (1 - a) + lbv * a;
            }
          }
          const idx = (y * w + x) * 4;
          data[idx] = clamp255(r + 0.5);
          data[idx + 1] = clamp255(g + 0.5);
          data[idx + 2] = clamp255(b + 0.5);
          data[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return true;
    } catch (_err) {
      return false;
    }
  }

  function renderWallpaperToCanvas(canvas, wpId, isLight) {
    paintCanvasWallpaper(canvas, wpId, isLight, 0, 0);
  }

  /*
   * Generate a continuous-curvature convex-bevel SDF displacement map PNG:
   * - Rim width (bevelPx): smooth convex surface normal pointing inward toward center
   *   so backdrop pixels bend naturally along the rounded lens rim.
   * - Interior (dist > bevelPx): strictly neutral RGB(128, 128, 128) => ZERO text/number distortion!
   */
  function generateConvexBevelMap(width, height, radius, bevelPx) {
    if (typeof document === "undefined") return "";
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    const img = ctx.createImageData(width, height);
    const data = img.data;

    const hx = width / 2;
    const hy = height / 2;
    const r = Math.min(radius, hx - 1, hy - 1);
    const bx = hx - r;
    const by = hy - r;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const px = x + 0.5 - hx;
        const py = y + 0.5 - hy;
        const ax = Math.abs(px) - bx;
        const ay = Math.abs(py) - by;
        const ox = Math.max(ax, 0);
        const oy = Math.max(ay, 0);
        const outside = Math.hypot(ox, oy);
        const inside = Math.min(Math.max(ax, ay), 0);
        // Signed distance: negative inside rounded rect, 0 at boundary
        const sdf = outside + inside - r;
        const distFromEdge = -sdf;

        let dispX = 0;
        let dispY = 0;
        if (distFromEdge > 0 && distFromEdge < bevelPx) {
          // Normalized position across convex bevel (0 = outer rim, 1 = flat interior)
          const u = distFromEdge / bevelPx;
          // Continuous-curvature cosine bevel slope (steep at outer edge, 0 at u=1)
          const slope = Math.cos(u * Math.PI * 0.5);
          const mag = slope * slope;

          // Outward unit normal of rounded rect
          let nx = 0;
          let ny = 0;
          if (ox > 0 || oy > 0) {
            const len = Math.hypot(ox, oy) || 1;
            nx = (px >= 0 ? ox : -ox) / len;
            ny = (py >= 0 ? oy : -oy) / len;
          } else if (ax > ay) {
            nx = px >= 0 ? 1 : -1;
          } else {
            ny = py >= 0 ? 1 : -1;
          }
          // Convex glass refracts inward opposite to outward normal
          dispX = -nx * mag;
          dispY = -ny * mag;
        }

        const idx = (y * width + x) * 4;
        data[idx] = clamp255(Math.round(128 + dispX * 127));
        data[idx + 1] = clamp255(Math.round(128 + dispY * 127));
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function createLensFilter(id, mapUrl, scale, dispersionPx) {
    const f = document.createElementNS(SVG_NS, "filter");
    f.setAttribute("id", id);
    f.setAttribute("x", "0%");
    f.setAttribute("y", "0%");
    f.setAttribute("width", "100%");
    f.setAttribute("height", "100%");
    f.setAttribute("color-interpolation-filters", "sRGB");

    const img = document.createElementNS(SVG_NS, "feImage");
    img.setAttribute("href", mapUrl);
    img.setAttribute("preserveAspectRatio", "none");
    img.setAttribute("result", "bevelMap");
    f.appendChild(img);

    // Primary green channel optical refraction (edge bevel only, interior neutral 128,128)
    const dispG = document.createElementNS(SVG_NS, "feDisplacementMap");
    dispG.setAttribute("in", "SourceGraphic");
    dispG.setAttribute("in2", "bevelMap");
    dispG.setAttribute("scale", String(scale));
    dispG.setAttribute("xChannelSelector", "R");
    dispG.setAttribute("yChannelSelector", "G");
    dispG.setAttribute("result", "refG");
    f.appendChild(dispG);

    // Subtle R & B edge chromatic dispersion (±dispersionPx along bevel)
    const dispR = document.createElementNS(SVG_NS, "feDisplacementMap");
    dispR.setAttribute("in", "SourceGraphic");
    dispR.setAttribute("in2", "bevelMap");
    dispR.setAttribute("scale", String(scale + dispersionPx));
    dispR.setAttribute("xChannelSelector", "R");
    dispR.setAttribute("yChannelSelector", "G");
    dispR.setAttribute("result", "refR");
    f.appendChild(dispR);

    const dispB = document.createElementNS(SVG_NS, "feDisplacementMap");
    dispB.setAttribute("in", "SourceGraphic");
    dispB.setAttribute("in2", "bevelMap");
    dispB.setAttribute("scale", String(Math.max(1, scale - dispersionPx)));
    dispB.setAttribute("xChannelSelector", "R");
    dispB.setAttribute("yChannelSelector", "G");
    dispB.setAttribute("result", "refB");
    f.appendChild(dispB);

    const matR = document.createElementNS(SVG_NS, "feColorMatrix");
    matR.setAttribute("in", "refR");
    matR.setAttribute("type", "matrix");
    matR.setAttribute("values", "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0");
    matR.setAttribute("result", "chR");
    f.appendChild(matR);

    const matG = document.createElementNS(SVG_NS, "feColorMatrix");
    matG.setAttribute("in", "refG");
    matG.setAttribute("type", "matrix");
    matG.setAttribute("values", "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0");
    matG.setAttribute("result", "chG");
    f.appendChild(matG);

    const matB = document.createElementNS(SVG_NS, "feColorMatrix");
    matB.setAttribute("in", "refB");
    matB.setAttribute("type", "matrix");
    matB.setAttribute("values", "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0");
    matB.setAttribute("result", "chB");
    f.appendChild(matB);

    const blendRG = document.createElementNS(SVG_NS, "feBlend");
    blendRG.setAttribute("in", "chR");
    blendRG.setAttribute("in2", "chG");
    blendRG.setAttribute("mode", "screen");
    blendRG.setAttribute("result", "chRG");
    f.appendChild(blendRG);

    const blendRGB = document.createElementNS(SVG_NS, "feBlend");
    blendRGB.setAttribute("in", "chRG");
    blendRGB.setAttribute("in2", "chB");
    blendRGB.setAttribute("mode", "screen");
    f.appendChild(blendRGB);

    return f;
  }

  function detectSvgBackdropSupport() {
    if (typeof window === "undefined" || typeof navigator === "undefined") return false;
    // Chromium Blink supports backdrop-filter: url(#svg-filter); Safari/Firefox do not
    const ua = navigator.userAgent || "";
    const isChromium = /Chrome|Chromium|Edg\//.test(ua) && !/Firefox|FxiOS/.test(ua);
    const cssOk = typeof CSS !== "undefined" && typeof CSS.supports === "function" &&
      CSS.supports("backdrop-filter", "url(#pinn-lens-pill) blur(8px)");
    return Boolean(isChromium && cssOk);
  }

  let currentPrefs = { ...DEFAULT_PREFS };
  let opticsMode = "css-specular";
  let systemLightQuery = null;
  let listeners = [];
  let svgBankBuilt = false;
  let resizeTimer = null;
  let backdropRafId = 0;
  const boundWindowTargets = new WeakSet();
  const boundMediaTargets = new WeakSet();
  const boundDocumentTargets = new WeakSet();
  const boundCanvasTargets = new WeakSet();
  const boundSheenTargets = new WeakSet();

  function loadPrefs() {
    let saved = {};
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (raw) saved = JSON.parse(raw) || {};
    } catch (_err) {
      saved = {};
    }
    currentPrefs = {
      material: MATERIALS.includes(saved.material) ? saved.material : DEFAULT_PREFS.material,
      wallpaper: WALLPAPERS.includes(saved.wallpaper) ? saved.wallpaper : DEFAULT_PREFS.wallpaper,
      polarity: POLARITIES.includes(saved.polarity) ? saved.polarity : DEFAULT_PREFS.polarity,
      reducedTransparency: Boolean(saved.reducedTransparency),
      lang: saved.lang === "en" ? "en" : "zh-CN",
    };
    return { ...currentPrefs };
  }

  function savePrefs() {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(currentPrefs));
      }
    } catch (_err) {
      // ignore quota/private-mode errors
    }
  }

  function resolveEffectivePolarity() {
    if (currentPrefs.polarity === "light") return "light";
    if (currentPrefs.polarity === "dark") return "dark";
    if (systemLightQuery && systemLightQuery.matches) return "light";
    return "dark";
  }

  function isReducedTransparencyEffective() {
    if (currentPrefs.reducedTransparency) return true;
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    }
    return false;
  }

  function buildSvgOpticsBank() {
    if (svgBankBuilt || typeof document === "undefined") return;
    const defs = document.getElementById("pinn-optics-defs");
    if (!defs) return;
    defs.textContent = "";

    // Build aspect-matched convex-bevel refraction lenses (7-10px optical edge bevel, 0 interior warp)
    const specs = [
      { id: "pinn-lens-pill", w: 180, h: 48, r: 24, bevel: 8, scale: 11, disp: 1.3 },
      { id: "pinn-lens-sidebar", w: 244, h: 780, r: 26, bevel: 9, scale: 14, disp: 1.4 },
      { id: "pinn-lens-topbar", w: 960, h: 64, r: 26, bevel: 9, scale: 13, disp: 1.4 },
      { id: "pinn-lens-card", w: 280, h: 160, r: 24, bevel: 9, scale: 12, disp: 1.3 },
      { id: "pinn-lens-dialog", w: 480, h: 340, r: 26, bevel: 10, scale: 13, disp: 1.3 },
    ];
    for (const s of specs) {
      const url = generateConvexBevelMap(s.w, s.h, s.r, s.bevel);
      if (url) {
        defs.appendChild(createLensFilter(s.id, url, s.scale, s.disp));
      }
    }
    svgBankBuilt = true;
  }

  function bindBackdropCanvas(canvas) {
    if (!canvas || typeof canvas.addEventListener !== "function" || boundCanvasTargets.has(canvas)) {
      return;
    }
    boundCanvasTargets.add(canvas);
    canvas.addEventListener("contextrestored", () => {
      paintBackdrop();
    });
  }

  function paintBackdrop() {
    if (typeof document === "undefined") return;
    const canvas = document.getElementById("pinn-backdrop");
    if (!canvas) return;
    bindBackdropCanvas(canvas);
    // Render at crisp low-cost sculptural resolution (320x180 upscaled smoothly by GPU);
    // only assign width/height after 2D context acquisition and only when mismatched.
    paintCanvasWallpaper(canvas, currentPrefs.wallpaper, resolveEffectivePolarity() === "light", 320, 180);
  }

  function flushBackdropOnce() {
    paintBackdrop();
    if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
      return;
    }
    if (backdropRafId && typeof window.cancelAnimationFrame === "function") {
      window.cancelAnimationFrame(backdropRafId);
    }
    let handle = 0;
    handle = window.requestAnimationFrame(() => {
      if (backdropRafId === handle) backdropRafId = 0;
      paintBackdrop();
    });
    backdropRafId = handle || 0;
  }

  function applyTheme() {
    if (typeof document === "undefined") return;
    const rootEl = document.documentElement;
    const effPolarity = resolveEffectivePolarity();
    const effReduced = isReducedTransparencyEffective();

    if (effReduced) {
      opticsMode = "reduced-transparency";
    } else if (detectSvgBackdropSupport() && currentPrefs.material === "liquid") {
      buildSvgOpticsBank();
      opticsMode = "svg-sdf";
    } else {
      opticsMode = "css-specular";
    }

    rootEl.setAttribute("data-material", currentPrefs.material);
    rootEl.setAttribute("data-wallpaper", currentPrefs.wallpaper);
    rootEl.setAttribute("data-polarity", effPolarity);
    rootEl.setAttribute("data-optics", opticsMode);
    rootEl.setAttribute("data-reduced-transparency", effReduced ? "true" : "false");
    rootEl.setAttribute("lang", currentPrefs.lang);

    paintBackdrop();

    for (const fn of listeners) {
      try {
        fn(getState());
      } catch (_err) {
        // isolate listener errors
      }
    }
  }

  function setPrefs(patch) {
    if (!patch || typeof patch !== "object") return getState();
    if (patch.material && MATERIALS.includes(patch.material)) currentPrefs.material = patch.material;
    if (patch.wallpaper && WALLPAPERS.includes(patch.wallpaper)) currentPrefs.wallpaper = patch.wallpaper;
    if (patch.polarity && POLARITIES.includes(patch.polarity)) currentPrefs.polarity = patch.polarity;
    if (typeof patch.reducedTransparency === "boolean") {
      currentPrefs.reducedTransparency = patch.reducedTransparency;
    }
    if (patch.lang === "zh-CN" || patch.lang === "en") currentPrefs.lang = patch.lang;
    savePrefs();
    applyTheme();
    return getState();
  }

  function resetDefaults() {
    const keepLang = currentPrefs.lang;
    currentPrefs = { ...DEFAULT_PREFS, lang: keepLang };
    savePrefs();
    applyTheme();
    return getState();
  }

  function getState() {
    return {
      ...currentPrefs,
      effectivePolarity: resolveEffectivePolarity(),
      effectiveReducedTransparency: isReducedTransparencyEffective(),
      opticsMode,
      svgBackdropSupported: detectSvgBackdropSupport(),
    };
  }

  function subscribe(fn) {
    listeners.push(fn);
    return () => {
      listeners = listeners.filter((x) => x !== fn);
    };
  }

  // Interactive pointer-reactive specular sheen (event-driven only, ZERO perpetual RAF)
  function bindPointerSheen() {
    if (typeof document === "undefined" || typeof window === "undefined" || typeof document.addEventListener !== "function") {
      return;
    }
    if (boundSheenTargets.has(document)) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    boundSheenTargets.add(document);
    let pending = false;
    let lastEvent = null;

    document.addEventListener(
      "pointermove",
      (ev) => {
        const target = ev.target && ev.target.closest ? ev.target.closest(".optic-interactive") : null;
        if (!target) return;
        lastEvent = { target, x: ev.clientX, y: ev.clientY };
        if (pending) return;
        pending = true;
        window.requestAnimationFrame(() => {
          pending = false;
          if (!lastEvent) return;
          const rect = lastEvent.target.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const mx = ((lastEvent.x - rect.left) / rect.width) * 100;
            const my = ((lastEvent.y - rect.top) / rect.height) * 100;
            lastEvent.target.style.setProperty("--mx", `${mx.toFixed(1)}%`);
            lastEvent.target.style.setProperty("--my", `${my.toFixed(1)}%`);
          }
          lastEvent = null;
        });
      },
      { passive: true }
    );
  }

  function updateSegmentFades(grp) {
    const max = grp.scrollWidth - grp.clientWidth;
    grp.classList.toggle("seg-fade-left", max > 1 && grp.scrollLeft > 1);
    grp.classList.toggle("seg-fade-right", max > 1 && grp.scrollLeft < max - 1);
  }

  function revealActiveSegButton(grp, active, smooth = false) {
    const max = grp.scrollWidth - grp.clientWidth;
    if (max > 1) {
      const buttons = grp.querySelectorAll(".seg-btn");
      const start = active.offsetLeft - 16;
      const end = active.offsetLeft + active.offsetWidth + 16;
      let left = grp.scrollLeft;
      if (active === buttons[buttons.length - 1]) left = max;
      else if (active === buttons[0]) left = 0;
      else if (start < left) left = start;
      else if (end > left + grp.clientWidth) left = end - grp.clientWidth;
      left = Math.max(0, Math.min(max, left));
      if (left !== grp.scrollLeft) {
        if (smooth && grp.scrollTo) grp.scrollTo({ left, behavior: "smooth" });
        else grp.scrollLeft = left;
      }
    }
    updateSegmentFades(grp);
  }

  function syncSegmentedThumbs(container, opts = {}) {
    if (typeof document === "undefined") return;
    const scope = container || document;
    const groups = scope.matches?.(".seg-control")
      ? [scope]
      : typeof scope.querySelectorAll === "function"
        ? scope.querySelectorAll(".seg-control")
        : [];
    for (const grp of groups) {
      const thumb = grp.querySelector(".seg-thumb");
      const active = grp.querySelector(".seg-btn.active");
      if (!thumb || !active) continue;
      revealActiveSegButton(grp, active, opts.smooth);
      const offset = active.offsetLeft;
      const width = active.offsetWidth;
      if (width > 0) {
        const instant = opts.smooth !== true;
        if (instant) thumb.classList?.add("no-transition");
        thumb.style.width = `${width}px`;
        thumb.style.transform = `translateX(${offset - 3}px)`;
        thumb.style.opacity = "1";
        if (instant) {
          void thumb.offsetWidth;
          thumb.classList?.remove("no-transition");
        }
      }
    }
  }

  function init() {
    loadPrefs();
    if (typeof window !== "undefined") {
      if (window.matchMedia && !boundMediaTargets.has(window)) {
        boundMediaTargets.add(window);
        systemLightQuery = window.matchMedia("(prefers-color-scheme: light)");
        const onChange = () => {
          if (currentPrefs.polarity === "system") applyTheme();
        };
        if (typeof systemLightQuery.addEventListener === "function") {
          systemLightQuery.addEventListener("change", onChange);
        }
        const rtQuery = window.matchMedia("(prefers-reduced-transparency: reduce)");
        if (typeof rtQuery.addEventListener === "function") {
          rtQuery.addEventListener("change", () => applyTheme());
        }
      }
      if (typeof window.addEventListener === "function" && !boundWindowTargets.has(window)) {
        boundWindowTargets.add(window);
        window.addEventListener(
          "pageshow",
          (ev) => {
            if (ev && ev.persisted) {
              flushBackdropOnce();
            } else {
              paintBackdrop();
            }
            syncSegmentedThumbs();
          },
          { passive: true }
        );
        const onViewportChange = () => {
          syncSegmentedThumbs();
          if (resizeTimer && typeof clearTimeout === "function") {
            clearTimeout(resizeTimer);
          }
          if (typeof setTimeout === "function") {
            resizeTimer = setTimeout(() => {
              resizeTimer = null;
              paintBackdrop();
              syncSegmentedThumbs();
            }, 120);
          } else {
            paintBackdrop();
          }
        };
        window.addEventListener("resize", onViewportChange, { passive: true });
        window.addEventListener("orientationchange", () => {
          paintBackdrop();
          onViewportChange();
        }, { passive: true });
      }
    }
    if (typeof document !== "undefined" && typeof document.addEventListener === "function" && !boundDocumentTargets.has(document)) {
      boundDocumentTargets.add(document);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
          paintBackdrop();
        }
      });
    }
    bindPointerSheen();
    applyTheme();
  }

  return {
    STORAGE_KEY,
    MATERIALS,
    WALLPAPERS,
    POLARITIES,
    DEFAULT_PREFS,
    init,
    getState,
    setPrefs,
    resetDefaults,
    subscribe,
    paintBackdrop,
    renderWallpaperToCanvas,
    updateSegmentFades,
    revealActiveSegButton,
    syncSegmentedThumbs,
    detectSvgBackdropSupport,
  };
});
