# Web 与小屏等宽数字字体

`JetBrains Mono Regular` v2.304，采用 **SIL Open Font License 1.1**（见同目录 [`OFL-JetBrains-Mono.txt`](OFL-JetBrains-Mono.txt)），上游项目：<https://github.com/JetBrains/JetBrainsMono>。

- 完整 TTF（`JetBrainsMono-Regular.ttf`）SHA-256：`a0bf60ef0f83c5ed4d7a75d45838548b1f6873372dfac88f71804491898d138f`
- Web ASCII 子集（`metric.woff2`）SHA-256：`c370ad421fb468ee1c741737e8e70c04e1e8b180b757da8d4b035deb0a84b004`
- 用途边界：正文统一使用系统无衬线字体栈；本字体仅用于速率、射频指标、电量、时钟等数字槽位（`tabular-nums`），确保数值跳变零重排。

如需重新生成 `U+0020–007E` ASCII 子集：

```sh
pyftsubset design/fonts/JetBrainsMono-Regular.ttf --unicodes=U+0020-007E --flavor=woff2 --output-file=design/fonts/metric.woff2
```
