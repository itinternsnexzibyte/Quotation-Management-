'use client';
import { useEffect } from 'react';
import { Award, CheckCircle2, Sparkles } from 'lucide-react';
import { cn } from '../lib/format';

// Deterministic diamond mote layout (SSR-safe)
const PARTICLES = Array.from({ length: 20 }, (_, i) => {
  const h = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return {
    left: `${(h(1) * 100).toFixed(2)}%`,
    size: `${(3 + h(2) * 4.5).toFixed(1)}px`,
    duration: `${(15 + h(3) * 17).toFixed(1)}s`,
    delay: `${(-h(4) * 32).toFixed(1)}s`,
    drift: `${Math.round((h(5) - 0.5) * 130)}px`,
    opacity: (0.22 + h(6) * 0.45).toFixed(2),
    color: i % 3 === 0 ? '#d4a359' : i % 3 === 1 ? '#a3264d' : '#e4be83',
  };
});

/** Drifting velvet silk fields, editorial diamond lattice and rising gold-dust motes. */
export function AmbientBackground({ variant = 'app', className }: { variant?: 'app' | 'panel'; className?: string }) {
  return (
    <div className={cn('fx-ambient', variant === 'panel' && 'fx-ambient--panel', className)} aria-hidden>
      <div className="fx-blob fx-blob--a" />
      <div className="fx-blob fx-blob--b" />
      <div className="fx-blob fx-blob--c" />
      <div className="fx-grid" />
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className="fx-particle"
          style={{
            left: p.left,
            ['--s' as string]: p.size,
            ['--d' as string]: p.duration,
            ['--delay' as string]: p.delay,
            ['--x' as string]: p.drift,
            ['--o' as string]: p.opacity,
            ['--c' as string]: p.color,
          }}
        />
      ))}
    </div>
  );
}

const STEPS = ['Customer & contact', 'Products & quantities', 'Server-side pricing', 'Sealed in approved format'];

/** Bespoke Burgundy Atelier guilloché compass, gold trace & floating quotation ledger cards. */
export function BrandPanelArt() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <AmbientBackground variant="panel" />

      {/* Orbiting Champagne-Gold Guilloché Rings */}
      <svg className="fx-orbit-slow absolute -right-28 -top-28 h-[460px] w-[460px] opacity-30" viewBox="0 0 400 400" fill="none">
        <circle cx="200" cy="200" r="180" stroke="#d4a359" strokeWidth="1" strokeDasharray="6 10" />
        <circle cx="200" cy="200" r="142" stroke="#d8a7b4" strokeWidth="0.75" strokeDasharray="2 8" />
        <rect x="95" y="95" width="210" height="210" stroke="#d4a359" strokeWidth="0.75" strokeOpacity="0.6" transform="rotate(45 200 200)" />
        <rect x="120" y="120" width="160" height="160" stroke="#fffaf5" strokeWidth="0.6" strokeOpacity="0.35" />
      </svg>

      <svg className="fx-orbit-rev absolute -bottom-32 -left-24 h-[380px] w-[380px] opacity-25" viewBox="0 0 360 360" fill="none">
        <circle cx="180" cy="180" r="150" stroke="#d4a359" strokeWidth="1" strokeDasharray="3 12" />
        <polygon points="180,44 316,180 180,316 44,180" stroke="#d4a359" strokeWidth="0.85" strokeOpacity="0.7" />
      </svg>

      {/* Self-drawing golden silk curves */}
      <svg className="absolute bottom-[8%] left-0 h-44 w-full opacity-60" viewBox="0 0 600 200" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="fx-bordeaux-line" x1="0" x2="1">
            <stop offset="0" stopColor="#a3264d" stopOpacity="0" />
            <stop offset="0.35" stopColor="#d4a359" />
            <stop offset="1" stopColor="#f5dfb3" />
          </linearGradient>
        </defs>
        <path className="fx-trace" d="M0 164 C 65 150, 95 116, 150 126 S 240 76, 290 92 S 380 38, 435 54 S 525 18, 600 24" stroke="url(#fx-bordeaux-line)" strokeWidth="2.4" strokeLinecap="round" />
        <path className="fx-trace fx-trace--slow" d="M0 182 C 85 170, 125 158, 190 162 S 290 128, 350 138 S 455 98, 515 106 S 570 86, 600 90" stroke="#d8a7b4" strokeOpacity="0.45" strokeWidth="1.4" strokeLinecap="round" />
      </svg>

      {/* Floating Workflow Card */}
      <div className="fx-float fx-glass absolute right-10 top-20 hidden w-60 rounded-tl-2xl rounded-br-2xl rounded-tr-sm rounded-bl-sm px-4 py-3.5 text-[#fffaf5] xl:right-14 [@media(min-height:680px)]:block">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.16em] text-haze">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-accent" /> Atelier Flow
          </span>
          <span className="flex items-center gap-1.5 normal-case tracking-normal text-accent">
            <span className="fx-live-dot h-1.5 w-1.5 rounded-full bg-accent" /> Live
          </span>
        </div>
        <ol className="mt-3 space-y-2">
          {STEPS.map((s, i) => (
            <li key={s} className="flex items-center gap-2.5 text-xs">
              <span className="relative flex h-5 w-5 items-center justify-center rounded-md bg-white/10 ring-1 ring-accent/30">
                <span className="fx-step-dot h-2 w-2 rounded-[1.5px] bg-accent" style={{ animationDelay: `${i * 0.9}s` }} />
              </span>
              <span className="text-white/90">{s}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Floating Seal Card */}
      <div className="fx-float fx-float--late fx-glass absolute bottom-[8%] right-14 flex items-center gap-3.5 rounded-tl-2xl rounded-br-2xl rounded-tr-sm rounded-bl-sm px-4 py-3 text-[#fffaf5] xl:right-20">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-accent/30 to-primary/60 text-accent ring-1 ring-accent/40">
          <Award className="h-5 w-5" />
        </span>
        <span className="leading-tight">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            Quotation sealed <CheckCircle2 className="h-3.5 w-3.5 text-accent" />
          </span>
          <span className="block text-[11px] text-haze">Numbered · Immutable · PDF ready</span>
        </span>
        <span className="ml-2 flex h-8 items-end gap-1">
          {[42, 68, 52, 86, 100].map((h, i) => (
            <span key={i} className="fx-bar w-1.5 rounded-t-sm bg-gradient-to-t from-secondary via-accent to-[#f5dfb3]" style={{ height: `${h}%`, animationDelay: `${i * 0.14}s` }} />
          ))}
        </span>
      </div>
    </div>
  );
}

const RIPPLE_TARGETS =
  'button:not(:disabled), a[href], [role="menuitem"], [role="tab"], [role="option"], select:not(:disabled), summary, label:has(> input[type="checkbox"]), input[type="checkbox"]:not(:disabled)';

function isDark(el: Element): boolean {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const cs = getComputedStyle(node);
    if (cs.backgroundImage.includes('gradient')) return true;
    const m = cs.backgroundColor.match(/rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/);
    if (m && (m[4] === undefined || Number(m[4]) > 0.4)) {
      const [r, g, b] = [m[1], m[2], m[3]].map(Number);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
    }
  }
  return false;
}

/**
 * Delegated pointer interaction engine:
 * - Emits a rotating 45° Burgundy/Champagne Diamond Shockwave on every click
 * - Bursts 10 4-point Champagne Gold & Ruby Star Glints on primary actions
 */
export function InteractionEffects() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || reduced.matches) return;
      const el = (e.target as Element | null)?.closest(RIPPLE_TARGETS);
      if (!el || el.closest('[data-no-ripple]')) return;
      const target = el;
      const r = target.getBoundingClientRect();
      if (!r.width || !r.height || (r.width > 900 && r.height > 300)) return;
      const cs = getComputedStyle(target);
      const host = document.createElement('div');
      host.className = 'fx-ripple-host';
      Object.assign(host.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        borderRadius: cs.borderRadius,
      });
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const size = 2.1 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      const wave = document.createElement('span');
      wave.className = 'fx-ripple';
      const dark = isDark(target);
      Object.assign(wave.style, {
        left: `${x}px`,
        top: `${y}px`,
        width: `${size}px`,
        height: `${size}px`,
        background: dark
          ? 'radial-gradient(circle, rgb(245 223 179 / 0.55), rgb(212 163 89 / 0.26) 56%, transparent 72%)'
          : 'radial-gradient(circle, rgb(140 29 64 / 0.26), rgb(212 163 89 / 0.16) 56%, transparent 72%)',
      });
      host.appendChild(wave);
      document.body.appendChild(host);
      window.setTimeout(() => host.remove(), 780);

      if (target.matches('[data-fx="primary"]')) {
        const palette = ['#d4a359', '#f5dfb3', '#a3264d', '#e4be83'];
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.35;
          const d = 24 + Math.random() * 22;
          const s = document.createElement('span');
          s.className = 'fx-spark';
          Object.assign(s.style, {
            left: `${e.clientX}px`,
            top: `${e.clientY}px`,
            background: palette[i % palette.length],
          });
          s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
          s.style.setProperty('--dy', `${Math.sin(a) * d - 8}px`);
          document.body.appendChild(s);
          window.setTimeout(() => s.remove(), 700);
        }
      }
    };
    document.addEventListener('pointerdown', onDown, { passive: true });
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
  return null;
}
