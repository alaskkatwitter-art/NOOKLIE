'use client';
import { useTranslation } from '@/components/Language';
import Link from 'next/link';
import { BookOpen, MessagesSquare } from 'lucide-react';

export default function CreateLinks() {
  const t = useTranslation();
  return (
    <nav aria-label={t("Criar uma obra")} className="my-6 grid grid-cols-2 gap-3">
      {[
        {
          href: '/criar-au',
          Icon: MessagesSquare,
          title: 'Criar AU',
          hint: 'Posts, conversas ou uma thread do X',
        },
        {
          href: '/criar',
          Icon: BookOpen,
          title: 'Criar História',
          hint: 'Fanfic ou obra original em capítulos',
        },
      ].map(({ href, Icon, title, hint }) => (
        <Link
          key={href}
          href={href}
          className="group flex flex-col items-start gap-2 rounded-3xl border border-ui-accent/25 bg-gradient-to-br from-ui-accent/10 to-transparent p-4 transition hover:border-ui-accent focus-visible:outline-2 sm:p-6"
        >
          <Icon aria-hidden size={24} className="mb-2 text-ui-accent" />
          <strong className="text-base font-extrabold sm:text-xl">
            {t(title)}
          </strong>
          <span className="text-sm leading-5 opacity-75">{t(hint)}</span>
        </Link>
      ))}
    </nav>
  );
}
