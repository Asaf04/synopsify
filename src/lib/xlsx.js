// Excel export: the workbook the synoptic-edition skill's synopsis.py writes, built in the browser
// with ExcelJS. Same sheets, colours, mirrored columns and legend, so files made here and by the
// skill look the same.

import { isLacuna } from './hebrew.js';
import { unitTexts, variantList } from './synopsis.js';

const F = 'Arial';
const PAL = ['44546A', '7B5C3E', '3E6B5C', '6B3E5C'];
const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
const font = (o = {}) => ({ name: F, size: 12, ...o, color: o.color ? { argb: 'FF' + o.color } : undefined });
const thin = { style: 'thin', color: { argb: 'FFBFBFBF' } };
const thick = { style: 'medium', color: { argb: 'FF44546A' } };
const bd = { left: thin, right: thin, top: thin, bottom: thin };
const center = { horizontal: 'center', vertical: 'middle', wrapText: true, readingOrder: 'rtl' };
const rtl = { horizontal: 'right', vertical: 'top', wrapText: true, readingOrder: 'rtl' };
const rtlc = { horizontal: 'right', vertical: 'middle', wrapText: true, readingOrder: 'rtl' };
const HFILL = fill('44546A'), VAR = fill('FCE4D6'), ABS = fill('EDEDED'), LAC = fill('DDEBF7'), SEG = fill('D9E1F2');
const hfont = font({ bold: true, size: 11, color: 'FFFFFF' });

function hdr(c, v, f = HFILL) {
  c.value = v; c.font = hfont; c.fill = f; c.alignment = center; c.border = bd;
}
function title(ws, text, c1, c2) {
  const t = ws.getCell(1, c1);
  t.value = text; t.font = font({ bold: true, size: 14 }); t.alignment = { horizontal: 'right', readingOrder: 'rtl' };
  if (c2 > c1) ws.mergeCells(1, c1, 1, c2);
}
const colName = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };

export async function buildWorkbook(syn, inputWitnesses = []) {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  const W = syn.witnesses, nW = W.length, N = syn.N, rows = syn.slots;
  const base = W[0].name;
  const ttl = syn.title || 'סינופסיס';
  const groups = [];
  W.forEach((w, k) => { if (groups.length && groups.at(-1)[0] === w.group) groups.at(-1)[2] = k; else groups.push([w.group, k, k]); });
  const gfill = Object.fromEntries(groups.map(([g], j) => [g, fill(PAL[j % 4])]));
  const segEnd = new Set(syn.units.map((u) => u[2]));

  // ---- Sheet 1: word synopsis, columns physically mirrored so it reads RTL in every viewer
  const ws = wb.addWorksheet('סינופסיס מילים', { views: [{ rightToLeft: false, zoomScale: 110 }] });
  const NAMEC = N + 1, GRPC = N + 2;
  const col = (i) => N - i;
  title(ws, `${ttl} — מהדורה סינופטית; ${base} בסיס ליישור`, Math.max(1, N - 14), GRPC);
  const R_NUM = 3, R_SEG = 4, R_W0 = 5, R_DIFF = R_W0 + nW;
  hdr(ws.getCell(R_NUM, NAMEC), "מס' יחידה"); hdr(ws.getCell(R_SEG, NAMEC), 'יחידה תחבירית');
  hdr(ws.getCell(R_DIFF, NAMEC), 'עדים החורגים מ' + base);
  for (const r of [R_NUM, R_SEG, R_DIFF]) hdr(ws.getCell(r, GRPC), '');
  W.forEach((w, k) => { const c = ws.getCell(R_W0 + k, NAMEC); hdr(c, w.name, gfill[w.group]); c.alignment = rtlc; });
  for (const [g, a, b] of groups) {
    hdr(ws.getCell(R_W0 + a, GRPC), g, gfill[g]);
    if (b > a) ws.mergeCells(R_W0 + a, GRPC, R_W0 + b, GRPC);
  }
  for (let i = 0; i < N; i++) {
    ws.getCell(R_NUM, col(i)).value = i + 1;
    for (let k = 0; k < nW; k++) {
      if (syn.covered[k][i]) continue;
      const cell = ws.getCell(R_W0 + k, col(i));
      const v = rows[k][i];
      cell.value = v ?? '—'; cell.font = font();
      if (v == null) { cell.fill = ABS; cell.font = font({ color: 'A6A6A6' }); }
      else if (isLacuna(v)) cell.fill = LAC;
      if (syn.variant[k][i] && v != null) cell.fill = VAR;
    }
    ws.getCell(R_DIFF, col(i)).value = syn.diffs[i].length ? syn.diffs[i].join(', ') : null;
  }
  for (const [n, s, e] of syn.units) {
    ws.getCell(R_SEG, col(e)).value = n;
    if (e > s) ws.mergeCells(R_SEG, col(e), R_SEG, col(s));
  }
  // lacuna spans: one merged cell over the covered slots
  syn.spans.forEach((list, k) => list.forEach(({ s, e, at }) => {
    if (e <= s) return;
    const txt = rows[k][at];
    for (let i = s; i <= e; i++) ws.getCell(R_W0 + k, col(i)).value = null;
    const a = ws.getCell(R_W0 + k, col(e));
    a.value = txt; a.fill = LAC; a.font = font();
    ws.mergeCells(R_W0 + k, col(e), R_W0 + k, col(s));
  }));
  for (let r = R_NUM; r <= R_DIFF; r++) {
    for (let i = 0; i < N; i++) {
      const cell = ws.getCell(r, col(i));
      cell.border = { left: segEnd.has(i) ? thick : thin, right: thin, top: thin, bottom: thin };
      cell.alignment = center;
      if (r === R_NUM || r === R_DIFF) cell.font = font({ size: 10, color: '595959' });
      if (r === R_SEG) { cell.font = font({ bold: true }); cell.fill = SEG; }
    }
  }
  for (let i = 0; i < N; i++) {
    const longest = Math.max(...rows.map((r) => (r[i] || '').length));
    ws.getColumn(col(i)).width = Math.max(11, longest * 1.3 + 2);
  }
  ws.getColumn(NAMEC).width = 30; ws.getColumn(GRPC).width = 8;
  for (let r = R_W0; r < R_W0 + nW; r++) ws.getRow(r).height = 30;
  ws.views = [{ rightToLeft: false, zoomScale: 110, topLeftCell: colName(Math.max(1, N - 12)) + '1', activeCell: colName(N) + R_W0 }];
  const lr = R_DIFF + 2;
  ws.getCell(lr, NAMEC).value = 'מקרא'; ws.getCell(lr, NAMEC).font = font({ bold: true, size: 11 });
  const leg = [
    ['רקע כתום', VAR, null, `נוסח השונה מ${base}. בהשוואה מתעלמים מסימני [ ] ( ) ? . של התעתיק; קיצור בגרש התואם את תחילת המילה אינו נחשב חילוף`],
    ['—', ABS, 'A6A6A6', 'המילה אינה בעד הזה'],
    ['רקע תכלת', LAC, null, 'קטע פגום כפי שבתעתיק (<...>, .., ...); תא ממוזג מכסה את המילים שהפגם חל עליהן לפי היישור'],
    ['קיצורי עדים', null, null, W.map((w) => `${w.siglum} = ${w.name}`).join('; ')],
    ['יישור אוטומטי', null, null, 'היישור והחלוקה ליחידות נעשו ב-Synopsify באופן אוטומטי; יש לבדוק אותם'],
  ];
  leg.forEach(([lab, f, color, ex], j) => {
    const r = lr + j + 1;
    const a = ws.getCell(r, NAMEC);
    a.value = lab; a.font = font({ size: 10, color: color || undefined }); a.border = bd; a.alignment = rtlc;
    if (f) a.fill = f;
    const c1 = Math.max(1, N - 18);
    if (N > c1) ws.mergeCells(r, c1, r, N);
    const b = ws.getCell(r, c1); b.value = ex; b.font = font({ size: 10 }); b.alignment = rtlc;
  });

  // ---- Sheet 2: clause-level synopsis
  const ws2 = wb.addWorksheet('סינופסיס יחידות', { views: [{ zoomScale: 110 }] });
  const UC = nW + 1, wcol = (k) => nW - k;
  title(ws2, `${ttl} — סינופסיס לפי יחידות תחביריות`, 1, UC);
  hdr(ws2.getCell(3, UC), 'יחידה');
  W.forEach((w, k) => hdr(ws2.getCell(3, wcol(k)), w.name, gfill[w.group]));
  unitTexts(syn).forEach((u, j) => {
    const r = 4 + j;
    const c = ws2.getCell(r, UC);
    c.value = u.label; c.font = font({ bold: true }); c.alignment = center; c.border = bd; c.fill = SEG;
    u.texts.forEach((tx, k) => {
      const cell = ws2.getCell(r, wcol(k));
      cell.value = tx || '—'; cell.font = tx ? font() : font({ color: 'A6A6A6' }); cell.alignment = rtl; cell.border = bd;
    });
    ws2.getRow(r).height = 75;
  });
  for (let k = 0; k < nW; k++) ws2.getColumn(wcol(k)).width = 26;
  ws2.getColumn(UC).width = 8;

  // ---- Sheet 3: variants against the base
  const ws3 = wb.addWorksheet('חילופי נוסח', { views: [{ state: 'frozen', ySplit: 3, zoomScale: 110 }] });
  const heads = ["מס' יחידה", 'יחידה', base, 'נוסח אחר', 'עד'], nc = heads.length, acol = (j) => nc - j;
  title(ws3, 'רשימת חילופי נוסח מול ' + base, 1, nc);
  heads.forEach((h, j) => hdr(ws3.getCell(3, acol(j)), h));
  let r = 4;
  for (const v of variantList(syn)) {
    [v.slot + 1, v.unit, v.base || '—', v.reading ?? 'חסר', v.witness].forEach((val, j) => {
      const cell = ws3.getCell(r, acol(j));
      cell.value = val; cell.font = j === 2 || j === 3 ? font() : font({ size: 10 });
      cell.alignment = j <= 1 ? center : rtlc; cell.border = bd;
    });
    r++;
  }
  [10, 8, 16, 20, 34].forEach((wd, j) => { ws3.getColumn(acol(j)).width = wd; });
  const note = ws3.getCell(r + 1, 1);
  note.value = 'קטעים פגומים אינם נמנים כאן כחילופי נוסח, וכן קיצורים בגרש התואמים את תחילת המילה.';
  note.font = font({ size: 10, italic: true }); note.alignment = { horizontal: 'right', readingOrder: 'rtl' };
  ws3.mergeCells(r + 1, 1, r + 1, nc);

  // ---- Sheets 4–5: transcriptions verbatim; parallels
  const textSheet = (name, heading, items) => {
    const s = wb.addWorksheet(name, { views: [{ zoomScale: 110 }] });
    title(s, heading, 1, 3);
    hdr(s.getCell(3, 3), 'מקור'); hdr(s.getCell(3, 2), 'עד'); hdr(s.getCell(3, 1), 'טקסט');
    items.forEach(([g, nm, tx], j) => {
      const rr = 4 + j;
      [[3, g, font({ size: 10 })], [2, nm, font({ bold: true, size: 11 })], [1, tx, font()]].forEach(([cc, val, fnt]) => {
        const c = s.getCell(rr, cc); c.value = val; c.font = fnt; c.alignment = rtl; c.border = bd;
      });
      s.getRow(rr).height = tx.length > 80 ? 80 : 30;
    });
    s.getColumn(1).width = 95; s.getColumn(2).width = 30; s.getColumn(3).width = 8;
  };
  textSheet('תעתיקים כלשונם', 'התעתיקים כפי שנמסרו', W.map((w) => [w.group, w.name, w.source]));
  const parallels = inputWitnesses.filter((w) => w.role === 'parallel');
  if (parallels.length) textSheet('מקבילות', 'מקבילות (כפי שהובאו בקובץ המקור)', parallels.map((w) => [w.group, w.name, w.text]));
  return wb;
}

export function fileName(syn) {
  const base = (syn.title || 'סינופסיס').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, '_');
  return `${base}_סינופסיס.xlsx`;
}

export async function downloadXlsx(syn, inputWitnesses) {
  const wb = await buildWorkbook(syn, inputWitnesses);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName(syn);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
