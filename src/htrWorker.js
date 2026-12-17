// Reads manuscript images off the main thread, so the page stays responsive while the engine and
// the model download and while the lines are read.
// in:  { id, bitmap, width, height }            (bitmap: a transferred ImageBitmap)
// out: { id, type: 'progress', stage: 'loading' | 'reading', p }
//      { id, type: 'done', words } | { id, type: 'error', message }

import { findLines, ctcDecode, lineWords } from './lib/lines.js';

const MODEL = `${import.meta.env.BASE_URL}models/biblia`;
// expected sizes, for the progress bar when the server does not say (compressed transfers)
const ENGINE_BYTES = 14_848_852;
const MODEL_BYTES = 4_093_930;

/** Fetch a file, reporting the bytes received. */
async function download(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url.split('/').pop()} ${res.status}`);
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onBytes(got);
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const p of parts) { bytes.set(p, at); at += p.length; }
  return bytes;
}

let recognizer = null;
let onLoad = () => {};

function getRecognizer() {
  if (!recognizer) {
    recognizer = (async () => {
      const [ort, { default: wasmUrl }, { default: mjs }] = await Promise.all([
        import('onnxruntime-web/wasm'),
        import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
        import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url'),
      ]);
      const meta = await (await fetch(`${MODEL}.json`)).json();
      const total = ENGINE_BYTES + (meta.bytes || MODEL_BYTES);
      let engine = 0, model = 0;
      const tick = () => onLoad(Math.min(0.99, (engine + model) / total));
      const [wasmBinary, modelBytes] = await Promise.all([
        download(wasmUrl, (n) => { engine = n; tick(); }),
        download(`${MODEL}.onnx`, (n) => { model = n; tick(); }),
      ]);
      // we are already off the main thread: one thread, no proxy worker
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = { mjs };
      ort.env.wasm.wasmBinary = wasmBinary.buffer;
      const session = await ort.InferenceSession.create(modelBytes, { executionProviders: ['wasm'] });
      onLoad(1);
      return { ort, session, meta };
    })().catch((err) => { recognizer = null; throw err; });
  }
  return recognizer;
}

const lum = (d, i) => 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];

/**
 * One line as the network wants it: scaled to the model's height, padded with white on both
 * sides, inverted (ink = 1). Matches kraken's preprocessing for baseline-segmented lines.
 */
function lineTensor(source, [x0, y0, x1, y1], H, pad) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const W = Math.max(1, Math.round((w * H) / h));
  const c = new OffscreenCanvas(W + 2 * pad, H);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, x0, y0, w, h, pad, 0, W, H);
  const { data } = ctx.getImageData(0, 0, c.width, H);
  const out = new Float32Array(c.width * H);
  for (let i = 0; i < out.length; i++) out[i] = 1 - lum(data, i) / 255;
  return { data: out, width: c.width };
}

async function read({ id, bitmap, width, height }) {
  const post = (msg) => self.postMessage({ id, ...msg });
  onLoad = (p) => post({ type: 'progress', stage: 'loading', p });
  post({ type: 'progress', stage: 'loading', p: 0 });
  const { ort, session, meta } = await getRecognizer();

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, width, height);
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = Math.round(lum(data, i));

  const lines = findLines(grey, width, height);
  const words = [];
  let line = 0;
  for (let k = 0; k < lines.length; k++) {
    post({ type: 'progress', stage: 'reading', p: k / lines.length });
    const { data: input, width: inputWidth } = lineTensor(canvas, lines[k], meta.height, meta.pad);
    const out = await session.run({ line: new ort.Tensor('float32', input, [1, 1, meta.height, inputWidth]) });
    const [frames, classes] = out.probs.dims;
    const chars = ctcDecode(out.probs.data, frames, classes);
    const ws = lineWords(chars, meta.labels, lines[k], { frames, inputWidth, pad: meta.pad }, meta.doubt ?? 0.5);
    if (!ws.length) continue;
    for (const w of ws) words.push({ ...w, line });
    line++;
  }
  post({ type: 'progress', stage: 'reading', p: 1 });
  post({ type: 'done', words });
}

// one image at a time, in the order they arrive
let queue = Promise.resolve();
self.onmessage = (e) => {
  queue = queue.then(() => read(e.data)).catch((err) => {
    self.postMessage({ id: e.data.id, type: 'error', message: String(err?.message || err) });
  });
};
