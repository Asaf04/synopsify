import { useI18n } from './I18n.jsx';
import { GlobeIcon } from './Icons.jsx';
import Logo from './Logo.jsx';

export default function Header() {
  const { t, lang, toggle } = useI18n();
  const target = lang === 'he' ? 'en' : 'he';
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <div className="brand">
          <Logo />
          <div>
            <h1 className="brand-name" lang="en" dir="ltr">{t('app_name')}</h1>
            <p className="tagline">{t('tagline')}</p>
          </div>
        </div>
        <button type="button" className="btn btn-ghost lang-toggle" onClick={toggle}
                lang={target} aria-label={t('ui_toggle_aria')}>
          <GlobeIcon className="icon" />
          <span>{t('ui_toggle')}</span>
        </button>
      </div>
    </header>
  );
}
