/**
 * Internal notes on a PI (23 Dec 2026): who wrote what and when, for the team only. Never printed on the PI, never in its PDF, never sent
 * to the buyer. Admin, sales and accounts read and add; warehouse never sees the card (the API refuses the route). Hidden in sample-data mode.
 * API: GET /orders/:id/notes (key ['orders', id, 'notes']), POST /orders/:id/notes { body }.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StickyNote } from 'lucide-react';
import { useState } from 'react';
import { Button, Card, ErrorNote, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { liveRoute, type PiNote } from '@/lib/dealExtras';
import { dateTime } from '@/lib/format';
import { dealExtras as s } from '@/strings/dealExtras';

/** @param props.orderId — the order whose PI the notes belong to. */
export function PiNotesCard({ orderId }: { orderId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const canRead = liveRoute('GET', '/orders/:id/notes');
  const canAdd = liveRoute('POST', '/orders/:id/notes');
  const notes = useQuery({ queryKey: ['orders', orderId, 'notes'], queryFn: () => api.get<{ data: PiNote[] }>(`/orders/${orderId}/notes`), enabled: canRead });
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | undefined>();
  const add = useMutation({
    mutationFn: () => api.post<{ data: PiNote[] }>(`/orders/${orderId}/notes`, { body: body.trim() }),
    onSuccess: (r) => { qc.setQueryData(['orders', orderId, 'notes'], r); void qc.invalidateQueries({ queryKey: ['orders', orderId], exact: true }); setBody(''); toast(s.noteAdded); },
    onError: (e) => { if (e instanceof ApiError && e.fields?.body) setError(e.fields.body); toast(errorMessage(e), 'error'); },
  });
  if (!canRead) return null;
  const rows = notes.data?.data ?? [];
  return (
    <Card className="p-4 md:px-5 md:py-[18px]">
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-ink"><StickyNote className="h-4 w-4" aria-hidden />{s.notesTitle}</h2>
      <p className="mb-2 text-xs text-ink-muted">{s.notesHint}</p>
      {canAdd && (
        <div className="mb-3 space-y-2">
          <Textarea label={s.notePlaceholderPi} rows={2} maxLength={1000} placeholder={s.notePlaceholderPi} value={body} error={error} onChange={(e) => { setBody(e.target.value); setError(undefined); }} />
          <Button variant="secondary" loading={add.isPending} onClick={() => { if (!body.trim()) { setError(s.noteEmpty); return; } add.mutate(); }}>{s.addNote}</Button>
        </div>
      )}
      {notes.isPending ? <Spinner /> : notes.isError ? <ErrorNote error={notes.error} onRetry={() => void notes.refetch()} /> : rows.length === 0 ? (
        <p className="text-sm text-ink-muted">{s.notesEmpty}</p>
      ) : (
        <ol className="divide-y divide-line-soft">
          {rows.map((n) => (
            <li key={n.id} className="py-2">
              <div className="whitespace-pre-wrap break-words text-[13.5px] text-ink">{n.body}</div>
              <div className="mt-0.5 text-xs text-ink-muted">{dateTime(n.happened_at)}{n.user_name ? ` · ${n.user_name}` : ''}</div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
