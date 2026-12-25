'use client';

import { useEffect, useRef, useState } from 'react';

import { useI18n } from '@/lib/i18n/i18n-context';
import type { Supporter, SupporterFontStyle } from '@/lib/types/supporter';
import { useApi } from '@/lib/use-api';

const PUBLIC_SUPPORTERS_API = '/api/v1/public/supporters';
const TICKER_SPEED_PX_PER_SECOND = 36;

const FONT_CLASSES: Record<SupporterFontStyle, string> = {
  ELEGANT: 'font-serif italic tracking-wide',
  SCRIPT: 'font-[cursive] italic tracking-wide',
  CLASSIC: 'font-serif font-semibold',
  MODERN: 'font-sans font-semibold tracking-wider',
};

let cachedSupporters: Supporter[] | null = null;

export default function SupportersTicker() {
  const { apiJson } = useApi();
  const { locale } = useI18n();
  const [supporters, setSupporters] = useState<Supporter[]>(cachedSupporters ?? []);
  const [copies,setCopies] = useState(2);
  const lane = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let cancelled = false;

    const refresh = () => {
      void apiJson<Supporter[]>(PUBLIC_SUPPORTERS_API)
        .then((response) => {
          cachedSupporters = response;
          if (!cancelled) {
            setSupporters(response);
          }
        })
        .catch(() => undefined);
    };

    refresh();
    window.addEventListener('supporters-updated', refresh);

    return () => {
      cancelled = true;
      window.removeEventListener('supporters-updated', refresh);
    };
  }, [apiJson]);

  const gratitude = locale === 'ru' ? 'Спасибо за поддержку!' : 'Thanks for your support!';
  useEffect(() => {
    const viewport = lane.current;
    const unit = first.current;
    const track = unit?.parentElement;
    if (!viewport || !unit || !track) return;
    let animation: Animation | undefined;
    let distance = 0;
    const observer = new ResizeObserver(() => {
      const width = unit.getBoundingClientRect().width;
      if (!width) return;
      setCopies(Math.ceil(viewport.clientWidth / width) + 2);
      if (width === distance) return;
      distance = width;
      animation?.cancel();
      animation = track.animate([{ transform:'translateX(0)' }, { transform:'translateX(-'+width+'px)' }],
        {duration:1000*width/TICKER_SPEED_PX_PER_SECOND, iterations:Infinity, easing:'linear'});
    });
    observer.observe(viewport);
    observer.observe(unit);
    return () => { observer.disconnect(); animation?.cancel(); };
  }, [supporters, gratitude]);

  if (!supporters.length) return null;
  return <div className="border-t border-[var(--border)] bg-[var(--background)]">
    <div className="mx-auto flex h-[30px] max-w-[1264px] items-center px-4 text-[11px] sm:h-[34px] sm:px-8 sm:text-[13px]">
      <strong className="shrink-0 border-r border-[var(--border)] pr-2 sm:pr-4">{gratitude}</strong>
      <div ref={lane} className="min-w-0 flex-1 overflow-hidden [contain:paint]">
        <div className="flex w-max whitespace-nowrap">
          {Array.from({length:copies},(_,i)=><span key={i} ref={i===0?first:null} aria-hidden={i!==0} className="flex shrink-0 items-center">
            {supporters.map(person=><span key={person.id}>
              <span aria-hidden className="mx-3 text-amber-500 sm:mx-6">✦</span>
              <span className={FONT_CLASSES[person.fontStyle]} style={{color:person.color}}>{person.nickname}</span>
            </span>)}
          </span>)}
        </div>
      </div>
    </div>
  </div>;
}
