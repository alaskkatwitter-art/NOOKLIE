import Link from 'next/link';
import AccountBadge from '@/components/AccountBadge';
import { contentMediaUrl } from '@/lib/security/content-media';

export type QuotedPost = {
  id: string;
  body: string | null;
  image_url: string | null;
  author: { username: string; display_name: string | null; avatar_url?: string | null; verified?: boolean; is_official?: boolean } | null;
  media: { id: string; media_url: string }[];
};

export default function QuotedPostCard({ quote, onOpen }: { quote: QuotedPost | null; onOpen?: (id: string) => void }) {
  if (!quote) return <p className="feed-quote feed-quote-unavailable">Publicação citada indisponível.</p>;
  const images = quote.media.length ? quote.media : quote.image_url ? [{ id: quote.id, media_url: quote.image_url }] : [];
  return (
    <Link href={'/feed?post=' + quote.id} prefetch={false} className="feed-quote" onClick={event => {
      if (!onOpen || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onOpen(quote.id);
    }}>
      {quote.author && (
        <div className="feed-quote-author">
          {quote.author.avatar_url && <img src={contentMediaUrl(quote.author.avatar_url)} alt=""
            className="size-5 rounded-full object-cover" loading="lazy" decoding="async" />}
          <strong>{quote.author.display_name || quote.author.username}</strong>
          <AccountBadge account={quote.author} />
          <span>@{quote.author.username}</span>
        </div>
      )}
      {quote.body && <p>{quote.body}</p>}
      {!!images.length && <div className="feed-quote-media">
        {images.map(image => <img key={image.id} src={contentMediaUrl(image.media_url, 'feed')} alt=""
          loading="lazy" decoding="async" />)}
      </div>}
      {!quote.body && !images.length && <p>Abrir publicação citada</p>}
    </Link>
  );
}
