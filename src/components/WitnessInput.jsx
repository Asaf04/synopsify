import { useEffect, useRef, useState } from 'react';
import { useI18n } from './I18n.jsx';
import { parsePasted } from '../lib/input.js';
import { EXAMPLE, EXAMPLE_TITLE } from '../lib/example.js';

let nextId = 1;
export const withIds = (list) => list.map((w) => ({ id: nextId++, siglum: '', ...w }));

/** Paste-all box + editable witness cards. `witnesses[0]` is the base. */
export default function WitnessInput({ witnesses, setWitnesses, setParallels, title, setTitle }) {
  const { t } = useI18n();
  const [mode, setMode] = useState(witnesses.length ? 'cards' : 'bulk');
  const [bulk, setBulk] = useState('');
  const [skipped, setSkipped] = useState([]);

  const apply = (text, { show = true } = {}) => {
    const result = parsePasted(text, 'משנה');
    const parsed = result.witnesses;
    if (!parsed.length) return;
    setSkipped(result.skipped || []);
    // texts under a "מקבילות" heading go to the parallels panel, not to the witnesses
    setWitnesses(withIds(parsed.filter((w) => w.role !== 'parallel')));
    setParallels(withIds(parsed.filter((w) => w.role === 'parallel')));
    if (show) setMode('cards');
  };
  // The pasted text is split into witnesses as it arrives: at once on paste, and after a pause in
  // typing (without leaving the box, so typing is not interrupted).
  const typing = useRef(0);
  useEffect(() => () => clearTimeout(typing.current), []);
  const onBulkChange = (value) => {
    setBulk(value);
    clearTimeout(typing.current);
    if (value.trim()) typing.current = setTimeout(() => apply(value, { show: false }), 900);
  };
  const onBulkPaste = (e) => {
    const el = e.target;
    const pasted = e.clipboardData.getData('text');
    if (!pasted.trim()) return;
    e.preventDefault();
    const value = el.value.slice(0, el.selectionStart) + pasted + el.value.slice(el.selectionEnd);
    clearTimeout(typing.current);
    setBulk(value);
    apply(value);
  };
  const update = (id, patch) => setWitnesses((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)));
  const remove = (id) => setWitnesses((ws) => ws.filter((w) => w.id !== id));
  const makeBase = (id) => setWitnesses((ws) => [ws.find((w) => w.id === id), ...ws.filter((w) => w.id !== id)]);
  const add = () => setWitnesses((ws) => [...ws, ...withIds([{ name: t('new_witness'), group: ws.at(-1)?.group || 'משנה', role: 'witness', text: '' }])]);

  const aligned = witnesses;

  return (
    <section className="panel" aria-labelledby="input-title">
      <div className="panel-head">
        <h2 className="panel-title" id="input-title" tabIndex={-1}>{t('input_title')}</h2>
        <div className="button-row">
          <button type="button" className="btn btn-secondary" onClick={() => { setTitle(EXAMPLE_TITLE); apply(EXAMPLE); }}>{t('example_btn')}</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setWitnesses([]); setParallels([]); setBulk(''); setTitle(''); setSkipped([]); setMode('bulk'); }}>{t('clear_btn')}</button>
        </div>
      </div>
      <div className="steps" aria-labelledby="steps-title">
        <h3 className="field-label" id="steps-title">{t('steps_title')}</h3>
        <ol className="steps__list">
          {['step1', 'step2', 'step3', 'step4'].map((k) => <li key={k}>{t(k)}</li>)}
        </ol>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="ed-title">{t('title_label')}</label>
        <input id="ed-title" className="input" dir="rtl" value={title} placeholder={t('title_placeholder')}
               aria-describedby="ed-title-hint" onChange={(e) => setTitle(e.target.value)} />
        <p className="panel-hint" id="ed-title-hint">{t('title_hint')}</p>
      </div>

      <div className="tabs" role="tablist">
        <button type="button" role="tab" className="tab" aria-selected={mode === 'bulk'} onClick={() => setMode('bulk')}>{t('mode_bulk')}</button>
        <button type="button" role="tab" className="tab" aria-selected={mode === 'cards'} onClick={() => setMode('cards')}>{t('mode_cards', { n: witnesses.length })}</button>
      </div>

      {mode === 'bulk' ? (
        <div className="tab-panel">
          <textarea id="bulk" className="bulk-paste" dir="rtl" lang="he" rows={12} value={bulk}
                    placeholder={t('bulk_placeholder')} onChange={(e) => onBulkChange(e.target.value)}
                    onPaste={onBulkPaste} aria-label={t('mode_bulk')} aria-describedby="bulk-auto bulk-format" />
          <p className="panel-hint" id="bulk-auto">{t('bulk_auto')}</p>
          <div className="format-guide" id="bulk-format">
            <h3 className="field-label">{t('format_title')}</h3>
            <ul>
              {['format_1', 'format_2', 'format_3', 'format_4'].map((k) => <li key={k}>{t(k)}</li>)}
            </ul>
          </div>
        </div>
      ) : (
        <div className="tab-panel">
          <p className="panel-hint">{aligned.length ? t('cards_hint') : t('cards_empty')}</p>
          {skipped.length > 0 && (
            <p className="notice">{t('skipped_labels', { n: skipped.length })} <span dir="auto">{skipped.join(' · ')}</span></p>
          )}
          <ol className="witness-list">
            {aligned.map((w, k) => (
              <WitnessCard key={w.id} w={w} isBase={k === 0} update={update} remove={remove} makeBase={makeBase} t={t} />
            ))}
          </ol>
          <button type="button" className="btn btn-secondary add-witness" onClick={add}>+ {t('add_witness')}</button>
        </div>
      )}
    </section>
  );
}

function WitnessCard({ w, isBase, update, remove, makeBase, t }) {
  return (
    <li className={`witness-card${isBase ? ' is-base' : ''}`}>
      <div className="witness-card__head">
        <label className="witness-field witness-field--name">
          <span className="witness-field__label">{t('witness_name')}</span>
          <input className="witness-name" dir="rtl" value={w.name} onChange={(e) => update(w.id, { name: e.target.value })} />
        </label>
        <label className="witness-field witness-field--siglum">
          <span className="witness-field__label">{t('witness_siglum')}</span>
          <input className="witness-siglum" dir="auto" value={w.siglum} onChange={(e) => update(w.id, { siglum: e.target.value })} />
        </label>
        <label className="witness-field witness-field--group">
          <span className="witness-field__label">{t('witness_group')}</span>
          <input className="witness-group" dir="rtl" value={w.group} onChange={(e) => update(w.id, { group: e.target.value })} />
        </label>
        <label className="witness-base" title={t('witness_base_title')}>
          <input type="radio" name="base" checked={!!isBase} onChange={() => makeBase(w.id)} />
          {t('witness_base')}
        </label>
        <button type="button" className="btn btn-icon" aria-label={t('witness_remove', { name: w.name })} onClick={() => remove(w.id)}>×</button>
      </div>
      <textarea className="witness-text" dir="rtl" lang="he" rows={3} value={w.text} aria-label={`${t('witness_text')}: ${w.name}`}
                onChange={(e) => update(w.id, { text: e.target.value })} />
    </li>
  );
}
