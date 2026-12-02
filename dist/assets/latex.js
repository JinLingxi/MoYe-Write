const slash = "\\";
const marker = /⟦([^⟧]+)⟧/g;
const item = (name, label, template, preview, group, block = false) => ({ name, label, template, preview, group, block });
const part = (text) => "⟦" + text + "⟧";
const command = (name, label, example, group = "symbols") => item(slash + name, label, slash + name, example || slash + name, group);
const unary = (name, label, sample, group = "structures") => item(
  slash + name, label, slash + name + "{" + part(sample) + "}", slash + name + "{" + sample + "}", group,
);
const binary = (name, label, first, second) => item(
  slash + name, label, slash + name + "{" + part(first) + "}{" + part(second) + "}",
  slash + name + "{" + first + "}{" + second + "}", "structures",
);
const bounds = (name, label, lower, upper, body) => item(
  slash + name, label, slash + name + "_{" + part(lower) + "}^{" + part(upper) + "}" + (body ? " " + part(body) : ""),
  slash + name + "_{" + lower + "}^{" + upper + "}" + (body ? " " + body : ""), "structures",
);
const environment = (name, label, content) => {
  const opening = slash + "begin{" + name + "}";
  const closing = slash + "end{" + name + "}";
  const template = opening + "\n" + content + "\n" + closing;
  return item(opening, label, template, template.replace(marker, "$1"), "environments", true);
};
const rowBreak = " " + slash.repeat(2) + "\n";

const structures = [
  binary("frac", "分式", "a", "b"),
  unary("sqrt", "平方根", "x"),
  item(slash + "sqrt[n]", "n 次方根", slash + "sqrt[" + part("n") + "]{" + part("x") + "}", slash + "sqrt[n]{x}", "structures"),
  bounds("sum", "带上下限的求和", "i=1", "n", "a_i"),
  bounds("int", "带上下限的积分", "a", "b", "f(x)\\,dx"),
  item(slash + "lim", "极限", slash + "lim_{" + part("x\\to 0") + "} " + part("f(x)"), slash + "lim_{x\\to 0} f(x)", "structures"),
  bounds("prod", "累乘", "i=1", "n", "a_i"),
  binary("binom", "二项式系数", "n", "k"),
  binary("dbinom", "陈列式二项式系数", "n", "k"),
  binary("tbinom", "紧凑二项式系数", "n", "k"),
  binary("dfrac", "陈列式分式", "a", "b"),
  binary("tfrac", "紧凑分式", "a", "b"),
  binary("overset", "上方标注", "a", "="),
  binary("underset", "下方标注", "x", "\\lim"),
  unary("overbrace", "上方大括号", "a+b"),
  unary("underbrace", "下方大括号", "a+b"),
  item(slash + "substack", "多行上下标", slash + "substack{" + part("0\\le i") + slash.repeat(2) + part("i<n") + "}",
    "\\sum_{\\substack{0\\le i\\\\i<n}} a_i", "structures"),
  unary("vec", "向量", "v"),
  unary("hat", "帽子记号", "x"),
  unary("bar", "上短线", "x"),
  unary("dot", "单点导数", "x"),
  unary("ddot", "双点导数", "x"),
  unary("overline", "上横线", "AB"),
  unary("underline", "下横线", "AB"),
  unary("widehat", "广帽", "ABC"),
  unary("overrightarrow", "有向线段", "AB"),
  unary("operatorname", "自定义算子", "rank"),
  unary("text", "公式内文本", "当"),
  unary("mathrm", "正体字母", "d"),
  unary("mathbb", "黑板粗体", "R"),
  unary("mathbf", "数学粗体", "v"),
  unary("mathcal", "花体字母", "F"),
  item(slash + "left(", "伸缩圆括号", slash + "left(" + part("x") + slash + "right)", slash + "left(x\\right)", "structures"),
  item(slash + "left[", "伸缩方括号", slash + "left[" + part("x") + slash + "right]", slash + "left[x\\right]", "structures"),
  item(slash + "left|", "绝对值", slash + "left|" + part("x") + slash + "right|", slash + "left|x\\right|", "structures"),
  item("\\left\\langle", "伸缩尖括号", "\\left\\langle " + part("u,v") + "\\right\\rangle", "\\left\\langle u,v\\right\\rangle", "structures"),
  item("\\left\\lVert", "范数", "\\left\\lVert " + part("v") + "\\right\\rVert", "\\left\\lVert v\\right\\rVert", "structures"),
];

const styles = [
  ["displaystyle", "陈列式字号"], ["textstyle", "行内公式字号"],
  ["scriptstyle", "上下标字号"], ["scriptscriptstyle", "二级上下标字号"],
].map(([name, label]) => item(slash + name, label, slash + name + " " + part("\\frac{1}{2}"),
  slash + name + " \\frac{1}{2}", "styles"));

styles.push(
  unary("mathit", "数学斜体", "x", "styles"),
  unary("mathsf", "无衬线体", "ABC", "styles"),
  unary("mathtt", "等宽体", "ABC", "styles"),
  unary("mathfrak", "哥特体", "g", "styles"),
  command("quad", "一个字宽的间距", "a\\quad b", "styles"),
  command("qquad", "两个字宽的间距", "a\\qquad b", "styles"),
);

const matrixCells = part("a") + " & " + part("b") + rowBreak + part("c") + " & " + part("d");
const environments = [
  environment("cases", "分段函数", part("x^2") + ", & " + part("x\\geq 0") + rowBreak + part("-x") + ", & " + part("x<0")),
  environment("aligned", "多行对齐", part("f(x)") + " &= " + part("x^2+2x+1") + rowBreak + "&= " + part("(x+1)^2")),
  environment("pmatrix", "圆括号矩阵", matrixCells),
  environment("bmatrix", "方括号矩阵", matrixCells),
  environment("vmatrix", "行列式", matrixCells),
  environment("Vmatrix", "双竖线矩阵", matrixCells),
  environment("matrix", "裸矩阵", matrixCells),
  environment("smallmatrix", "行内小矩阵", matrixCells),
  environment("gathered", "多行居中", part("a+b=c") + rowBreak + part("a^2+b^2=d")),
];

const greek = [
  ["alpha", "阿尔法"], ["beta", "贝塔"], ["gamma", "伽马"], ["delta", "德尔塔"],
  ["epsilon", "艾普西隆"], ["varepsilon", "变体艾普西隆"], ["zeta", "泽塔"], ["eta", "伊塔"],
  ["theta", "西塔"], ["vartheta", "变体西塔"], ["iota", "约塔"], ["kappa", "卡帕"],
  ["lambda", "兰姆达"], ["mu", "缪"], ["nu", "纽"], ["xi", "克西"], ["pi", "圆周率 Pi"],
  ["rho", "柔"], ["sigma", "西格玛"], ["tau", "陶"], ["upsilon", "宇普西隆"], ["phi", "斐"],
  ["varphi", "变体斐"], ["chi", "希"], ["psi", "普西"], ["omega", "欧米伽"],
  ["Gamma", "大写伽马"], ["Delta", "大写德尔塔"], ["Theta", "大写西塔"], ["Lambda", "大写兰姆达"],
  ["Xi", "大写克西"], ["Pi", "大写派"], ["Sigma", "大写西格玛"], ["Phi", "大写斐"], ["Psi", "大写普西"], ["Omega", "大写欧米伽"],
].map(([name, label]) => command(name, label, "", "greek"));

const symbols = [
  ["times", "乘号", "×"], ["cdot", "中点乘号", "·"], ["div", "除号", "÷"],
  ["pm", "正负号", "±"], ["mp", "负正号", "∓"], ["leq", "小于或等于", "≤"], ["geq", "大于或等于", "≥"],
  ["neq", "不等号", "≠"], ["approx", "约等于", "≈"], ["equiv", "恒等于", "≡"], ["sim", "相似", "∼"],
  ["infty", "无穷", "∞"], ["in", "属于", "∈"], ["notin", "不属于", "∉"],
  ["subset", "真子集", "⊂"], ["subseteq", "子集", "⊆"], ["supseteq", "超集", "⊇"], ["cup", "并集", "∪"], ["cap", "交集", "∩"],
  ["emptyset", "空集", "∅"], ["setminus", "差集", "∖"], ["forall", "任意", "∀"], ["exists", "存在", "∃"],
  ["neg", "逻辑非", "¬"], ["land", "逻辑与", "∧"], ["lor", "逻辑或", "∨"], ["to", "趋于", "→"],
  ["rightarrow", "右箭头", "→"], ["leftarrow", "左箭头", "←"], ["leftrightarrow", "双向箭头", "↔"],
  ["Rightarrow", "推出", "⇒"], ["Leftrightarrow", "等价", "⇔"], ["iff", "当且仅当", "⟺"],
  ["partial", "偏导符号", "∂"], ["nabla", "梯度符号", "∇"], ["angle", "角", "∠"], ["perp", "垂直", "⊥"],
  ["parallel", "平行", "∥"], ["triangle", "三角形", "△"], ["circ", "小圆圈、角度"], ["therefore", "所以", "∴"],
  ["sin", "正弦"], ["cos", "余弦"], ["tan", "正切"], ["arcsin", "反正弦"], ["log", "对数"], ["ln", "自然对数"],
  ["exp", "指数"], ["gcd", "最大公约数"], ["det", "行列式算子"], ["max", "最大值"], ["min", "最小值"],
  ["ldots", "基线省略号", "…"], ["cdots", "居中省略号", "⋯"], ["vdots", "纵向省略号", "⋮"],
  ["le", "小于或等于", "≤"], ["ge", "大于或等于", "≥"], ["ne", "不等号", "≠"],
  ["ll", "远小于", "≪"], ["gg", "远大于", "≫"], ["cong", "全等", "≅"],
  ["propto", "成正比", "∝"], ["simeq", "渐近相等", "≃"],
  ["supset", "真超集", "⊃"], ["subsetneq", "严格包含于", "⊊"], ["varnothing", "空集变体", "∅"],
  ["bigcup", "大型并集", "⋃"], ["bigcap", "大型交集", "⋂"],
  ["implies", "推出", "⟹"], ["mapsto", "映射到", "↦"], ["longrightarrow", "长右箭头", "⟶"],
  ["iint", "二重积分", "∬"], ["iiint", "三重积分", "∭"], ["oint", "闭合曲线积分", "∮"],
  ["limsup", "上极限"], ["liminf", "下极限"], ["sup", "上确界"], ["inf", "下确界"],
  ["arccos", "反余弦"], ["arctan", "反正切"], ["cot", "余切"], ["sec", "正割"], ["csc", "余割"],
  ["sinh", "双曲正弦"], ["cosh", "双曲余弦"], ["tanh", "双曲正切"],
  ["arg", "辐角"], ["dim", "维数"], ["ker", "核"],
  ["langle", "左尖括号", "⟨"], ["rangle", "右尖括号", "⟩"],
  ["prime", "撇号", "′"], ["ell", "手写小写 L", "ℓ"], ["hbar", "带横线的小写 h", "ℏ"],
  ["ddots", "斜向省略号", "⋱"],
].map(([name, label, visual]) => command(name, label, visual));

export const formulaEntries = [...structures, ...styles, ...environments, ...symbols, ...greek];

export const formulaGroups = [
  ["structures", "常用结构"], ["styles", "样式与间距"], ["environments", "矩阵与分段"],
  ["symbols", "运算与符号"], ["greek", "希腊字母"],
];

export function readCustomFormulas(items) {
  if (!Array.isArray(items)) return [];
  const identities = new Set();
  return items.filter((item) => {
    if (!item || !/^user:[a-z0-9-]{1,45}$/i.test(item.id) || identities.has(item.id) ||
        typeof item.label !== "string" || !item.label.trim() || item.label.length > 60 ||
        typeof item.template !== "string" || !item.template.trim() || item.template.length > 4096) return false;
    identities.add(item.id);
    return true;
  }).slice(0, 100).map(({ id, label, template, block }) => ({ id, label, template, block: block === true }));
}

const fenceAt = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const literal = Symbol("Markdown code");

function mathPositionAt(source, cursor) {
  let fence = null;
  let inlineCode = 0;
  let math = null;
  let lineStart = true;
  for (let position = 0; position < cursor;) {
    const char = source[position];
    if (lineStart) {
      const newline = source.indexOf("\n", position);
      const finish = newline < 0 ? source.length : newline;
      const line = source.slice(position, finish);
      const match = (!math && !inlineCode) ? fenceAt.exec(line) : null;
      if (match) {
        if (cursor <= finish) return literal;
        const [ , run, rest] = match;
        if (fence && run[0] === fence[0] && run.length >= fence.length && !rest.trim()) fence = null;
        else if (!fence && (run[0] !== "`" || !rest.includes("`"))) fence = run;
        position = finish + 1;
        continue;
      }
      if (fence || (!math && /^(?: {4}|\t)/.test(line))) {
        if (cursor <= finish) return literal;
        position = finish + 1;
        continue;
      }
      lineStart = false;
    }
    if (char === "\n") {
      if (math && !math.block) math = null;
      if (inlineCode && source[position + 1] === "\n") inlineCode = 0;
      lineStart = true;
      position++;
      continue;
    }
    if (!math && char === "`") {
      let end = position + 1;
      while (source[end] === "`") end++;
      const size = end - position;
      if (inlineCode === size) inlineCode = 0;
      else if (inlineCode === 0) inlineCode = size;
      position = end;
      continue;
    }
    if (inlineCode) {
      position++;
      continue;
    }
    const pair = source.slice(position, position + 2);
    if (math && source.startsWith(math.close, position) && position + math.close.length <= cursor) {
      position += math.close.length;
      math = null;
      continue;
    }
    if (!math) {
      let delimiter;
      if ((pair === "$$" || pair === "\\[" || pair === "\\(") && position + 2 <= cursor) delimiter = pair;
      else if (char === "$" && pair !== "$$" &&
        (!/\s/.test(source[position + 1] || "") || /^\$[ \t]+\\(?=[A-Za-z\s$]|$)/.test(source.slice(position)))) delimiter = "$";
      if (delimiter) {
        position += delimiter.length;
        math = { start: position, open: delimiter, close: { "$": "$", "$$": "$$", "\\[": "\\]", "\\(": "\\)" }[delimiter],
          block: delimiter === "$$" || delimiter === "\\[" };
        continue;
      }
    }
    position += char === "\\" && position + 1 < cursor ? 2 : 1;
  }
  return fence || inlineCode ? literal : math;
}

export function latexContextAt(source, cursor) {
  const context = mathPositionAt(source, cursor);
  return context === literal ? null : context;
}

function precededByEscape(source, index) {
  let from = index - 1;
  while (from >= 0 && source[from] === "\\") from--;
  return (index - from - 1) % 2 !== 0;
}

export function completionAt(source, cursor, force = false, selectionEnd = cursor) {
  const tail = source.slice(Math.max(0, cursor - 75), cursor);
  const match = /\\begin\{([A-Za-z*]*)$/.exec(tail) ?? /\\([A-Za-z]*)$/.exec(tail);
  if (!match && !force) return null;
  const math = mathPositionAt(source, cursor);
  if (math === literal) return null;
  if (selectionEnd !== cursor) {
    const finish = mathPositionAt(source, selectionEnd);
    if (finish === literal || finish?.start !== math?.start) return null;
    return { start: cursor, end: selectionEnd, query: "", force, math };
  }
  if (!match) return { start: cursor, end: cursor, query: "", force, math };
  const start = cursor - (tail.length - match.index);
  if (precededByEscape(source, start) || (math && start < math.start)) {
    return force ? { start: cursor, end: cursor, query: "", force, math } : null;
  }
  const env = match[0].startsWith("\\begin{");
  if (!math) {
    const left = source.slice(source.lastIndexOf("\n", start - 1) + 1, start);
    if (/[\w./:\\]$|\]\([^()\n]*$|<[A-Za-z/!?][^<>]*$/.test(left)) {
      return force ? { start: cursor, end: cursor, query: "", force, math } : null;
    }
    if (!force && (match[0].length < 3 || source[start - 1] === "$")) return null;
  }
  const remainder = source.slice(cursor);
  const extra = (env ? /^[A-Za-z*]*\}?/ : /^[A-Za-z]*/).exec(remainder)[0];
  const existingArgument = !env && remainder[extra.length] === "{";
  if (!math && (existingArgument || (!force && remainder[extra.length] === "\\"))) return null;
  return {
    start, end: cursor + extra.length, force, query: match[0],
    math, existingArgument,
  };
}

export function suggestionsFor(context, limit = 8) {
  if (!context) return [];
  if (!context.query || context.query === "\\") return formulaEntries.slice(0, limit);
  const prefix = context.query;
  const exactCase = formulaEntries.filter((entry) => entry.name.startsWith(prefix));
  const folded = prefix.toLowerCase();
  const soft = formulaEntries.filter((entry) => !entry.name.startsWith(prefix) && entry.name.toLowerCase().startsWith(folded));
  const ranked = [...exactCase, ...soft];
  ranked.sort((first, second) => Number(second.name === prefix) - Number(first.name === prefix));
  return ranked.slice(0, limit);
}

export function expandSnippet(template, firstValue) {
  let output = "";
  let end = 0;
  const fields = [];
  for (const match of template.matchAll(marker)) {
    output += template.slice(end, match.index);
    const start = output.length;
    output += fields.length || !firstValue ? match[1] : firstValue;
    fields.push([start, output.length]);
    end = match.index + match[0].length;
  }
  output += template.slice(end);
  return { text: output, fields };
}
