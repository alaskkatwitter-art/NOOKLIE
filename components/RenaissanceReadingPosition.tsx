'use client';

import { ScrollProgress, ScrollProgressProvider } from '@animate-ui/react/primitives/scroll-progress';
import { renaissanceNavigation } from '@/lib/motion/renaissance';

export default function RenaissanceReadingPosition() {
  if (!renaissanceNavigation) return null;

  return <div className="renaissance-reading-position" aria-hidden="true">
    <ScrollProgressProvider global direction="vertical">
      <ScrollProgress mode="scaleX" />
    </ScrollProgressProvider>
  </div>;
}
