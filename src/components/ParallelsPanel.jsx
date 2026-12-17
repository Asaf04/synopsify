import { useEffect, useMemo, useState } from 'react';
import { useI18n } from './I18n.jsx';
import { findParallels, fetchText, queryPhrases } from '../lib/parallels.js';
import { withIds } from './WitnessInput.jsx';

const cache = new Map(); // phrases key → result, so unit edits or re-renders never search again

// The local matcher (Yerushalmi, Amoraic midrash) lives in a worker that loads the corpus on first use.
let matcher = null;
let seq = 0;
const waiting = new Map();
function localMatch(text) {
  if (!matcher) {
    matcher = new Worker(new URL('../parallelsWorker.js', import.meta.url), { type: 'module' });
    matcher.onmessage = (e) => {
      const w = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (!w) return;
      if (e.data.error) w.reject(new Error(e.data.error)); else w.resolve(e.data.hits);
    };
  }
  const id = ++seq;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    matcher.postMessage({ id, url: `${import.meta.env.BASE_URL}corpus/corpus.json`, text });
  });
}
/** Starts loading the local corpus (in its worker) ahead of the first search. */
export function warmParallels() {
  localMatch('').catch(() => {});
}

const WAIT_MS = 1200; // let the user finish pasting before asking Sefaria
const FIRST_WAIT_MS = 300; // the first search: the text was just pasted whole
let searchedOnce = false;
const SHOWN = 5;

const GROUP = { mishnah: 'משנה', tosefta: 'תוספתא', bavli: 'בבלי', yerushalmi: 'ירושלמי', 'midrash-halakha': 'מדרש הלכה', midrash: 'מדרש', other: 'מקבילה' };

/**
 * Parallels have their own place: they are not witnesses and are never aligned. The panel holds the
 * parallels the user collected (pasted under a "מקבילות" heading, added from Sefaria, or typed in)
 * and, once there is a text to search with, automatic suggestions from Sefaria.
 */
export default function ParallelsPanel({ syn, parallels, setParallels, onToast, onHome }) {
  const { t } = useI18n();
  const update = (id, patch) => setParallels((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const remove = (id) => setParallels((ps) => ps.filter((p) => p.id !== id));
  const addEmpty = () => setParallels((ps) => [...ps, ...withIds([{ name: t('new_parallel'), group: 'מקבילה', role: 'parallel', text: '' }])]);

  return (
    <section className="panel parallels-panel" aria-labelledby="parallels-title">
      <div className="panel-head">
        <h2 className="panel-title" id="parallels-title">{t('parallels_panel')}</h2>
      </div>
      <p className="panel-hint">{t('parallels_hint')}</p>
      {parallels.length > 0 && (
        <ol className="witness-list parallel-list">
          {parallels.map((p) => <ParallelCard key={p.id} p={p} update={update} remove={remove} t={t} />)}
        </ol>
      )}
      <button type="button" className="btn btn-secondary add-witness" onClick={addEmpty}>+ {t('add_parallel')}</button>
      {syn ? <Suggestions syn={syn} parallels={parallels} setParallels={setParallels} onToast={onToast} onHome={onHome} />
        : <p className="panel-hint parallels-wait">{t('par_wait')}</p>}
    </section>
  );
}

function ParallelCard({ p, update, remove, t }) {
  return (
    <li className="witness-card parallel-card">
      <div className="witness-card__head">
        <input className="witness-name" dir="rtl" value={p.name} aria-label={t('parallel_name')} onChange={(e) => update(p.id, { name: e.target.value })} />
        <input className="witness-group" dir="rtl" value={p.group} aria-label={t('witness_group')} onChange={(e) => update(p.id, { group: e.target.value })} />
        {p.sefaria && <a className="par-open" href={sefariaUrl(p.sefaria)} target="_blank" rel="noreferrer">{t('par_open')}</a>}
        <button type="button" className="btn btn-icon" aria-label={t('witness_remove', { name: p.name })} onClick={() => remove(p.id)}>×</button>
      </div>
      <textarea className="witness-text" dir="rtl" lang="he" rows={3} value={p.text} aria-label={`${t('witness_text')}: ${p.name}`}
                onChange={(e) => update(p.id, { text: e.target.value })} />
    </li>
  );
}

const sefariaUrl = (ref) => `https://www.sefaria.org/${encodeURIComponent(ref.replace(/ /g, '_')).replace(/%3A/g, ':')}?lang=he`;

/** Possible parallels in rabbinic literature, found automatically on Sefaria. */
function Suggestions({ syn, parallels, setParallels, onToast, onHome }) {
  const { t } = useI18n();
  const phrases = useMemo(() => queryPhrases(syn), [syn.N, syn.slots]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = phrases.join('|');
  const [state, setState] = useState(() => (cache.has(key) ? { status: 'done', ...cache.get(key) } : { status: 'idle' }));
  const [progress, setProgress] = useState(0);
  const [adding, setAdding] = useState(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!phrases.length) { setState({ status: 'none' }); return undefined; }
    if (cache.has(key)) { setState({ status: 'done', ...cache.get(key) }); return undefined; }
    const ctl = new AbortController();
    setState({ status: 'searching' });
    setProgress(0);
    const h = setTimeout(() => {
      findParallels(syn, { phrases, local: localMatch, signal: ctl.signal, onProgress: (d, n) => setProgress(d / n) })
        .then((r) => { cache.set(key, r); setState({ status: 'done', ...r }); })
        .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error' }); });
    }, searchedOnce ? WAIT_MS : FIRST_WAIT_MS);
    searchedOnce = true;
    return () => { clearTimeout(h); ctl.abort(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // the passage the text was identified as: the app can name the edition after it
  const homeRef = state.status === 'done' ? state.home?.[0]?.heRef : null;
  useEffect(() => { if (homeRef && onHome) onHome(homeRef); }, [homeRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const added = new Set(parallels.filter((w) => w.sefaria).map((w) => w.sefaria));

  const add = async (p) => {
    setAdding(p.ref);
    try {
      const r = await fetchText(p.ref);
      setParallels((ps) => [...ps, ...withIds([{
        name: r.heRef, group: GROUP[p.category] || 'מקבילה', role: 'parallel', text: r.text, sefaria: p.ref,
      }])]);
      onToast(t('par_added', { ref: r.heRef }));
    } catch {
      onToast(t('par_error'), 'error');
    } finally {
      setAdding(null);
    }
  };

  return (
    <div className="parallels" aria-labelledby="par-title" aria-busy={state.status === 'searching'}>
      <div className="parallels-head">
        <h3 className="field-label" id="par-title">{t('par_title')}</h3>
        <span className="parallels-source">{t('par_source')}</span>
      </div>

      {state.status === 'searching' && (
        <div className="parallels-status" role="status">
          <span>{t('par_searching')}</span>
          <span className="par-meter" aria-hidden="true"><span style={{ inlineSize: `${Math.round(progress * 100)}%` }} /></span>
        </div>
      )}
      {state.status === 'error' && <p className="notice notice--error">{t('par_unreachable')}</p>}
      {state.status === 'none' && <p className="panel-hint">{t('par_none_query')}</p>}

      {state.status === 'done' && (
        <>
          {state.home.length > 0 && (
            <p className="parallels-home" dir="rtl">
              {t('par_home')}{' '}
              <a href={state.home[0].url} target="_blank" rel="noreferrer">{state.home[0].heRef}</a>
              {state.home.length > 1 && <span className="par-more"> {t('par_home_more', { n: state.home.length - 1 })}</span>}
            </p>
          )}
          {state.parallels.length === 0 ? (
            <p className="panel-hint">{t('par_nothing')}</p>
          ) : (
            <ol className="parallels-list">
              {(all ? state.parallels : state.parallels.slice(0, SHOWN)).map((p) => (
                <li key={p.ref} className="par-item">
                  <div className="par-main" dir="rtl">
                    <a className="par-ref" href={p.url} target="_blank" rel="noreferrer">{p.heRef}</a>
                    <span className={`par-cat par-cat--${p.category}`}>{t(`cat_${GROUP[p.category] ? p.category : 'other'}`)}</span>
                    {p.snippet && <q className="par-snippet">{p.snippet}</q>}
                    {!p.snippet && p.words && <span className="par-snippet par-words">{t('par_words')} {p.words.slice(0, 8).join(' · ')}</span>}
                  </div>
                  <div className="par-side">
                    <span className="par-why">
                      {p.shared > 0 && t('par_shared', { n: p.shared, of: p.of })}
                      {p.shared > 0 && (p.link || p.words) && ' · '}
                      {p.words && t('par_rare', { n: p.words.length })}
                      {p.words && p.link && ' · '}
                      {p.link && t('par_linked')}
                    </span>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={added.has(p.ref) || adding === p.ref} onClick={() => add(p)}>
                      {added.has(p.ref) ? t('par_in') : adding === p.ref ? t('par_adding') : t('par_add')}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {state.parallels.length > SHOWN && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAll((a) => !a)}>
              {all ? t('par_fewer') : t('par_more', { n: state.parallels.length - SHOWN })}
            </button>
          )}
          <p className="panel-hint">{t('par_note')}</p>
        </>
      )}
    </div>
  );
}
