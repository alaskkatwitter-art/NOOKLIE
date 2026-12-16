'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, Check, Cloud, CloudSun, FlaskConical, LockKeyhole,
  Orbit, Sparkles,
} from 'lucide-react';
import AnimatedThemes from './animated-themes';
import CloudTools from './reading-tools';
import SkyTools from './writing-tools';
import CosmoTools from './editorial-tools';
import { plans, sampleChapters, tiers, workspaces, type Chapter, type Tier, type ToolId } from './plan-data';

const marks = { free: Cloud, cloud: CloudSun, sky: Sparkles, cosmo: Orbit };
const caption = {
  free: 'Acesso atual da comunidade',
  cloud: 'Para quem lê',
  sky: 'Para quem escreve',
  cosmo: 'Para quem prepara uma publicação',
};

export default function PlansPilot({ accountId }: { accountId: string }) {
  const [tier, setTier] = useState<Tier | null>(null);
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<ToolId>('radar');
  const [chapters, setChapters] = useState<Chapter[]>(sampleChapters);
  const testStatus = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLHeadingElement>(null);
  const storageKey = 'nooklie-plan-trial:' + accountId;

  useEffect(() => {
    try {
      const current = sessionStorage.getItem(storageKey);
      if (tiers.includes(current as Tier)) {
        setTier(current as Tier);
        setTool(workspaces.find(group => group.tier === current)?.tools[0][0] ?? 'radar');
      }
    } catch {
      // The page can still be tested without tab storage.
    }
    setReady(true);
  }, [storageKey]);

  function switchPlan(next: Tier | null) {
    setTier(next);
    if (next) setTool(workspaces.find(group => group.tier === next)?.tools[0][0] ?? 'radar');
    try {
      if (next) sessionStorage.setItem(storageKey, next);
      else sessionStorage.removeItem(storageKey);
    } catch {
      // The preview still works during this visit when tab storage is disabled.
    }
    requestAnimationFrame(() => {
      const target = next && next !== 'free' ? panel.current : testStatus.current;
      target?.focus();
      target?.scrollIntoView({ block: 'nearest' });
    });
  }

  const selected = tier ? plans[tier] : null;
  const visibleWorkspaces = workspaces.slice(0, tier ? tiers.indexOf(tier) : 0);
  const activeWorkspace = visibleWorkspaces.find(group => group.tools.some(([id]) => id === tool))?.tier;

  return (
    <main className="plans-page">
      <header className="plans-hero">
        <div className="plans-hero-content">
          <p className="plans-kicker"><LockKeyhole size={14} aria-hidden="true" /> Teste privado</p>
          <h1>Planos do <em>Nooklie.</em></h1>
          <p>Escolha como apoiar o Nooklie e experimente ferramentas para ler, escrever e preparar uma publicação.</p>
          <a className="plans-button plans-button--primary" href="#comparar-planos">Comparar os planos <ArrowDown size={17} aria-hidden="true" /></a>
          <a className="plans-button" href="#temas-animados">Experimentar temas animados <Sparkles size={16} aria-hidden="true" /></a>
        </div>
        <div className="plans-hero-art" aria-hidden="true">
          <span className="plans-orbit plans-orbit--one" /><span className="plans-orbit plans-orbit--two" />
          <img src="/nooklie-icon.svg" alt="" width={180} height={180} />
          <Sparkles className="plans-hero-sparkle" size={36} />
        </div>
      </header>

      <section id="comparar-planos" className="plans-section" aria-labelledby="compare-heading">
        <div className="plans-section-heading">
          <h2 id="compare-heading">Escolha um plano para testar</h2>
          <p>O apoio mantém o Nooklie gratuito e sem anúncios.</p>
        </div>
        <div className="plans-grid">
          {tiers.map(id => {
            const plan = plans[id];
            const Icon = marks[id];
            const active = tier === id;
            const preceding = plans[tiers[tiers.indexOf(id) - 1]];
            return (
              <article key={id} className="plans-card" data-tier={id} data-active={active || undefined}>
                <div className="plans-card-top">
                  <span className="plans-mark"><Icon size={22} aria-hidden="true" /></span>
                  <span>{active ? 'Em teste' : caption[id]}</span>
                </div>
                <h3>{plan.name}</h3>
                <p className="plans-subtitle">{plan.subtitle}</p>
                <p className="plans-price">{plan.price ? <><strong>R$ {plan.price}</strong><span>/mês</span></> : <strong>Grátis</strong>}</p>
                <ul>
                  {preceding && <li><Check size={15} aria-hidden="true" /> Inclui o {preceding.name}</li>}
                  {plan.features.map(feature => <li key={feature}><Check size={15} aria-hidden="true" />{feature}</li>)}
                </ul>
                <button type="button" className={id === 'cloud' && !tier ? 'plans-button plans-button--primary' : 'plans-button'}
                  disabled={!ready} aria-label={active ? `Parar de testar ${plan.name}` : `Testar ${plan.name} agora`}
                  onClick={() => switchPlan(active ? null : id)}>
                  {active ? 'Parar de testar' : 'Testar esse plano agora'}{!active && <ArrowRight size={15} aria-hidden="true" />}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="plans-section plans-testing" aria-labelledby="test-heading">
        <div className="plans-test-status" ref={testStatus} tabIndex={-1}>
          <FlaskConical size={24} aria-hidden="true" />
          <div>
            <h2 id="test-heading">Área de testes</h2>
            <p role="status">{selected ? `Você está testando o ${selected.name}.` : 'Escolha um plano para experimentar os recursos.'}</p>
          </div>
          {selected && <button type="button" className="plans-button" onClick={() => switchPlan(null)}>Parar de testar</button>}
        </div>
        <p className="plans-test-disclosure">Os testes usam exemplos e alterações temporárias nesta aba. A simulação é gratuita. Convites, avisos e publicações ficam na prévia.</p>
        {tier === 'free' && <div className="plans-work">
          <h3>Experimente o gratuito</h3>
          <p>Abra as ferramentas que já fazem parte do Nooklie.</p>
          <div className="plans-actions">
            <a className="plans-button" href="/biblioteca">Biblioteca</a>
            <a className="plans-button" href="/nookdocs">NookDocs</a>
            <a className="plans-button" href="/leitura-beta">Leitura beta</a>
          </div>
        </div>}
        {visibleWorkspaces.length > 0 && (
          <div className="plans-studio">
            <nav aria-label="Ferramentas disponíveis no teste" className="plans-tools">
              {visibleWorkspaces.map(group => <div key={group.tier}>
                <p>{plans[group.tier].name}</p>
                {group.tools.map(([id, label]) => <button type="button" key={id} aria-pressed={tool === id} onClick={() => {
                  setTool(id);
                  requestAnimationFrame(() => { panel.current?.focus(); panel.current?.scrollIntoView({ block: 'nearest' }); });
                }}>{label}</button>)}
              </div>)}
            </nav>
            <section className="plans-work" aria-labelledby="tool-heading">
              <h3 id="tool-heading" ref={panel} tabIndex={-1}>{visibleWorkspaces.flatMap(group => [...group.tools]).find(([id]) => id === tool)?.[1]}</h3>
              {visibleWorkspaces.some(group => group.tier === 'cloud') &&
                <div hidden={activeWorkspace !== 'cloud'}><CloudTools tool={tool} /></div>}
              {visibleWorkspaces.some(group => group.tier === 'sky') &&
                <div hidden={activeWorkspace !== 'sky'}><SkyTools tool={tool} chapters={chapters} setChapters={setChapters} /></div>}
              {visibleWorkspaces.some(group => group.tier === 'cosmo') &&
                <div hidden={activeWorkspace !== 'cosmo'}><CosmoTools tool={tool} chapters={chapters} /></div>}
            </section>
          </div>
        )}
      </section>
      <AnimatedThemes />
    </main>
  );
}
