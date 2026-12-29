'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { persistBatch } from '../recognition/queue';
import { ask } from './ask';
import { ApiError, useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ALLIANCES_API, type Alliance } from './alliance';
import ScreenshotRecognition from '@/components/recognition/ScreenshotRecognition';
import WarStatistics from './WarStatistics';
import WarShares from './WarShares';
import { ModeBadge, ModePicker } from './WarModes';

type NewWar = { mode: string | null; warDate: string; opponentName: string; teamSize: number; opponentSize: number };
type Unused = { teamUnused: number; opponentUnused: number };
type War = NewWar & { id: string; teamAverage: number | null; opponentAverage: number | null;
  teamUnused: number | null; opponentUnused: number | null };
type History = { items: War[]; total: number; hasNext: boolean };
const button = 'rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold disabled:opacity-50';
const primary = 'inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const field = 'mt-1 block w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-base';

function today() {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

export default function AllianceWars({ alliance }: { alliance: Alliance }) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const { apiJson, apiPostJson, apiDeleteVoid, apiPutJson } = useApi();
  const [editingMode,setEditingMode] = useState(false);
  const [editingCounts,setEditingCounts] = useState(false);
  const [countError,setCountError] = useState('');
  const { userId } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');
  const path = `${ALLIANCES_API}/${alliance.id}/wars`;
  const [history, setHistory] = useState<History | null>(null);
  const [request, setRequest] = useState({ page: 0 });
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<War | null>(null);
  const [selected, setSelected] = useState<War | null>(null);
  const [stats, setStats] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    apiJson<History>(path + '?page=' + request.page, { cache: 'no-store', signal })
      .then(result => { if (!signal.aborted) setHistory(result); })
      .catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [apiJson, path, request]);

  function load(page: number) {
    setFailed(false);
    setHistory(null);
    setRequest({ page });
  }

  async function deleteWar(war: War) {
    if (deleting || !history || !userId) return;
    const date = new Date(war.warDate + 'T00:00:00').toLocaleDateString(locale, { dateStyle: 'long' });
    const message = ru
      ? `Удалить войну против «${war.opponentName}» за ${date}?\n\nВсе её атаки будут удалены безвозвратно. Статистика пересчитается. Очередь скриншотов в этом браузере будет очищена.`
      : `Delete the war against “${war.opponentName}” on ${date}?\n\nAll its attacks will be permanently deleted. Statistics will update and this browser’s screenshot queue will be cleared.`;
    if (!await ask(ru, message, undefined, ru ? 'Удалить войну' : 'Delete war')) return;
    setDeleting(true);
    setNotice('');
    const warPath = path + '/' + war.id;
    try {
      await apiDeleteVoid(warPath);
      setSaved(current => current?.id === war.id ? null : current);
      load(history.items.length === 1 && !history.hasNext ? Math.max(0, request.page - 1) : request.page);
      try {
        await persistBatch(userId + ':' + warPath, null, false);
        setNotice(ru ? 'Война удалена.' : 'War deleted.');
      } catch {
        setNotice(ru ? 'Война удалена. Не удалось очистить локальную очередь.' : 'War deleted. Could not clear the local queue.');
      }
    } catch {
      setNotice(ru ? 'Не удалось подтвердить удаление. Обновите историю.' : 'Could not confirm deletion. Refresh history.');
    } finally {
      setDeleting(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const input = {
      mode: String(form.get('mode')),
      warDate: String(form.get('warDate')),
      opponentName: String(form.get('opponentName')).trim(),
      teamSize: Number(form.get('teamSize')),
      opponentSize: Number(form.get('opponentSize')),
      teamUnused: Number(form.get('teamUnused')),
      opponentUnused: Number(form.get('opponentUnused')),
    };
    if (input.teamUnused > input.teamSize*6 || input.opponentUnused > input.opponentSize*6) {
      setError(ru ? 'Неиспользованных атак не может быть больше шести на участника.' : 'At most six unused attacks per player.');
      return;
    }
    if (!input.opponentName || Array.from(input.opponentName).length > 100) {
      setError(ru ? 'Введите название соперника до 100 символов.' : 'Enter an opponent name of up to 100 characters.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const war = await apiPostJson<NewWar & Unused, War>(path, input);
      setSaved(war);
      setCreating(false);
      load(0);
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 400
        ? (ru ? 'Проверьте название, дату и число участников.' : 'Check the name, date and team sizes.')
        : (ru ? 'Не удалось подтвердить сохранение. Проверьте историю перед повтором.' : 'Could not confirm saving. Check history before retrying.'));
    } finally {
      setSaving(false);
    }
  }

  if (selected) return (
    <section data-war-scroll className="mt-6 border-t border-[var(--border)] pt-5">
      <div className="my-5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold [overflow-wrap:anywhere]">
          <bdi className="text-[var(--accent-text)]">{alliance.name}</bdi> · <bdi className="text-[var(--danger-text)]">{selected.opponentName}</bdi>
        </h3>
        <time dateTime={selected.warDate} className="text-sm text-[var(--foreground-soft)]">
          {new Date(selected.warDate + 'T00:00:00').toLocaleDateString(locale, { dateStyle: 'long' })}
        </time>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ModeBadge code={selected.mode} ru={ru} />
        {alliance.role !== 'OBSERVER' && <WarShares key={selected.id} path={path + '/' + selected.id + '/shares'} />}
        {alliance.role !== 'OBSERVER' && <button className={button} disabled={saving}
          onClick={() => { setEditingMode(!editingMode); setError(''); }}>{editingMode ? (ru?'Отмена':'Cancel') : (ru?'Изменить режим':'Edit mode')}</button>}
      </div>
      {editingMode && <form className="mb-4" onSubmit={async e => {
        e.preventDefault();
        const mode = new FormData(e.currentTarget).get('mode');
        if (typeof mode !== 'string' || !mode) {
          setError(ru?'Выберите режим войны.':'Select a war mode.');
          return;
        }
        setError('');
        setSaving(true);
        try {
          const updated = await apiPutJson<{mode:string},War>(path+'/'+selected.id+'/mode',{mode});
          setSelected(current => current?.id === updated.id ? updated : current);
          setEditingMode(false);
          load(request.page);
        } catch (reason) {
          const status = reason instanceof ApiError ? reason.status : 0;
          const message = status === 403 ? (ru?'Недостаточно прав для изменения режима.':'You cannot change this mode.')
            : status === 400 ? (ru?'Сервер отклонил выбранный режим.':'The server rejected this mode.')
            : status ? (ru?'Не удалось сохранить режим.':'Could not save mode.')
            : (ru?'Не удалось подтвердить сохранение. Обновите историю войн.':'Save not confirmed. Refresh war history.');
          setError(status ? message+' (HTTP '+status+')' : message);
        }
        finally { setSaving(false); }
      }}>
        <ModePicker ru={ru} value={selected.mode} />
        <button disabled={saving} className={primary+' mt-2'}>{ru?'Сохранить':'Save'}</button>
        {error && <p role="alert">{error}</p>}
      </form>}
      <div className="mb-5 grid grid-cols-2 gap-2 text-xs sm:text-sm">
        {[selected.teamSize, selected.opponentSize].map((size, i) => (
          <div key={i} className={`rounded-lg border-l-4 bg-[var(--surface-strong)] p-3 ${i ? 'border-rose-400' : 'border-blue-500'}`}>
            {i ? (ru ? 'Соперник' : 'Opponent') : (ru ? 'Наш альянс' : 'Our team')} · {size} {ru ? 'игр.' : 'players'}
            <span className="block text-xs text-[var(--foreground-soft)]">
              {(i ? selected.opponentAverage : selected.teamAverage)?.toLocaleString(locale) ?? '—'} {ru ? 'очков за защиту в среднем' : 'average points per defense'}
            </span>
          </div>
        ))}
      </div>
      {alliance.role !== 'OBSERVER' && <div className="mb-3">
        <button className={button} disabled={saving} onClick={() => { setEditingCounts(!editingCounts); setCountError(''); }}>
          {editingCounts ? (ru?'Отмена':'Cancel') : (ru?'Неиспользованные атаки':'Unused attacks')}
        </button>
        {editingCounts && <form className="mt-2 flex flex-wrap items-end gap-3 text-sm" onSubmit={async e => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setSaving(true);
          setCountError('');
          try {
            const updated = await apiPutJson<Unused,War>(path+'/'+selected.id+'/unused',{
              teamUnused:Number(form.get('teamUnused')), opponentUnused:Number(form.get('opponentUnused'))
            });
            setSelected(current => current?.id === updated.id ? updated : current);
            setSaved(null);
            setEditingCounts(false);
            load(request.page);
          } catch { setCountError(ru?'Не удалось сохранить количество атак.':'Could not save attack counts.'); }
          finally { setSaving(false); }
        }}>
          {(['team','opponent'] as const).map(side => <label key={side}>
            {side==='team' ? (ru?'Наш альянс':'Our team') : (ru?'Соперник':'Opponent')}
            <input className={field} type="number" required min={0} max={selected[`${side}Size`]*6}
              name={side+'Unused'} defaultValue={selected[`${side}Unused`] ?? 0} />
          </label>)}
          <button className={primary} disabled={saving}>{ru?'Сохранить':'Save'}</button>
          {countError && <p role="alert">{countError}</p>}
        </form>}
      </div>}
      <ScreenshotRecognition key={selected.id} sizes={{ blue: selected.teamSize, red: selected.opponentSize,
        teamUnused:selected.teamUnused, opponentUnused:selected.opponentUnused }} warPath={path + '/' + selected.id} readOnly={alliance.role === 'OBSERVER'}
        onBack={() => { setEditingMode(false); setEditingCounts(false); setSelected(null); }} />
    </section>
  );

  return (
    <section data-war-scroll className="mt-4">
      <div className="mb-5 flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {[false, true].map(value => <button key={String(value)} aria-pressed={stats === value}
          className={stats === value ? primary : button} onClick={() => setStats(value)}>
          {value ? (ru ? 'Игроки и статистика' : 'Players and statistics') : (ru ? 'Войны' : 'Wars')}
        </button>)}
      </div>
      {stats && <WarStatistics path={ALLIANCES_API + '/' + alliance.id} manage={alliance.role !== 'OBSERVER'} />}
      <div hidden={stats}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-xl font-semibold">{ru ? 'История войн' : 'War history'} {history && `(${history.total})`}</h3>
        {alliance.role !== 'OBSERVER' && !creating && (
          <button className={primary} onClick={() => { setCreating(true); setError(''); setSaved(null); }}>
            <Plus size={16} />{ru ? 'Добавить войну' : 'Add war'}
          </button>
        )}
      </div>
      {creating && (
        <form autoComplete="off" className="mb-5 rounded-xl border border-[var(--border)] p-4 text-sm" onSubmit={submit}>
          <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
            <label className="min-w-0 sm:col-span-2">{ru ? 'Дата войны' : 'War date'}
              <input className={field} type="date" name="warDate" required defaultValue={today()} />
            </label>
            <ModePicker ru={ru} />
            {(['team', 'opponent'] as const).map(side => (
              <div key={side} className="min-w-0 space-y-3">
                <label className="block">{side === 'team' ? (ru ? 'Наш альянс' : 'Our alliance') : (ru ? 'Соперник' : 'Opponent')}
                  {side === 'team'
                    ? <input className={field} readOnly value={alliance.name} />
                    : <input autoComplete="off" className={field} required name="opponentName" dir="auto" />}
                </label>
                <label className="block">{ru ? 'Число участников' : 'Players'}
                  <input autoComplete="off" className={field} required type="number" inputMode="numeric" name={side + 'Size'} min={1} max={30} step={1} placeholder="1–30" />
                </label>
                <label className="block">{ru ? 'Неиспользованные атаки' : 'Unused attacks'}
                  <input className={field} required type="number" inputMode="numeric" name={side+'Unused'} min={0} max={180}
                    defaultValue={0} />
                </label>
              </div>
            ))}
            {error && <p role="alert" className="text-[var(--danger-text)] sm:col-span-2">{error}</p>}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button className={primary} type="submit">{saving ? '…' : ru ? 'Сохранить' : 'Save'}</button>
              <button className={button} type="button" onClick={() => setCreating(false)}>{ru ? 'Отмена' : 'Cancel'}</button>
            </div>
          </fieldset>
        </form>
      )}
      {saved && !creating && <p role="status" className="mb-3 text-sm [overflow-wrap:anywhere]">
        {ru ? 'Добавлена война против ' : 'Added war against '}<bdi>{saved.opponentName}</bdi>{' '}
        <button className="font-semibold text-[var(--accent-text)]" onClick={() => { setSelected(saved); setSaved(null); }}>
          {ru ? 'Открыть войну' : 'Open war'}
        </button>
      </p>}
      {notice && <p role="status" className="mb-3 text-sm">{notice}</p>}
      {failed ? <div role="alert" className="flex flex-wrap items-center gap-3">
        {ru ? 'История недоступна.' : 'Could not load history.'}
        <button className={button} onClick={() => load(request.page)}>{ru ? 'Повторить' : 'Retry'}</button>
      </div> : !history ? <p role="status">{ru ? 'Загрузка…' : 'Loading…'}</p> : (
        <>
          {!history.items.length && <p className="text-[var(--foreground-soft)]">{ru ? 'Войн пока нет.' : 'No wars yet.'}</p>}
          <ol className="space-y-3">
            {history.items.map(war => (
              <li key={war.id} className="grid gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 transition hover:border-blue-500/60 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                <ModeBadge code={war.mode} ru={ru} />
                <time dateTime={war.warDate} className="text-sm text-[var(--foreground-soft)]">
                  {new Date(war.warDate + 'T00:00:00').toLocaleDateString(locale, { dateStyle: 'long' })}
                </time>
                </div>
                <div className="order-last flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                {alliance.role !== 'OBSERVER' && <button type="button" disabled={creating || deleting}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-[var(--foreground-soft)] hover:bg-red-500/10 hover:text-[var(--danger-text)] disabled:opacity-40"
                  onClick={() => deleteWar(war)}>
                  <Trash2 size={15} />{ru ? 'Удалить' : 'Delete'}
                </button>}
                <button disabled={creating || deleting} className="ml-auto min-h-10 rounded-lg bg-blue-500/10 px-3 text-sm font-semibold text-[var(--accent-text)] disabled:opacity-40" onClick={() => { setSelected(war); setSaved(null); }}>
                  {ru ? 'Открыть войну' : 'Open war'} →
                </button>
                </div>
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-strong)] p-3 text-sm [overflow-wrap:anywhere] sm:text-base">
                  <div className="border-l-4 border-blue-500 pl-3">
                    <strong><bdi>{alliance.name}</bdi></strong>
                    <p className="text-sm">{ru ? 'Участников' : 'Players'} · {war.teamSize}</p>
                  </div>
                  <div className="border-l-4 border-rose-500 pl-3">
                    <strong><bdi>{war.opponentName}</bdi></strong>
                    <p className="text-sm">{ru ? 'Участников' : 'Players'} · {war.opponentSize}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {(request.page > 0 || history.hasNext) && <div className="mt-4 flex justify-between">
            <button className={button} disabled={!request.page} onClick={() => load(request.page - 1)}>{ru ? 'Назад' : 'Previous'}</button>
            <button className={button} disabled={!history.hasNext} onClick={() => load(request.page + 1)}>{ru ? 'Далее' : 'Next'}</button>
          </div>}
        </>
      )}
      </div>
    </section>
  );
}
