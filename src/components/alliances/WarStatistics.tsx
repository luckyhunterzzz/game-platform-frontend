'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Search, Trophy } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { ask } from './ask';
import { useI18n } from '@/lib/i18n/i18n-context';
import type { Team } from '../recognition/war';
import { modes } from './WarModes';
import { useDefenses } from './DefenseEditor';

type Metrics = {
  averagePoints: number | null; shotsTaken: number; shotsStopped: number; cleanupsTaken: number;
  cleanupsStopped: number; resistance: number | null; hitsPerKill: number | null;
  wars: number; points: number; attacks: number; defenses: number; pointsConceded: number;
  oneShots: number; failedFullAttacks: number; cleanups: number; failedCleanups: number;
  wins: number; failures: number; unknown: number; successPercent: number | null;
  needsReview: number; lastWar: string | null;
};
export type SharedStats = { totals: Partial<Metrics>; players: { name: string; metrics: Partial<Metrics> }[] };
type Stats = SharedStats & { warsCreated?: number };
type Alias = { alias: string; canonicalName: string };
const meanings: Partial<Record<keyof Metrics, [string,string]>> = {
  wars: ['Число войн, в которых игрок атаковал или защищался.', 'Wars in which the player attacked or defended.'],
  lastWar: ['Дата последней войны с участием игрока.', 'Most recent war involving this player.'],
  points: ['Сумма очков, набранных игроком в атаке.', 'Total points scored on offense.'],
  attacks: ['Все удары игрока, включая неудачные.', 'All hits made, including failed attempts.'],
  averagePoints: ['Набранные очки, делённые на число атак.', 'Points scored divided by attacks made.'],
  successPercent: ['Доля шотов и успешных добивов среди атак с известным исходом.', 'One-shots and successful cleanups as a share of hits with known outcomes.'],
  oneShots: ['Игрок уничтожил полную оборону соперника за одну атаку.', 'The player defeated a fresh defense in one hit.'],
  failedFullAttacks: ['Игрок атаковал полную оборону, но хотя бы один герой выжил.', 'The player hit a fresh defense and at least one hero survived.'],
  cleanups: ['Игрок уничтожил оставшихся героев после одной или нескольких предыдущих атак.', 'The player finished off a defense damaged by previous attacks.'],
  failedCleanups: ['Игрок атаковал уже повреждённую оборону, но не уничтожил её.', 'The player hit a damaged defense without defeating it.'],
  defenses: ['Сколько раз соперники атаковали оборону игрока, включая добивы и их попытки.', 'All enemy hits received, including cleanup attempts.'],
  resistance: ['Доля первых атак, после которых оборона выстояла. Если из пяти первых ударов два были сорваны, показатель равен 40%.', 'Share of opening hits survived. Stopping two out of five gives 40%.'],
  hitsPerKill: ['Сколько атак в среднем требовалось сопернику, чтобы уничтожить оборону. Учитываются только завершённые серии.', 'Average enemy hits needed to defeat the defense. Only completed sequences count.'],
  shotsTaken: ['Сколько раз соперник уничтожил полную оборону одним ударом.', 'Times an enemy defeated the fresh defense in one hit.'],
  shotsStopped: ['Сколько раз оборона пережила первый удар соперника.', 'Times the defense survived the opening hit.'],
  cleanupsTaken: ['Сколько раз соперник уничтожил оборону со второй или последующей атаки.', 'Times the defense fell on the second or a later hit.'],
  cleanupsStopped: ['Сколько повторных атак выдержала повреждённая оборона. За одну серию их может быть несколько.', 'Follow-up hits survived. Several can occur in one sequence.'],
  pointsConceded: ['Все очки, которые соперники получили за атаки на оборону игрока.', 'Total points enemies earned against this defense.'],
};
const control = 'min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-sm disabled:opacity-50';

export default function WarStatistics({ path, team, shared, sharedLineup, manage = false, accountCell, history = '', capacity = 0, accountVersion }: {
  shared?: SharedStats;
  sharedLineup?: (name: string) => React.ReactNode;
  history?: string; capacity?: number; accountVersion?: number;
  path: string; team?: Team; manage?: boolean; accountCell?: (name: string) => React.ReactNode;
}) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const { apiJson, apiPostJson, apiDeleteVoid } = useApi();
  const [loaded, setData] = useState<Stats>();
  const data: Stats | undefined = shared ?? loaded;
  const [mode, setMode] = useState('');
  const scope = !shared ? 'all' : shared.totals.attacks === undefined ? 'defense'
    : shared.totals.defenses === undefined ? 'attack' : 'all';
  const [view, setView] = useState<'all' | 'attack' | 'defense'>(scope);
  const defenseView = !!team && view === 'defense';
  const defenses = useDefenses({path, team: team ?? 'BLUE', history: defenseView && !shared ? history : '',
    names: data?.players.map(p => p.name) ?? [], ru, manage, capacity, accountVersion});
  const lineupCell = defenseView ? (shared ? sharedLineup : defenses.cell) : undefined;
  const [aliases, setAliases] = useState<Alias[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: keyof Metrics | 'name'; desc: boolean }>({ key: scope === 'defense' ? 'defenses' : 'points', desc: true });

  useEffect(() => {
    if (shared) return;
    const request = new AbortController();
    const options = { signal: request.signal, cache: 'no-store' as const };
    Promise.all([
      apiJson<Stats>(path + '/statistics' + (team ? '?team=' + team : mode ? '?mode=' + mode : ''), options),
      team ? Promise.resolve([]) : apiJson<Alias[]>(path + '/aliases', options),
    ]).then(([stats, links]) => {
      if (request.signal.aborted) return;
      setData(stats);
      setAliases(links);
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [apiJson, path, revision, team, mode, shared]);

  function reload() {
    setData(undefined);
    setFailed(false);
    setRevision(n => n + 1);
  }

  const [primaryName, setPrimaryName] = useState('');
  const [variants, setVariants] = useState<string[]>([]);
  const [lookup, setLookup] = useState('');

  async function link(undo?: Alias) {
    if (busy || !manage || team) return;
    if (!undo && (!primaryName || !variants.length || variants.includes(primaryName))) return;
    const linked = aliases.filter(pair => variants.includes(pair.canonicalName)).map(pair => pair.alias);
    const question = undo ? (ru ? 'Разделить статистику?' : 'Separate statistics?')
      : (ru ? 'Объединить статистику за все войны?' : 'Merge statistics across all wars?');
    const summary = undo ? undo.alias + ' → ' + undo.canonicalName
      : [...variants, ...linked].join(', ') + ' → ' + primaryName;
    if (!await ask(ru, question + '\n' + summary)) return;
    setError(false);
    setBusy(true);
    try {
      if (undo) await apiDeleteVoid(path + '/aliases?alias=' + encodeURIComponent(undo.alias));
      else await apiPostJson<{ canonicalName: string; aliases: string[] }, void>(path + '/aliases/batch',
        { canonicalName: primaryName, aliases: variants });
      setVariants([]);
      setLookup('');
      reload();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <p role="alert">{ru ? 'Статистика недоступна.' : 'Statistics unavailable.'}{' '}
    {mode && <button className={control} onClick={() => {setMode(''); reload();}}>{ru?'Все режимы':'All modes'}</button>}
    <button className={control} onClick={reload}>{ru ? 'Повторить' : 'Retry'}</button></p>;
  if (!data) return <p role="status">{ru ? 'Загрузка статистики…' : 'Loading statistics…'}</p>;

  const attack: [keyof Metrics, string][] = [
    ['points', ru ? 'Очки' : 'Points'], ['attacks', ru ? 'Атаки' : 'Attacks'],
    ['averagePoints', ru ? 'Очков за атаку' : 'Points per hit'],
    ['successPercent', ru ? 'Успех' : 'Win rate'], ['oneShots', ru ? 'Шоты' : 'One-shots'],
    ['failedFullAttacks', ru ? 'Попытки шота' : 'Failed full hits'],
    ['cleanups', ru ? 'Добивы' : 'Cleanups'], ['failedCleanups', ru ? 'Попытки добива' : 'Failed cleanups'],
  ];
  const defense: [keyof Metrics, string][] = [
    ['defenses', ru ? 'Атак по защите' : 'Hits received'], ['resistance', ru ? 'Устояли с первого удара' : 'First hit survival'],
    ['hitsPerKill', ru ? 'Атак на уничтожение' : 'Hits per kill'],
    ['shotsTaken', ru ? 'Получено шотов' : 'One-shots taken'], ['shotsStopped', ru ? 'Сорвано шотов' : 'One-shots stopped'],
    ['cleanupsTaken', ru ? 'Добили' : 'Cleanups taken'], ['cleanupsStopped', ru ? 'Сорвано добивов' : 'Cleanups stopped'],
    ['pointsConceded', ru ? 'Отдано очков' : 'Conceded'],
  ];
  const columns = view === 'attack' ? attack : view === 'defense' ? defense : [...attack, ...defense];
  if (!team) {
    columns.splice(1, 0, ['wars', ru ? 'Войны' : 'Wars']);
    columns.push(['lastWar', ru ? 'Последняя война' : 'Last war']);
  }
  const rows = data.players.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => {
    if (sort.key === 'name') return (sort.desc ? -1 : 1) * a.name.localeCompare(b.name, locale, { numeric: true, sensitivity: 'base' });
    const x = a.metrics[sort.key], y = b.metrics[sort.key];
    if (x === y) return a.name.localeCompare(b.name, locale);
    if (x == null || y == null) return x == null ? 1 : -1;
    return (x < y ? -1 : 1) * (sort.desc ? -1 : 1);
  });
  function format(m: Partial<Metrics>, key: keyof Metrics) {
    const n = m[key];
    if (n == null) return '—';
    if (typeof n === 'string') return new Date(n + 'T00:00:00').toLocaleDateString(locale);
    return n.toLocaleString(locale) + (key === 'successPercent' || key === 'resistance' ? '%' : '');
  }
  const total = data.totals;
  const highlights: (keyof Metrics)[] = view==='defense'
    ? ['defenses','resistance','hitsPerKill'] : ['points','attacks','successPercent'];
  return <section className="space-y-4">
    <div className="flex flex-wrap gap-2">
      {(['all','attack','defense'] as const).map((v,i) => (scope === 'all' || scope === v) &&
        <button key={v} className={control+' aria-pressed:!bg-blue-600 aria-pressed:text-white'} aria-pressed={view===v}
          onClick={()=>{setView(v);setSort({key:v==='defense'?'defenses':'points',desc:true});}}>
          {(ru?['Общая','Атака','Оборона']:['Overview','Attack','Defense'])[i]}</button>)}
      {!team && <select className={control} value={mode} aria-label={ru?'Режим войны':'War mode'}
        onChange={e=>{setMode(e.target.value); setData(undefined); setPrimaryName(''); setVariants([]);}}>
        <option value="">{ru?'Все режимы':'All modes'}</option>
        {modes.map(m=><option key={m.code} value={m.code}>{m.name[ru?'ru':'en']}</option>)}
      </select>}
    </div>
    {defenseView && !shared && defenses.panel}
    <details className="text-sm space-y-2">
      <summary className="cursor-pointer py-2 font-semibold">{ru?'Что означают показатели':'Metric definitions'}</summary>
      <dl className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] px-4">
        {columns.map(([key,label])=><div key={key} className="grid gap-1 py-3 sm:grid-cols-[13rem_1fr]">
          <dt className="font-semibold">{label}</dt>
          <dd className="text-[var(--foreground-soft)]">{meanings[key]?.[ru?0:1]}</dd>
        </div>)}
      </dl>
    </details>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {(scope !== 'all' ? (scope === 'attack' ? attack : defense).slice(0,4).map(([key,label]) => [label,format(total,key)]) :
      [[ru ? 'Очки' : 'Points', format(total, 'points')], [ru ? 'Атаки' : 'Attacks', total.attacks],
        [ru ? 'Успешность' : 'Win rate', format(total, 'successPercent')],
        team ? [ru ? 'Атак по защите' : 'Hits received', total.defenses] : [ru ? 'Войны' : 'Wars', data.warsCreated]
      ]).map(([label, value]) => <div key={label} className="rounded-xl bg-[var(--surface-strong)] p-3 sm:p-4">
        <p className="text-xs text-[var(--foreground-soft)]">{label}</p>
        <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      </div>)}
    </div>
    {!team && <details open={!!primaryName} className="rounded-xl border border-[var(--border)] p-3 text-sm">
      <summary className="cursor-pointer font-semibold">{ru ? 'Объединение ников' : 'Linked names'} · {aliases.length}</summary>
      <p className="my-3 text-[var(--foreground-soft)]">{ru ? 'Объединение действует во всех войнах. Исходные записи остаются в истории.' : 'Links apply to all wars. Original names remain in history.'}</p>
      {manage && data.players.length > 1 && <fieldset disabled={busy} className="mb-4 grid min-w-0 gap-3">
        <label>{ru ? 'Основной ник' : 'Primary name'}
          <select className={control + ' mt-1 block w-full'} value={primaryName} onChange={event => {
            setPrimaryName(event.target.value); setVariants([]); setLookup(''); setError(false);
          }}>
            <option value="">{ru ? 'Выберите игрока' : 'Select player'}</option>
            {data.players.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
          </select>
        </label>
        {primaryName && <>
          <input autoComplete="off" className={control} value={lookup} onChange={event => setLookup(event.target.value)}
            aria-label={ru ? 'Поиск вариантов' : 'Find variants'} placeholder={ru ? 'Поиск вариантов ника' : 'Find name variants'} />
          <div className="grid max-h-60 gap-1 overflow-y-auto sm:grid-cols-2">
            {data.players.filter(p => p.name !== primaryName && p.name.toLowerCase().includes(lookup.trim().toLowerCase())).map(({ name }) =>
              <label key={name} className="flex cursor-pointer items-center gap-2 rounded-lg p-2 hover:bg-[var(--surface-hover)] has-checked:bg-blue-500/10">
                <input type="checkbox" className="size-4 shrink-0 accent-blue-500" checked={variants.includes(name)}
                  onChange={() => setVariants(prev => prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name])} />
                <bdi className="[overflow-wrap:anywhere]">{name}</bdi>
              </label>)}
          </div>
          <button type="button" className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
            disabled={!variants.length} onClick={() => link()}>{ru ? 'Объединить' : 'Merge'} · {variants.length} → <bdi>{primaryName}</bdi></button>
        </>}
      </fieldset>}
      {error && <p role="alert">{ru ? 'Проверьте выбранные ники и действующие связи.' : 'Check selected names and existing links.'}</p>}
      {aliases.map(pair => <div key={pair.alias} className="flex flex-wrap justify-between gap-2 py-1 [overflow-wrap:anywhere]">
        <span><bdi>{pair.alias}</bdi> → <bdi>{pair.canonicalName}</bdi></span>
        {manage && <button className="text-[var(--accent-text)]" disabled={busy} onClick={() => link(pair)}>{ru ? 'Разделить' : 'Unlink'}</button>}
      </div>)}
    </details>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 font-semibold"><Trophy size={17} className="text-amber-500" />
        {ru ? 'Игроки' : 'Players'} · {data.players.length}</h4>
      <label className="flex min-w-0 items-center gap-2"><Search size={16} />
        <input autoComplete="off" className={control} value={search} aria-label={ru ? 'Поиск по нику' : 'Find player'}
          placeholder={ru ? 'Поиск по нику' : 'Find player'} onChange={event => setSearch(event.target.value)} />
      </label>
    </div>
    {rows.length ? <>
      <div className="space-y-3 md:hidden">
        <div className="flex items-center gap-2">
          <select className={control+' flex-1'} aria-label={ru?'Сортировка':'Sort by'} value={sort.key}
            onChange={e=>setSort({key:e.target.value as typeof sort.key,desc:e.target.value!=='name'})}>
            <option value="name">{ru?'Игрок':'Player'}</option>
            {columns.map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select>
          <button className={control} aria-label={ru?'Изменить порядок':'Reverse order'} onClick={()=>setSort({...sort,desc:!sort.desc})}>
            {sort.desc?<ArrowDown size={18}/>:<ArrowUp size={18}/>}
          </button>
        </div>
        {[...rows,{name:'',metrics:total}].map(p=><article key={p.name} className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="[overflow-wrap:anywhere]"><bdi>{p.name||(ru?'Все игроки':'All players')}</bdi></strong>
            {p.name && accountCell?.(p.name)}
          </div>
          <dl className="grid grid-cols-3 gap-1 text-center">
            {highlights.map(key=><div key={key} className="flex flex-col-reverse justify-end rounded-lg bg-[var(--surface-strong)] px-1 py-2">
              <dt className="text-[11px] leading-tight text-[var(--foreground-soft)]">{key==='resistance'?(ru?'Устояли':'Survived'):key==='hitsPerKill'?(ru?'Ударов до победы врага':'Hits/kill'):columns.find(c=>c[0]===key)?.[1]}</dt>
              <dd className="font-bold tabular-nums">{format(p.metrics,key)}</dd>
            </div>)}
          </dl>
          {p.name && lineupCell?.(p.name)}
          <details>
            <summary className="cursor-pointer py-1 text-[var(--accent-text)]">{ru?'Все показатели':'All metrics'}</summary>
            <dl>{columns.map(([key,label])=><div key={key} className="flex justify-between gap-2 border-t border-[var(--border)] py-2">
              <dt>{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{format(p.metrics,key)}</dd>
            </div>)}</dl>
          </details>
        </article>)}
      </div>
      <div className="hidden max-h-[65svh] overflow-auto rounded-xl border border-[var(--border)] md:block">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="sticky top-0 z-10 bg-[var(--surface-strong)]">
          <tr><th className="sticky left-0 bg-[var(--surface-strong)] p-3 text-left" aria-sort={sort.key !== 'name' ? 'none' : sort.desc ? 'descending' : 'ascending'}>
            <button className="flex items-center gap-1 hover:text-[var(--accent-text)]" onClick={() => setSort({ key: 'name', desc: sort.key === 'name' && !sort.desc })}>
              {ru ? 'Игрок' : 'Player'}{sort.key === 'name' && sort.desc ? <ArrowDown size={14}/> : <ArrowUp size={14} className={sort.key === 'name' ? '' : 'opacity-40'}/>}
            </button>
          </th>
            {lineupCell && <th className="text-left">{ru?'Состав':'Lineup'}</th>}
            {columns.map(([key, label]) => <th key={key} aria-sort={sort.key !== key ? 'none' : sort.desc ? 'descending' : 'ascending'}>
              <button className="inline-flex items-center gap-1 whitespace-nowrap p-3 hover:text-[var(--accent-text)]"
                onClick={() => setSort({ key, desc: sort.key !== key || !sort.desc })}>
                {label}{sort.key === key && (sort.desc ? <ArrowDown size={14} /> : <ArrowUp size={14} />)}
              </button></th>)}
          </tr>
        </thead>
        <tbody>{rows.map(p => <tr key={p.name} className="border-t border-[var(--border)] hover:bg-[var(--surface-hover)]">
          <th className="sticky left-0 min-w-40 max-w-48 bg-[var(--surface)] p-3 text-left"><bdi className="[overflow-wrap:anywhere]">{p.name}</bdi>{accountCell?.(p.name)}</th>
          {lineupCell && <td className="text-left">{lineupCell(p.name)}</td>}
          {columns.map(([key]) => <td key={key} className="whitespace-nowrap p-3">{format(p.metrics, key)}</td>)}
        </tr>)}</tbody>
        <tfoot><tr className="border-t border-[var(--border)] font-bold">
          <td className="sticky left-0 bg-[var(--surface)] p-3 text-left">{ru ? 'Все игроки' : 'All players'}</td>
          {lineupCell && <td/>}
          {columns.map(([key]) => <td key={key} className="p-3">{format(total, key)}</td>)}
        </tr></tfoot>
      </table>
    </div></> : <p>{search ? (ru ? 'Нет совпадений.' : 'No matches.') : shared ? (ru ? 'Пока нет данных.' : 'No data yet.') : (ru ? 'Сохраните атаки, чтобы увидеть статистику.' : 'Save attacks to see statistics.')}</p>}
  </section>;
}
