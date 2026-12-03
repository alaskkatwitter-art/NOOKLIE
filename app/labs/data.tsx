'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

export class LabError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function request<T>(query: string, data?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/labs' + query, { cache: 'no-store', signal, ...(data && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }) });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new LabError(result?.error || 'Não foi possível abrir esta seção.',response.status);
  return result;
}

export function useLabs<T>(query: string, version: number): {data?: T; error?: LabError} {
  const [result, setResult] = useState<{ query: string; data?: T; error?: LabError }>();
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    void request<T>('?' + query,undefined,controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({query,data});
    }).catch(error => {
      if (!controller.signal.aborted) setResult({query,error});
    });
    return () => controller.abort();
  },[query,version]);
  return result?.query === query ? {data: result.data, error: result.error} : {};
}

export function useAction() {
  const [version,setVersion] = useState(0);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState({ message:'', failure:false });

  async function run(action: object | (() => Promise<void>), message: string) {
    setBusy(true);
    setNotice({message:'',failure:false});
    try {
      if (typeof action === 'function') await action();
      else await request('',action);
      setNotice({message,failure:false});
      setVersion(n => n+1);
      return true;
    } catch (error) {
      setNotice({message:error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.',failure:true});
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {version,busy,run,notice};
}

export async function mutate(data: object) {
  await request('',data);
}

export function LabNotice({ notice }: { notice: ReturnType<typeof useAction>['notice'] }) {
  return <p className="lab-notice" role={notice.failure ? 'alert' : 'status'}>{notice.message}</p>;
}

export function LoadState({error}: {error?:LabError}) {
  if (error?.status === 401) return <div className="lab-panel"><p>Entre na sua conta para participar.</p>
    <Link className="lab-primary" href={'/login?next=' + encodeURIComponent(window.location.pathname + window.location.search)}>Entrar no Nooklie</Link></div>;
  if (error?.status === 403) return <div className="lab-panel"><p>{error.message}</p><Link href="/labs">Abrir Nooklie Labs</Link></div>;
  return <p className="lab-panel" role={error ? 'alert' : 'status'}>{error?.message || 'Carregando…'}</p>;
}
