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
import type { QuoteStep, QuoteStepKey } from '@/lib/types';
import { t } from '@/strings';
import { StepStrip, type StepLink } from '@/components/record/StepStrip';

const s = t.quoteDetail.steps;

/** @param props.steps — QuoteDetail.progress, in order (drawn by the shared StepStrip, components/record/StepStrip.tsx). */
export function QuoteSteps({ steps, links }: { steps?: QuoteStep[]; links?: Partial<Record<QuoteStepKey, StepLink[]>> }) {
  return <StepStrip steps={steps} labels={s} label={s.label} links={links} />;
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
