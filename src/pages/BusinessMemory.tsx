/**
 * Business Memory (route `/memory`, administrators only; owner, 23 Dec 2026; jm-masala-crm/docs/BUSINESS-MEMORY.md): the owner's external
 * brain, one page per India day.
 *  - Top: the quick-capture box. Enter saves the line as a manual entry on the page being viewed (today by default); Shift + Enter adds a
 *    new line; the chips choose whether it is a plain note, a task, an idea, a decision or a reminder.
 *  - The day's entries in time order (typed, ChatGPT, Claude), each with star, task ticks (history kept), edit (the earlier wording is
 *    kept as a version), delete (hidden, history kept), "Turn into…" a follow-up or a draft inquiry, and "Dealt with".
 *  - Search across all days and the filter chips (ideas, open tasks, decisions, starred) show matching entries from every day instead.
 *  - Earlier days (the last 60 days that have entries) and a date picker; "Download .md" saves the day as Markdown.
 * URL: ?date=YYYY-MM-DD, ?filter=ideas|open_tasks|decisions|starred, ?q=text (so the Today card's tiles link straight to a filter).
 * API: lib/journal.ts. Every change invalidates ['journal'].
 */
import clsx from 'clsx';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Check, ChevronRight, Download, History, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Button, Card, Chip, ConfirmDialog, EmptyState, ErrorNote, ErrorState, Input, LoadingState, PageHeader, Segmented, Select, Sheet, Textarea, errorMessage, useToast,
} from '@/components/ui';
import { api, qs } from '@/lib/api';
import { addDays, date as fmtDate, dateTime, todayIST } from '@/lib/format';
import { useBuyers } from '@/lib/hooks';
import { journalApi, type JournalConvert, type JournalEntry, type JournalEntryPatch, type JournalFilter, type JournalListKey } from '@/lib/journal';
import { APPROVED_PRODUCT_NAMES } from '@/lib/products';
import type { QuoteList } from '@/lib/types';
import { t } from '@/strings';
import { journal as s } from '@/strings/journal';

type Kind = 'note' | 'task' | 'idea' | 'decision' | 'reminder';
const KINDS: Kind[] = ['note', 'task', 'idea', 'decision', 'reminder'];
type ChipFilter = 'all' | 'ideas' | 'open_tasks' | 'decisions' | 'starred';
const FILTERS: ChipFilter[] = ['all', 'ideas', 'open_tasks', 'decisions', 'starred'];
const LISTS: JournalListKey[] = ['discussions', 'decisions', 'ideas', 'reminders', 'references'];
const isDay = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
const lines = (text: string) => text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

export default function BusinessMemory() {
  const today = todayIST();
  const [params, setParams] = useSearchParams();
  const day = isDay(params.get('date')) ? params.get('date')! : today;
  const filterParam = params.get('filter');
  const filter: ChipFilter = (FILTERS as string[]).includes(filterParam ?? '') ? (filterParam as ChipFilter) : 'all';
  const q = params.get('q') ?? '';
  const [searchText, setSearchText] = useState(q);
  const searching = filter !== 'all' || q !== '';
  const setParam = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) { if (v) next.set(k, v); else next.delete(k); }
    setParams(next, { replace: true });
  };
  const toast = useToast();

  const dayQ = useQuery({ queryKey: ['journal', 'day', day], queryFn: () => journalApi.day(day), enabled: !searching });
  const daysQ = useQuery({ queryKey: ['journal', 'days'], queryFn: () => journalApi.days() });
  const searchQ = useQuery({
    queryKey: ['journal', 'search', q, filter],
    queryFn: () => journalApi.search(q || undefined, filter === 'all' ? undefined : (filter as JournalFilter)),
    enabled: searching,
  });

  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    setDownloading(true);
    try { await journalApi.download(day); toast(s.downloaded); } catch (e) { toast(errorMessage(e), 'error'); } finally { setDownloading(false); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={s.title} subtitle={s.subtitle}
        action={<Button variant="secondary" onClick={() => void download()} loading={downloading}><Download className="h-4 w-4" aria-hidden />{s.download}</Button>} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Capture day={day} today={today} />
          {searching ? (
            <Card className="p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold text-ink">{searchQ.data ? s.resultsTitle(searchQ.data.data.length) : s.searchLabel}</h2>
                <Button variant="ghost" onClick={() => { setSearchText(''); setParam({ q: null, filter: null }); }}>{s.searchClear}</Button>
              </div>
              {searchQ.isPending ? <LoadingState /> : searchQ.isError ? <ErrorState error={searchQ.error} onRetry={() => void searchQ.refetch()} />
                : searchQ.data.data.length === 0 ? <EmptyState title={s.resultsEmpty} />
                : <ul className="space-y-3">{searchQ.data.data.map((e) => <li key={e.id}><EntryCard entry={e} showDate onOpenDay={(d) => setParam({ date: d, q: null, filter: null })} /></li>)}</ul>}
            </Card>
          ) : (
            <Card className="p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold text-ink">{day === today ? `${s.today} · ${fmtDate(day)}` : fmtDate(day)}</h2>
                {day !== today && <Button variant="ghost" onClick={() => setParam({ date: null })}>{s.backToToday}</Button>}
              </div>
              {dayQ.isPending ? <LoadingState /> : dayQ.isError ? <ErrorState error={dayQ.error} onRetry={() => void dayQ.refetch()} />
                : dayQ.data.entries.length === 0 ? <EmptyState title={s.dayEmpty}>{s.dayEmptyHint}</EmptyState>
                : <ul className="space-y-3">{dayQ.data.entries.map((e) => <li key={e.id}><EntryCard entry={e} /></li>)}</ul>}
            </Card>
          )}
        </div>
        <aside className="min-w-0 space-y-4">
          <Card className="space-y-3 p-4">
            <form className="flex items-end gap-2" onSubmit={(ev) => { ev.preventDefault(); setParam({ q: searchText.trim() || null }); }}>
              <Input label={s.searchLabel} placeholder={s.searchPlaceholder} value={searchText} onChange={(e) => setSearchText(e.target.value)} wrapperClassName="min-w-0 flex-1" type="search" maxLength={200} />
              <Button type="submit" variant="secondary" aria-label={s.searchGo}><Search className="h-4 w-4" aria-hidden /></Button>
            </form>
            <div>
              <div className="mb-1 text-[12.5px] font-bold text-ink-muted">{s.filtersLabel}</div>
              <div role="group" aria-label={s.filtersLabel} className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <button key={f} type="button" aria-pressed={filter === f} onClick={() => setParam({ filter: f === 'all' ? null : f })}
                    className={clsx('tap rounded-lg border px-3 text-sm font-bold', filter === f ? 'border-paprika-200 bg-paprika-50 text-paprika' : 'border-line bg-surface text-ink-secondary hover:bg-surface-hover')}>{s.filters[f]}</button>
                ))}
              </div>
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-base font-bold text-ink">{s.daysTitle}</h2>
            <Input label={s.pickDay} type="date" value={day} max={today} onChange={(e) => { if (isDay(e.target.value)) setParam({ date: e.target.value === today ? null : e.target.value, q: null, filter: null }); }} />
            {daysQ.isPending ? <LoadingState /> : daysQ.isError ? <ErrorNote error={daysQ.error} onRetry={() => void daysQ.refetch()} />
              : daysQ.data.days.length === 0 ? <p className="mt-3 text-sm text-ink-muted">{s.daysEmpty}</p> : (
                <ul className="mt-3 divide-y divide-line-soft">
                  {daysQ.data.days.map((d) => (
                    <li key={d.date}>
                      <button type="button" onClick={() => setParam({ date: d.date === today ? null : d.date, q: null, filter: null })} aria-label={s.openDay(fmtDate(d.date))}
                        className={clsx('tap flex w-full items-center gap-2 rounded-lg px-1 py-2 text-left hover:bg-surface-hover', d.date === day && !searching && 'bg-paprika-50')}>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">{fmtDate(d.date)}{d.starred > 0 && <Star className="h-3.5 w-3.5 fill-current text-paprika" aria-hidden />}</span>
                          <span className="block break-words text-xs text-ink-muted">{s.dayCounts(d.entries, d.open_tasks)}</span>
                          {d.preview && <span className="block break-words text-xs text-ink-secondary">{d.preview}</span>}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

/** The quick-capture box: Enter saves the text as one manual entry on `day`. */
function Capture({ day, today }: { day: string; today: string }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('note');
  const qc = useQueryClient();
  const toast = useToast();
  const save = useMutation({
    mutationFn: (raw: string) => journalApi.create({
      raw, source: 'manual', ...(day !== today ? { date: day } : {}),
      ...(kind === 'task' ? { pending_tasks: [raw] } : kind === 'idea' ? { ideas: [raw] } : kind === 'decision' ? { decisions: [raw] } : kind === 'reminder' ? { reminders: [raw] } : {}),
    }),
    onSuccess: () => { setText(''); toast(s.saved); void qc.invalidateQueries({ queryKey: ['journal'] }); },
  });
  const submit = () => { const raw = text.trim(); if (raw && !save.isPending) save.mutate(raw); };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
  };
  return (
    <Card className="space-y-3 p-4 md:p-5">
      <Textarea label={day === today ? s.captureLabel : `${s.captureLabel} (${fmtDate(day)})`} placeholder={s.capturePlaceholder} hint={s.captureHint}
        value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} rows={3} maxLength={50_000} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label={s.captureAs} className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={clsx('tap rounded-lg border px-3 text-sm font-bold', kind === k ? 'border-paprika-200 bg-paprika-50 text-paprika' : 'border-line bg-surface text-ink-secondary hover:bg-surface-hover')}>{s.kinds[k]}</button>
          ))}
        </div>
        <Button onClick={submit} loading={save.isPending} disabled={!text.trim()}><Plus className="h-4 w-4" aria-hidden />{s.save}</Button>
      </div>
      {save.isError && <ErrorNote error={save.error} />}
    </Card>
  );
}

/** One entry: wording, sections, tasks (tick), tags, links, and its actions. */
function EntryCard({ entry: e, showDate, onOpenDay }: { entry: JournalEntry; showDate?: boolean; onOpenDay?: (day: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [hiding, setHiding] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['journal'] });
  const patch = useMutation({ mutationFn: (body: JournalEntryPatch) => journalApi.patch(e.id, body), onSuccess: () => void refresh(), onError: (err) => toast(errorMessage(err), 'error') });
  const hide = useMutation({ mutationFn: () => journalApi.hide(e.id), onSuccess: () => { setHiding(false); toast(s.hidden); void refresh(); }, onError: (err) => toast(errorMessage(err), 'error') });
  const linkRows = [
    e.links.buyer_id && { to: `/buyers/${e.links.buyer_id}`, label: s.linkBuyer },
    e.links.inquiry_id && { to: `/inquiries/${e.links.inquiry_id}`, label: s.linkInquiry },
    e.links.quote_id && { to: `/quotes/${e.links.quote_id}`, label: s.linkQuote },
    e.links.order_id && { to: `/orders/${e.links.order_id}`, label: s.linkOrder },
  ].filter(Boolean) as { to: string; label: string }[];

  return (
    <article className={clsx('rounded-xl border p-3.5 md:p-4', e.starred ? 'border-paprika-200' : 'border-line', e.hidden && 'opacity-60')}>
      <header className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
            {showDate && onOpenDay ? <button type="button" className="tap -my-3 font-bold text-paprika hover:text-paprika-700" onClick={() => onOpenDay(e.date)}>{fmtDate(e.date)}</button> : null}
            <span className="tabular-nums">{time(e.at)}</span>
            <Chip tone={e.source === 'manual' ? 'neutral' : 'info'}>{s.source[e.source] ?? e.source}</Chip>
            {e.processed && <Chip tone="success">{s.processed}</Chip>}
            {e.version > 1 && <span>v{e.version}</span>}
          </div>
          {e.title && <h3 className="mt-1 break-words text-[14.5px] font-bold text-ink">{e.title}</h3>}
        </div>
        <button type="button" onClick={() => patch.mutate({ starred: !e.starred })} aria-label={s.starAria(e.starred)} aria-pressed={e.starred}
          className="tap -mr-1 -mt-1 grid place-items-center rounded-lg text-paprika hover:bg-paprika-50">
          <Star className={clsx('h-5 w-5', e.starred && 'fill-current')} aria-hidden />
        </button>
      </header>

      <p className="mt-2 whitespace-pre-wrap break-words text-[15px] text-ink-secondary md:text-sm">{e.raw}</p>

      {e.pending_tasks.length > 0 && (
        <section className="mt-3">
          <h4 className="text-[12.5px] font-bold text-ink-muted">{s.sections.pending_tasks}</h4>
          <ul className="mt-1">
            {e.pending_tasks.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => patch.mutate({ task: { id: t.id, done: !t.done } })} aria-label={s.taskDone(t.text, t.done)} aria-pressed={t.done}
                  className="tap flex w-full items-start gap-2 rounded-lg py-1 text-left hover:bg-surface-hover">
                  <span className={clsx('mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border', t.done ? 'border-success-ink bg-success-bg text-success-ink' : 'border-line-input bg-surface')} aria-hidden>{t.done && <Check className="h-3.5 w-3.5" />}</span>
                  <span className={clsx('min-w-0 break-words text-sm', t.done ? 'text-ink-muted line-through' : 'text-ink')}>{t.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {LISTS.filter((k) => e[k].length > 0).map((k) => (
        <section key={k} className="mt-3">
          <h4 className="text-[12.5px] font-bold text-ink-muted">{s.sections[k]}</h4>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">{e[k].map((item, i) => <li key={i} className="break-words">{item}</li>)}</ul>
        </section>
      ))}

      {(e.tags.length > 0 || linkRows.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {e.tags.map((tag) => <Chip key={tag}>{tag}</Chip>)}
          {linkRows.map((l) => <Link key={l.to} to={l.to} className="tap -my-2 inline-flex items-center text-sm font-bold text-paprika hover:text-paprika-700">{s.links}: {l.label}</Link>)}
        </div>
      )}

      {!e.hidden && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line-soft pt-3">
          <Button variant="ghost" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" aria-hidden />{s.edit}</Button>
          <Button variant="ghost" onClick={() => setConverting(true)}><ArrowRightLeft className="h-4 w-4" aria-hidden />{s.convert}</Button>
          <Button variant="ghost" onClick={() => patch.mutate({ processed: !e.processed })} loading={patch.isPending && patch.variables?.processed !== undefined}>
            {e.processed ? s.markUnprocessed : s.markProcessed}
          </Button>
          <Button variant="ghost" onClick={() => setHiding(true)}><Trash2 className="h-4 w-4" aria-hidden />{s.hide}</Button>
        </div>
      )}

      {((e.history?.length ?? 0) > 1 || (e.versions?.length ?? 0) > 0) && (
        <details className="mt-2 text-sm">
          <summary className="tap flex cursor-pointer items-center gap-1 font-bold text-ink-muted"><History className="h-4 w-4" aria-hidden />{s.history}</summary>
          <ul className="mt-1 space-y-0.5 text-xs text-ink-muted">
            {(e.history ?? []).map((h, i) => <li key={i} className="break-words">{dateTime(h.at)} · {h.by_name} · {s.historyAction[h.action] ?? h.action}{h.detail ? `: ${h.detail}` : ''}</li>)}
          </ul>
          {(e.versions?.length ?? 0) > 0 && (
            <div className="mt-2">
              <div className="text-xs font-bold text-ink-muted">{s.versionsTitle(e.versions!.length)}</div>
              {e.versions!.slice().reverse().map((v) => (
                <div key={v.version} className="mt-1 rounded-lg bg-surface-hover p-2">
                  <div className="text-xs text-ink-muted">{s.versionLabel(v.version, dateTime(v.saved_at), v.saved_by_name)}</div>
                  {v.title && <div className="break-words text-xs font-bold text-ink">{v.title}</div>}
                  <p className="whitespace-pre-wrap break-words text-xs text-ink-secondary">{v.raw}</p>
                </div>
              ))}
            </div>
          )}
        </details>
      )}

      {editing && <EditSheet entry={e} onClose={() => setEditing(false)} />}
      {converting && <ConvertSheet entry={e} onClose={() => setConverting(false)} />}
      <ConfirmDialog open={hiding} title={s.hideTitle} message={s.hideMessage} confirmLabel={s.hide} danger busy={hide.isPending} onConfirm={() => hide.mutate()} onClose={() => setHiding(false)} />
    </article>
  );
}

/** Edit the wording (kept as a new version) and the tags. */
function EditSheet({ entry: e, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(e.title ?? '');
  const [raw, setRaw] = useState(e.raw);
  const [tags, setTags] = useState(e.tags.join(', '));
  const [lists, setLists] = useState<Record<string, string>>(() => ({
    pending_tasks: e.pending_tasks.map((t) => t.text).join('\n'), ...Object.fromEntries(LISTS.map((k) => [k, e[k].join('\n')])),
  }));
  const save = useMutation({
    mutationFn: () => {
      const body: JournalEntryPatch = { title: title.trim() || null, raw, tags: tags.split(',').map((x) => x.trim()).filter(Boolean) };
      for (const k of ['pending_tasks', ...LISTS] as const) body[k] = lines(lists[k] ?? '');
      return journalApi.patch(e.id, body);
    },
    onSuccess: () => { toast(s.edited); void qc.invalidateQueries({ queryKey: ['journal'] }); onClose(); },
  });
  return (
    <Sheet open onClose={onClose} title={s.editTitle} wide
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!raw.trim()}>{s.editSave}</Button></div>}>
      <div className="space-y-3">
        <p className="text-sm text-ink-muted">{s.editHint}</p>
        <Input label={s.editTitleLabel} value={title} onChange={(ev) => setTitle(ev.target.value)} maxLength={200} optional />
        <Textarea label={s.editRawLabel} value={raw} onChange={(ev) => setRaw(ev.target.value)} rows={6} maxLength={50_000} />
        {(['pending_tasks', ...LISTS] as const).map((k) => (
          <Textarea key={k} label={s.sections[k]!} hint={s.editListHint} value={lists[k] ?? ''} onChange={(ev) => setLists((cur) => ({ ...cur, [k]: ev.target.value }))} rows={2} optional />
        ))}
        <Input label={s.tags} hint={s.tagsHint} value={tags} onChange={(ev) => setTags(ev.target.value)} optional />
        {save.isError && <ErrorNote error={save.error} />}
      </div>
    </Sheet>
  );
}

interface Line { product_name: string; quantity: string; unit: 'MT' | 'KG' | 'QTL' }

/** Turn the entry into a follow-up (buyer, or one of its Sent / Negotiating quotations) or a draft inquiry. */
function ConvertSheet({ entry: e, onClose }: { entry: JournalEntry; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [to, setTo] = useState<'followup' | 'inquiry'>('followup');
  const [buyerId, setBuyerId] = useState(e.links.buyer_id ?? '');
  const [quoteId, setQuoteId] = useState('');
  const [when, setWhen] = useState(addDays(todayIST(), 1));
  const [note, setNote] = useState((e.title ?? lines(e.raw)[0] ?? '').slice(0, 300));
  const [rows, setRows] = useState<Line[]>([{ product_name: '', quantity: '', unit: 'KG' }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const buyers = useBuyers();
  const quotes = useQuery({
    queryKey: ['journal', 'buyer-quotes', buyerId],
    queryFn: () => api.get<QuoteList>(`/quotes${qs({ buyer_id: buyerId, limit: 50 })}`),
    enabled: to === 'followup' && !!buyerId,
  });
  const open = useMemo(() => (quotes.data?.data ?? []).filter((r) => r.status === 'sent' || r.status === 'negotiating'), [quotes.data]);
  const run = useMutation({
    mutationFn: (body: JournalConvert) => journalApi.convert(e.id, body),
    onSuccess: (r) => { toast(s.converted(r.made.label)); void qc.invalidateQueries({ queryKey: ['journal'] }); void qc.invalidateQueries({ queryKey: ['buyers'] }); void qc.invalidateQueries({ queryKey: ['quotes'] }); onClose(); },
  });
  const submit = () => {
    const errs: Record<string, string> = {};
    if (!buyerId) errs.buyer = s.needBuyer;
    if (to === 'followup' && !when) errs.date = s.needDate;
    if (to === 'inquiry') rows.forEach((r, i) => {
      if (!r.product_name) errs[`p${i}`] = s.needProduct;
      if (!/^\d+(\.\d{1,3})?$/.test(r.quantity) || !(Number(r.quantity) > 0)) errs[`q${i}`] = s.needQty;
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    run.mutate(to === 'followup'
      ? { to, date: when, note: note.trim() || undefined, ...(quoteId ? { quote_id: quoteId } : { buyer_id: buyerId }) }
      : { to, inquiry: { buyer_id: buyerId, products: rows } });
  };
  const setRow = (i: number, patch: Partial<Line>) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <Sheet open onClose={onClose} title={s.convertTitle}
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button><Button onClick={submit} loading={run.isPending}>{s.convertGo}</Button></div>}>
      <div className="space-y-3">
        <Segmented value={to} onChange={setTo} options={[{ value: 'followup', label: s.convertFollowup }, { value: 'inquiry', label: s.convertInquiry }]} />
        <Select label={s.convertBuyer} value={buyerId} onChange={(ev) => { setBuyerId(ev.target.value); setQuoteId(''); }} error={errors.buyer}>
          <option value="">{s.convertBuyerPick}</option>
          {(buyers.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.company_name}</option>)}
        </Select>
        {to === 'followup' ? (
          <>
            {buyerId && (
              <Select label={s.convertQuote} hint={s.convertQuoteHint} value={quoteId} onChange={(ev) => setQuoteId(ev.target.value)}>
                <option value="">{s.convertQuoteNone}</option>
                {open.map((r) => <option key={r.id} value={r.id}>{r.number ?? r.id}</option>)}
              </Select>
            )}
            <Input label={s.convertDate} type="date" value={when} min={todayIST()} onChange={(ev) => setWhen(ev.target.value)} error={errors.date} />
            <Input label={s.convertNote} hint={s.convertNoteHint} value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={300} optional />
          </>
        ) : (
          <>
            <p className="text-sm text-ink-muted">{s.convertInquiryHint}</p>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-line-soft p-2 sm:grid-cols-[1fr_120px_100px_auto]">
                <Select label={s.convertProduct} value={r.product_name} onChange={(ev) => setRow(i, { product_name: ev.target.value })} error={errors[`p${i}`]} wrapperClassName="col-span-2 sm:col-span-1">
                  <option value="">{s.convertProductPick}</option>
                  {APPROVED_PRODUCT_NAMES.map((n) => <option key={n}>{n}</option>)}
                </Select>
                <Input label={s.convertQty} inputMode="decimal" value={r.quantity} onChange={(ev) => setRow(i, { quantity: ev.target.value.replace(',', '.') })} error={errors[`q${i}`]} />
                <Select label={s.convertUnit} value={r.unit} onChange={(ev) => setRow(i, { unit: ev.target.value as Line['unit'] })}>
                  <option>KG</option><option>MT</option><option>QTL</option>
                </Select>
                {rows.length > 1 && <Button variant="ghost" className="self-end" aria-label={s.convertRemoveLine} onClick={() => setRows((cur) => cur.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" aria-hidden /></Button>}
              </div>
            ))}
            {rows.length < 20 && <Button variant="secondary" onClick={() => setRows((cur) => [...cur, { product_name: '', quantity: '', unit: 'KG' }])}><Plus className="h-4 w-4" aria-hidden />{s.convertAddLine}</Button>}
          </>
        )}
        {run.isError && <ErrorNote error={run.error} />}
      </div>
    </Sheet>
  );
}
