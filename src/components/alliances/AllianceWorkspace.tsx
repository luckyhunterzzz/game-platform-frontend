'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Plus, Shield, Swords } from 'lucide-react';
import { useAppSidebar } from '@/components/AppShell';
import AppSidebarMenu from '@/components/AppSidebarMenu';
import PageQuickLinksToolbar from '@/components/PageQuickLinksToolbar';
import { LoadingScreen } from '@/components/LoadingScreen';
import { useAuth } from '@/lib/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';
import { ApiError, useApi } from '@/lib/use-api';
import { ALLIANCES_API, validSlug, type Alliance } from './alliance';
import CreateAllianceForm from './CreateAllianceForm';
import AllianceSearch from './AllianceSearch';
import AllianceManagement from './AllianceManagement';
import AllianceWars from './AllianceWars';

const primary = 'inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700';
const card = 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-6';

export default function AllianceWorkspace({ slug }: { slug?: string }) {
  const [open, setOpen] = useAppSidebar();
  const { authenticated, loading, login, userId } = useAuth();
  const { locale, messages } = useI18n();
  const title = locale === 'ru' ? 'Альянсовые войны' : 'Alliance wars';

  if (loading) return <LoadingScreen />;

  return (
    <>
      <AppSidebarMenu isOpen={open} onClose={() => setOpen(false)} title={messages.home.menuTitle} items={[
        { key: 'home', href: '/', label: messages.home.menuPageOne },
        { key: 'heroes', href: '/heroes', label: messages.home.menuPageTwo },
        { key: 'alliance', href: '/alliance', label: messages.home.navAlliances },
        { key: 'wars', href: '/alliances', label: title, isActive: true },
      ]} />
      <main className="mx-auto w-full min-w-0 max-w-[1264px] px-3 pb-10 pt-2 sm:px-8 sm:pt-4">
        <PageQuickLinksToolbar currentPath="/alliances" />
        <Link href={slug ? '/alliances' : '/'} className="mb-3 inline-flex items-center gap-2 text-sm text-[var(--foreground-soft)] hover:text-[var(--accent-text)]">
          <ArrowLeft size={16} />{slug ? title : messages.home.menuPageOne}
        </Link>
        <h1 className={slug?'sr-only':'mb-5 flex items-center gap-2 text-xl font-bold sm:text-3xl'}>
          <Swords className="shrink-0 text-[var(--accent-text)]" size={30} />{title}
        </h1>
        {authenticated && userId ? (
          <MyAlliances key={userId + ':' + slug} slug={slug} />
        ) : (
          <section className={card}>
            <h2 className="mb-4 text-xl font-semibold">{messages.profile.signInTitle}</h2>
            <button type="button" onClick={login} className={primary}>{messages.navbar.login}</button>
          </section>
        )}
      </main>
    </>
  );
}

function MyAlliances({ slug }: { slug?: string }) {
  const { apiJson } = useApi();
  const router = useRouter();
  const { locale } = useI18n();
  const ru = locale === 'ru';
  const [items, setItems] = useState<Alliance[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const roles = ru
    ? { OWNER: 'Владелец', MANAGER: 'Руководитель', OBSERVER: 'Наблюдатель' }
    : { OWNER: 'Owner', MANAGER: 'Manager', OBSERVER: 'Observer' };

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, cache: 'no-store' as const };
    async function load() {
      try {
        if (slug && !validSlug(slug)) {
          setError(404);
          return;
        }
        const data = slug
          ? [await apiJson<Alliance>(`${ALLIANCES_API}/${slug}`, options)]
          : await apiJson<Alliance[]>(`${ALLIANCES_API}/my`, options);
        if (!controller.signal.aborted) setItems(data);
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof ApiError ? reason.status : 500);
      }
    }
    void load();
    return () => controller.abort();
  }, [apiJson, slug]);

  if (error !== null) return (
    <p role="alert" className={card}>
      {error === 404 || error === 403
        ? (ru ? 'Альянс не найден или у вас нет доступа.' : 'Alliance not found or access denied.')
        : (ru ? 'Не удалось загрузить данные альянса.' : 'Could not load alliance data.')}
    </p>
  );
  if (!items) return <p role="status">{ru ? 'Загрузка…' : 'Loading…'}</p>;

  if (slug) {
    const alliance = items[0];
    return (
      <section className="min-w-0">
        <div className="flex items-center gap-3">
          <Shield size={44} className="shrink-0 text-[var(--accent-text)]" />
          <div className="min-w-0">
            <h2 className="text-xl font-bold [overflow-wrap:anywhere] sm:text-2xl"><bdi>{alliance.name}</bdi></h2>
            <span className="text-xs text-[var(--foreground-soft)]">{roles[alliance.role]}</span>
          </div>
        </div>
        <details className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <summary className="cursor-pointer text-sm font-medium">{ru?'Участники и настройки':'Members and settings'}</summary>
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-3 text-sm">
          <div>
            <dt className="text-sm text-[var(--foreground-soft)]">{ru ? 'Ваша роль' : 'Your role'}</dt>
            <dd className="mt-1 font-semibold">{roles[alliance.role]}</dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--foreground-soft)]">{ru ? 'Дата создания' : 'Created'}</dt>
            <dd className="mt-1 font-semibold">{new Date(alliance.createdAt).toLocaleDateString(locale, { dateStyle: 'long' })}</dd>
          </div>
        </dl>
        <AllianceManagement alliance={alliance} roles={roles} />
        </details>
        <AllianceWars alliance={alliance} />
      </section>
    );
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-4 font-semibold">
          <button aria-pressed={!searching} className={!searching ? 'text-[var(--accent-text)]' : ''} onClick={() => setSearching(false)}>
            {ru ? 'Мои альянсы' : 'My alliances'}
          </button>
          <button aria-pressed={searching} className={searching ? 'text-[var(--accent-text)]' : ''} onClick={() => setSearching(true)}>
            {ru ? 'Найти альянс' : 'Find alliance'}
          </button>
        </div>
        {!searching && !creating && <button className={primary} onClick={() => setCreating(true)} type="button">
          <Plus size={18} />{ru ? 'Создать альянс' : 'Create alliance'}
        </button>}
      </div>
      {searching && <AllianceSearch />}
      <div hidden={searching}>
      {creating && <CreateAllianceForm onCancel={() => setCreating(false)} onCreated={alliance => {
        setItems(current => [alliance, ...(current ?? [])]);
        setCreating(false);
        router.push(`/alliances/${alliance.slug}`);
      }} />}
      {!items.length && !creating && <p className={card}>
        {ru ? 'У вас пока нет альянсов. Создайте первый, чтобы стать его владельцем.' : 'Create your first alliance to become its owner.'}
      </p>}
      <ul className="space-y-3">
        {items.map(item => (
          <li key={item.id}>
            <Link href={`/alliances/${item.slug}`} className={`${card} flex items-center gap-3 transition hover:border-blue-500/60`}>
              <Shield className="shrink-0 text-[var(--accent-text)]" />
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-bold"><bdi>{item.name}</bdi></h3>
              </div>
              <span className="text-sm text-[var(--foreground-soft)]">{roles[item.role]}</span>
              <ChevronRight className="shrink-0" size={18} />
            </Link>
          </li>
        ))}
      </ul>
      </div>
    </>
  );
}
