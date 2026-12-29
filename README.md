<h1 align="center"><img src="docs/images/moye-cover.png" alt="墨页 MoYe-Write · 支持 LaTeX 公式预览和知乎、微信公众号、B 站图文排版" width="100%"></h1>

<p align="center"><strong>用 Markdown 和 LaTeX 写一篇讲解，分别排版到公众号、知乎和 B 站图文。</strong></p>

<p align="center"><a href="https://github.com/JinLingxi/MoYe-Write/releases">Windows 下载</a>　·　<a href="docs/windows.md">Windows 使用指南</a>　·　<a href="docs/deploy.md">部署网页版</a>　·　<a href="docs/writing.md">写作手册</a>　·　<a href="docs/internals.md">项目结构</a></p>

**v1.4.0 Studio 支持 PDF 对照写作。** 可以边读资料边写 Markdown，把 PDF 选区插入正文，并在素材库里复用题图。[查看本次更新](#v140-studio-对照写作与图片素材库)

## 在 Windows 上直接写

从 [GitHub Releases](https://github.com/JinLingxi/MoYe-Write/releases) 的 **Assets** 获取 `MoYe-1.4.0-Studio-Windows-x64.zip`，完整解压后双击 `Moye-Windows-x64-v1.4.0.exe`。选择《把数学写清楚》，即可边写 LaTeX 边看排版。桌面版需要 WebView2 Runtime。

需要存平台草稿、直连 WebDAV 或 OneDrive 时，请安装 Node.js 24，再双击包内的 `connector/start.cmd` 启动本机助手。[查看连接指南](docs/releases/v1.3.0.md)

首次启动若看到「Windows 已保护你的电脑」，可先核对文件来源和本版 SHA-256。下载、校验、首次运行、备份和更新步骤见 [Windows 使用指南](docs/windows.md)。

## 从源码开始写作

需要 **Node.js 22.13 或更高版本**。在终端运行：

```sh
git clone https://github.com/JinLingxi/MoYe-Write.git
cd MoYe-Write
npm run dev
```

打开 [本地编辑器](http://127.0.0.1:4173)，选中《把数学写清楚》。在文末另起一行，输入 `当 $\Delta=0$ 时，方程有一个二重实根。`，右侧就会排出判别式 **Δ = 0**。切换预览平台，点对应的复制按钮，就能把排好的正文粘贴到创作后台。

[![墨页 v1.4.0 工作区。左侧是文稿与写作日历，中间编辑 Markdown，右侧实时预览。](docs/images/workspace-v140.png)](docs/images/workspace-v140.png)

## 三种发布格式

| 平台 | 公式、表格和链接如何呈现 |
| --- | --- |
| **公众号** | 复制带标题、引用和表格样式的正文。打开「公众号外链转脚注」，参考链接会排到文末。 |
| **知乎** | 简单公式直接写入单元格，如 Δ > 0。遇到分式等复杂公式，单元格显示「式（1）」，完整公式排在表格下方。 |
| **B 站图文** | 表格逐行展开，保留列名。复杂行内公式和独立公式转为 PNG，可从「发布 → 发布检查与图片包」下载补传。 |

**本机配图**可以随富文本复制。公众号和 B 站优先内嵌 PNG，知乎可选用 GitHub 公开图床。粘贴后请核对正文图片。遇到缺图，从「发布 → 发布检查与图片包」下载 ZIP，解压后按编号补传。

## 版本更新

### v1.4.0 Studio 对照写作与图片素材库

- **PDF 对照写作**　把[三页示例 PDF](docs/reading-sample.pdf)拖进工作区，沿书签定位例题，边读边写。先在原文放好光标，再点 PDF 工具栏的「截取」，框选后点「插入选区」，即可把题图作为本机 PNG 插入正文。
- **图片素材库**　从侧栏「素材库」查看当前文稿库的配图。支持批量导入、按图片名或文稿名搜索、收藏、压缩和跨文稿复用。要迁移未插入正文的素材，请在素材库单独导出图片包。
- **写作日历与番茄钟**　侧栏周历显示有正文修改的日期，底栏「专注」可查看计时。支持自定义专注与休息时长，并按月查看专注记录。
- **三平台图片传输**　在「发布 → 图床与图片传输」配置知乎用的 GitHub 公开仓库，确认缩略图后可上传 PNG 副本，再复制全文。公开图床只适合可以公开的配图。公众号和 B 站优先将 PNG 内嵌到富文本。

<details>
<summary>查看 PDF 对照写作、图片素材库、专注和图片上传确认</summary>

**PDF 对照写作**

![左侧阅读 PDF，中间编辑 Markdown，右侧查看排版效果。](docs/images/reading-v140.png)

**图片素材库**

![图片素材库展示本机插图，可按文稿查找并选中插入。](docs/images/media-v140.png)

**写作日历与番茄钟**

![写作日历和专注计时窗口。](docs/images/focus-v140.png)

**图片上传确认**

![复制到知乎前可核对准备上传的图片。](docs/images/transfer-review.png)

</details>

[完整 v1.4.0 更新说明](docs/releases/v1.4.0.md)

### v1.3.0 平台草稿与云同步

- **一键存入平台草稿箱**　知乎、公众号和 B 站各有「复制」和「存草稿」按钮。「存草稿」通过本机助手连接 [Wechatsync 文章同步助手](https://github.com/wechatsync/Wechatsync)。核对账号、标题和配图数量后，可以上传本机图片并创建平台草稿。上传中断时，可在当前窗口重试剩余图片。
- **文稿库云同步与备份**　可选同步文件夹、坚果云等 WebDAV 服务，或 OneDrive 直连。正文、文件夹结构、排版设置和本机配图可一起同步。每个文稿库可设一个双向同步主位置和一个单向备份。两台设备修改同一篇时，可以选择「合并并保留两版」。
- **预览与界面**　电脑和手机预览均可在 50%–200% 之间缩放，点百分比可恢复 100%。中等宽度时顶栏改为两行。云同步和草稿窗口右上角的「？」可打开连接指南。

<details>
<summary>查看平台按钮、存草稿和云同步截图</summary>

**平台按钮与预览缩放**

![知乎、公众号和 B 站的复制与存草稿按钮，下方是预览缩放和设备切换。](docs/images/platform-controls-v1.3.png)

**存到知乎草稿箱**

![知乎草稿窗口可输入本机助手连接码和标题，再核对账号和图片。](docs/images/platform-draft-v1.3.png)

**云同步**

![云同步窗口列出同步文件夹、坚果云或 WebDAV 和 OneDrive 三种方式。](docs/images/cloud-sync-v1.3.png)

</details>

[完整 v1.3.0 更新说明与连接指南](docs/releases/v1.3.0.md)

### v1.2.0 长文导航与文稿整理

- **长文导航**　大纲默认以圆点显示一至三级标题，滚动时会突出当前小节。点「文档大纲」右侧的设置按钮，可以切换分级编号或简洁缩进，并按需显示更多标题层级、图片、表格和代码块。
- **文稿与文件夹**　文件夹可以同时包含子文件夹和文稿。条目支持拖动移动或排序，也可按名称或修改时间排序。点击顶栏文稿名可原位改名。文稿和文件夹均可单独设置图标和颜色。
- **界面与复制**　教程改为可搜索手册，主题预设窗口和卡片加宽，保留 53 款预设的收藏、预览和调色。三平台复制按钮分别使用蓝、绿、粉辨识。公众号列表中，加粗文字、紧随的标点和行内公式放入同一段落，减少意外换行。
- **B 站图文配色**　切到 B 站预览后，可直接选用主题预设，为标题、加粗文字、链接和表格列名应用主题色。粘贴后请核对后台显示的颜色。

<details>
<summary>查看文件夹、文档大纲和新版主题窗口</summary>

<p align="center">
  <a href="docs/images/document-folders-v1.2.png"><img src="docs/images/document-folders-v1.2.png" width="246" align="top" alt="新版文件夹侧栏，含排序菜单、文件夹、文稿和回收站"></a>
  <a href="docs/images/document-outline-v1.2.png"><img src="docs/images/document-outline-v1.2.png" width="238" align="top" alt="文档大纲的圆点目录展开《把数学写清楚》，当前小节高亮，右上角可打开大纲设置"></a>
</p>

[![加宽后的主题预设窗口，左侧可见文档大纲，右上角为新版三平台复制按钮。](docs/images/theme-gallery-v1.2.png)](docs/images/theme-gallery-v1.2.png)

</details>

[完整 v1.2.0 更新说明与大纲用法](docs/releases/v1.2.0.md)

### v1.1.0 公众号主题库

「主题预设」现有 53 款主题，包括 24 款墨页主题和 29 款参考墨滴公开示例设计的主题。可以按分类浏览、搜索和收藏。写讲义时，可以先试试「学术」分类里的讲义、演算和蓝图等预设。

打开主题预览后，可以切换到当前文稿或内置示例，选择预设颜色或自行调色。确认效果后，点「用于公众号」。

<details>
<summary>查看主题库、学术预设和调色截图</summary>

**主题库总览**

![主题预设窗口显示 53 款主题，支持分类、搜索和收藏。](docs/images/theme-gallery.png)

**学术预设**

![学术分类展示讲义、岩墨、演算、蓝图、研读和铅笔六款预设。](docs/images/theme-academic.png)

**当前文稿调色预览**

![在「讲义」主题中用当前文稿预览红色配色，页面右上角可将主题用于公众号。](docs/images/theme-color-preview.png)

</details>

## 写讲义时用得上的工具

- **已有讲义**可以直接导入 Markdown 或 Word（.docx）。在网页版里，可将单个公式截图识别为 LaTeX 再校对，首次使用需联网下载模型。
- **手写公式**时，输入命令前几个字母，按 Tab 接受补全。发文前可切换到手机宽度，检查长公式和表格。

## 文稿保存与备份

- **Windows EXE**　草稿和配图保存在当前 Windows 用户的 `%LOCALAPPDATA%\MoyeEditor\Profile`。可在资源管理器地址栏输入此路径打开。见 [Windows 使用指南](docs/windows.md#我的文件保存在哪里)。
- **本地网页版**　运行 `npm run dev` 后，草稿和配图默认保存在当前浏览器的 `http://127.0.0.1:4173` 站点数据里。请用同一浏览器、配置和访问地址打开原有草稿。

保存单篇及其配图，用「导出 → 文稿和图片」。换设备或在 EXE 和网页版之间迁移时，用「导出 → 全部文稿备份」导出 ZIP，再到目标端点「导入」。素材库里还没插入正文的图片可从素材库单独导出。

## 静态部署

```sh
npm run build:static
```

将生成的 `out/` 目录内容发布到支持 HTTPS 的静态托管服务，即可在浏览器中写作和复制富文本。

[完整部署步骤](docs/deploy.md)涵盖本地预览、GitHub Pages 手动发布、HTTPS 静态托管和故障排查。

---

**墨页 v1.4.0** · JinLingxi · [MIT 许可证](LICENSE) · [第三方组件声明](dist/assets/vendor/)
