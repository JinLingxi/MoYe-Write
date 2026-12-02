import { imageExtension, isImage, loadImageURLs, saveImage, storedImage } from "./local.js";
import { imageDestinations } from "./render.js";
import { localImagePrefix } from "./syntax.js";

export const markdownFile = /\.(?:md|markdown)$/i;

function changeDestinations(source, locations, paths) {
  let result = "", previous = 0;
  for (const { path, start, end } of locations) {
    const target = paths.get(path);
    if (!target || start < previous) continue;
    result += source.slice(previous, start) + target;
    previous = end;
  }
  return result + source.slice(previous);
}

async function relativeImage(directory, path) {
  if (/^[\w+.-]+:|^[\\/]|[?#]/.test(path)) return null;
  let pieces;
  try { pieces = path.replace(/^\.\//, "").split("/").map(decodeURIComponent); }
  catch { return null; }
  if (pieces.some((name) => !name || name === "." || name === ".." || /[\\/:\0]/.test(name))) return null;
  const name = pieces.pop();
  try {
    for (const part of pieces) directory = await directory.getDirectoryHandle(part);
    const file = await (await directory.getFileHandle(name)).getFile();
    return isImage(file) ? file : null;
  } catch (error) {
    if (error.name === "NotFoundError" || error.name === "TypeMismatchError") return null;
    throw error;
  }
}

async function readUTF8(handle) {
  const file = await handle.getFile();
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { throw new Error("写回原文件需要 UTF-8 编码。旧编码的文稿仍可通过「导入」打开。"); }
}

export const diskFileChanged = async (session) => await readUTF8(session.handle) !== session.baseline;

export async function openDiskDocument(handle, directory) {
  const baseline = await readUTF8(handle);
  let source = baseline.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  const session = { handle, directory, baseline, paths: new Map(), busy: false };
  const locations = imageDestinations(source);
  if (directory) {
    const paths = new Map();
    for (const path of new Set(locations.map((image) => image.path))) {
      const file = await relativeImage(directory, path);
      if (!file) continue;
      const { id } = await saveImage(file);
      paths.set(path, localImagePrefix + id);
      session.paths.set(id, path);
    }
    source = changeDestinations(source, locations, paths);
  }
  return { session, source };
}

async function writeFile(handle, content) {
  const output = await handle.createWritable({ mode: "exclusive" });
  try { await output.write(content); await output.close(); }
  catch (error) {
    await output.abort().catch(() => {});
    throw error;
  }
}

async function savePictures(session, ids) {
  const paths = new Map();
  if (!session.directory) return loadImageURLs(ids);
  let assets;
  for (const id of ids) {
    if (!session.paths.has(id)) {
      const image = await storedImage(id);
      const extension = imageExtension(image?.blob?.type);
      if (!extension) continue;
      assets ??= await session.directory.getDirectoryHandle("assets", { create: true });
      const name = crypto.randomUUID() + "." + extension;
      await writeFile(await assets.getFileHandle(name, { create: true }), image.blob);
      session.paths.set(id, "assets/" + name);
    }
    paths.set(id, session.paths.get(id));
  }
  return paths;
}

export async function saveDiskDocument(session, source) {
  const locations = imageDestinations(source).filter(({ path }) => path.startsWith(localImagePrefix));
  const ids = new Set(locations.map(({ path }) => path.slice(localImagePrefix.length)));
  const unchanged = async () => {
    if (await diskFileChanged(session)) throw new Error("磁盘文件在别处被修改了。请重新打开文件，当前编辑仍保存在墨页文稿中。");
  };
  await unchanged();
  const paths = await savePictures(session, ids);
  if (paths.size !== ids.size) throw new Error("部分本机图片不可用，已保留原文件。请先在墨页恢复图片。");
  const restoredPaths = new Map([...paths].map(([id, path]) => [localImagePrefix + id, path]));
  const text = changeDestinations(source, locations, restoredPaths);
  const eol = session.baseline.includes("\r\n") ? "\r\n" : session.baseline.includes("\r") ? "\r" : "\n";
  const content = (session.baseline.startsWith("\ufeff") ? "\ufeff" : "") + text.replaceAll("\n", eol);
  if (content !== session.baseline) {
    await unchanged();
    await writeFile(session.handle, content);
    session.baseline = content;
  }
}
