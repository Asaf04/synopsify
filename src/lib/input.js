// Turning pasted text into witnesses.
//
// Expected shape (the same as the docx files the synoptic-edition skill reads):
//   optional group heading  ("משנה", "בבלי", "תוספתא")
//   witness name line       ("כ"י וינה", "Kaufmann A 50", "קטע גניזה G14 (T-S F1(1).119)")
//   text paragraph(s)
// A heading "מקבילות" (parallels) puts the following witnesses aside instead of aligning them.

const PARALLELS = /^(מקבילות|מקבילה|parallels?)[:.]?$/i;
const MAX_NAME_WORDS = 8;
const MAX_NAME_CHARS = 70;

function looksLikeName(line) {
  if (!line) return false;
  const words = line.split(/\s+/);
  return words.length <= MAX_NAME_WORDS && line.length <= MAX_NAME_CHARS && !/[.:]$/.test(line.replace(/\)$/, ''));
}

/**
 * @param {string} text
 * @returns {{ witnesses: {name:string, group:string, text:string, role:'witness'|'parallel'}[] }}
 */
export function parsePasted(text, defaultGroup = 'משנה') {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
    .map((l) => l.replace(/[\u200b-\u200f\u202a-\u202e\u00a0]/g, ' ').trim());
  // A working document (whole paragraphs of transcription) is read line by line, by what each line is.
  if (lines.some((l) => wordCount(l) >= LONG_TEXT)) return parseWorkingDoc(lines, defaultGroup);
  // Blocks separated by blank lines are the main structure; without blank lines fall back to lines.
  const blocks = [];
  let cur = [];
  for (const l of lines) {
    if (l) cur.push(l);
    else if (cur.length) { blocks.push(cur); cur = []; }
  }
  if (cur.length) blocks.push(cur);
  if (blocks.length === 1 && blocks[0].length > 2) return parseByLines(blocks[0], defaultGroup);

  const out = [];
  let group = defaultGroup;
  let role = 'witness';
  let pending = null; // a lone name-like line whose meaning depends on the next block
  const heading = (l) => {
    if (PARALLELS.test(l)) role = 'parallel';
    else group = l.replace(/[:.]$/, '');
  };
  for (let b = 0; b < blocks.length; b++) {
    let L = blocks[b];
    if (L.length === 1) {
      const l = L[0];
      if (PARALLELS.test(l)) { if (pending) heading(pending); pending = null; role = 'parallel'; continue; }
      if (pending) { out.push({ name: pending, group, role, text: l }); pending = null; continue; }
      const next = blocks[b + 1];
      if (looksLikeName(l) && next) { pending = l; continue; }
      out.push({ name: '', group, role, text: l });
      continue;
    }
    if (pending) {
      // "name" alone, then a block: the lone line was a heading if this block starts with its own name
      if (looksLikeName(L[0]) && L.length >= 2) heading(pending);
      else { out.push({ name: pending, group, role, text: L.join('\n') }); pending = null; continue; }
      pending = null;
    }
    if (PARALLELS.test(L[0])) { role = 'parallel'; L = L.slice(1); }
    // heading, name, text… (the name is shorter than the first text line)
    if (L.length >= 3 && looksLikeName(L[0]) && looksLikeName(L[1]) && L[1].length < L[2].length) {
      heading(L[0]); L = L.slice(1);
    }
    if (L.length === 1) { pending = L[0]; continue; }
    out.push({ name: L[0], group, role, text: L.slice(1).join('\n') });
  }
  if (pending) out.push({ name: '', group, role, text: pending });
  return { witnesses: out.filter((w) => w.text).map((w, k) => ({ ...w, name: w.name || `עד ${k + 1}` })) };
}

const LONG_TEXT = 12;      // a line this long is certainly transcription
const TEXT_WORDS = 8;      // in a working document, a line of this many words is text
const wordCount = (l) => (l ? l.split(/\s+/).length : 0);
// Lines that are neither a name nor text: links, page/folio labels, stray symbols.
const JUNK = [
  /https?:\/\/|www\.|^<https?/i,
  /^(עמוד|עמודים|עמ['׳]?|דף|p\.|pp\.|page|fol\.|f\.)\s*[\w'׳"״.,:–-]*$/i,
  /^[\\|/\-–—.·*_~=#>]+$/,
];
// Headings that set the group of the witnesses below them.
const HEADING = /(משנה|בבלי|ירושלמי|תוספתא|ספרא|ספרי|מכילתא|מדרש|פרגמנטים|קטעים|קטעי גניזה|כתבי יד|כתבי-יד|דפוסים|מקבילות|mishnah|bavli|yerushalmi|tosefta|fragments|manuscripts|parallels)/i;
/** Share of words that contain Hebrew letters or lacuna marks (transcription), not shelfmarks. */
const hebrewShare = (l) => {
  const w = l.split(/\s+/);
  return w.filter((x) => /[\u05d0-\u05ea<>]/.test(x)).length / w.length;
};
const isJunk = (l) => JUNK.some((r) => r.test(l));
const isHeading = (l) => HEADING.test(l) && !/\d/.test(l) && wordCount(l) <= 5;

/**
 * Lines of a working document: long lines are transcription; the short lines before a text are
 * labels — headings set the group, the last other label names the witness, and labels with no text
 * after them (sigla of witnesses not yet transcribed) are reported as skipped. Text paragraphs with
 * no new label in between belong to the same witness.
 */
function parseWorkingDoc(lines, defaultGroup) {
  const out = [];
  const skipped = [];
  let group = defaultGroup;
  let role = 'witness';
  let labels = [];
  let cur = null;
  let prevText = false;
  for (const line of lines) {
    if (!line) { prevText = false; continue; }
    if (isJunk(line)) continue;
    const isText = (wordCount(line) >= TEXT_WORDS && hebrewShare(line) >= 0.6) || (prevText && cur);
    if (!isText) {
      labels.push(line);
      prevText = false;
      continue;
    }
    if (labels.length) {
      let name = '';
      for (const l of labels) {
        if (PARALLELS.test(l)) { role = 'parallel'; continue; }
        if (isHeading(l)) { group = l.replace(/[:.]$/, ''); if (/מקבילות|parallels/i.test(l)) role = 'parallel'; continue; }
        if (name) skipped.push(name);
        name = l;
      }
      labels = [];
      if (name || !cur) {
        cur = { name: name || '', group, role, lines: [] };
        out.push(cur);
      }
    }
    if (!cur) { cur = { name: '', group, role, lines: [] }; out.push(cur); }
    cur.lines.push(line);
    prevText = true;
  }
  for (const l of labels) if (!isHeading(l) && !PARALLELS.test(l)) skipped.push(l);
  return {
    witnesses: out.map((w, k) => ({ name: w.name || `עד ${k + 1}`, group: w.group, role: w.role, text: w.lines.join('\n') })),
    skipped,
  };
}

function parseByLines(lines, defaultGroup) {
  const out = [];
  let group = defaultGroup;
  let role = 'witness';
  let cur = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1] || '';
    if (PARALLELS.test(line)) { role = 'parallel'; cur = null; continue; }
    const isName = looksLikeName(line) && next && (!cur || cur.lines.length > 0) && next.length > line.length;
    if (isName && looksLikeName(next) && lines[i + 2] && lines[i + 2].length > next.length) {
      group = line.replace(/[:.]$/, ''); cur = null; continue;
    }
    if (isName) { cur = { name: line, group, role, lines: [] }; out.push(cur); continue; }
    if (!cur) { cur = { name: '', group, role, lines: [] }; out.push(cur); }
    cur.lines.push(line);
  }
  return {
    witnesses: out.filter((w) => w.lines.length).map((w, k) => ({
      name: w.name || `עד ${k + 1}`, group: w.group, role: w.role, text: w.lines.join('\n'),
    })),
  };
}

/** Tokens of a witness text, split on white space (line breaks included). */
export function tokenize(text) {
  return text.split(/\s+/).filter(Boolean);
}

/** The transcription as the synopsis reproduces it: words joined by single spaces. */
export function canonicalSource(text) {
  return tokenize(text).join(' ');
}

/** A short siglum from a witness name; `taken` avoids duplicates. */
export function autoSiglum(name, taken = new Set()) {
  const clean = name.replace(/["״'׳]/g, '').trim();
  let base;
  const shelf = /\b([A-Z]{1,3}\d+[a-z]?)\b/.exec(name);                 // G14, P2…
  if (shelf) base = shelf[1];
  else {
    // skip catalogue numbers, separators and generic words: "7326 BUDAPEST A 50" → B
    const words = clean.split(/\s+/).filter((w) => /[A-Za-z\u05d0-\u05ea]/.test(w) && !/^(כי|כתב|יד|קטע|גניזה|ms|ms\.)$/i.test(w));
    base = (words[0] || clean || '?')[0];
  }
  let s = base, k = 2;
  const words = clean.split(/\s+/).filter((w) => /[A-Za-z\u05d0-\u05ea]/.test(w));
  while (taken.has(s)) {
    // try adding the first letter of the next word, then a number
    s = words[k - 1] ? base + words[k - 1][0] : base + k;
    k++;
  }
  return s;
}

/**
 * Take the selection [start, end) out of a witness text, to make a witness of its own. When the
 * selection opens with a line that looks like a witness name ("וטיקן 130") followed by longer text,
 * that line becomes the new witness's name.
 * @returns {{ rest: string, name: string|null, text: string }}
 */
export function splitSelection(text, start, end) {
  const before = text.slice(0, start), after = text.slice(end);
  const gap = /\n\s*$/.test(before) || /^\s*\n/.test(after) ? '\n' : ' ';
  const rest = [before.trimEnd(), after.trimStart()].filter(Boolean).join(gap);
  const lines = text.slice(start, end).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let name = null;
  if (lines.length > 1 && looksLikeName(lines[0]) && lines[1].length > lines[0].length) name = lines.shift();
  return { rest, name, text: lines.join('\n') };
}
