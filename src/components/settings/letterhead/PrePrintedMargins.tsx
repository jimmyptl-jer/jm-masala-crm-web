/**
 * Settings › Letterhead › Printing on pre-printed paper (admin only): the margins, in whole mm, of the blank writing area on the
 * business's pre-printed letterhead paper. The PI and the tax invoice are printed inside it ("Print on letterhead" on the Deal page). Saves
 * with PUT /settings/letterhead-print and refreshes ['settings']. The sketch beside the boxes is a scaled A4 sheet that follows what is
 * typed; it does no maths beyond drawing the boxes and the size of the area (millimetres, not money).
 * (Moved unchanged out of LetterheadPanel on 22 Dec 2026, when the panel gained the letterhead picture from Drive.)
 */
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { NumberInput, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import type { Settings } from '@/lib/types';
import { t } from '@/strings';
import { SaveBar } from '../shared';

const s = t.letterhead;
const LIMITS = { top_mm: 150, bottom_mm: 100, left_mm: 50, right_mm: 50 } as const;
type Key = keyof typeof LIMITS;
const DEFAULTS: Record<Key, number> = { top_mm: 45, bottom_mm: 25, left_mm: 15, right_mm: 15 };

export function PrePrintedMargins({ settings }: { settings: Settings }) {
  const qc = useQueryClient();
  const toast = useToast();
  const start = { ...DEFAULTS, ...settings.letterhead_print };
  const [f, setF] = useState<Record<Key, string>>({ top_mm: String(start.top_mm), bottom_mm: String(start.bottom_mm), left_mm: String(start.left_mm), right_mm: String(start.right_mm) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fatal, setFatal] = useState<unknown>(null);

  const num = (k: Key) => (/^\d+$/.test(f[k]) ? Number(f[k]) : NaN);
  const v = { top: num('top_mm'), bottom: num('bottom_mm'), left: num('left_mm'), right: num('right_mm') };
  const ok = Object.values(v).every((n) => Number.isFinite(n));
  const w = ok ? 210 - v.left - v.right : 0;
  const h = ok ? 297 - v.top - v.bottom : 0;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e: Record<string, string> = {};
    (Object.keys(LIMITS) as Key[]).forEach((k) => { const n = num(k); if (!Number.isFinite(n) || n > LIMITS[k]) e[k] = s.whole(LIMITS[k]); });
    if (!e.top_mm && !e.bottom_mm && h < 100) e.bottom_mm = s.tooTall;
    if (!e.left_mm && !e.right_mm && w < 100) e.right_mm = s.tooWide;
    setErrors(e);
    if (Object.keys(e).length || busy) return;
    setBusy(true); setFatal(null);
    try {
      const saved = await api.put<Settings>('/settings/letterhead-print', { top_mm: v.top, bottom_mm: v.bottom, left_mm: v.left, right_mm: v.right });
      qc.setQueryData(['settings'], saved);
      await qc.invalidateQueries({ queryKey: ['settings'] });
      toast(s.saved);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields); else setFatal(err);
    } finally { setBusy(false); }
  };

  // the sketch: 1 mm = 0.8 px (A4 = 168 x 238 px)
  const k = 0.8;
  const field = (key: Key, label: string) => <NumberInput label={label} decimals={0} value={f[key]} onChange={(x) => setF({ ...f, [key]: x })} error={errors[key]} />;
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <p className="text-sm text-fg-secondary">{s.help}</p>
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div className="grid content-start gap-3 sm:grid-cols-2">
          {field('top_mm', s.top)}
          {field('bottom_mm', s.bottom)}
          {field('left_mm', s.left)}
          {field('right_mm', s.right)}
          <p className="text-xs text-fg-muted sm:col-span-2">{s.tip}</p>
        </div>
        <figure className="mx-auto">
          <div aria-hidden className="relative rounded-sm border border-line-strong bg-surface shadow-sm" style={{ width: 210 * k, height: 297 * k }}>
            {ok && <>
              <div className="absolute inset-x-0 top-0 flex items-center justify-center bg-surface-muted text-[10px] font-semibold text-fg-muted" style={{ height: v.top * k }}>{v.top >= 12 ? s.sketchHeader : ''}</div>
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-surface-muted text-[10px] font-semibold text-fg-muted" style={{ height: v.bottom * k }}>{v.bottom >= 12 ? s.sketchFooter : ''}</div>
              {w > 0 && h > 0 && <div className="absolute flex items-center justify-center border border-dashed border-line-strong p-1 text-center text-[10px] text-fg-secondary" style={{ top: v.top * k, left: v.left * k, width: w * k, height: h * k }}>{s.sketchArea(w, h)}</div>}
            </>}
          </div>
          <figcaption className="mt-1 text-center text-xs text-fg-muted">{s.sketch}</figcaption>
        </figure>
      </div>
      <SaveBar busy={busy} fatal={fatal} label={s.save} />
    </form>
  );
}
