<div align="center">

<img src="docs/logo.svg" width="92" alt="OpenWrt PINN Logo">

# OpenWrt · PINN (MU5250)

### Reclaiming clarity and control for the flagship ZTE U60 Pro (MU5250) 5G pocket router.

**Zero-dependency responsive Web console, single-source glass design system, and 1:1 `320×480` screen studio.**<br>
Built for **ZTE U60 Pro (`MU5250` / Qualcomm `SDX75` / Wi-Fi 7)** running OpenWrt `25.12.6`.<br>
Try the full 36-anchor experience directly in your browser — no hardware required.

[![Online Demo](https://img.shields.io/badge/Live%20Demo-pinn.luoran.cc-006877?style=flat)](https://pinn.luoran.cc) [![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Mirror-087d8c?style=flat)](https://qybgh.github.io/mu5250-pinn-web/) [![Stars](https://img.shields.io/github/stars/qybgh/mu5250-pinn-web?style=flat&color=E5C07B)](https://github.com/qybgh/mu5250-pinn-web/stargazers) [![License](https://img.shields.io/badge/License-Apache--2.0-1d7a4e?style=flat)](LICENSE)

**[Live Demo (pinn.luoran.cc)](https://pinn.luoran.cc)** &nbsp;·&nbsp; **[GitHub Pages](https://qybgh.github.io/mu5250-pinn-web/)** &nbsp;·&nbsp; **[Issues](https://github.com/qybgh/mu5250-pinn-web/issues)** &nbsp;·&nbsp; **[Simplified Chinese](README.md)** &nbsp;·&nbsp; **English**

<br>

<img src="docs/screenshots/overview-dark.png" width="900" alt="OpenWrt PINN Dark Frosted Glass Overview">

</div>

<br>

## Why Build OpenWrt · PINN from Scratch?

The **ZTE U60 Pro (`MU5250`)** packs remarkable hardware — Snapdragon X75 5G-A modem, tri-band Wi-Fi 7, a 10,000 mAh battery with PM7550B power management, and a 3.5-inch `320×480` touchscreen — yet stock firmware locks down cellular controls, lacks true zero-current bypass charging, and leaves mobile browser administration clunky.

Instead of patching legacy router tables, this project rethinks the whole experience around four principles:
1. **Design-first single source of truth**: One token file (`design/tokens.json` + `design/web/material.css`) drives Desktop Web, Mobile Web, and the `320×480` touchscreen studio.
2. **Non-destructive A/B dual-slot safety**: Keeps the factory slot intact for one-click return-to-stock alongside an isolated `:2222` rescue SSH channel and signed dual-directory OTA rollback.
3. **Real hardware control**: True `0 mA` PM7550B bypass charging at any SOC, native C/FreeType 60fps `320×480` UI engine with `SIGHUP` hot reload, 5G SA band/cell locking, HST mode, VoNR, Smart WISP, and a 3-tier plugin store with shell-less LuCI SSO embedding.
4. **Open Layer 3 frontend (`Apache-2.0`)**: This repository open-sources the complete zero-dependency Web frontend, PINN design system, and standalone interactive demo sandbox (`src/mock-adapter.js`) so anyone can preview or build upon it immediately.

## Highlights & Visual Showcase

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/overview-light.png" alt="Light Theme">
      <br><sub><b>Light Material A</b> — Instant dark/light & A/B/C material switching</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/screen-studio.png" alt="320x480 Screen Studio">
      <br><sub><b>320×480 Screen Studio (#screen)</b> — Live 1:1 simulator & 13-tile configurator</sub>
    </td>
  </tr>
</table>

- **3×12 IA / 36 Anchors**: Full responsive layout (`1440×900` to `390×844`, zero horizontal overflow).
- **Zero Frameworks / Zero External CDNs**: Pure HTML/CSS/ES Modules with self-hosted `JetBrains Mono` (`OFL-1.1`).
- **Standalone Static Sandbox**: Run `python3 -m http.server -d dist 8080` or rebuild via `node scripts/build-demo.mjs --base-path ./`.

## Author & Community

- **Author**: `LuoranYau`
- **GitHub**: [@qybgh](https://github.com/qybgh) · **Live Demo**: [https://pinn.luoran.cc](https://pinn.luoran.cc)

## License

[Apache-2.0](LICENSE) + [OFL-1.1](design/fonts/OFL-JetBrains-Mono.txt) (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).

For use of the project name and original signal logo, see [TRADEMARK.md](TRADEMARK.md).
