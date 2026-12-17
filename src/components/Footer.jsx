import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from './I18n.jsx';

const CONTACT_EMAIL = 'asafya007@gmail.com';

/** Projects the app builds on: [i18n key, link]. */
const CREDITS = [
  ['credits_sefaria', 'https://www.sefaria.org'],
  ['credits_biblia', 'https://doi.org/10.5281/zenodo.5468286'],
  ['credits_kraken', 'https://kraken.re'],
  ['credits_tesseract', 'https://github.com/naptha/tesseract.js'],
  ['credits_onnx', 'https://onnxruntime.ai'],
];

const iconBase = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
};

const BugIcon = (p) => (
  <svg {...iconBase} {...p}>
    <rect x="7.5" y="8" width="9" height="12" rx="4.5" />
    <path d="M9.5 8V6.8a2.5 2.5 0 0 1 5 0V8M12 12v8M3.5 13h4M16.5 13h4M4.5 8.5l3.2 2M19.5 8.5l-3.2 2M4.5 18.5l3.3-1.8M19.5 18.5l-3.3-1.8" />
  </svg>
);

const CollabIcon = (p) => (
  <svg {...iconBase} {...p}>
    <circle cx="8.5" cy="8" r="3" />
    <circle cx="16.5" cy="9.5" r="2.5" />
    <path d="M3 19.5c.4-3.2 2.7-5.2 5.5-5.2s5.1 2 5.5 5.2M14.2 14.6c.7-.4 1.5-.6 2.3-.6 2.3 0 4.1 1.7 4.5 4.4" />
  </svg>
);

const MailIcon = (p) => (
  <svg {...iconBase} {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

const ChevronIcon = (p) => (
  <svg {...iconBase} {...p}><path d="m7 10 5 5 5-5" /></svg>
);

const CopyIcon = (p) => (
  <svg {...iconBase} {...p}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>
);

const CheckIcon = (p) => (
  <svg {...iconBase} {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);

const GmailIcon = (p) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...p}>
    <path fill="#4285F4" d="M2 6.5V18a1.5 1.5 0 0 0 1.5 1.5H6v-8l-4-5z" />
    <path fill="#34A853" d="M18 19.5h2.5A1.5 1.5 0 0 0 22 18V6.5l-4 5z" />
    <path fill="#FBBC04" d="M18 6v5.5l4-5V6a1.8 1.8 0 0 0-2.9-1.4z" />
    <path fill="#EA4335" d="M6 11.5V6l6 4.5L18 6v5.5l-6 4.5z" />
    <path fill="#C5221F" d="M2 6v.5l4 5V6L4.9 4.6A1.8 1.8 0 0 0 2 6z" />
  </svg>
);

const OutlookIcon = (p) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...p}>
    <rect x="9" y="5" width="13" height="14" rx="1.5" fill="#28A8EA" />
    <path fill="#0364B8" d="M9 9.5 15.5 13 22 9.5V17.5a1.5 1.5 0 0 1-1.5 1.5H10.5A1.5 1.5 0 0 1 9 17.5z" />
    <rect x="2" y="7" width="11" height="10" rx="1.5" fill="#0078D4" />
    <ellipse cx="7.5" cy="12" rx="2.6" ry="3" fill="none" stroke="#fff" strokeWidth="1.6" />
  </svg>
);

function composeLinks(subject, body = '') {
  const enc = encodeURIComponent;
  const mailtoParams = [`subject=${enc(subject)}`];
  if (body) mailtoParams.push(`body=${enc(body)}`);
  return {
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(CONTACT_EMAIL)}&su=${enc(subject)}${body ? `&body=${enc(body)}` : ''}`,
    outlook: `https://outlook.live.com/mail/0/deeplink/compose?to=${enc(CONTACT_EMAIL)}&subject=${enc(subject)}${body ? `&body=${enc(body)}` : ''}`,
    mailto: `mailto:${CONTACT_EMAIL}?${mailtoParams.join('&')}`,
  };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

/** A "contact" button that opens a small menu: Gmail, Outlook.com, the default mail app, or copy the address. */
function ContactMenu({ label, subject, body }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuId = useId();
  const links = composeLinks(subject, body);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    rootRef.current?.querySelector('.contact-menu__item')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onMenuKey = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = [...rootRef.current.querySelectorAll('.contact-menu__item')];
    const i = items.indexOf(document.activeElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next].focus();
  };

  const onCopy = async () => {
    if (await copyText(CONTACT_EMAIL)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div className="contact-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="contact-card__link"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        <MailIcon className="icon" />
        <span>{label}</span>
        <ChevronIcon className={`icon contact-menu__chevron${open ? ' is-open' : ''}`} />
      </button>
      <div id={menuId} role="menu" className={`contact-menu__panel${open ? ' is-open' : ''}`} hidden={!open} onKeyDown={onMenuKey}>
        <a role="menuitem" className="contact-menu__item" href={links.gmail} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
          <GmailIcon className="icon" /><span>{t('contact_gmail')}</span>
        </a>
        <a role="menuitem" className="contact-menu__item" href={links.outlook} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
          <OutlookIcon className="icon" /><span>{t('contact_outlook')}</span>
        </a>
        <a role="menuitem" className="contact-menu__item" href={links.mailto} onClick={() => setOpen(false)}>
          <MailIcon className="icon" /><span>{t('contact_default')}</span>
        </a>
        <button role="menuitem" type="button" className="contact-menu__item" onClick={onCopy}>
          {copied ? <CheckIcon className="icon contact-menu__ok" /> : <CopyIcon className="icon" />}
          <span>{copied ? t('contact_copied') : t('contact_copy')}</span>
          <span className="contact-menu__addr" dir="ltr">{CONTACT_EMAIL}</span>
        </button>
      </div>
    </div>
  );
}

function ContactCard({ icon: Icon, tone, title, text, action, subject, body }) {
  return (
    <section className={`contact-card contact-card--${tone}`}>
      <span className="contact-card__icon"><Icon /></span>
      <div className="contact-card__body">
        <h2 className="contact-card__title">{title}</h2>
        <p className="contact-card__text">{text}</p>
        <ContactMenu label={action} subject={subject} body={body} />
      </div>
    </section>
  );
}

/**
 * On the landing page the whole footer; on the working pages one line, with the contact cards and
 * the credits folded under it.
 */
export default function Footer({ compact = false }) {
  const { t } = useI18n();
  const more = (
    <>
        <div className="contact-grid">
          <ContactCard
            icon={BugIcon}
            tone="bug"
            title={t('footer_bug_title')}
            text={t('footer_bug_text')}
            action={t('footer_bug_action')}
            subject={t('footer_bug_subject')}
            body={t('footer_bug_body')}
          />
          <ContactCard
            icon={CollabIcon}
            tone="collab"
            title={t('footer_dh_title')}
            text={t('footer_dh_text')}
            action={t('footer_dh_action')}
            subject={t('footer_dh_subject')}
          />
        </div>
        <section className="footer-credits" aria-labelledby="credits-title">
          <h2 id="credits-title" className="footer-credits__title">{t('credits_title')}</h2>
          <ul>
            {CREDITS.map(([key, href]) => (
              <li key={key}><a href={href} target="_blank" rel="noopener noreferrer">{t(key)}</a></li>
            ))}
          </ul>
        </section>
    </>
  );
  const meta = (
        <p className="footer-meta">
          <span>Synopsify</span>
          <span aria-hidden="true">·</span>
          <span>{t('footer_author')}</span>
          <span aria-hidden="true">·</span>
          <span className="footer-meta__email" dir="ltr">{CONTACT_EMAIL}</span>
        </p>
  );
  if (compact) {
    return (
      <footer className="site-footer site-footer--compact">
        <div className="wrap footer-inner">
          <details className="footer-more">
            <summary>{t('footer_more')}</summary>
            {more}
          </details>
          {meta}
        </div>
      </footer>
    );
  }
  return (
    <footer className="site-footer">
      <div className="wrap footer-inner">
        {more}
        {meta}
      </div>
    </footer>
  );
}
