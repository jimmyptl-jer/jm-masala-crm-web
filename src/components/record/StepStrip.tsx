/**
 * The step strip of a record page, in the PI deal page's style (owner, 28 Dec 2026: "a similar UI for our whole order processing flow"):
 * desktop a row of boxes (paprika = done with a tick and its date, harvest = the next to happen, red = where it ended, grey = not yet);
 * phones a thin bar per step and "Step n of m: <step>, <date>". Used by the quotation (QuoteSteps), the inquiry and the sample pages.
 * Display only: the steps come worked out (the API for quotes and inquiries; the sample's own status for samples).
 */
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Card } from '@/components/ui';
import { date } from '@/lib/format';
import { t } from '@/strings';

export interface Step { key: string; state: 'done' | 'now' | 'next' | 'stopped'; at: string | null }

const st = t.quoteDetail.steps;

/**
 * @param props.steps - in order. @param props.labels - the name of each step key. @param props.label - the strip's accessible name.
 */
export function StepStrip({ steps, labels, label }: { steps?: Step[]; labels: Record<string, unknown>; label: string }) {
  const name = (k: string) => (typeof labels[k] === 'string' ? labels[k] as string : k);
  if (!steps || steps.length === 0) return null;
  const cols = { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` };
  const i = steps.findIndex((s) => s.state === 'now' || s.state === 'stopped');
  const current = i === -1 ? steps[steps.length - 1]! : steps[i]!;
  const currentNo = steps.indexOf(current) + 1;
  return (
    <>
      <ol aria-label={label} className="hidden gap-1.5 text-center text-[12.5px] font-semibold md:grid" style={cols}>
        {steps.map((s) => (
          <li key={s.key} className={clsx('flex min-h-12 flex-col items-center justify-center rounded-md px-1 py-1.5 leading-tight',
            s.state === 'done' ? 'bg-paprika text-onpaprika'
              : s.state === 'now' ? 'bg-harvest-100 text-harvest-700 ring-[1.5px] ring-inset ring-harvest'
                : s.state === 'stopped' ? 'bg-danger-bg text-danger-ink ring-[1.5px] ring-inset ring-danger'
                  : 'bg-surface-muted text-ink-muted')}>
            <span className="inline-flex items-center gap-1">
              <span className="break-words">{name(s.key)}</span>{s.state === 'done' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            </span>
            {s.at && <span className="mt-0.5 text-[11px] font-normal opacity-90">{date(s.at)}</span>}
            <span className="sr-only"> ({st[s.state]})</span>
          </li>
        ))}
      </ol>
      <Card className="px-4 py-3.5 md:hidden">
        <ol aria-label={label} className="grid gap-1" style={cols}>
          {steps.map((s) => (
            <li key={s.key} className="min-w-0">
              <span className={clsx('block h-1.5 rounded-full',
                s.state === 'done' ? 'bg-paprika' : s.state === 'now' ? 'bg-harvest' : s.state === 'stopped' ? 'bg-danger' : 'bg-line')} aria-hidden />
              <span className="sr-only">{name(s.key)} ({st[s.state]})</span>
            </li>
          ))}
        </ol>
        <p className={clsx('mt-2 text-sm', current.state === 'stopped' ? 'text-danger-ink' : 'text-ink-secondary')} aria-hidden>
          {st.position(currentNo, steps.length)}: <span className="font-semibold">{name(current.key)}</span>{current.at ? `, ${date(current.at)}` : ''}
        </p>
      </Card>
    </>
  );
}
