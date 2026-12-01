"use client";
import AccountBadge from '@/components/AccountBadge';
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { contentMediaUrl } from "@/lib/security/content-media";
type Person = {
  id: string;
  username: string;
  display_name: string | null; verified?: boolean; is_official?: boolean;
  avatar_url: string | null;
  self: boolean;
  following: boolean;
  follows_you: boolean;
  requested: boolean;
};
export default function ProfileStats({
  profileId,
  stories,
  posts,
  onViewPosts,
  counts: providedCounts,
}: {
  profileId: string;
  stories: number;
  posts?: number;
  onViewPosts?: () => void;
  counts?: { followers_count: number; following_count: number };
}) {
  const [counts, setCounts] = useState({
      followers_count: 0,
      following_count: 0,
    }),
    [kind, setKind] = useState<"followers" | "following">("followers"),
    [people, setPeople] = useState<Person[]>([]),
    [next, setNext] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [changing, setChanging] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const supplied = providedCounts !== undefined;
  const visibleCounts = providedCounts || counts;
  useEffect(() => {
    if (supplied) return;
    const c = new AbortController();
    fetch("/api/follows?user_id=" + encodeURIComponent(profileId), {
      cache: "no-store",
      signal: c.signal,
    })
      .then(async (r) => {
        if (r.ok) setCounts(await r.json());
      })
      .catch(() => {});
    return () => c.abort();
  }, [profileId, supplied]);
  async function load(value: typeof kind, offset = 0) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        `/api/follows/list?user_id=${encodeURIComponent(profileId)}&kind=${value}&offset=${offset}`,
        { cache: "no-store" },
      );
      const data = await r.json();
      if (!r.ok) throw Error(data.error || "Não foi possível abrir a lista.");
      setPeople((old) => (offset ? [...old, ...data.people] : data.people));
      setNext(data.next);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  async function follow(person: Person) {
    setChanging(person.id);
    setError("");
    try {
      const response = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ following_id: person.id }),
      });
      if (!response.ok) throw Error("Não foi possível seguir esta pessoa.");
      const { following, requested } = await response.json();
      setPeople(rows => rows.map(row => row.id === person.id ? { ...row, following, requested } : row));
    } catch {
      setError("Não foi possível seguir esta pessoa. Tente novamente.");
    } finally {
      setChanging(null);
    }
  }
  function open(value: typeof kind) {
    setKind(value);
    setPeople([]);
    setNext(null);
    dialog.current?.showModal();
    void load(value);
  }
  return (
    <>
      <div className={posts === undefined ? 'profile-stat-strip' : 'profile-stat-strip profile-stat-strip-with-posts'} aria-label="Atividade e conexões" >
        <div>
          <strong>{stories}</strong>
          <span>Obras</span>
        </div>
        <button onClick={() => open("followers")}>
          <strong>{visibleCounts.followers_count}</strong>
          <span>Seguidores</span>
        </button>
        <button onClick={() => open("following")}>
          <strong>{visibleCounts.following_count}</strong>
          <span>Seguindo</span>
        </button>
        {posts !== undefined && <button type="button" onClick={onViewPosts}><strong>{posts}</strong><span>Posts</span></button>}
      </div>
      <dialog
        ref={dialog}
        className="nook-dialog"
        aria-labelledby="connections-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <header className="mb-4 flex items-center justify-between">
          <h2 id="connections-title" className="text-xl font-bold">
            {kind === "followers" ? "Seguidores" : "Seguindo"}
          </h2>
          <button
            aria-label="Fechar"
            onClick={() => dialog.current?.close()}
            className="p-3"
          >
            <X size={20} />
          </button>
        </header>
        {error && (
          <p role="alert" className="text-sm text-rose-200">
            {error}
          </p>
        )}
        {people.map((p) => (
          <div key={p.id} className="flex items-center gap-2">
          <Link
            href={"/perfil/" + encodeURIComponent(p.username)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 hover:bg-white/5"
          >
            {p.avatar_url ? (
              <img
                src={contentMediaUrl(p.avatar_url)}
                alt=""
                className="h-11 w-11 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ui-accent/15">
                {p.username[0]}
              </span>
            )}
            <span>
              <strong className="block text-sm">
                {p.display_name || p.username}<AccountBadge account={p} />
              </strong>
              <span className="text-xs text-white/50">@{p.username}</span>
              {p.follows_you && <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-xs">Segue você</span>}
            </span>
          </Link>
          {!p.self && (p.following || p.requested ? (
            <span className="shrink-0 px-2 text-xs text-[var(--ui-muted)]">{p.following ? 'Seguindo' : 'Solicitado'}</span>
          ) : (
            <button type="button" disabled={changing !== null} onClick={() => void follow(p)} className="nook-choice shrink-0">
              {changing === p.id ? 'Aguarde…' : p.follows_you ? 'Seguir de volta' : 'Seguir'}
            </button>
          ))}
          </div>
        ))}
        {busy ? (
          <p role="status" className="p-4 text-sm">
            Carregando…
          </p>
        ) : !people.length && !error ? (
          <p className="p-4 text-sm text-white/60">
            Nenhuma pessoa por aqui ainda.
          </p>
        ) : (
          next !== null && (
            <button
              onClick={() => void load(kind, next)}
              className="nook-choice"
            >
              Ver mais
            </button>
          )
        )}
      </dialog>
    </>
  );
}
