'use client';

import Image from 'next/image';
import React from 'react';
import Link from 'next/link';


import PageQuickLinksToolbar from '@/components/PageQuickLinksToolbar';
import PublicationsSection from '@/components/publications/PublicationsSection';
import { useAuth } from '@/lib/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';

const titleImages = {
  empires: '/brand-title/empires.webp',
  ampersand: '/brand-title/ampersand.webp',
  puzzles: '/brand-title/puzzles.webp',
};

const titleImageMeta = {
  empires: {
    height: 520,
    width: 1500,
  },
  ampersand: {
    height: 1200,
    width: 1250,
  },
  puzzles: {
    height: 365,
    width: 1500,
  },
};

export default function HomePage() {

  const { messages, locale } = useI18n();
  const { authenticated, roles } = useAuth();
  const isAdmin = authenticated && (roles.includes('ROLE_admin') || roles.includes('ROLE_superadmin'));
  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[var(--background)] font-sans text-[var(--foreground)]">

      <main className="mx-auto w-full min-w-0 max-w-[1264px] flex-1 px-4 pb-14 md:px-8">
        <div className="py-4 text-center md:pt-7">
          <h1 className="flex h-[clamp(34px,6vw,78px)] items-center justify-center gap-[1%]">
            {(['empires','ampersand','puzzles'] as const).map(part => (
              <Image key={part} src={titleImages[part]} alt={part==='ampersand'?'&':part==='empires'?'Empires':'Puzzles'}
                {...titleImageMeta[part]} priority sizes={part==='ampersand'?'54px':'224px'}
                className={part==='ampersand'?'h-[70%] w-[10%] max-w-[54px] object-contain':'h-full w-[42%] max-w-56 object-contain'}/>
            ))}
          </h1>
          <p className="mt-2 text-[10px] uppercase tracking-[.08em] text-[var(--foreground-soft)] sm:text-[13px] sm:tracking-[.15em]">
            {locale==='ru'?'Неофициальное фан-сообщество игры':'Unofficial game fan community'}
          </p>

          {isAdmin ? (
            <div className="mt-6 flex justify-center">
              <Link
                href="/admin/home"
                className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-semibold tracking-wide text-amber-300 transition hover:bg-amber-400/15"
              >
                {messages.heroes.adminBadge}
              </Link>
            </div>
          ) : null}
        </div>

        <PageQuickLinksToolbar currentPath="/" />

        <div className="w-full">
          <PublicationsSection forcePublic />
        </div>
      </main>
    </div>
  );
}
