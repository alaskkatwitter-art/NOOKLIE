'use client';

import { useState, useSyncExternalStore } from 'react';
import { Check, ChevronDown, Moon, Sun } from 'lucide-react';
import { baseUiThemes, decorativeUiThemes, getUiTheme, rememberUiTheme, restoreDocumentUiTheme, uiThemeStorageKey } from '@/lib/appearance/ui-themes';

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === uiThemeStorageKey || event.key === null) {
      restoreDocumentUiTheme();
      callback();
    }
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

export default function UiThemeControl() {
  const theme = useSyncExternalStore(subscribe, getCurrentTheme, () => 'dark');
  const [feedback, setFeedback] = useState('');

  function selectTheme(value: string) {
    const saved = rememberUiTheme(value);
    window.dispatchEvent(new Event(uiThemeStorageKey));
    setFeedback(saved ? 'Tema salvo neste dispositivo.' : 'Este dispositivo não permitiu salvar o tema.');
  }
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
      <p role="status" className="mt-3 text-xs text-[var(--ui-muted)]">{feedback}</p>
    </fieldset>
  );
}
