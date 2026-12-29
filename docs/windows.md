# 在 Windows 上使用墨页

本页对应 **v1.4.0 Studio · Windows x64**。完整解压 Windows ZIP 后，双击其中的编辑器 EXE。

需要平台草稿、WebDAV 或 OneDrive 直连时，安装 Node.js 24，再双击包内的 `connector/start.cmd` 启动本机助手。详见[连接指南](releases/v1.3.0.md)。

## 下载并核对

1. 打开 [JinLingxi/MoYe-Write 的 Releases](https://github.com/JinLingxi/MoYe-Write/releases)，在 v1.4.0 的 **Assets** 中下载 `MoYe-1.4.0-Studio-Windows-x64.zip`，或使用发布者提供的同名附件。
2. 完整解压 ZIP。在资源管理器中打开 `Moye-Windows-x64-v1.4.0.exe` 所在目录，在地址栏输入 `powershell` 并回车。
3. 运行下面的命令，将结果与下方整串字符比对。字母大小写不影响比对。哈希一致说明文件与本次发行文件相同。

```powershell
(Get-FileHash -Algorithm SHA256 -LiteralPath ".\Moye-Windows-x64-v1.4.0.exe").Hash
```

**v1.4.0 Studio 附件的 SHA-256**

```text
3e476a7ff655253d038f73b80c8eda20c7ab09cf8a1a2357e17dd6657e58f36c
```

## 第一次启动

双击 EXE。遇到下面的蓝色提示时，先看「应用」一行是否是刚下载的文件。此版本没有 Authenticode 代码签名，SmartScreen 可能显示「发布者未知」。项目许可证中的作者署名与 Windows 验证的签名身份是两回事。

<img src="images/windows-smartscreen.webp" width="465" alt="SmartScreen 对墨页 v1.0.0 的提示，应用文件名和未知发布者显示在中间，底部提供继续或取消。">

如果你信任下载来源、校验值一致，并决定运行，可在个人电脑上选择「更多信息 → 仍要运行」。图中已经展开了「更多信息」。若校验不一致，请选择「不运行」，重新从可信来源下载。单位管理的电脑按管理员策略处理，无需修改 Defender 设置。[微软对 SmartScreen 的说明](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation)

如果墨页随后提示缺少 **Microsoft Edge WebView2 Runtime**，按提示打开微软下载页，安装 Evergreen Runtime 后重新启动。离线安装可在另一台电脑下载 x64 Evergreen Standalone Installer 再拷贝过去。[微软官方下载页](https://developer.microsoft.com/microsoft-edge/webview2/#download-section)

## 用示例走通一次

1. 在左侧点《把数学写清楚》，中间是可修改的 Markdown，右边是发布预览。
2. 在文末输入 `当 $a\ne 0$ 时，可以使用求根公式。`，观察右侧的 **a ≠ 0**。顶栏「教程」可以另外新建语法示例稿。
3. 右上角切换预览平台，点对应的「复制到…」，在该平台的**正文编辑区**按 Ctrl+V。桌面版会把富文本和纯文本一起放入 Windows 剪贴板。
4. 从「导出 → 文稿和图片」保存这一篇和它的本地配图。只想留下可继续编辑的文本，可以选 Markdown。

## 我的文件保存在哪里？

| 操作 | 文件去向 |
| --- | --- |
| 直接编辑草稿 | 墨页保存在当前 Windows 用户的应用数据中。WebView2 配置与草稿数据位于 `%LOCALAPPDATA%\MoyeEditor\Profile`。 |
| 「导入」一个 .md 或 .docx | 从原文件读入一份新草稿；后续编辑保存在墨页中。 |
| 「编辑 → 打开本地 Markdown」 | 在支持文件选择器的运行时中，授权文件后可用「写回原文件」或 Ctrl+S 保存到原路径。 |
| 「编辑 → 打开文稿文件夹」 | 从所选目录读取稿件和图片，新增图片可写入同目录的 `assets` 文件夹。 |
| 换电脑或升级 | 先从「工具包 → 全部文稿备份」导出 ZIP，关闭旧版，再打开新版。换电脑时，在新电脑用「导入」选择该 ZIP。导入会新增文稿，避免重复导入。 |

程序与文稿分开存放。更新时保留上述数据目录；跨设备迁移优先用备份 ZIP。删除回收站里的稿件前，如需带走它，先恢复到文稿列表再备份。

## 哪些功能需要联网？

普通 Markdown 编辑、LaTeX 排版和本地文稿管理使用随 EXE 打包的资源。打开平台后台、加载外部图片等操作依赖网络。**截图公式识别请使用联网网页版**，v1.4.0 桌面版的资源策略限制外部模型下载。手工输入 LaTeX、Tab 补全和公式模板均可在桌面版使用。

[返回首页](../README.md) · [写作手册](writing.md)
