'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import EditorialEditor from '@/components/EditorialEditor';
import type { EditableReaderDocument } from '@/lib/database/d1-reader-documents';

export default function ReaderDocumentEditor({ initial, publish }: { initial:EditableReaderDocument; publish:boolean }) {
  const router = useRouter();
  const [draft,setDraft] = useState(initial.draft);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'save';
    if (action==='publish' && !window.confirm('Publicar esta versão para toda a comunidade?')) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/team/documents',{ method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ ...initial, draft, action, title:data.get('title'), category:data.get('category') }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      if (initial.id) router.refresh();
      else router.replace(`?item=${result.id}`);
    } catch (failure) {
      setError((failure as Error).message); setBusy(false);
    }
  }
  return <form className="nook-card grid gap-4" onSubmit={save}>
    <label className="nook-field">Título<input name="title" className="nook-input" required maxLength={160} defaultValue={initial.title} /></label>
    {initial.kind==='guide' && <label className="nook-field">Categoria<input name="category" className="nook-input" maxLength={80} defaultValue={initial.category} placeholder="Biblioteca, leitura, acessibilidade…" /></label>}
    <EditorialEditor label="Conteúdo" value={draft} onChange={setDraft} readOnly={busy} />
    {error && <p role="alert">{error}</p>}
    {initial.published_at && <p className="nook-muted">Última publicação em {new Date(initial.published_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}.</p>}
    <div className="flex flex-wrap gap-3">
      <button className="discovery-secondary" disabled={busy} value="save">{busy ? 'Salvando…' : 'Salvar rascunho'}</button>
      {publish && <button className="nook-primary" disabled={busy || !draft.trim()} value="publish">Publicar versão</button>}
    </div>
  </form>;
}
