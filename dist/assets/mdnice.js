// Local interpretations of the public theme articles. The IDs link back to each reference.
const references = [
  ["echo", "重影", "#ff4f79", "#151515", 15, 0, "15ae25bec1c14c9cb92a8e1c882e342e"],
  ["gold", "Pornhub黄", "#f48a00", "#141414", 16, 0, "00d9eceb6ef74a2d84a995f795a57742"],
  ["cupid", "丘比特忙", "#827fc4", "#181818", 15, 0, "fe40302d1f254c20ab4655f35d75201f"],
  ["singular", "奇点", "#3e4ca3", "#171717", 15, 0.06, "2305da6794a8415ba93843f4f4a3bbd5"],
  ["lake", "雁栖湖", "#2584b5", "#151515", 16, 0, "2e2c93c712964be29d88b01a13447654"],
  ["lemon", "PM维他命柠檬黄", "#e78e34", "#262626", 16, 0.1, "f1d64141edfc407a9b144a6f713d696f"],
  ["orange", "橙心", "#ef7060", "#131313", 16, 0, "2a03196c5a654c60ab286b8966a98fd7"],
  ["purple", "姹紫", "#773098", "#5a5a5a", 15, 0.02, "81049836197d4666b5396e22451837f0"],
  ["mint", "嫩青", "#47c1a8", "#595959", 16, 0, "f74434ef5618403e8825f464bc47284d"],
  ["leaf", "绿意", "#35b378", "#595959", 15, 0.04, "f227099510d54882a5f872a9a1ce7900"],
  ["scarlet", "红绯", "#f83929", "#353535", 16, 0.04, "106386a09b6a474cbdde586420f23f27"],
  ["azure", "蓝莹", "#5c9dff", "#151515", 16, 0, "8d877ef9bdbe452a9f779e919aef2d7b"],
  ["orchid", "兰青", "#009688", "#141414", 16, 0, "1bd7de291ea14f9d890698e6f7030bf7"],
  ["sun", "山吹", "#ffb11b", "#3a3a3a", 16, 0, "4cf91d81def645d5981e2938caca2104"],
  ["peak", "前端之巅同款", "#3c70c6", "#4a4a4a", 16, 0.02, "7c4ebc4b7761493ca8e2a6b048bbeb08"],
  ["geek", "极客黑", "#212122", "#141414", 15, 0, "403fa6efbcdd46bb9827d5802b3d9906"],
  ["rose", "蔷薇紫", "#dec6fb", "#595959", 14, 0.02, "2fa4f1581f6c45adb62aec71b8973d53"],
  ["koala", "萌绿", "#48b378", "#3f3f3f", 16, 0.02, "5337a71d499f4f1c9d21f95432397603"],
  ["stack", "全栈蓝", "#40b8fa", "#2b2b2b", 14, 0.02, "633391e3fb264962bb886824dc24ff6c"],
  ["black", "极简黑", "#111111", "#111111", 14, 0, "02b9aef123d5424d90904225433dd8f1"],
  ["duo", "橙蓝风", "#e7642b", "#424b5d", 16, 0.04, "0c0bcaa501f84712ab5c59103e405ce7"],
  ["pink", "萌粉", "#fa8b73", "#121212", 16, 0, "80e68ef58c724b7bac4ecca200345c34"],
  ["obsidian", "Obsidian", "#a0f9b0", "#131313", 17, 0, "3007da57f8ce4152b70b7e40cd246f60"],
  ["vivid", "灵动蓝", "#135ce0", "#333333", 16, 0, "54536036a9274975bad515cf99fdabcd"],
  ["prairie", "草原绿", "#4caf50", "#2b2b2b", 16, 0.02, "da8ada9ee557460bbcc173124a1850cb"],
  ["tech", "科技蓝", "#0e88eb", "#151515", 15, 0, "1dc0852b476b44d2a46d7e5dc78d1302"],
  ["weformat", "WeFormat", "#ff3502", "#171717", 16, 0, "e5d45472567e48cdb12758b9923a10f9"],
  ["simple", "简", "#333333", "#333333", 16, 0, "b42243d6fdef4c2a8a0daebd36834c5f"],
  ["night", "凝夜紫", "#916dd5", "#161616", 14, 0.02, "8b225b97f90346e5a7350e7f6c9b54e9"],
];

export const articlePresets = Object.fromEntries(
  references.map(([design, name, accent, ink, bodySize, tracking, reference]) => [
    "md-" + design,
    {
      design,
      name,
      accent,
      original: accent,
      ink,
      bodySize,
      tracking,
      reference,
      group: "mdnice",
      paper: "#ffffff",
    },
  ]),
);

function mix(a, b, fraction) {
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(channel(a, i) * (1 - fraction) + channel(b, i) * fraction)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

function luminance(hex) {
  const linear = (i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

export function readableAccent(color) {
  let ink = color;
  while (luminance(ink) > 0.15) ink = mix(ink, "#000000", 0.09);
  return ink;
}

// Paint the real nodes with inline styles for clipboard clients that strip stylesheets.
export function styleArticlePreset(section, theme) {
  const { design, original, accent: a, ink, size, bodySize } = theme;
  if (!design) return;
  const native = a === original;
  const shade = (value, amount) => (native ? value : mix(a, "#ffffff", amount));
  const soft = mix(a, "#ffffff", 0.93);
  const accentText = readableAccent(a);
  const color = native ? a : accentText;
  const onColor = native || luminance(a) < 0.18 ? "#fff" : "#111";
  const fill = `background:${a};color:${onColor};`;
  const center = "text-align:center;";
  const bar = (width, border = a, text = color) =>
    `padding-left:10px;border-left:${width}px solid ${border};color:${text};line-height:1.8;`;
  const line = (width, border = a) => `border-bottom:${width}px solid ${border};`;
  const box = (border, bg, radius = 0) => `border:1px solid ${border};background:${bg};border-radius:${radius}px;`;
  const stripe = (border, bg) => `border-left:3px solid ${border};background:${bg};`;
  const under = (border) => [17, center, line(2, border)];
  const side = (text, css) => ({ text, css });
  const above = (text, css = "") => side(text, "display:block;line-height:1.25;font-size:1.12em;" + css);
  const dot = (bg) =>
    side("", `display:inline-block;width:.7em;height:.7em;border-radius:50%;margin-right:.55em;background:${bg};`);
  // Small line illustrations replace remote images so headings work offline.
  function drawing(path, width, ink, block = false) {
    return {
      drawing: { path, width, ink },
      css: block ? "display:block;line-height:1;" : "display:inline-block;vertical-align:middle;margin:0 .3em;",
    };
  }
  const title = (px, css = "") => [px, "color:" + color + ";" + css];
  const defaultHeadings = [[24], title(22), [20], [18], [16], [16]];
  let [h1, h2, h3, h4, h5] = defaultHeadings;
  let quote = stripe(a, soft),
    mark = "",
    strong = ink,
    header = "#f0f0f0",
    grid = "#d7d7d7";
  let boldCSS = "",
    headerText = ink;
  switch (design) {
    case "echo": {
      const blue = shade("#c2e2f9", 0.82),
        pink = shade("#fdd5e7", 0.61);
      h2 = [
        18,
        center,
        `background:linear-gradient(to left,${pink},${blue});padding:10px;border:1px solid #393939;box-shadow:4px 4px white,5px 5px #393939;`,
      ];
      h3 = [18, center, `text-shadow:4px 3px ${shade("#abe0e1", 0.72)};`, above("﹋﹋", "letter-spacing:-.3em;")];
      quote = box("#b9c4c9", "#fafcfc") + "box-shadow:4px 4px white,5px 5px #bdc6cb;";
      strong = color;
      break;
    }
    case "gold": {
      const honey = shade("#ffbf52", 0.28);
      h1 = [22, center + "color:" + color + ";", line(2, honey)];
      h2 = [20, bar(5, honey)];
      h3 = [18, bar(4, shade("#ffe3a3", 0.58))];
      quote = box(honey, shade("#fff8e6", 0.92), 8);
      break;
    }
    case "cupid": {
      const flourish = drawing("M3 27Q8 7 26 7C42 7 32 27 16 25S12 1 24 3", 30, shade("#ffce62", 0.4));
      const rays = drawing("M8 15L25 4M13 23L36 18", 20, shade("#ffa58d", 0.18));
      h1 = [20, center, fill + "border-radius:30px;padding:10px 20px;"];
      h2 = [18, center + "color:" + color + ";", "max-width:74%;vertical-align:middle;", flourish, rays];
      strong = color;
      break;
    }
    case "singular": {
      const yellow = shade("#ffc900", 0.4);
      h2 = title(20, center + `line-height:2.7;background:radial-gradient(circle,${soft} 28px,transparent 29px);`);
      h3 = [18, "color:" + color + ";", "", dot(yellow)];
      quote = stripe(yellow, shade("#fff9e3", 0.94)) + "border-radius:7px;box-shadow:0 2px 12px #0001;";
      strong = color;
      break;
    }
    case "lake":
      h1 = title(20, line(1));
      h2 = [18, "color:" + color + ";", line(4) + "padding:2px 5px;"];
      h3 = [
        16,
        "color:" + color + ";",
        line(2) + "padding:2px 10px;",
        side(
          "",
          `display:inline-block;width:1.2em;border-bottom:1px solid ${a};transform:rotate(45deg);transform-origin:right;`,
        ),
      ];
      quote = `border:1px dashed ${a};border-bottom-style:solid;`;
      strong = color;
      break;
    case "lemon":
      h2 = [
        18,
        center + "color:" + color + ";line-height:2.5;",
        "",
        drawing("M10 9H30L27 29H13ZM13 17H28M22 22L28 5L35 2M16 9A6 6 0 1 0 10 15", 28, a),
      ];
      h3 = title(16);
      h4 = title(15);
      quote = stripe(a, shade("#fff9f3", 0.94)) + "border-radius:5px;border-left-width:5px;padding:18px 21px;";
      break;
    case "orange":
      h2 = [
        22,
        line(2),
        "vertical-align:bottom;border-radius:3px 3px 0 0;padding:2px 10px;" + fill,
        null,
        side(
          "",
          `display:inline-block;vertical-align:bottom;border-bottom:1.65em solid ${shade("#efebe9", 0.8)};border-right:.9em solid transparent;`,
        ),
      ];
      quote = stripe(a, shade("#fff9f9", 0.95));
      break;
    case "purple":
      h2 = [22, center + "color:" + color + ";", line(1) + "width:85%;padding-bottom:10px;"];
      h3 = title(20);
      quote = stripe(shade("#9654b5", 0.16), shade("#fbf9fd", 0.96)) + "border-right:1px solid " + a + ";";
      break;
    case "mint":
      h2 = [22, line(2, native ? ink : a)];
      quote = "background:#f2f2f2;";
      mark = "❝";
      strong = color;
      break;
    case "leaf":
      h3 = title(20);
      strong = color;
      quote = stripe(a, shade("#fbf9fd", 0.96));
      break;
    case "scarlet":
      h1 = [20, center + "border-top:2px solid " + a + ";", fill + "padding:4px 9px;border-radius:0 0 13px 13px;"];
      h2 = [18, bar(5, a, ink)];
      h3 = [16];
      strong = color;
      quote = "background:#171717;color:#fff;border-radius:0 0 8px 8px;box-shadow:0 4px 10px #0002;";
      mark = "“";
      header = shade("#dbd9d8", 0.83);
      break;
    case "azure":
      h2 = h4 = [17, center, fill + "padding:10px 18px;border:3px double white;"];
      h3 = h5 = title(16, line(1));
      break;
    case "orchid":
      h1 = title(22, center + line(1) + "padding-bottom:10px;");
      h2 = [20, bar(3)];
      h3 = [18, bar(2, a, ink)];
      quote = stripe(a, "#f5f5f5") + "border-right:3px solid " + mix(a, "#ffffff", 0.7) + ";";
      strong = color;
      header = grid = a;
      headerText = onColor;
      break;
    case "sun":
      h2 = [
        22,
        "",
        `padding:2px 13px;background:linear-gradient(0deg,${native ? a : mix(a, "#ffffff", 0.56)} 40%,transparent 40%);`,
      ];
      h3 = [18, bar(3, a, ink) + "padding-left:20px;"];
      quote = stripe(a, shade("#fff5e3", 0.92));
      break;
    case "peak":
    case "koala": {
      const path =
        design === "peak"
          ? "M2 25L15 5L27 24M23 18L29 10L38 25H2M11 12L14 15L16 12L19 14M10 29H31"
          : "M9 16C1 15 3 3 10 5L13 8M31 16C39 15 37 3 30 5L27 8M20 6C4 6 3 27 20 27S36 6 20 6ZM14 16H15M25 16H26M20 16C17 16 17 22 20 22S23 16 20 16Z";
      const motif = drawing(path, 46, mix(a, "#ffffff", 0.42), true);
      h1 = [20, center + "color:" + color + ";", line(2), motif];
      h2 = [18, center + "color:" + color + ";", "", motif];
      h3 = [16, "color:" + color + ";", "", drawing(path, 20, a)];
      quote = design === "peak" ? "background:#efefef;" : stripe(a, shade("#fbf9fd", 0.95));
      break;
    }
    case "geek":
      h2 = [18, "background:#fbfbfb;", fill + "border-radius:0 0 40px 0;padding:8px 30px 8px 15px;"];
      h3 = [18, "border-top:1px solid " + a + ";", "border-top:2px solid " + a + ";padding:4px 6px;"];
      strong = native ? "#ef7060" : accentText;
      break;
    case "rose":
      h2 = [18, bar(5, a, ink)];
      h3 = under(a);
      quote = box(a, shade("#f6eeff", 0.93), 4);
      mark = "❝";
      break;
    case "stack":
      h2 = [
        20,
        line(4) + "color:" + color + ";",
        "",
        drawing("M3 4H37V28H3ZM3 10H37M9 6H10M15 6H16M15 15L10 19L15 23M25 15L30 19L25 23M21 14L19 24", 24, a),
      ];
      h3 = [
        18,
        center,
        "",
        drawing("M13 28A14 14 0 1 1 27 28M14 24V8L26 24V8", 42, mix(a, "#ffffff", 0.28), true),
      ];
      h4 = [16];
      strong = native ? "#3594f7" : color;
      quote = box(mix(a, "#ffffff", 0.55), soft, 8);
      mark = "❝";
      break;
    case "black": {
      const cross = side("+", "color:" + color + ";padding:0 .65em;");
      h2 = [22, center + `border:1px solid ${a};padding:10px 0;`, "max-width:74%;", cross, cross];
      h3 = [18, center, fill + "padding:2px 10px;"];
      quote = stripe(a, "#fafafa") + "border-right:1px solid " + a + ";";
      break;
    }
    case "duo":
      h2 = [20, fill + center + "padding:3px 11px;"];
      h3 = [18];
      quote = "box-shadow:0 0 10px #0003;";
      break;
    case "pink":
      h2 = [20, "", fill + "padding:5px 15px;"];
      break;
    case "obsidian": {
      const neon = (c, px) => [
        px,
        `color:${c};background:#181a21;border-radius:4px 4px 0 0;padding:10px 20px;` + line(4, c),
      ];
      h1 = neon(shade("#83fcfd", 0.7), 22);
      h2 = neon(shade(a, 0.55), 20);
      h3 = neon(shade("#e6bfff", 0.42), 18);
      const border = shade("#f4569d", 0.35);
      quote = `border:3px solid ${border};border-right:0;border-radius:0 8px 8px 0;background:#181a21;color:#ddd;`;
      strong = native ? "#f4589d" : accentText;
      break;
    }
    case "vivid":
      h1 = title(24, center);
      h2 = [18, bar(4)];
      h3 = title(20);
      quote = stripe(shade("#b2aec5", 0.55), shade("#fff9f9", 0.95));
      boldCSS = fill + "padding:1px 4px;";
      break;
    case "prairie":
      h2 = title(20, center);
      h3 = [18, center + "color:" + color + ";", "", above("🌱")];
      quote = box(shade("#1b900d", 0), "#fff", 8);
      strong = native ? "#399003" : color;
      mark = "❝";
      break;
    case "tech":
      h2 = [18, bar(5)];
      h3 = title(18);
      strong = color;
      break;
    case "weformat":
      h1 = [24, "color:#3f3f3f;"];
      h2 = [22, center + "color:" + (native ? "#3f3f3f" : color) + ";"];
      h3 = [20, "color:#3f3f3f;"];
      quote = stripe(native ? "#999" : a, "#f3f3f3");
      strong = color;
      break;
    case "simple":
      h2 = title(22);
      h3 = title(20);
      quote = stripe(native ? "#bbb" : a, "#fafafa");
      break;
    case "night":
      h1 = [24, "color:" + (native ? "#773098" : color) + ";"];
      h2 = [18, bar(5, a, ink)];
      h3 = under(shade("#d89cf6", 0.45));
      quote = stripe(shade("#d89cf6", 0.45), shade("#f4eeff", 0.93));
      break;
  }

  function decoration({ text, css, drawing }) {
    const span = document.createElement("span");
    span.setAttribute("aria-hidden", "true");
    if (drawing) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 40 32");
      svg.setAttribute("width", drawing.width);
      svg.setAttribute("height", drawing.width * 0.8);
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("d", drawing.path);
      path.setAttribute("stroke", drawing.ink);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-width", "2");
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke-linecap", "round");
      svg.append(path);
      span.append(svg);
    } else span.textContent = text;
    span.style.cssText = css;
    return span;
  }
  const inlineColors = {
    singular: "#9b6e23",
    leaf: "#1e6bb8",
    sun: "#9b6e23",
    geek: "#ef7060",
    koala: "#28ca71",
    stack: "#3594f7",
    black: "#1e6bb8",
    duo: "#eb6161",
    obsidian: "#f4569d",
    simple: "#e46918",
  };
  const codeBackground = {
    sun: "#fff5e3",
    singular: "#fff9e3",
    weformat: "#f8f5ec",
    duo: "transparent",
    obsidian: "#ffedf5",
  };
  for (const code of section.querySelectorAll("code:not(pre code)")) {
    code.style.color = native ? inlineColors[design] || accentText : accentText;
    code.style.backgroundColor = native ? codeBackground[design] || "#f4f4f4" : soft;
  }
  const imageRadius = {
    scarlet: 16,
    rose: 8,
    obsidian: 8,
    night: 8,
    gold: 4,
    singular: 4,
    sun: 4,
    peak: 4,
    koala: 4,
    black: 4,
    duo: 4,
  };
  for (const img of section.querySelectorAll("img")) {
    if (imageRadius[design]) img.style.borderRadius = imageRadius[design] + "px";
    if (["azure", "black", "night"].includes(design)) img.style.boxShadow = "0 1px 10px #0002";
  }
  const levels = [h1, h2, h3, h4, h5, defaultHeadings[5]];
  const darkQuote = design === "obsidian" || design === "scarlet";
  for (const node of section.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    const [points, outer = "", inner = "", before, after] = levels[Number(node.tagName[1]) - 1];
    node.style.cssText =
      `margin:30px 0 15px;line-height:1.5;font-weight:700;font-size:${Math.round((points * size) / bodySize)}px;` +
      outer;
    if (node === section.firstElementChild) node.style.marginTop = "0";
    const content = document.createElement("span");
    content.className = "content";
    content.style.cssText = "display:inline-block;box-sizing:border-box;max-width:100%;" + inner;
    content.append(...node.childNodes);
    if (before) node.append(decoration(before));
    node.append(content);
    if (after) node.append(decoration(after));
  }
  for (const node of section.querySelectorAll("blockquote")) {
    node.style.cssText = "margin:16px 0;padding:12px 18px;" + quote;
    if (mark)
      node.prepend(decoration(above(mark, `color:${design === "mint" ? ink : a};font-size:26px;line-height:1;`)));
  }
  for (const p of section.querySelectorAll("p,li")) {
    p.style.letterSpacing = theme.tracking + "em";
    if (design === "orchid") p.style.textAlign = "justify";
  }
  for (const node of section.querySelectorAll("strong")) {
    const heading = node.closest("h1,h2,h3,h4,h5,h6");
    if (heading) node.style.color = "inherit";
    else
      node.style.cssText +=
        `color:${darkQuote && node.closest("blockquote") ? mix(a, "#ffffff", 0.58) : strong};` + boldCSS;
    if (design === "lake" && heading?.tagName === "H1") node.style.cssText += fill + "padding:3px 8px;";
  }
  for (const node of section.querySelectorAll("a,.link-reference")) {
    node.style.color = darkQuote && node.closest("blockquote") ? mix(a, "#ffffff", 0.6) : accentText;
  }
  for (const node of section.querySelectorAll("th,td")) {
    const th = node.tagName === "TH";
    node.style.backgroundColor = th ? header : "#fff";
    node.style.color = th ? headerText : ink;
    node.style.borderColor = grid;
  }
}
