"use client";

import { Archive, Clock3, Inbox, ListChecks, RefreshCw } from "lucide-react";
import { StaffMetric, StaffStatus } from "@/components/StaffDashboard";
import WarningAction from "@/components/WarningAction";
import { useCallback, useEffect, useState } from "react";

type Report = {
  id: string;
  content_type: "profile" | "post" | "story";
  reason: string;
  details: string;
  content_hidden: boolean;
  status: "pending" | "in_review" | "resolved" | "dismissed";
  internal_notes: string;
  created_at: string;
  reporter: { username: string; display_name: string | null } | null;
  target: { username: string; display_name: string | null } | null;
  content: { title?: string; body?: string } | null;
};

const reasons: Record<string, string> = {
  harassment: "Assédio ou abuso",
  spam: "Spam",
  inappropriate: "Conteúdo inadequado",
  copyright: "Direitos autorais",
  safety: "Segurança",
  other: "Outro",
};

async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir.");
  return data;
}

export default function ModerationPanel({ canManage, onObserve }: { canManage: boolean; onObserve?: (username: string) => void }) {
  const [reports, setReports] = useState<Report[]>([]);
  const [filter, setFilter] = useState("open");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const [order, setOrder] = useState("oldest");
  const [loading, setLoading] = useState(true);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    const data = await api("/api/admin/reports", { signal });
    if (signal?.aborted) return;
    setReports(data.reports || []);
    setNotes(
      Object.fromEntries(
        (data.reports || []).map((report: Report) => [
          report.id,
          report.internal_notes || "",
        ]),
      ),
    );
  }, []);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      await load(signal);
    } catch (cause) {
      if (!signal?.aborted) {
        setError(cause instanceof Error ? cause.message : "Falha ao carregar denúncias.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  async function update(
    report: Report,
    status: "in_review" | "resolved" | "dismissed",
    content_action: "none" | "hide" | "restore" = "none",
  ) {
    if (!canManage) return;
    if (
      status !== "in_review" &&
      !window.confirm(
        content_action === "hide"
          ? "Resolver e ocultar este conteúdo para a comunidade?"
          : content_action === "restore"
            ? "Resolver e restaurar este conteúdo?"
            : status === "resolved"
              ? "Marcar esta denúncia como resolvida?"
              : "Dispensar esta denúncia?",
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/admin/reports", {
        method: "PATCH",
        body: JSON.stringify({
          id: report.id,
          status,
          content_action,
          internal_notes: notes[report.id] || "",
          confirm: status !== "in_review",
        }),
      });
      setMessage("Denúncia atualizada e ação registrada no histórico.");
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Falha ao atualizar denúncia.",
      );
    } finally {
      setBusy(false);
    }
  }

  const labels: Record<string, string> = {
    pending: "Pendente",
    in_review: "Em análise",
    resolved: "Resolvida",
    dismissed: "Dispensada",
  };
  const kinds: Record<string, string> = {
    profile: "Perfil",
    post: "Publicação",
    story: "História",
  };
  const pending = reports.filter(report => report.status === "pending").length;
  const reviewing = reports.filter(report => report.status === "in_review").length;
  const closed = reports.length - pending - reviewing;
  const needle = query.trim().toLocaleLowerCase("pt-BR").replace(/^@/, "");
  const visible = reports.filter(report => {
    const closed = report.status === "resolved" || report.status === "dismissed";
    const matchesStatus = filter === "all" || filter === report.status ||
      (filter === "open" && !closed) || (filter === "closed" && closed);
    return matchesStatus && (!kind || report.content_type === kind) &&
      (!needle || [report.target?.username, report.target?.display_name, report.reporter?.username,
        report.reason, reasons[report.reason], report.content?.title]
        .some(value => value?.toLocaleLowerCase("pt-BR").includes(needle)));
  }).sort((left, right) => (Date.parse(left.created_at) - Date.parse(right.created_at)) * (order === "oldest" ? 1 : -1));

  const queues = [
    { id: "open", label: "Em aberto", count: pending + reviewing, icon: Inbox },
    { id: "pending", label: "Pendentes", count: pending, icon: Clock3 },
    { id: "in_review", label: "Em análise", count: reviewing, icon: ListChecks },
    { id: "closed", label: "Finalizadas", count: closed, icon: Archive },
  ];
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Fila de denúncias</h2>
          <p className="mt-1 text-sm text-[var(--ui-muted)]">Contagem dos casos carregados.</p>
        </div>
        <button className="staff-link" type="button" onClick={() => void refresh()} disabled={loading || busy}>
          <RefreshCw size={16} aria-hidden="true" /> Atualizar
        </button>
      </header>
      <div className="staff-metrics" role="group" aria-label="Filas de denúncias">
        {queues.map(queue => <button key={queue.id} type="button" aria-pressed={filter === queue.id} onClick={() => setFilter(queue.id)}>
          <StaffMetric label={queue.label} value={loading ? "—" : queue.count} icon={queue.icon} />
        </button>)}
      </div>
      <div className="staff-surface staff-controls">
        <label className="staff-control">Buscar denúncia
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="@, título ou motivo" />
        </label>
        <label className="staff-control">Situação
          <select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">Todas</option>
            {queues.map(queue => <option key={queue.id} value={queue.id}>{queue.label}</option>)}
          </select>
        </label>
        <label className="staff-control">Conteúdo
          <select value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">Todos</option>
            {Object.entries(kinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="staff-control">Ordenar por
          <select value={order} onChange={event => setOrder(event.target.value)}>
            <option value="oldest">Mais antigas</option>
            <option value="newest">Mais recentes</option>
          </select>
        </label>
      </div>
      {!error && <p role="status" className="text-sm text-[var(--ui-muted)]">{loading ? "Carregando denúncias…" : `${visible.length} de ${reports.length} denúncias carregadas`}</p>}
      {error && (
        <p role="alert" className="nook-status">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="nook-status">
          {message}
        </p>
      )}
      {!loading && !error && !visible.length && (
        <p className="staff-surface text-sm text-[var(--ui-muted)]">Nenhuma denúncia nesta seleção.</p>
      )}
      {!loading && visible.map((report) => (
        <details key={report.id} className="staff-surface staff-case">
          <summary className="cursor-pointer">
            <span className="text-sm font-bold">
              {report.target?.display_name ||
                report.target?.username ||
                "Conta indisponível"}
            </span>
            <span className="block mt-1 text-xs text-[var(--ui-muted)]">
              {kinds[report.content_type]} ·{" "}
              {reasons[report.reason] || report.reason} ·{" "}
              {new Date(report.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
            </span>
            <span className="mt-2 block"><StaffStatus state={report.status}>{labels[report.status]}</StaffStatus></span>
          </summary>
          <div className="mt-4 border-t border-[var(--ui-border)] pt-4">
            <p className="text-xs text-[var(--ui-muted)]">
              Enviado por @{report.reporter?.username || "conta indisponível"} ·
              Conteúdo {report.content_hidden ? "oculto" : "visível"}
            </p>
            {report.content?.title && (
              <p className="mt-3 font-semibold text-sm">
                {report.content.title}
              </p>
            )}
            {report.content?.body && (
              <blockquote className="mt-3 border-l-2 border-ui-accent/20 pl-3 text-sm text-[var(--ui-text)] whitespace-pre-wrap break-words">
                {report.content.body}
              </blockquote>
            )}
            {report.details && (
              <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[var(--ui-text)]">
                {report.details}
              </p>
            )}
            {canManage && (
              <div className="mt-5 space-y-4">
                {onObserve && report.target && <button type="button" className="discovery-secondary"
                  onClick={() => report.target && onObserve(report.target.username)}>Colocar @{report.target.username} em observação</button>}
                <WarningAction
                  sourceType="report"
                  sourceId={report.id}
                  targetName={report.target?.username}
                />
                {!["resolved", "dismissed"].includes(report.status) && (
                  <>
                    <label className="staff-control">
                      Observações internas
                      <textarea
                        value={notes[report.id] || ""}
                        onChange={(e) =>
                          setNotes((current) => ({
                            ...current,
                            [report.id]: e.target.value,
                          }))
                        }
                        maxLength={8000}
                        rows={3}
                        className="staff-textarea"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        disabled={busy}
                        className="discovery-secondary"
                        onClick={() => void update(report, "in_review")}
                      >
                        Em análise
                      </button>
                      <button
                        disabled={busy}
                        className="nook-primary"
                        onClick={() => void update(report, "resolved")}
                      >
                        Resolver
                      </button>
                      <button
                        disabled={busy}
                        className="discovery-secondary"
                        onClick={() =>
                          void update(
                            report,
                            "resolved",
                            report.content_hidden ? "restore" : "hide",
                          )
                        }
                      >
                        Resolver e{" "}
                        {report.content_hidden ? "restaurar" : "ocultar"}
                      </button>
                      <button
                        disabled={busy}
                        className="discovery-secondary"
                        onClick={() => void update(report, "dismissed")}
                      >
                        Dispensar
                      </button>
                    </div>
                  </>
                )}
                {report.status === "resolved" && report.content_hidden && (
                  <button
                    disabled={busy}
                    className="discovery-secondary"
                    onClick={() => void update(report, "resolved", "restore")}
                  >
                    Restaurar conteúdo
                  </button>
                )}
              </div>
            )}
          </div>
        </details>
      ))}
    </section>
  );
}
