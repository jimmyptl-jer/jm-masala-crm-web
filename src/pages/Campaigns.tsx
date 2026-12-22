/**
 * Campaigns (route `/campaigns`): the weekly rates and market update. A campaign is written (by a person or by Claude), sent for approval,
 * approved by an administrator and then sent by the API in the background, one e-mail per buyer, from the business mailbox, within the daily limit.
 * The preview shows who it reaches and one e-mail exactly as a buyer sees it, with today's price list worked out by the API.
 * API: GET /campaigns, POST /campaigns, GET /campaigns/:id (with preview), PATCH /campaigns/:id, POST /campaigns/:id/{submit,return,approve,test,pause,resume}.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, EmptyState, ErrorNote, Input, PageHeader, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { t } from '@/strings';

const s = t.campaigns;
const STAGES = ['new_lead', 'contacted', 'qualified', 'requirements_received', 'quotation_sent', 'sample_requested', 'sample_payment_pending', 'sample_dispatched', 'sample_approved', 'negotiation', 'po_received', 'won', 'lost'];
interface Audience { countries: string[]; stages: string[]; products: string[]; only_uncontacted: boolean }
interface Campaign {
  id: string; name: string; subject: string; intro: string; include_price_list: boolean; own_products_only: boolean; audience: Audience; status: string;
  created_by_name: string; created_at: string; return_note: string | null; approved_by_name: string | null; sent: number; failed: number; last_error: string | null;
}
interface Detail extends Campaign { preview: { matched: number; to_send: number; already_sent: number; today_limit_left: number; warnings: string[]; sample: { to: string; subject: string; text: string } | null } }

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({ name: `Weekly update ${today()}`, subject: `Weekly rates and market update - ${today()}`, intro: '', include_price_list: true, own_products_only: true, audience: { countries: [], stages: [], products: [], only_uncontacted: false } as Audience });
type Form = ReturnType<typeof blank>;
/** Label colours per campaign status (status tints only). */
const TONE: Record<string, string> = { pending: 'bg-warning-bg text-warning-ink', returned: 'bg-danger-bg text-danger-ink', sending: 'bg-info-bg text-info-ink', paused: 'bg-warning-bg text-warning-ink', done: 'bg-success-bg text-success-ink' };

export default function Campaigns() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Campaign | 'new' | null>(null);
  const q = useQuery({ queryKey: ['campaigns'], queryFn: () => api.get<{ data: Campaign[] }>('/campaigns') });
  return (
    <div className="space-y-3">
      <PageHeader title={s.title} subtitle={s.subtitle} actions={<Button onClick={() => setEditing('new')}>{s.newCampaign}</Button>} />
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : !q.data.data.length ? <EmptyState title={s.empty}>{s.emptyHint}</EmptyState> : q.data.data.map((c) => (
        <Card key={c.id} className="overflow-hidden">
          <button type="button" onClick={() => setOpenId(c.id)} className="block w-full px-4 py-3.5 text-left transition-colors hover:bg-surface-hover md:px-5 md:py-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0 break-words text-base font-bold text-ink">{c.name}</span>
              <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11.5px] font-bold ${TONE[c.status] ?? 'bg-surface-muted text-ink-secondary'}`}>{s.status[c.status] ?? c.status}</span>
            </div>
            <div className="mt-0.5 break-words text-sm text-ink-secondary">{c.subject}</div>
            <div className="mt-1 text-xs text-ink-muted">{s.by(c.created_by_name, dateTime(c.created_at))}{c.status === 'sending' || c.status === 'done' || c.status === 'paused' ? ` · ${s.sentCount(c.sent, c.failed)}` : ''}</div>
          </button>
        </Card>
      ))}
      {editing && <EditSheet existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {openId && <DetailSheet id={openId} onClose={() => setOpenId(null)} onEdit={(c) => { setOpenId(null); setEditing(c); }} />}
    </div>
  );
}

function EditSheet({ existing, onClose }: { existing: Campaign | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(existing ? { name: existing.name, subject: existing.subject, intro: existing.intro, include_price_list: existing.include_price_list, own_products_only: existing.own_products_only, audience: existing.audience } : blank());
  const [countries, setCountries] = useState((existing?.audience.countries ?? []).join(', '));
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, audience: { ...f.audience, countries: countries.split(',').map((x) => x.trim()).filter(Boolean) } };
      return existing ? api.patch<Campaign>(`/campaigns/${existing.id}`, body) : api.post<Campaign>('/campaigns', body);
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['campaigns'] }); toast(s.saved); onClose(); },
    onError: (e) => setError(errorMessage(e)),
  });
  const go = () => { if (!f.name.trim() || !f.subject.trim() || !f.intro.trim()) { setError(s.needFields); return; } setError(null); save.mutate(); };
  const toggleStage = (k: string) => setF((x) => ({ ...x, audience: { ...x.audience, stages: x.audience.stages.includes(k) ? x.audience.stages.filter((y) => y !== k) : [...x.audience.stages, k] } }));
  return (
    <Sheet open onClose={onClose} title={existing ? s.formTitleEdit : s.formTitleNew} wide footer={<Button className="w-full" loading={save.isPending} onClick={go}>{s.save}</Button>}>
      <div className="space-y-3">
        <Input label={s.name} hint={s.nameHint} value={f.name} maxLength={100} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Input label={s.subject} value={f.subject} maxLength={200} onChange={(e) => setF({ ...f, subject: e.target.value })} />
        <Textarea label={s.intro} hint={s.introHint} value={f.intro} rows={10} maxLength={20000} onChange={(e) => setF({ ...f, intro: e.target.value })} />
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.include_price_list} onChange={(e) => setF({ ...f, include_price_list: e.target.checked })} />{s.includePrices}</label>
        <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-paprika" checked={f.own_products_only} disabled={!f.include_price_list} onChange={(e) => setF({ ...f, own_products_only: e.target.checked })} />{s.ownProducts}</label>
        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="text-sm font-semibold">{s.audience}</div>
          <p className="text-xs text-fg-muted">{s.audienceHint}</p>
          <Input label={s.countries} value={countries} onChange={(e) => setCountries(e.target.value)} />
          <fieldset><legend className="mb-1 text-sm font-medium">{s.stages}</legend>
            <div className="flex flex-wrap gap-2">{STAGES.map((k) => (
              <label key={k} className="flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3 text-xs"><input type="checkbox" className="accent-paprika" checked={f.audience.stages.includes(k)} onChange={() => toggleStage(k)} />{k.replace(/_/g, ' ')}</label>
            ))}</div>
          </fieldset>
        </div>
        {error && <p role="alert" className="text-sm text-danger-ink">{error}</p>}
      </div>
    </Sheet>
  );
}

function DetailSheet({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (c: Campaign) => void }) {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<'approve' | 'return' | null>(null);
  const [note, setNote] = useState('');
  const q = useQuery({ queryKey: ['campaigns', id], queryFn: () => api.get<Detail>(`/campaigns/${id}`), refetchInterval: 30_000 });
  const done = (msg: string) => { void qc.invalidateQueries({ queryKey: ['campaigns'] }); toast(msg); setConfirm(null); };
  const act = useMutation({
    mutationFn: (a: { path: string; body?: object; msg: string }) => api.post<{ to?: string }>(`/campaigns/${id}/${a.path}`, a.body ?? {}),
    onSuccess: (r, a) => done(a.path === 'test' ? s.tested(r.to ?? '') : a.msg),
    onError: (e) => { toast(errorMessage(e), 'error'); setConfirm(null); },
  });
  const c = q.data;
  const p = c?.preview;
  return (
    <Sheet open onClose={onClose} title={c?.name ?? '…'} wide>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} /> : c && p && (
        <div className="space-y-4">
          <div className="text-sm"><span className="font-semibold">{s.status[c.status] ?? c.status}</span> · {s.sentCount(c.sent, c.failed)}{c.approved_by_name ? ` · ${c.approved_by_name}` : ''}</div>
          {c.return_note && <p className="rounded-lg border border-line bg-surface-muted p-3 text-sm">“{c.return_note}”</p>}
          {c.last_error && <p role="alert" className="text-sm text-red-700">{s.lastError(c.last_error)}</p>}
          <div className="rounded-lg border border-line p-3 text-sm">
            <div className="font-semibold">{s.preview}</div>
            <div>{s.reaches(p.to_send)}{p.already_sent ? ` · ${s.alreadySent(p.already_sent)}` : ''} · {s.limitLeft(p.today_limit_left)}</div>
            {p.warnings.map((w) => <p key={w} className="mt-1 text-warning-ink">{w}</p>)}
          </div>
          {p.sample && (
            <div>
              <div className="mb-1 text-xs text-fg-muted">{s.sampleTo(p.sample.to)}</div>
              <div className="text-sm font-semibold">{p.sample.subject}</div>
              <pre className="mt-1 whitespace-pre-wrap md:max-h-96 md:overflow-auto rounded-lg border border-line bg-surface-muted p-3 font-sans text-sm">{p.sample.text}</pre>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {(c.status === 'draft' || c.status === 'returned') && <Button variant="secondary" onClick={() => onEdit(c)}>{s.edit}</Button>}
            {(c.status === 'draft' || c.status === 'returned') && <Button loading={act.isPending} onClick={() => act.mutate({ path: 'submit', msg: s.submitted })}>{s.submit}</Button>}
            {isAdmin && c.status === 'pending' && <Button onClick={() => setConfirm('approve')}>{s.approve}</Button>}
            {isAdmin && c.status === 'pending' && <Button variant="secondary" onClick={() => setConfirm('return')}>{s.returnIt}</Button>}
            {isAdmin && c.status === 'sending' && <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ path: 'pause', msg: s.paused })}>{s.pause}</Button>}
            {isAdmin && c.status === 'paused' && <Button loading={act.isPending} onClick={() => act.mutate({ path: 'resume', msg: s.resumed })}>{s.resume}</Button>}
            {isAdmin && p.sample && c.status !== 'done' && <Button variant="secondary" loading={act.isPending} onClick={() => act.mutate({ path: 'test', msg: '' })}>{s.test}</Button>}
          </div>
          <Sheet open={confirm !== null} onClose={() => setConfirm(null)} title={confirm === 'return' ? s.returnTitle : s.approveTitle}
            footer={<div className="flex gap-2"><Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>{s.cancel}</Button>
              <Button className="flex-[2]" loading={act.isPending} onClick={() => act.mutate(confirm === 'return' ? { path: 'return', body: note.trim() ? { note: note.trim() } : {}, msg: s.returned } : { path: 'approve', msg: s.approved })}>{confirm === 'return' ? s.returnIt : s.yes}</Button></div>}>
            {confirm === 'return' ? <Textarea label={s.returnNote} value={note} rows={3} maxLength={1000} onChange={(e) => setNote(e.target.value)} /> : <p className="text-base text-fg-secondary">{s.approveText(p.to_send)}</p>}
          </Sheet>
        </div>
      )}
    </Sheet>
  );
}
