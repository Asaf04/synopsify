// Reading an image in the browser. Manuscripts are read line by line with BiblIA, a model trained on
// medieval Hebrew manuscripts (Sofer Mahir project, CC BY-SA 4.0), run with ONNX Runtime; printed
// text can be read with Tesseract. Engines and models are downloaded on first use and then kept by
// the browser.

import { wordsFromPage, readingText } from './reading.js';
import { findLines, ctcDecode, lineWords } from './lines.js';

const MIN_WIDTH = 1800; // screenshots are often small; enlarging them helps the reader a lot

let worker = null;
let report = () => {};

async function getWorker() {
  if (!worker) {
    worker = import('tesseract.js').then(({ createWorker }) => createWorker('heb', 1, {
      logger: (m) => report(m),
    })).catch((err) => { worker = null; throw err; });
  }
  return worker;
}

/** Load an image file into an <img>, with its natural size. */
export function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ url, img, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

/**
 * Read an image. `onProgress(stage, fraction)`: stage is 'loading' (engine and model) or 'reading'.
 * @returns {Promise<{words: object[], text: string}>}
 */
export async function readImage(image, onProgress = () => {}, engine = 'manuscript') {
  return engine === 'print' ? readPrint(image, onProgress) : readManuscript(image, onProgress);
}

async function readPrint({ img, width, height }, onProgress) {
  report = (m) => {
    if (m.status === 'recognizing text') onProgress('reading', m.progress || 0);
    else onProgress('loading', m.progress || 0);
  };
  onProgress('loading', 0);
  const w = await getWorker();
  const scale = width < MIN_WIDTH ? Math.min(3, MIN_WIDTH / width) : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'grayscale(1)';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = await w.recognize(canvas, {}, { blocks: true });
  const words = wordsFromPage(data, scale);
  return { words, text: readingText(words) };
}

// ---- manuscripts: BiblIA ----

const MODEL = `${import.meta.env?.BASE_URL ?? '/'}models/biblia`;
let recognizer = null;

async function getRecognizer(onProgress) {
  if (!recognizer) {
    recognizer = (async () => {
      // the plain WebAssembly build; its two files are given to it by URL, since the bundler
      // moves them (without this the engine fetches the page itself instead of its .wasm)
      const [ort, { default: wasm }, { default: mjs }] = await Promise.all([
        import('onnxruntime-web/wasm'),
        import('onnxruntime-web/ort-wasm-simd-threaded.wasm?url'),
        import('onnxruntime-web/ort-wasm-simd-threaded.mjs?url'),
      ]);
      ort.env.wasm.wasmPaths = { wasm, mjs };
      const meta = await (await fetch(`${MODEL}.json`)).json();
      const res = await fetch(`${MODEL}.onnx`);
      if (!res.ok) throw new Error(`model ${res.status}`);
      // stream the download so the user sees progress
      const total = Number(res.headers.get('content-length')) || 0;
      const reader = res.body.getReader();
      const parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        if (total) onProgress('loading', got / total);
      }
      const bytes = new Uint8Array(got);
      let at = 0;
      for (const p of parts) { bytes.set(p, at); at += p.length; }
      const session = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
      return { ort, session, meta };
    })().catch((err) => { recognizer = null; throw err; });
  }
  return recognizer;
}

/** Grey values of an image, at its natural size. */
function greyOf(img, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = Math.round(0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2]);
  return { canvas, grey };
}

/**
 * One line as the network wants it: scaled to the model's height, padded with white on both
 * sides, inverted (ink = 1). Matches kraken's preprocessing for baseline-segmented lines.
 */
function lineTensor(source, [x0, y0, x1, y1], H, pad) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const W = Math.max(1, Math.round((w * H) / h));
  const c = document.createElement('canvas');
  c.width = W + 2 * pad;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, x0, y0, w, h, pad, 0, W, H);
  const { data } = ctx.getImageData(0, 0, c.width, H);
  const out = new Float32Array(c.width * H);
  for (let i = 0; i < out.length; i++) {
    const g = (0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2]) / 255;
    out[i] = 1 - g;
  }
  return { data: out, width: c.width };
}

async function readManuscript({ img, width, height }, onProgress) {
  onProgress('loading', 0);
  const { ort, session, meta } = await getRecognizer(onProgress);
  const { canvas, grey } = greyOf(img, width, height);
  const lines = findLines(grey, width, height);
  const C = Object.keys(meta.labels).reduce((m, k) => Math.max(m, Number(k)), 0) + 1;
  const words = [];
  let line = 0;
  for (let k = 0; k < lines.length; k++) {
    onProgress('reading', k / lines.length);
    const { data, width: inputWidth } = lineTensor(canvas, lines[k], meta.height, meta.pad);
    const input = new ort.Tensor('float32', data, [1, 1, meta.height, inputWidth]);
    const out = await session.run({ line: input });
    const probs = out.probs;
    const [frames, classes] = probs.dims;
    const chars = ctcDecode(probs.data, frames, classes || C);
    const ws = lineWords(chars, meta.labels, lines[k], { frames, inputWidth, pad: meta.pad }, meta.doubt ?? 0.5);
    if (!ws.length) continue;
    for (const w of ws) words.push({ ...w, line });
    line++;
  }
  onProgress('reading', 1);
  return { words, text: readingText(words) };
}
