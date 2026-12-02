import DOMPurify from "./vendor/purify.mjs";

const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (c) => escapes[c]);
export const localImagePrefix = "moye-image:";
export const dataImagePattern = /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[a-z\d+/=\s]+$/i;
export function sourceLocationAttributes({ sourceOffset, sourceEnd }) {
  return Number.isInteger(sourceOffset) && Number.isInteger(sourceEnd)
    ? ' data-source-offset="' + sourceOffset + '" data-source-end="' + sourceEnd + '"' : "";
}

const markup = {
  ALLOWED_TAGS: ("section div p h1 h2 h3 h4 h5 h6 a img b strong i em del s u mark sup sub code pre kbd " +
    "ul ol li blockquote table thead tbody tfoot tr th td colgroup col hr br span figure figcaption " +
    "ruby rt rp dl dt dd small details summary input").split(" "),
  ALLOWED_ATTR: ("href src alt title style class id width height align start colspan rowspan " +
    "checked disabled type open eeimg").split(" "),
  ALLOW_DATA_ATTR: true,
  ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel|moye-image):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  RETURN_DOM_FRAGMENT: true,
};

const typography = /^(?:color|background(?:-color)?|opacity|font(?:-[a-z-]+)?|text-(?:align|decoration(?:-[a-z]+)?|indent|shadow|transform)|letter-spacing|word-spacing|line-height|writing-mode|vertical-align|white-space|word-(?:break|wrap)|overflow(?:-wrap|-x|-y)?|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?|border(?:-[a-z-]+)?|outline(?:-[a-z-]+)?|box-(?:sizing|shadow)|min-(?:width|height)|max-(?:width|height)|width|height|display|list-style(?:-type|-position)?|flex(?:-[a-z]+)?|justify-content|align-items|gap)$/;

export function safeDeclaration(name, value) {
  if (!(typography.test(name) || /^--[\w-]+$/.test(name))) return false;
  if (/[\\{}@]/.test(value) || /(?:url|image-set|expression)\s*\(/i.test(value)) return false;
  return true;
}

export function sanitizeMarkup(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const fragment = DOMPurify.sanitize(template.content, markup);
  for (const element of fragment.querySelectorAll("[style]")) {
    for (const name of Array.from(element.style)) {
      if (!safeDeclaration(name, element.style.getPropertyValue(name))) element.style.removeProperty(name);
    }
    if (!element.style.length) element.removeAttribute("style");
  }
  return fragment;
}

function blockStart(source, pattern) {
  const match = source.match(pattern);
  if (match) return match.index + (match[0].startsWith("\n") ? 1 : 0);
}

const rubyPattern = /\{((?:\\[\\{}|]|[^\\|{}\r\n])+)\|((?:\\[\\{}|]|[^\\{}\r\n])+)\}/g;
const rubyStart = new RegExp("^" + rubyPattern.source);
const rubyUnescape = (value) => value.replace(/\\([\\{}|])/g, "$1");
const rubyEscape = (value) => value.replace(/[\\{}|]/g, "\\$&");

export function rubyMarkdown(word, reading) {
  return "{" + rubyEscape(word) + "|" + rubyEscape(reading) + "}";
}

export function rubyTokens(source) {
  return [...source.matchAll(rubyPattern)].map(rubyToken).filter(Boolean);
}

function rubyToken(match) {
  if (!match) return;
  const word = rubyUnescape(match[1]).trim(), reading = rubyUnescape(match[2]).trim();
  if (word && reading) return { type: "publishRuby", raw: match[0], word, reading, index: match.index };
}

export function rubyMarkup(word, reading) {
  return "<ruby>" + escapeHTML(word) + "<rp>（</rp><rt>" + escapeHTML(reading) + "</rt><rp>）</rp></ruby>";
}

export function rubyTableTokens(source) {
  const pattern = /<ruby>([^<\n]+)<rp>（<\/rp><rt>([^<\n]+)<\/rt><rp>）<\/rp><\/ruby>/g;
  const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&#124;": "|" };
  const decode = (value) => value.replace(/&(?:amp|lt|gt|quot|#39|#124);/g, (entity) => entities[entity]);
  return Array.from(source.matchAll(pattern), (match) => ({
    raw: match[0], word: decode(match[1]), reading: decode(match[2]), index: match.index,
  }));
}

function dimension(value) {
  const number = Number.parseFloat(value);
  if (!value || !(number > 0) || number > (value.endsWith("%") ? 100 : 4096)) return "";
  return number + (value.endsWith("%") ? "%" : "px");
}

const sizeImage = /^!\[((?:\\[^\n]|[^\]\\\n])*)\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+))(?:[ \t]*=(\d{1,4}(?:%|px)?)?x(\d{1,4}(?:%|px)?)?)?(?:[ \t]+"((?:\\[^\n]|[^"\\\n])*)")?[ \t]*\)(?:\{align=(left|center|right)(?: caption=(show|hide))?\})?/;
const slideImage = /!\[((?:\\[^\n]|[^\]\\\n])*)\]\(\s*(?:<([^>\n]+)>|([^\s)]+))\s*\)\s*/gy;

export const imageLabel = (value) => value.replace(/[\r\n]+/g, " ").replace(/([\\\[\]])/g, "\\$1");

export function imageMarkdown({ alt, source, width, height, title, align, caption }) {
  const dimensions = width || height ? " =" + (width || "") + "x" + (height || "") : "";
  const tooltip = title ? ' "' + title.replace(/([\\"])/g, "\\$1").replace(/[\r\n]+/g, " ") + '"' : "";
  const attributes = align && align !== "center" || caption
    ? "{align=" + (align || "center") + (caption ? " caption=" + caption : "") + "}" : "";
  return "![" + imageLabel(alt) + "](<" + source + ">" + dimensions + tooltip + ")" + attributes;
}

function imageTag(image) {
  return '<img src="' + escapeHTML(image.source) + '" alt="' + escapeHTML(image.alt) + '"' +
    sourceLocationAttributes(image) + ">";
}

function slideTokens(text) {
  const images = [];
  let offset = 0;
  while (offset < text.length) {
    slideImage.lastIndex = offset;
    const match = slideImage.exec(text);
    if (!match) return null;
    images.push({ alt: match[1].replace(/\\([\\\[\]])/g, "$1"), source: match[2] || match[3],
      start: match.index, end: match.index + match[0].trimEnd().length });
    offset = slideImage.lastIndex;
    if (offset === text.length) break;
    if (text[offset] !== ",") return null;
    offset++;
    while (text[offset] === " ") offset++;
  }
  return images;
}

export const publishingSyntax = [
  {
    name: "publishToc", level: "block",
    start: (source) => blockStart(source, /(?:^|\n) {0,3}\[toc\](?=\s|$)/i),
    tokenizer(source) {
      const match = /^ {0,3}\[toc\][ \t]*(?:\n|$)/i.exec(source);
      if (match) return { type: "publishToc", raw: match[0] };
    },
    renderer: () => '<section class="article-toc"></section>\n',
  },
  {
    name: "publishNoteDefinition", level: "block",
    start: (source) => blockStart(source, /(?:^|\n) {0,3}\[\^[^\]\n]+\]:/),
    tokenizer(source) {
      const match = /^ {0,3}\[\^([^\]\n]+)\]:[ \t]*(.*)(?:\n|$)((?:(?: {4}|\t)[^\n]*(?:\n|$))*)/.exec(source);
      if (!match) return;
      const body = match[2] + "\n" + match[3].replace(/^(?: {4}|\t)/gm, "");
      return { type: "publishNoteDefinition", raw: match[0], id: match[1], tokens: this.lexer.blockTokens(body.trim()) };
    },
    renderer(token) {
      return '<section data-note-definition="' + escapeHTML(token.id) + '">' + this.parser.parse(token.tokens) + "</section>\n";
    },
  },
  {
    name: "publishNoteReference", level: "inline",
    start: (source) => blockStart(source, /\[\^/),
    tokenizer(source) {
      const match = /^\[\^([^\]\n]+)\](?!\()/.exec(source);
      if (match) return { type: "publishNoteReference", raw: match[0], id: match[1] };
    },
    renderer: (token) => '<sup class="article-note-ref" data-note-ref="' + escapeHTML(token.id) + '"></sup>',
  },
  {
    name: "publishLegacyNote", level: "inline",
    start: (source) => blockStart(source, /\[[^\]\n]+\]\(/),
    tokenizer(source) {
      const match = /^\[([^\]\n]+)\]\(\s*(?:<([^>\n]+)>|([^)\n]+?))\s+"([^"\n]+)"\s*\)/.exec(source);
      if (!match) return;
      return {
        type: "publishLegacyNote", raw: match[0], label: this.lexer.inlineTokens(match[1]),
        note: (match[2] || match[3]).trim(), title: match[4],
      };
    },
    renderer(token) {
      return this.parser.parseInline(token.label) + '<sup class="article-note-ref" data-note-title="' +
        escapeHTML(token.title) + '" data-note-body="' + escapeHTML(token.note) + '"></sup>';
    },
  },
  {
    name: "publishRuby", level: "inline",
    start: (source) => source.search(rubyPattern),
    tokenizer: (source) => rubyToken(rubyStart.exec(source)),
    renderer: ({ word, reading }) => rubyMarkup(word, reading),
  },
  {
    name: "publishSizedImage", level: "inline",
    start: (source) => blockStart(source, /!\[/),
    tokenizer(source) {
      const match = sizeImage.exec(source);
      if (match && (match[4] || match[5] || match[7])) return {
        type: "publishSizedImage", raw: match[0],
        alt: match[1].replace(/\\([\\\[\]])/g, "$1"), source: match[2] || match[3],
        width: match[4] || "", height: match[5] || "", title: (match[6] || "").replace(/\\([\\"])/g, "$1"),
        align: match[7] || "center", caption: match[8] || "",
      };
    },
    renderer(token) {
      const width = dimension(token.width), height = dimension(token.height);
      const style = (width ? "width:" + width + ";" : "") + (height ? "height:" + height + ";" : "");
      return '<img src="' + escapeHTML(token.source) + '" alt="' + escapeHTML(token.alt) + '"' +
        sourceLocationAttributes(token) +
        (style ? ' style="' + style + '"' : "") + (token.title ? ' title="' + escapeHTML(token.title) + '"' : "") +
        ' data-image-align="' + token.align + '"' + (token.caption ? ' data-image-caption="' + token.caption + '"' : "") + ">";
    },
  },
  {
    name: "publishSlides", level: "block",
    start: (source) => blockStart(source, /(?:^|\n) {0,3}<!\[/),
    tokenizer(source) {
      const match = /^ {0,3}<(!\[[^\n]+)>[ \t]*(?:\n|$)/.exec(source);
      if (!match) return;
      const images = slideTokens(match[1]);
      if (images?.length > 1) return { type: "publishSlides", raw: match[0], images };
    },
    renderer: (token) => '<section class="article-slides">' + token.images.map(imageTag).join("") + "</section>\n",
  },
  {
    name: "publishDefinitions", level: "block",
    start: (source) => blockStart(source, /(?:^|\n)[^ \n][^\n]*\n: /),
    tokenizer(source) {
      if (/^[#>|*+~`-]/.test(source)) return;
      const match = /^([^\n]+)\n(:[ \t]+[^\n]+(?:\n:[ \t]+[^\n]+)*)(?:\n|$)/.exec(source);
      if (!match) return;
      const definitions = match[2].split("\n").map((line) => this.lexer.inlineTokens(line.replace(/^:[ \t]+/, "")));
      return { type: "publishDefinitions", raw: match[0], term: this.lexer.inlineTokens(match[1]), definitions };
    },
    renderer(token) {
      return "<dl><dt>" + this.parser.parseInline(token.term) + "</dt>" + token.definitions.map(
        (definition) => "<dd>" + this.parser.parseInline(definition) + "</dd>"
      ).join("") + "</dl>\n";
    },
  },
];

function tag(name, text = "") {
  const node = document.createElement(name);
  node.textContent = text;
  return node;
}

export function preparePublishingSyntax(root, outline) {
  const notes = new Map();
  for (const note of root.querySelectorAll("[data-note-definition]")) {
    if (!notes.has(note.dataset.noteDefinition)) notes.set(note.dataset.noteDefinition, note);
    note.remove();
  }
  const order = new Map();
  const list = tag("ol");
  for (const reference of root.querySelectorAll(".article-note-ref")) {
    const id = reference.dataset.noteRef;
    const oldStyle = !id && reference.dataset.noteBody !== undefined;
    if (!oldStyle && !notes.has(id)) {
      reference.replaceWith("[^" + id + "]");
      continue;
    }
    const key = oldStyle ? "note:" + reference.dataset.noteTitle + ":" + reference.dataset.noteBody : id;
    if (!order.has(key)) {
      const number = order.size + 1;
      order.set(key, number);
      const item = tag("li");
      item.id = "moye-note-" + number;
      if (oldStyle) item.append(tag("strong", reference.dataset.noteTitle + "："), reference.dataset.noteBody);
      else item.append(...notes.get(id).cloneNode(true).childNodes);
      list.append(item);
    }
    const link = tag("a", "[" + order.get(key) + "]");
    link.setAttribute("href", "#moye-note-" + order.get(key));
    reference.replaceChildren(link);
  }

  if (order.size) {
    const section = tag("section");
    section.className = "article-footnotes";
    section.append(tag("h3", "脚注"), list);
    root.append(section);
  }

  for (const toc of root.querySelectorAll(".article-toc")) {
    const headings = outline.some((item) => item.level > 1) ? outline.filter((item) => item.level > 1) : outline;
    if (!headings.length) {
      toc.remove();
      continue;
    }
    const links = tag("ul");
    const base = Math.min(...headings.map(({ level }) => level));
    for (const heading of headings) {
      const item = tag("li");
      item.style.marginLeft = Math.min(3, heading.level - base) * 16 + "px";
      const link = tag("a", heading.title);
      link.setAttribute("href", "#" + heading.id);
      item.append(link);
      links.append(item);
    }
    toc.append(tag("strong", "目录"), links);
  }
}

const han = "\\p{Script=Han}";
const western = "[A-Za-z0-9]";
const afterHan = new RegExp("(" + han + ")(" + western + ")", "gu");
const beforeHan = new RegExp("(" + western + ")(" + han + ")", "gu");
const protectedPart = /(?:`+[^`\n]+`+|(?<!\\)\${1,2}[^\n]+?\${1,2}|\\\([^\n]+?\\\)|\\\[[^\n]+?\\\]|!?\[[^\]\n]*\]\([^)\n]*\)|https?:\/\/[^\s<]+|moye-image:[\w-]+|<[^>\n]+>|&[\w#]+;|\{[^{}\n]+\|[^{}\n]+\})/g;

export function formatChinese(source) {
  let fence;
  let math;
  return source.split("\n").map((line) => {
    const start = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (start && start[0] === fence[0] && start.length >= fence.length && /^\s*$/.test(line.slice(line.indexOf(start) + start.length))) fence = undefined;
      return line;
    }
    if (start) {
      fence = start;
      return line;
    }
    if (math) {
      if (line.trimEnd().endsWith(math)) math = undefined;
      return line;
    }
    const opening = /^\s*(\$\$|\\\[)/.exec(line)?.[1];
    if (opening) {
      const closing = opening === "$$" ? "$$" : "\\]";
      if (!line.trim().slice(opening.length).endsWith(closing)) math = closing;
      return line;
    }
    if (/^(?: {4}|\t)|^\s*\[[^\]]+\]:/.test(line)) return line;
    let result = "";
    let from = 0;
    const space = (text) => text.replace(afterHan, "$1 $2").replace(beforeHan, "$1 $2");
    for (const match of line.matchAll(protectedPart)) {
      result += space(line.slice(from, match.index)) + match[0];
      from = match.index + match[0].length;
    }
    return result + space(line.slice(from));
  }).join("\n");
}
