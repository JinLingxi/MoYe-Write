import { spreadsheetRows, tableMarkdown } from "./structure.js";

function element(tag, text = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function tableEditor(initial) {
  const rows = initial?.rows ?? [["", "", ""], ["", "", ""], ["", "", ""]];
  const alignments = initial?.alignments ?? [null, null, null];
  const originalWidth = alignments.length;
  const maxWidth = Math.max(24, originalWidth);
  const maxRows = Math.max(201, rows.length);
  const panel = element("section");
  panel.className = "table-editor";
  const tools = element("div");
  tools.className = "table-editor-tools";
  const instructions = element("p", "可粘贴 Excel 表格。Tab 横向移动，Enter 移到下一行。");
  instructions.className = "dialog-hint";
  const status = element("p");
  status.className = "dialog-hint";
  status.setAttribute("role", "status");
  const view = element("div");
  view.className = "table-editor-scroll";
  const table = element("table");
  table.setAttribute("aria-label", "表格单元格");
  const fallback = element("textarea");
  fallback.rows = 2;
  fallback.setAttribute("aria-label", "粘贴表格数据");
  fallback.placeholder = "从 Excel 或 Numbers 复制数据，粘贴到这里";
  const pasteLabel = element("details");
  pasteLabel.className = "table-editor-paste";
  pasteLabel.append(element("summary", "粘贴整张表格"), fallback);
  view.append(table);
  panel.append(tools, view, instructions, pasteLabel, status);
  let activeRow = 0, activeColumn = 0;
  let controls;

  function updateControls() {
    controls[0].disabled = rows.length >= maxRows;
    controls[1].disabled = alignments.length >= maxWidth;
    controls[2].disabled = activeRow === 0 || rows.length === 1;
    controls[3].disabled = alignments.length <= 1;
  }

  function addRows(count) {
    while (rows.length < count) rows.push(Array(alignments.length).fill(""));
  }

  function addColumns(count) {
    while (alignments.length < count) {
      alignments.push(null);
      for (const row of rows) row.push("");
    }
  }

  function focusCell(row, column) {
    table.querySelector(`[data-row="${row}"][data-column="${column}"]`)?.focus();
  }

  function paste(event, row, column, replace) {
    const contents = spreadsheetRows(event.clipboardData?.getData("text/plain") ?? "");
    if (!contents.length) return;
    event.preventDefault();
    const endRow = row + contents.length;
    const endColumn = column + contents.reduce((width, cells) => Math.max(width, cells.length), 0);
    if (endRow > maxRows || endColumn > maxWidth) {
      status.textContent = `本次可编辑 ${maxRows - 1} 个数据行、${maxWidth} 列，请分批粘贴。`;
      return;
    }
    if (replace) {
      rows.splice(0, rows.length);
      alignments.splice(endColumn);
    }
    addColumns(endColumn);
    addRows(endRow);
    contents.forEach((cells, i) => cells.forEach((value, j) => { rows[row + i][column + j] = value.replace(/\n/g, "<br>"); }));
    status.textContent = `已粘贴 ${contents.length} 行、${endColumn - column} 列。`;
    draw();
    focusCell(row, column);
  }

  function draw() {
    const header = element("thead");
    const alignmentRow = element("tr");
    alignmentRow.append(element("th", "对齐"));
    alignments.forEach((alignment, column) => {
      const select = element("select");
      select.setAttribute("aria-label", `第 ${column + 1} 列对齐`);
      for (const [value, label] of [["", "默认"], ["left", "左对齐"], ["center", "居中"], ["right", "右对齐"]]) {
        const option = element("option", label);
        option.value = value;
        select.append(option);
      }
      select.value = alignment ?? "";
      select.addEventListener("change", () => { alignments[column] = select.value; });
      select.addEventListener("focus", () => { activeColumn = column; updateControls(); });
      const cell = element("th");
      cell.append(select);
      alignmentRow.append(cell);
    });
    header.append(alignmentRow);
    const body = element("tbody");
    rows.forEach((cells, row) => {
      const line = element("tr");
      const label = element("th", row ? String(row) : "表头");
      label.scope = "row";
      line.append(label);
      cells.forEach((value, column) => {
        const cell = element("td");
        const input = element("input");
        input.type = "text";
        input.setAttribute("aria-label", (row ? `第 ${row} 行` : "表头") + ` 第 ${column + 1} 列`);
        input.dataset.row = row;
        input.dataset.column = column;
        input.value = value;
        if (!row) input.placeholder = "列 " + (column + 1);
        input.addEventListener("input", () => { rows[row][column] = input.value; });
        input.addEventListener("focus", () => { activeRow = row; activeColumn = column; updateControls(); });
        input.addEventListener("paste", (event) => paste(event, row, column, false));
        input.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey) return;
          event.preventDefault();
          const next = row + (event.shiftKey ? -1 : 1);
          if (next >= maxRows || next < 0) return;
          if (next === rows.length) { addRows(next + 1); draw(); }
          focusCell(next, column);
        });
        cell.append(input);
        line.append(cell);
      });
      body.append(line);
    });
    table.replaceChildren(header, body);
    updateControls();
  }

  controls = [
    ["加一行", () => { addRows(rows.length + 1); activeRow = rows.length - 1; }],
    ["加一列", () => { addColumns(alignments.length + 1); activeColumn = alignments.length - 1; }],
    ["删除当前行", () => { rows.splice(activeRow, 1); activeRow = Math.min(activeRow, rows.length - 1); }],
    ["删除当前列", () => {
      alignments.splice(activeColumn, 1);
      for (const row of rows) row.splice(activeColumn, 1);
      activeColumn = Math.min(activeColumn, alignments.length - 1);
    }],
  ].map(([label, action]) => {
    const button = element("button", label);
    button.type = "button";
    button.addEventListener("click", () => { action(); draw(); focusCell(activeRow, activeColumn); });
    tools.append(button);
    return button;
  });
  fallback.addEventListener("paste", (event) => paste(event, 0, 0, true));
  draw();
  return {
    panel,
    focus: () => focusCell(0, 0),
    markdown: () => tableMarkdown(rows.map((row, index) => index || initial ? row :
      row.map((value, column) => value || "列 " + (column + 1))), alignments),
  };
}
