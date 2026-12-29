'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { languages, parseLanguage, translate, type Language } from '@/lib/i18n/catalog';

const preferenceKey = 'nooklie.interface.language';
const Locale = createContext<Language>('pt-BR');
const ChangeLocale = createContext<(language: Language) => void>(() => {});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('pt-BR');
  useEffect(() => {
    const sync = () => {
      try { setLanguage(parseLanguage(localStorage.getItem(preferenceKey))); }
      catch { /* Storage may be disabled. Keep the in-memory choice. */ }
    };
    sync();
    const onStorage = (event: StorageEvent) => {
      if (event.key === preferenceKey || event.key === null) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return <Locale.Provider value={language}>
    <ChangeLocale.Provider value={setLanguage}>{children}</ChangeLocale.Provider>
  </Locale.Provider>;
}

export function useTranslation() {
  const language = useContext(Locale);
  return (source: string) => translate(language, source);
}

export function UiText({ source }: { source: string }) {
  const t = useTranslation();
  return t(source);
}

export function LanguagePicker() {
  const language = useContext(Locale);
  const change = useContext(ChangeLocale);
  return (
    <label className="my-2 inline-flex max-w-full flex-wrap items-center gap-2 text-sm font-medium">
      <span>{translate(language, 'Idioma')}</span>
      <select className="min-h-11 max-w-full rounded-xl border border-current bg-transparent px-3 py-2 text-base focus-visible:outline-2"
        value={language} onChange={event => {
          const next = parseLanguage(event.target.value);
          change(next);
          try { localStorage.setItem(preferenceKey, next); } catch { /* Session only. */ }
        }}>
        {Object.entries(languages).map(([code, name]) =>
          <option key={code} lang={code} value={code} className="bg-white text-black">{name}</option>)}
      </select>
    </label>
  );
}
