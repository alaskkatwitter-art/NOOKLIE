"use client";

import { NooklieCloud } from "@/components/NooklieCloud";
import RepostAttribution, {type RepostAuthor} from './RepostAttribution';
import {isNewsArticle,newsArticles} from '@/lib/news/articles';
import AccountBadge from '@/components/AccountBadge';
import { useEffect, useState } from "react";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { contentMediaUrl } from "@/lib/security/content-media";
import RepostActions from "./RepostActions";
import QuotedPostCard, { type QuotedPost } from "./QuotedPostCard";
type Post = {
  id: string;
  body: string | null;
  news_slug?:string|null;
  image_url: string | null;
  author: { username: string; display_name: string | null; verified?: boolean; is_official?: boolean };
  media: { id: string; media_url: string }[];
  quote?: QuotedPost | null;
  repost?: { id: string; comment: string | null; created_at: string; author:RepostAuthor };
};
export default function Republicados({
  profileId,
  own = false,
  active = true,
}: {
  profileId: string;
  own?: boolean;
  active?: boolean;
}) {
  const [posts, setPosts] = useState<Post[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [hidden, setHidden] = useState(false),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function load() {
      setLoading(true);
      setError("");
      try {
        const r = await fetch(
          "/api/nook-posts/reposts?profile_id=" + encodeURIComponent(profileId),
          { cache: "no-store", signal: controller.signal },
        );
        const data = await r.json();
        if (!r.ok) throw Error(data.error || "Não foi possível carregar.");
        setPosts(data.posts);
        if (own) {
          const privacy = await fetch("/api/profile/privacy", {
            signal: controller.signal,
          });
          if (!privacy.ok)
            throw Error("Não foi possível carregar a privacidade.");
          setHidden((await privacy.json()).reposts_private === true);
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Tente novamente.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    window.addEventListener("nooklie:reposts-changed", load);
    return () => {
      controller.abort();
      window.removeEventListener("nooklie:reposts-changed", load);
    };
  }, [profileId, own, active]);
  async function privacy() {
    setSaving(true);
    setError("");
    try {
      const r = await fetch("/api/profile/privacy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reposts_private: !hidden }),
      });
      if (!r.ok) throw Error("Não foi possível alterar a privacidade.");
      setHidden(!hidden);
      window.dispatchEvent(new Event("nooklie:reposts-changed"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Tente novamente.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="mx-auto max-w-2xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <NooklieCloud className="text-ui-accent" />
          Republicados
        </h2>
        {own && (
          <button
            onClick={() => void privacy()}
            disabled={saving || loading}
            aria-pressed={hidden}
            className="flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-xs"
          >
            <LockKeyhole size={15} />
            {hidden ? "Privados · só você vê" : "Públicos · tornar privados"}
          </button>
        )}
      </header>
      {error && (
        <p role="alert" className="text-sm text-rose-200">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Carregando republicados…</p>
      ) : !posts.length ? (
        <p className="rounded-3xl border border-dashed border-white/15 p-8 text-center text-sm text-white/60">
          Nenhum republicado disponível.
        </p>
      ) : (
        posts.map((p) => !p.repost ? (
          <article key={p.id} className="rounded-3xl border border-white/10 bg-white/[.025] p-5">
            <Link prefetch={false} href={'/feed?post=' + p.id} className="block">
              <strong className="text-sm text-ui-accent">
                {p.author.display_name || p.author.username}<AccountBadge account={p.author} />
              </strong>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{p.body}</p>
            </Link>
            <QuotedPostCard quote={p.quote ?? null} />
            <Link prefetch={false} href={'/feed?post=' + p.id} className="inline-flex min-h-11 items-center text-xs text-ui-accent">
              Abrir publicação e comentários
            </Link>
          </article>
        ) : (
          <article
            key={p.repost.id}
            className="rounded-3xl border border-white/10 bg-white/[.025] p-5"
          >
            <p className="mb-4 flex items-center gap-2 text-xs text-ui-accent">
              <NooklieCloud size={16} />
              Nooklado em{" "}
              {new Date(p.repost.created_at).toLocaleDateString("pt-BR")}
            </p>
            <RepostAttribution author={p.repost.author} comment={p.repost.comment}/>
            <Link
              href={"/feed?post=" + p.id}
              className="block rounded-2xl border border-white/10 p-4 hover:border-ui-accent/40"
            >
              <strong className="text-sm text-ui-accent">
                {p.author.display_name || p.author.username}<AccountBadge account={p.author} />{" "}
                <span className="font-normal text-white/40">
                  @{p.author.username}
                </span>
              </strong>
              <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-white/80">
                {p.body}
                {isNewsArticle(p.news_slug)&&<span className="mt-3 block rounded-xl border border-ui-accent/20 p-3"><span className="block text-xs text-ui-accent">Jornal Nooklie</span>{newsArticles[p.news_slug].title}</span>}
              </p>
              {(p.media?.length
                ? p.media
                : p.image_url
                  ? [{ id: "legacy", media_url: p.image_url }]
                  : []
              ).map((m) => (
                <img
                  key={m.id}
                  src={contentMediaUrl(m.media_url)}
                  alt="Mídia da publicação"
                  loading="lazy"
                  className="mt-3 max-h-80 w-full rounded-xl object-contain"
                />
              ))}
              <span className="mt-3 block text-xs text-white/50">
                Abrir publicação e comentários
              </span>
            </Link>
            <RepostActions postId={p.id} />
          </article>
        ))
      )}
    </section>
  );
}
