import Link from 'next/link';
import AccountBadge from './AccountBadge';
import AnimatedProfileImage from './AnimatedProfileImage';
import type { ProfileAnimation } from '@/lib/profile/animation';
import { contentMediaUrl } from '@/lib/security/content-media';
export type RepostAuthor = {
  username: string;
  pronouns?: string | null;
  display_name: string | null;
  avatar_url?: string | null;
  avatar_animation?: ProfileAnimation | null;
  verified?: boolean;
  is_official?: boolean;
};
export default function RepostAttribution({
  author,
  comment,
}: {
  author: RepostAuthor;
  comment: string | null;
}) {
  return (
    <div className="flex gap-3 py-3">
      <Link prefetch={false}
        href={'/perfil/' + encodeURIComponent(author.username)}
        className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ui-accent/15 text-ui-accent"
      >
        {author.avatar_animation ? (
          <AnimatedProfileImage poster={author.avatar_url} animation={author.avatar_animation}
            kind="avatar" className="size-full" alt={'Foto de @' + author.username} loading="lazy" />
        ) : author.avatar_url ? (
          <img
            src={contentMediaUrl(author.avatar_url)}
            loading="lazy"
            decoding="async"
            alt={'Foto de @' + author.username}
            className="h-full w-full object-cover"
          />
        ) : (
          author.username[0]?.toUpperCase()
        )}
      </Link>
      <div className="min-w-0 flex-1">
        <Link prefetch={false}
          href={'/perfil/' + encodeURIComponent(author.username)}
          className="font-bold text-white"
        >
          {author.display_name || author.username}
          <AccountBadge account={author} />
          <span className="ml-2 text-xs font-normal text-white/45">
            @{author.username}
          </span>
        </Link>
        {author.pronouns && <p className="break-words text-xs text-white/65">{author.pronouns}</p>}
        <p className="text-xs text-ui-accent">
          Nooklou {comment ? 'com comentário' : 'esta publicação'}
        </p>
        {comment && (
          <p className="mt-2 whitespace-pre-wrap break-words leading-7">
            {comment}
          </p>
        )}
      </div>
    </div>
  );
}
