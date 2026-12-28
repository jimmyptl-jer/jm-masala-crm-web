/**
 * The step strip of a record page, in the PI deal page's style (owner, 28 Dec 2026: "a similar UI for our whole order processing flow"):
 * desktop a row of boxes (paprika = done with a tick and its date, harvest = the next to happen, red = where it ended, grey = not yet);
 * phones a thin bar per step and "Step n of m: <step>, <date>". Used by the quotation (QuoteSteps), the inquiry, the sample and the buyer
 * pages. Display only: the steps come worked out (the API for quotes and inquiries; the record's own status otherwise).
 * Clickable steps (owner, 28 Dec 2026: "make them clickable ... list all the quote ids ... quote to PI directly"): `links` gives a step its
 * records. A step with one record opens it when clicked; a step with several lists them in its box, each opening its record. On phones
 * the records of every step are listed under the bar.
 */
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui';
import { date } from '@/lib/format';
import { t } from '@/strings';

export interface Step { key: string; state: 'done' | 'now' | 'next' | 'stopped'; at: string | null }
/** A record a step opens: its label (a quote or PI number) and its page. */
export interface StepLink { label: string; to: string }

const st = t.quoteDetail.steps;

/**
 * @param props.steps - in order. @param props.labels - the name of each step key (extra keys are ignored).
 * @param props.label - the strip's accessible name. @param props.links - the records of a step, by step key.
 */
export function StepStrip({ steps, labels, label, links = {} }: { steps?: Step[]; labels: Record<string, unknown>; label: string; links?: Partial<Record<string, StepLink[]>> }) {
  if (!steps || steps.length === 0) return null;
  const name = (k: string) => (typeof labels[k] === 'string' ? labels[k] as string : k);
  const cols = { gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` };
  const i = steps.findIndex((s) => s.state === 'now' || s.state === 'stopped');
  const current = i === -1 ? steps[steps.length - 1]! : steps[i]!;
  const currentNo = steps.indexOf(current) + 1;
  const tone = (s: Step) => s.state === 'done' ? 'bg-paprika text-onpaprika'
    : s.state === 'now' ? 'bg-harvest-100 text-harvest-700 ring-[1.5px] ring-inset ring-harvest'
      : s.state === 'stopped' ? 'bg-danger-bg text-danger-ink ring-[1.5px] ring-inset ring-danger'
        : 'bg-surface-muted text-ink-muted';
  const box = 'flex min-h-12 flex-col items-center justify-center rounded-md px-1 py-1.5 leading-tight';
  const head = (s: Step) => <>
    <span className="inline-flex items-center gap-1">
      <span className="break-words">{name(s.key)}</span>{s.state === 'done' && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
    </span>
    {s.at && <span className="mt-0.5 text-[11px] font-normal opacity-90">{date(s.at)}</span>}
    <span className="sr-only"> ({st[s.state]})</span>
  </>;
  const withLinks = steps.filter((s) => (links[s.key]?.length ?? 0) > 0);
  return (
    <>
      <ol aria-label={label} className="hidden gap-1.5 text-center text-[12.5px] font-semibold md:grid" style={cols}>
        {steps.map((s) => {
          const recs = links[s.key] ?? [];
          if (recs.length === 1) {
            return (
              <li key={s.key} className="flex">
                <Link to={recs[0]!.to} title={recs[0]!.label} className={clsx(box, tone(s), 'w-full hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paprika')}>
                  {head(s)}<span className="mt-0.5 max-w-full truncate text-[11px] font-bold underline underline-offset-2">{recs[0]!.label}</span>
                </Link>
              </li>
            );
          }
          return (
            <li key={s.key} className={clsx(box, tone(s))}>
              {head(s)}
              {recs.length > 1 && (
                <span className="mt-1 flex max-w-full flex-col items-center gap-0.5">
                  {recs.map((r) => <Link key={r.to} to={r.to} className="max-w-full truncate text-[11px] font-bold underline underline-offset-2 hover:opacity-80">{r.label}</Link>)}
                </span>
              )}
            </li>
          );
        })}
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
        {withLinks.length > 0 && (
          <ul className="mt-2 space-y-1 border-t border-line-soft pt-2 text-sm">
            {withLinks.map((s) => (
              <li key={s.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-ink-muted">{name(s.key)}:</span>
                {links[s.key]!.map((r) => <Link key={r.to} to={r.to} className="inline-block py-1 font-semibold text-paprika underline underline-offset-2">{r.label}</Link>)}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
