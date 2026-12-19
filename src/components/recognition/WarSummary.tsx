'use client';

import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '@/lib/i18n/i18n-context';
import AttackTable from './AttackTable';
import { ask } from '../alliances/ask';
import { teamColor, type Attack, type Teams, type Team } from './war';

export default function WarSummary({ teams, attacks, disabled, save, persistent = false, readOnly = false, onEdit }: {
  persistent?: boolean;
  readOnly?: boolean;
  onEdit?: () => void;
  teams: Teams;
  attacks: Attack[];
  disabled: boolean;
  save: (rows: Attack[]) => void;
}) {
  const ru = useI18n().locale === 'ru';
  const [tab, setTab] = useState<Team | 'history'>('BLUE');
  const players = tab === 'history' ? [] : [...teams[tab].values()].sort((a, b) => b.points - a.points);
  const tabs = [
    { key: 'BLUE', title: ru ? 'Синие' : 'Blue', count: teams.BLUE.size },
    { key: 'RED', title: ru ? 'Красные' : 'Red', count: teams.RED.size },
    { key: 'history', title: ru ? 'История' : 'History', count: attacks.length },
  ] as const;

  async function rename(name: string) {
    if (tab === 'history') return;
    const next = (await ask(ru, ru ? 'Изменить ник во всей истории' : 'Rename player in all attacks', name))?.trim();
    if (!next || next === name) return;
    if (next.length > 128) {
      await ask(ru, ru ? 'Слишком длинный ник. Максимум 128 символов.' : 'Name too long. Maximum 128 characters.');
      return;
    }
    if (teams[tab].has(next) && !await ask(ru, ru ? 'Объединить статистику двух игроков?' : 'Merge both players?')) return;
    save(attacks.map(row => {
      const field = row.team === tab ? 'leftName' : 'rightName';
      return row[field] === name ? { ...row, [field]: next } : row;
    }));
  }

  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-wrap gap-1">
          {tabs.map(({ key, title, count }) => (
            <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}
              className={`rounded-lg px-2 py-2 text-sm font-semibold aria-pressed:bg-[var(--surface-hover)] ${key === 'history' ? '' : teamColor(key)}`}>
              {title} · {count}
            </button>
          ))}
        </div>
        {persistent ? (!readOnly && <button type="button" disabled={disabled} onClick={onEdit}
          className="rounded-lg border border-[var(--border)] px-3 py-2 text-sm disabled:opacity-40">
          {ru ? 'Изменить атаки' : 'Edit attacks'}
        </button>) : <button type="button" disabled={disabled || !attacks.length} className="px-2 text-sm disabled:opacity-40"
          onClick={async () => {
            if (await ask(ru, ru ? 'Очистить историю и начать новую войну?' : 'Clear all attacks and start a new war?')) save([]);
          }}>
          {ru ? 'Новая война' : 'New war'}
        </button>}
      </div>
      {persistent && !attacks.length ? (
        <p className="p-4 text-sm text-[var(--foreground-soft)]">{ru ? 'Подтверждённых атак пока нет.' : 'No confirmed attacks yet.'}</p>
      ) : persistent && tab === 'history' ? (
        <div className="max-h-[55svh] overflow-auto">
          <table className="w-full table-fixed text-sm [overflow-wrap:anywhere]">
            <thead className="sticky top-0 bg-[var(--surface-strong)]">
              <tr><th className="p-2 text-left">{ru ? 'Атака' : 'Attacker'}</th>
                <th className="w-16">{ru ? 'Очки' : 'Score'}</th>
                <th className="p-2 text-right">{ru ? 'Защита' : 'Defender'}</th></tr>
            </thead>
            <tbody>{attacks.map((row, i) => (
              <tr key={i} className="border-t border-[var(--border)]">
                <td className={'p-2 ' + teamColor(row.team)}><bdi>{row.leftName}</bdi></td>
                <td className="text-center font-semibold tabular-nums">{row.score}</td>
                <td className={'p-2 text-right ' + teamColor(row.team === 'BLUE' ? 'RED' : 'BLUE')}><bdi>{row.rightName}</bdi></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : tab === 'history' ? (
        <AttackTable rows={attacks} teams={teams} editing saving={disabled} onSave={save} panel="max-h-[55svh]" />
      ) : (
        <div className="overflow-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="bg-[var(--surface-hover)] text-[var(--foreground-soft)]">
              <tr className="[&>th]:p-2 sm:[&>th]:px-5">
                <th className="text-left">{ru ? 'Игрок' : 'Player'}</th>
                <th>{ru ? 'Очки' : 'Points'}</th>
                <th>{ru ? 'Свои атаки' : 'Attacks'}</th>
                <th>{ru ? 'Атак по обороне' : 'Attacks received'}</th>
              </tr>
            </thead>
            <tbody>
              {players.map(player => (
                <tr key={player.name} className="border-t border-[var(--border)] [&>td]:p-2 sm:[&>td]:px-5">
                  <td className="text-left">
                    {readOnly ? <bdi className={teamColor(tab)}>{player.name}</bdi> : <button type="button" disabled={disabled} onClick={() => rename(player.name)}
                      title={ru ? 'Изменить ник' : 'Rename player'} className={`inline-flex items-center gap-2 text-left ${teamColor(tab)}`}>
                      {player.name}<Pencil size={13} className="shrink-0 opacity-60" />
                    </button>}
                  </td>
                  <td className="font-semibold">{player.points}</td><td>{player.attacks}</td><td>{player.defenses}</td>
                </tr>
              ))}
            </tbody>
            {players.length > 0 && <tfoot className="border-t border-[var(--border)] font-bold [&_td]:p-2 sm:[&_td]:px-5">
              <tr><td className="text-left">{ru ? 'Всего' : 'Total'}</td>
                {(['points', 'attacks', 'defenses'] as const).map(field =>
                  <td key={field}>{players.reduce((sum, player) => sum + player[field], 0)}</td>)}
              </tr>
            </tfoot>}
          </table>
        </div>
      )}
      {!persistent && <p className="px-4 py-3 text-xs text-[var(--foreground-soft)]">
        {ru ? 'Только подтверждённые атаки. История хранится в памяти до перезапуска сервиса или суток бездействия.'
          : 'Confirmed attacks only. History expires on service restart or after a day of inactivity.'}
      </p>}
    </section>
  );
}
