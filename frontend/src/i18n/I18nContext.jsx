import React, { createContext, useContext, useState, useEffect } from 'react';
import en from './en.json';
import ta from './ta.json';

const DICTS = { en, ta };
const STORAGE_KEY = 'namma_lang';

const I18nContext = createContext(null);

function getNested(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : null), obj);
}

export function I18nProvider({ children, initialLang }) {
  const [lang, setLangState] = useState(() => {
    if (initialLang) return initialLang;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'ta') return saved;
    } catch (_) {
      // ignore storage errors
    }
    return 'ta';
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
      document.documentElement.lang = lang;
    } catch (_) {
      // ignore
    }
  }, [lang]);

  const setLang = (next) => {
    if (next === 'en' || next === 'ta') {
      setLangState(next);
    }
  };

  const t = (key, vars = {}) => {
    const val = getNested(DICTS[lang], key) ?? getNested(DICTS.en, key) ?? key;
    if (typeof val !== 'string') return val;
    return val.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
