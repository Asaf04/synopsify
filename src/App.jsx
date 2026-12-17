import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useI18n } from './components/I18n.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import Toast from './components/Toast.jsx';
import Logo from './components/Logo.jsx';
import WitnessInput from './components/WitnessInput.jsx';
import ParallelsPanel, { warmParallels } from './components/ParallelsPanel.jsx';
import { WordSynopsis, Legend, UnitsView, VariantsView, SourcesView } from './components/SynopsisViews.jsx';
import { DownloadIcon } from './components/Icons.jsx';
import { toggleBoundary, nudge, shiftRest, canMove, extent, finish } from './lib/synopsis.js';
import { singleWitness } from './lib/parallels.js';
import { linkTokens } from './lib/reading.js';
import { ImageCrop } from './components/ImageReading.jsx';

const DEBOUNCE_MS = 500;

/**
 * Where the word in synopsis cell (w, i) was read, for a witness read from an image:
 * { image, word } with the word's box, { image } for a word the user typed in, or null.
 */
function sourceOf(syn, witness, w, i) {
  if (!witness?.image || !witness.reading) return null;
  const [s, e] = extent(syn, w, i);
  let at = s;
  while (at <= e && syn.slots[w][at] == null) at++;
  const tok = syn.slots[w].slice(0, at + 1).filter((x) => x != null).length - 1;
  const k = linkTokens(witness.reading.words, witness.text)[tok];
  return { image: witness.image, word: k == null ? null : witness.reading.words[k] };
}

/** The reading shown in the cell at (w, i); a reading spanning several slots sits at one of them. */
function wordAt(syn, w, i) {
  const [s, e] = extent(syn, w, i);
  return syn.slots[w].slice(s, e + 1).find((x) => x != null) ?? '';
}

const PAGES = ['paste', 'witnesses', 'edition', 'parallels'];
const pageFromHash = () => {
  const m = /^#\/(\w+)/.exec(window.location.hash);
  return m && PAGES.includes(m[1]) ? m[1] : 'paste';
};

/** The current page, kept in the address (#/witnesses …) so the browser's Back button works. */
function usePage() {
  const [page, setPage] = useState(pageFromHash);
  useEffect(() => {
    const on = () => { if (window.location.hash.startsWith('#/') || !window.location.hash) setPage(pageFromHash()); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((to) => {
    const hash = to === 'paste' ? '' : `#/${to}`;
    if (window.location.hash !== hash) {
      if (hash) window.location.hash = hash;
      else window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setPage(to);
    window.scrollTo({ top: 0 });
  }, []);
  return [page, go];
}

/** The numbered steps of the work, as tabs across the top. */
function StepBar({ page, onGo, counts, t }) {
  return (
    <nav className="stepbar" aria-label={t('steps_nav')}>
      <ol className="wrap stepbar__list">
        {PAGES.map((p, i) => (
          <li key={p}>
            <button type="button" className="stepbar__step" aria-current={page === p ? 'step' : undefined} onClick={() => onGo(p)}>
              <span className="stepbar__num">{i + 1}</span>
              <span className="stepbar__label">{t(`step_${p}`)}</span>
              {counts[p] != null && <span className="stepbar__count">{counts[p]}</span>}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Previous / next page, at the bottom of each page. */
function PageNav({ page, onGo, t }) {
  const i = PAGES.indexOf(page);
  const prev = PAGES[i - 1], next = PAGES[i + 1];
  return (
    <nav className="page-nav" aria-label={t('steps_nav')}>
      {prev ? <button type="button" className="btn btn-ghost" onClick={() => onGo(prev)}>{t('nav_prev', { step: t(`step_${prev}`) })}</button> : <span />}
      {next && <button type="button" className="btn btn-primary" onClick={() => onGo(next)}>{t('nav_next', { step: t(`step_${next}`) })}</button>}
    </nav>
  );
}

export default function App() {
  const { t } = useI18n();
  const [witnesses, setWitnesses] = useState([]);
  const [parallels, setParallels] = useState([]);
  const [title, setTitleRaw] = useState('');
  // The title fills itself in from the passage the parallels search identified, unless the user
  // has written one: a title the user typed is never replaced.
  const [titleAuto, setTitleAuto] = useState(false);
  const userTitle = useRef(false);
  const setTitle = useCallback((v) => { setTitleRaw(v); setTitleAuto(false); userTitle.current = !!v.trim(); }, []);
  const onHome = useCallback((ref) => {
    if (userTitle.current) return;
    setTitleRaw(ref);
    setTitleAuto(true);
  }, []);
  const [syn, setSyn] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('words');
  const [compact, setCompact] = useState(false);
  const [selected, setSelected] = useState(null);
  const [toast, setToast] = useState(null);
  const [rawPage, go] = usePage();
  // before anything is pasted there is only the start screen
  const started = witnesses.length > 0;
  const page = started ? rawPage : 'paste';
  // load the parallels corpus in the background as soon as there is a text, not when it is first needed
  useEffect(() => { if (started) warmParallels(); }, [started]);
  // with nothing pasted (e.g. after a reload) the address goes back to the start, so a paste starts at step 1
  useEffect(() => {
    if (!started && rawPage !== 'paste') { window.history.replaceState(null, '', window.location.pathname + window.location.search); go('paste'); }
  }, [started, rawPage, go]);
  const worker = useRef(null);
  const reqId = useRef(0);

  const aligned = witnesses.filter((w) => w.role !== 'parallel' && w.text.trim());
  // with a single witness there is no synopsis yet, but its text can already be searched for parallels
  const lone = aligned.length === 1 ? aligned[0].text : null;
  const loneSyn = useMemo(() => (lone ? singleWitness(lone) : null), [lone]);

  // Re-align whenever the witnesses change (debounced, in a worker).
  useEffect(() => {
    if (aligned.length < 2) { setSyn(null); setBusy(false); return undefined; }
    // the first alignment starts at once, while the page animates in; later edits wait for a pause
    const h = setTimeout(() => {
      if (!worker.current) {
        worker.current = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      }
      const id = ++reqId.current;
      setBusy(true);
      worker.current.onmessage = (e) => {
        if (e.data.id !== reqId.current) return;
        setBusy(false);
        if (e.data.error) { console.error(e.data.error); setToast({ id: Date.now(), text: t('align_error'), kind: 'error' }); }
        else { setSyn(e.data.syn); setSelected(null); }
      };
      worker.current.postMessage({ id, title, witnesses: aligned.map(({ name, siglum, group, text }) => ({ name, siglum, group, text })) });
    }, syn ? DEBOUNCE_MS : 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(aligned.map(({ name, siglum, group, text }) => [name, siglum, group, text]))]);

  useEffect(() => () => worker.current?.terminate(), []);

  const onToggleUnit = useCallback((i) => setSyn((s) => finish({ ...s, units: toggleBoundary(s.units, i) })), []);
  // Move the selected word one slot (dir -1 / +1), alone or with everything after it in its row.
  const move = useCallback((dir, rest = false) => {
    if (!selected) return;
    setSyn((s) => {
      const next = (rest ? shiftRest : nudge)(s, selected.w, selected.i, dir);
      if (next !== s) {
        // the selected word moved; follow it (column indices may shift when a column empties)
        const [, e] = extent(s, selected.w, selected.i);
        const tokIdx = s.slots[selected.w].slice(0, e + 1).filter((x) => x != null).length - 1;
        let k = -1, col = null;
        next.slots[selected.w].forEach((x, c) => { if (x != null && ++k === tokIdx) col = c; });
        setSelected(col == null ? null : { w: selected.w, i: extent(next, selected.w, col)[0] });
      }
      return next;
    });
  }, [selected]);

  // Arrow keys move the selected word; with Shift, everything after it moves too.
  // In the RTL table "left" is the next slot.
  useEffect(() => {
    if (!selected || page !== 'edition') return undefined;
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); move(1, e.shiftKey); }
      if (e.key === 'ArrowRight') { e.preventDefault(); move(-1, e.shiftKey); }
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, move, page]);

  const exportXlsx = async () => {
    try {
      const { downloadXlsx } = await import('./lib/xlsx.js');
      await downloadXlsx({ ...syn, title }, [...witnesses, ...parallels]);
      setToast({ id: Date.now(), text: t('exported') });
    } catch (err) {
      setToast({ id: Date.now(), text: String(err?.message || err), kind: 'error' });
    }
  };

  const nVariants = syn ? syn.diffs.reduce((a, d) => a + d.length, 0) : 0;

  // A soft transition between pages, so moving on does not look like a jump. The content is not
  // remounted (the paste and witness pages share their state), so it is animated in place.
  const mainRef = useRef(null);
  const lastPage = useRef(page);
  useEffect(() => {
    const from = lastPage.current;
    lastPage.current = page;
    if (from === page || !mainRef.current?.animate) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // forward slides in from the reading direction's end, back from its start
    const dir = PAGES.indexOf(page) > PAGES.indexOf(from) ? 1 : -1;
    const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
    mainRef.current.animate(
      [{ opacity: 0, transform: `translateX(${dir * rtl * 12}px)` }, { opacity: 1, transform: 'none' }],
      { duration: 520, easing: 'cubic-bezier(.33,0,.15,1)' },
    );
  }, [page]);

  const counts = { witnesses: aligned.length, parallels: parallels.length || null };
  return (
    <>
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>{t('skip_link')}</a>
      <Header />
      {started && <StepBar page={page} onGo={go} counts={counts} t={t} />}
      <main id="main" tabIndex={-1} ref={mainRef}>
        {(page === 'paste' || page === 'witnesses') && (
          <div className="wrap">
            <WitnessInput view={page} onGo={go} witnesses={witnesses} setWitnesses={setWitnesses} setParallels={setParallels} setTitle={setTitle} />
          </div>
        )}
        {page === 'edition' && (
        <div className="wrap wrap--wide">
          <section className="panel results" aria-labelledby="results-title" aria-busy={busy}>
            {!syn ? (
              <div className="empty-state">
                <Logo />
                <p className="empty-title">{busy ? t('building') : t('empty_state')}</p>
                {!busy && <p className="empty-hint">{aligned.length === 1 ? t('need_two') : t('empty_hint')}</p>}
                {!busy && <button type="button" className="btn btn-secondary" onClick={() => go('paste')}>{t('nav_prev', { step: t('step_paste') })}</button>}
              </div>
            ) : (
              <>
                <div className="field edition-title">
                  <label className="field-label" htmlFor="ed-title">{t('title_label')}</label>
                  <input id="ed-title" className="input" dir="rtl" value={title} placeholder={t('title_placeholder')}
                         aria-describedby="ed-title-hint" onChange={(e) => setTitle(e.target.value)} />
                  <p className="panel-hint" id="ed-title-hint">{titleAuto ? t('title_auto') : t('title_hint')}</p>
                </div>
                <div className="panel-head">
                  <h2 className="panel-title" id="results-title" dir="rtl">{title || t('page_edition')}</h2>
                  <div className="stats" role="status">
                    <span className="stat">{t('stats', { w: syn.witnesses.length, n: syn.N, u: syn.units.length, v: nVariants })}</span>
                    {busy && <span className="stat">{t('building')}</span>}
                  </div>
                </div>
                {syn.problems.map((p) => (
                  <p key={p.witness} className="notice notice--error">{t('problem', { name: p.witness })}</p>
                ))}
                <p className="notice notice--warn">{t('notice_auto')}</p>
                <div className="toolbar">
                  <div className="tabs" role="tablist">
                    {['words', 'units', 'variants', 'sources'].map((k) => (
                      <button key={k} type="button" role="tab" className="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t(`tab_${k}`)}</button>
                    ))}
                  </div>
                  <div className="button-row">
                    {tab === 'words' && (
                      <label className="check"><input type="checkbox" checked={compact} onChange={(e) => setCompact(e.target.checked)} />{t('compact')}</label>
                    )}
                    <button type="button" className="btn btn-primary" onClick={exportXlsx} title={t('export_hint')}>
                      <DownloadIcon className="icon" /><span>{t('export_xlsx')}</span>
                    </button>
                  </div>
                </div>
                {tab === 'words' && (
                  <>
                    <p className="panel-hint">{t('edit_hint')}</p>
                    {selected && (
                      <div className="move-bar" role="group" aria-label={t('selected_word')}>
                        <span className="move-bar__word">{t('selected_word')} <strong dir="rtl" lang="he">{wordAt(syn, selected.w, selected.i)}</strong></span>
                        {(() => {
                          const src = sourceOf(syn, aligned[selected.w], selected.w, selected.i);
                          if (!src) return null;
                          return src.word
                            ? <span className="move-bar__source">{t('image_from')} <ImageCrop image={src.image} box={src.word.box} height={44} /></span>
                            : <span className="move-bar__source panel-hint">{t('image_no_box')}</span>;
                        })()}
                        {[false, true].map((rest) => (
                          <div key={String(rest)} className="move-bar__group" role="group" aria-label={t(rest ? 'move_rest_label' : 'move_one_label')}>
                            <span className="move-bar__label">{t(rest ? 'move_rest_label' : 'move_one_label')}</span>
                            <button type="button" className="btn btn-secondary btn-sm" disabled={!canMove(syn, selected.w, selected.i, -1, rest)}
                                    title={rest ? 'Shift + →' : '→'} onClick={() => move(-1, rest)}>→ {t('move_back')}</button>
                            <button type="button" className="btn btn-secondary btn-sm" disabled={!canMove(syn, selected.w, selected.i, 1, rest)}
                                    title={rest ? 'Shift + ←' : '←'} onClick={() => move(1, rest)}>{t('move_fwd')} ←</button>
                          </div>
                        ))}
                      </div>
                    )}
                    <WordSynopsis syn={syn} compact={compact} selected={selected} onSelect={setSelected} onToggleUnit={onToggleUnit} />
                    <Legend syn={syn} />
                  </>
                )}
                {tab !== 'words' && <p className="panel-hint">{t(`${tab}_hint`)}</p>}
                {tab === 'units' && <UnitsView syn={syn} />}
                {tab === 'variants' && <VariantsView syn={syn} />}
                {tab === 'sources' && <SourcesView witnesses={witnesses} />}
              </>
            )}
          </section>
        </div>
        )}
        {/* kept mounted on every page, so searches already made are not lost */}
        {started && (
          <div className="wrap" hidden={page !== 'parallels'}>
            <ParallelsPanel syn={syn || loneSyn} parallels={parallels} setParallels={setParallels}
              onToast={(text, kind) => setToast({ id: Date.now(), text, kind })} onHome={onHome} />
          </div>
        )}
        {started && <div className={page === 'edition' ? 'wrap wrap--wide' : 'wrap'}><PageNav page={page} onGo={go} t={t} /></div>}
      </main>
      <Footer compact={started} />
      <Toast toast={toast} />
    </>
  );
}
