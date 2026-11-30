'use client';

import { useEffect, useState } from 'react';

type Position = 'top' | 'bottom';

export default function ChristmasBadgeEditor({ storyId }: { storyId: string }) {
  const [position, setPosition] = useState<Position | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/events/christmas-participants?own=1', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const data = await response.json();
        if (!controller.signal.aborted && data.storyIds.includes(storyId)) setPosition(data.positions[storyId] ?? 'bottom');
      }).catch(() => undefined);
    return () => controller.abort();
  }, [storyId]);

  async function save(value: Position) {
    setBusy(true);
    setNotice('');
    try {
      const response = await fetch('/api/events/christmas-participants', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyId, position: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPosition(data.position);
      setNotice('Posição do selo salva.');
    } catch {
      setNotice('Não foi possível salvar a posição. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (!position) return null;
  return <fieldset className="my-4 space-y-2 text-sm">
    <legend className="font-semibold">Selo do Natal entre Histórias</legend>
    <label className="block">
      Posição na capa
      <select className="nook-input ml-2" value={position} disabled={busy}
        onChange={event => void save(event.target.value as Position)}>
        <option value="bottom">Canto inferior direito</option>
        <option value="top">Canto superior direito</option>
      </select>
    </label>
    {notice && <p role="status">{notice}</p>}
  </fieldset>;
}
