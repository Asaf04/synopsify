// Possible parallels in rabbinic literature (ספרות חז"ל), found automatically through Sefaria.
//
// 1. Query phrases are taken from the consensus reading of the synopsis (the most common form of
//    each word across the witnesses), because Sefaria's search matches spelling exactly and the
//    consensus is usually closest to the printed texts Sefaria holds.
// 2. Each phrase is searched in Mishnah, Tosefta, Talmud and Midrash.
// 3. The passage hit by most phrases is taken to be the source itself ("זוהה כ…").
// 4. Sefaria's curated links of that passage (Tosefta ↔ Mishnah ↔ Bavli ↔ Yerushalmi…) are added.
// 5. Everything else is ranked by how many phrases it shares, plus link evidence.
// Alongside, the local matcher (localParallels.js) compares the text with the Yerushalmi and Amoraic
// midrash by spelling-blind rare words: those parallels rarely share an exact phrase with a Babylonian
// or Mishnaic witness, so Sefaria's search misses them.

import { clean, isLacuna, isAbbrev } from './hebrew.js';
import { normWord } from './normalize.js';
import { hebNum } from './synopsis.js';

export const SEFARIA = 'https://www.sefaria.org';
export const HAZAL = ['Mishnah', 'Tosefta', 'Talmud', 'Midrash'];
// 'mesorat hashas' is Sefaria's מסורת הש"ס: the main record of parallels between sugyot
const LINK_WEIGHT = { related: 3, 'related passage': 3, 'mesorat hashas': 2.5, 'mishnah in talmud': 2.5, quotation: 1.5, '': 1 };
// medieval anthologies and collections: they quote ספרות חז"ל rather than being it
const LATE = /^(Ein Yaakov|Yalkut|Midrash HaGadol|Lekach Tov|Sekhel Tov|Bereshit Rabbati|Midrash Aggadah|Pesikta Zutarta|Otzar Midrashim|Torah Shelemah)/;
const STOP = new Set([
  'את', 'של', 'על', 'אם', 'לא', 'הוא', 'היא', 'הן', 'הם', 'זה', 'זו', 'כל', 'אין', 'או', 'אלא', 'מן', 'עד', 'כי', 'אף', 'גם',
  // the formulae of rabbinic discourse, Hebrew and Aramaic: they occur in thousands of passages
  'אמר', 'ואמר', 'אמרו', 'אמרה', 'אמרי', 'דאמר', 'אומר', 'אומרים', 'רבי', 'רב', 'רבן', 'רבא', 'דברי', 'בן', 'בר',
  'ליה', 'להו', 'לה', 'ליה', 'מאי', 'הכא', 'התם', 'איכא', 'איתמר', 'תניא', 'דתניא', 'ותניא', 'תנן', 'תנו', 'רבנן', 'תא', 'שמע',
  'קא', 'נמי', 'הא', 'והא', 'אי', 'אלמא', 'מיתיבי', 'היכי', 'דמי', 'טעמא', 'משום', 'דהא', 'האי', 'ההוא', 'אית', 'לית', 'הכי',
]);

const NIQQUD = /[֑-ׇ]/g;
const plain = (t) => t.replace(NIQQUD, '').replace(/[[\](){}?<>|]/g, '').replace(/[.:,;׃]+$/, '');

/** One transcription as a one-row "synopsis", so the search can start before there is a second witness. */
export function singleWitness(text) {
  const toks = text.split(/\s+/).filter(Boolean);
  return { N: toks.length, slots: [toks] };
}

/** The majority reading as running text (the input of the local matcher). */
export function consensusText(syn) {
  return consensus(syn).filter(Boolean).map((c) => c.word).join(' ');
}

/** Hebrew ref of a corpus segment: "תלמוד ירושלמי ברכות" + "1:1:2" → "תלמוד ירושלמי ברכות א׳:א׳:ב׳". */
export function hebrewRef(heBook, ref) {
  const tail = ref.replace(/^.*?(?=\d+(:\d+)*$)/, '');
  const nums = tail ? tail.split(':').map((n) => `${hebNum(+n)}׳`).join(':') : '';
  return `${heBook} ${nums}`.trim();
}

// Local matcher evidence (BM25 over shared rare words, see localParallels.js), calibrated on known
// parallels and on texts with none in the corpus: chance matches score up to ~20 but share only 4
// rare words; the weakest true parallel seen (Shabbat 33b ~ Yerushalmi Shevi'it 9:1) shares 5 at 15.
// The text itself (a Yerushalmi witness) covers nearly all rare words of a window; the Yerushalmi on
// a Tosefta covers up to ~0.8, so the bar for "this is the source" is higher than that.
const LOCAL = { min: 14, shared: 5, strong: 30, scale: 8 };
const LOCAL_HOME = { cover: 0.85, shared: 10 };
const localCounts = (l) => !!l && ((l.shared >= LOCAL.shared && l.score >= LOCAL.min) || l.score >= LOCAL.strong);
const localPoints = (l) => (localCounts(l) ? Math.min(7, 2 + (l.score - LOCAL.min) / LOCAL.scale) : 0);

/** Most common reading of each column and how many witnesses share it. */
export function consensus(syn) {
  const out = [];
  for (let i = 0; i < syn.N; i++) {
    const counts = new Map();
    let present = 0, shorthand = 0;
    for (const row of syn.slots) {
      const t = row[i];
      if (t == null) continue;
      present++;
      // abbreviations (א"ר, אמ') and lacunae have no searchable spelling
      if (isLacuna(t) || isAbbrev(t) || /["״׳']/.test(t)) { shorthand++; continue; }
      const p = plain(t);
      if (!/^[א-ת]{2,}$/.test(p)) continue;
      const key = clean(p);
      const e = counts.get(key) || { word: p, n: 0 };
      e.n++;
      counts.set(key, e);
    }
    let best = null;
    for (const e of counts.values()) if (!best || e.n > best.n) best = e;
    // undefined: skip the column (no witness has a word here, or only shorthand: Sefaria's search
    // allows small gaps, so the phrase continues across it); null: no usable reading (breaks a phrase)
    const usable = present - shorthand;
    if (present === 0 || (!best && shorthand)) out.push(undefined);
    else out.push(best ? { word: best.word, share: best.n / Math.max(usable, 1), present } : null);
  }
  return out;
}

/**
 * Query phrases of `n` consecutive consensus words, spread over the text.
 * @returns {string[]}
 */
export function queryPhrases(syn, { n = 4, max = 8, minShare = 0.4 } = {}) {
  const cons = consensus(syn);
  // runs of usable consecutive words (columns no witness has are skipped, not breaking a run)
  const runs = [];
  let run = [];
  const words = cons.filter((c) => c !== undefined);
  for (let i = 0; i < words.length; i++) {
    const c = words[i];
    // a word cut off and then rewritten in full ("מפ מפירין"): skip the fragment
    if (c && words[i + 1] && words[i + 1].word !== c.word && words[i + 1].word.startsWith(c.word)) continue;
    if (c && c.share >= minShare) run.push(c);
    else { if (run.length >= n) runs.push(run); run = []; }
  }
  if (run.length >= n) runs.push(run);
  const windows = [];
  for (const r of runs) {
    for (let s = 0; s + n <= r.length; s++) {
      const w = r.slice(s, s + n);
      const content = w.filter((x) => !STOP.has(x.word)).length;
      if (content < n - 1) continue;
      // a corrected or repeated word ("מפ מפירין", "לכלל לכלל") makes a phrase no printed text has
      if (w.some((x, i) => i && (x.word === w[i - 1].word || x.word.startsWith(w[i - 1].word)))) continue;
      const score = w.reduce((a, x) => a + (STOP.has(x.word) ? 0 : x.share * Math.min(x.word.length, 7)), 0);
      windows.push({ text: w.map((x) => x.word).join(' '), score, pos: windows.length });
    }
  }
  if (!windows.length) return [];
  // pick evenly spaced, well-attested windows, without overlap
  const picked = [];
  const step = windows.length / Math.min(max, windows.length);
  for (let k = 0; k < Math.min(max, windows.length); k++) {
    const slice = windows.slice(Math.floor(k * step), Math.max(Math.floor((k + 1) * step), Math.floor(k * step) + 1));
    slice.sort((a, b) => b.score - a.score);
    const w = slice.find((x) => !picked.includes(x.text));
    if (w) picked.push(w.text);
  }
  return picked;
}

function searchBody(query) {
  return {
    // each Bavli segment comes back once per edition (three of them), and anthologies take their share:
    // ask for enough results that real parallels are not cut off. Size costs no time; the fields are
    // limited to what is used, which halves the reply.
    query, type: 'text', field: 'naive_lemmatizer', source_proj: ['ref', 'heRef', 'path', 'exact'], slop: 3, start: 0, size: 60,
    filters: HAZAL, filter_fields: HAZAL.map(() => 'path'), aggs: [],
    sort_method: 'score', sort_fields: ['pagesheetrank'], sort_score_missing: 0.04, sort_reverse: false,
  };
}

const sleep = (ms, signal) => new Promise((res, rej) => {
  const h = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(h); rej(new DOMException('aborted', 'AbortError')); });
});

/**
 * The first segment of a Yerushalmi halakha is the Mishnah it discusses. A hit there is the Mishnah,
 * not the Yerushalmi: it is redirected to the start of that halakha's own discussion (segment 2).
 * "Jerusalem Talmud Nedarim 10:1:1" → "Jerusalem Talmud Nedarim 10:1:2"; "…10:1:1-4" → "…10:1:2-4".
 */
export function yerushalmiGemara(ref) {
  const m = /^(Jerusalem Talmud .+ \d+:\d+):1(?:-(\d+))?$/.exec(ref);
  if (!m) return null;
  return `${m[1]}:2${m[2] && +m[2] > 2 ? `-${m[2]}` : ''}`;
}
const ON_MISHNAH = 2.5; // as much as Sefaria's "mishnah in talmud" link: the discussion of the same Mishnah

/** One work in different editions is one source: "Tosefta Berakhot (Lieberman) 1:1" ~ "Tosefta Berakhot 1:1". */
export const workRef = (ref) => ref.replace(/\s*\([^)]*\)/g, '');
/** Section of a ref: "Mishnah Nedarim 10:1" → "Mishnah Nedarim 10", "Berakhot 2b:5" → "Berakhot 2b". */
export const sectionOf = (ref) => workRef(ref).replace(/:[^:\s]+$/, '');
const workOf = (sec) => sec.replace(/\s\S+$/, ''); // "Tosefta Berakhot 1" → "Tosefta Berakhot"

/** Position of a section: amud "59b" → 119 (Bavli), chapter "10" or "10:1" → 10 (Mishnah, Tosefta, Yerushalmi…). */
function position(sec) {
  const last = sec.slice(sec.lastIndexOf(' ') + 1);
  let m = /^(\d+)([ab])$/.exec(last);
  if (m) return { amud: true, n: 2 * +m[1] + (m[2] === 'b' ? 1 : 0) };
  m = /^(\d+)/.exec(last);
  return m ? { amud: false, n: +m[1] } : null;
}
/** Two sections of one work close enough to belong to one passage: a daf either side, or the next chapter. */
export function near(a, b) {
  if (a === b) return true;
  if (workOf(a) !== workOf(b)) return false;
  const p = position(a), q = position(b);
  if (!p || !q || p.amud !== q.amud) return false;
  return Math.abs(p.n - q.n) <= (p.amud ? 2 : 1);
}

const categoryOf = (path) => {
  const p = path || '';
  if (p.startsWith('Talmud/Bavli')) return 'bavli';
  if (p.startsWith('Talmud/Yerushalmi')) return 'yerushalmi';
  if (p.startsWith('Mishnah')) return 'mishnah';
  if (p.startsWith('Tosefta')) return 'tosefta';
  if (p.startsWith('Midrash/Halakhic')) return 'midrash-halakha';
  if (p.startsWith('Midrash')) return 'midrash';
  return 'other';
};
const categoryOfLink = (l) => {
  const r = l.ref || '';
  if (l.category === 'Tosefta') return 'tosefta';
  if (l.category === 'Mishnah') return 'mishnah';
  if (l.category === 'Talmud') return r.startsWith('Jerusalem Talmud') ? 'yerushalmi' : 'bavli';
  if (l.category === 'Midrash') return 'midrash';
  return 'other';
};

/**
 * @param {object} syn  a synopsis from buildSynopsis
 * @param {{fetch?: typeof fetch, signal?: AbortSignal, max?: number, onProgress?: (done:number,total:number)=>void}} opts
 * @returns {Promise<{phrases:string[], home:{ref:string, heRef:string, hits:number}[], parallels:object[]}>}
 */
export async function findParallels(syn, opts = {}) {
  const f = opts.fetch || globalThis.fetch.bind(globalThis);
  const phrases = opts.phrases || queryPhrases(syn);
  // the local matcher (Yerushalmi, Amoraic midrash) runs alongside the Sefaria search
  const localRun = opts.local ? Promise.resolve().then(() => opts.local(consensusText(syn))).catch((e) => { opts.onError?.(`local ${e.message}`); return null; }) : Promise.resolve(null);
  if (!phrases.length && !opts.local) return { phrases, home: [], parallels: [] };
  const total = phrases.length + 1;
  let done = 0;
  const tick = () => opts.onProgress?.(++done, total);

  // 2 · search every phrase, one at a time: Sefaria answers bursts with 429
  const results = new Array(phrases.length);
  let next = 0;
  async function worker() {
    while (next < phrases.length) {
      const k = next++;
      results[k] = null;
      for (let attempt = 0; attempt < 3 && results[k] === null; attempt++) {
        if (k || attempt) await sleep(attempt ? (opts.retry ?? 2000) * attempt : opts.gap ?? 450, opts.signal);
        try {
          const r = await f(`${SEFARIA}/api/search-wrapper`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(searchBody(phrases[k])), signal: opts.signal,
          });
          if (!r.ok) { opts.onError?.(`search ${r.status}`); continue; }
          const d = await r.json();
          results[k] = d.hits?.hits || [];
        } catch (e) {
          if (e.name === 'AbortError') throw e;
          opts.onError?.(`search ${e.message}`);
        }
      }
      tick();
    }
  }
  await worker();
  const localHits = (await localRun) || [];
  if (phrases.length && results.every((r) => r === null) && !localHits.length) throw new Error('sefaria-unreachable');

  const cand = new Map(); // ref → candidate
  // the Yerushalmi's discussion of a Mishnah that matched (its quote of the Mishnah is not evidence)
  const onMishnah = (ref, heRef) => {
    let c = cand.get(ref);
    if (!c) {
      c = { ref, heRef: (heRef || ref).replace(/א׳$/, 'ב׳'), path: 'Talmud/Yerushalmi', category: 'yerushalmi', phrases: new Set(), link: null, snippet: '' };
      cand.set(ref, c);
    }
    c.onMishnah = true;
  };
  results.forEach((hits, k) => {
    if (!hits) return;
    const seen = new Set();
    for (const h of hits) {
      const s = h._source || {};
      if (!s.ref || seen.has(s.ref)) continue;
      seen.add(s.ref);
      // anthologies and commentaries quote the text: they must not be taken for it, nor offered as parallels
      if (LATE.test(s.ref) || / on /.test(s.ref)) continue;
      const gem = yerushalmiGemara(s.ref);
      if (gem) { onMishnah(gem, s.heRef); continue; }
      let c = cand.get(s.ref);
      if (!c) {
        c = { ref: s.ref, heRef: s.heRef || s.ref, path: s.path, category: categoryOf(s.path), phrases: new Set(), link: null, snippet: '' };
        cand.set(s.ref, c);
      }
      c.phrases.add(k);
      if (!c.snippet && s.exact) c.snippet = snippetAround(s.exact.replace(NIQQUD, ''), phrases[k]);
    }
  });

  // local matches join the candidates (the raw words of the text stand for the forms they share)
  const rawOf = new Map();
  for (const w of consensusText(syn).split(' ')) { const n = normWord(w); if (n && !rawOf.has(n)) rawOf.set(n, w); }
  for (const h of localHits) {
    let c = cand.get(h.ref);
    if (!c) {
      c = { ref: h.ref, heRef: hebrewRef(h.he, h.ref), path: '', category: h.cat, phrases: new Set(), link: null, snippet: '' };
      cand.set(h.ref, c);
    }
    if (!c.local || h.score > c.local.score) c.local = { score: h.score, shared: h.shared, cover: h.cover, words: h.words.map((w) => rawOf.get(w) || w) };
  }

  // 3 · the source itself. A Bavli sugya runs over several amudim and a Mishnah passage over a chapter
  // or two, so hits are pooled over neighbouring sections; the best neighbourhood is the source.
  const sections = new Map();
  for (const c of cand.values()) {
    const key = sectionOf(c.ref);
    const e = sections.get(key) || { key, phrases: new Set() };
    c.phrases.forEach((p) => e.phrases.add(p));
    sections.set(key, e);
  }
  const answered = results.filter(Boolean).length;
  let best = null;
  for (const e of sections.values()) {
    if (!e.phrases.size) continue;
    const pooled = new Set();
    for (const o of sections.values()) if (near(e.key, o.key)) o.phrases.forEach((p) => pooled.add(p));
    if (!best || pooled.size > best.pooled || (pooled.size === best.pooled && e.phrases.size > best.own)) {
      best = { key: e.key, pooled: pooled.size, own: e.phrases.size };
    }
  }
  let homeKey = best && best.pooled >= Math.max(2, Math.ceil(answered * 0.3)) ? best.key : null;
  // a Galilean text the search could not find for its spelling: the local matcher knows it
  const strong = (c) => c.local && c.local.cover >= LOCAL_HOME.cover && c.local.shared >= LOCAL_HOME.shared;
  if (!homeKey) {
    const top = [...cand.values()].filter(strong).sort((a, b) => b.local.score - a.local.score)[0];
    if (top) homeKey = sectionOf(top.ref);
  }
  const homeSecs = new Set(homeKey ? [...cand.values()].filter((c) => (c.phrases.size || strong(c)) && near(homeKey, sectionOf(c.ref))).map((c) => sectionOf(c.ref)) : []);
  if (homeKey) homeSecs.add(homeKey);
  const isHome = (c) => homeSecs.has(sectionOf(c.ref));
  const home = [...cand.values()].filter(isHome).sort((a, b) => b.phrases.size - a.phrases.size);

  home.forEach((h) => { h.home = true; });
  // 4 · Sefaria's links of the source (every edition of the best-hit sections)
  // (a different endpoint from search, asked at once: this step costs one round trip)
  const linkFrom = home.slice(0, 5);
  const linkData = await Promise.all(linkFrom.map((h) => f(`${SEFARIA}/api/related/${encodeURIComponent(h.ref)}`, { signal: opts.signal })
    .then((r) => (r.ok ? r.json() : null))
    .catch((e) => { if (e.name === 'AbortError') throw e; return null; })));
  linkFrom.forEach((h, i) => {
    const d = linkData[i];
    if (!d) return;
    for (const l of d.links || []) {
        if (!HAZAL.includes(l.category) || !l.ref) continue;
        const w = LINK_WEIGHT[l.type || ''] ?? 0;
        if (!w) continue;
        const gem = yerushalmiGemara(l.ref);
        if (gem) { onMishnah(gem, l.sourceHeRef); continue; }
        let c = cand.get(l.ref);
        if (!c) {
          c = { ref: l.ref, heRef: l.sourceHeRef || l.ref, path: '', category: categoryOfLink(l), phrases: new Set(), link: null, snippet: '' };
          cand.set(l.ref, c);
        }
        if (isHome(c)) continue;
        if (!c.link || w > c.link.weight) c.link = { from: h.ref, fromHe: h.heRef, type: l.type || '', weight: w };
    }
  });
  tick();

  // 5 · rank: one entry per section of a work, whatever the edition
  const groups = new Map();
  for (const c of cand.values()) {
    if (isHome(c) || LATE.test(c.ref) || / on /.test(c.ref)) continue;
    const key = sectionOf(c.ref);
    let g = groups.get(key);
    if (!g) { g = { key, members: [], phrases: new Set(), link: null, local: null, category: c.category, snippet: '' }; groups.set(key, g); }
    g.members.push(c);
    if (c.local && (!g.local || c.local.score > g.local.score)) g.local = c.local;
    if (c.onMishnah) g.onMishnah = true;
    c.phrases.forEach((p) => g.phrases.add(p));
    if (c.link && (!g.link || c.link.weight > g.link.weight)) g.link = c.link;
    if (!g.snippet && c.snippet) g.snippet = c.snippet;
  }
  const out = [];
  for (const g of groups.values()) {
    const n = g.phrases.size;
    const score = (n >= 2 ? n * 2 : n * 0.8) + Math.max(g.link ? g.link.weight : 0, g.onMishnah ? ON_MISHNAH : 0) + localPoints(g.local);
    if (score < 1.5) continue; // one stray phrase is noise
    // shown ref: the member with most text evidence, then a linked one, then the scholarly edition
    const best = [...g.members].sort((a, b) => b.phrases.size - a.phrases.size || (b.local?.score || 0) - (a.local?.score || 0) || !!b.link - !!a.link
      || /\(/.test(b.ref) - /\(/.test(a.ref) || a.ref.length - b.ref.length)[0];
    out.push({ ref: best.ref, heRef: best.heRef, category: g.category, shared: n, of: answered, link: g.link, snippet: g.snippet,
      words: localPoints(g.local) ? g.local.words : null,
      onMishnah: !!g.onMishnah,
      score, url: refUrl(best.ref), more: g.members.length - 1 });
  }
  out.sort((a, b) => b.score - a.score || a.ref.localeCompare(b.ref));
  // variety first: at most two entries of one work (say, the Yerushalmi on the same chapter) before
  // the others have had their turn; the rest follow in score order
  const perWork = new Map();
  const first = [], rest = [];
  for (const p of out) {
    const w = workOf(sectionOf(p.ref));
    const n = perWork.get(w) || 0;
    perWork.set(w, n + 1);
    (n < 2 ? first : rest).push(p);
  }
  out.splice(0, out.length, ...first, ...rest);
  return {
    phrases,
    home: home.slice(0, 4).map((h) => ({ ref: h.ref, heRef: h.heRef, hits: h.phrases.size, of: answered, url: refUrl(h.ref) })),
    parallels: out.slice(0, opts.max || 10),
  };
}

const refUrl = (ref) => `${SEFARIA}/${encodeURIComponent(ref.replace(/ /g, '_')).replace(/%3A/g, ':')}?lang=he`;

/** A short excerpt of `text` around the first words of `phrase`. */
export function snippetAround(text, phrase, width = 90) {
  const t = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const first = phrase.split(' ')[0];
  let i = t.indexOf(first);
  if (i < 0) i = 0;
  const s = Math.max(0, i - 25);
  return (s > 0 ? '…' : '') + t.slice(s, s + width) + (s + width < t.length ? '…' : '');
}

/** Hebrew text of a ref, as plain words (no niqqud, no HTML), for adding it as a witness. */
export async function fetchText(ref, { fetch: f = globalThis.fetch.bind(globalThis) } = {}) {
  const r = await f(`${SEFARIA}/api/v3/texts/${encodeURIComponent(ref)}?version=hebrew`);
  const d = await r.json();
  const flat = (x) => (Array.isArray(x) ? x.flatMap(flat) : [x]);
  const v = (d.versions || [])[0];
  if (!v) throw new Error('no-text');
  const text = flat(v.text).filter(Boolean).join(' ')
    .replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(NIQQUD, '').replace(/\s+/g, ' ').trim();
  return { ref: d.ref || ref, heRef: d.heRef || ref, version: v.versionTitle, text };
}
