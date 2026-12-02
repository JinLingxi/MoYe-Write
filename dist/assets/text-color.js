import { latexContextAt } from "./latex.js";

const styledSpan = /<span style="([^"\n]+)">((?:(?!<\/?span\b)[\s\S])*)<\/span>/gi;

export const textColors = [
  ["墨黑", "#242433"], ["石灰", "#596174"], ["深棕", "#77492d"], ["琥珀", "#925000"],
  ["朱红", "#b32832"], ["玫红", "#b32868"], ["葡萄紫", "#6f3ab3"], ["靛蓝", "#3d509c"],
  ["钴蓝", "#175cbb"], ["深青", "#08757b"], ["翠绿", "#13734b"], ["橄榄", "#616a23"],
];

export const highlightColors = [
  ["荧光黄", "#fff39a"], ["柠檬黄", "#f6efbd"], ["蜜桃橙", "#ffd6a5"], ["亮珊瑚", "#ffc6c7"],
  ["桃粉", "#ffcce6"], ["丁香紫", "#e8d6ff"], ["冰蓝", "#c8e7ff"], ["湖水蓝", "#bbf0f0"],
  ["薄荷绿", "#c6f6d2"], ["青柠绿", "#e1f4ab"], ["燕麦米", "#fae5ca"], ["浅雾灰", "#e5e9f2"],
];

export const underlineStyles = [
  ["solid", "单线"], ["double", "双线"], ["dashed", "虚线"], ["dotted", "点线"], ["wavy", "波浪线"],
];
const underlineModes = new Set(underlineStyles.map(([style]) => style));

export function normalizeColor(value) {
  const hex = value.trim().replace(/^#/, "").toLowerCase();
  if (/^[a-f\d]{3}$/.test(hex)) return "#" + [...hex].map((digit) => digit + digit).join("");
  return /^[a-f\d]{6}$/.test(hex) ? "#" + hex : "";
}

function readStyles(declarations) {
  const styles = {};
  for (const declaration of declarations.split(";").filter((value) => value.trim())) {
    const [property, value, extra] = declaration.split(":").map((part) => part.trim().toLowerCase());
    if (extra !== undefined) return null;
    if (["color", "background-color", "text-decoration-color"].includes(property) && value && /^#[a-f\d]{6}$/.test(value)) {
      styles[property] = value;
    } else if (property === "text-decoration" && /^underline(?:\s+[a-z]+)?$/.test(value || "")) {
      const mode = value.split(/\s+/)[1] || "solid";
      if (!underlineModes.has(mode)) return null;
      styles.underline = mode;
    } else return null;
  }
  return styles["text-decoration-color"] && !styles.underline ? null : styles;
}

function styleRuns(source) {
  return [...source.matchAll(styledSpan)].flatMap((match) => {
    const styles = readStyles(match[1]);
    if (!styles) return [];
    const start = match.index, end = start + match[0].length;
    const innerStart = start + match[0].indexOf(">") + 1;
    return [{ start, end, innerStart, innerEnd: end - 7, styles }];
  });
}

export function textStylesAt(source, from, to) {
  const run = styleRuns(source).find((run) =>
    (from >= run.innerStart && to <= run.innerEnd) || (from === run.start && to === run.end));
  return run?.styles ?? {};
}

function withStyle(existing, property, value) {
  const styles = { ...existing, [property]: value };
  if (property === "text-decoration-color" && value) styles.underline ||= "solid";
  if (property === "underline" && !value) delete styles["text-decoration-color"];
  return styles;
}

function wrap(text, styles) {
  const declarations = [];
  if (styles.color) declarations.push("color:" + styles.color);
  if (styles["background-color"]) declarations.push("background-color:" + styles["background-color"]);
  if (styles.underline) {
    declarations.push("text-decoration:underline " + styles.underline);
    if (styles["text-decoration-color"]) declarations.push("text-decoration-color:" + styles["text-decoration-color"]);
  }
  return declarations.length && text ? '<span style="' + declarations.join(";") + '">' + text + "</span>" : text;
}

function markupPrefix(line) {
  const marker = /^([\t ]*(?:>[ \t]*)*(?:(?:#{1,6}|[-+*]|\d+[.)])[ \t]+)?(?:\[[ xX]\][ \t]+)?)/.exec(line)[0];
  return marker;
}

export function textStyleEdit(source, from, to, property, value) {
  const normalized = property === "underline" ? (underlineModes.has(value) ? value : "") : normalizeColor(value);
  if (value && !normalized) return null;
  const styles = withStyle({}, property, normalized);
  const runs = styleRuns(source);

  if (from === to) {
    const active = runs.find((run) => from >= run.innerStart && from <= run.innerEnd);
    if (active) {
      from = active.innerStart;
      to = active.innerEnd;
    } else if (normalized) {
      const text = wrap("文字", styles);
      const offset = text.indexOf(">");
      return { start: from, end: from, text, selection: [offset + 1, offset + 3] };
    } else return null;
  }

  const touched = runs.filter((run) => from < run.end && to > run.start);
  const start = Math.min(from, touched[0]?.start ?? from);
  const end = Math.max(to, touched.at(-1)?.end ?? to);
  if (!normalized && !touched.length) return null;

  let out = "";
  let first = null;
  let last = null;
  function appendStyled(text, applied) {
    if (!text) return;
    const output = wrap(text, applied);
    const prefix = output === text ? 0 : output.indexOf(">") + 1;
    first ??= out.length + prefix;
    last = out.length + prefix + text.length;
    out += output;
  }

  function appendSelection(text, index) {
    const rows = text.split("\n");
    for (let row = 0; row < rows.length; row++) {
      if (row) {
        out += "\n";
        index++;
      }
      const line = rows[row];
      if (/^\s*(?:[-*_]\s*){3,}$/.test(line) || /^\s*(?:<!--|`{3,}|~{3,}|\$\$|\\\[|\\\])/.test(line) ||
          (line.trim() && latexContextAt(source, index)?.block)) {
        out += line;
      } else {
        const atLineStart = index === 0 || source[index - 1] === "\n";
        const prefix = atLineStart ? markupPrefix(line) : /^\s*/.exec(line)[0];
        const visible = line.slice(prefix.length).trimEnd();
        out += prefix;
        appendStyled(visible, styles);
        out += line.slice(prefix.length + visible.length);
      }
      index += line.length;
    }
  }

  let cursor = start;
  for (const run of touched) {
    if (cursor < run.start) appendSelection(source.slice(cursor, run.start), cursor);
    const selectedStart = Math.max(from, run.innerStart);
    const selectedEnd = Math.min(to, run.innerEnd);
    if (selectedEnd <= selectedStart) {
      out += source.slice(run.start, run.end);
    } else {
      const selected = source.slice(selectedStart, selectedEnd);
      const combined = withStyle(run.styles, property, normalized);
      if ((run.styles[property] || "") === normalized) {
        const offset = out.length + selectedStart - run.start;
        first ??= offset;
        last = offset + selected.length;
        out += source.slice(run.start, run.end);
      } else {
        out += wrap(source.slice(run.innerStart, selectedStart), run.styles);
        appendStyled(selected, combined);
        out += wrap(source.slice(selectedEnd, run.innerEnd), run.styles);
      }
    }
    cursor = run.end;
  }
  if (cursor < end) appendSelection(source.slice(cursor, end), cursor);
  if (out === source.slice(start, end)) return null;
  return { start, end, text: out, selection: [first ?? 0, last ?? out.length] };
}
