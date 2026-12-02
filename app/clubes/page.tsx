'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

type Club = { id: string; name: string; description: string; status: 'invited' | 'active'; pinned: number; owner: number; members: number };
const endpoint = '/api/writing-clubs';

export default function WritingClubs() {
  const [clubs,setClubs] = useState<Club[]>([]);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  async function load(signal?: AbortSignal) {
    const response = await fetch(endpoint,{ cache:'no-store',signal });
    if (!response.ok) throw Error((await response.json()).error);
    const data = await response.json();
    if (!signal?.aborted) setClubs(data.clubs);
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  },[]);
  async function send(payload: object, message: string) {
    if (busy) return false;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(endpoint,{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload) });
      if (!response.ok) throw Error((await response.json()).error);
      await load();
      setNotice(message);
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    } finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>, club?: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const ok = club
      ? await send({ action:'invite',club,username:fields.get('username') },'Convite disponível em Clubes de escrita para a pessoa convidada.')
      : await send({ action:'create',name:fields.get('name'),description:fields.get('description') },'Clube criado.');
    if (ok) form.reset();
  }
  return <main className="nook-page">
    <h1>Clubes de escrita</h1>
    <p className="nook-muted mt-2">Reúna as pessoas do seu clube e fixe o grupo no Feed.</p>
    {(error || notice) && <p className="my-4" role={error ? 'alert' : 'status'}>{error || notice}</p>}
    <div className="mt-6 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <form className="nook-card grid gap-3" onSubmit={event => void submit(event)}>
        <h2 className="text-lg font-bold">Criar clube</h2>
        <label className="nook-field">Nome<input name="name" className="nook-input" required maxLength={60} /></label>
        <label className="nook-field">Descrição<textarea name="description" className="nook-input" rows={4} maxLength={500} /></label>
        <button className="nook-primary justify-self-start" disabled={busy || loading}>Criar clube</button>
      </form>
      <section className="space-y-4">
        {loading && <p role="status">Carregando clubes…</p>}
        {!loading && !clubs.length && <p className="nook-muted">Seus clubes e convites aparecem aqui.</p>}
        {clubs.map(club => <article className="nook-card space-y-3" key={club.id}>
          <h2 className="text-lg font-bold">{club.name}</h2>
          {club.description && <p className="whitespace-pre-wrap break-words">{club.description}</p>}
          <p className="nook-muted">{club.members} {club.members === 1 ? 'participante' : 'participantes'}</p>
          <div className="flex flex-wrap gap-2">
            {club.status === 'invited' ? <button type="button" className="nook-primary" disabled={busy}
              onClick={() => void send({ action:'accept',club:club.id },'Convite aceito.')}>Aceitar convite</button> : <>
              <Link href={`/feed?clube=${club.id}`} className="discovery-secondary">Abrir feed do clube</Link>
              <button type="button" className="discovery-secondary" aria-pressed={Boolean(club.pinned)} disabled={busy}
                onClick={() => void send({ action:'pin',club:club.id,pinned:!club.pinned },club.pinned ? 'Clube desafixado.' : 'Clube fixado no Feed.')}>{club.pinned ? 'Desafixar' : 'Fixar no Feed'}</button>
            </>}
            {!club.owner && <button type="button" className="discovery-secondary" disabled={busy}
              onClick={() => void send({ action:'leave',club:club.id },club.status === 'invited' ? 'Convite recusado.' : 'Você saiu do clube.')}>{club.status === 'invited' ? 'Recusar convite' : 'Sair do clube'}</button>}
          </div>
          {Boolean(club.owner) && <form className="flex flex-wrap items-end gap-2" onSubmit={event => void submit(event,club.id)}>
            <label className="nook-field">Convidar participante<input name="username" className="nook-input" placeholder="@usuário" required maxLength={31} /></label>
            <button className="nook-primary" disabled={busy}>Convidar</button>
          </form>}
        </article>)}
      </section>
    </div>
  </main>;
}
