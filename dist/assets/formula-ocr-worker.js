// Pix2Text formula model (breezedeus; quantized by Brian314, MIT) and ONNX Runtime Web (Microsoft, MIT).
// Only public model/runtime assets are fetched. Image bytes stay within this worker.
const modelRoot = "https://huggingface.co/Brian314/pix2text-mfr-quantized/resolve/4b1c45ae364c5e97c644281b89c25987ee1bce8c/";
const runtimeRoot = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/";
const encoderHash = "5e5141ed5f6e05851b1a38b6df85fe17c1dcb779358729fa707f9ee36b7b9dd9";
const decoderHash = "fd0f92d7a012f3dae41e1ac79421aea0ea888b5a66cb3f9a004e424f82f3daed";
const imageSize = 384;
const stopToken = 2;
let model;

async function checksum(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function modelFile(name, expectedHash) {
  const url = modelRoot + name;
  const cache = await self.caches?.open("moye-pix2text-4b1c45a").catch(() => null);
  const cached = await cache?.match(url).catch(() => null);
  const response = cached || await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("模型文件无法下载（" + response.status + "）。");
  const contents = await response.arrayBuffer();
  if (expectedHash && await checksum(contents) !== expectedHash) {
    if (cached) await cache.delete(url).catch(() => {});
    throw new Error("模型文件校验失败，请重试。");
  }
  if (!cached) await cache?.put(url, new Response(contents)).catch(() => {});
  return contents;
}

function byteDecoder(tokenizer) {
  const alphabet = Array.from({ length: 256 }, (_, byte) => byte)
    .filter((byte) => (byte >= 33 && byte <= 126) || (byte >= 161 && byte <= 172) || byte >= 174);
  const visible = new Set(alphabet);
  const bytes = new Map(alphabet.map((byte) => [String.fromCharCode(byte), byte]));
  let symbol = 256;
  for (let byte = 0; byte < 256; byte++) {
    if (!visible.has(byte)) bytes.set(String.fromCharCode(symbol++), byte);
  }
  const tokens = new Map(Object.entries(tokenizer.model.vocab).map(([word, id]) => [id, word]));
  return (ids) => {
    const text = ids.filter((id) => id > 4).map((id) => tokens.get(id) || "").join("");
    return new TextDecoder().decode(Uint8Array.from(text, (character) => bytes.get(character))).trim();
  };
}

async function initialize() {
  const [ort, encoderBytes, decoderBytes, tokenizerBytes] = await Promise.all([
    import(runtimeRoot + "ort.wasm.min.mjs"), modelFile("encoder_model.onnx", encoderHash),
    modelFile("decoder_model.onnx", decoderHash), modelFile("tokenizer.json"),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = runtimeRoot;
  const options = { executionProviders: ["wasm"] };
  const encoder = await ort.InferenceSession.create(encoderBytes, options);
  const decoder = await ort.InferenceSession.create(decoderBytes, options);
  const decode = byteDecoder(JSON.parse(new TextDecoder().decode(tokenizerBytes)));
  return { ort, encoder, decoder, decode };
}

async function normalizedPixels(image) {
  const bitmap = await createImageBitmap(image);
  const canvas = new OffscreenCanvas(imageSize, imageSize);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.fillStyle = "white";
  context.fillRect(0, 0, imageSize, imageSize);
  context.imageSmoothingQuality = "high";
  try { context.drawImage(bitmap, 0, 0, imageSize, imageSize); }
  finally { bitmap.close(); }
  const { data } = context.getImageData(0, 0, imageSize, imageSize);
  const plane = imageSize ** 2;
  const corners = [0, imageSize - 1, plane - imageSize, plane - 1];
  const dark = corners.filter((index) => (data[index * 4] + data[index * 4 + 1] + data[index * 4 + 2]) < 255).length >= 3;
  const output = new Float32Array(3 * plane);
  for (let channel = 0; channel < 3; channel++) {
    for (let pixel = 0; pixel < plane; pixel++) {
      const value = data[pixel * 4 + channel] / 127.5 - 1;
      output[plane * channel + pixel] = dark ? -value : value;
    }
  }
  return output;
}

self.addEventListener("message", async ({ data }) => {
  if (!(data instanceof Blob)) return;
  let engine;
  try {
    if (!model) {
      self.postMessage({ stage: "loading" });
      model = initialize().catch((error) => { model = undefined; throw error; });
    }
    engine = await model;
  } catch (error) {
    self.postMessage({ error: error.message.startsWith("模型文件") ? error.message : "识别模型加载失败，请检查网络后重试。" });
    return;
  }
  self.postMessage({ stage: "recognizing" });
  try {
    const { ort, encoder, decoder, decode } = engine;
    const pixels = new ort.Tensor("float32", await normalizedPixels(data), [1, 3, imageSize, imageSize]);
    const features = await encoder.run({ [encoder.inputNames[0]]: pixels });
    const hidden = features[encoder.outputNames[0]];
    const ids = [BigInt(stopToken)];
    let ended = false;
    try {
      for (let step = 0; step < 256; step++) {
        const input = new ort.Tensor("int64", BigInt64Array.from(ids), [1, ids.length]);
        const prediction = await decoder.run({ input_ids: input, encoder_hidden_states: hidden });
        const logits = prediction.logits;
        const count = logits.dims.at(-1);
        const offset = logits.data.length - count;
        let best = 0;
        for (let id = 1; id < count; id++) if (logits.data[offset + id] > logits.data[offset + best]) best = id;
        for (const tensor of Object.values(prediction)) tensor.dispose();
        input.dispose();
        if (best === stopToken) { ended = true; break; }
        ids.push(BigInt(best));
      }
    } finally {
      for (const tensor of Object.values(features)) tensor.dispose();
      pixels.dispose();
    }
    const latex = decode(ids.map(Number));
    if (!latex || !ended) throw new Error("未识别出完整公式，可尝试裁剪到单个公式后重试。");
    self.postMessage({ latex });
  } catch (error) {
    const message = error.message.startsWith("未识别") ? error.message : "公式识别失败，请换一张清晰的公式截图后重试。";
    self.postMessage({ error: message });
  }
});
