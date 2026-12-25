'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useRef } from 'react';

import { useI18n } from '@/lib/i18n/i18n-context';

type QuickLinkItem = {
  label: string;
  href: string;
  imageSrc: string;
};

type PageQuickLinksToolbarProps = {
  className?: string;
  currentPath?: string;
};

export default function PageQuickLinksToolbar({
  className,
  currentPath,
}: PageQuickLinksToolbarProps) {
  const { locale, messages } = useI18n();

  const quickLinks = useMemo<QuickLinkItem[]>(
    () => [
      { label: messages.home.navHeroes, href: '/heroes', imageSrc: '/home-quick-links/heroes.png' },
      {
        label: locale === 'ru' ? 'Отряды' : 'Troops',
        href: '/troops',
        imageSrc: '/heroes/troops/legendary/red_legendary_master_assassin.webp',
      },
      {
        label: locale === 'ru' ? 'Сундуки & Авы' : 'Chests & Avatars',
        href: '/chests',
        imageSrc: '/home-quick-links/guides.png',
      },
      { label: messages.home.navEvents, href: '/events', imageSrc: '/home-quick-links/event.webp' },
      {
        label: messages.home.navHeroCoach,
        href: '/hero-coach',
        imageSrc: '/heroes/activity-icons/hero-coach.png',
      },
      {
        label: messages.home.navOutfitter,
        href: '/outfitter',
        imageSrc: '/heroes/activity-icons/visiting-outfitter.png',
      },
      {
        label: messages.home.navAlliances,
        href: '/alliance',
        imageSrc: '/home-quick-links/alliance.webp',
      },
      {
        label: locale === 'ru' ? 'Призывы' : 'Summons',
        href: '/summons',
        imageSrc: '/home-quick-links/lottery.webp',
      },
      {
        label: locale === 'ru' ? 'Альянсовые войны' : 'Alliance wars',
        href: '/alliances',
        imageSrc: '/home-quick-links/alliance-wars.png',
      },
    ],
    [
      locale,
      messages.home.navAlliances,
      messages.home.navEvents,
      messages.home.navHeroes,
      messages.home.navHeroCoach,
      messages.home.navOutfitter,
    ],
  );

  const menu = useRef<HTMLDialogElement>(null);
  const title = locale==='ru'?'Все разделы':'All sections';
  const sections=[0,1,2,4,5,3,7,8,6].map(i=>quickLinks[i]);
  function entry(item:QuickLinkItem, drawer=false) {
    const active=currentPath===item.href || currentPath?.startsWith(item.href+'/');
    return <Link key={item.href} href={item.href} aria-current={active?'page':undefined}
      onClick={()=>menu.current?.close()}
      className={'group flex items-center rounded-xl text-center font-semibold transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--accent-text)] aria-[current=page]:text-[var(--accent-text)] '+
        (drawer?'gap-3 px-3 py-2 text-sm':'flex-col justify-start gap-1 py-2 text-xs leading-tight min-[1161px]:text-[13px]')}>
      <Image src={item.imageSrc} alt="" width={44} height={44}
        className="size-9 object-contain motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 min-[1161px]:size-11"/>
      <span>{item.href==='/chests'?(locale==='ru'?'Сундуки и аватары':'Chests & avatars'):item.label}</span>
    </Link>;
  }
  return <nav aria-label={title} className={'mx-auto w-full min-w-0 max-w-[1200px] '+(className??'mb-3 sm:mb-6')}>
    <div className="mx-auto hidden w-full max-w-[1200px] grid-cols-9 border-b border-[var(--border)] pb-3 min-[1161px]:grid">
      {sections.map(item=>entry(item))}
    </div>
    <div className="mx-auto grid w-full max-w-[600px] grid-cols-[.85fr_.85fr_1.3fr_1fr] min-[1161px]:hidden">
      {sections.slice(0,3).map(item=>entry(item))}
      <button type="button" className="text-xs font-semibold text-[var(--accent-text)]" onClick={()=>menu.current?.showModal()}>{title} ›</button>
    </div>
    <dialog id={currentPath==='/'?'home-sections':undefined} ref={menu} aria-label={title} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}
      className="m-0 h-dvh max-h-dvh w-[min(350px,92vw)] bg-[var(--surface)] text-[var(--foreground)] backdrop:bg-black/60">
      <div className="min-h-full p-4">
        <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2 font-semibold">{title}
          <button type="button" className="size-11 text-xl" aria-label={locale==='ru'?'Закрыть':'Close'} onClick={()=>menu.current?.close()}>×</button>
        </div>
        {sections.map(item=>entry(item,true))}
      </div>
    </dialog>
  </nav>;
}
