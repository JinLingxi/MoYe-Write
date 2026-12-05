import { openConnectionGuide } from "./connection-guide.js";
import {
  styleKeys,
  helper,
  config,
  storeFor,
  inspect,
  commit,
  unpack,
  merge,
  digest,
} from "./library-store.js";
import { localImageIDs, storedImage } from "./local.js";
export const rootKey = "moye-markdown-workspace-v1";
export const workspace = (() => {
  try {
    return sessionStorage.getItem("moye-library") || localStorage.getItem("moye-library") || rootKey;
  } catch {
    return rootKey;
  }
})();
const providers = {
  dir: ["同步文件夹", "选云盘客户端已同步的目录。配置简单，上传进度由客户端管理。"],
  dav: ["坚果云 / WebDAV", "通过本机助手直连。需准备服务器地址、账号和应用密码。"],
  drive: ["OneDrive", "微软个人账号授权，仅访问应用目录。需本机助手和应用 ID。"],
};
const names = { zhihu: "知乎", wechat: "微信公众号", bilibili: "B 站专栏" };
const el = (tag, text = "") => Object.assign(document.createElement(tag), { textContent: text });
const count = (data) =>
  data.docs.length +
  " 篇文稿 · " +
  new Set(data.docs.flatMap((d) => [...localImageIDs(d.source)])).size +
  " 张本机图片";
const target = (c) => providers[c.type][0] + " · " + [c.user, c.folder].filter(Boolean).join(" / ");
const date = (n) => (n ? new Date(n).toLocaleString() : "尚未完成");
const sameHeads = (heads, base) => heads.length === 1 && heads[0].path === base;
const catalog = () =>
  JSON.parse(localStorage.getItem("moye-libraries") || "null") || { [rootKey]: "我的文稿" };

export function setupConnections(app) {
  const dialog = el("dialog"),
    body = el("div"),
    message = el("div");
  dialog.className = "connections dialog";
  body.className = "connection-body";
  message.setAttribute("role", "status");
  document.body.append(dialog);
  let busy = false,
    background,
    info = {},
    lastError = "";
  const cloud = document.querySelector("#library-button");
  const lock = async (job) =>
    navigator.locks.request("moye-" + workspace, async () => {
      info = (await config(workspace)) || {};
      return job();
    });
  const save = () => config(workspace, info);
  async function update(role, old, fn) {
    return lock(async () => {
      const c = info[role];
      if (!c || c.base !== old.base || c.id !== old.id || c.paused !== old.paused)
        throw Error("设置已变化，请重新打开");
      await fn(c);
      await save();
    });
  }
  function screen(title, guideTopic = "dir") {
    const close = el("button", "×");
    close.title = "关闭";
    close.onclick = () => dialog.close();
    const head = el("header");
    const controls = el("div");
    controls.className = "connection-controls";
    close.className = "connection-close";
    close.setAttribute("aria-label","关闭");
    const help = el("button");
    help.type = "button";
    help.className = "connection-help";
    help.setAttribute("aria-label", "查看连接指南");
    help.title = "查看连接指南";
    help.append(el("span", "?"));
    help.onclick = () => openConnectionGuide(guideTopic);
    controls.append(help, close);
    head.append(el("strong", title), controls);
    body.replaceChildren();
    dialog.replaceChildren(head, body, message);
    message.textContent = "";
    dialog.setAttribute("aria-label", title);
    if (!dialog.open) dialog.showModal();
  }
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  const say = (text) => body.append(el("p", text));
  function action(text, fn, primary = false, desc = "") {
    const b = el("button", text);
    if (primary) b.className = "connection-primary";
    if (desc) {
      b.append(el("small", desc));
      b.className = "connection-option";
    }
    b.onclick = async () => {
      if (busy) return;
      busy = true;
      body.inert = true;
      const close = dialog.querySelector(".connection-close");
      close.disabled = true;
      message.textContent = "正在处理…";
      try {
        await fn();
        if (message.textContent === "正在处理…") message.textContent = "";
      } catch (e) {
        message.textContent = e.name === "AbortError" ? "已取消" : e.message;
      } finally {
        body.inert = false;
        busy = false;
        close.disabled = false;
      }
    };
    body.append(b);
    return b;
  }
  function field(label, value = "", type = "text") {
    const row = el("label", label),
      input = el("input");
    Object.assign(input, { value, type, autocomplete: "off" });
    row.append(input);
    body.append(row);
    return input;
  }
  function pair() {
    say(
      "运行随包的 connector/start.cmd（Windows 包可直接双击），在此粘贴窗口里的连接码。重启助手后需重新配对。",
    );
    const input = field("本机助手连接码", sessionStorage.getItem("moye-pair") || "", "password");
    input.oninput = () => sessionStorage.setItem("moye-pair", input.value.trim());
  }
  function mark(text, error = false) {
    lastError = error ? text : "";
    cloud.title = text;
    cloud.dataset.status = error ? "error" : "ok";
  }
  function snapshot() {
    if (!app.flush()) throw Error("本机保存失败，请先导出备份");
    const { docs, folders, settings } = JSON.parse(localStorage.getItem(workspace));
    const style = {};
    for (const k of styleKeys) {
      if (settings[k] !== undefined) style[k] = settings[k];
    }
    return { docs, folders, settings: style };
  }
  function apply(data, before) {
    if (JSON.stringify(snapshot()) !== JSON.stringify(before)) throw Error("本机刚有修改，请重新同步");
    app.apply(data);
  }
  async function recorded(c, rev, data) {
    c.base = rev.path;
    c.digest = await digest(data);
    c.time = Date.now();
  }
  async function backup(c, data, checkRemote) {
    if (c.paused) return;
    const unchanged = c.digest === (await digest(data));
    if (unchanged && !checkRemote) return;
    const io = storeFor(c),
      heads = await inspect(io);
    if (!sameHeads(heads, c.base)) throw Error("备份位置已变化，请重新连接");
    if (unchanged) return;
    await recorded(c, await commit(io, data, heads), data);
    await save();
  }
  async function sync(resolve = false, checkRemote = true) {
    const c = info.main;
    if (!c || c.paused) return;
    const io = storeFor(c),
      heads = await inspect(io, c.base);
    if (!heads.length) throw Error("未找到原库，请检查连接和云盘下载进度");
    if (heads.some((h) => h.moved)) throw Error("此库已迁移，请连接新位置");
    let data = snapshot();
    const dirty = (await digest(data)) !== c.digest;
    if (!sameHeads(heads, c.base)) {
      const conflict = dirty || heads.length > 1;
      if (conflict && !resolve) throw Error("版本冲突，请在云同步中选择「合并并保留两版」");
      let next = conflict ? data : null;
      for (const h of heads) {
        const remote = await unpack(io, h);
        next = next ? merge(next, remote) : remote;
      }
      const revision = conflict ? await commit(io, next, heads) : heads[0];
      apply(next, data);
      data = snapshot();
      await recorded(c, revision, data);
    } else if (dirty) await recorded(c, await commit(io, data, heads), data);
    await save();
    if (info.backup) await backup(info.backup, data, checkRemote);
    mark(c.type === "dir" ? "已写入文件夹，由云盘客户端同步" : "已同步");
  }
  async function runSync(resolve = false, checkRemote = true) {
    try {
      await lock(() => sync(resolve, checkRemote));
    } catch (e) {
      mark(e.message, true);
    }
  }
  async function logout(c) {
    if (c?.id) await helper({ op: "logout", id: c.id }).catch(() => {});
  }
  function switchTo(key) {
    snapshot();
    sessionStorage.setItem("moye-library", key);
    localStorage.setItem("moye-library", key);
    location.reload();
  }
  function newLibrary(data) {
    const name = prompt("新文稿库名称");
    if (!name?.trim()) return;
    const key = rootKey + "-" + crypto.randomUUID();
    localStorage.setItem(key, JSON.stringify({ ...data, active: data.docs[0].id, trash: [] }));
    localStorage.setItem("moye-libraries", JSON.stringify({ ...catalog(), [key]: name.trim() }));
    return key;
  }
  async function home() {
    if (background) await background;
    info = (await config(workspace)) || {};
    screen("云同步");
    const list = el("select");
    list.setAttribute("aria-label", "当前文稿库");
    for (const [id, name] of Object.entries(catalog()))
      list.add(new Option(name, id, false, id === workspace));
    list.onchange = () => switchTo(list.value);
    body.append(list);
    action("新建空库", () => {
      const key = newLibrary({
        docs: [{ id: crypto.randomUUID(), source: "", name: "" }],
        folders: [],
        settings: {},
      });
      if (key) switchTo(key);
    });
    const data = snapshot();
    say(count(data));
    if (!info.main) {
      choices("main");
      if (app.legacy)
        action("原有账号同步", () => {
          dialog.close();
          app.legacy();
        });
    } else {
      for (const role of ["main", "backup"]) {
        const c = info[role];
        if (!c) continue;
        body.append(el("h3", (role === "main" ? "主位置" : "单向备份") + " · " + target(c)));
        const status = c.paused
          ? "已暂停"
          : (await digest(data)) !== c.digest
            ? "有待同步修改"
            : "上次写入完成";
        say(status + " · " + date(c.time) + (c.type === "dir" ? " · 由云盘客户端同步" : ""));
        action(c.paused ? "恢复" : "暂停", async () => {
          await update(role, c, (v) => {
            v.paused = !v.paused;
          });
          await home();
        });
        if (role === "backup")
          action("改为主位置", async () => {
            if (!confirm("先同步两处，再切换到此备份。其他设备需重新连接。继续吗？")) return;
            await lock(async () => {
              const prev = info.main,
                b = info.backup;
              if (!b || b.base !== c.base || !prev || b.paused || prev.paused)
                throw Error("请先恢复主库和备份的同步");
              await sync();
              const io = storeFor(b),
                heads = await inspect(io);
              if (!sameHeads(heads, b.base)) throw Error("备份位置有变更");
              await unpack(io, heads[0], true);
              const data = snapshot();
              if ((await digest(data)) !== b.digest) throw Error("本机刚有修改，请重试");
              info.main = b;
              delete info.backup;
              await save();
              await retire(prev, data);
            });
            await home();
          });
        action("校验完整性", async () => {
          const io = storeFor(c),
            heads = await inspect(io);
          if (!sameHeads(heads, c.base)) throw Error("版本已变化，请先同步");
          const verified = await unpack(io, heads[0], true);
          message.textContent =
            "已校验上次写入的 " + count(verified) + (c.type === "dir" ? "（本机目录）" : "");
        });
        action("重新授权", () => connect(role, c.type, c));
        action("断开", async () => {
          if (role === "main" && info.backup) throw Error("请先断开备份或切换主位置");
          for (const d of data.docs)
            for (const id of localImageIDs(d.source))
              if (!(await storedImage(id))) throw Error("本机缺图，请先恢复原图");
          if (!confirm("仅断开此设备，保留本机和云盘文件。继续吗？")) return;
          await update(role, c, () => {
            if (role === "main" && info.backup) throw Error("请先断开备份");
            delete info[role];
          });
          await logout(c);
          mark("已断开");
          await home();
        });
      }
      body.append(el("hr"));
      if (!info.main.paused)
        action(
          "立即同步",
          async () => {
            await runSync();
            await home();
          },
          true,
        );
      action("切换主位置", () => {
        screen("迁移到新的空目录", "manage");
        choices("move");
      });
      if (!info.backup)
        action("＋ 添加存储", () => {
          screen("添加单向备份", "manage");
          choices("backup");
        });
      if (lastError.includes("版本冲突"))
        action("合并并保留两版", async () => {
          await runSync(true);
          await home();
        });
      say(
        "前台每分钟同步当前库，暂停主位置也会暂停备份。冲突合并保留不同正文，排版用本机设置，单方删除的文稿可能恢复。",
      );
      message.textContent = lastError;
    }
  }
  function choices(role) {
    for (const [type, [name, desc]] of Object.entries(providers))
      action(name, () => connect(role, type), false, desc);
    if (role !== "main") action("返回", home);
  }
  function connect(role, type, old) {
    screen(providers[type][0], type);
    say(providers[type][1]);
    let folder, url, user, password, client;
    if (type !== "dir") {
      pair();
      folder = field("云端库目录名", old?.folder || "MoYe");
      if (type === "dav") {
        url = field("HTTPS 目录地址", old?.url || "https://dav.jianguoyun.com/dav/");
        user = field("账号", old?.user);
        password = field("应用密码", "", "password");
      } else client = field("微软公共客户端应用 ID", old?.client || window.MOYE_CLIENT_ID || "");
    }
    action("返回", home);
    action(
      type === "dir" ? "选择目录" : "连接并检查",
      async () => {
        let c;
        if (type === "dir") {
          if (!window.showDirectoryPicker || window.top !== window)
            throw Error("请使用 Windows 版或独立窗口的 Chrome / Edge");
          const handle = await showDirectoryPicker({ mode: "readwrite" });
          c = { type, handle, folder: handle.name };
        } else {
          const opts = {
            type,
            folder: folder.value,
            url: url?.value,
            user: user?.value,
            client: client?.value.trim(),
          };
          if (type === "drive" && !opts.client) throw Error("需要先注册微软应用，详见连接指南");
          c = { ...opts, ...(await helper({ ...opts, op: "login", password: password?.value })) };
          if (password) password.value = "";
        }
        const io = storeFor(c),
          heads = await inspect(io);
        if (old) {
          if (!(await io.list()).includes(old.base)) throw Error("此目录不含原库版本，请选择原位置");
          await update(role, old, (v) => {
            info[role] = { ...v, ...c };
          });
          await logout(old);
          mark("已授权");
          return home();
        }
        if (role !== "main" && heads.length) throw Error("迁移和备份请选择空库");
        if (heads.some((h) => h.moved)) throw Error("原库已迁移，请选择新位置");
        review(role, c, heads);
      },
      true,
    );
  }
  function review(role, c, heads) {
    screen("确认同步范围", c.type);
    const before = snapshot(),
      io = storeFor(c);
    say(target(c) + " · 本机 " + count(before));
    say(
      "以明文保存当前库正文、本机配图、目录和排版。外链图片仅保存地址。历史与回收站留在本机，云盘保留旧版本。",
    );
    for (const h of heads)
      say("云端 " + h.docs.length + " 篇 · " + Object.keys(h.assets).length + " 张图片 · " + date(h.date));
    action("取消", async () => {
      await logout(c);
      await home();
    });
    if (heads.length === 1)
      action("单独打开云端库", async () => {
        const data = await unpack(io, heads[0]);
        const key = newLibrary(data);
        if (key) {
          await recorded(c, heads[0], data);
          await config(key, { main: c });
          switchTo(key);
        }
      });
    if (heads.length) say("合并会保留正文不同的两版，用本机排版设置。");
    action(
      heads.length
        ? "合并本机和云端"
        : role === "move"
          ? "校验并切换"
          : role === "backup"
            ? "开始备份"
            : "上传当前库",
      async () => {
        await lock(async () => {
          if (
            (role !== "main" && !info.main) ||
            (role === "main" && info.main) ||
            (role === "backup" && info.backup)
          )
            throw Error("连接已变化，请重新打开");
          if (
            JSON.stringify((await inspect(io)).map((h) => h.path)) !==
            JSON.stringify(heads.map((h) => h.path))
          )
            throw Error("云端刚有修改，请重新检查");
          const previous = info.main;
          if (role === "move") {
            if (!previous || previous.paused) throw Error("请先恢复主库同步");
            await sync();
          }
          let data = snapshot();
          if (heads.length) {
            for (const h of heads) data = merge(data, await unpack(io, h));
            if (JSON.stringify(snapshot()) !== JSON.stringify(before))
              throw Error("本机文稿有变化，请重新打开");
          }
          const revision = await commit(io, data, heads);
          if (heads.length) {
            apply(data, before);
            data = snapshot();
          }
          await recorded(c, revision, data);
          app.disableLegacy();
          info[role === "backup" ? "backup" : "main"] = c;
          await save();
          mark("连接完成");
          if (role === "move") await retire(previous, data);
        });
        await home();
      },
      true,
    );
  }
  async function retire(previous, data) {
    try {
      const oldIO = storeFor(previous),
        prev = await inspect(oldIO);
      if (!sameHeads(prev, previous.base)) throw Error();
      await commit(oldIO, data, prev, true);
    } catch {
      mark("新库已启用，旧库迁移标记未完成，请核对旧库并手动切换其他设备", true);
    }
    await logout(previous);
  }
  async function openCloud() {
    try {
      await home();
    } catch (e) {
      screen("云同步");
      message.textContent = e.message;
    }
  }
  cloud.onclick = openCloud;
  function auto() {
    if (background || dialog.open || document.hidden) return;
    background = runSync(false, false).finally(() => {
      background = null;
    });
  }
  setInterval(auto, 60000);
  window.addEventListener("online", auto);
  setTimeout(auto, 3000);

  async function startDraft(platform) {
    screen("存到" + names[platform] + "草稿箱", "draft");
    say("需安装 Wechatsync 文章同步助手，在同一浏览器登录平台。第一次核对账号会打开扩展配对页面。");
    const link = el("a", "在 Edge / Chrome 安装文章同步助手 ↗");
    link.href = "https://chromewebstore.google.com/detail/hchobocdmclopcbnibdnoafilagadion";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    body.append(link);
    if (platform === "bilibili") say("保存到 B 站专栏草稿，图文入口的可见性取决于平台。");
    pair();
    const title = field("草稿标题", app.title());
    action(
      "核对账号和图片",
      async () => {
        const name = title.value.trim();
        if (!name) throw Error("请输入标题");
        const channel = platform === "wechat" ? "weixin" : platform;
        const section = await app.article(platform);
        const pictures = [...section.querySelectorAll("img")].filter(
          (i) => !(platform === "zhihu" && i.src.startsWith("https://www.zhihu.com/equation?tex=")),
        );
        if (pictures.some((i) => !i.src.startsWith("data:image/")))
          throw Error("包含外链图片，请先将图片导入本机，以便检查并上传");
        const user = await helper({ op: "profile", platform: channel });
        screen("确认创建草稿", "draft");
        say(names[platform] + " · " + user);
        body.append(el("h3", name));
        say("配图与公式图片共 " + pictures.length + " 张。仅创建草稿，上传后请重开草稿核对图片和排版。");
        const cache = new Map();
        const request = crypto.randomUUID();
        const key = "moye-submit-" + (await digest([channel, user, name, section.outerHTML]));
        action("返回", () => startDraft(platform));
        const submit = action(
          "上传并存草稿",
          async () => {
            if (
              localStorage.getItem(key) &&
              !confirm("这份内容已有提交记录。请先检查草稿箱。确定再次创建吗？")
            )
              return;
            const post = (op, extra) => helper({ op, platform: channel, user, ...extra });
            for (const [index, img] of pictures.entries()) {
              if (!img.src.startsWith("data:")) continue;
              message.textContent = "上传图片 " + (index + 1) + " / " + pictures.length;
              try {
                if (!cache.has(img.src)) cache.set(img.src, await post("image", { src: img.src }));
                img.src = cache.get(img.src);
              } catch (e) {
                submit.textContent = "重试未完成的图片";
                throw Error("图片 " + (index + 1) + " 上传失败，已暂停创建草稿。" + e.message);
              }
            }
            message.textContent = "正在创建草稿…";
            localStorage.setItem(key, String(Date.now()));
            submit.disabled = true;
            let url;
            try {
              url = await post("draft", { title: name, content: section.outerHTML, request });
            } catch (e) {
              throw Error("未确认保存结果，请先查看平台草稿箱。" + e.message);
            }
            screen("草稿已创建 · 内容待核对", "draft");
            say(names[platform] + " · " + user + " · " + name);
            say(pictures.length + " 张图片取得平台地址。请打开草稿核对数量、位置、公式与主题排版。");
            const domain = {
              wechat: "mp.weixin.qq.com",
              zhihu: "zhuanlan.zhihu.com",
              bilibili: "member.bilibili.com",
            }[platform];
            if (url && URL.canParse(url) && new URL(url).origin === "https://" + domain)
              action(
                platform === "wechat" ? "打开公众号后台" : "打开草稿",
                () => window.open(url, "_blank", "noopener,noreferrer"),
                true,
              );
          },
          true,
        );
      },
      true,
    );
  }
  document.querySelectorAll("[data-draft]").forEach((b) => (b.onclick = () => startDraft(b.dataset.draft)));
  return openCloud;
}
