# PINN Web 全功能与材质交互原型

独立、零构建依赖的原生 HTML/CSS/JS 交互原型，作为 `MU5250 PINN` v3 融合架构 **`M0` 全量原型交付先行** 的 Web 基线。

- **材质三态同构**：`A` 为首选厚磨砂基线（默认启用），`B` 为分层通透，`C` 为局部边缘折射液态玻璃（WebKit 与减透模式自动优雅降级为磨砂）；深浅主题与强调色正交独立。
- **零真实数据**：所有交互均作用于浏览器内存合成模型，不发起真实设备请求，严禁填入真实设备凭据或标识。

## 一、本地启动与评审模式

在仓库根目录执行：

```sh
node design/scripts/preview-web-materials.cjs
```

浏览器访问 <http://127.0.0.1:19120/>（亦支持直接双击打开 `index.html` 通过 `file://` 离线浏览）：

- 默认 `focus=1` 展示 `100dvh` 真实完整视口；点击顶栏右上角图层按钮（`focus=0`）展开评审控制栏，可实时切换**明暗主题、A/B/C 材质、视口尺寸、中英文、蜂窝射频场景、9 种页面状态（`normal/empty/missing/stale/offline/error/readonly/busy/unknown`）与 4 种写回结果（`ok/fail/mismatch/unknown`）**。
- 访问 <http://127.0.0.1:19120/components.html> 可独立检视全部共享控件与交互状态机规范（与主原型共用同一份 `interaction.js`）。

## 二、设计资产单源分层

基础令牌与控件全部收口至 `design/web/` 共享层，原型目录仅保留评审外壳（`.lab-*`、`.preview`）与场景编排，严禁在原型内复制控件样式：

| 职责域 | 唯一权威来源 |
| :--- | :--- |
| 颜色、字阶、间距、圆角、动效、阴影与 A/B/C 三态材质令牌 | `design/web/material.css`（镜像至 `design/tokens.json`） |
| 按钮、开关、分段胶囊、选项卡外壳、原位反馈、弹窗、抽屉、连接条、Toast | `design/web/components.css` |
| 表单布局与多字段脏检查样式 | `design/web/forms.css` |
| 任务列表行（56px 悬停单描边三列几何）与任务原语 | `design/web/tasks.css` |
| 24px 统一描边语义图标库 | `design/web/icons.js` |
| 单源中英双语词典与 `file://` 离线快照 | `design/web/locales/en.json` → `design/web/locale-en.js` |

## 三、自动化验证命令

1. **毫秒级静态一致性与纯逻辑单测（无需安装浏览器）**：

```sh
node design/scripts/build-locale-snapshot.cjs
node design/scripts/check-design-system.cjs
node design/scripts/check-web-radio.cjs
node design/scripts/check-web-task-model.cjs
```

2. **Chromium + WebKit 全视口布局、无障碍与状态回归（工具装于仓库外临时目录，报告输出至已忽略的 `design/build/`）**：

```sh
npm install --prefix /tmp/pinn-materials-tools playwright@1.65.0 @axe-core/playwright@4.10.2 pngjs@7.0.0
node /tmp/pinn-materials-tools/node_modules/playwright/cli.js install webkit
NODE_PATH=/tmp/pinn-materials-tools/node_modules \
CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
node design/scripts/check-web-materials.cjs
```

完整产品设计原则、交互档位与 `M0` v3 全量对齐规范见 [`../../../docs/DESIGN.md`](../../../docs/DESIGN.md) 与 [`../../../docs/PLAN.md`](../../../docs/PLAN.md)。
