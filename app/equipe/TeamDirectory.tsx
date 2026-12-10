'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Search, Users } from 'lucide-react';
import AccountBadge, { type AccountBadgeFlags } from '@/components/AccountBadge';
import { contentMediaUrl } from '@/lib/security/content-media';

type Member = AccountBadgeFlags & { username: string; display_name: string | null; avatar_url: string | null; verified: boolean; is_official: boolean; role: string };
type Group = { id: string; name: string; members: Member[] };
const fold = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');

export default function TeamDirectory({ groups }: { groups: Group[] }) {
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const query = fold(search.trim().replace(/^@/, ''));
  const visible = groups.filter(group => !selected || selected === group.id).map(group => ({
    ...group, members: group.members.filter(member => fold([group.name, member.display_name, member.username, member.role].join(' ')).includes(query)),
  })).filter(group => group.members.length);

  return <main className="mx-auto min-h-screen max-w-6xl space-y-7 px-4 py-6 text-[var(--ui-text)] sm:px-8 sm:py-10">
    <header className="rounded-3xl border border-[var(--ui-border)] bg-gradient-to-br from-ui-accent/15 via-[var(--ui-surface)] to-[var(--ui-bg)] p-6 sm:p-9">
      <Link href="/sobre" className="text-sm font-semibold text-[var(--ui-accent)]">Sobre o Nooklie</Link>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
        <div><Users size={24} className="text-[var(--ui-accent)]" aria-hidden="true" />
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Equipe do Nooklie</h1>
          <p className="mt-2 text-sm text-[var(--ui-muted)]">Conheça quem cuida da plataforma e da comunidade.</p>
        </div>
        <Link href="/oportunidades" className="nook-primary inline-flex min-h-11 items-center gap-2">Ver vagas <ArrowUpRight size={16} aria-hidden="true" /></Link>
      </div>
    </header>
    {groups.length > 0 && <div className="space-y-3">
      <label className="flex max-w-md items-center gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface)] px-3 text-[var(--ui-muted)]">
        <Search size={17} aria-hidden="true" /><span className="sr-only">Buscar integrantes</span>
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar por nome, @ ou cargo"
          className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-[var(--ui-text)]" />
      </label>
      <div role="group" aria-label="Filtrar por departamento" className="flex flex-wrap gap-2">
        {[{ id: '', name: 'Todos' }, ...groups].map(group => <button key={group.id} type="button" aria-pressed={selected === group.id}
          onClick={() => setSelected(group.id)} className="min-h-10 rounded-full border border-[var(--ui-border)] px-4 text-sm font-semibold hover:bg-ui-accent/10 aria-pressed:border-ui-accent/60 aria-pressed:bg-ui-accent/15 aria-pressed:text-[var(--ui-accent)]">
          {group.name}
        </button>)}
      </div>
    </div>}
    {!visible.length && <p role="status" className="text-sm text-[var(--ui-muted)]">{groups.length ? 'Nenhum integrante encontrado.' : 'A equipe ainda não tem perfis públicos disponíveis.'}</p>}
    {visible.map(group => <section key={group.id} className="space-y-3">
      <h2 className="text-xl font-bold">{group.name}</h2>
      <ul className="flex snap-x gap-3 overflow-x-auto pb-3">
        {group.members.map(member => <li key={member.username + ':' + member.role} className="w-[min(18rem,80vw)] shrink-0 snap-start">
          <Link href={'/perfil/' + encodeURIComponent(member.username)}
            className="group flex h-full items-center gap-3 rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface)] p-4 transition hover:border-ui-accent/60 motion-safe:hover:-translate-y-0.5">
            {member.avatar_url ? <img src={contentMediaUrl(member.avatar_url)} alt="" loading="lazy" className="size-12 shrink-0 rounded-full object-cover" /> :
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-ui-accent/15 font-bold text-[var(--ui-accent)]">{member.username.charAt(0).toUpperCase()}</span>}
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-1"><span className="min-w-0 break-words font-bold">{member.display_name || member.username}</span><AccountBadge account={member} /></div>
              <p className="break-words text-sm text-[var(--ui-muted)]">@{member.username}</p>
              <p className="mt-1 break-words text-xs font-semibold text-[var(--ui-accent)]">{member.role}</p>
            </div>
            <ArrowUpRight size={17} className="shrink-0 text-[var(--ui-muted)] group-hover:text-[var(--ui-accent)]" aria-hidden="true" />
          </Link>
        </li>)}
      </ul>
    </section>)}
  </main>;
}
