export function cleanFormula(value) {
  let formula = value.trim().replace(/^```(?:latex|tex)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i, "$1").trim();
  for (const [open, close] of [["$$", "$$"], ["\\[", "\\]"], ["\\(", "\\)"], ["$", "$"]]) {
    if (formula.length > open.length + close.length && formula.startsWith(open) && formula.endsWith(close)) {
      formula = formula.slice(open.length, -close.length).trim();
      break;
    }
  }
  return formula;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function formulaRecognitionPanel({ field, previewFormula, withinFormula, onReady }) {
  const panel = element("div", "formula-ocr");
  const picker = element("input");
  picker.type = "file";
  picker.accept = "image/png,image/jpeg,image/webp,image/bmp,image/gif";
  picker.hidden = true;
  const capture = element("button", "formula-ocr-drop", "粘贴截图或选择图片");
  capture.type = "button";
  const help = element("p", "dialog-hint", "一次识别一个公式。首次需联网下载模型和运行组件，约 65 MB，图片在本机识别。");
  const photo = element("img", "formula-ocr-image");
  photo.hidden = true;
  photo.alt = "待识别的公式截图";
  const recognize = element("button", "secondary-button", "识别公式");
  recognize.type = "button";
  recognize.disabled = true;
  const status = element("span", "dialog-hint");
  status.setAttribute("role", "status");
  const actions = element("div", "formula-ocr-actions");
  actions.append(recognize, status);
  const result = element("textarea");
  result.rows = 3;
  result.spellcheck = false;
  result.maxLength = 4096;
  result.placeholder = "识别得到的 LaTeX，可在这里修改";
  const mode = element("select");
  if (withinFormula) mode.add(new Option("插入当前公式", "current"));
  else {
    mode.add(new Option("独立公式", "block"));
    mode.add(new Option("行内公式", "inline"));
  }
  const preview = element("div", "formula-ocr-preview");
  preview.setAttribute("aria-label", "识别结果预览");
  preview.hidden = true;
  const error = element("p", "dialog-error");
  error.setAttribute("role", "alert");
  panel.append(picker, capture, help, photo, actions, field("LaTeX 结果", result), field("插入方式", mode), preview, error);

  let image, imageURL = "", worker, timer;
  let busy = false;

  function showPreview() {
    const latex = cleanFormula(result.value);
    const svg = latex && previewFormula(latex, mode.value !== "inline" && (!withinFormula || withinFormula.block));
    preview.hidden = !latex;
    preview.replaceChildren(svg || document.createTextNode(latex));
    onReady(Boolean(latex) && !busy);
  }

  function setBusy(value) {
    busy = value;
    recognize.textContent = value ? "停止识别" : "识别公式";
    result.readOnly = value;
    onReady(Boolean(cleanFormula(result.value)) && !value);
  }

  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    setBusy(false);
  }

  function choosePicture(file) {
    if (!file) return;
    if (!/^image\/(?:png|jpeg|webp|bmp|gif|x-ms-bmp)$/.test(file.type) || file.size > 12 * 1024 ** 2) {
      error.textContent = "请选择 12 MB 以内的 PNG、JPEG、WebP、BMP 或 GIF 图片。";
      return;
    }
    if (busy) stop();
    if (imageURL) URL.revokeObjectURL(imageURL);
    image = file;
    imageURL = URL.createObjectURL(file);
    photo.src = imageURL;
    photo.hidden = false;
    result.value = "";
    status.textContent = "图片已就绪";
    error.textContent = "";
    recognize.disabled = false;
    showPreview();
  }

  function onPaste(event) {
    const file = [...(event.clipboardData?.files || [])].find((item) => item.type.startsWith("image/"));
    if (!file) return;
    event.preventDefault();
    choosePicture(file);
  }

  capture.addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => { choosePicture(picker.files[0]); picker.value = ""; });
  capture.addEventListener("dragover", (event) => event.preventDefault());
  capture.addEventListener("drop", (event) => { event.preventDefault(); choosePicture(event.dataTransfer.files[0]); });
  panel.addEventListener("paste", onPaste);
  result.addEventListener("input", showPreview);
  mode.addEventListener("change", showPreview);
  recognize.addEventListener("click", () => {
    if (busy) { stop(); status.textContent = "识别已停止"; return; }
    if (!image) return;
    error.textContent = "";
    status.textContent = "准备识别…";
    try {
      worker ??= new Worker(new URL("./formula-ocr-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        if (data.stage) {
          status.textContent = data.stage === "loading" ? "正在加载模型，首次会下载所需文件…" : "正在本机识别…";
          return;
        }
        clearTimeout(timer);
        setBusy(false);
        if (data.error) { error.textContent = data.error; status.textContent = ""; return; }
        result.value = cleanFormula(data.latex);
        status.textContent = "识别完成，请核对公式";
        showPreview();
      };
      worker.onerror = () => {
        stop();
        status.textContent = "";
        error.textContent = "无法启动识别，请检查网络后重试。";
      };
      setBusy(true);
      worker.postMessage(image);
      timer = setTimeout(() => {
        stop();
        status.textContent = "";
        error.textContent = "识别超时，可检查网络或裁剪截图后重试。";
      }, 180000);
    } catch {
      stop();
      status.textContent = "";
      error.textContent = "当前环境无法启动识别，仍可以粘贴 LaTeX 预览并插入。";
    }
  });

  return {
    panel, focus: () => capture.focus(), getFormula: () => cleanFormula(result.value), getMode: () => mode.value,
    showError: (message) => { error.textContent = message; result.focus(); },
    dispose() { stop(); if (imageURL) URL.revokeObjectURL(imageURL); },
  };
}
