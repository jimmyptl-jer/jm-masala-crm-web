/**
 * Shared UI building blocks used by every screen: Button, form fields (Field, Input, NumberInput, Textarea,
 * Select), Segmented toggle, Card, StatusBadge, StatusChip, Chip, SampleMarker, StatTile / StatGrid, TableWrap, the state
 * components (Spinner / LoadingState, EmptyState, ErrorNote / ErrorState), PageHeader, Sheet (modal), ConfirmDialog and the toast
 * system (ToastProvider/useToast). Other screens use these instead of styling their own.
 * Look: design system v4 "Paprika" (DESIGN_SYSTEM.md): white cards with a 1 px warm border and 12 px radius, paprika for the
 * main action, Lato. Mobile first: every control is at least 44 px tall (owner's UI rules), rows of buttons wrap.
 * Pure presentation: no API calls. It only imports ApiError (lib/api.ts) so errorMessage() can read an API
 * error's message, and the strings in strings.ts. Colours and sizes come from tailwind.config.js and
 * index.css.
 * Forms in this app show validation text by passing `error` to these fields (taken from ApiError.fields or
 * local checks).
 */

import clsx from 'clsx';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link } from 'react-router-dom';
import { t } from '@/strings';
import { shell } from '@/strings/shell';
import type { QuoteDisplayStatus, QuoteStatus } from '@/lib/types';
import { ApiError } from '@/lib/api';

// ---- Button -----------------------------------------------------------------------------------
// The five button looks (canvas: filled paprika for the main action, paprika outline for the others). primary = main action
// (one per area), gold = the same paprika (old name), secondary = paprika outline, ghost = text-only, danger = destructive
// (danger-red outline).
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold';
// Tailwind classes per variant, including hover/active/disabled colours (tokens in tailwind.config.js).
const VARIANTS: Record<Variant, string> = {
  primary: 'border border-paprika bg-paprika text-white hover:border-paprika-700 hover:bg-paprika-700 active:bg-paprika-800 disabled:border-paprika-300 disabled:bg-paprika-300',
  gold: 'border border-paprika bg-paprika text-white hover:border-paprika-700 hover:bg-paprika-700 active:bg-paprika-800 disabled:border-paprika-300 disabled:bg-paprika-300',
  secondary: 'border border-paprika bg-surface text-paprika hover:bg-paprika-50 active:bg-paprika-100 disabled:border-line-strong disabled:text-ink-placeholder disabled:hover:bg-surface',
  ghost: 'text-ink-secondary hover:bg-surface-hover hover:text-ink disabled:text-ink-placeholder',
  danger: 'border border-danger bg-surface text-danger-ink hover:bg-danger-bg active:bg-danger-bg disabled:opacity-50',
};

/**
 * Standard button used on every screen: at least 44 px tall and wide, 8 px radius, bold 15 px (14 px from md up) text.
 * @param props.variant — 'primary' (default) | 'gold' | 'secondary' | 'ghost' | 'danger'.
 * @param props.loading — shows a spinner and DISABLES the button; screens pass it while a request is
 *   running so it cannot be double-clicked.
 * @param props.disabled — also disables it. All other button attributes (onClick, type, aria-label,
 *   className...) are passed through.
 * Gotcha: type defaults to "button" so a Button inside a <form> does NOT submit it; pass type="submit" for
 * the Save button (the {...rest} spread comes after the default, so it overrides it).
 */
export function Button({ variant = 'primary', loading, className, children, disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={clsx('inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-[15px] font-bold leading-tight transition-colors disabled:cursor-not-allowed md:text-[14px]', VARIANTS[variant], className)}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

// ---- Form fields ------------------------------------------------------------------------------
// Shared Tailwind classes for text inputs, selects and textareas: full width, at least 44 px tall, white with the warm input border,
// paprika focus ring, light grey when disabled. The border colour (normal / error) is added by each component.
const fieldBase = 'w-full min-w-0 min-h-11 rounded-lg border bg-surface px-3 py-2 text-[15px] md:text-sm text-fg placeholder:text-fg-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20 disabled:bg-surface-muted disabled:text-fg-muted';
// Border colour of a field: danger when it has an error, the input border otherwise.
const fieldBorder = (error?: string) => (error ? 'border-danger' : 'border-line-input hover:border-ink-placeholder');

/**
 * Label + control + hint/error wrapper that every form control is built on.
 * @param props.label — visible label text, linked to the control with a generated id (useId) so clicking
 *   the label focuses it and screen readers announce it.
 * @param props.error — red message under the control (role="alert"); replaces the hint while present.
 * @param props.hint — small grey help text under the control.
 * @param props.optional — appends "(optional)" to the label.
 * @param props.children — render function that receives the generated id and must return the control:
 *   <Field ...>{(id) => <input id={id} />}</Field>.
 * @param props.className — class for the outer wrapper.
 */
export function Field({ label, error, hint, optional, children, className }:
  { label: string; error?: string; hint?: string; optional?: boolean; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[12.5px] font-bold leading-[18px] text-ink-muted">
        {label}
        {optional && <span className="ml-1 font-normal text-fg-muted">({t.common.optional})</span>}
      </label>
      {children(id)}
      {hint && !error && <p className="mt-1 text-xs leading-snug text-fg-muted">{hint}</p>}
      {error && <p role="alert" className="mt-1 text-xs font-bold leading-snug text-danger-ink">{error}</p>}
    </div>
  );
}

// Props shared by Input, NumberInput, Textarea and Select (wrapperClassName styles the outer Field,
// className the control itself).
type FieldProps = { label: string; error?: string; hint?: string; optional?: boolean; wrapperClassName?: string };

/**
 * Labelled single-line text input (Field + <input>). Passes every normal input attribute through (type,
 * inputMode, autoComplete, maxLength...). With `error` it gets a red border and aria-invalid.
 * @param props.label / error / hint / optional — see Field. @param props.wrapperClassName — class for the
 *   outer wrapper.
 */
export function Input({ label, error, hint, optional, wrapperClassName, className, ...rest }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClassName}>
      {(id) => <input id={id} className={clsx(fieldBase, fieldBorder(error), className)} aria-invalid={!!error} {...rest} />}
    </Field>
  );
}

/**
 * Labelled input for decimal numbers. Shows the numeric keypad on phones (inputMode="decimal") and keeps
 * the value as a TEXT string (so '12.50' never becomes a float; the API does the maths).
 * @param props.value — current text, e.g. '12.5' or ''.
 * @param props.onChange — receives the new text, only when it is a valid partial number: digits with at
 *   most `decimals` decimal places. A comma is converted to a dot first (some phone keyboards), and
 *   keystrokes that would make the text invalid are simply ignored. (With decimals = 0 a trailing '.' is
 *   still accepted while typing.)
 * @param props.decimals — maximum decimal places, default 2 (use 0 for whole numbers such as days, 3 for
 *   quantities).
 * Other props as Input. The number is right-aligned with tabular digits.
 */
export function NumberInput({ label, error, hint, optional, wrapperClassName, className, value, onChange, decimals = 2, ...rest }:
  FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void; decimals?: number }) {
  const re = new RegExp(`^\\d*(\\.\\d{0,${decimals}})?$`);
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClassName}>
      {(id) => (
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => { const v = e.target.value.replace(',', '.'); if (re.test(v)) onChange(v); }}
          className={clsx(fieldBase, 'text-right tabular-nums', fieldBorder(error), className)}
          aria-invalid={!!error}
          {...rest}
        />
      )}
    </Field>
  );
}

/** Labelled multi-line text box (Field + <textarea>), 3 rows unless `rows` is passed. Props as Input. */
export function Textarea({ label, error, hint, optional, wrapperClassName, className, ...rest }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClassName}>
      {(id) => <textarea id={id} rows={3} className={clsx(fieldBase, fieldBorder(error), className)} aria-invalid={!!error} {...rest} />}
    </Field>
  );
}

/**
 * Labelled native dropdown (Field + <select>); the <option> elements are passed as children. Props as
 * Input.
 */
export function Select({ label, error, hint, optional, wrapperClassName, className, children, ...rest }: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} error={error} hint={hint} optional={optional} className={wrapperClassName}>
      {(id) => <select id={id} className={clsx(fieldBase, 'pr-8', fieldBorder(error), className)} aria-invalid={!!error} {...rest}>{children}</select>}
    </Field>
  );
}

/**
 * Big radio-style toggle with 2-3 options, used for Export / Domestic, type filters and the import entity.
 * Rendered as a radiogroup of buttons (aria-checked) so it works with a thumb and a screen reader.
 * @param props.value — the selected option's value.
 * @param props.onChange — called with the clicked option's value.
 * @param props.options — [{ value, label }] in display order.
 * @param props.label — optional heading above the toggle (also its aria-label).
 * @param props.disabled — greys out all options (e.g. while a request runs, or the buyer type is locked).
 */
export function Segmented<T extends string>({ value, onChange, options, label, disabled }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string; disabled?: boolean }) {
  return (
    <div>
      {label && <div className="mb-1 text-[12.5px] font-bold text-ink-muted">{label}</div>}
      <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-[10px] border border-line bg-surface-muted p-1">
        {options.map((o) => (
          <button
            key={o.value} type="button" role="radio" aria-checked={value === o.value} disabled={disabled}
            onClick={() => onChange(o.value)}
            className={clsx('min-h-11 min-w-0 rounded-lg px-2 py-1.5 text-sm font-bold leading-tight transition-colors disabled:opacity-60', value === o.value ? 'bg-surface text-paprika ring-1 ring-paprika-200' : 'text-ink-secondary hover:bg-surface-hover')}
          >{o.label}</button>
        ))}
      </div>
    </div>
  );
}

// ---- Misc display -----------------------------------------------------------------------------
/**
 * White rounded panel with a thin warm border, flat (the `.card` class from index.css). Wraps sections on
 * most screens. Padding is up to the caller (canvas: 18-20 px on desktop, 14-16 px on a phone).
 */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('card', className)}>{children}</div>;
}

// Badge colours per quote status: grey draft, blue sent, gold negotiating, green won, red lost, grey
// expired.
const STATUS_STYLE: Record<QuoteStatus, string> = {
  draft: 'bg-surface-muted text-fg-secondary',
  sent: 'bg-info-bg text-info-ink',
  negotiating: 'bg-warning-bg text-warning-ink',
  won: 'bg-success-bg text-success-ink',
  lost: 'bg-danger-bg text-danger-ink',
  expired: 'bg-surface-muted text-fg-muted',
};
/**
 * Small tinted label showing a quote status in words (labels come from t.common.status). Used in quote
 * lists, the buyer's quote list and quote detail. Canvas look: 6 px radius, 11.5 px bold, never wraps.
 * @param props.status — 'draft' | 'sent' | 'negotiating' | 'won' | 'lost' | 'expired'.
 */
export function StatusBadge({ status, display }: { status: QuoteStatus; display?: QuoteDisplayStatus | null }) {
  // the status as shown (API `display_status`, owner 23 Dec 2026) when given, else the stored status
  const shown = display ?? null;
  return <span className={clsx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-[3px] text-[11.5px] font-bold leading-4', shown ? DISPLAY_STYLE[shown] : STATUS_STYLE[status])}>{shown ? t.common.displayStatus[shown] : t.common.status[status]}</span>;
}
const DISPLAY_STYLE: Record<QuoteDisplayStatus, string> = {
  draft: STATUS_STYLE.draft, sent: STATUS_STYLE.sent, under_negotiation: STATUS_STYLE.negotiating, revised: STATUS_STYLE.negotiating,
  accepted: STATUS_STYLE.won, rejected: STATUS_STYLE.lost, expired: STATUS_STYLE.expired, converted_to_pi: 'bg-pi-bg text-pi-ink',
};

/** Tints a Chip can take: neutral grey, paprika, and the status tints. */
export type ChipTone = 'neutral' | 'paprika' | 'success' | 'warning' | 'danger' | 'info' | 'pi' | 'paid';
const CHIP_TONE: Record<ChipTone, string> = {
  neutral: 'bg-line-soft text-ink-secondary',
  paprika: 'bg-paprika-50 text-paprika',
  success: 'bg-success-bg text-success-ink',
  warning: 'bg-warning-bg text-warning-ink',
  danger: 'bg-danger-bg text-danger-ink',
  info: 'bg-info-bg text-info-ink',
  pi: 'bg-pi-bg text-pi-ink',
  paid: 'bg-paid-bg text-paid-ink',
};

/**
 * Small tinted label (status, type, filter count), the canvas "chip": 6 px radius, 11.5 px bold, one line.
 * @param props.tone — colour, default 'neutral'. @param props.caps — uppercase with letter spacing (the desktop "Needs you"
 *   labels: PAYMENT, REPLY ...). @param props.className — extra classes. @param props.children — the text.
 */
export function Chip({ tone = 'neutral', caps, className, children }: { tone?: ChipTone; caps?: boolean; className?: string; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center whitespace-nowrap rounded-md px-2 py-[3px] text-[11.5px] font-bold leading-4', caps && 'uppercase tracking-[0.06em]', CHIP_TONE[tone], className)}>{children}</span>;
}

/**
 * What a status means, which fixes its colour everywhere (owner's UI rules, 22 Dec 2026): done and paid green, waiting yellow,
 * part-paid orange, overdue and fraud red; info blue and neutral grey for the rest.
 */
export type StatusTone = 'done' | 'paid' | 'waiting' | 'partPaid' | 'overdue' | 'fraud' | 'info' | 'neutral';
const STATUS_TONE: Record<StatusTone, ChipTone> = {
  done: 'success', paid: 'success', waiting: 'warning', partPaid: 'pi', overdue: 'danger', fraud: 'danger', info: 'info', neutral: 'neutral',
};

/**
 * THE status label for every screen: a Chip whose colour comes from what the status means (`tone`), always with its text, so colour
 * is never the only signal. Use it for payment, order, dispatch, approval and similar states.
 * @param props.tone — 'done' | 'paid' | 'waiting' | 'partPaid' | 'overdue' | 'fraud' | 'info' | 'neutral'.
 * @param props.children — the words ("Paid", "Waiting for OK", "Part-paid", "Overdue 3 days", "Fraud check").
 * @param props.caps — uppercase (the desktop "Needs you" labels). @param props.className — extra classes.
 */
export function StatusChip({ tone, caps, className, children }: { tone: StatusTone; caps?: boolean; className?: string; children: ReactNode }) {
  return <Chip tone={STATUS_TONE[tone]} caps={caps} className={className}>{children}</Chip>;
}

/**
 * Small "Sample" marker for made-up data (demo workspace, sample rows), so it is never mistaken for real business data.
 * @param props.label — text, default "Sample". @param props.className — extra classes.
 */
export function SampleMarker({ label = shell.sample, className }: { label?: string; className?: string }) {
  return <span className={clsx('inline-flex items-center whitespace-nowrap rounded-md border border-dashed border-harvest-600 px-1.5 py-px text-[10.5px] font-bold uppercase leading-4 tracking-[0.06em] text-harvest-700', className)}>{label}</span>;
}

// ---- Stat tiles -------------------------------------------------------------------------------
/**
 * Row of stat tiles. Two per row on a phone (also at 360 px) and four from lg up; tiles in a row are the same height (grid
 * stretch). `long` puts one tile per row below 400 px, for tiles whose number or text is long (big money amounts, dates).
 * @param props.long — one per row on narrow phones. @param props.label — aria-label of the section. @param props.className — extra classes.
 */
export function StatGrid({ long, label, className, children }: { long?: boolean; label?: string; className?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={clsx('grid gap-3 lg:grid-cols-4 lg:gap-3.5', long ? 'grid-cols-1 min-[400px]:grid-cols-2' : 'grid-cols-2', className)}>
      {children}
    </section>
  );
}

// Colour of the stat number / its helper line.
const STAT_TONE = { default: 'text-ink', paprika: 'text-paprika', danger: 'text-danger-ink', gold: 'text-ink' } as const;

/**
 * One stat tile (canvas: label, big number, one helper line). Mobile rules (DESIGN_SYSTEM.md): the number stays on ONE line and
 * shrinks with the tile's width (CSS container units; 28 px max), the label and helper text WRAP (no ellipsis), the tile fills
 * the grid row so tiles in a row are the same height, and the icon is shown only from sm up so it never squeezes the text.
 * The whole tile is a link (`to`) or a button (`onClick`) when given.
 * @param props.label — small grey label. @param props.value — the number or short value ('—' while loading).
 * @param props.sub — helper line under the number. @param props.icon — optional lucide icon (from sm up).
 * @param props.tone — 'paprika' / 'danger' colour the number; 'gold' colours the helper line (something still to fill in).
 * @param props.to — route to open. @param props.onClick — action instead of a link. @param props.ariaLabel — accessible name for
 *   the link / button (defaults to "label: value"). @param props.className — extra classes.
 */
export function StatTile({ label, value, sub, icon, tone = 'default', to, onClick, ariaLabel, className }:
  { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: keyof typeof STAT_TONE; to?: string; onClick?: () => void; ariaLabel?: string; className?: string }) {
  // font size in % of the tile's inner width (cqi): a bold digit is about 0.6 em wide, so 155 / characters keeps the value on one
  // line; at most 16 (wide tiles reach the 28 px cap anyway)
  const chars = typeof value === 'string' || typeof value === 'number' ? String(value).length : 8;
  const fit = Math.min(16, 155 / Math.max(chars, 1)).toFixed(1);
  const body = (
    <>
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 break-words text-[12.5px] font-bold leading-snug text-ink-muted">{label}</p>
        {icon && <span className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg bg-paprika-50 text-paprika sm:grid [&>svg]:h-4 [&>svg]:w-4" aria-hidden>{icon}</span>}
      </div>
      <p className={clsx('mt-1 whitespace-nowrap text-xl font-black leading-tight tabular-nums sm:text-[28px] md:font-bold', STAT_TONE[tone])} style={{ fontSize: `clamp(15px, ${fit}cqi, 28px)` }}>{value}</p>
      {sub != null && sub !== '' && <p className={clsx('mt-0.5 break-words text-xs leading-snug sm:text-[12.5px]', tone === 'gold' ? 'text-harvest-600' : 'text-ink-muted')}>{sub}</p>}
    </>
  );
  const box = clsx('stat-tile flex h-full min-w-0 flex-col rounded-xl border border-line bg-surface px-3.5 py-3 text-left sm:px-[18px] sm:py-4', (to || onClick) && 'transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-paprika/40', className);
  const name = ariaLabel ?? (typeof value === 'string' || typeof value === 'number' ? `${label}: ${value}` : undefined);
  if (to) return <Link to={to} aria-label={name} className={box}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} aria-label={name} className={box}>{body}</button>;
  return <div className={box}>{body}</div>;
}

// ---- Tables -----------------------------------------------------------------------------------
/**
 * Frame for a table on any screen size: the table scrolls sideways INSIDE this box (never the page). Tables that should become
 * a stack of cards on a phone instead get the class `rt` (index.css + lib/responsiveTables.ts) and need no wrapper.
 * Canvas table look, for the caller's classes: header cells 12 px bold ink-muted over a 1.5 px `border-line-strong` rule, cells
 * 13.5 px with a `border-line-soft` divider, money right-aligned.
 * @param props.className — extra classes (e.g. a card look). @param props.label — accessible name of the scroll region.
 */
export function TableWrap({ className, label, children }: { className?: string; label?: string; children: ReactNode }) {
  return <div role={label ? 'region' : undefined} aria-label={label} tabIndex={label ? 0 : undefined} className={clsx('w-full max-w-full overflow-x-auto overscroll-x-contain', className)}>{children}</div>;
}

/**
 * Centred spinning loader with text, shown while a query or the auth check is loading (role="status" so it
 * is announced).
 * @param props.label — text beside the spinner, default "Loading".
 */
export function Spinner({ label = t.common.loading }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-10 text-ink-muted" role="status"><Loader2 className="h-5 w-5 animate-spin text-paprika" aria-hidden />{label}</div>;
}

/**
 * Loading state for a page or a card (the shared name for Spinner; use one of the two, not a page-made spinner).
 * @param props.label — text beside the spinner, default "Loading…". @param props.className — extra classes (e.g. a min height).
 */
export function LoadingState({ label, className }: { label?: string; className?: string }) {
  return <div className={className}><Spinner label={label} /></div>;
}

/**
 * Friendly "nothing here" block for empty lists.
 * @param props.title — the main sentence. @param props.children — optional smaller hint line below it.
 */
export function EmptyState({ title, children, icon, action }: { title: string; children?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center text-ink-muted">
      {icon && <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-paprika-50 text-paprika [&>svg]:h-5 [&>svg]:w-5" aria-hidden>{icon}</span>}
      <p className="break-words font-bold text-ink">{title}</p>
      {children && <div className="mt-2 break-words text-sm">{children}</div>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

/**
 * Turn any thrown value into text a user can read: ApiError and Error give their message, anything else
 * gives the generic "something went wrong". Used for toasts in mutation onError handlers.
 * @param e — whatever was caught.
 */
export function errorMessage(e: unknown): string {
  return e instanceof ApiError ? e.message : e instanceof Error ? e.message : t.common.somethingWrong;
}

/**
 * Red inline error box for a failed load or save (role="alert"), with an optional Retry link.
 * @param props.error — the thrown value; shown through errorMessage(). If it is falsy the generic "could
 *   not load, check your connection" text is shown instead.
 * @param props.onRetry — when given, a Retry button appears that calls it (screens pass query.refetch).
 */
export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-start gap-3 rounded-xl border border-danger-bg bg-danger-bg p-3 text-sm text-danger-ink">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 break-words">{error ? errorMessage(error) : t.common.loadFailed}</div>
      {onRetry && <button type="button" onClick={onRetry} className="tap -my-2 font-bold underline">{t.common.retry}</button>}
    </div>
  );
}

/**
 * Red error box with a heading and a Retry button: the shared error state for a page or card that failed to load.
 * @param props.error — the thrown value (shown through errorMessage(); falsy gives "could not load, check your connection").
 * @param props.onRetry — Retry action (screens pass query.refetch). @param props.title — heading, default "Could not load this".
 */
export function ErrorState({ error, onRetry, title = shell.errorTitle }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <div role="alert" className="rounded-xl border border-danger-bg bg-danger-bg p-4 text-danger-ink">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold">{title}</p>
          <p className="mt-1 break-words text-sm">{error ? errorMessage(error) : t.common.loadFailed}</p>
        </div>
      </div>
      {onRetry && <div className="mt-3 flex justify-end"><Button variant="danger" onClick={onRetry}>{t.common.retry}</Button></div>}
    </div>
  );
}

/**
 * Page title row (canvas): an optional small grey line ABOVE the title (`eyebrow`, e.g. the date), the heading (22 px on a phone,
 * 28 px from md up), an optional subtitle under it, and on the right the other buttons (`actions`) followed by the ONE main
 * action (`action`, top-right, e.g. "Approve & send" or "Print / PDF"). On a phone the buttons wrap below the title, right-aligned;
 * they never push the page sideways.
 * @param props.title — page heading (the page's <h1>). @param props.subtitle — small grey line under it.
 * @param props.eyebrow — small grey line above it. @param props.actions — secondary buttons.
 * @param props.action — the screen's single main action (usually a primary Button), always last / right-most.
 */
export function PageHeader({ title, subtitle, eyebrow, actions, action }: { title: string; subtitle?: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 flex-[1_1_16rem]">
        {eyebrow && <p className="text-[13px] text-ink-muted">{eyebrow}</p>}
        <h1 className={clsx('break-words text-[22px] font-black leading-tight tracking-[-0.01em] text-ink md:text-[28px] md:font-bold md:tracking-[-0.3px]', eyebrow && 'mt-1')}>{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-ink-muted">{subtitle}</p>}
      </div>
      {(actions || action) && <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">{actions}{action}</div>}
    </div>
  );
}

/** Elements a keyboard user can tab to. */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Focus handling for a modal dialog (Sheet, the buyer drawer): while `active`, focus moves into the panel (the panel itself, which needs
 * tabIndex={-1}), Tab and Shift+Tab stay inside it, and when it closes focus returns to the element that opened it.
 * @param panelRef — ref of the dialog panel. @param active — true while the dialog is open.
 */
export function useDialogFocus(panelRef: React.RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const panel = panelRef.current;
    if (!panel) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const here = document.activeElement;
      // another dialog opened on top of this one owns the keyboard
      if (here && !panel.contains(here) && here !== document.body) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === here);
      if (items.length === 0) { e.preventDefault(); panel.focus(); return; }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (here === first || here === panel || !panel.contains(here))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (here === last || !panel.contains(here))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [active, panelRef]);
}

/**
 * Modal panel: a bottom sheet on a phone and a centred dialog from md width up. Used for forms (new buyer,
 * edit product, user editor), pickers (SearchSelect) and quote actions.
 * @param props.open — whether it is shown; when false nothing is rendered, so the contents unmount and lose
 *   their state (reopening shows a fresh form).
 * @param props.onClose — called by the X button, a click on the dark backdrop, or the Escape key. NOTE:
 *   closing does not warn about unsaved typing.
 * @param props.title — heading (also the dialog's aria-label).
 * @param props.children — scrollable body. @param props.footer — optional fixed area at the bottom
 *   (buttons).
 * @param props.wide — a wider dialog (about 768 px instead of 512 px) from md width up, for long forms such as
 *   the buyer and product forms; on a phone every sheet is full width anyway.
 * While open the page behind cannot scroll (body overflow is locked and restored on close). Focus moves into the dialog, Tab is trapped
 * inside it and focus returns to the opener on close (useDialogFocus).
 */
export function Sheet({ open, onClose, title, children, footer, wide, huge }:
  { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean; huge?: boolean }) {
  // While open: close on Escape and lock page scrolling. The cleanup (on close or unmount) removes the key
  // listener and restores the previous overflow value. Re-runs if onClose changes identity, which is
  // harmless.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(panelRef, open);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div ref={panelRef} tabIndex={-1} className={`glass-panel-strong relative focus:outline-none flex max-h-[92dvh] w-full flex-col rounded-t-2xl md:rounded-2xl ${huge ? 'md:max-w-6xl' : wide ? 'md:max-w-3xl' : 'md:max-w-lg'}`}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="min-w-0 break-words text-lg font-bold leading-tight text-ink md:text-xl">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t.common.close} className="tap -mr-2 shrink-0 rounded-lg text-ink-muted hover:bg-surface-hover hover:text-ink"><X className="mx-auto h-5 w-5" /></button>
        </div>
        <div className={`flex-1 overflow-y-auto px-4 py-4 ${wide || huge ? 'md:px-6' : ''} ${footer ? '' : 'pb-[calc(1rem+env(safe-area-inset-bottom))]'}`}>{children}</div>
        {footer && <div className="safe-bottom border-t border-line px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/**
 * Ask before an action that cannot be taken back: Send (to a buyer), Delete, Mark paid (owner's UI rules). A small Sheet with
 * the question, Cancel and the confirm button; the confirm button shows a spinner and stays disabled while `busy`.
 * @param props.open — shown or not. @param props.title — the question ("Send this quotation to KOKO?").
 * @param props.message — optional detail under it. @param props.confirmLabel — e.g. "Send", "Delete", "Mark paid"; default
 *   "Yes, go ahead". @param props.danger — red outline confirm button (Delete); otherwise filled paprika.
 * @param props.busy — the action is running. @param props.onConfirm — runs the action (the caller closes the dialog when it is done).
 * @param props.onClose — Cancel, Escape or a tap outside.
 */
export function ConfirmDialog({ open, title, message, confirmLabel = shell.confirm, danger, busy, onConfirm, onClose }:
  { open: boolean; title: string; message?: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={busy ? () => undefined : onClose} title={title}
      footer={(
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>{t.common.cancel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>{confirmLabel}</Button>
        </div>
      )}>
      {message ? <div className="break-words text-[15px] text-ink-secondary">{message}</div> : null}
    </Sheet>
  );
}

// ---- Toasts -----------------------------------------------------------------------------------
// One visible toast message. tone 'ok' = dark ink (3 s), 'error' = danger red (6 s).
interface ToastItem { id: number; text: string; tone: 'ok' | 'error' }
// Context holding the push function; the default is a no-op, so useToast() outside a ToastProvider silently
// does nothing.
const ToastCtx = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => undefined);
/**
 * Get the function that shows a toast: toast('Saved') for a green success message or toast('Failed',
 * 'error') for a red one. Used by every screen after a save, archive, copy etc.
 */
export const useToast = () => useContext(ToastCtx);

/**
 * Provider (mounted once in main.tsx) that keeps the list of toasts and renders them at the top centre of
 * the screen, above everything (aria-live so they are announced). The overlay does not block clicks
 * (pointer-events-none except on the messages).
 * @param props.children — the app.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  // Add a toast with a unique id and schedule its removal (3 s for ok, 6 s for errors so there is time to
  // read them). Stable via useCallback.
  const push = useCallback((text: string, tone: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, text, tone }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), tone === 'error' ? 6000 : 3000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((i) => (
          <div key={i.id} className={clsx('pointer-events-auto max-w-md break-words rounded-lg px-4 py-3 text-sm font-bold text-white shadow-pop', i.tone === 'ok' ? 'bg-ink' : 'bg-danger')}>{i.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
