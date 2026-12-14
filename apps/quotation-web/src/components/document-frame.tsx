'use client';

/**
 * Shows a rendered quotation document in a fully sandboxed frame (no scripts, no same-origin
 * access). The HTML is the same server-rendered document the PDF is produced from.
 */
export function DocumentFrame({ html, title }: { html: string; title: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-[#efe3e7] p-3 sm:p-6">
      <div className="mx-auto max-w-[820px] shadow-[0_18px_46px_-16px_rgb(33_7_16/0.42)] ring-1 ring-accent/25">
        <iframe title={title} sandbox="" srcDoc={html} className="doc-frame" />
      </div>
    </div>
  );
}
