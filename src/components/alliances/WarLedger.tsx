'use client';

import { useEffect, useState } from 'react';
import { Pencil, RefreshCw, TriangleAlert } from 'lucide-react';
import { useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { duplicateLabel, opposite, outcomes, teamColor, type Review, type War, type Team } from '../recognition/war';
import WarStatistics from './WarStatistics';
import type { RosterEntry } from '../recognition/NicknameField';

type Props = {
  opponentSize: number;
  players: RosterEntry[]; accountsChanged: () => void; maxAccounts: number;
  path: string; war: War; disabled: boolean; readOnly: boolean;
  correct: (i: number, outcome: string) => void;
  edit: () => void; refresh: () => void; rename: (name: string, team: Team) => void;
};

export default function WarLedger({ path, war, disabled, readOnly, edit, refresh, rename, correct, players, accountsChanged, maxAccounts, opponentSize }: Props) {
  const [accountVersion, setAccountVersion] = useState(0);
  const [changing, setChanging] = useState<number>();
  const [explain, setExplain] = useState<number>();
  const ru = useI18n().locale === 'ru';
  const { apiJson, apiPutJson } = useApi();
  const [updating, setUpdating] = useState(false);
  const [accountError, setAccountError] = useState(false);
  const over = players.filter(p => p.attacks > p.limit);
  async function setAccounts(name: string, accounts: number) {
    setUpdating(true);
    setAccountError(false);
    try {
      await apiPutJson<{ name: string; accounts: number }, void>(path + '/accounts', { name, accounts });
      accountsChanged();
      setAccountVersion(n => n + 1);
    } catch {
      setAccountError(true);
    } finally {
      setUpdating(false);
    }
  }
  const [tab, setTab] = useState<'history' | Team>('history');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [review, setReview] = useState<Review>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const request = new AbortController();
    apiJson<Review>(path + '/attacks/review', { signal: request.signal, cache: 'no-store' }).then(result => {
      if (!request.signal.aborted) setReview(result);
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => request.abort();
  }, [apiJson, path]);
  const matches = new Map((review?.revision === war.revision ? review.findings : []).map(f => [f.row, f] as const));
  const attacks = war.attacks.map((row, i) => ({ row, i, warning: duplicateLabel(matches.get(i), ru) }));
  const flagged = attacks.filter(({ row }) => row.estimate?.needsReview || !row.outcome || row.outcome === 'UNKNOWN');
  const duplicates = attacks.filter(item => item.warning);
  const aliases = players.find(p => p.name === query)?.aliases ?? [];
  const shown = (filter === 'review' ? flagged : filter === 'duplicates' ? duplicates : attacks)
    .filter(({ row }) => filter === 'attacker' ? row.team === 'BLUE' && (row.leftName === query || aliases.includes(row.leftName))
      : [row.leftName, row.rightName].some(name => name.toLowerCase().includes(query.trim().toLowerCase())));
  const control = 'rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-40';
  const outdated = review && review.revision !== war.revision;

  function player(name: string, team: Team) {
    if (readOnly) return <bdi className={teamColor(team)}>{name}</bdi>;
    return <button disabled={disabled || outdated} onClick={() => rename(name, team)}
      title={ru ? 'Переименовать во всей войне' : 'Rename throughout this war'} className={'text-left [overflow-wrap:anywhere] ' + teamColor(team)}>
      <bdi>{name}</bdi> <Pencil size={11} className="inline opacity-50" />
    </button>;
  }
  return <section className="mt-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1">
        {(['history', 'BLUE', 'RED'] as const).map(value => (
          <button key={value} aria-pressed={tab === value} onClick={() => setTab(value)}
            className={`rounded-lg px-3 py-2 text-sm font-semibold aria-pressed:bg-[var(--surface-strong)] ${value === 'history' ? '' : teamColor(value)}`}>
            {value === 'history' ? (ru ? 'Атаки' : 'Attacks') + ' · ' + attacks.length
              : value === 'BLUE' ? (ru ? 'Синие' : 'Blue') : (ru ? 'Красные' : 'Red')}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <button disabled={disabled} onClick={refresh} className={control} aria-label={ru ? 'Обновить' : 'Refresh'}><RefreshCw size={16} /></button>
        {!readOnly && <button className={control} disabled={disabled || outdated} onClick={edit}>
          {attacks.length ? (ru ? 'Изменить атаки' : 'Edit attacks') : (ru ? 'Ввести вручную' : 'Enter manually')}
        </button>}
      </div>
    </div>
    {(failed || outdated) && <p role="alert" className="text-sm text-[var(--warning-text)]">
      {outdated ? (ru ? 'История изменилась. Обновите данные.' : 'History changed. Refresh the data.')
        : (ru ? 'Не удалось проверить повторы.' : 'Could not check for duplicates.')}
    </p>}
    {over.length > 0 && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 p-3 text-sm text-[var(--warning-text)]">
      <strong>{ru ? 'Превышен лимит атак' : 'Attack limit exceeded'}</strong>
      {over.map(p => <button key={p.name} className="underline" onClick={() => {
        setTab('history'); setFilter('attacker'); setQuery(p.name);
      }}><bdi>{p.name}</bdi> · {p.attacks}/{p.limit}</button>)}
      <button className="ml-auto font-semibold" onClick={() => setTab('BLUE')}>{ru ? 'Настроить аккаунты' : 'Set accounts'}</button>
    </div>}
    {accountError && <p role="alert">{ru ? 'Не удалось сохранить число аккаунтов.' : 'Could not save account count.'}</p>}
    {tab === 'history' && !readOnly && attacks.length > 0 && <p className="text-sm text-[var(--foreground-soft)]">
      {ru ? 'Чтобы добавить составы, выберите команду и откройте «Оборона». Сохраните изменения перед сменой команды.' :
        'Select a team and open Defense to add lineups. Save changes before switching teams.'}
    </p>}
    {tab !== 'history' ? <WarStatistics key={tab} team={tab} path={path}
      history={war.revision} manage={!readOnly && !disabled && !outdated && !updating}
      accountVersion={accountVersion} capacity={tab === 'BLUE' ? maxAccounts : opponentSize}
      accountCell={tab !== 'BLUE' ? undefined : name => {
        const entry = players.find(p => p.name === name);
        if (!entry) return null;
        return <div className="mt-1 flex w-max items-center gap-2 whitespace-nowrap text-xs tabular-nums [overflow-wrap:normal]">
          {readOnly ? <span>×{entry.accounts}</span> : <select value={entry.accounts}
            className="rounded border border-[var(--border)] bg-[var(--input-bg)] p-1"
            aria-label={(ru ? 'Аккаунтов у ' : 'Accounts for ') + name}
            disabled={updating || outdated} onChange={event => setAccounts(name, Number(event.target.value))}>
            {Array.from({ length: Math.min(30, maxAccounts) }, (_, i) =>
              <option key={i} value={i + 1}>{i + 1} {ru ? 'акк.' : 'acct.'}</option>)}
          </select>}
          <button className={entry.attacks > entry.limit ? 'text-[var(--danger-text)] underline' : 'underline'}
            onClick={() => { setTab('history'); setFilter('attacker'); setQuery(name); }}>{entry.attacks}/{entry.limit}</button>
        </div>;
      }} /> : !attacks.length ?
      <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--foreground-soft)]">
        {ru ? 'В этой войне пока нет подтверждённых атак.' : 'No confirmed attacks yet.'}
      </p> : <>
        <div className="flex flex-wrap items-center gap-2">
          <input autoComplete="off" className={control + ' min-w-0'} placeholder={ru ? 'Ник игрока' : 'Player name'} aria-label={ru ? 'Ник игрока' : 'Player name'}
            value={query} onChange={event => { if (filter === 'attacker') setFilter('all'); setQuery(event.target.value); }} />
          <select className={control} value={filter} onChange={event => setFilter(event.target.value)} aria-label={ru ? 'Фильтр атак' : 'Attack filter'}>
            <option value="all">{ru ? 'Все атаки' : 'All attacks'}</option>
            {filter === 'attacker' && <option value="attacker">{ru ? 'Атаки игрока' : 'Player attacks'}</option>}
            <option value="review">{ru ? 'На проверку' : 'Review'} · {flagged.length}</option>
            <option value="duplicates">{ru ? 'Возможные повторы' : 'Possible duplicates'} · {duplicates.length}</option>
          </select>
          <span className="text-xs text-[var(--foreground-soft)]">{war.newestFirst ? (ru ? 'Сначала новые' : 'Newest first') : (ru ? 'Сначала старые' : 'Oldest first')}</span>
        </div>
        {!shown.length && <p>{ru ? 'Нет совпадений.' : 'No matches.'}</p>}
        <div className="grid grid-cols-[2rem_1fr_3rem_1fr] gap-1 px-2 text-xs font-semibold text-[var(--foreground-soft)] sm:grid-cols-[3rem_1fr_4rem_1fr_2fr] sm:px-3">
          <span>№</span><span>{ru ? 'Атака' : 'Attacker'}</span><span className="text-center">{ru ? 'Очки' : 'Score'}</span>
          <span>{ru ? 'Защита' : 'Defender'}</span><span className="hidden sm:block">{ru ? 'Исход' : 'Outcome'}</span>
        </div>
        <ol className="max-h-[65svh] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] text-sm">
          {shown.map(({ row, i, warning }) => {
            const estimate = row.estimate;
            return <li key={i} className="grid grid-cols-[2rem_1fr_3rem_1fr] items-center gap-1 p-2 [overflow-wrap:anywhere] sm:grid-cols-[3rem_1fr_4rem_1fr_2fr] sm:p-3">
              <span className="text-xs text-[var(--foreground-soft)]">#{i + 1}</span>
              {player(row.leftName, row.team)}
              <strong className="text-center tabular-nums">{row.score}</strong>
              {player(row.rightName, opposite(row.team))}
              <div className="col-span-full flex flex-wrap items-center gap-x-2 text-xs sm:col-span-1">
                {changing === i ? <select autoFocus aria-label={ru ? 'Изменить исход' : 'Edit outcome'}
                  className="rounded-lg bg-[var(--input-bg)] p-2" defaultValue="" onBlur={() => setChanging(undefined)}
                  onChange={event => { setChanging(undefined); correct(i, event.target.value); }}>
                  <option value="" disabled>{ru ? 'Выберите исход' : 'Select outcome'}</option>
                  <option value="AUTO">{ru ? 'Пересчитать' : 'Recalculate'}</option>
                  {(['SUCCESS_ONE_SHOT', 'FAIL_FULL_ATTACK', 'SUCCESS_CLEANUP', 'FAIL_CLEANUP'] as const).map(key =>
                    <option key={key} value={key}>{outcomes[key][ru ? 0 : 1]}</option>)}
                </select> : <>
                  <strong>{outcomes[row.outcome ?? 'UNKNOWN'][ru ? 0 : 1]}</strong>
                  {!readOnly && <button disabled={disabled || outdated} className="p-1 text-[var(--accent-text)]"
                    aria-label={ru ? 'Исправить исход' : 'Correct outcome'} onClick={() => setChanging(i)}><Pencil size={14}/></button>}
                </>}
                {(row.cleanup != null || row.targetDefeated != null) && <span>{ru ? 'Вручную' : 'Manual'}</span>}
                {estimate?.needsReview && <button className="p-1 text-[var(--warning-text)]" aria-expanded={explain === i}
                  aria-label={ru ? 'Почему исход неточный?' : 'Why uncertain?'} onClick={() => setExplain(explain === i ? undefined : i)}>
                  <TriangleAlert size={15}/></button>}
                {explain === i && <p className="w-full text-[var(--foreground-soft)]">
                  {/^(unknown|неизвестный|неизвестно|\?{1,3})$/i.test(row.rightName)
                    ? (ru ? 'Защитник неизвестен. Предыдущие атаки на него нельзя связать.' : 'Unknown defender. Earlier hits cannot be linked.')
                    : (ru ? 'Очки близки к границе или цепочка атак неполная. Сверьте исход со скриншотом.' : 'Borderline score or incomplete sequence. Check the screenshot.')}
                </p>}
                {warning && <span className="text-[var(--warning-text)]">{warning}</span>}
              </div>
            </li>;
          })}
        </ol>
      </>}
  </section>;
}
