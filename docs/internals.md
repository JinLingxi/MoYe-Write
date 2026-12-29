# 项目内部是怎样工作的

墨页保留 Markdown 原稿，在预览和复制时分别生成适合目标平台的内容。打开示例里的判别式表格，就能沿着下面四步理解它的实现。

| 环节 | 代码入口 | 以判别式为例 |
| --- | --- | --- |
| 读取与编辑 | [app.js](../dist/assets/app.js)、[latex-editor.js](../dist/assets/latex-editor.js)、[word.js](../dist/assets/word.js) | 键入 LaTeX，或从 Word 转成编辑器能处理的原稿。补全、模板和撤销都作用于原稿。 |
| 排版 | [render.js](../dist/assets/render.js)、[math-config.js](../dist/assets/math-config.js)、[themes.js](../dist/assets/themes.js) | 从 Markdown 构造文章，识别单元格里的公式，为预览生成 MathJax SVG，并应用主题。 |
| 适配复制 | [render.js](../dist/assets/render.js)、[clipboard.c](../desktop/clipboard.c) | 知乎表格只将可可靠转换的符号表达式展开为普通字符；分式、根式等采用表下编号。B 站展开表格，复杂式转 PNG。Windows 剪贴板同时提供 HTML 与 Unicode 纯文本。 |
| 留存和迁移 | [local.js](../dist/assets/local.js)、[disk.js](../dist/assets/disk.js) | 草稿状态写入本地存储，图片和历史使用 IndexedDB。导出文稿包时将本地图片引用改写到包内路径，重新导入时恢复关联。 |

## 公式排版与截图识别

输入现成 LaTeX 时，用随包分发的 MathJax 排版。读截图才会走 [公式识别 Worker](../dist/assets/formula-ocr-worker.js)：联网加载识别模型和运行组件，在本机推理，把可编辑的 LaTeX 交还给作者。两条路径独立，因此模型下载失败时可以继续输入、预览和复制公式。

## 为什么要区分三种 ZIP

- **项目源码包**包含 `package.json`、网页、Windows 外壳源码和构建脚本，供开发者运行或部署。
- **文稿包与全部备份**由编辑器生成，含 `manifest.json` 和稿件，带图时包含图片。它们从编辑器的「导入」入口恢复。
- **发布图片包**面向目标平台编辑器。粘贴遗漏图片时可以人工补传。

## 三种运行环境

| 环境 | 界面从哪里来 | 数据与运行时 |
| --- | --- | --- |
| 本地开发 | [scripts/dev.mjs](../scripts/dev.mjs) 提供网页并连接 [worker/server.mjs](../worker/server.mjs) | 浏览器保存本地草稿，开发服务使用测试身份和内存 SQLite 验证工作区接口。 |
| 静态网站 | [build-static.mjs](../scripts/build-static.mjs) 将页面、资源和许可证输出到 `out/` | 标记为本地存储模式，不调用账号同步后端，适合 Pages 和静态服务器。 |
| Windows x64 | [moye.c](../desktop/moye.c) 启动 WebView2，把内置网页资源映射到应用内地址 | 数据保存在当前 Windows 账户下，由原生外壳处理窗口、运行时检测和剪贴板。 |

## 从源码构建 Windows 附件

此命令供维护者使用。普通 Windows 用户直接下载 EXE 即可。当前脚本面向 **x86-64 Linux**，依赖 Bash、GCC、GNU binutils（`ld -V` 需列出 `i386pep`）、Python 3 和 Pillow。

在仓库根目录执行：

```sh
bash desktop/build.sh
```

产物为 `desktop/build/Moye-Windows-x64-v1.4.0.exe`。构建过程把网页、应用图标、版本信息和 WebView2 Loader 放入单个 PE 文件。用户电脑上的 WebView2 Runtime 单独提供。源码包带有 [Loader 原许可证](../desktop/sdk/WebView2Loader-LICENSE.txt) 和 [网页第三方组件声明](../dist/assets/vendor/)。

[返回首页](../README.md) · [部署说明](deploy.md) · [发布 Release](release.md)

## 1.4.0 模块和回归检查

- `reader.js` 仅在打开文档后加载 PDF.js。通过本地 File 分段读取大文件。PDF 的页码按指纹保留。框选结果交由现有插图流程处理。
- `local.js` 和 `media.js` 复用 IndexedDB 的 images 存储。独立导入、别名与收藏按库记录在 history 的独立前缀，正文引用从当前文稿集计算。图片不写入 localStorage。
- `focus.js` 按文稿库在本机记录写作日期、专注轮次、设置及截止时间。没有正文内容。
- `transfer.js` 只处理剪贴板副本。GitHub 令牌驻留当前窗口内存，断开图床不会删除仓库文件。

先执行 `npm run build`。Python 安装 Playwright 及 Chromium 后，在源码根目录执行以下命令。可通过 CHROMIUM_PATH 指定浏览器。阅读与素材测试支持通过 MOYE_SITE 指向桌面版 build/web 目录。

```sh
python scripts/test-media.py
python scripts/test-reading.py docs/reading-sample.pdf
python scripts/test-transfer.py
cd connector
npm ci --ignore-scripts
node smoke.mjs
```
