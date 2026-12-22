/**
 * The one form behind "Record existing quotation" (`/quotes/record`) and "Record existing PI" (`/orders/record`): a quotation or a
 * Proforma Invoice that was made and sent OUTSIDE the CRM (Gmail / Drive) is entered with its exact printed number, so payments,
 * dispatch, the tax invoice, the challan and receipts can follow it (owner's request, 22 Dec 2026). Administrators only.
 *
 * What the user fills: buyer, (quotes) the inquiry it answers, the number as printed, the date on it, type / currency / Incoterm / ports /
 * payment / delivery / validity, the product lines (LineCard), charges (export CFR / CIF freight and insurance; on a domestic PI the
 * transport charge, no GST), discount, notes, the terms printed on it (one clause per line; empty by default, never the default template),
 * the grand total as printed, and (quotes) where it stands
 * now, or (PI) the quotation it belongs to or "No separate quotation" and the quantity tolerance.
 *
 * Money: nothing is calculated here. The CRM total comes from POST /quotes/calculate (a PI sends `for_pi: true`, so a domestic transport
 * charge counts, and `terms_template_id: null` so no template is applied); the printed total is only compared with it as TEXT after normalising (commas and spaces dropped, two decimals written
 * out), never subtracted. The API checks the total again on save and answers 400 `total_mismatch` with its own sentence.
 * API: POST /quotes/calculate, POST /quotes/record-existing or POST /orders/record-existing; GET /buyers, /products, /inquiries?buyer_id,
 * /quotes?buyer_id, /orders?buyer_id (pickers). Errors: 400 `total_mismatch` on the total, 409 `number_taken` on the number field,
 * other field errors under their inputs, anything else as a note. Success: caches invalidated, toast, then the new quote or deal page.
 *
 * CORRECT mode (`correct` given; owner, 22 Dec 2026): the same form corrects an ISSUED quotation revision or PI in place, keeping its
 * number. It is prefilled from the document; the buyer, type, currency and number cannot change; a required "Reason for the correction";
 * for a recorded document (made outside the CRM) the printed total (and date) stay, for a CRM-made one they are hidden. A confirm dialog
 * comes before PUT /quotes/:id/revisions/:rev/correct or PUT /orders/:id/pi/correct; the caller closes the form on success.
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, Card, Chip, Input, NumberInput, PageHeader, Segmented, Select, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { SearchSelect, type Option } from '@/components/SearchSelect';
import { LineCard } from '@/components/quoteform/LineCard';
import { useInvalidateQuote } from '@/components/quote/shared';
import {
  EXPORT_CURRENCIES, INCOTERMS, buildCalcInput, buildSaveBody, buyerDefaults, chargesApply, emptyForm, formFromRevision, mapServerFields, newLine, newUid, normNum, validateForm,
  type FormState, type LineState,
} from '@/components/quoteform/model';
import { corrections as cs } from '@/strings/corrections';
import { ApiError, api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { money, todayIST } from '@/lib/format';
import { useBuyers, useDebounced, useProducts, useSettings } from '@/lib/hooks';
import { isApprovedProduct } from '@/lib/products';
import { CONTAINER_TYPES } from '@/lib/types';
import type { CalcResult, ContainerType, Currency, DraftInput, Incoterm, Inquiry, OrderDetailT, OrderRow, Product, QuoteDetail, QuoteList, QuoteType, RecordedQuoteStatus, Revision } from '@/lib/types';
import { t } from '@/strings';

const s = t.recordExisting;
const f = t.quoteForm;

export type RecordKind = 'quote' | 'pi';

/**
 * The printed total written the way the API writes money ('843150.00'), for a TEXT comparison only: spaces, commas and a currency sign
 * are dropped, leading zeros of the whole part and trailing zeros past two decimals removed, the fraction padded to two places.
 * No arithmetic. Returns null when what is left is not a plain decimal.
 */
export function normaliseTotal(raw: string): string | null {
  const v = raw.replace(/[\s,₹$]|US\$|INR|USD|EUR|GBP|AED/g, '');
  const m = /^(\d*)(?:\.(\d*))?$/.exec(v);
  if (!m || (!m[1] && !m[2])) return null;
  const whole = (m[1] ?? '').replace(/^0+(?=\d)/, '') || '0';
  const frac = (m[2] ?? '').replace(/0+$/, '');
  return `${whole}.${frac.padEnd(2, '0')}`;
}

/** One numbered card of the form. */
function Section({ title, children, columns }: { title: string; children: ReactNode; columns?: boolean }) {
  return (
    <Card className="p-4 md:p-5">
      <h2 className="mb-3 text-[17px] font-bold leading-6 text-ink">{title}</h2>
      <div className={columns ? 'grid gap-3 md:grid-cols-2 md:gap-x-4' : 'space-y-3'}>{children}</div>
    </Card>
  );
}

/** What correct mode works on: an issued quote revision or an order's issued PI; `onDone` runs after the save, `onCancel` on Back. */
export type CorrectTarget =
  | { kind: 'quote'; quote: QuoteDetail; revision: Revision; onDone: (q: QuoteDetail) => void; onCancel: () => void }
  | { kind: 'pi'; order: OrderDetailT; onDone: (o: OrderDetailT) => void; onCancel: () => void };

/** '0.00' shows as an empty box, as the quote form does. */
const blankZero = (v: string | null | undefined) => (!v || Number(v) === 0 ? '' : v);
/** The India calendar date of an ISO time (date formatting only). */
const istDate = (iso: string | null) => (iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(iso)) : todayIST());

/** The form filled from an order's issued PI (for correct mode). */
function formFromPi(o: OrderDetailT): FormState {
  const p = o.pi;
  return {
    buyer_id: o.buyer_id, type: o.type, currency: p.currency as Currency, incoterm: (p.incoterm ?? '') as Incoterm | '', port_loading: p.port_loading ?? '', port_discharge: p.port_discharge ?? '',
    payment_terms: p.payment_terms ?? '', paymentOther: false, delivery_time: p.delivery_time ?? '', container_count: p.container_count ? String(p.container_count) : '',
    container_type: (p.container_type ?? '') as ContainerType | '', validity: String(p.validity_days), freight: blankZero(p.freight), insurance: blankZero(p.insurance), discount: blankZero(p.discount),
    notes: p.notes ?? '', terms: undefined, terms_template_id: '',
    lines: p.lines.length ? p.lines.map((l) => ({ uid: newUid(), product_id: l.product_id, packing: l.packing ?? '', packingOther: false, quantity: l.quantity, rate: l.rate, cost_rate: '' })) : [newLine()],
  };
}

export function RecordExistingForm({ kind, correct }: { kind: RecordKind; correct?: CorrectTarget }) {
  const pi = kind === 'pi';
  const route = pi ? '/orders/record-existing' : '/quotes/record-existing';
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const invalidateQuote = useInvalidateQuote();
  const buyersQ = useBuyers();
  const productsQ = useProducts();
  const settingsQ = useSettings();

  // correct mode: the document being corrected (its number, date, total, terms) and whether it was recorded from outside the CRM
  const fixed = correct?.kind === 'quote'
    ? { number: correct.revision.number ?? '', issued_at: correct.revision.issued_at, total: correct.revision.grand_total, terms: correct.revision.terms, external: !!correct.revision.external }
    : correct?.kind === 'pi'
      ? { number: correct.order.pi.number ?? '', issued_at: correct.order.pi.issued_at, total: correct.order.pi.grand_total, terms: correct.order.pi.terms, external: !!(correct.order.pi.external ?? correct.order.external) }
      : null;
  // the printed number, date and total are asked for when recording, and when correcting a recorded document
  const recorded = !fixed || fixed.external;
  const correctRoute = correct?.kind === 'quote' ? `/quotes/${correct.quote.id}/revisions/${correct.revision.revision}/correct` : correct?.kind === 'pi' ? `/orders/${correct.order.id}/pi/correct` : '';

  const [form, setForm] = useState<FormState>(() => (correct?.kind === 'quote' ? { ...formFromRevision(correct.quote, correct.revision), terms: undefined, terms_template_id: '' } : correct?.kind === 'pi' ? formFromPi(correct.order) : emptyForm()));
  const [number, setNumber] = useState(fixed?.number ?? '');
  const [issuedOn, setIssuedOn] = useState(fixed ? istDate(fixed.issued_at) : todayIST());
  const [printed, setPrinted] = useState(fixed?.external ? fixed.total : '');
  const [termsText, setTermsText] = useState((fixed?.terms ?? []).join('\n'));
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<RecordedQuoteStatus>('sent');
  const [inquiryId, setInquiryId] = useState('');
  const [quoteId, setQuoteId] = useState('');
  const [noQuote, setNoQuote] = useState(false);
  const [tolerance, setTolerance] = useState(correct?.kind === 'pi' ? String(correct.order.tolerance_pct) : '2');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [errorTick, setErrorTick] = useState(0);
  const validityDefaulted = useRef(!!correct);

  // the validity days default from Settings, once
  useEffect(() => {
    if (validityDefaulted.current || !settingsQ.data) return;
    validityDefaulted.current = true;
    setForm((x) => (x.validity === '' ? { ...x, validity: String(settingsQ.data.validity_days) } : x));
  }, [settingsQ.data]);
  // after errors render, bring the first one into view
  useEffect(() => { if (errorTick) formRef.current?.querySelector('p[role="alert"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [errorTick]);

  const clear = (keys: string[]) => setErrors((e) => (keys.some((k) => k in e) ? Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))) : e));
  const upd = (patch: Partial<FormState>) => { setForm((x) => ({ ...x, ...patch })); clear(Object.keys(patch)); };
  const updLine = (uid: string, patch: Partial<LineState>, keys: string[] = []) => {
    const i = form.lines.findIndex((l) => l.uid === uid);
    setForm((x) => ({ ...x, lines: x.lines.map((l) => (l.uid === uid ? { ...l, ...patch } : l)) }));
    clear([...keys.map((k) => `lines.${i}.${k}`), 'lines']);
  };

  // ---- pickers ----
  const buyers = buyersQ.data ?? [];
  const buyer = buyers.find((b) => b.id === form.buyer_id);
  const buyerOptions: Option[] = useMemo(() => buyers.filter((b) => !b.archived).map((b) => ({ value: b.id, label: b.company_name, sub: [b.city, b.country].filter(Boolean).join(', ') || t.common.type[b.type] })), [buyers]);
  const productMap = useMemo(() => new Map<string, Product>((productsQ.data ?? []).filter((p) => isApprovedProduct(p.name)).map((p) => [p.id, p])), [productsQ.data]);
  const catalogue = useMemo(() => [...productMap.values()].filter((p) => !p.archived && (p.status ?? 'active') === 'active'), [productMap]);

  const inquiriesQ = useQuery({
    queryKey: ['inquiries', { buyer_id: form.buyer_id }],
    queryFn: () => api.get<{ data: Inquiry[] }>(`/inquiries?buyer_id=${form.buyer_id}`).then((r) => r.data),
    enabled: !pi && !!form.buyer_id && hasRoute('GET', '/inquiries'),
  });
  // PI: this buyer's issued quotations (not lost) that have no open order
  const quotesQ = useQuery({
    queryKey: ['quotes', 'record-pi', form.buyer_id],
    queryFn: () => api.get<QuoteList>(`/quotes?buyer_id=${form.buyer_id}&limit=200`),
    enabled: pi && !!form.buyer_id,
  });
  const ordersQ = useQuery({
    queryKey: ['orders', 'record-pi', form.buyer_id],
    queryFn: () => api.get<{ data: OrderRow[] }>(`/orders?buyer_id=${form.buyer_id}&limit=200`),
    enabled: pi && !!form.buyer_id,
  });
  const quoteOptions = useMemo(() => {
    const taken = new Set((ordersQ.data?.data ?? []).filter((o) => o.status !== 'cancelled').map((o) => o.quote_id));
    return (quotesQ.data?.data ?? []).filter((q) => q.current_revision !== null && q.status !== 'lost' && !taken.has(q.id));
  }, [quotesQ.data, ordersQ.data]);

  const pickBuyer = (id: string) => {
    const b = buyers.find((x) => x.id === id);
    if (!b) return;
    setForm((x) => ({ ...x, ...buyerDefaults(b), buyer_id: b.id, terms: undefined }));
    setInquiryId('');
    setQuoteId('');
    clear(['buyer_id', 'quote_id', 'inquiry_id']);
  };
  const changeType = (type: QuoteType) => {
    if (type === form.type) return;
    const domestic = type === 'domestic';
    const d = buyer ? buyerDefaults(buyer) : null;
    upd({ type, terms: undefined, currency: domestic ? 'INR' : d && d.type === 'export' ? d.currency : 'USD', incoterm: domestic ? '' : form.incoterm || (d && d.type === 'export' ? d.incoterm : '') });
  };

  // ---- the body: the quote form's body, plus (PI) the domestic transport charge, which the quote body leaves at 0 ----
  const domestic = form.type === 'domestic';
  const charges = chargesApply(form.type, form.incoterm);
  const transport = pi && domestic;
  // the printed clauses, one per line (never the default template): sent as `terms` with `terms_template_id: null`
  const termLines = termsText.split('\n').map((x) => x.trim()).filter(Boolean);
  const withTransport = (body: DraftInput): DraftInput => ({ ...(transport ? { ...body, freight: normNum(form.freight) || '0', insurance: '0' } : body), terms: termLines, terms_template_id: null });

  // ---- live CRM total (debounced; nothing saved) ----
  const calcInput = buildCalcInput(form);
  const calcKey = JSON.stringify(calcInput ? { ...withTransport(calcInput.body), ...(pi ? { for_pi: true } : {}) } : null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const calcBody = useMemo(() => (calcInput ? { body: { ...withTransport(calcInput.body), ...(pi ? { for_pi: true } : {}) }, uids: calcInput.uids } : null), [calcKey]);
  const debounced = useDebounced(calcBody, 400);
  const calcQ = useQuery({
    queryKey: ['quote-calc', 'record', debounced?.body, debounced?.uids],
    queryFn: async () => ({ calc: await api.post<CalcResult>('/quotes/calculate', debounced!.body), uids: debounced!.uids }),
    enabled: !!debounced,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  });
  const calc = calcBody ? calcQ.data?.calc : undefined;
  const calcPending = !!calcBody && (calcBody !== debounced || calcQ.isFetching);
  const calcLineFor = (uid: string) => { const i = calcQ.data?.uids.indexOf(uid) ?? -1; return i >= 0 ? calc?.lines[i] : undefined; };
  const typed = normaliseTotal(printed);
  const match = calc && typed !== null && !calcPending ? calc.grand_total === typed : null;

  // ---- save ----
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const local: Record<string, string> = validateForm(form);
    if (!fixed && !number.trim()) local.number = s.numberRequired;
    if (recorded && !issuedOn) local.issued_on = s.issuedOnRequired;
    if (recorded && typed === null) local.document_total = s.printedTotalRequired;
    if (!fixed && pi && !noQuote && !quoteId) local.quote_id = s.quotationRequired;
    if (fixed && (reason.trim().length < 3 || reason.trim().length > 300)) local.reason = cs.reasonRequired;
    if (termLines.length > 30) local.terms = s.termsTooMany;
    else if (termLines.some((x) => x.length > 1000)) local.terms = s.termsTooLong;
    if (Object.keys(local).length) { setErrors(local); setFormError(null); setErrorTick((n) => n + 1); toast(s.fixHighlighted, 'error'); return; }
    // correcting: say what happens first (same number, old version kept)
    if (fixed) setConfirming(true);
    else void save();
  };
  const save = async () => {
    const { body, sentIdx } = buildSaveBody(form);
    const common = { ...withTransport(body), ...(recorded ? { issued_on: issuedOn, document_total: typed! } : {}) };
    const tol = /^\d+$/.test(tolerance.trim()) ? parseInt(tolerance.trim(), 10) : undefined; // whole percent, not money
    setBusy(true);
    try {
      if (correct) {
        const payload = { ...common, reason: reason.trim(), ...(pi && tol !== undefined ? { tolerance_pct: tol } : {}) };
        if (correct.kind === 'quote') {
          const quote = await api.put<QuoteDetail>(correctRoute, payload);
          qc.setQueryData(['quote', quote.id], quote);
          invalidateQuote(quote.id);
          correct.onDone(quote);
        } else {
          const order = await api.put<OrderDetailT>(correctRoute, payload);
          void qc.invalidateQueries({ queryKey: ['orders'] });
          void qc.invalidateQueries({ queryKey: ['payments'] });
          correct.onDone(order);
        }
        toast(cs.saved(fixed!.number));
      } else if (pi) {
        const order = await api.post<OrderDetailT>(route, { ...common, pi_number: number.trim(), ...(tol !== undefined ? { tolerance_pct: tol } : {}), ...(noQuote ? { no_quote: true } : { quote_id: quoteId }) });
        void qc.invalidateQueries({ queryKey: ['orders'] });
        void qc.invalidateQueries({ queryKey: ['payments'] });
        invalidateQuote(noQuote ? undefined : quoteId);
        toast(s.savedPi(order.pi.number ?? number.trim()));
        navigate(`/orders/${order.id}`, { replace: true });
      } else {
        const quote = await api.post<QuoteDetail>(route, { ...common, number: number.trim(), status, ...(inquiryId ? { inquiry_id: inquiryId } : {}) });
        qc.setQueryData(['quote', quote.id], quote);
        invalidateQuote(quote.id);
        toast(s.savedQuote(quote.number ?? number.trim()));
        navigate(`/quotes/${quote.id}`, { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        const { errors: mapped, other } = mapServerFields(err.fields, sentIdx);
        // the record-only inputs have their own boxes; the API names the number `number` (quote) or `pi_number` (PI)
        for (const k of ['number', 'pi_number', 'issued_on', 'document_total', 'terms', 'status', 'quote_id', 'no_quote', 'inquiry_id', 'tolerance_pct', 'reason']) {
          const msg = err.fields[k];
          if (!msg) continue;
          mapped[k === 'pi_number' ? 'number' : k === 'no_quote' ? 'quote_id' : k] = msg;
          const i = other.indexOf(msg);
          if (i >= 0) other.splice(i, 1);
        }
        setErrors(mapped);
        setFormError(other.length ? other.join(' ') : Object.keys(mapped).length ? null : errorMessage(err));
        setErrorTick((n) => n + 1);
        toast(err.code === 'total_mismatch' || err.code === 'number_taken' ? errorMessage(err) : s.fixHighlighted, 'error');
      } else {
        setFormError(errorMessage(err));
        toast(errorMessage(err), 'error');
      }
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  if (!hasRoute(correct ? 'PUT' : 'POST', correct ? correctRoute : route)) return <p className="rounded-xl border border-line bg-surface p-4 text-sm text-ink-secondary">{s.notAvailable}</p>;
  if (buyersQ.isPending || productsQ.isPending) return <Spinner />;
  const cur = domestic ? 'INR' : form.currency;

  return (
    <form ref={formRef} onSubmit={submit} className="mx-auto max-w-4xl space-y-4 pb-8" noValidate>
      {correct
        ? <button type="button" onClick={correct.onCancel} className="tap inline-flex items-center text-[13px] font-semibold text-paprika hover:underline">← {cs.back}</button>
        : <Link to={pi ? '/orders' : '/quotes'} className="text-[13px] font-semibold text-paprika hover:underline">← {pi ? s.backDeals : s.backQuotes}</Link>}
      <PageHeader title={fixed ? (pi ? cs.piTitle(fixed.number) : cs.quoteTitle(fixed.number)) : pi ? s.piTitle : s.quoteTitle} subtitle={fixed ? cs.subtitle : pi ? s.piSubtitle : s.quoteSubtitle} />

      <Section title={s.buyerSection} columns>
        <div className="md:col-span-2">
          {fixed
            ? <Input label={cs.buyerFixed} value={buyer?.company_name ?? (correct?.kind === 'pi' ? correct.order.buyer_name ?? '' : correct?.kind === 'quote' ? correct.quote.buyer.company_name : '')} readOnly disabled />
            : <SearchSelect label={f.buyer} value={form.buyer_id} options={buyerOptions} onChange={pickBuyer} placeholder={f.buyerPlaceholder} searchPlaceholder={f.buyerSearch} emptyText={f.noBuyers} error={errors.buyer_id} />}
        </div>
        {!fixed && !pi && form.buyer_id && (
          <Select label={s.inquiry} optional value={inquiryId} error={errors.inquiry_id} onChange={(e) => { setInquiryId(e.target.value); clear(['inquiry_id']); }}>
            <option value="">{s.inquiryNone}</option>
            {(inquiriesQ.data ?? []).filter((i) => !i.archived).map((i) => <option key={i.id} value={i.id}>{[i.inquiry_code, i.inquiry_date, i.products.map((p) => p.product_name).join(', ')].filter(Boolean).join(' · ')}</option>)}
          </Select>
        )}
        {!fixed && pi && form.buyer_id && (
          <div className="space-y-2 md:col-span-2">
            <Select label={s.quotation} value={noQuote ? '' : quoteId} disabled={noQuote} error={errors.quote_id} hint={quoteOptions.length ? s.quotationHint : s.quotationNone}
              onChange={(e) => { setQuoteId(e.target.value); clear(['quote_id']); }}>
              <option value="">{s.quotationChoose}</option>
              {quoteOptions.map((q) => <option key={q.id} value={q.id}>{[q.number ?? q.quote_no, t.common.status[q.status], q.grand_total ? money(q.grand_total, q.currency) : null].filter(Boolean).join(' · ')}</option>)}
            </Select>
            <label className="flex min-h-11 items-start gap-2 text-sm text-ink">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-paprika" checked={noQuote} onChange={(e) => { setNoQuote(e.target.checked); if (e.target.checked) setQuoteId(''); clear(['quote_id']); }} />
              <span><span className="font-bold">{s.noQuote}</span><span className="block text-xs text-ink-muted">{s.noQuoteHint}</span></span>
            </label>
          </div>
        )}
      </Section>

      <Section title={s.documentSection} columns>
        {fixed
          ? <Input label={cs.numberFixed} value={number} readOnly disabled />
          : <Input label={pi ? s.piNumber : s.quoteNumber} value={number} maxLength={60} placeholder={pi ? s.numberPlaceholderPi : s.numberPlaceholderQuote} hint={s.numberHint} error={errors.number}
            onChange={(e) => { setNumber(e.target.value); clear(['number']); }} />}
        {recorded && <Input label={s.issuedOn} type="date" value={issuedOn} max={todayIST()} error={errors.issued_on} onChange={(e) => { setIssuedOn(e.target.value); clear(['issued_on']); }} />}
        {!fixed && !pi && (
          <div className="md:col-span-2">
            <Segmented label={s.status} value={status} onChange={setStatus} options={(['sent', 'negotiating', 'won'] as const).map((v) => ({ value: v, label: s.statusOptions[v]! }))} />
          </div>
        )}
        {pi && <NumberInput label={s.tolerance} value={tolerance} decimals={0} error={errors.tolerance_pct} onChange={(v) => { setTolerance(v); clear(['tolerance_pct']); }} />}
      </Section>

      <Section title={s.termsSection} columns>
        {!fixed && <div className="md:col-span-2">
          <Segmented label={f.typeLabel} value={form.type} onChange={changeType} options={[{ value: 'export', label: t.common.type.export }, { value: 'domestic', label: t.common.type.domestic }]} />
        </div>}
        {!domestic && <>
          {/* correcting: the currency cannot change (that is a new document) */}
          <Select label={f.currency} value={form.currency} disabled={!!fixed} error={errors.currency} onChange={(e) => upd({ currency: e.target.value as FormState['currency'] })}>
            {EXPORT_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Select label={f.incoterm} value={form.incoterm} error={errors.incoterm} onChange={(e) => upd({ incoterm: e.target.value as FormState['incoterm'] })}>
            <option value="">{f.incotermChoose}</option>
            {INCOTERMS.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
          <Input label={form.incoterm === 'EXW' ? f.placeOfPickup : f.portLoading} value={form.port_loading} error={errors.port_loading} onChange={(e) => upd({ port_loading: e.target.value })} />
          <Input label={f.portDischarge} value={form.port_discharge} error={errors.port_discharge} onChange={(e) => upd({ port_discharge: e.target.value })} />
          <NumberInput label={f.containerCount} optional decimals={0} value={form.container_count} error={errors.container_count} onChange={(v) => upd({ container_count: v })} />
          <Select label={f.containerType} value={form.container_type} error={errors.container_type} onChange={(e) => upd({ container_type: e.target.value as FormState['container_type'] })}>
            <option value="">{f.containerNone}</option>
            {CONTAINER_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </>}
        <Textarea label={f.paymentTerms} rows={2} value={form.payment_terms} error={errors.payment_terms} wrapperClassName="md:col-span-2" onChange={(e) => upd({ payment_terms: e.target.value })} />
        <Input label={f.deliveryTime} value={form.delivery_time} error={errors.delivery_time} onChange={(e) => upd({ delivery_time: e.target.value })} />
        <NumberInput label={f.validityDays} decimals={0} value={form.validity} error={errors.validity_days} onChange={(v) => upd({ validity: v })} />
        <Textarea label={s.terms} optional rows={5} value={termsText} hint={s.termsHint} error={errors.terms} wrapperClassName="md:col-span-2" onChange={(e) => { setTermsText(e.target.value); clear(['terms']); }} />
      </Section>

      <Section title={s.productsSection}>
        {errors.lines && <p role="alert" className="text-sm font-bold text-danger-ink">{errors.lines}</p>}
        {form.lines.map((l, i) => (
          <LineCard key={l.uid} index={i} line={l} product={productMap.get(l.product_id)} catalogue={catalogue} currency={cur} type={form.type} buyerId={form.buyer_id} showCost={false}
            calcLine={calcLineFor(l.uid)} canRemove={form.lines.length > 1}
            errors={{ product_id: errors[`lines.${i}.product_id`], packing: errors[`lines.${i}.packing`], quantity: errors[`lines.${i}.quantity`], rate: errors[`lines.${i}.rate`] }}
            onChange={(patch, keys) => updLine(l.uid, patch, keys)}
            onProduct={(id) => updLine(l.uid, { product_id: id, packing: productMap.get(id)?.packing_options[0] ?? '', packingOther: false, cost_rate: '' }, ['product_id', 'packing'])}
            onDuplicate={() => setForm((x) => { const j = x.lines.findIndex((y) => y.uid === l.uid); return { ...x, lines: [...x.lines.slice(0, j + 1), { ...l, uid: newLine().uid }, ...x.lines.slice(j + 1)] }; })}
            onRemove={() => { setForm((x) => ({ ...x, lines: x.lines.length > 1 ? x.lines.filter((y) => y.uid !== l.uid) : x.lines })); setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('lines')))); }} />
        ))}
        <Button variant="secondary" onClick={() => { setForm((x) => ({ ...x, lines: [...x.lines, newLine()] })); clear(['lines']); }}><Plus className="h-4 w-4" aria-hidden />{f.addProduct}</Button>
      </Section>

      <Section title={s.chargesSection} columns>
        {charges && <>
          <NumberInput label={f.freight(cur)} value={form.freight} error={errors.freight} onChange={(v) => upd({ freight: v })} />
          <NumberInput label={f.insurance(cur)} value={form.insurance} error={errors.insurance} onChange={(v) => upd({ insurance: v })} />
        </>}
        {transport && <NumberInput label={s.transport(cur)} value={form.freight} hint={s.transportHint} error={errors.freight} wrapperClassName="md:col-span-2" onChange={(v) => upd({ freight: v })} />}
        <NumberInput label={f.discount(cur)} value={form.discount} error={errors.discount} onChange={(v) => upd({ discount: v })} />
        <Textarea label={f.notes} optional rows={2} value={form.notes} error={errors.notes} wrapperClassName="md:col-span-2" onChange={(e) => upd({ notes: e.target.value })} />
      </Section>

      <Section title={s.totalSection}>
        {recorded && <Input label={s.printedTotal(cur)} inputMode="decimal" value={printed} hint={s.printedTotalHint} error={errors.document_total} onChange={(e) => { setPrinted(e.target.value); clear(['document_total']); }} />}
        {!calcBody ? <p className="text-sm text-ink-muted">{s.waitingTotal}</p> : (
          <div className="space-y-2 rounded-lg border border-line bg-surface-muted p-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {calc && <>
                <dt className="text-ink-muted">{f.subtotal}</dt><dd className="text-right tabular-nums">{money(calc.subtotal, cur)}</dd>
                {calc.discount !== '0.00' && <><dt className="text-ink-muted">{f.discount(cur)}</dt><dd className="text-right tabular-nums">-{money(calc.discount, cur)}</dd></>}
                {calc.gst_total !== '0.00' && <><dt className="text-ink-muted">{f.gst}</dt><dd className="text-right tabular-nums">{money(calc.gst_total, cur)}</dd></>}
                {calc.freight !== '0.00' && <><dt className="text-ink-muted">{transport ? t.orders.transport : t.orders.freight}</dt><dd className="text-right tabular-nums">{money(calc.freight, cur)}</dd></>}
                {calc.insurance !== '0.00' && <><dt className="text-ink-muted">{t.orders.insurance}</dt><dd className="text-right tabular-nums">{money(calc.insurance, cur)}</dd></>}
                {calc.round_off !== '0.00' && <><dt className="text-ink-muted">{f.roundOff}</dt><dd className="text-right tabular-nums">{money(calc.round_off, cur)}</dd></>}
              </>}
            </dl>
            <div className="grid grid-cols-2 gap-3 border-t border-line pt-2">
              <div><div className="text-xs font-bold text-ink-muted">{s.crmTotal}</div><div className="text-lg font-bold tabular-nums text-ink">{calcPending && !calc ? f.calculating : money(calc?.grand_total, cur)}</div></div>
              {recorded && <div><div className="text-xs font-bold text-ink-muted">{s.documentTotal}</div><div className="text-lg font-bold tabular-nums text-ink">{typed !== null ? money(typed, cur) : '—'}</div></div>}
            </div>
            <div aria-live="polite">
              {calcQ.isError && <p className="text-sm text-danger-ink">{f.calcFailed} {errorMessage(calcQ.error)}</p>}
              {calcPending && <span className="text-xs text-ink-muted">{f.calculating}</span>}
              {recorded && match === true && <Chip tone="success">{s.matches}</Chip>}
              {recorded && match === false && <><Chip tone="danger">{s.doesNotMatch}</Chip><p className="mt-1 text-xs text-ink-muted">{s.totalHelp}</p></>}
            </div>
            {calc && calc.warnings.length > 0 && <ul className="list-disc pl-5 text-xs text-warning-ink">{calc.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
          </div>
        )}
      </Section>

      {fixed && (
        <Section title={cs.reason}>
          <Textarea label={cs.reason} rows={2} maxLength={300} value={reason} hint={cs.reasonHint} error={errors.reason} onChange={(e) => { setReason(e.target.value); clear(['reason']); }} />
        </Section>
      )}

      {formError && <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm font-bold text-danger-ink">{formError}</p>}
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>{fixed ? cs.save : pi ? s.savePi : s.saveQuote}</Button>
      </div>

      {fixed && (
        <Sheet open={confirming} onClose={() => setConfirming(false)} title={cs.confirmTitle}
          footer={<div className="flex gap-2">
            <Button variant="secondary" className="flex-1" disabled={busy} onClick={() => setConfirming(false)}>{cs.cancel}</Button>
            <Button className="flex-[2]" loading={busy} onClick={() => void save()}>{cs.confirmYes}</Button>
          </div>}>
          <p className="text-base text-ink-secondary">{cs.confirmText(fixed.number)}</p>
        </Sheet>
      )}
    </form>
  );
}
