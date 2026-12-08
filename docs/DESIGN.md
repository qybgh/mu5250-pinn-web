# PINN Design System & Responsive Console Architecture (Layer 3)

## 1. Single-Source Design Tokens

- **Source of Truth**: `design/tokens.json` and `design/web/material.css`
- **Three Orthogonal Axes**:
  - **Themes**: `light` / `dark`
  - **Surface Materials**: Material A (Frosted Glass), Material B (Crisp Card), Material C (Solid High-Contrast)
  - **Accent Palettes**: 4 semantic palettes (Graphite default + Emerald / Amber / Ocean)
- **Zero-Drift Typography**: Self-hosted `JetBrains Mono` (`OFL-1.1`) and system UI stacks with zero external CDN requests.

## 2. 3×12 Information Architecture & 36 Anchors

1. **Connectivity (组 1)**: `#overview`, `#sim` (`#sim-apn`, `#data`, `#usage`, `#roaming`), `#tuning` (`#bands`, `#mode`, `#hst`, `#neighbors`), `#wifi` (`#main`, `#clients`, `#wisp`, `#access`), `#comms` (`#sms`, `#calls`, `#voicemail`, `#forwarding`, `#sip`)
2. **Routing & Device (组 2)**: `#lan`, `#ipv6`, `#multiwan`, `#firewall`, `#forward`, `#qos`, `#tasks`, `#recovery`, `#device` (`#power`, `#usb`, `#screen`, `#perf`)
3. **System & Plugins (组 3)**: `#maintenance` (`#update`, `#boot`, `#speedtest`, `#diagnostics`, `#time`, `#backup`), `#plugins` (`#store`, `#installed`, `#sources`), `#settings` (`#appearance`, `#account`)

## 3. Standalone Demo Mode Isolation

- `web/mock/mock-adapter.js` exists **only** in the static interactive demo distribution (`dist/`) and never ships into hardware rootfs images.
- In demo mode, API calls to `/cgi-bin/u60-api` and `/cgi-bin/luci/` are answered cleanly in-browser using synthetic redacted telemetry, while the `#screen` configurator embeds the live relative `./screen/index.html` `320×480` simulator.
