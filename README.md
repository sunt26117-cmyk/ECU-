# ECU 硬件工程工作台 V29

桌面端、离线优先。详细的升级步骤、模块说明、测试命令和限制见 [V29 维护指南](docs/V29.md)。

下载源码后可以直接打开 [预构建的 V29 离线 HTML](public/downloads/ECU_硬件工程工作台_V26_离线单文件.html)。文件名中的 V26 沿用旧下载地址，浏览器标题标记实际应用版本。首次切换前，请从原工作台导出含附件的完整 JSON。

开发环境使用 Node.js 24，执行 `npm ci` 和 `npm run dev`。发布前先执行 `npm run build:singlefile`，再执行 `npm run build`。
