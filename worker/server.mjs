const maxBytes = 1_950_000;

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

function isRecord(data) {
  return data && typeof data === "object" && !Array.isArray(data);
}

function validState(state) {
  if (!isRecord(state) || !Array.isArray(state.docs) || !Array.isArray(state.folders)) return false;
  const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9-]{1,100}$/.test(id);
  const docs = state.docs.every((doc) => isRecord(doc) && validId(doc.id) && typeof doc.source === "string" &&
    (doc.pinned === undefined || typeof doc.pinned === "boolean") &&
    ["name", "folder", "fallback"].every((key) => typeof doc[key] === "string"));
  const folders = state.folders.every((folder) => isRecord(folder) && validId(folder.id) && typeof folder.name === "string");
  return docs && folders &&
    new Set(state.docs.map(({ id }) => id)).size === state.docs.length &&
    new Set(state.folders.map(({ id }) => id)).size === state.folders.length;
}

async function workspace(request, env, url) {
  const user = request.headers.get("oai-authenticated-user-id");
  if (!user) return json({ error: "需要当前账号登录" }, 401);
  const db = env.DB;
  if (!db) return json({ error: "同步服务暂不可用" }, 503);
  if (request.method === "GET") {
    const stored = await db.prepare("SELECT revision, payload FROM workspaces WHERE owner = ?").bind(user).first();
    return json({ revision: stored?.revision ?? 0, state: stored ? JSON.parse(stored.payload) : null });
  }
  if (request.method !== "PUT") return json({ error: "方法不受支持" }, 405);
  if (request.headers.has("Origin") && request.headers.get("Origin") !== url.origin)
    return json({ error: "跨站请求被拒绝" }, 403);
  const declaredLength = Number(request.headers.get("Content-Length")) || 0;
  if (declaredLength > maxBytes) return json({ error: "文稿超过同步容量" }, 413);
  const raw = await request.arrayBuffer();
  if (raw.byteLength > maxBytes) return json({ error: "文稿超过同步容量" }, 413);
  let input;
  try { input = JSON.parse(new TextDecoder().decode(raw)); } catch { return json({ error: "文稿格式无效" }, 400); }
  if (!Number.isSafeInteger(input?.revision) || input.revision < 0 || !validState(input.state))
    return json({ error: "文稿格式无效" }, 400);
  const payload = JSON.stringify(input.state);
  if (/data:image\/[a-z+\d-]+;base64,/i.test(payload))
    return json({ error: "本机图片不能同步" }, 400);
  const write = input.revision === 0
    ? db.prepare("INSERT INTO workspaces (owner, revision, payload) VALUES (?, 1, ?) ON CONFLICT (owner) DO NOTHING RETURNING revision")
      .bind(user, payload)
    : db.prepare("UPDATE workspaces SET revision = revision + 1, payload = ? WHERE owner = ? AND revision = ? RETURNING revision")
      .bind(payload, user, input.revision);
  const saved = await write.first();
  if (!saved) return json({ error: "远端文稿已经更新" }, 409);
  return json({ revision: saved.revision });
}

export function webEditor(files) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname === "/api/workspace") {
        try { return await workspace(request, env, url); }
        catch { return json({ error: "同步暂不可用" }, 503); }
      }
      if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
      const entry = files[url.pathname === "/" ? "/index.html" : url.pathname];
      if (!Array.isArray(entry)) return new Response("页面不存在", { status: 404 });
      const [mime, digest, body, binary] = entry;
      const headers = { "Content-Type": mime, ETag: digest, "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
      if (digest === request.headers.get("If-None-Match")) return new Response(null, { status: 304, headers });
      if (request.method === "HEAD") return new Response(null, { headers });
      return new Response(binary ? Uint8Array.from(atob(body), (byte) => byte.charCodeAt(0)) : body, { headers });
    },
  };
}
