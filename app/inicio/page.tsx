'use client';
import { useTranslation } from '@/components/Language';

import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import LiteraryEventHighlight from '@/components/LiteraryEventHighlight';
import AccountBadge from '@/components/AccountBadge';
import {contentMediaUrl} from '@/lib/security/content-media';
import OriginalsShelf from '@/components/OriginalsShelf';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, BookOpen, CalendarDays, Compass, LibraryBig, NotebookPen, Search, X } from 'lucide-react';
import EditorialShortcut from '@/components/EditorialShortcut';
import { NooklieCloud } from '@/components/NooklieCloud';
import DiscoveryShelf from '@/components/DiscoveryShelf';
import type { DiscoveryHome } from '@/lib/discovery/types';

export default function ReaderHome() {
  const t = useTranslation();
  const router = useRouter();
  const [home, setHome] = useState<DiscoveryHome | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [shelfBusy, setShelfBusy] = useState(false);
  const [shelfError, setShelfError] = useState('');
  const [removed, setRemoved] = useState<DiscoveryHome['continue_reading'][number] | null>(null);

  async function changeShelf(entry: DiscoveryHome['continue_reading'][number], hidden: boolean) {
    setShelfBusy(true);
    setShelfError('');
    try {
      const response = await fetch('/api/reading-progress', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_id: entry.id, hidden }),
      });
      if (!response.ok) throw Error();
      setHome(current => current && {
        ...current,
        continue_reading: hidden ? current.continue_reading.filter(item => item.id !== entry.id)
          : [entry, ...current.continue_reading],
      });
      setRemoved(hidden ? entry : null);
    } catch {
      setShelfError('Não foi possível atualizar a lista. Tente novamente.');
    } finally {
      setShelfBusy(false);
    }
  }
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){try{
      const response=await fetch('/api/discovery',{cache:'no-store',signal:controller.signal});
      if(response.status===401){router.replace('/login');return;}
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(!controller.signal.aborted){setHome(data);setError('');}
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Não foi possível carregar o início.');}}
    void load();return()=>controller.abort();
  },[router,revision]);
  return <main className="discovery-home nook-reader-home workspace-page"><div className="mx-auto max-w-6xl px-4 pb-16 pt-7 sm:px-8 sm:pt-12">
    <div className="editorial-reader-panel workspace-hero reader-home-hero">
      <header className="home-heading">
        <h1>{t("Olá")}{home ? `, ${home.user.display_name || home.user.username}` : ''}!<AccountBadge account={home?.user} size="normal" /></h1>
        <NooklieCloud className="editorial-reader-cloud" outlined />
      </header>
      <form action="/explorar" className="home-search">
        <Search size={20} className="shrink-0" aria-hidden="true" />
        <label htmlFor="home-search" className="sr-only">{t("Buscar histórias, autores, tags ou fandoms")}</label>
        <input id="home-search" name="q" maxLength={100} placeholder={t("Histórias e autores")} />
        <button type="submit">{t("Buscar")}</button>
      </form>
      <nav className="editorial-shortcuts home-quick-links" aria-label="Atalhos do início">
        <EditorialShortcut href="/biblioteca" icon={LibraryBig}>{t("Biblioteca")}</EditorialShortcut>
        <EditorialShortcut href="/preferencias" icon={Compass}>{t("Meus fandoms")}</EditorialShortcut>
        <EditorialShortcut href="/calendario" icon={CalendarDays}>{t("Calendário")}</EditorialShortcut>
        <EditorialShortcut href="/minhas-historias" icon={NotebookPen}>{t("Minhas histórias")}</EditorialShortcut>
      </nav>
    </div>
    {error && <div role="alert" className="my-8 rounded-2xl border border-rose-300/25 p-5"><p>{error}</p><button type="button" className="mt-3 min-h-11 text-ui-accent underline" onClick={()=>setRevision(n=>n+1)}>{t("Tentar novamente")}</button></div>}
    {!home && !error && <div className="home-resume-loading" role="status">
      <span className="sr-only">{t("Preparando suas leituras…")}</span>
      {[1, 2, 3].map(item => <span key={item} aria-hidden="true" className="nook-skeleton" />)}
    </div>}
    {home && <>
      <section id="continuar-lendo" className="discovery-section scroll-mt-24"><div className="mb-5 flex items-end justify-between gap-4"><div><h2 className="text-2xl font-bold">{t("Continuar lendo")}</h2></div><Link href="/biblioteca" className="home-text-link">{t("Biblioteca →")}</Link></div>
        {home.continue_reading.length ? <div className="home-resume-list">{home.continue_reading.map(entry=><div key={entry.id} className="relative"><Link href={`/capitulo/${entry.chapter_id}`} className="continue-card group !pr-12">{entry.cover_url ? <div data-cover-orientation={entry.cover_orientation} className="relative h-18 w-12 shrink-0 overflow-hidden rounded-sm"><img src={contentMediaUrl(entry.cover_url)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover"/><ChristmasStoryBadge storyId={entry.id} /></div> : <div className="flex h-18 w-12 shrink-0 items-center justify-center rounded-sm bg-[#56304d]"><BookOpen className="text-ui-accent"/></div>}<div className="min-w-0 flex-1"><h3 className="line-clamp-2 font-bold">{entry.title}</h3><p className="mt-1 truncate text-xs text-[var(--ui-muted)]">{t("Cap.")} {entry.chapter_number} · {entry.chapter_title}</p><div className="mt-2 h-1 overflow-hidden rounded-sm bg-[var(--ui-border)]"><div className="h-full bg-ui-action" style={{width:`${Math.min(100,Math.max(0,Number(entry.progress_percent)))}%`}}/></div><p className="mt-1 text-[11px] text-[var(--ui-muted)]">{Math.round(Number(entry.progress_percent))}% deste capítulo</p></div><ArrowUpRight size={18} className="self-start text-ui-accent"/></Link>
          <button type="button" disabled={shelfBusy} onClick={() => void changeShelf(entry, true)}
            className="absolute right-1 top-1 grid min-h-11 min-w-11 place-items-center rounded-full text-[var(--ui-muted)] hover:bg-ui-accent/15 hover:text-ui-accent disabled:opacity-50"
            aria-label={`Retirar ${entry.title} de Continuar lendo`}><X size={17} aria-hidden="true" /></button>
        </div>)}</div> : <div className="home-empty">{t("Abra um capítulo e seu progresso aparecerá aqui.")}<Link href="/explorar" className="ml-2 text-[var(--ui-accent)] underline">{t("Encontrar uma história")}</Link></div>}
        {shelfError && <p role="alert" className="mt-3 text-sm text-rose-300">{shelfError}</p>}
        {removed && <p role="status" className="mt-3 text-sm text-[var(--ui-muted)]">
          {removed.title} {t("foi retirada da lista.")} <button type="button" disabled={shelfBusy}
            className="min-h-11 text-ui-accent underline" onClick={() => void changeShelf(removed, false)}>{t("Desfazer")}</button>
        </p>}
      </section>
      <LiteraryEventHighlight />
      <OriginalsShelf />
      <div className="fandom-banner"><div><p className="font-bold">{home.favorite_fandoms.length ? t('Indicações dos seus universos favoritos') : t('Quais universos fazem parte do seu mundo?')}</p><p className="mt-2 text-sm leading-6 text-white/65">{home.favorite_fandoms.length ? home.favorite_fandoms.join(' · ') : t('Escolha seus fandoms para receber indicações só dos universos que você gosta.')}</p></div><Link href="/preferencias" className="home-text-link shrink-0">{home.favorite_fandoms.length?t('Editar escolhas'):t('Escolher fandoms')}</Link></div>
      <DiscoveryShelf title={t("Dos gêneros que você lê")} description={t("Sugestões a partir dos gêneros das suas leituras, respeitando seus fandoms favoritos.")} stories={home.for_you} empty="Quando você começar a ler histórias com tags de gênero, encontrará novas indicações aqui."/>
      <DiscoveryShelf title={t("Histórias da semana")} description={t("Em destaque nos últimos 7 dias, considerando acessos e leituras registrados.")} stories={home.weekly} metric="week" empty="Os destaques serão formados à medida que a comunidade acessar e ler as obras. Enquanto isso, descubra as novidades abaixo."/>
      <DiscoveryShelf title={t("Mais acessadas")} description={t("Obras com mais acessos registrados na comunidade.")} stories={home.most_viewed} metric="views" empty="Os acessos estão começando a ser registrados."/>
      <DiscoveryShelf title={t("Mais lidas")} description={t("Leituras com pelo menos 30 segundos de capítulo aberto em primeiro plano. Até uma por conta e obra a cada dia.")} stories={home.most_read} metric="reads" empty="As leituras registradas vão formar esta seleção."/>
      <DiscoveryShelf title={home.favorite_fandoms.length?t('Novas histórias dos seus fandoms'):t('Novas histórias para descobrir')} description={t("Obras ordenadas pela estreia do primeiro capítulo publicado.")} stories={home.new_fandom} empty="Ainda não há histórias públicas nestes fandoms. Você pode ajustar suas escolhas ou pesquisar no Explorar."/>
      <DiscoveryShelf title={t("Novas vozes, novos mundos")} description={t("Um espaço para obras com poucas leituras encontrarem seus primeiros leitores. Até duas obras de cada autor nesta vitrine.")} stories={home.new_voices} empty="As próximas obras com poucas leituras aparecerão aqui, dentro das suas preferências."/>
      {home.events.map(event=><DiscoveryShelf key={event.id} title={`Evento · ${event.title}`} description={event.description} stories={event.stories} empty="Ainda não há obras inscritas que correspondam aos seus fandoms favoritos."/>)}
      {home.events.length>0 && <Link href="/eventos" className="home-text-link">{t("Ver eventos e participar →")}</Link>}
      <p className="mt-10 text-xs leading-6 text-[var(--ui-muted)]">{t("Os indicadores contam atividade de contas conectadas, com limite diário por obra. Visitas do próprio autor não aumentam o ranking. Os registros começam a partir desta atualização.")}</p>
    </>}
  </div></main>;
}
