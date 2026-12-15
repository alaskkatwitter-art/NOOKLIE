import { checkCare, holdCare, readCareWrite } from '@/lib/nookcare/server';
import { notifyFeedMentions } from '@/lib/database/d1-mentions';
import { boundedFormData } from '@/lib/security/bounded-form-data';
import { getMediaBucket } from '@/lib/media/r2-binding';
import { imageMatchesType } from '@/lib/security/uploads';
import { canShareLegacyStory } from '@/lib/social/shareable-story';
import { uuid } from '@/lib/discovery/server';
import { randomUUID } from 'node:crypto';
import { getSessionTokenHash } from '@/lib/auth/session';
import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1Feed } from '@/lib/database/d1-feed';
import { readD1Feed } from '@/lib/database/d1-feed-read';
import { extractHashtags } from '@/lib/social/feed-links';
import { isPublishedNewsReference } from '@/lib/database/d1-news-reference';
import { sameOrigin } from '@/lib/chat/server';
import { NextResponse } from 'next/server';
import { currentViewerProfileId } from '@/lib/moderation/content-visibility';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

const ALLOWED_REACTIONS = [
  '❤️',
  '😂',
  '😭',
  '😱',
  '👀',
  '🔥',
];


/*
 * GET
 *
 * Busca os posts do Meu Nook do usuário atualmente logado.
 *
 * Além dos dados básicos do post, retorna:
 * - autor
 * - mídias
 * - reações
 * - quantidade de comentários
 */
export async function GET() {
  try {
    const db = getD1PreviewDatabase('auth');
    if (db) {
      const hash = await getSessionTokenHash();
      const actor = hash && await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?')
        .bind(hash).first<{profile_id:string}>();
      const headers = { 'Cache-Control': 'no-store, private', Vary: 'Cookie' };
      if (!actor) return NextResponse.json({error:'Não autenticado.'},{status:401,headers});
      const result = await readD1Feed(db,hash,false,'',null,5000,undefined,undefined,actor.profile_id);
      return NextResponse.json({posts:result.posts.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.created_at.localeCompare(a.created_at))},{headers});
    }
    const userId = await currentViewerProfileId(supabase);

    if (!userId) {
      return NextResponse.json(
        {
          error: 'Não autenticado.',
        },
        {
          status: 401,
        }
      );
    }

    const { data: posts, error: postsError } =
      await supabase
        .from('nook_posts')
        .select(`
          id,
          user_id,
          body,
          image_url,
          story_id,news_slug,
          pinned,
          created_at,
          updated_at,
          moderation_hidden_at
        `)
        .eq('user_id', userId)
        .is('moderation_hidden_at', null)
        .order('pinned', {
          ascending: false,
        })
        .order('created_at', {
          ascending: false,
        });

    if (postsError) {
      console.error(
        'ERRO AO BUSCAR POSTS DO NOOK:',
        postsError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar os posts.',
        },
        {
          status: 500,
        }
      );
    }

    const safePosts = posts || [];

    if (safePosts.length === 0) {
      return NextResponse.json({
        posts: [],
      });
    }

    const postIds = safePosts.map((post) => post.id);

    /*
     * Busca as mídias de todos os posts de uma vez.
     */
    const { data: media, error: mediaError } =
      await supabase
        .from('nook_post_media')
        .select(`
          id,
          post_id,
          media_url,
          media_type,
          created_at
        `)
        .in('post_id', postIds)
        .order('position').order('created_at').order('id');

    if (mediaError) {
      console.error(
        'ERRO AO BUSCAR MÍDIAS DOS POSTS:',
        mediaError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar as mídias dos posts.',
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Busca todas as reações dos posts de uma vez.
     */
    const {
      data: reactions,
      error: reactionsError,
    } = await supabase
      .from('nook_post_reactions')
      .select(`
        post_id,
        user_id,
        emoji
      `)
      .in('post_id', postIds);

    if (reactionsError) {
      console.error(
        'ERRO AO BUSCAR REAÇÕES DOS POSTS:',
        reactionsError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar as reações dos posts.',
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Busca todos os comentários dos posts apenas
     * para descobrir a quantidade.
     */
    const {
      data: comments,
      error: commentsError,
    } = await supabase
      .from('nook_comments')
      .select(`
        id,
        post_id
      `)
      .in('post_id', postIds);

    if (commentsError) {
      console.error(
        'ERRO AO BUSCAR COMENTÁRIOS DOS POSTS:',
        commentsError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar os comentários dos posts.',
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Como o GET atual só traz posts do usuário logado,
     * usamos o próprio usuário autenticado como autor.
     *
     * Isso evita uma segunda consulta desnecessária.
     */
    const { data: author, error: authorError } =
      await supabase
        .from('profiles')
        .select(`
          id,
          username,
          display_name,
          avatar_url, verified, is_official
        `)
        .eq('id', userId)
        .maybeSingle();

    if (authorError) {
      console.error(
        'ERRO AO BUSCAR AUTOR DOS POSTS:',
        authorError
      );

      return NextResponse.json(
        {
          error: 'Erro ao buscar os dados do autor.',
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Monta os dados finais de cada post.
     */
    const enrichedPosts = safePosts.map((post) => {
      const postMedia =
        media?.filter(
          (item) => item.post_id === post.id
        ) || [];

      const postReactions =
        reactions?.filter(
          (reaction) =>
            reaction.post_id === post.id
        ) || [];

      const postComments =
        comments?.filter(
          (comment) =>
            comment.post_id === post.id
        ) || [];

      const reactionCounts: Record<string, number> =
        {};

      for (const emoji of ALLOWED_REACTIONS) {
        reactionCounts[emoji] = 0;
      }

      const userReactions: string[] = [];

      for (const reaction of postReactions) {
        if (
          typeof reaction.emoji === 'string' &&
          ALLOWED_REACTIONS.includes(reaction.emoji)
        ) {
          reactionCounts[reaction.emoji] =
            (reactionCounts[reaction.emoji] || 0) + 1;
        }

        if (reaction.user_id === userId) {
          userReactions.push(reaction.emoji);
        }
      }

      return {
        ...post,

        author: author
          ? {
              id: author.id,
              username: author.username,
              display_name: author.display_name,
              verified: author.verified,
              is_official: author.is_official,
              avatar_url: author.avatar_url,
            }
          : null,

        media: postMedia,

        reaction_counts: reactionCounts,

        user_reactions: userReactions,

        comments_count: postComments.length,
      };
    });

    return NextResponse.json({
      posts: enrichedPosts,
    });
  } catch (error) {
    console.error(
      'ERRO GERAL NA API DO NOOK:',
      error
    );

    return NextResponse.json(
      {
        error: 'Erro interno do servidor.',
      },
      {
        status: 500,
      }
    );
  }
}

/*
 * POST
 *
 * Cria um novo post no Meu Nook.
 */
export async function POST(request: Request) {
  try {
    if(!sameOrigin(request)) return new NextResponse(null,{status:403});
    const db = getD1PreviewDatabase('auth');
    const hash = db ? await getSessionTokenHash() : null;
    const actor = db && hash ? await db.prepare('SELECT profile_id FROM d1_social_actors WHERE token_hash=?')
      .bind(hash).first<{profile_id:string}>() : null;
    const userId = db ? actor?.profile_id : await currentViewerProfileId(supabase);

    if (!userId) {
      return NextResponse.json(
        {
          error: 'Não autenticado.',
        },
        {
          status: 401,
        }
      );
    }

    const multipart = request.headers.get('content-type')?.startsWith('multipart/form-data');
    const form = multipart ? await boundedFormData(request,1024 * 1024 + 48 * 1024) : null;
    if (multipart && !form) return NextResponse.json({ error: 'Publicação inválida.' }, { status: 400 });
    const card = form?.get('card');
    if (form && (!(card instanceof File) || card.size > 1024 * 1024 || card.type !== 'image/png')) {
      return NextResponse.json({ error: 'A imagem do cartão precisa ser um PNG de até 1 MB.' }, { status: 400 });
    }
    const body = form ? { body: form.get('body') } : await request.json();
    const credit = typeof body.design_credit === 'string' ? body.design_credit.trim() : '';
    if (credit.length > 120) return NextResponse.json({error:'Use até 120 caracteres para o crédito da arte.'},{status:400});
    if (credit && (!db || !hash || !(await d1Feed(db).author(userId))?.verified)) {
      return NextResponse.json({error:'O campo de crédito está disponível para perfis verificados.'},{status:403});
    }
    const origin = body.origin ?? 'feed';
    if (origin !== 'feed' && origin !== 'mural') {
      return NextResponse.json({ error: 'Origem da publicação inválida.' }, { status: 400 });
    }

    const text =
      typeof body.body === 'string'
        ? body.body.trim()
        : '';

    if (form && !text) return NextResponse.json({ error: 'Escreva uma legenda para o cartão.' }, { status: 400 });
    const imageUrl =
      typeof body.image_url === 'string' &&
      body.image_url.trim()
        ? body.image_url.trim()
        : null;

    const storyId =
      typeof body.story_id === 'string' &&
      body.story_id.trim()
        ? body.story_id.trim()
        : null;

    /*
     * A criação pode ter texto, imagem legada,
     * ou ambos.
     *
     * As mídias novas de até 4 arquivos continuam
     * sendo adicionadas posteriormente pela rota
     * /api/nook-posts/media.
     */
    const newsSlug = body.news_slug ?? null;
    if ((newsSlug !== null && !await isPublishedNewsReference(db,newsSlug)) || (newsSlug && storyId)) return NextResponse.json({error:'Selecione uma matéria ou uma história válida.'},{status:400});
    if (storyId && !uuid.test(storyId)) return NextResponse.json({ error: 'História inválida.' }, { status: 400 });
    if (!text && !imageUrl && !newsSlug && !storyId) {
      return NextResponse.json(
        {
          error:
            'O post precisa ter um texto ou uma imagem.',
        },
        {
          status: 400,
        }
      );
    }

    if (text.length > 5000) {
      return NextResponse.json(
        {
          error:
            'O post pode ter no máximo 5000 caracteres.',
        },
        {
          status: 400,
        }
      );
    }

    if (db && hash) {
      const { care, response } = await checkCare(db, request, userId, 'feed', [text, credit].filter(Boolean).join('\n'), [origin, storyId, newsSlug, imageUrl]);
      if (response) return response;
      const feed = d1Feed(db);
      const tags = extractHashtags(String(text));
      const postId = randomUUID();
      let cardPath: string | null = null;
      const bucket = card instanceof File ? getMediaBucket() : undefined;
      if (card instanceof File) {
        const bytes = new Uint8Array(await card.arrayBuffer());
        const png = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
        if (bytes.length < 24 || !imageMatchesType(bytes,card.type) || png.getUint32(16) !== 880 || png.getUint32(20) !== 600) return NextResponse.json({ error: 'Imagem de cartão inválida.' }, { status: 415 });
        cardPath = `d1-feed/${userId}/${postId}.png`;
        if (!await bucket?.put('nook-media/' + cardPath,bytes,{ onlyIf:{etagDoesNotMatch:'*'}, httpMetadata:{contentType:card.type} })) {
          return NextResponse.json({ error: 'Não foi possível guardar a imagem do cartão.' }, { status: 503 });
        }
      }
      const image = cardPath ? '/api/content-media?' + new URLSearchParams({ bucket:'nook-media',path:cardPath }) : imageUrl;
      const input = { body: text, origin: origin as 'feed' | 'mural', image, story: storyId, news: newsSlug, tags, designCredit: credit || null };
      let post;
      try {
        const held = await holdCare(db, care, 'post', postId, { kind: 'post', input: { ...input, ownedMedia: cardPath ? [cardPath] : [] } });
        if (held) {
          if (!held.stored && cardPath) await bucket?.delete(['nook-media/' + cardPath]);
          return held.response;
        }
        post = await readCareWrite<Record<string, unknown>>(db, care, 'post', postId, feed.preparePublication(hash, postId, input));
      } catch (error) {
        if (cardPath) await bucket?.delete(['nook-media/' + cardPath]).catch(() => undefined);
        throw error;
      }
      if (!post && cardPath) await bucket?.delete(['nook-media/' + cardPath]);
      if (!post) return NextResponse.json({ error: 'Publicação indisponível ou história sem permissão.' }, { status: 403 });
      await notifyFeedMentions(db, hash, text, postId);
      return NextResponse.json({ post: { ...post, pinned: Boolean(post.pinned), author: await feed.author(userId),
        media: [], reaction_counts: {}, user_reactions: [], comments_count: 0 } }, { status: 201 });
    }

    if (card) return NextResponse.json({ error: 'Publicação com cartão indisponível.' }, { status: 503 });
    if (storyId && !await canShareLegacyStory(supabase, storyId, userId)) {
      return NextResponse.json({ error: 'A história escolhida está indisponível.' }, { status: 403 });
    }

    const {
      data: post,
      error: postError,
    } = await supabase
      .from('nook_posts')
      .insert({
        user_id: userId,
        publication_origin: origin,
        body: text,
        image_url: imageUrl,
        story_id: storyId,
        news_slug: newsSlug,
        pinned: false,
      })
      .select(`
        id,
        user_id,
        body,
        image_url,
        story_id,news_slug,
        pinned,
        created_at,
        updated_at
      `)
      .single();

    if (postError) {
      console.error(
        'ERRO AO CRIAR POST DO NOOK:',
        postError
      );

      return NextResponse.json(
        {
          error: 'Não foi possível criar o post.',
        },
        {
          status: 500,
        }
      );
    }

    /*
     * Retornamos também o autor para que o post
     * recém-criado possa aparecer imediatamente
     * com avatar e username.
     */
    const {
      data: author,
      error: authorError,
    } = await supabase
      .from('profiles')
      .select(`
        id,
        username,
        display_name,
        avatar_url, verified, is_official
      `)
      .eq('id', userId)
      .maybeSingle();

    if (authorError) {
      console.error(
        'ERRO AO BUSCAR AUTOR DO NOVO POST:',
        authorError
      );
    }

    return NextResponse.json(
      {
        post: {
          ...post,

          author: author
            ? {
                id: author.id,
                username: author.username,
                display_name:
                  author.display_name,
                verified: author.verified,
                is_official: author.is_official,
                avatar_url:
                  author.avatar_url,
              }
            : null,

          media: [],

          reaction_counts: {
            '❤️': 0,
            '😂': 0,
            '😭': 0,
            '😱': 0,
            '👀': 0,
            '🔥': 0,
          },

          user_reactions: [],

          comments_count: 0,
        },
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    console.error(
      'ERRO GERAL AO CRIAR POST DO NOOK:',
      error
    );

    return NextResponse.json(
      {
        error: 'Erro interno do servidor.',
      },
      {
        status: 500,
      }
    );
  }
}
