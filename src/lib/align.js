// Progressive multiple alignment of witnesses into word slots.
//
// The base witness becomes the first profile: one column per word. Every further witness is aligned
// to the whole profile (all witnesses aligned so far) with an affine-gap global alignment. A word with
// no counterpart opens a new column; a column with no counterpart in the witness becomes `null`.
// Lacuna tokens (`<...>`, `שו<..`, `..>ר`) may cover several columns at once.

import { similarity, isLacuna, legible, lacunaFit } from './hebrew.js';

export const DEFAULTS = {
  gapOpen: -1.4,       // first word missing / added
  gapExtend: -0.15,    // each further word in the same run (whole clauses go missing)
  lacunaSpan: 10,      // most columns one lacuna token may cover
  lacunaExtra: -0.12,  // per extra covered column
  threshold: 0.55,     // similarity at which a match neither gains nor loses
};

const NEG = -1e9;

// A word the scribe deleted, `(ערומים)`, still aligns but should not steer the alignment.
const weight = (t) => (/^\(.*\)[.:]?$/.test(t) ? 0.3 : 1);

/** Representative readings of a column, for scoring a new word against it. */
function colReadings(col) {
  const out = [];
  for (const t of col) if (t != null && !isLacuna(t) && !out.includes(t)) out.push(t);
  return out;
}

/**
 * @param {string[][]} seqs  token lists, base first
 * @param {object} [opts]
 * @returns {{ slots: (string|null)[][], spans: {s:number,e:number,at:number}[][] }}
 */
export function alignAll(seqs, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  // cols[c] = array of tokens, one per witness aligned so far
  let cols = seqs[0].map((t) => [t]);
  const spans = [[]];
  for (let w = 1; w < seqs.length; w++) {
    const { ops } = alignOne(cols, seqs[w], o);
    const next = [];
    const sp = [];
    const pad = w; // number of witnesses already in each column
    let c = 0;
    for (const op of ops) {
      if (op.type === 'M') {
        for (let k = 0; k < op.span; k++) {
          const col = cols[op.col + k].slice();
          col.push(k === op.at ? seqs[w][op.tok] : null);
          next.push(col);
        }
        if (op.span > 1) sp.push({ s: next.length - op.span, e: next.length - 1, at: next.length - op.span + op.at });
        c = op.col + op.span;
      } else if (op.type === 'X') {
        const col = cols[op.col].slice();
        col.push(null);
        next.push(col);
        c = op.col + 1;
      } else {
        const col = new Array(pad).fill(null);
        col.push(seqs[w][op.tok]);
        next.push(col);
        // a new column shifts earlier witnesses' spans
      }
    }
    if (c !== cols.length) throw new Error('alignment did not consume every column');
    // Re-index spans of earlier witnesses onto the new column numbering.
    const map = [];
    let ni = 0;
    for (const op of ops) {
      if (op.type === 'Y') { ni++; continue; }
      const n = op.type === 'M' ? op.span : 1;
      for (let k = 0; k < n; k++) map[op.col + k] = ni++;
    }
    for (const list of spans) for (const s of list) { s.s = map[s.s]; s.e = map[s.e]; s.at = map[s.at]; }
    spans.push(sp);
    cols = next;
  }
  const slots = seqs.map((_, w) => cols.map((col) => col[w]));
  return { slots, spans };
}

/** Align one token sequence against the profile columns. */
export function alignOne(cols, toks, o = DEFAULTS) {
  const n = cols.length, m = toks.length;
  const reps = cols.map(colReadings);
  // Share of witnesses that have a word in the column: skipping a sparse column is cheap.
  const occ = cols.map((col) => {
    let k = 0;
    for (const t of col) if (t != null) k++;
    return Math.max(0.15, k / col.length);
  });

  const W = m + 1;
  const M = new Float64Array((n + 1) * W).fill(NEG);
  const X = new Float64Array((n + 1) * W).fill(NEG); // column skipped (witness lacks the word)
  const Y = new Float64Array((n + 1) * W).fill(NEG); // token inserted (new column)
  const MK = new Int16Array((n + 1) * W);             // span used to reach M
  const MA = new Int16Array((n + 1) * W);             // offset of the token inside the span
  const best = (i, j) => Math.max(M[i * W + j], X[i * W + j], Y[i * W + j]);
  M[0] = 0;

  const matchScore = (i, j) => {
    const r = reps[i];
    if (!r.length) return 0; // column of lacunae only
    let s = 0, wt = 1;
    for (const t of r) {
      const v = similarity(toks[j], t);
      if (v > s) { s = v; wt = weight(t); }
    }
    return (s - o.threshold) * 2 * Math.min(wt, weight(toks[j]));
  };

  const lac = toks.map((t) => (isLacuna(t) ? legible(t) : null));
  const fit = (j, i, where) => {
    let s = 0;
    for (const t of reps[i]) s = Math.max(s, lacunaFit(lac[j][where], t, where));
    return s;
  };

  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const p = i * W + j;
      if (i > 0) {
        const q = (i - 1) * W + j;
        const g = occ[i - 1];
        X[p] = Math.max(M[q] + o.gapOpen * g, X[q] + o.gapExtend * g, Y[q] + o.gapOpen * g);
      }
      if (j > 0) {
        const q = p - 1;
        Y[p] = Math.max(M[q] + o.gapOpen, Y[q] + o.gapExtend, X[q] + o.gapOpen);
      }
      if (i > 0 && j > 0) {
        if (!lac[j - 1]) {
          M[p] = best(i - 1, j - 1) + matchScore(i - 1, j - 1);
          MK[p] = 1;
        } else {
          const { pre, post } = lac[j - 1];
          const maxK = Math.min(o.lacunaSpan, i);
          for (let k = 1; k <= maxK; k++) {
            const first = i - k, last = i - 1;
            let s = 0.05 + o.lacunaExtra * (k - 1);
            if (pre) s += (fit(j - 1, first, 'pre') - 0.5) * 2;
            if (post) s += (fit(j - 1, last, 'post') - 0.5) * 2;
            const v = best(first, j - 1) + s;
            if (v > M[p]) {
              M[p] = v; MK[p] = k;
              MA[p] = !pre && post ? k - 1 : 0;
            }
          }
        }
      }
    }
  }

  // Traceback
  const ops = [];
  let i = n, j = m;
  let state = argmax(M[i * W + j], X[i * W + j], Y[i * W + j]);
  while (i > 0 || j > 0) {
    const p = i * W + j;
    if (state === 0) {
      const k = MK[p];
      ops.push({ type: 'M', col: i - k, tok: j - 1, span: k, at: MA[p] });
      i -= k; j -= 1;
      state = argmax(M[i * W + j], X[i * W + j], Y[i * W + j]);
    } else if (state === 1) {
      const q = (i - 1) * W + j, g = occ[i - 1];
      ops.push({ type: 'X', col: i - 1 });
      const v = X[p];
      state = near(v, X[q] + o.gapExtend * g) ? 1 : near(v, M[q] + o.gapOpen * g) ? 0 : 2;
      i -= 1;
    } else {
      const q = p - 1;
      ops.push({ type: 'Y', tok: j - 1 });
      const v = Y[p];
      state = near(v, Y[q] + o.gapExtend) ? 2 : near(v, M[q] + o.gapOpen) ? 0 : 1;
      j -= 1;
    }
  }
  ops.reverse();
  return { ops, score: best(n, m) };
}

const near = (a, b) => Math.abs(a - b) < 1e-9;
function argmax(a, b, c) {
  return a >= b && a >= c ? 0 : b >= c ? 1 : 2;
}
