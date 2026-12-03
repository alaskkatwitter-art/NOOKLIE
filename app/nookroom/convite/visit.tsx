'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export default function ConfirmVisit({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function visit() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/nookroom', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'visit', token }),
      });
      if (!response.ok) throw Error('Visit unavailable');
      router.replace('/explorar');
    } catch {
      setBusy(false);
      setError(true);
    }
  }
  return <>
    <button className="nr-primary" type="button" onClick={() => void visit()} disabled={busy}>
      {busy ? 'Abrindo o Nooklie…' : 'Confirmar visita e explorar'}
    </button>
    {error && <p role="alert">A confirmação falhou. Tente de novo ou explore as histórias.</p>}
  </>;
}
