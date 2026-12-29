import { localImagePrefix } from "./syntax.js";

const dbName = "moye-local-content";
const assetCache = new Map();
let connection;

function openDatabase() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("images", { keyPath: "id" });
      request.result.createObjectStore("history");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function run(store, mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = operation(tx.objectStore(store));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function readURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const pictureType = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp",
  svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp",
};
const pictureExtension = Object.fromEntries(Object.entries(pictureType).map(([ext, type]) => [type, ext]));
export const imageExtension = (type) => pictureExtension[type];
const reportMissing = '本机缺少部分图片，请用原文稿包恢复。';

export function isImage(file) {
  return Boolean(pictureExtension[file.type] || pictureType[file.name?.split(".").pop().toLowerCase()]);
}

export const storedImage = (id) => run("images", "readonly", (store) => store.get(id));

export async function rasterizeSVG(blob) {
  const image = new Image();
  const url = URL.createObjectURL(blob);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(2, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((png) => png ? resolve(png) : reject(new Error("Unable to read SVG")), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function normalizeImage(file, name = file.name || "截图") {
  const type = pictureExtension[file.type] ? file.type : pictureType[name.split(".").pop().toLowerCase()];
  if (!type || !file.size) throw new Error("Unsupported image");
  let blob = file.slice(0, file.size, type);
  if (type === "image/svg+xml") blob = await rasterizeSVG(blob);
  return blob;
}

export async function saveImage(file, name = file.name || "截图") {
  const blob = await normalizeImage(file, name);
  const id = crypto.randomUUID();
  const dataURL = await readURL(blob);
  await run("images", "readwrite", (store) => store.put({ id, blob, name, added: Date.now() }));
  putAssetIntoCache(id, dataURL);
  return { id, name: name.replace(/\.[^.]+$/, "") };
}

function putAssetIntoCache(id, data) {
  if (assetCache.size >= 24) assetCache.delete(assetCache.keys().next().value);
  assetCache.set(id, data);
}

export async function loadImageURLs(ids) {
  const pairs = await Promise.all([...ids].map(async (id) => {
    if (assetCache.has(id)) return [id, assetCache.get(id)];
    try {
      const image = await run("images", "readonly", (store) => store.get(id));
      if (image) {
        const dataURL = await readURL(image.blob);
        putAssetIntoCache(id, dataURL);
        return [id, dataURL];
      }
    } catch {
      // Keep the image location visible if IndexedDB is unavailable.
    }
    return [id, null];
  }));
  return new Map(pairs.filter(([, data]) => data));
}

const assetMarker = /moye-image:([a-zA-Z0-9-]{1,100})\b/g;
export const localImageIDs = (source) => new Set([...source.matchAll(assetMarker)].map((match) => match[1]));

export function portableMarkdown(source, pictures) {
  return source.replace(assetMarker, (whole, id) => pictures.get(id) || whole);
}

export async function importEmbeddedImages(source) {
  const pictures = new Set(source.match(/data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z\d+/=]+/gi) || []);
  const replacements = new Map();
  for (const data of pictures) {
    const response = await fetch(data);
    const image = await saveImage(await response.blob(), "内嵌图片");
    replacements.set(data, localImagePrefix + image.id);
  }
  return source.replace(/data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z\d+/=]+/gi, (url) => replacements.get(url) || url);
}

export async function packageDrafts(drafts, settings) {
  const zip = new globalThis.JSZip();
  const manifest = { format: "moye-drafts", version: 1, docs: [], images: [] };
  const ids = new Set(drafts.flatMap(({ source }) => [...localImageIDs(source)]));
  const paths = new Map();
  for (const id of ids) {
    const image = await run("images", "readonly", (store) => store.get(id));
    if (!image) continue;
    const path = "images/" + id + "." + pictureExtension[image.blob.type];
    paths.set(id, path);
    zip.file(path, image.blob);
    manifest.images.push({ path, name: image.name, type: image.blob.type });
  }
  drafts.forEach(({ source, label, meta, folder, pinned }, index) => {
    const path = "文稿-" + (index + 1) + ".md";
    manifest.docs.push({ path, name: label, meta, folder, ...(pinned === true ? { pinned } : {}) });
    zip.file(path, source.replace(assetMarker, (whole, id) => paths.get(id) || whole));
  });
  if (settings) {
    manifest.folders=settings.folders;
    manifest.customThemes = settings.customThemes;
    manifest.latexTemplates = settings.latexTemplates;
    manifest.latexFavorites = settings.latexFavorites;
  }
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  return {
    blob: await zip.generateAsync({ type: "blob", compression: "DEFLATE" }),
    missing: paths.size !== ids.size ? reportMissing : "",
  };
}

export async function packageArticleImages(pictures, urls) {
  const zip = new globalThis.JSZip();
  let count = 0, missing = 0;
  for (const [id, label] of pictures) {
    const image = urls.get(id);
    if (!image) { missing++; continue; }
    const blob = await (await fetch(image)).blob();
    const ext = pictureExtension[blob.type];
    if (!ext) { missing++; continue; }
    const index = String(++count).padStart(Math.max(2, String(pictures.size).length), "0");
    const name = (label || "图片").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim().slice(0, 65).replace(/[. ]+$/, "") || "图片";
    zip.file(`${index}-${name}.${ext}`, blob);
  }
  return { count, missing, blob: count ? await zip.generateAsync({ type: "blob" }) : null };
}

export async function unpackDrafts(file) {
  const zip = await globalThis.JSZip.loadAsync(file);
  const manifest = JSON.parse(await zip.file("manifest.json")?.async("string") || "{}");
  if (manifest.format !== "moye-drafts" || manifest.version !== 1 ||
      !Array.isArray(manifest.docs) || !manifest.docs.length || !Array.isArray(manifest.images)) {
    throw new Error("Unsupported draft archive");
  }
  const replacements = new Map();
  for (const { path, name, type } of manifest.images) {
    const picture = zip.file(path);
    if (!picture || !pictureExtension[type] || typeof name !== "string") continue;
    const bytes = await picture.async("uint8array");
    const { id } = await saveImage(new Blob([bytes], { type }), name);
    replacements.set(path, localImagePrefix + id);
  }
  const drafts = [];
  for (const { path, name, meta, folder, pinned } of manifest.docs) {
    const entry = zip.file(path);
    if (!entry) throw new Error("Draft content missing");
    let source = await entry.async("string");
    source = source.replace(/images\/[a-zA-Z0-9-]+\.[a-z]+/g, (match) => replacements.get(match) || match);
    drafts.push({ source, name, meta, folder, pinned: pinned === true });
  }
  return { drafts, folders:manifest.folders, customThemes: manifest.customThemes, latexTemplates: manifest.latexTemplates, latexFavorites: manifest.latexFavorites };
}

let historyPrefix = "";
export function setHistoryNamespace(key) {
  historyPrefix = key ? key + "/" : "";
}
export function getHistory(id) {
  id = historyPrefix + id;
  return run("history", "readonly", (store) => store.get(id)).then((data) => data ?? []);
}

export function addHistory(id, source, label, manual = false) {
  id = historyPrefix + id;
  return run("history", "readwrite", (store) => {
    const request = store.get(id);
    request.onsuccess = () => {
      const versions = request.result ?? [];
      if (versions[0]?.source === source) return;
      const at = Date.now();
      if (!manual && versions.length && at - versions[0].at < 45000) return;
      store.put([{ at, source, label }, ...versions].slice(0, 30), id);
    };
  });
}

// Keep stable image IDs when opening a library on a different device.
export function restoreLibraryImage(id,blob){
  return run("images","readwrite",store=>store.add({id,blob,name:id}));
}

// Separate keys share the existing DB, so open 1.3 windows need no schema upgrade.
// Only explicit imports and favourites live here. Article references come from the active library.
const mediaPrefix = namespace => "media/" + encodeURIComponent(namespace) + "/";
export function mediaRecords(namespace) {
  const prefix = mediaPrefix(namespace);
  return run("history", "readonly", store => store.getAll(IDBKeyRange.bound(prefix, prefix + "\uffff")));
}

export function rememberMedia(namespace, { id, star, pinned, alias }) {
  const key = mediaPrefix(namespace) + id;
  return run("history", "readwrite", store => {
    if (star || pinned || alias) return store.put({ id, star, pinned, alias }, key);
    return store.delete(key);
  });
}

// Store the index and the original together. The gallery doesn't fill the editor's data URL cache.
export async function addMedia(namespace, name, blob) {
  const record = {id:crypto.randomUUID(), blob, name, added:Date.now()};
  const db = await openDatabase();
  await new Promise((resolve,reject) => {
    const tx = db.transaction(["images","history"],"readwrite");
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    tx.objectStore("images").add(record);
    tx.objectStore("history").put({id:record.id,pinned:true},mediaPrefix(namespace)+record.id);
  });
  return record;
}
