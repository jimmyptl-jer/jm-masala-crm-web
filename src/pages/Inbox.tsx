/**
 * Mailbox (route `/inbox`): the business mailbox jmmasalaexports@gmail.com, copied into the CRM by the API every few minutes (Inbox and
 * Sent, the first time the last 90 days). Tabs: New, Unknown senders (no buyer yet), Done, Set aside, Newsletters & automatic.
 * A message opens in a sheet with its text and the conversation; from there: link it to a buyer (and earlier mail from the same
 * address), add the sender as a new buyer (BuyerForm pre-filled from the e-mail, then the message is linked to it; a buyer with
 * the same address is offered for linking instead), reply (through POST /emails, in the same thread, waiting for approval unless an administrator sends it now), make an
 * inquiry, set it aside or mark it done. Administrators can copy new mail at once.
 * API: GET /inbox, GET /inbox/status, POST /inbox/sync, GET /inbox/:id, PATCH /inbox/:id, POST /inbox/:id/inquiry, POST /emails.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Paperclip, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { BuyerForm } from '@/components/BuyerForm';
import { EmailComposeSheet } from '@/components/emails/EmailComposeSheet';
import { SearchSelect } from '@/components/SearchSelect';
import { Button, EmptyState, ErrorNote, Input, PageHeader, Select, Sheet, Spinner, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { useBuyers } from '@/lib/hooks';
import { APPROVED_PRODUCT_NAMES } from '@/lib/products';
import { t } from '@/strings';

const s = t.inbox;
type Tab = keyof typeof s.tabs;
interface Addr { address: string; name: string | null }
interface Msg {
  id: string; thread_id: string | null; message_id: string | null; references: string | null; direction: 'in' | 'out'; from: Addr | null; to: Addr[]; cc: Addr[];
  subject: string; date: string; snippet: string; attachments: { filename: string | null; content_type: string; size: number }[];
  buyer_id: string | null; buyer_name: string | null; status: 'new' | 'noise' | 'ignored' | 'done'; noise_reason: string | null; inquiry_id: string | null; text?: string;
}
interface Status { inbox: { last_run_at: string | null; last_error: string | null } | null; counts: Record<'new' | 'unmatched' | 'noise' | 'ignored' | 'done', number> }

const who = (a: Addr | null) => (a ? a.name || a.address : '');

// Free mail providers: their domain says nothing about the buyer's company, so no company name is suggested.
const FREE_MAIL = new Set(['gmail', 'googlemail', 'yahoo', 'ymail', 'rocketmail', 'hotmail', 'outlook', 'live', 'msn', 'icloud', 'me', 'mac', 'aol', 'rediffmail', 'rediff',
  'proton', 'protonmail', 'pm', 'zoho', 'zohomail', 'gmx', 'mail', 'yandex', 'qq', '163', '126', 'sina', 'web', 'inbox', 'naver', 'daum', 'hanmail']);
// Second-level labels in front of a country code (acme.co.uk, acme.com.au): the company is the label before them.
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'ltd', 'plc', 'ac', 'gov', 'or', 'ne', 'biz']);

/**
 * A company name suggested from an e-mail address's domain, for the user to correct: rahul@acme-foods.ae -> "Acme Foods",
 * sales@mail.acme.co.uk -> "Acme". Free mail (gmail, yahoo, outlook…) gives ''.
 */
function companyFromEmail(address: string | null | undefined): string {
  const labels = (address ?? '').split('@')[1]?.toLowerCase().split('.').filter(Boolean) ?? [];
  if (labels.length < 2) return '';
  let i = labels.length - 2;
  if (i > 0 && labels[labels.length - 1].length === 2 && SECOND_LEVEL.has(labels[i])) i -= 1;
  const name = labels[i];
  if (FREE_MAIL.has(name)) return '';
  return name.split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}
const query = (tab: Tab, q: string) => ({ ...(tab === 'unmatched' ? { status: 'new', unmatched: '1' } : { status: tab }), ...(q.trim() ? { q: q.trim() } : {}), limit: 100 });

export default function Inbox() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('new');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const status = useQuery({ queryKey: ['inbox', 'status'], queryFn: () => api.get<Status>('/inbox/status'), refetchInterval: 60_000 });
  const list = useQuery({ queryKey: ['inbox', 'list', tab, q], queryFn: () => api.get<{ data: Msg[]; total: number }>(`/inbox${qs(query(tab, q))}`) });
  const sync = useMutation({
    mutationFn: () => api.post<{ ran: boolean; reason?: string; imported: number }>('/inbox/sync', {}),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['inbox'] }); toast(r.ran && !r.reason ? s.synced(r.imported) : s.syncSkipped(r.reason ?? ''), r.reason ? 'error' : undefined); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const st = status.data;
  return (
    <div className="space-y-4">
      <PageHeader title={s.title} subtitle={s.subtitle} actions={isAdmin ? <Button variant="secondary" loading={sync.isPending} onClick={() => sync.mutate()}><RefreshCw className="h-4 w-4" aria-hidden />{s.syncNow}</Button> : undefined} />
      {st && (
        <p className={clsx('text-sm', st.inbox?.last_error ? 'text-red-700' : 'text-fg-muted')}>
          {st.inbox?.last_error ? s.syncError(st.inbox.last_error) : st.inbox?.last_run_at ? s.lastSync(dateTime(st.inbox.last_run_at)) : s.neverSynced}
        </p>
      )}
      <div className="flex flex-wrap gap-2" role="tablist">
        {(Object.keys(s.tabs) as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx('tap rounded-full border px-3 py-1.5 text-sm font-medium', tab === k ? 'border-accent bg-accent-50 text-accent' : 'border-line bg-surface text-fg-secondary hover:bg-surface-hover')}>
            {s.tabs[k]}{st ? ` (${st.counts[k]})` : ''}
          </button>
        ))}
      </div>
      <Input label={s.search} value={q} onChange={(e) => setQ(e.target.value)} />
      {list.isPending ? <Spinner /> : list.isError ? <ErrorNote error={list.error} onRetry={() => void list.refetch()} /> : !list.data.data.length ? <EmptyState title={s.empty} /> : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
          {list.data.data.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => setOpenId(m.id)} className="block w-full px-4 py-3 text-left hover:bg-surface-hover">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold text-fg">{who(m.from)}</span>
                  <span className="shrink-0 text-xs text-fg-muted">{dateTime(m.date)}</span>
                </div>
                <div className="text-xs text-fg-muted">{m.buyer_name ?? s.unknownSender}{m.noise_reason ? ` · ${m.noise_reason}` : ''}{m.attachments.length ? <> · <Paperclip className="inline h-3 w-3" aria-hidden /> {s.attachments(m.attachments.length)}</> : null}</div>
                <div className="truncate text-sm text-fg">{m.subject || '(no subject)'}</div>
                <div className="truncate text-sm text-fg-muted">{m.snippet}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {openId && <MessageSheet id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/** One message: text, conversation and the actions. */
function MessageSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['inbox', 'message', id], queryFn: () => api.get<Msg & { thread: Msg[] }>(`/inbox/${encodeURIComponent(id)}`) });
  const buyers = useBuyers();
  const [buyerId, setBuyerId] = useState('');
  const [earlier, setEarlier] = useState(true);
  const [replying, setReplying] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [addingBuyer, setAddingBuyer] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['inbox'] }); };
  // after "Add as a new buyer" saves: link this message (and earlier mail if ticked) to the new buyer; the buyer stays even if this fails
  const linkNew = useMutation({
    mutationFn: (newBuyerId: string) => api.patch<Msg>(`/inbox/${encodeURIComponent(id)}`, { buyer_id: newBuyerId, apply_to_sender: earlier }),
    onSuccess: () => { refresh(); toast(s.addedLinked); },
    onError: (e) => { void qc.invalidateQueries({ queryKey: ['buyers'] }); toast(s.addedNotLinked(errorMessage(e)), 'error'); },
  });
  const patch = useMutation({
    mutationFn: (body: object) => api.patch<Msg>(`/inbox/${encodeURIComponent(id)}`, body),
    onSuccess: (_m, body) => { refresh(); toast('buyer_id' in body ? s.linked : s.updated); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const options = useMemo(() => (buyers.data ?? []).map((b) => ({ value: b.id, label: b.company_name, sub: b.email ?? undefined })), [buyers.data]);
  const m = q.data;
  const buyer = m?.buyer_id ? (buyers.data ?? []).find((b) => b.id === m.buyer_id) : undefined;
  // an existing buyer with the sender's address: offered for linking instead of adding a duplicate
  const sender = m?.from?.address?.trim().toLowerCase();
  const sameEmail = !m?.buyer_id && sender ? (buyers.data ?? []).find((b) => b.email?.trim().toLowerCase() === sender) : undefined;

  return (
    <Sheet open onClose={onClose} title={m?.subject || '…'} wide>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} /> : m && (
        <div className="space-y-4">
          <dl className="grid gap-1 text-sm sm:grid-cols-[6rem_1fr]">
            <dt className="text-fg-muted">{s.from}</dt><dd>{m.from ? `${m.from.name ? `${m.from.name} ` : ''}<${m.from.address}>` : ''}</dd>
            <dt className="text-fg-muted">{s.to}</dt><dd>{m.to.map((a) => a.address).join(', ')}</dd>
            <dt className="text-fg-muted">{s.date}</dt><dd>{dateTime(m.date)}</dd>
          </dl>
          {m.attachments.length > 0 && <p className="text-sm text-fg-muted"><Paperclip className="inline h-4 w-4" aria-hidden /> {m.attachments.map((a) => a.filename ?? a.content_type).join(', ')}</p>}
          <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-muted p-3 font-sans text-sm text-fg">{m.text}</pre>

          {m.thread.length > 1 && (
            <div>
              <h3 className="mb-1 text-sm font-semibold text-fg">{s.thread}</h3>
              <ul className="space-y-1 text-sm">{m.thread.map((x) => (
                <li key={x.id} className={clsx('rounded-md px-2 py-1', x.id === m.id ? 'bg-accent-50' : '')}>
                  <span className="font-medium">{x.direction === 'out' ? s.you : who(x.from)}</span> · <span className="text-fg-muted">{dateTime(x.date)}</span> · {x.snippet.slice(0, 120)}
                </li>
              ))}</ul>
            </div>
          )}

          {m.direction === 'in' && (
            <div className="space-y-2 rounded-lg border border-line p-3">
              {m.buyer_id ? (
                <p className="text-sm">{s.linkBuyer}: <Link to={`/buyers/${m.buyer_id}`} className="font-semibold text-accent hover:underline">{m.buyer_name ?? buyer?.company_name}</Link></p>
              ) : (
                <>
                  {sameEmail && (
                    <div className="flex flex-wrap items-center gap-2 rounded-md bg-accent-50 px-3 py-2 text-sm">
                      <span>{s.alreadyBuyer}: <Link to={`/buyers/${sameEmail.id}`} className="font-semibold text-accent hover:underline">{sameEmail.company_name}</Link></span>
                      <Button variant="secondary" loading={patch.isPending} onClick={() => patch.mutate({ buyer_id: sameEmail.id, apply_to_sender: earlier })}>{s.link}</Button>
                    </div>
                  )}
                  <SearchSelect label={s.linkBuyer} value={buyerId} options={options} onChange={setBuyerId} placeholder={s.chooseBuyer} />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={earlier} onChange={(e) => setEarlier(e.target.checked)} />{s.linkEarlier}</label>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={!buyerId} loading={patch.isPending} onClick={() => patch.mutate({ buyer_id: buyerId, apply_to_sender: earlier })}>{s.link}</Button>
                    {!sameEmail && <Button variant="ghost" loading={linkNew.isPending} onClick={() => setAddingBuyer(true)}>{s.addBuyer}</Button>}
                  </div>
                </>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {m.direction === 'in' && <Button disabled={!m.buyer_id || !buyer?.email} onClick={() => setReplying(true)} title={!m.buyer_id ? s.replyNeedsBuyer : undefined}>{s.reply}</Button>}
            {m.direction === 'in' && !m.inquiry_id && <Button variant="secondary" disabled={!m.buyer_id} onClick={() => setInquiryOpen(true)}>{s.makeInquiry}</Button>}
            {m.inquiry_id && <Link to={`/inquiries/${m.inquiry_id}`} className="tap inline-flex items-center rounded-md px-3 py-2 text-sm font-medium text-accent hover:underline">{s.openInquiry}</Link>}
            {m.status !== 'done' && <Button variant="secondary" onClick={() => patch.mutate({ status: 'done' })}>{s.markDone}</Button>}
            {m.status === 'new' && <Button variant="secondary" onClick={() => patch.mutate({ status: 'ignored' })}>{s.ignore}</Button>}
            {m.status !== 'new' && <Button variant="secondary" onClick={() => patch.mutate({ status: 'new' })}>{s.markNew}</Button>}
          </div>
          {!m.buyer_id && m.direction === 'in' && <p className="text-xs text-fg-muted">{s.replyNeedsBuyer}</p>}

          {replying && m.buyer_id && buyer?.email && (
            <EmailComposeSheet open onClose={() => { setReplying(false); refresh(); }} buyerId={m.buyer_id} buyerName={buyer.company_name} to={buyer.email}
              replyTo={{ messageId: m.message_id, references: m.references, subject: m.subject }} />
          )}
          {inquiryOpen && <InquirySheet messageId={m.id} onClose={() => { setInquiryOpen(false); refresh(); }} />}
          {addingBuyer && (
            <Sheet open wide onClose={() => setAddingBuyer(false)} title={s.addBuyerTitle}>
              <div className="space-y-4">
                <div>
                  <p className="mb-1 text-sm text-fg-muted">{s.addBuyerHint}</p>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-surface-muted p-3 font-sans text-sm text-fg">{m.text}</pre>
                </div>
                <BuyerForm
                  prefill={{ email: m.from?.address ?? '', contact_name: m.from?.name ?? '', company_name: companyFromEmail(m.from?.address), lead_source: s.leadSource }}
                  onCancel={() => setAddingBuyer(false)}
                  onSaved={(b) => { setAddingBuyer(false); linkNew.mutate(b.id); }}
                />
              </div>
            </Sheet>
          )}
        </div>
      )}
    </Sheet>
  );
}

/** A small form: one product line, then the inquiry is created from the e-mail (more lines can be added on the inquiry). */
function InquirySheet({ messageId, onClose }: { messageId: string; onClose: () => void }) {
  const toast = useToast();
  const [product, setProduct] = useState('');
  const [grade, setGrade] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState<'MT' | 'KG' | 'QTL'>('MT');
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ id: string; inquiry_code: string } | null>(null);
  const create = useMutation({
    mutationFn: () => api.post<{ id: string; inquiry_code: string }>(`/inbox/${encodeURIComponent(messageId)}/inquiry`, { products: [{ product_name: product, quantity: qty.trim(), unit, ...(grade.trim() ? { grade: grade.trim() } : {}) }] }),
    onSuccess: (r) => { setMade(r); toast(s.inquiryMade(r.inquiry_code)); },
    onError: (e) => setError(errorMessage(e)),
  });
  const go = () => { if (!product || !/^\d+(\.\d{1,3})?$/.test(qty.trim()) || Number(qty) <= 0) { setError(s.needQuantity); return; } setError(null); create.mutate(); };
  return (
    <Sheet open onClose={onClose} title={s.inquiryTitle}
      footer={made ? <Link to={`/inquiries/${made.id}`} className="tap flex w-full items-center justify-center rounded-lg bg-paprika px-4 py-2 text-sm font-semibold text-white hover:bg-paprika-700">{s.openInquiry}</Link>
        : <Button className="w-full" loading={create.isPending} onClick={go}>{s.createInquiry}</Button>}>
      <div className="space-y-3">
        <p className="text-sm text-fg-muted">{s.inquiryHint}</p>
        <Select label={s.product} value={product} onChange={(e) => setProduct(e.target.value)}>
          <option value="" />
          {APPROVED_PRODUCT_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <Input label={s.grade} value={grade} maxLength={100} onChange={(e) => setGrade(e.target.value)} />
        <div className="grid grid-cols-[2fr_1fr] gap-3">
          <Input label={s.quantity} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          <Select label={s.unit} value={unit} onChange={(e) => setUnit(e.target.value as 'MT' | 'KG' | 'QTL')}>
            <option value="MT">MT</option><option value="KG">KG</option><option value="QTL">QTL</option>
          </Select>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Sheet>
  );
}
