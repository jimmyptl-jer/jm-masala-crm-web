/**
 * "Log a contact" / "Mark done" sheet for a buyer (the dashboard's chase list and the buyer page). Saves the contact with
 * POST /buyers/:id/activities; "done" also sets the buyer's next follow-up (PATCH /buyers/:id) and, when the row came from a quote's
 * follow-up, that quote's (PATCH /quotes/:id/followup).
 */
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Input, Select, Sheet, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { revealFirstError } from '@/lib/formFeedback';
import { addDays, todayIST } from '@/lib/format';
import type { ActivityKind, Buyer } from '@/lib/types';
import { t } from '@/strings';

const c = t.today;
const KINDS: ActivityKind[] = ['call', 'whatsapp', 'email', 'meeting', 'note'];

/** Sheet used by both "Mark as done" and "+ Log contact": how you contacted them, what happened, and (done only) the next follow-up. */
export function ContactSheet({ mode, buyers, buyer, quoteId, onClose, onSaved }: { mode: 'done' | 'log'; buyers: Buyer[]; buyer?: Buyer; quoteId?: string; onClose: () => void; onSaved?: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [buyerId, setBuyerId] = useState(buyer?.id ?? '');
  const [kind, setKind] = useState<ActivityKind>('call');
  const [body, setBody] = useState('');
  const [next, setNext] = useState(addDays(todayIST(), 3));
  const [nextAction, setNextAction] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fatal, setFatal] = useState<unknown>(null);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!buyerId) e.buyer = c.buyerRequired;
    if (!body.trim()) e.body = c.outcomeRequired;
    setErrors(e);
    if (busy) return;
    if (Object.keys(e).length) { toast(t.common.fixFields, 'error'); revealFirstError(document.querySelector('[role="dialog"]')); return; }
    setBusy(true);
    setFatal(null);
    try {
      await api.post(`/buyers/${buyerId}/activities`, { kind, body: body.trim() });
      if (mode === 'done') {
        await api.patch(`/buyers/${buyerId}`, { next_followup: next || null, next_action: nextAction.trim() || null });
        // the row came from a quote's follow-up: move that date too, or the quote stays overdue (409 not_open = the quote is closed: nothing to move)
        if (quoteId) await api.patch(`/quotes/${quoteId}/followup`, { next_followup: next || null }).catch((err) => { if (!(err instanceof ApiError && err.code === 'not_open')) throw err; });
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['buyers'] }), qc.invalidateQueries({ queryKey: ['buyer'] }), qc.invalidateQueries({ queryKey: ['quotes'] }), qc.invalidateQueries({ queryKey: ['quote'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);
      toast(c.savedToast);
      onSaved?.(buyerId);
      onClose();
    } catch (err) {
      setFatal(err);
      toast(errorMessage(err) || c.saveFailed, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={mode === 'done' ? c.doneTitle : c.logTitle}>
      <form className="space-y-3" noValidate onSubmit={(ev) => { ev.preventDefault(); void submit(); }}>
        <p className="text-sm text-ink-muted">{mode === 'done' && buyer ? c.doneSubtitle(buyer.company_name) : c.logSubtitle}</p>
        {!buyer && (
          <Select label={c.buyer} value={buyerId} onChange={(e) => setBuyerId(e.target.value)} error={errors.buyer}>
            <option value="">{c.chooseBuyer}</option>
            {buyers.map((b) => <option key={b.id} value={b.id}>{b.company_name}</option>)}
          </Select>
        )}
        <Select label={c.kind} value={kind} onChange={(e) => setKind(e.target.value as ActivityKind)}>
          {KINDS.map((k) => <option key={k} value={k}>{t.common.activityKind[k]}</option>)}
        </Select>
        <Textarea label={c.outcome} placeholder={c.outcomePlaceholder} value={body} onChange={(e) => setBody(e.target.value)} error={errors.body} />
        {mode === 'done' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label={c.nextDate} value={next} min={todayIST()} onChange={(e) => setNext(e.target.value)} />
            <Input label={c.nextAction} optional placeholder={c.nextActionPlaceholder} value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
          </div>
        )}
        {fatal !== null && <ErrorNote error={fatal} />}
        <div className="flex gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>{c.cancel}</Button>
          <Button type="submit" className="flex-1" loading={busy}>{busy ? c.saving : c.save}</Button>
        </div>
      </form>
    </Sheet>
  );
}
