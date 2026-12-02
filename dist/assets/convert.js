import { rubyMarkdown, sanitizeMarkup } from "./syntax.js";

const newline = "\n\n";
const tick = String.fromCharCode(96);
const escapeText = (text) => text.replace(/\s+/g, " ").replace(/([\\_*`[\]])/g, "\\$1");
const escapeLabel = (text) => text.replace(/([\\[\]])/g, "\\$1");

function fenceFor(code, minimum) {
  return tick.repeat(Math.max(minimum, ...(code.match(/`+/g) || []).map((run) => run.length + 1)));
}

function hrefOf(node, attr = "href") {
  const href = node.getAttribute(attr);
  if (href && !/[<>\n]/.test(href)) return "<" + href + ">";
  return "";
}

function mathSource(node) {
  const tex = node.dataset?.tex;
  if (tex) return tex;
  const src = node.getAttribute?.("src") || "";
  try {
    const url = new URL(src);
    if (url.pathname === "/equation" && url.hostname.endsWith(".zhihu.com")) return url.searchParams.get("tex");
  } catch {
    return null;
  }
  return null;
}

function toMarkdown(node, inTable = false) {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent);
  if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return "";
  const inner = () => [...node.childNodes].map((child) => toMarkdown(child, inTable)).join("");
  const emphasize = (marker) => {
    const content = inner();
    const text = content.trim();
    return text ? (/^\s/.test(content) ? " " : "") + marker + text + marker + (/\s$/.test(content) ? " " : "") : content;
  };
  const tag = node.tagName;
  if (/^H[1-6]$/.test(tag)) return newline + "#".repeat(Number(tag[1])) + " " + inner().trim() + newline;
  const tex = mathSource(node);
  if (tex) {
    const block = node.classList.contains("math-block") || (node.dataset.eeimg || node.getAttribute("eeimg")) === "2";
    return block ? newline + "$$\n" + tex + "\n$$" + newline : "$" + tex + "$";
  }
  switch (tag) {
    case "BR": return inTable ? "<br>" : "  \n";
    case "HR": return newline + "---" + newline;
    case "P": case "SECTION": case "DIV": return newline + inner().trim() + newline;
    case "STRONG": case "B": return emphasize("**");
    case "EM": case "I": return emphasize("*");
    case "DEL": case "S": return emphasize("~~");
    case "A": {
      const url = hrefOf(node);
      return url ? "[" + inner().trim() + "](" + url + ")" : inner();
    }
    case "IMG": {
      const source = hrefOf(node, "src");
      return source ? "![" + escapeLabel(node.alt || "") + "](" + source + ")" : "";
    }
    case "FIGURE": {
      const img = node.querySelector("img");
      if (!img) return newline + inner() + newline;
      const source = hrefOf(img, "src");
      return source ? newline + "![" + escapeLabel(img.alt || node.querySelector("figcaption")?.textContent || "") + "](" + source + ")" + newline : "";
    }
    case "CODE": {
      const raw = node.textContent.replace(/[\r\n]+/g, " ");
      const fence = fenceFor(raw, 1);
      return fence + (raw.includes(tick) ? " " + raw + " " : raw) + fence;
    }
    case "PRE": {
      const code = node.querySelector("code") ?? node;
      const raw = code.textContent.replace(/\n$/, "");
      const lang = /\blanguage-([\w+-]+)/.exec(code.className)?.[1] || "";
      const fence = fenceFor(raw, 3);
      return newline + fence + lang + "\n" + raw + "\n" + fence + newline;
    }
    case "UL": case "OL": {
      const start = tag === "OL" ? Math.max(1, Number(node.getAttribute("start")) || 1) : 1;
      const lines = [...node.children].filter((child) => child.tagName === "LI").map((item, index) => {
        const prefix = tag === "OL" ? (start + index) + ". " : "- ";
        const check = item.querySelector(":scope > input[type=checkbox]");
        const task = check ? (check.checked ? "[x] " : "[ ] ") : "";
        const parts = toMarkdown(item).trim().split("\n");
        return prefix + task + parts[0] + parts.slice(1).map((line) => "\n" + (line.trim() ? " ".repeat(prefix.length) + line : "")).join("");
      });
      return newline + lines.join("\n") + newline;
    }
    case "BLOCKQUOTE": return newline + inner().trim().split("\n").map((line) => line ? "> " + line : ">").join("\n") + newline;
    case "TABLE": {
      const rows = [...node.rows];
      if (!rows.length) return "";
      if (rows.some((row) => [...row.cells].some((cell) => cell.colSpan > 1 || cell.rowSpan > 1))) return newline + node.outerHTML + newline;
      const width = Math.max(...rows.map((row) => row.cells.length));
      const pipes = rows.map((row) => Array.from({ length: width }, (_, index) => row.cells[index] ?
        toMarkdown(row.cells[index], true).trim().replace(/\|/g, "\\|").replace(/\n+/g, "<br>") : ""));
      const align = Array.from({ length: width }, (_, index) => {
        const cell = rows[0].cells[index];
        const mode = cell?.getAttribute("align") || cell?.style.textAlign;
        return { center: ":---:", right: "---:", left: ":---" }[mode] || "---";
      });
      pipes.splice(1, 0, align);
      return newline + pipes.map((row) => "| " + row.join(" | ") + " |").join("\n") + newline;
    }
    case "RUBY": {
      let text = "", word = "";
      for (const part of node.childNodes) {
        if (part.tagName === "RP") continue;
        if (part.tagName === "RT") {
          const reading = part.textContent.replace(/\s+/g, " ").trim();
          text += word.trim() && reading ? rubyMarkdown(word.trim(), reading) : escapeText(word);
          word = "";
        } else word += part.textContent;
      }
      return text + escapeText(word);
    }
    case "SUP": case "SUB": case "U": case "MARK": case "KBD":
      return "<" + tag.toLowerCase() + ">" + inner() + "</" + tag.toLowerCase() + ">";
    default: return inner();
  }
}

export function htmlToMarkdown(html) {
  return toMarkdown(sanitizeMarkup(html)).replace(/\n{3,}/g, "\n\n").trim();
}
