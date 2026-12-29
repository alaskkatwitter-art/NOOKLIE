'use client';
import { useTranslation } from '@/components/Language';

import { nookCareFetch } from '@/lib/nookcare/client';

import ReportContentButton from '@/components/ReportContentButton';
import { NooklieCloud } from "@/components/NooklieCloud";
import QuotedReply from '@/components/QuotedReply';
import AnimatedProfileImage from '@/components/AnimatedProfileImage';
import type { ProfileAnimation } from '@/lib/profile/animation';
import { useFeedHidden } from '@/lib/social/feed-visibility';
import { feedMutedWordsKey } from '@/lib/social/feed-muted-words';
import { feedback as touchFeedback } from '@/lib/motion/system';
import ViewportRow from '@/components/ViewportRow';
import ProgressivePostImage from '@/components/ProgressivePostImage';
import FeedVideo from '@/components/FeedVideo';
import SantaHat from './SantaHat';
import { feedImageTypes, maxFeedUploadBytes } from '@/lib/social/attachments';
import { notificationReturnParam, notificationsPath } from '@/lib/notifications/presentation';
import { feedTokenPattern, linkedVideoId, normalizeHashtag } from '@/lib/social/feed-links';
import AccountBadge, { type AccountBadgeFlags } from '@/components/AccountBadge';
import StoryMoodBubble from '@/components/StoryMoodBubble';
import RepostActions from '@/components/RepostActions';
import QuotedPostCard, { type QuotedPost } from '@/components/QuotedPostCard';

import {contentMediaUrl} from '@/lib/security/content-media';
import RepostAttribution from '@/components/RepostAttribution';
import LinkedNewsCard from '@/components/LinkedNewsCard';
import LinkedStoryCard from '@/components/LinkedStoryCard';
import {
  Suspense,
  type ReactNode,
  type TouchEvent,
  lazy,
  memo,
  useCallback,
  useRef,
  useEffect,
  useMemo,
  useState,
} from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Share2, Plus, Repeat2, CalendarDays, Sparkles, RefreshCw, ArrowLeft, Search, ArrowDown, Ellipsis, Pencil, Trash2, ImagePlus, X } from 'lucide-react';
import { PostMention } from '@/components/PostMention';
import EditorialShortcut from '@/components/EditorialShortcut';
import { useNearViewport } from '@/components/useNearViewport';
import { fetchAuthSummary } from '@/lib/auth/client-summary';

const PostRevisions = lazy(() => import('@/components/PostRevisions'));
const NookPostComposer = lazy(() => import('@/components/NookPostComposer'));
const StoryComposer = lazy(() => import('@/components/StoryComposer'));

/* =========================================================
   TIPOS
========================================================= */

type Profile = AccountBadgeFlags & {
  pronouns?: string | null;
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  avatar_animation?: ProfileAnimation | null;
  verified?: boolean;
  is_official?: boolean;
};

type CurrentUser = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  avatar_animation?: ProfileAnimation | null;
  cover_url: string | null;
  theme_color: string | null;
  verified?: boolean;
  is_official?: boolean;
};

type FeedSearchUser = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  avatar_animation?: ProfileAnimation | null;
  verified?: boolean;
  is_official?: boolean;
  is_following?: boolean;
};

type Media = {
  id: string;
  post_id: string;
  media_url: string;
  media_type: 'image' | 'gif' | 'video';
  created_at: string;
};

type Comment = {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
  author: Profile | null;
  image_url?: string | null;
  likes: number;
  liked: boolean;
  saved: boolean;
};

type Post = {
  has_revisions?: number | boolean;
  design_credit?: string | null;
  nookread?: { id: string; position: number }[];
  quote?: QuotedPost | null;
  repost?: {id:string;comment:string|null;created_at:string;author:Profile};
  staff_observed?: boolean;
  id: string;
  user_id: string;
  body: string | null;
  image_url: string | null;
  story_id: string | null;
  news_slug?: string | null;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  author: Profile | null;
  media: Media[];
  reaction_counts: Record<string, number>;
  user_reactions: string[];
  comments_count: number;
  reposts_count?: number;
  quotes_count?: number;
  saved: boolean;
};

/* =========================================================
   STORIES
========================================================= */

type StoryUser = {
  id: string;
  username: string;
  display_name: string | null; verified?: boolean; is_official?: boolean;
  avatar_url: string | null;
  avatar_animation?: ProfileAnimation | null;
};

type UserStory = {
  id: string;
  user_id: string;
  media_url: string | null;
  media_type?: 'image' | 'gif' | 'video' | 'mood';
  thought?: string | null;
  link_url?: string | null;
  poll?: { question: string; options: string[]; choice: number | null; totals: number[] | null } | null;
  created_at: string;
  expires_at?: string;
  user: StoryUser;
};

const LIKE_REACTION = '❤️';

const SPOTIFY_URL_REGEX =
  /https?:\/\/(?:open\.)?spotify\.com\/(?:intl-[a-zA-Z-]+\/)?(?:track|album|playlist|artist|episode|show)\/[A-Za-z0-9]+(?:\?[^\s]+)?/g;

/* =========================================================
   ÍCONES
========================================================= */

function CloudIcon({
  className = 'h-5 w-5',
}: {
  className?: string;
  filled?: boolean;
}) {
  return (
    <NooklieCloud className={className} aria-hidden="true" />
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="6.5" />
      <path
        strokeLinecap="round"
        d="m16 16 4.5 4.5"
      />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.2-.6L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 16V4m0 0 4 4m-4-4L8 8M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"
      />
    </svg>
  );
}

function BookmarkIcon({
  filled = false,
}: {
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.5L6 21V4.75Z"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m21 3-7.5 18-3.5-7-7-3.5L21 3Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 3 10 14"
      />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20 11a8 8 0 0 0-14.7-4.3L4 9"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h5"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 13a8 8 0 0 0 14.7 4.3L20 15"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20 20v-5h-5"
      />
    </svg>
  );
}

function ChevronLeftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m15 18-6-6 6-6"
      />
    </svg>
  );
}

function ChevronRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m9 18 6-6-6-6"
      />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        d="M4 7h16M4 12h16M4 17h16"
      />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        d="m6 6 12 12M18 6 6 18"
      />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 21v-6h6v6"
      />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="12" cy="8" r="4" />
      <path
        strokeLinecap="round"
        d="M4 21a8 8 0 0 1 16 0"
      />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 4.5A2.5 2.5 0 0 1 7.5 2H19v17H7.5A2.5 2.5 0 0 0 5 21.5v-17Z"
      />
      <path
        strokeLinecap="round"
        d="M5 19h14"
      />
    </svg>
  );
}

function LibraryIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 5.5A1.5 1.5 0 0 1 5.5 4H20v14.5A1.5 1.5 0 0 1 18.5 20H5.5A1.5 1.5 0 0 1 4 18.5v-13Z"
      />
      <path
        strokeLinecap="round"
        d="M8 4v16M12 8h5M12 12h5M12 16h3"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="2"
      />
      <path
        strokeLinecap="round"
        d="M7 3v4M17 3v4M3 10h18"
      />
    </svg>
  );
}

function BookmarkMenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.5L6 21V4.75Z"
      />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.8 1.8-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V22h-2.55v-.1A1.7 1.7 0 0 0 11.45 20a1.7 1.7 0 0 0-1.88.34l-.06.06-1.8-1.8.06-.06A1.7 1.7 0 0 0 8.1 16.7 1.7 1.7 0 0 0 6.55 15H6.4v-2.55h.15A1.7 1.7 0 0 0 8.1 11.4a1.7 1.7 0 0 0-.34-1.88L7.7 9.46l1.8-1.8.06.06a1.7 1.7 0 0 0 1.88.34A1.7 1.7 0 0 0 12.47 6.5V6h2.55v.5a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 1.8 1.8-.06.06a1.7 1.7 0 0 0-.34 1.88 1.7 1.7 0 0 0 1.55 1.05h.06V15h-.06A1.7 1.7 0 0 0 19.4 15Z"
      />
    </svg>
  );
}

function MessageIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4v-4.5A2.5 2.5 0 0 1 4 13.5v-8Z"
      />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3" />
      <path
        strokeLinecap="round"
        d="M3 20a6 6 0 0 1 12 0"
      />
      <path
        strokeLinecap="round"
        d="M16 5.5a3 3 0 0 1 0 5.8M18 14a5 5 0 0 1 3 4.5"
      />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M14 8l4 4-4 4M18 12H9"
      />
    </svg>
  );
}

/* =========================================================
   HELPERS
========================================================= */

function formatPostDateTime(date: string) {
  const value = new Date(date);

  return `${value.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })} • ${value.toLocaleTimeString('pt-BR', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  })}`;
}

function compactPostTime(date: string) {
  const elapsed = Math.max(0, Date.now() - new Date(date).getTime());
  if (elapsed < 60_000) return 'agora';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)} min`;
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)} h`;
  return new Date(date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
}

function getInitial(
  profile: Profile | CurrentUser | StoryUser | FeedSearchUser | null
) {
  if (!profile) {
    return '?';
  }

  return (
    profile.display_name ||
    profile.username ||
    '?'
  )
    .charAt(0)
    .toUpperCase();
}

function getPostMedia(post: Post): Media[] {
  if (post.media?.length) {
    return post.media;
  }

  if (post.image_url) {
    return [
      {
        id: 'legacy',
        post_id: post.id,
        media_url: post.image_url,
        media_type: /\.gif(?:$|[?&#])/i.test(post.image_url) ? 'gif' : 'image',
        created_at: post.created_at,
      },
    ];
  }

  return [];
}

/* =========================================================
   AVATAR
========================================================= */

function Avatar({
  profile,
  size = 'normal',
}: {
  profile:
    | Profile
    | CurrentUser
    | StoryUser
    | FeedSearchUser
    | null;
  size?: 'small' | 'normal' | 'large';
}) {
  const sizeClass =
    size === 'small'
      ? 'h-9 w-9'
      : size === 'large'
        ? 'h-16 w-16'
        : 'h-11 w-11';

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-ui-action font-black text-ui-on-action`}
    >
      {profile?.avatar_animation ? (
        <AnimatedProfileImage poster={profile.avatar_url} animation={profile.avatar_animation}
          kind="avatar" className="size-full" loading="lazy" />
      ) : profile?.avatar_url ? (
        <img
          loading="lazy"
          src={contentMediaUrl(profile.avatar_url)}
          alt=""
          className="h-full w-full object-cover"
        />
      ) : (
        getInitial(profile)
      )}
    </div>
  );
}

/* =========================================================
   SELO DE VERIFICADO
========================================================= */


/* =========================================================
   STORIES ROW
========================================================= */

function StoriesRow({
  stories,
  currentUser,
  onOpen,
  onCreateStory,
}: {
  stories: UserStory[];
  currentUser: CurrentUser | null;
  onOpen: (story: UserStory) => void;
  onCreateStory: () => void;
}) {
  const groupedStories = useMemo(() => {
    const map = new Map<string, { first: UserStory; mood?: UserStory }>();

    for (const story of stories) {
      const group = map.get(story.user_id) ?? { first: story };
      if (story.media_type === 'mood' && story.thought &&
          (!group.mood || story.created_at >= group.mood.created_at)) {
        group.mood = story;
      }
      map.set(story.user_id, group);
    }

    return Array.from(map.values());
  }, [stories]);

  return (
    <section className="feed-stories" aria-label="Stories">
      <div className="feed-story-strip">
        <button type="button" onClick={onCreateStory} className="feed-story" aria-label="Criar seu story">
          <span className="feed-story-create">
            <Avatar profile={currentUser} />
            <span className="feed-story-add"><Plus size={13} aria-hidden="true" /></span>
          </span>
          <span>Seu story</span>
        </button>
        {groupedStories.map(({ first, mood }) => (
          <div key={first.user_id} className={mood ? 'feed-story-entry feed-story-entry-with-mood' : 'feed-story-entry'}>
            <button type="button" onClick={() => onOpen(first)} className="feed-story"
              aria-label={`Ver story de @${first.user.username}`}>
              <span className="feed-story-ring"><Avatar profile={first.user} /></span>
              <span>{first.user_id === currentUser?.id ? 'Ver seu story' : '@' + first.user.username}<AccountBadge account={first.user} /></span>
            </button>
            {mood && <button type="button" className="feed-story-mood" onClick={() => onOpen(mood)}
              aria-label={`Mood de @${first.user.username}: ${mood.thought}`}>
              <StoryMoodBubble>{mood.thought}</StoryMoodBubble>
            </button>}
          </div>
        ))}
      </div>
    </section>
  );
}

/* =========================================================
   STORY VIEWER
========================================================= */

function StoryViewer({
  story,
  stories,
  onSelect,
  onClose,
  viewerId,
  onVote,
}: {
  story: UserStory | null;
  stories: UserStory[];
  viewerId?: string;
  onVote: (storyId: string, choice: number, totals: number[]) => void;
  onSelect: (story: UserStory) => void;
  onClose: () => void;
}) {
  const t = useTranslation();
  const groups = useMemo(() => {
    const byAuthor = new Map<string, UserStory[]>();
    for (const item of stories) {
      const group = byAuthor.get(item.user_id) ?? [];
      group.push(item);
      byAuthor.set(item.user_id, group);
    }
    return [...byAuthor.values()].map(group => group.sort((a, b) => a.created_at.localeCompare(b.created_at)));
  }, [stories]);
  const groupIndex = groups.findIndex(group => group[0].user_id === story?.user_id);
  const userStories = groups[groupIndex] ?? [];
  const currentIndex = Math.max(0, userStories.findIndex(item => item.id === story?.id));
  const currentStory = userStories[currentIndex] ?? story;
  const [paused, setPaused] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const storyGesture = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const open = Boolean(currentStory);

  const next = userStories[currentIndex + 1] ?? groups[groupIndex + 1]?.[0];
  const previous = userStories[currentIndex - 1] ?? groups[groupIndex - 1]?.at(-1);
  const goNext = useCallback(() => next ? onSelect(next) : onClose(), [next, onSelect, onClose]);
  const goPrevious = useCallback(() => { if (previous) onSelect(previous); }, [previous, onSelect]);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea')) return;
      if (event.key === 'ArrowRight') goNext();
      if (event.key === 'ArrowLeft') goPrevious();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, goNext, goPrevious]);

  useEffect(() => {
    const element = storyGesture.current;
    if (!element) return;
    function swipe(event: Event) {
      if ((event as CustomEvent).detail === 'next') goNext();
      else goPrevious();
    }
    element.addEventListener('nooklie:swipe', swipe);
    return () => element.removeEventListener('nooklie:swipe', swipe);
  }, [goNext, goPrevious]);

  useEffect(() => {
    if (!currentStory || paused || interacting || currentStory.poll || currentStory.link_url) return;
    let timer: number | undefined;
    const player = video.current;
    function update() {
      window.clearTimeout(timer);
      if (document.hidden) player?.pause();
      else if (player) void player.play().catch(() => {});
      else timer = window.setTimeout(goNext, 6500);
    }
    update();
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [currentStory, goNext, interacting, paused]);

  function togglePause() {
    if (paused) void video.current?.play().catch(() => undefined);
    else video.current?.pause();
    setPaused(!paused);
  }

  if (!currentStory) return null;
  const poll = currentStory.poll;
  const choice = poll?.choice;
  const totals = poll?.totals;
  const isOwner = currentStory.user_id === viewerId;
  const isMood = currentStory.media_type === 'mood';

  async function interact(payload: { action: 'vote'; choice: number } | { action: 'reply'; text: string }) {
    if (busy || !currentStory) return;
    setBusy(true);
    setInteracting(true);
    setFeedback('');
    try {
      const response = await fetch('/api/social-stories/' + currentStory.id + '/interaction', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (payload.action === 'vote') onVote(currentStory.id,data.choice,data.totals);
      else {
        setReply('');
        setFeedback('Resposta enviada pelo chat.');
      }
    } catch (failure) {
      setFeedback(failure instanceof Error && failure.message ? failure.message : 'Não foi possível interagir.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 p-4">
      <button
        type="button"
        onClick={onClose}
        className="absolute right-5 top-5 z-[110] flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/60 transition hover:bg-white/10 hover:text-white"
        aria-label="Fechar story"
      >
        <CloseIcon />
      </button>

      <div ref={storyGesture} data-motion-gesture="stories" className="relative flex h-[min(820px,92vh)] w-full max-w-[430px] overflow-hidden rounded-[30px] border border-white/10 bg-[#100c11] shadow-[0_30px_120px_rgba(0,0,0,0.65)]">
        <div className="absolute left-4 right-4 top-4 z-20 flex gap-1.5">
          {userStories.map(
            (item, index) => (
              <div
                key={item.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className={`h-full rounded-full ${
                    index <= currentIndex
                      ? 'w-full bg-ui-action'
                      : 'w-0'
                  }`}
                />
              </div>
            )
          )}
        </div>

        <div className="absolute left-4 right-14 top-8 z-20 flex items-center gap-3">
          <Avatar
            profile={
              currentStory.user
            }
            size="small"
          />

          <div className="min-w-0">
            <Link href={'/perfil/' + encodeURIComponent(currentStory.user.username)} className="truncate text-sm font-bold text-white">
              @
              {
                currentStory.user
                  .username
              }<AccountBadge account={currentStory.user} />
            </Link>

            <p className="text-[10px] text-white/45">
              {new Date(
                currentStory.created_at
              ).toLocaleTimeString(
                'pt-BR',
                {
                  hour: '2-digit',
                  minute: '2-digit',
                }
              )}
            </p>
          </div>
        </div>

        <div className="relative flex h-full w-full items-center justify-center">
          {isMood ? (
            <div className="flex w-full flex-col items-center gap-4 px-8 text-center">
              <p className="text-sm font-semibold text-white/75">Mood do dia</p>
              <StoryMoodBubble className="max-w-full px-5 py-3 text-lg motion-mood-cloud">{currentStory.thought}</StoryMoodBubble>
              <Avatar profile={currentStory.user} size="large" />
            </div>
          ) : currentStory.media_type === 'video' ? (
            <video
              key={currentStory.id}
              src={
                contentMediaUrl(currentStory.media_url)
              }
              ref={video}
              autoPlay={!paused}
              muted={!sound}
              onEnded={() => { if (!interacting && !poll && !currentStory.link_url) goNext(); }}
              onError={() => setFeedback('Não foi possível reproduzir o vídeo.')}
              playsInline
              className="h-full w-full object-contain"
            />
          ) : (
            <img
              key={currentStory.id}
              src={
                contentMediaUrl(currentStory.media_url)
              }
              alt=""
              className="h-full w-full object-contain"
            />
          )}

          <button
            type="button"
            onClick={goPrevious}
            className="absolute inset-y-0 left-0 z-10 w-1/3"
            data-story-step aria-label="Story anterior"
          />

          <button
            type="button"
            onClick={goNext}
            className="absolute inset-y-0 right-0 z-10 w-1/3"
            data-story-step aria-label="Próximo story"
          />

          {previous && (
            <button
              type="button"
              onClick={goPrevious}
              className="absolute left-3 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-2xl text-white backdrop-blur-sm transition hover:bg-black/50"
              data-story-step aria-label="Story anterior"
            >
              ‹
            </button>
          )}

          {next && (
            <button
              type="button"
              onClick={goNext}
              className="absolute right-3 top-1/2 z-30 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-2xl text-white backdrop-blur-sm transition hover:bg-black/50"
              data-story-step aria-label="Próximo story"
            >
              ›
            </button>
          )}
        </div>

        <button type="button" onClick={togglePause}
          className="absolute right-4 top-8 z-30 rounded-full bg-black/55 px-3 py-2 text-xs text-white">
          {paused ? t('Continuar') : 'Pausar'}
        </button>
        {currentStory.media_type === 'video' && <button type="button"
          className="absolute right-4 top-[4.75rem] z-30 rounded-full bg-black/55 px-3 py-2 text-xs"
          onClick={() => setSound(value => !value)}>{sound ? 'Desativar som' : 'Ativar som'}</button>}
        <div className="absolute inset-x-4 bottom-4 z-40 grid max-h-[50%] gap-2 overflow-y-auto text-sm">
          {!isMood && currentStory.thought && <p className="rounded-xl bg-black/75 p-2 text-center">{currentStory.thought}</p>}
          {currentStory.link_url && <a href={currentStory.link_url} target="_blank" rel="noopener noreferrer"
            className="justify-self-center rounded-xl bg-black/85 px-4 py-2 font-semibold">Abrir link · {new URL(currentStory.link_url).hostname}</a>}
          {poll && <fieldset className="grid gap-1 rounded-xl bg-black/85 p-3" disabled={busy || isOwner || choice != null}>
            <legend className="sr-only">Enquete</legend>
            <p className="break-words font-semibold">{poll.question}</p>
            {poll.options.map((option, index) => <button type="button" key={index} aria-pressed={choice === index}
              onClick={() => void interact({ action: 'vote', choice:index })}
              className="flex items-center justify-between gap-2 rounded-md border border-white/35 px-2 py-1.5 text-left aria-pressed:bg-ui-accent/25">
              <span className="break-words">{option}</span>
              {totals && <span className="shrink-0">{totals[index]} {totals[index] === 1 ? 'voto' : 'votos'}</span>}
            </button>)}
          </fieldset>}
          {viewerId && !isOwner && <form className="flex gap-2 rounded-xl bg-black/85 p-2" onSubmit={event => {
            event.preventDefault();
            if (reply.trim()) void interact({ action:'reply', text:reply });
          }}>
            <input aria-label="Responder ao Story" placeholder="Responder pelo chat…" value={reply} maxLength={1000}
              onFocus={() => setInteracting(true)} onChange={event => setReply(event.target.value)}
              className="min-w-0 flex-1 rounded-lg px-2 text-white" />
            <button className="px-2 font-semibold text-ui-accent" disabled={busy || !reply.trim()}>{t("Enviar")}</button>
          </form>}
          {feedback && <p role="status" className="rounded-lg bg-black/85 p-2">{feedback}</p>}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   SPOTIFY
========================================================= */

function SpotifyPreview({
  url,
}: {
  url: string;
}) {
  const [data, setData] =
    useState<{
      title?: string;
      thumbnail_url?: string;
      author_name?: string;
    } | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response =
          await fetch(
            `/api/spotify/oembed?url=${encodeURIComponent(
              url
            )}`,
            {
              cache: 'no-store',
            }
          );

        if (!response.ok) {
          return;
        }

        const result =
          await response.json();

        if (active) {
          setData(result);
        }
      } catch {
        // preview opcional
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [url]);

  if (!data) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="mt-3 block rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-sm text-ui-accent transition hover:bg-white/[0.07]"
      >
        Abrir no Spotify
      </a>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="mt-3 flex overflow-hidden rounded-2xl border border-white/10 bg-[#101010] transition hover:border-ui-accent/40"
    >
      {data.thumbnail_url ? (
        <img
          loading="lazy"
          src={contentMediaUrl(data.thumbnail_url)}
          alt=""
          className="h-24 w-24 shrink-0 object-cover"
        />
      ) : (
        <div className="flex h-24 w-24 shrink-0 items-center justify-center bg-[#191919] text-xs text-white/40">
          Spotify
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col justify-center px-4 py-3">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8fe36b]">
          Spotify
        </span>

        <p className="mt-1 truncate text-sm font-bold text-white">
          {data.title ||
            'Música no Spotify'}
        </p>

        {data.author_name && (
          <p className="mt-1 truncate text-xs text-white/45">
            {data.author_name}
          </p>
        )}
      </div>
    </a>
  );
}

/* =========================================================
   POST BODY
========================================================= */

function FeedPreview({ children, placeholder }: { children: ReactNode; placeholder?: ReactNode }) {
  const { element, nearViewport } = useNearViewport<HTMLDivElement>('400px 0px');
  return <div ref={element}>{nearViewport ? children : placeholder}</div>;
}

function PostBody({
  body, compact = false, wordLimit,
}: {
  body: string | null;
  compact?: boolean;
  wordLimit?: number;
}) {
  const [showFullText, setShowFullText] = useState(false);
  if (!body) {
    return null;
  }

  const overflowWord = wordLimit ? Array.from(body.matchAll(/\S+/g))[wordLimit] : undefined;
  const visibleBody = !showFullText && overflowWord ? body.slice(0, overflowWord.index).trimEnd() : body;

  return (
    <div className={compact ? "mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--ui-text)]" : "feed-post-body mt-4 whitespace-pre-wrap break-words text-[15px] leading-7 text-white/85"}>
      {visibleBody.split(feedTokenPattern).map((piece, index) => {
        if (index % 2 === 0) return piece;
        if (piece.startsWith('@')) return <PostMention key={index} token={piece} />;
        if (piece.startsWith('#')) return <a key={index} href={'/feed?tag=' + encodeURIComponent(normalizeHashtag(piece))} className="font-semibold text-ui-accent hover:underline">{piece}</a>;
        const url = URL.parse(piece);
        if (!url || !['http:', 'https:'].includes(url.protocol)) return piece;
        const origin = typeof window === 'undefined' ? 'https://nooklie.vercel.app' : window.location.origin;
        const videoId = linkedVideoId(piece, origin);
        if (videoId) return <FeedVideo key={index} id={videoId} />;
        if (url.hostname === 'open.spotify.com' && piece.match(SPOTIFY_URL_REGEX)) {
          return <FeedPreview key={index} placeholder={
            <a href={piece} target="_blank" rel="noreferrer" className="text-ui-accent underline">Abrir no Spotify</a>
          }><SpotifyPreview url={piece} /></FeedPreview>;
        }
        const internal = url.origin === origin || url.origin === 'https://nooklie.vercel.app';
        const replyId = internal && url.pathname === '/feed' ? url.searchParams.get('reply') : null;
        const replyPostId = replyId ? url.searchParams.get('post') : null;
        if (replyId && replyPostId && [replyId, replyPostId].every(id => /^[0-9a-f-]{36}$/i.test(id))) {
          return <FeedPreview key={index} placeholder={
            <a href={url.pathname + url.search} className="text-ui-accent underline">Ver resposta nooklada</a>
          }><QuotedReply postId={replyPostId} replyId={replyId} /></FeedPreview>;
        }
        const chapter = internal && url.pathname.startsWith('/capitulo/');
        return <a key={index} href={internal ? url.pathname + url.search + url.hash : url.href}
          target={internal ? undefined : '_blank'} rel={internal ? undefined : 'noreferrer'} className="text-ui-accent underline">
          {chapter ? 'Ler capítulo no Nooklie' : piece}
        </a>;
      })}
      {overflowWord && (
        <button type="button" aria-expanded={showFullText}
          className="mt-1 block min-h-9 font-semibold text-ui-accent hover:underline"
          onClick={() => setShowFullText(value => !value)}>
          {showFullText ? 'Mostrar menos' : 'Mostrar mais'}
        </button>
      )}
    </div>
  );
}

/* =========================================================
   MEDIA
========================================================= */

function PostMedia({
  post,
  expanded,
}: {
  post: Post;
  expanded: boolean;
}) {
  const media =
    getPostMedia(post);

  if (!media.length) return null;

  return (
    <div className={`mt-3 ${media.length > 1 ? 'grid grid-cols-2 items-start gap-2' : ''}`}>
      {media.map(item => item.media_type === 'video'
        ? <FeedVideo key={item.id} id={item.id} />
        : <ProgressivePostImage key={item.media_url} url={item.media_url} animated={item.media_type === 'gif'} expanded={expanded} />
      )}
    </div>
  );
}

/* =========================================================
   COMMENTS
========================================================= */

function CommentItem({ comment, children, replyCount, canManage, onReply, onChange, onRemoved }: {
  comment: Comment;
  children?: React.ReactNode;
  replyCount: number;
  onReply: (comment: Comment) => void;
  onChange: (comment: Comment) => void;
  onRemoved: () => void;
  canManage: boolean;
}) {
  const t = useTranslation();
  const [pending, setPending] = useState(false);
  const [animateSave, setAnimateSave] = useState(false);
  const [animateLike, setAnimateLike] = useState(false);
  const [error, setError] = useState('');

  const [draft, setDraft] = useState<string | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actions = useRef<HTMLDetailsElement>(null);
  const editInput = useRef<HTMLTextAreaElement>(null);
  const isEditing = draft !== null;

  useEffect(() => {
    if (isEditing) editInput.current?.focus();
  }, [isEditing]);

  useEffect(() => {
    if (!actionsOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !actions.current?.contains(event.target)) {
        actions.current?.removeAttribute('open');
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [actionsOpen]);

  async function manageReply(remove: boolean) {
    if (pending || (remove && !window.confirm(comment.parent_id ? 'Excluir sua resposta?' : 'Excluir seu comentário?'))) return;
    setPending(true);
    setError('');
    try {
      const response = await nookCareFetch('/api/nook-posts/comments/' + encodeURIComponent(comment.id), {
        method: remove ? 'DELETE' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: comment.id, content: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      if (remove) onRemoved();
      else {
        onChange({ ...comment, ...data.comment });
        setDraft(null);
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível gerenciar a resposta.');
    } finally {
      setPending(false);
    }
  }

  async function toggle(action: 'like' | 'save') {
    const enabled = action === 'like' ? !comment.liked : !comment.saved;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/nook-comments/actions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: comment.id, action, enabled }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (action === 'save') setAnimateSave(enabled);
      else setAnimateLike(enabled);
      onChange(action === 'like' ? { ...comment, liked: enabled, likes: Math.max(0, comment.likes + (enabled ? 1 : -1)) }
        : { ...comment, saved: enabled });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível atualizar a resposta.');
    } finally {
      setPending(false);
    }
  }

  const [shareNotice, setShareNotice] = useState('');

  async function shareReply() {
    setShareNotice('');
    const url = new URL('/feed', window.location.origin);
    url.searchParams.set('post', comment.post_id);
    url.searchParams.set('reply', comment.id);
    try {
      if (navigator.share) await navigator.share({ url: url.href });
      else {
        await navigator.clipboard.writeText(url.href);
        setShareNotice('Link da resposta copiado.');
      }
    } catch (failure) {
      if (!(failure instanceof DOMException && failure.name === 'AbortError')) {
        setShareNotice('Não foi possível compartilhar a resposta.');
      }
    }
  }

  const userName = comment.author?.display_name || comment.author?.username || 'Usuário';
  const editLabel = comment.parent_id ? 'Editar resposta' : 'Editar comentário';
  const deleteLabel = comment.parent_id ? 'Excluir resposta' : 'Excluir comentário';

  return <article id={'reply-' + comment.id} className="feed-reply min-w-0 scroll-mt-20">
    <div className="feed-reply-card">
      <Avatar profile={comment.author} size="small" />
      <div className="min-w-0 flex-1">
        <header className="feed-reply-heading">
          <div className="feed-reply-identity">
            {comment.author ? <Link prefetch={false} href={'/perfil/' + encodeURIComponent(comment.author.username)}>
              {userName}<AccountBadge account={comment.author} />
            </Link> : <strong>{userName}</strong>}
            <div className="feed-reply-meta">
              {comment.author && <span>@{comment.author.username}</span>}
              <time dateTime={comment.created_at}>{formatPostDateTime(comment.created_at)}</time>
            </div>
          </div>
          {canManage && !isEditing && <details ref={actions} className="feed-reply-menu" name="feed-reply-operations"
            onToggle={event => setActionsOpen(event.currentTarget.open)}
            onBlur={event => {
              if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
                event.currentTarget.open = false;
              }
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape' || !event.currentTarget.open) return;
              event.preventDefault();
              event.stopPropagation();
              event.currentTarget.open = false;
              event.currentTarget.querySelector('summary')?.focus();
            }}>
            <summary aria-label={comment.parent_id ? 'Opções da resposta' : 'Opções do comentário'}>
              <Ellipsis size={20} aria-hidden="true" />
            </summary>
            <div className="feed-reply-menu-panel">
              <button type="button" disabled={pending} onClick={() => {
                if (actions.current) actions.current.open = false;
                setDraft(comment.content);
              }}><Pencil size={16} aria-hidden="true" />{editLabel}</button>
              <button type="button" disabled={pending} data-destructive onClick={() => {
                if (actions.current) actions.current.open = false;
                actions.current?.querySelector('summary')?.focus();
                void manageReply(true);
              }}><Trash2 size={16} aria-hidden="true" />{deleteLabel}</button>
            </div>
          </details>}
        </header>
        {draft === null ? <PostBody body={comment.content} compact /> :
          <form className="feed-reply-edit" onSubmit={event => { event.preventDefault(); void manageReply(false); }}>
            <label className="grid gap-2">{editLabel}
              <textarea ref={editInput} className="nook-input" maxLength={2000} value={draft}
                onChange={event => setDraft(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="editorial-action" data-primary disabled={pending || (!draft.trim() && !comment.image_url)}>{t("Salvar")}</button>
              <button type="button" className="editorial-action" disabled={pending} onClick={() => setDraft(null)}>{t("Cancelar")}</button>
            </div>
          </form>}
        {comment.image_url && <div className="mt-3"><ProgressivePostImage key={comment.image_url} url={comment.image_url} alt="Imagem anexada à resposta" /></div>}
        <div className="feed-reply-actions">
          <button type="button" aria-label={t("Responder")} onClick={() => onReply(comment)}>
            <CommentIcon />{replyCount > 0 && <span>{replyCount}</span>}
          </button>
          <a aria-label="Nooklar resposta" href={`/feed?quotePost=${comment.post_id}&quoteReply=${comment.id}`}>
            <Repeat2 size={21} aria-hidden="true" />
          </a>
          <button type="button" aria-label="Curtir resposta" disabled={pending} aria-pressed={comment.liked} data-action-pop={animateLike || undefined} onClick={() => void toggle('like')}>
            <NooklieCloud size={21} outlined={!comment.liked} />
            {comment.likes > 0 && <span>{comment.likes}</span>}
          </button>
          <button type="button" aria-label="Salvar resposta" disabled={pending} aria-pressed={comment.saved} data-action-pop={animateSave || undefined} onClick={() => void toggle('save')}>
            <BookmarkIcon filled={comment.saved} />
          </button>
          <button type="button" aria-label="Compartilhar resposta" onClick={() => void shareReply()}>
            <Share2 size={20} aria-hidden="true" />
          </button>
        </div>
        {shareNotice && <p role="status" className="text-xs text-[var(--ui-accent)]">{shareNotice}</p>}
        {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      </div>
    </div>
    {children}
  </article>;
}

/* =========================================================
   POST CARD
========================================================= */

const FeedPost = memo(function FeedPost({
  post,
  onPostUpdated,
  expanded=false,
  viewerId,
}: {
  post: Post;
  viewerId?: string;
  expanded?:boolean;
  onPostUpdated: (
    postId: string,
    changes: Partial<Post>
  ) => void;
}) {
  const t = useTranslation();
  const [
    commentsOpen,
    setCommentsOpen,
  ] = useState(expanded);

  const [
    comments,
    setComments,
  ] = useState<Comment[]>([]);

  const [
    commentsLoading,
    setCommentsLoading,
  ] = useState(false);

  const [
    commentText,
    setCommentText,
  ] = useState('');

  const [
    replyingTo,
    setReplyingTo,
  ] = useState<Comment | null>(null);

  const [shareNotice, setShareNotice] = useState('');
  const [saveError, setSaveError] = useState('');


  const [animateSave, setAnimateSave] = useState(false);
  const [animateLike, setAnimateLike] = useState(false);

  const [commentImage, setCommentImage] = useState<File | null>(null);
  const [commentError, setCommentError] = useState('');
  const replyInput = useRef<HTMLTextAreaElement>(null);

  const [
    sendingComment,
    setSendingComment,
  ] = useState(false);

  const [
    liking,
    setLiking,
  ] = useState(false);

  const [
    saving,
    setSaving,
  ] = useState(false);


  const liked =
    post.user_reactions.includes(
      LIKE_REACTION
    );

  const likeCount =
    post.reaction_counts[
      LIKE_REACTION
    ] || 0;

  useEffect(() => {
    if (!commentsOpen) return;
    const request = new AbortController();
    const params = new URLSearchParams({ post_id: post.id });
    const endpoint = '/api/nook-comments?' + params;
    async function loadComments() {
      setCommentsLoading(true);
      setCommentError('');
      try {
        const options = { cache: 'no-store' as const, signal: request.signal };
        const response = await fetch(endpoint, options);
        const data = await response.json();
        if (!response.ok) throw Error(data.error || 'Não foi possível carregar as respostas.');
        const rows: Comment[] = data.comments || [];
        const reply = new URL(window.location.href).searchParams.get('reply');
        if (expanded && reply && !rows.some(row => row.id === reply)) {
          const target = await fetch(endpoint + '&reply_id=' + encodeURIComponent(reply), options);
          if (target.ok) rows.push(...((await target.json()).comments || []));
        }
        if (!request.signal.aborted) setComments(rows);
      } catch (error) {
        if (!request.signal.aborted) setCommentError(error instanceof Error ? error.message : 'Não foi possível carregar as respostas.');
      } finally {
        if (!request.signal.aborted) setCommentsLoading(false);
      }
    }
    void loadComments();
    return () => request.abort();
  }, [commentsOpen, expanded, post.id]);

  async function toggleLike() {
    if (liking) {
      return;
    }

    setLiking(true);

    const previousLiked =
      liked;

    const previousCount =
      likeCount;
    setAnimateLike(!previousLiked);

    onPostUpdated(post.id, {
      user_reactions:
        previousLiked
          ? post.user_reactions.filter(
              (reaction) =>
                reaction !==
                LIKE_REACTION
            )
          : [
              ...post.user_reactions,
              LIKE_REACTION,
            ],
      reaction_counts: {
        ...post.reaction_counts,
        [LIKE_REACTION]:
          Math.max(
            0,
            previousCount +
              (previousLiked
                ? -1
                : 1)
          ),
      },
    });

    try {
      const response =
        await fetch(
          '/api/nook-posts/reactions',
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/json',
            },
            body: JSON.stringify({
              post_id: post.id,
              emoji:
                LIKE_REACTION,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível alterar a curtida.'
        );
      }

      touchFeedback();
      if (
        typeof data.reacted ===
        'boolean'
      ) {
        onPostUpdated(
          post.id,
          {
            user_reactions:
              data.reacted
                ? Array.from(
                    new Set([
                      ...post.user_reactions,
                      LIKE_REACTION,
                    ])
                  )
                : post.user_reactions.filter(
                    (reaction) =>
                      reaction !==
                      LIKE_REACTION
                  ),
          }
        );
      }
    } catch (error) {
      console.error(error);

      onPostUpdated(post.id, {
        user_reactions:
          previousLiked
            ? [
                ...post.user_reactions,
                LIKE_REACTION,
              ]
            : post.user_reactions.filter(
                (reaction) =>
                  reaction !==
                  LIKE_REACTION
              ),
        reaction_counts: {
          ...post.reaction_counts,
          [LIKE_REACTION]:
            previousCount,
        },
      });
    } finally {
      setLiking(false);
    }
  }

  async function toggleSave() {
    if (saving) {
      return;
    }

    setSaving(true);
    setSaveError('');

    const previousSaved =
      post.saved;
    setAnimateSave(!previousSaved);

    onPostUpdated(post.id, {
      saved: !previousSaved,
    });

    try {
      const response =
        await fetch(
          '/api/nook-posts/save',
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/json',
            },
            body: JSON.stringify({
              post_id: post.id,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível salvar o post.'
        );
      }

      touchFeedback();
      onPostUpdated(post.id, {
        saved:
          Boolean(data.saved),
      });
    } catch (error) {
      setAnimateSave(false);
      setSaveError(error instanceof Error ? error.message : 'Não foi possível salvar a publicação.');
      onPostUpdated(post.id, {
        saved: previousSaved,
      });
    } finally {
      setSaving(false);
    }
  }

  async function submitComment() {
    const content =
      commentText.trim();

    if ((!content && !commentImage) || sendingComment) return;

    setSendingComment(true);
    setCommentError('');
    try {
      const form = new FormData();
      form.set('post_id', post.id);
      form.set('content', content);
      if (replyingTo) form.set('parent_id', replyingTo.id);
      if (commentImage) form.set('image', commentImage);
      const response = await nookCareFetch('/api/nook-comments', { method: 'POST', body: form });

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível comentar.'
        );
      }

      if (data.comment) {
        touchFeedback();
        setComments(
          (current) => [
            ...current,
            data.comment,
          ]
        );

        onPostUpdated(
          post.id,
          {
            comments_count:
              post.comments_count +
              1,
          }
        );
      }

      setCommentText('');
      setCommentImage(null);
      setReplyingTo(null);
      setCommentsOpen(true);
    } catch (error) {
      setCommentError(error instanceof Error ? error.message : 'Não foi possível enviar a resposta.');
    } finally {
      setSendingComment(false);
    }
  }

  const commentsByParent =
    useMemo(() => {
      const map =
        new Map<
          string | null,
          Comment[]
        >();

      for (const comment of comments) {
        const key =
          comment.parent_id;

        if (!map.has(key)) {
          map.set(key, []);
        }

        map
          .get(key)!
          .push(comment);
      }

      return map;
    }, [comments]);

  const mainComments = commentsByParent.get(null) || [];

  const commentSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!expanded || !comments.length) return;
    const reply = new URL(window.location.href).searchParams.get('reply');
    if (reply) commentSection.current?.querySelector('#reply-' + CSS.escape(reply))?.scrollIntoView({ block: 'start' });
  }, [expanded, comments.length]);

  function renderComment(comment: Comment, depth = 0): React.ReactNode {
    const replies = commentsByParent.get(comment.id) || [];
    return <CommentItem key={comment.id} comment={comment} replyCount={replies.length}
      canManage={Boolean(viewerId && viewerId === comment.author?.id)}
      onRemoved={() => {
        setComments(current => current.filter(item => item.id !== comment.id).map(item =>
          item.parent_id === comment.id ? { ...item, parent_id: comment.parent_id } : item));
        setReplyingTo(current => current?.id === comment.id ? null : current);
      }}
      onChange={updated => setComments(current => current.map(item => item.id === updated.id ? updated : item))}
      onReply={target => { setReplyingTo(target); replyInput.current?.focus(); }}>
      {replies.length > 0 && <div className={depth < 2 ? 'feed-replies-nested' : 'feed-replies-flat'}>
        {replies.map(reply => renderComment(reply, depth + 1))}
      </div>}
    </CommentItem>;
  }

  return (
    <article className="feed-post" onClick={e=>{if(!expanded && e.target instanceof Element && !e.target.closest('a,button,input,textarea,dialog,video,audio,details,label,.feed-comments,.feed-quote'))window.dispatchEvent(new CustomEvent('nooklie:open-post',{detail:post.id}));}}>
      {post.repost&&<div className="border-b border-white/10 px-5 py-4"><RepostAttribution author={post.repost.author} comment={post.repost.comment}/></div>}
      <div className="feed-post-content">
        <div className="feed-post-identity flex items-start gap-3">
          <Link prefetch={false}
            href={
              post.author
                ? `/perfil/${encodeURIComponent(
                    post.author.username
                  )}`
                : '#'
            }
          >
            <Avatar
              profile={post.author}
            />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="feed-author-line flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link prefetch={false}
                  href={
                    post.author
                      ? `/perfil/${encodeURIComponent(
                          post.author.username
                        )}`
                      : '#'
                  }
                  className="flex items-center gap-1.5 truncate text-sm font-bold text-white transition hover:text-ui-accent"
                >
                  <span className="truncate">
                    {post.author
                      ?.display_name ||
                      post.author
                        ?.username ||
                      'Usuário'}
                  </span>

                  <AccountBadge account={post.author} />
                </Link>

                <Link prefetch={false}
                  href={
                    post.author
                      ? `/perfil/${encodeURIComponent(
                          post.author.username
                        )}`
                      : '#'
                  }
                  className={`block truncate text-xs transition ${post.staff_observed ? 'font-bold text-red-500' : 'text-ui-accent/80 hover:text-ui-accent'}`}
                >
                  {post.staff_observed && <span title="Conta em observação pela moderação" aria-label="Conta em observação">! </span>}@{post.author?.username || 'usuario'}
                </Link>
                {post.author?.pronouns && <p className="break-words text-xs text-white/65">{post.author.pronouns}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                {expanded ? (
                  <time dateTime={post.created_at} className="text-[10px] text-white/65 sm:text-xs">
                    {formatPostDateTime(post.created_at)}
                  </time>
                ) : (
                  <a
                    href={'/feed?post=' + encodeURIComponent(post.id)}
                    aria-label={t("Abrir publicação")}
                    onClick={(event) => {
                      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      window.dispatchEvent(new CustomEvent('nooklie:open-post', { detail: post.id }));
                    }}
                    className="text-[10px] text-white/65 hover:text-ui-accent sm:text-xs"
                  >
                    <time dateTime={post.created_at} title={formatPostDateTime(post.created_at)}>{compactPostTime(post.created_at)}</time>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {viewerId && viewerId !== post.user_id && expanded && <ReportContentButton postId={post.id} />}
        {shareNotice && <p role="status" className="text-sm text-ui-accent">{shareNotice}</p>}
        {(Boolean(post.has_revisions) || viewerId === post.user_id) && <Suspense fallback={null}>
          <PostRevisions postId={post.id} body={post.body} canEdit={viewerId === post.user_id}
            edited={Boolean(post.has_revisions)} onSaved={body => onPostUpdated(post.id, { body, has_revisions: true })} />
        </Suspense>}
        <PostBody body={post.body} wordLimit={expanded ? undefined : 80} />
        {post.design_credit && <p className="mt-2 break-words text-xs text-[var(--ui-muted)]">Arte por {post.design_credit}</p>}
        {post.nookread?.length ? <nav className="mt-3 flex flex-wrap items-center gap-2" aria-label="Partes do NookReads">
          <strong className="text-sm text-ui-accent">NookReads</strong>
          {post.nookread.map(part => <button key={part.id} type="button" className="discovery-secondary"
            aria-current={part.id === post.id ? 'step' : undefined} disabled={part.id === post.id && expanded}
            onClick={() => window.dispatchEvent(new CustomEvent('nooklie:open-post', { detail: part.id }))}>
            Parte {part.position}
          </button>)}
        </nav> : null}
        {post.story_id && <FeedPreview><LinkedStoryCard storyId={post.story_id} /></FeedPreview>}
        <LinkedNewsCard slug={post.news_slug} />

        <PostMedia post={post} expanded={expanded} />
        {post.quote !== undefined && <QuotedPostCard quote={post.quote} onOpen={id =>
          window.dispatchEvent(new CustomEvent('nooklie:open-post', { detail: id }))} />}
        {saveError && <span role="alert" className="block text-sm text-rose-300">{saveError}</span>}

        <div className="feed-post-actions">
          <button
            type="button"
            onClick={toggleLike}
            aria-label="Curtir publicação"
            aria-pressed={liked}
            data-action-pop={animateLike && liked || undefined}
            disabled={liking}
            className={`renaissance-like group flex h-11 min-w-[64px] items-center justify-center gap-1.5 rounded-xl px-3 transition ${
              liked
                ? 'text-ui-accent'
                : 'text-white/45 hover:bg-white/[0.04] hover:text-ui-accent'
            }`}
          >
            <NooklieCloud size={21} outlined={!liked} />

            {likeCount > 0 && (
              <span className="text-[11px] font-semibold">
                {likeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label="Comentários da publicação"
            aria-expanded={commentsOpen}
            onClick={() => expanded ? replyInput.current?.focus() :
              window.dispatchEvent(new CustomEvent('nooklie:open-post', { detail: post.id }))}
            className="group flex h-11 min-w-[64px] items-center justify-center gap-1.5 rounded-xl px-3 text-white/45 transition hover:bg-white/[0.04] hover:text-ui-accent"
          >
            <CommentIcon />

            {post.comments_count > 0 && (
              <span className="text-[11px] font-semibold">
                {post.comments_count}
              </span>
            )}
          </button>

          <RepostActions postId={post.id} reposts={post.reposts_count} quotes={post.quotes_count}/>

          <button
            type="button"
            onClick={toggleSave}
            aria-label={post.saved?"Remover dos salvos":"Salvar publicação"}
            aria-pressed={post.saved}
            data-action-pop={animateSave || undefined}
            disabled={saving}
            className={`group flex h-11 min-w-[64px] items-center justify-center rounded-xl px-3 transition ${
              post.saved
                ? 'text-ui-accent'
                : 'text-white/45 hover:bg-white/[0.04] hover:text-ui-accent'
            }`}
          >
            <BookmarkIcon
              filled={post.saved}
            />
          </button>
          <button type="button" aria-label="Compartilhar publicação" onClick={async () => {const url = `${window.location.origin}/feed?post=${encodeURIComponent(post.id)}`; try {if(navigator.share) await navigator.share({url}); else {await navigator.clipboard.writeText(url); setShareNotice('Link da publicação copiado.');}} catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setShareNotice('Não foi possível compartilhar. Abra a publicação para copiar o endereço.'); }}}><Share2 size={20} aria-hidden="true"/></button>
        </div>
      </div>

      {commentsOpen && (
        <section className="feed-comments" ref={commentSection}>
          <h2 className="feed-comments-title">{t("Comentários")}</h2>
          {replyingTo && (
            <div className="feed-comment-replying">
              <span className="text-sm text-[var(--ui-muted)]">
                {t("Respondendo a")}{' '}
                <strong className="text-ui-accent">
                  @{
                    replyingTo.author?.username ||
                    'usuario'
                  }
                </strong>
              </span>

              <button
                type="button"
                onClick={() =>
                  setReplyingTo(null)
                }
                className="feed-comment-icon"
                aria-label="Cancelar resposta"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
          )}

          {commentError && <p role="alert" className="mb-2 text-sm text-rose-200">{commentError}</p>}
          <div className="feed-comment-compose">
            <div className="feed-comment-input-row">
              <textarea
                ref={replyInput}
                aria-label="Escrever resposta"
                value={commentText}
                onChange={(event) =>
                  setCommentText(
                    event.target.value.slice(
                      0,
                      2000
                    )
                  )
                }
                onKeyDown={(event) => {
                  if (
                    event.key ===
                      'Enter' &&
                    !event.shiftKey && !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    submitComment();
                  }
                }}
                placeholder={
                  replyingTo
                    ? 'Escreva sua resposta...'
                    : 'Escreva um comentário...'
                }
                rows={1}
                className="feed-comment-input"
              />

            </div>

          <div className="feed-comment-toolbar">
            <label className="feed-comment-icon" title={t("Anexar imagem")}>
              <ImagePlus size={20} aria-hidden="true" />
              <span className="sr-only">{t("Anexar imagem")}</span>
              <input type="file" className="sr-only" accept={feedImageTypes.join(',')} disabled={sendingComment} onChange={event => {
                const image = event.target.files?.[0];
                if (image && (!feedImageTypes.includes(image.type) || image.size > maxFeedUploadBytes)) {
                  setCommentError('Escolha uma imagem JPG, PNG, WebP ou GIF de até 4 MB.');
                } else if (image) { setCommentImage(image); setCommentError(''); }
                event.target.value = '';
              }} />
            </label>
            {commentImage && <button type="button" disabled={sendingComment} onClick={() => setCommentImage(null)}
              className="feed-comment-attachment" aria-label={`Remover imagem ${commentImage.name}`}>
              <span>{commentImage.name}</span><X size={15} aria-hidden="true" />
            </button>}
              <button
                type="button"
                onClick={submitComment}
                aria-label="Enviar comentário"
                disabled={
                  (!commentText.trim() && !commentImage) ||
                  sendingComment
                }
                className="feed-comment-send"
              >
                <SendIcon />
              </button>
          </div>
          </div>
          {commentsLoading ? (
            <div role="status" className="feed-comment-state">
              {t("Carregando comentários…")}
            </div>
          ) : mainComments.length ===
            0 ? (
            <p className="feed-comment-state">{t("Ainda não há comentários.")}</p>
          ) : (
            <div className="feed-comment-thread">
              {mainComments.map(comment => renderComment(comment))}
            </div>
          )}
        </section>
      )}
    </article>
  );
});

/* =========================================================
   MENU LATERAL DESKTOP
========================================================= */

function SideMenu({
  open,
  currentUser,
  onClose,
  onOpenCalendar,
}: {
  open: boolean;
  currentUser: CurrentUser | null;
  onClose: () => void;
  onOpenCalendar: () => void;
}) {
  const t = useTranslation();
  return (
    <aside
      className={`fixed left-0 top-0 z-[90] hidden h-screen overflow-hidden border-r border-white/[0.08] bg-[#100c11]/98 shadow-[20px_0_80px_rgba(0,0,0,0.45)] backdrop-blur-2xl transition-all duration-300 lg:flex ${
        open
          ? 'w-[285px]'
          : 'pointer-events-none w-0 border-r-0'
      }`}
    >
      <div className="flex min-w-[285px] flex-col">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-5">
          <Link
            href="/feed"
            className="flex items-center gap-3"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-ui-accent/15 bg-ui-accent/[0.06] text-ui-accent">
              <span className="relative inline-flex">
                <CloudIcon />
                <SantaHat />
              </span>
            </div>

            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.28em] text-ui-accent/70 font-nooklie-logo">
                Nooklie
              </p>

              <p className="mt-0.5 text-xs text-white/40">
                {t("Entre escritores")}
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/30 transition hover:bg-white/[0.05] hover:text-white"
            aria-label={t("Fechar menu")}
          >
            <CloseIcon />
          </button>
        </div>

        <Link
          href="/perfil"
          className="mx-4 mt-5 flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3 transition hover:border-ui-accent/20 hover:bg-white/[0.04]"
        >
          <Avatar
            profile={currentUser}
          />

          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              {currentUser?.display_name ||
                currentUser?.username ||
                'Usuário'}<AccountBadge account={currentUser} />
            </p>

            <p className="mt-0.5 truncate text-xs text-ui-accent/70">
              @{currentUser?.username ||
                'usuario'}
            </p>
          </div>
        </Link>

        <nav className="flex-1 overflow-y-auto px-3 py-5">
          <p className="px-4 pb-2 text-[9px] font-black uppercase tracking-[0.2em] text-white/20">
            {t("Navegação")}
          </p>

          <div className="space-y-1">
            <Link
              href="/feed"
              className="flex items-center gap-3 rounded-2xl bg-ui-accent/[0.08] px-4 py-3.5 text-sm font-bold text-ui-accent"
            >
              <HomeIcon />
              {t("Início")}
            </Link>

            <Link
              href="/minhas-historias"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <BookIcon />
              {t("Minhas histórias")}
            </Link>

            <Link
              href="/biblioteca"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <LibraryIcon />
              {t("Minha biblioteca")}
            </Link>

            <Link
              href="/listas-de-leitura"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <BookmarkMenuIcon />
              {t("Minhas listas de leitura")}
            </Link>

            <button
              type="button"
              onClick={onOpenCalendar}
              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <CalendarIcon />
              {t("Próximas atualizações")}
            </button>

            <Link
              href="/fandoms"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <UsersIcon />
              {t("Meus fandoms")}
            </Link>

            <Link
              href="/ler-depois"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <BookmarkMenuIcon />
              {t("Ler depois")}
            </Link>

            <Link
              href="/chat"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <MessageIcon />
              {t("Chat")}
            </Link>

            <Link
              href="/clubes"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <UsersIcon />
              {t("Clubes de fic")}
            </Link>

            <Link
              href="/configuracoes"
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/60 transition hover:bg-ui-accent/[0.07] hover:text-ui-accent"
            >
              <SettingsIcon />
              {t("Configurações")}
            </Link>
          </div>
        </nav>

        <div className="border-t border-white/[0.06] p-3">
          <Link
            href="/logout"
            className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/35 transition hover:bg-red-400/[0.05] hover:text-red-300"
          >
            <LogoutIcon />
            {t("Sair")}
          </Link>
        </div>
      </div>
    </aside>
  );
}

/* =========================================================
   MENU MOBILE
========================================================= */

function MobileDrawer({
  open,
  onClose,
  currentUser,
  onOpenCalendar,
}: {
  open: boolean;
  onClose: () => void;
  currentUser: CurrentUser | null;
  onOpenCalendar: () => void;
}) {
  const t = useTranslation();
  if (!open) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={onClose}
        className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-[2px] lg:hidden"
        aria-label={t("Fechar menu")}
      />

      <aside className="fixed left-0 top-0 z-[90] flex h-screen w-[84%] max-w-[360px] flex-col overflow-hidden rounded-r-[30px] border-r border-white/[0.08] bg-[#100c11] shadow-[20px_0_80px_rgba(0,0,0,0.45)] lg:hidden">
        <div className="border-b border-white/[0.06] px-5 pb-5 pt-6">
          <div className="flex items-center justify-between">
            <Link
              href="/feed"
              onClick={onClose}
              className="flex items-center gap-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-ui-accent/15 bg-ui-accent/[0.06] text-ui-accent">
                <CloudIcon />
              </div>

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-ui-accent/70 font-nooklie-logo">
                  Nooklie
                </p>

                <p className="mt-0.5 text-xs font-semibold text-white/45">
                  {t("Entre escritores")}
                </p>
              </div>
            </Link>

            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full text-white/35 transition hover:bg-white/[0.05] hover:text-white"
            >
              <CloseIcon />
            </button>
          </div>

          <Link
            href="/perfil"
            onClick={onClose}
            className="mt-6 flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3"
          >
            <Avatar
              profile={currentUser}
            />

            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white">
                {currentUser?.display_name ||
                  currentUser?.username ||
                  'Usuário'}<AccountBadge account={currentUser} />
              </p>

              <p className="mt-0.5 truncate text-xs text-ui-accent/70">
                @{currentUser?.username ||
                  'usuario'}
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            <Link
              href="/feed"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl bg-ui-accent/[0.08] px-4 py-3.5 text-sm font-bold text-ui-accent"
            >
              <HomeIcon />
              {t("Início")}
            </Link>

            <Link
              href="/minhas-historias"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <BookIcon />
              {t("Minhas histórias")}
            </Link>

            <Link
              href="/biblioteca"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <LibraryIcon />
              {t("Minha biblioteca")}
            </Link>

            <Link
              href="/listas-de-leitura"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <BookmarkMenuIcon />
              {t("Minhas listas de leitura")}
            </Link>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCalendar();
              }}
              className="flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-sm font-semibold text-white/65"
            >
              <CalendarIcon />
              {t("Próximas atualizações")}
            </button>

            <Link
              href="/fandoms"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <UsersIcon />
              {t("Meus fandoms")}
            </Link>

            <Link
              href="/ler-depois"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <BookmarkMenuIcon />
              {t("Ler depois")}
            </Link>

            <Link
              href="/chat"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <MessageIcon />
              {t("Chat")}
            </Link>

            <Link
              href="/clubes"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <UsersIcon />
              {t("Clubes de fic")}
            </Link>

            <Link
              href="/configuracoes"
              onClick={onClose}
              className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/65"
            >
              <SettingsIcon />
              {t("Configurações")}
            </Link>
          </div>
        </nav>

        <div className="border-t border-white/[0.06] p-3">
          <Link
            href="/logout"
            onClick={onClose}
            className="flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold text-white/40 hover:text-red-300"
          >
            <LogoutIcon />
            {t("Sair")}
          </Link>
        </div>
      </aside>
    </>
  );
}

/* =========================================================
   BUSCA DE USUÁRIOS
========================================================= */

function FeedSearchModal({
  open,
  query,
  setQuery,
  users,
  loading,
  currentUser,
  followingUsers,
  followLoading,
  onFollow,
  onClose,
}: {
  open: boolean;
  query: string;
  setQuery: (value: string) => void;
  users: FeedSearchUser[];
  loading: boolean;
  currentUser: CurrentUser | null;
  followingUsers: Record<string, boolean>;
  followLoading: string | null;
  onFollow: (user: FeedSearchUser) => void;
  onClose: () => void;
}) {
  const t = useTranslation();
  useEffect(() => {
    if (!open) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow =
      'hidden';

    const handleKeyDown = (
      event: KeyboardEvent
    ) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener(
      'keydown',
      handleKeyDown
    );

    return () => {
      document.body.style.overflow =
        previousOverflow;

      window.removeEventListener(
        'keydown',
        handleKeyDown
      );
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[300] flex items-start justify-center bg-black/75 p-3 pt-[8vh] backdrop-blur-md sm:p-6 sm:pt-[10vh]">
      <button
        type="button"
        onClick={onClose}
        className="absolute inset-0"
        aria-label="Fechar busca"
      />

      <div className="relative z-10 flex max-h-[80vh] w-full max-w-[620px] flex-col overflow-hidden rounded-[28px] border border-white/[0.09] bg-[#100c11] shadow-[0_30px_120px_rgba(0,0,0,0.65)]">
        <div className="border-b border-white/[0.06] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-ui-accent">
                {t("Encontrar pessoas")}
              </p>

              <h2 className="mt-1 text-xl font-black text-white">
                {t("Quem você quer encontrar?")}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/35 transition hover:bg-white/[0.05] hover:text-white"
              aria-label="Fechar busca"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.035] px-4 py-3 focus-within:border-ui-accent/35">
            <SearchIcon />

            <input
              autoFocus
              value={query}
              onChange={(event) =>
                setQuery(
                  event.target.value
                )
              }
              onKeyDown={(event) => {
                if (
                  event.key === 'Escape'
                ) {
                  onClose();
                }
              }}
              placeholder="Nome ou @username"
              className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/25"
            />

            {query && (
              <button
                type="button"
                onClick={() =>
                  setQuery('')
                }
                className="text-xs font-bold text-white/30 transition hover:text-white"
              >
                {t("Limpar")}
              </button>
            )}
          </div>
          <form action="/feed" className="mt-3 flex gap-2">
            <input name="tag" aria-label="Buscar hashtag no feed" maxLength={65} placeholder="# Buscar hashtag" className="nook-input min-w-0 flex-1" />
            <button className="discovery-secondary">{t("Buscar hashtag")}</button>
          </form>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {!query.trim() ? (
            <div className="flex min-h-[220px] items-center justify-center px-6 text-center">
              <div>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-ui-accent/15 bg-ui-accent/[0.05] text-ui-accent/60">
                  <SearchIcon />
                </div>

                <p className="mt-4 text-sm font-bold text-white/55">
                  {t("Pesquise por alguém")}
                </p>

                <p className="mt-1 text-xs leading-5 text-white/25">
                  {t("Digite um nome ou @username para encontrar escritores.")}
                </p>
              </div>
            </div>
          ) : loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(
                (item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 rounded-2xl p-3"
                  >
                    <div className="h-11 w-11 animate-pulse rounded-full bg-white/[0.06]" />

                    <div className="min-w-0 flex-1">
                      <div className="h-3 w-32 animate-pulse rounded bg-white/[0.06]" />
                      <div className="mt-2 h-2 w-20 animate-pulse rounded bg-white/[0.04]" />
                    </div>

                    <div className="h-9 w-20 animate-pulse rounded-full bg-white/[0.05]" />
                  </div>
                )
              )}
            </div>
          ) : users.length === 0 ? (
            <div className="flex min-h-[220px] items-center justify-center px-6 text-center">
              <div>
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/[0.07] bg-white/[0.025] text-white/25">
                  <UserIcon />
                </div>

                <p className="mt-4 text-sm font-bold text-white/55">
                  {t("Nenhuma pessoa encontrada.")}
                </p>

                <p className="mt-1 text-xs leading-5 text-white/25">
                  {t("Tente outro nome ou username.")}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {users.map((user) => {
                const isCurrentUser =
                  currentUser?.id ===
                  user.id;

                const isFollowing =
                  Boolean(
                    followingUsers[
                      user.id
                    ]
                  );

                const isLoading =
                  followLoading ===
                  user.id;

                return (
                  <div
                    key={user.id}
                    className="flex items-center gap-3 rounded-2xl p-3 transition hover:bg-white/[0.035]"
                  >
                    <Link
                      href={`/perfil/${encodeURIComponent(
                        user.username
                      )}`}
                      onClick={onClose}
                      className="shrink-0"
                    >
                      <Avatar
                        profile={user}
                      />
                    </Link>

                    <Link
                      href={`/perfil/${encodeURIComponent(
                        user.username
                      )}`}
                      onClick={onClose}
                      className="min-w-0 flex-1"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white transition hover:text-ui-accent">
                          {user.display_name ||
                            user.username}
                        </p>

                        <AccountBadge account={user} />
                      </div>

                      <p className="mt-0.5 truncate text-xs text-ui-accent/65">
                        @{user.username}
                      </p>
                    </Link>

                    {isCurrentUser ? (
                      <span className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-[10px] font-bold text-white/30">
                        {t("Você")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onFollow(user)
                        }
                        disabled={isLoading}
                        className={`shrink-0 rounded-full px-4 py-2 text-[10px] font-black transition ${
                          isFollowing
                            ? 'border border-white/[0.1] bg-white/[0.045] text-white/55 hover:border-red-400/20 hover:bg-red-400/[0.05] hover:text-red-300'
                            : 'bg-ui-action text-ui-on-action hover:brightness-110'
                        } disabled:cursor-wait disabled:opacity-50`}
                      >
                        {isLoading
                          ? '...'
                          : isFollowing
                            ? t('Seguindo')
                            : t('Seguir')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   FEED PAGE
========================================================= */

function FeedSearchLocation({ onChange }: { onChange: (open: boolean) => void }) {
  const searchParams = useSearchParams();
  const isOpen = searchParams.get('buscar') === '1';
  useEffect(() => onChange(isOpen), [isOpen, onChange]);
  return null;
}

const FeedTimeline = memo(function FeedTimeline({ posts, viewerId, onPostUpdated }: {
  posts: Post[];
  viewerId?: string;
  onPostUpdated: (id: string, changes: Partial<Post>) => void;
}) {
  return <div className="feed-post-list" role="list">
    {posts.map((post, index) => {
      const key = post.repost?.id || post.id;
      return <ViewportRow key={key} rowKey={key} initiallyMounted={index < 6}
        estimate={post.media?.length || post.image_url ? 410 : 210}>
        <FeedPost post={post} viewerId={viewerId} onPostUpdated={onPostUpdated} />
      </ViewportRow>;
    })}
  </div>;
});

export default function FeedPage() {
  const hidden = useFeedHidden();
  if (hidden) return <Suspense fallback={null}><HiddenFeed /></Suspense>;
  return <FeedShell />;
}

function HiddenFeed() {
  const query = useSearchParams();
  if (query.has('post') || (typeof location !== 'undefined' && location.hash.startsWith('#post-'))) return <FeedShell />;
  return <main className="nook-page">
    <h1>Feed oculto</h1>
    <Link href="/configuracoes" className="discovery-secondary mt-4">Alterar nas configurações</Link>
  </main>;
}

function FeedShell() {
  const t = useTranslation();
  const router = useRouter();
  const detailDialog = useRef<HTMLDialogElement>(null);
  const detailFromNotification = useRef(false);
  const detailClosingFromHistory = useRef(false);
  const [detailPost, setDetailPost] = useState<Post | null>(null);
  const [detailError, setDetailError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [feedScope, setFeedScope] = useState<'all' | 'following'>('all');
  const [activeClub, setActiveClub] = useState<string | null>(null);
  const [pinnedClubs, setPinnedClubs] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/writing-clubs?pinned=1',{ cache:'no-store',signal:controller.signal })
      .then(async response => { if (response.ok && !controller.signal.aborted) setPinnedClubs((await response.json()).clubs); })
      .catch(() => {});
    return () => controller.abort();
  },[]);
  const restorePages = useRef(1);
  const [quoteBody, setQuoteBody] = useState('');
  useEffect(() => {
    let controller: AbortController | undefined;
    async function open(id: string, fromNotification: boolean) {
      detailFromNotification.current = fromNotification;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      setDetailLoading(true);
      setDetailError('');
      setDetailPost(null);
      if (!detailDialog.current?.open) detailDialog.current?.showModal();
      try {
        const response = await fetch('/api/nook-posts/detail?id=' + encodeURIComponent(id), { cache: 'no-store', signal: request.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Publicação indisponível.');
        if (!request.signal.aborted) setDetailPost(data.post);
      } catch (error) {
        if (!request.signal.aborted) setDetailError(error instanceof Error ? error.message : 'Não foi possível abrir.');
      } finally {
        if (!request.signal.aborted) setDetailLoading(false);
      }
    }
    const dialog = detailDialog.current;
    const cancel = () => controller?.abort();
    function openFromFeed(event: Event) {
      const id = (event as CustomEvent<string>).detail;
      const url = new URL(window.location.href);
      const alreadyOpen = Boolean(dialog?.open);
      url.searchParams.delete(notificationReturnParam);
      url.searchParams.delete('reply');
      url.searchParams.set('post', id);
      if (url.hash.startsWith('#post-')) url.hash = '';
      const previous = window.history.state;
      const state = { ...previous };
      const android = document.documentElement.hasAttribute('data-nooklie-android');
      if (alreadyOpen || android) window.history.replaceState(state, '', url);
      else window.history.pushState({ ...state, nookFeedDetail: true }, '', url);
      void open(id, false);
    }
    function syncDetail() {
      if (window.location.pathname !== '/feed') return;
      const url = new URL(window.location.href);
      const post = url.searchParams.get('post') || url.hash.match(/^#post-(.+)$/)?.[1];
      if (post) {
        void open(post, url.searchParams.get(notificationReturnParam) === 'notificacoes');
      } else if (dialog?.open) {
        detailClosingFromHistory.current = true;
        dialog.close();
      }
    }
    dialog?.addEventListener('close', cancel);
    window.addEventListener('nooklie:open-post', openFromFeed);
    window.addEventListener('popstate', syncDetail);
    const url = new URL(window.location.href);
    const tag = normalizeHashtag(url.searchParams.get('tag') || '');
    const feedHistory = window.history.state?.nookFeed;
    if (feedHistory?.tag === tag) {
      restorePages.current = Math.max(1, Number(feedHistory.pages) || 1);
      if (feedHistory.scope === 'following') setFeedScope('following');
    }
    const club = url.searchParams.get('clube');
    if (club && /^[0-9a-f-]{36}$/i.test(club)) setActiveClub(club);
    setActiveTag(tag);
    syncDetail();
    const weeklyQuestion = url.searchParams.get('pergunta-semanal')?.trim().slice(0, 500);
    if (weeklyQuestion) {
      const discussion = new URL('/entre-nooks?view=week', url.origin);
      setQuoteBody(`Pergunta da semana do Entre Nooks\n\n${weeklyQuestion}\n\n${discussion.href}\n\nMinha resposta:\n`);
      setComposerOpen(true);
      url.searchParams.delete('pergunta-semanal');
      window.history.replaceState(window.history.state, '', url);
    }
    const quotePost = url.searchParams.get('quotePost');
    const quoteReply = url.searchParams.get('quoteReply');
    if (quotePost && quoteReply && [quotePost, quoteReply].every(value => /^[0-9a-f-]{36}$/i.test(value))) {
      const link = new URL('/feed', url.origin);
      link.searchParams.set('post', quotePost);
      link.searchParams.set('reply', quoteReply);
      setQuoteBody(link.href);
      setComposerOpen(true);
      url.searchParams.delete('quotePost');
      url.searchParams.delete('quoteReply');
      window.history.replaceState(window.history.state, '', url);
    }
    return () => {
      cancel();
      dialog?.removeEventListener('close', cancel);
      window.removeEventListener('nooklie:open-post', openFromFeed);
      window.removeEventListener('popstate', syncDetail);
    };
  }, []);

  const [posts, setPosts] =
    useState<Post[]>([]);
  const [feedCursor, setFeedCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const feedRequest = useRef<AbortController | null>(null);
  const loadedTimeline = useRef<{ key: string; pages: number; cursor: string | null } | null>(null);

  const [
    currentUser,
    setCurrentUser,
  ] = useState<CurrentUser | null>(
    null
  );

  const mutedWordsKey = currentUser ? feedMutedWordsKey(currentUser.id) : '';
  const [mutedWords, setMutedWords] = useState({ key: '', value: '' });
  const visibleMutedWords = mutedWords.key === mutedWordsKey ? mutedWords.value : '';
  useEffect(() => {
    if (!mutedWordsKey) return;
    const readMutedWords = () => {
      try {
        setMutedWords({ key: mutedWordsKey, value: localStorage.getItem(mutedWordsKey) ?? '' });
      } catch {
        setMutedWords({ key: mutedWordsKey, value: '' });
      }
    };
    readMutedWords();
    window.addEventListener('storage', readMutedWords);
    window.addEventListener('pageshow', readMutedWords);
    return () => {
      window.removeEventListener('storage', readMutedWords);
      window.removeEventListener('pageshow', readMutedWords);
    };
  }, [mutedWordsKey]);

  const [
    stories,
    setStories,
  ] = useState<UserStory[]>([]);

  const [
    activeStory,
    setActiveStory,
  ] = useState<UserStory | null>(
    null
  );
  const closeStory = useCallback(() => setActiveStory(null), []);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    refreshing,
    setRefreshing,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState('');

  const [
    composerOpen,
    setComposerOpen,
  ] = useState(false);

  const [
    storyComposerOpen,
    setStoryComposerOpen,
  ] = useState(false);

  /* =======================================================
     BUSCA
  ======================================================= */

  const [
    searchOpen,
    setSearchOpen,
  ] = useState(false);

  const [
    searchQuery,
    setSearchQuery,
  ] = useState('');

  const [
    searchUsers,
    setSearchUsers,
  ] = useState<FeedSearchUser[]>([]);

  const [
    searchLoading,
    setSearchLoading,
  ] = useState(false);

  const [
    followLoading,
    setFollowLoading,
  ] = useState<string | null>(null);

  const [
    followingUsers,
    setFollowingUsers,
  ] = useState<
    Record<string, boolean>
  >({});

  /* =======================================================
     USUÁRIO LOGADO
  ======================================================= */

  useEffect(() => {
    let active = true;
    void fetchAuthSummary().then(async response => {
      if (!active) return;
      const data = await response.json();
      if (active) setCurrentUser(response.ok && data.authenticated ? data.user ?? null : null);
    }).catch(error => {
      if (!active) return;
      console.error('Erro ao carregar usuário:', error);
      setCurrentUser(null);
    });
    return () => { active = false; };
  }, []);

  /* =======================================================
     BUSCAR USUÁRIOS
  ======================================================= */

  useEffect(() => {
    if (!searchOpen) return;
    const query = searchQuery.trim();
    if (!query) {
      setSearchUsers([]);
      setSearchLoading(false);
      return;
    }

    const controller = new AbortController();
    setSearchLoading(true);
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, profiles: '1' });
        const response = await fetch('/api/explore?' + params, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Não foi possível pesquisar usuários.');
        const data = await response.json();
        if (controller.signal.aborted) return;

        const users: FeedSearchUser[] = Array.isArray(data.users) ? data.users : [];
        setSearchUsers(users);
        setFollowingUsers(Object.fromEntries(users.map(user => [user.id, Boolean(user.is_following)])));
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Erro ao pesquisar usuários:', error);
        setSearchUsers([]);
      } finally {
        if (!controller.signal.aborted) setSearchLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [searchOpen, searchQuery]);

  async function handleFollow(
    user: FeedSearchUser
  ) {
    if (
      !currentUser ||
      currentUser.id === user.id ||
      followLoading === user.id
    ) {
      return;
    }

    const currentlyFollowing =
      Boolean(
        followingUsers[user.id]
      );

    setFollowLoading(
      user.id
    );

    setFollowingUsers(
      (current) => ({
        ...current,
        [user.id]:
          !currentlyFollowing,
      })
    );

    try {
      const response =
        await fetch(
          '/api/follows',
          {
            method:
              currentlyFollowing
                ? 'DELETE'
                : 'POST',
            headers: {
              'Content-Type':
                'application/json',
            },
            body: JSON.stringify({
              following_id:
                user.id,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            'Não foi possível alterar o seguimento.'
        );
      }

      const following =
        typeof data.following ===
        'boolean'
          ? data.following
          : typeof data.is_following ===
              'boolean'
            ? data.is_following
            : !currentlyFollowing;

      setFollowingUsers(
        (current) => ({
          ...current,
          [user.id]:
            following,
        })
      );
    } catch (error) {
      console.error(
        'Erro ao seguir usuário:',
        error
      );

      setFollowingUsers(
        (current) => ({
          ...current,
          [user.id]:
            currentlyFollowing,
        })
      );

      alert(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar o seguimento.'
      );
    } finally {
      setFollowLoading(null);
    }
  }

  /* =======================================================
     FEED
  ======================================================= */

  function switchFeedScope(scope: 'all' | 'following') {
    if (scope === feedScope && !activeClub) return;
    if (activeClub) {
      const url = new URL(window.location.href);
      url.searchParams.delete('clube');
      window.history.replaceState(window.history.state,'',url);
      setActiveClub(null);
    }
    restorePages.current = 1;
    window.history.replaceState({ ...window.history.state, nookFeed: { tag: activeTag, scope, pages: 1 } }, '');
    setFeedScope(scope);
  }

  const loadFeed = useCallback(async (showRefresh = false, before?: string) => {
    if (activeTag === null || (before && feedRequest.current)) return;
    feedRequest.current?.abort();
    const controller = new AbortController();
    feedRequest.current = controller;
    const key = JSON.stringify([feedScope, activeTag, activeClub]);
    const currentTimeline = loadedTimeline.current?.key === key ? loadedTimeline.current : null;
    const background = !before && Boolean(currentTimeline);
    setLoadingOlder(Boolean(before));
    setRefreshing(background);
    setLoading(!before && !background);
    if (!before && !background) {
      setFeedCursor(null);
      setPosts([]);
    }
    setError('');

    try {
      const params = new URLSearchParams();
      if (activeTag) params.set('tag', activeTag);
      if (activeClub) params.set('club',activeClub);
      else if (feedScope === 'following') params.set('scope', 'following');
      let cursor = before;
      const total = before || showRefresh || background ? 1 : restorePages.current;
      const incoming: Post[] = [];
      let nextCursor: string | null = null;
      let pages = 0;
      for (; pages < total; pages++) {
        if (cursor) params.set('before', cursor);
        const query = params.toString();
        const response = await fetch(query ? '/api/feed?' + query : '/api/feed', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Não foi possível carregar o Feed.');
        if (controller.signal.aborted) return;
        incoming.push(...(data.posts || []));
        nextCursor = data.next_cursor ?? null;
        if (!nextCursor || nextCursor === cursor) {
          pages++;
          break;
        }
        cursor = nextCursor;
      }
      const postKey = (post: Post) => post.repost?.id || post.id;
      const fresh = [...new Map(incoming.map(post => [postKey(post), post])).values()];
      const newestPageKeys = new Set(fresh.map(postKey));
      const lastFreshKey = fresh.length ? postKey(fresh[fresh.length - 1]) : undefined;
      // Keep the older pages and their cursor while the first page overlaps them.
      const keepOlder = background && currentTimeline && currentTimeline.pages > 1 && nextCursor && lastFreshKey;
      setPosts(current => {
        if (before) {
          const existingKeys = new Set(current.map(postKey));
          return [...current, ...fresh.filter(post => !existingKeys.has(postKey(post)))];
        }
        if (!keepOlder) return fresh;
        const overlap = current.findIndex(post => postKey(post) === lastFreshKey);
        const older = overlap === -1 ? current : current.slice(overlap + 1);
        return [...fresh, ...older.filter(post => !newestPageKeys.has(postKey(post)))];
      });
      const pageCount = before ? (currentTimeline?.pages ?? 1) + 1 : keepOlder ? currentTimeline.pages : pages;
      const cursorToLoad = keepOlder ? currentTimeline.cursor : nextCursor;
      loadedTimeline.current = { key, pages: pageCount, cursor: cursorToLoad };
      const state = window.history.state;
      restorePages.current = 1;
      if (window.location.pathname === '/feed') {
        window.history.replaceState({ ...state, nookFeed: { tag: activeTag, scope: feedScope, pages: pageCount } }, '');
      }
      setFeedCursor(cursorToLoad);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Não foi possível carregar o Feed.');
      }
    } finally {
      if (feedRequest.current === controller) {
        feedRequest.current = null;
        setLoading(false);
        setRefreshing(false);
        setLoadingOlder(false);
      }
    }
  }, [feedScope, activeTag, activeClub]);

  /* =======================================================
     STORIES
  ======================================================= */

  const storiesLastLoaded = useRef(0);
  const loadStories =
    useCallback(async () => {
      try {
        const response =
          await fetch(
            '/api/stories',
            {
              cache: 'no-store',
            }
          );

        if (!response.ok) {
          return;
        }

        storiesLastLoaded.current = Date.now();
        const data =
          await response.json();

        const incomingStories =
          Array.isArray(data)
            ? data
            : data.stories;

        if (
          Array.isArray(
            incomingStories
          )
        ) {
          setStories(
            incomingStories
          );
        }
      } catch {
        // Stories não devem impedir o carregamento do Feed.
      }
    }, []);

  useEffect(() => {
    const nextExpiry = stories.reduce((earliest, story) => {
      const expiry = Date.parse(story.expires_at ?? '');
      return Number.isFinite(expiry) ? Math.min(earliest, expiry) : earliest;
    }, Infinity);
    if (!Number.isFinite(nextExpiry)) return;

    const timer = window.setTimeout(() => {
      const now = Date.now();
      const expired = (story: UserStory) => Date.parse(story.expires_at ?? '') <= now;
      setStories(current => current.filter(story => !expired(story)));
      setActiveStory(current => current && expired(current) ? null : current);
    }, Math.max(0, nextExpiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [stories]);

  /* =======================================================
     CARREGAMENTO INICIAL
  ======================================================= */

  useEffect(() => {
    if (loading || storiesLastLoaded.current) return;
    void loadStories();
  }, [loading, loadStories]);

  useEffect(() => {
    void loadFeed();
    return () => {
      feedRequest.current?.abort();
      feedRequest.current = null;
    };
  }, [loadFeed]);

  /* =======================================================
     ATUALIZAÇÃO AO VOLTAR PARA A ABA
  ======================================================= */

  useEffect(() => {
    const handleVisibility =
      () => {
        if (
          document.visibilityState === 'visible' && Date.now() - storiesLastLoaded.current > 60_000
        ) {
          loadStories();
        }
      };

    document.addEventListener(
      'visibilitychange',
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        'visibilitychange',
        handleVisibility
      );
    };
  }, [
    loadStories,
  ]);

  useEffect(()=>{const refresh=()=>void loadFeed(true);window.addEventListener('nooklie:reposts-changed',refresh);return()=>window.removeEventListener('nooklie:reposts-changed',refresh);},[loadFeed]);
  const updatePost = useCallback(function updatePost(
    postId: string,
    changes: Partial<Post>
  ) {
    setPosts(
      (current) =>
        current.map((post) =>
          post.id === postId
            ? {
                ...post,
                ...changes,
              }
            : post
        )
    );
  }, []);

  const pullStart = useRef<{ x: number; y: number } | null>(null);
  const [pullStage, setPullStage] = useState<0 | 1 | 2>(0);
  const canRefresh = !loading && !refreshing && !loadingOlder;

  function cancelPull() {
    pullStart.current = null;
    setPullStage(0);
  }

  function startPull(event: TouchEvent<HTMLElement>) {
    if (!canRefresh || window.scrollY > 1 || event.touches.length !== 1 ||
        !(event.target instanceof Element) ||
        event.target.closest('a,button,summary,input,textarea,select,dialog,video,[data-motion-gesture]')) return;
    const touch = event.touches[0];
    pullStart.current = { x: touch.clientX, y: touch.clientY };
  }

  function movePull(event: TouchEvent<HTMLElement>) {
    const start = pullStart.current;
    if (!start) return;
    if (event.touches.length !== 1 || window.scrollY > 1) {
      cancelPull();
      return;
    }
    const touch = event.touches[0];
    const dy = touch.clientY - start.y;
    const dx = Math.abs(touch.clientX - start.x);
    if (dy < -10 || (dx > 14 && dx > dy)) {
      cancelPull();
      return;
    }
    setPullStage(dy >= 72 ? 2 : dy >= 20 ? 1 : 0);
  }

  function finishPull(event: TouchEvent<HTMLElement>) {
    const start = pullStart.current;
    const touch = event.changedTouches[0];
    cancelPull();
    if (!start || !touch || !canRefresh || window.scrollY > 1) return;
    const dy = touch.clientY - start.y;
    if (dy >= 72 && dy > Math.abs(touch.clientX - start.x) * 1.35) void loadFeed(true);
  }

  const visiblePosts = useMemo(() => {
    const normalizeWords = (value: string) => ' ' + value.normalize('NFD')
      .replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
    const terms = visibleMutedWords.split(/[,\n]/).map(normalizeWords).filter(term => term.trim());
    if (!terms.length) return posts;
    return posts.filter(post => {
      const content = normalizeWords([post.body, post.quote?.body, post.repost?.comment].filter(Boolean).join(' '));
      return !terms.some(term => content.includes(term));
    });
  }, [posts, visibleMutedWords]);

  return (
    <main data-social-page="feed" data-scroll-pending={loading || activeTag === null ? '' : undefined} className="feed-page workspace-page"
      onTouchStart={startPull} onTouchMove={movePull} onTouchEnd={finishPull} onTouchCancel={cancelPull}>
      {(pullStage > 0 || refreshing) && <div className="feed-pull-indicator" role="status">
        {refreshing ? <RefreshCw size={17} className="animate-spin" aria-hidden="true" />
          : <ArrowDown size={17} aria-hidden="true" />}
        {refreshing ? 'Atualizando…' : pullStage === 2 ? 'Solte para atualizar' : 'Puxe para atualizar'}
      </div>}
      <button type="button" className="feed-keyboard-refresh editorial-action" disabled={!canRefresh}
        onClick={() => void loadFeed(true)}>{t("Atualizar feed")}</button>

      {activeStory && <StoryViewer
        key={activeStory.id}
        viewerId={currentUser?.id}
        onVote={(id, choice, totals) => setStories(current => current.map(item =>
          item.id === id && item.poll ? { ...item, poll: { ...item.poll, choice, totals } } : item))}
        story={activeStory}
        stories={stories}
        onSelect={setActiveStory}
        onClose={closeStory}
      />}

      {/* =================================================
          BUSCA
      ================================================= */}

      <Suspense fallback={null}><FeedSearchLocation onChange={setSearchOpen} /></Suspense>
      <FeedSearchModal
        open={searchOpen}
        query={searchQuery}
        setQuery={setSearchQuery}
        users={searchUsers}
        loading={searchLoading}
        currentUser={currentUser}
        followingUsers={followingUsers}
        followLoading={followLoading}
        onFollow={handleFollow}
        onClose={() => {
          setSearchOpen(false);
          const url = new URL(window.location.href);
          url.searchParams.delete('buscar');
          window.history.replaceState(window.history.state, '', url);
          setSearchQuery('');
          setSearchUsers([]);
        }}
      />

      {/* =================================================
          CONTEÚDO
      ================================================= */}

      <div className="feed-workspace">
        <header className="workspace-hero feed-workspace-header" aria-labelledby="feed-title">
          <div className="editorial-feed-title">
            <h1 id="feed-title">{t("Feed")}</h1>
            <NooklieCloud className="editorial-feed-cloud" outlined />
            {currentUser && (
              <button type="button" className="editorial-action" data-primary onClick={() => setComposerOpen(true)}>
                <Plus size={19} aria-hidden="true" /> {t("Criar publicação")}
              </button>
            )}
          </div>
        </header>
        <aside className="feed-workspace-aside">
          <button type="button" className="feed-search-trigger" onClick={() => setSearchOpen(true)}>
            <Search size={18} aria-hidden="true" /> {t("Buscar no feed")}
          </button>
          <nav className="editorial-shortcuts" aria-label="Atalhos do feed">
            <EditorialShortcut href="/calendario" icon={CalendarDays}>{t("Calendário")}</EditorialShortcut>
            <EditorialShortcut href="/nookview" icon={Sparkles}>Nookview</EditorialShortcut>
          </nav>
        </aside>
        <div className="feed-workspace-timeline">
        <StoriesRow
          stories={stories}
          currentUser={currentUser}
          onOpen={setActiveStory}
          onCreateStory={() => setStoryComposerOpen(true)}
        />
        <nav className="feed-timeline-tabs" aria-label="Explorar publicações"><button type="button" aria-pressed={!activeClub && feedScope === 'all'} onClick={() => switchFeedScope('all')}>{t("Feed")}</button><button type="button" aria-pressed={!activeClub && feedScope === 'following'} onClick={() => switchFeedScope('following')}>{t("Seguindo")}</button>
          {pinnedClubs.map(club => <a key={club.id} href={`/feed?clube=${club.id}`} aria-current={activeClub===club.id ? 'page' : undefined}>{club.name}</a>)}
          <Link prefetch={false} href="/clubes">{t("Clubes")}</Link></nav>
        {activeTag && <Link href="/feed" className="my-3 inline-flex rounded-full border border-ui-accent/30 px-3 py-2 text-sm text-ui-accent">#{activeTag} · Limpar filtro</Link>}
          <div>

          {/* ERROR */}

          {error && (
            <div className="mb-6 rounded-2xl border border-red-400/15 bg-red-400/[0.05] px-5 py-4">
              <p className="text-sm font-semibold text-red-300">
                {error}
              </p>

              <button
                type="button"
                onClick={() =>
                  loadFeed()
                }
                className="mt-2 text-xs font-bold text-red-300 underline underline-offset-2"
              >
                {t("Tentar novamente")}
              </button>
            </div>
          )}

          {/* MURAL */}

          <h2 className="sr-only">{t("Publicações da comunidade")}</h2>
          {loading ? (
            <div className="w-full space-y-5">
              <span className="sr-only" role="status">{t("Carregando publicações…")}</span>
              {[1, 2, 3].map(item => <article key={item} aria-hidden="true" className="feed-post">
                <div className="feed-post-content">
                  <div className="flex items-center gap-3">
                    <div className="nook-skeleton size-11 rounded-full" />
                    <div className="space-y-2">
                      <div className="nook-skeleton h-3 w-32 rounded" />
                      <div className="nook-skeleton h-2 w-20 rounded" />
                    </div>
                  </div>
                  <div className="nook-skeleton mt-5 h-3 w-4/5 rounded" />
                  <div className="nook-skeleton mt-3 h-3 w-3/5 rounded" />
                  {item === 2 && <div className="nook-skeleton mt-4 aspect-video rounded-xl" />}
                  <div className="feed-post-actions">
                    {[1, 2, 3, 4].map(action => <span key={action} className="nook-skeleton mx-auto size-5 rounded-full" />)}
                  </div>
                </div>
              </article>)}
            </div>
          ) : visiblePosts.length === 0 && posts.length > 0 ? (
            <p role="status" className="my-5 text-sm text-[var(--ui-muted)]">{t("As publicações carregadas contêm palavras silenciadas.")}</p>
          ) : posts.length === 0 ? (
            <div className="flex min-h-[45vh] items-center justify-center rounded-[26px] border border-white/[0.06] bg-white/[0.015]">
              <div className="max-w-md px-6 text-center">
                <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-ui-accent/15 bg-ui-accent/[0.05] text-ui-accent/50">
                  <CloudIcon />
                </div>

                <h2 className="mt-6 text-xl font-black text-white">
                  {t("O Mural está quieto.")}
                </h2>

                <p className="mt-2 text-sm leading-6 text-white/35">
                  Ainda não há publicações por
                  aqui. Quando os escritores
                  começarem a postar, elas
                  aparecerão aqui.
                </p>
              </div>
            </div>
          ) : (
            <FeedTimeline posts={visiblePosts} viewerId={currentUser?.id} onPostUpdated={updatePost} />
          )}
          {!loading && feedCursor && (
            <button
              type="button"
              disabled={loadingOlder || refreshing}
              onClick={() => void loadFeed(false, feedCursor)}
              className="mt-5 min-h-11 w-full rounded-full border border-ui-accent/20 px-4 font-semibold text-ui-accent disabled:opacity-50"
            >
              {loadingOlder ? t('Carregando publicações…') : 'Carregar mais publicações'}
            </button>
          )}
        </div>

        </div>
      </div>

      {/* =====================================================
          NOVA PUBLICAÇÃO
      ===================================================== */}

      <Suspense fallback={<p role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[var(--ui-surface)] px-4 py-2 text-sm shadow-lg">{t("Abrindo editor…")}</p>}>
        {composerOpen && (
          <NookPostComposer
            key={quoteBody || 'feed-composer'}
            author={currentUser}
            initialBody={quoteBody}
            open
            onClose={() => { setComposerOpen(false); setQuoteBody(''); }}
            onPublished={() => void loadFeed(true)}
          />
        )}
        {storyComposerOpen && (
          <StoryComposer
            open
            avatar={<Avatar profile={currentUser} size="large" />}
            onClose={() => setStoryComposerOpen(false)}
            onPublished={() => void loadStories()}
          />
        )}
      </Suspense>

      <dialog ref={detailDialog} data-motion-sheet className="nook-dialog feed-detail" aria-labelledby="feed-detail-title" onClose={() => {
        if (detailClosingFromHistory.current) {
          detailClosingFromHistory.current = false;
          return;
        }
        const android = document.documentElement.hasAttribute('data-nooklie-android');
        if (detailFromNotification.current && !android) {
          detailFromNotification.current = false;
          router.replace(notificationsPath);
          return;
        }
        if (window.history.state?.nookFeedDetail && !android) {
          window.history.back();
          return;
        }
        const url = new URL(window.location.href);
        url.searchParams.delete('post');
        url.searchParams.delete('reply');
        url.searchParams.delete(notificationReturnParam);
        if (url.hash.startsWith('#post-')) url.hash = '';
        window.history.replaceState({ ...window.history.state, nookFeedDetail: undefined }, '', url);
      }}>
        <button type="button" className="nook-sheet-handle" aria-label="Fechar publicação" onClick={() => detailDialog.current?.close()} />
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-[#1b121c] p-3">
          <button type="button" onClick={() => detailDialog.current?.close()} className="workspace-icon-action" aria-label={t("Voltar")}><ArrowLeft size={20} aria-hidden="true" /></button>
          <h2 id="feed-detail-title" className="font-bold">{t("Publicação")}</h2>
        </header>
        {detailLoading&&<p role="status">{t("Carregando publicação…")}</p>}{detailError&&<p role="alert">{detailError}</p>}{detailPost&&<FeedPost key={detailPost.id} expanded post={detailPost} viewerId={currentUser?.id} onPostUpdated={(id,changes)=>{setDetailPost(old=>old?{...old,...changes}:old);updatePost(id,changes);}}/>}
      </dialog>
    </main>
  );
}
