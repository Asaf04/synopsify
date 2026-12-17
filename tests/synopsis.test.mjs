import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFixtures, scoreFixture } from './score.mjs';
import { buildSynopsis, toggleBoundary, nudge, shiftRest, canMove, hebNum, variantList } from '../src/lib/synopsis.js';
import { parsePasted, autoSiglum, splitSelection } from '../src/lib/input.js';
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

test('moving a word together with everything after it', () => {
  const syn = buildSynopsis([
    { name: 'א', text: 'אחד יקיים ושנים יוצא ויתן כתובה' },
    { name: 'ב', text: 'אחד יקיים ושלשה יוצא ויתן כתובה' },
    { name: 'ג', text: 'אחד יקיים וש<..>יצא ויתן כתובה' },
  ]);
  const w = 2;
  const lac = syn.slots[w].findIndex((t) => t && t.includes('<'));
  const [s, e] = [syn.spans[w][0].s, syn.spans[w][0].e];
  assert.ok(s <= lac && lac <= e);
  // forward: the row reaches the last column, so a column is added
  assert.ok(canMove(syn, w, s, 1, true));
  assert.ok(!canMove(syn, w, s, 1)); // alone it has nowhere to go
  const fwd = shiftRest(syn, w, s, 1);
  assert.equal(fwd.N, syn.N + 1);
  assert.deepEqual(fwd.problems, []);
  assert.deepEqual(fwd.spans[w].map((x) => [x.s, x.e]), [[s + 1, e + 1]]);
  assert.equal(fwd.slots[w].at(-1), 'כתובה');
  assert.equal(fwd.slots[w][s], null);
  // and back again: the added column empties and is dropped
  const back = shiftRest(fwd, w, s + 1, -1);
  assert.equal(back.N, syn.N);
  assert.deepEqual(back.slots, syn.slots);
  assert.deepEqual(back.problems, []);
  // the first reading has nothing before it
  assert.equal(shiftRest(syn, 0, 0, -1), syn);
});

test('moving selected text out to a witness of its own', () => {
  const text = 'המדיר את אשתו יקיים שלשה\nוטיקן 130\nהמדיר את אשתו יקיים שנים יוציא\nפירקוביץ 187';
  const start = text.indexOf('וטיקן'), end = text.indexOf('\nפירקוביץ');
  const r = splitSelection(text, start, end);
  assert.equal(r.name, 'וטיקן 130');
  assert.equal(r.text, 'המדיר את אשתו יקיים שנים יוציא');
  assert.equal(r.rest, 'המדיר את אשתו יקיים שלשה\nפירקוביץ 187');
  // a selection without a name line keeps all its text; mid-line cuts join with a space
  const m = splitSelection('אחד שנים שלשה', 4, 8);
  assert.deepEqual(m, { rest: 'אחד שלשה', name: null, text: 'שנים' });
});

test('an uncertain letter (circle) is not a variant', () => {
  assert.ok(sameReading('קו\u05AFרין', 'קורין'));
  assert.ok(!sameReading('קורים', 'קורין'));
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

// ---------- possible parallels (Sefaria), offline with a fake fetch ----------
import { queryPhrases, findParallels, sectionOf, workRef, singleWitness, near } from '../src/lib/parallels.js';

test('query phrases come from the majority reading', () => {
  const fx = loadFixtures()[0];
  const syn = buildSynopsis(fx.witnesses.map((w) => ({ name: w.name, text: w.source })));
  const ph = queryPhrases(syn);
  assert.ok(ph.length >= 5 && ph.length <= 8, `got ${ph.length}`);
  for (const p of ph) {
    const w = p.split(' ');
    assert.equal(w.length, 4);
    assert.ok(w.every((x) => /^[\u05d0-\u05ea]{2,}$/.test(x)), p);
    assert.ok(w.every((x, i) => !i || !x.startsWith(w[i - 1])), `cut-off word in ${p}`);
  }
});

test('refs: editions merge, sections group', () => {
  assert.equal(workRef('Tosefta Berakhot (Lieberman) 1:1'), 'Tosefta Berakhot 1:1');
  assert.equal(sectionOf('Tosefta Berakhot (Lieberman) 1:1'), 'Tosefta Berakhot 1');
  assert.equal(sectionOf('Berakhot 2b:8'), 'Berakhot 2b');
  assert.equal(sectionOf('Jerusalem Talmud Berakhot 1:1:2'), 'Jerusalem Talmud Berakhot 1:1');
});

test('parallels: source identified, links and shared phrases ranked, late works dropped', async () => {
  const hit = (ref, path) => ({ _source: { ref, heRef: ref, path, exact: 'משעה שבני אדם נכנסין לאכול פתן' } });
  const searches = {
    0: [hit('Tosefta Berakhot (Lieberman) 1:1', 'Tosefta/Seder Zeraim/Tosefta Berakhot'), hit('Berakhot 2b:8', 'Talmud/Bavli/Seder Zeraim/Berakhot'), hit('Yalkut Shimoni on Torah 1:1', 'Midrash/Aggadah/Yalkut Shimoni on Torah')],
    1: [hit('Tosefta Berakhot 1:1', 'Tosefta/Seder Zeraim/Tosefta Berakhot'), hit('Berakhot 2b:5', 'Talmud/Bavli/Seder Zeraim/Berakhot'), hit('Tosefta Kifshutah on Berakhot 1:1:1', 'Tosefta/Commentary')],
    2: [hit('Tosefta Berakhot (Lieberman) 1:2', 'Tosefta/Seder Zeraim/Tosefta Berakhot')],
    3: [],
  };
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push(url);
    if (url.endsWith('/api/search-wrapper')) {
      const k = PH.indexOf(JSON.parse(init.body).query);
      return { ok: true, json: async () => ({ hits: { hits: searches[k] || [] } }) };
    }
    return { ok: true, json: async () => ({ links: [
      { category: 'Mishnah', type: 'related', ref: 'Mishnah Berakhot 1:1', sourceHeRef: 'משנה ברכות א׳:א׳' },
      { category: 'Commentary', type: 'commentary', ref: 'Minchat Bikkurim on Tosefta Berakhot 1:1' },
    ] }) };
  };
  const PH = ['א ב ג ד', 'ה ו ז ח', 'ט י כ ל', 'מ נ ס ע'];
  const r = await findParallels({ N: 0, slots: [] }, { phrases: PH, fetch: fakeFetch, gap: 0 });
  assert.equal(sectionOf(r.home[0].ref), 'Tosefta Berakhot 1');
  const refs = r.parallels.map((p) => p.ref);
  assert.equal(sectionOf(refs[0]), 'Berakhot 2b', 'two shared phrases rank first');
  assert.equal(r.parallels[0].shared, 2);
  assert.ok(refs.includes('Mishnah Berakhot 1:1'), 'Sefaria link added');
  assert.ok(!refs.some((x) => /Yalkut|Kifshutah|Minchat|Tosefta Berakhot/.test(x)), refs.join(', '));
  assert.equal(calls.filter((u) => u.endsWith('/api/search-wrapper')).length, 4);
});

test('one witness is enough to search for parallels', () => {
  const ph = queryPhrases(singleWitness(loadFixtures()[0].witnesses[0].source));
  assert.ok(ph.length >= 5, `got ${ph.length}`);
  assert.ok(ph.every((p) => p.split(' ').length === 4));
});

test('a sugya spans neighbouring amudim; a passage the next chapter', () => {
  assert.ok(near('Bava Metzia 59a', 'Bava Metzia 59b'));
  assert.ok(near('Bava Metzia 59b', 'Bava Metzia 60b'));
  assert.ok(!near('Bava Metzia 59b', 'Bava Metzia 62a'));
  assert.ok(!near('Bava Metzia 59b', 'Bava Kamma 59b'));
  assert.ok(near('Mishnah Nedarim 10', 'Mishnah Nedarim 11'));
  assert.ok(!near('Mishnah Nedarim 10', 'Mishnah Nedarim 12'));
});

test('abbreviations are skipped, not phrase breakers; formulae are not searched', () => {
  const ms = 'א"ר יוחנן מפני מה נחרבה ירושלים אמ\' ר\' יוחנן מפני שדנו בה דין תורה אמר ליה רב פפא';
  const ph = queryPhrases(singleWitness(ms), { max: 8 });
  assert.ok(ph.length >= 2, ph.join(' | '));
  assert.ok(ph.every((p) => !/["']/.test(p)));
  assert.ok(!ph.some((p) => p === 'אמר ליה רב פפא'), 'pure formula');
});

test('Bavli: anthologies never taken for the source; mesorat hashas links count', async () => {
  const hit = (ref, path) => ({ _source: { ref, heRef: ref, path, exact: 'x' } });
  const BM = 'Talmud/Bavli/Seder Nezikin/Bava Metzia';
  const EY = 'Midrash/Aggadah/Ein Yaakov';
  const searches = [
    [hit('Ein Yaakov, Bava Metzia 4:11', EY), hit('Bava Metzia 59b:2', BM)],
    [hit('Ein Yaakov, Bava Metzia 4:11', EY), hit('Bava Metzia 59b:3', BM), hit('Jerusalem Talmud Moed Katan 3:1:6', 'Talmud/Yerushalmi/Seder Moed/Jerusalem Talmud Moed Katan')],
    [hit('Ein Yaakov, Bava Metzia 4:11', EY), hit('Bava Metzia 60a:1', BM), hit('Jerusalem Talmud Moed Katan 3:1:6', 'Talmud/Yerushalmi/Seder Moed/Jerusalem Talmud Moed Katan')],
  ];
  const PH = ['a', 'b', 'c'];
  const fakeFetch = async (url, init) => {
    if (url.endsWith('/api/search-wrapper')) return { ok: true, json: async () => ({ hits: { hits: searches[PH.indexOf(JSON.parse(init.body).query)] } }) };
    return { ok: true, json: async () => ({ links: [{ category: 'Talmud', type: 'mesorat hashas', ref: 'Sanhedrin 68a:4' }] }) };
  };
  const r = await findParallels({ N: 0, slots: [] }, { phrases: PH, fetch: fakeFetch, gap: 0 });
  assert.ok(r.home.every((h) => /^Bava Metzia/.test(h.ref)), r.home.map((h) => h.ref).join(', '));
  assert.ok(r.home.some((h) => h.ref === 'Bava Metzia 60a:1'), 'the next amud belongs to the sugya');
  const refs = r.parallels.map((p) => p.ref);
  assert.ok(refs.includes('Sanhedrin 68a:4'), refs.join(', '));
  assert.ok(refs.includes('Jerusalem Talmud Moed Katan 3:1:6'));
  assert.ok(!refs.some((x) => /Ein Yaakov|Bava Metzia/.test(x)));
});

// ---------- local matcher (Yerushalmi, Amoraic midrash) ----------
import { normWord, normText } from '../src/lib/normalize.js';
import { Corpus } from '../src/lib/localParallels.js';

test('normalized forms ignore Galilean vs Babylonian spelling', () => {
  const same = [['לאכול', 'לוכל'], ['ויתב', 'יתב'], ['שנים', 'שנין'], ['במערתא', 'במערתה'], ['פיתן', 'פתן'], ['מלכא', 'מלכה']];
  for (const [a, b] of same) assert.equal(normWord(a), normWord(b), `${a} ~ ${b}`);
  assert.notEqual(normWord('אבקולס'), normWord('זכריה'));
  assert.equal(normWord('לא'), null);
  assert.notEqual(normWord('שהכהנים'), normWord('הכהנים'), 'prefixes stay: stripping them merged too much');
  assert.deepEqual(normText('אָמַר, רבי יוחנן!'), ['אמר', 'רבי', 'יוחנן'].map(normWord).filter(Boolean));
});

test('local matcher finds a retelling by shared rare words', () => {
  const filler = (n) => Array.from({ length: n }, (_, i) => `מלה${'אבגדהוזחטיכלמנסעפצקרשת'[i % 22]}${'אבגדהוזחטי'[Math.floor(i / 22) % 10]}`).join(' ');
  const seg = (s) => normText(s).join(' ');
  const data = { books: [
    { t: 'Eikhah Rabbah', he: 'איכה רבה', cat: 'midrash', segs: [
      ['4:3', seg('ההוא גברא דהוה רחמיה קמצא ובעל דבביה בר קמצא עבד סעודתא אמר ליה לשמעיה זיל אייתי לי קמצא ' + filler(5))],
      ['4:4', seg('אמר רבי זכריה בן אבקולס ענוותנותו של רבי זכריה החריבה את ביתנו ' + filler(8))],
    ] },
    { t: 'Jerusalem Talmud Berakhot', he: 'תלמוד ירושלמי ברכות', cat: 'yerushalmi', segs: Array.from({ length: 60 }, (_, i) => [`1:${i + 1}`, seg(filler(40))]) },
  ] };
  const c = new Corpus(data);
  const bavli = 'אקמצא ובר קמצא חרוב ירושלים דההוא גברא דרחמיה קמצא ובעל דבביה בר קמצא עבד סעודתא אמ\' ליה לשמעיה זיל אייתי לי קמצא אזל אייתי ליה בר קמצא';
  const hits = c.match(bavli);
  assert.equal(hits[0].ref, 'Eikhah Rabbah 4:3');
  assert.ok(hits[0].shared >= 6, `shared ${hits[0].shared}`);
  assert.ok(!hits.some((h) => h.ref.startsWith('Jerusalem')), 'no chance matches in unrelated text');
});

import { yerushalmiGemara } from '../src/lib/parallels.js';
test('a Yerushalmi parallel is its discussion, never the Mishnah it quotes', () => {
  assert.equal(yerushalmiGemara('Jerusalem Talmud Nedarim 10:1:1'), 'Jerusalem Talmud Nedarim 10:1:2');
  assert.equal(yerushalmiGemara('Jerusalem Talmud Nedarim 10:1:1-4'), 'Jerusalem Talmud Nedarim 10:1:2-4');
  assert.equal(yerushalmiGemara('Jerusalem Talmud Nedarim 10:1:3'), null);
  assert.equal(yerushalmiGemara('Mishnah Nedarim 10:1'), null);
  const seg = (s) => normText(s).join(' ');
  const mishnah = 'נערה המאורסה אביה ובעלה מפירין נדריה הפר האב ולא הפר הבעל לא הפר הבעל והפר האב אינו מופר';
  const c = new Corpus({ books: [{ t: 'Jerusalem Talmud Nedarim', he: 'תלמוד ירושלמי נדרים', cat: 'yerushalmi', segs: [
    ['10:1:1', seg(mishnah)],
    ['10:1:2', seg('הלכה מניין שאביה ובעלה מפירין נדריה ' + mishnah.slice(30))],
  ] }] });
  const refs = c.match(mishnah, { maxDf: 1, minShared: 3 }).map((h) => h.ref);
  assert.ok(!refs.includes('Jerusalem Talmud Nedarim 10:1:1'), refs.join());
  assert.ok(refs.includes('Jerusalem Talmud Nedarim 10:1:2'), refs.join());
});
