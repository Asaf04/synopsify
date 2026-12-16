// Alignment quality against the gold synopses in tests/fixtures (built with the synoptic-edition skill).
// Usage: node tests/score.mjs [--verbose]
// Metric: sum-of-pairs. For every pair of witnesses, the set of (token a, token b) pairs that share
// a column. Precision/recall/F1 of the engine's pairs against the gold pairs.
import { readFileSync, readdirSync } from 'node:fs';
import { alignAll } from '../src/lib/align.js';

export function pairs(slots, covered = null) {
  // token index of each witness at each column
  const idx = slots.map((row) => { let k = 0; return row.map((t) => (t == null ? -1 : k++)); });
  const set = new Set();
  for (let a = 0; a < slots.length; a++) {
    for (let b = a + 1; b < slots.length; b++) {
      for (let c = 0; c < slots[0].length; c++) {
        if (idx[a][c] >= 0 && idx[b][c] >= 0) set.add(`${a}:${idx[a][c]}-${b}:${idx[b][c]}`);
      }
    }
  }
  return set;
}

export function scoreFixture(fx, opts) {
  const seqs = fx.witnesses.map((w) => w.slots.filter((t) => t != null));
  const { slots } = alignAll(seqs, opts);
  const gold = pairs(fx.witnesses.map((w) => w.slots));
  const mine = pairs(slots);
  let hit = 0;
  for (const p of mine) if (gold.has(p)) hit++;
  const P = hit / mine.size, R = hit / gold.size;
  return { P, R, F: (2 * P * R) / (P + R), slots, gold: fx.witnesses.map((w) => w.slots), N: slots[0].length, goldN: gold.size };
}

export function loadFixtures() {
  const dir = new URL('./fixtures/', import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: f, ...JSON.parse(readFileSync(new URL(f, dir), 'utf8')) }));
}

if ((process.argv[1] || '').endsWith('score.mjs')) {
  const verbose = process.argv.includes('--verbose');
  let sum = 0;
  for (const fx of loadFixtures()) {
    const r = scoreFixture(fx);
    sum += r.F;
    console.log(`${fx.file}: P=${r.P.toFixed(3)} R=${r.R.toFixed(3)} F1=${r.F.toFixed(3)}  slots ${r.N} (gold ${fx.witnesses[0].slots.length})`);
    if (verbose) {
      // print disagreements: tokens of witness w aligned to a different base-witness token than in gold
      const toks = (rows) => rows.map((row) => { let k = 0; return row.map((t) => (t == null ? -1 : k++)); });
      const gi = toks(r.gold), mi = toks(r.slots);
      for (let w = 1; w < r.slots.length; w++) {
        const g = new Map(), m = new Map();
        r.gold[0].forEach((_, c) => { if (gi[w][c] >= 0) g.set(gi[w][c], gi[0][c]); });
        r.slots[0].forEach((_, c) => { if (mi[w][c] >= 0) m.set(mi[w][c], mi[0][c]); });
        const seqW = r.gold[w].filter((t) => t != null), seq0 = r.gold[0].filter((t) => t != null);
        for (const [t, b] of g) {
          const mb = m.has(t) ? m.get(t) : -1;
          if (mb !== b) console.log(`  w${w} "${seqW[t]}": gold↔${b < 0 ? '—' : seq0[b]}  mine↔${mb < 0 ? '—' : seq0[mb]}`);
        }
      }
    }
  }
}
