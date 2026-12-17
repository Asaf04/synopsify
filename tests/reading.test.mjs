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

test('replaceToken edits, splits and removes one word', async () => {
  const { replaceToken } = await import('../src/lib/reading.js');
  assert.equal(replaceToken('אבג דהו\nזחט', 1, 'דה'), 'אבג דה\nזחט');
  assert.equal(replaceToken('אבג דהו זחט', 1, ' ד הו '), 'אבג ד הו זחט');
  assert.equal(replaceToken('אבג דהו זחט', 1, ''), 'אבג זחט');
  assert.equal(replaceToken('אבג דהו', 1, ''), 'אבג');
  assert.equal(replaceToken('אבג', 5, 'x'), 'אבג');
});

test('doubt circles: whole word, single letter, marks kept', async () => {
  const { setDoubt, toggleLetterDoubt, hasDoubt, lettersOf } = await import('../src/lib/reading.js');
  const C = '֯';
  assert.equal(setDoubt('מלמד', true), `מ${C}ל${C}מ${C}ד${C}`);
  assert.equal(setDoubt(`מ${C}למד`, false), 'מלמד');
  assert.equal(setDoubt("ר'", true), `ר${C}'`, 'the geresh gets no circle');
  assert.equal(toggleLetterDoubt('מלמד', 1), `מל${C}מד`);
  assert.equal(toggleLetterDoubt(`מל${C}מד`, 1), 'מלמד');
  assert.equal(toggleLetterDoubt('בָּא', 0), `בָּ${C}א`, 'circle after the letter\'s vowel');
  assert.ok(hasDoubt(`א${C}`) && !hasDoubt('א'));
  assert.equal(lettersOf(`בָּ${C}א`).length, 2);
});

test('joinTokens and splitToken', async () => {
  const { joinTokens, splitToken } = await import('../src/lib/reading.js');
  assert.equal(joinTokens('אב גד הו', 0), 'אבגד הו');
  assert.equal(joinTokens('אב\nגד הו', 0), 'אבגד הו', 'a word broken over a line');
  assert.equal(joinTokens('אב גד', 1), 'אב גד', 'no next word');
  assert.equal(splitToken('אבגד הו', 0, 2), 'אב גד הו');
  assert.equal(splitToken('אבגד', 0, 0), 'אבגד');
  assert.equal(splitToken('אבגד', 0, 4), 'אבגד');
});

test('mergeWords and splitWord keep boxes and confirmations', async () => {
  const { mergeWords, splitWord } = await import('../src/lib/reading.js');
  const reading = {
    words: [
      { text: 'אב', conf: 90, box: [200, 0, 300, 20], line: 0 },
      { text: 'גד', conf: 40, box: [100, 2, 180, 22], line: 0 },
      { text: 'הו', conf: 95, box: [0, 0, 80, 20], line: 0 },
    ],
    sure: [0, 2],
  };
  const m = mergeWords(reading, 0);
  assert.equal(m.words.length, 2);
  assert.deepEqual(m.words[0], { text: 'אבגד', conf: 40, box: [100, 0, 300, 22], line: 0 });
  assert.deepEqual(m.sure, [1], 'word 2 is now word 1; the merged word was not fully confirmed');

  const s = splitWord(m, 0, 'אב', 'גד');
  assert.equal(s.words.length, 3);
  assert.deepEqual(s.words[0].box, [200, 0, 300, 22], 'first part on the right');
  assert.deepEqual(s.words[1].box, [100, 0, 200, 22]);
  assert.deepEqual(s.sure, [2]);
});
