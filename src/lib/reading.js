// A witness read from an image: the words the reader found, each with the box it was read from,
// and the link from the (possibly corrected) transcription back to those boxes.

import { tokenize } from './input.js';
import { similarity } from './hebrew.js';

/**
 * Words of a Tesseract page, in reading order, with their boxes in the original image's pixels.
 * @param {object} page   Tesseract's `data` (with `blocks`)
 * @param {number} scale  how much the image was enlarged before reading
 * @returns {{text:string, conf:number, box:[number,number,number,number], line:number}[]}
 */
export function wordsFromPage(page, scale = 1) {
  const out = [];
  let line = 0;
  for (const block of page.blocks || []) {
    for (const par of block.paragraphs || []) {
      for (const ln of par.lines || []) {
        let any = false;
        for (const w of ln.words || []) {
          // direction marks and column rules are dropped; a "word" with no Hebrew letter is a
          // speck, a ruling or a folio number, not text
          const text = (w.text || '').replace(/[\u200e\u200f\u202a-\u202e|¦]/g, '').trim();
          if (!/[\u05d0-\u05ea]/.test(text)) continue;
          const b = w.bbox;
          out.push({ text, conf: Math.round(w.confidence), box: [b.x0, b.y0, b.x1, b.y1].map((v) => Math.round(v / scale)), line });
          any = true;
        }
        if (any) line++;
      }
    }
  }
  return out;
}

/** The transcription the words make: one line of text per line in the image. */
export function readingText(words) {
  const lines = [];
  for (const w of words) (lines[w.line] ||= []).push(w.text);
  return lines.filter(Boolean).map((l) => l.join(' ')).join('\n');
}

/**
 * For each token of `text`, the index of the word it was read from, or null for a token the user
 * added. Edits keep their link: the tokens are aligned to the words, and a changed word stays
 * tied to the word it replaced.
 */
export function linkTokens(words, text) {
  const toks = tokenize(text);
  const n = words.length, m = toks.length;
  if (!n || !m) return new Array(m).fill(null);
  // edit-distance alignment; substituting similar words is cheap, unrelated ones cost a little
  // less than a deletion plus an insertion, so a corrected word stays on its box
  const GAP = 1;
  const sub = (i, j) => (words[i].text === toks[j] ? 0 : 1.9 - similarity(words[i].text, toks[j]) * 0.9);
  const W = m + 1;
  const d = new Float64Array((n + 1) * W);
  for (let i = 1; i <= n; i++) d[i * W] = i * GAP;
  for (let j = 1; j <= m; j++) d[j] = j * GAP;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      d[i * W + j] = Math.min(d[(i - 1) * W + j - 1] + sub(i - 1, j - 1), d[(i - 1) * W + j] + GAP, d[i * W + j - 1] + GAP);
    }
  }
  const link = new Array(m).fill(null);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (d[i * W + j] === d[(i - 1) * W + j - 1] + sub(i - 1, j - 1)) { link[j - 1] = i - 1; i--; j--; }
    else if (d[i * W + j] === d[(i - 1) * W + j] + GAP) i--;
    else j--;
  }
  return link;
}

/** The index of the token at character position `pos` of `text` (the one before it at a space). */
export function tokenAt(text, pos) {
  const before = text.slice(0, pos);
  const k = tokenize(before).length;
  const inWord = pos < text.length && /\S/.test(text[pos]) && /\S$/.test(before);
  return Math.max(0, inWord ? k - 1 : k - (/\S$/.test(before) ? 1 : 0));
}

/** Character range [start, end) of token k in `text`. */
export function tokenRange(text, k) {
  const re = /\S+/g;
  let m, i = 0;
  while ((m = re.exec(text))) { if (i++ === k) return [m.index, m.index + m[0].length]; }
  return null;
}
