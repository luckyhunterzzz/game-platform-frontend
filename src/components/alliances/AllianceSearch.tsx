'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useApi } from '@/lib/use-api';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ALLIANCES_API, type Alliance } from './alliance';

type Result = Pick<Alliance, 'id' | 'name' | 'slug'> & { joined: boolean; pending: boolean };
type Results = { items: Result[]; hasNext: boolean };
const button = 'rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold hover:border-blue-500 disabled:opacity-50';

export default function AllianceSearch() {
  const ru = useI18n().locale === 'ru';
  const { apiJson, apiPostJson } = useApi();
  const [applying, setApplying] = useState('');
  const [message, setMessage] = useState('');
  const [nickname, setNickname] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function search(index: number) {
    if (busy || !query.trim()) return;
    setApplying('');
    setBusy(true);
    setError(false);
    try {
      const params = new URLSearchParams({ query: query.trim(), page: String(index) });
      setResults(await apiJson<Results>(`${ALLIANCES_API}?${params}`, { cache: 'no-store' }));
      setPage(index);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function apply(id: string) {
    if (busy || !results) return;
    setBusy(true);
    setError(false);
    try {
      await apiPostJson<{nickname: string; message: string}, void>(`${ALLIANCES_API}/${id}/requests`,
        { nickname: nickname.trim(), message: message.trim() });
      setApplying('');
      setMessage('');
      setResults({ ...results, items: results.items.map(item => item.id === id ? { ...item, pending: true } : item) });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const label = ru ? 'Название альянса' : 'Alliance name';
  return (
    <section className="space-y-4" aria-busy={busy}>
      <form autoComplete="off" className="flex gap-2" onSubmit={event => { event.preventDefault(); void search(0); }}>
        <input autoComplete="off" className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2"
          value={query} aria-label={label} placeholder={label} maxLength={200} disabled={busy}
          onChange={event => { setQuery(event.target.value); setResults(null); setError(false); }} />
        <button className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white disabled:opacity-50" disabled={busy || !query.trim()}>
          {busy ? '…' : ru ? 'Найти' : 'Search'}
        </button>
      </form>
      {error && <p role="alert">{ru ? 'Не удалось выполнить запрос. Повторите поиск.' : 'Request failed. Please search again.'}</p>}
      {results && !results.items.length && <p>{ru ? 'Альянсы не найдены.' : 'No alliances found.'}</p>}
      {results?.items.map(item => (
        <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h3 className="font-bold"><bdi>{item.name}</bdi></h3>
          </div>
          {item.joined ? <Link className={button} href={`/alliances/${item.slug}`}>{ru ? 'Открыть' : 'Open'}</Link>
            : item.pending ? <span className="text-sm" role="status">{ru ? 'Заявка отправлена' : 'Request sent'}</span>
            : applying === item.id ? <form className="w-full space-y-2" autoComplete="off"
              onSubmit={event => { event.preventDefault(); void apply(item.id); }}>
              <label className="block text-sm">{ru ? 'Игровой ник' : 'In-game name'}
                <input required autoComplete="off" maxLength={128} disabled={busy} value={nickname}
                  className="mt-2 block w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3"
                  onChange={event => setNickname(event.target.value)} />
              </label>
              <label className="block text-sm">{ru ? 'Сообщение руководству альянса (необязательно)' : 'Message to alliance managers (optional)'}
                <textarea className="mt-2 block w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] p-3"
                  maxLength={200} disabled={busy}
                  value={message} onChange={event => setMessage(event.target.value)} />
              </label>
              <div className="flex items-center gap-2">
                <button className={button} disabled={busy || !nickname.trim()}>{ru ? 'Отправить' : 'Send'}</button>
                <button type="button" className={button} disabled={busy} onClick={() => setApplying('')}>{ru ? 'Отмена' : 'Cancel'}</button>
                <span className="ml-auto text-xs">{message.length}/200</span>
              </div>
            </form> : <button className={button} disabled={busy} onClick={() => { setMessage(''); setApplying(item.id); }}>{ru ? 'Подать заявку' : 'Request to join'}</button>}
        </div>
      ))}
      {results && (page > 0 || results.hasNext) && <div className="flex justify-between">
        <button className={button} disabled={busy || !page} onClick={() => search(page - 1)}>{ru ? 'Назад' : 'Previous'}</button>
        <button className={button} disabled={busy || !results.hasNext} onClick={() => search(page + 1)}>{ru ? 'Далее' : 'Next'}</button>
      </div>}
    </section>
  );
}
