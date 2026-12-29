# 维护者发布 1.4.0

源码 ZIP 根目录含 package.json、dist 和 .github。合并到仓库后运行 [构建与回归检查](internals.md)。桌面版用 bash desktop/build.sh，静态版用 npm run build。发布前校对 [Windows 校验值](windows.md) 和 [更新说明](releases/v1.4.0.md)。

用户下载包分 Windows x64、Web、Source。桌面包保留 connector 目录，静态站点只部署 out 中的文件。若已发布同版本测试附件，请在文件名和发布说明中明确区分批次，不覆盖用户仍在使用的旧包。

[返回首页](../README.md)
