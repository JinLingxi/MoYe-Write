import { setupReader, isPDF } from "./reader.js";
import { setupFocus } from "./focus.js";
import { openMedia } from "./media.js";
import { imageSettings, imageTransfer } from "./transfer.js";
import { connectLatexEditor } from "./latex-editor.js";
import { expandSnippet, formulaEntries, formulaGroups, latexContextAt, readCustomFormulas } from "./latex.js";
import { highlightColors, normalizeColor, textColors, textStyleEdit, textStylesAt, underlineStyles } from "./text-color.js";
import { formatChinese, imageLabel, imageMarkdown, localImagePrefix, rubyMarkdown, rubyMarkup, rubyTableTokens, rubyTokens } from "./syntax.js";
import { addHistory, getHistory, importEmbeddedImages, isImage, loadImageURLs, localImageIDs, packageArticleImages, packageDrafts, portableMarkdown, saveImage, unpackDrafts } from "./local.js";
import { htmlToMarkdown } from "./convert.js";
import { syncDrafts } from "./cloud.js";
import { codeThemes, bilibiliFormulaImages, buildArticle, escapeHTML, getTheme, imageAt, listAt, mathIsReady, parseDraft, publishIssues, svgForTex, tableAt, themes } from "./render.js";
import { lineRange, listFormatting, listKeyEdit, listStyleAnchor } from "./structure.js";
import { listStyles } from "./list-styles.js";
import { showGallery, articleColors } from "./gallery.js";
import { formulaRecognitionPanel } from "./formula-recognition.js";
import { tableEditor } from "./table-editor.js";
import { diskFileChanged, markdownFile, openDiskDocument, saveDiskDocument } from "./disk.js";
import { wordToMarkdown } from "./word.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const icon = (name) => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
const editor = $("#editor");
const overlay = $("#source-overlay");
const lines = $("#source-lines");
const paper = $("#paper");
const preview = $("#preview-scroll");
const workspace = $("#workspace");
const search = $("#search-input");
const dialog = $("#edit-dialog");
const toastElement = $("#toast");
const mobile = matchMedia("(max-width: 840px)");
const diskOpenAvailable = Boolean(globalThis.MoyeDesktop && globalThis.showOpenFilePicker);
const diskFolderAvailable = Boolean(globalThis.MoyeDesktop && globalThis.showDirectoryPicker);
const cloudAvailable = !document.documentElement.hasAttribute("data-local-only") && !globalThis.MoyeDesktop;


import {setupConnections,workspace as STORAGE_KEY,rootKey} from "./connections.js";
const publishingPlatforms = { wechat: "公众号", zhihu: "知乎", bilibili: "B 站图文" };
const appearances = { light: ["浅色", "sun"], soft: ["柔和", "soft"], dark: ["深色", "moon"] };
const palettes = {
  violet: "丁香", indigo: "靛蓝", peach: "桃粉",
  blue: "晴蓝", cyan: "湖蓝", coral: "珊瑚",
  teal: "松青", green: "苔绿", cinnabar: "朱砂",
  olive: "橄榄", slate: "石墨", apricot: "杏橙",
  rose: "莓红", plum: "梅紫", caramel: "焦糖",
  copper: "暖铜", amber: "琥珀", chestnut: "栗棕",
};
const defaults = { appearance: "light", palette: "violet", theme: "wisteria", accent: "", fontSize: 16, lineHeight: 1.82, platform: "wechat", width: "desktop", collapsed: false,
  layout: "split", codeTheme: "moye-dark", codeWrap: true, macCode: false,
  pictureNames: true, captions: true, externalFootnotes: true, cloud: false,
  font: "", themeCSS: "", customThemes: [], textColor: "#6f3ab3", highlightColor: "#fff39a", underlineColor: "#6f3ab3",
  latexCompletion: true, latexFavorites: [], latexTemplates: [] };
const welcome = String.raw`# 把数学写清楚

好的数学讲解，往往从一个熟悉的问题开始。
先给读者一个直观的想法，再用公式把它说准确。

## 从一道方程说起

当 $a\ne 0$ 时，一元二次方程 $ax^2+bx+c=0$ 的根可以这样写：

$$
x=\frac{-b\pm\sqrt{b^2-4ac}}{2a}
$$

> 判别式 $\Delta=b^2-4ac$ 的符号，决定了实根的个数。

| 判别式 | 实数根 |
| :--- | :--- |
| $\Delta>0$ | 两个不同的实根 |
| $\Delta=0$ | 一个二重实根 |
| $\Delta<0$ | 没有实根 |

## 留一个练习

用**配方法**推导求根公式，并解释为什么要先确认 $a\ne 0$。`;
const quickstart = [
  "# Markdown 写作速查", "", "## 常用格式", "",
  "- 用 **两个星号** 加粗，用 *一个星号* 写斜体。",
  "- 用尖号写引用，用反引号写 `行内代码`。",
  "- [链接](https://example.com) 和图片都可以用工具栏插入。", "",
  "## 数学公式", "", "行内公式 $a^2+b^2=c^2$。", "",
  "$$", "\\sum_{k=1}^n k=\\frac{n(n+1)}{2}", "$$", "",
  "## 代码示例", "", "```python", "def square(x):", "    return x * x", "```", "",
  "写完后，点击右上角的复制按钮，再粘贴到平台正文。",
].join("\n");

function readStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  const value = JSON.parse(raw);
  if (!Array.isArray(value?.docs) || !value.docs.length ||
      value.docs.some((doc) => typeof doc?.id !== "string" || typeof doc?.source !== "string")) return null;
  value.trash = Array.isArray(value.trash) ? value.trash.filter((doc) =>
    typeof doc?.id === "string" && typeof doc.source === "string" && Number.isFinite(doc.trashedAt)) : [];
  return value;
}

function loadState() {
  try {
    const stored = readStorage();
    if (stored) return stored;
  } catch {
    // The editor can still be used and exported when storage is unavailable.
  }
  return {
    docs: [
      { id: "math-example", emoji: "📖", color: "#7354ad", source: welcome, name: "", fallback: "把数学写清楚" },
      { id: "markdown-guide", emoji: "📄", color: "#137c85", source: quickstart, name: "", fallback: "Markdown 写作速查" },
    ],
    active: "math-example",
    settings: { ...defaults },
  };
}

import { setHistoryNamespace } from "./local.js";
setHistoryNamespace(STORAGE_KEY === rootKey ? "" : STORAGE_KEY);
const state = loadState();
state.trash ??= [];
state.settings = { ...defaults, ...state.settings };
if (!cloudAvailable) state.settings.cloud = false;
if (!Object.hasOwn(appearances, state.settings.appearance)) state.settings.appearance = defaults.appearance;
if (!Object.hasOwn(palettes, state.settings.palette)) state.settings.palette = defaults.palette;
if (state.settings.platform === "juejin") state.settings.platform = "bilibili";
if (!Object.hasOwn(publishingPlatforms, state.settings.platform)) state.settings.platform = defaults.platform;
state.folders = Array.isArray(state.folders) ? state.folders : [];
state.settings.customThemes = Array.isArray(state.settings.customThemes) ? state.settings.customThemes : [];
state.settings.latexTemplates = readCustomFormulas(state.settings.latexTemplates);
state.settings.latexFavorites = Array.isArray(state.settings.latexFavorites) ? state.settings.latexFavorites.filter((value) => typeof value === "string") : [];
state.settings.textColor = normalizeColor(String(state.settings.textColor)) || defaults.textColor;
state.settings.highlightColor = normalizeColor(String(state.settings.highlightColor)) || defaults.highlightColor;
state.settings.underlineColor = normalizeColor(String(state.settings.underlineColor)) || defaults.underlineColor;
if (!Object.hasOwn(themes, state.settings.theme) && !state.settings.customThemes.some(({ id }) => id === state.settings.theme)) state.settings.theme = defaults.theme;
if (!/^#[a-f\d]{6}$/i.test(state.settings.accent)) state.settings.accent = "";
state.settings.fontSize = Math.max(14, Math.min(20, Number(state.settings.fontSize) || 16));
state.settings.lineHeight = Math.max(1.5, Math.min(2.15, Number(state.settings.lineHeight) || 1.82));
if (!state.docs.some((doc) => doc.id === state.active)) state.active = state.docs[0].id;

let parsed;
let parsedSource;
let previewTimer;
let saveTimer;
let toastTimer;
let openPopover;
let submitDialog;
let currentLine = 0;
let mobileSidebar = false;
let mathLoadFailed = false;
let copying = false;
let settingsDirty = false;
let latexEditor;
let foldersDirty = false;
let selectedFolder = "all";
let nextImagesAreSlides = false;
let imageURLs = new Map();
let imagesPending = false;
let pendingImageLoad;
let cloudTimer;
let cloudBusy = false;
const changedDocs = new Map();
const changedPins = new Map();
const positions = new Map();
const expectedScroll = new WeakMap();
const diskSessions = new Map();

const activeDoc = () => state.docs.find((doc) => doc.id === state.active);

function draftTitle(doc) {
  const firstHeading = doc.id === state.active ? parsed?.outline[0]?.title : "";
  return doc.name || firstHeading || doc.title || doc.fallback || "未命名文稿";
}

function setSaveStatus(status, label) {
  $("#save-status").dataset.state = status;
  $("#save-label").textContent = label;
}

function saveNow(triggerCloud = true, trashAction) {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  try {
    let stored;
    try {
      stored = readStorage();
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
    const docs = new Map((stored?.docs ?? state.docs).map((doc) => [doc.id, doc]));
    const trash = new Map((stored?.trash ?? state.trash).map((doc) => [doc.id, doc]));
    let recoveredId;
    for (const [id, doc] of changedDocs) {
      if (doc) {
        const saved = docs.get(id);
        const binned = trash.get(id);
        if (triggerCloud && !saved && binned) {
          // Preserve edits from an editor left open in another window during deletion.
          if (doc.source !== binned.source) {
            const copy = { ...doc, id: makeDraft("").id, name: draftTitle(doc) + "（未同步的修改）" };
            docs.set(copy.id, copy);
            if (state.active === id) recoveredId = copy.id;
          }
          continue;
        }
        docs.set(id, triggerCloud && saved ? { ...doc, pinned: saved.pinned } : doc);
      }
      else docs.delete(id);
    }
    for (const [id, pinned] of changedPins) {
      if (docs.has(id)) docs.set(id, { ...docs.get(id), pinned });
    }
    const folders = foldersDirty ? state.folders : stored?.folders ?? state.folders;
    let restoredId;
    if (trashAction) {
      const { kind, id } = trashAction;
      if (kind === "move") {
        const doc = docs.get(id);
        if (!doc) return false;
        docs.delete(id);
        trash.set(id, {
          ...doc, trashedAt: Date.now(), trashTitle: doc.name || doc.title || trashAction.title,
          trashFolderName: folders.find((folder) => folder.id === doc.folder)?.name || "",
        });
      } else {
        const record = trash.get(id);
        if (!record) return false;
        trash.delete(id);
        if (kind === "restore") {
          const { trashedAt, trashTitle, trashFolderName, ...doc } = record;
          // A different device may have edited the draft while it was in the local bin.
          if (docs.has(id)) doc.id = makeDraft("").id;
          if (!folders.some((folder) => folder.id === doc.folder)) doc.folder = "";
          restoredId = doc.id;
          docs.set(doc.id, doc);
        }
      }
    }
    const ordered = state.docs.map((doc) => docs.get(doc.id)).filter(Boolean);
    const orderedIds = new Set(ordered.map((doc) => doc.id));
    for (const doc of docs.values()) if (!orderedIds.has(doc.id)) ordered.push(doc);
    if (!ordered.length) ordered.push(makeDraft(""));
    const nextActive = restoredId || recoveredId || (docs.has(state.active) ? state.active : ordered[0].id);
    const snapshot = {
      docs: ordered, active: nextActive, trash: [...trash.values()], folders,
      settings: settingsDirty ? state.settings : stored?.settings ?? state.settings,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    const changed = changedDocs.size > 0 || changedPins.size > 0 || foldersDirty ||
      (trashAction && trashAction.kind !== "purge");
    changedDocs.clear();
    changedPins.clear();
    settingsDirty = false;
    foldersDirty = false;
    state.trash = snapshot.trash;
    const activeChanged = nextActive !== state.active;
    if (trashAction || activeChanged) {
      state.docs = ordered;
      state.active = nextActive;
      state.folders = folders;
    }
    for (const doc of state.docs) doc.pinned = docs.get(doc.id)?.pinned === true;
    if (triggerCloud && changed) scheduleCloud();
    setSaveStatus("saved", diskSessions.has(state.active) ? "草稿已保存 · Ctrl+S 写回原文件" : "已保存到此浏览器");
    if (activeChanged && !trashAction) queueMicrotask(() => {
      if (state.active !== nextActive) return;
      renderFolders();
      refreshDocument(false);
      if (recoveredId) toast("已保留这次修改", "原件在另一窗口移到了回收站，这次修改已存为副本。");
    });
    return true;
  } catch {
    setSaveStatus("error", "保存失败，可导出文稿");
    return false;
  }
}

function saveSoon(doc) {
  changedDocs.set(doc.id, doc);
  clearTimeout(saveTimer);
  setSaveStatus("pending", "正在保存");
  saveTimer = setTimeout(saveNow, 230);
}

function changeSettings(patch) {
  Object.assign(state.settings, patch);
  settingsDirty = true;
  saveNow();
  renderSettings();
  renderPreview();
}

function toast(title, detail, kind = "success") {
  clearTimeout(toastTimer);
  toastElement.dataset.kind = kind;
  $("#toast-icon").setAttribute("href", kind === "error" ? "#i-alert" : "#i-check");
  $("#toast-title").textContent = title;
  $("#toast-detail").textContent = detail;
  toastElement.hidden = false;
  toastTimer = setTimeout(() => { toastElement.hidden = true; }, 5500);
}

function updateParsed() {
  if (parsedSource === editor.value) return;
  parsedSource = editor.value;
  parsed = parseDraft(parsedSource);
  const pendingDraft = parsed;
  const keep = new Map([...imageURLs].filter(([id]) => parsed.assetIds.has(id)));
  imageURLs = keep;
  imagesPending = keep.size !== parsed.assetIds.size;
  pendingImageLoad = imagesPending ? loadImageURLs(parsed.assetIds).then((resolved) => {
    if (pendingDraft !== parsed) return;
    imageURLs = resolved;
    imagesPending = false;
    renderPreview();
  }) : undefined;
  const doc = activeDoc();
  if (doc) {
    doc.title = parsed.outline[0]?.title || "";
    if (changedDocs.has(doc.id)) saveSoon(doc);
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

const folderIcons = [..."📁📂🗂📚🎓🏫🧮🔬🌍💻🎨🎵💼📊🏷⭐"];
const docIcons = [..."📄📃📜📝📖📕📗📘📙📔📓📒📑🔖📰🧾✏🧪📐💡"];
const tones = [
  "#ce365c",
  "#dc5938",
  "#e78323",
  "#d6a51b",
  "#7da538",
  "#28915a",
  "#139786",
  "#149ab1",
  "#147dc4",
  "#4459c4",
  "#7952b9",
  "#ae489c",
  "#906555",
  "#536978",
];
const expanded = new Set(state.settings.expandedFolders || []);
function ancestry(id) {
  const path = [];
  while (id) {
    const folder = state.folders.find((f) => f.id === id);
    if (!folder || path.includes(folder)) break;
    path.unshift(folder);
    id = folder.parent;
  }
  return path;
}
function folderPath(id) {
  return ancestry(id)
    .map((f) => f.name)
    .join(" / ");
}
function reveal(id) {
  for (const f of ancestry(id)) expanded.add(f.id);
}
function rememberTree() {
  state.settings.expandedFolders = [...expanded];
  settingsDirty = true;
  saveNow();
}
function metadata() {
  const i = state.settings.colorIndex || 0;
  state.settings.colorIndex = i + 1;
  settingsDirty = true;
  return { color: tones[(i * 5 + 10) % tones.length], modified: Date.now(), order: -Date.now() };
}
function badge(item, folder) {
  const icons = folder ? folderIcons : docIcons;
  const mark = makeElement("span", "tree-badge");
  mark.dataset.key = icons.includes(item.emoji) ? item.emoji : icons[0];
  mark.innerHTML = icon("glyph" + [...folderIcons, ...docIcons].indexOf(mark.dataset.key));
  mark.style.setProperty(
    "--tone",
    /^#[a-f0-9]{6}$/i.test(item.color) ? item.color : tones[item.id.charCodeAt(0) % tones.length],
  );
  return mark;
}
function iconPicker(item, folder) {
  const value = { ...item };
  const panel = makeElement("div", "icon-picker");
  const sample = makeElement("div", "badge-sample");
  const icons = makeElement("div", "pick-grid");
  const colors = makeElement("div", "pick-grid");
  const custom = makeElement("input");
  custom.type = "color";
  value.color = badge(item, folder).style.getPropertyValue("--tone");
  value.emoji = badge(item, folder).dataset.key;
  function paint() {
    sample.replaceChildren(badge(value, folder));
    custom.value = value.color;
    icons.style.color = value.color;
    for (const b of panel.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.value === value.color || b.value === value.emoji));
  }
  function add(grid, key, label) {
    const b = makeElement("button");
    if (key === "emoji") b.innerHTML = icon("glyph" + [...folderIcons, ...docIcons].indexOf(label));
    b.type = "button";
    b.value = label;
    const names = "文件夹 开卷 多层目录 书架 学位 学校 计算器 显微镜 地球 电脑 画板 音乐 公文包 图表 标签 星标 文稿 白纸 卷轴 写作 阅读 图书 已读 书签本 教材 文字书 笔记本 索引本 文集 书签 报纸 清单 铅笔 实验 尺子 灵感".split(" ");
    b.title = key === "emoji" ? names[[...folderIcons, ...docIcons].indexOf(label)] : label;
    b.setAttribute("aria-label", b.title);
    if (key === "color") b.style.backgroundColor = label;
    b.onclick = () => {
      value[key] = label;
      paint();
    };
    grid.append(b);
  }
  for (const emoji of folder ? folderIcons : docIcons) add(icons, "emoji", emoji);
  for (const base of tones)
    for (const weight of [-0.38, -0.18, 0, 0.24, 0.48]) {
      const hex = base.replace(/[0-9a-f]{2}/g, (pair) => {
        const n = parseInt(pair, 16);
        return Math.round(n + weight * (weight < 0 ? n : 255 - n))
          .toString(16)
          .padStart(2, "0");
      });
      add(colors, "color", hex);
    }
  custom.oninput = () => {
    value.color = custom.value;
    paint();
  };
  panel.append(sample, icons, colors, field("自选颜色", custom));
  paint();
  return { panel, read: () => ({ emoji: value.emoji, color: value.color }) };
}
function treeItems() {
  return [
    ...state.folders.map((item) => ({ item, folder: true, parent: item.parent || "", name: item.name })),
    ...state.docs.map((item) => ({ item, folder: false, parent: item.folder || "", name: draftTitle(item) })),
  ];
}
function sortItems(items, mode = state.settings.treeSort) {
  return items.sort(
    (a, b) =>
      Number(!!b.item.pinned) - Number(!!a.item.pinned) ||
      (mode === "name"
        ? a.name.localeCompare(b.name, "zh-CN", { numeric: true })
        : mode === "time"
          ? (b.item.modified || 0) - (a.item.modified || 0)
          : (a.item.order || 0) - (b.item.order || 0)),
  );
}
function treeRows(query) {
  const children = new Map();
  for (const entry of treeItems()) {
    const path = ancestry(entry.parent);
    if (!path.length || path.includes(entry.item)) entry.parent = "";
    if (!children.has(entry.parent)) children.set(entry.parent, []);
    children.get(entry.parent).push(entry);
  }
  const rows = [];
  function visit(parent, depth, matched) {
    for (const entry of sortItems(children.get(parent) || [])) {
      if (selectedFolder === "unfiled" && entry.folder && !query) continue;
      const hit =
        matched || !query || (entry.name + "\n" + (entry.item.source || "")).toLowerCase().includes(query);
      const index = rows.length;
      rows.push({ ...entry, depth });
      if (entry.folder && (expanded.has(entry.item.id) || query)) visit(entry.item.id, depth + 1, hit);
      if (!hit && rows.length === index + 1) rows.pop();
    }
  }
  visit("", 0, false);
  return rows;
}
let dragging;
function dropZone(row, entry) {
  if (entry) {
    row.draggable = true;
    row.ondragstart = (e) => {
      dragging = entry;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("application/x-moye-item", entry.item.id);
    };
    row.ondragend = () => {
      dragging = null;
      delete row.dataset.drop;
    };
  }
  function location(e) {
    if (!dragging || dragging.item === entry?.item) return;
    const rect = row.getBoundingClientRect();
    const y = (e.clientY - rect.top) / rect.height;
    const zone = !entry || (entry.folder && y > 0.25 && y < 0.75) ? "inside" : y < 0.5 ? "before" : "after";
    const parent = zone === "inside" ? entry?.item.id || "" : entry.parent;
    if (dragging.folder && ancestry(parent).includes(dragging.item)) return;
    return { parent, zone };
  }
  row.ondragover = (e) => {
    const dest = location(e);
    if (!dest) return;
    e.preventDefault();
    e.stopPropagation();
    row.dataset.drop = dest.zone;
  };
  row.ondragleave = () => delete row.dataset.drop;
  row.ondrop = (e) => {
    const dest = location(e);
    delete row.dataset.drop;
    if (!dest) return;
    e.preventDefault();
    e.stopPropagation();
    const { parent, zone } = dest;
    const siblings = sortItems(
      treeItems().filter((n) => n.parent === parent && n.item !== dragging.item),
      zone === "inside" ? "manual" : state.settings.treeSort,
    );
    const position =
      zone === "inside"
        ? siblings.length
        : siblings.findIndex((n) => n.item === entry.item) + Number(zone === "after");
    dragging.item[dragging.folder ? "parent" : "folder"] = parent;
    dragging.item.modified = Date.now();
    siblings.splice(position, 0, dragging);
    siblings.forEach(({ item, folder }, i) => {
      item.order = i;
      if (folder) foldersDirty = true;
      else changedDocs.set(item.id, item);
    });
    dragging = null;
    if (zone !== "inside") state.settings.treeSort = "manual";
    selectedFolder = parent || "all";
    reveal(parent);
    rememberTree();
    renderDocumentList();
  };
}
function folderRow(entry, query) {
  const f = entry.item;
  const row = makeElement("div", "draft-row tree-folder");
  const toggle = makeElement("button", "draft-select");
  toggle.title = folderPath(f.id);
  const open = expanded.has(f.id) || !!query;
  toggle.setAttribute("aria-expanded", String(open));
  const glyph = badge(f, true);
  glyph.title = "编辑文件夹图标";
  glyph.onclick = (e) => {
    e.stopPropagation();
    editFolder(f);
  };
  const arrow = makeElement("small", "disclosure");
  arrow.innerHTML = icon("glyph36");
  toggle.append(glyph, makeElement("span", "", f.name), arrow);
  row.classList.toggle("tree-selected", selectedFolder === f.id);
  toggle.onclick = () => {
    if (open) {
      expanded.delete(f.id);
      selectedFolder = f.parent || "all";
    } else {
      expanded.add(f.id);
      selectedFolder = f.id;
    }
    rememberTree();
    renderDocumentList();
  };
  const more = makeElement("button", "icon-button draft-more");
  more.innerHTML = icon("dots");
  more.title = f.name + "的选项";
  more.onclick = () => openFolderMenu(f, more);
  row.oncontextmenu = (e) => {
    e.preventDefault();
    more.click();
  };
  row.append(toggle, more);
  return row;
}
function attachRow(list, row, entry) {
  row.style.marginLeft = Math.min(entry.depth * 14, 70) + "px";
  dropZone(row, entry);
  list.append(row);
}
$("#tree-sort").onchange = (e) => {
  state.settings.treeSort = e.target.value;
  rememberTree();
  renderDocumentList();
};
const headingInput = $("#current-title");
headingInput.onfocus = () => headingInput.select();
headingInput.onkeydown = (e) => {
  if (e.isComposing) return;
  if (e.key === "Escape") headingInput.value = draftTitle(activeDoc());
  if (["Escape", "Enter"].includes(e.key)) headingInput.blur();
};
headingInput.onblur = () => {
  const doc = activeDoc();
  const value = headingInput.value.trim();
  if (value && value !== draftTitle(doc)) {
    doc.name = value;
    doc.modified = Date.now();
    changedDocs.set(doc.id, doc);
    saveNow();
  }
  renderDocumentList();
};

function renderDocumentList() {
  const list = $("#document-list");
  const trashCount = $("#trash-count");
  trashCount.textContent = String(state.trash.length);
  trashCount.hidden = !state.trash.length;
  const query = search.value.trim().toLowerCase();
  const docs = treeRows(query);
  $("#tree-sort").value = state.settings.treeSort || "manual";
  $("#folder-add").title = "新建文件夹 · " + (folderPath(selectedFolder) || "顶层");
  const counts = new Map([["all", state.docs.length]]);
  for (const doc of state.docs) {
    const folder = doc.folder || "unfiled";
    counts.set(folder, (counts.get(folder) || 0) + 1);
  }
  for (const button of $$("#folder-list [data-folder]")) {
    const folder = button.dataset.folder;
    button.setAttribute("aria-pressed", String(folder === selectedFolder));
    button.querySelector(".folder-count").textContent = String(counts.get(folder) || 0);
  }
  list.replaceChildren();
  $("#document-count").textContent = String(docs.filter((e) => !e.folder).length);
  if (!docs.length) list.append(makeElement("p", "side-empty", query ? "没有匹配的文稿" : "这个分组暂无文稿"));

  for (const entry of docs) {
    if (entry.folder) {
      attachRow(list, folderRow(entry, query), entry);
      continue;
    }
    const doc = entry.item;
    const selected = doc.id === state.active;
    const row = makeElement("div", "draft-row" + (selected ? " is-active" : ""));
    const button = makeElement("button", "draft-select");
    button.type = "button";
    const badgeButton = badge(doc, false);
    badgeButton.title = "编辑文稿图标";
    badgeButton.onclick = (e) => {
      e.stopPropagation();
      renameDraft(doc);
    };
    button.append(badgeButton);
    button.append(makeElement("span", "", draftTitle(doc)));
    const pinned = doc.pinned === true;
    button.title = draftTitle(doc) + (pinned ? " · 已置顶" : "");
    if (pinned) {
      button.setAttribute("aria-description", "已置顶");
      const mark = makeElement("span", "draft-pin");
      mark.setAttribute("aria-hidden", "true");
      mark.innerHTML = icon("pin");
      button.append(mark);
    }
    if (selected) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      selectedFolder = doc.folder || "all";
      reveal(doc.folder);
      selectDocument(doc.id);
      renderDocumentList();
    });
    const more = makeElement("button", "icon-button draft-more");
    more.type = "button";
    more.dataset.draftMenu = doc.id;
    more.innerHTML = icon("dots");
    more.setAttribute("aria-label", draftTitle(doc) + "的文稿选项");
    more.setAttribute("aria-expanded", "false");
    more.addEventListener("click", () => openDraftMenu(doc, more));
    row.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openDraftMenu(doc, more);
    });
    row.append(button, more);
    attachRow(list, row, entry);
  }
  const title = draftTitle(activeDoc());
  $("[data-action='save-disk']").hidden = !diskSessions.has(state.active);
  if (document.activeElement !== headingInput) headingInput.value = title;
  $("#current-title").title = title;
  document.title = title + " · 墨页 MoYe";
}

const outlineStyles = { dots: "圆点目录", numbers: "分级编号", plain: "简洁缩进" };
const outlineTypes = { image: "图片", table: "表格", code: "代码块" };
const openSections = new Set();
let outlineRows = [];
let outlineOffset = 0;

function outlinePreferences() {
  return { style: "dots", levels: [1, 2, 3], ...state.settings.outline };
}

$("#outline-settings").onclick = () => {
  const prefs = outlinePreferences();
  const style = makeElement("select");
  for (const [key, name] of Object.entries(outlineStyles)) style.append(selectOption(key, name));
  style.value = prefs.style;
  const levels = Array.from({ length: 6 }, (_, i) => checkField("H" + (i + 1), prefs.levels.includes(i + 1)));
  const kinds = Object.entries(outlineTypes).map(([key, label]) => ({ key, ...checkField(label, prefs[key]) }));
  function group(name, choices) {
    const block = makeElement("fieldset", "outline-options");
    block.append(makeElement("legend", "", name), ...choices.map((c) => c.wrapper));
    return block;
  }
  const button = $("#outline-settings");
  if (openPopover?.button === button) return closePopover();
  closePopover();
  const menu = makeElement("form", "outline-panel dialog-content");
  menu.setAttribute("role","dialog");
  menu.setAttribute("aria-label","大纲设置");
  const apply = makeElement("button","copy-button dialog-primary","应用");
  menu.append(field("目录样式",style),group("标题层级",levels),group("小节内容",kinds),apply);
  menu.onsubmit = event => {
    event.preventDefault();
      const outline = { style: style.value, levels: levels.flatMap((v, i) => (v.input.checked ? [i + 1] : [])) };
      for (const { key, input } of kinds) outline[key] = input.checked;
      state.settings.outline = outline;
      settingsDirty = true;
      saveNow();
      renderOutline(outlineOffset);
    closePopover();
    button.focus({preventScroll:true});
  };
  document.body.append(menu);
  button.setAttribute("aria-expanded","true");
  openPopover = {menu,button,remove:true};
  const position = () => {
    const rect = button.getBoundingClientRect();
    const rightFits = rect.right + menu.offsetWidth + 16 < innerWidth;
    const top = rightFits ? rect.top : rect.bottom + menu.offsetHeight + 16 < innerHeight
      ? rect.bottom + 6 : rect.top - menu.offsetHeight - 6;
    menu.style.left = (rightFits ? rect.right + 8 : Math.max(8,rect.right-menu.offsetWidth)) + "px";
    menu.style.top = Math.max(8, Math.min(top, innerHeight-menu.offsetHeight-8)) + "px";
  };
  position();
  const events = new AbortController();
  openPopover.cleanup = () => events.abort();
  window.addEventListener("resize",position,{signal:events.signal});
  document.addEventListener("scroll",position,{capture:true,signal:events.signal});
  style.focus({preventScroll:true});
};

function renderOutline(offset = editor.selectionStart) {
  const outline = $("#outline");
  const prefs = outlinePreferences();
  outline.dataset.style = prefs.style;
  outline.replaceChildren();
  outlineRows = [];
  // Hidden headings still end the preceding section at the same level.
  const intro = { offset: 0, title: "正文", index: -1, depth: 0, items: [] };
  const groups = [intro],
    stack = [],
    counters = [];
  const events = parsed.outline.map((heading, index) => ({ ...heading, index, items: [] }));
  const totals = { image: 0, table: 0, code: 0 };
  if (Object.keys(totals).some((kind) => prefs[kind])) {
    for (const node of parsed.root.querySelectorAll("img,.image-missing,table,pre")) {
      const kind = node.matches("table") ? "table" : node.matches("pre") ? "code" : "image";
      if (!prefs[kind] || !node.hasAttribute("data-source-offset")) continue;
      const detail =
        kind === "image"
          ? node.alt || node.dataset.imageLabel
          : kind === "table"
            ? Array.from(node.rows[0]?.cells || [], (cell) => cell.textContent.trim()).join(" · ")
            : [
                node.querySelector("code")?.className.replace(/^language-/, ""),
                node.textContent.trim().split("\n")[0],
              ]
                .filter(Boolean)
                .join(" · ");
      events.push({ kind, offset: Number(node.dataset.sourceOffset), detail });
    }
  }
  for (const event of events.sort((a, b) => a.offset - b.offset)) {
    if (event.kind) {
      const label = outlineTypes[event.kind] + " " + ++totals[event.kind];
      (stack.at(-1) || intro).items.push({ ...event, title: label + (event.detail ? " · " + event.detail : "") });
      continue;
    }
    while (stack.length && stack.at(-1).level >= event.level) stack.pop();
    if (prefs.levels.includes(event.level)) {
      event.depth = stack.length;
      counters.length = event.depth + 1;
      counters[event.depth] = (counters[event.depth] || 0) + 1;
      event.number = counters.join(".");
      stack.push(event);
      groups.push(event);
    }
    outlineRows.push({ offset: event.offset, group: stack.at(-1) || intro });
  }
  outlineRows.unshift({ offset: 0, group: intro.items.length ? intro : groups[1] });
  for (const group of groups) {
    if (group === intro && !group.items.length) continue;
    const row = makeElement("div", "outline-row");
    row.style.setProperty("--depth", group.depth);
    const name = group.title || "无题小节";
    const label = prefs.style === "numbers" && group.number ? group.number + " " + name : name;
    const link = makeElement("button", "outline-title", label);
    link.type = "button";
    link.title = name;
    link.onclick = () => jumpToHeading(group, group.index);
    group.link = link;
    outline.append(row);
    if (group.items.length) {
      const key = state.active + ":" + group.index;
      const children = makeElement("div", "outline-items");
      children.style.setProperty("--depth", group.depth);
      const toggle = makeElement("button", "outline-toggle");
      toggle.innerHTML = icon("glyph36");
      toggle.type = "button";
      toggle.setAttribute("aria-label", name + "的小节内容");
      function fold() {
        children.hidden = !openSections.has(key);
        toggle.setAttribute("aria-expanded", String(!children.hidden));
      }
      toggle.onclick = () => {
        if (children.hidden) openSections.add(key);
        else openSections.delete(key);
        fold();
      };
      fold();
      row.append(toggle);
      for (const item of group.items) {
        const target = makeElement("button", "outline-object", item.title);
        target.type = "button";
        target.title = item.title;
        target.onclick = () => jumpToHeading(item);
        children.append(target);
      }
      outline.append(children);
    }
    row.append(link);
  }
  if (!outline.childElementCount)
    outline.append(makeElement("p", "side-empty", "暂无匹配内容，可在大纲设置中调整。"));
  updateOutlineLocation(offset);
}

function renderPreview() {
  clearTimeout(previewTimer);
  updateParsed();
  const platform = state.settings.platform;
  const { section, counts } = buildArticle(parsed, state.settings, platform, "preview", imageURLs);
  $("#article-count").textContent = "文字 " + counts.letters.toLocaleString("zh-CN") + " · 标点 " + counts.punctuation.toLocaleString("zh-CN");
  paper.style.backgroundColor = platform === "wechat" ? getTheme(state.settings).paper : "#ffffff";
  paper.replaceChildren();
  if (section.childElementCount || section.textContent.trim()) {
    paper.append(section);
  } else {
    const empty = makeElement("div", "empty-preview");
    empty.innerHTML = icon("file") + "<p>写下第一行，预览会出现在这里。</p>";
    const start = makeElement("button", "", "开始写作");
    start.type = "button";
    start.addEventListener("click", () => { changeView("source"); editor.focus(); });
    empty.append(start);
    paper.append(empty);
  }
}

function inlineHighlight(value) {
  const token = /\\\([^\n]*?\\\)|(?<!\\)\$(?:(?![\s$])|(?=[ \t]+\\[A-Za-z]))(?:\\.|[^\\$\n])+?\$|`+[^`]+`+|!?\[[^\]]+\]\([^)]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|~~[^~\n]+~~/g;
  let parts = "";
  let from = 0;
  for (const match of value.matchAll(token)) {
    const text = match[0];
    const style = text.startsWith("$") || text.startsWith("\\(") ? "math" :
      text.startsWith("`") ? "code" : /^\!?\[/.test(text) ? "link" :
      text.startsWith("**") || text.startsWith("__") ? "bold" : "italic";
    parts += escapeHTML(value.slice(from, match.index)) + '<span class="syntax-' + style + '">' + escapeHTML(text) + "</span>";
    from = match.index + text.length;
  }
  return parts + escapeHTML(value.slice(from));
}

function renderSource() {
  let fence = "";
  let math = false;
  const highlighted = editor.value.split("\n").map((line, index) => {
    let content;
    const codeFence = /^ {0,3}(`{3,}|~{3,})/.exec(line);
    if (codeFence && !math) {
      content = '<span class="syntax-code">' + escapeHTML(line) + "</span>";
      if (!fence) fence = codeFence[1];
      else if (codeFence[1][0] === fence[0] && codeFence[1].length >= fence.length &&
               /^ {0,3}(?:`{3,}|~{3,})\s*$/.test(line)) fence = "";
    } else if (fence) {
      content = '<span class="syntax-code">' + escapeHTML(line) + "</span>";
    } else if (math || /^\s*(?:\$\$|\\\[)/.test(line)) {
      content = '<span class="syntax-math">' + escapeHTML(line) + "</span>";
      if (math) {
        if (/(?:\$\$|\\\])\s*$/.test(line)) math = false;
      } else if (!/^\s*(?:\$\$|\\\[).+(?:\$\$|\\\])\s*$/.test(line)) {
        math = true;
      }
    } else {
      const heading = /^( {0,3}#{1,6}\s+)(.*)$/.exec(line);
      const quote = /^( {0,3}>\s?)(.*)$/.exec(line);
      const marker = /^(\s*(?:[-+*]|\d+[.)])\s+)(.*)$/.exec(line);
      if (heading) content = '<span class="syntax-heading">' + escapeHTML(heading[1]) + inlineHighlight(heading[2]) + "</span>";
      else if (quote) content = '<span class="syntax-quote">' + escapeHTML(quote[1]) + inlineHighlight(quote[2]) + "</span>";
      else if (marker) content = '<span class="syntax-marker">' + escapeHTML(marker[1]) + "</span>" + inlineHighlight(marker[2]);
      else content = inlineHighlight(line);
    }
    return '<div class="code-line" data-number="' + (index + 1) + '">' + (content || "&#8203;") + "</div>";
  });
  lines.innerHTML = highlighted.join("");
  overlay.scrollTop = editor.scrollTop;
  overlay.scrollLeft = editor.scrollLeft;
  updateCursor();
}

function updateOutlineLocation(offset) {
  outlineOffset = offset;
  const active = outlineRows.findLast((row) => row.offset <= offset)?.group?.link;
  const old = $("#outline [aria-current]");
  if (old === active) return;
  old?.removeAttribute("aria-current");
  active?.setAttribute("aria-current", "location");
}

function updateCursor() {
  const offset = editor.selectionStart;
  const before = editor.value.slice(0, offset);
  const cursorLines = before.split("\n");
  const line = cursorLines.length - 1;
  const column = Array.from(cursorLines[line]).length + 1;
  lines.children[currentLine]?.classList.remove("is-current");
  lines.children[line]?.classList.add("is-current");
  currentLine = line;
  $("#cursor-position").textContent = "行 " + (line + 1) + "，列 " + column;
  updateOutlineLocation(offset);
}

function updateCount() {
  $("#character-count").textContent = Array.from(editor.value).length.toLocaleString("zh-CN") + " 字符";
}

function onEdit() {
  const doc = activeDoc();
  if (doc.source !== editor.value) addHistory(doc.id, doc.source, draftTitle(doc)).catch(() => {});
  if (doc.source!==editor.value) { doc.modified=Date.now(); focusDesk.recordEdit(); }
  doc.source = editor.value;
  saveSoon(doc);
  renderSource();
  updateCount();
  renderFindCount();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    renderPreview();
    if (!openPopover || !openPopover.menu.classList.contains("draft-menu")) renderDocumentList();
    renderOutline();
  }, 85);
}

function setScroll(element, top) {
  element.scrollTop = top;
  expectedScroll.set(element, element.scrollTop);
}

function onScroll(from, to) {
  if (from === editor) {
    overlay.scrollTop = editor.scrollTop;
    overlay.scrollLeft = editor.scrollLeft;
  }
  const expected = expectedScroll.get(from);
  expectedScroll.delete(from);
  if (expected !== undefined && Math.abs(expected - from.scrollTop) < 2) return;
  if (from === preview) {
    const edge = preview.getBoundingClientRect().top + 32;
    const bottom = preview.scrollTop > 0 && preview.scrollHeight - preview.clientHeight - preview.scrollTop < 2;
    const nodes = paper.querySelectorAll("[data-heading]");
    let offset = 0;
    for (const node of nodes) {
      if (!bottom && node.getBoundingClientRect().top > edge) break;
      offset = parsed.outline[node.dataset.heading]?.offset ?? offset;
    }
    updateOutlineLocation(offset);
  } else {
    let low = 0,
      high = lines.children.length;
    while (low + 1 < high) {
      const mid = (low + high) >> 1;
      if (lines.children[mid].offsetTop <= editor.scrollTop + 16) low = mid;
      else high = mid;
    }
    let offset = 0;
    for (let line = 0; line < low; line++) offset = editor.value.indexOf("\n", offset) + 1;
    if (editor.scrollTop > 0 && editor.scrollHeight - editor.clientHeight - editor.scrollTop < 2)
      offset = editor.value.length;
    updateOutlineLocation(offset);
  }
  if (mobile.matches || state.settings.layout !== "split") return;
  const range = from.scrollHeight - from.clientHeight;
  if (range > 0) setScroll(to, ((to.scrollHeight - to.clientHeight) * from.scrollTop) / range);
}

function jumpToHeading(heading, index) {
  toggleSidebar(false);
  locateInSource(heading.offset, heading.offset);
  const target = heading.kind
    ? paper.querySelector('[data-outline-offset="' + heading.offset + '"]')
    : index === -1
      ? paper.firstElementChild
      : paper.querySelector('[data-heading="' + index + '"]');
  if (target)
    setScroll(
      preview,
      preview.scrollTop + target.getBoundingClientRect().top - preview.getBoundingClientRect().top - 20,
    );
}

function locateInSource(start, end) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end > editor.value.length) return;
  showSource();
  editor.focus({ preventScroll: true });
  editor.setSelectionRange(start, end);
  updateCursor();
  const row = lines.children[currentLine];
  if (row) setScroll(editor, row.offsetTop - 11);
}

function refreshDocument(focus) {
  const doc = activeDoc();
  const position = positions.get(doc.id);
  parsedSource = undefined;
  editor.value = doc.source;
  latexEditor?.reset(doc.source);
  editor.setSelectionRange(position?.start ?? 0, position?.end ?? 0);
  updateParsed();
  renderSource();
  renderPreview();
  renderDocumentList();
  renderOutline();
  updateCount();
  setScroll(editor, position?.scroll ?? 0);
  setScroll(preview, 0);
  if (focus) editor.focus({ preventScroll: true });
}

function selectDocument(id, focus = false) {
  closePopover();
  if (id !== state.active) {
    updateParsed();
    positions.set(state.active, { start: editor.selectionStart, end: editor.selectionEnd, scroll: editor.scrollTop });
    state.active = id;
    refreshDocument(false);
    saveNow();
  }
  if (focus) showSource();
  else if (mobile.matches) changeView("source");
  if (mobile.matches || mobileSidebar) toggleSidebar(false);
  if (focus) editor.focus({ preventScroll: true });
}

function addDrafts(drafts, focus = true) {
  const first = drafts[0];
  reveal(first.folder);
  state.docs.unshift(...drafts);
  for (const doc of drafts) changedDocs.set(doc.id, doc);
  if (first.folder !== currentFolder()) renderFolders(first.folder || "all");
  search.value = "";
  selectDocument(first.id, focus);
}

function makeDraft(source, name = "") {
  const id = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  return { ...metadata(), id, source: source.replace(/\r\n?/g, "\n"), name: "", fallback: name || "未命名文稿", folder: currentFolder() };
}

function newDraft() {
  addDrafts([makeDraft("")]);
}

function renderSettings() {
  const { appearance, palette, theme, width, platform, collapsed, layout } = state.settings;
  document.documentElement.dataset.appearance = appearance;
  document.documentElement.dataset.palette = palette;
  const [appearanceLabel, appearanceIcon] = appearances[appearance];
  $("#appearance-icon").setAttribute("href", "#i-" + appearanceIcon);
  $("#appearance-label").textContent = appearanceLabel;
  $("#palette-label").textContent = palettes[palette];
  for (const option of $$(".display-menu [data-setting]")) {
    const selected = state.settings[option.dataset.setting] === option.value;
    option.setAttribute("aria-pressed", String(selected));
    option.querySelector(".choice-check").hidden = !selected;
  }
  workspace.dataset.layout = layout;
  $("#color-button").style.setProperty("--text-color", state.settings.textColor);
  $("#highlight-button").style.setProperty("--highlight-color", state.settings.highlightColor);
  const completion = state.settings.latexCompletion !== false;
  $("#latex-assist-button").setAttribute("aria-pressed", String(completion));
  $("#latex-toggle-state").textContent = completion ? "开" : "关";
  if (!completion) latexEditor?.close();
  const externalNotes = state.settings.externalFootnotes !== false;
  $("[data-action='external-footnotes']").setAttribute("aria-pressed", String(externalNotes));
  $("#external-footnotes-state").textContent = externalNotes ? "开" : "关";
  $("#theme-label").textContent = getTheme(state.settings).name;
  $("#theme-dot").style.backgroundColor = getTheme(state.settings).accent;
  preview.dataset.width = width;
  workspace.classList.toggle("sidebar-collapsed", collapsed);
  workspace.classList.toggle("sidebar-mobile-open", mobileSidebar);
  $("#sidebar-shade").hidden = !mobileSidebar;
  $("#sidebar-toggle").setAttribute("aria-expanded", String(mobile.matches || workspace.classList.contains("reading") ? mobileSidebar : !collapsed));
  $$("[data-width]").filter((node) => node.tagName === "BUTTON").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.width === width));
  });
  $$("[data-platform]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.platform === platform));
  });
  for (const item of $("#codetheme-menu").children) item.setAttribute("aria-pressed", String(item.dataset.theme === state.settings.codeTheme));
  $("#codetheme-button").title = "代码主题 · " + (codeThemes[state.settings.codeTheme]?.name || "墨夜");
  $("#cloud-state").hidden = !state.settings.cloud;
}

function toggleSidebar(force) {
  if (mobile.matches || workspace.classList.contains("reading")) {
    mobileSidebar = force ?? !mobileSidebar;
    renderSettings();
  } else if (force === undefined) {
    changeSettings({ collapsed: !state.settings.collapsed });
  }
}

function changeView(view) {
  workspace.dataset.view = view;
  $$("[data-view]").filter((node) => node.tagName === "BUTTON").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === view));
  });
  if (view === "preview") renderPreview();
}

function closePopover() {
  if (!openPopover) return;
  openPopover.button?.setAttribute("aria-expanded", "false");
  openPopover.cleanup?.();
  if (openPopover.remove) openPopover.menu.remove();
  else openPopover.menu.hidden = true;
  openPopover = undefined;
}

function togglePopover(button, menu) {
  const alreadyOpen = openPopover?.button === button;
  closePopover();
  if (alreadyOpen) return;
  openPopover = { button, menu };
  menu.hidden = false;
  button.setAttribute("aria-expanded", "true");
  if (menu.matches(".command-menu, .format-toolbar .popover")) {
    menu.style.marginLeft = "";
    const bounds = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(bounds.left, innerWidth - bounds.width - 8));
    menu.style.marginLeft = left - bounds.left + "px";
  }
}

function openDraftMenu(doc, button) {
  const menu = makeElement("div", "popover draft-menu");
  menu.innerHTML = '<button type="button" data-operation="pin">' + icon("pin") + (doc.pinned ? "取消置顶" : "置顶文稿") + '</button>' +
    '<button type="button" data-operation="rename">' + icon("pen") + '名称、图标与颜色</button>' +
    '<button type="button" data-operation="move">' + icon("folder") + '移动到文件夹</button>' +
    '<button type="button" data-operation="duplicate">' + icon("file") + '复制文稿</button>' +
    '<button type="button" data-operation="reset">' + icon("history") + '清空正文</button>' +
    '<button type="button" data-operation="delete" class="danger-item">' + icon("trash") + "移到回收站</button>";
  if (!openRowMenu(button, menu)) return;
  menu.addEventListener("click", (event) => {
    const operation = event.target.closest("[data-operation]")?.dataset.operation;
    if (!operation) return;
    closePopover();
    if (operation === "pin") {
      const pinned = doc.pinned !== true;
      doc.pinned = pinned;
      changedPins.set(doc.id, pinned);
      if (saveNow()) toast(pinned ? "文稿已置顶" : "已取消置顶", "");
      renderDocumentList();
      $("[data-draft-menu='" + CSS.escape(doc.id) + "']")?.focus({ preventScroll: true });
    }
    if (operation === "rename") renameDraft(doc);
    if (operation === "move") moveDraft(doc);
    if (operation === "duplicate") addDrafts([{ ...makeDraft(doc.source), folder: doc.folder, name: draftTitle(doc) + "（副本）" }]);
    if (operation === "reset") clearDraft(doc);
    if (operation === "delete") trashDraft(doc);
  });
}

function openRowMenu(button, menu) {
  const alreadyOpen = openPopover?.button === button;
  closePopover();
  if (alreadyOpen) return false;
  document.body.append(menu);
  const position = button.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(position.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8)) + "px";
  menu.style.top = Math.max(8, Math.min(position.bottom + 4, innerHeight - menu.offsetHeight - 8)) + "px";
  button.setAttribute("aria-expanded", "true");
  openPopover = { menu, button, remove: true };
  return true;
}

function field(label, input) {
  const container = makeElement("label");
  container.append(makeElement("span", "", label), input);
  return container;
}

function showDialog(title, fields, submitLabel, onSubmit, destructive = false, wide = false) {
  closePopover();
  $("#dialog-title").textContent = title;
  $("#dialog-content").replaceChildren(...fields);
  $("#dialog-submit").textContent = submitLabel;
  $("#dialog-submit").hidden = false;
  $("#dialog-submit").disabled = false;
  $("#dialog-submit").classList.toggle("dialog-submit-danger", destructive);
  submitDialog = onSubmit;
  dialog.classList.toggle("dialog-wide", wide);
  dialog.showModal();
  const input = dialog.querySelector("input,select,textarea");
  if (input) input.focus();
}

function renameDraft(doc) {
  const name = makeElement("input");
  name.required = true;
  name.maxLength = 100;
  name.value = draftTitle(doc);
  const picker=iconPicker(doc,false);
  showDialog("编辑文稿", [field("文稿名称", name),picker.panel], "保存", () => {
    if (!name.value.trim()) return false;
    if(name.value.trim()!==draftTitle(doc))doc.name = name.value.trim();
    Object.assign(doc,picker.read(),{modified:Date.now()});
    changedDocs.set(doc.id, doc);
    saveNow();
    renderDocumentList();
  });
  name.select();
}

function trashDraft(doc) {
  const previous = state.active;
  if (doc.id === previous) updateParsed();
  if (!saveNow(true, { kind: "move", id: doc.id, title: draftTitle(doc) })) {
    toast("移到回收站失败", "请检查本机存储或刷新后重试。", "error");
    return;
  }
  positions.delete(doc.id);
  diskSessions.delete(doc.id);
  renderFolders();
  if (state.active !== previous || activeDoc().source !== editor.value) refreshDocument(false);
  else renderDocumentList();
  $("#trash-button").focus({ preventScroll: true });
  toast("已移到回收站", "可在左侧回收站恢复。");
}

function restoreDraft(id) {
  if (!saveNow(true, { kind: "restore", id })) {
    toast("恢复失败", "请检查本机存储或重新打开回收站。", "error");
    return;
  }
  dialog.close();
  search.value = "";
  renderFolders(activeDoc().folder || "unfiled");
  toggleSidebar(false);
  showSource();
  refreshDocument(true);
  toast("文稿已恢复", "");
}

function showTrash() {
  const list = makeElement("ul", "trash-list");
  const intro = makeElement("p", "dialog-hint", "回收站保存在当前设备。恢复后文稿回到原分组，原分组已删除时放入「未分组」。");
  const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });
  try { state.trash = readStorage()?.trash ?? state.trash; } catch { /* Display the last saved list. */ }
  for (const record of [...state.trash].sort((a, b) => b.trashedAt - a.trashedAt)) {
    const title = record.trashTitle || record.name || record.title || record.fallback || "未命名文稿";
    const group = state.folders.find(({ id }) => id === record.folder)?.name || record.trashFolderName || "未分组";
    const row = makeElement("li", "trash-row");
    const text = makeElement("div", "trash-summary");
    const date = new Date(record.trashedAt);
    const info = [group, record.pinned === true ? "已置顶" : "", Number.isNaN(date.getTime()) ? "" : dateFormat.format(date)];
    text.append(makeElement("strong", "", title), makeElement("small", "", info.filter(Boolean).join(" · ")));
    const restore = makeElement("button", "secondary-button", "恢复");
    restore.type = "button";
    restore.setAttribute("aria-label", "恢复「" + title + "」");
    restore.addEventListener("click", () => restoreDraft(record.id));
    const remove = makeElement("button", "plain-button trash-remove", "永久删除");
    remove.type = "button";
    remove.setAttribute("aria-label", "永久删除「" + title + "」");
    remove.addEventListener("click", () => {
      dialog.close();
      showDialog("永久删除文稿", [makeElement("p", "", "永久删除「" + title + "」后将无法从回收站恢复。")], "永久删除", () => {
        if (!saveNow(true, { kind: "purge", id: record.id })) {
          toast("删除失败", "请重新打开回收站后重试。", "error");
          return false;
        }
        dialog.close();
        renderDocumentList();
        showTrash();
        toast("文稿已永久删除", "");
        return false;
      }, true);
    });
    const actions = makeElement("div", "trash-actions");
    actions.append(restore, remove);
    row.append(text, actions);
    list.append(row);
  }
  showDialog("回收站", [intro, list.childElementCount ? list : makeElement("p", "", "回收站为空。")], "", null, false, true);
  $("#dialog-submit").hidden = true;
}

function clearDraft(doc) {
  const explanation = makeElement("p", "", "清空《" + draftTitle(doc) + "》的正文。当前内容会保存在本地历史。");
  showDialog("清空正文", [explanation], "保存历史并清空", () => {
    const before = doc.source;
    addHistory(doc.id, before, draftTitle(doc), true).then(() => {
      if (doc.source !== before || !state.docs.includes(doc)) return;
      if (activeDoc() === doc) {
        showSource();
        replaceSelection(0, editor.value.length, "", 0, 0);
      } else {
        doc.source = "";
        doc.title = "";
        changedDocs.set(doc.id, doc);
        saveNow();
        renderDocumentList();
      }
    }, () => toast("清空未执行", "浏览器暂时无法保留历史版本。", "error"));
  }, true);
}

function selectOption(value, label) {
  const option = makeElement("option", "", label);
  option.value = value;
  return option;
}

function customizeTheme(importNew = false) {
  const current = getTheme(state.settings);
  const saved = state.settings.customThemes.find((item) => item.id === state.settings.theme);
  const color = makeElement("input");
  color.type = "color";
  color.value = current.accent;
  const size = makeElement("select");
  for (let points = 14; points <= 20; points++) size.append(selectOption(points, points + " px"));
  size.value = String(current.size);
  const spacing = makeElement("select");
  spacing.append(selectOption(1.6, "紧凑"), selectOption(1.82, "标准"), selectOption(2, "宽松"));
  if (![1.6, 1.82, 2].includes(current.spacing)) spacing.append(selectOption(current.spacing, "主题默认"));
  spacing.value = String(current.spacing);
  const font = makeElement("select");
  font.append(selectOption("", "主题默认"), selectOption("sans", "非衬线字体"), selectOption("serif", "衬线字体"));
  font.value = state.settings.font;
  const options = makeElement("div", "dialog-grid");
  options.append(field("强调色", color), field("正文字号", size), field("正文行距", spacing), field("正文中文字体", font));
  const title = makeElement("input");
  title.maxLength = 45;
  title.value = importNew ? "" : saved?.name || "";
  title.placeholder = "命名后保存到主题列表";
  const css = makeElement("textarea", "large-input");
  css.value = importNew ? "" : current.css;
  css.placeholder = "#nice h2 { color: #4b3684; }";
  css.spellcheck = false;
  const importCSS = makeElement("input");
  importCSS.type = "file";
  importCSS.accept = ".css,.json,text/css,application/json";
  importCSS.hidden = true;
  importCSS.addEventListener("change", async () => {
    const file = importCSS.files[0];
    if (!file) return;
    try {
      const source = decodeSource(await file.arrayBuffer());
      const rules = /\.json$/i.test(file.name) ? JSON.parse(source)?.data?.style : source;
      if (typeof rules !== "string" || !rules.trim()) throw new Error("Missing theme CSS");
      css.value = rules;
      if (importNew || !title.value) title.value = file.name.replace(/\.(css|json)$/i, "").slice(0, title.maxLength);
    } catch { toast("无法读取主题", "请选择 CSS 或包含 data.style 的主题 JSON。", "error"); }
  });
  const importButton = makeElement("button", "plain-button reset-button", "选择 CSS 或主题 JSON");
  importButton.type = "button";
  importButton.addEventListener("click", () => importCSS.click());
  const reset = makeElement("button", "plain-button reset-button", "清除自定义样式");
  reset.type = "button";
  reset.addEventListener("click", () => {
    color.value = (themes[saved?.base || state.settings.theme] || themes.wisteria).accent;
    size.value = String(defaults.fontSize);
    spacing.value = String(defaults.lineHeight);
    font.value = "";
    css.value = "";
  });
  const original = (themes[saved?.base || state.settings.theme] || themes.wisteria).accent;
  const swatches = articleColors(palettes, original, color.value, hex => { color.value = hex; });
  function updateSwatches() {
    for (const b of swatches.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.value === color.value));
  }
  reset.addEventListener("click", updateSwatches);
  color.addEventListener("input", updateSwatches);
  const fields = [options, swatches, field("自定义 CSS", css), field("保存为主题", title), importCSS, importButton, reset];
  if (saved && !importNew) {
    const remove = makeElement("button", "plain-button reset-button", "删除自定义主题");
    remove.type = "button";
    remove.addEventListener("click", () => {
      dialog.close();
      changeSettings({ customThemes: state.settings.customThemes.filter((item) => item.id !== saved.id),
        theme: saved.base, themeCSS: "", accent: "", font: "" });
    });
    fields.push(remove);
  }
  showDialog(importNew ? "导入公众号主题" : "自定义排版（B 站采用主题色）", fields, "应用", () => {
    const patch = { accent: color.value, fontSize: Number(size.value), lineHeight: Number(spacing.value), font: font.value,
      themeCSS: css.value, platform: state.settings.platform === "bilibili" ? "bilibili" : "wechat" };
    if (title.value.trim()) {
      const record = { id: (!importNew && saved?.id) || crypto.randomUUID(), name: title.value.trim(), base: saved?.base || state.settings.theme, css: css.value,
        accent: color.value, fontSize: Number(size.value), lineHeight: Number(spacing.value), font: font.value };
      patch.customThemes = [...state.settings.customThemes.filter((item) => item.id !== record.id), record];
      patch.theme = record.id;
    }
    changeSettings(patch);
  }, false, true);
  if (importNew) importCSS.click();
}

function replaceSelection(start, end, insert, selectedStart, selectedEnd) {
  editor.focus({ preventScroll: true });
  editor.setSelectionRange(start, end);
  const old = editor.value;
  const expected = old.slice(0, start) + insert + old.slice(end);
  if (!document.execCommand?.("insertText", false, insert) || editor.value !== expected) {
    editor.value = old;
    editor.setRangeText(insert, start, end, "end");
    onEdit();
  }
  editor.setSelectionRange(start + selectedStart, start + selectedEnd);
  updateCursor();
}

function formatInline(left, right, placeholder, start = editor.selectionStart, end = editor.selectionEnd) {
  const text = editor.value.slice(start, end) || placeholder;
  replaceSelection(start, end, left + text + right, left.length, left.length + text.length);
}

function formatLines(type) {
  const value = editor.value;
  const selection = editor.selectionStart;
  const [start, end] = lineRange(value, selection, editor.selectionEnd);
  const rows = value.slice(start, end).split("\n");
  const formatted = rows.map((line) => {
    if (type === "quote") return "> " + line;
    const level = Number(type.slice(1));
    return "#".repeat(level) + " " + line.replace(/^\s*#{1,6}\s+/, "");
  }).join("\n");
  replaceSelection(start, end, formatted, formatted.length, formatted.length);
}

function selectionInLiteral() {
  const [start, end] = lineRange(editor.value, editor.selectionStart, editor.selectionEnd);
  updateParsed();
  return parsed.protectedRanges.some(([from, to]) => from <= end && start < to);
}

function insertLink() {
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const label = makeElement("input");
  label.value = editor.value.slice(start, end);
  label.placeholder = "链接文字";
  const address = makeElement("input");
  address.type = "url";
  address.required = true;
  address.placeholder = "https://";
  const inputs = [field("显示文字", label), field("链接地址", address)];
  address.addEventListener("input", () => address.setCustomValidity(""));
  showDialog("插入链接", inputs, "插入", () => {
    let url;
    try { url = new URL(address.value); } catch { /* The form handles invalid URLs. */ }
    if (!url || !["https:", "http:", "mailto:", "tel:"].includes(url.protocol)) {
      address.setCustomValidity("请输入有效的网页、邮箱或电话号码链接");
      address.reportValidity();
      return false;
    }
    const safeLabel = imageLabel(label.value || url.href);
    const insert = "[" + safeLabel + "](<" + url.href + ">)";
    dialog.close();
    replaceSelection(start, end, insert, insert.length, insert.length);
    return false;
  });
}

function textSelection() {
  return { id: state.active, source: editor.value, start: editor.selectionStart, end: editor.selectionEnd };
}

function applyTextStyle(selection, property, value, setting) {
  if (!selection || selection.id !== state.active || selection.source !== editor.value) {
    closePopover();
    toast("文稿内容已更新", "请重新选择要设置格式的文字。", "error");
    return;
  }
  const { start, end, source } = selection;
  closePopover();
  showSource();
  if (latexContextAt(source, start) || latexContextAt(source, end)) {
    toast("选区进入了 LaTeX 公式", "请选中公式外的文字，或选中包含定界符的整段公式。", "error");
    editor.focus({ preventScroll: true });
    return;
  }
  const result = textStyleEdit(source, start, end, property, value);
  if (result) replaceSelection(result.start, result.end, result.text, ...result.selection);
  else editor.focus({ preventScroll: true });
  if (setting && value) changeSettings({ [setting]: value });
}

function formulaTemplateDialog() {
  const draftId = state.active;
  const source = editor.value;
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const insideFormula = latexContextAt(source, start);
  const picker = makeElement("select");
  if (insideFormula) picker.append(selectOption("current", "插入当前公式"));
  else picker.append(selectOption("auto", "按公式选择"), selectOption("inline", "行内公式"), selectOption("block", "独立公式"));
  const categories = makeElement("div", "latex-category");
  categories.setAttribute("role", "group");
  categories.setAttribute("aria-label", "公式模板分类");
  const cards = makeElement("section", "latex-cards");
  const library = makeElement("div", "latex-library");
  const compose = makeElement("section", "latex-edit-form");
  compose.hidden = true;
  const add = makeElement("button", "secondary-button", "新建公式模板");
  add.type = "button";
  add.hidden = state.settings.latexTemplates.length >= 100;

  function insert(entry) {
    if (state.active !== draftId || editor.value !== source) {
      dialog.close();
      toast("文稿内容已更新", "请重新选择公式的插入位置。", "error");
      return;
    }
    const mode = picker.value === "auto" ? (entry.block ? "block" : "inline") : picker.value;
    const block = mode === "block" || (mode === "current" && insideFormula.block);
    let prefix = "", suffix = "";
    if (mode === "block") {
      const before = source.slice(0, start);
      const after = source.slice(end);
      prefix = (!before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n") + "$$\n";
      suffix = "\n$$" + (!after || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n");
    } else if (mode === "inline") {
      prefix = "$";
      suffix = /^\d/.test(source.slice(end)) ? "$ " : "$";
    }
    const selected = mode === "current" ? source.slice(start, end).trim() : "";
    const template = block ? entry.template : entry.template.replace(/\n/g, " ");
    dialog.close();
    latexEditor.apply(start, end, template, selected, prefix, suffix);
  }

  function showGroup(group, focusFavorite) {
    compose.hidden = true;
    for (const button of categories.children) button.setAttribute("aria-pressed", String(button.dataset.group === group));
    add.hidden = group !== "custom" || state.settings.latexTemplates.length >= 100;
    const userEntries = state.settings.latexTemplates.map((item) => ({ ...item, name: "", group: "custom", preview: expandSnippet(item.template).text }));
    const entries = [...formulaEntries, ...userEntries].filter((entry) => group === "favorites" ?
      state.settings.latexFavorites.includes(entry.id ?? entry.name) : entry.group === group);
    let restored;
    cards.replaceChildren(...entries.map((entry) => {
      const key = entry.id ?? entry.name;
      const item = makeElement("div", "latex-tile");
      const tile = makeElement("button", "latex-card");
      tile.type = "button";
      tile.setAttribute("aria-label", entry.label);
      const formula = makeElement("span", "latex-card-preview");
      formula.setAttribute("aria-hidden", "true");
      const graphic = svgForTex(entry.preview, entry.block);
      if (graphic) formula.append(graphic);
      else formula.textContent = entry.name || entry.preview;
      tile.append(formula, makeElement("b", "", entry.label));
      if (entry.name) tile.append(makeElement("code", "", entry.name));
      tile.addEventListener("click", () => insert(entry));
      const actions = makeElement("div", "latex-tile-actions");
      const favorite = state.settings.latexFavorites.includes(key);
      const star = makeElement("button", "", favorite ? "★" : "☆");
      star.type = "button";
      star.setAttribute("aria-label", (favorite ? "取消收藏 " : "收藏 ") + entry.label);
      star.setAttribute("aria-pressed", String(favorite));
      star.addEventListener("click", () => {
        changeSettings({ latexFavorites: favorite ? state.settings.latexFavorites.filter((id) => id !== key) : [...state.settings.latexFavorites, key] });
        showGroup(group, key);
      });
      if (focusFavorite === key) restored = star;
      actions.append(star);
      if (entry.id) {
        const edit = makeElement("button", "", "编辑");
        edit.type = "button";
        edit.setAttribute("aria-label", "编辑模板 " + entry.label);
        edit.addEventListener("click", () => editTemplate(entry));
        actions.append(edit);
      }
      item.append(tile, actions);
      return item;
    }));
    if (!entries.length) cards.append(makeElement("p", "dialog-hint", group === "favorites" ? "点击公式旁的星标即可收藏。" : "保存你常用的公式片段。"));
    if (focusFavorite) (restored ?? categories.querySelector('[aria-pressed="true"]'))?.focus();
  }

  function editTemplate(entry) {
    const name = makeElement("input");
    name.value = entry?.label ?? "";
    name.maxLength = 60;
    const formula = makeElement("textarea");
    formula.rows = 4;
    formula.maxLength = 4096;
    const selected = source.slice(start, end).trim();
    formula.value = entry?.template ?? selected.replace(/^\$\$([\s\S]*?)\$\$$|^\$([^\n]*?)\$$|^\\\[([\s\S]*?)\\\]$|^\\\((.*?)\\\)$/, (_, ...parts) => parts.slice(0, 4).find((value) => value !== undefined) ?? "").trim();
    const block = checkField("插入为独立公式", entry?.block ?? (insideFormula?.block || /^\$\$|^\\\[/.test(selected)));
    const error = makeElement("p", "dialog-error");
    error.setAttribute("role", "alert");
    const finish = makeElement("div", "table-editor-tools");
    const save = makeElement("button", "", "保存模板");
    save.type = "button";
    save.addEventListener("click", () => {
      const id = entry?.id ?? "user:" + crypto.randomUUID();
      const label = name.value.trim(), template = formula.value.trim();
      if (!label || !template) { error.textContent = "请填写模板名称和 LaTeX 内容。"; return; }
      if (mathIsReady() && !svgForTex(expandSnippet(template).text, block.input.checked)) {
        error.textContent = "公式未能渲染，请检查 LaTeX 后再保存。";
        return;
      }
      const record = { id, label, template, block: block.input.checked };
      changeSettings({ latexTemplates: entry ? state.settings.latexTemplates.map((item) => item.id === id ? record : item) : [...state.settings.latexTemplates, record] });
      showGroup("custom");
    });
    const cancel = makeElement("button", "", "取消编辑");
    cancel.type = "button";
    cancel.addEventListener("click", () => { compose.hidden = true; add.focus(); });
    finish.append(save, cancel);
    if (entry) {
      const remove = makeElement("button", "", "删除此模板");
      remove.type = "button";
      remove.addEventListener("click", () => {
        changeSettings({ latexTemplates: state.settings.latexTemplates.filter(({ id }) => id !== entry.id),
          latexFavorites: state.settings.latexFavorites.filter((id) => id !== entry.id) });
        showGroup("custom");
      });
      finish.append(remove);
    }
    compose.replaceChildren(field("模板名称", name), field("LaTeX 内容", formula), block.wrapper,
      makeElement("p", "dialog-hint", "用 ⟦内容⟧ 标记可填写位置，插入后按 Tab 跳到下一处。"), error, finish);
    compose.hidden = false;
    name.focus();
  }

  add.addEventListener("click", () => editTemplate());
  for (const [group, label] of [["favorites", "收藏"], ...formulaGroups, ["custom", "我的模板"]]) {
    const button = makeElement("button", "", label);
    button.type = "button";
    button.dataset.group = group;
    button.addEventListener("click", () => showGroup(group));
    categories.append(button);
  }
  library.append(field("插入方式", picker), categories, add, compose, cards);
  showGroup(state.settings.latexFavorites.length ? "favorites" : formulaGroups[0][0]);
  showDialog("LaTeX 公式模板", [library], "关闭", () => {}, false, true);
  $("#dialog-submit").hidden = true;
}

function connectColorPicker(prefix, palette, applyColor) {
  const get = (suffix) => $("#" + prefix + "-" + suffix);
  const swatches = get("swatches");
  const picker = get("picker"), hex = get("hex"), message = get("error");

  function markSwatch(color) {
    for (const swatch of swatches.children) {
      swatch.setAttribute("aria-pressed", String(swatch.dataset.color === color));
    }
  }

  function setInputs(color, activeColor = color) {
    picker.value = hex.value = color;
    hex.removeAttribute("aria-invalid");
    message.hidden = true;
    markSwatch(activeColor);
  }

  function applyCustomColor() {
    const color = normalizeColor(hex.value);
    if (!color) {
      hex.setAttribute("aria-invalid", "true");
      message.hidden = false;
      hex.focus();
      return;
    }
    applyColor(color);
  }

  for (const [label, color] of palette) {
    const button = makeElement("button");
    button.type = "button";
    button.dataset.color = color;
    button.setAttribute("aria-label", label);
    button.title = label + " " + color.toUpperCase();
    const chip = makeElement("span", "color-chip");
    chip.style.setProperty("--swatch", color);
    button.append(chip);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => applyColor(color));
    swatches.append(button);
  }

  get("confirm").addEventListener("click", applyCustomColor);
  picker.addEventListener("input", () => setInputs(picker.value));
  hex.addEventListener("input", () => {
    const value = normalizeColor(hex.value);
    if (value) picker.value = value;
    markSwatch(value);
    message.hidden = true;
    hex.removeAttribute("aria-invalid");
  });
  hex.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    applyCustomColor();
  });
  return setInputs;
}

function installColorMenu(prefix, property, setting, palette) {
  const trigger = $("#" + prefix + "-button"), menu = $("#" + prefix + "-menu");
  let selection;
  const setInputs = connectColorPicker(prefix, palette, (color) => applyTextStyle(selection, property, color, setting));
  trigger.addEventListener("mousedown", (event) => event.preventDefault());
  trigger.addEventListener("click", () => {
    selection = textSelection();
    setInputs(state.settings[setting]);
    togglePopover(trigger, menu);
  });
  $("#" + prefix + "-clear").addEventListener("click", () => applyTextStyle(selection, property, ""));
}

function installUnderlineMenu() {
  const trigger = $("#underline-button"), menu = $("#underline-menu");
  const styles = $("#underline-styles");
  const followColor = $("#underline-color-clear");
  const colorProperty = "text-decoration-color";
  let selection;
  const setInputs = connectColorPicker("underline", textColors,
    (color) => applyTextStyle(selection, colorProperty, color, "underlineColor"));

  for (const [mode, label] of underlineStyles) {
    const button = makeElement("button", "", label);
    button.type = "button";
    button.dataset.mode = mode;
    const sample = makeElement("span", "underline-sample", "示例");
    sample.style.textDecorationStyle = mode;
    sample.setAttribute("aria-hidden", "true");
    button.append(sample);
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => applyTextStyle(selection, "underline", mode));
    styles.append(button);
  }
  followColor.addEventListener("click", () => applyTextStyle(selection, colorProperty, ""));
  $("#underline-clear").addEventListener("click", () => applyTextStyle(selection, "underline", ""));
  trigger.addEventListener("mousedown", (event) => event.preventDefault());
  trigger.addEventListener("click", () => {
    selection = textSelection();
    const active = textStylesAt(selection.source, selection.start, selection.end);
    const color = active[colorProperty];
    for (const button of styles.children) {
      button.setAttribute("aria-pressed", String(button.dataset.mode === active.underline));
    }
    menu.style.setProperty("--underline-sample-color", color || active.color || "currentColor");
    followColor.setAttribute("aria-pressed", String(Boolean(active.underline && !color)));
    setInputs(color || state.settings.underlineColor, color || "");
    togglePopover(trigger, menu);
  });
}

function installInlineTools() {
  installColorMenu("color", "color", "textColor", textColors);
  installColorMenu("highlight", "background-color", "highlightColor", highlightColors);
  installUnderlineMenu();
  const completionButton = $("#latex-assist-button");
  latexEditor = connectLatexEditor(editor, lines, $("#latex-completion"), replaceSelection,
    () => state.settings.latexCompletion !== false);
  completionButton.addEventListener("mousedown", (event) => event.preventDefault());
  completionButton.addEventListener("click", () => {
    closePopover();
    changeSettings({ latexCompletion: state.settings.latexCompletion === false });
    editor.focus({ preventScroll: true });
  });
}

function openListStyles(kind) {
  const button = $("#" + kind + "-style-button");
  const menu = $("#" + kind + "-style-menu");
  if (openPopover?.button === button) { closePopover(); return; }
  showSource();
  if (selectionInLiteral()) return;
  const source = editor.value, id = state.active;
  const start = editor.selectionStart, end = editor.selectionEnd;
  const anchor = listStyleAnchor(source, start, kind, listAt(source, start, end));
  const [standard] = listStyles[kind];

  menu.replaceChildren(...listStyles[kind].map(({ id: key, label, sample }) => {
    const choice = makeElement("button");
    choice.type = "button";
    choice.setAttribute("aria-label", label);
    choice.setAttribute("aria-pressed", String(key === (anchor?.id || standard.id)));
    choice.append(makeElement("b", "list-style-sample", sample), makeElement("span", "list-style-label", label));
    choice.addEventListener("mousedown", (event) => event.preventDefault());
    choice.addEventListener("click", () => {
      closePopover();
      if (state.active !== id || editor.value !== source) {
        toast("原文已变化", "请重新选择列表样式。", "error");
        return;
      }
      const comment = key === standard.id ? "" : "<!-- moye-list:" + key + " -->\n";
      if (anchor) {
        const text = comment ? anchor.indent + comment : "";
        if (text === source.slice(anchor.start, anchor.end)) { editor.focus(); return; }
        const shift = text.length - anchor.end;
        replaceSelection(anchor.start, anchor.end, text, start + shift, end + shift);
      } else {
        const change = listFormatting(source, start, end, kind, true);
        const position = change.text.search(/[^\s]/);
        if (position < 0) return;
        const [offset] = lineRange(change.text, position);
        const indent = /^[\t ]*/.exec(change.text.slice(offset))[0];
        const prefix = comment ? indent + comment : "";
        const text = change.text.slice(0, offset) + prefix + change.text.slice(offset);
        replaceSelection(change.start, change.end, text,
          ...change.selection.map((value) => value < offset ? value : value + prefix.length));
      }
    });
    return choice;
  }));
  togglePopover(button, menu);
}

function openFormulaRecognition() {
  const source = editor.value, id = state.active;
  const start = editor.selectionStart, end = editor.selectionEnd;
  const inside = latexContextAt(source, start);
  const control = $("#dialog-submit");
  const recognition = formulaRecognitionPanel({ field, previewFormula: svgForTex, withinFormula: inside,
    onReady: (ready) => { if (recognition.panel.isConnected) control.disabled = !ready; } });
  showDialog("公式识别", [recognition.panel], "插入公式", () => {
    if (editor.value !== source || state.active !== id) {
      recognition.showError("原文已变化，请重新打开公式识别以选择插入位置。");
      return false;
    }
    const formula = recognition.getFormula();
    const mode = recognition.getMode();
    const display = mode === "block" || Boolean(inside?.block);
    const latex = display ? formula : formula.replace(/\s*\n\s*/g, " ");
    if (!latex) return false;
    if (mathIsReady() && !svgForTex(latex, display)) {
      recognition.showError("这段 LaTeX 暂时无法渲染，请核对后再插入。");
      return false;
    }
    const text = mode === "block" ? blockText(source, start, end, "$$\n" + latex + "\n$$") :
      mode === "inline" ? "\\(" + latex + "\\)" : latex;
    dialog.close();
    replaceSelection(start, end, text, text.length, text.length);
    return false;
  }, false, true);
  control.disabled = true;
  dialog.addEventListener("close", recognition.dispose, { once: true });
  recognition.focus();
}

function insertCode(block) {
  const { source, start, end } = textSelection();
  let content = source.slice(start, end) || "代码";
  const longest = (content.match(/`+/g) || []).reduce((length, run) => Math.max(length, run.length), 0);
  const fence = "`".repeat(Math.max(block ? 3 : 1, longest + 1));
  if (block) {
    const text = blockText(source, start, end, fence + "\n" + content + "\n" + fence);
    const offset = text.indexOf(fence) + fence.length + 1;
    return replaceSelection(start, end, text, offset, offset + content.length);
  }
  content = content.replaceAll("\n", " ");
  const pad = /^`|`$|^ .* $/.test(content) && content.trim() ? " " : "";
  const opening = fence + pad;
  return replaceSelection(start, end, opening + content + pad + fence, opening.length, opening.length + content.length);
}

function editRuby() {
  const { id, source, start, end } = textSelection();
  const [lineStart, lineEnd] = lineRange(source, start, end);
  const table = tableAt(source, start, end);
  if (source.slice(start, end).includes("\n") || latexContextAt(source, start) || latexContextAt(source, end) ||
      (!table && selectionInLiteral())) {
    toast("此处无法添加注音", "请选中同一行的正文文字。", "error");
    return;
  }
  const line = source.slice(lineStart, lineEnd);
  const tokens = table ? rubyTableTokens(line) : rubyTokens(line);
  const existing = tokens.find(({ index, raw }) => start >= lineStart + index && end <= lineStart + index + raw.length);
  const from = existing ? lineStart + existing.index : start;
  const to = existing ? from + existing.raw.length : end;
  const word = makeElement("input");
  word.required = true;
  word.value = existing?.word ?? source.slice(start, end).trim();
  word.placeholder = "例如：银行";
  const reading = makeElement("input");
  reading.required = true;
  reading.value = existing?.reading ?? "";
  reading.placeholder = "例如：yín háng";
  const sample = makeElement("div", "ruby-preview");
  const error = makeElement("p", "dialog-error");
  error.setAttribute("role", "alert");
  function previewRuby() {
    sample.innerHTML = word.value.trim() ? rubyMarkup(word.value.trim(), reading.value.trim()) : "";
    sample.hidden = !word.value.trim();
  }
  for (const input of [word, reading]) input.addEventListener("input", previewRuby);
  const fields = [field("原文", word), field("注音", reading), sample, error];
  function replaceRuby(text) {
    if (id !== state.active || source !== editor.value) {
      error.textContent = "文稿已更新，请重新选择要注音的文字。";
      return false;
    }
    dialog.close();
    replaceSelection(from, to, text, text.length, text.length);
    return false;
  }
  if (existing) {
    const remove = makeElement("button", "plain-button reset-button", "仅移除注音");
    remove.type = "button";
    remove.addEventListener("click", () => replaceRuby(table ? escapeHTML(existing.word).replaceAll("|", "&#124;") : existing.word));
    fields.push(remove);
  }
  showDialog(existing ? "编辑注音" : "插入注音", fields, existing ? "保存注音" : "插入", () => {
    const base = word.value.trim(), annotation = reading.value.trim();
    if (!base || !annotation) {
      error.textContent = "请填写原文和注音。";
      return false;
    }
    const selected = existing ? "" : source.slice(start, end);
    const leading = /^\s*/.exec(selected)[0];
    const trailing = /\s*$/.exec(selected.slice(leading.length))[0];
    const markup = table ? rubyMarkup(base, annotation).replaceAll("|", "&#124;") : rubyMarkdown(base, annotation);
    return replaceRuby(leading + markup + trailing);
  });
  if (word.value) {
    reading.focus();
    reading.select();
  }
  previewRuby();
}

function format(type) {
  closePopover();
  showSource();
  if (type === "code" || type === "code-block") return insertCode(type === "code-block");
  if (type === "latex-templates") return formulaTemplateDialog();
  if (type === "formula-recognition") return openFormulaRecognition();
  if (type === "table") return tableDialog();
  if (type === "image") return imageDialog();
  if (["list", "ordered", "task"].includes(type)) {
    if (selectionInLiteral()) return;
    const change = listFormatting(editor.value, editor.selectionStart, editor.selectionEnd, type);
    return replaceSelection(change.start, change.end, change.text, ...change.selection);
  }
  if (type === "note") return insertNote();
  if (type === "ruby") return editRuby();
  if (type === "toc") return insertAtCaret("\n\n[TOC]\n\n");
  if (type === "divider") return insertAtCaret("\n\n---\n\n");
  if (type === "slides") return imagePicker(true);
  const inline = {
    bold: ["**", "**", "加粗文字"], italic: ["*", "*", "斜体文字"], strike: ["~~", "~~", "删除线文字"],
    "inline-math": ["$", "$", "a^2+b^2=c^2"],
    "block-math": ["\n\n$$\n", "\n$$\n\n", "\\frac{a}{b}"],
  };
  if (inline[type]) formatInline(...inline[type]);
  else if (type === "link") insertLink();
  else formatLines(type);
}

function clipboardFallback(html, text) {
  let copied = false;
  const handleCopy = (event) => {
    if (!event.clipboardData) return;
    event.preventDefault();
    event.clipboardData.setData("text/html", html);
    event.clipboardData.setData("text/plain", text);
    copied = true;
  };
  document.addEventListener("copy", handleCopy);
  try {
    document.execCommand("copy");
    return copied;
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", handleCopy);
  }
}

async function copyArticle(platform) {
  closePopover();
  if (copying) return;
  if (!editor.value.trim()) {
    toast("文稿为空", "写好正文后再复制。", "error");
    return;
  }
  updateParsed();
  if (imagesPending) {
    toast("正在读取本机图片", "图片加载完成后可以复制。", "error");
    return;
  }
  if (platform === "markdown") {
    const plain = portableMarkdown(editor.value, imageURLs);
    try {
      await navigator.clipboard.writeText(plain);
      toast("已复制 Markdown 原文", "");
    } catch {
      if (clipboardFallback("<pre>" + escapeHTML(plain) + "</pre>", plain)) toast("已复制 Markdown 原文", "");
      else toast("浏览器未允许复制", "也可以导出 Markdown 文件。", "error");
    }
    return;
  }
  const hasMath = !!parsed.root.querySelector("[data-tex]");
  if (platform !== "zhihu" && hasMath && !mathIsReady() && !mathLoadFailed) {
    toast("正在加载数学公式", "加载完成后可复制排版。", "error");
    return;
  }
  const name = publishingPlatforms[platform];
  const { section, text, errors, missingImages } = buildArticle(parsed, state.settings, platform, "clipboard", imageURLs);
  copying = true;
  try {
    const transfer = imageTransfer(section, platform);
    if (transfer && !(await transfer)) return;
  } catch { toast("图片处理失败", "请检查图床设置。", "error"); return; }
  finally { copying = false; }
  const plainText = text;
  let formulaWarning = errors > 0 || (platform !== "zhihu" && mathLoadFailed && hasMath);
  const html = platform === "bilibili" && section.querySelector("svg[aria-label]") ?
    bilibiliFormulaImages(section).then((result) => {
      formulaWarning ||= result.errors > 0;
      return section.outerHTML;
    }) : section.outerHTML;
  copying = true;
  let copied = false;
  try {
    if (navigator.clipboard?.write && globalThis.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": typeof html === "string" ? new Blob([html], { type: "text/html" }) :
          html.then((markup) => new Blob([markup], { type: "text/html" })),
        "text/plain": new Blob([plainText], { type: "text/plain" }),
      })]);
      copied = true;
    } else {
      copied = clipboardFallback(await html, plainText);
    }
  } catch {
    copied = clipboardFallback(await html, plainText);
  } finally {
    copying = false;
  }

  if (!copied) {
    toast("浏览器未允许复制", "允许剪贴板访问后重试，也可以导出排版 HTML。", "error");
  } else if (formulaWarning) {
    toast("已复制，部分公式需检查", "未能排版的公式已保留原始 LaTeX。", "error");
  } else if (missingImages) {
    toast("已复制，部分图片需恢复", "可从存有原图的设备导出文稿包。", "error");
  } else if (parsed.assetIds.size || typeof html !== "string") {
    toast("已复制" + name + "格式", "粘贴后核对图片。需要补传时，可在「发布 → 发布检查与图片包」下载。");
  } else {
    toast("已复制" + name + "格式", "打开" + name + "编辑器，在正文处粘贴。");
  }
}

function publishCheck() {
  updateParsed();
  const article = parsed;
  const { id, source } = textSelection();
  const hasMath = Boolean(article.root.querySelector("[data-tex]"));
  const bilibili = state.settings.platform === "bilibili";
  const pictures = new Map();
  for (const image of article.root.querySelectorAll("img[data-asset]")) {
    if (!pictures.has(image.dataset.asset)) pictures.set(image.dataset.asset, image.alt);
  }
  const queries = [["table", "表格"], ["img,.image-missing[data-image-label]", "图片"], ["[data-tex]", "公式"], ["ol,ul", "列表"]];
  const totals = queries.map(([selector, label]) => label + " " + article.root.querySelectorAll(selector).length);
  const summary = makeElement("p", "", totals.join("　"));
  const findings = makeElement("ul", "publish-findings");
  findings.setAttribute("aria-label", "检查结果");
  const status = makeElement("p", "dialog-hint");
  status.setAttribute("role", "status");
  const message = makeElement("p", "dialog-error");
  message.setAttribute("role", "status");

  const isCurrent = () => id === state.active && source === editor.value;
  const submit = $("#dialog-submit");
  let packing = false;
  function refreshFindings() {
    if (!findings.isConnected || !dialog.open || !isCurrent()) return;
    const issues = publishIssues(article, imageURLs, imagesPending);
    const rows = issues.map((issue) => {
      const li = makeElement("li");
      const located = Number.isInteger(issue.start) && Number.isInteger(issue.end) &&
        issue.start >= 0 && issue.end > issue.start && issue.end <= source.length;
      const row = makeElement(located ? "button" : "div", "publish-finding");
      if (located) {
        row.type = "button";
        row.addEventListener("click", () => {
          if (!isCurrent()) {
            message.textContent = "文稿已更新，请重新打开发布检查。";
            return;
          }
          dialog.close();
          locateInSource(issue.start, issue.end);
        });
      }
      const text = makeElement("span", "publish-finding-text");
      text.append(makeElement("strong", "", issue.label),
        makeElement("span", "publish-finding-detail", issue.detail.replace(/\s+/g, " ").slice(0, 150)));
      const line = located ? source.slice(0, issue.start).split("\n").length : null;
      row.append(text, makeElement("span", "publish-finding-action", located ? "第 " + line + " 行 · 定位" : "原文位置不可用"));
      li.append(row);
      return li;
    });
    findings.replaceChildren(...rows);
    findings.hidden = !rows.length;
    const notices = [];
    if (hasMath && !mathIsReady()) notices.push(mathLoadFailed ? "公式引擎未加载，公式检查暂不可用。" : "正在加载公式引擎。");
    if (imagesPending) notices.push("正在读取本机图片。");
    if (!issues.length && !notices.length) notices.push("文稿检查通过。");
    status.textContent = notices.join(" ");
    submit.disabled = imagesPending || packing;
  }
  const fields = [summary, findings, status];
  if (bilibili && article.root.querySelector("table")) fields.push(makeElement("p", "dialog-hint", "B 站图文会把表格展开为逐行文本。"));
  if (bilibili && hasMath) fields.push(makeElement("p", "dialog-hint", "B 站图文的独立和复杂公式可随图片包补传。"));
  if (pictures.size) fields.push(makeElement("p", "dialog-hint", "含 " + pictures.size + " 张本机图片。粘贴后核对图片，需要时按包内编号补传。"));
  fields.push(message);
  const hasPackage = pictures.size || (bilibili && hasMath);
  showDialog("发布检查", fields, "下载发布图片包", () => {
    if (imagesPending || packing || !hasPackage || !isCurrent()) return false;
    packing = true;
    submit.disabled = true;
    const pack = async () => {
      const labels = new Map(pictures);
      const urls = new Map(imageURLs);
      let formulaErrors = 0;
      if (bilibili && hasMath) {
        if (!mathIsReady() && !mathLoadFailed) await window.MoyeMathReady;
        const { section, errors } = buildArticle(article, state.settings, "bilibili", "file", imageURLs);
        const formulas = await bilibiliFormulaImages(section);
        formulaErrors = errors + formulas.errors;
        for (const [label, url] of formulas.images) {
          const id = "bilibili:" + label;
          labels.set(id, label);
          urls.set(id, url);
        }
      }
      const result = await packageArticleImages(labels, urls);
      result.missing += formulaErrors;
      return result;
    };
    void pack().then(({ count, missing, blob }) => {
      if (!message.isConnected || !dialog.open) return;
      if (blob) downloadBlob(blob, "墨页发布图片.zip");
      message.textContent = count ? "已打包 " + count + " 张图片。" + (missing ? "缺少 " + missing + " 张。" : "") :
        missing ? "没有可打包的图片，有 " + missing + " 项图片或公式需检查。" : "没有需要打包的图片或复杂公式。";
    }).catch(() => { message.textContent = "打包失败，请检查图片后重试。"; }).finally(() => {
      packing = false;
      if (message.isConnected && dialog.open) submit.disabled = imagesPending;
    });
    return false;
  });
  submit.hidden = !hasPackage;
  refreshFindings();
  if (imagesPending) pendingImageLoad?.then(refreshFindings);
  if (hasMath && !mathIsReady() && !mathLoadFailed) window.MoyeMathReady.then(refreshFindings);
}

async function exportDocument(type) {
  closePopover();
  updateParsed();
  const name = draftTitle(activeDoc()).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").slice(0, 90).trim() || "墨页文稿";
  let blob;
  if (type === "zip" || type === "backup") {
    const docs = type === "zip" ? [activeDoc()] : state.docs;
    try {
      const packed = await packageDrafts(docs.map((doc) => ({
        meta:{folderId:doc.folder,name:doc.name,color:doc.color,emoji:doc.emoji,order:doc.order,modified:doc.modified}, source: doc.source, label: draftTitle(doc), folder: state.folders.find(({ id }) => id === doc.folder)?.name || "",
        pinned: doc.pinned === true,
      })), type === "backup" ? {...state.settings,folders:state.folders} : undefined);
      downloadBlob(packed.blob, type === "backup" ? "墨页文稿备份.zip" : name + ".zip");
      if (packed.missing) toast("文稿包已导出", packed.missing, "error");
    } catch { toast("无法导出文稿包", "检查浏览器是否允许访问本机存储。", "error"); }
    return;
  }
  if (imagesPending) { toast("正在读取本机图片", "图片加载完成后可以导出。", "error"); return; }
  if (type === "pdf") {
    if (parsed.root.querySelector("[data-tex]") && !mathIsReady() && !mathLoadFailed) {
      toast("正在加载数学公式", "加载完成后可打印或存为 PDF。", "error");
      return;
    }
    renderPreview();
    window.print();
    return;
  }
  if (type === "html") {
    const hasMath = !!parsed.root.querySelector("[data-tex]");
    if (hasMath && !mathIsReady() && !mathLoadFailed) {
      toast("正在加载数学公式", "加载完成后可导出排版 HTML。", "error");
      return;
    }
    const platform = state.settings.platform;
    const { section, errors } = buildArticle(parsed, state.settings, platform, "file", imageURLs);
    const bodyStyle = "max-width:740px;margin:0 auto;padding:32px 24px;background:" +
      (platform === "wechat" ? getTheme(state.settings).paper : "#fff");
    const html = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHTML(name) +
      '</title></head><body style="' + bodyStyle + '">' + section.outerHTML + "</body></html>";
    blob = new Blob([html], { type: "text/html;charset=utf-8" });
    if (errors || (hasMath && mathLoadFailed)) toast("已导出，部分公式需检查", "未能排版的公式已保留原始 LaTeX。", "error");
  } else {
    blob = new Blob([portableMarkdown(editor.value, imageURLs)], { type: "text/markdown;charset=utf-8" });
  }
  downloadBlob(blob, name + "." + type);
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = makeElement("a");
  link.download = filename;
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function decodeSource(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(bytes);
  }
}

async function openDiskHandle(handle, directory) {
  if (!markdownFile.test(handle.name)) throw new Error("请选择 .md 或 .markdown 文件。");
  let previousId;
  for (const [id, previous] of diskSessions) {
    if (!await handle.isSameEntry(previous.handle)) continue;
    if ((previous.directory || !directory) && !await diskFileChanged(previous)) {
      selectDocument(id, true);
      return;
    }
    directory ??= previous.directory;
    previousId = id;
    break;
  }
  const { source, session } = await openDiskDocument(handle, directory);
  const draft = makeDraft(source, handle.name.replace(markdownFile, ""));
  if (previousId) diskSessions.delete(previousId);
  diskSessions.set(draft.id, session);
  addDrafts([draft]);
  toast("已打开本地文件", "按 Ctrl+S 写回「" + handle.name + "」。");
}

function diskOpenError(error) {
  if (error.name !== "AbortError") toast("无法打开本地文稿", error.message || "请确认文件权限后重试。", "error");
}

async function chooseDiskFile() {
  if (!diskOpenAvailable) return;
  try {
    const [handle] = await showOpenFilePicker({
      multiple: false, excludeAcceptAllOption: true,
      types: [{ description: "Markdown 文稿", accept: { "text/markdown": [".md", ".markdown"] } }],
    });
    if (handle) await openDiskHandle(handle);
  } catch (error) { diskOpenError(error); }
}

async function chooseDiskFolder() {
  if (!diskFolderAvailable) return;
  try {
    const directory = await showDirectoryPicker({ mode: "readwrite" });
    const handles = [];
    for await (const handle of directory.values()) if (handle.kind === "file" && markdownFile.test(handle.name)) handles.push(handle);
    handles.sort((first, second) => first.name.localeCompare(second.name, "zh"));
    if (!handles.length) { toast("目录中没有文稿", "请选择包含 Markdown 文件的目录。", "error"); return; }
    const select = makeElement("select");
    handles.forEach((handle, index) => select.append(selectOption(String(index), handle.name)));
    showDialog("打开文稿文件夹", [field("Markdown 文件", select),
      makeElement("p", "dialog-hint", "从所选目录读取文稿和图片，新增图片写入同目录的 assets 文件夹。")], "打开文稿", () => {
      void openDiskHandle(handles[Number(select.value)], directory).catch(diskOpenError);
    });
  } catch (error) { diskOpenError(error); }
}

async function saveOriginalFile() {
  const doc = activeDoc(), session = diskSessions.get(doc.id);
  if (!session || session.busy) return;
  const source = editor.value;
  session.busy = true;
  updateParsed();
  saveNow();
  try {
    if (!session.directory && session.handle.requestPermission && await session.handle.requestPermission({ mode: "readwrite" }) !== "granted") {
      throw new Error("需要该文稿的写入权限。更改已保存在墨页草稿中。");
    }
    await saveDiskDocument(session, source);
    if (activeDoc() === doc && editor.value === source) setSaveStatus("saved", "已写回原文件");
    toast("已写回原文件", session.handle.name);
  } catch (error) {
    toast("未写回磁盘文件", error.message || "请确认文件权限后重试。", "error");
  } finally { session.busy = false; }
}

async function importFiles(files) {
  const pdfs = files.filter(isPDF);
  if (pdfs.length) {
    void reader.open(pdfs[0]);
    if (pdfs.length > 1) toast("已打开第一份 PDF", "一次对照一份资料，点击文件名可更换。");
    files = files.filter(file => !isPDF(file));
    if (!files.length) return;
  }
  const results = await Promise.allSettled(files.map(async (file) => {
    if (/\.zip$/i.test(file.name)) return unpackDrafts(file);
    const name = file.name.replace(/\.[^.]+$/, "");
    if (/\.docx$/i.test(file.name)) {
      const { source, warnings } = await wordToMarkdown(file);
      return { drafts: [{ source, name }], warnings };
    }
    if (!/\.(?:md|markdown|txt|html?)$/i.test(file.name)) throw new Error("Unsupported format");
    const raw = decodeSource(await file.arrayBuffer());
    const markdown = /\.html?$/i.test(file.name) ? htmlToMarkdown(raw) : raw;
    return { drafts: [{ source: await importEmbeddedImages(markdown), name }] };
  }));
  const docs = [];
  let wordWarnings = 0;
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    wordWarnings += result.value.warnings || 0;
    const imported = new Map();
    const folders = Array.isArray(result.value.folders)
      ? result.value.folders.filter((f) => f && typeof f.id === "string" && typeof f.name === "string")
      : [];
    for (const f of folders) imported.set(f.id, crypto.randomUUID());
    for (const f of folders) {
      state.folders.push({
        id: imported.get(f.id),
        name: f.name,
        parent: imported.get(f.parent) || "",
        emoji: f.emoji,
        color: f.color,
        order: f.order,
        modified: f.modified,
      });
      foldersDirty = true;
    }
    for (const record of result.value.drafts) {
      const draft = makeDraft(record.source, record.name);
      if (record.pinned === true) draft.pinned = true;
      if (record.meta) {
        for (const key of ["name", "color", "emoji", "order", "modified"])
          if (["string", "number"].includes(typeof record.meta[key])) draft[key] = record.meta[key];
      }
      if (record.meta && Array.isArray(result.value.folders))
        draft.folder = imported.get(record.meta.folderId) || "";
      else if (record.folder) {
        let folder = state.folders.find(({ name }) => name === record.folder);
        if (!folder) {
          folder = { id: crypto.randomUUID(), name: String(record.folder).slice(0, 60) };
          state.folders.push(folder);
          foldersDirty = true;
        }
        draft.folder = folder.id;
      }
      docs.push(draft);
    }
    if (Array.isArray(result.value.customThemes)) {
      const imported = result.value.customThemes.filter((item) => item && Object.hasOwn(themes, item.base) &&
        typeof item.name === "string" && typeof item.css === "string");
      state.settings.customThemes.push(...imported.map((item) => ({ ...item, id: crypto.randomUUID() })));
      if (imported.length) settingsDirty = true;
    }
    const templates = readCustomFormulas(result.value.latexTemplates);
    if (templates.length) {
      state.settings.latexTemplates = readCustomFormulas([...state.settings.latexTemplates, ...templates]);
      settingsDirty = true;
    }
    if (Array.isArray(result.value.latexFavorites)) {
      const keys = new Set([...formulaEntries.map(({ name }) => name), ...state.settings.latexTemplates.map(({ id }) => id)]);
      state.settings.latexFavorites = [...new Set([...state.settings.latexFavorites, ...result.value.latexFavorites.filter((id) => keys.has(id))])];
      settingsDirty = true;
    }
  }
  if (docs.length) {
    renderFolders();
    addDrafts(docs);
  }
  const failed = results.filter((outcome) => outcome.status === "rejected").length;
  if (failed || wordWarnings) {
    const notices = [
      failed ? failed + " 个文件未能导入。支持 Markdown、Word (.docx)、HTML、纯文本和墨页文稿包。" : "",
      wordWarnings ? "Word 正文有 " + wordWarnings + " 处公式或图片需要对照原文件，稿件里已标记。" : "",
    ];
    toast(docs.length ? "已导入 " + docs.length + " 篇文稿" : "导入失败", notices.filter(Boolean).join(" "), "error");
  } else if (docs.length) toast("已导入 " + docs.length + " 篇文稿", "可以继续编辑或复制排版。");
}

function openThemeGallery() {
  closePopover();
  showGallery({
    settings: state.settings, palettes, changeSettings,
    draft: editor.value, imageURLs,
    saveFavorites: keys => {
      state.settings.themeFavorites = keys;
      settingsDirty = true;
      saveNow();
    },
    importTheme: () => customizeTheme(true),
  });
}
$("#theme-button").addEventListener("click", openThemeGallery);

for (const [key, theme] of Object.entries(codeThemes)) {
  const button = makeElement("button", "", theme.name);
  button.type = "button";
  button.dataset.theme = key;
  button.addEventListener("click", () => { closePopover(); changeSettings({ codeTheme: key }); });
  $("#codetheme-menu").append(button);
}

function showSource() {
  if (!mobile.matches && !workspace.classList.contains("reading") && state.settings.layout === "preview") changeSettings({ layout: "split" });
  changeView("source");
}

function checkField(label, checked) {
  const input = makeElement("input");
  input.type = "checkbox";
  input.checked = checked;
  const wrapper = makeElement("label", "check-line");
  wrapper.append(input, makeElement("span", "", label));
  return { wrapper, input };
}

function currentFolder() {
  return state.folders.some(({ id }) => id === selectedFolder) ? selectedFolder : "";
}

function renderFolders(selected = selectedFolder) {
  const entries = [
    { id: "all", name: "全部文稿", glyph: "stack" },
    { id: "unfiled", name: "未分组", glyph: "inbox" },
  ];
  selectedFolder = selected === "unfiled" || state.folders.some((f) => f.id === selected) ? selected : "all";
  reveal(selectedFolder);
  $("#folder-list").replaceChildren(
    ...entries.map(({ id, name, glyph }) => {
      const row = makeElement("div", "folder-row");
      const button = makeElement("button", "folder-select");
      const count = makeElement("span", "folder-count");
      const symbol = makeElement("span", "folder-glyph");
      symbol.innerHTML = icon(glyph);
      button.type = "button";
      button.dataset.folder = id;
      button.setAttribute("aria-label", name);
      button.title = name;
      count.setAttribute("aria-hidden", "true");
      button.append(symbol, makeElement("span", "folder-name", name), count);
      button.addEventListener("click", () => {
        selectedFolder = id;
        renderDocumentList();
      });
      row.append(button);
      dropZone(row, null);
      return row;
    }),
  );
}

function openFolderMenu(folder, button) {
  const menu = makeElement("div", "popover draft-menu");
  menu.innerHTML =
    '<button type="button" data-operation="rename">' +
    icon("pen") +
    '编辑与移动</button><button type="button" data-operation="child">新建子文件夹</button><button type="button" data-operation="article">新建文稿</button>' +
    '<button type="button" data-operation="remove" class="danger-item">' +
    icon("trash") +
    "删除文件夹</button>";
  if (!openRowMenu(button, menu)) return;
  menu.querySelector('[data-operation="child"]').onclick = () => editFolder(null, folder.id);
  menu.querySelector('[data-operation="article"]').onclick = () => {
    selectedFolder = folder.id;
    addDrafts([makeDraft("")]);
  };
  menu.querySelector('[data-operation="rename"]').onclick = () => editFolder(folder);
  menu.querySelector('[data-operation="remove"]').addEventListener("click", () => removeFolder(folder));
}

function editFolder(folder, parent = currentFolder()) {
  const name = makeElement("input");
  name.maxLength = 60;
  name.required = true;
  name.value = folder?.name || "";
  const target = makeElement("select");
  target.append(selectOption("", "顶层"));
  for (const f of state.folders)
    if (!ancestry(f.id).includes(folder)) target.append(selectOption(f.id, folderPath(f.id)));
  target.value = folder ? folder.parent || "" : parent;
  const item = folder || { id: crypto.randomUUID(), ...metadata() };
  const picker = iconPicker(item, true);
  showDialog(
    folder ? "编辑文件夹" : "新建文件夹",
    [field("名称", name), field("上级文件夹", target), picker.panel],
    "保存",
    () => {
      if (!name.value.trim() || ancestry(target.value).includes(item)) return false;
      Object.assign(item, picker.read(), { name: name.value.trim(), parent: target.value, modified: Date.now() });
      if (!folder) state.folders.push(item);
      foldersDirty = true;
      search.value = "";
      renderFolders(item.id);
      rememberTree();
      renderDocumentList();
    },
  );
}

function removeFolder({ id, name }) {
  const message = makeElement("p", "dialog-hint", "分组「" + name + "」的直接子文件夹和文稿会移到顶层。");
  showDialog("删除文件夹", [message], "删除文件夹", () => {
    for(const f of state.folders)if(f.parent===id)f.parent="";
    state.folders = state.folders.filter((folder) => folder.id !== id);
    for (const doc of state.docs) {
      if (doc.folder !== id) continue;
      doc.folder = "";
      changedDocs.set(doc.id, doc);
    }
    foldersDirty = true;
    saveNow();
    renderFolders(selectedFolder === id ? "all" : selectedFolder);
    renderDocumentList();
    toast("已删除文件夹", "原分组文稿已移到「未分组」。");
  }, true);
}

function batchMove() {
  const target = makeElement("select");
  target.append(selectOption("", "未分组"));
  for (const folder of state.folders) target.append(selectOption(folder.id, folderPath(folder.id)));
  const choices = state.docs.map((doc) => ({ doc, ...checkField(draftTitle(doc), false) }));
  const drafts = makeElement("div", "history-list");
  drafts.append(...choices.map(({ wrapper }) => wrapper));
  showDialog("批量移动文稿", [field("目标分组", target), drafts], "移动所选文稿", () => {
    const selected = choices.filter(({ input }) => input.checked);
    if (!selected.length) {
      choices[0]?.input.focus();
      return false;
    }
    for (const { doc } of selected) {
      doc.folder = target.value;
      changedDocs.set(doc.id, doc);
    }
    saveNow();
    renderFolders(target.value || "unfiled");
    renderDocumentList();
    toast("已移动 " + selected.length + " 篇文稿", "");
  }, false, true);
}

function moveDraft(doc) {
  const folders = makeElement("select");
  folders.append(selectOption("", "未分组"));
  for (const folder of state.folders) folders.append(selectOption(folder.id, folderPath(folder.id)));
  folders.value = doc.folder || "";
  showDialog("移动《" + draftTitle(doc) + "》", [field("目标分组", folders)], "移动", () => {
    doc.folder = folders.value;
    renderFolders(doc.folder||"all");
    changedDocs.set(doc.id, doc);
    saveNow();
    renderDocumentList();
  });
}

async function showHistory() {
  const doc = activeDoc();
  let versions;
  try {
    versions = await getHistory(doc.id);
  } catch {
    toast("本地历史不可用", "浏览器未能读取历史版本。", "error");
    return;
  }
  if (activeDoc() !== doc || dialog.open) return;
  const entries = makeElement("section", "history-list");
  if (!versions.length) entries.append(makeElement("p", "dialog-hint", "此文稿还没有历史版本。"));
  for (const record of versions) {
    const row = makeElement("div", "history-row");
    const label = new Date(record.at).toLocaleString("zh-CN", { hour12: false }) + " · " + record.source.replace(/\s+/g, " ").slice(0, 30);
    const restore = makeElement("button", "plain-button", "恢复");
    restore.type = "button";
    restore.addEventListener("click", async () => {
      await addHistory(doc.id, doc.source, draftTitle(doc), true);
      dialog.close();
      showSource();
      replaceSelection(0, editor.value.length, record.source, 0, 0);
      toast("已恢复历史版本", "恢复前的文稿已存入本地历史。");
    });
    row.append(makeElement("span", "", label), restore);
    entries.append(row);
  }
  showDialog("本地历史", [entries], "保存当前版本", () => {
    addHistory(doc.id, doc.source, draftTitle(doc), true).then(
      () => toast("已保留当前版本", "可在本地历史里恢复。"),
      () => toast("保存历史失败", "浏览器存储暂不可用。", "error"),
    );
  });
}

function showFind() {
  showSource();
  $("#find-panel").hidden = false;
  $("#find-button").setAttribute("aria-expanded", "true");
  const selection = editor.value.slice(editor.selectionStart, editor.selectionEnd);
  if (selection && !selection.includes("\n")) $("#find-text").value = selection;
  $("#find-text").select();
  renderFindCount();
}

function hideFind() {
  $("#find-panel").hidden = true;
  $("#find-button").setAttribute("aria-expanded", "false");
  editor.focus();
}

function matchesFor(needle) {
  if (!needle) return [];
  const found = [];
  let cursor = 0;
  while ((cursor = editor.value.indexOf(needle, cursor)) >= 0) {
    found.push(cursor);
    cursor += needle.length;
  }
  return found;
}

function renderFindCount() {
  if ($("#find-panel").hidden) return;
  $("#find-count").textContent = $("#find-text").value ? matchesFor($("#find-text").value).length + " 处" : "";
}

function searchAndReplace(action) {
  const needle = $("#find-text").value;
  const matches = matchesFor(needle);
  if (!matches.length) return;
  const replacement = $("#replace-text").value;
  let position = editor.selectionStart;
  if (action === "all") {
    const result = editor.value.split(needle).join(replacement);
    replaceSelection(0, editor.value.length, result, 0, 0);
    return;
  }
  if (action === "replace" && editor.value.slice(position, editor.selectionEnd) === needle) {
    replaceSelection(position, editor.selectionEnd, replacement, replacement.length, replacement.length);
    return;
  }
  if (action === "prev") position = matches.findLast((value) => value < position) ?? matches.at(-1);
  else position = matches.find((value) => value >= editor.selectionEnd) ?? matches[0];
  editor.focus();
  editor.setSelectionRange(position, position + needle.length);
  updateCursor();
  if (lines.children[currentLine]) setScroll(editor, Math.max(0, lines.children[currentLine].offsetTop - editor.clientHeight * .3));
}

function insertAtCaret(text) {
  const start = editor.selectionStart;
  replaceSelection(start, editor.selectionEnd, text, text.length, text.length);
}

function blockText(source, start, end, text) {
  const before = source.slice(0, start), after = source.slice(end);
  const leading = !before || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trailing = !after || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  return leading + text + trailing;
}

function tableDialog() {
  const doc = activeDoc(), source = editor.value;
  const existing = tableAt(source, editor.selectionStart, editor.selectionEnd);
  const start = existing?.start ?? editor.selectionStart, end = existing?.end ?? editor.selectionEnd;
  const table = tableEditor(existing);
  showDialog(existing ? "编辑表格" : "插入表格", [table.panel], existing ? "更新表格" : "插入表格", () => {
    if (state.active !== doc.id || editor.value !== source) {
      toast("原文已变化", "请关闭后重新打开表格工具。", "error");
      return false;
    }
    const markdown = table.markdown();
    const text = existing ? markdown : blockText(source, start, end, markdown);
    dialog.close();
    replaceSelection(start, end, text, text.length, text.length);
    return false;
  }, false, true);
  table.focus();
}

async function storeArticleImage(file) {
  const image = await saveImage(file);
  return { ...image, source: localImagePrefix + image.id };
}

function mediaLibrary() {
  closePopover();
  if (mobileSidebar) toggleSidebar(false);
  const previous = state.active, original = editor.value;
  const selection = [editor.selectionStart, editor.selectionEnd];
  openMedia({
    namespace: STORAGE_KEY, active: previous, icon, downloadBlob,
    docs: state.docs.map(doc => ({ id: doc.id, title: draftTitle(doc), source: doc.source })),
    insert(items) {
      if (state.active !== previous || editor.value !== original) {
        toast("文稿已变化", "请重新选择插入位置。", "error");
        return;
      }
      const [start, end] = selection;
      const markdown = items.map(({id, name}) => imageMarkdown({
        alt: state.settings.pictureNames ? name.replace(/\.[^.]+$/, "") : "", source: localImagePrefix + id
      })).join("\n\n");
      const value = blockText(original, start, end, markdown);
      showSource();
      replaceSelection(start, end, value, value.length, value.length);
      toast("已插入 " + items.length + " 张图片", "已复用本机素材，可用撤销取消插入。");
    }
  });
}

function imageDialog() {
  const doc = activeDoc(), source = editor.value;
  const existing = imageAt(source, editor.selectionStart, editor.selectionEnd);
  const start = existing?.start ?? editor.selectionStart, end = existing?.end ?? editor.selectionEnd;
  const address = makeElement("input");
  address.placeholder = "https://";
  address.inputMode = "url";
  address.autocomplete = "off";
  address.value = existing?.source.startsWith("https:") ? existing.source : "";
  const file = makeElement("input");
  file.type = "file";
  file.accept = $("#image-input").accept;
  file.multiple = !existing;
  file.hidden = true;
  const choose = makeElement("button", "secondary-button", existing ? "更换本机图片" : "选择本机图片");
  choose.type = "button";
  const label = makeElement("input");
  label.value = existing?.alt ?? source.slice(start, end).replace(/[\r\n]+/g, " ");
  label.placeholder = "图片在文章中的说明";
  const width = makeElement("input");
  width.placeholder = "自动，也可填 60% 或 320px";
  width.value = existing?.width ?? "";
  const align = makeElement("select");
  align.append(selectOption("center", "居中"), selectOption("left", "靠左"), selectOption("right", "靠右"));
  align.value = existing?.align ?? "center";
  const caption = makeElement("select");
  caption.append(selectOption("", "跟随设置"), selectOption("show", "显示"), selectOption("hide", "隐藏"));
  caption.value = existing?.caption ?? "";
  const options = makeElement("div", "dialog-grid image-options");
  options.append(field("显示宽度", width), field("对齐方式", align), field("图注", caption));
  const description = makeElement("span", "image-file-name");
  const local = makeElement("div", "image-picker-row");
  local.append(choose, file, description);
  const sample = makeElement("figure", "image-editor-preview");
  const photo = makeElement("img");
  photo.alt = "图片预览";
  photo.referrerPolicy = "no-referrer";
  const note = makeElement("figcaption");
  sample.append(photo, note);
  const error = makeElement("p", "dialog-error");
  error.setAttribute("role", "alert");
  let files = [], objectURL = "", busy = false;

  function widthValue() {
    const value = width.value.trim();
    if (!value || !/^\d{1,4}(?:%|px)?$/.test(value)) return "";
    const limit = value.endsWith("%") ? 100 : 4096;
    return parseInt(value, 10) > 0 && parseInt(value, 10) <= limit ? value : "";
  }

  function updateSample() {
    const value = address.value.trim();
    const original = existing?.source ?? "";
    const previousPicture = original.startsWith(localImagePrefix) ? imageURLs.get(original.slice(localImagePrefix.length)) :
      /^data:image\//i.test(original) ? original : "";
    const src = objectURL || (/^https:\/\//i.test(value) ? value : "") || (!value ? previousPicture : "");
    sample.hidden = !src;
    if (!src) photo.removeAttribute("src");
    else if (photo.getAttribute("src") !== src) photo.src = src;
    const size = widthValue();
    photo.style.width = /^\d+$/.test(size) ? size + "px" : size;
    sample.style.textAlign = align.value;
    note.textContent = caption.value === "show" || (!caption.value && state.settings.captions) ? label.value.trim() : "";
    note.hidden = !note.textContent;
    description.textContent = files.length > 1 ? `已选 ${files.length} 张图片` : files[0]?.name || (previousPicture && !value ? "已有本机图片" : "");
  }

  choose.addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    files = [...file.files].filter(isImage);
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL = files.length ? URL.createObjectURL(files[0]) : "";
    if (files.length) {
      address.value = "";
      if (!label.value && files.length === 1 && state.settings.pictureNames) label.value = files[0].name.replace(/\.[^.]+$/, "");
    }
    updateSample();
  });
  address.addEventListener("input", () => {
    address.setCustomValidity("");
    if (address.value.trim() && files.length) {
      files = [];
      file.value = "";
      URL.revokeObjectURL(objectURL);
      objectURL = "";
    }
  });
  address.addEventListener("change", updateSample);
  for (const control of [width, align, caption, label]) control.addEventListener("input", updateSample);
  width.addEventListener("input", () => width.setCustomValidity(""));

  showDialog(existing ? "编辑图片" : "插入图片", [local, field("图片地址", address), field("图片说明", label), options, sample, error],
    existing ? "更新图片" : "插入图片", () => {
      if (busy) return false;
      const size = widthValue();
      if (width.value.trim() && !size) {
        width.setCustomValidity("请输入 1–100% 或 1–4096px。");
        width.reportValidity();
        return false;
      }
      let remote;
      try { remote = new URL(address.value.trim()); } catch { /* The form validates the address below. */ }
      const oldSource = !address.value.trim() ? existing?.source : "";
      if (!files.length && !oldSource && remote?.protocol !== "https:") {
        address.setCustomValidity("请选择本机图片，或输入 HTTPS 图片地址。");
        address.reportValidity();
        return false;
      }
      const style = { width: size, height: existing?.height || "", title: existing?.title, align: align.value, caption: caption.value };
      const alt = label.value.trim();
      busy = true;
      const apply = async () => {
        const images = files.length ? await Promise.allSettled(files.map(storeArticleImage)) : [];
        const valid = images.filter((item) => item.status === "fulfilled").map(({ value }) => value);
        if (images.length && !valid.length) throw new Error("图片无法读取或保存，请检查文件格式与剩余空间。");
        if (!sample.isConnected || !dialog.open) return;
        if (state.active !== doc.id || editor.value !== source) throw new Error("原文已变化，请关闭后重新打开图片工具。");
        const entries = valid.length ? valid : [{ source: oldSource || remote.href }];
        const markdown = entries.map((entry) => imageMarkdown({ ...style, source: entry.source,
          alt: entries.length > 1 && state.settings.pictureNames ? entry.name : alt })).join("\n\n");
        const text = existing ? markdown : blockText(source, start, end, markdown);
        dialog.close();
        replaceSelection(start, end, text, text.length, text.length);
        if (valid.length < images.length) toast("部分图片未插入", `已插入 ${valid.length} 张可读取的图片。`, "error");
      };
      void apply().catch((reason) => { error.textContent = reason.message; }).finally(() => { busy = false; });
      return false;
    }, false, true);
  dialog.addEventListener("close", () => { if (objectURL) URL.revokeObjectURL(objectURL); }, { once: true });
  choose.focus();
  updateSample();
}

function insertNote() {
  let index = 1;
  while (editor.value.includes("[^注" + index + "]")) index++;
  const marker = "[^注" + index + "]";
  const note = "\n\n" + marker + ": 在此填写脚注。";
  const start = editor.selectionEnd;
  const next = editor.value.slice(0, start) + marker + editor.value.slice(start) + note;
  const body = next.length - "在此填写脚注。".length;
  replaceSelection(0, editor.value.length, next, body, next.length);
}

async function insertImages(files, preferSlides = false) {
  if (!files.length) return;
  const id = state.active;
  const source = editor.value;
  const location = [editor.selectionStart, editor.selectionEnd];
  const images = await Promise.allSettled(files.map(storeArticleImage));
  const valid = images.filter((value) => value.status === "fulfilled").map((value) => value.value);
  if (!valid.length) {
    toast("图片无法导入", "请检查文件格式或浏览器剩余存储空间。", "error");
    return;
  }
  const lines = valid.map(({ name, source }) => {
    const alt = state.settings.pictureNames ? name || "图片" : "";
    return imageMarkdown({ alt, source });
  });
  const text = "\n\n" + (preferSlides && lines.length > 1 ? "<" + lines.join(",") + ">" : lines.join("\n\n")) + "\n\n";
  const doc = state.docs.find((draft) => draft.id === id);
  if (state.active === id) {
    const [start, end] = doc.source === source ? location : [editor.selectionStart, editor.selectionEnd];
    showSource();
    replaceSelection(start, end, text, text.length, text.length);
  } else if (doc) {
    doc.source += text;
    changedDocs.set(doc.id, doc);
    saveNow();
  }
  if (valid.length !== files.length) toast("有图片未导入", "已插入能读取的 " + valid.length + " 张图片。", "error");
  else toast("已插入 " + valid.length + " 张图片", "图片保存在此浏览器，可随文稿包导出。");
}

function imagePicker(slides) {
  nextImagesAreSlides = slides;
  $("#image-input").click();
}

function importHTMLDialog() {
  const input = makeElement("textarea", "large-input");
  input.placeholder = "粘贴网页富文本或 HTML 源码";
  const convert = async (html) => {
    try {
      const source = await importEmbeddedImages(htmlToMarkdown(html));
      if (!source.trim()) {
        toast("没有可转换的正文", "请粘贴有效的富文本或 HTML。", "error");
        return;
      }
      if (dialog.open) dialog.close();
      addDrafts([makeDraft(source, "HTML 转换")]);
    } catch {
      toast("转换失败", "请检查 HTML 内容和本地存储空间。", "error");
    }
  };
  input.addEventListener("paste", (event) => {
    const rich = event.clipboardData?.getData("text/html");
    const plain = event.clipboardData?.getData("text/plain");
    if (rich && !/<[a-z][\s\S]*>/i.test(plain || "")) input.value = rich;
    else return;
    event.preventDefault();
  });
  showDialog("HTML 转 Markdown", [field("富文本或 HTML", input)], "转换成新文稿", () => {
    if (input.value.trim()) void convert(input.value);
    return false;
  });
}

function layoutDialog() {
  const select = makeElement("select");
  select.append(selectOption("split", "原文和预览"), selectOption("source", "仅原文"), selectOption("preview", "仅预览"));
  select.value = state.settings.layout;
  showDialog("选择工作区布局", [field("显示区域", select)], "应用", () => {
    changeSettings({ layout: select.value });
    if (select.value !== "split") changeView(select.value);
  });
}

function preferences() {
  const appearance = makeElement("select");
  appearance.append(...Object.entries(appearances).map(([value, [label]]) => selectOption(value, label)));
  appearance.value = state.settings.appearance;
  const palette = makeElement("select");
  palette.append(...Object.entries(palettes).map(([value, label]) => selectOption(value, label)));
  palette.value = state.settings.palette;
  const wrap = checkField("代码块自动换行", state.settings.codeWrap);
  const mac = checkField("代码块显示窗口装饰", state.settings.macCode);
  const filenames = checkField("插入本地图片时使用文件名", state.settings.pictureNames);
  const captions = checkField("独立图片显示图注", state.settings.captions);
  const notes = checkField("公众号外链转为文末注释", state.settings.externalFootnotes);
  const latex = checkField("LaTeX 命令自动补全", state.settings.latexCompletion);
  showDialog("编辑器设置", [field("界面明暗", appearance), field("界面配色", palette), wrap.wrapper, mac.wrapper, filenames.wrapper, captions.wrapper, notes.wrapper, latex.wrapper], "保存", () => {
    changeSettings({ appearance: appearance.value, palette: palette.value, codeWrap: wrap.input.checked, macCode: mac.input.checked,
      pictureNames: filenames.input.checked, captions: captions.input.checked, externalFootnotes: notes.input.checked, latexCompletion: latex.input.checked });
  });
}

const sample = [
  "# 排版语法示例", "", "[TOC]", "", "## 脚注与注音", "",
  "阅读说明[^guide]，也可以试试{几何|jǐ hé}。",
  "", '[传统脚注](此处可以填写简短说明 "补充说明")。',
  "", "[^guide]: 脚注支持 Markdown，可以写 **重点** 或 $x^2$。",
  "", "## 公式与代码", "", String.raw`化学式 $\ce{2H2 + O2 -> 2H2O}$。`,
  "", "$$", "\\sum_{k=1}^{n} k=\\frac{n(n+1)}2", "$$", "",
  "```python", "def square(x):", "    return x**2", "```", "",
  "## 表格与图片", "", "| 能力 | 写法 |", "| --- | --- |", "| 表格 | 工具栏插入 |",
  "", '图片可以选择本机文件，也可以使用 HTTPS 图链。尺寸语法为 `![说明](地址 =60%x)`。',
].join("\n");

function compressImageDialog() {
  const input = makeElement("input");
  input.type = "file";
  input.accept = "image/jpeg,image/png,image/bmp,image/avif";
  input.required = true;
  const size = makeElement("select");
  size.append(selectOption(2400, "最长边 2400 像素"), selectOption(1600, "最长边 1600 像素"), selectOption(1200, "最长边 1200 像素"));
  size.value = "1600";
  const status = makeElement("p", "dialog-hint");
  status.setAttribute("role", "status");
  showDialog("本地图片压缩", [
    field("JPEG、PNG、BMP 或 AVIF 图片", input), field("尺寸上限", size),
    makeElement("p", "dialog-hint", "在本机生成 WebP，下载后可以拖入稿件。"), status,
  ], "压缩并下载", () => {
    const original = input.files[0];
    if (!original) return false;
    if (original.size > 24_000_000) { status.textContent = "请选择小于 24 MB 的图片。"; return false; }
    const limit = Number(size.value);
    const submit = $("#dialog-submit");
    submit.disabled = true;
    status.textContent = "正在压缩…";
    void createImageBitmap(original).then(async (image) => {
      const scale = Math.min(1, limit / Math.max(image.width, image.height));
      const canvas = makeElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      try { canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height); }
      finally { image.close(); }
      const compressed = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82));
      if (!compressed || compressed.type !== "image/webp") throw new Error("Unable to compress");
      if (!dialog.open || !status.isConnected) return;
      if (compressed.size >= original.size && scale === 1) {
        status.textContent = "原图已小于压缩后的文件。可以选择更小的尺寸再试。";
        return;
      }
      downloadBlob(compressed, original.name.replace(/\.[^.]+$/, "") + "-压缩.webp");
      status.textContent = (original.size / 1024).toFixed(1) + " KB → " + (compressed.size / 1024).toFixed(1) +
        " KB，" + canvas.width + " × " + canvas.height + " 像素。";
    }).catch(() => { status.textContent = "图片无法读取或压缩，请换一张重试。"; }).finally(() => {
      if (status.isConnected) submit.disabled = false;
    });
    return false;
  });
}

import { guideFigure, openConnectionGuide } from "./connection-guide.js";
function showGuide() {
  const find = makeElement("input");
  find.type = "search";
  find.placeholder = "搜索教程，例如公式、拖拽、备份";
  find.setAttribute("aria-label", "搜索教程");
  const cards = makeElement("div", "manual");
  const topics = [
    ["folder","云同步","选文稿库 → 连接存储 → 核对同步范围","选好文稿库后连接存储。首次同步先核对两边的文稿数和图片数。下次从这里看最近写入时间、添加备份或切换主位置。"],
    ["check","存到平台草稿箱","核对账号和图片 → 上传并存草稿 → 打开核对","在 Edge 或 Chrome 安装 Wechatsync，登录目标平台，启动本机助手。核对账号后，墨页先上传配图再提交。B 站保存到专栏。若提交超时，先打开平台草稿箱查看。"],
    ["outline","文档大纲","圆点目录　 /　分级编号　 /　简洁缩进","点击大纲右侧设置，可选择 H1–H6 和图片、表格、代码块。点小节左侧箭头展开条目，点名称跳转。"],
    [
      "file",
      "开始写作",
      "新建文稿  →  编辑 Markdown  →  实时预览",
      "点击顶栏名称，按 Enter 或点空白处保存，Esc 取消。正文标题用 # 加空格输入。也可导入 Word 或 Markdown。",
    ],
    [
      "folder",
      "整理目录",
      "国际数学  /  IGCSE  /  课堂笔记",
      "文件夹右侧的 ··· 可以新建子文件夹或文稿。拖到文件夹中央移入，拖到条目上下沿改顺序，拖到全部文稿移回顶层。置顶优先。",
    ],
    [
      "pen",
      "图标与排序",
      "教材　 练习　 试卷",
      "点 ··· 编辑名称、图标和颜色。排序可选默认、修改时间从新到旧、文件名自然顺序。拖拽排序会切回默认。",
    ],
    [
      "file",
      "公式与代码",
      "$x^2$  →  x²　　 $$E=mc^2$$",
      "单个美元符号包住行内公式，独立公式用两对美元符号。输入反斜线后按 Tab 补全。代码块首尾各放三个反引号，首行可指定语言。",
    ],
    [
      "stack",
      "列表与换行",
      "1. 条件　　 - 子项　　 --- 分割线",
      "列表标记后加空格，子项缩进到上级文字起点。空一行分段，行尾两个空格再回车可强制换行。分割线上下各留空行。",
    ],
    [
      "eye",
      "选择排版",
      "☆ 收藏　 →　预览试色　 →　用于公众号或 B 站",
      "B 站采用主题字色和浅底色。点眼睛预览当前文稿或示例。选颜色后确认应用，原色可还原配色。切到手机宽度检查长公式和表格。",
    ],
    [
      "open-book",
      "PDF 对照阅读",
      "拖进 PDF　或　视图 → 打开 PDF 对照阅读",
      "拖动分隔线给资料留出更多空间。输入页码后回车，或从目录跳转。点「截取」后框选，确认后把选区作为本地图片插入光标处。PDF 留在本机，关闭阅读栏后恢复原布局。",
    ],
    [
      "clock",
      "写作日历与番茄钟",
      "侧栏 → 写作日历　或　底栏 → 专注",
      "写过正文的日子会标记小圆点。点击日期查看当日完成的专注轮次。专注结束后可手动开始休息。计时记录只保存在当前设备，底栏可随时打开计时器。",
    ],
    [
      "image",
      "图片素材库",
      "侧栏 → 素材库　或　工具包 → 图片素材库",
      "把图片拖进素材库，或按文稿名搜索已有插图。选择缩略图可查看引用、复制单图或压缩为副本。点「插入文稿」放回光标处。未插入的素材仅保存在本机，请用素材库的导出按钮另行备份。",
    ],
    [
      "check",
      "图床与图片传输",
      "发布 → 图床与图片传输",
      "知乎可选用 GitHub 公开仓库，复制前核对缩略图。公众号与 B 站优先内嵌静态 PNG。粘贴后保存草稿并重新打开，检查图片是否保留。",
    ],
    [
      "check",
      "复制与检查",
      "知乎　 /　微信公众号　 /　B 站图文",
      "在发布菜单运行发布检查，点对应平台按钮复制，再粘贴到正文。核对列表、公式与图片，漏图时用图片包补传。",
    ],
    [
      "folder",
      "保存与迁移",
      "工具包  →  全部文稿备份  →  导入 ZIP",
      "草稿默认保存在当前设备。换设备前导出全部备份，包含文件夹、图标和文稿。导入会新增副本。",
    ],
  ];
  const illustrations = {
      "图片素材库": ["media", "勾选缩略图左上角，按选择顺序插入。可在右侧查看当前图片。"],
      "PDF 对照阅读": ["reading", "左侧读资料，中间写 Markdown，右侧核对实时排版。"],
      "云同步": ["cloud", "在云同步中选择存储方式，右上角的问号可打开连接指南。"],
      "存到平台草稿箱": ["draft", "启动本机助手后，在此填写连接码并核对账号。"],
      "选择排版": ["zoom", "在设备按钮左侧调节预览比例。点百分数恢复 100%。"],
    };
  for (const [glyph, title, example, detail] of topics) {
    const card = makeElement("section");
    const head = makeElement("strong");
    head.innerHTML = icon(glyph);
    head.append(title);
    card.append(head, makeElement("div", "manual-example", example), makeElement("p", "", detail));
    if (illustrations[title]) card.append(guideFigure(...illustrations[title]));
    if (title === "云同步" || title === "存到平台草稿箱") {
      const guide = makeElement("button", "manual-guide", "查看连接步骤");
      guide.type = "button";
      guide.onclick = () => openConnectionGuide(title === "云同步" ? "dir" : "draft");
      card.append(guide);
    }
    cards.append(card);
  }
  const empty = makeElement("p", "", "没有匹配的教程");
  empty.hidden = true;
  find.oninput = () => {
    for (const item of cards.children)
      item.hidden = !item.textContent.toLowerCase().includes(find.value.trim().toLowerCase());
    empty.hidden = !!cards.querySelector("section:not([hidden])");
  };
  showDialog(
    "墨页 · 写作手册",
    [find, cards, empty, makeElement("small", "", "版本 1.4.0")],
    "新建语法示例稿",
    () => addDrafts([makeDraft(sample)]),
    false,
    true,
  );
}

const focusDesk = setupFocus({namespace:STORAGE_KEY,icon,toast});
const reader = setupReader({
  workspace, icon, toast, closePopover, insertImages, showSource,
  updateLayout() { mobileSidebar=false; renderSettings(); },
  active:()=>state.active
});

function runAction(action) {
  closePopover();
  switch (action) {
    case "import": $("#file-input").click(); break;
    case "undo":
    case "redo":
      showSource();
      editor.focus({ preventScroll: true });
      if (!document.execCommand?.(action)) toast(action === "undo" ? "暂无可撤销的编辑" : "暂无可重做的编辑", "");
      break;
    case "find": $("#find-panel").hidden ? showFind() : hideFind(); break;
    case "hard-break": {
      const { end } = textSelection();
      showSource();
      replaceSelection(end, end, "  \n", 3, 3);
      break;
    }
    case "history": void showHistory(); break;
    case "trash": showTrash(); break;
    case "convert": importHTMLDialog(); break;
    case "typography": {
      const updated = formatChinese(editor.value);
      if (updated === editor.value) toast("暂时无需格式化", "中文和英文数字间距已整理。");
      else {
        showSource();
        replaceSelection(0, editor.value.length, updated, 0, 0);
        toast("已整理中英文间距", "代码块、公式和链接已保留。");
      }
      break;
    }
    case "article-style": customizeTheme(); break;
    case "external-footnotes": changeSettings({ externalFootnotes: state.settings.externalFootnotes === false }); break;
    case "open-pdf": reader.pick(); break;
    case "writing-focus": focusDesk.open(); break;
    case "media": mediaLibrary(); break;
    case "compress-image": compressImageDialog(); break;
    case "help": showGuide(); break;
    case "image-transfer": closePopover();
      updateParsed();
      imageSettings(buildArticle(parsed,state.settings,"wechat","clipboard",imageURLs).section);
      break;
    case "publish-check": publishCheck(); break;
    case "zhihu-editor": window.open("https://zhuanlan.zhihu.com/write", "_blank", "noopener,noreferrer"); break;
    case "bilibili-editor": window.open("https://member.bilibili.com/platform/upload/text/edit", "_blank", "noopener,noreferrer"); break;
    case "zhihu-search": {
      const input = makeElement("input");
      input.type = "search";
      input.required = true;
      input.maxLength = 80;
      input.placeholder = "例如：高中数学圆锥曲线";
      showDialog("查找知乎选题", [field("在知乎搜索的关键词", input)], "打开知乎搜索", () => {
        const query = input.value.trim();
        if (!query) return false;
        const url = new URL("https://www.zhihu.com/search");
        url.search = new URLSearchParams({ type: "content", q: query }).toString();
        window.open(url, "_blank", "noopener,noreferrer");
      });
      break;
    }
    case "open-disk": void chooseDiskFile(); break;
    case "open-disk-folder": void chooseDiskFolder(); break;
    case "save-disk": void saveOriginalFile(); break;
    case "layout": layoutDialog(); break;
    case "theme-presets":
      if (mobile.matches) {
        toggleSidebar(false);
        changeView("preview");
      }
      else if (state.settings.layout === "source") changeSettings({ layout: "split" });
      $("#theme-button").focus();
      openThemeGallery();
      break;
    case "appearance":
      if (mobile.matches || workspace.classList.contains("reading")) toggleSidebar(true);
      else if (state.settings.collapsed) toggleSidebar();
      $("#appearance-button").focus({ preventScroll: true });
      $("#appearance-button").click();
      break;
    case "fullscreen": {
      const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      Promise.resolve(request).catch(() => toast("全屏不可用", "可在布局里切换到仅原文。", "error"));
      break;
    }
    case "preferences": preferences(); break;
    case "batch-move": batchMove(); break;
    case "sync": openLibrary(); break;
  }
}

function cloudIndicator(label) {
  const button = $("#cloud-state");
  button.hidden = !state.settings.cloud;
  button.querySelector("span").textContent = label;
  button.title = label;
  button.setAttribute("aria-label", label + "，打开同步设置");
}

function scheduleCloud(delay = 2200) {
  if (!state.settings.cloud) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => { void syncNow(false); }, delay);
}

async function syncNow(notify) {
  if (!state.settings.cloud || cloudBusy) return;
  clearTimeout(cloudTimer);
  cloudBusy = true;
  cloudIndicator("同步中");
  try {
    const result = await syncDrafts(() => state);
    if (!state.settings.cloud) return;
    const before = activeDoc();
    const selected = state.active;
    const revised = new Map(result.docs.map((doc) => [doc.id, doc]));
    for (const doc of state.docs) if (!revised.has(doc.id)) changedDocs.set(doc.id, null);
    for (const doc of result.docs) changedDocs.set(doc.id, doc);
    state.docs = result.docs.length ? result.docs : [makeDraft("")];
    if (!result.docs.length) changedDocs.set(state.docs[0].id, state.docs[0]);
    state.folders = result.folders;
    foldersDirty = true;
    state.active = revised.has(selected) ? selected : state.docs[0].id;
    const current = activeDoc();
    if (!before || current.id !== before.id || current.source !== editor.value) {
      if (before) addHistory(before.id, before.source, draftTitle(before), true).catch(() => {});
      refreshDocument(false);
    }
    renderFolders();
    renderDocumentList();
    saveNow(false);
    cloudIndicator("文稿已同步");
    if (notify) toast("已同步文稿和文件夹", "本机图片可随文稿包转移。");
    if (result.hasLocalChanges || !result.docs.length) scheduleCloud();
  } catch (error) {
    cloudIndicator("等待同步");
    if (notify) toast("同步未完成", error.message + "。已保留本机文稿。", "error");
  } finally {
    cloudBusy = false;
  }
}

function cloudDialog() {
  const toggle = checkField("开启跨设备文稿同步", state.settings.cloud);
  const description = makeElement("p", "", "使用当前账号同步 Markdown 文稿和文件夹。图片保存在当前浏览器，也可以随 ZIP 文稿包转移。");
  showDialog("跨设备同步", [toggle.wrapper, description], toggle.input.checked ? "同步" : "保存", () => {
    changeSettings({ cloud: toggle.input.checked });
    if (toggle.input.checked) void syncNow(true);
    else {
      clearTimeout(cloudTimer);
      cloudIndicator("已关闭同步");
    }
  });
  toggle.input.addEventListener("change", () => { $("#dialog-submit").textContent = toggle.input.checked ? "保存并同步" : "保存"; });
}

for (const menu of ["export", "heading", "formula", "code", "edit-tools", "view-tools", "publish-tools", "toolkit", "codetheme"]) {
  const button = $("#" + menu + "-button");
  if (button.closest(".format-toolbar")) button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => togglePopover(button, $("#" + menu + "-menu")));
}
if (/Mac|iPhone|iPad/.test(navigator.platform)) {
  const labels = { z: "⌘Z", "shift-z": "⇧⌘Z", f: "⌘F" };
  for (const hint of $$("#edit-tools-menu [data-shortcut]")) hint.textContent = labels[hint.dataset.shortcut];
}
for (const kind of Object.keys(listStyles)) {
  const button = $("#" + kind + "-style-button");
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => openListStyles(kind));
}
for (const button of $$("[data-format]")) {
  button.addEventListener("mousedown", (event) => event.preventDefault());
  button.addEventListener("click", () => format(button.dataset.format));
}
$$("[data-export]").forEach((button) => button.addEventListener("click", () => exportDocument(button.dataset.export)));
$$("[data-copy]").forEach((button) => button.addEventListener("click", () => copyArticle(button.dataset.copy)));
const sheet = $("#preview-sheet");
const zoomKey = "moye-preview-percent";
let previewPercent = 100;
try {
  const saved = Number(localStorage.getItem(zoomKey));
  if (saved >= 50 && saved <= 200 && saved % 10 === 0) previewPercent = saved;
} catch {}
// Use the unscaled viewport width so magnification preserves the original line breaks.
let sheetWidth = 0, widthFrame;
new ResizeObserver(([entry]) => {
  const width = entry.contentRect.width;
  if (!width || width === sheetWidth) return;
  sheetWidth = width;
  cancelAnimationFrame(widthFrame);
  widthFrame = requestAnimationFrame(() => sheet.style.setProperty("--sheet-width", sheetWidth + "px"));
}).observe(sheet);
function setPreviewZoom(value, persist) {
  previewPercent = Math.max(50, Math.min(value, 200));
  sheet.style.setProperty("--preview-scale", String(previewPercent / 100));
  $("#preview-percent").textContent = previewPercent + "%";
  $("#preview-minus").disabled = previewPercent === 50;
  $("#preview-plus").disabled = previewPercent === 200;
  if (persist) {
    try {localStorage.setItem(zoomKey, String(previewPercent))} catch {}
  }
}
$("#preview-minus").onclick = () => setPreviewZoom(previewPercent - 10, true);
$("#preview-plus").onclick = () => setPreviewZoom(previewPercent + 10, true);
$("#preview-percent").onclick = () => setPreviewZoom(100, true);
setPreviewZoom(previewPercent, false);
$$("button[data-width]").forEach((button) => button.addEventListener("click", () => changeSettings({ width: button.dataset.width })));
$$("button[data-platform]").forEach((button) => button.addEventListener("click", () => changeSettings({ platform: button.dataset.platform })));
$$("button[data-view]").forEach((button) => button.addEventListener("click", () => changeView(button.dataset.view)));
$$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => dialog.close()));
$$("[data-action]").forEach((button) => button.addEventListener("click", () => runAction(button.dataset.action)));
$$("[data-find]").forEach((button) => button.addEventListener("click", () => searchAndReplace(button.dataset.find)));
$("#find-text").addEventListener("input", renderFindCount);
$("#find-text").addEventListener("keydown", (event) => {
  if (event.key === "Enter") { event.preventDefault(); searchAndReplace(event.shiftKey ? "prev" : "next"); }
});
$("#find-close").addEventListener("click", hideFind);
$("#folder-add").addEventListener("click", () => editFolder());
$("#cloud-state").addEventListener("click", () => openLibrary());
$("#image-input").addEventListener("change", (event) => {
  const files = [...event.target.files].filter(isImage);
  event.target.value = "";
  void insertImages(files, nextImagesAreSlides);
});
$("#customize-button").addEventListener("click", () => customizeTheme());
for (const setting of ["appearance", "palette"]) {
  const trigger = $("#" + setting + "-button");
  const menu = $("#" + setting + "-menu");
  const options = setting === "appearance" ? appearances : palettes;
  for (const [value, display] of Object.entries(options)) {
    const [label, glyph] = Array.isArray(display) ? display : [display];
    const option = makeElement("button");
    option.type = "button";
    option.value = value;
    option.dataset.setting = setting;
    if (glyph) option.innerHTML = icon(glyph);
    else {
      const swatch = makeElement("span", "palette-swatch");
      swatch.dataset.swatch = value;
      option.append(swatch);
    }
    const check = makeElement("span", "choice-check");
    check.innerHTML = icon("check");
    option.append(label, check);
    option.addEventListener("click", () => {
      closePopover();
      changeSettings({ [setting]: value });
      trigger.focus({ preventScroll: true });
    });
    menu.append(option);
  }
  trigger.addEventListener("click", () => togglePopover(trigger, menu));
}
$("#sidebar-toggle").addEventListener("click", () => toggleSidebar());
$("#sidebar-shade").addEventListener("click", () => toggleSidebar(false));
$("#new-button").addEventListener("click", newDraft);
$("#import-button").addEventListener("click", () => $("#file-input").click());
$("#file-input").addEventListener("change", (event) => {
  const files = [...event.target.files];
  event.target.value = "";
  if (files.length) importFiles(files);
});
$("#toast-close").addEventListener("click", () => { toastElement.hidden = true; });
$("#edit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (submitDialog?.() !== false) dialog.close();
});
search.addEventListener("input", renderDocumentList);
document.addEventListener("pointerdown", (event) => {
  if (openPopover && !openPopover.menu.contains(event.target) && !openPopover.button?.contains(event.target)) closePopover();
});
document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]:not(#edit-dialog)")) return;
  if (event.key === "Escape" && openPopover) {
    const button = openPopover.button;
    closePopover();
    (button || editor).focus();
  } else if (event.key === "Escape" && !$("#find-panel").hidden && !dialog.open) hideFind();
  else if (event.key === "Escape" && mobileSidebar && !dialog.open) toggleSidebar(false);
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "f" && !dialog.open) {
    event.preventDefault();
    showFind();
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "o" && !dialog.open && diskOpenAvailable) {
    event.preventDefault();
    void chooseDiskFile();
  }
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "s" && !dialog.open) {
    event.preventDefault();
    if (diskSessions.has(state.active)) void saveOriginalFile();
    else { updateParsed(); saveNow(); }
  }
});
editor.addEventListener("input", onEdit);
editor.addEventListener("paste", (event) => {
  const files = [...(event.clipboardData?.files ?? [])].filter(isImage);
  if (!files.length) return;
  event.preventDefault();
  void insertImages(files);
});
const sourceCanvas = editor.parentElement;
sourceCanvas.addEventListener("dragover", (event) => {
  if (!event.dataTransfer?.types.includes("Files")) return;
  event.preventDefault();
  sourceCanvas.classList.add("is-dragging");
});
sourceCanvas.addEventListener("dragleave", (event) => {
  if (!sourceCanvas.contains(event.relatedTarget)) sourceCanvas.classList.remove("is-dragging");
});
sourceCanvas.addEventListener("drop", (event) => {
  if (!event.dataTransfer?.files.length) return;
  event.preventDefault();
  sourceCanvas.classList.remove("is-dragging");
  const files = [...event.dataTransfer.files];
  const pictures = files.filter(isImage);
  if (pictures.length) void insertImages(pictures);
  if (pictures.length !== files.length) void importFiles(files.filter((file) => !isImage(file)));
});
editor.addEventListener("contextmenu", (event) => {
  if (editor.selectionStart === editor.selectionEnd) return;
  event.preventDefault();
  closePopover();
  const menu = makeElement("div", "popover draft-menu");
  for (const [type, title] of Object.entries({ bold: "加粗", italic: "斜体", strike: "删除线", code: "行内代码", link: "插入链接", quote: "引用" })) {
    const button = makeElement("button", "", title);
    button.type = "button";
    button.addEventListener("mousedown", (pointer) => pointer.preventDefault());
    button.addEventListener("click", () => format(type));
    menu.append(button);
  }
  document.body.append(menu);
  menu.style.left = Math.min(event.clientX, innerWidth - menu.offsetWidth - 8) + "px";
  menu.style.top = Math.min(event.clientY, innerHeight - menu.offsetHeight - 8) + "px";
  openPopover = { menu, remove: true };
});
paper.addEventListener("click", (event) => {
  const formula = event.target.closest("[data-formula-offset]");
  if (formula) {
    const offset = Number(formula.dataset.formulaOffset);
    if (editor.value !== parsedSource) return;
    locateInSource(offset, Number(formula.dataset.formulaEnd ?? offset));
    return;
  }
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const dst = document.getElementById(link.getAttribute("href").slice(1));
  if (dst && paper.contains(dst)) {
    event.preventDefault();
    dst.scrollIntoView({ block: "start", behavior: "smooth" });
  }
});
editor.addEventListener("scroll", () => onScroll(editor, preview));
preview.addEventListener("scroll", () => onScroll(preview, editor));
editor.addEventListener("compositionstart", () => editor.parentElement.classList.add("is-composing"));
editor.addEventListener("compositionend", () => editor.parentElement.classList.remove("is-composing"));
for (const event of ["click", "keyup", "select", "selectionchange"]) editor.addEventListener(event, updateCursor);
editor.addEventListener("keydown", (event) => {
  if (event.altKey || event.isComposing || event.keyCode === 229 || editor.parentElement.classList.contains("is-composing")) return;
  if (!(event.ctrlKey || event.metaKey)) {
    if (event.key !== "Enter" && event.key !== "Tab") return;
    const change = listKeyEdit(editor.value, editor.selectionStart, editor.selectionEnd, event.key, event.shiftKey);
    if (!change || selectionInLiteral()) return;
    event.preventDefault();
    replaceSelection(change.start, change.end, change.text, ...change.selection);
    return;
  }
  const shortcut = { b: "bold", i: "italic", k: "link" }[event.key.toLowerCase()];
  if (shortcut) {
    event.preventDefault();
    format(shortcut);
  }
});
window.addEventListener("online", () => scheduleCloud(100));
mobile.addEventListener("change", () => { mobileSidebar = false; renderSettings(); });
window.addEventListener("pagehide", () => { if (changedDocs.size || changedPins.size) saveNow(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (changedDocs.size || changedPins.size)) saveNow();
});

installInlineTools();
$("[data-action='open-disk']").hidden = !diskOpenAvailable;
$("[data-action='open-disk-folder']").hidden = !diskFolderAvailable;
renderFolders(activeDoc().folder||"all");
renderSettings();
refreshDocument(false);
saveNow();
if (state.settings.cloud) {
  cloudIndicator("等待同步");
  scheduleCloud(300);
}
window.MoyeMathReady.then((ready) => {
  mathLoadFailed = !ready;
  renderPreview();
});

const openLibrary = setupConnections({
  title: () => draftTitle(activeDoc()),
  flush: () => saveNow(),
  legacy: cloudAvailable && STORAGE_KEY === rootKey ? cloudDialog : null,
  disableLegacy: () => {
    if (state.settings.cloud) changeSettings({ cloud: false });
  },
  apply(data) {
    const prior = readStorage();
    const trash = prior.trash.filter((item) => !data.docs.some((doc) => doc.id === item.id));
    for (const old of prior.docs) {
      if (!data.docs.some((doc) => doc.id === old.id))
        trash.push({ ...old, trashedAt: Date.now(), trashTitle: draftTitle(old) });
    }
    const settings = { ...state.settings, ...data.settings, cloud: false };
    const active = data.docs.some((d) => d.id === state.active) ? state.active : data.docs[0].id;
    const next = { ...data, trash, settings, active };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    Object.assign(state, next);
    selectedFolder = "all";
    renderSettings();
    renderFolders();
    refreshDocument(false);
  },
  async article(platform) {
    const source = editor.value;
    const article = parseDraft(source);
    const urls = await loadImageURLs(localImageIDs(source));
    if (article.root.querySelector("[data-tex]") && !mathIsReady()) throw Error("请等待公式引擎就绪");
    if (
      article.root.querySelector("[data-tex]") &&
      buildArticle(parseDraft(source), state.settings, "wechat", "preview", urls).errors
    )
      throw Error("存在无法渲染的公式，请在发布检查中修复");
    const { section, errors, missingImages } = buildArticle(
      article,
      state.settings,
      platform,
      "clipboard",
      urls,
    );
    if (errors || missingImages) throw Error("请先在发布检查中修复公式或缺图");
    if (platform !== "zhihu" && (await bilibiliFormulaImages(section)).errors)
      throw Error("公式图片转换失败");
    return section;
  },
});
