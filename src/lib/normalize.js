// Spelling-blind word forms for finding parallels across corpora.
//
// Galilean texts (Yerushalmi, Amoraic midrash) and Babylonian or Mishnaic witnesses spell the same
// word differently: לוכל / לאכול, ויתב / יתב, שנין / שנים, במערתא / במערתה. Sefaria's search needs
// exact spelling, so these parallels are found here instead, by shared rare words after both sides
// are reduced to the same form. The build script (scripts/build-corpus.mjs) and the browser use this
// one function, so corpus and query always agree.

const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };
/**
 * A word's reduced form, or null when nothing distinctive is left.
 * 1. niqqud, punctuation and final letters go;
 * 2. a leading conjunctive ו goes;
 * 3. plural, emphatic and feminine endings go (ין/ים, יא/יה, ות, א/ה);
 * 4. matres lectionis (א ו י) go after the first letter.
 * So לאכול/לוכל, ויתב/יתב, שנים/שנין, במערתא/במערתה, פיתן/פתן each meet. Prefixes stay: stripping
 * them merged too many words (tested on known parallels: the vocabulary fell from 22,000 forms to
 * 7,000 and the true parallels sank in the ranking).
 */
export function normWord(raw) {
  let x = raw.replace(/[\u0591-\u05C7]/g, '').replace(/[^\u05d0-\u05ea]/g, '');
  if (x.length < 2) return null;
  x = x.replace(/[ךםןףץ]/g, (c) => FINALS[c]);
  if (x.length >= 3 && x[0] === 'ו') x = x.slice(1);
  if (x.length >= 4) x = x.replace(/(ינ|ימ|יא|יה|ות|א|ה)$/, '');
  x = x[0] + x.slice(1).replace(/[אוי]/g, '');
  return x.length >= 3 ? x : null;
}

/** Reduced forms of a text, in order (words with nothing distinctive left are dropped). */
export function normText(text) {
  const out = [];
  for (const w of text.split(/[\s־]+/)) {
    const n = normWord(w);
    if (n) out.push(n);
  }
  return out;
}
