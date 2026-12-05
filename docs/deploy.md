# 部署墨页网页版

**只在自己的 Windows 电脑上写作**，可以直接用 [桌面版](windows.md)。**想给学生、同事一个可打开的网址**，使用静态部署。静态站只分发编辑器文件，每个人的文稿保存在自己的浏览器中。

## 1. 在本机运行

准备 Node.js 22.13 或以上版本，在终端运行 `node --version` 确认。如果你使用 Git，可运行：

```sh
git clone https://github.com/JinLingxi/MoYe-Write.git
cd MoYe-Write
npm run dev
```

如果拿到的是源码 ZIP，解压后进入**直接含有 `package.json` 的文件夹**，在那里执行 `npm run dev` 即可。第三方前端组件已随源码提供。

打开 [http://127.0.0.1:4173](http://127.0.0.1:4173)。终端需要保持运行，按 Ctrl+C 可停止。如果端口被占用，改用 `npm run dev -- --port 4174`，并将浏览器地址的端口一起改成 4174。

这是本地开发服务器，带本地测试身份和内存 SQLite；服务重启会清空测试用同步数据。公开部署使用下面生成的静态文件，不向公网暴露开发端口。

## 2. 构建网站文件

在同一目录执行：

```sh
npm run build:static
```

在生成的 `out/` 中应看到 `index.html`、`assets/` 和 `LICENSE`。入口页通过相对路径加载脚本、主题和 MathJax，发布时保持这个目录结构。

若已安装 Python，可在项目根目录用本地 HTTP 服务预览构建结果：

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory out
```

macOS 或 Linux 可将 `python` 换成 `python3`。打开 [http://127.0.0.1:8080](http://127.0.0.1:8080)。直接双击 HTML 会遇到浏览器对本地模块的加载限制。

## 3. 发布到 GitHub Pages

本仓库提供[手动发布工作流](../.github/workflows/pages.yml)。提交源码后由仓库维护者执行：

1. 确认默认分支中能看到 `.github/workflows/pages.yml`、`package.json` 和 `dist/index.html`。
2. 到 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 到 **Actions → Publish MoYe to Pages → Run workflow**，选择 `main` 后运行。工作流依次构建网站、上传 `out/` 并发布。
4. 待任务变为绿色，打开 **github-pages** 部署环境给出的网址。后续更新需要重新运行该工作流。若托管服务设置了自定义域名，以实际输出地址为准。

源代码和文档留在仓库，Pages 上传的是构建目录。GitHub 的设置和权限要求见[官方 Pages 指南](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## 其他 HTTPS 静态托管

| 托管方式 | 应该填什么 |
| --- | --- |
| 从 Git 仓库构建 | 根目录选包含 `package.json` 的目录，Node 选择 22.13+，构建命令填 `npm run build:static`，输出目录填 `out`。 |
| 手动上传成品 | 本地构建后，将 `out/` **里面的内容**上传到站点入口目录，使访问站点首页时即可读取 `index.html`。 |

静态版保留[云同步与草稿](releases/v1.3.0.md)，关闭旧的账号同步入口。需要调用本机助手时使用可信 HTTPS 独立页面。换设备也可使用文稿备份包；域名、端口或浏览器不同，也可能看到另一套本地草稿。

## 上线后验证

| 看见什么 | 怎么检查 |
| --- | --- |
| 只有空白页面或没有样式 | 打开站点目录下的 `assets/app.js`，应看到 JavaScript。若出现 404 或 HTML，检查托管的目录层级、静态文件路径和 JS MIME 类型。 |
| 能输入文字，公式却没有排版 | 打开内置数学示例，检查 `assets/vendor/mathjax/` 是否完整上传。手写公式的排版使用随站点分发的 MathJax。 |
| 复制后只有纯文本 | 用 HTTPS 或 localhost 打开站点，按需要授予剪贴板权限。在目标平台的正文编辑区正常粘贴，避免「仅粘贴文本」。 |
| 图片公式识别一直加载 | 网页首次使用会从 Hugging Face 和 jsDelivr 下载模型或运行组件。检查网络是否可达，识别结果插入前请校对。 |
| 换网址后找不到旧文稿 | 回到原来的域名、端口和浏览器导出「全部文稿备份」，再到新地址导入。 |

验收时可打开《把数学写清楚》，看求根公式是否完整，再分别复制到目标平台的草稿中检查。平台后台可能调整粘贴规则，以实际草稿为准。

[返回首页](../README.md) · [项目结构](internals.md)
