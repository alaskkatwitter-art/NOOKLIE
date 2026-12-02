'use client';

import { Eye, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';

type Suggestion = { id: string; subject: string; details: string; useful: number; not_useful: number; vote: number | null };
type Triage = { observed: { username: string; reason: string }[]; suggestions: Suggestion[]; hasMore: boolean };
const endpoint = '/api/moderation/triage';

export default function TriagePanel({ initialUsername }: { initialUsername?: string } = {}) {
  const [data,setData] = useState<Triage>();
  const [page,setPage] = useState(1);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`${endpoint}?page=${page}`,{ cache:'no-store',signal });
    if (!response.ok) throw Error('Não foi possível carregar a triagem.');
    const result = await response.json();
    if (!signal?.aborted) setData(result);
  },[page]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  },[load]);

  async function send(payload: object) {
    if (busy) return false;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(endpoint,{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload) });
      if (!response.ok) throw Error((await response.json()).error);
      await load();
      window.dispatchEvent(new Event('nooklie:triage-changed'));
      setNotice('Triagem atualizada.');
      return true;
    } catch (failure) {
      setError((failure as Error).message);
      return false;
    } finally { setBusy(false); }
  }

  async function watch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (await send({ action:'watch',username:fields.get('username'),reason:fields.get('reason') })) form.reset();
  }

  return <section className="my-8 grid gap-4 lg:grid-cols-2">
    {(error || notice) && <p className="lg:col-span-2" role={error ? 'alert' : 'status'}>{error || notice}</p>}
    <div className="nook-card space-y-4">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Eye size={20} aria-hidden="true" /> Perfis em observação</h2>
      <form className="grid gap-3" onSubmit={watch}>
        <label className="nook-field">Conta<input name="username" defaultValue={initialUsername ? '@' + initialUsername : ''} className="nook-input" placeholder="@usuário" required maxLength={31} /></label>
        <label className="nook-field">Motivo interno<textarea name="reason" className="nook-input" required minLength={10} maxLength={1000} rows={3} /></label>
        <button className="nook-primary justify-self-start" disabled={busy}>Marcar para observação</button>
      </form>
      {data && !data.observed.length && <p className="nook-muted">Nenhuma conta está em observação.</p>}
      {data?.observed.map(profile => <article key={profile.username} className="border-t border-[var(--ui-border)] pt-3">
        <h3 className="font-semibold">@{profile.username}</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm">{profile.reason}</p>
        <button type="button" className="mt-2 text-sm underline" disabled={busy} onClick={() => {
          if (window.confirm(`Encerrar a observação de @${profile.username}?`)) void send({ action:'unwatch',username:profile.username });
        }}>Encerrar observação</button>
      </article>)}
    </div>
    <div className="nook-card space-y-4">
      <h2 className="text-lg font-bold">Sugestões da Ouvidoria</h2>
      {data && !data.suggestions.length && <p className="nook-muted">Nenhuma sugestão nesta página.</p>}
      {data?.suggestions.map(item => <article key={item.id} className="border-t border-[var(--ui-border)] pt-3">
        <h3 className="font-semibold">{item.subject}</h3>
        <p className="my-3 whitespace-pre-wrap break-words text-sm">{item.details}</p>
        <div className="flex flex-wrap gap-2">
          {[true,false].map(useful => <button key={String(useful)} type="button" className="discovery-secondary inline-flex items-center gap-2 aria-pressed:border-ui-accent aria-pressed:bg-ui-accent/20"
            aria-pressed={item.vote === Number(useful)} disabled={busy}
            onClick={() => void send({ action:'vote',id:item.id,useful })}>{useful ? <ThumbsUp size={16} aria-hidden /> : <ThumbsDown size={16} aria-hidden />}{useful ? 'Útil' : 'Não é útil'} · {useful ? item.useful : item.not_useful}</button>)}
        </div>
      </article>)}
      <div className="flex gap-3">
        {page>1 && <button type="button" className="discovery-secondary" disabled={busy} onClick={() => setPage(page-1)}>Anterior</button>}
        {data?.hasMore && <button type="button" className="discovery-secondary" disabled={busy} onClick={() => setPage(page+1)}>Próxima</button>}
      </div>
    </div>
  </section>;
}
