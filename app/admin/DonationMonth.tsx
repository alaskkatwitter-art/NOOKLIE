'use client';

import { useEffect, useState, type FormEvent } from 'react';

const endpoint = '/api/admin/doacoes/mes';
const currency = new Intl.NumberFormat('pt-BR', { style:'currency',currency:'BRL' });
type Month = { month: string; total: number | null };

export default function DonationMonth() {
  const [month, setMonth] = useState<Month>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { cache:'no-store',signal:controller.signal }).then(async response => {
      if (response.status === 403) return;
      if (!response.ok) throw Error('Não foi possível carregar o valor do mês.');
      const data = await response.json();
      if (!controller.signal.aborted) setMonth(data);
    }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!month || busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const mode = data.get('mode');
    if (mode === 'replace' && !window.confirm('Corrigir o total divulgado deste mês para o valor informado?')) return;
    setBusy(true); setNotice(''); setError('');
    try {
      const response = await fetch(endpoint,{ method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ month:month.month,mode,amount:data.get('amount'),expected:month.total }) });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setMonth(result); form.reset(); setNotice('O total público foi atualizado.');
    } catch (failure) {
      setError((failure as Error).message);
    } finally { setBusy(false); }
  }
  if (!month) return error ? <p role="alert">{error}</p> : null;
  return <section className="nook-card">
    <h2 className="text-lg font-bold">Arrecadação do mês</h2>
    <p className="mt-2 text-sm">{month.total === null ? 'Total ainda não divulgado.' : `${currency.format(month.total/100)} arrecadados.`}</p>
    <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={submit}>
      <label className="nook-field">Ação<select name="mode" className="nook-input"><option value="add">Somar doação</option><option value="replace">Corrigir total</option></select></label>
      <label className="nook-field">Valor em reais<input className="nook-input" name="amount" inputMode="decimal" maxLength={9} placeholder="13,00" required /></label>
      <button className="nook-primary" disabled={busy}>{busy ? 'Registrando…' : 'Registrar'}</button>
    </form>
    {notice && <p role="status" className="mt-3">{notice}</p>}{error && <p role="alert" className="mt-3">{error}</p>}
  </section>;
}
