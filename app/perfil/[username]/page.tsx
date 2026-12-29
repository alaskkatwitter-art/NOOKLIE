'use client';
import { useTranslation } from '@/components/Language';

import { HeartHandshake } from 'lucide-react';
import ChristmasStoryBadge from '@/components/ChristmasStoryBadge';
import ReadingListImage from '@/components/ReadingListImage';
import { SpotifyCard } from '@/components/SpotifyLink';
import type { SpotifyLink } from '@/lib/spotify/link';
import { PostMentions } from '@/components/PostMention';
import { wallMessageLimit, type WallMessage } from '@/lib/social/wall-messages';
import FeedVideo from '@/components/FeedVideo';
import PostRevisions from '@/components/PostRevisions';
import ProfileStats from '@/components/ProfileStats';
import AnimatedProfileImage from '@/components/AnimatedProfileImage';
import type { ProfileAnimation } from '@/lib/profile/animation';
import ProfileBanner from '@/components/ProfileBanner';
import { ProfileWinterFrame, ProfileWinterSnow } from '@/components/ProfileWinter';
import { useWinterProfileSeason } from '@/lib/profile/use-winter-season';
import { profileWinterEnabled } from '@/lib/profile/winter';
import NookPostComposer from '@/components/NookPostComposer';
import Link from 'next/link';
import { fetchProfileResource } from '@/lib/profile/client-fetch';
import { useCoverPalette } from '@/lib/profile/use-cover-palette';
import { parseProfileTheme, profileThemeVariables, type ProfileTheme } from '@/lib/profile/themes';
import type { ProfileAvatarPosition, ProfileHeaderLayout } from '@/lib/profile/appearance';
import Republicados from '@/components/Republicados';
import {contentMediaUrl} from '@/lib/security/content-media';
import MuralActions from '@/components/MuralActions';
import {Pin,BookOpen,MessageCircle,Image as ImageIcon,Layers,Info,FileText,Repeat2} from 'lucide-react';
import MessageProfileButton from '@/components/MessageProfileButton';
import LinkedNewsCard from '@/components/LinkedNewsCard';
import LinkedStoryCard from '@/components/LinkedStoryCard';


import {
  type CSSProperties,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  useParams,
  useRouter,
} from 'next/navigation';
import AccountBadge, { type AccountBadgeFlags } from '@/components/AccountBadge';
import ProfileActions from '@/components/ProfileActions';

type User = {
  spotify_link?: SpotifyLink | null;
  pinned_story_id?: string | null;
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  pronouns?: string | null;
  avatar_url: string | null;
  collection_frame?: boolean;
  winter_profile?: boolean;
  collection_background?: boolean;
  cover_url: string | null;
  avatar_animation?: ProfileAnimation | null;
  cover_animation?: ProfileAnimation | null;
  header_layout?: ProfileHeaderLayout;
  avatar_position?: ProfileAvatarPosition;
  verified?: boolean;
  is_official?: boolean;
  official_team_profile?: boolean;
  donation_supporter?: boolean;
  mood?: string | null;
  full_height_cover?: boolean | number;
  staff_group?: AccountBadgeFlags['staff_group'];
  staff_badges?: { title: string; description: string }[];
};

type Story = {
  badges?: import('@/lib/discovery/christmas-badge').StoryBadges;
  cover_orientation?: string;
  story_kind?: 'original' | 'fanfic' | '';
  id: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  status: string | null;
  rating: string | null;
  created_at: string;
  updated_at: string;

  main_fandom?: string | null;
  fandom?: string | null;
  fandom_name?: string | null;
};

type PostMedia = {
  id: string;
  post_id: string;
  media_url: string;
  media_type: 'image' | 'gif' | 'video';
  created_at?: string;
};

type NookPost = {
  has_revisions?: number | boolean;
  id: string;
  user_id: string;
  body: string;
  image_url: string | null;
  story_id: string | null;
  news_slug?: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  media?: PostMedia[];
};

type ReadingListItem = {
  id: string;
  list_id: string;
  story_id: string;
  added_at: string;
  story: Story | null;
};

type ReadingList = {
  image_url: string | null;
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  is_public: boolean;
  created_at: string;
  items: ReadingListItem[];
};

type FicClub = {
  id: string;
  story_id: string;
  creator_id: string;
  name: string;
  description: string | null;
  created_at: string;
  member_count: number;
  story: Story | null;
};

type ProfileResponse = {
 restricted?:boolean;
 is_self?: boolean;
  user?: User;
  theme?: ProfileTheme | null;
  stories?: Story[];
  posts?: NookPost[];
  wall_messages?: WallMessage[];
  can_write_wall?: boolean;
  reading_lists?: ReadingList[];
  fic_clubs?: FicClub[];
  error?: string;
};

type FollowResponse = {
 requested?:boolean;
  followers_count?: number;
  following_count?: number;
  is_following?: boolean;
  follows_you?: boolean;
  is_self?: boolean;
  following?: boolean;
  error?: string;
};

type Tab =
  | 'stories'
  | 'nook'
  | 'lists'
  | 'reposts'
  | 'about';

const TAB_ORDER: Tab[] = ['stories', 'nook', 'lists', 'reposts', 'about'];

function formatDate(
  value: string
) {
  try {
    return new Date(
      value
    ).toLocaleDateString(
      'pt-BR',
      {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }
    );
  } catch {
    return '';
  }
}

function getDisplayName(
  user: Pick<User, 'display_name' | 'username'>
) {
  return (
    user.display_name?.trim() ||
    user.username
  );
}

function getFandom(
  story: Story
) {
  return (
    story.main_fandom?.trim() ||
    story.fandom?.trim() ||
    story.fandom_name?.trim() ||
    ''
  );
}

function isOngoing(
  status: string | null
) {
  if (!status) {
    return false;
  }

  const normalized =
    status
      .trim()
      .toLowerCase();

  return (
    normalized.includes(
      'andamento'
    ) ||
    normalized.includes(
      'ongoing'
    )
  );
}

function StoryCard({
  story,
  onOpen,
}: {
  story: Story;
  onOpen: () => void;
}) {
  const t = useTranslation();
  const fandom =
    getFandom(story);

  const ongoing =
    isOngoing(
      story.status
    );

  return (
    <button
      type="button"
      onClick={onOpen}
      className="profile-story-card profile-themed-surface group w-full overflow-hidden rounded-lg border border-white/10 bg-[#151015] text-left transition hover:border-ui-accent/30 hover:bg-[#181218]"
    >
      <div className="flex gap-4 p-4 sm:p-5">
        <div data-cover-orientation={story.cover_orientation} className="profile-story-cover relative h-28 w-20 shrink-0 overflow-hidden rounded bg-[#211a21] sm:h-32 sm:w-24">
          {story.cover_url ? (
            <img
              src={
                contentMediaUrl(story.cover_url)
              }
              alt=""
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-3xl text-white/20">
              {t("Livro")}
            </div>
          )}
          <ChristmasStoryBadge storyId={story.id} badges={story.badges} />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="profile-themed-text text-base font-black text-white sm:text-lg">
            {story.title}
          </h3>

          {(story.badges?.christmas || story.badges?.secretSanta) && <div className="mt-2 flex flex-wrap gap-2 text-xs font-semibold">
            {story.badges.christmas && <span className="inline-flex items-center gap-1"><img src="/selo-natal-participante.svg" alt="" width="24" height="24" />Natal entre Histórias</span>}
            {story.badges.secretSanta && <span className="inline-flex items-center gap-1"><img src="/selo-amigo-oculto-sem-sombra.svg" alt="" width="24" height="21" />Amigo Oculto</span>}
          </div>}
          {story.description && (
            <p className="profile-themed-text mt-2 line-clamp-3 text-sm leading-6 text-white/45">
              {
                story.description
              }
            </p>
          )}

          <div className="profile-themed-text mt-4 space-y-2 text-xs text-white/40">
            {fandom && (
              <p>
                <span className="profile-themed-text font-bold text-white/60">
                  Fandom:
                </span>{' '}
                {fandom}
              </p>
            )}

            {story.rating && (
              <p>
                <span className="profile-themed-text font-bold text-white/60">
                  {t("Classificação:")}
                </span>{' '}
                {story.rating}
              </p>
            )}

            <p>
              <span className="profile-themed-text font-bold text-white/60">
                {t("Atualizada:")}
              </span>{' '}
              {formatDate(
                story.updated_at ||
                  story.created_at
              )}
            </p>
          </div>

          {story.status && (
            <div className="mt-4">
              {ongoing ? (
                <span className="inline-flex rounded-full bg-gradient-to-r from-ui-action via-ui-action to-[#b77cff] px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-ui-on-action shadow-[0_0_20px_rgba(255,120,185,0.35)]">
                  {story.status}
                </span>
              ) : (
                <span className="inline-flex rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-white/55">
                  {story.status}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </button>
  );
}

function EmptyState({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="profile-themed-surface rounded-3xl border border-white/10 bg-[#151015] px-6 py-14 text-center">
      <div className="text-4xl">
        {icon}
      </div>

      <h2 className="mt-4 text-lg font-black">
        {title}
      </h2>

      <p className="mt-2 text-sm text-white/40">
        {description}
      </p>
    </div>
  );
}

export default function PublicProfilePage() {
  const t = useTranslation();
  const params =
    useParams();

  const router =
    useRouter();
  const winterSeason = useWinterProfileSeason();

  const usernameParam =
    params?.username;

  const username =
    typeof usernameParam ===
    'string'
      ? usernameParam
      : Array.isArray(
            usernameParam
          )
        ? usernameParam[0]
        : undefined;

  const [followsYou, setFollowsYou] = useState(false);
  const [followError, setFollowError] = useState('');
  const [restricted,setRestricted]=useState(false);
  const [requested,setRequested]=useState(false);
  const [user, setUser] =
    useState<User | null>(
      null
    );
  const coverColors = useCoverPalette(user?.cover_url);
  const [theme, setTheme] = useState<ProfileTheme | null>(null);

  const [storyFilter, setStoryFilter] = useState<'' | 'original' | 'fanfic' | 'badges'>('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [stories, setStories] =
    useState<Story[]>([]);

  const [composerOpen, setComposerOpen] = useState(false);
  const [posts, setPosts] =
    useState<NookPost[]>([]);
  const [highlightedMessage, setHighlightedMessage] = useState('');
  const [wallMessages, setWallMessages] = useState<WallMessage[]>([]);
  const [canWriteWall, setCanWriteWall] = useState(false);
  const [wallDraft, setWallDraft] = useState('');
  const [wallBusy, setWallBusy] = useState(false);
  const [wallError, setWallError] = useState('');
  const wallRequest = useRef<AbortController | null>(null);
  const wallEntries = [
    ...posts.map(post => ({ ...post, visitor: false as const, author: null })),
    ...wallMessages.map(message => ({
      ...message, visitor: true as const, story_id: null, news_slug: null, image_url: null, media: [],
    })),
  ].sort((a, b) => Number(b.pinned) - Number(a.pinned) ||
    Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id));

  const [
    readingLists,
    setReadingLists,
  ] = useState<ReadingList[]>(
    []
  );

  const [
    ficClubs,
    setFicClubs,
  ] = useState<FicClub[]>(
    []
  );

  const [
    activeTab,
    setActiveTab,
  ] = useState<Tab>(
    'nook'
  );

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');
  const [retryable, setRetryable] = useState(false);
  const [revision, setRevision] = useState(0);

  const [
    followersCount,
    setFollowersCount,
  ] = useState(0);

  const [
    followingCount,
    setFollowingCount,
  ] = useState(0);

  const [
    isFollowing,
    setIsFollowing,
  ] = useState(false);

  const [visiblePostCount, setVisiblePostCount] = useState(12);
  const [isSelf, setIsSelf] =
    useState(false);

  const [
    followLoading,
    setFollowLoading,
  ] = useState(false);

  const tabTouch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!username) {
      setLoading(false);
      setError(
        'Perfil não encontrado.'
      );
      return;
    }

    const safeUsername =
      username;

    const controller = new AbortController();
    setVisiblePostCount(Math.max(12, Number(window.history.state?.nookWallCount) || 12));
    const query = new URLSearchParams(window.location.search);
    setHighlightedMessage(query.get('mural') || '');
    setActiveTab(TAB_ORDER.find(tab => tab === query.get('aba')) ?? 'nook');
    setWallDraft('');
    setWallError('');
    setWallBusy(false);
    setCanWriteWall(false);
    setWallMessages([]);
    setFollowersCount(0);
    setFollowingCount(0);
    setIsFollowing(false);
    setFollowsYou(false);
    setFollowError('');
    setRequested(false);
    setFollowLoading(true);

    async function loadProfile() {
      setLoading(true);
      setError('');
      setRetryable(false);

      try {
        const encodedUsername =
          encodeURIComponent(
            safeUsername
          );

        const response = await fetchProfileResource(
          `/api/public-profile/${encodedUsername}`,
          controller.signal,
        );
        const data: ProfileResponse | null = await response.json().catch(() => null);
        if (controller.signal.aborted) return;

        if (!response.ok) {
          setRetryable(response.status >= 500 || response.status === 429);
          setError(data?.error || (response.status === 404 ? 'Perfil não encontrado.' : 'Não foi possível carregar este perfil.'));
          return;
        }

        if (!data?.user) {
          setError(
            'Perfil não encontrado.'
          );
          return;
        }

        setUser(data.user);
        setIsSelf(Boolean(data.is_self));
        setRestricted(Boolean(data.restricted));
        setWallMessages(data.wall_messages || []);
        setCanWriteWall(Boolean(data.can_write_wall));
        setTheme(data.restricted ? null : parseProfileTheme(data.theme));

        setStories(
          Array.isArray(
            data.stories
          )
            ? data.stories
            : []
        );

        setPosts(
          Array.isArray(
            data.posts
          )
            ? data.posts
            : []
        );

        setReadingLists(
          Array.isArray(
            data.reading_lists
          )
            ? data.reading_lists
            : []
        );

        setFicClubs(
          Array.isArray(
            data.fic_clubs
          )
            ? data.fic_clubs
            : []
        );

        setLoading(false);

        try {
          const followResponse =
            await fetch(
              `/api/follows?user_id=${encodeURIComponent(
                data.user.id
              )}`,
              {
                cache: 'no-store',
                signal: controller.signal,
              }
            );

          const followData: FollowResponse =
            await followResponse.json();

          if (followResponse.ok && !controller.signal.aborted) {
            setFollowersCount(
              followData.followers_count ??
                0
            );

            setFollowingCount(
              followData.following_count ??
                0
            );

            setRequested(Boolean(followData.requested));
            setFollowsYou(Boolean(followData.follows_you));
            setIsFollowing(
              !!followData.is_following
            );

            setIsSelf(
              !!followData.is_self
            );
          }
        } catch (
          followError
        ) {
          if (controller.signal.aborted) return;
          console.error(
            'Erro ao carregar seguidores:',
            followError
          );
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error(
          'Erro ao carregar perfil público:',
          err
        );

        setRetryable(true);
        setError(
          'Não foi possível carregar este perfil.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setFollowLoading(false);
        }
      }
    }

    void loadProfile();
    return () => {
      controller.abort();
      wallRequest.current?.abort();
    };
  }, [username, revision]);

  async function updateWall(
    action: { type: 'publish' } | { type: 'pin'; id: string; pinned: boolean; visitor: boolean },
  ) {
    if (!user || wallBusy) return;
    const controller = new AbortController();
    wallRequest.current = controller;
    const ownPost = action.type !== 'publish' && !action.visitor;
    const url = ownPost ? '/api/nook-posts/' + encodeURIComponent(action.id) : '/api/profile/mural';
    const method = action.type === 'publish' ? 'POST' : 'PATCH';
    const body = action.type === 'publish' ? { profile_id: user.id, body: wallDraft.trim() }
      : { id: action.id, pinned: action.pinned };
    setWallBusy(true);
    setWallError('');
    try {
      const response = await fetch(url, {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Não foi possível atualizar o mural.');
      if (controller.signal.aborted) return;
      if (action.type === 'publish') {
        setWallMessages(current => [data.message as WallMessage, ...current]);
        setWallDraft('');
      } else if (action.visitor) {
        setWallMessages(current => current.map(message =>
          message.id === action.id ? { ...message, pinned: action.pinned } : message));
      } else {
        setPosts(current => current.map(post =>
          post.id === action.id ? { ...post, pinned: Boolean(data.post.pinned) } : post));
      }
    } catch (error) {
      if (!controller.signal.aborted) setWallError(error instanceof Error ? error.message : 'Não foi possível atualizar o mural.');
    } finally {
      if (!controller.signal.aborted) setWallBusy(false);
    }
  }

  async function handleFollow() {
    if (
      !user ||
      isSelf ||
      followLoading
    ) {
      return;
    }

    setFollowLoading(true);
    setFollowError('');

    try {
      const method =
        (isFollowing||requested)
          ? 'DELETE'
          : 'POST';

      const response =
        await fetch(
          '/api/follows',
          {
            method,
            headers: {
              'Content-Type':
                'application/json',
            },
            body: JSON.stringify(
              {
                following_id:
                  user.id,
              }
            ),
          }
        );

      if (response.status === 401) {
        router.push('/login');
        return;
      }
      const data: FollowResponse = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível atualizar o follow.'
        );
      }

      setRequested(Boolean(data.requested));
      setIsFollowing(
        data.following ??
          !isFollowing
      );

      setFollowersCount(count => data.followers_count ??
        Math.max(0, count + Number(Boolean(data.following)) - Number(isFollowing)));

      setFollowingCount(
        data.following_count ??
          followingCount
      );
    } catch (err) {
      console.error(
        'Erro ao atualizar follow:',
        err
      );

      setFollowError(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar o follow.'
      );
    } finally {
      setFollowLoading(
        false
      );
    }
  }

  function switchTab(tab: Tab) {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    if (tab === 'nook') url.searchParams.delete('aba');
    else url.searchParams.set('aba', tab);
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }

  function startTabSwipe(event: React.TouchEvent) {
    const touch = event.touches.length === 1 ? event.touches[0] : null;
    tabTouch.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function trackTabSwipe(event: React.TouchEvent) {
    const start = tabTouch.current;
    const touch = event.touches.length === 1 ? event.touches[0] : null;
    if (!start || !touch) {
      tabTouch.current = null;
      return;
    }
    const horizontal = Math.abs(touch.clientX - start.x);
    const vertical = Math.abs(touch.clientY - start.y);
    if (vertical > 12 && vertical >= horizontal) tabTouch.current = null;
  }

  function finishTabSwipe(event: React.TouchEvent) {
    const start = tabTouch.current;
    tabTouch.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch || event.touches.length) return;
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    if (Math.abs(x) < 72 || Math.abs(x) < Math.abs(y) * 2) return;
    const next = TAB_ORDER[TAB_ORDER.indexOf(activeTab) + (x < 0 ? 1 : -1)];
    if (next) switchTab(next);
  }

  const filteredStories = stories.filter(story => storyFilter === 'badges'
    ? story.badges?.christmas || story.badges?.secretSanta
    : !storyFilter || story.story_kind === storyFilter);

  if (loading) {
    return (
      <main data-social-page="profile" data-scroll-pending className="min-h-screen bg-[#0d0a0d] text-white">
        <div className="mx-auto w-full max-w-5xl px-4 py-8">
          <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#151015]">
            <div className="h-48 animate-pulse bg-white/5" />

            <div className="px-6 pb-7">
              <div className="-mt-14 h-28 w-28 animate-pulse rounded-full border-4 border-[#151015] bg-white/10" />

              <div className="mt-5 h-7 w-48 animate-pulse rounded bg-white/10" />

              <div className="mt-3 h-4 w-32 animate-pulse rounded bg-white/5" />

              <div className="mt-5 h-16 max-w-xl animate-pulse rounded bg-white/5" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  async function pinStory(storyId: string | null) {
    setPinBusy(true);
    setPinError('');
    try {
      const response = await fetch('/api/profile/pinned-story', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ story_id: storyId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível atualizar o destaque.');
      setUser(current => current ? { ...current, pinned_story_id: result.pinned_story_id } : current);
    } catch (error) {
      setPinError(error instanceof Error ? error.message : 'Não foi possível atualizar o destaque.');
    } finally {
      setPinBusy(false);
    }
  }

  if (error || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0d0a0d] px-5 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#151015] p-8 text-center">
          <div className="text-5xl">
            {t("Livro")}
          </div>

          <h1 className="mt-5 text-2xl font-black">
            {retryable ? 'Perfil temporariamente indisponível' : 'Perfil não encontrado'}
          </h1>

          <p className="mt-3 text-sm leading-6 text-white/50">
            {error ||
              'Este usuário não existe ou o perfil não está disponível.'}
          </p>
          {retryable && <button type="button" className="editorial-action mt-4" onClick={() => {
            setLoading(true);
            setRevision(value => value + 1);
          }}>{t("Tentar novamente")}</button>}
        </div>
      </main>
    );
  }

  const showWinter = !restricted && profileWinterEnabled(user.id, user.winter_profile, winterSeason);

  return (
    <main data-social-page="profile" data-profile-theme={theme ? '' : undefined}
      style={{ ...(theme ? profileThemeVariables(theme) : {}), ...coverColors } as CSSProperties}
      className="profile-reference min-h-screen text-white">
      <div className="profile-reference-inner mx-auto w-full max-w-5xl">

        {/* PERFIL */}

        <section
          className="profile-reference-header"
          data-profile-layout={user.header_layout ?? 'classic'}
          data-full-height-cover={user.full_height_cover && user.cover_url ? '' : undefined}
          data-collection-background={user.collection_background || undefined}
          data-avatar-position={user.avatar_position ?? 'left'}
        >
          <ProfileBanner cover={user.cover_url} animation={user.cover_animation}>
            {showWinter && <ProfileWinterSnow />}
          </ProfileBanner>

          <div className="profile-header-details relative px-5 pb-5 sm:px-8">
            <div className="profile-header-row--visitor -mt-14 flex items-end justify-between gap-2 sm:gap-4">
              <div className="profile-header-avatar shrink-0" data-winter-avatar={showWinter ? '' : undefined} data-collection-frame={(!showWinter && user.collection_frame) || undefined}>
                {user.avatar_animation ? (
                  <AnimatedProfileImage poster={user.avatar_url} animation={user.avatar_animation} kind="avatar" alt={getDisplayName(user)}
                    className="size-24 rounded-full border-4 border-[#151015] bg-[#211a21] shadow-xl sm:size-32" />
                ) : user.avatar_url ? (
                  <img
                    src={
                      contentMediaUrl(user.avatar_url)
                    }
                    alt={getDisplayName(
                      user
                    )}
                    className="size-24 rounded-full border-4 border-[#151015] bg-[#211a21] object-cover shadow-xl sm:size-32"
                  />
                ) : (
                  <div className="flex size-24 items-center justify-center rounded-full border-4 border-[#151015] bg-[#211a21] text-4xl font-black text-white/40 shadow-xl sm:size-32">
                    {getDisplayName(
                      user
                    )
                      .charAt(0)
                      .toUpperCase()}
                  </div>
                )}
                {showWinter && <ProfileWinterFrame />}
              </div>

              {!isSelf && (
                <div className="mb-2 flex flex-wrap items-center gap-2"><MessageProfileButton profileId={user.id}/><button
                  type="button"
                  aria-pressed={isFollowing}
                  aria-busy={followLoading}
                  onClick={
                    handleFollow
                  }
                  disabled={
                    followLoading
                  }
                  className={`profile-follow-button rounded-full border px-4 font-bold transition disabled:opacity-70 ${
                    isFollowing
                      ? 'profile-follow-active'
                      : 'profile-themed-action profile-follow-primary'
                  }`}
                >
                  {isFollowing ? t('Já segue') : requested ? t('Solicitado') : followsYou ? t('Seguir de volta') : t('Seguir')}
                </button></div>
              )}

              {isSelf && (
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      '/configuracoes/perfil'
                    )
                  }
                  className="mb-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"
                >
                  {t("Editar perfil")}
                </button>
              )}
            </div>

            <div className="profile-identity mt-5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
                  {getDisplayName(
                    user
                  )}
                </h1>

                <AccountBadge account={user} size="normal" />
                {user.donation_supporter && <span className="inline-flex items-center gap-1 rounded-full border border-current px-2 py-1 text-xs font-semibold text-ui-accent">
                  <HeartHandshake size={14} aria-hidden="true" /> {t("Apoiador do Nooklie")}
                </span>}
                {!user.staff_group && !!user.staff_badges?.length && (
                  <span title="Integrante oficial da equipe" aria-label="Integrante oficial da equipe" className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ui-action text-xs font-black text-ui-on-action">✦</span>
                )}
              </div>

              <p className="profile-username profile-themed-text mt-1 text-sm font-semibold text-white/70">
                @{user.username}
                {user.pronouns && <span className="ml-2 break-words font-normal">{user.pronouns}</span>}
              </p>
              {user.official_team_profile && (
                <p className="mt-1 text-xs font-bold text-ui-accent">{t("Equipe oficial do Nooklie")}</p>
              )}
              {!restricted && user.bio && <p className="profile-themed-text mt-2 whitespace-pre-wrap break-words text-sm leading-6">{user.bio}</p>}
              {followError && <p role="alert" className="profile-themed-text mt-2 text-sm">{followError}</p>}
              {user.staff_badges?.map((badge, index) => (
                <p key={`${badge.title}-${index}`} className="mt-1 text-xs font-medium text-ui-accent">
                  <span className="font-bold">{badge.title}</span>
                  <span className="text-white/45"> · {badge.description}</span>
                </p>
              ))}



            </div>
            {(!restricted && (user.spotify_link || user.mood) || isSelf) && <div className="profile-header-extras">
              {!restricted && <SpotifyCard value={user.spotify_link} label="Música do perfil" />}
              {!restricted && user.mood && <p className="mt-2 break-words text-sm text-ui-accent"><strong>Mood</strong> · {user.mood}</p>}
              {isSelf && <Link href="/configuracoes#idade-e-mood" className="inline-flex min-h-10 items-center text-xs font-semibold text-ui-accent">
                {user.mood ? 'Editar mood' : 'Adicionar mood'}
              </Link>}
            </div>}
            {!restricted && <ProfileStats profileId={user.id} stories={stories.length} posts={posts.length} onViewPosts={() => switchTab('nook')} counts={{followers_count:followersCount,following_count:followingCount}}/>}
            {!isSelf&&<div className="profile-header-extras mt-4 flex items-center justify-end gap-2"><ProfileActions profileId={user.id} username={user.username}/></div>}
          </div>
        </section>
        {restricted && <div className="mt-6 space-y-3 rounded-3xl border border-ui-accent/20 bg-ui-accent/5 p-6 text-sm text-white/70">
          <p role="status">{t("O conteúdo deste perfil está restrito.")}</p>
          <Link className="discovery-secondary" href={'/perfil/' + encodeURIComponent(user.username) + '/acoes?acao=block&id=' + encodeURIComponent(user.id)}>
            {t("Gerenciar bloqueio")}
          </Link>
        </div>}
        {!restricted && <>
        {/* ABAS */}

        <div className="profile-reference-tabs touch-pan-y" onTouchStart={startTabSwipe}
          onTouchMove={trackTabSwipe} onTouchEnd={finishTabSwipe} onTouchCancel={() => { tabTouch.current = null; }}>
          <div role="group" aria-label="Seções do perfil">
            {TAB_ORDER.map(
              (tab) => {
                const labels: Record<
                  Tab,
                  string
                > = {
                  stories:
                    'Obras',
                  nook: 'Mural',
                  lists:
                    'Listas',
                  reposts: 'Republicados',
                  about: 'Sobre',
                };

                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() =>
                      switchTab(
                        tab
                      )
                    }
                    aria-pressed={activeTab === tab}
                    className={`rounded-xl px-2 py-3 text-[10px] font-black uppercase tracking-wide transition sm:px-4 sm:text-xs ${
                      activeTab ===
                      tab
                        ? 'profile-themed-action bg-white text-black'
                        : 'profile-themed-text text-white/45 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {tab === 'nook' ? <FileText size={21}/> : tab === 'stories' ? <BookOpen size={21}/> : tab === 'lists' ? <Layers size={21}/> : tab === 'reposts' ? <Repeat2 size={21}/> : <Info size={21}/>}
                    <span>{t(labels[tab])}</span>
                  </button>
                );
              }
            )}
          </div>
        </div>

        <div className="mt-5 overflow-clip">
          <div>
            {/* HISTÓRIAS */}

            {activeTab === 'stories' && (<section className="profile-tab-panel w-full shrink-0 px-0.5">
              <div className="mx-auto mb-5 flex w-full max-w-2xl flex-wrap gap-2" role="group" aria-label="Filtrar obras no perfil">
                {([['', 'Todas'], ['original', 'Originais'], ['fanfic', 'Fanfics'], ['badges', 'Histórias com selos']] as const).map(([kind, label]) => (
                  <button type="button" key={kind} aria-pressed={storyFilter === kind} onClick={() => setStoryFilter(kind)} className="min-h-11 rounded-full border border-ui-accent/20 px-4 text-sm font-semibold text-ui-accent aria-pressed:bg-ui-action aria-pressed:text-ui-on-action">{t(label)}</button>
                ))}
              </div>
              {pinError && <p role="alert" className="mx-auto mb-4 max-w-2xl text-sm text-rose-200">{pinError}</p>}
              {!filteredStories.length ? (
                <EmptyState
                  icon={<BookOpen size={28}/>}
                  title={storyFilter === 'badges' ? "Nenhuma história com selo ainda" : "Nenhuma história ainda"}
                  description={storyFilter === 'badges' ? "As obras deste perfil que receberem selos aparecerão aqui." : storyFilter ? "Nenhuma obra desse tipo foi encontrada neste perfil." : `${getDisplayName(user)} ainda não publicou nenhuma história.`}
                />
              ) : (
                <div className="mx-auto w-full max-w-2xl space-y-4">
                  {filteredStories.sort(
                    (a, b) => Number(b.id === user.pinned_story_id) - Number(a.id === user.pinned_story_id)
                  ).map(story => (
                    <div key={story.id}>
                      {story.id === user.pinned_story_id && <p className="mb-2 text-sm font-semibold text-ui-accent">{t("Obra em destaque")}</p>}
                      <StoryCard
                        key={
                          story.id
                        }
                        story={
                          story
                        }
                        onOpen={() =>
                          router.push(
                            `/historia/${story.id}`
                          )
                        }
                      />
                      {isSelf && <button type="button" disabled={pinBusy} className="mt-2 min-h-11 rounded-full border border-ui-accent/25 px-4 text-sm font-semibold text-ui-accent disabled:opacity-50" onClick={() => void pinStory(story.id === user.pinned_story_id ? null : story.id)}>{story.id === user.pinned_story_id ? 'Remover destaque' : 'Destacar no perfil'}</button>}
                    </div>
                  ))}
                </div>
              )}
            </section>)}

            {/* MURAL */}

            <section hidden={activeTab !== 'nook'} className="profile-wall profile-tab-panel w-full shrink-0 px-0.5" aria-label={t("Mural")}>
              {isSelf && (
                <button type="button" className="profile-wall-compose" onClick={() => setComposerOpen(true)}>
                  <span className="profile-wall-compose-avatar" aria-hidden="true">
                    {user.avatar_url
                      ? <img src={contentMediaUrl(user.avatar_url)} alt="" />
                      : getDisplayName(user).charAt(0).toUpperCase()}
                  </span>
                  <span>{t("Publique alguma coisa no seu mural…")}</span>
                </button>
              )}
              {canWriteWall && <form className="profile-themed-surface mx-auto mb-4 max-w-2xl space-y-3 rounded-3xl border border-white/10 p-4"
                onSubmit={event => { event.preventDefault(); void updateWall({ type: 'publish' }); }}>
                <label htmlFor="visitor-wall-message" className="profile-themed-text block text-sm font-bold">
                  {t("Escrever no mural de")} {getDisplayName(user)}
                </label>
                <textarea id="visitor-wall-message" rows={2} maxLength={wallMessageLimit} value={wallDraft}
                  disabled={wallBusy} onChange={event => setWallDraft(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-black/20 p-3 text-sm text-white"
                  placeholder="Deixe uma mensagem…" required />
                <button type="submit" disabled={wallBusy || !wallDraft.trim()} className="library-filter min-h-11 disabled:opacity-50">
                  {t("Publicar mensagem")}
                </button>
              </form>}
              {wallError && <p role="alert" className="mx-auto mb-4 max-w-2xl text-sm text-ui-accent">{wallError}</p>}
              {wallEntries.length === 0 ? (
                <EmptyState
                  icon={<BookOpen size={28}/>}
                  title="Nenhuma publicação ainda"
                  description="As publicações e mensagens aparecem aqui."
                />
              ) : (
                <div className="mx-auto w-full max-w-2xl space-y-4">
                  {wallEntries.filter((post, index) => index < visiblePostCount || post.id === highlightedMessage).map(post => {
                    const author = post.author ?? user;
                    const detailHref = '/feed?post=' + encodeURIComponent(post.id);
                    return (
                      <article
                        key={
                          post.id
                        }
                        className="profile-themed-surface cursor-pointer overflow-hidden rounded-3xl border border-white/10 bg-[#151015]"
                        onClick={event => {
                          if (event.defaultPrevented || !(event.target instanceof Element) ||
                              event.target.closest('a, button, input, textarea, label, select, video, [role="button"], [data-mural-actions]') ||
                              window.getSelection()?.toString()) return;
                          if (post.visitor) setHighlightedMessage(post.id);
                          else router.push(detailHref);
                        }}
                      >
                        <div className="p-5 sm:p-6">
                          <div className="flex items-center gap-3">
                            {author.avatar_url ? (
                              <img
                                src={
                                  contentMediaUrl(author.avatar_url)
                                }
                                alt=""
                                className="h-11 w-11 rounded-full object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#241c24] font-black text-white/40">
                                {getDisplayName(
                                  author
                                )
                                  .charAt(
                                    0
                                  )
                                  .toUpperCase()}
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <p className="profile-themed-text truncate text-sm font-black text-white">
                                {post.visitor ? <Link href={'/perfil/' + encodeURIComponent(author.username)}>
                                  {getDisplayName(author)}
                                </Link> : getDisplayName(author)}<AccountBadge account={author} />
                              </p>

                              <p className="profile-themed-text text-xs text-white/35">
                                @
                                {
                                  author.username
                                }
                                {' · '}
                                {formatDate(
                                  post.created_at
                                )}
                              </p>
                            </div>

                            {post.pinned && <span title="Publicação fixada" className="text-ui-accent">
                              <Pin size={15} aria-label="Publicação fixada" />
                            </span>}
                          </div>

                          {!post.visitor && (Boolean(post.has_revisions) || isSelf) && <PostRevisions
                            postId={post.id} body={post.body} canEdit={isSelf} edited={Boolean(post.has_revisions)}
                            onSaved={body => setPosts(current => current.map(item => item.id === post.id ? { ...item, body, has_revisions: true } : item))} />}
                          {post.story_id && <LinkedStoryCard storyId={post.story_id}/>}<LinkedNewsCard slug={post.news_slug}/>{post.body && (
                            <p className="profile-themed-text mt-5 whitespace-pre-wrap text-sm leading-7 text-white/75">
                              <PostMentions text={post.body} />
                            </p>
                          )}

                          {post.image_url && (
                            <div className="mt-5 overflow-hidden rounded-2xl border border-white/10">
                              <img
                                src={
                                  contentMediaUrl(post.image_url)
                                }
                                alt=""
                                className="nook-post-image"
                              />
                            </div>
                          )}

                          {post.media &&
                            post.media.length >
                              0 && (
                              <div
                                className={`mt-5 grid gap-2 ${
                                  post.media
                                    .length ===
                                  1
                                    ? 'grid-cols-1'
                                    : 'grid-cols-2'
                                }`}
                              >
                                {post.media
                                  .slice(
                                    0,
                                    4
                                  )
                                  .map(
                                    (
                                      media
                                    ) => media.media_type === 'video' ? <FeedVideo key={media.id} id={media.id} /> : (
                                      <div
                                        key={
                                          media.id
                                        }
                                        className="min-w-0"
                                      >
                                        <img
                                          src={
                                            contentMediaUrl(media.media_url)
                                          }
                                          alt=""
                                          className="max-h-[340px] w-full object-contain"
                                        />
                                      </div>
                                    )
                                  )}
                              </div>
                            )}
                          {isSelf && <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button type="button" disabled={wallBusy}
                              className="min-h-11 rounded-full border border-ui-accent/25 px-3 text-xs font-semibold text-ui-accent disabled:opacity-50"
                              onClick={() => void updateWall({ type: 'pin', id: post.id, pinned: !post.pinned, visitor: post.visitor })}>
                              {post.pinned ? 'Desafixar do mural' : 'Fixar no mural'}
                            </button>
                          </div>}
                          <div data-mural-actions>
                            {!post.visitor && <Link href={detailHref} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-ui-accent">
                              {t("Abrir publicação")}
                            </Link>}
                          <MuralActions postId={post.id} visitor={post.visitor} initiallyOpen={highlightedMessage === post.id} />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
              {wallEntries.length > visiblePostCount && (
                <button type="button" className="library-filter mx-auto mt-4 block" onClick={() => {
                  const count = visiblePostCount + 12;
                  window.history.replaceState({ ...window.history.state, nookWallCount: count }, '');
                  setVisiblePostCount(count);
                }}>
                  {t("Mostrar mais publicações")}
                </button>
              )}
            </section>

            {/* LISTAS */}

            {activeTab === 'lists' && (<section className="profile-tab-panel w-full shrink-0 px-0.5">
              {isSelf && <Link href="/listas-de-leitura" className="mb-4 inline-flex min-h-11 items-center gap-2 px-2 text-sm font-semibold text-ui-accent">{t("Organizar minhas listas")}</Link>}
              {readingLists.length ===
              0 ? (
                <EmptyState
                  icon={<BookOpen size={28}/>}
                  title="Nenhuma lista pública"
                  description={`${getDisplayName(user)} ainda não deixou nenhuma lista de leitura pública.`}
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {readingLists.map(list => <details key={list.id} className="group profile-themed-surface relative min-w-0 self-start border border-white/10 bg-[#151015]">
                    <summary className="cursor-pointer list-none p-3 [&::-webkit-details-marker]:hidden">
                      <ReadingListImage src={list.image_url} className="mb-3 w-full !rounded-none" />
                      <h2 className="break-words font-bold">{list.name}</h2>
                      <p className="mt-1 text-sm text-ui-accent">{list.items.filter(item => item.story).length} obras · <span className="group-open:hidden">{t("Abrir lista")}</span><span className="hidden group-open:inline">{t("Fechar lista")}</span></p>
                    </summary>
                    <div className="border-t border-white/10 p-3">
                      {list.description && <p className="mb-3 text-sm text-white/65">{list.description}</p>}
                      {isSelf && <Link href={'/listas-de-leitura/' + list.id} className="mb-3 inline-flex min-h-11 items-center text-sm text-ui-accent">{t("Editar lista")}</Link>}
                      {!list.items.some(item => item.story) && <p className="text-sm text-white/60">{t("Esta lista ainda está vazia.")}</p>}
                      {list.items.map(item => item.story && <Link key={item.id} href={'/historia/' + item.story.id} className="flex min-w-0 gap-2 border-t border-white/10 py-3">
                        {item.story.cover_url && <div data-cover-orientation={item.story.cover_orientation} className="relative h-16 w-11 shrink-0">
                          <img src={contentMediaUrl(item.story.cover_url)} alt="" loading="lazy" className="h-full w-full object-contain" />
                          <ChristmasStoryBadge storyId={item.story.id} />
                        </div>}
                        <span className="break-words text-sm font-semibold">{item.story.title}</span>
                      </Link>)}
                    </div>
                  </details>)}
                </div>
              )}
            </section>)}

            {activeTab === 'reposts' && <section className="profile-tab-panel w-full shrink-0 px-0.5"><Republicados profileId={user.id} own={isSelf} /></section>}
            <section hidden={activeTab !== 'about'} className="profile-tab-panel w-full shrink-0 px-0.5"><div className="profile-about profile-themed-surface"><h2>{t("Sobre")} {getDisplayName(user)}</h2><p>{user.bio || 'Este usuário ainda não adicionou uma bio.'}</p>{user.staff_badges?.map((badge, index) => <p key={index}><strong>{badge.title}</strong> · {badge.description}</p>)}</div></section>
          </div>
        </div>
        </>}
      </div>
      <NookPostComposer origin="mural" author={user} open={composerOpen} onClose={() => setComposerOpen(false)} onPublished={() => {
        void fetch('/api/public-profile/' + encodeURIComponent(user.username), { cache: 'no-store' }).then(async response => { if (response.ok) { const data = await response.json(); setPosts(data.posts || []); } }).catch(() => {});
      }}/>
    </main>
  );
}
