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

// ---- reviewing a reading: editing one word, and its certainty (the circle ֯ of the notation) ----

const DOUBT = '֯';
const LETTER = /[א-ת]/;
const MARK = /[֑-ׇ]/;

/** `text` with token k replaced by `value` (trimmed; empty removes the token). */
export function replaceToken(text, k, value) {
  const r = tokenRange(text, k);
  if (!r) return text;
  const v = value.trim();
  if (v) return text.slice(0, r[0]) + v + text.slice(r[1]);
  // removing: take the space after it (or before it, at the end of a line)
  let a = r[0], b = r[1];
  if (/[ \t]/.test(text[b] || '')) b++;
  else if (/[ \t]/.test(text[a - 1] || '')) a--;
  return text.slice(0, a) + text.slice(b);
}

/**
 * The letters of a word, each with its marks: [{ letter, marks, doubt }]. Characters that are not
 * letters (punctuation, an abbreviation's geresh) come as items with letter: false.
 */
export function lettersOf(word) {
  const out = [];
  for (const ch of word) {
    if (ch === DOUBT && out.length) out.at(-1).doubt = true;
    else if (MARK.test(ch) && out.length) out.at(-1).marks += ch;
    else out.push({ ch, marks: '', doubt: false, letter: LETTER.test(ch) });
  }
  return out;
}

const joinLetters = (ls) => ls.map((l) => l.ch + l.marks + (l.doubt ? DOUBT : '')).join('');

/** Does the word carry a doubt circle? */
export const hasDoubt = (word) => word.includes(DOUBT);

/** The word with the circle on every letter (on = true) or on none. */
export function setDoubt(word, on) {
  return joinLetters(lettersOf(word).map((l) => ({ ...l, doubt: on && l.letter })));
}

/** The word with the circle on letter i (index into lettersOf) switched. */
export function toggleLetterDoubt(word, i) {
  return joinLetters(lettersOf(word).map((l, j) => (j === i && l.letter ? { ...l, doubt: !l.doubt } : l)));
}

// ---- joining and splitting words (the transcription and the boxes they were read from) ----

/** `text` with token k and token k+1 joined into one word (the space or line break between them removed). */
export function joinTokens(text, k) {
  const a = tokenRange(text, k), b = tokenRange(text, k + 1);
  if (!a || !b) return text;
  return text.slice(0, a[1]) + text.slice(b[0]);
}

/** `text` with token k split in two after its first `at` characters. */
export function splitToken(text, k, at) {
  const r = tokenRange(text, k);
  if (!r || at <= 0 || at >= r[1] - r[0]) return text;
  return text.slice(0, r[0] + at) + ' ' + text.slice(r[0] + at);
}

const letterCount = (s) => (s.match(/[א-ת]/g) || []).length;

/** Re-number the confirmed words after words were merged or split at index i (delta: -1 or +1). */
function shiftSure(sure, i, delta, keep) {
  const out = [];
  for (const s of sure || []) {
    if (s < i || (s === i && keep)) out.push(s);
    else if (s > i + (delta < 0 ? 1 : 0)) out.push(s + delta);
  }
  return out;
}

/**
 * The reading with words i and i+1 merged into one: their texts joined, one box around both (if
 * they are on the same line; otherwise the first word's box), the lower confidence.
 */
export function mergeWords(reading, i) {
  const ws = reading.words, a = ws[i], b = ws[i + 1];
  if (!a || !b) return reading;
  const box = a.line === b.line
    ? [Math.min(a.box[0], b.box[0]), Math.min(a.box[1], b.box[1]), Math.max(a.box[2], b.box[2]), Math.max(a.box[3], b.box[3])]
    : a.box;
  const merged = { ...a, text: a.text + b.text, conf: Math.min(a.conf, b.conf), box };
  const sure = reading.sure || [];
  const bothSure = sure.includes(i) && sure.includes(i + 1);
  return { ...reading, words: [...ws.slice(0, i), merged, ...ws.slice(i + 2)], sure: shiftSure(sure, i, -1, bothSure) };
}

/**
 * The reading with word i split into two words with texts `first` and `second` (reading order).
 * Hebrew runs right to left, so the first part takes the right side of the box, in proportion to
 * its letters.
 */
export function splitWord(reading, i, first, second) {
  const w = reading.words[i];
  if (!w) return reading;
  const [x0, y0, x1, y1] = w.box;
  const n1 = letterCount(first), n2 = letterCount(second);
  const frac = n1 + n2 ? n1 / (n1 + n2) : 0.5;
  const cut = Math.round(x1 - frac * (x1 - x0));
  const a = { ...w, text: first, box: [cut, y0, x1, y1] };
  const b = { ...w, text: second, box: [x0, y0, cut, y1] };
  const sure = reading.sure || [];
  const wasSure = sure.includes(i);
  const shifted = shiftSure(sure, i, +1, wasSure);
  if (wasSure) shifted.push(i + 1);
  return { ...reading, words: [...reading.words.slice(0, i), a, b, ...reading.words.slice(i + 1)], sure: shifted.sort((p, q) => p - q) };
}
