import { useEffect, useMemo, useRef, useState } from 'react';
import { linkTokens } from '../lib/reading.js';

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
 * transcription token under the caret; clicking a box calls `onPick` with the token read there.
 */
export default function ImageReading({ w, active, onPick, t }) {
  const { image, reading, status, progress, error } = w;
  const [open, setOpen] = useState(true);
  const words = reading?.words || [];
  const link = useMemo(() => linkTokens(words, w.text), [words, w.text]);
  const tokenOf = useMemo(() => { const m = new Map(); link.forEach((i, j) => { if (i != null) m.set(i, j); }); return m; }, [link]);
  const activeWord = active == null ? null : link[active];
  const low = words.filter((x) => x.conf < LOW_CONF).length;
  const boxRef = useRef(null);

  useEffect(() => {
    if (activeWord == null || !open) return;
    boxRef.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeWord, open]);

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

  const word = activeWord != null ? words[activeWord] : null;
  return (
    <div className="image-reading">
      <div className="image-reading__bar">
        <span className="panel-hint">{t('image_count', { n: words.length, low })}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)}>
          {open ? t('image_hide') : t('image_show')}
        </button>
      </div>
      {open && (
        <>
          <p className="panel-hint">{t('image_review_hint')}</p>
          <div className="image-reading__focus" aria-live="polite">
            {word ? (
              <>
                <span>{t('image_from')}</span>
                <ImageCrop image={image} box={word.box} />
                <span>{t('image_read_as')} <strong dir="rtl" lang="he">{word.text}</strong></span>
                {word.conf < LOW_CONF && <span className="image-reading__low">{t('image_low', { c: word.conf })}</span>}
              </>
            ) : (
              <span className="panel-hint">{active == null ? t('image_pick') : t('image_no_box')}</span>
            )}
          </div>
          <div className="image-reading__frame" ref={boxRef}>
            <div className="image-reading__page" dir="ltr">
              <img src={image.url} alt={t('image_alt', { name: w.name })} />
              <svg viewBox={`0 0 ${image.width} ${image.height}`} preserveAspectRatio="none">
                {words.map((x, i) => {
                  const cls = ['word-box'];
                  if (x.conf < LOW_CONF) cls.push('is-low');
                  if (!tokenOf.has(i)) cls.push('is-dropped');
                  if (i === activeWord) cls.push('is-active');
                  return (
                    <rect key={i} className={cls.join(' ')} x={x.box[0]} y={x.box[1]} width={x.box[2] - x.box[0]} height={x.box[3] - x.box[1]}
                          onClick={() => tokenOf.has(i) && onPick(tokenOf.get(i))}>
                      <title>{`${x.text} · ${x.conf}%`}</title>
                    </rect>
                  );
                })}
              </svg>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
