'use client';

/**
 * Shows a rendered quotation document in a fully sandboxed frame (no scripts, no same-origin
 * access). The HTML is the same server-rendered document the PDF is produced from.
 */
export function DocumentFrame({ html, title }: { html: string; title: string }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-[#e9ebf3] p-3 sm:p-6">
      <div className="mx-auto max-w-[820px] shadow-[0_12px_40px_-12px_rgb(15_23_42/0.35)]">
        <iframe title={title} sandbox="" srcDoc={html} className="doc-frame" />
      </div>
    </div>
  );
}
