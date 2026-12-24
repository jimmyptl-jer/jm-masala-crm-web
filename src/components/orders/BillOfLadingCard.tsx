/**
 * The Bill of Lading card of an export order (24 Dec 2026), beside Payments: the B/L number and date (the card's own, else those on the
 * export invoice's shipment details), the day the goods arrived, and the release of the ORIGINAL B/L to the buyer. The release is blocked
 * until the received payments cover every stage due before the documents go (the API works the block out and refuses with 409); under LC
 * terms nothing blocks. While blocked only an administrator can release, with a written reason (kept and audit-logged). Admin and accounts
 * record and release (canEdit); everyone else reads it; warehouse gets no amounts (`payment` absent). An administrator can undo a recorded
 * release with a written reason (the B/L number and date stay).
 * API: GET /orders/:id (`bill_of_lading`), PUT /orders/:id/bl, POST /orders/:id/bl/release, POST /orders/:id/bl/release/undo (admin).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Input, Sheet, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { date, dateTime, moneyShort } from '@/lib/format';
import type { BillOfLadingT } from '@/lib/paymentSchedule';
import { paymentSchedule as s } from '@/strings/paymentSchedule';
import { t } from '@/strings';

export function BillOfLadingCard({ orderId, bl, canEdit, isAdmin }: { orderId: string; bl: BillOfLadingT; canEdit: boolean; isAdmin: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoReason, setUndoReason] = useState('');
  const [f, setF] = useState({ bl_no: '', bl_date: '', arrived_on: '' });
  const [r, setR] = useState({ released_on: '', override_reason: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const done = (msg: string) => { void qc.invalidateQueries({ queryKey: ['orders'] }); toast(msg); setEditing(false); setReleasing(false); setUndoing(false); };
  const fail = (e: unknown) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); };
  const save = useMutation({
    mutationFn: () => api.put(`/orders/${orderId}/bl`, { bl_no: f.bl_no.trim() || null, bl_date: f.bl_date || null, arrived_on: f.arrived_on || null }),
    onSuccess: () => done(s.blSaved), onError: fail,
  });
  const release = useMutation({
    mutationFn: () => api.post(`/orders/${orderId}/bl/release`, { released_on: r.released_on || null, ...(bl.blocked ? { override_reason: r.override_reason.trim() || null } : {}) }),
    onSuccess: () => done(s.releasedDone), onError: fail,
  });
  const undo = useMutation({
    mutationFn: () => api.post(`/orders/${orderId}/bl/release/undo`, { reason: undoReason.trim() }),
    onSuccess: () => done(s.undoDone), onError: fail,
  });
  const pay = bl.payment ?? null;
  const cur = pay?.currency ?? bl.override?.currency ?? null;
  const open = (which: 'edit' | 'release' | 'undo') => {
    setError(null); setFields({});
    if (which === 'undo') { setUndoReason(''); setUndoing(true); }
    else if (which === 'edit') { setF({ bl_no: bl.bl_no ?? '', bl_date: bl.bl_date ?? '', arrived_on: bl.arrived_on ?? '' }); setEditing(true); }
    else { setR({ released_on: '', override_reason: '' }); setReleasing(true); }
  };
  const mayRelease = canEdit && !bl.released && !!bl.bl_no && (!bl.blocked || isAdmin);

  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="text-base font-bold text-ink">{s.blTitle}</h2>
      <p className="mt-0.5 text-xs text-ink-muted">{s.blIntro}</p>
      <dl className="mt-2 text-sm">
        {([[s.blNo, bl.bl_no], [s.blDate, bl.bl_date ? date(bl.bl_date) : null], [s.arrivedOn, bl.arrived_on ? date(bl.arrived_on) : null]] as [string, string | null][]).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-t border-line-soft py-[7px]"><dt className="shrink-0 text-ink-muted">{k}</dt><dd className="min-w-0 break-words text-right text-ink">{v ?? '—'}</dd></div>
        ))}
      </dl>
      {bl.source === 'export_invoice' && <p className="text-xs text-ink-muted">{s.fromExportInvoice}</p>}

      {bl.released ? (
        <div className="mt-2 rounded-lg bg-success-bg px-3 py-2 text-sm text-success-ink">
          <p className="font-semibold">{s.released(bl.released.on ? date(bl.released.on) : dateTime(bl.released.at), bl.released.by_name ?? '')}</p>
          {bl.override && <p className="mt-0.5 break-words text-xs">{s.overridden(bl.override.by_name, bl.override.outstanding ? moneyShort(bl.override.outstanding, cur) : '—', bl.override.reason)}</p>}
          {isAdmin && <Button variant="secondary" className="mt-2" onClick={() => open('undo')}>{s.undoButton}</Button>}
        </div>
      ) : bl.lc ? (
        <p className="mt-2 rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink-secondary">{s.lc}</p>
      ) : bl.blocked ? (
        <div className="mt-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          <p className="font-semibold">{s.blocked}</p>
          {pay && <>
            <p className="mt-0.5 tabular-nums">{s.required(moneyShort(pay.required, cur))} · {s.receivedLine(moneyShort(pay.received, cur))}</p>
            <p className="font-semibold tabular-nums">{s.outstanding(moneyShort(pay.outstanding, cur))}</p>
            {pay.pending.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{pay.pending.map((p, i) => <li key={i} className="break-words">{s.pendingStage(p.label, moneyShort(p.outstanding, cur))}</li>)}</ul>}
          </>}
        </div>
      ) : (
        <p className="mt-2 rounded-lg bg-success-bg px-3 py-2 text-sm font-semibold text-success-ink">{s.clear}</p>
      )}

      {canEdit && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => open('edit')}>{s.editBl}</Button>
          {!bl.released && <Button variant={bl.blocked ? 'danger' : 'primary'} disabled={!mayRelease} onClick={() => open('release')}>{bl.blocked ? s.overrideButton : s.release}</Button>}
        </div>
      )}
      {canEdit && !bl.released && !bl.bl_no && <p className="mt-1 text-xs text-ink-muted">{s.needBlNo}</p>}
      {canEdit && !bl.released && bl.blocked && !isAdmin && <p className="mt-1 text-xs text-ink-muted">{s.blockedNoAdmin}</p>}

      <Sheet open={editing} onClose={() => setEditing(false)} title={s.editBl}
        footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.saveBl}</Button>}>
        <div className="space-y-3">
          <Input label={s.blNo} maxLength={60} value={f.bl_no} error={fields.bl_no} onChange={(e) => setF({ ...f, bl_no: e.target.value })} />
          <Input label={s.blDate} type="date" value={f.bl_date} error={fields.bl_date} onChange={(e) => setF({ ...f, bl_date: e.target.value })} />
          <Input label={s.arrivedOn} type="date" hint={s.arrivedHint} value={f.arrived_on} error={fields.arrived_on} onChange={(e) => setF({ ...f, arrived_on: e.target.value })} />
          {error && <p role="alert" className="text-sm font-bold text-danger-ink">{error}</p>}
        </div>
      </Sheet>

      <Sheet open={releasing} onClose={() => setReleasing(false)} title={bl.blocked ? s.overrideTitle : s.releaseTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setReleasing(false)}>{t.common.cancel}</Button>
          <Button variant={bl.blocked ? 'danger' : 'primary'} className="flex-[2]" loading={release.isPending} onClick={() => { setError(null); setFields({}); release.mutate(); }}>{bl.blocked ? s.overrideButton : s.release}</Button></div>}>
        <div className="space-y-3">
          <p className="text-base text-ink-secondary">{bl.blocked ? s.overrideText(pay ? moneyShort(pay.outstanding, cur) : '—') : s.releaseText(bl.bl_no ?? '')}</p>
          <Input label={s.releasedOn} type="date" value={r.released_on} error={fields.released_on} onChange={(e) => setR({ ...r, released_on: e.target.value })} />
          {bl.blocked && <Textarea label={s.overrideReason} hint={s.overrideReasonHint} rows={3} maxLength={300} value={r.override_reason} error={fields.override_reason} onChange={(e) => setR({ ...r, override_reason: e.target.value })} />}
          {error && <p role="alert" className="text-sm font-bold text-danger-ink">{error}</p>}
        </div>
      </Sheet>

      <Sheet open={undoing} onClose={() => setUndoing(false)} title={s.undoTitle}
        footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setUndoing(false)}>{t.common.cancel}</Button>
          <Button variant="danger" className="flex-[2]" loading={undo.isPending} disabled={undoReason.trim().length < 5} onClick={() => { setError(null); setFields({}); undo.mutate(); }}>{s.undoConfirm}</Button></div>}>
        <div className="space-y-3">
          <p className="text-base text-ink-secondary">{s.undoText(bl.bl_no ?? '')}</p>
          <Textarea label={s.undoReason} hint={s.undoReasonHint} rows={3} maxLength={300} value={undoReason} error={fields.reason} onChange={(e) => setUndoReason(e.target.value)} />
          {error && <p role="alert" className="text-sm font-bold text-danger-ink">{error}</p>}
        </div>
      </Sheet>
    </Card>
  );
}
