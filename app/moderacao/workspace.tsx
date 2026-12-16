"use client";
import TriagePanel from './repreensoes/triage';
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Flag, HeartHandshake, Inbox, ListChecks, MessagesSquare, RefreshCw, ShieldCheck } from "lucide-react";
import { StaffHeader, StaffStatus } from "@/components/StaffDashboard";
import ModerationPanel from "@/app/admin/ModerationPanel";
import WarningAction from "@/components/WarningAction";
type Ticket = {
  has_attachment?: boolean | number;
  is_bug_report?: boolean | number;
  category: string;
  id: string;
  subject: string;
  details: string;
  status: string;
  internal_notes: string;
  response: string;
  reporter: string;
  target: string | null;
  target_user_id: string | null;
  created_at: string;
};
type ChatReport = {
  reporter?: { username: string } | null;
  target?: { username: string } | null;
  id: string;
  reason: string;
  status: string;
  created_at: string;
  evidence: { body: string; sender_id: string; has_attachment: boolean } | null;
};
const labels: Record<string, string> = {
  pending: "Pendente",
  in_review: "Em análise",
  resolved: "Resolvido",
  dismissed: "Encerrado",
  reviewed: "Revisado",
};
export default function ModerationWorkspace({
  canManage,
  canAccessReprimands,
  canAccessNookCare,
  canAccessTriage,
}: {
  canManage: boolean;
  canAccessReprimands: boolean;
  canAccessNookCare: boolean;
  canAccessTriage: boolean;
}) {
  const [watchTarget, setWatchTarget] = useState<string>();
  const [tab, setTab] = useState("reports");
  const [ticketFilter, setTicketFilter] = useState('all');
  const [status, setStatus] = useState('open');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [tickets, setTickets] = useState<Ticket[]>([]),
    [chats, setChats] = useState<ChatReport[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    if (tab === "reports" || tab === "triage") return;
    const r = await fetch(
      tab === "support" ? "/api/moderation/inbox" : "/api/chat/reports",
      { cache: "no-store", signal },
    );
    if (!r.ok) throw Error("Não foi possível carregar esta área.");
    const d = await r.json();
    if (signal?.aborted) return;
    if (tab === "support") setTickets(d.tickets);
    else setChats(d.reports);
  }, [tab]);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (tab !== "support" && tab !== "chat") return;
    setLoading(true);
    setError("");
    try {
      await load(signal);
    } catch (error) {
      if (!signal?.aborted) setError((error as Error).message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [load, tab]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);
  async function review(e: React.FormEvent<HTMLFormElement>, t: Ticket) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const f = new FormData(e.currentTarget);
      const r = await fetch("/api/moderation/inbox", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: t.id,
          status: f.get("status"),
          notes: f.get("notes"),
          response: f.get("response"),
        }),
      });
      if (!r.ok) throw Error("Não foi possível registrar a análise.");
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const needle = query.trim().toLocaleLowerCase('pt-BR').replace(/^@/, '');
  const matches = (state: string, fields: (string | null | undefined)[]) => {
    const open = state === 'pending' || state === 'in_review';
    return (status === 'all' || (status === 'open' ? open : !open)) &&
      (!needle || fields.some(field => field?.toLocaleLowerCase('pt-BR').includes(needle)));
  };
  const visibleTickets = tickets.filter(ticket =>
    (ticketFilter === 'all' || (ticket.is_bug_report ? 'bug' : ticket.category) === ticketFilter) &&
    matches(ticket.status, [ticket.subject, ticket.reporter, ticket.target]));
  const visibleChats = chats.filter(report => matches(report.status, [report.reason, report.reporter?.username, report.target?.username]));
  const areas = [
    { id: "reports", label: "Denúncias", icon: Flag },
    { id: "support", label: "Ouvidoria", icon: Inbox },
    { id: "chat", label: "Denúncias de chat", icon: MessagesSquare },
    ...(canAccessTriage ? [{ id: "triage", label: "Triagem e observação", icon: ListChecks }] : []),
  ];
  return (
    <main className="staff-dashboard">
      <StaffHeader title="Central de moderação" description="Acompanhe denúncias, relatos da Ouvidoria e decisões da equipe." icon={ShieldCheck} />
      <div className="staff-layout">
        <nav className="staff-nav" aria-label="Áreas da moderação">
          {areas.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={tab === id}
            onClick={() => {
              if (tab === id) return;
              setError("");
              setQuery("");
              setStatus('open');
              setLoading(id === 'support' || id === 'chat');
              setTab(id);
            }}><Icon size={17} aria-hidden="true" />{label}</button>)}
          {canAccessReprimands && <Link href="/moderacao/repreensoes"><ShieldCheck size={17} aria-hidden="true" /> Repreensões <ArrowUpRight size={13} aria-hidden="true" /></Link>}
          {canAccessNookCare && <Link href="/moderacao/nookcare"><HeartHandshake size={17} aria-hidden="true" /> NookCare <ArrowUpRight size={13} aria-hidden="true" /></Link>}
        </nav>
        <div className="min-w-0">
        {(tab === "support" || tab === "chat") && (
          <div className="mb-4 space-y-3">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{tab === "support" ? "Ouvidoria" : "Denúncias de chat"}</h2>
              <button type="button" className="staff-link" disabled={loading || busy} onClick={() => void refresh()}><RefreshCw size={16} aria-hidden="true" /> Atualizar</button>
            </header>
            <div className="staff-surface staff-controls">
              <label className="staff-control">Buscar relato
                <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={tab === "support" ? "Assunto ou @" : "Motivo ou @"} />
              </label>
              <label className="staff-control">Situação
                <select value={status} onChange={event => setStatus(event.target.value)}>
                  <option value="open">Em aberto</option>
                  <option value="closed">Finalizados</option>
                  <option value="all">Todos</option>
                </select>
              </label>
              {tab === "support" && <label className="staff-control">Tipo de relato
                <select value={ticketFilter} onChange={event => setTicketFilter(event.target.value)}>
                  <option value="all">Todos</option>
                  <option value="safety">Denúncias</option>
                  <option value="feedback">Sugestões</option>
                  <option value="bug">Avisos de bug</option>
                  <option value="help">Pedidos de ajuda</option>
                  <option value="appeal">Pedidos de revisão</option>
                </select>
              </label>}
            </div>
            {!error && <p role="status" className="text-sm text-[var(--ui-muted)]">{loading ? "Carregando relatos…" :
              `${tab === "support" ? visibleTickets.length : visibleChats.length} de ${tab === "support" ? tickets.length : chats.length} relatos carregados`}</p>}
          </div>
        )}
      {error && (
        <p role="alert" className="nook-status mb-4">
          {error}
        </p>
      )}
      {tab === "triage" && canAccessTriage ? <TriagePanel initialUsername={watchTarget} /> : tab === "reports" ? (
        <ModerationPanel canManage={canManage} onObserve={canAccessTriage ? username => {
          setWatchTarget(username);
          setTab('triage');
        } : undefined} />
      ) : tab === "support" ? (
        <section className="space-y-4">
          {canAccessTriage && <button type="button" className="nook-primary" onClick={() => setTab('triage')}>Votar nas sugestões da Ouvidoria</button>}
          {!loading && !error && !visibleTickets.length && (
            <p className="staff-surface text-sm text-[var(--ui-muted)]">Nenhum relato da Ouvidoria nesta seleção.</p>
          )}
          {!loading && visibleTickets.map((t) => (
            <details className="staff-surface staff-case" key={t.id}>
              <summary>
                <span className="text-base font-bold">{t.subject}</span>
                <span className="block mt-1 text-xs text-[var(--ui-muted)]">
                  {t.reporter ? '@' + t.reporter : 'Conta indisponível'} ·{" "}
                  {new Date(t.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </span>
                <span className="mt-2 block"><StaffStatus state={t.status}>{labels[t.status] ?? t.status}</StaffStatus></span>
              </summary>
              <p className="mt-4 text-sm whitespace-pre-wrap break-words">
                {t.details}
                {!!t.has_attachment && <a className="mt-2 block text-ui-accent underline" href={`/api/support/attachment/${t.id}`} target="_blank" rel="noreferrer">Ver imagem anexada</a>}
              </p>
              {t.target && (
                <p className="text-sm text-[var(--ui-muted)] mt-3">Perfil envolvido: @{t.target}</p>
              )}
              {canAccessTriage && t.target && <button type="button" className="discovery-secondary" onClick={() => {
                setWatchTarget(t.target?.replace(/^@/,''));
                setTab('triage');
              }}>Colocar {t.target.startsWith('@') ? t.target : '@' + t.target} em observação</button>}
              {canManage && (
                <form
                  className="mt-5 space-y-4"
                  onSubmit={(e) => void review(e, t)}
                >
                  <label className="staff-control">
                    Anotações internas
                    <textarea
                      name="notes"
                      defaultValue={t.internal_notes}
                      maxLength={8000}
                      rows={3}
                      className="staff-textarea"
                    />
                  </label>
                  <label className="staff-control">
                    Resposta para quem enviou o relato
                    <textarea
                      name="response"
                      defaultValue={t.response}
                      maxLength={3000}
                      rows={3}
                      className="staff-textarea"
                    />
                  </label>
                  <label className="staff-control">
                    Situação
                    <select
                      name="status"
                      defaultValue={
                        t.status === "pending" ? "in_review" : t.status
                      }
                    >
                      <option value="in_review">Em análise</option>
                      <option value="resolved">Resolvido</option>
                      <option value="dismissed">Encerrado</option>
                    </select>
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button className="nook-primary" disabled={busy}>
                      Registrar análise
                    </button>
                  </div>
                </form>
              )}
              {canManage && t.target_user_id && (
                <div className="mt-3">
                  <WarningAction
                    sourceType="support"
                    sourceId={t.id}
                    targetName={t.target || undefined}
                  />
                </div>
              )}
            </details>
          ))}
        </section>
      ) : (
        <section className="space-y-4">
          <p className="text-sm text-[var(--ui-muted)]">
            O acesso é registrado. Apenas a mensagem escolhida na denúncia é
            disponibilizada, preservando o restante da conversa.
          </p>
          {!loading && !error && !visibleChats.length && (
            <p className="staff-surface text-sm text-[var(--ui-muted)]">Nenhuma denúncia de chat nesta seleção.</p>
          )}
          {!loading && visibleChats.map((r) => (
            <details key={r.id} className="staff-surface staff-case">
              <summary>
                <span className="font-bold">{r.target ? "@" + r.target.username : "Denúncia de chat"}</span>
                <span className="mt-1 block text-xs text-[var(--ui-muted)]">
                  {r.reporter ? "Relato de @" + r.reporter.username : "Conta indisponível"} · {new Date(r.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                </span>
                <span className="mt-2 block"><StaffStatus state={r.status}>{labels[r.status] ?? r.status}</StaffStatus></span>
              </summary>
              <p className="mt-3 text-sm whitespace-pre-wrap break-words">
                {r.reason}
              </p>
              {r.evidence && (
                <blockquote className="mt-4 border-l-2 border-ui-accent/30 pl-4 text-sm text-[var(--ui-text)] whitespace-pre-wrap break-words">
                  {r.evidence.body || "Mensagem com anexo"}
                  {r.evidence.has_attachment && (
                    <p className="text-sm text-[var(--ui-muted)] mt-2">
                      Inclui um anexo protegido.
                    </p>
                  )}
                </blockquote>
              )}
              {canManage && (
                <div className="flex flex-wrap gap-3 mt-5">
                  {canAccessTriage && r.target && <button type="button" className="discovery-secondary" onClick={() => {
                    setWatchTarget(r.target?.username);
                    setTab('triage');
                  }}>Colocar @{r.target.username} em observação</button>}
                  {r.evidence && (
                    <WarningAction
                      sourceType="chat"
                      sourceId={r.id}
                      targetName={r.target?.username}
                    />
                  )}
                  {r.status === "pending" && (
                    <button
                      disabled={busy}
                      className="discovery-secondary"
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const res = await fetch("/api/chat/reports", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ id: r.id }),
                          });
                          if (!res.ok) throw Error();
                          await load();
                        } catch {
                          setError("Não foi possível registrar a revisão.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Marcar como revisada
                    </button>
                  )}
                </div>
              )}
            </details>
          ))}
        </section>
      )}
        </div>
      </div>
    </main>
  );
}
