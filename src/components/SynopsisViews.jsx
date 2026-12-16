import { Fragment, useMemo, useRef } from 'react';
import { useI18n } from './I18n.jsx';
import { isLacuna } from '../lib/hebrew.js';
import { unitTexts, variantList } from '../lib/synopsis.js';

const groupIndex = (witnesses) => {
  const order = [];
  for (const w of witnesses) if (!order.includes(w.group)) order.push(w.group);
  return (g) => (order.indexOf(g) % 4) + 1;
};

/** Lacuna notation like `<...>` must stay LTR inside RTL text. */
function Reading({ text }) {
  if (!/[<>]/.test(text)) return text;
  return text.split(/(<[^>\s]*>?|[^<\s]*>)/).map((p, k) => (/[<>]/.test(p) ? <bdi key={k} dir="ltr">{p}</bdi> : p));
}

export function WordSynopsis({ syn, compact, selected, onSelect, onToggleUnit }) {
  const { t } = useI18n();
  const tableRef = useRef(null);
  const gi = groupIndex(syn.witnesses);
  const groups = useMemo(() => {
    const out = [];
    syn.witnesses.forEach((w, k) => {
      if (out.length && out.at(-1).g === w.group) out.at(-1).n++;
      else out.push({ g: w.group, start: k, n: 1 });
    });
    return out;
  }, [syn.witnesses]);
  const hasGroups = groups.length > 1;
  const unitEnd = useMemo(() => new Set(syn.units.map((u) => u[2])), [syn.units]);
  const cols = Array.from({ length: syn.N }, (_, i) => i);
  const spanAt = useMemo(() => syn.spans.map((list) => new Map(list.map((s) => [s.s, s]))), [syn.spans]);

  const hover = (i) => {
    const el = tableRef.current;
    if (!el) return;
    el.querySelectorAll('.is-hover-col').forEach((c) => c.classList.remove('is-hover-col'));
    if (i != null) el.querySelectorAll(`[data-col="${i}"]`).forEach((c) => c.classList.add('is-hover-col'));
  };
  const onOver = (e) => { const c = e.target.closest('[data-col]'); hover(c ? +c.dataset.col : null); };

  return (
    <div className="synopsis-scroll" dir="rtl" onMouseOver={onOver} onMouseLeave={() => hover(null)}>
      <table ref={tableRef} className={`synopsis${compact ? ' is-compact' : ''}${hasGroups ? ' has-groups' : ''}`} lang="he">
        <thead>
          <tr className="syn-units">
            {hasGroups ? <><th className="syn-group" /><th className="syn-name">{t('row_unit')}</th></> : <th className="syn-name">{t('row_unit')}</th>}
            {syn.units.map(([label, s, e]) => (
              <th key={s} className="syn-unit" colSpan={e - s + 1} scope="colgroup">{label}</th>
            ))}
          </tr>
          <tr className="syn-nums">
            {hasGroups ? <><th className="syn-group" /><th className="syn-name">{t('row_num')}</th></> : <th className="syn-name">{t('row_num')}</th>}
            {cols.map((i) => (
              <td key={i} data-col={i} className={unitEnd.has(i) ? 'is-unit-end' : ''}>
                <button type="button" className="syn-num-btn" onClick={() => onToggleUnit(i)} title={t('edit_hint')}>{i + 1}</button>
              </td>
            ))}
          </tr>
        </thead>
        <tbody>
          {syn.witnesses.map((w, k) => {
            const g = groups.find((x) => x.start === k);
            const cells = [];
            for (let i = 0; i < syn.N; i++) {
              if (syn.covered[k][i]) continue;
              const sp = spanAt[k].get(i);
              const v = syn.slots[k][i] ?? (sp ? syn.slots[k][sp.at] : null);
              const end = sp ? sp.e : i;
              const cls = ['syn-cell'];
              if (v == null) cls.push('is-absent');
              else if (isLacuna(v)) cls.push('is-lacuna');
              if (syn.variant[k][i] && v != null) cls.push('is-variant');
              if (unitEnd.has(end)) cls.push('is-unit-end');
              if (k === 0) cls.push('is-base');
              const isSel = selected && selected.w === k && selected.i === i;
              if (isSel) cls.push('is-selected');
              cells.push(
                <td key={i} data-col={i} className={cls.join(' ')} colSpan={sp ? sp.e - sp.s + 1 : undefined}
                    onClick={() => (v != null && !sp ? onSelect(isSel ? null : { w: k, i }) : onSelect(null))}
                    aria-selected={isSel || undefined}>
                  {v == null ? '—' : <Reading text={v} />}
                </td>,
              );
            }
            return (
              <tr key={k} className={k === 0 ? 'is-base' : undefined}>
                {hasGroups && g && <th className="syn-group" rowSpan={g.n} data-group={gi(w.group)} scope="rowgroup">{w.group}</th>}
                <th className="syn-name" scope="row" data-group={gi(w.group)}>
                  {w.name} <span className="syn-siglum" dir="auto">{w.siglum}</span>
                </th>
                {cells}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="syn-diff">
            {hasGroups ? <><th className="syn-group" /><th className="syn-name">{t('row_diff', { base: syn.witnesses[0].name })}</th></> : <th className="syn-name">{t('row_diff', { base: syn.witnesses[0].name })}</th>}
            {cols.map((i) => (
              <td key={i} data-col={i} className={unitEnd.has(i) ? 'is-unit-end' : ''} dir="auto">{syn.diffs[i].join(', ')}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export function Legend({ syn }) {
  const { t } = useI18n();
  return (
    <div className="legend" aria-label={t('legend')}>
      <span className="legend__item"><span className="legend__swatch legend__swatch--variant" />{t('legend_variant')}</span>
      <span className="legend__item"><span className="legend__swatch legend__swatch--absent">—</span>{t('legend_absent')}</span>
      <span className="legend__item"><span className="legend__swatch legend__swatch--lacuna" />{t('legend_lacuna')}</span>
      <span className="legend__item"><strong>{t('legend_sigla')}:</strong>&nbsp;
        <span dir="rtl">{syn.witnesses.map((w) => `${w.siglum} = ${w.name}`).join('; ')}</span></span>
    </div>
  );
}

export function UnitsView({ syn }) {
  const { t } = useI18n();
  const rows = unitTexts(syn);
  return (
    <div className="table-scroll" dir="rtl">
      <table className="units-view" lang="he">
        <thead>
          <tr><th>{t('col_unit')}</th>{syn.witnesses.map((w, k) => <th key={k}>{w.name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.s}>
              <th scope="row">{u.label}</th>
              {u.texts.map((tx, k) => <td key={k}>{tx ? <UnitText syn={syn} w={k} s={u.s} e={u.e} /> : '—'}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UnitText({ syn, w, s, e }) {
  const parts = [];
  for (let i = s; i <= e; i++) {
    const v = syn.slots[w][i];
    if (v == null || syn.covered[w][i]) continue;
    parts.push(<Fragment key={i}>{parts.length ? ' ' : ''}{syn.variant[w][i] ? <mark><Reading text={v} /></mark> : <Reading text={v} />}</Fragment>);
  }
  return parts;
}

export function VariantsView({ syn }) {
  const { t } = useI18n();
  const list = variantList(syn);
  let prevUnit = null;
  return (
    <div className="table-scroll" dir="rtl">
      <table className="variants-list" lang="he">
        <thead>
          <tr><th>{t('col_unit_no')}</th><th>{t('col_unit')}</th><th>{syn.witnesses[0].name}</th><th>{t('col_reading')}</th><th>{t('col_witness')}</th></tr>
        </thead>
        <tbody>
          {list.map((v, k) => {
            const start = v.unit !== prevUnit; prevUnit = v.unit;
            return (
              <tr key={k} className={start ? 'is-unit-start' : undefined}>
                <td>{v.slot + 1}</td><td>{v.unit}</td>
                <td>{v.base ? <Reading text={v.base} /> : '—'}</td>
                <td>{v.reading ? <mark><Reading text={v.reading} /></mark> : t('absent')}</td>
                <td>{v.witness}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SourcesView({ witnesses }) {
  const { t } = useI18n();
  return (
    <div className="table-scroll" dir="rtl">
      <table className="variants-list sources-list" lang="he">
        <thead><tr><th>{t('witness_group')}</th><th>{t('col_witness')}</th><th>{t('col_text')}</th></tr></thead>
        <tbody>
          {witnesses.map((w) => (
            <tr key={w.id}><td>{w.group}</td><td>{w.name}</td><td style={{ whiteSpace: 'pre-wrap' }}><Reading text={w.text} /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
