'use client';

import { useState, type FormEvent } from 'react';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ApiError, useApi } from '@/lib/use-api';
import { ALLIANCES_API, suggestSlug, validName, validSlug, type Alliance } from './alliance';

export default function CreateAllianceForm({ onCreated, onCancel }: {
  onCreated: (alliance: Alliance) => void;
  onCancel: () => void;
}) {
  const ru = useI18n().locale === 'ru';
  const { apiPostJson } = useApi();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const ready = validName(name);
  const inputStyle = 'mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--input-bg)] px-4 py-3 outline-none focus:border-[var(--accent-text)]';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError('');
    try {
      const base = suggestSlug(name);
      const fallback = () => {
        const suffix = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
        return (base.slice(0, 42).replace(/-$/, '') || 'alliance') + '-' + suffix;
      };
      const body = { name: name.trim(), slug: validSlug(base) ? base : fallback() };
      try {
        onCreated(await apiPostJson<typeof body, Alliance>(ALLIANCES_API, body));
      } catch (reason) {
        if (!(reason instanceof ApiError) || reason.status !== 409) throw reason;
        onCreated(await apiPostJson<typeof body, Alliance>(ALLIANCES_API, { ...body, slug: fallback() }));
      }
    } catch {
      setError(ru ? 'Не удалось создать альянс. Попробуйте ещё раз.' : 'Could not create the alliance. Try again.');
      setSaving(false);
    }
  }

  return (
    <form autoComplete="off" onSubmit={submit} className="mb-8 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-7">
      <fieldset disabled={saving} className="min-w-0 space-y-5">
        <legend className="mb-4 text-xl font-bold">{ru ? 'Новый альянс' : 'New alliance'}</legend>
        <label className="block text-sm font-medium">
          {ru ? 'Название в игре' : 'In-game name'}
          <input autoComplete="off" required value={name} placeholder={ru ? '30й Меридиан' : '🔥 Dragons 🔥'}
            className={inputStyle} onChange={event => { setName(event.target.value); setError(''); }} />
          <span className={`mt-1 block text-xs ${name && !validName(name) ? 'text-[var(--danger-text)]' : 'text-[var(--foreground-soft)]'}`}>
            {ru ? 'До 100 символов. Можно использовать эмодзи и иероглифы.' : 'Up to 100 characters. Emoji and all languages are welcome.'}
          </span>
        </label>
        {error && <p role="alert" className="text-sm text-[var(--danger-text)]">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={!ready || saving}
            className="rounded-xl bg-blue-600 px-4 py-2.5 font-semibold text-white enabled:hover:bg-blue-700 disabled:opacity-50">
            {saving ? (ru ? 'Создаём…' : 'Creating…') : (ru ? 'Создать альянс' : 'Create alliance')}
          </button>
          <button type="button" className="px-3 text-sm" onClick={onCancel}>{ru ? 'Отмена' : 'Cancel'}</button>
        </div>
      </fieldset>
    </form>
  );
}
