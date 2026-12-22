/**
 * Top of the Today screen in the design's layout: date and greeting with search and "+ New inquiry"; four tiles (Waiting for your OK,
 * Follow-ups due, Open deals value, Payment awaited); "Needs you", the short list of things only a person can do, each with one button;
 * and beside it Today's rates and the buyer pipeline counts. Money figures are the API's (GET /dashboard open_value and payments);
 * nothing is added up here. Counts (rows, buyers per stage) are only counted.
 * API: GET /approvals, GET /emails (what waits for an OK), GET /buyers/summary (stages), GET /products (reference rates).
 */
import clsx from 'clsx';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui';
import { api } from '@/lib/api';
import type { ChaseRow } from '@/lib/chase';
import { hasRoute } from '@/lib/config';
import { money } from '@/lib/format';
import { useBuyerSummary, useProducts } from '@/lib/hooks';
import type { ApprovalRow, BuyerEmail, CurrencyTotal, Dashboard, Stage } from '@/lib/types';
import { t } from '@/strings';

const c = t.today;
const d = c.desk;

/** "₹9,84,000" or "$12,400 · ₹3,20,000" when there is more than one currency (never added across currencies). */
const totals = (rows: CurrencyTotal[] | undefined) => (rows && rows.length ? rows.map((r) => money(r.total, r.currency)).join(' · ') : null);

/** Badge colours of the "Needs you" kinds. */
const KIND: Record<string, string> = { payment: 'bg-danger-bg text-danger-ink', reply: 'bg-info-bg text-info-ink', quote: 'bg-pi-bg text-pi-ink', followup: 'bg-warning-bg text-warning-ink' };

/** Pipeline groups of buyer stages, in the design's order. */
const GROUPS: { key: string; stages: Stage[]; tone: string }[] = [
  { key: 'new', stages: ['new_lead', 'contacted', 'qualified', 'requirements_received'], tone: 'bg-surface-muted text-ink-muted' },
  { key: 'quoted', stages: ['quotation_sent', 'negotiation'], tone: 'bg-warning-bg text-warning-ink' },
  { key: 'samples', stages: ['sample_requested', 'sample_payment_pending', 'sample_dispatched', 'sample_approved'], tone: 'bg-info-bg text-info-ink' },
  { key: 'po', stages: ['po_received'], tone: 'bg-pi-bg text-pi-ink' },
  { key: 'won', stages: ['won'], tone: 'bg-success-bg text-success-ink' },
  { key: 'lost', stages: ['lost'], tone: 'bg-surface-muted text-ink-muted' },
];

interface Item { kind: keyof typeof KIND; title: string; sub: string; to: string; action: string; primary?: boolean }

/**
 * @param props.greeting — the greeting line. @param props.chase — today's chase rows (overdue first). @param props.dash — GET /dashboard, when live.
 * @param props.onSearch — opens the search palette.
 */
export function TodayDesk({ greeting, chase, dash, onSearch }: { greeting: string; chase: ChaseRow[]; dash?: Dashboard; onSearch: () => void }) {
  const approvals = useQuery({ queryKey: ['approvals'], queryFn: () => api.get<{ data: ApprovalRow[]; total: number }>('/approvals'), enabled: hasRoute('GET', '/approvals') });
  const emails = useQuery({ queryKey: ['emails', 'queue'], queryFn: () => api.get<{ data: BuyerEmail[]; total: number }>('/emails'), enabled: hasRoute('GET', '/emails') });
  const summary = useBuyerSummary().data;
  const products = useProducts({ archived: 'false' }).data ?? [];

  const quotes = approvals.data?.data ?? [];
  const mails = (emails.data?.data ?? []).filter((m) => m.status === 'pending');
  const waiting = quotes.length + mails.length;
  const overdue = chase.filter((r) => r.kind === 'overdue' || r.kind === 'today');
  const toConfirm = dash?.payments?.to_confirm ?? 0;

  const items: Item[] = [
    ...(toConfirm > 0 ? [{ kind: 'payment' as const, title: d.payTitle(toConfirm), sub: d.paySub, to: '/payments', action: d.payAction, primary: true }] : []),
    ...mails.slice(0, 3).map((m) => ({ kind: 'reply' as const, title: m.subject, sub: d.replySub(m.buyer_name ?? m.to, m.created_by_name), to: '/approvals', action: d.review })),
    ...quotes.slice(0, 3).map((q) => ({ kind: 'quote' as const, title: d.quoteTitle(q.buyer_name ?? '', q.draft?.lines.map((l) => l.product_name).join(', ') ?? ''), sub: q.draft ? `${money(q.draft.grand_total, q.draft.currency)} · ${d.waitingOk}` : d.waitingOk, to: '/approvals', action: d.review })),
    ...overdue.slice(0, 3).map((r) => ({ kind: 'followup' as const, title: r.buyer.company_name, sub: r.label, to: r.quoteId ? `/quotes/${r.quoteId}` : `/buyers/${r.buyer.id}`, action: d.open })),
  ];
  const rated = products.filter((p) => p.ref_rate_inr || p.ref_rate_usd).slice(0, 4);
  const unrated = products.filter((p) => !p.ref_rate_inr && !p.ref_rate_usd).slice(0, Math.max(0, 6 - rated.length));
  const dateLine = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date());

  return (
    <div className="space-y-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-muted">{dateLine}</p>
          <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-ink">{greeting}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onSearch} className="flex h-[38px] w-[300px] max-w-full items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-left text-sm text-ink-placeholder hover:border-ink-placeholder">
            <Search className="h-4 w-4" aria-hidden />{d.searchPlaceholder}
          </button>
          <Link to="/inquiries/new" className="tap inline-flex h-[38px] items-center rounded-lg bg-brandgreen px-3.5 text-[13px] font-semibold text-white hover:bg-brandgreen-700">{d.newInquiry}</Link>
        </div>
      </div>

      <section aria-label={c.kpiLabel} className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <Tile to="/approvals" label={d.tileOk} value={String(waiting)} sub={d.tileOkSub(mails.length, quotes.length)} gold={waiting > 0} />
        <Tile to="/follow-ups" label={d.tileFollow} value={String(overdue.length)} sub={overdue.slice(0, 2).map((r) => r.buyer.company_name.split(' ')[0]).join(' · ') || d.none} />
        <Tile to="/quotes?status=sent" label={d.tileOpen} value={totals(dash?.open_value) ?? '—'} sub={dash?.open_value ? d.tileOpenSub(dash.open_value.reduce((n, r) => n + r.count, 0)) : d.notLive} />
        <Tile to="/payments" label={d.tileAwaited} value={totals(dash?.payments?.awaited) ?? (dash?.payments ? money('0', 'INR') : '—')} sub={dash?.payments ? d.tileAwaitedSub(dash.payments.awaited.reduce((n, r) => n + r.count, 0)) : d.notLive} />
      </section>

      <div className="flex flex-wrap items-start gap-[18px]">
        <Card className="min-w-0 flex-[2_1_520px] px-5 py-[18px]">
          <div className="flex items-center justify-between"><h2 className="text-[17px] font-semibold text-ink">{d.needsYou}</h2><Link to="/approvals" className="text-[13px] font-semibold text-brandgreen hover:underline">{d.openInbox}</Link></div>
          {items.length === 0 ? <p className="mt-3 border-t border-line-soft pt-4 text-sm text-ink-muted">{d.allClear}</p> : (
            <ul className="mt-2.5">
              {items.map((it, i) => (
                <li key={i} className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-line-soft py-3.5">
                  <span className={clsx('rounded-md px-2 py-1 text-[11px] font-bold uppercase tracking-[0.06em]', KIND[it.kind])}>{d.kind[it.kind]}</span>
                  <div className="min-w-0 flex-[1_1_260px]"><p className="truncate text-[14.5px] font-semibold text-ink">{it.title}</p><p className="mt-0.5 truncate text-[13px] text-ink-muted">{it.sub}</p></div>
                  <Link to={it.to} className={clsx('tap inline-flex h-9 items-center rounded-lg border px-3.5 text-[13px] font-semibold', it.primary ? 'border-brandgreen bg-brandgreen text-white hover:bg-brandgreen-700' : 'border-brandgreen text-brandgreen hover:bg-brandgreen-50')}>{it.action}</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-[18px]">
          <Card className="px-5 py-[18px]">
            <div className="flex items-center justify-between"><h2 className="text-[17px] font-semibold text-ink">{d.rates}</h2><Link to="/daily-rates" className="text-[13px] font-semibold text-brandgreen hover:underline">{d.update}</Link></div>
            <ul className="mt-2.5 text-sm">
              {[...rated, ...unrated].map((p) => (
                <li key={p.id} className="flex justify-between gap-3 border-t border-line-soft py-2">
                  <span className="truncate text-ink">{p.name}{p.grade ? ` · ${p.grade}` : ''}</span>
                  {p.ref_rate_inr || p.ref_rate_usd
                    ? <b className="whitespace-nowrap tabular-nums text-ink">{p.ref_rate_inr ? money(p.ref_rate_inr, 'INR') : money(p.ref_rate_usd, 'USD')}/kg</b>
                    : <b className="whitespace-nowrap text-harvest-600">{d.blankRate}</b>}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">{d.ratesNote}</p>
          </Card>
          {summary && (
            <Card className="px-5 py-[18px]">
              <h2 className="text-[17px] font-semibold text-ink">{d.pipeline}</h2>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                {GROUPS.map((g) => (
                  <Link key={g.key} to="/pipeline" className={clsx('rounded-lg px-1 py-2.5 hover:opacity-90', g.tone)}>
                    <div className="text-xl font-bold text-ink">{g.stages.reduce((n, st) => n + (summary.stages[st] ?? 0), 0)}</div>
                    <div className="text-[11.5px]">{d.groups[g.key]}</div>
                  </Link>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function Tile({ to, label, value, sub, gold }: { to: string; label: string; value: string; sub: string; gold?: boolean }) {
  return (
    <Link to={to} className="block rounded-xl border border-line bg-surface px-[18px] py-4 shadow-card transition-colors hover:bg-surface-hover">
      <p className="text-[12.5px] font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 truncate text-[28px] font-bold leading-9 tabular-nums text-ink">{value}</p>
      <p className={clsx('truncate text-[12.5px]', gold ? 'text-harvest-600' : 'text-ink-muted')}>{sub}</p>
    </Link>
  );
}
