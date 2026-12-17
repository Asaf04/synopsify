import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLines, ctcDecode, otsu } from '../src/lib/lines.js';

/** A synthetic column: `n` lines of text 14px high every 30px, with specks (vowel points) between. */
function page(n, { width = 300, top = 20, pitch = 30 } = {}) {
  const height = top * 2 + n * pitch;
  const g = new Uint8Array(width * height).fill(235);
  const dot = (x, y) => { if (y >= 0 && y < height) g[y * width + x] = 30; };
  for (let k = 0; k < n; k++) {
    const y0 = top + k * pitch;
    for (let y = y0; y < y0 + 14; y++) for (let x = 20; x < width - 20; x++) if ((x >> 3) % 3) dot(x, y);
    for (let x = 25; x < width - 25; x += 11) dot(x, y0 + 19); // a vowel point under the line
  }
  return { g, width, height };
}

test('finds every line of a column, top to bottom, even with points between lines', () => {
  const { g, width, height } = page(12);
  const lines = findLines(g, width, height);
  assert.equal(lines.length, 12);
  lines.forEach(([x0, y0, x1, y1], k) => {
    const body = 20 + k * 30;
    assert.ok(y0 <= body && y1 >= body + 13, `line ${k}: ${y0}-${y1} covers ${body}-${body + 13}`);
    assert.ok(x0 <= 20 && x1 >= 270);
  });
  // lines do not overlap
  for (let k = 1; k < lines.length; k++) assert.ok(lines[k][1] >= lines[k - 1][3]);
});

test('Otsu splits ink from parchment', () => {
  const g = new Uint8Array([20, 25, 30, 220, 230, 240, 235]);
  const t = otsu(g);
  assert.ok(t >= 30 && t < 220);
});

test('CTC decoding keeps where each letter was read and how sure the reader was', () => {
  // frames: blank, a, a, blank, b, b, b(low), blank, b    (labels: 0 blank, 1 a, 2 b)
  const rows = [[0.9, 0.05, 0.05], [0.1, 0.8, 0.1], [0.2, 0.7, 0.1], [0.9, 0.05, 0.05],
    [0.1, 0.1, 0.8], [0.1, 0.1, 0.8], [0.3, 0.2, 0.5], [0.8, 0.1, 0.1], [0.2, 0.1, 0.7]];
  const out = ctcDecode(Float32Array.from(rows.flat()), rows.length, 3);
  assert.deepEqual(out.map((o) => [o.label, o.t0, o.t1]), [[1, 1, 2], [2, 4, 6], [2, 8, 8]]);
  assert.ok(Math.abs(out[1].conf - 0.7) < 1e-6);
});

test('lineWords: reading order, word boxes and the doubt circle', async () => {
  const { lineWords, DOUBT } = await import('../src/lib/lines.js');
  // image left to right: "בג" (frames 0-3), space (5), "א" (7-8); Hebrew reads right to left
  const labels = { 1: 'א', 2: 'ב', 3: 'ג', 4: ' ' };
  const chars = [
    { label: 3, t0: 0, t1: 1, conf: 0.9 },
    { label: 2, t0: 2, t1: 3, conf: 0.3 },
    { label: 4, t0: 5, t1: 5, conf: 0.99 },
    { label: 1, t0: 7, t1: 8, conf: 0.95 },
  ];
  // 10 frames over a 120 px input with 10 px padding each side; the line is 200 px wide at x=100
  const words = lineWords(chars, labels, [100, 50, 300, 80], { frames: 10, inputWidth: 120, pad: 10 });
  assert.equal(words.length, 2);
  assert.equal(words[0].text, 'א');
  assert.equal(words[1].text, `ב${DOUBT}ג`);
  assert.equal(words[1].conf, 30);
  assert.ok(words[0].box[0] > words[1].box[2], 'the first word is to the right of the second');
  assert.deepEqual([words[0].box[1], words[0].box[3]], [50, 80]);
});

test('asNotation keeps letters, vowels and punctuation; drops signs the notation reserves', async () => {
  const { asNotation } = await import('../src/lib/lines.js');
  assert.equal(asNotation('א'), 'א');
  assert.equal(asNotation('ָ'), 'ָ');
  assert.equal(asNotation(':'), ':');
  assert.equal(asNotation('['), '');
  assert.equal(asNotation('('), '');
  assert.equal(asNotation('{'), '');
  assert.equal(asNotation('‏'), '');
  assert.equal(asNotation('ﭏ'), 'אל');
  assert.equal(asNotation(' '), ' ');
});
