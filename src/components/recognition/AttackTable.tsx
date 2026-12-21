'use client';

import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import { usePreview, type Order } from './preview';
import NicknameField, { closest, type RosterEntry } from './NicknameField';
import { useI18n } from '@/lib/i18n/i18n-context';
import { duplicateLabel, opposite, outcomes, suggest, teamColor, type Attack, type AttackRow, type Teams, type Finding, type Review } from './war';

export type Draft = Omit<AttackRow, 'score' | 'leftName' | 'rightName'> & {
  visual?: { source: string; picture: string; uncertain: boolean };
  finding?: Finding; score: string; leftName: string; rightName: string;
  leftOcr: string | null; rightOcr: string | null;
};
const emptyRow: Draft = {
  targetDefeated: null, cleanup: null,
  team: null, leftName: '', score: '', rightName: '',
  leftOcr: null, rightOcr: null, leftPattern: null, rightPattern: null,
};
const fields = ['leftName', 'score', 'rightName'] as const;

export default function AttackTable({ rows, rawText, panel, teams, onSave, saving, editing = false, canSave = true, allowEmpty = false, alliance = false, review, order, draft, onDraft, next, players = [] }: {
  players?: RosterEntry[];
  order?: Order;
  draft?: Draft[];
  onDraft?: (rows: Draft[]) => void;
  next?: boolean;
  alliance?: boolean;
  review?: Review;
  allowEmpty?: boolean;
  rows: AttackRow[];
  rawText?: string;
  panel: string;
  teams: Teams;
  saving: boolean;
  editing?: boolean;
  canSave?: boolean;
  onSave: (attacks: Attack[]) => void;
}) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  function resolve(row: AttackRow, i: number, left: boolean) {
    const text = left ? row.leftName : row.rightName;
    if (!row.team || editing) return text ?? '';
    const team = left ? row.team : opposite(row.team);
    const match = review?.findings.find(f => f.row === i)?.[left ? 'left' : 'right'];
    if (alliance && match && match.reason !== 'SIMILAR') return match.name;
    if (alliance && team === 'BLUE' && text) return text;
    const local = suggest(teams[team], text, left ? row.leftPattern : row.rightPattern);
    return local || text || (alliance && team === 'RED' ? 'UNKNOWN' : '');
  }
  const [typing, setTyping] = useState(false);
  const [values, updateValues] = useState<Draft[]>(() => draft ?? (rows?.length ? rows.map((row, i) => ({
    ...row,
    finding: review?.findings.find(f => f.row === i),
    leftOcr: 'leftOcr' in row ? (row as Attack).leftOcr : row.leftName,
    rightOcr: 'rightOcr' in row ? (row as Attack).rightOcr : row.rightName,
    leftName: resolve(row, i, true),
    rightName: resolve(row, i, false),
    score: row.score?.toString() ?? '',
  })) : [emptyRow]));
  useEffect(() => { onDraft?.(values); }, [values, onDraft]);
  function setValues(update: (current: Draft[]) => Draft[], delayed = false) {
    setTyping(delayed);
    updateValues(update);
  }
  const { predicted, pending, failed, flagged } = usePreview(values, order, typing);
  const visual = !!draft?.some(row => row.visual);
  const [onlyReview, setOnlyReview] = useState(false);
  const checks = values.map((row,i) => !row.team || fields.some(field => !row[field].trim()) ||
    !!row.visual?.uncertain || !!flagged?.[i]);
  const known = new Set([...teams.BLUE.keys(), ...players.map(p => p.name)]);
  const blueNames = [...known];
  const options = { BLUE: new Set(known), RED: new Set(teams.RED.keys()) };
  for (const item of values) {
    if (!item.team) continue;
    if (item.leftName.trim()) options[item.team].add(item.leftName.trim());
    if (item.rightName.trim()) options[opposite(item.team)].add(item.rightName.trim());
  }
  const names = { BLUE: [...options.BLUE], RED: [...options.RED] };
  function warning(row: Draft, index: number) {
    if (!row.team) return null;
    const field = row.team === 'BLUE' ? 'leftName' : 'rightName';
    const name = row[field].trim();
    if (!name || known.has(name) || players.some(p => p.aliases.includes(name))) return null;
    const match = closest(name, blueNames);
    return <div className="mb-1 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 px-2 py-1.5 text-xs text-[var(--warning-text)]">
      <strong>{ru ? 'Новый ник альянса' : 'New alliance name'} · <bdi>{name}</bdi></strong>
      {match && <button type="button" className="rounded-md border border-current px-2 py-1"
        onClick={() => edit(index, field, match)}>{ru ? 'Заменить на' : 'Use'} <bdi>{match}</bdi></button>}
    </div>;
  }
  const missing = values.reduce((total, row) =>
    total + Number(!row.team) + fields.filter(field => !row[field].trim()).length, 0);
  const score = ru ? 'Очки' : 'Score';

  function switchTeam(index: number) {
    setValues(current => current.map((item, i) => {
      if (i !== index) return item;
      const team = item.team ? opposite(item.team) : 'BLUE';
      const next = { ...item, team, finding: undefined };
      next.leftPattern = next.rightPattern = null;
      if (alliance) {
        const blue = team === 'BLUE' ? 'leftName' : 'rightName';
        const red = team === 'BLUE' ? 'rightName' : 'leftName';
        if (next[blue] === 'UNKNOWN') next[blue] = '';
        if (!next[red].trim()) next[red] = 'UNKNOWN';
      }
      return next;
    }));
  }

  function edit(index: number, field: typeof fields[number], value: string, delayed = false) {
    if (field === 'score' && (!/^[0-9]*$/.test(value) || Number(value) > (alliance ? 1500 : 999))) return;
    setValues(current => current.map((row, i) => i === index ? { ...row, [field]: value } : row), delayed);
  }

  function move(index: number, step: number) {
    setValues(current => {
      const next = [...current];
      const target = index + step;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function save() {
    if (missing || saving) return;
    onSave(values.map(row => ({
      team: row.team!, leftName: row.leftName.trim(), rightName: row.rightName.trim(),
      leftOcr: row.leftOcr, rightOcr: row.rightOcr, leftPattern: row.leftPattern, rightPattern: row.rightPattern,
      ...(alliance ? { targetDefeated: row.targetDefeated ?? null, cleanup: row.cleanup ?? null } : {}),
      score: Number(row.score),
    })));
  }

  return (
    <fieldset disabled={saving} className={`flex min-w-0 flex-col ${panel}`}>
      {visual && <label className="flex items-center gap-2 px-4 pt-2 text-sm">
        <input type="checkbox" checked={onlyReview} onChange={e => setOnlyReview(e.target.checked)} />
        {ru ? 'Только сомнительные' : 'Review only'} · {checks.filter(Boolean).length} / {values.length}
      </label>}
      {order && <div role="status" className="min-h-5 px-4 text-xs text-[var(--foreground-soft)]">
        {pending && (ru ? 'Пересчитываем исходы…' : 'Updating outcomes…')}
        {failed && (ru ? 'Предпросмотр недоступен. Проверьте данные и версию истории.' : 'Preview unavailable. Check your entries and history version.')}
      </div>}
      {!rows ? (
        <p role="alert" className="px-4 py-2 text-sm text-[var(--warning-text)]">
          {ru ? 'Для распознавания таблицы обновите main-service.' : 'Update main-service to recognize table rows.'}
        </p>
      ) : missing > 0 && (
        <p className="bg-amber-500/10 px-4 py-2 text-sm text-[var(--warning-text)]">
          {ru ? `Заполните поля и выберите цвет атакующего. Осталось ${missing}.` : `Fill in the fields and select the attacking team. ${missing} left.`}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full table-fixed text-sm">
          <thead className="sticky top-0 z-10 bg-[var(--surface-strong)] text-[var(--foreground-soft)]">
            <tr>
              <th scope="col" className="px-2 py-2 text-left">{ru ? 'Атака' : 'Attacker'}</th>
              <th scope="col" className="w-16 py-2 sm:w-20">{score}</th>
              <th scope="col" className="px-2 py-2 text-left">{ru ? 'Защита' : 'Defender'}</th>
            </tr>
          </thead>
          <tbody>
            {values.map((row, index) => onlyReview && !checks[index] ? null : (
              <Fragment key={index}>
              {row.visual && <tr><td colSpan={3} className="px-2 pt-2">
                <div className="text-xs text-[var(--foreground-soft)]">{row.visual.source}
                  {checks[index] && <span className="ml-2 text-[var(--warning-text)]">{row.visual.uncertain || row.score === ''
                    ? (ru ? 'Сверьте очки' : 'Check score') : (ru ? 'Сверьте исход' : 'Check outcome')}</span>}
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={row.visual.picture} alt={row.visual.source} className="mx-auto w-full max-w-3xl rounded" />
              </td></tr>}
              <tr className="border-t border-[var(--border)] focus-within:bg-[var(--surface-hover)]">
                {fields.map(field => {
                  const numeric = field === 'score';
                  const label = numeric ? score : field === 'leftName'
                    ? (ru ? 'Имя слева' : 'Left name') : (ru ? 'Имя справа' : 'Right name');
                  const blank = !row[field].trim();
                  const team = field === 'rightName' && row.team ? opposite(row.team) : row.team;
                  const original = field === 'leftName' ? row.leftOcr : row.rightOcr;
                  const replaced = !numeric && !editing && !blank && original !== row[field];
                  const teamLabel = ru ? 'Сменить команду атакующего' : 'Change attacking team';
                  return (
                    <td key={field} className="p-1">
                      <div className={`flex items-center ${teamColor(team)}`}>
                      {field === 'leftName' && (
                        <button type="button" aria-label={`${teamLabel}, ${index + 1}, ${team ?? '?'}`} title={teamLabel}
                          className="w-6 shrink-0 py-1 font-bold"
                          onClick={() => switchTeam(index)}>
                          {team ? '●' : <span className="text-[var(--warning-text)]">?</span>}
                        </button>
                      )}
                      {alliance && !numeric ? <NicknameField value={row[field]} names={team ? names[team].filter(n => n !== row[field] || (team === 'BLUE' ? known.has(n) : teams.RED.has(n))) : [...new Set([...names.BLUE, ...names.RED])]}
                        label={label + ' ' + (index + 1)} ru={ru} title={row[field] || label}
                        onChange={(value, selected) => edit(index, field, value, !selected)}
                        className={`w-full min-w-0 rounded-md border px-2 py-1.5 outline-none focus:border-[var(--accent-text)] ${blank
                          ? 'border-amber-500/60 bg-amber-500/10 placeholder:text-xs' : replaced ? 'border-dashed border-current' : 'border-transparent bg-transparent hover:border-[var(--border)]'}`} /> : <input
                        aria-label={`${label}, ${ru ? 'строка' : 'row'} ${index + 1}`}
                        inputMode={numeric ? 'numeric' : 'text'}
                        maxLength={numeric ? (alliance ? 4 : 3) : 128}
                        autoComplete="off"
                        spellCheck={false}
                        value={row[field]}
                        title={replaced ? `OCR → ${original || '—'}` : row[field] || label}
                        placeholder={numeric ? score : (ru ? 'Введите имя' : 'Enter name')}
                        onChange={event => edit(index, field, event.target.value, true)}
                        className={`w-full min-w-0 rounded-md border py-1.5 outline-none focus:border-[var(--accent-text)] ${numeric
                          ? 'text-center font-semibold tabular-nums' : 'px-2'} ${blank
                          ? 'border-amber-500/60 bg-amber-500/10 placeholder:text-xs placeholder:text-[var(--warning-text)]'
                          : replaced ? 'border-dashed border-current' : 'border-transparent bg-transparent hover:border-[var(--border)]'}`}
                      />}
                      {field === 'rightName' && (
                        <button type="button" className="p-1 text-[var(--foreground-soft)]" aria-label={ru ? 'Удалить строку' : 'Remove row'}
                          onClick={() => setValues(current => current.filter((_, i) => i !== index))}><X size={14} /></button>
                      )}
                      </div>
                    </td>
                  );
                })}
              </tr>
              {alliance && <tr><td colSpan={3} className="px-2 pb-2">
                {!visual && warning(row, index)}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[var(--foreground-soft)]">#{index + 1}</span>
                  <button type="button" className="p-1 disabled:opacity-30" disabled={!index} onClick={() => move(index, -1)}
                    aria-label={(ru ? 'Выше, строка ' : 'Move up, row ') + (index + 1)}><ArrowUp size={14} /></button>
                  <button type="button" className="p-1 disabled:opacity-30" disabled={index === values.length - 1} onClick={() => move(index, 1)}
                    aria-label={(ru ? 'Ниже, строка ' : 'Move down, row ') + (index + 1)}><ArrowDown size={14} /></button>
                  <select className="max-w-full rounded-md border border-[var(--border)] bg-[var(--input-bg)] px-2 py-1"
                    aria-label={(ru ? 'Исход атаки ' : 'Attack outcome ') + (index + 1)}
                    value={row.targetDefeated == null && row.cleanup == null ? 'AUTO'
                      : row.targetDefeated == null || row.cleanup == null ? 'PARTIAL'
                      : row.targetDefeated ? (row.cleanup ? 'SUCCESS_CLEANUP' : 'SUCCESS_ONE_SHOT')
                      : row.cleanup ? 'FAIL_CLEANUP' : 'FAIL_FULL_ATTACK'}
                    onChange={event => {
                      const choice = event.target.value;
                      setValues(current => current.map((item, i) => index !== i ? item : {
                        ...item, targetDefeated: choice === 'AUTO' ? null : choice.startsWith('SUCCESS'),
                        cleanup: choice === 'AUTO' ? null : choice.endsWith('CLEANUP'),
                      }));
                    }}>
                    <option value="AUTO">{row.targetDefeated != null || row.cleanup != null
                      ? (ru ? 'Пересчитать' : 'Recalculate')
                      : pending ? '…' : failed ? '—' : outcomes[predicted[index] ?? 'UNKNOWN'][ru ? 0 : 1]}</option>
                    {(row.targetDefeated == null) !== (row.cleanup == null) && <option value="PARTIAL" disabled>{ru ? 'Частично вручную' : 'Partial override'}</option>}
                    {(['SUCCESS_ONE_SHOT', 'FAIL_FULL_ATTACK', 'SUCCESS_CLEANUP', 'FAIL_CLEANUP'] as const).map(key =>
                      <option key={key} value={key}>{outcomes[key][ru ? 0 : 1]}</option>)}
                  </select>
                  <span className="text-[var(--warning-text)]">{duplicateLabel(row.finding, ru)}</span>
                  {!editing && (['leftName', 'rightName'] as const).map(field => {
                    const original = field === 'leftName' ? row.leftOcr : row.rightOcr;
                    if (!original || original === row[field]) return null;
                    return <button key={field} type="button" className="underline" onClick={() => edit(index, field, original)}>↶ <bdi>{original}</bdi></button>;
                  })}
                </div>
              </td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
        <button type="button" className="px-4 py-2 text-sm text-[var(--accent-text)] hover:underline"
          onClick={() => setValues(current => [...current, emptyRow])}>
          {ru ? '+ Добавить строку' : '+ Add row'}
        </button>
      </div>
      {rawText && (
        <details className="max-h-1/2 overflow-auto border-t border-[var(--border)] px-4 text-sm">
          <summary className="cursor-pointer py-2 text-[var(--foreground-soft)]">{ru ? 'Исходный текст OCR' : 'Raw OCR text'}</summary>
          <pre className="pb-3 whitespace-pre-wrap [overflow-wrap:anywhere]">{rawText}</pre>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2">
        <span className="text-xs text-[var(--foreground-soft)]">{ru ? '● Сменить цвет' : '● Switch team'}</span>
        <button type="button" disabled={!canSave || missing > 0 || (!values.length && !allowEmpty) || !rows || (visual && (pending || failed))} onClick={save}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {next ? (ru ? 'Сохранить и далее →' : 'Save and next →') : editing || alliance ? (ru ? 'Сохранить' : 'Save') : (ru ? 'В историю' : 'Confirm')} · {values.length}
        </button>
      </div>
    </fieldset>
  );
}
