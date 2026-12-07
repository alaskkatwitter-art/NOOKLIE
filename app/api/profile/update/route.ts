import { getD1PreviewDatabase } from '@/lib/database/preview';
import { d1FollowActor } from '@/lib/database/d1-follow-http';
import { spotifyUpdate } from '@/lib/spotify/resolve';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  isProfileAvatarPosition, isProfileHeaderLayout,
  type ProfileAvatarPosition, type ProfileHeaderLayout,
} from '@/lib/profile/appearance';

const supabase = createClient(
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

export async function PATCH(request: Request) {
  try {
    const db = getD1PreviewDatabase('auth');
    const actor = db ? await d1FollowActor(db) : null;
    let userId: string | null = null;
    if (db) {
      if (!actor) return NextResponse.json({ error: 'Você precisa estar logado.' }, { status: 401 });
    } else {
      const cookieHeader = request.headers.get('cookie') || '';

      const sessionCookie = cookieHeader
        .split(';')
        .map((cookie) => cookie.trim())
        .find((cookie) =>
          cookie.startsWith('toriland_session=')
        );

      if (!sessionCookie) {
        return NextResponse.json(
          { error: 'Você precisa estar logado.' },
          { status: 401 }
        );
      }

      const sessionToken = decodeURIComponent(
        sessionCookie.substring('toriland_session='.length)
      );

      if (!sessionToken) {
        return NextResponse.json(
          { error: 'Sessão inválida.' },
          { status: 401 }
        );
      }

      const tokenHash = crypto
        .createHash('sha256')
        .update(sessionToken)
        .digest('hex');

      const { data: session, error: sessionError } =
        await supabase
          .from('auth_sessions')
          .select('user_id, expires_at')
          .eq('token_hash', tokenHash)
          .maybeSingle();

      if (
        sessionError ||
        !session ||
        new Date(session.expires_at).getTime() <= Date.now()
      ) {
        return NextResponse.json(
          { error: 'Sua sessão expirou. Entre novamente.' },
          { status: 401 }
        );
      }

      userId = session.user_id;
    }

    const body = await request.json();

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Dados do perfil inválidos.' },
        { status: 400 }
      );
    }

    const updates: {
      display_name?: string | null;
      bio?: string | null;
      pronouns?: string | null;
      theme_color?: string;
      header_layout?: ProfileHeaderLayout;
      full_height_cover?: boolean;
      avatar_position?: ProfileAvatarPosition;
    } = {};

    if (Object.prototype.hasOwnProperty.call(body, 'display_name')) {
      if (body.display_name !== null && typeof body.display_name !== 'string') {
        return NextResponse.json(
          { error: 'Nome de exibição inválido.' },
          { status: 400 }
        );
      }

      const displayName =
        typeof body.display_name === 'string'
          ? body.display_name.trim()
          : '';

      if (displayName.length > 50) {
        return NextResponse.json(
          {
            error:
              'O nome de exibição pode ter no máximo 50 caracteres.',
          },
          { status: 400 }
        );
      }

      updates.display_name = displayName || null;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'bio')) {
      if (body.bio !== null && typeof body.bio !== 'string') {
        return NextResponse.json(
          { error: 'Bio inválida.' },
          { status: 400 }
        );
      }

      const bio =
        typeof body.bio === 'string'
          ? body.bio.trim()
          : '';

      if (bio.length > 500) {
        return NextResponse.json(
          {
            error:
              'A bio pode ter no máximo 500 caracteres.',
          },
          { status: 400 }
        );
      }

      updates.bio = bio || null;
    }

    if (Object.hasOwn(body, 'pronouns')) {
      const value = typeof body.pronouns === 'string' ? body.pronouns.trim() : '';
      if ((body.pronouns !== null && typeof body.pronouns !== 'string') || value.length > 40 || /[\r\n\t]/.test(value)) {
        return NextResponse.json({ error: 'Informe pronomes em até 40 caracteres.' }, { status: 400 });
      }
      if (db) updates.pronouns = value || null;
      else if (value) return NextResponse.json({ error: 'O campo de pronomes está indisponível.' }, { status: 503 });
    }

    if (Object.prototype.hasOwnProperty.call(body, 'theme_color')) {
      if (
        typeof body.theme_color !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(body.theme_color)
      ) {
        return NextResponse.json(
          { error: 'Cor do perfil inválida.' },
          { status: 400 }
        );
      }

      updates.theme_color = body.theme_color.toLowerCase();
    }

    if (Object.hasOwn(body, 'header_layout')) {
      if (!isProfileHeaderLayout(body.header_layout)) {
        return NextResponse.json({ error: 'Estilo de cabeçalho inválido.' }, { status: 400 });
      }
      updates.header_layout = body.header_layout;
    }

    if (Object.hasOwn(body, 'full_height_cover')) {
      if (typeof body.full_height_cover !== 'boolean') {
        return NextResponse.json({ error: 'Formato de capa inválido.' }, { status: 400 });
      }
      updates.full_height_cover = body.full_height_cover;
    }

    if (Object.hasOwn(body, 'avatar_position')) {
      if (!isProfileAvatarPosition(body.avatar_position)) {
        return NextResponse.json({ error: 'Posição do avatar inválida.' }, { status: 400 });
      }
      updates.avatar_position = body.avatar_position;
    }

    if (Object.keys(updates).length === 0 && !Object.hasOwn(body, 'spotify_url')) {
      return NextResponse.json(
        { error: 'Nenhuma alteração válida foi informada.' },
        { status: 400 }
      );
    }

    if (Object.hasOwn(body, 'spotify_url')) {
      let existing;
      if (typeof body.spotify_url === 'string' && body.spotify_url.trim()) {
        if (db && actor) {
          const row = await db.prepare('SELECT spotify_link FROM profiles WHERE id=?').bind(actor.id)
            .first<{ spotify_link: string | null }>();
          existing = row?.spotify_link ? JSON.parse(row.spotify_link) : null;
        } else {
          const result = await supabase.from('profiles').select('spotify_link').eq('user_id', userId).maybeSingle();
          if (result.error) throw result.error;
          existing = result.data?.spotify_link;
        }
      }
      const music = await spotifyUpdate(body.spotify_url, existing, false, {
        title: body.spotify_title, artists: body.spotify_artists,
      });
      if (music instanceof NextResponse) return music;
      Object.assign(updates, music);
    }

    if (db && actor) {
      const entries = Object.entries(updates);
      const values = entries.map(([column, value]) =>
        typeof value === 'boolean' ? Number(value) : column === 'spotify_link' && value !== null ? JSON.stringify(value) : value);
      const profile = await db.prepare(`UPDATE profiles SET ${entries.map(([column]) => column + '=?').join(',')}
        WHERE id=(SELECT profile_id FROM d1_social_actors WHERE token_hash=?)
        RETURNING id,username,display_name,bio,pronouns,avatar_url,cover_url,theme_color,
          (SELECT bp.display_verified FROM d1_profiles_with_badges bp WHERE bp.id=profiles.id) AS verified,is_official,
          header_layout,avatar_position,spotify_link,full_height_cover`).bind(...values, actor.hash).first<{
            verified: number; is_official: number; spotify_link: string | null;
          }>();
      if (!profile) return NextResponse.json({ error: 'Não foi possível atualizar seu perfil.' }, { status: 500 });
      return NextResponse.json({ message: 'Perfil atualizado com sucesso.', user: {
        ...profile, verified: Boolean(profile.verified), is_official: Boolean(profile.is_official),
        spotify_link: profile.spotify_link ? JSON.parse(profile.spotify_link) : null,
      } });
    }

    const { data: profile, error: profileError } =
      await supabase
        .from('profiles')
        .update(updates)
        .eq('user_id', userId)
        .select(
          'id, username, display_name, bio, avatar_url, cover_url, theme_color, verified, is_official, header_layout, avatar_position, spotify_link, full_height_cover'
        )
        .single();

    if (profileError || !profile) {
      return NextResponse.json(
        {
          error: 'Não foi possível atualizar seu perfil.',
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: 'Perfil atualizado com sucesso.',
      user: profile,
    });
  } catch {
    return NextResponse.json(
      {
        error: 'Não foi possível atualizar seu perfil.',
      },
      { status: 500 }
    );
  }
}
