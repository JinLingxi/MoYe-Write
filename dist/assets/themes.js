import { safeDeclaration } from "./syntax.js";

import { articlePresets } from "./mdnice.js";

export const themes = {
  ...articlePresets,
  wisteria: { name: "紫藤", group: "clear", accent: "#7950b4", ink: "#282237", paper: "#fffdfa", heading: "bar" },
  pine: { name: "松针", group: "clear", accent: "#27745d", ink: "#263730", paper: "#fcfefa", heading: "wash" },
  tide: { name: "海盐", group: "clear", accent: "#315ca8", ink: "#26344a", paper: "#fdfdff", heading: "underline" },
  ink: { name: "素纸", group: "paper", accent: "#584f4a", ink: "#2a2623", paper: "#fffdfa", heading: "minimal" },
  ledger: { name: "讲义", group: "study", accent: "#354d79", ink: "#232f44", paper: "#ffffff", heading: "rule", font: "serif" },
  ceramics: { name: "暖陶", group: "feature", accent: "#a0452d", ink: "#392921", paper: "#fffbf5", heading: "wash" },
  book: { name: "书页", group: "paper", accent: "#74623d", ink: "#302824", paper: "#fcf5e9", heading: "minimal", font: "serif" },
  rose: { name: "枝玫", group: "feature", accent: "#9b3d68", ink: "#382635", paper: "#fff9fc", heading: "underline" },
  citrus: { name: "柚皮", group: "feature", accent: "#785814", ink: "#352c1b", paper: "#fffdf5", heading: "wash" },
  peacock: { name: "孔雀", group: "clear", accent: "#187381", ink: "#153540", paper: "#f5fcfc", heading: "rule" },
  charcoal: { name: "岩墨", group: "study", accent: "#505a6d", ink: "#2b3446", paper: "#f8fafc", heading: "bar" },
  carmine: { name: "朱砂", group: "paper", accent: "#a22c35", ink: "#352727", paper: "#fffaf9", heading: "underline", font: "serif" },
  glacier: { name: "冰川", group: "clear", accent: "#176781", ink: "#203840", paper: "#f8fcff", heading: "dash" },
  celadon: { name: "青瓷", group: "clear", accent: "#3b7058", ink: "#293b33", paper: "#f6fbf7", heading: "pill" },
  paperwhite: { name: "留白", group: "paper", accent: "#333e4b", ink: "#25282d", paper: "#ffffff", heading: "center", font: "serif" },
  letterpress: { name: "活字", group: "paper", accent: "#784c32", ink: "#3a2c26", paper: "#fff8ee", heading: "frame", font: "serif" },
  plum: { name: "紫檀", group: "paper", accent: "#703851", ink: "#372832", paper: "#fcf8fa", heading: "center", font: "serif" },
  proof: { name: "演算", group: "study", accent: "#294c93", ink: "#242f48", paper: "#fafdff", heading: "frame" },
  grid: { name: "蓝图", group: "study", accent: "#1a5278", ink: "#233447", paper: "#f4f8fc", heading: "flag" },
  research: { name: "研读", group: "study", accent: "#425c45", ink: "#2b362e", paper: "#fdfef9", heading: "dash", font: "serif" },
  slate: { name: "铅笔", group: "study", accent: "#4f5561", ink: "#2a2d36", paper: "#fbfbfd", heading: "minimal" },
  sunrise: { name: "曙光", group: "feature", accent: "#9a4217", ink: "#403125", paper: "#fff9f1", heading: "flag" },
  lilac: { name: "雾紫", group: "feature", accent: "#673b96", ink: "#372b43", paper: "#fcf9ff", heading: "pill" },
  crimson: { name: "红笺", group: "feature", accent: "#95294c", ink: "#3f2c36", paper: "#fff9fb", heading: "frame", font: "serif" },
};

export const themeGroups = [["clear", "清爽"], ["study", "学术"], ["paper", "书刊"], ["feature", "专栏"]];

export const codeThemes = {
  "moye-dark": { name: "墨夜", bg: "#252033", fg: "#f2eafa", keyword: "#d9b4ff", string: "#a8ddb3", number: "#ffcb9f", comment: "#b0a2bf", nameColor: "#a8caff" },
  "github-light": { name: "GitHub 亮色", bg: "#f6f8fa", fg: "#24292f", keyword: "#a52135", string: "#0a4866", number: "#005bb3", comment: "#606b75", nameColor: "#6240a4" },
  wechat: { name: "微信代码", bg: "#f3f4f4", fg: "#292d32", keyword: "#8d277d", string: "#2a6e30", number: "#aa4720", comment: "#5c6665", nameColor: "#234d9c", lines: true },
  "one-dark": { name: "Atom One Dark", bg: "#282c34", fg: "#e2e5eb", keyword: "#d497dc", string: "#a6ce8c", number: "#efbc89", comment: "#a1a9b5", nameColor: "#6fbeff" },
  monokai: { name: "Monokai", bg: "#272822", fg: "#f8f8f2", keyword: "#ff689c", string: "#efdc81", number: "#b9a6ff", comment: "#b5ad96", nameColor: "#b4e965" },
  solarized: { name: "Solarized", bg: "#fdf6e3", fg: "#354c53", keyword: "#94386c", string: "#276e68", number: "#a04d1a", comment: "#67797a", nameColor: "#385e00" },
  "night-owl": { name: "Night Owl", bg: "#011627", fg: "#d6deeb", keyword: "#caa6fa", string: "#a6df8a", number: "#f3c18a", comment: "#97abc7", nameColor: "#83c6fa" },
};

export const sansFont = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
export const serifFont = '"Noto Serif CJK SC","Songti SC",SimSun,Georgia,serif';
const codeFont = 'Consolas,"SFMono-Regular",Menlo,monospace';

export function getTheme(settings) {
  const custom = settings.customThemes?.find((theme) => theme.id === settings.theme);
  const base = themes[custom?.base ?? settings.theme] ?? themes.wisteria;
  return {
    ...base,
    name: custom?.name || base.name,
    accent: /^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent.toLowerCase() : base.accent,
    font: settings.font === "serif" || (!settings.font && base.font) ? serifFont : sansFont,
    size: settings.fontSize || 16,
    spacing: settings.lineHeight || 1.82,
    css: custom?.css || settings.themeCSS || "",
  };
}

function styleCodeTokens(code, palette) {
  const language = [...code.classList].find((name) => name.startsWith("language-"))?.slice(9).toLowerCase();
  const highlight = globalThis.hljs;
  if (language && highlight?.getLanguage(language)) {
    code.innerHTML = highlight.highlight(code.textContent, { language, ignoreIllegals: true }).value;
  }
  for (const node of code.querySelectorAll("[class]")) {
    const token = node.className;
    if (/comment|quote/.test(token)) node.style.color = palette.comment;
    else if (/number|literal|symbol/.test(token)) node.style.color = palette.number;
    else if (/string|regexp|addition/.test(token)) node.style.color = palette.string;
    else if (/title|attr|variable|selector/.test(token)) node.style.color = palette.nameColor;
    else node.style.color = palette.keyword;
  }
}

export function styleCodeBlocks(section, settings, platform) {
  const chosen = codeThemes[settings.codeTheme] ?? codeThemes["moye-dark"];
  const palette = platform === "zhihu" ? codeThemes["github-light"] : chosen;
  for (const pre of section.querySelectorAll("pre")) {
    const code = pre.querySelector(":scope > code");
    if (!code) continue;
    const wrap = settings.codeWrap !== false && !palette.lines;
    const lineCount = code.textContent.replace(/\n$/, "").split("\n").length;
    Object.assign(pre.style, {
      margin: ".95em 0", padding: ".85em .95em", maxWidth: "100%", overflow: "auto",
      backgroundColor: palette.bg, color: palette.fg, borderRadius: "7px", fontSize: "13px",
      lineHeight: "1.65", whiteSpace: wrap ? "pre-wrap" : "pre", wordBreak: wrap ? "break-word" : "normal",
      tabSize: "4", fontFamily: codeFont,
    });
    Object.assign(code.style, { fontFamily: codeFont, fontSize: "inherit", whiteSpace: "inherit", color: "inherit" });
    if (platform !== "zhihu") styleCodeTokens(code, palette);
    if (palette.lines || (settings.macCode && platform !== "zhihu")) {
      const frame = section.ownerDocument.createElement("section");
      Object.assign(frame.style, { margin: "1em 0", backgroundColor: palette.bg, overflow: "auto", borderRadius: "7px" });
      pre.before(frame);
      if (settings.macCode && !palette.lines) {
        const rail = section.ownerDocument.createElement("div");
        rail.style.padding = "10px 12px 0";
        for (const color of ["#ff6f69", "#f4bb43", "#50c879"]) {
          const dot = section.ownerDocument.createElement("span");
          Object.assign(dot.style, { display: "inline-block", borderRadius: "50%", backgroundColor: color, height: "9px", width: "9px", marginRight: "5px" });
          rail.append(dot);
        }
        frame.append(rail);
      }
      pre.style.margin = "0";
      if (palette.lines) {
        const row = section.ownerDocument.createElement("div");
        row.style.display = "flex";
        const numbers = section.ownerDocument.createElement("span");
        numbers.setAttribute("aria-hidden", "true");
        numbers.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
        Object.assign(numbers.style, { padding: ".85em .55em", whiteSpace: "pre", textAlign: "right", fontFamily: codeFont, fontSize: "13px", lineHeight: "1.65", color: palette.comment, borderRight: "1px solid #dedede" });
        row.append(numbers, pre);
        frame.append(row);
      } else frame.append(pre);
    }
  }
}

function matching(section, selector) {
  try {
    return [...(section.matches(selector) ? [section] : []), ...section.querySelectorAll(selector)];
  } catch {
    return [];
  }
}

function plainContent(value) {
  const text = value.trim();
  return /^(["'])(.*?)\1$/.exec(text)?.[2] ?? "";
}

export function prepareCustomTheme(section, rules) {
  if (!rules || !globalThis.CSSStyleSheet) return;
  let sheet;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(rules.replace(/@import\b[^;]*;/gi, ""));
  } catch {
    return;
  }
  section.id = "nice";
  section.classList.add("nice");
  for (const node of section.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    const prefix = section.ownerDocument.createElement("span");
    const content = section.ownerDocument.createElement("span");
    const suffix = section.ownerDocument.createElement("span");
    prefix.className = "prefix";
    suffix.className = "suffix";
    content.className = "content";
    if (node.querySelector(":scope > .content")) {
      node.prepend(prefix);
      node.append(suffix);
    } else {
      content.append(...node.childNodes);
      node.append(prefix, content, suffix);
    }
  }
  for (const rule of sheet.cssRules) {
    if (!rule.selectorText || !rule.style) continue;
    for (const selector of rule.selectorText.split(",")) {
      const pseudo = /::?(before|after)$/.exec(selector);
      for (const node of matching(section, pseudo ? selector.slice(0, pseudo.index).trim() : selector.trim())) {
        let target = node;
        if (pseudo) {
          const text = plainContent(rule.style.getPropertyValue("content"));
          if (!text && !/^["']{2}$/.test(rule.style.getPropertyValue("content").trim())) continue;
          target = section.ownerDocument.createElement("span");
          target.textContent = text;
          if (pseudo[1] === "before") node.prepend(target);
          else node.append(target);
        }
        for (const name of Array.from(rule.style)) {
          const value = rule.style.getPropertyValue(name);
          if (safeDeclaration(name, value)) target.style.setProperty(name, value, rule.style.getPropertyPriority(name));
        }
      }
    }
  }
}
