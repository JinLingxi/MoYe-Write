const style = (id, label, sample, options = {}) => ({ id, label, sample, ...options });

export const listStyles = {
  ordered: [
    style("decimal", "标准数字", "1.  2.  3.", { type: "1", css: "decimal" }),
    style("leading-zero", "两位数字", "01.  02.  03.", { css: "decimal-leading-zero", labelFor: (n) => (n < 0 ? "-" : "") + String(Math.abs(n)).padStart(2, "0") + "." }),
    style("parenthesis", "右括号序号", "1)  2)  3)", { labelFor: (n) => n + ")" }),
    style("circled", "圆圈数字", "①  ②  ③", { labelFor: (n) => n > 0 && n <= 20 ? String.fromCodePoint(0x2460 + n - 1) : "（" + n + "）" }),
    style("chinese", "中文序号", "一、  二、  三、", { labelFor: (n) => chineseNumber(n) + "、" }),
    style("lower-alpha", "小写字母", "a.  b.  c.", { type: "a", css: "lower-alpha", labelFor: (n) => alphabetic(n).toLowerCase() + "." }),
    style("upper-alpha", "大写字母", "A.  B.  C.", { type: "A", css: "upper-alpha", labelFor: (n) => alphabetic(n) + "." }),
    style("upper-roman", "罗马数字", "I.  II.  III.", { type: "I", css: "upper-roman", labelFor: (n) => roman(n) + "." }),
  ],
  list: [
    style("auto", "随层级变化", "●  ○  ▪"),
    style("disc", "实心圆", "●", { type: "disc", css: "disc", glyph: "•" }),
    style("circle", "空心圆", "○", { type: "circle", css: "circle", glyph: "○" }),
    style("square", "方块", "▪", { type: "square", css: "square", glyph: "▪" }),
    style("dash", "短横线", "–", { glyph: "–" }),
    style("diamond", "菱形", "◆", { glyph: "◆" }),
    style("check", "对勾", "✓", { glyph: "✓" }),
    style("star", "四角星", "✦", { glyph: "✦" }),
  ],
};

function alphabetic(number) {
  if (number <= 0) return String(number);
  let label = "";
  while (number > 0) {
    number--;
    label = String.fromCharCode(65 + number % 26) + label;
    number = Math.floor(number / 26);
  }
  return label;
}

const romanDigits = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
  [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

function roman(number) {
  if (number <= 0 || number >= 4000) return String(number);
  let label = "";
  for (const [value, symbol] of romanDigits) {
    label += symbol.repeat(Math.floor(number / value));
    number %= value;
  }
  return label;
}

function chineseNumber(number) {
  if (number <= 0 || number >= 100) return String(number);
  const digits = "零一二三四五六七八九";
  if (number < 10) return digits[number];
  return (number < 20 ? "" : digits[Math.floor(number / 10)]) + "十" + (number % 10 ? digits[number % 10] : "");
}

const styleComment = /^([ \t]*)<!-- moye-list:([a-z-]+) -->[ \t]*$/;
export const readListStyle = (line) => styleComment.exec(line);

const byId = new Map(Object.values(listStyles).flat().map((item) => [item.id, item]));

export const listStyleSyntax = {
  name: "publishListStyle", level: "block",
  start(source) {
    const match = /(?:^|\n) {0,3}<!-- moye-list:/.exec(source);
    if (match) return match.index + Number(match[0].startsWith("\n"));
  },
  tokenizer(source) {
    const newline = source.indexOf("\n");
    if (newline < 0) return;
    const match = readListStyle(source.slice(0, newline));
    const next = /^([ \t]{0,3})([-+*]|\d{1,9}[.)])(?=[ \t\n]|$)/.exec(source.slice(newline + 1));
    if (match && next && match[1] === next[1] && byId.has(match[2])) {
      return { type: "publishListStyle", raw: source.slice(0, newline + 1), style: match[2] };
    }
  },
  renderer: (token) => '<span data-list-style-next="' + token.style + '"></span>\n',
};

export function attachListStyles(root) {
  for (const marker of root.querySelectorAll("span[data-list-style-next]")) {
    const list = marker.nextElementSibling;
    const kind = list?.tagName === "OL" ? "ordered" : list?.tagName === "UL" ? "list" : "";
    const key = marker.dataset.listStyleNext;
    if (listStyles[kind]?.some(({ id }) => id === key)) list.dataset.listStyle = key;
    marker.remove();
  }
}

function selectedStyle(list) {
  const kind = list.tagName === "OL" ? "ordered" : "list";
  const items = listStyles[kind];
  return items.find(({ id }) => id === list.dataset.listStyle) ??
    items.find(({ type }) => type && type === list.getAttribute("type"));
}

export function listLabelText(list, number, options = selectedStyle(list)) {
  return options?.labelFor?.(number) ?? options?.glyph ?? (list.tagName === "OL" ? number + "." : "•");
}

// Give the paste importer a single text block for each run of inline nodes.
// Keep loose-list paragraphs, nested lists and display equations as siblings.
export function prepareWeChatLists(section) {
  const blocks = "p,div,section,h1,h2,h3,h4,h5,h6,ul,ol,dl,blockquote,pre,figure,table,hr,details,.math-block";
  for (const item of section.querySelectorAll("li")) {
    let paragraph = null;
    for (const child of [...item.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE && child.matches(blocks)) {
        paragraph = null;
        continue;
      }
      if (!paragraph) {
        if (child.nodeType === Node.TEXT_NODE && /^[ \t\r\n]*$/.test(child.data)) continue;
        paragraph = item.ownerDocument.createElement("p");
        paragraph.style.margin = "0";
        paragraph.style.lineHeight = item.style.lineHeight;
        item.insertBefore(paragraph, child);
      }
      paragraph.append(child);
    }
  }
}

export function styleList(list, parent, accent) {
  const options = selectedStyle(list);
  const explicit = options && !options.css && (options.glyph || options.labelFor);
  const marker = list.tagName === "OL" ? "decimal" : parent?.style.listStyleType === "circle" ? "square" : parent ? "circle" : "disc";
  Object.assign(list.style, { margin: parent ? ".25em 0 .45em" : ".7em 0 1em", paddingLeft: "1.65em",
    listStylePosition: "outside", listStyleType: explicit ? "none" : options?.css ?? marker });
  if (options?.type) list.setAttribute("type", options.type);
  if (!explicit) return;

  const rows = [...list.querySelectorAll(":scope > li")];
  const labels = rows.map((_, index) => listLabelText(list, list.start + index, options));
  const widest = labels.reduce((width, label) => Math.max(width, label.length), 1);
  const inset = (options.id === "chinese" ? Math.max(2.4, widest + .38) : Math.max(1.85, widest * .62 + .45)) + "em";
  list.style.paddingLeft = inset;
  rows.forEach((row, index) => {
    row.style.listStyleType = "none";
    const label = list.ownerDocument.createElement("span");
    label.setAttribute("aria-hidden", "true");
    label.textContent = labels[index] + " ";
    Object.assign(label.style, { display: "inline-block", width: inset, boxSizing: "border-box", marginLeft: "-" + inset,
      paddingRight: ".42em", textAlign: "right", whiteSpace: "nowrap", color: accent, fontWeight: "650" });
    const p = row.firstElementChild;
    const target = p?.tagName === "P" && (row.firstChild === p || !row.firstChild.textContent.trim()) ? p : row;
    target.prepend(label);
  });
}
