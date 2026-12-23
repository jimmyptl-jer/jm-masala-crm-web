/**
 * Settings › Letterhead › Stamp & signature (admin only; owner's document standard, 23 Dec 2026). Two cards: the company stamp and the
 * authorised signature, each with a preview, the uploaded file's details, Upload / Replace (JPEG or PNG, at most 2 MB, checked here and
 * again by the API) and Remove with a confirm dialog. The pictures are kept in the CRM's database (GET /settings/company-images,
 * PUT / DELETE /settings/company-images/:kind, the picture from /settings/company-images/:kind/image) and printed on the Proforma
 * Invoice only, beside "Authorised Signatory"; the quotation never prints them. Nothing uploaded = the PI prints none (no empty box).
 * In sample-data mode nothing is called (`companyImagesLive` is false).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ImageOff, Stamp, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, ConfirmDialog, StatusChip, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { API_URL, hasRoute, isLive, LIVE_MODE } from '@/lib/config';
import { date } from '@/lib/format';
import { getToken } from '@/lib/session';
import { t } from '@/strings';
import type { LetterheadUpload } from './types';

const s = t.letterhead.seal;
type Kind = 'stamp' | 'signature';
/** GET /settings/company-images, also the answer to an upload or a removal. */
interface CompanyImages { stamp: LetterheadUpload | null; signature: LetterheadUpload | null; max_bytes: number; types: string[] }

const KEY = ['company-images'] as const;
const TYPES = ['image/jpeg', 'image/png'] as const;
const MAX_BYTES = 2 * 1024 * 1024;
const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** The stamp and signature routes are served by the connected API and this person may call them. */
export const companyImagesLive = (): boolean => LIVE_MODE && hasRoute('GET', '/settings/company-images');

/** The picture as an object URL (an <img> cannot send the session token); fetched again when `version` changes, released afterwards. */
function usePicture(kind: Kind, version: string | null) {
  const [state, setState] = useState<{ url: string | null; error: boolean }>({ url: null, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const path = `/settings/company-images/${kind}/image`;
    if (version === null || !isLive('GET', path)) { setState({ url: null, error: false }); return; }
    let url: string | null = null;
    let gone = false;
    const token = getToken();
    fetch(`${API_URL}${path}`, { cache: 'no-cache', headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (gone) return;
        url = URL.createObjectURL(blob);
        setState({ url, error: false });
      })
      .catch(() => { if (!gone) setState({ url: null, error: true }); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [kind, version, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

function PictureCard({ kind, info }: { kind: Kind; info: CompanyImages }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const saved = (next: CompanyImages) => qc.setQueryData(KEY, next);
  const up = useMutation({ mutationFn: (f: File) => api.putFile<CompanyImages>(`/settings/company-images/${kind}`, f), onSuccess: saved });
  const rm = useMutation({ mutationFn: () => api.del<CompanyImages>(`/settings/company-images/${kind}`), onSuccess: saved });
  const own = info[kind];
  const img = usePicture(kind, own ? own.sha256 : null);
  const which = kind === 'stamp' ? s.stamp : s.signature;
  const busy = up.isPending || rm.isPending;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!(TYPES as readonly string[]).includes(f.type)) { toast(s.wrongType, 'error'); return; }
    if (f.size > MAX_BYTES) { toast(s.tooBig, 'error'); return; }
    up.mutate(f, { onSuccess: () => toast(s.uploaded(which)), onError: (e) => toast(errorMessage(e), 'error') });
  };
  const remove = () => rm.mutate(undefined, {
    onSuccess: () => { setConfirming(false); toast(s.removed(which)); },
    onError: (e) => { setConfirming(false); toast(errorMessage(e), 'error'); },
  });

  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-lg border border-line-soft p-3">
      <figcaption className="text-sm font-bold text-ink">{which}</figcaption>
      <div className="relative flex h-32 w-full max-w-[14rem] items-center justify-center overflow-hidden rounded-md border border-line-strong bg-surface">
        {img.url && <img src={img.url} alt={s.previewAlt(which)} className="max-h-full max-w-full object-contain p-2" />}
        {!own && <Stamp className="h-7 w-7 text-ink-placeholder" aria-hidden />}
        {img.error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-xs text-ink-muted">
            <ImageOff className="h-5 w-5" aria-hidden />
            <span>{s.previewFailed}</span>
            <button type="button" onClick={img.retry} className="tap font-bold text-paprika underline">{t.common.retry}</button>
          </div>
        )}
      </div>
      <div className="space-y-1 text-xs text-ink-muted">
        <div>{own ? <StatusChip tone="done">{s.uploadedChip}</StatusChip> : <StatusChip tone="neutral">{s.none}</StatusChip>}</div>
        {own
          ? <>
              <p className="break-words">{s.details(own.content_type === 'image/png' ? 'PNG' : 'JPEG', mb(own.size))}</p>
              <p className="break-words">{s.uploadedBy(date(own.uploaded_at), own.uploaded_by_name)}</p>
            </>
          : <p className="break-words">{s.noneNote}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className={clsx('tap inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-paprika bg-paprika px-4 py-2 text-[15px] font-bold text-white hover:border-paprika-700 hover:bg-paprika-700 active:bg-paprika-800 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-paprika md:text-[14px]', busy && 'pointer-events-none opacity-60')}>
          <Upload className="h-4 w-4" aria-hidden />{up.isPending ? s.uploading : own ? s.replace : s.upload}
          <span className="sr-only">: {which}</span>
          <input type="file" accept={TYPES.join(',')} className="sr-only" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pick(f); }} />
        </label>
        {own && (
          <Button variant="ghost" onClick={() => setConfirming(true)} disabled={busy} aria-label={`${s.remove}: ${which}`}>
            <Trash2 className="h-4 w-4" aria-hidden />{s.remove}
          </Button>
        )}
      </div>
      <ConfirmDialog open={confirming} title={s.removeTitle(which)} message={s.removeText}
        confirmLabel={s.remove} danger busy={rm.isPending} onConfirm={remove} onClose={() => setConfirming(false)} />
    </figure>
  );
}

/** The section: loading, error with Retry, or the two cards. */
export function StampSignature() {
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<CompanyImages>('/settings/company-images'), enabled: companyImagesLive(), staleTime: 60_000 });
  if (!companyImagesLive()) return null;
  return (
    <section aria-labelledby="lh-seal" className="border-t border-line-soft pt-5">
      <h3 id="lh-seal" className="mb-1 text-base font-bold text-ink">{s.title}</h3>
      <p className="mb-3 text-sm text-ink-secondary">{s.intro}</p>
      {q.isError ? <p className="text-sm text-ink-muted">{errorMessage(q.error)} <button type="button" onClick={() => void q.refetch()} className="tap font-bold text-paprika underline">{t.common.retry}</button></p>
        : q.data ? <div className="grid gap-3 sm:grid-cols-2"><PictureCard kind="stamp" info={q.data} /><PictureCard kind="signature" info={q.data} /></div>
        : <div className="h-32 animate-pulse rounded-lg bg-surface-muted" role="status" aria-label={t.common.loading} />}
    </section>
  );
}
