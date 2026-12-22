/**
 * Settings › Letterhead: "Letterhead in use" (the colour and black-and-white pictures documents use now, from the preview route) and
 * "Files" (the Drive files chosen for each, whether the CRM can read them, an Open in Drive link per file, and the Drive folder).
 * Pure display: the data comes from useLetterheadSource (LetterheadPanel).
 */
import { ExternalLink, ImageOff } from 'lucide-react';
import { Button, Chip, StatusChip } from '@/components/ui';
import { date } from '@/lib/format';
import { t } from '@/strings';
import type { LetterheadSourceInfo, LetterheadVariant, LetterheadVariantInfo } from './types';
import { useLetterheadPreview } from './useLetterhead';

const s = t.letterhead.source;

const inUseLabel = (v: LetterheadVariantInfo) => (v.in_use === 'drive' ? s.fromDrive : v.in_use === 'colour-in-grey' ? s.colourInGrey : s.builtIn);

/** One A4 thumbnail with its caption. The black-and-white thumbnail without its own picture shows the colour one in grey. */
function Thumb({ variant, info, caption }: { variant: LetterheadVariant; info: LetterheadVariantInfo; caption: string }) {
  const version = `${info.in_use}:${info.file_id ?? ''}:${info.in_use_modified_time ?? ''}`;
  const p = useLetterheadPreview(variant, version);
  const grey = variant === 'bw' && info.in_use !== 'drive';
  const which = variant === 'colour' ? s.colour : s.bw;
  return (
    <figure className="min-w-0">
      <div className="relative aspect-[210/297] w-full overflow-hidden rounded-md border border-line-strong bg-surface-muted">
        {p.url && <img src={p.url} alt={s.previewAlt(which)} className={`h-full w-full object-cover ${grey ? 'grayscale' : ''}`} />}
        {p.loading && !p.url && <div className="absolute inset-0 animate-pulse bg-surface-muted" role="status" aria-label={t.common.loading} />}
        {p.error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-xs text-ink-muted">
            <ImageOff className="h-5 w-5" aria-hidden />
            <span>{s.previewFailed}</span>
            <button type="button" onClick={p.retry} className="tap font-bold text-paprika underline">{t.common.retry}</button>
          </div>
        )}
      </div>
      <figcaption className="mt-2 text-xs leading-snug text-ink-muted">
        <span className="block font-bold text-ink">{caption}</span>
        <span className="block break-words">{inUseLabel(info)}</span>
      </figcaption>
    </figure>
  );
}

export function LetterheadThumbs({ info }: { info: LetterheadSourceInfo }) {
  return (
    <section aria-labelledby="lh-in-use">
      <h3 id="lh-in-use" className="mb-2 text-sm font-bold text-ink">{s.inUseTitle}</h3>
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Thumb variant="colour" info={info.colour} caption={s.colourUse} />
        <Thumb variant="bw" info={info.bw} caption={s.bwUse} />
      </div>
    </section>
  );
}

const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');

/** One row of the Files list. */
function FileRow({ label, use, info, notSet }: { label: string; use: string; info: LetterheadVariantInfo; notSet: string }) {
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1 py-3">
      <div className="min-w-0 flex-[1_1_14rem]">
        <p className="font-bold text-ink">{label}</p>
        <p className="text-xs text-ink-muted">{use}</p>
        {info.file_id
          ? <p className="mt-1 break-all text-sm text-ink-secondary">{info.file?.name || info.file_id}</p>
          : <p className="mt-1 text-sm text-ink-muted">{notSet}</p>}
        {info.file?.modified_time && <p className="text-xs text-ink-muted">{s.changed(date(info.file.modified_time))}</p>}
        {info.problem && <p className="mt-1 break-words text-xs font-bold text-warning-ink">{info.problem}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {info.reachable === true && <StatusChip tone="done">{s.reachable}</StatusChip>}
        {info.reachable === false && <StatusChip tone="waiting">{s.unreachable}</StatusChip>}
        {info.reachable === null && <Chip>{s.builtIn}</Chip>}
        {info.file?.web_view_link && (
          <Button variant="ghost" onClick={() => open(info.file!.web_view_link)} aria-label={`${s.openDrive}: ${label}`}>
            <ExternalLink className="h-4 w-4" aria-hidden />{s.openDrive}
          </Button>
        )}
      </div>
    </li>
  );
}

export function LetterheadFiles({ info }: { info: LetterheadSourceInfo }) {
  return (
    <section aria-labelledby="lh-files">
      <h3 id="lh-files" className="text-sm font-bold text-ink">{s.filesTitle}</h3>
      <ul className="divide-y divide-line-soft">
        <FileRow label={s.colourImage} use={s.colourImageUse} info={info.colour} notSet={s.notSet} />
        <FileRow label={s.bwImage} use={s.bwImageUse} info={info.bw} notSet={s.bwNotSet} />
      </ul>
      <div className="mt-1 rounded-lg bg-surface-muted p-3 text-sm">
        <p className="font-bold text-ink">{s.folderLabel}</p>
        {info.folder
          ? <>
              <p className="break-all text-ink-secondary">{info.folder.name || info.folder.id}</p>
              {info.folder.problem && <p className="mt-1 break-words text-xs font-bold text-warning-ink">{info.folder.problem}</p>}
              <p className="mt-1 text-xs text-ink-muted">{s.folderHelp}</p>
            </>
          : <p className="text-ink-muted">{s.folderNone}</p>}
      </div>
    </section>
  );
}

/** Where "Open in Drive" at the top goes: the folder, else the colour file, else nothing. */
export const driveHome = (info: LetterheadSourceInfo | undefined): string | null =>
  info?.folder?.web_view_link ?? info?.colour.file?.web_view_link ?? info?.bw.file?.web_view_link ?? null;

export const openInDrive = open;
