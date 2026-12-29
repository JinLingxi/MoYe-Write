import { Marked, Renderer } from "./vendor/marked.mjs";

import { dataImagePattern, escapeHTML, localImagePrefix, preparePublishingSyntax, publishingSyntax, sanitizeMarkup, sourceLocationAttributes } from "./syntax.js";
import { getTheme, prepareCustomTheme, sansFont, styleCodeBlocks } from "./themes.js";
import { attachListStyles, listLabelText, listStyleSyntax, prepareWeChatLists, styleList } from "./list-styles.js";
import { rasterizeSVG, readURL } from "./local.js";

import { styleArticlePreset, readableAccent } from "./mdnice.js";

export { escapeHTML, getTheme };
export { codeThemes, themes } from "./themes.js";

const blockDollar = /^ {0,3}\$\$(?!\$)([\s\S]*?)\$\$[ \t]*(?:\n|$)/;
const blockBracket = /^ {0,3}\\\[([\s\S]*?)\\\][ \t]*(?:\n|$)/;
const inlineDollar = /^\$(?:(?![\s$])|(?=[ \t]+\\[A-Za-z]))((?:\\[^\n]|[^\\$\n])+?)\$(?![$\d])/;
const inlineParen = /^\\\(((?:\\(?!\))[^\n]|[^\\\n])+?)\\\)/;

function mathToken(match, type) {
  const tex = match?.[1].trim();
  if (tex) return { type, raw: match[0], tex };
}

function mathMarkup(tag, kind, token) {
  return '<' + tag + ' class="math-' + kind + '" data-tex="' + escapeHTML(token.tex) + '"' +
    sourceLocationAttributes(token) + '></' + tag + '>';
}

const markdown = new Marked({
  gfm: true,
  renderer: {
    code(token) {
      return Renderer.prototype.code.call(this, token).replace(/^<pre\b/, "<pre" + sourceLocationAttributes(token));
    },
    image(token) {
      return Renderer.prototype.image.call(this, token).replace(/^<img\b/, "<img" + sourceLocationAttributes(token));
    },
    table(token) {
      return Renderer.prototype.table.call(this, token).replace(/^<table\b/, "<table" + sourceLocationAttributes(token));
    },
  },
  extensions: [
    {
      name: "displayMath",
      level: "block",
      start(source) {
        const match = /(?:^|\n)( {0,3}(?:\$\$|\\\[))/.exec(source);
        if (match) return match.index + match[0].length - match[1].length;
      },
      tokenizer(source) {
        return mathToken(blockDollar.exec(source) || blockBracket.exec(source), "displayMath");
      },
      renderer(token) {
        return mathMarkup("section", "block", token) + "\n";
      },
    },
    {
      name: "inlineMath",
      level: "inline",
      start(source) {
        const index = source.search(/\$(?:(?![\s$])|(?=[ \t]+\\[A-Za-z]))|\\\(/);
        if (index >= 0) return index;
      },
      tokenizer(source) {
        const paren = inlineParen.exec(source);
        if (paren) return mathToken(paren, "inlineMath");
        const dollar = inlineDollar.exec(source);
        if (dollar && (!/\s$/.test(dollar[1]) || /^[ \t]+\\[A-Za-z]/.test(dollar[1]))) {
          return mathToken(dollar, "inlineMath");
        }
      },
      renderer(token) {
        return mathMarkup("span", "inline", token);
      },
    },
    listStyleSyntax,
    ...publishingSyntax,
  ],
});

const headingSelector = "h1,h2,h3,h4,h5,h6";
const locatedTypes = new Set(["displayMath", "inlineMath", "image", "publishSizedImage", "table", "code"]);

function nestedTokenRange(source, raw, start, end) {
  const [head, ...lines] = raw.trimEnd().split("\n");
  if (!head.trim() || !lines.length) return null;
  for (let offset = source.indexOf(head, start); offset >= 0 && offset < end; offset = source.indexOf(head, offset + head.length)) {
    let cursor = offset + head.length;
    for (const line of lines) {
      if (source[cursor] !== "\n") break;
      const from = cursor + 1;
      const nextLine = source.indexOf("\n", from);
      const limit = Math.min(end, nextLine < 0 ? end : nextLine);
      const text = source.slice(from, limit);
      const prefix = text.length - line.length;
      if (prefix < 0 || !text.endsWith(line) || !/^[ \t>]*$/.test(text.slice(0, prefix))) break;
      cursor = limit;
    }
    if (cursor <= end && source.slice(offset, cursor).split("\n").length === lines.length + 1) {
      return { start: offset, end: cursor };
    }
  }
  return null;
}

function locatedTokens(source, tokens, start = 0, end = source.length) {
  const locations = [];
  for (const token of tokens) {
    if (!token.raw) continue;
    const position = source.indexOf(token.raw, start);
    const range = position >= 0 && position + token.raw.length <= end
      ? { start: position, end: position + token.raw.length }
      : nestedTokenRange(source, token.raw, start, end);
    if (!range) continue;
    start = range.end;
    locations.push({ token, ...range });
  }
  return locations;
}

function visitSource(source, range, visitor) {
  visitor(range);
  const { token, start, end } = range;
  const children = token.type === "table" ? [token.header, ...token.rows].flatMap((row) => row.flatMap((cell) => cell.tokens)) :
    token.type === "publishDefinitions" ? [...token.term, ...token.definitions.flat()] :
    token.type === "publishLegacyNote" ? token.label : token.items ?? token.tokens;
  if (children) for (const child of locatedTokens(source, children, start, end)) visitSource(source, child, visitor);
}

function markSourceLocations(source, { token, start, end }) {
  if (locatedTypes.has(token.type)) {
    token.sourceOffset = start;
    token.sourceEnd = start + source.slice(start, end).trimEnd().length;
  }
  if (token.type === "publishSlides") {
    const first = token.raw.indexOf("<!") + 1;
    for (const image of token.images) {
      image.sourceOffset = start + first + image.start;
      image.sourceEnd = start + first + image.end;
    }
  }
  if (token.type === "html") {
    const tags = /<!--[\s\S]*?-->|<\/?[a-z][\w:-]*(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi;
    let cursor = start;
    token.text = token.text.replace(tags, (tag) => {
      const offset = source.indexOf(tag, cursor);
      if (offset < 0 || offset + tag.length > end) return tag;
      cursor = offset + tag.length;
      return tag.replace(/^<(img|table|pre)(?=[\s/>])/i, "$&" + sourceLocationAttributes({
        sourceOffset: offset, sourceEnd: cursor,
      }));
    });
  }
}

function trimTrailingBreak(token) {
  if ((token.type !== "paragraph" && token.type !== "text") || !/(?:^|\s)\\[ \t]*$/.test(token.text)) return;
  const tail = token.tokens?.at(-1);
  if (tail?.type === "text" && !tail.escaped) tail.text = tail.text.replace(/\s*\\[ \t]*$/, "");
}

export function tableAt(source, start, end) {
  const match = locatedTokens(source, markdown.lexer(source)).find((range) => range.token.type === "table" &&
    range.start <= start && end <= range.start + range.token.raw.trimEnd().length);
  if (!match) return null;
  const { start: offset, token } = match;
  return { start: offset, end: offset + token.raw.trimEnd().length,
    rows: [token.header, ...token.rows].map((row) => row.map((cell) => cell.text)), alignments: token.align.slice() };
}

export function listAt(source, start, end) {
  return locatedTokens(source, markdown.lexer(source)).find((range) =>
    range.token.type === "list" && range.start <= start && end <= range.end);
}

export function imageAt(source, start, end) {
  let image;
  const containers = locatedTokens(source, markdown.lexer(source)).filter((range) => range.start <= start && end <= range.end);
  for (const outer of containers) visitSource(source, outer, (range) => {
    if (range.start > start || end > range.end) return;
    const { token } = range;
    if (token.type === "publishSizedImage") image = { ...range, ...token };
    if (token.type === "image") image = { ...range, alt: token.text, source: token.href, title: token.title };
  });
  return image;
}

export function imageDestinations(source) {
  const images = [];
  const opening = /!\[(?:\\[^\n]|[^\]\\\n])*\]\([ \t]*<?/g;
  for (const block of locatedTokens(source, markdown.lexer(source))) {
    visitSource(source, block, ({ token, start }) => {
      const paths = token.type === "publishSlides" ? token.images.map((image) => image.source) :
        token.type === "image" ? [token.href] : token.type === "publishSizedImage" ? [token.source] : [];
      if (!paths.length) return;
      let at = 0;
      for (const prefix of token.raw.matchAll(opening)) {
        const offset = prefix.index + prefix[0].length;
        const path = paths[at++];
        if (path && token.raw.startsWith(path, offset)) images.push({ path, start: start + offset, end: start + offset + path.length });
      }
    });
  }
  return images;
}

export function parseDraft(source) {
  const tokens = markdown.lexer(source);
  const locations = [];
  const protectedRanges = [];
  for (const range of locatedTokens(source, tokens)) {
    const { token, start } = range;
    if (token.type === "heading") locations.push(start);
    visitSource(source, range, (item) => {
      markSourceLocations(source, item);
      if (["code", "html", "displayMath", "hr", "table"].includes(item.token.type)) {
        protectedRanges.push([item.start, item.start + item.token.raw.trimEnd().length]);
      }
    });
  }

  markdown.walkTokens(tokens, trimTrailingBreak);
  const root = sanitizeMarkup(markdown.parser(tokens));
  const headings = [...root.children].filter((node) => node.matches(headingSelector));
  const outline = headings.map((heading, index) => {
    heading.dataset.heading = String(index);
    heading.id = heading.id || "moye-heading-" + (index + 1);
    const words = heading.cloneNode(true);
    for (const math of words.querySelectorAll("[data-tex]")) math.textContent = math.dataset.tex;
    return { title: words.textContent.trim(), level: Number(heading.tagName.slice(1)), offset: locations[index] ?? 0, id: heading.id };
  });

  preparePublishingSyntax(root, outline);
  attachListStyles(root);
  const assetIds = prepareLinksAndImages(root);
  for (const item of root.querySelectorAll("input:not([type=checkbox])")) item.remove();
  for (const checkbox of root.querySelectorAll("input[type=checkbox]")) {
    const mark = document.createElement("span");
    mark.className = "task-mark";
    mark.textContent = checkbox.checked ? "☑" : "☐";
    checkbox.replaceWith(mark);
  }

  return { root, outline, assetIds, protectedRanges };
}

function webURL(value, protocol) {
  try {
    const url = new URL(value);
    if (protocol.includes(url.protocol)) return url;
  } catch {
    return null;
  }
  return null;
}

function prepareLinksAndImages(root) {
  for (const link of root.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href");
    const url = webURL(href, ["https:", "http:", "mailto:", "tel:"]);
    if (url) link.href = url.href;
    else if (!href.startsWith("#")) link.replaceWith(...link.childNodes);
  }
  const assetIds = new Set();
  for (const image of root.querySelectorAll("img")) {
    const source = image.getAttribute("src") || "";
    const asset = new RegExp("^" + localImagePrefix + "([a-zA-Z0-9-]{1,100})$").exec(source)?.[1];
    if (asset) {
      image.dataset.asset = asset;
      image.removeAttribute("src");
      assetIds.add(asset);
    } else if (dataImagePattern.test(source)) {
      image.src = source;
    } else {
      const url = webURL(source, ["https:"]);
      if (!url) {
        const replacement = unavailableImage(image.alt, "图片需要 HTTPS 链接或本地附件");
        replacement.dataset.imageLabel = image.alt;
        if (image.hasAttribute("data-source-offset")) {
          replacement.dataset.sourceOffset = image.dataset.sourceOffset;
          replacement.dataset.sourceEnd = image.dataset.sourceEnd;
        }
        image.replaceWith(replacement);
        continue;
      }
      image.src = url.href;
      image.referrerPolicy = "no-referrer";
    }
  }
  return assetIds;
}

function unavailableImage(alt, note) {
  const label = document.createElement("span");
  label.className = "image-missing";
  label.textContent = "[" + (alt || "未命名图片") + " · " + note + "]";
  label.title = note;
  return label;
}

function attachImages(section, urls, captions) {
  let missing = 0;
  for (const image of section.querySelectorAll("img[data-asset]")) {
    const data = urls?.get(image.dataset.asset);
    image.removeAttribute("data-asset");
    if (data) image.src = data;
    else {
      const placeholder = unavailableImage(image.alt, "本机图片不可用");
      if (image.dataset.outlineOffset) placeholder.dataset.outlineOffset = image.dataset.outlineOffset;
      image.replaceWith(placeholder);
      missing++;
    }
  }
  for (const p of section.querySelectorAll("p")) {
    const child = p.firstElementChild;
    if (p.children.length !== 1 || p.textContent.trim()) continue;
    const image = child.matches("img") ? child : child.matches("a") ? child.querySelector(":scope > img:only-child") : null;
    if (!image) continue;
    const { imageCaption, imageAlign } = image.dataset;
    const showCaption = imageCaption === "show" || (captions && imageCaption !== "hide");
    if (!showCaption && !imageAlign) continue;
    const figure = document.createElement("figure");
    if (["left", "center", "right"].includes(imageAlign)) figure.dataset.align = imageAlign;
    figure.append(child);
    if (showCaption && image.alt) {
      const caption = document.createElement("figcaption");
      caption.textContent = image.alt;
      figure.append(caption);
    }
    p.replaceWith(figure);
  }
  return missing;
}

function tint(color, percent) {
  const components = color.slice(1).match(/../g);
  return "#" + components.map((component) => {
    const value = Number.parseInt(component, 16);
    return Math.round(value + (255 - value) * percent).toString(16).padStart(2, "0");
  }).join("");
}

const codeFont = 'Consolas,"SFMono-Regular",Menlo,monospace';
const zhihuAccent = "#175199";

function setStyles(node, style) {
  Object.assign(node.style, style);
}

function styleSection(section, theme, platform, settings) {
  const isWeChat = platform === "wechat";
  const accent = isWeChat ? (settings.accent && !theme.design ? readableAccent(theme.accent) : theme.accent) : platform === "bilibili" ? readableAccent(theme.accent) : zhihuAccent;
  const ink = isWeChat ? theme.ink : "#25282e";
  const soft = platform === "bilibili" ? tint(theme.accent, .90) : isWeChat ? tint(accent, .945) : "#f4f5f6";
  const line = platform === "bilibili" ? tint(accent, .58) : isWeChat ? tint(accent, .81) : "#e3e5e7";
  const base = isWeChat ? theme.size : 16;
  const spacing = isWeChat ? theme.spacing : 1.8;

  setStyles(section, {
    fontFamily: isWeChat ? theme.font : sansFont,
    fontSize: base + "px",
    lineHeight: String(spacing),
    color: ink,
    textAlign: "left",
    maxWidth: "100%",
    overflowWrap: "break-word",
    wordBreak: "break-word",
  });
  for (const p of section.querySelectorAll("p")) {
    setStyles(p, { margin: "0 0 1em", lineHeight: String(spacing) });
  }
  for (const heading of section.querySelectorAll(headingSelector)) {
    const level = Number(heading.tagName.slice(1));
    const font = platform === "bilibili" ? (level <= 2 ? 1.125 : 1) : [0, 2.1, 1.42, 1.2, 1.1, 1, 1][level];
    setStyles(heading, {
      margin: level === 1 ? "0 0 .66em" : "1.15em 0 .58em",
      fontSize: Math.round(base * font) + "px",
      fontWeight: level <= 2 ? "750" : "700",
      lineHeight: "1.34",
      letterSpacing: level === 1 ? ".035em" : ".015em",
      color: platform === "bilibili" ? accent : ink,
    });
    if (platform === "bilibili") {
      setStyles(heading, { margin: level === 1 ? "0 0 1.35em" : "1.9em 0 1.25em",
        fontWeight: "700", letterSpacing: "normal", lineHeight: "1.55" });
    }
    if (level === 1 && isWeChat) {
      setStyles(heading, { borderBottom: "1px solid " + line, paddingBottom: ".46em" });
    }
    if (level === 2 && isWeChat) {
      const designs = {
        bar: { borderLeft: "4px solid " + accent, paddingLeft: ".5em" },
        underline: { borderBottom: "2px solid " + line, paddingBottom: ".4em", color: accent },
        wash: { backgroundColor: soft, padding: ".4em .6em", borderRadius: "5px", color: accent },
        rule: { borderTop: "1px solid " + line, paddingTop: ".7em", color: accent },
        minimal: { color: accent, letterSpacing: ".04em" },
        dash: { borderBottom: "1px dashed " + accent, paddingBottom: ".4em", color: accent },
        frame: { border: "1px solid " + line, borderLeft: "4px solid " + accent, padding: ".4em .65em", color: accent },
        pill: { display: "table", maxWidth: "100%", backgroundColor: soft, padding: ".25em .85em", borderRadius: "999px", color: accent },
        flag: { display: "table", maxWidth: "100%", backgroundColor: accent, padding: ".24em .62em", borderRadius: "3px", color: "#ffffff" },
        center: { textAlign: "center", borderTop: "1px solid " + line, borderBottom: "1px solid " + line, padding: ".38em 0", color: accent },
      };
      setStyles(heading, designs[theme.heading] || designs.bar);
    }
  }
  for (const quote of section.querySelectorAll("blockquote")) {
    setStyles(quote, {
      borderLeft: (isWeChat ? "4px" : "3px") + " solid " + (isWeChat ? accent : line),
      margin: "1em 0",
      padding: ".58em .9em",
      backgroundColor: soft,
      color: ink,
    });
    if (platform === "bilibili") {
      setStyles(quote, { backgroundColor:"transparent", color:"#73777d", borderLeft:"3px solid #ccc",
        padding:"0 0 0 1em", margin:"1.45em 0" });
    }
    if (quote.lastElementChild?.tagName === "P") quote.lastElementChild.style.marginBottom = "0";
  }
  for (const list of section.querySelectorAll("ul,ol")) {
    styleList(list, list.parentElement.closest("ol,ul"), accent);
  }
  for (const row of section.querySelectorAll("li")) {
    setStyles(row, { margin: ".15em 0", lineHeight: String(spacing), paddingLeft: ".05em" });
    for (const p of row.querySelectorAll(":scope > p")) p.style.margin = "0 0 .35em";
  }
  for (const b of section.querySelectorAll("strong")) {
    setStyles(b, { fontWeight: "700", color: platform === "bilibili" ? accent : ink });
  }
  for (const a of section.querySelectorAll("a")) {
    setStyles(a, { color: accent, textDecoration: "underline" });
  }
  for (const mark of section.querySelectorAll(".link-reference")) {
    setStyles(mark, { color: accent, fontSize: ".75em", verticalAlign: "super", lineHeight: "0" });
  }
  for (const hr of section.querySelectorAll("hr")) {
    setStyles(hr, { border: "0", borderTop: "1px solid " + line, margin: "1.5em 0" });
  }
  for (const table of section.querySelectorAll("table")) {
    setStyles(table, {
      width: "100%",
      borderCollapse: "collapse",
      borderSpacing: "0",
      margin: "1em 0",
      fontSize: ".93em",
      lineHeight: "1.55",
    });
  }
  for (const cell of section.querySelectorAll("th,td")) {
    const header = cell.tagName === "TH";
    const stripe = cell.parentElement.sectionRowIndex % 2 === 1;
    setStyles(cell, {
      border: "1px solid " + line,
      padding: ".5em .75em",
      textAlign: cell.getAttribute("align") || "left",
      verticalAlign: "top",
      overflowWrap: "anywhere",
      backgroundColor: header ? soft : stripe ? tint(accent, .984) : "#fff",
      fontWeight: header ? "680" : "400",
    });
  }
  for (const image of section.querySelectorAll("img")) {
    setStyles(image, { maxWidth: "100%", height: image.style.height || "auto", verticalAlign: "middle" });
  }
  for (const code of section.querySelectorAll("code")) {
    if (code.parentElement.tagName === "PRE") {
      setStyles(code, { fontFamily: codeFont, fontSize: "inherit", color: "inherit", whiteSpace: "inherit" });
    } else {
      setStyles(code, {
        backgroundColor: soft, color: accent, padding: ".12em .35em", fontFamily: codeFont,
        fontSize: ".9em", borderRadius: "3px",
      });
    }
  }
  styleCodeBlocks(section, settings, platform);
  for (const figure of section.querySelectorAll("figure")) {
    setStyles(figure, { margin: "1.2em 0", textAlign: figure.dataset.align || "center" });
  }
  for (const caption of section.querySelectorAll("figcaption")) {
    setStyles(caption, { margin: ".45em 0 0", textAlign: caption.closest("figure")?.style.textAlign || "center", fontSize: ".82em", color: "#696070" });
  }
  for (const toc of section.querySelectorAll(".article-toc")) {
    setStyles(toc, { border: "1px solid " + line, backgroundColor: soft, borderRadius: "6px", padding: ".75em 1.1em", margin: ".8em 0 1.25em" });
    const list = toc.querySelector("ul");
    if (list) list.style.margin = ".25em 0 0";
  }
  for (const note of section.querySelectorAll(".article-note-ref")) {
    setStyles(note, { color: accent, fontSize: ".72em", lineHeight: "0", paddingLeft: "2px" });
  }
  for (const footnotes of section.querySelectorAll(".article-footnotes")) {
    setStyles(footnotes, { borderTop: "1px solid " + line, marginTop: "1.35em", fontSize: ".9em" });
  }
  for (const slides of section.querySelectorAll(".article-slides")) {
    setStyles(slides, { overflowX: "auto", whiteSpace: "nowrap", margin: "1em 0", maxWidth: "100%" });
    for (const photo of slides.querySelectorAll("img")) {
      setStyles(photo, { display: "inline-block", width: "80%", maxWidth: "100%", marginRight: "10px" });
    }
  }
  for (const dt of section.querySelectorAll("dt")) dt.style.fontWeight = "700";
  for (const dd of section.querySelectorAll("dd")) dd.style.margin = "0 0 .6em 1em";
  for (const ruby of section.querySelectorAll("ruby")) ruby.style.rubyPosition = "over";
  for (const rt of section.querySelectorAll("rt")) setStyles(rt, { color: accent, fontSize: ".64em", lineHeight: "1.2", textAlign: "center" });
  for (const missing of section.querySelectorAll(".image-missing")) {
    setStyles(missing, { color: "#8d3e61", fontSize: ".92em" });
  }
  for (const mark of section.querySelectorAll(".task-mark")) {
    setStyles(mark, { color: accent, fontWeight: "700" });
  }
}

function annotateExternalLinks(section) {
  const links = new Map();

  for (const link of section.querySelectorAll("a[href]")) {
    const href = link.getAttribute("href");
    if (href.startsWith("#") || webURL(href, ["https:"])?.hostname === "mp.weixin.qq.com") continue;
    if (!links.has(href)) links.set(href, links.size + 1);
    const mark = document.createElement("sup");
    mark.className = "link-reference";
    mark.textContent = "[" + links.get(href) + "]";
    link.replaceWith(...link.childNodes, mark);
  }

  if (links.size) {
    const title = document.createElement("h3");
    title.textContent = "参考链接";
    const list = document.createElement("ol");
    for (const href of links.keys()) {
      const item = document.createElement("li");
      item.textContent = href;
      list.append(item);
    }
    section.append(title, list);
  }
}

const mathCache = new Map();

export function mathIsReady() {
  return typeof globalThis.MathJax?.tex2svg === "function";
}

export function svgForTex(tex, display) {
  if (!mathIsReady()) return null;
  const key = String(display) + ":" + tex;
  if (!mathCache.has(key)) {
    let svg = null;
    try {
      const typeset = globalThis.MathJax.tex2svg(tex, { display, em: 16, ex: 8, containerWidth: 580 });
      if (!typeset.querySelector('[data-mml-node="merror"]')) svg = typeset.querySelector("svg");
    } catch {
      // Keep the original LaTeX visible when TeX cannot be parsed.
    }
    if (mathCache.size >= 140) mathCache.delete(mathCache.keys().next().value);
    mathCache.set(key, svg);
  }
  return mathCache.get(key)?.cloneNode(true) ?? null;
}

const mathSymbols = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", theta: "θ",
  lambda: "λ", mu: "μ", pi: "π", rho: "ρ", sigma: "σ", phi: "ϕ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Omega: "Ω",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈",
  times: "×", cdot: "⋅", div: "÷", pm: "±", mp: "∓", infty: "∞", in: "∈",
};
const scriptDigits = { "^": "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", _: "₀₁₂₃₄₅₆₇₈₉₊₋" };

// Only flatten formulas whose notation can be preserved with ordinary text.
function readableMath(tex) {
  let text = tex.replace(/\\([A-Za-z]+)/g, (command, name) => Object.hasOwn(mathSymbols, name) ? mathSymbols[name] : command);
  text = text.replace(/[ \t\r\n]+/g, "");
  text = text.replace(/(?<=[a-zA-Z0-9\p{Script=Greek})\]])([_^])(?:\{([+-]?\d+)\}|(\d))/gu,
    (_, kind, group, digit) => [...(group ?? digit)].map((char) => scriptDigits[kind]["0123456789+-".indexOf(char)]).join(""));
  if (!/^[\p{Script=Greek}a-zA-Z0-9.,()[\]+\-*/=<>≤≥≠≈×⋅÷±∓∞∈⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉₊₋]+$/u.test(text)) return null;
  return text.replaceAll("-", "−").replace(/([=<>≤≥≠≈∈])/g, " $1 ").trim();
}

function flattenRuby(root) {
  for (const ruby of root.querySelectorAll("ruby")) {
    for (const fallback of ruby.querySelectorAll(":scope > rp")) fallback.remove();
    for (const reading of ruby.querySelectorAll(":scope > rt")) {
      const annotation = reading.textContent.trim();
      reading.replaceWith(annotation ? "（" + annotation + "）" : "");
    }
    ruby.replaceWith(...ruby.childNodes);
  }
}

function prepareZhihuTables(section) {
  let number = 0;
  for (const table of section.querySelectorAll("table")) {
    const notes = [];
    for (const node of table.querySelectorAll("[data-tex]")) {
      if (node.closest("table") !== table) continue;
      const text = readableMath(node.dataset.tex);
      if (text !== null) {
        node.replaceWith(text);
        continue;
      }
      const label = "式（" + ++number + "）";
      const note = section.ownerDocument.createElement("p");
      const inline = section.ownerDocument.createElement("span");
      inline.className = "math-inline";
      Object.assign(inline.dataset, node.dataset);
      node.replaceWith(label);
      note.append(label + "　", inline);
      notes.push(note);
    }
    // Zhihu flattens equations inside table cells. Keep the table editable and put full equations underneath.
    table.after(...notes);
  }
}

// Bilibili may discard block styles on paste. Carry the palette on text
// runs as well, preserving explicit foreground and highlight independently.
function colorBilibili(section, theme, inlineStyles, output) {
  const accent = readableAccent(theme.accent);
  const highlight = tint(theme.accent, .85);
  const explicit = new Map(inlineStyles.map(([el, props]) => [el, new Map(props)]));
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const runs = [];
  while (walker.nextNode()) runs.push(walker.currentNode);
  for (const text of runs) {
    const parent = text.parentElement;
    if (!text.data.trim() || parent.closest("pre,svg,math,[data-tex]")) continue;
    let color, backgroundColor;
    for (let el = parent; el && el !== section; el = el.parentElement) {
      color ||= explicit.get(el)?.get("color");
      backgroundColor ||= explicit.get(el)?.get("background-color");
    }
    if (parent.closest("h1,h2,h3,h4,h5,h6,strong,b,a,code")) color ||= accent;
    if (parent.closest("h2,mark,code")) backgroundColor ||= highlight;
    if (parent.closest("blockquote")) backgroundColor ||= tint(theme.accent, .90);
    if (!color && !backgroundColor) continue;
    const span = section.ownerDocument.createElement("span");
    if (color) span.style.color = color;
    if (backgroundColor) {
      // Bilibili imports a solid highlight and draws a translucent band.
      if (output === "clipboard") span.style.backgroundColor = backgroundColor;
      else {
        span.style.backgroundImage = "linear-gradient(transparent 39%, " + backgroundColor + " 92%, transparent)";
        span.style.setProperty("-webkit-box-decoration-break","clone");
        span.style.boxDecorationBreak = "clone";
      }
    }
    text.replaceWith(span);
    span.append(text);
  }
  if (output !== "clipboard") {
    for (const el of new Set([...explicit.keys(), ...section.querySelectorAll("mark,code")])) {
      if (!el.closest("pre") && (el.style.backgroundColor || el.matches("mark"))) el.style.backgroundColor = "transparent";
    }
  }
}

// Preserve prose line breaks without doubling <br> or changing code whitespace.
function bilibiliLines(section) {
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const lines = [];
  while (walker.nextNode()) {
    const t = walker.currentNode;
    if (t.data.includes("\n") && t.parentElement.closest("p") &&
        !t.parentElement.closest("code,pre,[data-tex]")) lines.push(t);
  }
  for (const t of lines) {
    const left = t.previousSibling, right = t.nextSibling;
    let value = t.data;
    if (!left || left.nodeName === "BR") value = value.replace(/^\s*\n/, "");
    if (!right || right.nodeName === "BR") value = value.replace(/\n\s*$/, "");
    const fragment = document.createDocumentFragment();
    value.split("\n").forEach((part,i) => {
      if (i) fragment.append(document.createElement("br"));
      fragment.append(part);
    });
    t.replaceWith(fragment);
  }
}

function bilibiliDisplayImages(section) {
  // Match the intrinsic size of the 2x PNG imported by Bilibili.
  // Its caption comes from alt text. Do not paste an extra caption.
  [...section.querySelectorAll("svg[aria-label]")].forEach((svg,index) => {
    if (!svg.parentElement.matches(".math-block")) return;
    const width = Math.ceil(parseFloat(svg.getAttribute("width")) * 8) * 2;
    if (Number.isFinite(width)) {
      setStyles(svg,{width:width+"px",height:"auto",display:"block",margin:"0 auto",color:"#25282e"});
    }
    const caption = document.createElement("span");
    caption.textContent = "公式 " + (index+1);
    setStyles(caption,{display:"block",fontSize:"13px",color:"#898d93",marginTop:".5em"});
    svg.after(caption);
  });
}

function prepareBilibiliTables(section) {
  for (const table of [...section.querySelectorAll("table")].reverse()) {
    const rows = [...table.rows];
    const header = rows[0];
    const hasHeader = rows.length > 1 && header.cells.length && [...header.cells].every((cell) =>
      cell.tagName === "TH" && cell.colSpan === 1 && cell.rowSpan === 1 &&
      !cell.querySelector("[data-tex],img") && cell.textContent.trim());
    const block = section.ownerDocument.createDocumentFragment();
    for (const row of hasHeader ? rows.slice(1) : rows) {
      const columns = [...row.cells];
      const labeled = hasHeader && columns.length === header.cells.length &&
        columns.every((cell) => cell.colSpan === 1 && cell.rowSpan === 1);
      const paragraph = section.ownerDocument.createElement("p");
      columns.forEach((cell, index) => {
        if (index) paragraph.append("　·　");
        if (labeled) {
          const label = section.ownerDocument.createElement("strong");
          label.append(...header.cells[index].cloneNode(true).childNodes, "：");
          paragraph.append(label);
        }
        for (const content of cell.querySelectorAll(":scope > p, :scope > div")) content.replaceWith(...content.childNodes, section.ownerDocument.createElement("br"));
        paragraph.append(...cell.childNodes);
      });
      block.append(paragraph);
    }
    if (hasHeader && rows.slice(1).some((row) => row.cells.length !== header.cells.length ||
        [...row.cells].some((cell) => cell.colSpan !== 1 || cell.rowSpan !== 1))) {
      const labels = section.ownerDocument.createElement("p");
      labels.textContent = [...header.cells].map((cell) => cell.textContent.trim()).join("　·　");
      block.prepend(labels);
    }
    if (table.dataset.outlineOffset && block.firstElementChild) block.firstElementChild.dataset.outlineOffset = table.dataset.outlineOffset;
    table.replaceWith(block);
  }
}

export async function bilibiliFormulaImages(section) {
  const formulas = [...section.querySelectorAll("svg[aria-label]")];
  // Process images serially to bound canvas memory on long mathematical articles.
  let errors = 0;
  const images = new Map();
  for (const [index, svg] of formulas.entries()) {
    const label = "公式 " + (index + 1);
    const tex = svg.getAttribute("aria-label");
    const width = Math.max(1, Math.ceil(Number.parseFloat(svg.getAttribute("width")) * 8));
    const height = Math.max(1, Math.ceil(Number.parseFloat(svg.getAttribute("height")) * 8));
    try {
      const image = section.ownerDocument.createElement("img");
      image.alt = label;
      image.width = width;
      image.height = height;
      setStyles(image, { maxWidth: "100%", height: "auto", verticalAlign: svg.style.verticalAlign || "middle" });
      const artwork = svg.cloneNode(true);
      artwork.style.width = artwork.style.height = "";
      artwork.setAttribute("width", width);
      artwork.setAttribute("height", height);
      artwork.style.color = "#25282e";
      const xml = new XMLSerializer().serializeToString(artwork);
      const png = await rasterizeSVG(new Blob([xml], { type: "image/svg+xml" }));
      const url = await readURL(png);
      image.src = url;
      images.set(label, url);
      svg.replaceWith(image);
    } catch {
      svg.replaceWith(tex);
      errors++;
    }
  }
  return { images, errors };
}

function formatMath(section, platform, output) {
  let errors = 0;

  for (const node of section.querySelectorAll("[data-tex]")) {
    const tex = node.dataset.tex;
    const { sourceOffset, sourceEnd } = node.dataset;
    node.removeAttribute("data-source-offset");
    node.removeAttribute("data-source-end");
    const display = node.classList.contains("math-block");
    if (platform === "bilibili" && !display) {
      const text = readableMath(tex);
      if (text !== null) {
        node.replaceWith(text);
        continue;
      }
    }
    if (display) {
      setStyles(node, { textAlign: "center", margin: "1em 0", maxWidth: "100%", overflow: platform === "wechat" && output === "clipboard" ? "visible" : "auto" });
    }
    if (platform === "zhihu" && output === "clipboard") {
      const equation = document.createElement("img");
      equation.setAttribute("class", "ee_img tr_noresize");
      equation.setAttribute("eeimg", display ? "2" : "1");
      equation.setAttribute("data-eeimg", display ? "2" : "1");
      equation.setAttribute("data-tex", tex);
      equation.alt = tex;
      equation.src = "https://www.zhihu.com/equation?tex=" + encodeURIComponent(tex);
      setStyles(equation, { maxWidth: "100%", verticalAlign: "middle" });
      if (display) {
        const block = document.createElement("p");
        block.style.cssText = node.style.cssText;
        block.append(equation);
        node.replaceWith(block);
      } else {
        node.replaceWith(equation);
      }
      continue;
    }
    const svg = svgForTex(tex, display);
    if (svg) {
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      svg.setAttribute("aria-label", tex);
      svg.removeAttribute("focusable");
      for (const element of svg.querySelectorAll("*")) {
        for (const attribute of [...element.attributes]) {
          if (attribute.name.startsWith("data-")) element.removeAttribute(attribute.name);
        }
      }
      setStyles(svg, { maxWidth: "100%", overflow: "visible" });
      delete node.dataset.tex;
      node.replaceChildren(svg);
    } else {
      if (mathIsReady()) errors++;
      node.classList.add("math-error");
      const delimiter = display ? "$$" : "$";
      node.textContent = delimiter + tex + delimiter;
      node.title = mathIsReady() ? "公式无法渲染，请检查 LaTeX" : "公式引擎加载中";
      if (output === "preview" && mathIsReady() && /^\d+$/.test(sourceOffset || "")) {
        const locate = document.createElement("button");
        locate.type = "button";
        locate.className = "locate-formula";
        locate.dataset.formulaOffset = sourceOffset;
        if (/^\d+$/.test(sourceEnd || "")) locate.dataset.formulaEnd = sourceEnd;
        locate.textContent = "定位公式";
        node.append(locate);
      }
    }
  }
  return errors;
}

export function publishIssues(article, imageURLs, imagesPending) {
  const issues = [];
  for (const node of article.root.querySelectorAll("[data-tex],img[data-asset],.image-missing[data-image-label],table")) {
    const { tex, asset, sourceOffset, sourceEnd } = node.dataset;
    let issue;
    if (tex !== undefined) {
      if (mathIsReady() && !svgForTex(tex, node.classList.contains("math-block"))) {
        issue = { kind: "formula", label: "公式未能渲染", detail: tex };
      }
    } else if (node.matches("img")) {
      if (!imagesPending && !imageURLs.has(asset)) {
        issue = { kind: "image", label: "本机图片缺失", detail: node.alt || "未命名图片" };
      }
    } else if (node.classList.contains("image-missing")) {
      issue = { kind: "image", label: "图片地址不可用", detail: node.dataset.imageLabel || "未命名图片" };
    } else {
      const columns = [...node.rows].reduce((max, row) =>
        Math.max(max, [...row.cells].reduce((count, cell) => count + cell.colSpan, 0)), 0);
      if (columns >= 6) issue = { kind: "table", label: "宽表格", detail: columns + " 列，建议核对手机端排版" };
    }
    if (issue) issues.push({ ...issue, start: Number(sourceOffset), end: Number(sourceEnd) });
  }
  return issues.sort((left, right) => (left.start || 0) - (right.start || 0));
}

function plainText(section, platform) {
  const clone = section.cloneNode(true);
  flattenRuby(clone);
  const useRenderedText = platform === "wechat" || platform === "bilibili";
  for (const node of clone.querySelectorAll("[data-tex]")) {
    const delimiter = node.classList.contains("math-block") ? "$$" : "$";
    const tex = node.dataset.tex;
    node.textContent = useRenderedText ? readableMath(tex) ?? tex : delimiter + tex + delimiter;
  }
  for (const img of clone.querySelectorAll("img")) img.replaceWith(img.alt ? "[" + img.alt + "]" : "");
  for (const br of clone.querySelectorAll("br")) br.replaceWith("\n");
  for (const list of clone.querySelectorAll("ol,ul")) {
    let depth = 0;
    for (let parent = list.parentElement.closest("ol,ul"); parent; parent = parent.parentElement.closest("ol,ul")) depth++;
    const items = list.querySelectorAll(":scope > li");
    items.forEach((item, index) => {
      const label = listLabelText(list, list.start + index);
      const marker = useRenderedText ? label.replace(/^(?:[-*+]|(\d+)\.)$/, (_, number) => number ? number + "）" : "•") : label;
      item.prepend("\n" + "  ".repeat(depth) + marker + " ");
    });
    list.append("\n");
  }
  if (useRenderedText) {
    for (const container of clone.querySelectorAll("table,thead,tbody,tfoot,tr")) {
      for (const child of [...container.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE && !child.textContent.trim()) child.remove();
      }
    }
  }
  for (const row of clone.querySelectorAll("tr")) {
    for (const cell of [...row.cells].slice(1)) cell.prepend(useRenderedText ? "\t" : " | ");
    row.append("\n");
  }
  for (const block of clone.querySelectorAll("p,h1,h2,h3,h4,h5,h6,figure,pre,table,blockquote,.math-block")) {
    block.append(block.closest("li,td,th") ? "\n" : "\n\n");
  }
  return clone.textContent.trim().replace(/[ \t]+(?=\n)/g, "").replace(/\n{3,}/g, "\n\n");
}

function articleTextCounts(section) {
  const omitted = "[data-tex], code, pre, svg, rt, rp, [hidden], .article-toc, .article-note-ref, " +
    ".article-footnotes > h3, .image-missing";
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
      if (node.matches(omitted) || node.style?.display === "none" || node.style?.visibility === "hidden" ||
          (node.matches("a[href]") && /^https?:\/\/\S+$/i.test(node.textContent))) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_SKIP;
    },
  });
  let letters = 0, punctuation = 0;
  while (walker.nextNode()) {
    const text = walker.currentNode.nodeValue;
    letters += text.match(/[\p{L}〇]/gu)?.length ?? 0;
    punctuation += text.match(/\p{P}/gu)?.length ?? 0;
  }
  return { letters, punctuation };
}

export function buildArticle(parsed, settings, platform, output = "preview", imageURLs) {
  // Keep the HTML inert until the preview is attached to the live document.
  const section = parsed.root.ownerDocument.createElement("section");
  section.append(parsed.root.cloneNode(true));
  for (const node of section.querySelectorAll(":not([data-tex])[data-source-offset]")) {
    if (output === "preview") node.dataset.outlineOffset = node.dataset.sourceOffset;
    node.removeAttribute("data-source-offset");
    node.removeAttribute("data-source-end");
  }
  for (const node of section.querySelectorAll("[data-image-label]")) node.removeAttribute("data-image-label");
  const missingImages = attachImages(section, imageURLs, settings.captions !== false);
  const counts = output === "preview" ? articleTextCounts(section) : undefined;
  if (platform === "wechat" && settings.externalFootnotes !== false) annotateExternalLinks(section);
  if (platform === "bilibili") {
    flattenRuby(section);
    bilibiliLines(section);
    prepareBilibiliTables(section);
  } else if (platform === "zhihu" && output !== "file") {
    flattenRuby(section);
    prepareZhihuTables(section);
  }
  const text = output === "clipboard" ? plainText(section, platform) : "";
  const inlineStyles = [...section.querySelectorAll("[style]")].map((el) => [el, [...Array.from(el.style).map((name) =>
    [name, el.style.getPropertyValue(name), el.style.getPropertyPriority(name)])]]);
  const theme = getTheme(settings);
  styleSection(section, theme, platform, settings);
  if (platform === "wechat") {
    styleArticlePreset(section, theme);
    prepareCustomTheme(section, theme.css);
  }
  for (const [element, styles] of inlineStyles) {
    for (const [name, value, priority] of styles) element.style.setProperty(name, value, priority);
  }
  if (platform === "wechat" && output === "clipboard") prepareWeChatLists(section);
  const errors = formatMath(section, platform, output);
  if (platform === "bilibili") {
    colorBilibili(section, theme, inlineStyles, output);
    if (output !== "clipboard") bilibiliDisplayImages(section);
  }

  if (output === "preview") {
    for (const link of section.querySelectorAll("a[href]")) {
      if (!link.getAttribute("href").startsWith("#")) {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }
    }
    for (const table of section.querySelectorAll("table")) {
      const wrapper = document.createElement("div");
      wrapper.className = "table-wrap";
      table.before(wrapper);
      wrapper.append(table);
    }
  } else {
    for (const list of section.querySelectorAll("[data-list-style]")) list.removeAttribute("data-list-style");
    for (const child of section.querySelectorAll("[data-heading],.task-mark,.link-reference,.image-missing,.math-inline,.math-block")) {
      child.removeAttribute("data-heading");
      if (!child.classList.contains("math-error")) child.removeAttribute("class");
    }
  }

  return { section, text, errors, missingImages, counts };
}
