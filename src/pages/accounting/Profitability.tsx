/**
 * Order profitability reports (route `/accounting/profitability`; admin, accounts, auditor; owner 23 Dec 2026). One report at a time, chosen
 * from the list (order-wise P&L, buyer, product, grade, domestic vs export, monthly, salesperson, expense categories, purchase vs selling
 * rate, profit per kg / MT, estimated vs actual, outstanding committed, shipment cost), for a period and a basis; CSV, Excel and Print / PDF.
 * Order rows open the order's profitability. Administrators also set the minimum margin and the overhead allocation, and edit the cost
 * categories. Every figure is the API's. API: GET /profitability/reports/:kind?from&to&basis&format, GET/PUT /profitability/settings,
 * GET/POST/PATCH /profitability/categories.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner, TableWrap, errorMessage, useToast } from '@/components/ui';
import { ApiError, api, qs } from '@/lib/api';
import { printHtml } from '@/lib/browserPrint';
import { kgs, moneyShort, todayIST } from '@/lib/format';
import { isAdmin as isAdminRole } from '@/lib/roles';
import type { CostCategory, ReportTable } from '@/lib/profitability';
import { profitability as p } from '@/strings/profitability';

const fyStart = () => { const t = todayIST(); const y = Number(t.slice(0, 4)) - (t.slice(5, 7) < '04' ? 1 : 0); return `${y}-04-01`; };
const show = (v: string | null | undefined, type: ReportTable['columns'][number]['type']) => (v === null || v === undefined || v === '' ? '—' : type === 'money' ? moneyShort(v) : type === 'pct' ? `${v}%` : type === 'kg' ? kgs(v) : v);

export default function Profitability() {
  const { role } = useAuth();
  const admin = isAdminRole(role);
  const toast = useToast();
  const [kind, setKind] = useState('orders');
  const [from, setFrom] = useState(fyStart());
  const [to, setTo] = useState(todayIST());
  const [basis, setBasis] = useState('auto');
  const query = qs({ from, to, basis });
  const q = useQuery({ queryKey: ['profitability', 'report', kind, from, to, basis], queryFn: () => api.get<ReportTable>(`/profitability/reports/${kind}${query}`) });
  const file = (format: 'csv' | 'xlsx') => void api.download(`/profitability/reports/${kind}${qs({ from, to, basis, format })}`, `profitability-${kind}-${from}-${to}.${format}`).catch((e) => toast(errorMessage(e), 'error'));
  const print = () => void api.get<{ html: string }>(`/profitability/reports/${kind}${qs({ from, to, basis, format: 'html' })}`).then((r) => printHtml(r.html, `${p.kinds[kind]} ${from} ${to}`)).catch((e) => toast(errorMessage(e), 'error'));
  const orderLink = (r: Record<string, string | null>) => (r.order_id ? <Link to={`/accounting/profitability/orders/${r.order_id}`} className="font-bold text-paprika hover:underline">{r.order_no}</Link> : r.order_no ?? '—');

  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={p.reportsTitle} subtitle={p.reportsSub} actions={<div className="flex flex-wrap gap-2"><Button variant="secondary" onClick={() => file('csv')}>{p.csv}</Button><Button variant="secondary" onClick={() => file('xlsx')}><FileSpreadsheet className="h-4 w-4" aria-hidden />{p.excel}</Button></div>} action={<Button onClick={print}><Printer className="h-4 w-4" aria-hidden />{p.print}</Button>} />
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select label={p.report} value={kind} onChange={(e) => setKind(e.target.value)}>{Object.entries(p.kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Input label={p.from} type="date" value={from} onChange={(e) => setFrom(e.target.value || fyStart())} />
        <Input label={p.to} type="date" value={to} onChange={(e) => setTo(e.target.value || todayIST())} />
        <Select label={p.basisLabel} value={basis} onChange={(e) => setBasis(e.target.value)}>{Object.entries(p.basis).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      </Card>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.rows.length === 0 ? <EmptyState title={p.noRows} /> : (
        <Card className="space-y-2 p-3 md:p-4">
          <h2 className="text-base font-bold text-ink md:text-[17px]">{q.data.title}</h2>
          {q.data.notes.map((n) => <p key={n} className="text-xs text-ink-muted">{n}</p>)}
          <TableWrap label={q.data.title}>
            <table className="w-full text-left" style={{ minWidth: `${Math.max(480, q.data.columns.length * 110)}px` }}>
              <thead><tr>{q.data.columns.map((c) => <th key={c.key} className={`border-b-[1.5px] border-line-strong px-2 py-2 text-xs font-bold text-ink-muted ${c.type === 'text' ? '' : 'text-right'}`}>{c.label}</th>)}</tr></thead>
              <tbody>
                {q.data.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-surface-hover">{q.data.columns.map((c) => (
                    <td key={c.key} className={`border-b border-line-soft px-2 py-2 text-[13.5px] ${c.type === 'text' ? 'break-words text-ink' : 'whitespace-nowrap text-right tabular-nums'}`}>{c.key === 'order_no' ? orderLink(r) : show(r[c.key], c.type)}</td>
                  ))}</tr>
                ))}
                {q.data.totals && <tr className="font-bold">{q.data.columns.map((c) => <td key={c.key} className={`border-t-[1.5px] border-line-strong px-2 py-2 text-[13.5px] ${c.type === 'text' ? '' : 'whitespace-nowrap text-right tabular-nums'}`}>{show(q.data.totals![c.key], c.type) === '—' && c.type === 'text' ? '' : show(q.data.totals![c.key], c.type)}</td>)}</tr>}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      )}
      {admin && <SettingsCard />}
      {admin && <CategoriesCard />}
    </div>
  );
}

function SettingsCard() {
  const toast = useToast();
  const s = useQuery({ queryKey: ['profitability', 'settings'], queryFn: () => api.get<{ min_margin_pct: string | null; overhead: { method: string; value: string | null } }>('/profitability/settings') });
  const [f, setF] = useState({ min: '', method: 'none', value: '' });
  const [fields, setFields] = useState<Record<string, string>>({});
  useEffect(() => { if (s.data) setF({ min: s.data.min_margin_pct ?? '', method: s.data.overhead.method, value: s.data.overhead.value ?? '' }); }, [s.data]);
  const save = useMutation({
    mutationFn: () => api.put('/profitability/settings', { min_margin_pct: f.min.trim() || null, overhead: { method: f.method, value: f.method === 'none' ? null : f.value.trim() || null } }),
    onSuccess: () => { toast(p.saved); void s.refetch(); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setFields(e.fields); toast(errorMessage(e), 'error'); },
  });
  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-base font-bold text-ink">{p.settingsTitle}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <Input label={p.minMargin} inputMode="decimal" value={f.min} error={fields.min_margin_pct} onChange={(e) => setF({ ...f, min: e.target.value })} />
        <Select label={p.overhead} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{Object.entries(p.overheadMethods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        {f.method !== 'none' && <Input label={p.overheadValue} inputMode="decimal" value={f.value} error={fields['overhead.value']} onChange={(e) => setF({ ...f, value: e.target.value })} />}
      </div>
      <Button loading={save.isPending} onClick={() => { setFields({}); save.mutate(); }}>{p.form.save}</Button>
    </Card>
  );
}

function CategoriesCard() {
  const toast = useToast();
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ['profitability', 'categories'], queryFn: () => api.get<{ data: CostCategory[] }>('/profitability/categories').then((r) => r.data) });
  const [n, setN] = useState({ name: '', group: 'other', default_treatment: 'direct_order_cost' });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['profitability', 'categories'] });
  const add = useMutation({ mutationFn: () => api.post('/profitability/categories', n), onSuccess: () => { toast(p.saved); setN({ ...n, name: '' }); refresh(); }, onError: (e) => toast(errorMessage(e), 'error') });
  const patch = useMutation({ mutationFn: (x: { id: string; body: object }) => api.patch(`/profitability/categories/${x.id}`, x.body), onSuccess: () => { toast(p.saved); refresh(); }, onError: (e) => toast(errorMessage(e), 'error') });
  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-base font-bold text-ink">{p.categoriesTitle}</h2>
      {cats.isPending ? <Spinner /> : cats.isError ? <ErrorNote error={cats.error} onRetry={() => void cats.refetch()} /> : (
        <ul className="divide-y divide-line-soft">{cats.data.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="min-w-0 break-words"><span className={c.active ? 'font-bold text-ink' : 'text-ink-muted line-through'}>{c.name}</span> <span className="text-ink-muted">· {c.group_label} · {p.treatmentShort[c.default_treatment]}</span></span>
            <span className="flex flex-wrap gap-1">
              <Select label={p.catGroup} value={c.group} onChange={(e) => patch.mutate({ id: c.id, body: { group: e.target.value } })} wrapperClassName="w-40">{Object.entries(p.groups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              <Button variant="ghost" onClick={() => patch.mutate({ id: c.id, body: { active: !c.active } })}>{c.active ? '✓' : '○'} {p.catActive}</Button>
            </span>
          </li>
        ))}</ul>
      )}
      <div className="grid gap-3 sm:grid-cols-4">
        <Input label={p.catName} value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
        <Select label={p.catGroup} value={n.group} onChange={(e) => setN({ ...n, group: e.target.value })}>{Object.entries(p.groups).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select label={p.catTreatment} value={n.default_treatment} onChange={(e) => setN({ ...n, default_treatment: e.target.value })}>{Object.entries(p.treatment).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <div className="flex items-end"><Button variant="secondary" className="w-full" loading={add.isPending} disabled={!n.name.trim()} onClick={() => add.mutate()}>{p.catAdd}</Button></div>
      </div>
    </Card>
  );
}
