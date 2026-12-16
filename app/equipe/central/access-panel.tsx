'use client';

import { LockKeyhole, ShieldCheck } from 'lucide-react';
import { StaffMetric, StaffStatus } from '@/components/StaffDashboard';
import { useState } from 'react';
import type { WorkspaceMember } from '@/lib/database/d1-team-access';

export default function AccessPanel({ initialMembers }: { initialMembers: WorkspaceMember[] }) {
  const [members, setMembers] = useState(initialMembers);
  const [search, setSearch] = useState('');
  const [accessFilter, setAccessFilter] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const query = search.trim().replace(/^@/, '').toLocaleLowerCase('pt-BR');
  const granted = members.filter(member => member.granted).length;
  const filtered = members.filter(member =>
    (accessFilter === 'all' || (accessFilter === 'granted' ? member.granted : !member.granted)) &&
    `${member.username} ${member.departments}`.toLocaleLowerCase('pt-BR').includes(query));

  async function toggle(member: WorkspaceMember) {
    setBusy(member.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/team/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: member.id, granted: !member.granted }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar o acesso.');
      setMembers(current => current.map(entry =>
        entry.id === member.id ? { ...entry, granted: Number(result.granted) } : entry,
      ));
      setNotice(result.granted ? `Acesso liberado para @${member.username}.` : `Acesso revogado de @${member.username}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível atualizar o acesso.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="staff-surface">
      <h2 className="text-xl font-bold">Gerenciar acessos</h2>
      <p className="mt-1 text-sm text-[var(--ui-muted)]">Libere a Central para cada membro depois da nomeação. A pessoa terá acesso às abas dos seus departamentos ativos.</p>
      <div className="staff-metrics my-4">
        <button type="button" aria-pressed={accessFilter === 'granted'} onClick={() => setAccessFilter(accessFilter === 'granted' ? 'all' : 'granted')}>
          <StaffMetric label="Com acesso" value={granted} icon={ShieldCheck} />
        </button>
        <button type="button" aria-pressed={accessFilter === 'pending'} onClick={() => setAccessFilter(accessFilter === 'pending' ? 'all' : 'pending')}>
          <StaffMetric label="Sem acesso" value={members.length - granted} icon={LockKeyhole} />
        </button>
      </div>
      <label className="staff-control max-w-sm">
        Buscar por @ ou departamento
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
      <p role="status" className="mt-3 text-sm text-ui-accent">{notice}</p>
      {filtered.length ? (
        <ul className="mt-4 divide-y divide-[var(--ui-border)]">
          {filtered.map(member => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 break-words">
                <p className="font-semibold">@{member.username}</p>
                <p className="mb-1 text-sm text-[var(--ui-muted)]">{member.departments}</p>
                <StaffStatus state={member.granted ? 'active' : 'pending'}>{member.granted ? 'Com acesso' : 'Sem acesso'}</StaffStatus>
              </div>
              <button type="button" disabled={busy !== null} onClick={() => toggle(member)}
                aria-label={`${member.granted ? 'Revogar' : 'Liberar'} acesso de @${member.username}`}
                className="min-h-11 rounded-xl border border-ui-accent/40 px-4 py-2 text-sm font-bold text-ui-accent hover:bg-ui-accent/10 disabled:opacity-50">
                {busy === member.id ? 'Salvando…' : member.granted ? 'Revogar acesso' : 'Liberar acesso'}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-[var(--ui-muted)]">{query || accessFilter !== 'all' ? 'Nenhum integrante corresponde aos filtros.' : 'Ainda não há membros ativos para liberar.'}</p>}
    </section>
  );
}
