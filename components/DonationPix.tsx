'use client';

import { useState } from 'react';

export default function DonationPix({ pixKey, temporary }: { pixKey: string; temporary: boolean }) {
  const [notice, setNotice] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(pixKey);
      setNotice('Chave Pix copiada.');
    } catch {
      setNotice('Selecione a chave acima para copiar manualmente.');
    }
  }
  return <div className="mt-6 space-y-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-5 text-[var(--ui-text)]">
    <h2 className="font-semibold">Doar por Pix</h2>
    <code className="block select-all break-all text-sm">{pixKey}</code>
    <button type="button" className="nook-primary" onClick={() => void copy()}>Copiar chave Pix</button>
    {notice && <p role="status" className="text-sm">{notice}</p>}
    {temporary && <p className="text-sm leading-6 text-[var(--ui-muted)]">Esta chave é temporária. Durante a semana, vamos abrir uma conta bancária exclusiva para os gastos do Nooklie.</p>}
  </div>;
}
