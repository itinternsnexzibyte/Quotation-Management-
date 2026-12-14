'use client';
import { use, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, Eye, FileDown, ImageUp, Plus, Rocket, Save, Trash2 } from 'lucide-react';
import {
  Alert,
  ApiError,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  ErrorState,
  Field,
  Input,
  PageHeader,
  RequirePermission,
  Spinner,
  StatusBadge,
  Textarea,
  errorMessage,
  formatDateTime,
  get,
  openPdf,
  post,
  put,
  useToast,
} from '@nexzi/ui';
import { DocumentFrame } from '@/components/document-frame';
import type { Template, TemplateVersionDetail, TemplateVersionInfo } from '@/lib/types';

export default function TemplateDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ['templates'], queryFn: () => get<Template[]>('/templates') });
  const t = list.data?.find((x) => x.id === id);
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'publish' | 'approve'>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const versionId = selected ?? t?.versions.find((v) => v.status === 'DRAFT')?.id ?? t?.published?.id ?? t?.versions[0]?.id ?? null;
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['templates'] }), qc.invalidateQueries({ queryKey: ['template-version'] }), qc.invalidateQueries({ queryKey: ['catalog'] })]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (list.isLoading) return <Spinner />;
  if (list.isError) return <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />;
  if (!t) return <ErrorState message="Template not found." />;
  const current = t.versions.find((v) => v.id === versionId) ?? null;
  const hasDraft = t.versions.some((v) => v.status === 'DRAFT');

  return (
    <RequirePermission permission="templates.manage">
      <PageHeader
        title={`${t.name} template`}
        description={t.description ?? undefined}
        breadcrumbs={[{ label: 'Templates', href: '/templates' }, { label: t.name }]}
        actions={
          !hasDraft ? (
            <Button
              icon={<Plus className="h-4 w-4" />}
              loading={busy === 'new'}
              onClick={() =>
                void run('new', async () => {
                  const v = await post<TemplateVersionInfo>(`/templates/${id}/versions`);
                  await refresh();
                  setSelected(v.id);
                  toast.success(`Draft version ${v.version} created from the published layout.`);
                })
              }
            >
              New version
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card title="Versions" padded={false}>
          <DataTable
            columns={[
              { key: 'v', header: 'Version', render: (v) => <span className="font-medium">v{v.version}</span> },
              { key: 's', header: 'Status', render: (v) => <StatusBadge status={v.status} /> },
              { key: 'a', header: 'Client', render: (v) => (v.clientApproved ? <Badge tone="success">Approved</Badge> : <Badge tone="warning">Provisional</Badge>) },
            ]}
            rows={t.versions}
            rowKey={(v) => v.id}
            selectedKey={versionId}
            caption="Template versions"
            dense
            rowHref={undefined}
          />
          <div className="flex flex-wrap gap-1 p-3">
            {t.versions.map((v) => (
              <Button key={v.id} size="sm" variant={v.id === versionId ? 'primary' : 'secondary'} onClick={() => setSelected(v.id)}>
                Open v{v.version}
              </Button>
            ))}
          </div>
        </Card>

        {current && (
          <div className="space-y-4">
            <Card
              title={
                <span className="flex items-center gap-2">
                  Version {current.version} <StatusBadge status={current.status} />
                </span>
              }
              actions={
                <span className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Eye className="h-4 w-4" />}
                    loading={busy === 'preview'}
                    onClick={() =>
                      void run('preview', async () => {
                        const res = await fetch(`/api/templates/${id}/versions/${current.id}/preview?format=html`, { credentials: 'same-origin' });
                        if (!res.ok) throw new Error('The preview could not be rendered.');
                        setPreview(await res.text());
                      })
                    }
                  >
                    Preview
                  </Button>
                  <Button size="sm" variant="secondary" icon={<FileDown className="h-4 w-4" />} loading={busy === 'pdf'} onClick={() => void run('pdf', () => openPdf(`/templates/${id}/versions/${current.id}/preview?format=pdf`))}>
                    Sample PDF
                  </Button>
                  {current.status === 'DRAFT' && (
                    <Button size="sm" icon={<Rocket className="h-4 w-4" />} onClick={() => setConfirm('publish')}>
                      Publish
                    </Button>
                  )}
                  {current.status !== 'RETIRED' && !current.clientApproved && (
                    <Button size="sm" variant="secondary" icon={<BadgeCheck className="h-4 w-4" />} onClick={() => setConfirm('approve')}>
                      Record client approval
                    </Button>
                  )}
                </span>
              }
            >
              <div className="grid gap-2 text-sm text-muted sm:grid-cols-2">
                <span>Created {formatDateTime(current.createdAt)}</span>
                <span>{current.publishedAt ? `Published ${formatDateTime(current.publishedAt)}` : 'Not published'}</span>
                <span>{current.clientApproved ? `Client-approved ${formatDateTime(current.approvedAt)}` : 'Not yet approved by the client — documents carry a provisional mark'}</span>
                <span>{current.hasLogo ? 'Logo embedded' : 'No logo uploaded'}</span>
              </div>
              {current.notes && <p className="mt-3 rounded-lg bg-surface p-2 text-xs text-muted">{current.notes}</p>}
            </Card>
            <VersionEditor templateId={id} version={current} onSaved={refresh} />
          </div>
        )}
      </div>

      <Dialog open={preview !== null} onClose={() => setPreview(null)} title="Template preview (sample or latest issued data)" width="xl">
        {preview && <DocumentFrame html={preview} title="Template preview" />}
      </Dialog>
      <ConfirmDialog
        open={confirm === 'publish'}
        onClose={() => setConfirm(null)}
        title={`Publish version ${current?.version}?`}
        message="New quotations will use this layout. The currently published version is retired; quotations already issued keep their own version."
        confirmLabel="Publish"
        loading={busy === 'publish'}
        onConfirm={() =>
          void run('publish', async () => {
            await post(`/templates/${id}/versions/${current!.id}/publish`);
            setConfirm(null);
            await refresh();
            toast.success('Version published.');
          })
        }
      />
      <ConfirmDialog
        open={confirm === 'approve'}
        onClose={() => setConfirm(null)}
        title="Record the client’s written approval"
        message="Confirm that the client approved a rendered sample of this version. The provisional mark is removed from documents using it. This is recorded in the audit log and cannot be withdrawn — publish a new version instead."
        confirmLabel="Record approval"
        reason={{ label: 'Evidence (who approved, when, reference)', minLength: 10 }}
        loading={busy === 'approve'}
        onConfirm={(evidence) =>
          void run('approve', async () => {
            await post(`/templates/${id}/versions/${current!.id}/client-approval`, { evidence });
            setConfirm(null);
            await refresh();
            toast.success('Client approval recorded.');
          })
        }
      />
    </RequirePermission>
  );
}

function VersionEditor({ templateId, version, onSaved }: { templateId: string; version: TemplateVersionInfo; onSaved: () => Promise<unknown> }) {
  const toast = useToast();
  const editable = version.status === 'DRAFT';
  const q = useQuery({ queryKey: ['template-version', version.id], queryFn: () => get<TemplateVersionDetail>(`/templates/${templateId}/versions/${version.id}`) });
  const placeholders = useQuery({ queryKey: ['template-placeholders'], queryFn: () => get<unknown>('/templates/placeholders'), staleTime: Infinity });
  const [layout, setLayout] = useState('');
  const [styles, setStyles] = useState('');
  const [blocks, setBlocks] = useState<{ key: string; value: string }[]>([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!q.data) return;
    setLayout(q.data.layoutHtml);
    setStyles(q.data.styles);
    setBlocks(Object.entries(q.data.fixedContent ?? {}).map(([key, value]) => ({ key, value })));
    setNotes(q.data.notes ?? '');
  }, [q.data]);

  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorState message={errorMessage(q.error)} />;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await put(`/templates/${templateId}/versions/${version.id}`, { layoutHtml: layout, styles, fixedContent: Object.fromEntries(blocks.filter((b) => b.key.trim()).map((b) => [b.key.trim(), b.value])), notes: notes || null });
      toast.success('Draft saved.');
      await onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const upload = async (f: File) => {
    const fd = new FormData();
    fd.append('file', f);
    const res = await fetch(`/api/templates/${templateId}/versions/${version.id}/logo`, { method: 'POST', body: fd, credentials: 'same-origin' });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return toast.error(body?.error?.message ?? 'The logo could not be uploaded.');
    }
    toast.success('Logo uploaded.');
    await onSaved();
  };

  return (
    <Card title={editable ? 'Edit draft' : 'Layout (read-only)'}>
      {!editable && <Alert className="mb-4">Published and retired versions cannot be changed. Create a new version to make changes.</Alert>}
      {error && (
        <Alert tone="danger" className="mb-4">
          {error}
        </Alert>
      )}
      <div className="space-y-5">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">Fixed wording</h3>
          <p className="mb-2 text-xs text-muted">Salutation, introduction, terms, closing and footer text, referenced from the layout as {'{{fixed.name}}'}. Enter the client’s exact approved wording.</p>
          <div className="space-y-2">
            {blocks.map((b, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-[200px_minmax(0,1fr)_auto]">
                <Input aria-label="Block name" value={b.key} disabled={!editable} onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} className="font-mono text-xs" />
                <Textarea aria-label={`${b.key} text`} rows={2} value={b.value} disabled={!editable} onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                {editable && (
                  <button type="button" aria-label={`Remove ${b.key}`} onClick={() => setBlocks(blocks.filter((_, j) => j !== i))} className="fx-btn flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-danger-bg hover:text-danger">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {editable && (
            <Button size="sm" variant="subtle" className="mt-2" icon={<Plus className="h-4 w-4" />} onClick={() => setBlocks([...blocks, { key: '', value: '' }])}>
              Add block
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {q.data?.logo && <img src={q.data.logo} alt="Template logo" className="h-12 w-auto rounded border border-line bg-white p-1" />}
          {editable && (
            <>
              <input ref={file} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
              <Button size="sm" variant="secondary" icon={<ImageUp className="h-4 w-4" />} onClick={() => file.current?.click()}>
                {q.data?.logo ? 'Replace logo' : 'Upload logo'}
              </Button>
              <span className="text-xs text-muted">PNG or JPEG, up to 1 MB. Use the client-supplied logo only.</span>
            </>
          )}
        </div>
        <Field label="Layout (Handlebars HTML)" htmlFor="tpl-layout" hint="Values are escaped automatically. Scripts and remote resources are not loaded when rendering.">
          <Textarea id="tpl-layout" rows={16} value={layout} disabled={!editable} onChange={(e) => setLayout(e.target.value)} className="font-mono text-xs" spellCheck={false} />
        </Field>
        <Field label="Styles (CSS)" htmlFor="tpl-styles">
          <Textarea id="tpl-styles" rows={10} value={styles} disabled={!editable} onChange={(e) => setStyles(e.target.value)} className="font-mono text-xs" spellCheck={false} />
        </Field>
        <Field label="Version notes" htmlFor="tpl-notes">
          <Input id="tpl-notes" value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
        </Field>
        {placeholders.data !== undefined && (
          <details className="rounded-lg border border-line bg-surface p-3 text-xs">
            <summary className="cursor-pointer font-medium text-ink">Available placeholders and helpers</summary>
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap text-muted">{JSON.stringify(placeholders.data, null, 2)}</pre>
          </details>
        )}
        {editable && (
          <div className="flex justify-end">
            <Button icon={<Save className="h-4 w-4" />} onClick={() => void save()} loading={saving}>
              Save draft
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
