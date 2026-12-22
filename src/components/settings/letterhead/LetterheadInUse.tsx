/**
 * Settings › Letterhead: "Letterhead in use", one card each for the colour and the black-and-white picture. Each card shows the picture
 * documents use now (from the image route), where it comes from (uploaded, built-in, or the colour picture in grey), the uploaded file's
 * details, Upload / Replace (JPEG or PNG, at most 5 MB, checked here and again by the API) and Remove with a confirm dialog. The pictures
 * are kept in the CRM's database; nothing is read from Google Drive.
 */
import clsx from 'clsx';
import { ImageOff, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { Button, ConfirmDialog, StatusChip, errorMessage, useToast } from '@/components/ui';
import { date } from '@/lib/format';
import { t } from '@/strings';
import type { LetterheadInfo, LetterheadVariant } from './types';
import { LETTERHEAD_MAX_BYTES, LETTERHEAD_TYPES, useLetterheadImage, useLetterheadRemove, useLetterheadUpload } from './useLetterhead';

const s = t.letterhead.source;

const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** One variant: thumbnail, details and the actions. */
function PictureCard({ variant, info }: { variant: LetterheadVariant; info: LetterheadInfo }) {
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const up = useLetterheadUpload(variant);
  const rm = useLetterheadRemove(variant);
  const own = info[variant];
  const inUse = info.in_use[variant];
  const grey = variant === 'bw' && inUse === 'colour-in-grey';
  // a black-and-white card without its own picture shows the colour one, so it changes when the colour picture changes
  const version = `${inUse}:${own?.sha256 ?? ''}:${grey ? info.colour?.sha256 ?? 'built-in' : ''}`;
  const img = useLetterheadImage(variant, version);
  const which = variant === 'colour' ? s.colour : s.bw;
  const busy = up.isPending || rm.isPending;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!(LETTERHEAD_TYPES as readonly string[]).includes(f.type)) { toast(s.wrongType, 'error'); return; }
    if (f.size > LETTERHEAD_MAX_BYTES) { toast(s.tooBig, 'error'); return; }
    up.mutate(f, { onSuccess: () => toast(s.uploaded(which)), onError: (e) => toast(errorMessage(e), 'error') });
  };
  const remove = () => rm.mutate(undefined, {
    onSuccess: () => { setConfirming(false); toast(s.removed(which)); },
    onError: (e) => { setConfirming(false); toast(errorMessage(e), 'error'); },
  });

  return (
    <figure className="flex min-w-0 flex-col gap-3 rounded-lg border border-line-soft p-3">
      <figcaption className="text-sm">
        <span className="block font-bold text-ink">{variant === 'colour' ? s.colourUse : s.bwUse}</span>
      </figcaption>
      <div className="relative aspect-[210/297] w-full max-w-[14rem] overflow-hidden rounded-md border border-line-strong bg-surface-muted">
        {img.url && <img src={img.url} alt={s.previewAlt(which)} className={clsx('h-full w-full object-cover', grey && 'grayscale')} />}
        {img.loading && !img.url && <div className="absolute inset-0 animate-pulse bg-surface-muted" role="status" aria-label={t.common.loading} />}
        {img.error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-xs text-ink-muted">
            <ImageOff className="h-5 w-5" aria-hidden />
            <span>{s.previewFailed}</span>
            <button type="button" onClick={img.retry} className="tap font-bold text-paprika underline">{t.common.retry}</button>
          </div>
        )}
      </div>
      <div className="space-y-1 text-xs text-ink-muted">
        <div>{own ? <StatusChip tone="done">{s.uploadedChip}</StatusChip> : <StatusChip tone="neutral">{grey ? s.colourInGrey : s.builtIn}</StatusChip>}</div>
        {own
          ? <>
              <p className="break-words">{s.details(own.content_type === 'image/png' ? 'PNG' : 'JPEG', mb(own.size))}</p>
              <p className="break-words">{s.uploadedBy(date(own.uploaded_at), own.uploaded_by_name)}</p>
              <p className="break-all">{s.fingerprint(own.sha256)}</p>
            </>
          : <p className="break-words">{variant === 'colour' ? s.builtInNote : s.bwNote}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className={clsx('tap inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-paprika bg-paprika px-4 py-2 text-[15px] font-bold text-white hover:border-paprika-700 hover:bg-paprika-700 active:bg-paprika-800 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-paprika md:text-[14px]', busy && 'pointer-events-none opacity-60')}>
          <Upload className="h-4 w-4" aria-hidden />{up.isPending ? s.uploading : own ? s.replace : s.upload}
          <span className="sr-only">: {which}</span>
          <input type="file" accept={LETTERHEAD_TYPES.join(',')} className="sr-only" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; pick(f); }} />
        </label>
        {own && (
          <Button variant="ghost" onClick={() => setConfirming(true)} disabled={busy} aria-label={`${s.remove}: ${which}`}>
            <Trash2 className="h-4 w-4" aria-hidden />{s.remove}
          </Button>
        )}
      </div>
      <ConfirmDialog open={confirming} title={s.removeTitle(which)} message={variant === 'colour' ? s.removeColourText : s.removeBwText}
        confirmLabel={s.remove} danger busy={rm.isPending} onConfirm={remove} onClose={() => setConfirming(false)} />
    </figure>
  );
}

export function LetterheadPictures({ info }: { info: LetterheadInfo }) {
  return (
    <section aria-labelledby="lh-in-use">
      <h3 id="lh-in-use" className="mb-1 text-sm font-bold text-ink">{s.inUseTitle}</h3>
      <p className="mb-3 text-xs text-ink-muted">{s.rules}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <PictureCard variant="colour" info={info} />
        <PictureCard variant="bw" info={info} />
      </div>
    </section>
  );
}
