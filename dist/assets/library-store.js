import { readURL, localImageIDs, storedImage, restoreLibraryImage } from "./local.js";

export const styleKeys = [
  "theme",
  "accent",
  "themeColors",
  "font",
  "fontSize",
  "lineHeight",
  "codeTheme",
  "macCode",
  "codeWrap",
  "themeCSS",
  "customThemes",
  "externalFootnotes",
  "captions",
];
export async function helper(payload) {
  const token = sessionStorage.getItem("moye-pair");
  if (!token) throw Error("请先填写本机助手连接码");
  let response;
  try {
    response = await fetch("http://127.0.0.1:38130/", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(240000),
    });
  } catch {
    throw Error("无法连接本机助手。请检查启动状态、浏览器本地网络权限，或在独立窗口打开墨页。");
  }
  const result = await response.json();
  if (result.error) throw Error(result.error);
  return result.value;
}

export async function config(key, value) {
  const db = await new Promise((resolve, reject) => {
    const r = indexedDB.open("moye-connections", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("config");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction("config", value ? "readwrite" : "readonly");
      const s = t.objectStore("config");
      const r = value ? s.put(value, key) : s.get(key);
      t.oncomplete = () => resolve(r.result);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

export function storeFor(c) {
  if (!c.handle) {
    const call = (op, path, data) => helper({ op, id: c.id, path, data });
    return {
      list: () => call("list"),
      async get(path) {
        const data = await call("get", path);
        return data === null ? null : new Blob([Uint8Array.from(atob(data), (s) => s.charCodeAt(0))]);
      },
      async put(path, blob) {
        await call("put", path, (await readURL(blob)).split(",")[1]);
      },
    };
  }
  const dir = c.handle;
  async function file(path, create) {
    const parent = path.startsWith("assets/") ? await dir.getDirectoryHandle("assets", { create }) : dir;
    return parent.getFileHandle(path.split("/").pop(), { create });
  }
  return {
    async list() {
      const names = [];
      for await (const key of dir.keys()) names.push(key);
      return names;
    },
    async get(path) {
      try {
        return await (await file(path, false)).getFile();
      } catch (e) {
        if (e.name === "NotFoundError") return null;
        throw e;
      }
    },
    async put(path, blob) {
      const stream = await (await file(path, true)).createWritable();
      try {
        await stream.write(blob);
        await stream.close();
      } catch (e) {
        await stream.abort().catch(() => {});
        throw e;
      }
    },
  };
}

export async function hash(blob) {
  const bytes = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, "0")).join("");
}
const json = (value) => new Blob([JSON.stringify(value)]);
export const digest = (value) => hash(json(value));
const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9-]{1,100}$/.test(id);
const validPath = /^(?:[a-f0-9]{64}\.(?:md|json)|assets\/[a-f0-9]{64}\.(?:png|jpeg|gif|webp|avif|bmp))$/;
async function read(io, path) {
  if (!validPath.test(path)) throw Error("无效文件路径");
  const data = await io.get(path);
  if (!data || !path.includes(await hash(data))) throw Error("文件未到齐或校验失败：" + path.slice(0, 20));
  return data;
}
const revisions = new Map();
export async function inspect(io, expected) {
  const names = (await io.list()).filter((n) => /^[a-f0-9]{64}\.json$/.test(n));
  const available = new Set(names);
  if (expected && !available.has(expected)) throw Error("缺少上次同步版本，请等待下载完成或检查库位置");
  const heads = new Set(names);
  for (const path of names) {
    if (!revisions.has(path)) {
      const rev = JSON.parse(await (await read(io, path)).text());
      if (rev.format !== "MoYe1" || !Array.isArray(rev.parents)) throw Error("无法识别文稿库");
      revisions.set(path, rev);
    }
    for (const parent of revisions.get(path).parents) {
      if (!available.has(parent)) throw Error("版本文件未到齐，请检查云盘同步进度");
      heads.delete(parent);
    }
  }
  return [...heads].sort().map((path) => ({ ...revisions.get(path), path }));
}
export async function commit(io, data, parents, moved = false) {
  // Immutable files. Publish the revision last, after verifying every new object.
  const known = new Set(parents.flatMap((p) => [...Object.values(p.assets), ...p.docs.map((d) => d.file)]));
  async function write(blob, ext, prefix = "") {
    const path = prefix + (await hash(blob)) + "." + ext;
    if (!validPath.test(path)) throw Error("不支持的文件类型 " + ext);
    if (!known.has(path)) {
      if (!(await io.get(path))) await io.put(path, blob);
      await read(io, path);
      known.add(path);
    }
    return path;
  }
  const assets = Object.create(null),
    docs = [];
  for (const { source, ...doc } of data.docs) {
    for (const id of localImageIDs(source)) {
      if (assets[id]) continue;
      const image = await storedImage(id);
      if (!image) throw Error("缺少本机图片：" + (doc.name || doc.fallback || doc.id));
      assets[id] = await write(image.blob, image.blob.type.split("/")[1], "assets/");
    }
    // Store offsets so literal paths and repeated images round-trip exactly.
    const refs = [];
    let delta = 0;
    const portable = source.replace(/moye-image:([a-zA-Z0-9-]{1,100})\b/g, (match, id, at) => {
      refs.push([at + delta, id]);
      delta += assets[id].length - match.length;
      return assets[id];
    });
    docs.push({ meta: doc, refs, file: await write(new Blob([portable]), "md") });
  }
  const rev = {
    format: "MoYe1",
    parents: parents.map((p) => p.path),
    date: Date.now(),
    docs,
    assets,
    folders: data.folders,
    settings: data.settings,
    moved,
  };
  const path = await write(json(rev), "json");
  return { ...rev, path };
}
export async function unpack(io, rev, verify = false) {
  if (verify) await read(io, rev.path);
  const docs = [];
  for (const [id, path] of Object.entries(rev.assets)) {
    if (!validId(id) || !validPath.test(path) || !path.startsWith("assets/")) throw Error("图片记录无效");
    const local = await storedImage(id);
    if (local) {
      if (verify) await read(io, path);
      if (!path.includes(await hash(local.blob))) throw Error("同一图片编号对应不同内容");
    } else {
      const bytes = await read(io, path);
      await restoreLibraryImage(id, bytes.slice(0, bytes.size, "image/" + path.split(".").pop()));
    }
  }
  for (const { meta, file, refs } of rev.docs) {
    let source = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
      await (await read(io, file)).arrayBuffer(),
    );
    for (const [offset, id] of [...refs].reverse()) {
      const path = rev.assets[id];
      if (!validId(id) || !path || !source.startsWith(path, offset)) throw Error("图片引用无效");
      source = source.slice(0, offset) + "moye-image:" + id + source.slice(offset + path.length);
    }
    docs.push({ ...meta, source });
  }
  if (!docs.length || [...docs, ...rev.folders].some((v) => !validId(v.id))) throw Error("目录或文稿无效");
  const all = [...docs, ...rev.folders];
  if (new Set(all.map((v) => v.id)).size !== all.length) throw Error("重复编号");
  const tree = new Map(rev.folders.map((v) => [v.id, v.parent]));
  for (const id of tree.keys()) {
    let next = id;
    const visited = new Set();
    while (next) {
      if (visited.has(next) || !tree.has(next) || visited.size > 100) throw Error("目录结构无效");
      visited.add(next);
      next = tree.get(next);
    }
  }
  for (const d of docs)
    for (const id of localImageIDs(d.source)) if (!Object.hasOwn(rev.assets, id)) throw Error("缺图");
  const settings = Object.fromEntries(Object.entries(rev.settings).filter(([k]) => styleKeys.includes(k)));
  return { docs, folders: rev.folders, settings };
}
export function merge(a, b) {
  const folders = [...a.folders],
    docs = [...a.docs];
  const remap = new Map();
  function folder(id, seen = new Set()) {
    if (!id || seen.has(id)) return "";
    if (remap.has(id)) return remap.get(id);
    const item = b.folders.find((v) => v.id === id);
    if (!item) return "";
    seen.add(id);
    const parent = folder(item.parent, seen);
    const original = folders.find((v) => v.id === id);
    const same = original && original.name === item.name && (original.parent || "") === parent;
    const key = !original || same ? id : crypto.randomUUID();
    if (!same) folders.push({ ...item, id: key, parent });
    remap.set(id, key);
    return key;
  }
  b.folders.forEach((f) => folder(f.id));
  for (const doc of b.docs) {
    const other = docs.find((v) => v.id === doc.id);
    const target = folder(doc.folder);
    if (other && other.source === doc.source && other.name === doc.name && (other.folder || "") === target)
      continue;
    docs.push(
      other
        ? {
            ...doc,
            id: crypto.randomUUID(),
            folder: target,
            name: (doc.name || doc.fallback || "文稿") + "（云端版本）",
          }
        : { ...doc, folder: target },
    );
  }
  return { docs, folders, settings: a.settings };
}
