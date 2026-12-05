// Offline protocol checks. No platform accounts or cloud credentials are used.
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { PublicClientApplication } from "@azure/msal-node";
process.env.WECHATSYNC_TOKEN = "offline-test";
const credential = { account: { username: "Test" }, accessToken: "test" };
PublicClientApplication.prototype.acquireTokenInteractive = async () => credential;
PublicClientApplication.prototype.acquireTokenSilent = async () => credential;
const network = globalThis.fetch;
const memory = new Map();
globalThis.fetch = async (url, opts) => {
  const u = new URL(url);
  const { method, headers, body } = opts;
  const graph = u.host === "graph.microsoft.com";
  assert.ok(graph || u.host === "cloud.test");
  assert.equal(headers.Authorization, graph ? "Bearer test" : "Basic dTpw");
  if (method === "MKCOL") return new Response("", { status: 201 });
  if (method === "POST" || url.endsWith("approot")) return Response.json({ id: "d" });
  const names = [...memory.keys()]
    .filter((s) => s.includes(u.host))
    .map((s) => s.replace(":/content", "").split("/").at(-1));
  if (method === "PROPFIND")
    return new Response(
      '<d:multistatus xmlns:d="DAV:">' +
        names.map((n) => "<d:response><d:href>/MoYe/" + n + "</d:href></d:response>").join("") +
        "</d:multistatus>",
      { status: 207 },
    );
  if (url.includes("/children?")) return Response.json({ value: names.map((name) => ({ name })) });
  if (method === "PUT") {
    assert.equal(headers["If-None-Match"], "*");
    memory.set(url, body);
    return new Response("");
  }
  return memory.has(url) ? new Response(memory.get(url)) : new Response("", { status: 404 });
};
const log = console.log;
const ready = new Promise((resolve) => {
  console.log = (str) => resolve(str.split("\n")[1]);
});
await import("./server.mjs");
const token = await ready;
console.log = log;
async function call(p, auth = token, origin = "https://moye.test") {
  const r = await network("http://127.0.0.1:38130/", {
    method: "POST",
    headers: { Origin: origin, Authorization: "Bearer " + auth },
    body: JSON.stringify(p),
  });
  const j = await r.json();
  if (j.error) throw Error(j.error);
  return j.value;
}
await assert.rejects(() => call({ op: "login" }, "wrong"), /连接码/);
for (const type of ["dav", "drive"]) {
  const { id } = await call({
    op: "login",
    type,
    folder: "MoYe",
    url: "https://cloud.test/dav/",
    user: "u",
    password: "p",
    client: crypto.randomUUID(),
  });
  const path = "a".repeat(64) + ".md";
  await assert.rejects(() => call({ op: "list", id }, token, "https://other.test"));
  await assert.rejects(() => call({ op: "get", id, path: "../test" }));
  assert.equal(await call({ op: "get", id, path }), null);
  await call({ op: "put", id, path, data: "eA==" });
  assert.equal(await call({ op: "get", id, path }), "eA==");
  assert.deepEqual(await call({ op: "list", id }), [path]);
  await call({ op: "logout", id });
  await assert.rejects(() => call({ op: "list", id }));
}
const user = "Tester (42)";
const domains = { weixin: "mmbiz.qpic.cn", zhihu: "pic4.zhimg.com", bilibili: "i0.hdslb.com" };
const waiting = call({ op: "profile", platform: "weixin" });
await new Promise((r) => setTimeout(r, 150));
const url = "ws://127.0.0.1:9527";
await new Promise((resolve, reject) =>
  new WebSocket(url, { origin: "https://evil.test" }).on("error", resolve).on("open", reject),
);
const socket = new WebSocket(url, { origin: "chrome-extension://hchobocdmclopcbnibdnoafilagadion" });
let drafts = 0,
  chunks = 0,
  target;
socket.on("message", (m) => {
  const { id, method, params, token } = JSON.parse(m);
  assert.equal(token, process.env.WECHATSYNC_TOKEN);
  let result = true;
  if (method === "checkAuth") result = { userId: "42", isAuthenticated: true, username: "Tester" };
  if (method === "uploadImage:start") target = params.platform;
  if (method === "uploadImage:chunk") chunks++;
  if (["uploadImage", "uploadImage:complete"].includes(method))
    result = { url: "https://" + domains[params.platform || target] + "/img" };
  if (method === "syncArticle") {
    assert.equal(params.draftOnly, true);
    drafts++;
    result = { results: [{ platform: params.platforms[0], success: true, draftOnly: true }] };
  }
  socket.send(JSON.stringify({ id, result }));
});
assert.equal(await waiting, user);
for (const platform of Object.keys(domains)) {
  const request = crypto.randomUUID();
  await assert.rejects(() => call({ op: "draft", platform, user: "changed", request }), /账号/);
  const src = "data:image/png;base64," + "eHh4".repeat(platform === "weixin" ? 300000 : 1);
  const image = await call({ op: "image", platform, user, src });
  assert.equal(new URL(image).hostname, domains[platform]);
  const payload = { op: "draft", platform, user, request, title: "Sample", content: "<p>Test</p>" };
  await call(payload);
  await assert.rejects(() => call(payload), /提交/);
}
assert.equal(drafts, 3);
assert.ok(chunks >= 3);
log("DAV and Graph mock, WebSocket pairing guard, accounts, chunks and draft-only checks passed");
process.exit(0);
