import { readListStyle } from "./list-styles.js";

export function lineRange(source, start, end = start) {
  const first = start === 0 ? 0 : source.lastIndexOf("\n", start - 1) + 1;
  const last = source.indexOf("\n", Math.max(start, end - 1));
  return [first, last < 0 ? source.length : last];
}

const columnRules = { left: ":---", center: ":---:", right: "---:" };

export function tableMarkdown(rows, alignments) {
  const row = (cells) => "| " + cells.join(" | ") + " |";
  const clean = (cells) => cells.map((cell) => cell.trim().replace(/\r?\n/g, "<br>").replace(/\|/g, "\\|"));
  return [row(clean(rows[0])), row(alignments.map((align) => columnRules[align] ?? "---")),
    ...rows.slice(1).map((cells) => row(clean(cells)))].join("\n");
}

export function spreadsheetRows(text) {
  text = text.replace(/\r\n?/g, "\n");
  if (!/[\t\n]/.test(text.trim()) && !text.includes("\t")) return [];
  const rows = [[]];
  const quoted = /"((?:[^"]|"")*)"(?=[\t\n]|$)/y;
  let cell = "";
  for (let i = 0; i < text.length; i++) {
    const character = text[i];
    if (character === '"' && !cell) {
      quoted.lastIndex = i;
      const match = quoted.exec(text);
      if (match) { cell = match[1].replaceAll('""', '"'); i = quoted.lastIndex - 1; continue; }
    }
    if (character === "\t" || character === "\n") {
      rows.at(-1).push(cell);
      cell = "";
      if (character === "\n") rows.push([]);
    } else cell += character;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  else if (rows.length > 1) rows.pop();
  return rows;
}

const itemPattern = /^([ \t]*)([-+*]|\d{1,9}[.)])([ \t]+|$)(?:\[([ xX])\]([ \t]+|$))?(.*)$/;

function indentation(text) {
  let count = 0;
  for (const character of text) count += character === "\t" ? 4 - count % 4 : 1;
  return count;
}

function listItem(line) {
  const match = itemPattern.exec(line);
  if (!match) return null;
  const [, spaces, marker, gap, task, , content] = match;
  const indent = indentation(spaces);
  const ordered = /^\d/.test(marker);
  return { spaces, marker, task, content, indent, ordered, textStart: line.length - content.length,
    childIndent: indent + marker.length + Math.min(4, Math.max(1, indentation(gap))) };
}

function previousItem(source, start, eligible, after = -1) {
  while (start > 0) {
    const end = start - 1;
    start = end === 0 ? 0 : source.lastIndexOf("\n", end - 1) + 1;
    if (start <= after) break;
    const line = source.slice(start, end);
    const item = listItem(line);
    if (item && eligible(item)) return { ...item, offset: start };
    if (!item && line.trim() && !/^[ \t]+/.test(line)) break;
  }
  return null;
}

function nextMarker(item) {
  if (!item.ordered) return item.marker;
  return Math.min(999999999, Number.parseInt(item.marker, 10) + 1) + item.marker.at(-1);
}

export function listStyleAnchor(source, start, kind, container) {
  if (!container) return null;
  const [first] = lineRange(source, start);
  const lineEnd = source.indexOf("\n", first);
  const line = source.slice(first, lineEnd < 0 ? source.length : lineEnd);
  const item = listItem(line) ?? (line.trim() ? previousItem(source, first, () => true, container.start - 1) : null);
  if (!item || item.ordered !== (kind === "ordered")) return null;

  let earliest = item.offset ?? first;
  let boundary = earliest;
  while (boundary > container.start) {
    const [begin] = lineRange(source, boundary - 1);
    const above = source.slice(begin, boundary - 1);
    boundary = begin;
    if (!above.trim()) continue;
    const indent = indentation(/^[ \t]*/.exec(above)[0]);
    if (indent < item.indent || (indent === item.indent && readListStyle(above))) break;
    if (indent !== item.indent) continue;
    const sibling = listItem(above);
    if (!sibling) continue;
    if (sibling.ordered !== item.ordered || sibling.marker.at(-1) !== item.marker.at(-1)) break;
    earliest = begin;
  }

  const [commentStart] = earliest ? lineRange(source, earliest - 1) : [earliest];
  const comment = earliest ? readListStyle(source.slice(commentStart, earliest - 1)) : null;
  const matches = comment && indentation(comment[1]) === item.indent;
  return { start: matches ? commentStart : earliest, end: earliest,
    id: matches ? comment[2] : "", indent: item.spaces };
}

export function listFormatting(source, start, end, kind, keep = false) {
  const [first, last] = lineRange(source, start, end);
  const lines = source.slice(first, last).split("\n");
  const items = lines.map(listItem);
  const active = lines.flatMap((line, index) => line.trim() || lines.length === 1 ? [index] : []);
  const ordered = kind === "ordered";
  const task = kind === "task";
  const remove = !keep && active.length > 0 && active.every((index) => {
    const item = items[index];
    return item && item.ordered === ordered && (task ? item.task !== undefined : item.task === undefined);
  });
  const levels = [];
  const result = lines.map((line, index) => {
    if (!line.trim() && lines.length > 1) return line;
    const item = items[index];
    const indent = item?.indent ?? indentation(/^[ \t]*/.exec(line)[0]);
    while (levels.length && levels.at(-1).indent > indent) levels.pop();
    if (levels.at(-1)?.indent !== indent) {
      const parent = levels.at(-1);
      const previous = index === 0 && previousItem(source, first, (candidate) => candidate.indent <= indent);
      const number = previous?.ordered && previous.indent === indent ? Number.parseInt(nextMarker(previous), 10) :
        item?.ordered ? Number.parseInt(item.marker, 10) : 1;
      levels.push({ indent, next: number, adjusted: parent ? Math.max(0, indent + parent.delta) : indent, delta: 0 });
    }
    const level = levels.at(-1);
    const content = item?.content ?? line.trimStart();
    let prefix = " ".repeat(level.adjusted);
    if (!remove) {
      prefix += ordered ? Math.min(level.next++, 999999999) + ". " : "- ";
      if (task || item?.task !== undefined) prefix += "[" + (item?.task ?? " ") + "] ";
    }
    level.delta = (remove ? level.adjusted : listItem(prefix).childIndent) - (item?.childIndent ?? indent);
    return prefix + content;
  }).join("\n");
  return { start: first, end: last, text: result, selection: start === end ? [result.length, result.length] : [0, result.length] };
}

export function listKeyEdit(source, start, end, key, shift) {
  const [first, last] = lineRange(source, start, end);
  const line = source.slice(first, last);
  const item = listItem(line.split("\n")[0]);
  if (!item) return null;

  if (key === "Enter" && !shift && start === end) {
    if (start < first + item.textStart) return null;
    if (!item.content.trim()) {
      const parent = previousItem(source, first, (candidate) => candidate.childIndent <= item.indent);
      const text = parent ? parent.spaces + nextMarker(parent) + " " + (parent.task === undefined ? "" : "[ ] ") : "";
      return { start: first, end: last, text, selection: [text.length, text.length] };
    }
    const text = "\n" + item.spaces + nextMarker(item) + " " + (item.task === undefined ? "" : "[ ] ");
    return { start, end, text, selection: [text.length, text.length] };
  }

  if (key !== "Tab") return null;
  const neighbour = previousItem(source, first, (candidate) => shift
    ? candidate.indent < item.indent : candidate.indent <= item.indent);
  if ((!shift && neighbour?.indent !== item.indent) || (shift && !item.indent)) return null;
  const delta = shift ? (neighbour?.indent ?? 0) - item.indent : neighbour.childIndent - item.indent;
  const offset = (row) => indentation(/^[ \t]*/.exec(row)[0]);
  const rows = line.split("\n");
  if (rows.some((row) => row.trim() && offset(row) < item.indent)) return null;
  const adjusted = rows.map((row) => row.trim() ? " ".repeat(Math.max(0, offset(row) + delta)) + row.trimStart() : row);
  if (rows.length === 1 && item.ordered) {
    const indent = item.indent + delta;
    const sibling = shift ? (neighbour?.ordered ? neighbour : null) :
      previousItem(source, first, (candidate) => candidate.ordered && candidate.indent === indent, neighbour.offset);
    const marker = sibling ? nextMarker(sibling) : "1" + item.marker.at(-1);
    adjusted[0] = " ".repeat(indent) + marker + line.slice(item.spaces.length + item.marker.length);
  }
  const nextStart = Math.max(0, start - first + (start > first ? adjusted[0].length - rows[0].length : 0));
  const text = adjusted.join("\n");
  const nextEnd = end - first + text.length - line.length;
  return { start: first, end: last, text, selection: [nextStart, nextEnd] };
}
