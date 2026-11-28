import Link from 'next/link';
import { ArrowUpRight, Compass, Feather, Flame, Heart, Music2, Search, Sparkles, Theater, WandSparkles, Zap } from 'lucide-react';

const categoryIcons = {
  'House of the Dragon': Flame,
  'Game of Thrones': Theater,
  'Harry Potter': WandSparkles,
  Marvel: Zap,
  DC: Zap,
  'K-pop': Music2,
  Romance: Heart,
  Fantasia: WandSparkles,
  Drama: Theater,
  Aventura: Compass,
  Mistério: Search,
  Terror: Flame,
  Comédia: Sparkles,
  Ficção: Feather,
};

const tones = ['rose', 'violet', 'blue', 'peach', 'mint', 'violet'];

export function DiscoveryCategory({ title, href, index, description }: {
  title: string;
  href: string;
  index: number;
  description?: string;
}) {
  const Icon = categoryIcons[title as keyof typeof categoryIcons] ?? Compass;
  return (
    <Link href={href} className="discovery-category" data-tone={tones[index % tones.length]}>
      <span className="discovery-category-icon"><Icon size={19} aria-hidden="true" /></span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        {description && <span className="mt-1 block text-sm leading-5 text-white/65">{description}</span>}
      </span>
      <ArrowUpRight className="discovery-category-arrow" size={16} aria-hidden="true" />
    </Link>
  );
}
