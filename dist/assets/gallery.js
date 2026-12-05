import { buildArticle, parseDraft } from "./render.js";
import { themes, themeGroups, getTheme } from "./themes.js";

const excerpt =
  "## 光的颜色\n\n### 观察与记录\n\n> 一束白光，藏着**不同的颜色**。\n\n| 颜色 | 波长 |\n| --- | --- |\n| 红光 | 约 650 nm |";
const example =
  "# 光谱笔记\n\n" +
  excerpt +
  "\n\n#### 波长与频率\n\n在真空中，光速、波长和频率满足 $c=\\lambda f$。\n\n- 观察光谱\n- 记录数据\n\n使用 `c / f` 计算波长。";

function element(tag, cls, text = "") {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}

function button(text, action, cls = "") {
  const b = element("button", cls, text);
  b.type = "button";
  b.addEventListener("click", action);
  return b;
}

function pressed(node, selected) {
  node.setAttribute("aria-pressed", String(selected));
}

export function articleColors(palettes, original, current, onChange) {
  const colors = element("div", "article-colors");
  colors.setAttribute("role", "group");
  colors.setAttribute("aria-label", "文章主题色");
  function select(hex) {
    for (const swatch of colors.querySelectorAll("button")) pressed(swatch, swatch.value === hex);
    onChange(hex);
  }
  const reset = button("原色", () => select(original), "original-color");
  reset.value = original;
  pressed(reset, current === original);
  colors.append(reset);
  for (const [key, name] of Object.entries(palettes)) {
    const swatch = button("", () => select(swatch.value), "article-color");
    swatch.dataset.swatch = key;
    swatch.title = name;
    swatch.setAttribute("aria-label", name);
    // The interface picker and article picker share the same color definitions.
    const reference = document.querySelector('#palette-menu [data-swatch="' + key + '"]');
    swatch.value = getComputedStyle(reference).getPropertyValue("--swatch").trim();
    pressed(swatch, current === swatch.value);
    colors.append(swatch);
  }
  return colors;
}

export function showGallery({ settings, palettes, changeSettings, saveFavorites, importTheme, draft, imageURLs }) {
  const galleryPlatform = settings.platform === "bilibili" ? "bilibili" : "wechat";
  const destination = galleryPlatform === "wechat" ? "公众号" : "B 站图文";
  const modal = document.querySelector("#theme-menu");
  const trigger = document.querySelector("#theme-button");
  if (modal.open) return;
  const choices = new Map([
    ...Object.entries(themes).filter(([, t]) => t.design),
    ...themeGroups.flatMap(([group]) => Object.entries(themes).filter(([, t]) => t.group === group)),
    ...settings.customThemes.map((t) => [t.id, t]),
  ]);
  const favorites = new Set(
    (Array.isArray(settings.themeFavorites) ? settings.themeFavorites : []).filter((key) => choices.has(key)),
  );
  const list = element("div", "gallery-list");
  const header = element("header", "gallery-head");
  const search = element("input", "gallery-search");
  search.type = "search";
  search.placeholder = "搜索主题";
  search.setAttribute("aria-label", "搜索主题");
  const close = () => modal.close();
  function iconButton(icon, label, action) {
    const b = button("", action, "gallery-icon");
    b.title = label;
    b.setAttribute("aria-label", label);
    b.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + icon + '"/></svg>';
    return b;
  }
  header.append(
    element("h2", "", "主题预设"),
    button("当前主题调色", () => preview(settings.theme)),
    search,
    button("导入 CSS / JSON", () => {
      close();
      importTheme();
    }),
    iconButton("close", "关闭主题预设", close),
  );
  const filters = element("nav", "gallery-filters");
  filters.setAttribute("aria-label", "筛选主题");
  const grid = element("div", "preset-grid");
  const count = element("span", "gallery-count");
  const scroller = element("div", "gallery-scroll");
  scroller.append(grid);
  list.append(header, filters, scroller);
  modal.replaceChildren(list);
  const cardDraft = parseDraft(excerpt);
  let category = "all";
  const resize = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      if (target.offsetHeight)
        target.style.setProperty(
          "--scale",
          Math.min(0.78, target.parentElement.clientHeight / target.offsetHeight),
        );
    }
  });
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !target.isConnected || target.firstChild) continue;
        const config = options(target.dataset.key);
        const { section } = buildArticle(cardDraft, config, galleryPlatform);
        target.append(section);
        resize.observe(target);
        observer.unobserve(target);
      }
    },
    { root: scroller, rootMargin: "180px" },
  );
  function options(key) {
    if (key === settings.theme) return { ...settings };
    const choice = choices.get(key);
    return {
      ...settings,
      theme: key,
      themeCSS: "",
      font: choice.base ? choice.font : "",
      accent: settings.themeColors?.[key] ?? (choice.base ? choice.accent : ""),
      fontSize: choice.fontSize || choice.bodySize || 16,
      lineHeight: choice.lineHeight || (choice.design === "lemon" ? 1.75 : choice.design ? 1.8 : 1.82),
    };
  }
  function apply(config) {
    const { theme, accent, font, fontSize, lineHeight, themeCSS } = config;
    changeSettings({
      theme,
      accent,
      font,
      fontSize,
      lineHeight,
      themeCSS,
      platform: galleryPlatform,
      themeColors: { ...settings.themeColors, [settings.theme]: settings.accent, [theme]: accent },
    });
    close();
  }
  function favoriteButton(key) {
    const label = "收藏 " + choices.get(key).name;
    const star = iconButton("star", label, () => {
      if (favorites.has(key)) favorites.delete(key);
      else favorites.add(key);
      saveFavorites([...favorites]);
      pressed(star, favorites.has(key));
      star.title = favorites.has(key) ? "取消" + label : label;
      if (category === "favorites") {
        const scroll = scroller.scrollTop;
        renderCards();
        scroller.scrollTop = scroll;
      }
    });
    star.classList.add("favorite");
    pressed(star, favorites.has(key));
    if (favorites.has(key)) star.title = "取消" + label;
    return star;
  }
  function renderCards() {
    observer.disconnect();
    resize.disconnect();
    grid.replaceChildren();
    const term = search.value.trim().toLowerCase();
    for (const [key, item] of choices) {
      if (category === "favorites" && !favorites.has(key)) continue;
      if (!["all", "favorites"].includes(category) && (item.group || "custom") !== category) continue;
      if (!item.name.toLowerCase().includes(term)) continue;
      const card = element("div", "preset-card");
      card.dataset.theme = key;
      const current = key === settings.theme;
      card.classList.toggle("selected", current);
      const thumb = element("div", "preset-thumb");
      thumb.setAttribute("aria-hidden", "true");
      thumb.addEventListener("click", () => preview(key));
      const sample = element("div", "preset-sample");
      sample.inert = true;
      sample.dataset.key = key;
      thumb.style.backgroundColor = galleryPlatform === "bilibili" ? "#fff" : getTheme(options(key)).paper;
      thumb.append(sample);
      observer.observe(sample);
      const footer = element("div", "preset-actions");
      const name = element("strong", "preset-name", item.name);
      name.title = item.name;
      const use = button(
        current && settings.platform === galleryPlatform ? "在用" : "使用",
        () => apply(options(key)),
        "preset-use",
      );
      use.setAttribute("aria-label", "使用 " + item.name);
      use.title = "应用到" + destination;
      pressed(use, current && settings.platform === galleryPlatform);
      footer.append(
        name,
        favoriteButton(key),
        iconButton("eye", "预览 " + item.name, () => preview(key)),
        use,
      );
      card.append(thumb, footer);
      grid.append(card);
    }
    count.textContent = grid.childElementCount + " 款";
    if (!grid.childElementCount)
      grid.append(
        element(
          "p",
          "gallery-empty",
          term
            ? "没有匹配的主题"
            : category === "favorites"
              ? "点主题卡片上的星标即可收藏。"
              : "在「自定义」中命名并保存主题，或导入 CSS / JSON。",
        ),
      );
    scroller.scrollTop = 0;
  }
  let back;
  function preview(key) {
    const returnFocus = document.activeElement;
    const top = scroller.scrollTop;
    list.hidden = true;
    const config = options(key);
    const theme = getTheme(config);
    const details = element("div", "gallery-detail");
    back = () => {
      details.remove();
      list.hidden = false;
      scroller.scrollTop = top;
      returnFocus?.focus({ preventScroll: true });
      back = null;
    };
    const head = element("header", "gallery-head");
    const prev = button("‹ 返回", back);
    head.append(prev, element("h2", "", theme.name));
    if (theme.reference) {
      const source = element("a", "reference-link", "墨滴原例 ↗");
      source.href = "https://www.mdnice.com/writing/" + theme.reference;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      head.append(source);
    }
    head.append(
      button("用于" + destination, () => apply(config), "gallery-primary"),
      iconButton("close", "关闭主题预设", close),
    );
    const panel = element("div", "gallery-options");
    const reader = element("div", "gallery-reader");
    const article = element("article", "gallery-article");
    article.style.backgroundColor = theme.paper;
    reader.append(article);
    // Isolate preview anchors, imported styles and document IDs from the editor.
    const doc = article.attachShadow({ mode: "open" });
    doc.addEventListener("click", (e) => {
      if (e.target.closest("a")) e.preventDefault();
    });
    const demo = parseDraft(example);
    const user = draft.trim() ? parseDraft(draft) : null;
    let active = user || demo;
    const tabs = element("div", "gallery-modes");
    const userTab = button("当前文稿", () => draw(user));
    const demoTab = button("示例", () => draw(demo));
    userTab.disabled = !user;
    tabs.append(userTab, demoTab);
    function draw(next = active) {
      if (active !== next) reader.scrollTop = 0;
      active = next;
      pressed(userTab, active === user);
      pressed(demoTab, active === demo);
      doc.replaceChildren(buildArticle(active, config, galleryPlatform, "preview", imageURLs).section);
    }
    const original = choices.get(key).accent || theme.accent;
    const custom = element("input", "gallery-color-input");
    custom.type = "color";
    custom.value = theme.accent;
    custom.title = "自选颜色";
    custom.setAttribute("aria-label", "自选颜色");
    const swatches = articleColors(palettes, original, theme.accent, (hex) => {
      config.accent = hex;
      custom.value = hex;
      draw();
    });
    custom.onchange = () => {
      config.accent = custom.value;
      for (const b of swatches.querySelectorAll("button")) pressed(b, b.value === custom.value);
      draw();
    };
    swatches.append(custom);
    panel.append(tabs, swatches);
    details.append(head, panel, reader);
    modal.append(details);
    draw();
    prev.focus();
  }
  for (const [key, label] of [
    ["all", "全部"],
    ["favorites", "收藏"],
    ["mdnice", "墨滴"],
    ...themeGroups,
    ["custom", "我的"],
  ]) {
    const filter = button(label, () => {
      category = key;
      for (const option of filters.querySelectorAll("button")) pressed(option, option === filter);
      renderCards();
    });
    pressed(filter, category === key);
    filters.append(filter);
  }
  filters.append(count);
  search.oninput = renderCards;
  modal.oncancel = (e) => {
    if (back) {
      e.preventDefault();
      back();
    }
  };
  modal.onclose = () => {
    observer.disconnect();
    resize.disconnect();
    trigger.setAttribute("aria-expanded", "false");
    modal.replaceChildren();
    modal.oncancel = modal.onclose = null;
  };
  trigger.setAttribute("aria-expanded", "true");
  modal.showModal();
  renderCards();
}
