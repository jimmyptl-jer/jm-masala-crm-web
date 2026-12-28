/**
 * Buyer profile screen (route /buyers/:id), laid out like the PI deal page (owner, 28 Dec 2026: "same UI for the buyer page too"): the
 * header (phones a paprika card with WhatsApp / Call), the stage strip (Prospect → Qualified buyer → Active opportunity → Customer),
 * the actions, the figures, then the quotes, inquiries, samples, orders and
 * activity timeline.
 * API: GET /buyers/:id (react-query key ['buyer', id]); PATCH /buyers/:id { archived } for archive/restore
 * (invalidates ['buyer', id] and ['buyers']); editing is done by BuyerForm (PATCH /buyers/:id).
 * Composes BuyerForm in a Sheet, StatusBadge, Card, Button. Links to /quotes/new?buyer=<id> and
 * /quotes/:id. SRS: BR-12 (archive instead of delete; administrators may delete for good, components/record/DeleteForGood), FR-15.
 * Roles (lib/roles.ts): admin, sales and accounts open it (router). Every change (edit, archive, stage, log, e-mail, new inquiry / quote /
 * sample) and the quote links are sales work (canSell), so accounts reads only; the inquiries and samples cards call sales-only routes
 * and are left out for accounts. Amounts with moneyShort (no decimals).
 * Statement of account (admin and accounts, canPrintStatement): a small sheet picks From / To (default 1 April of the current Indian
 * financial year to today, dates only), then the print preview of GET /buyers/:id/statement/{document,pdf}?from&to. Every figure on it
 * comes from the API.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { BookText, ChevronLeft, ChevronRight, FileText, Mail, NotebookPen, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { BuyerForm } from '@/components/BuyerForm';
import { BuyerPipelineCard } from '@/components/buyers/BuyerPipelineCard';
import { BuyerInquiries, BuyerOrders } from '@/components/buyers/BuyerRelated';
import { ContactSheet } from '@/components/buyers/ContactSheet';
import { BuyerSamples } from '@/components/buyers/BuyerSamples';
import { LetterheadPrintSheet } from '@/components/orders/LetterheadPrintSheet';
import { EmailComposeSheet } from '@/components/emails/EmailComposeSheet';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { StagePill } from '@/components/buyers/StagePill';
import { ACTIVITY_ICON } from '@/components/quote/shared';
import { DealHeader, contactPills } from '@/components/record/DealHeader';
import { StepStrip, type Step } from '@/components/record/StepStrip';
import { DeleteForGood } from '@/components/record/DeleteForGood';
import { stageGroup } from '@/lib/crm';
import { Tile, Tiles } from '@/components/today/DeskBits';
import { Button, Card, EmptyState, ErrorNote, Input, Sheet, Spinner, StatusBadge, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { date, dateTime, digits, moneyShort, todayIST } from '@/lib/format';
import { canPrintStatement, canReadBooks, canSell } from '@/lib/roles';
import { rcv } from '@/strings/receivables';
import type { Buyer, BuyerDetail as BuyerDetailData, QuoteListRow } from '@/lib/types';
import { t } from '@/strings';

// Shorthand for the buyers strings.
const s = t.buyers;
// Shorthand for the buyer form strings (reused as labels for the details list).
const f = t.buyerForm;
// the cards of the right column and the activity, in the PI deal page's style (owner, 28 Dec 2026)
const card = 'p-4 md:px-5 md:py-[18px]';

/**
 * The buyer's strip (owner, 28 Dec 2026: "same UI for the buyer page too"): the stage groups Prospect → Qualified buyer → Active
 * opportunity → Customer (lib/crm.ts stageGroup); the group the buyer is in and those before it are done, the next one is "now". A Lost
 * buyer shows the groups not reached and ends at Lost. The exact stage is the pill in the header.
 */
function buyerSteps(stage: Parameters<typeof stageGroup>[0]): Step[] {
  const order = ['prospect', 'qualified', 'opportunity', 'customer'] as const;
  const g = stageGroup(stage);
  if (g === 'lost') return [...order.map((k) => ({ key: k, state: 'next' as const, at: null })), { key: 'lost', state: 'stopped', at: null }];
  const at = order.indexOf(g);
  return order.map((k, i) => ({ key: k, state: i <= at ? 'done' : i === at + 1 ? 'now' : 'next', at: null }));
}

/**
 * Call / WhatsApp / Email button. A real link when there is a value, otherwise a greyed-out disabled button
 * whose tooltip says what is missing.
 * @param props.href — tel:, wa.me or mailto: URL, or null when the buyer has no such contact.
 * @param props.icon — icon element. @param props.label — button text.
 * @param props.missing — text for the tooltip/aria-label when href is null (e.g. "No phone number").
 * @param props.external — open in a new tab with rel=noopener (used for WhatsApp).
 */
function ContactButton({ href, icon, label, missing, external, onClick }: { href: string | null; icon: ReactNode; label: string; missing: string; external?: boolean; onClick?: () => void }) {
  const base = 'tap inline-flex flex-[1_1_7rem] items-center justify-center gap-1.5 rounded-lg border px-3.5 text-sm font-bold sm:flex-none';
  if (!href) {
    return (
      <button type="button" disabled aria-label={`${label}: ${missing}`} title={missing} className={clsx(base, 'cursor-not-allowed border-line bg-surface-muted text-ink-placeholder')}>
        {icon}{label}
      </button>
    );
  }
  if (onClick) {
    return <button type="button" onClick={onClick} className={clsx(base, 'border-line-strong bg-surface text-ink hover:bg-surface-hover')}>{icon}{label}</button>;
  }
  return (
    <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className={clsx(base, 'border-line-strong bg-surface text-ink hover:bg-surface-hover')}>
      {icon}{label}
    </a>
  );
}

/**
 * One label/value pair in the details list; shows a grey "not set" when the value is empty. @param
 * props.label — caption. @param props.value — text (line breaks kept).
 */
function Fact({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words text-right text-[15px] font-bold text-ink">{value || <span className="font-normal text-ink-muted">{s.notSet}</span>}</dd>
    </div>
  );
}

/**
 * One row of the buyer's quote list: number (or "Draft"), status badge, product names and date, grand
 * total. Links to the quote: a draft that was never issued opens the editor (/quotes/:id/edit), everything
 * else opens the detail (/quotes/:id). Shows the quote's base number (quote_no), without the -R suffix of
 * revisions.
 * @param props.q — a QuoteListRow from the buyer's `quotes` list; money is shown with moneyShort() (no decimals, Indian grouping for INR).
 * @param props.link — open the quote on click (sales roles); accounts sees the row without a link (it cannot open quotes).
 */
function QuoteRow({ q, link }: { q: QuoteListRow; link: boolean }) {
  // A draft with no quote number has never been issued, so the only useful action is to keep editing it.
  const neverIssued = q.latest_state === 'draft' && !q.quote_no;
  const body = (
    <>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-ink">{q.quote_no ?? s.draftLabel}</span>
            <StatusBadge status={q.status} display={q.display_status} />
          </div>
          <div className="break-words text-sm text-ink-muted">{[q.products, date(q.activity_at)].filter(Boolean).join(' · ')}</div>
        </div>
        <div className="shrink-0 text-right text-base font-bold tabular-nums text-ink">{moneyShort(q.grand_total, q.currency)}</div>
        {link && <ChevronRight className="h-5 w-5 shrink-0 text-ink-muted" aria-hidden />}
    </>
  );
  const cls = 'flex min-h-[56px] items-center gap-3 px-4 py-3';
  return <li>{link ? <Link to={neverIssued ? `/quotes/${q.id}/edit` : `/quotes/${q.id}`} className={`${cls} hover:bg-surface-hover`}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}

/** 1 April of the Indian financial year (April to March) that contains `ymd` ('YYYY-MM-DD'): a date, nothing else. */
function fyStart(ymd: string): string {
  const [y = 0, m = 1] = ymd.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
}

/**
 * Buyer profile screen (route /buyers/:id).
 * The user sees: Back link, company name with type (and Archived) badge, contact name; Call / WhatsApp /
 * Email buttons; a gold "New quote" button; a details card (address, country/currency/incoterm/port for
 * export or GSTIN/state/state code for domestic, phone, email, notes) with Edit and Archive/Restore; the
 * buyer's quotes; and the activity timeline across all their quotes.
 * Data: GET /buyers/:id, react-query key ['buyer', id] (returns the buyer plus `quotes` and `activities`).
 * Loading -> Spinner; 404 -> "buyer not found" note; other errors -> ErrorNote with Retry.
 * Actions: Call -> tel: link; WhatsApp -> https://wa.me link using the WhatsApp number, falling back to the
 * phone (opens in a new tab); Email -> mailto:; New quote -> /quotes/new?buyer=<id> (the quote form
 * pre-selects the buyer); quote row -> quote screen.
 * Edit: Sheet with BuyerForm (initial = this buyer) -> PATCH /buyers/:id (done inside the form) -> sheet
 * closes and ['buyer', id] is invalidated so the page refreshes.
 * Archive/Restore: asks for confirmation (inline warning with Yes/Keep), then PATCH /buyers/:id { archived
 * } -> invalidates ['buyer', id] and ['buyers'] -> toast. Archived buyers disappear from pickers but all
 * quotes and history stay; buyers cannot be deleted (BR-12). A failure shows an error toast.
 * Local state: editing (edit sheet open), confirming (archive confirmation visible).
 */
export default function BuyerDetail() {
  // Buyer id from the URL (/buyers/:id).
  const { id = '' } = useParams();
  // changes and quote links: admin and sales only (accounts reads this page)
  const { role } = useAuth();
  const canEdit = canSell(role);
  // Used to refresh cached buyer data after changes.
  const qc = useQueryClient();
  // Shows success/error messages.
  const toast = useToast();
  // Whether the Edit sheet is open.
  const [editing, setEditing] = useState(false);
  // Statement of account: the date sheet, its dates, and the range shown in the print preview (null = closed)
  const statementOn = canPrintStatement(role) && hasRoute('GET', `/buyers/${PROBE_ID}/statement/document`) && hasRoute('GET', `/buyers/${PROBE_ID}/statement/pdf`);
  const [picking, setPicking] = useState(false);
  const [range, setRange] = useState(() => ({ from: fyStart(todayIST()), to: todayIST() }));
  const [shown, setShown] = useState<{ from: string; to: string } | null>(null);
  // Whether the archive/restore confirmation box is showing.
  const [confirming, setConfirming] = useState(false);
  // The "E-mail" sheet: the API sends from the business mailbox (no mailto:, which would use the device's own mail account).
  const [composing, setComposing] = useState(false);
  const crmMail = hasRoute('POST', '/emails');
  // "Log" a call, WhatsApp, meeting or note with this buyer (POST /buyers/:id/activities), without leaving the page
  const [logging, setLogging] = useState(false);
  const logOn = hasRoute('POST', `/buyers/${PROBE_ID}/activities`);

  // GET /buyers/:id; only runs when an id exists.
  const query = useQuery({ queryKey: ['buyer', id], queryFn: () => api.get<BuyerDetailData>(`/buyers/${id}`), enabled: !!id });
  // The loaded buyer (with quotes and activities), or undefined while loading.
  const b = query.data;

  // react-query mutation: PATCH /buyers/:id { archived: true|false }. On success refresh this buyer and the
  // lists, hide the confirmation and toast; on error show the message in an error toast. isPending disables
  // the buttons while it runs.
  const archive = useMutation({
    mutationFn: (archived: boolean) => api.patch<Buyer>(`/buyers/${id}`, { archived }),
    onSuccess: async (_r, archived) => {
      await Promise.all([qc.invalidateQueries({ queryKey: ['buyer', id] }), qc.invalidateQueries({ queryKey: ['buyers'] })]);
      setConfirming(false);
      toast(archived ? s.archived : s.restored);
    },
    onError: (e) => toast(e instanceof ApiError ? e.message : t.common.somethingWrong, 'error'),
  });

  // "Back to buyers" link, reused in the loading/error/normal views.
  const back = (
    <Link to="/buyers" className="tap -ml-2 mb-2 inline-flex items-center gap-1 rounded-lg px-2 text-base font-bold text-ink-secondary hover:bg-surface-hover">
      <ChevronLeft className="h-5 w-5" aria-hidden />{s.back}
    </Link>
  );

  // Loading.
  if (query.isPending) return <div>{back}<Spinner /></div>;
  // Failed, or no data. A 404 (unknown or malformed id) shows a plain "not found" message without Retry.
  if (query.isError || !b) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <div>{back}<ErrorNote error={notFound ? new Error(s.notFound) : query.error} onRetry={notFound ? undefined : () => void query.refetch()} /></div>;
  }

  // Split the response: `buyer` (the plain Buyer fields) is what the edit form receives. NB: this object
  // has no quote_count, because only the list endpoint returns it.
  const { quotes, activities, assigned_name: _assigned, introduced_by_name: _agent, performance: _perf, ...buyer } = b;
  // Trimmed phone, or null.
  const phone = b.phone?.trim() || null;
  // WhatsApp number, falling back to the phone number when no WhatsApp number is stored.
  const wa = b.whatsapp?.trim() || phone;
  // Trimmed email, or null.
  const mail = b.email?.trim() || null;
  // Address and city on separate lines (blank parts skipped).
  const location = [b.address, b.city].filter(Boolean).join('\n');

  // Performance figures from the API (GET /buyers/:id `performance`): one value per currency, never added across currencies.
  const p = b.performance;
  const perCurrency = (key: 'quoted' | 'won') => (p.by_currency.length ? p.by_currency.map((r) => moneyShort(r[key], r.currency)).join(' · ') : '—');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const nextOverdue = !!b.next_followup && b.next_followup < today;
  const subtitle = [b.buyer_code, t.common.type[b.type], [b.city, b.type === 'export' ? b.country : b.state].filter(Boolean).join(', '), b.gstin && `GSTIN ${b.gstin}`].filter(Boolean).join(' · ');

  return (
    <div className="space-y-4 md:space-y-5">
      {/* the header of the PI deal page (owner, 28 Dec 2026): phones a paprika card with WhatsApp / Call; desktop the paprika "← Buyers"
          link, the big title, the stage and the actions */}
      <DealHeader back={{ to: '/buyers', label: s.back }} title={b.company_name}
        subline={[subtitle, b.contact_name].filter(Boolean).join(' · ')}
        badges={<>
          <StagePill stage={b.stage} />
          {b.marketing_opt_out && <span className="inline-block rounded-full bg-danger-bg px-2.5 py-0.5 text-xs font-bold text-danger-ink">{t.crm.optedOutBadge}</span>}
          {b.archived && <span className="inline-block rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-bold text-ink-secondary">{s.archivedBadge}</span>}
        </>}
        contact={contactPills(digits(wa) ? wa : null, phone)} />
      <StepStrip steps={buyerSteps(b.stage)} labels={t.crm.groups} label={s.stripLabel} />

      {b.archived && <p className="rounded-lg border border-line bg-surface-muted p-3 text-base text-ink-secondary">{s.archivedNote}</p>}

      {/* the actions: e-mail, log a contact, the ledger and statement, start an inquiry or a quote (both forms read ?buyer=<id> and pre-select
          this buyer); WhatsApp and Call are in the header */}
      <div className="flex flex-wrap gap-2" role="group" aria-label={s.actionsLabel}>
        <ContactButton href={mail ? `mailto:${mail}` : null} icon={<Mail className="h-4 w-4" aria-hidden />} label={s.email} missing={s.noEmail} onClick={crmMail && mail && !b.archived ? () => setComposing(true) : undefined} />
        {logOn && !b.archived && <ContactButton href="#log" icon={<NotebookPen className="h-4 w-4" aria-hidden />} label={s.logActivity} missing="" onClick={() => setLogging(true)} />}
        {/* the buyer's ledger from the books (23 Dec 2026): the roles that read the books */}
        {canReadBooks(role) && hasRoute('GET', `/accounting/customers/${PROBE_ID}/ledger`) && <Link to={`/accounting/customers/${b.id}`} className="tap inline-flex flex-[1_1_7rem] items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-bold text-ink hover:bg-surface-hover sm:flex-none"><BookText className="h-4 w-4" aria-hidden />{rcv.ledger.link}</Link>}
        {statementOn && <ContactButton href="#statement" icon={<FileText className="h-4 w-4" aria-hidden />} label={s.statement} missing="" onClick={() => { setRange({ from: fyStart(todayIST()), to: todayIST() }); setPicking(true); }} />}
        {canEdit && <Link to={`/inquiries/new?buyer=${b.id}`} className="tap inline-flex flex-[1_1_9rem] items-center justify-center gap-1.5 rounded-lg border border-paprika bg-surface px-3.5 text-sm font-bold text-paprika hover:bg-paprika-50 sm:flex-none">{s.newInquiryButton}</Link>}
        {canEdit && <Link to={`/quotes/new?buyer=${b.id}`} className="tap inline-flex flex-[1_1_9rem] items-center justify-center gap-1.5 rounded-lg bg-paprika px-3.5 text-sm font-bold text-white hover:bg-paprika-700 sm:flex-none">{s.newQuoteButton}</Link>}
      </div>
      {logging && <ContactSheet mode="log" buyers={[]} buyer={b} onClose={() => setLogging(false)} />}
      {statementOn && (
        <Sheet open={picking} onClose={() => setPicking(false)} title={s.statementTitle}
          footer={<Button className="w-full" disabled={!range.from || !range.to || range.from > range.to} onClick={() => { setPicking(false); setShown(range); }}>{s.statementShow}</Button>}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input label={s.statementFrom} type="date" max={range.to || todayIST()} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} />
              <Input label={s.statementTo} type="date" max={todayIST()} value={range.to} error={range.from && range.to && range.from > range.to ? s.statementBadRange : undefined} onChange={(e) => setRange({ ...range, to: e.target.value })} />
            </div>
            <p className="text-sm text-ink-muted">{s.statementHint}</p>
          </div>
        </Sheet>
      )}
      {statementOn && shown && (
        <LetterheadPrintSheet open onClose={() => setShown(null)} title={s.statementDoc(b.company_name)}
          docPath={`/buyers/${b.id}/statement/document?from=${shown.from}&to=${shown.to}`} pdfPath={`/buyers/${b.id}/statement/pdf?from=${shown.from}&to=${shown.to}`}
          fileName={s.statementFile(b.buyer_code || 'buyer', shown.from, shown.to)} />
      )}
      {crmMail && mail && <EmailComposeSheet open={composing} onClose={() => setComposing(false)} buyerId={b.id} buyerName={b.company_name} to={mail} />}

      <Tiles label={s.tilesLabel}>
        <Tile label={s.tileQuoted} value={perCurrency('quoted')} sub={s.tileQuotedSub(p.quotes_issued)} />
        <Tile label={s.tileWon} value={perCurrency('won')} sub={s.tileWonSub(p.won)} />
        <Tile label={s.tileLost} value={String(p.lost)} sub={s.tileLostSub} />
        <Tile label={s.tileNext} value={b.next_followup ? date(b.next_followup) : '—'} sub={b.next_followup ? (nextOverdue ? s.tileNextOverdue : b.next_action ?? '') : s.tileNextNone} subTone={nextOverdue ? 'danger' : undefined} />
      </Tiles>

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 md:px-[22px] md:pt-5">
              <h2 className="text-base font-bold text-ink md:text-[17px]">{s.quotesTitle}</h2>
              {canEdit && <Link to={`/quotes/new?buyer=${b.id}`} className="tap inline-flex items-center gap-1 rounded-lg px-2 text-sm font-bold text-paprika hover:bg-surface-hover"><Plus className="h-4 w-4" aria-hidden />{t.quotes.newQuote}</Link>}
            </div>
            {quotes.length === 0 ? <EmptyState title={s.noQuotes} /> : <ul className="mt-2 divide-y divide-line pb-2">{quotes.map((q) => <QuoteRow key={q.id} q={q} link={canEdit} />)}</ul>}
          </Card>

          {hasRoute('GET', '/inquiries') && <BuyerInquiries buyerId={b.id} />}

          {hasRoute('GET', '/samples') && <BuyerSamples buyerId={b.id} />}

          <BuyerOrders buyerId={b.id} />

          <Card className={card}>
            <h2 className="mb-2.5 text-base font-bold text-ink">{s.activityTitle}</h2>
            {activities.length === 0 ? <p className="text-sm text-ink-muted">{s.noActivity}</p> : (
              <ol className="space-y-1">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5 py-1.5">
                    <span className="mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-paprika text-onpaprika [&>svg]:h-3 [&>svg]:w-3" aria-hidden>{ACTIVITY_ICON[a.kind]}</span>
                    <div className="min-w-0 text-[13.5px]">
                      <div className="font-bold text-ink">{t.common.activityKind[a.kind]}{a.quote_id && a.quote_no && <> · {canEdit ? <Link to={`/quotes/${a.quote_id}`} className="text-paprika hover:underline">{a.quote_no}</Link> : a.quote_no}</>}</div>
                      {a.body && <p className="whitespace-pre-line break-words text-ink">{a.body}</p>}
                      <div className="mt-0.5 text-xs text-ink-muted">{dateTime(a.happened_at)}{a.user_name ? ` · ${s.by} ${a.user_name}` : ''}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className={card}>
            <h2 className="mb-2 text-base font-bold text-ink">{s.details}</h2>
            <dl className="divide-y divide-line-soft">
              <Fact label={f.address} value={location} />
              {b.type === 'export' ? (
                <>
                  <Fact label={f.country} value={b.country} />
                  <Fact label={f.currency} value={b.default_currency} />
                  <Fact label={f.incoterm} value={b.default_incoterm} />
                  <Fact label={f.port} value={b.default_port} />
                </>
              ) : (
                <>
                  <Fact label={f.gstin} value={b.gstin} />
                  <Fact label={f.state} value={b.state} />
                  <Fact label={f.stateCode} value={b.state_code} />
                </>
              )}
              <Fact label={f.phone} value={b.phone} />
              <Fact label={f.email} value={b.email} />
              {b.notes && <Fact label={s.notes} value={b.notes} />}
            </dl>
            {canEdit && <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setEditing(true)}>{s.edit}</Button>
              {!confirming && <Button variant="secondary" onClick={() => setConfirming(true)}>{b.archived ? s.restore : s.archive}</Button>}
              <DeleteForGood kind="buyer" id={b.id} label={b.buyer_code || b.company_name} />
            </div>}
            {confirming && canEdit && (
              <div role="alertdialog" aria-label={b.archived ? s.restoreQuestion : s.archiveQuestion} className="mt-4 rounded-lg border border-warning bg-warning-bg p-3">
                <p className="font-bold text-ink">{b.archived ? s.restoreQuestion : s.archiveQuestion}</p>
                <p className="mt-1 text-base text-ink-secondary">{b.archived ? s.restoreExplain : s.archiveExplain}</p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Button variant={b.archived ? 'primary' : 'danger'} className="flex-1" loading={archive.isPending} onClick={() => archive.mutate(!b.archived)}>
                    {b.archived ? s.restoreYes : s.archiveYes}
                  </Button>
                  <Button variant="secondary" className="flex-1" disabled={archive.isPending} onClick={() => setConfirming(false)}>{s.keep}</Button>
                </div>
              </div>
            )}
            <p className="mt-3 text-sm text-ink-muted">{s.noDeleteNote}</p>
          </Card>

          {/* Buyer CRM: stage, lead source, what they want, next action; then quote performance */}
          <BuyerPipelineCard b={b} />
        </div>
      </div>

      {/*
      Edit sheet: the form saves itself with PATCH /buyers/:id; onSaved just closes it and refreshes
      this page's data.
      */}
      <Sheet wide open={editing && canEdit} onClose={() => setEditing(false)} title={f.editTitle}>
        <BuyerForm
          initial={buyer}
          onCancel={() => setEditing(false)}
          onSaved={() => { setEditing(false); void qc.invalidateQueries({ queryKey: ['buyer', id] }); }}
        />
      </Sheet>
    </div>
  );
}
