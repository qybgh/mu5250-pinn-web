# PINN v3 双端全量交互主原型（`M0` 原型交付先行基线）

本目录承载 `MU5250 PINN` v3 融合架构的**唯一共享设计令牌系统**与**双端（PINN Web 3×12 全景 + 机身 `320×480` `1+N+P` 小屏）可交互主原型**（`Apache-2.0`）。详细视觉与交互规范见 [`../../docs/DESIGN.md`](../../docs/DESIGN.md)，实施里程碑见 [`../../docs/PLAN.md`](../../docs/PLAN.md)。

## 一、一键启动本地双端预览服务

在仓库根目录执行：

```sh
node design/scripts/preview-web-materials.cjs
```

服务默认仅监听本机回环 `127.0.0.1:19120`（亦支持直接双击 `index.html` 通过 `file://` 离线打开）：

| 预览入口 | 访问地址 | 覆盖范围 |
| :--- | :--- | :--- |
| **PINN Web 3×12 全景主原型** | <http://127.0.0.1:19120/> | 固定 3 组 12 个一级入口、36 个 `#锚点` 分区、A/B/C 三态磨砂材质、深浅双主题、中英双语（4093 键）、敏感字段默认防窥遮蔽、四重护栏合规 IMEI 可选插件、以及内嵌实时联动的 `#screen` 小屏编排工坊 |
| **`320×480` 机身小屏独立工作台** | <http://127.0.0.1:19120/screen/> | 带物理按键/事件模拟面板（短按电源键、插拔 USB-C、VoNR 来电抢占、高铁 `HST`、真旁路供电）的 `1 + N + P` 全触控交互模拟器，内置可实玩的 60fps `Pocket Arcade`（贪吃蛇 & 2048）与长按顶栏 0.6s 安全退出机制 |
| **交互组件与状态机规范表** | <http://127.0.0.1:19120/components.html> | 展示单源共享控件全部正常/加载/失败/不一致/未知写回态 |

## 二、全套自动化设计门禁与回归命令

1. **毫秒级单源令牌、4093 键双语词典与核心逻辑单测（无需浏览器）**：

```sh
node design/scripts/build-locale-snapshot.cjs
node design/scripts/check-design-system.cjs
node design/scripts/check-web-radio.cjs
node design/scripts/check-web-task-model.cjs
```

2. **`M0` 双端全视口布局、无障碍、跨端 `postMessage` 桥、英文零中文残留与 `ST77926` `RGB565` 抖动色深回归**：

```sh
NODE_PATH=/tmp/pinn-proto-tools/node_modules \
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
node design/scripts/check-v3-m0.cjs

NODE_PATH=/tmp/pinn-proto-tools/node_modules \
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
node design/scripts/check-web-products-states.cjs

NODE_PATH=/tmp/pinn-proto-tools/node_modules \
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
node design/scripts/check-proto-i18n-file.cjs

NODE_PATH=/tmp/pinn-proto-tools/node_modules \
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
node design/scripts/render_ui_prototypes.cjs
```

> 所有截图与 `RGB565` 帧均输出至已 Git 忽略的 `design/build/` 目录；原型全程仅使用 100% 合成匿名示例数据，绝不发起任何外部请求或接触真实设备凭据。
