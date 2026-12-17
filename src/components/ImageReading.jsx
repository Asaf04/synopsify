import { useEffect, useMemo, useRef, useState } from 'react';
import { linkTokens, replaceToken, lettersOf, hasDoubt, setDoubt, toggleLetterDoubt, joinTokens, mergeWords, splitWord } from '../lib/reading.js';
import { tokenize } from '../lib/input.js';

export const LOW_CONF = 60; // below this the reader was unsure: the box is marked for checking

/** A magnified piece of the image: the place a word was read from. */
export function ImageCrop({ image, box, height = 56 }) {
  const pad = Math.max(4, Math.round((box[3] - box[1]) * 0.25));
  const x = Math.max(0, box[0] - pad), y = Math.max(0, box[1] - pad);
  const w = Math.min(image.width, box[2] + pad) - x, h = Math.min(image.height, box[3] + pad) - y;
  const s = height / h;
  return (
    <span className="image-crop" dir="ltr" style={{ width: Math.round(w * s), height: Math.round(h * s) }}>
      <img src={image.url} alt="" draggable={false}
           style={{ width: image.width * s, height: image.height * s, left: -x * s, top: -y * s }} />
    </span>
  );
}

/**
 * The image a witness was read from, with a box around every word. `active` is the index of the
 * transcription token under the caret. Reviewing word by word happens in the workshop, a
 * full-screen window that hides the rest of the page; clicking a box opens it at that word.
 */
export default function ImageReading({ w, active, onPick, onText, onSure, onPatch, t }) {
  const { image, reading, status, progress, error } = w;
  const [open, setOpen] = useState(true);
  const [shop, setShop] = useState(false);
  const words = reading?.words || [];
  const link = useMemo(() => linkTokens(words, w.text), [words, w.text]);
  const tokenOf = useMemo(() => { const m = new Map(); link.forEach((i, j) => { if (i != null) m.set(i, j); }); return m; }, [link]);
  const toks = useMemo(() => tokenize(w.text || ''), [w.text]);
  const sure = useMemo(() => new Set(reading?.sure || []), [reading?.sure]);
  const activeWord = active == null ? null : link[active];
  // A word is uncertain when it carries a circle, or when the reader was unsure and the user has
  // not confirmed it.
  const tokenDoubtful = (k) => hasDoubt(toks[k] || '') || (link[k] != null && words[link[k]].conf < LOW_CONF && !sure.has(link[k]));
  const wordDoubtful = (i) => (tokenOf.has(i) ? tokenDoubtful(tokenOf.get(i)) : words[i].conf < LOW_CONF);
  const nextDoubtful = (from) => { for (let k = from + 1; k < toks.length; k++) if (tokenDoubtful(k)) return k; return null; };
  const low = words.filter((_, i) => wordDoubtful(i)).length;

  if (status === 'loading' || status === 'reading') {
    return (
      <div className="image-reading" role="status">
        <p className="panel-hint">{status === 'loading' ? t('image_loading_model', { p: Math.round((progress || 0) * 100) }) : t('image_reading', { p: Math.round((progress || 0) * 100) })}</p>
        <span className="par-meter" aria-hidden="true"><span style={{ inlineSize: `${Math.round((progress || 0) * 100)}%` }} /></span>
        <img className="image-reading__thumb" src={image.url} alt="" />
      </div>
    );
  }
  if (status === 'error') return <p className="notice notice--error">{t('image_failed', { msg: error })}</p>;

  // the workshop opens at the given word, at the word under the caret, or at the first uncertain one
  const openShop = (k) => {
    const at = k ?? active ?? nextDoubtful(-1) ?? 0;
    if (toks.length) onPick(at, false);
    setShop(true);
  };

  const edits = {
    onEdit: (k, value) => {
      // a word the user has corrected is reviewed: from now on only its circles say whether it is doubtful
      onText(replaceToken(w.text, k, value));
      if (link[k] != null) onSure(link[k], true);
    },
    onCertain: (k, certain) => {
      onText(replaceToken(w.text, k, setDoubt(toks[k], !certain)));
      if (link[k] != null) onSure(link[k], certain);
    },
    onJoin: (k) => {
      // k and k+1 become one word; if they were read from neighbouring boxes, those become one too
      const i = link[k], j = link[k + 1];
      const patch = { text: joinTokens(w.text, k) };
      if (i != null && j === i + 1) patch.reading = mergeWords(reading, i);
      onPatch(patch);
      onPick(k, false);
    },
    onSplit: (k, value, at) => {
      const first = value.slice(0, at).trim(), second = value.slice(at).trim();
      if (!first || !second) return;
      const patch = { text: replaceToken(w.text, k, `${first} ${second}`) };
      if (link[k] != null) patch.reading = splitWord(reading, link[k], first, second);
      onPatch(patch);
      onPick(k, false);
    },
  };
  const page = { image, words, wordDoubtful, tokenOf, activeWord, alt: t('image_alt', { name: w.name }) };

  return (
    <div className="image-reading">
      <div className="image-reading__bar">
        <span className="panel-hint">{t('image_count', { n: words.length, low })}</span>
        <span className="button-row">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => openShop()} disabled={!toks.length}>{t('ws_open')}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)}>
            {open ? t('image_hide') : t('image_show')}
          </button>
        </span>
      </div>
      {open && (
        <>
          <p className="panel-hint">{t('image_review_hint')}</p>
          <div className="image-reading__frame">
            <ImagePage {...page} onBox={(k) => openShop(k)} />
          </div>
        </>
      )}
      {shop && (
        <Workshop w={w} toks={toks} active={active} page={page} low={low} t={t}
                  onGo={(k) => onPick(k, false)} tokenDoubtful={tokenDoubtful} nextDoubtful={nextDoubtful}
                  review={{
                    total: toks.length, token: active == null ? null : toks[active],
                    word: activeWord != null ? words[activeWord] : null, image,
                    doubtful: active != null && tokenDoubtful(active), ...edits,
                  }}
                  onClose={() => setShop(false)} />
      )}
    </div>
  );
}

/** The page image with a box around every word read; clicking a box calls onBox with its token. */
function ImagePage({ image, words, wordDoubtful, tokenOf, activeWord, alt, onBox, zoom = 1 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (activeWord == null) return;
    ref.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeWord, zoom]);
  return (
    <div className="image-reading__page" dir="ltr" ref={ref} style={zoom !== 1 ? { inlineSize: `${zoom * 100}%` } : undefined}>
      <img src={image.url} alt={alt} />
      <svg viewBox={`0 0 ${image.width} ${image.height}`} preserveAspectRatio="none">
        {words.map((x, i) => {
          const cls = ['word-box'];
          if (wordDoubtful(i)) cls.push('is-low');
          if (!tokenOf.has(i)) cls.push('is-dropped');
          if (i === activeWord) cls.push('is-active');
          return (
            <rect key={i} className={cls.join(' ')} x={x.box[0]} y={x.box[1]} width={x.box[2] - x.box[0]} height={x.box[3] - x.box[1]}
                  onClick={() => tokenOf.has(i) && onBox(tokenOf.get(i))}>
              <title>{`${x.text} · ${x.conf}%`}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}

const ZOOMS = [1, 1.5, 2, 3];

/**
 * The word workshop: a full-screen window with only the image, the word under review and its
 * line in the transcription, so the user can work through a page without distraction.
 */
function Workshop({ w, toks, active, page, low, review, onGo, tokenDoubtful, nextDoubtful, onClose, t }) {
  const ref = useRef(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    // closing is left to the user (Done, Esc): unmounting removes the dialog. Closing it here
    // would fire 'close' and end the workshop when React re-runs this effect.
    const d = ref.current;
    if (!d.open) d.showModal();
    // showModal focuses the first button; the work starts in the reading field
    const field = d.querySelector('.word-review__edit input');
    if (field) { field.focus(); field.select(); }
    document.documentElement.classList.add('has-workshop');
    return () => document.documentElement.classList.remove('has-workshop');
  }, []);

  // the transcription line the active word is on, with its neighbours
  const lines = useMemo(() => {
    const out = [];
    let k = 0;
    for (const line of (w.text || '').split('\n')) {
      const n = tokenize(line).length;
      if (n) out.push([k, k + n]);
      k += n;
    }
    return out;
  }, [w.text]);
  const L = Math.max(0, lines.findIndex(([a, b]) => active != null && active >= a && active < b));
  const shown = lines.slice(Math.max(0, L - 1), L + 2);
  const zi = ZOOMS.indexOf(zoom);

  return (
    <dialog ref={ref} className="workshop" aria-labelledby="ws-title" onClose={onClose}>
      <header className="workshop__head">
        <h2 id="ws-title" className="workshop__title">{t('ws_title', { name: w.name })}</h2>
        <span className="workshop__count">{low ? t('ws_left', { n: low }) : t('ws_none_left')}</span>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => ref.current.close()}>{t('ws_close')}</button>
      </header>
      <div className="workshop__body">
        <section className="workshop__image" aria-label={t('ws_image')}>
          <div className="workshop__zoom">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom(ZOOMS[zi - 1])} disabled={zi <= 0} aria-label={t('ws_zoom_out')}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom(ZOOMS[zi + 1])} disabled={zi >= ZOOMS.length - 1} aria-label={t('ws_zoom_in')}>+</button>
          </div>
          <div className="workshop__frame">
            <ImagePage {...page} zoom={zoom} onBox={onGo} />
          </div>
        </section>
        <section className="workshop__side">
          <WordReview k={active} {...review} onGo={onGo} nextDoubtful={nextDoubtful} autoFocus t={t} />
          <div className="workshop__lines">
            <h3 className="field-label">{t('ws_lines')}</h3>
            {shown.map(([a, b]) => (
              <p key={a} className="workshop__line" dir="rtl" lang="he">
                {toks.slice(a, b).map((tok, i) => {
                  const k = a + i;
                  const cls = ['ws-tok'];
                  if (k === active) cls.push('is-active');
                  if (tokenDoubtful(k)) cls.push('is-doubt');
                  return (
                    <button key={k} type="button" className={cls.join(' ')} aria-current={k === active ? 'true' : undefined}
                            onClick={() => onGo(k)}>{tok}</button>
                  );
                })}
              </p>
            ))}
          </div>
        </section>
      </div>
    </dialog>
  );
}

/**
 * The word under review: where it was read, its reading (editable), its letters (click one to
 * mark it doubtful, ֯) and whether it is certain. Moves to the previous, next or next uncertain word.
 */
function WordReview({ k, total, token, word, image, doubtful, onGo, nextDoubtful, onEdit, onCertain, onJoin, onSplit, autoFocus, t }) {
  const [draft, setDraft] = useState(token ?? '');
  const [caret, setCaret] = useState(null);
  const input = useRef(null);
  const keepFocus = useRef(!!autoFocus);
  useEffect(() => { setDraft(token ?? ''); }, [token, k]);
  useEffect(() => {
    if (keepFocus.current && input.current) { input.current.focus(); input.current.select(); }
    keepFocus.current = false;
  }, [k]);

  const commit = () => {
    if (k == null || token == null || draft === token) return;
    // a space typed into the word splits it, box and all
    const v = draft.trim(), sp = v.search(/\s/);
    if (sp > 0 && v.split(/\s+/).length === 2) onSplit(k, v, sp);
    else onEdit(k, draft);
  };
  const keepHere = () => { keepFocus.current = true; };
  const trackCaret = (e) => setCaret(e.target.selectionStart === e.target.selectionEnd ? e.target.selectionStart : null);
  const canSplit = caret != null && caret > 0 && caret < draft.length && draft.slice(0, caret).trim() && draft.slice(caret).trim();
  const go = (to) => {
    if (to == null || to < 0 || to >= total) return;
    commit();
    keepFocus.current = true;
    onGo(to);
  };
  const onKey = (e) => {
    if (e.key === 'Enter') { e.preventDefault(); if (e.shiftKey) go(k - 1); else if (k + 1 < total) go(k + 1); else commit(); }
    // Esc first undoes an unsaved change; with nothing to undo it closes the workshop
    else if (e.key === 'Escape' && draft !== (token ?? '')) { e.preventDefault(); e.stopPropagation(); setDraft(token ?? ''); }
  };
  const nextDoubt = nextDoubtful(k ?? -1);
  const letters = token ? lettersOf(token) : [];

  return (
    <div className="word-review" aria-live="polite">
      <div className="word-review__nav">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => go((k ?? 1) - 1)} disabled={k == null || k <= 0}>{t('rv_prev')}</button>
        <span className="word-review__pos">{k == null ? t('rv_none') : t('rv_pos', { n: k + 1, total })}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(k == null ? 0 : k + 1)} disabled={k != null && k + 1 >= total}>{t('rv_next')}</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => go(nextDoubt)} disabled={nextDoubt == null}>{t('rv_next_doubt')}</button>
      </div>
      {k == null || token == null ? (
        <p className="panel-hint">{t('image_pick')}</p>
      ) : (
        <>
          <div className="word-review__body">
            {word ? (
              <span className="word-review__src"><span>{t('image_from')}</span><ImageCrop image={image} box={word.box} height={72} /></span>
            ) : (
              <span className="panel-hint">{t('image_no_box')}</span>
            )}
            <label className="word-review__edit">
              <span>{t('rv_reading')}</span>
              <input ref={input} dir="rtl" lang="he" value={draft} onChange={(e) => setDraft(e.target.value)}
                     onKeyDown={onKey} onBlur={commit} aria-describedby="rv-keys"
                     onSelect={trackCaret} onKeyUp={trackCaret} onMouseUp={trackCaret} />
            </label>
          </div>
          <p className="word-review__keys" id="rv-keys">{t('rv_keys')}</p>
          <div className="word-review__shape">
            <button type="button" className="btn btn-ghost btn-sm" disabled={k <= 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { keepHere(); onJoin(k - 1); }}>{t('rv_join_prev')}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={k + 1 >= total}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { keepHere(); onJoin(k); }}>{t('rv_join_next')}</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!canSplit}
                    onMouseDown={(e) => e.preventDefault()}
                    title={canSplit ? '' : t('rv_split_hint')}
                    onClick={() => { keepHere(); onSplit(k, draft, input.current?.selectionStart ?? caret); }}>{t('rv_split')}</button>
            {!canSplit && <span className="word-review__keys">{t('rv_split_hint')}</span>}
          </div>
          <div className="word-review__letters">
            <span>{t('rv_letters')}</span>
            <span className="word-review__chips" dir="rtl" lang="he">
              {letters.map((l, i) => (l.letter ? (
                <button key={i} type="button" className={`letter-chip${l.doubt ? ' is-doubt' : ''}`} aria-pressed={l.doubt}
                        title={l.doubt ? t('rv_letter_sure') : t('rv_letter_doubt')}
                        onClick={() => onEdit(k, toggleLetterDoubt(token, i))}>
                  {l.ch + l.marks + (l.doubt ? '\u05AF' : '')}
                </button>
              ) : <span key={i} className="letter-chip is-other">{l.ch + l.marks}</span>))}
            </span>
          </div>
          <div className="word-review__state">
            <span className={`word-review__badge${doubtful ? ' is-doubt' : ''}`}>
              {doubtful ? t('rv_doubtful') : t('rv_certain')}
              {word && word.conf < LOW_CONF && <span className="word-review__conf"> · {t('rv_model', { c: word.conf })}</span>}
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onCertain(k, doubtful)}>
              {doubtful ? t('rv_mark_sure') : t('rv_mark_doubt')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
