'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import { cn } from '../lib/format';
import { ApiError, isServerUnavailable, post, waitForServer } from '../lib/api';
import { Alert, Button, Field, Input } from '../components/primitives';
import { useToast } from '../components/feedback';
import { useAuth } from './auth';
import { AmbientBackground, BrandPanelArt } from '../components/effects';

/** Company logo image files: `light` for the dark brand panel, `dark` for light backgrounds. */
export interface BrandLogo {
  light: string;
  dark: string;
  alt: string;
}

export type Portal = 'USER' | 'ADMIN';

/** "User / Administrator" segmented switch. */
export function PortalSwitch({ value, onChange, label, adminDisabled }: { value: Portal; onChange: (p: Portal) => void; label: string; adminDisabled?: boolean }) {
  const options: { id: Portal; title: string; Icon: typeof UserRound }[] = [
    { id: 'USER', title: 'User', Icon: UserRound },
    { id: 'ADMIN', title: 'Administrator', Icon: ShieldCheck },
  ];
  return (
    <div role="radiogroup" aria-label={label} className="relative grid grid-cols-2 rounded-xl border border-line bg-surface p-1">
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-1 w-[calc(50%-4px)] rounded-lg bg-gradient-to-r from-primary to-cobalt shadow-[0_4px_14px_-4px_rgb(107_18_43/0.6)] ring-1 ring-accent/40 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          value === 'ADMIN' ? 'translate-x-[calc(100%+0px)]' : 'translate-x-0',
        )}
        style={{ left: 4 }}
      />
      {options.map(({ id, title, Icon }) => {
        const disabled = id === 'ADMIN' && adminDisabled;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={cn('relative z-10 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors', value === id ? 'text-[#fffaf5]' : 'text-muted hover:text-primary', disabled && 'cursor-not-allowed opacity-50')}
          >
            <Icon className={cn('h-4 w-4', value === id ? 'text-accent' : '')} aria-hidden />
            {title}
          </button>
        );
      })}
    </div>
  );
}

export interface SampleLogin {
  label: string;
  email: string;
  password: string;
}

/**
 * Inverted Asymmetric Editorial Sign-in Screen:
 * Left: Sculpted Alabaster Ivory Card with Champagne Filigree
 * Right: Deep Velvet Burgundy Atelier Showcase with Guilloché Orbits
 */
export function LoginScreen({ appName, tagline, company, logo, brandLogo, features, sampleLogin }: { appName: string; tagline: string; company: string; logo: ReactNode; brandLogo?: BrandLogo; features: string[]; sampleLogin?: SampleLogin }) {
  const params = useSearchParams();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waking, setWaking] = useState(false);
  const expired = params.get('expired') === '1';

  useEffect(() => {
    const ctl = new AbortController();
    void waitForServer(60_000, ctl.signal);
    return () => ctl.abort();
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) fe.email = 'Enter a valid email address.';
    if (!password) fe.password = 'Enter your password.';
    setErrors(fe);
    setFormError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    const signIn = () => post<{ user: { mustChangePassword: boolean } }>('/auth/login', { email: email.trim(), password });
    try {
      let res;
      try {
        res = await signIn();
      } catch (err) {
        if (!isServerUnavailable(err)) throw err;
        setWaking(true);
        const ready = await waitForServer();
        setWaking(false);
        if (!ready) throw new ApiError(503, 'SERVER_STARTING', 'The server is taking longer than usual to start. Please try again in a minute.');
        res = await signIn();
      }
      qc.clear();
      const next = params.get('next');
      const destination = res.user.mustChangePassword ? '/change-password' : next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
      window.location.assign(destination);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.');
      setPassword('');
    } finally {
      setWaking(false);
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* LEFT: Sculpted Ivory Sign-in Studio */}
      <div className="relative flex flex-col justify-between overflow-hidden bg-canvas px-6 py-10 sm:px-12">
        <AmbientBackground className="!absolute" />

        <div className="relative z-10 flex items-center justify-between">
          {brandLogo ? (
            <img src={brandLogo.dark} alt={brandLogo.alt} width={756} height={210} className="h-10 w-auto" />
          ) : (
            <div className="flex items-center gap-2.5">
              {logo}
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{company}</span>
            </div>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent-bg px-3 py-1 text-[11px] font-semibold text-accent-ink">
            <Sparkles className="h-3 w-3" aria-hidden /> Secure Portal
          </span>
        </div>

        <div className="relative z-10 my-auto py-8">
          <form
            onSubmit={submit}
            className="fx-enter mx-auto w-full max-w-[410px] overflow-hidden rounded-tl-3xl rounded-br-3xl rounded-tr-lg rounded-bl-lg border border-accent/35 bg-white/90 p-8 shadow-[0_32px_68px_-26px_rgb(107_18_43/0.32)] backdrop-blur-xl sm:p-9"
            noValidate
          >
            <div className="mb-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-accent-ink">{company}</p>
              <h2 className="font-display mt-1 text-3xl font-semibold tracking-[-0.02em] text-primary">Welcome back</h2>
              <div className="fx-title-rule mt-2.5" aria-hidden />
              <p className="mt-2.5 text-sm text-muted">Sign in to {appName}. Your role governs your workspace access.</p>
            </div>
            <div className="space-y-4">
              {expired && <Alert tone="warning">Your session expired. Please sign in again.</Alert>}
              {waking && <Alert tone="info" title="Starting the server…">It was asleep after a quiet period. This usually takes under a minute — you will be signed in automatically.</Alert>}
              {formError && <Alert tone="danger">{formError}</Alert>}
              <Field label="Email address" htmlFor="email" error={errors.email} required>
                <Input id="email" type="email" autoComplete="username" placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!errors.email} autoFocus />
              </Field>
              <Field label="Password" htmlFor="password" error={errors.password} required>
                <Input id="password" type="password" autoComplete="current-password" placeholder="••••••••••" value={password} onChange={(e) => setPassword(e.target.value)} invalid={!!errors.password} />
              </Field>
              <Button type="submit" className="mt-2 w-full" loading={busy} icon={<ArrowRight className="h-4 w-4" />}>
                Enter Workspace
              </Button>
            </div>
            {sampleLogin && (
              <div className="mt-5 rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border border-accent/45 bg-gradient-to-br from-mist/75 via-white to-accent-bg/65 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em] text-primary">
                    <Sparkles className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
                    Sample Login ({sampleLogin.label})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(sampleLogin.email);
                      setPassword(sampleLogin.password);
                      setErrors({});
                      setFormError(null);
                    }}
                    className="fx-btn rounded-md border border-primary/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-[#fffaf5]"
                  >
                    Auto-fill
                  </button>
                </div>
                <div className="font-mono-num mt-2 space-y-0.5 text-[11px] text-muted">
                  <div>
                    Email: <span className="font-semibold text-ink">{sampleLogin.email}</span>
                  </div>
                  <div>
                    Pass: <span className="font-semibold text-ink">{sampleLogin.password}</span>
                  </div>
                </div>
              </div>
            )}
            <p className="mt-5 text-center text-xs text-muted">Forgotten your password? Contact your administrator for a reset.</p>
          </form>
        </div>

        <p className="relative z-10 text-center text-xs text-muted lg:text-left">
          © {new Date().getFullYear()} {company} · Controlled Quotation Atelier
        </p>
      </div>

      {/* RIGHT: Velvet Burgundy Editorial Showcase */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-[#fffaf5] lg:flex xl:p-16">
        <BrandPanelArt />
        <div className="relative z-10 flex items-center gap-3">
          {brandLogo ? (
            <img src={brandLogo.light} alt={brandLogo.alt} width={756} height={210} className="h-12 w-auto opacity-95" />
          ) : (
            <>
              {logo}
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{company}</span>
            </>
          )}
        </div>

        <div className="fx-enter relative z-10 max-w-lg">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-white/[0.07] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rotate-45 bg-accent" aria-hidden />
            Bespoke Precision Suite
          </span>
          <h1 className="font-display mt-5 text-5xl font-semibold leading-[1.08] tracking-[-0.02em] text-[#fffaf5]">{appName}</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-haze">{tagline}</p>
          <ul className="mt-8 space-y-3.5 text-sm text-white/90">
            {features.map((f) => (
              <li key={f} className="flex items-start gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rotate-45 rounded-[1px] bg-accent shadow-[0_0_10px_rgb(212_163_89/0.9)]" aria-hidden />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 h-4" />
      </div>
    </div>
  );
}

export function ChangePasswordScreen() {
  const { user, refresh, logout } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const forced = user?.mustChangePassword;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fe: Record<string, string> = {};
    if (!form.currentPassword) fe.currentPassword = 'Enter your current password.';
    if (form.newPassword.length < 10 || !/[a-z]/.test(form.newPassword) || !/[A-Z]/.test(form.newPassword) || !/\d/.test(form.newPassword))
      fe.newPassword = 'Use at least 10 characters with upper- and lower-case letters and a digit.';
    if (form.confirm !== form.newPassword) fe.confirm = 'The passwords do not match.';
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await post('/auth/change-password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      toast.success('Password changed. Other sessions were signed out.');
      await refresh();
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError && err.fields.length) setErrors(err.fieldMap());
      else toast.error(err instanceof ApiError ? err.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-4">
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)]">
        <div className="h-[3px] w-full bg-gradient-to-r from-primary via-accent to-secondary" aria-hidden />
        <div className="p-6">
          <h1 className="font-display text-2xl font-semibold text-primary">Change password</h1>
          <div className="fx-title-rule mt-2" aria-hidden />
          {forced && (
            <Alert tone="warning" className="mt-4">
              For security, you must set a new password before continuing.
            </Alert>
          )}
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <Field label="Current password" htmlFor="cur" error={errors.currentPassword} required>
              <Input id="cur" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} invalid={!!errors.currentPassword} />
            </Field>
            <Field label="New password" htmlFor="new" error={errors.newPassword} hint="At least 10 characters, with upper- and lower-case letters and a digit." required>
              <Input id="new" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} invalid={!!errors.newPassword} />
            </Field>
            <Field label="Confirm new password" htmlFor="confirm" error={errors.confirm} required>
              <Input id="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} invalid={!!errors.confirm} />
            </Field>
            <div className="flex justify-between gap-2 pt-2">
              {forced ? (
                <Button variant="ghost" onClick={() => void logout()}>
                  Sign out
                </Button>
              ) : (
                <Link href="/" className="inline-flex h-10 items-center px-2 text-sm font-medium text-cobalt hover:underline">
                  Cancel
                </Link>
              )}
              <Button type="submit" loading={busy}>
                Update password
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export function NotFoundScreen() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="font-display text-6xl font-semibold text-accent">404</p>
      <h1 className="font-display text-2xl font-semibold text-primary">Page not found</h1>
      <p className="max-w-sm text-sm text-muted">The page you are looking for does not exist or has moved.</p>
      <Link href="/" className="text-sm font-semibold text-cobalt hover:underline">
        Go to dashboard
      </Link>
    </div>
  );
}

export function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <h1 className="font-display text-2xl font-semibold text-primary">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted">An unexpected error occurred while showing this page. Your saved data is safe.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
