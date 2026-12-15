'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { FileText, HelpCircle, Package, Search, UsersRound } from 'lucide-react';
import { Dialog, StatusBadge, formatMoney, get, useAuth } from '@nexzi/ui';
import type { QuotationListItem } from '@/lib/types';

interface SearchResult {
  quotations: QuotationListItem[];
  customers: { id: string; customerCode: string; companyName: string; city: string | null; status: string }[];
  products: { id: string; productCode: string; name: string; status: string }[];
}
interface Hit {
  key: string;
  kind: 'Quotation' | 'Customer' | 'Product';
  title: string;
  subtitle: string;
  href: string;
  status?: string;
}

/** Global search (Ctrl/⌘+K) and the help panel, styled for the Velvet Burgundy Command Deck. */
export function TopActions() {
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fx-btn hidden h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm border border-accent/35 bg-white/[0.07] px-3 text-xs font-medium text-[#f5e5ea] hover:border-accent/75 hover:bg-white/[0.14] hover:text-white 2xl:flex"
        aria-label="Search quotations, customers and products (Ctrl+K)"
      >
        <Search className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
        <span className="w-24 text-left">Search…</span>
        <kbd className="shrink-0 whitespace-nowrap rounded border border-accent/35 bg-navy/60 px-1.5 py-0.5 text-[10px] font-semibold text-accent">Ctrl K</kbd>
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fx-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-[#f5e5ea] hover:border-accent/60 hover:bg-white/[0.14] hover:text-white 2xl:hidden"
        aria-label="Search (Ctrl+K)"
      >
        <Search className="h-4 w-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => setHelp(true)}
        className="fx-btn flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] text-[#f5e5ea] hover:border-accent/60 hover:bg-white/[0.14] hover:text-white"
        aria-label="Help"
      >
        <HelpCircle className="h-4.5 w-4.5" aria-hidden />
      </button>
      {open && <SearchPalette onClose={() => setOpen(false)} />}
      <HelpDialog open={help} onClose={() => setHelp(false)} />
    </>
  );
}

function SearchPalette({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 200);
    return () => clearTimeout(t);
  }, [text]);

  const q = useQuery({ queryKey: ['search', debounced], queryFn: () => get<SearchResult>(`/search?q=${encodeURIComponent(debounced)}`), enabled: debounced.length >= 2 });
  const hits: Hit[] = q.data
    ? [
        ...q.data.quotations.map((x) => ({ key: `q-${x.id}`, kind: 'Quotation' as const, title: x.quotationNumber ?? `Draft — ${x.subject}`, subtitle: `${x.customer.companyName} · ₹${formatMoney(x.grandTotal)}`, href: `/quotations/${x.id}`, status: x.status })),
        ...q.data.customers.map((x) => ({ key: `c-${x.id}`, kind: 'Customer' as const, title: x.companyName, subtitle: [x.customerCode, x.city].filter(Boolean).join(' · '), href: `/customers/${x.id}`, status: x.status })),
        ...q.data.products.map((x) => ({ key: `p-${x.id}`, kind: 'Product' as const, title: x.name, subtitle: x.productCode, href: `/products/${x.id}`, status: x.status })),
      ]
    : [];
  const go = (h: Hit) => {
    onClose();
    router.push(h.href);
  };
  const Icon = { Quotation: FileText, Customer: UsersRound, Product: Package };

  return (
    <div className="fx-overlay fixed inset-0 z-50 flex items-start justify-center bg-navy/60 p-4 pt-24 backdrop-blur-[5px]" onClick={onClose} role="dialog" aria-modal="true" aria-label="Search">
      <div className="fx-dialog w-full max-w-xl overflow-hidden rounded-tl-2xl rounded-br-2xl rounded-tr-lg rounded-bl-lg border border-accent/45 bg-white shadow-[0_36px_72px_-20px_rgb(29_6_14/0.7)]" onClick={(e) => e.stopPropagation()}>
        <div className="h-[3px] w-full bg-gradient-to-r from-primary via-accent to-secondary" aria-hidden />
        <div className="flex items-center gap-2.5 border-b border-line bg-mist/40 px-4">
          <Search className="h-4 w-4 text-primary" aria-hidden />
          <input
            ref={input}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, hits.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === 'Enter' && hits[active]) go(hits[active]);
            }}
            placeholder="Quotation number, customer, GSTIN, product…"
            aria-label="Search text"
            className="w-full bg-transparent py-3.5 text-sm text-ink placeholder:text-muted outline-none"
          />
          <kbd className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] font-semibold text-primary">Esc</kbd>
        </div>
        <ul className="max-h-96 overflow-y-auto py-1.5" role="listbox">
          {debounced.length < 2 && <li className="px-4 py-4 text-sm text-muted">Type at least 2 characters to search what you are allowed to see.</li>}
          {debounced.length >= 2 && q.isLoading && <li className="px-4 py-4 text-sm text-muted">Searching…</li>}
          {debounced.length >= 2 && q.isError && <li className="px-4 py-4 text-sm text-danger">Search is unavailable right now.</li>}
          {debounced.length >= 2 && q.isSuccess && hits.length === 0 && <li className="px-4 py-4 text-sm text-muted">No matches for “{debounced}”.</li>}
          {hits.map((h, i) => {
            const I = Icon[h.kind];
            return (
              <li key={h.key} role="option" aria-selected={i === active}>
                <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(h)} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition-colors ${i === active ? 'bg-mist' : ''}`}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-tl-xl rounded-br-xl rounded-tr-sm rounded-bl-sm bg-gradient-to-br from-mist to-accent-bg text-primary ring-1 ring-accent/30">
                    <I className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{h.title}</span>
                    <span className="block truncate text-xs text-muted">{h.subtitle}</span>
                  </span>
                  {h.status && <StatusBadge status={h.status} />}
                  <span className="w-16 text-right text-[10px] font-bold uppercase tracking-wider text-muted">{h.kind}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useAuth();
  return (
    <Dialog open={open} onClose={onClose} title="How quotations work" width="lg">
      <div className="space-y-4 text-sm text-ink">
        <ol className="list-decimal space-y-2.5 pl-5">
          <li>
            <b className="text-primary">Create</b> — choose the customer, contact and template (Castrol or Tegutec), then add products and quantities. Prices, discounts and GST come from the approved pricing masters; the server calculates every
            figure.
          </li>
          <li>
            <b className="text-primary">Save draft / preview</b> — a draft can be changed freely. Preview shows the exact document with a “DRAFT” mark.
          </li>
          <li>
            <b className="text-primary">Issue</b> — the server re-prices the lines, assigns the quotation number, freezes a snapshot of every value and template version, and stores the PDF. Issued quotations never change.
          </li>
          <li>
            <b className="text-primary">Revise</b> — creates a new draft from an issued quotation. When the revision is issued, the original becomes “Superseded” and both remain in the history.
          </li>
        </ol>
        <div className="rounded-xl border border-accent/35 bg-accent-bg/60 p-3.5 text-muted">
          <p>
            Keyboard: <kbd className="rounded border border-line bg-white px-1.5 py-0.5 text-xs font-semibold text-primary">Ctrl K</kbd> search · <kbd className="rounded border border-line bg-white px-1.5 py-0.5 text-xs font-semibold text-primary">Esc</kbd> close dialogs.
          </p>
          <p className="mt-1">Quotation creation and pricing are available on desktop and tablet only.</p>
          {can('pricing.manage') && <p className="mt-1">Administrators: values marked “Provisional” (templates, pricing rules, numbering) are awaiting client confirmation — see Settings and Pricing.</p>}
        </div>
      </div>
    </Dialog>
  );
}
