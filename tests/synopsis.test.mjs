import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFixtures, scoreFixture } from './score.mjs';
import { buildSynopsis, toggleBoundary, nudge, hebNum, variantList } from '../src/lib/synopsis.js';
import { parsePasted, autoSiglum } from '../src/lib/input.js';
import { similarity, sameReading, isLacuna, legible } from '../src/lib/hebrew.js';
import { buildWorkbook } from '../src/lib/xlsx.js';

const fixtures = loadFixtures();
// Pairwise agreement with the gold editions made with the synoptic-edition skill. These are
// regression floors, a little below the current scores (0.994 / 0.899 / 0.955).
const FLOOR = { 'tosefta-berakhot-1.json': 0.98, 'tosefta-berakhot-2.json': 0.88, 'tosefta-berakhot-3.json': 0.93 };

for (const fx of fixtures) {
  test(`${fx.file}: alignment agrees with the gold edition`, () => {
    const { F } = scoreFixture(fx);
    assert.ok(F >= FLOOR[fx.file], `F1 ${F.toFixed(3)} < ${FLOOR[fx.file]}`);
  });

  test(`${fx.file}: pasted text → witnesses → every row reproduces its transcription`, () => {
    const paste = 'תוספתא\n\n' + fx.witnesses.map((w) => `${w.name}\n${w.source}`).join('\n\n');
    const { witnesses } = parsePasted(paste);
    assert.deepEqual(witnesses.map((w) => w.name), fx.witnesses.map((w) => w.name));
    assert.ok(witnesses.every((w) => w.group === 'תוספתא'));
    const syn = buildSynopsis(witnesses);
    assert.deepEqual(syn.problems, []);
    // units cover all slots in order
    assert.equal(syn.units[0][1], 0);
    assert.equal(syn.units.at(-1)[2], syn.N - 1);
    for (let k = 1; k < syn.units.length; k++) assert.equal(syn.units[k][1], syn.units[k - 1][2] + 1);
  });
}

test('parser: group headings, parallels, multi-line texts', () => {
  const { witnesses } = parsePasted(`משנה
כ"י קאופמן
מאימתי קורין את שמע
בערבית משעה שהכהנים נכנסים

כ"י פרמא
מאמתי קורין את שמע בערבים

בבלי
כ"י מינכן 95
מאימתי קורין את שמע בערבין

מקבילות
ירושלמי ברכות א א
מאימתי קורין את שמע בערב`);
  assert.deepEqual(witnesses.map((w) => [w.name, w.group, w.role]), [
    ['כ"י קאופמן', 'משנה', 'witness'],
    ['כ"י פרמא', 'משנה', 'witness'],
    ['כ"י מינכן 95', 'בבלי', 'witness'],
    ['ירושלמי ברכות א א', 'בבלי', 'parallel'],
  ]);
  assert.equal(witnesses[0].text, 'מאימתי קורין את שמע\nבערבית משעה שהכהנים נכנסים');
});

test('sigla are short and unique', () => {
  const taken = new Set();
  const s = ['כ"י וינה', 'כ"י ערפורט', 'דפוס ראשון', 'קטע גניזה G14 (T-S F1(1).119)', 'כ"י ונציה'].map((n) => {
    const x = autoSiglum(n, taken); taken.add(x); return x;
  });
  assert.deepEqual(s.slice(0, 4), ['ו', 'ע', 'ד', 'G14']);
  assert.equal(new Set(s).size, s.length);
});

test('Hebrew word similarity', () => {
  assert.equal(similarity('אומ\'', 'אומרים'), 0.92);           // geresh abbreviation
  assert.ok(similarity('שבתו?ת?', 'שבתות') === 1);              // uncertainty marks
  assert.ok(similarity('לאכול', 'לאכל') >= 0.9);                 // plene / defective
  assert.ok(similarity('וסימן', 'סימן') >= 0.85);                // prefix letter
  assert.ok(similarity('אדם', 'אדן') > 0.6);                     // final letter typo
  assert.ok(similarity('בלילי', 'בערבי') < 0.55);
  assert.ok(sameReading("וחכמ'", 'וחכמים'));
  assert.ok(!sameReading('הכוכבים:', 'הכוכבים'));               // as in synopsis.py
  assert.ok(isLacuna('<...>') && isLacuna('שו<..') && isLacuna('..>ר') && !isLacuna("ר'"));
  assert.deepEqual(legible('שו<..'), { pre: 'שו', post: '' });
  assert.deepEqual(legible('..>זרת'), { pre: '', post: 'זרת' });
});

test('lacunae are kept whole and never count as variants', () => {
  const syn = buildSynopsis([
    { name: 'א', text: 'הלכה לפני הפסח אסורה ואחר כך מותרת' },
    { name: 'ב', text: 'הלכ<...> ואחר כך מותרת' },
  ]);
  assert.deepEqual(syn.problems, []);
  const row = syn.slots[1];
  const at = row.indexOf('הלכ<...>');
  assert.equal(at, 0);
  assert.ok(!syn.variant[1][at]);
});

test('unit boundaries toggle and relabel', () => {
  let units = [['א', 0, 9]];
  units = toggleBoundary(units, 4);
  assert.deepEqual(units, [['א', 0, 4], ['ב', 5, 9]]);
  units = toggleBoundary(units, 4);
  assert.deepEqual(units, [['א', 0, 9]]);
  assert.deepEqual([1, 10, 15, 16, 19, 22].map(hebNum), ['א', 'י', 'טו', 'טז', 'יט', 'כב']);
});

test('moving a word into an empty neighbouring slot', () => {
  const syn = buildSynopsis([{ name: 'א', text: 'אמר רבי מאיר' }, { name: 'ב', text: 'אמר ר\' יהודה בן בתירא מאיר' }]);
  const i = syn.slots[1].indexOf('מאיר');
  const moved = nudge(syn, 1, i, -1);
  assert.deepEqual(moved.problems, []);
  assert.equal(moved.slots[1].filter(Boolean).join(' '), syn.witnesses[1].source);
  assert.equal(nudge(syn, 0, 0, -1), syn); // nothing to move into
});

test('variant list and Excel workbook', async () => {
  const fx = fixtures[0];
  const syn = buildSynopsis(fx.witnesses.map((w) => ({ name: w.name, group: w.group, text: w.source })), { title: 'בדיקה' });
  const vars = variantList(syn);
  assert.ok(vars.length > 50);
  const wb = await buildWorkbook(syn, [{ role: 'parallel', group: 'ירושלמי', name: 'ירושלמי', text: 'מקבילה' }]);
  assert.deepEqual(wb.worksheets.map((s) => s.name), ['סינופסיס מילים', 'סינופסיס יחידות', 'חילופי נוסח', 'תעתיקים כלשונם', 'מקבילות']);
  const ws = wb.worksheets[0];
  // mirrored columns: slot 1 sits just left of the name column, reading right to left
  const N = syn.N;
  const row = [];
  for (let c = N; c >= 1; c--) { const v = ws.getCell(5, c).value; if (v && v !== '—') row.push(v); }
  assert.equal(row.join(' '), syn.witnesses[0].source);
  assert.equal(ws.getCell(5, N + 1).value, fx.witnesses[0].name);
});

test('parser: a working document with links, page labels and empty sigla', () => {
  const long = (w) => `${w} נערה המאורסה אביה ובעלה מפירין נדריה הפר האב ולא הפר הבעל הפר הבעל ולא הפר האב אינו מופר`;
  const doc = [
    'משנה - כתבי יד שלמים', '',
    '483 - דה רוסי 138', '', '<https://www.nli.org.il/he/discover/manuscripts/x>', '', 'עמוד 138', '   ', '', long('פרק י\''), '',
    '7903', '',
    '8182 - Biblioteque nationale de France Heb. 364', 'https://gallica.bnf.fr/ark:/12148/x', 'P. 211v', '', long(''), '',
    'משנה - פרגמנטים', '1707 CUL T-S E 1.87-88', long('<...>'), '', long('ב'), '',
    'ירושלמי', '7319 (ליידן)', '', 'בבלי', 'מינכן 95', '', long(''), '',
    'Parma, AS: Fr. ebr. 11', '\\', '', long(''),
  ].join('\n');
  const { witnesses, skipped } = parsePasted(doc);
  assert.deepEqual(witnesses.map((w) => [w.name, w.group]), [
    ['483 - דה רוסי 138', 'משנה - כתבי יד שלמים'],
    ['8182 - Biblioteque nationale de France Heb. 364', 'משנה - כתבי יד שלמים'],
    ['1707 CUL T-S E 1.87-88', 'משנה - פרגמנטים'],
    ['מינכן 95', 'בבלי'],
    ['Parma, AS: Fr. ebr. 11', 'בבלי'],
  ]);
  assert.equal(witnesses[2].text.split('\n').length, 2); // two paragraphs of one fragment
  assert.deepEqual(skipped, ['7903', '7319 (ליידן)']);
});
