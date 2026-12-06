'use client';

import { useEffect, useState } from 'react';
import { motionPreference, motionSettings } from '@/lib/motion/system';

export default function MotionPreferences() {
  const [settings, setSettings] = useState<ReturnType<typeof motionPreference>>();
  const [android, setAndroid] = useState(false);
  useEffect(() => {
    setSettings(motionPreference());
    setAndroid('nooklieMotion' in window);
  }, []);

  function update(key: 'decorative' | 'haptics', value: boolean) {
    const next = { ...motionPreference(), [key]: value };
    try {
      localStorage.setItem(motionSettings, JSON.stringify(next));
      window.dispatchEvent(new Event('nooklie:motion-settings'));
      setSettings(next);
    } catch {
      // The browser can disable persistent site preferences.
    }
  }

  if (!settings) return null;
  return <fieldset className="space-y-3 rounded-2xl border border-[var(--ui-border)] p-4">
    <legend className="px-2 text-sm font-semibold">Movimento e toque</legend>
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={settings.decorative} onChange={event => update('decorative', event.target.checked)} />
      Animações decorativas
    </label>
    {android && <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={settings.haptics} onChange={event => update('haptics', event.target.checked)} />
      Vibração leve ao confirmar ações
    </label>}
  </fieldset>;
}
