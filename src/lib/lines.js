// Finding the text lines of a single manuscript column, and decoding a line recogniser's output.
// Pure functions over grey-scale pixel arrays, so they run in the browser and under node --test.

/** Otsu threshold of a grey-scale image (0 = black … 255 = white). */
export function otsu(grey) {
  const hist = new Float64Array(256);
  for (let i = 0; i < grey.length; i++) hist[grey[i]]++;
  const total = grey.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];
  let sumB = 0, wB = 0, best = 0, thr = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) ** 2;
    if (v > best) { best = v; thr = t; }
  }
  return thr;
}

const smooth = (a, r) => {
  const out = new Float64Array(a.length);
  let acc = 0;
  for (let i = 0; i < a.length + r; i++) {
    if (i < a.length) acc += a[i];
    if (i - 2 * r - 1 >= 0) acc -= a[i - 2 * r - 1];
    const c = i - r;
    if (c >= 0 && c < a.length) out[c] = acc / (2 * r + 1);
  }
  return out;
};

/**
 * The text lines of one column: boxes [x0, y0, x1, y1] from top to bottom.
 * Ink is counted row by row; the peaks of that profile are the lines' bodies and the valleys
 * between them the cuts, so lines that touch (vowel points, descenders) are still separated.
 * @param {Uint8Array} grey  width*height grey values
 */
export function findLines(grey, width, height) {
  const thr = otsu(grey);
  const ink = new Uint8Array(grey.length);
  for (let i = 0; i < grey.length; i++) ink[i] = grey[i] <= thr ? 1 : 0;
  // ignore the outer 2% (page edges, rulings) when looking for lines
  const mx = Math.round(width * 0.02);
  const rows = new Float64Array(height);
  for (let y = 0; y < height; y++) { let n = 0; for (let x = mx; x < width - mx; x++) n += ink[y * width + x]; rows[y] = n; }
  // line height estimate: the dominant period of the profile (autocorrelation)
  const prof = smooth(rows, 1);
  const mean = prof.reduce((a, b) => a + b, 0) / height;
  let period = 0, bestC = -Infinity;
  for (let p = 8; p < Math.min(200, height / 2); p++) {
    let c = 0;
    for (let y = 0; y + p < height; y++) c += (prof[y] - mean) * (prof[y + p] - mean);
    c /= height - p;
    if (c > bestC) { bestC = c; period = p; }
  }
  if (!period) return [];
  // peaks at least 0.6 periods apart, valleys between neighbouring peaks
  const s = smooth(rows, Math.max(1, Math.round(period / 6)));
  const maxS = Math.max(...s);
  const peaks = [];
  for (let y = 1; y < height - 1; y++) {
    if (s[y] < maxS * 0.12 || s[y] < s[y - 1] || s[y] < s[y + 1]) continue;
    if (peaks.length && y - peaks.at(-1) < period * 0.6) { if (s[y] > s[peaks.at(-1)]) peaks[peaks.length - 1] = y; continue; }
    peaks.push(y);
  }
  const cuts = [];
  for (let k = 0; k + 1 < peaks.length; k++) {
    let at = peaks[k], low = Infinity;
    for (let y = peaks[k]; y <= peaks[k + 1]; y++) if (s[y] < low) { low = s[y]; at = y; }
    cuts.push(at);
  }
  const lines = [];
  peaks.forEach((p, k) => {
    const y0 = k ? cuts[k - 1] : Math.max(0, Math.round(p - period * 0.75));
    const y1 = k < cuts.length ? cuts[k] : Math.min(height - 1, Math.round(p + period * 0.75));
    // horizontal extent: columns with ink in this band
    const cols = new Float64Array(width);
    for (let y = y0; y <= y1; y++) for (let x = 0; x < width; x++) cols[x] += ink[y * width + x];
    const need = Math.max(1, (y1 - y0) * 0.04);
    let x0 = mx, x1 = width - mx - 1;
    while (x0 < x1 && cols[x0] < need) x0++;
    while (x1 > x0 && cols[x1] < need) x1--;
    if (x1 - x0 > period) lines.push([Math.max(0, x0 - 4), y0, Math.min(width - 1, x1 + 4), y1]);
  });
  return lines;
}

/**
 * Greedy CTC decoding with positions. `probs[t][c]` for T frames over C labels (0 = blank).
 * Returns the characters with the frames they span and their confidence (mean top probability).
 * @returns {{label:number, t0:number, t1:number, conf:number}[]}
 */
export function ctcDecode(probs, T, C) {
  const out = [];
  let prev = 0;
  for (let t = 0; t < T; t++) {
    let best = 0, p = -1;
    for (let c = 0; c < C; c++) { const v = probs[t * C + c]; if (v > p) { p = v; best = c; } }
    if (best !== 0 && best === prev && out.length) {
      const o = out.at(-1); o.t1 = t; o.sum += p; o.n++;
    } else if (best !== 0) {
      out.push({ label: best, t0: t, t1: t, sum: p, n: 1 });
    }
    prev = best;
  }
  return out.map(({ label, t0, t1, sum, n }) => ({ label, t0, t1, conf: sum / n }));
}

// The model's own editorial signs ([ ] ( ) { } | ˙ and private symbols) follow its training
// transcriptions, not the edition's notation, where [ ] ( ) < > have fixed meanings. They are
// dropped: additions, deletions and lacunae are for the editor to mark. Ligatures are spelled out.
const SPELL = { 'ﭏ': 'אל', 'ײ': 'יי', '׃': ':', '’': "'", '”': '"', '׳': "'" };
const KEEP = /^[\u05d0-\u05ea\u05b0-\u05c2'":.?\-]$/;
export function asNotation(ch) {
  if (/^\s$/.test(ch)) return ' ';
  const c = SPELL[ch] ?? ch;
  return [...c].every((x) => KEEP.test(x)) ? c : '';
}

/** The uncertainty circle of the editorial notation (א֯ – קריאה מסופקת). */
export const DOUBT = '֯';

/**
 * The words of one line from the recogniser's decoded characters.
 * The network reads the line image left to right, so for Hebrew the characters are put in
 * reading order by taking them right to left; spaces split the words. Every word keeps the box it
 * was read from, and every letter whose confidence is below `doubt` gets the circle ֯.
 * @param {{label:number,t0:number,t1:number,conf:number}[]} chars  ctcDecode output
 * @param {Record<string,string>} labels  label index -> character(s)
 * @param {[number,number,number,number]} box  the line's box in the image
 * @param {{frames:number, inputWidth:number, pad:number}} geo  network output frames, padded input width, padding
 * @returns {{text:string, conf:number, box:[number,number,number,number]}[]}
 */
export function lineWords(chars, labels, box, { frames, inputWidth, pad }, doubt = 0.5) {
  const [x0, y0, x1, y1] = box;
  const netScale = inputWidth / frames;
  const inScale = (x1 - x0) / Math.max(1, inputWidth - 2 * pad);
  const toX = (f) => x0 + Math.min(Math.max((f * netScale - pad) * inScale, 0), x1 - x0);
  const words = [];
  let cur = null;
  const flush = () => {
    if (cur && /[א-ת]/.test(cur.text)) {
      words.push({ text: cur.text, conf: Math.round(cur.conf * 100), box: [Math.round(cur.l), y0, Math.round(cur.r), y1] });
    }
    cur = null;
  };
  for (let k = chars.length - 1; k >= 0; k--) {
    const c = chars[k];
    const ch = asNotation(labels[c.label] ?? '');
    if (!ch) continue;
    if (!ch.trim()) { flush(); continue; }
    const l = toX(c.t0), r = toX(c.t1 + 1);
    const mark = c.conf < doubt && /[א-ת]/.test(ch) ? DOUBT : '';
    if (!cur) cur = { text: '', conf: 1, l, r };
    cur.text += ch + mark;
    cur.conf = Math.min(cur.conf, c.conf);
    cur.l = Math.min(cur.l, l);
    cur.r = Math.max(cur.r, r);
  }
  flush();
  return words;
}
