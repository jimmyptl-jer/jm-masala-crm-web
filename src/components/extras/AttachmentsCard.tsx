/**
 * Internal files of a quotation or a PI (23 Dec 2026): buyer PO, COA, specification, lab report, other. Never printed and never e-mailed
 * to the buyer. Sales and administrators attach (PDF, JPEG or PNG, up to 10 MB, 20 per document) with a kind and a note; only an
 * administrator deletes (asked first); a warehouse user sees a PI's COA and specification only (the API filters). Hidden in sample-data
 * mode and for a role that cannot read the route.
 * API: GET <base>/:id/attachments (key ['attachments', base, id]), POST <base>/:id/attachments?kind=&note= (raw body, X-File-Name),
 * GET <base>/:id/attachments/:aid (opened in a new tab with the session token), DELETE <base>/:id/attachments/:aid.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Paperclip, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button, Card, Chip, ConfirmDialog, ErrorNote, Field, Input, Select, Sheet, Spinner, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { ATTACHMENT_ACCEPT, ATTACHMENT_KINDS, fileSize, liveRoute, relativeTime, uploadAttachment, type Attachment, type AttachmentKind, type AttachmentList } from '@/lib/dealExtras';
import { dealExtras as s } from '@/strings/dealExtras';

/**
 * @param props.base — 'quotes' (a quotation, kept per quote) or 'orders' (a PI, kept per order). @param props.id — the quote or order id.
 * @param props.limited — the reader sees a PI's COA and specification only (warehouse), so the hint says so.
 */
export function AttachmentsCard({ base, id, limited = false }: { base: 'quotes' | 'orders'; id: string; limited?: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const path = `/${base}/${id}/attachments`;
  const canRead = liveRoute('GET', `/${base}/:id/attachments`);
  const canUpload = liveRoute('POST', `/${base}/:id/attachments`);
  const canDelete = liveRoute('DELETE', `/${base}/:id/attachments/:aid`);
  const list = useQuery({ queryKey: ['attachments', base, id], queryFn: () => api.get<AttachmentList>(path), enabled: canRead });
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Attachment | null>(null);
  const del = useMutation({
    mutationFn: (a: Attachment) => api.del(`${path}/${a.id}`),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['attachments', base, id] }); toast(s.removed); setRemoving(null); },
    onError: (e) => { toast(errorMessage(e), 'error'); setRemoving(null); },
  });
  if (!canRead) return null;
  const rows = list.data?.data ?? [];
  const full = !!list.data && rows.length >= list.data.max;

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Paperclip className="h-4 w-4" aria-hidden />{s.attachmentsTitle}</h2>
        {list.data && !limited && <span className="text-xs text-ink-muted">{s.limit(rows.length, list.data.max)}</span>}
      </div>
      <p className="mb-2 text-xs text-ink-muted">{limited ? s.attachmentsWarehouseHint : s.attachmentsHint}</p>
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{s.attachmentsEmpty}</p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {rows.map((a) => (
            <li key={a.id} className="flex items-start gap-2 py-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={a.kind === 'buyer_po' ? 'paprika' : a.kind === 'coa' || a.kind === 'lab_report' ? 'success' : a.kind === 'specification' ? 'info' : 'neutral'}>{s.kinds[a.kind] ?? a.kind}</Chip>
                  <span className="min-w-0 break-all text-sm font-bold text-ink">{a.name}</span>
                </div>
                {a.note && <div className="mt-0.5 break-words text-sm text-ink-secondary">{a.note}</div>}
                <div className="mt-0.5 text-xs text-ink-muted">{s.uploadedBy(a.uploaded_by_name, relativeTime(a.uploaded_at))} · {fileSize(a.size)}</div>
              </div>
              <button type="button" onClick={() => void api.openFile(a.url).catch((e) => toast(errorMessage(e), 'error'))} aria-label={s.openAria(a.name)} title={s.open}
                className="tap shrink-0 rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink"><ExternalLink className="mx-auto h-4 w-4" aria-hidden /></button>
              {canDelete && (
                <button type="button" onClick={() => setRemoving(a)} aria-label={s.removeAria(a.name)} title={s.remove}
                  className="tap shrink-0 rounded-lg text-ink-muted hover:bg-danger-bg hover:text-danger-ink"><Trash2 className="mx-auto h-4 w-4" aria-hidden /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canUpload && !full && <Button variant="secondary" className="mt-3 w-full md:w-auto" onClick={() => setAdding(true)}><Paperclip className="h-4 w-4" aria-hidden />{s.attach}</Button>}
      {adding && <AttachSheet path={path} maxBytes={list.data?.max_bytes ?? 10 * 1024 * 1024} onClose={() => setAdding(false)} onDone={() => { void qc.invalidateQueries({ queryKey: ['attachments', base, id] }); toast(s.uploaded); setAdding(false); }} />}
      <ConfirmDialog open={!!removing} title={s.removeTitle} message={removing ? s.removeMessage(removing.name) : undefined} confirmLabel={s.remove} danger busy={del.isPending}
        onConfirm={() => removing && del.mutate(removing)} onClose={() => setRemoving(null)} />
    </Card>
  );
}

/** The upload form: kind, note, file. Checks type and size before sending; the API checks again. */
function AttachSheet({ path, maxBytes, onClose, onDone }: { path: string; maxBytes: number; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<AttachmentKind>('buyer_po');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const mb = Math.round(maxBytes / (1024 * 1024));
  const save = useMutation({
    mutationFn: () => uploadAttachment(path, file!, kind, note),
    onSuccess: onDone,
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });
  const submit = () => {
    const f: Record<string, string> = {};
    if (!file) f.file = s.fileMissing;
    else if (!ATTACHMENT_ACCEPT.split(',').includes(file.type)) f.file = s.fileWrongType;
    else if (file.size > maxBytes) f.file = s.fileTooBig(mb);
    setFields(f);
    if (Object.keys(f).length === 0) save.mutate();
  };
  return (
    <Sheet open onClose={onClose} title={s.attachTitle} footer={<Button className="w-full" loading={save.isPending} onClick={submit}>{s.upload}</Button>}>
      <div className="space-y-4">
        <Select label={s.kindLabel} value={kind} error={fields.kind} onChange={(e) => setKind(e.target.value as AttachmentKind)}>
          {ATTACHMENT_KINDS.map((k) => <option key={k} value={k}>{s.kinds[k]}</option>)}
        </Select>
        <Input label={s.noteLabel} optional maxLength={300} placeholder={s.notePlaceholder} value={note} error={fields.note} onChange={(e) => setNote(e.target.value)} />
        <Field label={s.fileLabel} error={fields.file} hint={s.fileHint(mb)}>
          {(fid) => <input id={fid} ref={input} type="file" accept={ATTACHMENT_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full min-h-11 text-sm text-ink file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-paprika-50 file:px-4 file:font-bold file:text-paprika" />}
        </Field>
      </div>
    </Sheet>
  );
}
