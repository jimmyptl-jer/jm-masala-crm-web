/**
 * One inquiry: /inquiries/:id, laid out like the PI deal page and the quotation page (owner, 28 Dec 2026: "same UI as the quote for the
 * inquiry too"). Header (phones a paprika card with WhatsApp / Call; desktop the paprika "← Inquiries" link, the big title, the status),
 * the progress strip (received to PI, worked out by the API: `progress`), then on the left the Requested products card with the actions
 * (Create quotation, Draft quote at today's rates, Write e-mail, Edit, Archive / Restore) and the buyer's message and notes; on the right
 * the Status card, the Trade details and the Quotations made from it (each with its step, amount and status).
 * API: GET /inquiries/:id (key ['inquiry', id]), PATCH /inquiries/:id (archive / restore); every change invalidates ['inquiries'].
 * "Draft quote at today's rates": POST /inquiries/:id/draft-quote (the API matches the products and fills the rates from the Daily rates),
 * then the draft opens for checking. "Write e-mail" (owner, 28 Dec 2026): a free-form e-mail to the buyer linked to this inquiry
 * (components/emails/EmailComposeSheet.tsx, POST /emails with `inquiry_id`); the buyer's address and numbers come from GET /buyers/:id
 * (key ['buyer', id], the same as the Buyer page), only where the role may read buyers.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, FilePlus2, MailPlus, Pencil, RotateCcw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { EmailComposeSheet } from '@/components/emails/EmailComposeSheet';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { InquiryStatusPill } from '@/components/inquiries/InquiryStatusPill';
import { Button, Card, ErrorNote, Spinner, StatusBadge, errorMessage, useToast } from '@/components/ui';
import { DealHeader, contactPills } from '@/components/record/DealHeader';
import { StepStrip } from '@/components/record/StepStrip';
import { DeleteForGood } from '@/components/record/DeleteForGood';
import { QuoteStepChip } from '@/components/quote/QuoteSteps';
import { api } from '@/lib/api';
import { date, moneyShort } from '@/lib/format';
import { hasRoute, PROBE_ID } from '@/lib/config';
import type { BuyerDetail as BuyerDetailData, InquiryDetail as InquiryDetailData, PrefillLine, QuoteDetail } from '@/lib/types';
import { t } from '@/strings';

const s = t.inquiries;
const d = s.detail;
const card = 'p-4 md:px-5 md:py-[18px]';
const row = 'flex justify-between gap-3 border-t border-line-soft py-[7px]';
const th = 'border-b-[1.5px] border-ink px-1.5 py-2 font-semibold';
const td = 'border-b border-line-soft px-1.5 py-2.5 align-top';

/** One label / value row of a right-column card; nothing when the value is empty. */
const Row = ({ label, children }: { label: string; children: React.ReactNode }) =>
  children ? <div className={row}><dt className="shrink-0 text-ink-muted">{label}</dt><dd className="min-w-0 break-words text-right text-ink">{children}</dd></div> : null;

export default function InquiryDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ['inquiry', id], queryFn: () => api.get<InquiryDetailData>(`/inquiries/${id}`), enabled: !!id });
  const navigate = useNavigate();
  const [writing, setWriting] = useState(false);
  const readBuyer = hasRoute('GET', `/buyers/${PROBE_ID}`);
  // Write e-mail: only where the role may write e-mails and read the buyer
  const crmMail = hasRoute('POST', '/emails') && readBuyer;
  const buyerId = query.data?.buyer_id;
  const buyer = useQuery({ queryKey: ['buyer', buyerId], queryFn: () => api.get<BuyerDetailData>(`/buyers/${buyerId}`), enabled: readBuyer && !!buyerId });
  const mail = buyer.data?.email?.trim() || null;
  // a draft with today's Daily rates filled in; lines the API could not price are listed in the toast and the quote's history
  const prefill = useMutation({
    mutationFn: () => api.post<QuoteDetail & { prefill: PrefillLine[] }>(`/inquiries/${id}/draft-quote`, {}),
    onSuccess: async (q) => {
      await qc.invalidateQueries({ queryKey: ['quotes'] });
      await qc.invalidateQueries({ queryKey: ['inquiry', id] });
      void qc.invalidateQueries({ queryKey: ['inquiries'] });
      const left = q.prefill.filter((x) => x.status !== 'priced').length;
      toast(left ? t.approvals.draftedPartly(left) : t.approvals.drafted, left ? 'error' : undefined);
      navigate(`/quotes/${q.id}/edit`);
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const archive = useMutation({
    mutationFn: (archived: boolean) => api.patch(`/inquiries/${id}`, { archived }),
    onSuccess: async (_r, archived) => { await qc.invalidateQueries({ queryKey: ['inquiries'] }); await qc.invalidateQueries({ queryKey: ['inquiry', id] }); toast(archived ? s.form.archived : s.form.restored); },
    onError: (e) => toast(errorMessage(e) || t.common.saveFailed, 'error'),
  });
  if (query.isPending) return <Spinner />;
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  const i = query.data;
  const quoteLink = `/quotes/new?buyer=${i.buyer_id}&inquiry=${i.id}`;
  // the strip's steps open their records (owner, 28 Dec 2026): Quoted every quotation from it, Won the won ones, PI raised the orders' PIs
  const asLink = (q: InquiryDetailData['quotes'][number]) => ({ label: q.number ?? q.quote_no ?? t.quoteDetail.draftNumber, to: `/quotes/${q.id}` });
  const won = i.quotes.filter((q) => q.status === 'won' || (i.orders ?? []).some((o) => o.quote_id === q.id));
  const stepLinks = {
    quoted: i.quotes.map(asLink),
    won: won.map(asLink),
    ...(hasRoute('GET', `/orders/${PROBE_ID}`) ? { pi: (i.orders ?? []).map((o) => ({ label: o.pi_no ?? o.order_no, to: `/orders/${o.id}` })) } : {}),
  };
  const title = <><Link to={`/buyers/${i.buyer_id}`} className="hover:underline">{i.buyer_name}</Link> <span className="font-normal opacity-80">· {i.inquiry_code}</span></>;
  const subline = [i.destination_country, `${d.received} ${date(i.inquiry_date)}`, d.productsCount(i.products.length)].filter(Boolean).join(' · ');
  const actions = (
    <>
      {!i.archived && <Link to={quoteLink} className="tap inline-flex items-center gap-2 rounded-lg bg-paprika px-4 text-sm font-semibold text-onpaprika hover:bg-paprika-700"><FilePlus2 className="h-4 w-4" aria-hidden />{d.createQuote}</Link>}
      {hasRoute('POST', `/inquiries/${PROBE_ID}/draft-quote`) && !i.archived && (
        <Button variant="secondary" loading={prefill.isPending} onClick={() => prefill.mutate()}><Sparkles className="h-4 w-4" aria-hidden />{t.approvals.draftFromInquiry}</Button>
      )}
      {crmMail && mail && !i.archived && <Button variant="secondary" onClick={() => setWriting(true)}><MailPlus className="h-4 w-4" aria-hidden />{t.quoteDetail.writeEmail}</Button>}
      <Link to={`/inquiries/${i.id}/edit`} className="tap inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover"><Pencil className="h-4 w-4" aria-hidden />{s.actions.edit}</Link>
      <Button variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(!i.archived)}>{i.archived ? <><RotateCcw className="h-4 w-4" aria-hidden />{s.actions.restore}</> : <><Archive className="h-4 w-4" aria-hidden />{s.actions.archive}</>}</Button>
      <DeleteForGood kind="inquiry" id={i.id} label={i.inquiry_code} />
    </>
  );

  return (
    <div className="space-y-4 md:space-y-5">
      <DealHeader back={{ to: '/inquiries', label: d.back }} title={title} subline={subline} badges={<InquiryStatusPill status={i.status} />}
        contact={contactPills(buyer.data?.whatsapp, buyer.data?.phone)} />
      <StepStrip steps={i.progress} labels={d.steps} label={d.steps.label} links={stepLinks} />
      {i.archived && <p className="rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{d.archivedNote}</p>}
      {archive.isError && <ErrorNote error={archive.error} />}

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className="p-4 md:px-[22px] md:py-5" aria-label={d.products}>
            <h2 className="break-words text-base font-bold text-ink md:text-[17px]">{d.products}</h2>
            {/* phones: one row per product */}
            <ul className="mt-3 divide-y divide-line-soft border-t border-line-soft md:hidden">{i.products.map((l, n) => (
              <li key={n} className="flex justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="break-words text-[14.5px] font-bold text-ink">{l.product_name}{l.grade ? ` · ${l.grade}` : ''}</div>
                  <div className="mt-0.5 break-words text-[12.5px] text-ink-muted">{[l.purity, l.packaging, l.specifications].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="shrink-0 text-right text-[14.5px] font-bold tabular-nums text-ink">{l.quantity} {l.unit}</div>
              </li>
            ))}</ul>
            {/* desktop: the products table */}
            <div className="mt-3.5 hidden overflow-x-auto md:block"><table className="w-full text-left text-sm">
              <thead><tr className="text-[12.5px] text-ink-muted"><th className={th}>{s.form.product}</th><th className={th}>{s.form.purity}</th><th className={`${th} text-right`}>{s.form.quantity}</th><th className={th}>{s.form.packaging}</th><th className={th}>{s.form.specifications}</th></tr></thead>
              <tbody>{i.products.map((l, n) => (
                <tr key={n}>
                  <td className={`${td} font-bold text-ink`}><Link to={`/products/${encodeURIComponent(l.product_name)}`} className="hover:text-paprika hover:underline">{l.product_name}</Link>{l.grade && <span className="block text-[12.5px] font-normal text-ink-muted">{l.grade}</span>}</td>
                  <td className={`${td} text-ink-secondary`}>{l.purity || '—'}</td>
                  <td className={`${td} whitespace-nowrap text-right tabular-nums text-ink`}>{l.quantity} {l.unit}</td>
                  <td className={`${td} text-ink-secondary`}>{l.packaging || '—'}</td>
                  <td className={`${td} text-ink-secondary`}>{l.specifications || '—'}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <div className="mt-3.5 hidden flex-wrap gap-2 md:flex">{actions}</div>
          </Card>
          <div className="flex flex-wrap gap-2 md:hidden">{actions}</div>

          <Card className={card}>
            <h2 className="mb-2 text-base font-bold text-ink">{d.message}</h2>
            <p className="whitespace-pre-wrap text-sm text-ink-secondary">{i.original_message || d.noMessage}</p>
            <h2 className="mb-2 mt-5 text-base font-bold text-ink">{d.notes}</h2>
            <p className="whitespace-pre-wrap text-sm text-ink-secondary">{i.notes || d.noNotes}</p>
          </Card>
        </div>

        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className={card}>
            <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-base font-bold text-ink">{d.statusCard}</h2><InquiryStatusPill status={i.status} /></div>
            <dl className="text-sm">
              <Row label={s.filters.buyer}><Link to={`/buyers/${i.buyer_id}`} className="font-semibold text-paprika hover:underline">{i.buyer_name}</Link></Row>
              <Row label={s.cols.owner}>{i.assigned_name ?? s.unassigned}</Row>
              <Row label={s.cols.followup}>{i.next_followup ? date(i.next_followup) : null}</Row>
              <Row label={s.cols.source}>{i.source ? s.source[i.source] : null}</Row>
              <Row label={d.received}>{date(i.inquiry_date)}</Row>
            </dl>
          </Card>
          <Card className={card} aria-label={d.trade}>
            <h2 className="mb-2 text-base font-bold text-ink">{d.trade}</h2>
            <dl className="text-sm">
              <Row label={s.form.country}>{i.destination_country}</Row>
              <Row label={s.form.port}>{i.destination_port}</Row>
              <Row label={s.form.incoterm}>{i.incoterm}</Row>
              <Row label={s.form.currency}>{i.currency}</Row>
            </dl>
          </Card>
          <Card className={card} aria-label={d.quotes}>
            <h2 className="mb-2 text-base font-bold text-ink">{d.quotes}</h2>
            {i.quotes.length === 0 ? <p className="text-sm text-ink-muted">{d.noQuotesShort}</p> : (
              <ol className="divide-y divide-line-soft">{i.quotes.map((q) => (
                <li key={q.id}>
                  <Link to={`/quotes/${q.id}`} className="flex items-start justify-between gap-3 py-2.5 hover:bg-surface-hover">
                    <div className="min-w-0">
                      <div className="font-bold text-paprika">{q.number ?? q.quote_no ?? t.quoteDetail.draftNumber}</div>
                      <div className="mt-0.5 break-words text-xs text-ink-muted">{q.products || '—'}</div>
                      <QuoteStepChip progress={q.progress} className="mt-0.5 block" />
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-sm font-bold tabular-nums text-ink">{moneyShort(q.grand_total, q.currency)}{q.show_total === false && q.grand_total && <span className="block text-xs font-normal text-ink-muted">{d.fromOptions}</span>}</div>
                      <div className="mt-1"><StatusBadge status={q.status} display={q.display_status} /></div>
                    </div>
                  </Link>
                </li>
              ))}</ol>
            )}
          </Card>
        </div>
      </div>
      {crmMail && mail && <EmailComposeSheet open={writing} onClose={() => setWriting(false)} buyerId={i.buyer_id} buyerName={i.buyer_name} to={mail} inquiryId={i.id} />}
    </div>
  );
}
