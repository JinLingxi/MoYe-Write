import http from "node:http";
import { randomBytes } from "node:crypto";
import { ExtensionBridge } from "@wechatsync/mcp-server/bridge";
import { PublicClientApplication } from "@azure/msal-node";
import { XMLParser } from "fast-xml-parser";
import open from "open";
import { WebSocketServer } from "ws";

// Use the upstream pairing and request protocol, without its secondary HTTP proxy.
class LocalBridge extends ExtensionBridge {
  start() {
    const extension = process.env.MOYE_EXTENSION_ID || "hchobocdmclopcbnibdnoafilagadion";
    this.isServerMode = true;
    return new Promise((resolve, reject) => {
      this.wss = new WebSocketServer({
        port: 9527,
        host: "127.0.0.1",
        verifyClient: ({ origin }) => origin === "chrome-extension://" + extension,
      });
      this.wss.on("listening", resolve);
      this.wss.on("error", () => reject(Error("无法监听 9527，请先退出其他文章同步助手程序")));
      this.wss.on("connection", (ws) => {
        if (this.client?.readyState === 1) {
          ws.close();
          return;
        }
        this.client = ws;
        this.missedHeartbeats = 0;
        this.startHeartbeat();
        for (const done of this.connectionResolvers.splice(0)) done();
        ws.on("message", (m) => this.handleMessage(m.toString()));
        ws.on("error", () => ws.terminate());
        ws.on("close", () => {
          if (this.client !== ws) return;
          this.stopHeartbeat();
          this.client = null;
          for (const { timeout, reject } of this.pendingRequests.values()) {
            clearTimeout(timeout);
            reject(Error("扩展连接中断"));
          }
          this.pendingRequests.clear();
        });
      });
    });
  }
}

const secret = randomBytes(24).toString("base64url");
const stores = new Map();
const host = "127.0.0.1:38130";
const graph = "https://graph.microsoft.com/v1.0/me/drive/";
const scopes = ["Files.ReadWrite.AppFolder"];
let bridge, connecting;
async function connectBridge() {
  if (!connecting)
    connecting = (async () => {
      bridge = new LocalBridge(9527, { silent: true });
      if (!bridge.getEffectiveToken()) await bridge.ensureToken({ autoPair: true });
      if (!bridge.getEffectiveToken()) throw Error("请配对文章同步助手");
      await bridge.start();
    })().catch((e) => {
      connecting = null;
      bridge.stop();
      throw e;
    });
  await connecting;
  try {
    await bridge.waitForConnection(30000);
  } catch {
    throw Error("请在扩展设置启用 MCP 连接，端口 9527。非 Chrome 商店版本请检查扩展 ID。");
  }
}
async function account(platform) {
  const profile = await bridge.request("checkAuth", { platform });
  if (!profile?.isAuthenticated || !profile.username || !profile.userId)
    throw Error("请在安装文章同步助手的浏览器登录目标平台");
  return profile.username + " (" + profile.userId + ")";
}
const requests = new Set();
async function draft(p) {
  if (!["zhihu", "weixin", "bilibili"].includes(p.platform)) throw Error("未知平台");
  await connectBridge();
  const user = await account(p.platform);
  if (p.op === "profile") return user;
  if (user !== p.user) throw Error("账号已变更，请重新确认");
  if (p.op === "image") {
    const match = /^data:(image\/(?:jpeg|png|webp|gif|bmp|avif));base64,([\w+/=]+)$/.exec(p.src);
    if (!match) throw Error("请先将图片保存为本地 PNG 或 JPEG");
    const result = await bridge.uploadImageChunked(match[2], match[1], p.platform);
    const url = new URL(result.url, "https://invalid.invalid");
    const domains = {
      weixin: ["qpic.cn", "qlogo.cn"],
      zhihu: ["zhimg.com"],
      bilibili: ["hdslb.com", "biliimg.com", "bilibili.com"],
    };
    if (
      !domains[p.platform].some((d) => url.hostname.endsWith("." + d)) ||
      !["https:", "http:"].includes(url.protocol)
    )
      throw Error("未取得目标平台图片地址");
    url.protocol = "https:";
    return url.href;
  }
  if (requests.has(p.request)) throw Error("已提交过，请检查草稿箱");
  requests.add(p.request);
  const { results } = await bridge.request("syncArticle", {
    source: "cli",
    platforms: [p.platform],
    draftOnly: true,
    options: { draftOnly: true },
    article: { title: p.title, content: p.content },
  });
  const result = results?.find((r) => r.platform === p.platform);
  if (!result?.success || result.draftOnly !== true) throw Error("未确认草稿状态，请检查平台草稿箱");
  if (p.platform === "weixin") return "https://mp.weixin.qq.com/";
  return result.postUrl || "";
}
async function request(url, method, headers, body, allowed = []) {
  const response = await fetch(url, {
    method,
    headers,
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(90000),
  });
  if (!response.ok && !allowed.includes(response.status)) throw Error("云盘响应 HTTP " + response.status);
  return response;
}
async function storage(p, origin) {
  if (p.op === "login") {
    if (!/^[\p{L}\d_-]{1,48}$/u.test(p.folder)) throw Error("库名可用文字、数字、横线和下划线");
    let store;
    if (p.type === "dav") {
      const base = new URL(p.url);
      if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash)
        throw Error("请输入 HTTPS 目录地址");
      const root = base.href.replace(/\/?$/, "/") + encodeURIComponent(p.folder) + "/";
      const headers = { Authorization: "Basic " + Buffer.from(p.user + ":" + p.password).toString("base64") };
      for (const path of ["", "assets/"]) await request(root + path, "MKCOL", headers, null, [405]);
      store = { root, headers, user: p.user };
    } else {
      const client = new PublicClientApplication({
        auth: { clientId: p.client, authority: "https://login.microsoftonline.com/consumers" },
      });
      const { account, accessToken } = await client.acquireTokenInteractive({
        scopes,
        openBrowser: open,
        prompt: "select_account",
      });
      const headers = { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" };
      const app = await (await request(graph + "special/approot", "GET", headers)).json();
      async function folder(parent, name) {
        const r = await request(
          graph + "items/" + parent + "/children",
          "POST",
          headers,
          JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
          [409],
        );
        return (
          r.status === 409
            ? await (
                await request(graph + "items/" + parent + ":/" + encodeURIComponent(name), "GET", headers)
              ).json()
            : await r.json()
        ).id;
      }
      const id = await folder(app.id, p.folder);
      await folder(id, "assets");
      store = { client, account, user: account.username, root: graph + "items/" + id };
    }
    const id = crypto.randomUUID();
    stores.set(origin + id, store);
    return { id, user: store.user };
  }
  const store = stores.get(origin + p.id);
  if (!store) throw Error("连接已过期，请重新授权");
  if (p.op === "logout") {
    stores.delete(origin + p.id);
    return true;
  }
  const { root, client } = store;
  const headers = client
    ? {
        Authorization:
          "Bearer " + (await client.acquireTokenSilent({ account: store.account, scopes })).accessToken,
      }
    : store.headers;
  if (p.op === "list") {
    if (client) {
      const names = [];
      let url = root + "/children?$select=name";
      while (url) {
        if (!url.startsWith("https://graph.microsoft.com/")) throw Error("分页地址错误");
        const data = await (await request(url, "GET", headers)).json();
        names.push(...data.value.map((v) => v.name));
        url = data["@odata.nextLink"];
      }
      return names;
    }
    const xml = await (await request(root, "PROPFIND", { ...headers, Depth: "1" })).text();
    const parsed = new XMLParser({ removeNSPrefix: true, processEntities: false }).parse(xml);
    if (!parsed.multistatus) throw Error("无效 WebDAV 响应");
    return [parsed.multistatus.response || []]
      .flat()
      .map((x) => decodeURIComponent(String(x.href).split("/").pop()));
  }
  if (!/^(assets\/)?[a-f0-9]{64}\.(md|json|png|jpeg|webp|gif|avif|bmp)$/.test(p.path))
    throw Error("路径无效");
  const url = client ? root + ":/" + p.path + ":/content" : root + p.path;
  if (p.op === "put") {
    await request(
      url,
      "PUT",
      { ...headers, "Content-Type": "application/octet-stream", "If-None-Match": "*" },
      Buffer.from(p.data, "base64"),
      [412],
    );
    return true;
  }
  if (p.op !== "get") throw Error("未知操作");
  let res = await request(url, "GET", headers, null, client ? [302, 404] : [404]);
  if (res.status === 404) return null;
  if (res.status === 302) {
    const location = res.headers.get("location");
    if (!location?.startsWith("https://")) throw Error("下载链接无效");
    res = await request(location, "GET", {});
  }
  return Buffer.from(await res.arrayBuffer()).toString("base64");
}
http
  .createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (req.headers.host !== host || !origin || origin === "null") {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    try {
      if (req.method !== "POST" || req.headers.authorization !== "Bearer " + secret)
        throw Error("请填写本机助手当前连接码");
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        size += part.length;
        if (size > 64 * 1024 * 1024) throw Error("请求超过 64 MB");
        chunks.push(part);
      }
      const p = JSON.parse(Buffer.concat(chunks));
      const value = ["profile", "image", "draft"].includes(p.op) ? await draft(p) : await storage(p, origin);
      res.end(JSON.stringify({ value }));
    } catch (e) {
      res.end(JSON.stringify({ error: String(e.message).slice(0, 220) }));
    }
  })
  .listen(38130, "127.0.0.1", () => console.log("墨页本机助手连接码（仅输入可信的墨页页面）\n" + secret));
