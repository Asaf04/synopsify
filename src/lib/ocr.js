// Reading an image in the browser. Manuscripts are read line by line with BiblIA, a model trained on
// medieval Hebrew manuscripts (Sofer Mahir project, CC BY-SA 4.0), run with ONNX Runtime; printed
// text can be read with Tesseract. Engines and models are downloaded on first use and then kept by
// the browser.

import { wordsFromPage, readingText } from './reading.js';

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

// ---- manuscripts: BiblIA, in a worker (src/htrWorker.js) so the page never freezes ----

let htr = null;
let nextId = 0;
const pending = new Map();

function getHtr() {
  if (!htr) {
    htr = new Worker(new URL('../htrWorker.js', import.meta.url), { type: 'module' });
    htr.onmessage = (e) => {
      const job = pending.get(e.data.id);
      if (!job) return;
      if (e.data.type === 'progress') job.onProgress(e.data.stage, e.data.p);
      else {
        pending.delete(e.data.id);
        if (e.data.type === 'done') job.resolve(e.data.words);
        else job.reject(new Error(e.data.message));
      }
    };
    htr.onerror = (e) => {
      for (const job of pending.values()) job.reject(new Error(e.message || 'worker'));
      pending.clear();
      htr = null;
    };
  }
  return htr;
}

async function readManuscript({ img, width, height }, onProgress) {
  onProgress('loading', 0);
  const bitmap = await createImageBitmap(img);
  const id = ++nextId;
  const words = await new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress });
    getHtr().postMessage({ id, bitmap, width, height }, [bitmap]);
  });
  return { words, text: readingText(words) };
}
