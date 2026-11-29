import Link from 'next/link';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export default function EditorialShortcut({ href, icon: Icon, children }: {
  href: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <Link prefetch={false} href={href} className="editorial-shortcut">
      <Icon className="editorial-shortcut-icon" size={19} aria-hidden="true" />
      <span>{children}</span>
      <ArrowUpRight size={15} className="editorial-shortcut-arrow" aria-hidden="true" />
    </Link>
  );
}
