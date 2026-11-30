import { randomUUID } from 'node:crypto';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1Feed } from '@/lib/database/d1-feed';
import { NextResponse } from 'next/server';
import { currentViewerProfileId } from '@/lib/moderation/content-visibility';
import { createClient } from '@supabase/supabase-js';
import { visiblePosts } from '@/lib/social/posts';
import { isPublicPostVisible } from '@/lib/moderation/content-visibility';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);


/*
 * GET
 *
 * Verifica se um post está salvo
 * pelo usuário atual.
 *
 * Também pode receber:
 *
 * /api/nook-posts/save?post_id=...
 */
export async function GET(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const hash = db ? await getSessionTokenHash() : null;
    const session = db && hash ? await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash = ?')
      .bind(hash).first<{ profile_id: string }>() : null;
    const userId = db ? session?.profile_id : await currentViewerProfileId(supabase);

    if (!userId) {
      return NextResponse.json(
        {
          error: 'Não autenticado.',
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);

    if (searchParams.get('list') === '1') {
      const offset = Number(searchParams.get('offset') ?? 0);
      if (!Number.isSafeInteger(offset) || offset < 0) return NextResponse.json({ error: 'Página inválida.' }, { status: 400 });
      const headers = { 'Cache-Control': 'private, no-store' };
      if (db && hash) {
        const rows = await d1Feed(db).saved(hash, offset);
        return NextResponse.json({ posts: rows.slice(0, 30), hasMore: rows.length > 30 }, { headers });
      }
      const rows = await supabase.from('nook_saved_posts').select('post_id').eq('user_id', userId)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 30);
      if (rows.error) throw rows.error;
      const posts = await visiblePosts(rows.data.slice(0, 30).map(row => row.post_id), userId);
      const byId = new Map(posts.map(post => [post.id, { id: post.id, body: post.body?.slice(0, 300), image_url: post.image_url }]));
      return NextResponse.json({
        posts: rows.data.slice(0, 30).flatMap(row => byId.get(row.post_id) ?? []), hasMore: rows.data.length > 30,
      }, { headers });
    }

    const postId =
      searchParams.get('post_id')?.trim() || '';

    if (!postId) {
      return NextResponse.json(
        {
          error: 'ID do post não informado.',
        },
        { status: 400 }
      );
    }

    if (db && hash) {
      const saved = await d1Feed(db).savedEntry(hash, postId);
      return NextResponse.json({ saved: Boolean(saved) }, { headers: { 'Cache-Control': 'no-store, private' } });
    }

    const { data, error } = await supabase
      .from('nook_saved_posts')
      .select('id')
      .eq('user_id', userId)
      .eq('post_id', postId)
      .maybeSingle();

    if (error) {
      console.error(
        'ERRO AO VERIFICAR POST SALVO:',
        error
      );

      return NextResponse.json(
        {
          error: 'Não foi possível verificar o post salvo.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      saved: !!data,
    });
  } catch (error) {
    console.error(
      'ERRO GERAL AO VERIFICAR POST SALVO:',
      error
    );

    return NextResponse.json(
      {
        error: 'Erro interno do servidor.',
      },
      { status: 500 }
    );
  }
}

/*
 * POST
 *
 * Salva ou remove um post dos salvos.
 *
 * Funcionamento:
 *
 * primeiro clique  → salva
 * segundo clique   → remove
 */
export async function POST(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const hash = db ? await getSessionTokenHash() : null;
    const session = db && hash ? await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash = ?')
      .bind(hash).first<{ profile_id: string }>() : null;
    const userId = db ? session?.profile_id : await currentViewerProfileId(supabase);

    if (!userId) {
      return NextResponse.json(
        {
          error: 'Não autenticado.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();

    const postId =
      typeof body.post_id === 'string'
        ? body.post_id.trim()
        : '';

    if (!postId) {
      return NextResponse.json(
        {
          error: 'ID do post não informado.',
        },
        { status: 400 }
      );
    }

    if (db && hash) {
      const origin = request.headers.get('origin');
      if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: 'Origem não permitida.' }, { status: 403 });
      const result = await d1Feed(db).toggleSaved(hash, postId, randomUUID());
      if (!result) return NextResponse.json({ error: 'Post não encontrado.' }, { status: 404 });
      return NextResponse.json(result, { status: result.saved ? 201 : 200 });
    }

    /*
     * Confirma que o post existe.
     */
    const { data: post, error: postError } =
      await supabase
        .from('nook_posts')
        .select('id')
        .eq('id', postId)
        .maybeSingle();

    if (postError) {
      console.error(
        'ERRO AO BUSCAR POST PARA SALVAR:',
        postError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar o post.',
        },
        { status: 500 }
      );
    }

    if (!post || !(await isPublicPostVisible(supabase, postId))) {
      return NextResponse.json(
        {
          error: 'Post não encontrado.',
        },
        { status: 404 }
      );
    }

    /*
     * Verifica se já está salvo.
     */
    const {
      data: existingSave,
      error: existingError,
    } = await supabase
      .from('nook_saved_posts')
      .select('id')
      .eq('user_id', userId)
      .eq('post_id', postId)
      .maybeSingle();

    if (existingError) {
      console.error(
        'ERRO AO VERIFICAR SALVAMENTO:',
        existingError
      );

      return NextResponse.json(
        {
          error: 'Erro ao verificar o salvamento.',
        },
        { status: 500 }
      );
    }

    /*
     * Já salvo → remove.
     */
    if (existingSave) {
      const { error: deleteError } =
        await supabase
          .from('nook_saved_posts')
          .delete()
          .eq('id', existingSave.id);

      if (deleteError) {
        console.error(
          'ERRO AO REMOVER POST SALVO:',
          deleteError
        );

        return NextResponse.json(
          {
            error: 'Não foi possível remover o post dos salvos.',
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        saved: false,
      });
    }

    /*
     * Ainda não salvo → cria.
     */
    const { data: savedPost, error: insertError } =
      await supabase
        .from('nook_saved_posts')
        .insert({
          user_id: userId,
          post_id: postId,
        })
        .select(
          'id, user_id, post_id, created_at'
        )
        .single();

    if (insertError) {
      console.error(
        'ERRO AO SALVAR POST:',
        insertError
      );

      return NextResponse.json(
        {
          error: 'Não foi possível salvar o post.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        saved: true,
        saved_post: savedPost,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      'ERRO GERAL AO SALVAR POST:',
      error
    );

    return NextResponse.json(
      {
        error: 'Erro interno do servidor.',
      },
      { status: 500 }
    );
  }
}
