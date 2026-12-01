import type { ReactNode } from 'react';

export default function StoryMoodBubble({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`story-mood-bubble ${className}`}>
      <span className="story-mood-text">{children}</span>
    </span>
  );
}
