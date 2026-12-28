/**
 * Quote detail screen, route `/quotes/:id` (see web/src/router.tsx). Shows one quote with its edit history (owner, 23 Dec 2026: an issued
 * quote is edited in place, keeps its number, and every earlier version is kept with what changed).
 *
 * API: GET /quotes/:id (key ['quote', id]); POST /quotes/:id/revise (Edit); PATCH /quotes/:id/followup;
 * DELETE /quotes/:id; DELETE /quotes/:id/draft (Cancel edit); GET /quotes/:id/revisions/:rev/pdf?json=1 (signed PDF link, key ['pdf', id, rev]).
 * Status change, duplicate, activity log and share are done by the child components below, which
 * call PATCH /quotes/:id/status, POST /quotes/:id/duplicate and POST /quotes/:id/activities (the PDF is rendered by the API from the
 * issued revision whenever it is opened; nothing is stored). After any change the caches ['quote', id], ['quotes'] and
 * ['dashboard'] are invalidated (useInvalidateQuote).
 * Composes: EditHistory, RevisionView, PdfPanel, ActivityTimeline, StatusSheet, DuplicateSheet,
 * LogActivitySheet, ShareSheet, FollowupPicker and the generic Sheet.
 * Implements the quote lifecycle UI: BR-02 (edits keep the history), BR-03 (issued = read-only), BR-05 (status flow),
 * BR-07 (follow-up) and BR-12 (only drafts can be deleted). See docs/QUOTE-LIFECYCLE.md.
 */
import clsx from 'clsx';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Copy, Download, Mail, MailPlus, MessageCircle, MoreHorizontal, NotebookPen, Pencil, Phone, Printer, Share2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { date, dateTime, digits, todayIST, waLink } from '@/lib/format';
import { useAuth } from '@/auth/AuthProvider';
import type { QuoteDetail as QuoteDetailT } from '@/lib/types';
import { Button, Card, EmptyState, ErrorNote, Sheet, Spinner, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { ActivityTimeline } from '@/components/quote/ActivityTimeline';
import { DuplicateSheet } from '@/components/quote/DuplicateSheet';
import { FollowupPicker } from '@/components/quote/FollowupPicker';
import { LogActivitySheet } from '@/components/quote/LogActivitySheet';
import { PdfPanel } from '@/components/quote/PdfPanel';
import { EditHistory } from '@/components/quote/EditHistory';
import { RevisionView } from '@/components/quote/RevisionView';
import { ShareSheet } from '@/components/quote/ShareSheet';
import { StatusSheet } from '@/components/quote/StatusSheet';
import { RouterButton, useInvalidateQuote, usePdfFetcher } from '@/components/quote/shared';
import { t } from '@/strings';
import { ExternalChip } from '@/components/record/ExternalOriginal';
import { CorrectionsList } from '@/components/record/CorrectionsList';
import { LetterheadPrintSheet } from '@/components/orders/LetterheadPrintSheet';
import { revisions as rv } from '@/strings/revisions';
import { printPreview as pp } from '@/strings/printPreview';
import { AttachmentsCard } from '@/components/extras/AttachmentsCard';
import { ViewedLine } from '@/components/extras/ViewedMarker';
import { RevisionCompare } from '@/components/quote/RevisionCompare';
import { MinMarginNote } from '@/components/quote/MinMarginNote';
import { QuoteSteps } from '@/components/quote/QuoteSteps';
import { DocumentEmailSheet } from '@/components/emails/DocumentEmailSheet';
import { EmailComposeSheet } from '@/components/emails/EmailComposeSheet';

/**
 * Which bottom sheet / dialog is open on the detail screen. Only ONE can be open at a time because they all
 * share a single state value: 'none' = nothing open; 'status' = Change status; 'duplicate' = Duplicate;
 * 'share' = Share; 'log' = Log activity; 'more' = the phone-only "More" menu; 'followup' = Change follow-up
 * date; 'delete' = confirm delete draft; 'discard' = confirm discarding the open revision draft (R1, R2 ...).
 */
type Sheets = 'none' | 'status' | 'duplicate' | 'share' | 'log' | 'more' | 'followup' | 'delete' | 'discard' | 'email' | 'write';

/**
 * Quote detail screen (route `/quotes/:id`): loads one quote and hands it to `Detail` for display.
 *
 * What the user sees: a Spinner while loading; if the API answers 404 a "quote not found" EmptyState with a
 * button back to `/quotes`; for any other failure an ErrorNote with Retry; otherwise the full quote screen.
 * API: GET /quotes/:id, react-query key ['quote', id] (id comes from the URL). Every mutation on this
 * screen invalidates that key (see useInvalidateQuote) so the page refetches after a change.
 * Gotcha: the `retry` rule never retries a 404 (a wrong or deleted id will not appear later) and retries
 * other errors at most twice; `enabled: !!id` stops the query from firing with an empty id.
 * Local state: none (the id is read from the route with useParams).
 */
export default function QuoteDetail() {
  const { id = '' } = useParams();
  const q = useQuery({
    queryKey: ['quote', id],
    queryFn: () => api.get<QuoteDetailT>(`/quotes/${id}`),
    enabled: !!id,
    retry: (n, e) => !(e instanceof ApiError && e.status === 404) && n < 2,
  });

  if (q.isLoading) return <Spinner />;
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404) {
      return (
        <EmptyState title={t.quoteDetail.notFoundTitle}>
          <p>{t.quoteDetail.notFoundHint}</p>
          <RouterButton to="/quotes" className="mt-4">{t.quoteDetail.backToQuotes}</RouterButton>
        </EmptyState>
      );
    }
    return <ErrorNote error={q.error} onRetry={() => void q.refetch()} />;
  }
  if (!q.data) return null;
  return <Detail quote={q.data} />;
}

/**
 * Turns the stored lost reason into display text.
 * @param reason - `quote.lost_reason` as saved by PATCH /quotes/:id/status: either a code (`price`,
 *   `quality`, `delivery`, `no_reply`) or `"other: <free text note>"` when the user picked "other".
 * @returns the translated label for a known code; for `other` the text built by `t.quoteDetail.lostOther`
 *   from the note (or the plain "other" label when the note is empty); an unknown code is returned unchanged.
 */
function lostText(reason: string): string {
  if (reason.startsWith('other')) {
    const note = reason.replace(/^other:?\s*/, '');
    return note ? t.quoteDetail.lostOther(note) : t.common.lostReason.other;
  }
  return t.common.lostReason[reason as keyof typeof t.common.lostReason] ?? reason;
}

/**
 * The body of the Quote detail screen, rendered once the quote has loaded.
 *
 * What the user sees (top to bottom):
 *  1. "Back to quotes" link and a header card: quote number (or "Draft" if never issued), status badge, buyer
 *     (link to `/buyers/:id`), lost reason (Lost only), valid-until date, next follow-up date with a Change
 *     button (Sent/Negotiating only; red "overdue" when the date is before today in India), "created by", and
 *     any `warnings` the API returned (e.g. a provisional GST split).
 *  1b. The progress strip, inquiry to PI (components/quote/QuoteSteps.tsx; the steps come from the API, owner 28 Dec 2026).
 *  2. Never issued (draft): a card with "Edit draft" (-> `/quotes/:id/edit`) and "Delete draft" buttons.
 *  3. Issued: an action row: "Continue editing" + "Cancel edit" (an edit is open) or "Edit"; "Email quotation" (the editable
 *     composer with the PDF, DocumentEmailSheet; a whole row on phones); "Change status"; "Share"; and, on desktop, "Write e-mail"
 *     (a free-form e-mail to the buyer linked to this quote, EmailComposeSheet), "Print / PDF" and "Duplicate" (on phones those
 *     are in the "More" sheet).
 *  4. Edit history (only when there is more than one version), the selected version's RevisionView, and
 *     its PdfPanel (issued quotes only).
 *  5. ActivityTimeline with a "Log activity" button.
 *  6. Sheets (modal bottom drawers): StatusSheet, DuplicateSheet, LogActivitySheet, ShareSheet, the two e-mail sheets, More,
 *     Change follow-up and Delete draft.
 *
 * Actions -> API:
 *  - Edit: POST /quotes/:id/revise -> invalidate quote caches, toast, navigate to `/quotes/:id/edit`, where the form shows
 *    "Save changes" and "Cancel edit" (the API copies the latest issued version into an open edit).
 *  - Save follow-up: PATCH /quotes/:id/followup `{ next_followup: "YYYY-MM-DD" }`; "Remove" sends null.
 *    The API only accepts this for Sent/Negotiating quotes (409 `not_open` otherwise).
 *  - Delete draft: DELETE /quotes/:id (BR-12: never-issued drafts only) -> toast, navigate to `/quotes`
 *    replacing history.
 *  - Download PDF: GET /quotes/:id/revisions/:rev/pdf?json=1 (signed link) then opens it in a new tab.
 *  - Status / duplicate / share / log: handled inside their own sheet components.
 * All mutation failures show an error toast with the API's message.
 *
 * @param props.quote - the loaded QuoteDetail (money fields are decimal strings; never recalculated here).
 *
 * Local state:
 *  - `sheet` (which modal is open, see `Sheets`);
 *  - `picked` (revision number chosen in the edit history; null = use the default, see `selected` below);
 *  - `followup` (date being edited in the follow-up sheet, pre-filled when it opens);
 *  - `downloading` (true while the PDF link is being fetched; prevents double clicks).
 */
function Detail({ quote }: { quote: QuoteDetailT }) {
  // shorthand for this screen's strings
  const d = t.quoteDetail;
  const nav = useNavigate();
  const toast = useToast();
  const invalidate = useInvalidateQuote();
  const fetchPdf = usePdfFetcher();
  // `?share=1` (set by the quote form after issuing) opens the Share sheet straight away
  const [sp, setSp] = useSearchParams();
  const [sheet, setSheet] = useState<Sheets>(sp.get('share') ? 'share' : 'none');
  const [picked, setPicked] = useState<number | null>(null);
  const [followup, setFollowup] = useState('');
  const [downloading, setDownloading] = useState(false);
  // the print preview
  const [printing, setPrinting] = useState(false);
  // closes whichever sheet is open
  const close = () => {
    setSheet('none');
    if (sp.has('share')) setSp((p) => { p.delete('share'); return p; }, { replace: true });
  };

  // controls whose API route is not live yet are hidden (config.ts hasRoute); adding the route to LIVE_ROUTES turns them on
  const { me, isAdmin } = useAuth();
  const can = {
    status: hasRoute('PATCH', `/quotes/${PROBE_ID}/status`),
    followup: hasRoute('PATCH', `/quotes/${PROBE_ID}/followup`),
    log: hasRoute('POST', `/quotes/${PROBE_ID}/activities`),
    revise: hasRoute('POST', `/quotes/${PROBE_ID}/revise`),
    duplicate: hasRoute('POST', `/quotes/${PROBE_ID}/duplicate`),
    remove: hasRoute('DELETE', `/quotes/${PROBE_ID}`),
    discard: hasRoute('DELETE', `/quotes/${PROBE_ID}/draft`),
    submit: hasRoute('POST', `/quotes/${PROBE_ID}/submit`),
    // e-mail the quotation with its PDF (the editable composer), and a free-form e-mail to the buyer linked to this quote (owner, 28 Dec 2026)
    email: hasRoute('POST', `/quotes/${PROBE_ID}/revisions/0/send`),
    write: hasRoute('POST', '/emails') && !!quote.buyer.email?.trim(),
  };
  // no quote number yet = still the very first draft (never issued): edit/delete only, nothing to share
  const neverIssued = quote.quote_no === null;
  // Sent or Negotiating: the buyer has the quote and a decision is pending (follow-up date applies)
  const open = quote.status === 'sent' || quote.status === 'negotiating';
  // revisions arrive ordered by revision number, so the last one is the latest
  const lastRev = quote.revisions[quote.revisions.length - 1];
  // tab shown first: the revision the quote is currently 'at' (latest issued), else the newest one
  const defaultRev = quote.current_revision ?? lastRev?.revision ?? 0;
  // revision being displayed; falls back to the latest if `picked` no longer exists
  const selected = quote.revisions.find((r) => r.revision === (picked ?? defaultRev)) ?? lastRev;
  // heading text: the quote number (an edit keeps it) or "Draft"
  const label = quote.number ?? d.draftNumber;
  // "Edit" is offered only for an issued Sent/Negotiating/Expired quote with no open edit
  const canRevise = can.revise && !neverIssued && quote.open_draft_revision === null && ['sent', 'negotiating', 'expired'].includes(quote.status);
  // the selected tab is an issued (frozen) revision, so it has a PDF and can be shared
  const issuedSelected = selected?.state === 'issued';
  // dates are YYYY-MM-DD strings, so plain string comparison orders them correctly; today is the India date
  const overdue = open && !!quote.next_followup && quote.next_followup < todayIST();

  /**
   * Mutation: start an edit. POST /quotes/:id/revise (empty body). On success: invalidate this quote,
   * the list and the dashboard, show a toast and go to the editor `/quotes/:id/edit`. On error: error toast.
   * The Edit button shows a spinner (and is disabled) while `revise.isPending`, which blocks double clicks.
   */
  const revise = useMutation({
    mutationFn: () => api.post<QuoteDetailT>(`/quotes/${quote.id}/revise`),
    onSuccess: () => { invalidate(quote.id); toast(d.revised); nav(`/quotes/${quote.id}/edit`); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  /**
   * Mutation: set or clear the next follow-up date. PATCH /quotes/:id/followup with `{ next_followup: v }`
   * where `v` is a YYYY-MM-DD string, or null to remove the date. On success: invalidate caches, toast
   * ("saved" or "removed" depending on `v`) and close the sheet. On error: error toast (sheet stays open).
   * Called by the sheet's Save button (with `followup`) and its Remove button (with null).
   */
  const saveFollowup = useMutation({
    mutationFn: (v: string | null) => api.patch(`/quotes/${quote.id}/followup`, { next_followup: v }),
    onSuccess: (_r, v) => { invalidate(quote.id); toast(v ? d.followupSaved : d.followupRemoved); close(); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  /**
   * Mutation: delete a never-issued draft quote. DELETE /quotes/:id (204, no body). On success: invalidate
   * the list/dashboard (not this quote's own cache, which would 404), toast, and go to `/quotes` with
   * `replace` so Back does not return to the deleted quote. On error (e.g. 409 `issued_undeletable`): toast
   * and close the confirm sheet.
   */
  const remove = useMutation({
    mutationFn: () => api.del(`/quotes/${quote.id}`),
    onSuccess: () => { invalidate(); toast(d.deleted); nav('/quotes', { replace: true }); },
    onError: (e) => { toast(errorMessage(e), 'error'); close(); },
  });

  /**
   * Mutation: put the open draft on the approval queue (POST /quotes/:id/submit). A 400 lists what is still missing for issuing;
   * the toast shows it and the user finishes the draft first.
   */
  const submit = useMutation({
    mutationFn: () => api.post<QuoteDetailT>(`/quotes/${quote.id}/submit`, {}),
    onSuccess: () => { invalidate(quote.id); toast(t.approvals.submitted); },
    // a 400 carries what is still missing in `fields`: list it so the user knows what to finish
    onError: (e) => { const missing = e instanceof ApiError && e.fields ? Object.values(e.fields).join('; ') : ''; toast(missing ? `${errorMessage(e)} ${missing}` : errorMessage(e), 'error'); },
  });
  /** Mutation: make the order (and its Proforma Invoice draft) of a Won quote (POST /orders). */
  const makeOrder = useMutation({
    mutationFn: () => api.post<{ id: string; order_no: string }>('/orders', { quote_id: quote.id }),
    onSuccess: (r) => { invalidate(quote.id); toast(t.orders.orderCreated(r.order_no)); nav(`/orders/${r.id}`); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  /** Mutation: take the draft back off the approval queue (POST /quotes/:id/return). */
  const takeBack = useMutation({
    mutationFn: () => api.post<QuoteDetailT>(`/quotes/${quote.id}/return`, {}),
    onSuccess: () => { invalidate(quote.id); toast(t.approvals.returned); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  /**
   * Mutation: Cancel edit, i.e. throw away the open edit of an issued quote. DELETE /quotes/:id/draft -> the quote,
   * back at its issued version. On success: invalidate caches, toast, close the sheet and show the issued revision.
   * On error (409 `conflict` while it is being issued): toast and close.
   */
  const discard = useMutation({
    mutationFn: () => api.del(`/quotes/${quote.id}/draft`),
    onSuccess: () => { invalidate(quote.id); toast(d.discarded); setPicked(null); close(); },
    onError: (e) => { toast(errorMessage(e), 'error'); close(); },
  });

  /**
   * Opens the selected revision's PDF in a new browser tab.
   * Does nothing unless the selected revision is issued, or if a download is already in progress.
   * Fetches the signed link via `fetchPdf` (GET /quotes/:id/revisions/:rev/pdf?json=1, cached 10 minutes),
   * then `window.open(url, '_blank')`. If the browser blocks the pop-up, it navigates the current tab to the
   * link instead. `w.opener = null` stops the new tab from controlling this one. Errors show a toast. Always
   * resets `downloading` and closes the "More" sheet afterwards.
   */
  const downloadPdf = async () => {
    if (!selected || !issuedSelected || downloading) return;
    setDownloading(true);
    try {
      const { url } = await fetchPdf(quote.id, selected.revision);
      const w = window.open(url, '_blank');
      if (w) w.opener = null;
      else window.location.assign(url); // pop-up blocked: open in this tab
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setDownloading(false);
      close();
    }
  };

  // Share and Download need an issued revision (the API renders its PDF on request)
  const pdfOk = issuedSelected;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <Link to="/quotes" className="tap inline-flex items-center gap-1 text-base font-medium text-forest-800 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden />{d.back}
      </Link>

      {/* header */}
      <Card className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="min-w-0 break-words text-2xl font-bold leading-8 tracking-tight text-ink">{label}</h1>
          <span className="flex flex-wrap items-center gap-1.5">{quote.external && <ExternalChip />}<StatusBadge status={quote.status} display={quote.display_status} /></span>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-base md:grid-cols-4">
          <div>
            <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.buyer}</dt>
            <dd><Link to={`/buyers/${quote.buyer_id}`} className="font-semibold text-forest-800 underline">{quote.buyer.company_name}</Link></dd>
          </div>
          {quote.inquiry_id && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.fromInquiry}</dt>
              <dd><Link to={`/inquiries/${quote.inquiry_id}`} className="font-semibold text-paprika underline">{d.openInquiry}</Link></dd>
            </div>
          )}
          {quote.order && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.order}</dt>
              <dd><Link to={`/orders/${quote.order.id}`} className="font-semibold text-paprika underline">{quote.order.order_no}</Link></dd>
            </div>
          )}
          {quote.status === 'lost' && quote.lost_reason && (
            <div className="col-span-2">
              <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.lostBecause}</dt>
              <dd className="text-danger-ink">{lostText(quote.lost_reason)}</dd>
            </div>
          )}
          {quote.valid_until && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.validUntil}</dt>
              {/* a quotation issued from 23 Dec 2026 lapses at an exact time (issue + its validity hours); older ones after the day */}
              <dd>{quote.valid_until_at ? d.validUntilAt(dateTime(quote.valid_until_at)) : date(quote.valid_until)}</dd>
            </div>
          )}
          {open && (
            <div>
              <dt className="text-xs uppercase tracking-wide text-ink-muted">{d.nextFollowup}</dt>
              {/* the date, then Change under it; -ml-4 (= the Button's own px-4) lines its icon up with the date and keeps the padding for the hover */}
              <dd className="flex flex-col items-start">
                <span className={clsx(overdue && 'font-semibold text-danger-ink')}>
                  {quote.next_followup ? date(quote.next_followup) : d.noFollowup}{overdue && ` (${d.followupOverdue})`}
                </span>
                {can.followup && (
                  <Button variant="ghost" className="-ml-4" onClick={() => { setFollowup(quote.next_followup ?? ''); setSheet('followup'); }}>
                    <Pencil className="h-4 w-4" aria-hidden />{d.changeFollowup}
                  </Button>
                )}
              </dd>
            </div>
          )}
          {quote.created_by_name && <p className="col-span-full text-sm text-ink-muted">{d.createdBy(quote.created_by_name)}</p>}
        </dl>
        {quote.warnings && quote.warnings.length > 0 && (
          <div role="status" className="mt-3 rounded-lg bg-warning-bg p-3 text-sm text-amber-900">
            <div className="font-semibold">{d.warnings}</div>
            <ul className="list-disc pl-5">{quote.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </div>
        )}
        {/* administrators: the quote's margin below Settings' minimum margin (the API's check and message) */}
        <MinMarginNote quoteId={quote.id} className="mt-3" />
      </Card>

      {/* how far it has got, inquiry to PI (worked out by the API) */}
      <QuoteSteps steps={quote.progress} />

      {/* never issued: draft actions */}
      {neverIssued && (
        <Card className="space-y-3 border-gold-500 p-4">
          <div>
            <h2 className="text-[17px] font-bold leading-6 text-ink">{d.draftTitle}</h2>
            <p className="text-base text-ink-secondary">{d.draftHint}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <RouterButton to={`/quotes/${quote.id}/edit`}><Pencil className="h-4 w-4" aria-hidden />{d.editDraft}</RouterButton>
            {can.remove && <Button variant="danger" onClick={() => setSheet('delete')}><Trash2 className="h-4 w-4" aria-hidden />{d.deleteDraft}</Button>}
          </div>
        </Card>
      )}

      {quote.status === 'won' && !quote.order && hasRoute('POST', '/orders') && (
        <Button className="w-full md:w-auto" loading={makeOrder.isPending} onClick={() => makeOrder.mutate()}>{t.orders.makeOrder}</Button>
      )}

      {/* approval queue: waiting, or the button that sends the open draft there */}
      {quote.approval ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-warning bg-warning-bg p-4">
          <div>
            <h2 className="text-base font-semibold text-warning-ink">{t.approvals.waitingTitle}</h2>
            <p className="text-sm text-warning-ink">{t.approvals.waitingText(quote.approval.submitted_by_name, date(quote.approval.submitted_at))}</p>
            {quote.approval.note && <p className="mt-1 text-sm text-ink">“{quote.approval.note}”</p>}
          </div>
          <div className="flex gap-2">
            <RouterButton to="/approvals">{t.nav.approvals}</RouterButton>
            {(isAdmin || !quote.approval.submitted_by || quote.approval.submitted_by === me?.id) && <Button variant="secondary" loading={takeBack.isPending} onClick={() => takeBack.mutate()}>{t.approvals.takeBack}</Button>}
          </div>
        </Card>
      ) : quote.open_draft_revision !== null && can.submit ? (
        <Button variant="secondary" className="w-full md:w-auto" loading={submit.isPending} onClick={() => submit.mutate()}>{t.approvals.submit}</Button>
      ) : null}

      {/* phone quick actions: reach the buyer and log it without scrolling to the timeline */}
      {(quote.buyer.whatsapp || quote.buyer.phone || can.log) && (
        // equal-width buttons for the ones that apply (no empty slot when the buyer has no WhatsApp or phone)
        <section aria-label={d.quickActions} className="flex gap-2 md:hidden">
          {quote.buyer.whatsapp && <a href={waLink(quote.buyer.whatsapp)} target="_blank" rel="noreferrer" className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2 text-sm font-bold text-ink"><MessageCircle className="h-4 w-4" aria-hidden />{d.whatsapp}</a>}
          {quote.buyer.phone && <a href={`tel:+${digits(quote.buyer.phone)}`} className="tap inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2 text-sm font-bold text-ink"><Phone className="h-4 w-4" aria-hidden />{d.call}</a>}
          {can.log && <Button variant="secondary" className="flex-1" onClick={() => setSheet('log')}><NotebookPen className="h-4 w-4" aria-hidden />{d.logShort}</Button>}
        </section>
      )}

      {/* issued: actions */}
      {/* Layout note: on phones the row is a 3-column grid and Download/Duplicate are hidden (see 'More');
          from md up it is one wrapping row with every button visible. */}
      {!neverIssued && (
        <section aria-label={d.actions} className="grid grid-cols-[1.5fr_1fr_1fr] gap-2 md:flex md:flex-wrap">
          {quote.open_draft_revision !== null ? (
            <>
              <RouterButton to={`/quotes/${quote.id}/edit`} className={can.discard ? 'col-span-2' : 'col-span-3'}>{d.continueDraft}</RouterButton>
              {can.discard && <Button variant="secondary" onClick={() => setSheet('discard')}><Trash2 className="h-4 w-4" aria-hidden />{d.discardDraft}</Button>}
            </>
          ) : canRevise ? (
            <Button className="col-span-3" onClick={() => revise.mutate()} loading={revise.isPending}><Pencil className="h-4 w-4" aria-hidden />{rv.edit}</Button>
          ) : null}
          {/* the quotation by e-mail, in plain sight (the same composer as Share > Email): a whole row on phones */}
          {can.email && <Button variant="secondary" className="col-span-3 md:col-auto" onClick={() => setSheet('email')} disabled={!pdfOk}><Mail className="h-4 w-4" aria-hidden />{d.emailQuote}</Button>}
          {can.status && <Button variant="secondary" onClick={() => setSheet('status')}>{d.changeStatus}</Button>}
          <Button variant="secondary" onClick={() => setSheet('share')} disabled={!pdfOk}><Share2 className="h-4 w-4" aria-hidden />{d.share}</Button>
          {can.write && <Button variant="secondary" className="hidden md:inline-flex" onClick={() => setSheet('write')}><MailPlus className="h-4 w-4" aria-hidden />{d.writeEmail}</Button>}
          {/* print / PDF: the shared print preview (colour or B&W letterhead, copies, or the pre-printed letterhead paper) */}
          <Button variant="secondary" className="hidden md:inline-flex" onClick={() => setPrinting(true)} disabled={!pdfOk}>
            <Printer className="h-4 w-4" aria-hidden />{pp.open}
          </Button>
          {can.duplicate && <Button variant="secondary" className="hidden md:inline-flex" onClick={() => setSheet('duplicate')}><Copy className="h-4 w-4" aria-hidden />{d.duplicate}</Button>}
          <Button variant="secondary" className="md:hidden" onClick={() => setSheet('more')}><MoreHorizontal className="h-4 w-4" aria-hidden />{d.more}</Button>
        </section>
      )}

      {/* the edit history and the selected version */}
      {selected && (
        <section className="space-y-3">
          {quote.revisions.length > 1 && (
            <EditHistory revisions={quote.revisions} selected={selected.revision} onSelect={setPicked} />
          )}
          <RevisionView key={`view-${selected.id}`} quote={quote} revision={selected} />
          <ViewedLine views={selected.views} issued={selected.state === 'issued'} />
          {!neverIssued && <PdfPanel key={`pdf-${selected.id}`} quoteId={quote.id} revision={selected} />}
        </section>
      )}

      <CorrectionsList list={quote.corrections} />

      <RevisionCompare base={`/quotes/${quote.id}`} revisions={quote.revisions} />

      <AttachmentsCard base="quotes" id={quote.id} />

      <ActivityTimeline activities={quote.activities} onLog={can.log ? () => setSheet('log') : undefined} />

      {/* sheets */}
      {selected && issuedSelected && (
        <LetterheadPrintSheet open={printing} onClose={() => setPrinting(false)} title={selected.number ?? label}
          docPath={`/quotes/${quote.id}/revisions/${selected.revision}/document`} pdfPath={`/quotes/${quote.id}/revisions/${selected.revision}/pdf`}
          fileName={selected.number ?? label} onEmail={() => { setPrinting(false); setSheet('share'); }} />
      )}
      <StatusSheet open={sheet === 'status'} onClose={close} quote={quote} />
      <DuplicateSheet open={sheet === 'duplicate'} onClose={close} quote={quote} />
      <LogActivitySheet open={sheet === 'log'} onClose={close} quoteId={quote.id} subtitle={`${quote.buyer.company_name}, ${label}`} />
      {selected && issuedSelected && (
        <ShareSheet
          open={sheet === 'share'} onClose={close} quoteId={quote.id} revision={selected.revision}
          number={selected.number ?? label} buyer={quote.buyer} onLog={can.log ? () => setSheet('log') : undefined}
        />
      )}

      <Sheet open={sheet === 'more'} onClose={close} title={d.moreTitle}>
        <div className="space-y-2">
          <Button variant="secondary" className="w-full" onClick={() => { close(); setPrinting(true); }} disabled={!pdfOk}>
            <Printer className="h-4 w-4" aria-hidden />{pp.open}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => void downloadPdf()} loading={downloading} disabled={!pdfOk}>
            <Download className="h-4 w-4" aria-hidden />{d.downloadPdf}
          </Button>
          {can.duplicate && <Button variant="secondary" className="w-full" onClick={() => setSheet('duplicate')}><Copy className="h-4 w-4" aria-hidden />{d.duplicate}</Button>}
          {can.write && <Button variant="secondary" className="w-full" onClick={() => setSheet('write')}><MailPlus className="h-4 w-4" aria-hidden />{d.writeEmail}</Button>}
        </div>
      </Sheet>

      {selected && issuedSelected && can.email && (
        <DocumentEmailSheet
          open={sheet === 'email'} onClose={close} title={selected.number ?? label}
          draftPath={`/quotes/${quote.id}/revisions/${selected.revision}/email`} sendPath={`/quotes/${quote.id}/revisions/${selected.revision}/send`} extra={{ channel: 'email' }}
          onSent={() => { invalidate(quote.id); close(); }}
        />
      )}
      {can.write && (
        <EmailComposeSheet open={sheet === 'write'} onClose={close} buyerId={quote.buyer_id} buyerName={quote.buyer.company_name} to={quote.buyer.email!.trim()}
          quoteId={quote.id} subject={quote.number ? d.writeEmailSubject(quote.number) : ''} />
      )}

      <Sheet
        open={sheet === 'followup'} onClose={close} title={d.followupTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={saveFollowup.isPending}>{t.common.cancel}</Button>
            <Button className="flex-[2]" disabled={!followup} loading={saveFollowup.isPending} onClick={() => saveFollowup.mutate(followup)}>{d.followupSave}</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <FollowupPicker value={followup} onChange={setFollowup} />
          {quote.next_followup && (
            <Button variant="ghost" className="w-full" disabled={saveFollowup.isPending} onClick={() => saveFollowup.mutate(null)}>{d.followupRemove}</Button>
          )}
        </div>
      </Sheet>

      <Sheet
        open={sheet === 'delete'} onClose={close} title={d.deleteTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={remove.isPending}>{t.common.cancel}</Button>
            <Button variant="danger" className="flex-[2]" loading={remove.isPending} onClick={() => remove.mutate()}>{d.deleteConfirm}</Button>
          </div>
        }
      >
        <p className="text-base text-ink-secondary">{d.deleteHint}</p>
      </Sheet>

      <Sheet
        open={sheet === 'discard'} onClose={close} title={d.discardTitle}
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={close} disabled={discard.isPending}>{t.common.cancel}</Button>
            <Button variant="danger" className="flex-[2]" loading={discard.isPending} onClick={() => discard.mutate()}>{d.discardConfirm}</Button>
          </div>
        }
      >
        <p className="text-base text-ink-secondary">{d.discardHint(label)}</p>
      </Sheet>
    </div>
  );
}
