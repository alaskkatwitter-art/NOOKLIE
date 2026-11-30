import { readerStoryDatabase } from '@/lib/database/d1-reader-story-filter';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1Books } from '@/lib/database/d1-books';
import { getAuthenticatedUserContext, getSessionTokenHash } from '@/lib/auth/session';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { currentViewerProfileId, isPublicProfileVisible } from '@/lib/moderation/content-visibility';
import { safeChapterHtml } from '@/lib/security/html';
import { privateHeaders, uuid } from '@/lib/chat/server';

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!);

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const offline = new URL(request.url).searchParams.get('offline') === '1';
  const unavailable = () => NextResponse.json({ error: offline
    ? 'Esta história não está disponível para leitura offline.'
    : 'Download indisponível para esta obra.' }, { status: 404, headers: privateHeaders });
  if (!uuid.test(id)) return unavailable();

  try {
    const account = offline ? await getAuthenticatedUserContext() : null;
    if (offline && !account) {
      return NextResponse.json({ error: 'Entre na sua conta para salvar histórias.' }, { status: 401, headers: privateHeaders });
    }
    const sanitize = (body: string) => safeChapterHtml(body, undefined, offline);
    const preview = getD1PreviewDatabase('auth');
    if (preview) {
      const hash = account?.sessionTokenHash ?? await getSessionTokenHash();
      const book = await d1Books(await readerStoryDatabase(preview, hash, true), sanitize).download(hash, id.toLowerCase(), offline);
      return book ? NextResponse.json(account ? { ...book, accountId: account.userId } : book, { headers: privateHeaders }) : unavailable();
    }
    if (offline && !(await currentViewerProfileId(db))) return unavailable();
    const { data: released, error: releaseError } = await db.from('released_stories')
      .select('id, title, author_id').eq('id', id).is('moderation_hidden_at', null).maybeSingle();
    if (releaseError) throw releaseError;
    if (!released || !(await isPublicProfileVisible(db, released.author_id)) ||
        (offline && !(await isPublicProfileVisible(db, released.author_id, null)))) return unavailable();

    const [story, author] = await Promise.all([
      db.from('stories').select('allows_download, rating, content_warnings, has_content_warnings').eq('id', id).maybeSingle(),
      db.from('profiles').select('username').eq('id', released.author_id).maybeSingle(),
    ]);
    if (story.error || author.error) throw story.error || author.error;
    if (!story.data?.allows_download || !author.data?.username) return unavailable();

    const chapters = [];
    const pageSize = 50;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db.from('chapters').select('id, title, body')
        .eq('story_id', id).eq('published', true).order('chapter_number').order('id')
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      chapters.push(...data.map(chapter => ({ ...(offline ? { id: chapter.id } : {}), title: chapter.title, html: sanitize(chapter.body || '') })));
      if (data.length < pageSize) break;
    }
    if (!chapters.length) return unavailable();
    const [current, stillReleased] = await Promise.all([
      db.from('stories').select('allows_download').eq('id', id).maybeSingle(),
      db.from('released_stories').select('id').eq('id', id).is('moderation_hidden_at', null).maybeSingle(),
    ]);
    if (current.error || stillReleased.error) throw current.error || stillReleased.error;
    if (!current.data?.allows_download || !stillReleased.data || !(await isPublicProfileVisible(db, released.author_id)) ||
        (offline && !(await isPublicProfileVisible(db, released.author_id, null)))) {
      return unavailable();
    }

    return NextResponse.json({ id, title: released.title, author: author.data.username, chapters,
      ...(account ? {
        accountId: account.userId, rating: story.data.rating,
        warnings: story.data.content_warnings || (story.data.has_content_warnings ? 'A obra contém temas sensíveis.' : null),
      } : {}),
    }, { headers: privateHeaders });
  } catch (error) {
    console.error('Erro ao preparar download da obra:', error);
    return NextResponse.json({ error: 'Não foi possível preparar o livro.' }, { status: 500, headers: privateHeaders });
  }
}
