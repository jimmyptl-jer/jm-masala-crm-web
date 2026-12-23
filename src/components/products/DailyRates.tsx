/**
 * Daily rates: the per-kg price list, shown on the Daily rates page (/daily-rates), as the "Daily rates" tab of the Products & Pricing page and
 * as the Daily rates tab of the dashboard (`embedded`). It lists product by product: a heading band with the product name, and below it one row per
 * active grade with its price per kilogram in USD and INR, the date the rate was last set and a History button. An administrator edits the rates in place (the rows that
 * changed are highlighted) and saves them all together with PUT /daily-rates; everyone else sees them read-only. The rates are the same two
 * fields the product form edits (ref_rate_usd, ref_rate_inr), so this tab and the Products page always agree. "Add grade" opens the product's
 * own edit page and "Add product" the new-product page.
 * Both prices (owner, 23 Dec 2026): a grade's USD and INR prices are each used as saved; an empty one is shown as the price worked out from
 * the other at today's dollar rate (POST /fx-rate/convert: the API converts, this screen never does money maths), which is also what quotes
 * use. "Fill empty prices" copies those worked-out prices into the empty boxes, to check and save.
 * API: GET /products (useProducts, key ['products', opts]), PUT /daily-rates, GET /products/:id/rate-history (useRateHistory),
 * POST /fx-rate/convert (key ['fx-convert', 'daily-rates', …]).
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { History, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { PriceListSheet } from '@/components/products/PriceListSheet';
import { group } from '@/components/products/shared';
import { Button, EmptyState, ErrorNote, Sheet, Spinner, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { hasRoute, LIVE_MODE } from '@/lib/config';
import { date, money } from '@/lib/format';
import { useDebounced, useProducts, useRateHistory } from '@/lib/hooks';
import { isApprovedProduct } from '@/lib/products';
import type { Product } from '@/lib/types';
import { t } from '@/strings';
import { dualPrice as dp } from '@/strings/dualPrice';

const s = t.products;
const numberOk = (v: string) => /^\d*(\.\d{0,2})?$/.test(v);
const CELL = 'border-t border-line px-3 py-2.5';
const input = 'h-10 w-28 rounded-lg border border-line-input bg-surface px-2 text-right text-sm tabular-nums text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20';
/** A blank rate is shown in gold ("fill this in", PhoneRates). */
const blank = 'border-[1.5px] border-harvest bg-harvest-50';
/** The phone input: bigger, 16 px text so the phone does not zoom. */
const phoneInput = 'min-h-[46px] w-full min-w-0 rounded-[10px] border border-line-input bg-surface px-3 text-right text-base font-bold tabular-nums text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20';

interface Draft { usd: string; inr: string }
const draftOf = (p: Product): Draft => ({ usd: p.ref_rate_usd ?? '', inr: p.ref_rate_inr ?? '' });
const gradeLabel = (p: Product) => p.grade ?? p.name;
/** A typed price that counts: a number above 0 ("", "0", "0.00" and "5." while typing do not). */
const priced = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && /[1-9]/.test(v);

/** The answer of POST /fx-rate/convert. */
interface Converted { values: (string | null)[]; rate: string; rate_date: string | null; is_today: boolean }
/** The worked-out prices of the grades with one price only: id -> the missing price, plus the dollar rate used. */
interface AutoPrices { usd: Map<string, string>; inr: Map<string, string>; rate: string; rate_date: string | null; is_today: boolean }

/**
 * Asks the API for the missing price of every grade that has only one: rupees to dollars for the grades with an INR price and no USD price,
 * dollars to rupees the other way. null while there is nothing to convert; `noRate` when no dollar rate is saved.
 */
function useAutoPrices(list: { id: string; usd: string; inr: string }[]) {
  const toUsd = list.filter((x) => priced(x.inr) && !x.usd.trim());
  const toInr = list.filter((x) => priced(x.usd) && !x.inr.trim());
  const key = useDebounced(JSON.stringify([toUsd.map((x) => [x.id, x.inr]), toInr.map((x) => [x.id, x.usd])]), 400);
  return useQuery({
    queryKey: ['fx-convert', 'daily-rates', key],
    enabled: hasRoute('POST', '/fx-rate/convert') && (toUsd.length > 0 || toInr.length > 0),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<AutoPrices | 'noRate'> => {
      const [a, b] = JSON.parse(key) as [[string, string][], [string, string][]];
      try {
        const empty: Converted = { values: [], rate: '', rate_date: null, is_today: false };
        const [u, i] = await Promise.all([
          a.length ? api.post<Converted>('/fx-rate/convert', { from: 'INR', to: 'USD', values: a.map((x) => x[1]) }) : Promise.resolve(empty),
          b.length ? api.post<Converted>('/fx-rate/convert', { from: 'USD', to: 'INR', values: b.map((x) => x[1]) }) : Promise.resolve(empty),
        ]);
        const head = a.length ? u : i;
        return {
          usd: new Map(a.map((x, n) => [x[0], u.values[n] ?? ''] as const).filter((x) => priced(x[1]))),
          inr: new Map(b.map((x, n) => [x[0], i.values[n] ?? ''] as const).filter((x) => priced(x[1]))),
          rate: head.rate, rate_date: head.rate_date, is_today: head.is_today,
        };
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) return 'noRate';
        throw e;
      }
    },
  });
}

/** Sheet with the day-by-day rates of one grade. */
function HistorySheet({ grade, onClose }: { grade: Product | null; onClose: () => void }) {
  const history = useRateHistory(grade?.id ?? null);
  return (
    <Sheet open={!!grade} onClose={onClose} title={grade ? s.dailyHistoryTitle(`${grade.name} · ${gradeLabel(grade)}`) : s.dailyHistory}>
      {history.isPending ? <Spinner /> : history.isError ? <ErrorNote error={history.error} onRetry={() => void history.refetch()} /> : history.data.length === 0 ? <p className="text-sm text-ink-muted">{s.dailyHistoryNone}</p> : (
        <table className="rt w-full text-left text-sm">
          <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="py-2 font-medium">{s.dailySet}</th><th className="py-2 text-right font-medium">{s.dailyUsd}</th><th className="py-2 text-right font-medium">{s.dailyInr}</th><th className="py-2 pl-4 font-medium">{s.dailyBy}</th></tr></thead>
          <tbody>{history.data.map((h) => (
            <tr key={h.date} className="border-b border-line">
              <td className="py-2 whitespace-nowrap text-ink">{date(h.date)}</td>
              <td className="py-2 text-right tabular-nums">{money(h.ref_rate_usd, 'USD')}</td>
              <td className="py-2 text-right tabular-nums">{money(h.ref_rate_inr, 'INR')}</td>
              <td className="py-2 pl-4 text-ink-secondary">{h.set_by_name}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </Sheet>
  );
}

/** @param embedded inside another card (the dashboard tab): no card border of its own. */
export function DailyRates({ embedded }: { embedded?: boolean } = {}) {
  const { isAdmin } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const query = useProducts({ archived: 'false' });
  const [search, setSearch] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [edits, setEdits] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState(false);
  const [fatal, setFatal] = useState<unknown>(null);
  const [history, setHistory] = useState<Product | null>(null);
  const needle = useDebounced(search.trim().toLowerCase(), 250);

  const rows = useMemo(() => (query.data ?? []).filter((p) => isApprovedProduct(p.name)), [query.data]);
  const groups = useMemo(() => group(rows.filter((p) => !needle || `${p.name} ${p.grade ?? ''}`.toLowerCase().includes(needle))), [rows, needle]);
  const byId = useMemo(() => new Map(rows.map((p) => [p.id, p])), [rows]);
  /** The rows whose typed rates differ from the saved ones. */
  const changed = Object.entries(edits).filter(([id, e]) => { const p = byId.get(id); return !!p && (e.usd !== (p.ref_rate_usd ?? '') || e.inr !== (p.ref_rate_inr ?? '')); });

  const value = (p: Product): Draft => edits[p.id] ?? draftOf(p);
  const set = (p: Product, patch: Partial<Draft>) => setEdits((cur) => ({ ...cur, [p.id]: { ...(cur[p.id] ?? draftOf(p)), ...patch } }));
  // the worked-out price of each empty box (from the other price at today's dollar rate)
  const autoQ = useAutoPrices(rows.map((p) => ({ id: p.id, ...value(p) })));
  const auto = autoQ.data && autoQ.data !== 'noRate' ? autoQ.data : null;
  const autoOf = (p: Product, k: keyof Draft): string | undefined => (auto && !value(p)[k].trim() ? auto[k].get(p.id) : undefined);
  const fillable = rows.filter((p) => autoOf(p, 'usd') || autoOf(p, 'inr'));
  const fillAll = () => {
    setEdits((cur) => {
      const next = { ...cur };
      for (const p of fillable) {
        const v = next[p.id] ?? draftOf(p);
        next[p.id] = { usd: v.usd.trim() || autoOf(p, 'usd') || '', inr: v.inr.trim() || autoOf(p, 'inr') || '' };
      }
      return next;
    });
    toast(dp.filled(fillable.length));
  };
  /** Read-only view of one price: the saved one, else the worked-out one marked "≈" in grey. */
  const readRate = (p: Product, k: keyof Draft) => {
    const saved = k === 'usd' ? p.ref_rate_usd : p.ref_rate_inr;
    const cur = k === 'usd' ? 'USD' : 'INR';
    if (saved) return money(saved, cur);
    const a = autoOf(p, k);
    return a ? <span className="font-normal text-ink-muted" title={dp.autoTitle}>{dp.readAuto(money(a, cur))}</span> : money(saved, cur);
  };

  async function save() {
    if (busy) return;
    if (changed.length === 0) { toast(s.dailyUnchanged); return; }
    setBusy(true);
    setFatal(null);
    try {
      await api.put('/daily-rates', { rates: changed.map(([id, e]) => ({ id, ref_rate_usd: e.usd.trim(), ref_rate_inr: e.inr.trim() })) });
      await qc.invalidateQueries({ queryKey: ['products'] });
      void qc.invalidateQueries({ queryKey: ['rate-history'] });
      toast(s.dailySaved(changed.length));
      setEdits({});
    } catch (e) { setFatal(e); } finally { setBusy(false); }
  }

  return (
    <section className={clsx('min-w-0', !embedded && 'card')} aria-labelledby="daily-rates-heading">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-5">
        <div><h2 id="daily-rates-heading" className="text-base font-bold tracking-tight text-ink md:text-[17px]">{s.dailyTitle}</h2><p className="max-w-2xl text-sm text-ink-muted">{s.dailySub}</p>{!isAdmin && <p className="mt-1 text-xs text-ink-muted">{s.dailyAdminOnly}</p>}
          {auto && auto.rate && <p className={clsx('mt-1 max-w-2xl text-xs', auto.is_today ? 'text-ink-muted' : 'font-semibold text-warning-ink')}>{dp.note(auto.rate, auto.rate_date ? date(auto.rate_date) : '', auto.is_today)}</p>}
          {autoQ.data === 'noRate' && <p className="mt-1 max-w-2xl text-xs font-semibold text-warning-ink">{dp.noRate}</p>}</div>
        <div className="flex flex-wrap gap-2">
          {hasRoute('GET', '/price-list') && LIVE_MODE && <Button variant="secondary" onClick={() => setListOpen(true)}>{s.priceListButton}</Button>}
        {isAdmin && (
          <>
            <Link to="/products/new" className="tap inline-flex items-center gap-2 rounded-lg border border-paprika bg-surface px-3 text-sm font-semibold text-paprika hover:bg-paprika-50"><Plus className="h-4 w-4" aria-hidden />{s.dailyAddProduct}</Link>
            {fillable.length > 0 && <Button variant="secondary" disabled={busy} onClick={fillAll}>{dp.fill(fillable.length)}</Button>}
            <Button variant="ghost" disabled={changed.length === 0 || busy} onClick={() => setEdits({})}>{s.dailyDiscard}</Button>
            <Button loading={busy} disabled={changed.length === 0} onClick={() => void save()}>{s.dailySave(changed.length)}</Button>
          </>
        )}
        </div>
      </div>
      <PriceListSheet open={listOpen} onClose={() => setListOpen(false)} />
      <div className="border-b border-line p-4">
        <label className="relative block max-w-md"><span className="sr-only">{s.dailySearch}</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={s.dailySearch} className="h-11 w-full rounded-lg border border-line-input bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika/20" /></label>
      </div>
      {fatal !== null && <div className="p-4"><ErrorNote error={fatal} /></div>}

      {query.isPending ? <Spinner /> : query.isError ? <div className="p-4"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div> : groups.length === 0 ? (
        <div className="px-4 py-12"><EmptyState title={needle ? s.dailyNoMatch : s.dailyNone} /></div>
      ) : (
        <>
        {/* phone: one row per grade with the rate boxes on the right (PhoneRates) */}
        <div className="md:hidden">
          {groups.map((g) => (
            <section key={g.name} aria-label={g.name} className="border-t border-line px-4 py-3 first:border-t-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Link to={`/products/${encodeURIComponent(g.name)}`} className="min-h-10 content-center break-words text-[15px] font-bold text-ink hover:underline">{g.name}</Link>
                <span className="text-xs text-ink-muted">{s.grades(g.rows.length)}</span>
                {isAdmin && <Link to={`/products/${encodeURIComponent(g.name)}/edit`} className="ml-auto inline-flex min-h-10 items-center text-xs font-semibold text-paprika hover:underline">{s.dailyAddGrade}</Link>}
              </div>
              <ul className="mt-1">{g.rows.map((p) => {
                const v = value(p);
                const dirty = v.usd !== (p.ref_rate_usd ?? '') || v.inr !== (p.ref_rate_inr ?? '');
                return (
                  <li key={p.id} className={clsx('border-t border-line-soft py-2.5', dirty && '-mx-2 rounded-lg bg-warning-bg/40 px-2')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="break-words text-[14.5px] font-bold text-ink">{gradeLabel(p)}{p.status === 'draft' && <span className="ml-2 rounded-md bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-ink">{s.dailyDraft}</span>}</div>
                        <div className="text-xs text-ink-muted">{p.rate_date ? s.dailySetOn(date(p.rate_date)) : s.dailyNever}</div>
                      </div>
                      <button type="button" onClick={() => setHistory(p)} aria-label={`${s.dailyHistory}: ${g.name} ${gradeLabel(p)}`} className="tap -mr-2 grid shrink-0 place-items-center rounded-lg text-ink-muted hover:bg-surface-hover"><History className="h-4 w-4" aria-hidden /></button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {(['usd', 'inr'] as const).map((k) => (
                        <label key={k} className="block min-w-0">
                          <span className="mb-1 block text-[12px] font-bold text-ink-muted">{k === 'usd' ? s.dailyUsd : s.dailyInr}</span>
                          {isAdmin
                            ? <input inputMode="decimal" placeholder={autoOf(p, k) ? dp.autoPlaceholder(autoOf(p, k)!) : '0.00'} title={autoOf(p, k) ? dp.autoTitle : undefined} value={v[k]} className={clsx(phoneInput, !v[k] && !autoOf(p, k) && blank)}
                                onChange={(e) => { const x = e.target.value.replace(',', '.'); if (numberOk(x)) set(p, { [k]: x }); }} />
                            : <span className="block break-words text-right text-base font-bold tabular-nums text-ink">{readRate(p, k)}</span>}
                        </label>
                      ))}
                    </div>
                  </li>
                );
              })}</ul>
            </section>
          ))}
          {isAdmin && (
            <div className="space-y-2 border-t border-line p-4">
              <Button className="min-h-[50px] w-full text-[15px]" loading={busy} disabled={changed.length === 0} onClick={() => void save()}>{s.dailySave(changed.length)}</Button>
              <p className="text-[12.5px] text-ink-muted">{s.dailyBlankNote}</p>
            </div>
          )}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left text-sm">
            <thead><tr className="text-xs font-semibold text-ink-muted">
              <th className="px-4 py-3">{s.dailyGrade}</th><th className="px-3 py-3 text-right">{s.dailyUsd}</th><th className="px-3 py-3 text-right">{s.dailyInr}</th><th className="px-3 py-3">{s.dailySet}</th><th className="px-3 py-3 text-right">{s.dailyActions}</th>
            </tr></thead>
            {groups.map((g) => (
              <tbody key={g.name}>
                <tr className="bg-surface-muted/60">
                  <th scope="colgroup" colSpan={5} className="border-t border-line px-4 py-2.5 text-left">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link to={`/products/${encodeURIComponent(g.name)}`} className="text-[15px] font-bold text-ink hover:underline">{g.name}</Link>
                      <span className="text-xs font-medium text-ink-muted">{s.grades(g.rows.length)}</span>
                      {isAdmin && <Link to={`/products/${encodeURIComponent(g.name)}/edit`} className="ml-auto text-xs font-semibold text-paprika hover:underline">{s.dailyAddGrade}</Link>}
                    </span>
                  </th>
                </tr>
                {g.rows.map((p) => {
                  const v = value(p);
                  const dirty = v.usd !== (p.ref_rate_usd ?? '') || v.inr !== (p.ref_rate_inr ?? '');
                  return (
                    <tr key={p.id} className={clsx('bg-surface', dirty && 'bg-warning-bg/40')}>
                      <td className={clsx(CELL, 'pl-8 text-ink')}>{gradeLabel(p)}{p.status === 'draft' && <span className="ml-2 rounded-full bg-warning-bg px-2 py-0.5 text-xs font-semibold text-warning-ink">{s.dailyDraft}</span>}</td>
                      {(['usd', 'inr'] as const).map((k) => (
                        <td key={k} className={clsx(CELL, 'text-right')}>
                          {isAdmin
                            ? <input inputMode="decimal" placeholder={autoOf(p, k) ? dp.autoPlaceholder(autoOf(p, k)!) : '0.00'} title={autoOf(p, k) ? dp.autoTitle : undefined} value={v[k]} aria-label={s.dailyRateAria(k === 'usd' ? s.dailyUsd : s.dailyInr, `${g.name} ${gradeLabel(p)}`)} className={clsx(input, !v[k] && !autoOf(p, k) && blank)}
                                onChange={(e) => { const x = e.target.value.replace(',', '.'); if (numberOk(x)) set(p, { [k]: x }); }} />
                            : <span className="tabular-nums">{readRate(p, k)}</span>}
                        </td>
                      ))}
                      <td className={clsx(CELL, 'whitespace-nowrap text-ink-secondary')}>{p.rate_date ? date(p.rate_date) : s.dailyNever}</td>
                      <td className={clsx(CELL, 'text-right')}><Button variant="ghost" aria-label={`${s.dailyHistory}: ${g.name} ${gradeLabel(p)}`} onClick={() => setHistory(p)}><History className="h-4 w-4" aria-hidden />{s.dailyHistory}</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
        </>
      )}
      <HistorySheet grade={history} onClose={() => setHistory(null)} />
    </section>
  );
}
