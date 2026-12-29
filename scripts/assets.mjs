import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";

const mime = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".md": "text/plain; charset=utf-8",
  ".wasm":"application/wasm", ".ttf":"font/ttf", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2",
};
const binaryExtensions = new Set([".png", ".woff2", ".ttf", ".wasm", ".icc", ".bcmap", ".pfb"]);
export async function readAssets(directory, prefix = "") {
  const items = await readdir(directory, { withFileTypes: true });
  const pages = await Promise.all(items.filter((item) => !item.name.startsWith(".") && item.name !== "server").map(async (item) => {
    const { name } = item;
    const file = join(directory, name);
    const path = prefix + "/" + name;
    if (item.isDirectory()) return Object.entries(await readAssets(file, path));
    const extension = extname(name);
    const binary = binaryExtensions.has(extension);
    const bytes = await readFile(file);
    const digest = '"' + createHash("sha256").update(bytes).digest("hex").slice(0, 20) + '"';
    return [[path, [mime[extension] || "text/plain; charset=utf-8", digest, bytes.toString(binary ? "base64" : "utf8"), binary]]];
  }));
  return Object.fromEntries(pages.flat());
}
