/**
 * Day book (route `/accounting/day-book`; admin, accounts, auditor): every posted journal between two dates in date order, each with its
 * lines, 50 a page, and the total of the range from the API. API: GET /accounting/day-book?from=&to=&page=&limit=.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilterBar, JournalLinesTable, Pager } from '@/components/accounting/foundation';
import { EmptyState, ErrorNote, Input, PageHeader, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { inr, type Journal, type Paged } from '@/lib/accounting';
import { date as fmtDate, todayIST } from '@/lib/format';
import { acc } from '@/strings/accounting';

export default function DayBook() {
  const today = todayIST();
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['accounting', 'day-book', from, to, page], queryFn: () => api.get<Paged<Journal> & { amount: string }>(`/accounting/day-book${qs({ from, to, page, limit: 50 })}`) });
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={acc.dayBook.title} subtitle={q.data ? `${acc.dayBook.subtitle} ${acc.total}: ${inr(q.data.amount)}` : acc.dayBook.subtitle} />
      <FilterBar>
        <Input label={acc.from} type="date" value={from} onChange={(e) => { setFrom(e.target.value || `${today.slice(0, 7)}-01`); setPage(1); }} />
        <Input label={acc.to} type="date" value={to} onChange={(e) => { setTo(e.target.value || today); setPage(1); }} />
      </FilterBar>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.length === 0 ? <EmptyState title={acc.dayBook.empty} /> : (
        <>
          {q.data.data.map((j) => (
            <section key={j.id} className="space-y-2">
              <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[15px]">
                <span className="text-ink-muted">{fmtDate(j.date)}</span>
                <Link to={`/accounting/journals/${j.id}`} className="font-bold text-paprika hover:underline">{j.no}</Link>
                <span className="text-ink-secondary">{acc.kinds[j.kind] ?? j.kind}</span>
                <span className="min-w-0 break-words text-ink">{j.narration}</span>
              </h2>
              <JournalLinesTable lines={j.lines} total={j.total} />
            </section>
          ))}
          <Pager page={q.data.page} limit={q.data.limit} total={q.data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
