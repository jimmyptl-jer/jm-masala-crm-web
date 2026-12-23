/**
 * Business Memory (owner, 23 Dec 2026): types and calls for the owner's daily notes. Administrators only (the API's `/journal` routes are
 * admin-only; lib/roles.ts mirrors that). Used by pages/BusinessMemory.tsx and components/journal/MemoryCard.tsx.
 * API (jm-masala-crm-api routes/journal.routes.ts): GET /journal/days, GET /journal/days/:date, GET /journal/days/:date/markdown,
 * GET /journal/search, GET /journal/summary, POST /journal/entries, PATCH and DELETE /journal/entries/:id, POST /journal/entries/:id/convert.
 * Every query key starts with 'journal', so one invalidate refreshes the page and the Today card.
 */
import { useQuery } from '@tanstack/react-query';
import { api, qs } from '@/lib/api';
import { LIVE_MODE, hasRoute } from '@/lib/config';

export type JournalSource = 'manual' | 'chatgpt' | 'claude' | 'other';
export type JournalListKey = 'discussions' | 'decisions' | 'ideas' | 'reminders' | 'references';
export interface JournalTask { id: string; text: string; done: boolean; done_at: string | null; done_by_name: string | null }
export interface JournalVersion {
  version: number; saved_at: string; saved_by_name: string; title: string | null; raw: string;
  discussions: string[]; decisions: string[]; pending_tasks: JournalTask[]; ideas: string[]; reminders: string[]; references: string[];
}
export interface JournalEntry {
  id: string; date: string; at: string; source: JournalSource; title: string | null; raw: string;
  discussions: string[]; decisions: string[]; pending_tasks: JournalTask[]; ideas: string[]; reminders: string[]; references: string[];
  tags: string[]; starred: boolean; processed: boolean; hidden: boolean;
  links: { buyer_id: string | null; inquiry_id: string | null; quote_id: string | null; order_id: string | null };
  version: number; created_by_name: string; updated_at: string;
  versions?: JournalVersion[];
  history?: { at: string; by_name: string; action: string; detail: string | null }[];
}
export interface JournalDay { date: string; entries: JournalEntry[]; counts: { entries: number; open_tasks: number; ideas: number; decisions: number; starred: number } }
export interface JournalDayRow { date: string; entries: number; starred: number; tasks: number; open_tasks: number; ideas: number; decisions: number; reminders: number; unprocessed: number; sources: string[]; preview: string }
export interface JournalSummary { today: string; open_tasks: number; ideas: number; unprocessed: number; today_entries: number }
export type JournalFilter = 'ideas' | 'tasks' | 'open_tasks' | 'decisions' | 'reminders' | 'starred' | 'unprocessed';

export interface JournalEntryInput {
  date?: string; title?: string | null; raw: string; source?: JournalSource;
  discussions?: string[]; decisions?: string[]; pending_tasks?: string[]; ideas?: string[]; reminders?: string[]; references?: string[]; tags?: string[];
}
export interface JournalEntryPatch {
  title?: string | null; raw?: string; tags?: string[]; starred?: boolean; processed?: boolean; hidden?: boolean; task?: { id: string; done: boolean };
  discussions?: string[]; decisions?: string[]; pending_tasks?: string[]; ideas?: string[]; reminders?: string[]; references?: string[];
}
export type JournalConvert =
  | { to: 'followup'; buyer_id?: string; quote_id?: string; date: string; note?: string }
  | { to: 'inquiry'; inquiry: { buyer_id: string; products: { product_name: string; quantity: string; unit: 'MT' | 'KG' | 'QTL' }[] } };

/** Whether this person may use Business Memory: an administrator, with the real API (sample data has no Business Memory). */
export const journalAllowed = (): boolean => LIVE_MODE && hasRoute('GET', '/journal/summary');

export const journalApi = {
  days: (from?: string, to?: string) => api.get<{ from: string; to: string; today: string; days: JournalDayRow[] }>(`/journal/days${qs({ from, to })}`),
  day: (date: string) => api.get<JournalDay>(`/journal/days/${date}`),
  search: (q: string | undefined, filter: JournalFilter | undefined) => api.get<{ data: JournalEntry[] }>(`/journal/search${qs({ q, filter, limit: 100 })}`),
  summary: () => api.get<JournalSummary>('/journal/summary'),
  create: (body: JournalEntryInput) => api.post<JournalEntry>('/journal/entries', body),
  patch: (id: string, body: JournalEntryPatch) => api.patch<JournalEntry>(`/journal/entries/${id}`, body),
  hide: (id: string) => api.del<JournalEntry>(`/journal/entries/${id}`),
  convert: (id: string, body: JournalConvert) => api.post<{ entry: JournalEntry; made: { type: string; id: string; label: string } }>(`/journal/entries/${id}/convert`, body),
  download: (date: string) => api.download(`/journal/days/${date}/markdown`, `${date}.md`),
};

/** The counts for the Today card (refreshed every 5 minutes). */
export const useJournalSummary = () =>
  useQuery({ queryKey: ['journal', 'summary'], queryFn: journalApi.summary, enabled: journalAllowed(), refetchInterval: 5 * 60_000 });
