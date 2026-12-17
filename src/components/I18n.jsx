import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { initialLang, storeLang, dirOf, translate } from '../i18n.js';

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(initialLang);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = dirOf(lang);
    document.title = translate(lang, 'doc_title');
    storeLang(lang);
  }, [lang]);

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  const toggle = useCallback(() => setLang((l) => (l === 'he' ? 'en' : 'he')), []);

  const value = useMemo(() => ({ lang, dir: dirOf(lang), setLang, toggle, t }), [lang, toggle, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
