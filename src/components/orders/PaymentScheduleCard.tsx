/**
 * The PI's payment schedule on the deal page (24 Dec 2026), beside Payments: each stage with its percentage and amount, what is received
 * of it (payments seen in the bank, oldest first), its due date once the trigger is known, and its status (Paid, Part paid, Due, Overdue).
 * A PI with no saved schedule shows the one read from its payment terms, marked so; the API never marks those stages Overdue (a
 * stage past its date stays Due), so only a saved schedule shows the red Overdue. Every figure, date and status comes from the API
 * (GET /orders/:id `payment_schedule`); the roles that see money only (warehouse never gets it).
 */
import { Card, StatusChip, type StatusTone } from '@/components/ui';
import { date, moneyShort } from '@/lib/format';
import type { ScheduleView, StageStatus } from '@/lib/paymentSchedule';
import { paymentSchedule as s } from '@/strings/paymentSchedule';

const TONE: Record<StageStatus, StatusTone> = { paid: 'paid', part_paid: 'partPaid', due: 'waiting', overdue: 'overdue' };

export function PaymentScheduleCard({ schedule }: { schedule: ScheduleView }) {
  const cur = schedule.currency;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="text-base font-bold text-ink">{s.cardTitle}</h2>
      {!schedule.saved && <p className="mt-0.5 text-xs text-ink-muted">{s.cardFromTerms}</p>}
      <p className="mt-1 text-sm text-ink-muted">{s.received(moneyShort(schedule.received, cur))}</p>
      <ol className="mt-2 divide-y divide-line-soft">
        {schedule.stages.map((st, i) => (
          <li key={i} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0 break-words font-bold text-ink">{st.label}</span>
              <StatusChip tone={TONE[st.status]}>{s.status[st.status]}</StatusChip>
            </div>
            <div className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-[13px] text-ink-secondary">
              <span className="tabular-nums">{s.stageLine(st.pct, moneyShort(st.amount, cur))}</span>
              <span className="break-words">{st.due_text}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap justify-between gap-x-3 text-xs text-ink-muted">
              <span className="tabular-nums">{st.status === 'paid' ? s.paidOf(moneyShort(st.paid, cur)) : Number(st.paid) > 0 ? `${s.paidOf(moneyShort(st.paid, cur))} · ${s.stillDue(moneyShort(st.outstanding, cur))}` : s.stillDue(moneyShort(st.outstanding, cur))}</span>
              <span className={st.status === 'overdue' ? 'font-bold text-danger-ink' : undefined}>{st.due_on ? s.dueOn(date(st.due_on)) : s.dueUnknown}</span>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}
