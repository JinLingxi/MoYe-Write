import { htmlToMarkdown } from "./convert.js";
import { isImage, saveImage } from "./local.js";
import { localImagePrefix } from "./syntax.js";

const xmlLimit = 5_000_000;
const mediaLimit = 24_000_000;
const children = (node, name) => [...(node?.children || [])].filter((child) => !name || child.localName === name);
const child = (node, name) => children(node, name)[0];
const attr = (node, name) => [...(node?.attributes || [])].find((item) => item.localName === name)?.value;
const descendants = (node, name) => [...(node?.getElementsByTagNameNS("*", name) || [])];

async function xmlPart(zip, path) {
  const file = zip.file(path);
  if (!file) return null;
  if (file._data.uncompressedSize > xmlLimit) throw new Error("Word 文档内容过大");
  const text = await file.async("string");
  if (/<!DOCTYPE/i.test(text)) throw new Error("Word 文件包含无效的文档声明");
  const root = new DOMParser().parseFromString(text, "application/xml").documentElement;
  if (root.localName === "parsererror") throw new Error("Word 文件内容损坏");
  return root;
}

export async function wordToMarkdown(file) {
  if (file.size > mediaLimit) throw new Error("Word 文件超过 24 MB");
  const zip = await globalThis.JSZip.loadAsync(file);
  const [root, styles, relationships, numbering] = await Promise.all(["document.xml", "styles.xml", "_rels/document.xml.rels", "numbering.xml"]
    .map((path) => xmlPart(zip, "word/" + path)));
  const body = child(root, "body");
  if (!body) throw new Error("找不到 Word 正文");
  const html = document.implementation.createHTMLDocument();
  const make = (tag) => html.createElement(tag);
  const paragraphStyles = new Map(children(styles, "style").map((style) => [attr(style, "styleId"), style]));
  const targets = new Map(children(relationships, "Relationship").map((entry) => [attr(entry, "Id"), entry]));
  const listDefinitions = new Map(children(numbering, "abstractNum").map((entry) => [attr(entry, "abstractNumId"), entry]));
  const listNumbers = new Map(children(numbering, "num").map((entry) => [attr(entry, "numId"), entry]));
  const images = new Map();
  let mediaBytes = 0;
  let warnings = 0;

  async function inlineImage(node) {
    const reference = attr(descendants(node, "blip")[0], "embed") || attr(descendants(node, "imagedata")[0], "id");
    const rel = targets.get(reference);
    const target = attr(rel, "Target");
    if (!target || attr(rel, "TargetMode") === "External") return null;
    const url = new URL(target, "https://word.invalid/word/document.xml");
    const path = decodeURIComponent(url.pathname.slice(1));
    if (url.origin !== "https://word.invalid" || !path.startsWith("word/media/")) return null;
    const entry = zip.file(path);
    const name = path.split("/").pop();
    if (!entry || !isImage({ name })) return null;
    if (!images.has(path)) {
      const size = entry._data.uncompressedSize;
      if (size + mediaBytes > mediaLimit) return null;
      mediaBytes += size;
      const blob = await entry.async("blob");
      const saved = await saveImage(blob, name);
      images.set(path, localImagePrefix + saved.id);
    }
    const image = make("img");
    image.setAttribute("src", images.get(path));
    image.alt = attr(descendants(node, "docPr")[0], "descr") || name.replace(/\.[^.]+$/, "");
    return image;
  }

  function marker(text) {
    warnings++;
    return html.createTextNode("〔" + text + "，请对照原文〕");
  }

  async function inlineInto(parent, container) {
    for (const node of children(container)) {
      switch (node.localName) {
        case "t": parent.append(node.textContent); break;
        case "tab": parent.append(" "); break;
        case "br": case "cr": parent.append(make("br")); break;
        case "noBreakHyphen": parent.append("‑"); break;
        case "drawing": case "pict": {
          const image = await inlineImage(node).catch(() => null);
          parent.append(image || marker("Word 图片未能导入"));
          break;
        }
        case "oMath": case "oMathPara": parent.append(marker("Word 公式待补录")); break;
        case "r": {
          let inner = parent;
          const style = child(node, "rPr");
          for (const [property, tag] of [["b", "strong"], ["i", "em"], ["strike", "del"], ["u", "u"]]) {
            const prop = child(style, property);
            if (!prop || /^(?:0|false|off|none)$/.test(attr(prop, "val") || "")) continue;
            const element = make(tag);
            inner.append(element);
            inner = element;
          }
          await inlineInto(inner, node);
          break;
        }
        case "hyperlink": {
          const target = attr(targets.get(attr(node, "id")), "Target");
          const anchor = make("a");
          if (/^(?:https?:\/\/|mailto:)/i.test(target || "")) anchor.setAttribute("href", target);
          await inlineInto(anchor, node);
          parent.append(anchor);
          break;
        }
        case "sdt": await inlineInto(parent, child(node, "sdtContent")); break;
        case "ins": case "smartTag": await inlineInto(parent, node); break;
      }
    }
  }

  function listFormat(id, depth) {
    const num = listNumbers.get(id);
    const style = listDefinitions.get(attr(child(num, "abstractNumId"), "val"));
    const override = children(num, "lvlOverride").find((item) => Number(attr(item, "ilvl")) === depth);
    const level = child(override, "lvl") || children(style, "lvl").find((item) => Number(attr(item, "ilvl")) === depth);
    const format = attr(child(level, "numFmt"), "val");
    const start = Number(attr(child(override, "startOverride"), "val") || attr(child(level, "start"), "val")) || 1;
    return [format && !["bullet", "none"].includes(format) ? "ol" : "ul", start];
  }

  async function blocksInto(parent, container) {
    const lists = [];
    for (const node of children(container)) {
      if (node.localName === "p") {
        const props = child(node, "pPr");
        const styleId = attr(child(props, "pStyle"), "val");
        const style = paragraphStyles.get(styleId);
        const styleProps = child(style, "pPr");
        const number = child(props, "numPr") || child(styleProps, "numPr");
        const id = attr(child(number, "numId"), "val");
        if (id && id !== "0") {
          const depth = Math.min(lists.length, Math.max(0, Number(attr(child(number, "ilvl"), "val")) || 0));
          lists.length = Math.min(lists.length, depth + 1);
          if (lists[depth]?.id !== id) {
            const [tag, start] = listFormat(id, depth);
            const list = make(tag);
            if (start !== 1 && tag === "ol") list.start = start;
            const host = depth ? lists[depth - 1].list.lastElementChild : parent;
            host.append(list);
            lists[depth] = { id, list };
          }
          const item = make("li");
          await inlineInto(item, node);
          lists[depth].list.append(item);
          continue;
        }
        const name = attr(child(style, "name"), "val") || styleId || "";
        const outline = attr(child(props, "outlineLvl") || child(styleProps, "outlineLvl"), "val");
        const heading = /^(?:heading|标题)\s*([1-6])$/i.exec(name)?.[1] ||
          (outline && /^[0-5]$/.test(outline) ? Number(outline) + 1 : 0);
        const paragraph = make(heading ? "h" + heading : "p");
        await inlineInto(paragraph, node);
        if (paragraph.textContent.trim() || paragraph.querySelector("img")) parent.append(paragraph);
      } else if (node.localName === "tbl") {
        const table = make("table");
        for (const [index, row] of children(node, "tr").entries()) {
          const line = table.insertRow();
          for (const cell of children(row, "tc")) {
            const place = make(index ? "td" : "th");
            const span = Number(attr(child(child(cell, "tcPr"), "gridSpan"), "val"));
            if (span > 1 && span <= 100) place.colSpan = span;
            await blocksInto(place, cell);
            line.append(place);
          }
        }
        parent.append(table);
      } else if (node.localName === "sdt") await blocksInto(parent, child(node, "sdtContent"));
      else if (node.localName === "oMathPara") parent.append(marker("Word 公式待补录"));
      lists.length = 0;
    }
  }

  await blocksInto(html.body, body);
  const source = htmlToMarkdown(html.body.innerHTML);
  if (!source) throw new Error("Word 文档没有可导入的正文");
  return { source, warnings };
}
