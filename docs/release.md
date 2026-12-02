# 维护者发布 v1.0.0

## 更新已有仓库

解压本次 GitHub 源码 ZIP，将内层 `moyewrite` 目录中的内容复制到本地 `JinLingxi/MoYe-Write` 仓库根目录，与现有 `README.md` 同级。包含 `.github/workflows/pages.yml` 和 `.gitignore`。用 GitHub Desktop 或 Git 查看改动、提交到自己的分支，再推送。上传的是解压后的源码，EXE 留作 Release 附件。

## 上传 Windows 程序

1. 打开 [Releases](https://github.com/JinLingxi/MoYe-Write/releases)。首次发布选择 **Draft a new release**；若已有 v1.0.0，先检查现有附件及其校验值。
2. 新 Release 的标签填 `v1.0.0`，选含本版代码和文档的提交作为目标。标题可用 **墨页 v1.0.0 · 数学写作与三平台排版**。
3. 将 `Moye-Windows-x64-v1.0.0.exe` 拖入附件区。发布说明里附上 [Windows 使用指南](windows.md) 中的 SHA-256 和本版未签名的说明。如果已发布同名但内容不同的二进制，应使用新版本区分两批下载。
4. 发布后以普通访客身份打开 Releases，检查 EXE 可下载，并对下载件再次核对哈希。GitHub 自动生成的 Source code 下载供开发者使用。

发布桌面程序与上线网页是两个独立操作。需要演示网址时，再按[静态部署步骤](deploy.md)手动运行 Pages 工作流。

[返回首页](../README.md) · [GitHub 官方 Release 指南](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
