import './globals.css';
import './social-visual.css';
import './platform-theme.css';
import './discovery-public.css';
import './ui-theme-gallery.css';
import './motion.css';
import './renaissance.css';
import { renaissanceNavigation } from '@/lib/motion/renaissance';
import NookMotion from '@/components/NookMotion';
import NookGestures from '@/components/NookGestures';
import { getUiThemeBootScript } from '@/lib/appearance/ui-themes';
import VideoAutoplayPreference from '@/components/VideoAutoplayPreference';
import BackScrollRestoration from '@/components/BackScrollRestoration';
import SiteNavigation from '@/components/SiteNavigation';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { nooklieBody, nooklieHeading } from '@/lib/fonts/interface';

export const viewport = renaissanceNavigation ? { viewportFit: 'cover' as const } : {};

export const metadata = {
title: 'Nooklie — seu cantinho de histórias',
icons: {
  icon: { url: '/nooklie-icon.svg', type: 'image/svg+xml', sizes: 'any' },
  apple: { url: '/nooklie-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
},
manifest: '/nooklie.webmanifest',
description: 'Um cantinho para histórias que nunca aconteceram.',
};

export default function RootLayout({
children,
}: {
children: ReactNode;
}) {
return (
<html lang="pt-BR" data-ui-theme="dark" data-nook-renaissance={renaissanceNavigation ? 'navigation' : undefined} suppressHydrationWarning className={`${nooklieBody.variable} ${nooklieHeading.variable}`}>
<head><script id="nooklie-ui-theme" dangerouslySetInnerHTML={{ __html: getUiThemeBootScript() }}/></head>
<body><BackScrollRestoration /><NookMotion /><NookGestures /><VideoAutoplayPreference><SiteNavigation />{children}</VideoAutoplayPreference><footer className="border-t border-white/10 bg-[#100b12] px-4 py-5 text-center text-sm text-white/70"><Link href="/politicas" className="inline-block min-h-11 rounded-lg px-3 py-3 text-ui-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ui-accent">Políticas do Nooklie</Link>{[["/baixar", "Baixar para Android"], ["/ajuda", "Ajuda ao leitor"], ["/sobre", "Sobre"], ["/doacoes", "Doação voluntária"], ["/termos", "Termos"], ["/privacidade", "Privacidade"]].map(([href,label]) => <Link key={href} href={href} className="inline-block min-h-11 px-3 py-3 hover:text-ui-accent">{label}</Link>)}<a href="mailto:appnookie@gmail.com" className="inline-block min-h-11 px-3 py-3 text-ui-accent hover:underline">Fale conosco</a><a href="https://www.tiktok.com/@nooklie.com" target="_blank" rel="noopener noreferrer" className="inline-block min-h-11 px-3 py-3 text-ui-accent hover:underline" title="TikTok do Nooklie" aria-label="TikTok do Nooklie"><svg viewBox="0 0 24 24" fill="currentColor" className="inline-block h-5 w-5 align-middle" aria-hidden="true"><path d="M16.6 2c.3 2.3 1.6 3.8 4 4.2v3.4a9.4 9.4 0 0 1-4-1.2v7.2a6.1 6.1 0 1 1-5.2-6V13a2.7 2.7 0 1 0 1.8 2.6V2h3.4Z"/></svg><span className="sr-only">TikTok</span></a></footer></body>
</html>
);
}
