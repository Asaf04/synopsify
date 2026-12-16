// In-browser parallel matcher for the Yerushalmi and the Amoraic midrashim.
//
// Sefaria's search needs exact spelling, and Galilean texts spell differently from Babylonian and
// Mishnaic witnesses, so their parallels are matched here: both sides are reduced to spelling-blind
// word forms (normalize.js), and corpus passages are scored by the rare words they share with a
// window of the user's text (BM25). A retelling shares names and distinctive words, rarely whole
// phrases, and the shared words cluster in one stretch of the text: hence the windows.

import { normText } from './normalize.js';

const K1 = 1.2, B = 0.75;

export class Corpus {
  /** @param {{books:{t:string, he:string, cat:string, segs:[string,string][]}[]}} data  from scripts/build-corpus.mjs */
  constructor(data) {
    this.books = data.books;
    const segBook = [], segRef = [], segLen = [], skip = [];
    const vocab = new Map();
    const post = [];
    let total = 0;
    data.books.forEach((b, bi) => {
      for (const [ref, words] of b.segs) {
        const id = segRef.length;
        segBook.push(bi);
        segRef.push(ref);
        // the first segment of each Yerushalmi halakha is the Mishnah it discusses (checked on 522
        // halakhot: all are mostly Mishnah word pairs, against 2% of later segments). A Mishnah quoted in
        // the Yerushalmi is not a Yerushalmi parallel, so it is never offered.
        skip.push(b.cat === 'yerushalmi' && isMishnahSegment(ref) ? 1 : 0);
        const ws = words.split(' ');
        segLen.push(ws.length);
        total += ws.length;
        for (const w of new Set(ws)) {
          let k = vocab.get(w);
          if (k === undefined) { k = post.length; vocab.set(w, k); post.push([]); }
          post[k].push(id);
        }
      }
    });
    this.N = segRef.length;
    this.segBook = Uint16Array.from(segBook);
    this.segRef = segRef;
    this.skip = Uint8Array.from(skip);
    this.avg = total / Math.max(this.N, 1);
    this.lenNorm = Float32Array.from(segLen, (l) => (K1 + 1) / (1 + K1 * (1 - B + B * l / this.avg)));
    this.vocab = vocab;
    this.post = post.map((p) => Int32Array.from(p));
    this.idf = Float32Array.from(post, (p) => Math.log((this.N - p.length + 0.5) / (p.length + 0.5)));
  }

  /** Full Sefaria ref of a segment: "Jerusalem Talmud Berakhot 1:1:2", "Eikhah Rabbah, Petichta 3". */
  ref(id) {
    const r = this.segRef[id];
    return this.books[this.segBook[id]].t + (r.startsWith(',') ? r : ` ${r}`);
  }

  /**
   * Corpus passages sharing rare words with the text.
   * @param {string|string[]} text  raw text, or already normalized words
   * @returns {{ref:string, book:string, he:string, cat:string, score:number, shared:number, words:string[], cover:number}[]}
   */
  match(text, { window = 40, step = 20, maxDf = 0.02, minShared = 4, top = 40 } = {}) {
    const q = Array.isArray(text) ? text : normText(text);
    if (q.length < minShared) return [];
    const acc = new Float32Array(this.N);
    const cnt = new Uint16Array(this.N);
    const best = new Map(); // seg → {score, shared, start}
    const limit = Math.max(3, Math.floor(this.N * maxDf));
    const starts = [];
    for (let s = 0; s === 0 || s + window <= q.length + step - 1; s += step) { starts.push(s); if (s + window >= q.length) break; }
    for (const s of starts) {
      const touched = [];
      for (const w of new Set(q.slice(s, s + window))) {
        const k = this.vocab.get(w);
        if (k === undefined) continue;
        const p = this.post[k];
        if (p.length > limit) continue; // common words say nothing about a parallel
        const idf = this.idf[k];
        for (let i = 0; i < p.length; i++) {
          const id = p[i];
          if (this.skip[id]) continue;
          if (cnt[id] === 0) touched.push(id);
          acc[id] += idf * this.lenNorm[id];
          cnt[id]++;
        }
      }
      for (const id of touched) {
        if (cnt[id] >= minShared) {
          const b = best.get(id);
          if (!b || acc[id] > b.score) best.set(id, { score: acc[id], shared: cnt[id], start: s });
        }
        acc[id] = 0;
        cnt[id] = 0;
      }
    }
    const out = [...best.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, top);
    return out.map(([id, b]) => {
      const book = this.books[this.segBook[id]];
      const win = new Set(q.slice(b.start, b.start + window));
      const words = [];
      for (const w of win) { const k = this.vocab.get(w); if (k !== undefined && this.post[k].length <= limit && hasSeg(this.post[k], id)) words.push(w); }
      return { ref: this.ref(id), book: book.t, he: book.he, cat: book.cat, score: b.score, shared: b.shared, words, cover: b.shared / Math.max(rareCount(this, win, limit), 1) };
    });
  }
}

/** "10:1:1" — the first segment of a Yerushalmi halakha. */
export const isMishnahSegment = (ref) => /^\d+:\d+:1$/.test(ref.trim());

function hasSeg(p, id) {
  let lo = 0, hi = p.length - 1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (p[m] === id) return true; if (p[m] < id) lo = m + 1; else hi = m - 1; }
  return false;
}
function rareCount(c, set, limit) {
  let n = 0;
  for (const w of set) { const k = c.vocab.get(w); if (k !== undefined && c.post[k].length <= limit) n++; }
  return n;
}
