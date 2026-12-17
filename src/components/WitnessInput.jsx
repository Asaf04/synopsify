import { Fragment, useEffect, useRef, useState } from 'react';
import { useI18n } from './I18n.jsx';
import { parsePasted, splitSelection } from '../lib/input.js';
import { EXAMPLE, EXAMPLE_TITLE } from '../lib/example.js';
import { groupNames, moveToGroup, keepGroupsTogether, renameGroup, moveGroup, canMoveGroup } from '../lib/groups.js';
import { tokenAt, tokenRange } from '../lib/reading.js';
import ImageReading from './ImageReading.jsx';

const isImage = (f) => f && f.type && f.type.startsWith('image/');
const imageFiles = (dt) => [...(dt?.files || [])].filter(isImage);

let nextId = 1;
export const withIds = (list) => list.map((w) => ({ id: nextId++, siglum: '', ...w }));

/** Paste-all box + editable witness cards. `witnesses[0]` is the base. */
export default function WitnessInput({ view, onGo, witnesses, setWitnesses, setParallels, setTitle }) {
  const { t } = useI18n();
  const [bulk, setBulk] = useState('');
  const [skipped, setSkipped] = useState([]);

  const apply = (text) => {
    const result = parsePasted(text, 'משנה');
    const parsed = result.witnesses;
    if (!parsed.length) return;
    setSkipped(result.skipped || []);
    // texts under a "מקבילות" heading go to the parallels panel, not to the witnesses;
    // witnesses read from images are not part of the pasted text, so they stay
    setWitnesses((ws) => [...withIds(parsed.filter((w) => w.role !== 'parallel')), ...ws.filter((w) => w.image)]);
    setParallels(withIds(parsed.filter((w) => w.role === 'parallel')));
  };
  // The pasted text is split into witnesses as it arrives: at once on paste, and after a pause in
  // typing (without leaving the box, so typing is not interrupted).
  const typing = useRef(0);
  useEffect(() => () => clearTimeout(typing.current), []);
  const onBulkChange = (value) => {
    setBulk(value);
    clearTimeout(typing.current);
    if (value.trim()) typing.current = setTimeout(() => apply(value), 900);
  };
  const onBulkPaste = (e) => {
    if (imageFiles(e.clipboardData).length) return; // an image: handled by the panel (onPanelPaste)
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

  // Witnesses from images: each image becomes a witness, read in the browser one after the other.
  const imageCount = useRef(0);
  const fileInput = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [script, setScript] = useState('manuscript'); // 'manuscript' (BiblIA) or 'print' (Tesseract)
  const addImages = async (files) => {
    if (!files.length) return;
    onGo('witnesses');
    const { loadImage, readImage } = await import('../lib/ocr.js');
    const queue = [];
    for (const file of files) {
      let loaded;
      try { loaded = await loadImage(file); } catch { continue; }
      const [w] = withIds([{
        name: t('image_witness_name', { n: ++imageCount.current }), role: 'witness', text: '',
        image: { url: loaded.url, width: loaded.width, height: loaded.height }, status: 'loading', progress: 0,
      }]);
      setWitnesses((ws) => [...ws, { ...w, group: ws.at(-1)?.group || 'משנה' }]);
      queue.push([w.id, loaded]);
    }
    for (const [id, loaded] of queue) {
      try {
        const { words, text } = await readImage(loaded, (status, progress) => update(id, { status, progress }), script);
        update(id, { status: 'done', reading: { words }, text });
      } catch (err) {
        update(id, { status: 'error', error: String(err?.message || err) });
      }
    }
  };
  const onPanelPaste = (e) => {
    const files = imageFiles(e.clipboardData);
    if (!files.length) return;
    e.preventDefault();
    addImages(files);
  };
  const dropProps = {
    onDragOver: (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); setDragging(true); } },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false); },
    onDrop: (e) => { const files = imageFiles(e.dataTransfer); setDragging(false); if (files.length) { e.preventDefault(); addImages(files); } },
  };
  const remove = (id) => { setWitnesses((ws) => ws.filter((w) => w.id !== id)); setPicked((p) => { const n = new Set(p); n.delete(id); return n; }); };
  const makeBase = (id) => setWitnesses((ws) => keepGroupsTogether([ws.find((w) => w.id === id), ...ws.filter((w) => w.id !== id)]));
  // Witnesses ticked for a group move, and the group fields' list of existing groups.
  const [picked, setPicked] = useState(() => new Set());
  const groups = groupNames(witnesses);
  const togglePick = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const movePicked = (ids, group) => { setWitnesses((ws) => moveToGroup(ws, ids, group)); setPicked(new Set()); };
  // A group typed or picked in a card: gather that group's witnesses together once the name is settled.
  const setGroup = (id, group, settle) => setWitnesses((ws) => {
    const next = ws.map((w) => (w.id === id ? { ...w, group } : w));
    return settle ? keepGroupsTogether(next) : next;
  });
  const settleGroups = () => setWitnesses((ws) => keepGroupsTogether(ws));
  // Move the selected part of a witness's text into a new witness right after it.
  const splitOut = (id, start, end) => setWitnesses((ws) => {
    const k = ws.findIndex((w) => w.id === id);
    const { rest, name, text } = splitSelection(ws[k].text, start, end);
    if (!text) return ws;
    const created = withIds([{ name: name || t('new_witness'), group: ws[k].group, role: 'witness', text }]);
    return [...ws.slice(0, k), { ...ws[k], text: rest }, ...created, ...ws.slice(k + 1)];
  });
  const add = () => setWitnesses((ws) => [...ws, ...withIds([{ name: t('new_witness'), group: ws.at(-1)?.group || 'משנה', role: 'witness', text: '' }])]);

  const aligned = witnesses;

  // Two pages share this component, so its state (the pasted text, picked cards) survives moving
  // between them. 'paste': the start screen, later the pasted text; 'witnesses': the cards.
  // Until something is pasted only the paste box is shown. The paste box keeps its place in the
  // tree, so it keeps the focus when the rest appears.
  const started = witnesses.length > 0;
  const openFiles = () => fileInput.current?.click();
  const loadExample = () => { setTitle(EXAMPLE_TITLE); apply(EXAMPLE); };
  const clearAll = () => { setWitnesses([]); setParallels([]); setBulk(''); setTitle(''); setSkipped([]); setPicked(new Set()); onGo('paste'); };
  const fileField = (
    <input ref={fileInput} type="file" accept="image/*" multiple hidden
           onChange={(e) => { addImages([...e.target.files].filter(isImage)); e.target.value = ''; }} />
  );

  if (view === 'witnesses') {
    return (
      <section className={`panel${dragging ? ' is-dropping' : ''}`} aria-labelledby="input-title" onPaste={onPanelPaste} {...dropProps}>
        {fileField}
        <div className="panel-head">
          <div>
            <h2 className="panel-title" id="input-title" tabIndex={-1}>{t('page_witnesses')}</h2>
            <p className="panel-hint">{aligned.length ? t('cards_hint') : t('cards_empty')}</p>
          </div>
          <span className="image-intake">
            <button type="button" className="btn btn-secondary" onClick={openFiles}>{t('image_btn')}</button>
            <select className="image-script" value={script} onChange={(e) => setScript(e.target.value)}
                    aria-label={t('image_script')} title={t('image_script')}>
              <option value="manuscript">{t('image_script_ms')}</option>
              <option value="print">{t('image_script_print')}</option>
            </select>
          </span>
        </div>
        {skipped.length > 0 && (
          <p className="notice">{t('skipped_labels', { n: skipped.length })} <span dir="auto">{skipped.join(' · ')}</span></p>
        )}
        {picked.size > 0 && (
          <GroupBar n={picked.size} groups={groups} t={t}
                    onMove={(g) => movePicked([...picked], g)} onCancel={() => setPicked(new Set())}
                    onAll={() => setPicked(new Set(witnesses.map((w) => w.id)))} />
        )}
        <datalist id="group-options">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        <ol className="witness-list">
          {aligned.map((w, k) => (
            <Fragment key={w.id}>
              {w.group !== aligned[k - 1]?.group && (
                <GroupHead name={w.group} first={k === 0} t={t}
                           canUp={canMoveGroup(witnesses, w.group, -1)} canDown={canMoveGroup(witnesses, w.group, 1)}
                           onMove={(dir) => setWitnesses((ws) => moveGroup(ws, w.group, dir))}
                           onRename={(to) => setWitnesses((ws) => renameGroup(ws, w.group, to))} />
              )}
              <WitnessCard w={w} isBase={k === 0} update={update} remove={remove} makeBase={makeBase} splitOut={splitOut}
                           picked={picked.has(w.id)} onPick={() => togglePick(w.id)} groups={groups}
                           setGroup={setGroup} settleGroups={settleGroups} t={t} />
            </Fragment>
          ))}
        </ol>
        <button type="button" className="btn btn-secondary add-witness" onClick={add}>+ {t('add_witness')}</button>
        <ReadingProgress witnesses={witnesses} t={t} />
      </section>
    );
  }

  return (
    <section className={`panel${started ? '' : ' panel--start'}${dragging ? ' is-dropping' : ''}`} aria-labelledby="input-title" onPaste={onPanelPaste} {...dropProps}>
      {fileField}
      {!started ? (
        <div className="start-head">
          <h2 className="start-title" id="input-title" tabIndex={-1}>{t('start_title')}</h2>
          <p className="start-lead">{t('start_lead')}</p>
        </div>
      ) : (
        <div className="panel-head appear">
          <div>
            <h2 className="panel-title" id="input-title" tabIndex={-1}>{t('page_paste')}</h2>
            <p className="panel-hint">{t('page_paste_hint')}</p>
          </div>
          <div className="button-row">
            <button type="button" className="btn btn-secondary" onClick={loadExample}>{t('example_btn')}</button>
            <button type="button" className="btn btn-ghost" onClick={clearAll}>{t('clear_btn')}</button>
          </div>
        </div>
      )}
      <div className="tab-panel">
        <textarea id="bulk" className="bulk-paste" dir="rtl" lang="he" rows={started ? 12 : 14} value={bulk}
                  placeholder={t('bulk_placeholder')} onChange={(e) => onBulkChange(e.target.value)}
                  onPaste={onBulkPaste} aria-label={t('mode_bulk')} aria-describedby={started ? 'bulk-auto bulk-format' : 'input-title'} />
        {started ? (
          <>
            <p className="found appear appear--late" role="status">
              <span>{t('found_n', { n: aligned.length })} <span dir="auto">{aligned.map((w) => w.name).join(' · ')}</span></span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onGo('witnesses')}>{t('go_witnesses')}</button>
            </p>
            <p className="panel-hint appear appear--late" id="bulk-auto">{t('bulk_auto')}</p>
            <details className="format-guide appear appear--late" id="bulk-format">
              <summary className="field-label">{t('format_title')}</summary>
              <ul>
                {['format_1', 'format_2', 'format_3', 'format_4', 'format_5'].map((k) => <li key={k}>{t(k)}</li>)}
              </ul>
            </details>
          </>
        ) : (
          <p className="start-more">
            <span>{t('start_or')}</span>
            <button type="button" className="link-btn" onClick={openFiles}>{t('start_image')}</button>
            <span aria-hidden="true">·</span>
            <button type="button" className="link-btn" onClick={loadExample}>{t('start_example')}</button>
          </p>
        )}
      </div>
      <ReadingProgress witnesses={witnesses} t={t} />
    </section>
  );
}

function WitnessCard({ w, isBase, update, remove, makeBase, splitOut, picked, onPick, groups, setGroup, settleGroups, t }) {
  const [sel, setSel] = useState(false);
  const [activeTok, setActiveTok] = useState(null);
  const textRef = useRef(null);
  const onSelect = (e) => {
    const { selectionStart: a, selectionEnd: b, value } = e.target;
    setSel(!!value.slice(a, b).trim());
    if (w.image) setActiveTok(value.trim() ? tokenAt(value, a) : null);
  };
  // A box clicked in the image: select the word read there in the transcription. Moving from the
  // review panel (focusText false) leaves the focus in the panel.
  const pickToken = (k, focusText = true) => {
    const el = textRef.current, r = tokenRange(w.text, k);
    setActiveTok(k);
    if (!el || !r) return;
    if (focusText) el.focus({ preventScroll: true });
    el.setSelectionRange(r[0], r[1]);
  };
  const setSure = (i, certain) => {
    const sure = new Set(w.reading?.sure || []);
    if (certain) sure.add(i); else sure.delete(i);
    update(w.id, { reading: { ...w.reading, sure: [...sure] } });
  };
  return (
    <li id={`witness-${w.id}`} className={`witness-card${isBase ? ' is-base' : ''}${picked ? ' is-picked' : ''}`}>
      <div className="witness-card__head">
        <label className="witness-pick" title={t('pick_title')}>
          <input type="checkbox" checked={picked} onChange={onPick} aria-label={t('pick_aria', { name: w.name })} />
        </label>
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
          <input className="witness-group" dir="rtl" value={w.group} list="group-options" title={t('group_field_title')}
                 onChange={(e) => setGroup(w.id, e.target.value, groups.includes(e.target.value) && e.target.value !== w.group)}
                 onBlur={settleGroups} />
        </label>
        <label className="witness-base" title={t('witness_base_title')}>
          <input type="radio" name="base" checked={!!isBase} onChange={() => makeBase(w.id)} />
          {t('witness_base')}
        </label>
        <button type="button" className="btn btn-icon" aria-label={t('witness_remove', { name: w.name })} onClick={() => remove(w.id)}>×</button>
      </div>
      {w.image && <ImageReading w={w} active={activeTok} onPick={pickToken}
                                  onText={(text) => update(w.id, { text })} onSure={setSure}
                                  onPatch={(patch) => update(w.id, patch)} t={t} />}
      <textarea className="witness-text" dir="rtl" lang="he" rows={w.image ? 6 : 3} value={w.text} aria-label={`${t('witness_text')}: ${w.name}`}
                onChange={(e) => update(w.id, { text: e.target.value })} onSelect={onSelect} ref={textRef} />
      {sel && (
        <div className="split-bar">
          <button type="button" className="btn btn-secondary btn-sm"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { const el = textRef.current; splitOut(w.id, el.selectionStart, el.selectionEnd); setSel(false); }}>
            {t('split_btn')}
          </button>
          <span className="panel-hint">{t('split_hint')}</span>
        </div>
      )}
    </li>
  );
}

/** Shown while witnesses are ticked: move them into an existing group or a new one. */
function GroupBar({ n, groups, onMove, onCancel, onAll, t }) {
  const [target, setTarget] = useState(groups[0] || '');
  const [fresh, setFresh] = useState('');
  return (
    <div className="group-bar" role="group" aria-label={t('picked_n', { n })}>
      <strong className="group-bar__count">{t('picked_n', { n })}</strong>
      <div className="group-bar__row">
        <label className="group-bar__label" htmlFor="group-target">{t('move_to_group')}</label>
        <select id="group-target" className="input group-bar__input" dir="rtl" value={target} onChange={(e) => setTarget(e.target.value)}>
          {groups.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => onMove(target)}>{t('move_btn')}</button>
      </div>
      <form className="group-bar__row" onSubmit={(e) => { e.preventDefault(); if (fresh.trim()) onMove(fresh); }}>
        <label className="group-bar__label" htmlFor="group-new">{t('new_group')}</label>
        <input id="group-new" className="input group-bar__input" dir="rtl" value={fresh} placeholder={t('new_group_placeholder')}
               onChange={(e) => setFresh(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!fresh.trim()}>{t('new_group_btn')}</button>
      </form>
      <div className="group-bar__row">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAll}>{t('pick_all')}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>{t('pick_none')}</button>
      </div>
    </div>
  );
}

/** Heading above a group's witnesses: rename the group, or move it up or down among the groups. */
function GroupHead({ name, first, canUp, canDown, onMove, onRename, t }) {
  const [draft, setDraft] = useState(name);
  useEffect(() => setDraft(name), [name]);
  const commit = () => { if (draft.trim() && draft.trim() !== name) onRename(draft); else setDraft(name); };
  return (
    <li className="witness-group-head">
      <label className="witness-group-head__name">
        <span className="witness-field__label">{t('group_name')}</span>
        <input className="input" dir="rtl" value={draft} title={t('group_rename_title')}
               onChange={(e) => setDraft(e.target.value)} onBlur={commit}
               onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } if (e.key === 'Escape') setDraft(name); }} />
      </label>
      <div className="witness-group-head__moves" role="group" aria-label={t('group_order')}>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!canUp} onClick={() => onMove(-1)}
                aria-label={t('group_up_aria', { name })}>↑ {t('group_up')}</button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={!canDown} onClick={() => onMove(1)}
                aria-label={t('group_down_aria', { name })}>↓ {t('group_down')}</button>
      </div>
      {first && <span className="panel-hint witness-group-head__note">{t('group_base_first')}</span>}
    </li>
  );
}

/**
 * While images are being read: a small panel fixed to the corner of the window with a bar per
 * image, so the user can see the progress from anywhere on the page and keep working meanwhile.
 * Clicking an entry scrolls to its witness.
 */
function ReadingProgress({ witnesses, t }) {
  const busy = witnesses.filter((w) => w.status === 'loading' || w.status === 'reading');
  if (!busy.length) return null;
  return (
    <aside className="reading-progress" role="status" aria-live="polite" aria-label={t('progress_title')}>
      <p className="reading-progress__title">{t('progress_title')}</p>
      <p className="reading-progress__hint">{t('progress_hint')}</p>
      <ul>
        {busy.map((w) => {
          const pct = Math.round((w.progress || 0) * 100);
          return (
            <li key={w.id}>
              <button type="button" className="reading-progress__item"
                      onClick={() => document.getElementById(`witness-${w.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                <span className="reading-progress__label">
                  <span>{w.name}</span>
                  <span>{w.status === 'loading' ? t('progress_loading', { p: pct }) : t('progress_reading', { p: pct })}</span>
                </span>
                <span className="reading-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <span style={{ inlineSize: `${pct}%` }} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
