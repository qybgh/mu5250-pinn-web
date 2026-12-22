// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — Crisp 24x24 SVG Stroke Icon Registry & Optical RF Brand Emblem
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.PinnIcons = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PATHS = {
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    signal: "M4 17v4M9 12v9M14 7v14M19 3v18",
    wifi: "M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0M12 20h.01",
    devices: "M3 4h13v10H3zM7 18h5M9.5 14v4M18 9h4v11h-4z",
    message: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 3V6a2 2 0 0 1 2-2zM7 8h10M7 12h7",
    sliders: "M4 6h5M13 6h7M4 12h10M18 12h2M4 18h2M10 18h10M9 4h4v4H9zM14 10h4v4h-4zM6 16h4v4H6z",
    palette: "M12 2a10 10 0 0 0 0 20h1.5a2.5 2.5 0 0 0 0-5H12a2 2 0 0 1 0-4h4.5A5.5 5.5 0 0 0 22 7.5 10 10 0 0 0 12 2zM7.5 10.5h.01M10.5 7.5h.01M14.5 7.5h.01",
    wrench: "M14 3a6 6 0 0 0-4 9l-7 7 2 2 7-7a6 6 0 0 0 9-4l-5 1-3-3 1-5z",
    shield: "m12 3 8 3v6c0 4-5 8-8 10-3-2-8-6-8-10V6zM8 12l3 3 5-6",
    menu: "M4 6h16M4 12h16M4 18h16",
    close: "m6 6 12 12M6 18 18 6",
    moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
    sun: "M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
    down: "M12 3v16M6 13l6 6 6-6",
    up: "M12 21V5M6 11l6-6 6 6",
    battery: "M3 6h16v12H3zM22 10v4M6 9h8v6H6",
    bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
    usb: "M12 3v15M8 7l4-4 4 4M12 14l-5-3V8M12 12l5-3V6M7 8a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM16 5h2v2h-2zM12 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    sim: "M6 3h8l4 4v14H6zM9 11h6v7H9zM12 11v7M9 14.5h6",
    qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3zM14 19h2v2h-2zM19 14h2v2h-2z",
    eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    eyeOff: "M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10.5 10.5 0 0 1 12 5c6 0 10 7 10 7a16 16 0 0 1-3.2 4.2M6.2 6.2A16 16 0 0 0 2 12s4 7 10 7a10.4 10.4 0 0 0 5.8-1.8",
    lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2",
    refresh: "M20 7v5h-5M4 17v-5h5M19 11a7 7 0 0 0-12-6M5 13a7 7 0 0 0 12 6",
    check: "m5 12 4 4L19 6",
    alert: "m12 3 10 18H2zM12 9v5M12 17h.01",
    logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h10",
    globe: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20",
    layers: "m12 3 10 5-10 5L2 8zM3 13l9 5 9-5M3 18l9 4 9-4",
    undo: "M3 9h12a5 5 0 0 1 0 10h-4M3 9l4-4M3 9l4 4",
    copy: "M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
    trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13M9 7V4h6v3",
    send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
    download: "M12 3v12M7 10l5 5 5-5M4 19h16",
    archive: "M3 5h18v4H3zM5 9v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4",
    power: "M12 3v8M6.4 6.4a8 8 0 1 0 11.2 0",
    key: "M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4",
    info: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01",
    edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    spark: "M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z",
    search: "M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
    router: "M4 11h16v9H4zM7 11V4M17 11V4M7 16h.01M11 16h.01",
    cloud: "M7 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5.5 5.5 0 0 1 0 11z",
    laptop: "M5 4h14v12H5zM2 20h20l-3-4H5z",
    phone: "M7 2h10v20H7zM10 18h4",
    tablet: "M4 2h16v20H4zM10 18h4",
    arrow: "M5 12h14M14 7l5 5-5 5",
  };

  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgIcon(name, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", className ? `icon ${className}` : "icon");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", PATHS[name] || PATHS.info);
    svg.appendChild(path);
    return svg;
  }

  // Exact monochrome concentric RF SVG emblem matching design/prototype/screen-v2/index.html
  function emblemSvg(size) {
    const sz = size || 28;
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 32 32");
    svg.setAttribute("width", String(sz));
    svg.setAttribute("height", String(sz));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "pinn-emblem");

    const p1 = document.createElementNS(SVG_NS, "path");
    p1.setAttribute("d", "M8.2 21.8 A11 11 0 1 1 23.8 21.8");
    p1.setAttribute("fill", "none");
    p1.setAttribute("stroke", "currentColor");
    p1.setAttribute("stroke-width", "2.1");
    p1.setAttribute("stroke-linecap", "round");

    const p2 = document.createElementNS(SVG_NS, "path");
    p2.setAttribute("d", "M11.2 19.3 A6.6 6.6 0 1 1 20.8 19.3");
    p2.setAttribute("fill", "none");
    p2.setAttribute("stroke", "currentColor");
    p2.setAttribute("stroke-width", "2.1");
    p2.setAttribute("stroke-linecap", "round");

    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("class", "pinn-emblem-dot");
    c.setAttribute("cx", "16");
    c.setAttribute("cy", "14.8");
    c.setAttribute("r", "2.5");

    const l = document.createElementNS(SVG_NS, "line");
    l.setAttribute("x1", "16");
    l.setAttribute("y1", "19.4");
    l.setAttribute("x2", "16");
    l.setAttribute("y2", "27.2");
    l.setAttribute("stroke", "currentColor");
    l.setAttribute("stroke-width", "2.1");
    l.setAttribute("stroke-linecap", "round");

    svg.append(p1, p2, c, l);
    return svg;
  }

  return {
    PATHS,
    svgIcon,
    emblemSvg,
  };
});
