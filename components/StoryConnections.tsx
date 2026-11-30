'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';

type Connection = {
  id: string;
  title?: string;
  username: string;
  display_name?: string | null;
  accepted: number;
  released?: number;
};

export default function StoryConnections({ mode, storyId }: { mode: 'gift' | 'invite' | 'inbox'; storyId?: string }) {
  const url = '/api/story-connections';
  const gift = mode === 'gift';
  const inbox = mode === 'inbox';
  const listUrl = storyId ? `${url}?story=${encodeURIComponent(storyId)}` : url;
  const [connections, setConnections] = useState<Connection[]>([]);
  const [showGift, setShowGift] = useState(false);
  const [username, setUsername] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (gift) return;
    const controller = new AbortController();
    void fetch(listUrl, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!controller.signal.aborted) setConnections(data.connections);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível carregar as coautorias.');
    });
    return () => controller.abort();
  }, [gift, listUrl]);

  async function change(action: string, item?: Connection) {
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, storyId: storyId ?? item?.id, profileId: item?.id, username, message }),
      });
      if (!response.ok) throw Error((await response.json()).error || 'Não foi possível concluir a ação.');
      if (gift) {
        setShowGift(false);
        setStatus('Fanfic enviada de presente.');
      } else {
        const updated = await fetch(listUrl);
        if (!updated.ok) throw Error('Recarregue a página para ver a atualização.');
        setConnections((await updated.json()).connections);
        if (action === 'invite') setStatus('Convite enviado.');
      }
      setUsername('');
      setMessage('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change(gift ? 'gift' : 'invite');
  }

  if (inbox && !connections.length && !error) return null;
  return <section className={gift ? 'space-y-2' : 'my-5 space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4'}>
    {gift ? <button type="button" onClick={() => setShowGift(!showGift)} aria-expanded={showGift} className="nook-choice w-full">Presentear fanfic</button>
      : <h2 className="font-bold">{inbox ? 'Minhas coautorias' : 'Coautoria'}</h2>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {status && <p role="status" className="text-sm">{status}</p>}
    {(mode === 'invite' || (gift && showGift)) && <form onSubmit={send} className="space-y-2">
      <label className="block text-sm">Usuário
        <input required value={username} maxLength={41} onChange={event => setUsername(event.target.value)}
          autoCapitalize="none" placeholder="@usuario" className="nook-input mt-1 w-full" />
      </label>
      {gift && <label className="block text-sm">Dedicatória (opcional)
        <textarea value={message} maxLength={300} onChange={event => setMessage(event.target.value)} className="nook-input mt-1 w-full" />
      </label>}
      <button type="submit" disabled={busy} className="nook-primary">{gift ? 'Enviar presente' : 'Convidar para a coautoria'}</button>
    </form>}
    {!gift && connections.map(item => <div key={item.id} className="flex flex-wrap items-center gap-2 border-t border-[var(--ui-border)] pt-2">
      <div className="min-w-0 flex-1">
        {inbox && <p className="font-semibold">{item.released ? <Link className="text-ui-accent underline" href={`/historia/${item.id}`}>{item.title}</Link> : item.title}</p>}
        <p className="text-sm">@{item.username} · {item.accepted ? 'Coautoria aceita' : 'Convite pendente'}</p>
      </div>
      {inbox && !item.accepted && <button type="button" disabled={busy} className="nook-primary" onClick={() => void change('accept', item)}>Aceitar</button>}
      <button type="button" disabled={busy} className="nook-choice" onClick={() => void change(inbox ? 'leave' : 'remove-coauthor', item)}>
        {inbox ? item.accepted ? 'Sair' : 'Recusar' : 'Remover'}
      </button>
    </div>)}
  </section>;
}
