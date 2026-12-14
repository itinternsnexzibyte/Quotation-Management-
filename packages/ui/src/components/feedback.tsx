'use client';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../lib/format';
import { Button, Field, Textarea } from './primitives';

// ---------------------------------------------------------------- Toasts

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}
const ToastCtx = createContext<(tone: ToastTone, message: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((tone: ToastTone, message: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-3), { id, tone, message }]);
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === 'error' ? 7000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="no-print pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[370px] max-w-[calc(100vw-2rem)] flex-col gap-2.5" aria-live="polite">
        {items.map((t) => {
          const Icon = t.tone === 'success' ? CheckCircle2 : t.tone === 'error' ? XCircle : Info;
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={cn(
                'fx-toast pointer-events-auto flex items-start gap-3 rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md border border-l-4 bg-white/95 px-4 py-3.5 text-sm shadow-[0_22px_46px_-18px_rgb(33_7_16/0.48)] backdrop-blur-md',
                t.tone === 'success' ? 'border-success/30 border-l-success' : t.tone === 'error' ? 'border-danger/35 border-l-danger' : 'border-accent/45 border-l-primary',
              )}
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', t.tone === 'success' ? 'text-success' : t.tone === 'error' ? 'text-danger' : 'text-primary')} aria-hidden />
              <p className="flex-1 font-medium text-ink">{t.message}</p>
              <button className="rounded-md p-0.5 text-muted transition-colors hover:bg-mist hover:text-primary" onClick={() => setItems((x) => x.filter((y) => y.id !== t.id))} aria-label="Dismiss notification">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const push = useContext(ToastCtx);
  return {
    success: (m: string) => push('success', m),
    error: (m: string) => push('error', m),
    info: (m: string) => push('info', m),
  };
}

// ---------------------------------------------------------------- Dialog

export function Dialog({ open, onClose, title, children, footer, width = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; width?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const focusables = () => [...(node?.querySelectorAll<HTMLElement>('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])].filter((el) => !el.hasAttribute('disabled'));
    (focusables().find((el) => el.tagName !== 'BUTTON') ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const f = focusables();
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) {
          e.preventDefault();
          f[f.length - 1].focus();
        } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) {
          e.preventDefault();
          f[0].focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus();
    };
  }, [open]);
  if (!open || typeof document === 'undefined') return null;
  const w = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-5xl' }[width];
  // Portalled to <body>: <main> forms its own stacking context, which would otherwise keep dialogs under the sticky header.
  return createPortal(
    <div className="fx-overlay no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy/55 p-4 pt-[8vh] backdrop-blur-[5px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn('fx-dialog w-full overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-lg rounded-bl-lg border border-accent/35 bg-white shadow-[0_36px_72px_-24px_rgb(29_6_14/0.65)]', w)}
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-primary via-accent to-secondary" aria-hidden />
        <div className="flex items-center justify-between border-b border-line bg-gradient-to-r from-mist/70 via-surface/40 to-white px-5 py-4">
          <h2 id={titleId} className="font-display text-lg font-semibold text-primary">
            {title}
          </h2>
          <button onClick={onClose} className="fx-btn rounded-lg p-1.5 text-muted hover:bg-mist hover:text-primary" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2.5 border-t border-line bg-surface/55 px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** Confirmation for destructive or irreversible actions, optionally requiring a reason. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'primary',
  reason,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  reason?: { label: string; minLength: number; placeholder?: string };
  loading?: boolean;
}) {
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (open) {
      setText('');
      setTouched(false);
    }
  }, [open]);
  const invalid = reason ? text.trim().length < reason.minLength : false;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            loading={loading}
            onClick={() => {
              setTouched(true);
              if (!invalid) onConfirm(text.trim());
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-ink">
        <div>{message}</div>
        {reason && (
          <Field label={reason.label} htmlFor="confirm-reason" required error={touched && invalid ? `Please enter at least ${reason.minLength} characters.` : undefined}>
            <Textarea id="confirm-reason" value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} invalid={touched && invalid} />
          </Field>
        )}
      </div>
    </Dialog>
  );
}
