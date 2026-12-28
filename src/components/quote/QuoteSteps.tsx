/**
 * The quote's progress strip, inquiry to PI (owner, 28 Dec 2026: "track all the steps in the middle till the PI", like the deal page's
 * Quote → PI → Payment → Shipped → Closed strip in pages/OrderDetail.tsx, and drawn the same way). The steps come from the API
 * (`QuoteDetail.progress`, worked out in the API's services/quote-progress.ts from what the quote records); nothing is decided here.
 * Done = paprika with a tick, now (the next step to happen) = harvest ring, next = muted, stopped (Lost / Expired) = danger.
 * md and up: one box per step with its date under the name. Phone: a thin bar per step, then "Step n of m: <step>" and its date.
 * Renders nothing when the API sent no steps (an older API, sample data).
 * Also exports `QuoteStepChip`, the short form for a list row ("Step 5 of 9 · Viewed").
 */
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Card } from '@/components/ui';
import { date } from '@/lib/format';
import type { QuoteStep, QuoteStepKey } from '@/lib/types';
import { t } from '@/strings';

const s = t.quoteDetail.steps;

/** @param props.steps — QuoteDetail.progress, in order. */
export function QuoteSteps({ steps }: { steps?: QuoteStep[] }) {
  if (!steps || steps.length === 0) return null;
  const cols = { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` };
  const at = Math.max(0, steps.findIndex((st) => st.state === 'now' || st.state === 'stopped'));
  const current = steps.some((st) => st.state === 'now' || st.state === 'stopped') ? steps[at]! : steps[steps.length - 1]!;
  const currentNo = steps.indexOf(current) + 1;
  return (
    <>
      <ol aria-label={s.label} className="hidden gap-1.5 text-center text-[12.5px] font-semibold md:grid" style={cols}>
        {steps.map((st) => (
          <li key={st.key} className={clsx('flex min-h-12 flex-col items-center justify-center rounded-md px-1 py-1.5 leading-tight',
            st.state === 'done' ? 'bg-paprika text-onpaprika'
              : st.state === 'now' ? 'bg-harvest-100 text-harvest-700 ring-[1.5px] ring-inset ring-harvest'
                : st.state === 'stopped' ? 'bg-danger-bg text-danger-ink ring-[1.5px] ring-inset ring-danger'
                  : 'bg-surface-muted text-ink-muted')}>
            <span className="inline-flex items-center gap-1">
              <span className="break-words">{s[st.key]}</span>{st.state === 'done' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            </span>
            {st.at && <span className="mt-0.5 text-[11px] font-normal opacity-90">{date(st.at)}</span>}
            <span className="sr-only"> ({s[st.state]})</span>
          </li>
        ))}
      </ol>
      <Card className="px-4 py-3.5 md:hidden">
        <ol aria-label={s.label} className="grid gap-1" style={cols}>
          {steps.map((st) => (
            <li key={st.key} className="min-w-0">
              <span className={clsx('block h-1.5 rounded-full',
                st.state === 'done' ? 'bg-paprika' : st.state === 'now' ? 'bg-harvest' : st.state === 'stopped' ? 'bg-danger' : 'bg-line')} aria-hidden />
              <span className="sr-only">{s[st.key]} ({s[st.state]})</span>
            </li>
          ))}
        </ol>
        <p className={clsx('mt-2 text-sm', current.state === 'stopped' ? 'text-danger-ink' : 'text-ink-secondary')} aria-hidden>
          {s.position(currentNo, steps.length)}: <span className="font-semibold">{s[current.key]}</span>{current.at ? `, ${date(current.at)}` : ''}
        </p>
      </Card>
    </>
  );
}

/** The short form for a list row: "Step 5 of 9 · Viewed". @param props.progress — QuoteListRow.progress; nothing when absent. */
export function QuoteStepChip({ progress, className }: { progress?: { now: QuoteStepKey; step: number; of: number }; className?: string }) {
  if (!progress) return null;
  const stopped = progress.now === 'lost' || progress.now === 'expired';
  return (
    <span className={clsx('text-xs', stopped ? 'text-danger-ink' : 'text-ink-muted', className)}>
      {s.position(progress.step, progress.of)} · <span className="font-semibold">{s[progress.now]}</span>
    </span>
  );
}
