/**
 * Settings › Letterhead › Replace letterhead: a sheet to choose the Drive folder and, for colour and black and white, a picture from that
 * folder or a pasted Drive link. Saves everything with PUT /settings/letterhead-source (the API checks each file in Drive and answers
 * field errors, e.g. "This is the PDF"), then refreshes ['letterhead-source'] and the change log. An empty box goes back to the built-in
 * letterhead.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, ErrorNote, Input, Select, Sheet, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { t } from '@/strings';
import type { LetterheadSourceInfo, LetterheadSourceInput } from './types';
import { CHANGE_EVENT, LETTERHEAD_KEY, useLetterheadFolder } from './useLetterhead';

const s = t.letterhead.source;
type Key = keyof LetterheadSourceInput;

export function ReplaceLetterheadSheet({ open, onClose, info }: { open: boolean; onClose: () => void; info: LetterheadSourceInfo }) {
  const qc = useQueryClient();
  const toast = useToast();
  const start = (): LetterheadSourceInput => ({ colour_file_id: info.colour.file_id ?? '', bw_file_id: info.bw.file_id ?? '', folder_id: info.folder?.id ?? '' });
  const [f, setF] = useState<LetterheadSourceInput>(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fatal, setFatal] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  // every time the sheet opens it starts from what is saved
  useEffect(() => { if (open) { setF(start()); setErrors({}); setFatal(null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedFolder = info.folder?.id ?? null;
  const folder = useLetterheadFolder(open, savedFolder);
  const files = folder.data?.data ?? [];
  const set = (k: Key, v: string) => { setF((cur) => ({ ...cur, [k]: v })); setErrors((e) => ({ ...e, [k]: '' })); };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    setBusy(true); setFatal(null); setErrors({});
    try {
      await api.put('/settings/letterhead-source', { colour_file_id: f.colour_file_id.trim(), bw_file_id: f.bw_file_id.trim(), folder_id: f.folder_id.trim() });
      await Promise.all([qc.invalidateQueries({ queryKey: LETTERHEAD_KEY }), qc.invalidateQueries({ queryKey: ['audit', CHANGE_EVENT] })]);
      toast(s.saved);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      if (!(e instanceof ApiError && e.fields && Object.keys(e.fields).length)) setFatal(e);
    } finally { setBusy(false); }
  };

  /** The picker and the link box of one variant. */
  const variant = (k: 'colour_file_id' | 'bw_file_id', which: string) => {
    const picked = files.some((x) => x.id === f[k]) ? f[k] : '';
    return (
      <fieldset className="space-y-2 rounded-lg border border-line p-3">
        <legend className="px-1 text-sm font-bold text-ink">{which}</legend>
        {savedFolder && (
          folder.isLoading ? <p className="text-sm text-ink-muted" role="status">{s.folderLoading}</p>
          : folder.isError ? <ErrorNote error={folder.error} onRetry={() => void folder.refetch()} />
          : folder.data?.problem ? <p className="break-words text-sm font-bold text-warning-ink">{folder.data.problem}</p>
          : files.length === 0 ? <p className="text-sm text-ink-muted">{s.folderEmpty}</p>
          : (
            <Select label={s.pickFrom(which)} value={picked} onChange={(e) => { if (e.target.value) set(k, e.target.value); }}>
              <option value="">{s.pickNone}</option>
              {files.map((x) => <option key={x.id} value={x.id} disabled={!x.usable}>{x.usable ? x.name : s.pdfOption(x.name)}</option>)}
            </Select>
          )
        )}
        <Input label={s.linkInput(which)} hint={s.linkHint} value={f[k]} onChange={(e) => set(k, e.target.value)} error={errors[k] || undefined} inputMode="url" autoComplete="off" spellCheck={false} optional />
      </fieldset>
    );
  };

  const footer = (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="secondary" onClick={onClose} disabled={busy}>{s.cancel}</Button>
      <Button type="submit" form="lh-replace" loading={busy}>{s.save}</Button>
    </div>
  );
  return (
    <Sheet open={open} onClose={onClose} title={s.sheetTitle} footer={footer} wide>
      <form id="lh-replace" onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-secondary">{s.sheetIntro}</p>
        <Input label={s.folderInput} hint={savedFolder ? s.folderInputHint : s.folderSaveFirst} value={f.folder_id} onChange={(e) => set('folder_id', e.target.value)} error={errors.folder_id || undefined} inputMode="url" autoComplete="off" spellCheck={false} optional />
        {variant('colour_file_id', s.colour)}
        {variant('bw_file_id', s.bw)}
        {fatal !== null && <ErrorNote error={fatal} />}
      </form>
    </Sheet>
  );
}
