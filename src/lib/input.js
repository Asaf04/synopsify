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
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trim());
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
    const words = clean.split(/\s+/).filter((w) => !/^(כי|כתב|יד|קטע|ms|ms\.)$/i.test(w));
    base = (words[0] || clean || '?')[0];
  }
  let s = base, k = 2;
  const words = clean.split(/\s+/);
  while (taken.has(s)) {
    // try adding the first letter of the next word, then a number
    s = words[k - 1] ? base + words[k - 1][0] : base + k;
    k++;
  }
  return s;
}
