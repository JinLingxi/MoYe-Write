import { completionAt, expandSnippet, suggestionsFor } from "./latex.js";
import { svgForTex } from "./render.js";

function caretBox(editor, sourceLines, position) {
  const before = editor.value.slice(0, position);
  const rows = before.split("\n");
  const line = sourceLines.children[rows.length - 1];
  if (!line) return editor.getBoundingClientRect();
  let offset = rows.at(-1).length;
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (offset <= node.length) {
      const range = document.createRange();
      range.setStart(node, offset);
      range.collapse(true);
      const bounds = range.getBoundingClientRect();
      if (bounds.height) return bounds;
      break;
    }
    offset -= node.length;
  }
  return line.getBoundingClientRect();
}

function diff(before, after) {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = before.length, nextEnd = after.length;
  while (end > start && nextEnd > start && before[end - 1] === after[nextEnd - 1]) {
    end--;
    nextEnd--;
  }
  return { start, end, delta: nextEnd - end };
}

function inside(editor, field) {
  return editor.selectionStart >= field[0] && editor.selectionEnd <= field[1];
}

export function connectLatexEditor(editor, sourceLines, popup, edit, automatic) {
  let menu;
  let active = 0;
  let previous = editor.value;
  let internal = false;
  let composing = false;
  const sessions = [];
  const canvas = editor.parentElement;
  const list = popup.querySelector(".latex-options");

  function close() {
    popup.hidden = true;
    editor.removeAttribute("aria-activedescendant");
    menu = undefined;
  }

  function reposition() {
    if (!menu) return;
    const caret = caretBox(editor, sourceLines, menu.start);
    const bounds = canvas.getBoundingClientRect();
    if (!menu.context.force && (caret.bottom < bounds.top || caret.top > bounds.bottom)) {
      close();
      return;
    }
    const left = Math.min(Math.max(caret.left - bounds.left, 6), Math.max(6, bounds.width - popup.offsetWidth - 8));
    const below = caret.bottom - bounds.top + 5;
    const above = caret.top - bounds.top - popup.offsetHeight - 5;
    const top = below + popup.offsetHeight <= bounds.height - 8 || above < 6 ? below : above;
    popup.style.left = left + "px";
    popup.style.top = Math.max(6, Math.min(top, bounds.height - popup.offsetHeight - 6)) + "px";
  }

  function highlight() {
    [...list.children].forEach((button, index) => button.setAttribute("aria-selected", String(index === active)));
    const selected = list.children[active];
    if (selected) {
      editor.setAttribute("aria-activedescendant", selected.id);
      if (selected.offsetTop < list.scrollTop) list.scrollTop = selected.offsetTop;
      else if (selected.offsetTop + selected.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = selected.offsetTop + selected.offsetHeight - list.clientHeight;
      }
    }
  }

  function updateSnippets(change) {
    for (let level = 0; level < sessions.length; level++) {
      const session = sessions[level];
      const field = session.fields[session.current];
      if (change.start < field[0] || change.end > field[1]) {
        sessions.length = level;
        break;
      }
      field[1] += change.delta;
      for (const other of session.fields.slice(session.current + 1)) {
        other[0] += change.delta;
        other[1] += change.delta;
      }
      session.end += change.delta;
    }
  }

  function apply(start, end, template, firstValue = "", prefix = "", suffix = "") {
    close();
    const { text, fields } = expandSnippet(template, firstValue);
    const insert = prefix + text + suffix;
    const offsets = fields.map(([a, b]) => [a + prefix.length, b + prefix.length]);
    const selection = offsets[0] || [insert.length, insert.length];
    updateSnippets({ start, end, delta: insert.length - (end - start) });
    internal = true;
    edit(start, end, insert, ...selection);
    previous = editor.value;
    internal = false;
    if (offsets.length) {
      sessions.push({ fields: offsets.map(([a, b]) => [a + start, b + start]), current: 0, end: start + insert.length });
    }
  }

  function choose(index) {
    if (!menu) return;
    const { context, options } = menu;
    const option = options[index];
    if (!option) return;
    let template = option.template;
    if (context.existingArgument && /^\\[a-z]+$/i.test(option.name)) template = option.name;
    if (!context.math?.block) template = template.replace(/\n/g, " ");
    if (context.math && context.force && !context.query && /[A-Za-z]/.test(editor.value[context.end] || "") && /^\\[A-Za-z]+$/.test(template)) {
      template += " ";
    }
    apply(context.start, context.end, template, "", context.math ? "" : "\\(", context.math ? "" : "\\)");
  }

  function render(force = false) {
    const { selectionStart: start, selectionEnd: end } = editor;
    if (composing || (!force && start !== end)) {
      close();
      return false;
    }
    const context = completionAt(editor.value, start, force, end);
    const options = suggestionsFor(context);
    if (!options.length) {
      close();
      return false;
    }
    menu = { context, options, start, end };
    active = 0;
    const buttons = options.map((entry, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.tabIndex = -1;
      button.id = "latex-option-" + index;
      button.setAttribute("role", "option");
      const code = document.createElement("code");
      code.textContent = entry.name;
      const label = document.createElement("span");
      label.textContent = entry.label;
      const description = document.createElement("span");
      description.className = "latex-option-description";
      description.append(code, label);
      const sample = document.createElement("span");
      sample.className = "latex-option-preview";
      sample.setAttribute("aria-hidden", "true");
      button.append(description, sample);
      button.addEventListener("mousedown", (event) => event.preventDefault());
      button.addEventListener("click", () => choose(index));
      return button;
    });
    list.replaceChildren(...buttons);
    list.scrollTop = 0;
    popup.hidden = false;
    highlight();
    reposition();
    if (menu) requestAnimationFrame(showPreviews);
    return Boolean(menu);
  }

  function showPreviews() {
    if (!menu) return;
    menu.options.forEach((entry, index) => {
      const sample = list.children[index].lastElementChild;
      if (sample.childElementCount) return;
      const svg = svgForTex(entry.preview, entry.block);
      if (svg) {
        // MathJax positions inline SVG relative to a text baseline.
        svg.style.removeProperty("vertical-align");
        sample.append(svg);
      }
    });
  }

  window.MoyeMathReady?.then((ready) => { if (ready) showPreviews(); });

  function movePlaceholder(direction) {
    while (sessions.length) {
      const session = sessions.at(-1);
      if (!inside(editor, session.fields[session.current])) {
        sessions.pop();
        continue;
      }
      const next = session.current + direction;
      if (next < 0) {
        sessions.length = 0;
        return false;
      }
      if (next >= session.fields.length) {
        sessions.pop();
        editor.setSelectionRange(session.end, session.end);
      } else {
        session.current = next;
        editor.setSelectionRange(...session.fields[next]);
      }
      return true;
    }
    return false;
  }

  editor.addEventListener("input", (event) => {
    if (internal) return;
    if (sessions.length && editor.value !== previous) updateSnippets(diff(previous, editor.value));
    previous = editor.value;
    if (automatic() && !event.isComposing && !event.inputType?.startsWith("history")) render();
    else close();
  });
  editor.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229 || composing) return;
    let handled = true;
    if ((event.ctrlKey || event.metaKey) && event.code === "Space") handled = automatic() && render(true);
    else if (menu && event.key === "Escape") close();
    else if (menu && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      const shift = event.key === "ArrowDown" ? 1 : -1;
      active = (active + shift + menu.options.length) % menu.options.length;
      highlight();
    } else if (menu && (event.key === "Enter" || (event.key === "Tab" && !event.shiftKey))) choose(active);
    else if (!menu && event.key === "Tab" && !event.ctrlKey && !event.metaKey && !event.altKey) {
      handled = movePlaceholder(event.shiftKey ? -1 : 1);
    } else handled = false;
    if (handled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  editor.addEventListener("selectionchange", () => {
    if (menu && (editor.selectionStart !== menu.start || editor.selectionEnd !== menu.end)) close();
  });
  editor.addEventListener("compositionstart", () => {
    composing = true;
    close();
  });
  editor.addEventListener("compositionend", () => {
    composing = false;
    previous = editor.value;
    if (automatic()) render();
  });
  editor.addEventListener("blur", close);
  editor.addEventListener("scroll", reposition);
  window.addEventListener("resize", reposition);

  return {
    apply,
    close,
    reset(value = editor.value) {
      close();
      sessions.length = 0;
      previous = value;
    },
  };
}
