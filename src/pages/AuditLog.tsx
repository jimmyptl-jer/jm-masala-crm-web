/**
 * Audit log (route `/settings/audit`, administrators only): who approved, sent or changed what, newest first. The records are written by the
 * API and cannot be edited. Filters: one action (or a family such as "payment."), a date range. "Load older" pages with `before`.
 * API: GET /audit?event&from&to&before&limit, GET /audit/events.
 */
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Select, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { dateTime } from '@/lib/format';
import type { AuditPage } from '@/lib/types';
import { t } from '@/strings';

const s = t.audit;
/** The fields worth showing as the "record" column, in this order. */
const KEYS = ['quote', 'number', 'order', 'pi', 'buyer', 'payment', 'amount', 'currency', 'to_domain', 'status', 'email_domain', 'role'];

export default function AuditLog() {
  const on = hasRoute('GET', '/audit');
  const [event, setEvent] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const events = useQuery({ queryKey: ['audit', 'events'], queryFn: () => api.get<{ data: string[] }>('/audit/events'), enabled: on });
  const q = useInfiniteQuery({
    queryKey: ['audit', event, from, to], enabled: on, initialPageParam: '',
    queryFn: ({ pageParam }) => api.get<AuditPage>(`/audit${qs({ event: event || undefined, from: from || undefined, to: to || undefined, before: pageParam || undefined, limit: 100 })}`),
    getNextPageParam: (last) => last.next_before ?? undefined,
  });
  const rows = q.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <div className="space-y-4 md:space-y-5">
      <Link to="/settings" className="inline-flex min-h-10 items-center text-[13px] font-semibold text-paprika hover:underline">← {t.nav.settings}</Link>
      <PageHeader title={s.title} subtitle={s.subtitle} />
      {!on ? <p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label={s.filterEvent} value={event} onChange={(e) => setEvent(e.target.value)}>
              <option value="">{s.allEvents}</option>
              {(events.data?.data ?? []).map((ev) => <option key={ev} value={ev}>{ev}</option>)}
            </Select>
            <Input label={s.from} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input label={s.to} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Card className="overflow-hidden">
            {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? <div className="px-5 py-8"><EmptyState title={s.empty} /></div> : (
              <div className="p-3 md:overflow-x-auto md:p-0"><table className="rt w-full text-left text-[13.5px] md:min-w-[760px]">
                <thead><tr className="border-b-[1.5px] border-line-strong text-xs font-semibold text-ink-muted"><th className="px-5 py-2">{s.colWhen}</th><th className="px-3 py-2">{s.colWho}</th><th className="px-3 py-2">{s.colAction}</th><th className="px-5 py-2">{s.colRecord}</th></tr></thead>
                <tbody className="divide-y divide-line-soft">{rows.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="whitespace-nowrap px-5 py-2.5 text-ink-secondary">{dateTime(r.at)}</td>
                    <td className="px-3 py-2.5 text-ink">{r.user_name ?? r.person_name ?? s.system}</td>
                    <td className="px-3 py-2.5"><code className="break-all rounded-md bg-surface-muted px-1.5 py-0.5 text-xs font-semibold text-ink-secondary">{r.event}</code></td>
                    <td className="break-words px-5 py-2.5 text-xs text-ink-muted">{KEYS.filter((k) => r.fields[k] != null && r.fields[k] !== '').map((k) => `${k}: ${String(r.fields[k])}`).join(' · ')}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </Card>
          {q.hasNextPage && <Button variant="secondary" className="w-full sm:w-auto" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{s.more}</Button>}
        </>
      )}
    </div>
  );
}
