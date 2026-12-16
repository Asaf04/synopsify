// Building a synopsis: witnesses in, aligned slots + units + variants out.
// The rules for variants, lacunae and the deviating-sigla row are those of the synoptic-edition
// skill's synopsis.py, so the screen and the .xlsx export agree with editions made by the skill.

import { alignAll } from './align.js';
import { tokenize, canonicalSource, autoSiglum } from './input.js';
import { clean, isLacuna, sameReading } from './hebrew.js';

/** Hebrew numeral labels for units: א … ט, י, יא … טו, טז … */
export function hebNum(n) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = '';
  if (n >= 100) { s += hundreds[Math.min(4, Math.floor(n / 100))]; n %= 100; }
  if (n === 15) return s + 'טו';
  if (n === 16) return s + 'טז';
  return s + tens[Math.floor(n / 10)] + ones[n % 10];
}

// Words that usually open a new syntactic unit in rabbinic texts.
const OPENERS = new Set(['ר', 'רבי', 'רבן', 'וחכמים', 'וחכמ', 'חכמים', 'אמר', 'אמ', 'דברי', 'שנאמר', 'שנ',
  'מעשה', 'כיוצא', 'אחרים', 'תני', 'תנו', 'תניא', 'אלא', 'מאימתי', 'מאמתי', 'הלכה', 'ואם', 'אם', 'אין', 'כיצד']);
const SPEAKER = new Set(['ר', 'רבי', 'רבן', 'וחכמים', 'וחכמ', 'חכמים', 'אחרים']);

/**
 * Proposed unit boundaries: after a slot where a witness ends a sentence (`:` or `.`), or before
 * a word that opens a new statement (a speaker, a scriptural quotation, "מעשה"…).
 * @returns {[string, number, number][]} [label, start, end], covering all slots
 */
export function proposeUnits(slots, { minLen = 4 } = {}) {
  const N = slots[0]?.length ?? 0;
  const breakAfter = new Array(N).fill(false);
  const word = (i) => {
    // the majority reading of a column, cleaned
    const counts = new Map();
    for (const row of slots) { const t = row[i]; if (t && !isLacuna(t)) { const c = clean(t); counts.set(c, (counts.get(c) || 0) + 1); } }
    let best = '', n = 0;
    for (const [c, k] of counts) if (k > n) { best = c; n = k; }
    return best;
  };
  for (let i = 0; i < N - 1; i++) {
    if (slots.some((row) => row[i] && /[:׃]$/.test(row[i]))) breakAfter[i] = true;
    const w = word(i + 1);
    if (OPENERS.has(w)) {
      // a speaker formula opens a unit only when it is followed by a name/verb, not inside "דברי ר' מאיר"
      const prev = word(i);
      if (SPEAKER.has(w) && (prev === 'דברי' || prev === 'ר' || prev === 'רבי' || prev === 'בן')) continue;
      if (w === 'אלא' || w === 'אם' || w === 'אין' || w === 'ואם') continue; // too common: only with punctuation
      breakAfter[i] = true;
    }
  }
  const units = [];
  let s = 0;
  for (let i = 0; i < N; i++) {
    if ((breakAfter[i] && i - s + 1 >= minLen) || i === N - 1) {
      units.push([hebNum(units.length + 1), s, i]);
      s = i + 1;
    }
  }
  return units;
}

/** Re-label units in order after an edit. */
export function relabel(units) {
  return units.map(([, s, e], k) => [hebNum(k + 1), s, e]);
}

/** Toggle a unit boundary after slot i. */
export function toggleBoundary(units, i) {
  const k = units.findIndex(([, s, e]) => s <= i && i <= e);
  if (k < 0) return units;
  const [, s, e] = units[k];
  if (i === e) {
    if (k === units.length - 1) return units;        // the last slot always ends a unit
    const merged = [units[k][0], s, units[k + 1][2]];
    return relabel([...units.slice(0, k), merged, ...units.slice(k + 2)]);
  }
  return relabel([...units.slice(0, k), ['', s, i], ['', i + 1, e], ...units.slice(k + 1)]);
}

/**
 * @param {{name:string, siglum?:string, group?:string, text:string}[]} input  base witness first
 */
export function buildSynopsis(input, opts = {}) {
  const taken = new Set();
  const witnesses = input.map((w) => {
    const siglum = (w.siglum || '').trim() || autoSiglum(w.name, taken);
    taken.add(siglum);
    return { name: w.name, siglum, group: w.group || 'משנה', source: canonicalSource(w.text), tokens: tokenize(w.text) };
  });
  const { slots, spans } = alignAll(witnesses.map((w) => w.tokens), opts.align);
  return finish({ title: opts.title || '', witnesses, slots, spans, units: proposeUnits(slots) });
}

/** Derive variants, coverage and the deviating-sigla row. Call again after any manual edit. */
export function finish(syn) {
  const { witnesses, slots, spans } = syn;
  const N = slots[0]?.length ?? 0;
  const covered = slots.map(() => new Array(N).fill(false));
  spans.forEach((list, w) => list.forEach(({ s, e, at }) => { for (let i = s; i <= e; i++) if (i !== at) covered[w][i] = true; }));
  const base = slots[0];
  const isVariant = (w, i) => {
    if (w === 0 || covered[w][i]) return false;
    const a = slots[w][i], b = base[i];
    if (a != null && isLacuna(a)) return false;
    if (a != null && a.replace(/[[\]()?.]/g, '').trim() === '' && b == null) return false;
    if (a == null && b == null) return false;
    if (a == null || b == null) return true;
    return !sameReading(a, b);
  };
  const variant = slots.map((row, w) => row.map((_, i) => isVariant(w, i)));
  const diffs = Array.from({ length: N }, (_, i) => witnesses.filter((_, w) => variant[w][i]).map((x) => x.siglum));
  // reproduction check: every row must give back its transcription exactly
  const problems = [];
  witnesses.forEach((w, k) => {
    const got = slots[k].filter((t) => t != null).join(' ');
    if (got !== w.source) problems.push({ witness: w.name, got });
  });
  return { ...syn, N, covered, variant, diffs, problems };
}

/** Text of each witness inside each unit (for the unit view and export). */
export function unitTexts(syn) {
  return syn.units.map(([label, s, e]) => ({
    label, s, e,
    texts: syn.slots.map((row, w) => row.slice(s, e + 1).filter((t, k) => t != null && !syn.covered[w][s + k]).join(' ')),
  }));
}

/** Flat list of variants against the base: [{slot, unit, base, reading, witness}] */
export function variantList(syn) {
  const unitOf = [];
  for (const [label, s, e] of syn.units) for (let i = s; i <= e; i++) unitOf[i] = label;
  const out = [];
  for (let i = 0; i < syn.N; i++) {
    for (let w = 1; w < syn.witnesses.length; w++) {
      if (syn.variant[w][i]) out.push({ slot: i, unit: unitOf[i], base: syn.slots[0][i], reading: syn.slots[w][i], witness: syn.witnesses[w].name, siglum: syn.witnesses[w].siglum });
    }
  }
  return out;
}

/** Move a reading one slot towards `dir` (-1 / +1) when that slot is empty: manual correction. */
export function nudge(syn, w, i, dir) {
  const j = i + dir;
  if (j < 0 || j >= syn.N || syn.slots[w][j] != null || syn.slots[w][i] == null) return syn;
  const slots = syn.slots.map((r) => r.slice());
  slots[w][j] = slots[w][i];
  slots[w][i] = null;
  const spans = syn.spans.map((l, k) => (k === w ? l.filter((x) => x.at !== i) : l));
  return dropEmptyColumns(finish({ ...syn, slots, spans }));
}

/** Remove columns that no witness uses (after manual moves) and fix units/spans. */
export function dropEmptyColumns(syn) {
  const keep = [];
  for (let i = 0; i < syn.N; i++) if (syn.slots.some((r, w) => r[i] != null || syn.covered[w][i])) keep.push(i);
  if (keep.length === syn.N) return syn;
  const map = new Map(keep.map((old, k) => [old, k]));
  const remap = (i, dir) => { while (!map.has(i) && i >= 0 && i < syn.N) i += dir; return map.get(i); };
  const slots = syn.slots.map((r) => keep.map((i) => r[i]));
  const spans = syn.spans.map((l) => l.map(({ s, e, at }) => ({ s: remap(s, 1), e: remap(e, -1), at: map.get(at) })));
  const units = relabel(syn.units.map(([l, s, e]) => [l, remap(s, 1), remap(e, -1)]).filter(([, s, e]) => s != null && e != null && s <= e));
  return finish({ ...syn, slots, spans, units });
}
