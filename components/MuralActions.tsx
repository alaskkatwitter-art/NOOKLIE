"use client";
import { nookCareFetch } from '@/lib/nookcare/client';

import { NooklieCloud } from "@/components/NooklieCloud";
import RepostActions from '@/components/RepostActions';
import { contentMediaUrl } from '@/lib/security/content-media';
import { PostMentions } from '@/components/PostMention';
import AccountBadge from '@/components/AccountBadge';
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageCircle, Send } from "lucide-react";
type Comment = {
  id: string;
  content: string;
  parent_id?: string | null;
  image_url?: string | null;
  author?: { username: string; display_name: string | null; verified?: boolean; is_official?: boolean } | null;
};
export default function MuralActions({ postId, visitor = false, initiallyOpen = false }: {
  postId: string;
  visitor?: boolean;
  initiallyOpen?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [parent, setParent] = useState<Comment | null>(null);
  const endpoint = visitor ? '/api/profile/mural/replies' : '/api/nook-posts/comments';
  const key = visitor ? 'message_id' : 'post_id';
  const actions = useRef<HTMLDivElement>(null);
  const [liked, setLiked] = useState(false),
    [likes, setLikes] = useState(0),
    [count, setCount] = useState(0),
    [open, setOpen] = useState(initiallyOpen),
    [comments, setComments] = useState<Comment[]>([]),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const summary = useCallback(async () => {
    const r = await fetch(
      "/api/nook-posts/reactions?post_id=" + encodeURIComponent(postId),
      { cache: "no-store" },
    );
    if (r.ok) {
      const d = (await r.json()).summary;
      setLiked(d.user_reactions.includes("❤️"));
      setLikes(d.counts["❤️"] || 0);
      setCount(d.comments_count);
    }
  }, [postId]);
  const loadComments = useCallback(async (signal?: AbortSignal) => {
    const r = await fetch(
      endpoint + '?' + key + '=' + encodeURIComponent(postId),
      { cache: 'no-store', signal },
    );
    if (!r.ok) throw Error("Não foi possível carregar os comentários.");
    const data = await r.json();
    if (!signal?.aborted) setComments(data.comments || []);
  }, [endpoint, key, postId]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    void loadComments(controller.signal).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [loadComments, open]);
  useEffect(() => {
    if (initiallyOpen) {
      setOpen(true);
      actions.current?.scrollIntoView({ block: 'center' });
    }
  }, [initiallyOpen]);
  useEffect(() => {
    if (visitor) return;
    const node = actions.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      void summary().catch(() => {});
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void summary().catch(() => {});
    }, { rootMargin: '160px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [summary, visitor]);
  const authors = new Map(comments.map(comment => [comment.id, comment.author?.username]));
  return (
    <div ref={actions} className="mt-4 border-t border-white/5 pt-2">
      <div className="flex flex-wrap items-center gap-4">
        {!visitor && <button
          type="button"
          className="social-action"
          aria-label="Curtir publicação"
          aria-pressed={liked}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const r = await fetch("/api/nook-posts/reactions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ post_id: postId, emoji: "❤️" }),
              });
              if (!r.ok)
                throw Error(
                  r.status === 401
                    ? "Entre para curtir esta publicação."
                    : "Não foi possível curtir.",
                );
              await summary();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <NooklieCloud size={20} outlined={!liked} />
          {likes}
        </button>}
        <button
          type="button"
          className="social-action"
          aria-label={visitor ? 'Respostas da mensagem' : 'Comentários da publicação'}
          aria-expanded={open}
          onClick={() => {
            setError('');
            setOpen(!open);
          }}
        >
          <MessageCircle size={19} />
          {visitor ? 'Responder' : count}
        </button>
        {!visitor && <RepostActions postId={postId} />}
      </div>
      {open && (
        <div className="space-y-3 mt-3">
          {comments.map((c) => (
            <article key={c.id} className={c.parent_id && authors.has(c.parent_id)
              ? 'ml-4 rounded-xl border-l border-ui-accent/30 bg-white/5 px-3 py-2' : 'rounded-xl bg-white/5 px-3 py-2'}>
              <p className="text-[11px] text-ui-accent/70">
                @{c.author?.username || "leitor"}<AccountBadge account={c.author} />
                {c.parent_id && authors.get(c.parent_id) && <span className="ml-2 text-white/60">em resposta a @{authors.get(c.parent_id)}</span>}
              </p>
              <p className="text-sm whitespace-pre-wrap break-words mt-1">
                <PostMentions text={c.content} />
              </p>
              {c.image_url && <img src={contentMediaUrl(c.image_url, 'feed')} loading="lazy" alt="Imagem do comentário" className="mt-2 max-h-48 rounded-lg object-contain" />}
              <button type="button" className="min-h-9 text-xs font-semibold text-ui-accent hover:underline"
                onClick={() => { setParent(c); input.current?.focus(); }}>Responder</button>
            </article>
          ))}
          {parent && <div className="flex flex-wrap items-center gap-2 text-xs text-white/70">
            <span role="status">Respondendo a @{parent.author?.username || 'leitor'}</span>
            <button type="button" className="min-h-8 text-ui-accent underline"
              onClick={() => { setParent(null); input.current?.focus(); }}>Cancelar resposta</button>
          </div>}
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || !text.trim()) return;
              setBusy(true);
              setError("");
              try {
                const r = await nookCareFetch(endpoint, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    [key]: postId,
                    content: text,
                    parent_id: parent?.id ?? null,
                  }),
                });
                if (!r.ok)
                  throw Error(
                    (await r.json().catch(() => null))?.error ?? (r.status === 401
                      ? "Entre para comentar."
                      : "Não foi possível comentar."),
                  );
                setText("");
                setParent(null);
                await Promise.all([loadComments(), visitor ? undefined : summary()]);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="sr-only" htmlFor={"comment-" + postId}>
              {visitor || parent ? 'Sua resposta' : 'Seu comentário'}
            </label>
            <input
              id={"comment-" + postId}
              ref={input}
              className="nook-input min-w-0 flex-1"
              disabled={busy}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              required
              placeholder={visitor || parent ? 'Escreva uma resposta…' : 'Escreva um comentário…'}
            />
            <button
              className="shell-icon"
              disabled={busy || !text.trim()}
              aria-label={visitor || parent ? 'Enviar resposta' : 'Enviar comentário'}
            >
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
      {error && (
        <p role="alert" className="nook-status mt-3">
          {error}
        </p>
      )}
    </div>
  );
}
