// Word-level comparison of Hebrew witness readings.
// Everything here is pure and framework-free so it runs in the browser and under node --test.

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
const NIQQUD = /[֑-ׇ]/g;            // cantillation and vowel points
// Transcription notation that does not change the reading: brackets, uncertainty marks, punctuation.
const NOTATION = /[[\](){}?.,:;!·׃־|/\\]/g;
const GERESH = /['׳`’]/g;
const GERSHAYIM = /["״”]/g;
const PREFIXES = 'והבלמשכד';

/** A lacuna or damaged reading: `<...>`, `<..`, `..>`, `..`, `...`. */
export function isLacuna(t) {
  return t != null && (/[<>]/.test(t) || /\.\./.test(t));
}

/** The letters of a lacuna token that are actually legible, and where they sit. */
export function legible(t) {
  // `שו<..`  → prefix "שו"; `..>ר` → suffix "ר"; `ה<..>ם` → both; `<...>` → nothing.
  const s = t.replace(/\?/g, '');
  const m = /^([^<>.]*)[<.][^>]*?(?:[.>]+)([^<>.]*)$/.exec(s);
  if (!m) return { pre: clean(s), post: '' };
  return { pre: clean(m[1]), post: clean(m[2]) };
}

/** Comparison form: no notation, no geresh/gershayim, no niqqud, final letters normalised. */
export function clean(t) {
  if (t == null) return '';
  return t
    .replace(NIQQUD, '')
    .replace(NOTATION, '')
    .replace(GERESH, '')
    .replace(GERSHAYIM, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .trim();
}

/** Spelling-insensitive skeleton: drop matres lectionis (ו, י, א) after the first letter. */
export function skeleton(c) {
  return c.length <= 1 ? c : c[0] + c.slice(1).replace(/[ויא]/g, '');
}

export function isAbbrev(t) {
  return t != null && /['׳]$/.test(t.replace(/[?.:\])]+$/, ''));
}

const LA = new Int32Array(256), LB = new Int32Array(256);
function lev(a, b) {
  if (a.length > 250 || b.length > 250) return Math.abs(a.length - b.length) + Math.min(a.length, b.length);
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = LA, cur = LB;
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const d = prev[j - 1] + (ai === b.charCodeAt(j - 1) ? 0 : 1);
      const x = prev[j] + 1, y = cur[j - 1] + 1;
      cur[j] = d < x ? (d < y ? d : y) : (x < y ? x : y);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[b.length];
}

const ratio = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);

const memo = new Map();

/**
 * Similarity of two readings in [0, 1]. 1 = same word as far as the edition is concerned.
 * Lacunae are handled by the aligner, not here.
 */
export function similarity(a, b) {
  const key = a + '\u0000' + b;
  let v = memo.get(key);
  if (v === undefined) {
    v = sim(a, b);
    if (memo.size > 200000) memo.clear();
    memo.set(key, v);
  }
  return v;
}

const infoCache = new Map();
function info(t) {
  let v = infoCache.get(t);
  if (!v) {
    const c = clean(t);
    v = { c, s: skeleton(c), ab: isAbbrev(t) };
    if (infoCache.size > 50000) infoCache.clear();
    infoCache.set(t, v);
  }
  return v;
}

function sim(a, b) {
  if (a === b) return 1;
  const A = info(a), B = info(b);
  const ca = A.c, cb = B.c;
  if (!ca || !cb) return ca === cb ? 0.6 : 0.1;
  if (ca === cb) return 1;
  // Abbreviation with a geresh that matches the start of the other word: אומ' ~ אומרים.
  if (A.ab && cb.startsWith(ca)) return 0.92;
  if (B.ab && ca.startsWith(cb)) return 0.92;
  const sa = A.s, sb = B.s;
  if (sa === sb) return 0.9;                                     // plene / defective spelling
  // One extra prefix letter (conjunction, article, preposition): וסימן ~ סימן.
  if (ca.length > 1 && PREFIXES.includes(ca[0]) && ca.slice(1) === cb) return 0.85;
  if (cb.length > 1 && PREFIXES.includes(cb[0]) && cb.slice(1) === ca) return 0.85;
  if (sa.length > 1 && PREFIXES.includes(sa[0]) && skeleton(ca.slice(1)) === sb) return 0.8;
  if (sb.length > 1 && PREFIXES.includes(sb[0]) && skeleton(cb.slice(1)) === sa) return 0.8;
  let r = Math.max(ratio(ca, cb), ratio(sa, sb) * 0.95);
  // Abbreviations of words with a different ending (שמע' ~ שמעון) or truncations.
  if (A.ab && ca.length >= 2 && cb.startsWith(ca.slice(0, 2))) r = Math.max(r, 0.6);
  if (B.ab && cb.length >= 2 && ca.startsWith(cb.slice(0, 2))) r = Math.max(r, 0.6);
  return Math.min(r, 0.84);
}

/** How well the legible part of a lacuna token fits a word: 0 when nothing is legible. */
export function lacunaFit(part, word, where) {
  if (!part) return 0;
  const c = clean(word);
  if (!c) return 0;
  if (where === 'pre' ? c.startsWith(part) : c.endsWith(part)) return Math.min(1, 0.5 + part.length / (c.length + 1));
  const piece = where === 'pre' ? c.slice(0, part.length) : c.slice(-part.length);
  return ratio(part, piece) * 0.6;
}

// ---- Rules used to decide whether a reading is a variant (ported from synopsis.py) -------------

// \u05AF (א֯) marks an uncertain letter: it does not make a different reading
const normVar = (x) => x.replace(/[[\]()?.\u05AF]/g, '').trim();

/** Same reading for the purposes of the variant list: ignores `[ ] ( ) ? .`, the uncertainty circle and geresh abbreviations. */
export function sameReading(a, b) {
  a = normVar(a); b = normVar(b);
  if (a === b) return true;
  if (a.endsWith("'")) return b.startsWith(a.slice(0, -1));
  return false;
}
