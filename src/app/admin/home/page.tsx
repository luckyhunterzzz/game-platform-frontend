'use client';

import { LayoutDashboard, ScanText } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import { useAppSidebar } from '@/components/AppShell';
import AppSidebarMenu, { type SidebarMenuItem } from '@/components/AppSidebarMenu';
import { LoadingScreen } from '@/components/LoadingScreen';
import AdminPublicationsHomeSection from '@/components/publications/AdminPublicationsHomeSection';
import ScreenshotRecognition from '@/components/recognition/ScreenshotRecognition';
import { useAuth } from '@/lib/auth-context';
import { useI18n } from '@/lib/i18n/i18n-context';

export default function AdminHomePage() {
  const [isSidebarOpen, setSidebarOpen] = useAppSidebar();
  const router = useRouter();
  const { messages } = useI18n();
  const { authenticated, loading, login, roles } = useAuth();

  const isAdmin = useMemo(() => {
    return roles.includes('ROLE_admin') || roles.includes('ROLE_superadmin');
  }, [roles]);

  const loginLabel = messages.navbar.login;

  const navigateHome = () => {
    setSidebarOpen(false);
    router.push('/');
  };

  const sidebarItems: SidebarMenuItem[] = [
    { key: 'home', label: messages.home.menuPageOne, onClick: navigateHome },
    { key: 'heroes', href: '/heroes', label: messages.home.menuPageTwo },
    { key: 'hero-coach', href: '/hero-coach', label: messages.home.navHeroCoach },
    { key: 'outfitter', href: '/outfitter', label: messages.home.navOutfitter },
    { key: 'troops', href: '/troops', label: messages.home.navTroops },
  ];

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <div className="flex flex-1 flex-col bg-[var(--background)] font-sans text-[var(--foreground)]">
      <AppSidebarMenu
        isOpen={isSidebarOpen}
        items={sidebarItems}
        onClose={() => setSidebarOpen(false)}
        title={messages.home.menuTitle}
      />

      <main className="flex flex-1 flex-col items-center px-4 py-10">
        {!authenticated ? (
          <div className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center">
            <div className="w-full rounded-[2rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.18)]">
              <h1 className="text-3xl font-black text-[var(--foreground)]">
                {messages.profile.signInTitle}
              </h1>
              <p className="mt-4 text-sm leading-7 text-[var(--foreground-soft)]">
                {messages.profile.signInDescription}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={login}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                  {loginLabel}
                </button>
                <button
                  type="button"
                  onClick={navigateHome}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] px-4 py-2 text-sm text-[var(--foreground)] transition hover:bg-[var(--surface-hover)]"
                >
                  {messages.home.menuPageOne}
                </button>
              </div>
            </div>
          </div>
        ) : !isAdmin ? (
          <div className="mx-auto flex w-full max-w-3xl flex-1 items-center justify-center">
            <div className="w-full rounded-[2rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-[0_24px_70px_rgba(0,0,0,0.18)]">
              <h1 className="text-3xl font-black text-[var(--foreground)]">
                {messages.heroes.accessDeniedTitle}
              </h1>
              <p className="mt-4 text-sm leading-7 text-[var(--foreground-soft)]">
                {messages.heroes.accessDeniedDescription}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={navigateHome}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-strong)] px-4 py-2 text-sm text-[var(--foreground)] transition hover:bg-[var(--surface-hover)]"
                >
                  {messages.home.menuPageOne}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <Suspense fallback={<LoadingScreen />}>
            <AdminWorkspace />
          </Suspense>
        )}
      </main>
    </div>
  );
}

function AdminWorkspace() {
  const { locale } = useI18n();
  const recognition = useSearchParams().get('tab') === 'recognition';
  const tabs = [
    { href: '/admin/home', label: locale === 'ru' ? 'Управление' : 'Overview', icon: LayoutDashboard, active: !recognition },
    { href: '/admin/home?tab=recognition', label: locale === 'ru' ? 'Распознавание' : 'Recognition', icon: ScanText, active: recognition },
  ];

  return (
    <>
      <nav className="mx-auto mb-6 w-full max-w-7xl px-4">
        <div className="flex gap-5 border-b border-[var(--border)]">
          {tabs.map(({ href, label, icon: Icon, active }) => (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold transition ${active
                ? 'border-current text-[var(--accent-text)]'
                : 'border-transparent text-[var(--foreground-soft)] hover:text-[var(--foreground)]'}`}
            >
              <Icon size={17} aria-hidden />
              {label}
            </Link>
          ))}
        </div>
      </nav>
      {recognition ? <ScreenshotRecognition /> : <AdminPublicationsHomeSection />}
    </>
  );
}
