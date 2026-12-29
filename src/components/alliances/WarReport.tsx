'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { RefreshCw } from 'lucide-react';
import { ApiError, useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { opposite, outcomes, teamColor, type Outcome, type Team } from '../recognition/war';
import WarStatistics, { type SharedStats } from './WarStatistics';
import { ModeBadge } from './WarModes';
import { DefensePortrait } from './DefenseEditor';
import DefenseHeroModal from './DefenseHeroModal';

type Hit = { team: Team; leftName: string; rightName: string; score: number; outcome: Outcome; uncertain: boolean };
type History = { attacks: Hit[]; newestFirst: boolean };
type Lineup = { name: string; ids: number[]; ambiguous: boolean };
export type Report = {
  date: string; mode: string | null; blue: string; red: string; history?: History | null;
  tables: Partial<Record<Team, SharedStats>>;
  lineups: Partial<Record<Team, Lineup[]>>;
  heroes: NonNullable<ComponentProps<typeof DefensePortrait>['hero']>[];
};
const control = 'min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm';
const tabStyle = control + ' font-semibold aria-pressed:bg-[var(--surface-strong)] aria-pressed:border-blue-500';

function AttackHistory({ history, ru }: { history: History; ru: boolean }) {
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('');
  const [order, setOrder] = useState('original');
  const rows = history.attacks.map((hit, index) => ({ hit, index })).filter(({ hit }) =>
    (!team || hit.team === team) && [hit.leftName, hit.rightName].some(n => n.toLowerCase().includes(query.trim().toLowerCase())));
  if (order === 'reverse') rows.reverse();
  if (order === 'asc' || order === 'desc') rows.sort((a,b) => (a.hit.score - b.hit.score) * (order === 'asc' ? 1 : -1));
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <input className={control} placeholder={ru?'Ник игрока':'Player name'} aria-label={ru?'Поиск игрока':'Find player'}
        value={query} onChange={e => setQuery(e.target.value)} />
      <select className={control} value={team} onChange={e => setTeam(e.target.value)} aria-label={ru?'Кто атакует':'Attacking team'}>
        <option value="">{ru?'Все атаки':'All attacks'}</option>
        <option value="BLUE">{ru?'Атаки синих':'Blue attacks'}</option>
        <option value="RED">{ru?'Атаки красных':'Red attacks'}</option>
      </select>
      <select className={control} value={order} onChange={e => setOrder(e.target.value)} aria-label={ru?'Сортировка':'Sort'}>
        <option value="original">{history.newestFirst ? (ru?'Сначала новые':'Newest first') : (ru?'Сначала старые':'Oldest first')}</option>
        <option value="reverse">{history.newestFirst ? (ru?'Сначала старые':'Oldest first') : (ru?'Сначала новые':'Newest first')}</option>
        <option value="desc">{ru?'Очки ↓':'Points ↓'}</option>
        <option value="asc">{ru?'Очки ↑':'Points ↑'}</option>
      </select>
    </div>
    {!rows.length ? <p>{ru?'Нет атак для отображения.':'No attacks to display.'}</p> :
      <ol className="max-h-[65svh] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] text-sm">
        {rows.map(({hit,index}) => <li key={index} className="grid grid-cols-[2rem_1fr_3rem_1fr] items-center gap-1 p-2 [overflow-wrap:anywhere] sm:grid-cols-[3rem_1fr_4rem_1fr_1fr]">
          <span className="text-xs text-[var(--foreground-soft)]">#{index+1}</span>
          <bdi className={teamColor(hit.team)}>{hit.leftName}</bdi>
          <strong className="text-center tabular-nums">{hit.score}</strong>
          <bdi className={teamColor(opposite(hit.team))}>{hit.rightName}</bdi>
          <span className="col-span-full text-xs sm:col-span-1">{outcomes[hit.outcome][ru?0:1]}
            {hit.uncertain && (ru?' · неточно':' · uncertain')}</span>
        </li>)}
      </ol>}
  </section>;
}

export function WarReport({ data }: { data: Report }) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const tabs = (['history','BLUE','RED'] as const).filter(t => t === 'history' ? data.history : data.tables[t] || data.lineups[t]);
  const [tab, setTab] = useState(tabs[0]);
  const [slug, setSlug] = useState('');
  const heroDialog = useRef<HTMLDialogElement>(null);
  const heroes = new Map(data.heroes.map(h => [h.id,h]));
  const lineups = tab === 'history' ? undefined : data.lineups[tab];
  function portraits(row: Lineup) {
    return <div className="flex flex-wrap gap-1">
      {row.ids.map((id,j) => <DefensePortrait key={j} hero={heroes.get(id)} ru={ru} select={value => {
        setSlug(value);
        heroDialog.current?.showModal();
      }}/>)}
    </div>;
  }
  function lineupCell(name: string) {
    const matches = lineups?.filter(row => row.name === name);
    if (!matches?.length) return <span className="text-xs text-[var(--foreground-soft)]">{ru?'Состав не указан':'No lineup'}</span>;
    return <div className="space-y-2 py-2 text-xs md:w-56">
      {matches.some(row => row.ambiguous) && <p className="text-[var(--warning-text)]">{ru?'Общий ник':'Shared name'}</p>}
      {matches.map((row,i) => <div key={i}>{portraits(row)}</div>)}
    </div>;
  }
  const score = (team: Team) => data.tables[team]?.totals.points ??
    data.history?.attacks.reduce((sum,h) => sum + (h.team === team ? h.score : 0), 0);
  const blue = score('BLUE'), red = score('RED');
  return <article data-war-scroll className="min-w-0 space-y-5">
    <header className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-center">
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-[var(--foreground-soft)]">
        <time dateTime={data.date}>{new Date(data.date+'T00:00:00').toLocaleDateString(locale,{dateStyle:'long'})}</time>
        <ModeBadge code={data.mode} ru={ru}/>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-lg font-bold [overflow-wrap:anywhere] sm:text-2xl">
        <bdi className={teamColor('BLUE')}>{data.blue}</bdi>
        <span className="tabular-nums">{blue != null && red != null ? blue+' : '+red : '—'}</span>
        <bdi className={teamColor('RED')}>{data.red}</bdi>
      </div>
    </header>
    <div className="flex flex-wrap gap-2">
      {tabs.map(t => <button key={t} className={tabStyle+' '+(t === 'history'?'':teamColor(t))}
        aria-pressed={tab === t} onClick={() => setTab(t)}>
        {t === 'history' ? (ru?'Атаки':'Attacks')+' · '+data.history?.attacks.length :
          t === 'BLUE' ? (ru?'Синие':'Blue') : (ru?'Красные':'Red')}
      </button>)}
    </div>
    {tab === 'history' ? data.history && <AttackHistory history={data.history} ru={ru}/> :
      <div key={tab} className="space-y-4">
        {data.lineups[tab] && <details open={!data.tables[tab]} className="rounded-xl border border-[var(--border)] p-3">
          <summary className="cursor-pointer font-semibold">{ru?'Составы обороны':'Defense lineups'} · {data.lineups[tab].length}</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.lineups[tab].map((row,i) => <div key={i} className="space-y-2 text-sm [overflow-wrap:anywhere]">
              <bdi>{row.name}</bdi>{row.ambiguous && (ru?' · общий ник':' · shared name')}
              {portraits(row)}
            </div>)}
          </div>
        </details>}
        {data.tables[tab] && <WarStatistics path="" team={tab} shared={data.tables[tab]}
          sharedLineup={lineups?.length ? lineupCell : undefined}/>}
      </div>}
    <dialog ref={heroDialog} aria-label={ru?'Карточка героя':'Hero details'} onClose={() => setSlug('')}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-[var(--foreground)]">
      {slug && <DefenseHeroModal key={slug+ru} slug={slug} ru={ru}
        close={() => heroDialog.current?.close()} select={setSlug}/>}
    </dialog>
  </article>;
}

export default function SharedWarPage({ token }: { token: string }) {
  const ru = useI18n().locale === 'ru';
  const { apiJson } = useApi();
  const [result,setResult] = useState<Report | 'missing' | 'error'>();
  const [version,setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    apiJson<Report>('/api/v1/public/alliance-war-shares/'+encodeURIComponent(token),
      { signal:controller.signal, cache:'no-store' }).then(data => {
        if (!controller.signal.aborted) setResult(data);
      }).catch(e => {
        if (!controller.signal.aborted) setResult(e instanceof ApiError && [400,404,410].includes(e.status) ? 'missing' : 'error');
      });
    return () => controller.abort();
  }, [apiJson,token,version]);
  return <section className="mx-auto w-full max-w-7xl space-y-5 px-3 py-6 sm:px-6">
    <div className="flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{ru?'Итоги войны':'War results'}</h1>
      <button className={control} disabled={!result} aria-label={ru?'Обновить':'Refresh'}
        onClick={() => {setResult(undefined); setVersion(v=>v+1);}}><RefreshCw size={17}/></button>
    </div>
    {!result ? <p role="status">{ru?'Загрузка…':'Loading…'}</p> :
      result === 'missing' ? <p>{ru?'Ссылка недействительна или срок её действия истёк.':'This link is invalid or expired.'}</p> :
      result === 'error' ? <p role="alert">{ru?'Не удалось загрузить итоги. Попробуйте обновить страницу.':'Could not load results. Try refreshing.'}</p> :
      <WarReport data={result}/>}
  </section>;
}
