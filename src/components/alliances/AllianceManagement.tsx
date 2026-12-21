'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { ask } from './ask';
import { useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ALLIANCES_API, type Alliance } from './alliance';

type Account = { userId: string; nickname?: string | null };
type Member = Account & { role: Alliance['role'] };
type Application = { id: string; nickname?: string | null; message?: string | null; submittedAt: string };
type Props = { alliance: Alliance; roles: Record<Alliance['role'], string> };

const button = 'rounded-lg border border-[var(--border)] px-3 py-2 text-sm font-medium hover:border-blue-500 disabled:opacity-50';
const danger = button + ' text-[var(--danger-text)] hover:border-red-500';
const row = 'flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] py-3';


export default function AllianceManagement({ alliance, roles }: Props) {
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const { userId } = useAuth();
  const [myName, setMyName] = useState(alliance.nickname);
  const [editing, setEditing] = useState<Account | null>(null);
  function accountLabel(account: Account) {
    if (account.nickname) return account.nickname;
    if (account.userId === userId) return ru ? 'Вы' : 'You';
    return (ru ? 'Участник ' : 'Member ') + account.userId.slice(0, 6);
  }
  const router = useRouter();
  const { apiJson, apiPatchJson, apiDeleteVoid } = useApi();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ members: Member[]; requests: Application[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const owner = alliance.role === 'OWNER';
  const base = `${ALLIANCES_API}/${alliance.id}`;

  async function update(action?: () => Promise<void>, exit = false) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await action?.();
      if (exit) {
        router.replace('/alliances');
        return;
      }
      const [members, requests] = await Promise.all([
        apiJson<Member[]>(base + '/members', { cache: 'no-store' }),
        apiJson<Application[]>(base + '/requests', { cache: 'no-store' }),
      ]);
      setData({ members, requests });
    } catch {
      setData(null);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function saveName() {
    const nickname = editing?.nickname?.trim();
    if (!editing || !nickname || busy) return;
    const target = editing.userId;
    setBusy(true);
    setError(false);
    try {
      await apiPatchJson<{ nickname: string }, void>(base + '/members/' + target + '/nickname', { nickname });
      if (target === userId) setMyName(nickname);
      setData(current => current && ({ ...current, members: current.members.map(m =>
        m.userId === target ? { ...m, nickname } : m) }));
      setEditing(null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function nameEditor(account: Account) {
    if (editing?.userId !== account.userId) return (
      <button type="button" className={button} disabled={busy} onClick={() => setEditing(account)}>
        {account.nickname ? (ru ? 'Изменить ник' : 'Edit name') : (ru ? 'Указать ник' : 'Set name')}
      </button>
    );
    return <form autoComplete="off" className="flex flex-wrap items-center gap-2"
      onSubmit={event => { event.preventDefault(); void saveName(); }}>
      <input required maxLength={128} disabled={busy} aria-label={ru ? 'Игровой ник' : 'In-game name'}
        className="min-w-0 max-w-full rounded-lg border border-[var(--border)] bg-[var(--input-bg)] p-2"
        value={editing.nickname ?? ''} onChange={e => setEditing({ ...account, nickname: e.target.value })} />
      <button className={button} disabled={busy || !editing.nickname?.trim()}>{ru ? 'Сохранить' : 'Save'}</button>
      <button type="button" className={button} disabled={busy} onClick={() => setEditing(null)}>{ru ? 'Отмена' : 'Cancel'}</button>
    </form>;
  }

  function decide(id: string, accept: boolean) {
    void update(() => apiPatchJson<{ accept: boolean }, void>(base + '/requests/' + id, { accept }));
  }

  function changeRole(member: Member) {
    const role = member.role === 'MANAGER' ? 'OBSERVER' : 'MANAGER';
    void update(() => apiPatchJson<{ role: string }, void>(base + '/members/' + member.userId, { role }));
  }

  async function remove(member: Member) {
    const label = accountLabel(member);
    if (await ask(ru, ru ? `Исключить ${label} из альянса?` : `Remove ${label} from the alliance?`)) {
      void update(() => apiDeleteVoid(base + '/members/' + member.userId));
    }
  }

  async function leave() {
    if (userId && await ask(ru, ru ? 'Выйти из альянса? Для возврата потребуется новая заявка.' : 'Leave this alliance? You will need to apply again.')) {
      void update(() => apiDeleteVoid(base + '/members/' + userId), true);
    }
  }

  async function deleteAlliance() {
    const message = ru
      ? `Альянс, история войн и все заявки будут удалены безвозвратно. Для подтверждения введите название «${alliance.name}».`
      : `The alliance, war history and all requests will be permanently deleted. Type “${alliance.name}” to confirm.`;
    const answer = await ask(ru, message, '', ru ? 'Удалить' : 'Delete');
    if (answer?.trim() === alliance.name) void update(() => apiDeleteVoid(base), true);
  }

  return (
    <div className="mt-6 border-t border-[var(--border)] pt-5" aria-busy={busy}>
      <div className="flex flex-wrap justify-between gap-2">
        {alliance.role === 'OBSERVER' && userId && <div className="flex flex-wrap items-center gap-2">
          <bdi className="[overflow-wrap:anywhere]">{myName || (ru ? 'Мой игровой ник' : 'My in-game name')}</bdi>
          {nameEditor({ userId, nickname: myName })}
        </div>}
        {alliance.role !== 'OBSERVER' && (
          <button className={button} disabled={busy} aria-expanded={open} onClick={() => {
            setOpen(!open);
            if (!open) void update();
          }}>
            {open ? (ru ? 'Скрыть управление' : 'Hide management') : (ru ? 'Управление' : 'Manage alliance')}
          </button>
        )}
        {!owner && <button className={danger} disabled={busy} onClick={leave}>{ru ? 'Выйти из альянса' : 'Leave alliance'}</button>}
      </div>
      {busy && <p className="mt-3 text-sm" role="status">{ru ? 'Обновление…' : 'Updating…'}</p>}
      {error && <p className="mt-3 text-sm" role="alert">
        {ru ? 'Не удалось обновить данные. Обновите страницу.' : 'Could not update data. Reload the page.'}
      </p>}
      {open && data && (
        <div className="mt-6">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-semibold">{ru ? 'Заявки' : 'Requests'} ({data.requests.length})</h3>
            <button className={button} disabled={busy} onClick={() => update()}>{ru ? 'Обновить' : 'Refresh'}</button>
          </div>
          <ul>
            {data.requests.map(request => (
              <li key={request.id} className={row}>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  {request.nickname && <bdi className="block font-semibold">{request.nickname}</bdi>}
                  <bdi className="whitespace-pre-wrap">{request.message || (ru ? 'Без сообщения' : 'No message')}</bdi>
                  <p className="text-sm text-[var(--foreground-soft)]">{new Date(request.submittedAt).toLocaleDateString(locale)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} className={button} onClick={() => decide(request.id, true)}>{ru ? 'Принять' : 'Accept'}</button>
                  <button disabled={busy} className={danger} onClick={() => decide(request.id, false)}>{ru ? 'Отклонить' : 'Decline'}</button>
                </div>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 text-lg font-semibold">{ru ? 'Участники на сайте' : 'Site members'} ({data.members.length})</h3>
          <ul>
            {data.members.map(member => (
              <li key={member.userId} className={row}>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <bdi>{accountLabel(member)}</bdi>{member.userId === userId && (ru ? ' (вы)' : ' (you)')}
                  <p className="text-sm text-[var(--foreground-soft)]">{roles[member.role]}</p>
                </div>
                {nameEditor(member)}
                {owner && member.role !== 'OWNER' && (
                  <div className="flex flex-wrap gap-2">
                    <button className={button} disabled={busy} onClick={() => changeRole(member)}>
                      {member.role === 'MANAGER' ? (ru ? 'Сделать наблюдателем' : 'Make observer') : (ru ? 'Назначить руководителем' : 'Make manager')}
                    </button>
                    <button className={danger} disabled={busy} onClick={() => remove(member)}>{ru ? 'Исключить' : 'Remove'}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {owner && <button className={danger + ' mt-6'} disabled={busy} onClick={deleteAlliance}>{ru ? 'Удалить альянс' : 'Delete alliance'}</button>}
        </div>
      )}
    </div>
  );
}
