// The screenshots show the same controls as the editor, using an empty demonstration library.
const topics = {
  dir: {
    label: "同步文件夹",
    title: "让网盘客户端同步墨页文稿",
    steps: [
      "在电脑的坚果云或 OneDrive 同步目录中，新建一个专用文件夹，例如「墨页讲义」。",
      "在墨页点「云同步」，先选文稿库，再点「同步文件夹 → 选择目录」，授权刚建的文件夹。",
      "检查文稿数和本机图片数，点「上传当前库」。再次打开「云同步」可以查看最近写入时间。",
      "换电脑时，先等网盘客户端下载完整目录，再从墨页选择它。点「单独打开云端库」可以同时保留新电脑上的原稿。",
    ],
    note: "「已写入文件夹」表示墨页已完成本机写入。网盘是否已经上传，请看网盘客户端的状态。",
    figure: ["cloud", "首次连接时，框内是三种可选的存储方式。"],
  },
  dav: {
    label: "WebDAV",
    title: "连接坚果云或其他 WebDAV 服务",
    steps: [
      "在网盘设置中开启 WebDAV。坚果云用户可在账户安全设置中创建第三方应用密码，记下服务器地址和账号。",
      "完整解压 Windows 包，双击 connector/start.cmd，保留窗口。把窗口中的连接码填入墨页。",
      "选择「坚果云 / WebDAV」，填写可写的 HTTPS 上级目录地址、账号、应用密码和库目录名，点「连接并检查」。",
      "根据显示的文稿数决定上传、合并或单独打开。其他电脑使用相同地址和库目录名。",
    ],
    note: "如显示 HTTP 401，请核对账号和应用密码。若无法建目录，请确认上级目录存在且账号有写入权限。助手重启后用新连接码重新授权。",
  },
  drive: {
    label: "OneDrive",
    title: "使用微软个人账号直连",
    steps: [
      "已有 OneDrive 桌面客户端时，可在「同步文件夹」下选择本机的 OneDrive 目录。使用直连时需要应用程序 ID。",
      "直连前，在 Microsoft Entra 注册支持个人微软账号的桌面应用，使用 http://localhost 回调，添加 Graph 委托权限 Files.ReadWrite.AppFolder。",
      "运行 connector/start.cmd。在墨页选择「OneDrive」，填写连接码、库目录名和应用程序（客户端）ID，再点「连接并检查」。",
      "在微软登录页选择个人账号并授权，回到墨页核对同步范围。换电脑时使用同一账号、应用 ID 和库目录名。",
    ],
    note: "墨页通过授权访问该应用的 OneDrive 文件夹。Windows 包已包含助手运行环境。",
  },
  manage: {
    label: "备份与换库",
    title: "保留本机文稿，管理多个位置",
    steps: [
      "主位置双向同步。「添加存储」可增加一个单向备份。可用上方的文稿库下拉菜单切换独立的库。",
      "前台写作时，墨页每分钟检查当前库。要马上换设备，点「立即同步」。点「校验完整性」重新读取并核对文稿和原图。",
      "两台设备分别改过同一篇时，点「合并并保留两版」，再对照正文。合并时用本机排版，单方删除的文稿可能恢复。",
      "「切换主位置」将当前版本迁入新的空库。已有备份可点「改为主位置」。迁移后，其他设备还需连接新位置。",
      "暂停主位置会同时暂停备份。「断开」保留本机和云端文件。主位置还有备份时，先断开备份或将它改为主位置。",
    ],
    note: "云端明文保存正文、文件夹、排版和本机配图。外链图片只存地址。回收站和编辑历史留在本机，云端保存过的旧版本会继续占用空间。",
    figure: ["manage", "已连接的示例库。立即同步写入改动，校验完整性检查保存的版本和配图。"],
  },
  draft: {
    label: "平台草稿",
    title: "通过文章同步助手存草稿",
    steps: [
      "在 Edge 或 Chrome 安装 Wechatsync 文章同步助手。在这个浏览器配置中登录知乎、微信公众号或 B 站。Edge 若提示允许来自其他商店的扩展，确认后继续。",
      "双击 Windows 包中的 connector/start.cmd。点墨页的平台「存草稿」，输入助手窗口里的连接码，填写标题。",
      "点「核对账号和图片」，首次配对在装有扩展的浏览器中完成。核对账号后再点「上传并存草稿」。",
      "若配图上传失败，留在当前页重试。有提交超时提示时先查看草稿箱。成功后重开草稿，核对图片和公式。",
    ],
    note: "知乎保存为专栏文章草稿，公众号保存为图文草稿，B 站保存为专栏草稿。外链图片需先导入本机。配对超时可检查扩展 MCP 设置中的端口 9527。",
    figure: ["draft", "连接码来自本机助手窗口。核对账号后才会出现上传按钮。"],
  },
};

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

export function guideFigure(id, caption) {
  const figure = element("figure");
  figure.className = "guide-figure";
  const image = element("img");
  image.src = "./assets/guide-" + id + ".png";
  image.alt = caption;
  figure.append(image, element("figcaption", caption));
  return figure;
}

export function openConnectionGuide(initial) {
  const dialog = element("dialog");
  dialog.className = "dialog connection-guide";
  dialog.setAttribute("aria-label", "连接指南");
  const header = element("header");
  const close = element("button", "×");
  close.type = "button";
  close.setAttribute("aria-label", "关闭连接指南");
  close.onclick = () => dialog.close();
  header.append(element("strong", "连接指南"), close);
  const nav = element("nav");
  nav.setAttribute("aria-label", "选择连接方式或操作");
  const body = element("div");
  body.className = "connection-instructions";
  function select(id) {
    const topic = topics[id];
    const steps = element("ol");
    for (const step of topic.steps) steps.append(element("li", step));
    body.replaceChildren(element("h3", topic.title), steps, element("p", topic.note));
    if (topic.figure) body.append(guideFigure(...topic.figure));
    for (const button of nav.children) button.setAttribute("aria-pressed", String(button.dataset.topic === id));
    body.scrollTop = 0;
  }
  for (const [id, topic] of Object.entries(topics)) {
    const button = element("button", topic.label);
    button.type = "button";
    button.dataset.topic = id;
    button.onclick = () => select(id);
    nav.append(button);
  }
  select(initial);
  dialog.append(header, nav, body);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), {once:true});
  dialog.showModal();
}
