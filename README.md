<div align="center">

<img src="docs/logo.svg" width="92" alt="OpenWrt PINN Logo">

# OpenWrt · PINN

### 把旗舰 5G 随身路由器的控制权与秩序感，真正交回你手里。

**OpenWrt · PINN 响应式 Web 控制台前端与在线互动体验站。**<br>
面向旗舰 5G 随身路由器的纯前端设计体系与静态沙盒体验 · Liquid Glass 光学材质 · 6+3 极简控制台 · 拟真机身小屏交互工坊。<br>
无需硬件设备，打开浏览器默认免登直进，页脚一键切换 10 种合成脱敏场景在线体验。

[![Online Demo](https://img.shields.io/badge/在线体验站-pinn.luoran.cc-006877?style=flat)](https://pinn.luoran.cc) [![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-备用镜像-087d8c?style=flat)](https://qybgh.github.io/mu5250-pinn-web/) [![Stars](https://img.shields.io/github/stars/qybgh/mu5250-pinn-web?style=flat&color=E5C07B)](https://github.com/qybgh/mu5250-pinn-web/stargazers) [![License](https://img.shields.io/badge/License-Apache--2.0-1d7a4e?style=flat)](LICENSE)<br>
![UI](https://img.shields.io/badge/Frontend-Zero--Dep%20Liquid%20Glass-66c0bb?style=flat) ![Responsive](https://img.shields.io/badge/Viewport-Desktop%20%2B%20Mobile%20%2B%20320×480-49606e?style=flat) ![Sandbox](https://img.shields.io/badge/Sandbox-10%20Synthetic%20Scenarios-2b5c6e?style=flat)

**[立刻在线体验 (pinn.luoran.cc)](https://pinn.luoran.cc)** &nbsp;·&nbsp; **[拟真机身小屏工坊](https://pinn.luoran.cc/screen/)** &nbsp;·&nbsp; **[GitHub Pages 镜像](https://qybgh.github.io/mu5250-pinn-web/)** &nbsp;·&nbsp; **[设计规范](docs/DESIGN.md)** &nbsp;·&nbsp; **[问题与建议](https://github.com/qybgh/mu5250-pinn-web/issues)** &nbsp;·&nbsp; **简体中文** &nbsp;·&nbsp; **[English](README.en.md)**

<br>

<img src="docs/screenshots/overview-dark.png" width="900" alt="OpenWrt · PINN 深色 Liquid Glass 主概览界面">

</div>

<br>

## 核心体验亮点

### 1. Liquid Glass 光学设计语言
- **三套光学材质 × 五款雕塑壁纸**：内置 **Liquid Glass / Frosted Silk / Prism Ultra** 三套材质，搭配 **Glacier / Amber / Obsidian / Crimson / Mist** 五款雕塑壁纸，支持 **深色 / 浅色 / 跟随系统** 极性与「减少透明度」无障碍模式实时切换。
- **零第三方前端框架依赖**：纯原生 HTML / CSS / ES 模块构建，零外部 CDN，自托管 `JetBrains Mono` 等宽数字字体，桌面与移动端全响应式零溢出。
- **光学渐进增强**：Chromium 内核启用 SVG 凸倒角光学折射（中心区域零畸变，边缘呈现微弱色散与指针高光），Safari / Firefox 等内核自动平滑降级为 CSS Specular 镜面玻璃光效。

### 2. 6+3 极简信息架构（9 个页面）
- 将随身路由器高频管理收束为 **6 个核心管理页 + 3 个系统设置页**，兼顾信息密度与操作直觉，避免深层嵌套菜单。
- 桌面端采用固定玻璃侧栏与多列自适应卡片网格，移动端自动收敛为单列布局与顶部抽屉导航，保持跨终端一致的心智模型。

### 3. 拟真机身小屏交互工坊（`./screen/`）
- 在浏览器中 1:1 还原高拟真立体设备机身外壳与可点击的**物理侧边电源键**（短按亮/息屏、长按唤出电源菜单）。
- 完整支持 **30+ 视图**的顺滑触控交互（左右滑切主屏、顶栏下拉控制中心、左缘右滑返回、锁屏 PIN 交互与失物招领二维码），与 Web 控制台共享同源材质与壁纸美学，无需硬件即可直观体验。

### 4. 全本地静态互动沙盒
- **默认免登直进**：打开在线体验站即可直接浏览全部 9 个页面与交互动效，也支持手动退出体验登录鉴权视图。
- **10 种合成脱敏场景一键切换**：页脚体验栏内置 `5G-A`、`5G+ (SA)`、`4G+`、`EN-DC 双连接`、`弱网`、`满箱短信`、`无 SIM`、`原厂界面提示`、`冲突态`、`离线态` 共 10 种全脱敏合成场景，覆盖日常使用与异常提示反馈。
- **零依赖构建与自动化验收**：内置词法级 JS/CSS 压缩打包器与静态产物验收门禁，开箱即用、可复现构建。

---

## 界面视觉一览

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/overview-light.png" alt="浅色 Liquid Glass 主题与网络优化界面">
      <br><sub><b>浅色 Liquid Glass 主题 / 网络优化</b> — 三套光学材质 × 五款雕塑壁纸实时切换</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/screen-studio.png" alt="320x480 拟真机身小屏交互工坊">
      <br><sub><b>拟真机身小屏交互工坊（./screen/）</b> — 立体机身外壳 + 物理侧边电源键 + 30+ 触控视图</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-network.png" width="320" alt="移动端 390×844 响应式网络优化界面">
  <br><sub><b>手机竖屏全响应式（390×844）</b> — 三模式网络优化切换与顶部抽屉导航，零横向溢出</sub>
</p>

---

## 6+3 极简信息架构（9 个页面）

| 分组 | 路由 | 页面体验与功能覆盖 |
| :--- | :--- | :--- |
| **核心管理（6）** | `#overview` 概览 | 实时信号与载波态势、上下行速率、流量配额、电量与温控状态、在线终端摘要 |
| | `#cellular` 蜂窝网络 | 5G-A / 5G+ / 4G+ 信号与载波详情、频段/小区锁定、手动选网、APN 接入点配置与双卡切换 |
| | `#network` 网络优化 | 全速吞吐 / 智能自动 / 低延迟三模式与实时状态切换、链路质量与延迟波动监测 |
| | `#wifi` 无线网络 | 多频管理（2.4G / 5G / 访客）、多频合一、扫码连网、NFC 一碰连、地区与射频增强参数 |
| | `#clients` 客户端管理 | 在线/离线设备列表、流量统计、访问控制与设备备注、敏感信息 15 秒自动擦除 |
| | `#messages` 短信管理 | 短信收发、满箱提醒与归档、消息转发配置（Webhook / Bark / 企微 / 飞书 / Telegram） |
| **系统设置（3）** | `#device` 设备与电源 | 直供电、反向充电、USB 模式、性能与温控策略管理、小屏锁设置与安全重启/关机 |
| | `#theme` 外观主题 | 三套光学材质 × 五款雕塑壁纸实时预览、深浅/跟随系统极性、减少透明度与语言偏好 |
| | `#maintenance` 维护与关于 | 版本与更新日志、系统自检、界面模式切换、安全连接指引与脱敏诊断导出 |

---

## 在线体验与静态构建流程

```mermaid
flowchart LR
  Web["web/<br/>6+3 零框架 Liquid Glass 控制台"] --> Build["scripts/build-demo.mjs + minify-bundle.mjs<br/>+ demo/demo-shell.js 静态演示壳层"]
  Screen["prebuilt/screen/<br/>预构建拟真小屏静态运行包"] --> Build
  Fonts["design/fonts/<br/>JetBrains Mono (OFL-1.1)"] --> Build
  Build --> Dist["dist/ 纯静态压缩产物<br/>index.html · assets/ · screen/ · trademark.html"]
```

在线互动体验站 **[pinn.luoran.cc](https://pinn.luoran.cc)** 完全由 `dist/` 纯静态托管，零后端依赖：
- **Web 控制台（`/`）**：默认免登直进，页脚可随时切换 10 种合成脱敏场景，直观验证正常态、冲突态、离线态与隐私自动遮蔽；
- **拟真机身小屏工坊（`./screen/`）**：立体机身外壳 + 可交互物理侧边电源键 + 30+ 视图完整触控体验；
- **商标与合规页（`./trademark.html`）**：中英双语收录项目名称与原创标识使用规范。

---

## 快速开始（本地预览、构建与自检）

零 `node_modules` 第三方构建依赖，仅需 Python 3（本地预览）与 Node.js 18+（构建与验收）：

```bash
# 1. 克隆仓库
git clone https://github.com/qybgh/mu5250-pinn-web.git
cd mu5250-pinn-web

# 2. 本地预览预构建的静态体验站
python3 -m http.server -d dist 8080
# Web 控制台：http://127.0.0.1:8080/
# 拟真小屏工坊：http://127.0.0.1:8080/screen/

# 3. 修改源码后重建 dist/ 并运行自动化验收门禁
node scripts/build-demo.mjs --base-path ./
node scripts/verify-demo.mjs
```

### 自动化部署
- **Cloudflare Workers Static Assets**：内置 [wrangler.jsonc](wrangler.jsonc)，可直接部署 `dist/` 至边缘静态托管。
- **GitHub Pages**：内置 [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)，推送至 `main` 分支或手动触发即可自动构建并发布。
- **国内静态托管 / CDN**：可直接上传 `dist/`，或使用同步脚本模板 `scripts/deploy-cn-mirror.sh`（凭证仅经环境变量传入）。

---

## 项目结构

```text
mu5250-pinn-web/
├── web/                            # 6+3 零框架 Liquid Glass Web 控制台前端源码
├── demo/
│   └── demo-shell.js               # 静态演示壳层（默认免登直进、10 种合成脱敏场景模拟）
├── prebuilt/
│   └── screen/                     # 预构建压缩拟真小屏静态运行包
├── design/
│   └── fonts/                      # 自托管 JetBrains Mono 字体与 OFL-1.1 许可
├── scripts/
│   ├── build-demo.mjs              # 从 web/ + prebuilt/screen/ + demo/ 打包生成纯静态 dist/
│   ├── minify-bundle.mjs           # 零依赖词法级 JS/CSS 压缩打包模块
│   ├── verify-demo.mjs             # 静态产物完整性、路径与合规自动化校验门禁
│   └── deploy-cn-mirror.sh         # 国内对象存储 / 边缘托管同步脚本模板
├── wrangler.jsonc                  # Cloudflare Workers Static Assets 部署配置
├── dist/                           # 预构建纯静态压缩产物（index.html、assets/、screen/、trademark.html）
├── docs/
│   ├── DESIGN.md                   # 纯前端视觉光学、6+3 布局与拟真小屏交互设计规范
│   ├── logo.svg                    # PINN 原创品牌标识
│   └── screenshots/                # 深色概览 / 浅色主题 / 拟真小屏工坊 / 移动端网络优化截图
├── .github/workflows/              # GitHub Pages 自动化构建发布流水线
├── export-manifest.json            # 发布文件清单与校验元数据
├── LICENSE                         # Apache License 2.0
├── TRADEMARK.md                    # 项目名称与原创标识使用规范
└── THIRD_PARTY_NOTICES.md          # 纯前端开源许可与第三方字体声明
```

---

## 开源许可与商标说明

- 本仓库仅分发纯前端界面、静态演示壳层、预构建小屏交互运行包（`Apache-2.0`）与自托管 `JetBrains Mono` 字体（`OFL-1.1`），详见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 项目名称与原创标识的使用规则见 [TRADEMARK.md](TRADEMARK.md)。

---

## 作者与交流社区

如果你对 **OpenWrt · PINN** 的 Liquid Glass 零框架前端设计体系、响应式交互体验或拟真机身小屏工坊感兴趣，欢迎加入交流或点一个 **Star ⭐** 支持！

| 渠道 | 信息 |
| :--- | :--- |
| **作者 / 开发者** | `LuoranYau` |
| **酷安 ID** | `LuoranYau` |
| **QQ 交流群 1** | `1019849819` |
| **GitHub** | [@qybgh](https://github.com/qybgh) |
| **在线互动演示站** | [https://pinn.luoran.cc](https://pinn.luoran.cc) |
