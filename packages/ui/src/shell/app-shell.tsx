'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentType, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { Bell, ChevronDown, KeyRound, LogOut, Menu, Search, ShieldX, Sparkles, X } from 'lucide-react';
import { get } from '../lib/api';
import { cn } from '../lib/format';
import { Spinner } from '../components/primitives';
import { EmptyState } from '../components/data';
import { AmbientBackground } from '../components/effects';
import { useAuth, type Me } from './auth';

export interface NavItem {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  /** Shown when the user has any of these permissions (omit = everyone). */
  permission?: string | string[];
  section?: string;
  /** Optional extra visibility check on the signed-in user (e.g. a linked employee record). */
  when?: (user: Me) => boolean;
}

interface Brand {
  appName: string;
  company: string;
  logo: ReactNode;
  /** Optional company logo image for the dark command deck (white lettering). */
  logoImage?: { src: string; alt: string };
}

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onOutside();
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [onOutside]);
  return ref;
}

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => get<{ items: { id: string; message: string; href: string }[] }>('/notifications'), refetchInterval: 60_000 });
  const count = q.data?.items.length ?? 0;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="fx-btn relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-[#f7e7eb] hover:border-accent/60 hover:bg-white/[0.14] hover:text-white"
        aria-label={`Notifications (${count})`}
        aria-expanded={open}
      >
        <Bell className="h-4.5 w-4.5" />
        {count > 0 && (
          <span className="fx-live-dot absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-navy shadow-sm">
            {count}
          </span>
        )}
      </button>
      {open && (
        <div className="fx-pop absolute right-0 z-50 mt-2.5 w-80 overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-accent/35 bg-white shadow-[0_28px_56px_-18px_rgb(29_6_14/0.5)]">
          <div className="h-[2px] w-full bg-gradient-to-r from-primary via-accent to-secondary" aria-hidden />
          <p className="border-b border-line bg-mist/60 px-4 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-primary">Pending actions</p>
          {count === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">Nothing needs your attention.</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {q.data!.items.map((n) => (
                <li key={n.id}>
                  <Link href={n.href} onClick={() => setOpen(false)} className="fx-option block border-b border-line/70 px-4 py-3 text-sm text-ink last:border-0 hover:bg-mist/70 hover:text-primary">
                    {n.message}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  if (!user) return null;
  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="fx-btn flex items-center gap-2 rounded-full border border-accent/35 bg-white/[0.07] p-1 text-[#fffaf5] hover:border-accent/75 hover:bg-white/[0.14] xl:pr-2.5"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-accent via-[#b8863d] to-primary text-xs font-bold text-[#fffaf5] ring-2 ring-accent/40">
          {initials}
        </span>
        <span className="hidden max-w-[90px] truncate text-left text-xs font-semibold text-[#fffaf5] xl:block">
          {user.name}
        </span>
        <ChevronDown className={cn('hidden h-3.5 w-3.5 shrink-0 text-accent transition-transform xl:block', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div
          role="menu"
          className="fx-pop absolute right-0 z-50 mt-2.5 w-64 overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-accent/35 bg-white py-1 shadow-[0_28px_56px_-18px_rgb(29_6_14/0.5)]"
        >
          <div className="border-b border-line bg-mist/55 px-4 py-3">
            <p className="font-display text-sm font-semibold text-primary">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          <Link role="menuitem" href="/change-password" onClick={() => setOpen(false)} className="fx-option flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink hover:bg-mist/75 hover:text-primary">
            <KeyRound className="h-4 w-4 text-secondary" /> Change password
          </Link>
          <button role="menuitem" onClick={() => void logout()} className="fx-option flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-ink hover:bg-mist/75 hover:text-primary">
            <LogOut className="h-4 w-4 text-secondary" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function SectionDropdown({
  section,
  items,
  activeHref,
  onPrefetch,
}: {
  section: string;
  items: NavItem[];
  activeHref?: string;
  onPrefetch: (href: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const hasActive = items.some((i) => i.href === activeHref);
  const PrimaryIcon = items[0].icon;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn(
          'fx-nav-pill flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] xl:px-3 xl:text-xs',
          hasActive
            ? 'border border-accent/65 bg-gradient-to-r from-primary to-cobalt text-[#fffaf5] shadow-[0_6px_18px_-8px_rgb(212_163_89/0.6)]'
            : 'border border-transparent text-[#ecd8de] hover:border-white/15 hover:bg-white/[0.08] hover:text-white',
        )}
      >
        <PrimaryIcon className={cn('h-3.5 w-3.5', hasActive ? 'text-accent' : 'text-haze')} />
        <span>{section}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-300', open && 'rotate-180', hasActive ? 'text-accent' : 'text-haze/80')} aria-hidden />
      </button>

      {open && (
        <div className="fx-pop absolute left-0 z-50 mt-2.5 w-64 overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-accent/40 bg-white p-1.5 shadow-[0_28px_56px_-18px_rgb(29_6_14/0.55)]">
          <div className="mb-1 flex items-center justify-between border-b border-line/70 px-3 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">{section}</span>
            <span className="rounded-full bg-mist px-1.5 py-0.5 text-[10px] font-semibold text-primary">{items.length}</span>
          </div>
          <ul className="space-y-0.5">
            {items.map((n) => {
              const active = n.href === activeHref;
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    onClick={() => setOpen(false)}
                    onPointerEnter={() => onPrefetch(n.href)}
                    onFocus={() => onPrefetch(n.href)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'fx-option flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium',
                      active ? 'bg-gradient-to-r from-primary to-cobalt text-[#fffaf5] shadow-sm' : 'text-ink hover:bg-mist hover:text-primary',
                    )}
                  >
                    <n.icon className={cn('h-4 w-4 shrink-0', active ? 'text-accent' : 'text-secondary')} />
                    <span className="truncate">{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Atelier Bordeaux Application Frame:
 * Full-width Velvet Burgundy Command Deck with pill-dock navigation + contextual alabaster sub-ribbon.
 */
export function AppShell({ brand, nav, children, banner, notifications = true, topActions }: { brand: Brand; nav: NavItem[]; children: ReactNode; banner?: ReactNode; notifications?: boolean; topActions?: ReactNode }) {
  const { user, loading, canAny } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [filter, setFilter] = useState('');

  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    setNavigating(false);
  }, [pathname]);
  useEffect(() => {
    if (!navigating) return;
    const timeout = window.setTimeout(() => setNavigating(false), 15_000);
    return () => window.clearTimeout(timeout);
  }, [navigating]);

  const indicateNavigation = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target || anchor.hasAttribute('download')) return;
    const destination = new URL(anchor.href, window.location.href);
    if (destination.origin !== window.location.origin || (destination.pathname === pathname && destination.search === window.location.search)) return;
    setNavigating(true);
  };

  if (loading || !user) return <Spinner label="Preparing your atelier…" className="min-h-screen" />;
  if (user.mustChangePassword && pathname !== '/change-password') return <Spinner className="min-h-screen" />;

  const visible = nav.filter((n) => (!n.permission || canAny(...(Array.isArray(n.permission) ? n.permission : [n.permission]))) && (!n.when || n.when(user)));
  const matches = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/'));
  const activeHref = visible.filter((n) => matches(n.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const activeItem = visible.find((n) => n.href === activeHref);
  const activeSection = activeItem?.section ?? '';

  // Group items by section while preserving declaration order
  const groups: { section: string; items: NavItem[] }[] = [];
  for (const item of visible) {
    const sec = item.section ?? '';
    const existing = groups.find((g) => g.section === sec);
    if (existing) existing.items.push(item);
    else groups.push({ section: sec, items: [item] });
  }

  const subRibbonItems = activeSection ? visible.filter((n) => n.section === activeSection) : [];
  const term = filter.trim().toLowerCase();
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="relative min-h-screen" onClickCapture={indicateNavigation}>
      {navigating && (
        <div className="fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-primary/20" role="progressbar" aria-label="Opening page">
          <div className="fx-progress h-full w-1/3 rounded-full bg-gradient-to-r from-accent via-[#f5dfb3] to-accent shadow-[0_0_12px_rgb(212_163_89/0.9)]" />
        </div>
      )}
      <AmbientBackground />

      {/* Top Velvet Burgundy Command Deck */}
      <header className="fx-command-deck no-print sticky top-0 z-30 w-full">
        <div className="mx-auto flex h-[68px] w-full max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-6">
          {/* Brand Crest */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              className="fx-btn flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.08] text-[#fffaf5] hover:border-accent/60 lg:hidden"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link href="/" className="group flex shrink-0 items-center gap-2.5">
              {brand.logoImage ? (
                <img src={brand.logoImage.src} alt={brand.logoImage.alt} title={brand.appName} width={756} height={210} className="h-8 w-auto max-w-[130px] object-contain object-left transition-transform duration-300 group-hover:scale-[1.03] xl:max-w-[155px]" />
              ) : (
                <>
                  <span className="shrink-0">{brand.logo}</span>
                  <span className="leading-tight">
                    <span className="font-display block text-[16px] font-semibold tracking-tight text-[#fffaf5]">{brand.appName}</span>
                    <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-accent">{brand.company}</span>
                  </span>
                </>
              )}
            </Link>
          </div>

          {/* Center Pill-Dock Navigation */}
          <nav aria-label="Main navigation" className="hidden min-w-0 items-center gap-1 lg:flex">
            {groups.map((g) => {
              if (!g.section || g.items.length === 1) {
                const n = g.items[0];
                const active = n.href === activeHref;
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    onPointerEnter={() => router.prefetch(n.href)}
                    onFocus={() => router.prefetch(n.href)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'fx-nav-pill flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.07em] xl:px-3 xl:text-xs',
                      active
                        ? 'border border-accent/65 bg-gradient-to-r from-primary to-cobalt text-[#fffaf5] shadow-[0_6px_18px_-8px_rgb(212_163_89/0.6)]'
                        : 'border border-transparent text-[#ecd8de] hover:border-white/15 hover:bg-white/[0.08] hover:text-white',
                    )}
                  >
                    <n.icon className={cn('h-3.5 w-3.5', active ? 'text-accent' : 'text-haze')} />
                    <span>{n.label}</span>
                  </Link>
                );
              }
              return <SectionDropdown key={g.section} section={g.section} items={g.items} activeHref={activeHref} onPrefetch={(href) => router.prefetch(href)} />;
            })}
          </nav>

          {/* Right Utility Cluster */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {topActions}
            <span className="hidden items-center gap-1.5 rounded-full border border-accent/25 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-haze 2xl:inline-flex">
              <Sparkles className="h-3 w-3 text-accent" aria-hidden />
              {today}
            </span>
            {notifications && <Notifications />}
            <UserMenu />
          </div>
        </div>

        {/* Mobile Velvet Curtain Drawer */}
        {mobileOpen && (
          <div className="fx-slide-down border-t border-accent/25 bg-[#240712]/98 px-4 pb-5 pt-3 backdrop-blur-xl lg:hidden">
            <label className="mb-3 flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-haze focus-within:border-accent/70">
              <Search className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="sr-only">Find a page</span>
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a page…" className="w-full bg-transparent text-sm text-white placeholder:text-haze/60 focus:outline-none" />
              {filter && (
                <button onClick={() => setFilter('')} aria-label="Clear" className="text-haze hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
            <div className="max-h-[70vh] space-y-4 overflow-y-auto">
              {groups.map((g) => {
                const items = g.items.filter((n) => !term || n.label.toLowerCase().includes(term));
                if (!items.length) return null;
                return (
                  <div key={g.section || 'root'}>
                    {g.section && <p className="mb-1.5 px-2 text-[10px] font-bold uppercase tracking-[0.16em] text-accent/90">{g.section}</p>}
                    <ul className="grid gap-1 sm:grid-cols-2">
                      {items.map((n) => {
                        const active = n.href === activeHref;
                        return (
                          <li key={n.href}>
                            <Link
                              href={n.href}
                              aria-current={active ? 'page' : undefined}
                              className={cn(
                                'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium',
                                active ? 'border border-accent/50 bg-primary text-white' : 'text-haze hover:bg-white/[0.08] hover:text-white',
                              )}
                            >
                              <n.icon className={cn('h-4 w-4', active ? 'text-accent' : 'text-haze/80')} />
                              <span>{n.label}</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Contextual Alabaster Sub-Ribbon (when inside a multi-page section) */}
      {subRibbonItems.length > 1 && (
        <div className="fx-subribbon no-print sticky top-[70px] z-20">
          <div className="mx-auto flex max-w-[1480px] items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
            <span className="mr-1 hidden items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-muted sm:inline-flex">
              <span className="h-1.5 w-1.5 rotate-45 bg-accent" aria-hidden />
              {activeSection}
            </span>
            {subRibbonItems.map((n) => {
              const active = n.href === activeHref;
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  onPointerEnter={() => router.prefetch(n.href)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'fx-nav-pill inline-flex items-center gap-2 whitespace-nowrap rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm px-3.5 py-1.5 text-xs font-semibold',
                    active
                      ? 'border border-accent/55 bg-primary text-[#fffaf5] shadow-[0_4px_14px_-6px_rgb(107_18_43/0.65)]'
                      : 'border border-transparent text-muted hover:border-line hover:bg-mist/70 hover:text-primary',
                  )}
                >
                  <n.icon className={cn('h-3.5 w-3.5', active ? 'text-accent' : 'text-secondary/80')} />
                  <span>{n.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {banner}

      <main className="relative z-10 mx-auto max-w-[1480px] px-4 py-7 sm:px-6 lg:px-8">
        <div key={pathname} className="fx-page">
          {children}
        </div>
      </main>
    </div>
  );
}

/** Renders children only for users holding one of the permissions; otherwise an access-denied view. */
export function RequirePermission({ permission, children }: { permission: string | string[]; children: ReactNode }) {
  const { canAny, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!canAny(...(Array.isArray(permission) ? permission : [permission]))) return <AccessDenied />;
  return <>{children}</>;
}

export function AccessDenied() {
  return (
    <div className="fx-enter rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
      <EmptyState
        icon={<ShieldX className="h-6 w-6" />}
        title="Access denied"
        hint="Your role does not include permission for this page. If you need access, ask an administrator."
        action={
          <Link href="/" className="text-sm font-semibold text-primary hover:underline">
            Back to dashboard
          </Link>
        }
      />
    </div>
  );
}

/** Bespoke Burgundy Diamond Crest emblem */
export function BrandMark({ letter }: { letter: string }) {
  return (
    <span className="relative flex h-9 w-9 items-center justify-center rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm bg-gradient-to-br from-secondary via-primary to-[#3d0818] shadow-[0_8px_20px_-6px_rgb(212_163_89/0.65)] ring-1 ring-accent/60">
      <span className="font-display text-lg font-bold text-[#fffaf5]">{letter}</span>
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rotate-45 bg-accent" aria-hidden />
    </span>
  );
}
