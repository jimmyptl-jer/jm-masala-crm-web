/**
 * Search (route `/search?q=`), the design's Search screen (Search.dc.html): one box that finds any number across the CRM (buyer name or
 * code, INQ-, quote, PI, order, tax invoice, UTR, e-way bill, LR, truck, lot) and lists each hit with its type, buyer and the page it opens.
 * The text lives in the URL (?q=), so a search can be shared or reopened with Back. API: GET /search?q= (2 to 80 characters; the API limits
 * the results per type and checks who may see what).
 */
import { useQuery } from '@tanstack/react-query';
import { Search as SearchIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchResults } from '@/components/search/SearchResults';
import type { SearchAnswer } from '@/components/search/types';
import { Button, Card, EmptyState, ErrorNote, PageHeader, Spinner } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { search as s } from '@/strings/search';

export default function Search() {
  const [params, setParams] = useSearchParams();
  const q = (params.get('q') ?? '').trim();
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); }, [q]);
  const on = hasRoute('GET', '/search?q=xx');
  const ready = q.length >= 2 && q.length <= 80;
  const res = useQuery({ queryKey: ['search', q], queryFn: () => api.get<SearchAnswer>(`/search${qs({ q })}`), enabled: on && ready, staleTime: 30_000 });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = text.trim().slice(0, 80);
    setParams(v ? { q: v } : {}, { replace: false });
  };

  return (
    <div className="space-y-5">
      <PageHeader title={q ? s.pageTitleFor(q) : s.pageTitle} subtitle={s.pageSubtitle} />
      <form role="search" onSubmit={submit} className="flex w-full max-w-xl flex-wrap gap-2">
        <label htmlFor="crm-search" className="sr-only">{s.label}</label>
        <input
          id="crm-search" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} autoFocus={!q}
          placeholder={s.placeholder} enterKeyHint="search" autoComplete="off"
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-line-input bg-surface px-3 text-base text-ink placeholder:text-ink-placeholder focus:border-paprika focus:outline-none focus:ring-2 focus:ring-paprika-200"
        />
        <Button type="submit" variant="secondary"><SearchIcon className="h-4 w-4" aria-hidden />{s.submit}</Button>
      </form>
      {!on ? (
        <p className="rounded-lg border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{s.unavailable}</p>
      ) : !q ? null : !ready ? (
        <p className="text-sm text-ink-muted">{s.tooShort}</p>
      ) : res.isPending ? <Spinner /> : res.isError ? <ErrorNote error={res.error} onRetry={() => void res.refetch()} /> : (
        <Card className="overflow-hidden">
          <h2 className="px-5 pt-4 text-base font-semibold text-ink">{s.results(res.data.total)}</h2>
          {res.data.data.length === 0 ? (
            <div className="px-5 py-6"><EmptyState title={s.none(q)}>{s.noneHint}</EmptyState></div>
          ) : (
            <div className="mt-2"><SearchResults rows={res.data.data} /><p className="px-5 pb-4 pt-2 text-xs text-ink-muted">{s.perTypeNote}</p></div>
          )}
        </Card>
      )}
    </div>
  );
}
