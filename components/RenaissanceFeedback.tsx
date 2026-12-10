'use client';

import { Fade } from '@animate-ui/react/primitives/effects/fade';
import { renaissanceNavigation } from '@/lib/motion/renaissance';

export default function RenaissanceFeedback({ message }: { message: string }) {
  if (!renaissanceNavigation) return message ? <p role="status" className="mt-5 text-sm leading-7 text-ui-accent">{message}</p> : null;

  return <div role="status" className="renaissance-feedback">
    {message && <Fade asChild key={message} initialOpacity={0.7} transition={{ duration: 0.18 }}>
      <p>{message}</p>
    </Fade>}
  </div>;
}
