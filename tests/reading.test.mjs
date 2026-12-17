import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsFromPage, readingText, linkTokens, tokenAt, tokenRange } from '../src/lib/reading.js';

const box = (x) => ({ x0: x, y0: 10, x1: x + 20, y1: 30 });
const page = {
  blocks: [{ paragraphs: [{ lines: [
    { words: [{ text: 'מאימתי', confidence: 91.4, bbox: box(200) }, { text: 'קורין\u200f|', confidence: 40, bbox: box(150) }] },
    { words: [{ text: ' ', confidence: 0, bbox: box(0) }, { text: '||', confidence: 30, bbox: box(5) }, { text: '28', confidence: 70, bbox: box(9) }] },
    { words: [{ text: 'את', confidence: 88, bbox: box(100) }, { text: 'שמע', confidence: 77, bbox: box(60) }] },
  ] }] }],
};

test('words of a page, with boxes scaled back to the original image', () => {
  const words = wordsFromPage(page, 2);
  assert.deepEqual(words.map((w) => [w.text, w.conf, w.line]), [['מאימתי', 91, 0], ['קורין', 40, 0], ['את', 88, 1], ['שמע', 77, 1]]);
  assert.deepEqual(words[0].box, [100, 5, 110, 15]);
  assert.equal(readingText(words), 'מאימתי קורין\nאת שמע');
});

test('a corrected transcription stays linked to the words it was read from', () => {
  const words = wordsFromPage(page);
  // one word corrected, one added, one removed
  const link = linkTokens(words, 'מאימתי קורין את\nקריאת');
  assert.deepEqual(link, [0, 1, 2, 3]);
  assert.deepEqual(linkTokens(words, 'מאימתי קורין חדש את שמע'), [0, 1, null, 2, 3]);
  assert.deepEqual(linkTokens(words, 'מאימתי את שמע'), [0, 2, 3]);
  assert.deepEqual(linkTokens([], 'אחד'), [null]);
});

test('token under the caret, and the characters of a token', () => {
  const text = 'מאימתי קורין\nאת שמע';
  assert.equal(tokenAt(text, 0), 0);
  assert.equal(tokenAt(text, 3), 0);
  assert.equal(tokenAt(text, 6), 0);   // right after the word
  assert.equal(tokenAt(text, 7), 1);
  assert.equal(tokenAt(text, text.length), 3);
  assert.deepEqual(tokenRange(text, 2), [13, 15]);
  assert.equal(tokenRange(text, 9), null);
});
