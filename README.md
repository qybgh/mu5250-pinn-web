<div align="center">

<img src="docs/logo.svg" width="92" alt="OpenWrt PINN Logo">

# OpenWrt · PINN (MU5250)

### 把旗舰 5G 随身 Wi-Fi 的控制权与秩序感，真正交回你手里。

**专为中兴 U60 Pro（`MU5250` / Qualcomm `SDX75`）从零打造的 OpenWrt 25.12.6 融合系统前端与设计体系。**<br>
零第三方框架依赖 · 单源材质令牌 · 3 组 12 入口 / 36 锚点全响应式后台 · `320×480` 机身屏幕 1:1 工坊。<br>
无需实机硬件，打开浏览器即可零门槛在线体验完整交互。

[![Online Demo](https://img.shields.io/badge/在线体验站-pinn.luoran.cc-006877?style=flat)](https://pinn.luoran.cc) [![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-备用镜像-087d8c?style=flat)](https://qybgh.github.io/mu5250-pinn-web/) [![Stars](https://img.shields.io/github/stars/qybgh/mu5250-pinn-web?style=flat&color=E5C07B)](https://github.com/qybgh/mu5250-pinn-web/stargazers) [![License](https://img.shields.io/badge/License-Apache--2.0-1d7a4e?style=flat)](LICENSE)<br>
![Hardware](https://img.shields.io/badge/Device-ZTE%20U60%20Pro%20(MU5250)-183443?style=flat) ![SoC](https://img.shields.io/badge/SoC-Snapdragon%20X75%20%2B%20Wi--Fi%207-233a48?style=flat) ![UI](https://img.shields.io/badge/Frontend-Zero--Dep%20Vanilla%20JS%2FCSS-66c0bb?style=flat) ![Responsive](https://img.shields.io/badge/Viewport-Desktop%20%2B%20Mobile%20%2B%20320×480-49606e?style=flat)

**[立刻在线体验 (pinn.luoran.cc)](https://pinn.luoran.cc)** &nbsp;·&nbsp; **[GitHub Pages 镜像](https://qybgh.github.io/mu5250-pinn-web/)** &nbsp;·&nbsp; **[问题与建议](https://github.com/qybgh/mu5250-pinn-web/issues)** &nbsp;·&nbsp; **简体中文** &nbsp;·&nbsp; **[English](README.en.md)**

<br>

<img src="docs/screenshots/overview-dark.png" width="900" alt="OpenWrt · PINN 深色磨砂玻璃主概览界面">

</div>

<br>

## 我为什么要从零重做 U60 Pro（MU5250）的固件与后台？

刚拿到 **中兴 U60 Pro（`MU5250`）** 的时候，它的硬件底子其实非常惊艳：高通 `SDX75` 5G-A 基带、`WCN7851` Wi-Fi 7 三频无线、`10,000 mAh` 大电池配 `PM7550B` 电源管理芯片，还有一块 **3.5 英寸 `320×480` 触控彩屏**。

但真正把它当主力随身路由和桌面备网用了一段时间后，几个痛点越来越让人难受：

- **原厂后台过于封闭，高阶能力全被锁死**：锁频段、锁小区、高铁 4G→5G 快速回升、Smart WISP 智能中继、5G VoNR 语音通话、真零流旁路保电，硬件明明都支持，软件却不给用。
- **长期插电当主路由伤电池**：常规电池保护只是固定电量区间反复充放，没有把 `PM7550B` 硬件级 `0 mA` 旁路供电的潜力榨出来，用久了既发热又焦虑电池鼓包。
- **老旧路由器后台在手机上几乎没法用**：随身 Wi-Fi 80% 的操作场景其实是在手机上完成的，但传统 LuCI 表格堆砌、字小难点、和各类插件风格割裂；而设备自带的 3.5 寸小屏也只停留在固定页面，无法自由编排想看的指标。
- **刷机心理门槛太高，怕变砖更怕回不去原厂**：一旦动了系统分区或改乱基带参数，小白用户很容易把一台旗舰设备刷成砖。

于是我决定不再做“缝缝补补的脚本合集”，而是从设计系统到系统底座**整套重做**：

1. **先画原型、立秩序，再写代码**：自研 **PINN** 设计语言，只用一份单源令牌文件驱动 Web 桌面端、手机竖屏端与 `320×480` 机身小屏，确保三端视觉、术语和交互完全统一。
2. **用“不碰原厂槽位”的工程底线换彻底安心**：以 OpenWrt `25.12.6` 软接管架构运行在候选槽，受保护原厂槽始终完整无损，配套独立 `:2222` 救援通道、双目录签名 OTA 与 90 秒看门狗自动回滚，随时一键无损切回原厂。
3. **硬件能力全部真落地、拒绝“假开关”**：从 PM7550B 任意电量 `0 mA` 真旁路、纯 C 硬件守护栈、`320×480` 60fps 原生小屏引擎到三端跨平台直刷工具（Windows / macOS / Android），每一项都在真机上闭环验证。
4. **把纯前端与设计系统彻底开源**：为了让社区每一位玩家在**拿到设备或刷机前**就能先亲自体验，并方便开发者复用这套零依赖的路由器前端框架，我将 Layer 3 前端源码、PINN 设计令牌与纯静态互动沙盒完整以 **`Apache-2.0`** 开源在本仓库，并托管了无需后端即可交互的在线体验站 **[pinn.luoran.cc](https://pinn.luoran.cc)**。

---

## 界面视觉一览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/overview-light.png" alt="浅色瓷白磨砂主题">
      <br><sub><b>浅色磨砂主题（Material A · Light）</b> — 单源令牌一键深浅切换</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/screen-studio.png" alt="320x480 机身小屏工坊">
      <br><sub><b>320×480 机身屏幕工坊（#screen）</b> — 1:1 实时互动预览 + 13 种磁贴编排</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-store.png" width="320" alt="移动端 390px 三层插件商店">
  <br><sub><b>手机竖屏全响应式（390×844）</b> — 三层多源插件商店与移动端导航抽屉</sub>
</p>

---

## 六大核心亮点

### 1. 真零流硬件旁路保电（PM7550B `0 mA`）
- 通过高通 PMIC 底层控制节点实现**任意电量点真正切断电池充入电流**（实测电池电流接近 `0 mA`，由外部 VBUS 直接供电），告别插电长期当固定路由导致的发热与电池循环损耗。
- Web 端 `#power` 提供四态策略一键切换（充满 / 80% 保护 / 自定义 SOC 阈值滑块 / 立即旁路），并带多时间跨度电量与温控曲线。

### 2. `320×480` 60fps 原生小屏引擎 & Web 1:1 屏幕工坊
- 设备端采用纯 C + FreeType 驱动的 `1+N+P` 双模触控小屏架构（灵动首屏 `1` + 自定义领域页 `N` + 插件页 `P`），流畅度拉满且支持失物招领二维码与熄屏状态保护。
- Web 端 `#screen` 内置 **1:1 双向实时联动的 `320×480` 交互预览框**，支持所见即所得编排 13 种数据磁贴、调整锁屏风格与隐私策略，保存后向设备引擎发送 `SIGHUP` **无闪烁热重载**，并可拉取真实设备帧缓冲实拍快照。

### 3. 原生 PINN 设计体系：零框架、三轴材质、3×12 全响应式
- **零 React / Vue / Tailwind 运行时负担**：纯原生 HTML + CSS + ES Module 构建，零外链 CDN、字体自托管（`JetBrains Mono`），页面加载瞬间完成，低内存嵌入式路由毫无压力。
- **三轴实时外观引擎**：**深色 / 浅色** × **材质 A（磨砂玻璃）/ B（轻透卡片）/ C（液态边缘折射）** × **4 组语义强调色** × **中/英双语** × **SI/IEC 流量单位** 全站实时无刷新切换。
- **桌面与移动端同等一等公民**：桌面端固定磨砂侧栏 + 全局命令搜索（`⌘K`），移动端自动切换原生抽屉导航与单手触控卡片，36 个 `#锚点` 全程零横向溢出。

### 4. 三层多源插件商店 + 无壳 LuCI SSO 沙盒
- **纯净 1A 底座，按需扩展**：基础固件坚持零预装第三方代理，保持极速启动与洁净内存。
- **三层插件生态（`#store` / `#installed` / `#sources`）**：① ECDSA P-256 签名精选生态源（OpenClash / Mihomo、AdBlock、lpac eSIM、Pocket Arcade 掌上游戏厅、Tailscale、Lucky 等）；② OpenWrt `25.12.6`（`aarch64_cortex-a53`）官方软件库在线检索；③ 本地 `.apk` 上传与自定义 HTTPS 软件源（全程 `mu5250-kernel-lock` ABI 防呆拦截）。
- **无壳 LuCI 沙盒**：安装任意社区 `luci-app-*` 插件后，自动剥离重复顶栏与侧栏，复用同源 Cookie SSO 无缝嵌入 PINN 界面，视觉不再“穿越回十年前”。

### 5. 5G-A 蜂窝深度掌控 & Wi-Fi 7 三频 + Smart WISP
- **蜂窝与射频（`#sim` / `#tuning`）**：实时展示 5G SA/NSA 载波聚合（NR CA）、PCI、RSRP/RSRQ/SINR 指标；支持双卡热切、高铁增强模式（15s 激进 4G→5G 回升）、频段与邻区锁定。
- **无线与语音（`#wifi` / `#wisp` / `#calls`）**：支持 2.4G / 5G / 6G Wi-Fi 7 与 MLO、中文 UTF-8 SSID、扫码连网二维码、Smart WISP 智能中继自动回落，以及 5G VoNR 语音拨号与通话录音界面。

### 6. 无损 A/B 双槽安全底盘 & 全平台直刷体验
- **原厂槽受保护零污染**：系统仅在候选槽运行，保留独立 `:2222` 救援 SSH、双目录原子签名 OTA（ECDSA P-256 验签）与 90 秒自检看门狗自动回滚，随时可一键无损还原回原厂系统。
- **三端配套安装工具（Windows / macOS / Android）**：支持桌面端与安卓手机直连部署、自动备份对账与原厂无 SSH 引导。

---

## 完整信息架构（3 组 12 入口 · 36 个 `#锚点`）

| 分组 | 导航入口 | 覆盖页面锚点 |
| :--- | :--- | :--- |
| **常用** | **概览** · **蜂窝上网** · **无线网络** · **客户端** · **通话与消息** | `#overview` · `#sim` `#bands` `#tuning` `#data` `#usage` · `#wifi` `#wisp` `#mesh` · `#clients` `#access` · `#sms` `#calls` `#voicemail` `#forwarding` |
| **高级设置** | **局域网与路由** · **安全与访问** · **自动化** | `#lan` `#dhcp` `#ipv6` `#multiwan` `#dns` · `#firewall` `#forward` `#qos` `#vpn` · `#tasks` `#triggers` |
| **系统** | **设备** · **维护** · **插件中心** · **偏好设置** | `#power` `#usb` `#screen` `#perf` · `#update` `#boot` `#speedtest` `#diagnostics` `#backup` · `#store` `#installed` `#sources` · `#appearance` `#account` |

---

## 架构设计：同一套前端，实机与静态演示无缝双模

```mermaid
flowchart LR
  Tokens["design/tokens.json + material.css<br/>单源设计令牌 (深浅 × 材质 × 强调色)"] --> WebUI["web/src/*<br/>PINN 3×12 零框架前端源码"]
  Tokens --> ScreenUI["design/prototype/screen/*<br/>320×480 小屏实时交互模拟器"]
  WebUI --> Device["MU5250 实机部署<br/>uhttpd + ubus/HTTP 网关"]
  WebUI --> Sandbox["静态体验站构建 (build-demo.mjs)<br/>注入 web/mock/mock-adapter.js"]
  ScreenUI --> Sandbox
  Sandbox --> Dist["dist/ 纯静态产物<br/>pinn.luoran.cc · GitHub Pages"]
```

- **实机构建**（`web/scripts/build-web.mjs`）严格排除 `mock-adapter.js`，直连设备端真实 API。
- **演示站构建**（`scripts/build-demo.mjs`）自动叠加 `src/mock-adapter.js` 合成脱敏沙盒，在浏览器内完整模拟全部 36 个锚点、VoNR 语音通道与小屏双向联动，**零后端、零真实隐私数据、相对路径 `./` 随处可托管**。

---

## 快速开始（本地预览 & 二次开发）

无需安装庞大的 `node_modules`，零第三方构建依赖：

```bash
# 1. 克隆仓库
git clone https://github.com/qybgh/mu5250-pinn-web.git
cd mu5250-pinn-web

# 2. 直接本地预览预构建的静态演示站
python3 -m http.server -d dist 8080
# 打开浏览器访问 http://127.0.0.1:8080/

# 3. 修改 design/ 或 web/ 源码后一键重建 dist/（需要 Node.js 18+）
node scripts/build-demo.mjs --base-path ./
```

### 自动化发布
- **GitHub Pages**：内置 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)，推送至 `main` 分支或手动触发即自动构建并发布。
- **国内静态托管 / CDN**：直接上传 `dist/` 目录至 Cloudflare Workers Static Assets、阿里云 OSS、腾讯云 COS 或 EdgeOne，也可使用内置模板 `scripts/deploy-cn-mirror.sh`（凭证通过环境变量传入，绝不硬编码密钥）。

---

## 项目结构

```text
mu5250-pinn-web/
├── design/                 # 单源设计令牌、材质 CSS、图标、中英词典、JetBrains Mono 字体与 320×480 小屏原型
├── web/                    # PINN 响应式 Web 控制台源码、静态演示沙盒 (web/mock/mock-adapter.js) 与构建脚本
├── dist/                   # 预构建静态互动体验站产物（可直接托管或离线预览）
├── docs/
│   ├── DESIGN.md           # PINN 设计系统与 3×12 信息架构规范
│   ├── logo.svg            # PINN 品牌标识
│   └── screenshots/        # 深色 / 浅色 / 320×480 小屏工坊 / 移动端实拍演示图（合成脱敏数据）
├── scripts/
│   ├── build-demo.mjs      # 从 design/ + web/ 重建静态演示站 dist/
│   └── deploy-cn-mirror.sh # 国内对象存储 / 边缘托管同步脚本模板
├── .github/workflows/      # GitHub Pages 自动化构建发布流水线
├── export-manifest.json    # 发布文件清单与全量 SHA-256 校验表
├── LICENSE                 # Apache License 2.0
└── THIRD_PARTY_NOTICES.md  # 第三方组件与 JetBrains Mono OFL-1.1 声明
```

---

## 开源许可与仓库边界

- 项目名称与原创信号徽标的使用规则见 [TRADEMARK.md](TRADEMARK.md)。
- **本仓库开源协议**：`Apache-2.0`（`design/`、`web/`、`dist/`）+ `OFL-1.1`（自托管 `JetBrains Mono` 字体，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）。
- **清晰分层边界**：本仓库严格聚焦 **Layer 3 纯前端 UI、设计系统与交互演示沙盒**，包含自动化合规门禁（`export-manifest.json` 全量校验），绝不包含任何设备私有数据、签名私钥、闭源基带或第三方受限源码。

---

## 作者与交流社区

如果你对 **MU5250 / ZTE U60 Pro OpenWrt · PINN** 固件生态、硬件旁路保电、320×480 小屏开发或零框架路由器前端设计感兴趣，非常欢迎交流反馈；觉得项目做得用心的话，也欢迎顺手点一个 **Star ⭐** 支持！

| 渠道 | 信息 |
| :--- | :--- |
| **作者 / 开发者** | `LuoranYau` |
| **酷安 ID** | `LuoranYau` |
| **QQ 交流群 1** | `1019849819` |
| **GitHub** | [@qybgh](https://github.com/qybgh) |
| **在线互动演示站** | [https://pinn.luoran.cc](https://pinn.luoran.cc) |
