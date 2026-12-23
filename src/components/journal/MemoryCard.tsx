/**
 * "Things on my mind" on the Today screen (owner, 23 Dec 2026): Business Memory counts for administrators only, open tasks, ideas and
 * entries not yet dealt with, each linking to /memory. Nothing renders for any other role or in sample-data mode (journalAllowed).
 * API: GET /journal/summary (key ['journal', 'summary']).
 */
import { Brain, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, ErrorNote, Spinner, StatGrid, StatTile } from '@/components/ui';
import { journalAllowed, useJournalSummary } from '@/lib/journal';
import { journal as s } from '@/strings/journal';

export function MemoryCard() {
  const q = useJournalSummary();
  if (!journalAllowed()) return null;
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-ink"><Brain className="h-4 w-4" aria-hidden />{s.cardTitle}</h2>
        <Link to="/memory" className="tap inline-flex items-center gap-1 rounded-lg text-sm font-bold text-paprika hover:text-paprika-700">{s.cardOpen}<ChevronRight className="h-4 w-4" aria-hidden /></Link>
      </div>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : (
        <>
          <StatGrid label={s.cardTitle} className="lg:grid-cols-3">
            <StatTile label={s.cardOpenTasks} value={q.data.open_tasks} to="/memory?filter=open_tasks" tone={q.data.open_tasks ? 'paprika' : 'default'} />
            <StatTile label={s.cardIdeas} value={q.data.ideas} to="/memory?filter=ideas" />
            <StatTile label={s.cardUnprocessed} value={q.data.unprocessed} to="/memory" className="col-span-2 lg:col-span-1" />
          </StatGrid>
          <p className="mt-2 text-xs text-ink-muted">{s.cardHint(q.data.today_entries)}</p>
        </>
      )}
    </Card>
  );
}
