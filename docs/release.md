# 维护者发布 v1.3.0

## 更新已有仓库

解压本次 GitHub 源码 ZIP，将内层 `moyewrite` 目录中的内容复制到本地 `JinLingxi/MoYe-Write` 仓库根目录，与现有 `README.md` 同级。包含 `.github/workflows/pages.yml` 和 `.gitignore`。用 GitHub Desktop 或 Git 查看改动、提交到自己的分支，再推送。Windows 发布包作为 Release 附件。

## 上传 Windows 程序

1. 打开 [Releases](https://github.com/JinLingxi/MoYe-Write/releases)，选择 **Draft a new release**。若已有 v1.3.0，先检查现有附件及其校验值。
2. 新 Release 的标签填 `v1.3.0`，选含本版代码和文档的提交作为目标。标题可用 **墨页 v1.3.0 · 平台草稿与云同步**。
3. 将 `Moye-Windows-x64-v1.3.0.zip` 拖入附件区。里面有编辑器 EXE 和 `connector/start.cmd`，存草稿与网盘直连需要完整解压。发布说明可链接 [Windows 使用指南](windows.md) 中的 EXE 校验值和未签名说明。
4. 发布后以普通访客身份打开 Releases，确认 Windows ZIP 可下载。解压后核对 EXE 的 SHA-256，并确认有 `connector/start.cmd`。GitHub 自动生成的 Source code 下载供开发者使用。

发布桌面程序与上线网页是两个独立操作。需要演示网址时，再按[静态部署步骤](deploy.md)手动运行 Pages 工作流。

[返回首页](../README.md) · [GitHub 官方 Release 指南](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
