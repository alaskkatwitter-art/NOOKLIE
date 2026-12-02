'use client';

import { useSyncExternalStore } from 'react';
import { Check, ChevronDown, Moon, Sun } from 'lucide-react';
import { baseUiThemes, decorativeUiThemes, getUiTheme, setDocumentUiTheme, uiThemeStorageKey } from '@/lib/appearance/ui-themes';

function apply(value: string | null) {
  setDocumentUiTheme(value);
  window.dispatchEvent(new Event(uiThemeStorageKey));
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === uiThemeStorageKey || event.key === null) apply(event.newValue);
  };
  window.addEventListener(uiThemeStorageKey, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(uiThemeStorageKey, callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getCurrentTheme() {
  const { uiPreset, uiTheme } = document.documentElement.dataset;
  return getUiTheme(uiPreset || uiTheme).id;
}

function selectTheme(value: string) {
  try {
    localStorage.setItem(uiThemeStorageKey, value);
  } catch {
    // Browsers can block storage while still allowing the theme in this tab.
  }
  apply(value);
}

export default function UiThemeControl() {
  const theme = useSyncExternalStore(subscribe, getCurrentTheme, () => 'dark');
  return (
    <fieldset className="ui-theme-control">
      <legend>Tema do aplicativo</legend>
      <div className="ui-base-themes">
        {baseUiThemes.map(({ id, name }) => (
          <button key={id} type="button" aria-pressed={theme === id} onClick={() => selectTheme(id)}>
            {id === 'dark' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
            {name}
          </button>
        ))}
      </div>
      <details className="ui-theme-gallery">
        <summary>
          <span>Temas decorativos</span>
          {theme !== 'dark' && theme !== 'light' && <span className="ui-theme-current">{getUiTheme(theme).name}</span>}
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="ui-theme-gallery-grid">
          {decorativeUiThemes.map(option => {
            const { id, name } = option;
            const extension = 'bannerExtension' in option ? option.bannerExtension : 'svg';
            return (
              <button key={id} type="button" aria-pressed={theme === id} onClick={() => selectTheme(id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/temas/${id}-banner.${extension}`} alt="" width={1200} height={480} loading="lazy" decoding="async" />
                <span>{name}{theme === id && <Check size={14} aria-hidden="true" />}</span>
              </button>
            );
          })}
        </div>
      </details>
    </fieldset>
  );
}
