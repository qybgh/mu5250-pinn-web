# Third-Party Notices & License Boundary

This repository distributes **only pure frontend UI assets, the static demo shell, the prebuilt interactive device screen bundle, and self-hosted fonts** under the **Apache License 2.0** and **SIL Open Font License 1.1 (`OFL-1.1`)**.

It does **not** contain or distribute any underlying system implementation, firmware, native binaries, private backups, or vendor proprietary components.

---

## 1. OpenWrt · PINN Web Console & Interactive Screen Studio

- **License**: Apache License 2.0 (see [`LICENSE`](LICENSE))
- **Copyright**: `Copyright 2026 The OpenWrt-PINN Authors`
- **Included Assets**:
  - `web/` — Zero-dependency 6+3 Liquid Glass Web console frontend source
  - `prebuilt/screen/` — Prebuilt minified `320×480` interactive device screen static runtime bundle
  - `demo/` & `scripts/` — Static demo shell (`demo/demo-shell.js`), zero-dependency lexical JS/CSS minifier/bundler (`scripts/minify-bundle.mjs`), build/verification scripts (`scripts/build-demo.mjs`, `scripts/verify-demo.mjs`), and mirror deployment template
  - `dist/` — Prebuilt minified static demo site (`index.html`, `assets/`, `screen/`, `trademark.html`, `.nojekyll`)

## 2. Built-in Zero-Dependency QR Matrix Encoder (`qrcode.js`)

- **Component**: `web/js/qrcode.js` (bundled into `dist/assets/pinn-app.min.js` and `prebuilt/screen/screen.min.js`)
- **License**: Apache License 2.0 (clean-room JavaScript QR Code Model 2 implementation)

## 3. JetBrains Mono Font

- **Component**: `JetBrains Mono` v2.304 (`design/fonts/JetBrainsMono-Regular.ttf`, `design/fonts/metric.woff2`)
- **License**: SIL Open Font License 1.1 (`OFL-1.1`)
- **Full License Text**: [`design/fonts/OFL-JetBrains-Mono.txt`](design/fonts/OFL-JetBrains-Mono.txt)

---

## Trademark Notice

The Apache License 2.0 does not grant permission to use project trademarks or logos beyond fair reference. For rules governing the project name and original emblem, see [`TRADEMARK.md`](TRADEMARK.md).
