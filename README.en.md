<div align="center">

<img src="docs/logo.svg" width="92" alt="OpenWrt PINN Logo">

# OpenWrt · PINN

### Clarity and tactile control for flagship 5G pocket routers.

**Responsive Web console frontend and live interactive sandbox for OpenWrt · PINN.**<br>
Pure frontend design system with Liquid Glass optical materials, a streamlined 6+3 information architecture, and a tactile `320×480` device screen studio.<br>
Open in any browser with instant login-free entry and 10 synthetic redacted scenarios — no hardware required.

[![Online Demo](https://img.shields.io/badge/Live%20Demo-pinn.luoran.cc-006877?style=flat)](https://pinn.luoran.cc) [![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Mirror-087d8c?style=flat)](https://qybgh.github.io/mu5250-pinn-web/) [![Stars](https://img.shields.io/github/stars/qybgh/mu5250-pinn-web?style=flat&color=E5C07B)](https://github.com/qybgh/mu5250-pinn-web/stargazers) [![License](https://img.shields.io/badge/License-Apache--2.0-1d7a4e?style=flat)](LICENSE)<br>
![UI](https://img.shields.io/badge/Frontend-Zero--Dep%20Liquid%20Glass-66c0bb?style=flat) ![Responsive](https://img.shields.io/badge/Viewport-Desktop%20%2B%20Mobile%20%2B%20320×480-49606e?style=flat) ![Sandbox](https://img.shields.io/badge/Sandbox-10%20Synthetic%20Scenarios-2b5c6e?style=flat)

**[Live Demo (pinn.luoran.cc)](https://pinn.luoran.cc)** &nbsp;·&nbsp; **[Device Screen Studio](https://pinn.luoran.cc/screen/)** &nbsp;·&nbsp; **[GitHub Pages](https://qybgh.github.io/mu5250-pinn-web/)** &nbsp;·&nbsp; **[Design Spec](docs/DESIGN.md)** &nbsp;·&nbsp; **[Issues](https://github.com/qybgh/mu5250-pinn-web/issues)** &nbsp;·&nbsp; **[简体中文](README.md)** &nbsp;·&nbsp; **English**

<br>

<img src="docs/screenshots/overview-dark.png" width="900" alt="OpenWrt PINN Dark Liquid Glass Overview">

</div>

<br>

## Highlights

### 1. Liquid Glass Optical Design Language
- **3 Optical Materials × 5 Sculptural Wallpapers**: Switch live across **Liquid Glass**, **Frosted Silk**, and **Prism Ultra** paired with **Glacier**, **Amber**, **Obsidian**, **Crimson**, and **Mist**, plus **Dark / Light / System** polarity and **Reduced Transparency** accessibility mode.
- **Zero Frontend Framework Dependencies**: Built with vanilla HTML, CSS, and ES modules with zero external CDNs and self-hosted `JetBrains Mono` monospace numerals, delivering full desktop and mobile responsiveness with zero horizontal overflow.
- **Progressive Optical Enhancement**: Chromium browsers render SVG convex-bevel optical refraction (zero center distortion with subtle edge dispersion and pointer highlights), while Safari and Firefox fall back gracefully to layered CSS Specular glass.

### 2. Streamlined 6+3 Information Architecture (9 Views)
- Organizes everyday router controls into **6 Core Management views** and **3 System Settings views**, keeping key metrics and actions one tap away without deep nested menus.
- Adapts smoothly from a fixed glass sidebar and multi-column Bento grid on desktop to a single-column layout and top drawer navigation on mobile.

### 3. Tactile Device Screen Studio (`./screen/`)
- Features a realistic 3D device chassis with a clickable **physical side power key** (short press to wake/sleep, long press for the power menu).
- Supports **30+ interactive touch views** (horizontal page swipes, pull-down control center, left-edge back gesture, PIN lock, and lost-and-found QR view) sharing the same visual materials and wallpapers as the Web console.

### 4. Local-First Static Interactive Sandbox
- **Instant Login-Free Entry**: Browse all 9 views and interactions immediately, or sign out to preview the authentication flow.
- **10 Synthetic Redacted Scenarios**: Switch anytime from the footer demo bar across `5G-A`, `5G+ (SA)`, `4G+`, `EN-DC Dual`, `Weak Signal`, `SMS Full`, `No SIM`, `Stock UI Notice`, `Conflict`, and `Offline` states.
- **Zero-Dependency Build & Verification**: Ships with a built-in lexical JS/CSS minifier-bundler and automated static output verification gates.

---

## Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/overview-light.png" alt="Light Liquid Glass Theme and Network Optimization">
      <br><sub><b>Light Liquid Glass / Network</b> — 3 optical materials × 5 sculptural wallpapers</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/screen-studio.png" alt="320x480 Tactile Device Screen Studio">
      <br><sub><b>Tactile Device Screen Studio (./screen/)</b> — Realistic chassis, physical power key & 30+ touch views</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-network.png" width="320" alt="Mobile 390x844 Responsive Network Optimization View">
  <br><sub><b>Mobile Responsive (390×844)</b> — Three-mode network selector and drawer navigation with zero overflow</sub>
</p>

---

## 6+3 Information Architecture (9 Views)

| Group | Route | Capabilities |
| :--- | :--- | :--- |
| **Core (6)** | `#overview` | Live signal & carrier overview, real-time throughput, data quota, battery & thermal status, and connected client summary |
| | `#cellular` | 5G-A / 5G+ / 4G+ signal & carrier metrics, band/cell locking, manual network selection, APN profile management, and dual-SIM switching |
| | `#network` | Full Throughput / Smart Auto / Low Latency mode switcher with live status feedback and latency monitoring |
| | `#wifi` | Multi-band management (2.4G / 5G / Guest), band steering, Wi-Fi QR sharing, NFC tap-to-connect, region & RF enhancement options |
| | `#clients` | Online/offline device list, traffic counters, access control & aliases, and 15-second sensitive-data auto-masking |
| | `#messages` | SMS send/receive, full-inbox alerts & archiving, and message forwarding setup (Webhook / Bark / WeCom / Feishu / Telegram) |
| **System (3)** | `#device` | Direct power mode, reverse charging, USB mode, performance & thermal policy management, screen lock settings, and safe reboot/poweroff |
| | `#theme` | Live preview of 3 optical materials × 5 sculptural wallpapers, Dark/Light/System polarity, Reduced Transparency, and language preference |
| | `#maintenance` | Version & changelog viewer, system self-check, interface mode switch, secure connection guide, and redacted diagnostics export |

---

## Live Interactive Sandbox & Quick Start

The static demo at **[pinn.luoran.cc](https://pinn.luoran.cc)** runs entirely from `dist/` with no server-side dependencies. It includes instant login-free entry, the footer switcher for **10 synthetic redacted scenarios**, the standalone **`320×480` Device Screen Studio** (`./screen/`), and a bilingual **Trademark Notice** page (`./trademark.html`).

Zero `node_modules` dependencies — only Python 3 (local preview) and Node.js 18+ (build & verify):

```bash
git clone https://github.com/qybgh/mu5250-pinn-web.git
cd mu5250-pinn-web

# Preview the prebuilt static sandbox locally
python3 -m http.server -d dist 8080
# Web Console:          http://127.0.0.1:8080/
# Device Screen Studio: http://127.0.0.1:8080/screen/

# Rebuild dist/ from source and run automated verification gates
node scripts/build-demo.mjs --base-path ./
node scripts/verify-demo.mjs
```

### Deployment
- **Cloudflare Workers Static Assets**: Configured via [wrangler.jsonc](wrangler.jsonc) for direct static deployment of `dist/`.
- **GitHub Pages**: Automated via [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml) on pushes to `main` or manual dispatch.
- **Static Mirror / CDN**: Upload `dist/` directly or customize `scripts/deploy-cn-mirror.sh` (credentials passed via environment variables only).

---

## Repository Layout

```text
mu5250-pinn-web/
├── web/                            # 6+3 zero-framework Liquid Glass Web console frontend
├── demo/
│   └── demo-shell.js               # Static demo shell (login-free entry, 10 synthetic scenarios)
├── prebuilt/
│   └── screen/                     # Prebuilt minified interactive device screen bundle
├── design/
│   └── fonts/                      # Self-hosted JetBrains Mono fonts (OFL-1.1)
├── scripts/
│   ├── build-demo.mjs              # Static bundle builder for dist/
│   ├── minify-bundle.mjs           # Zero-dependency lexical JS/CSS minifier & bundler
│   ├── verify-demo.mjs             # Automated static bundle & hygiene verifier
│   └── deploy-cn-mirror.sh         # Mirror deployment script template
├── wrangler.jsonc                  # Cloudflare Workers Static Assets deployment config
├── dist/                           # Prebuilt minified static site (index.html, assets/, screen/, trademark.html)
├── docs/                           # DESIGN.md, logo.svg, and screenshots/
├── LICENSE                         # Apache License 2.0
├── TRADEMARK.md                    # Trademark & emblem guidelines
└── THIRD_PARTY_NOTICES.md          # Frontend license boundary & font notices
```

---

## License & Trademark

- This repository distributes **only pure frontend UI assets, the static demo shell, the prebuilt interactive screen bundle (`Apache-2.0`), and self-hosted `JetBrains Mono` fonts (`OFL-1.1`)**. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- For rules governing the project name and original emblem, see [TRADEMARK.md](TRADEMARK.md).

---

## Author & Community

| Channel | Info |
| :--- | :--- |
| **Author / Developer** | `LuoranYau` |
| **CoolApk ID** | `LuoranYau` |
| **QQ Group 1** | `1019849819` |
| **GitHub** | [@qybgh](https://github.com/qybgh) |
| **Live Interactive Demo** | [https://pinn.luoran.cc](https://pinn.luoran.cc) |
