// Builds public/corpus/corpus.json: the Yerushalmi, the Tannaitic midrashim and the Amoraic midrashim from
// Sefaria, reduced to spelling-blind word forms (src/lib/normalize.js), for the in-browser parallel matcher.
//
//   node scripts/build-corpus.mjs
//
// For each book the edition with the most open licence is taken (public domain / CC0, then CC-BY,
// then CC-BY-SA); editions with an unknown licence are never used, and non-commercial (NC) ones only for
// the books listed in ALLOW_NC, which have no other Hebrew edition on Sefaria. The
// chosen edition and licence of every book are written into the file and into public/corpus/SOURCES.md.
// Only normalized word forms are stored, not the readable text: the site fetches the text itself
// from Sefaria when a parallel is shown or added.

import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { normText } from '../src/lib/normalize.js';

const API = 'https://www.sefaria.org/api';
// Raw texts are kept here (git-ignored), so a change to the normalization rebuilds without downloading.
const CACHE = '.cache/corpus';
const cached = (key, make) => async () => {
  const file = `${CACHE}/${key.replace(/[^\w.-]+/g, '_')}.json`;
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const v = await make();
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(v));
  return v;
};
const MIDRASHIM = [
  // the Tannaitic midrashim
  ['Mekhilta DeRabbi Yishmael', 'midrash-halakha'], ['Mekhilta DeRabbi Shimon Ben Yochai', 'midrash-halakha'],
  ['Sifra', 'midrash-halakha'], ['Sifrei Bamidbar', 'midrash-halakha'], ['Sifrei Devarim', 'midrash-halakha'],
  // the classical Amoraic midrashim
  ['Bereshit Rabbah', 'midrash'], ['Vayikra Rabbah', 'midrash'], ['Eikhah Rabbah', 'midrash'], ['Pesikta DeRav Kahana', 'midrash'],
];
// Sefaria has these only in Torat Emet's edition (CC-BY-NC). Synopsify is free and non-commercial, and
// they are wanted; the corpus file says which of its books carry the non-commercial condition.
const ALLOW_NC = new Set(['Vayikra Rabbah', 'Eikhah Rabbah', 'Mekhilta DeRabbi Yishmael']);
// Sefaria's only Sifra is a transcription of the Venice 1545 printing with no licence stated; the text
// itself is long out of copyright. Listed as such in SOURCES.md.
const ALLOW_UNKNOWN = new Set(['Sifra']);
const LICENCE_RANK = (l, allowNC, allowUnknown) => {
  const s = (l || '').toLowerCase();
  if ((!s || s === 'unknown') && allowUnknown) return 0.25;
  if (/public domain|cc0/.test(s)) return 4;
  if (/nc/.test(s)) return allowNC ? 0.5 : 0;
  if (/^cc-by-sa/.test(s)) return 2;
  if (/^cc-by/.test(s)) return 3;
  return 0;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let k = 0; k < tries; k++) {
    try {
      const r = await fetch(url);
      if (r.ok) return r.json();
      if (r.status === 429 || r.status >= 500) { await sleep(3000 * (k + 1)); continue; }
      throw new Error(`${r.status} ${url}`);
    } catch (e) {
      if (k === tries - 1) throw e;
      await sleep(2000 * (k + 1));
    }
  }
  throw new Error(`gave up: ${url}`);
}

async function yerushalmiTitles() {
  const index = await get(`${API}/index`);
  const out = [];
  const walk = (n, path) => {
    if (n.contents) n.contents.forEach((c) => walk(c, [...path, n.category]));
    else if (n.title && path.join('/').startsWith('Talmud/Yerushalmi') && !/Commentary|Rishonim|Acharonim|Guides|Modern/.test(path.join('/'))) out.push(n.title);
  };
  index.forEach((n) => walk(n, []));
  return out;
}

/** Leaf nodes of a book: [refPrefix] for a simple book, one per node for a complex one. */
async function leaves(title) {
  const idx = await get(`${API}/v2/raw/index/${encodeURIComponent(title)}`);
  const out = [];
  const walk = (node, prefix) => {
    const name = (c) => c.title || (c.titles || []).find((t) => t.lang === 'en' && t.primary)?.text || c.key;
    if (node.nodes) node.nodes.forEach((c) => (c.default || name(c) ? walk(c, c.default ? prefix : `${prefix}, ${name(c)}`) : null));
    else out.push(prefix);
  };
  if (idx.schema?.nodes) walk(idx.schema, title); else out.push(title);
  return { leaves: out, heTitle: idx.heTitle || idx.schema?.heTitle || title };
}

/** Acceptable Hebrew editions, most open licence first. */
function versions(available, title) {
  const he = (available || []).filter((v) => v.language === 'he' || v.actualLanguage === 'he');
  return he.map((v) => ({ v, r: LICENCE_RANK(v.license, ALLOW_NC.has(title), ALLOW_UNKNOWN.has(title)) }))
    .filter((x) => x.r > 0).sort((a, b) => b.r - a.r).map((x) => x.v);
}
const count = (x) => (Array.isArray(x) ? x.reduce((a, y) => a + count(y), 0) : typeof x === 'string' && x.trim() ? 1 : 0);

/** Raw Hebrew text of every part of a book, in its most openly licensed edition (cached). */
const download = (title) => cached(`${title}.v2`, async () => {
  const { leaves: parts, heTitle } = await leaves(title);
  const out = { heTitle, parts: [] };
  for (const part of parts) {
    const meta = await get(`${API}/v3/texts/${encodeURIComponent(part)}?version=hebrew`);
    const vs = versions(meta.available_versions, title);
    if (!vs.length) { console.warn(`  ! no usable Hebrew edition for ${part}`); continue; }
    // the most open edition, unless it lacks much of what the next acceptable one has
    const fetchText = async (v) => (await get(`${API}/v3/texts/${encodeURIComponent(part)}?version=${encodeURIComponent(`hebrew|${v.versionTitle}`)}`)).versions?.[0]?.text;
    let v = vs[0], text = await fetchText(v);
    if (vs[1]) {
      const other = await fetchText(vs[1]);
      if (count(text) < 0.8 * count(other)) { v = vs[1]; text = other; }
    }
    out.parts.push({ part, version: { versionTitle: v.versionTitle, license: v.license, versionSource: v.versionSource }, text });
    await sleep(400);
  }
  return out;
})();

// Chapters an edition lacks (Daat's Bereshit Rabbah has no chapters 1–6, 28–33, …) are taken from
// the next acceptable edition, which SOURCES.md then names too.
const gaps = (text) => (Array.isArray(text) ? text.map((x, i) => (count(x) ? -1 : i)).filter((i) => i >= 0) : []);
const filler = (title, part, skip) => cached(`${part}.fill`, async () => {
  const meta = await get(`${API}/v3/texts/${encodeURIComponent(part)}?version=hebrew`);
  const v = versions(meta.available_versions, title).find((x) => x.versionTitle !== skip);
  if (!v) return null;
  const d = await get(`${API}/v3/texts/${encodeURIComponent(part)}?version=${encodeURIComponent(`hebrew|${v.versionTitle}`)}`);
  return { version: { versionTitle: v.versionTitle, license: v.license, versionSource: v.versionSource }, text: d.versions?.[0]?.text };
})();

async function book(title, category) {
  const { heTitle, parts } = await download(title);
  const segs = [];
  let chosen = null, filled = null;
  for (let { part, version: v, text } of parts) {
    chosen = chosen || v;
    const missing = gaps(text);
    if (missing.length && Array.isArray(text) && text.length > 3) {
      const other = await filler(title, part, v.versionTitle);
      const got = other ? missing.filter((i) => count(other.text?.[i])) : [];
      if (got.length) {
        text = [...text];
        for (const i of got) text[i] = other.text[i];
        filled = { ...other.version, chapters: [...(filled?.chapters || []), ...got.map((i) => i + 1)] };
      }
    }
    const walk = (x, idx) => {
      if (Array.isArray(x)) x.forEach((y, i) => walk(y, [...idx, i + 1]));
      else if (typeof x === 'string' && x.trim()) {
        const words = normText(x.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' '));
        // stored without the book title: "1:1:2", or ", Petichta 3" in a complex book
        if (words.length >= 3) segs.push([`${part} ${idx.join(':')}`.slice(title.length).trimStart(), words.join(' ')]);
      }
    };
    walk(text, []);
  }
  return {
    t: title, he: heTitle, cat: category, segs,
    ed: chosen ? { title: chosen.versionTitle, license: chosen.license, source: chosen.versionSource || '' } : null,
    ...(filled ? { fill: { title: filled.versionTitle, license: filled.license, source: filled.versionSource || '', chapters: filled.chapters } } : {}),
  };
}

const titles = [...(await yerushalmiTitles()).map((t) => [t, 'yerushalmi']), ...MIDRASHIM];
const books = [];
for (const [t, cat] of titles) {
  process.stdout.write(`${t} … `);
  try {
    const b = await book(t, cat);
    books.push(b);
    console.log(`${b.segs.length} segments, ${b.ed ? `${b.ed.title} [${b.ed.license}]` : 'no edition'}${b.fill ? `; chapters ${b.fill.chapters.join(',')} from ${b.fill.title} [${b.fill.license}]` : ''}`);
  } catch (e) {
    console.log(`FAILED: ${e.message}`);
  }
}
mkdirSync('public/corpus', { recursive: true });
const out = { built: new Date().toISOString().slice(0, 10), books: books.filter((b) => b.segs.length) };
writeFileSync('public/corpus/corpus.json', JSON.stringify(out));
const md = ['# Corpus for the parallel matcher', '',
  'Normalized word forms (not the readable text) of the following editions, taken from [Sefaria](https://www.sefaria.org).',
  'Books marked CC-BY-NC may be used for non-commercial purposes only; Synopsify is free and non-commercial.',
  `Built ${out.built} by \`scripts/build-corpus.mjs\`.`, '',
  '| Book | Edition | Licence |', '|---|---|---|',
  ...out.books.flatMap((b) => {
    const ed = (e) => (e.source ? `[${e.title}](${e.source})` : e.title || '');
    const lic = (l) => (!l || l === 'unknown' ? 'not stated (text of a 1545 printing)' : l);
    const rows = [`| ${b.t} | ${b.ed ? ed(b.ed) : ''} | ${lic(b.ed?.license)} |`];
    if (b.fill) rows.push(`| ${b.t}, chapters ${b.fill.chapters.join(', ')} | ${ed(b.fill)} | ${lic(b.fill.license)} |`);
    return rows;
  })].join('\n');
writeFileSync('public/corpus/SOURCES.md', md + '\n');
const words = out.books.reduce((a, b) => a + b.segs.reduce((x, s) => x + s[1].split(' ').length, 0), 0);
console.log(`\n${out.books.length} books, ${out.books.reduce((a, b) => a + b.segs.length, 0)} segments, ${words} words`);
