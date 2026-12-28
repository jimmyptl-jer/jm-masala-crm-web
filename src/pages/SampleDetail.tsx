/**
 * One sample: /samples/:id, laid out like the PI deal page and the quotation page (owner, 28 Dec 2026: "a similar UI for our whole order
 * processing flow"). Header (phones a paprika card; desktop the paprika "← Samples" link, the big title, status and result), the strip
 * Requested → Dispatched → Feedback received (from the sample's own status and dates), then on the left the Sample card with the actions
 * (Edit, Archive / Restore) and the Dispatch card; on the right the Status card and the buyer's feedback and notes. The cost shows for an
 * administrator only (the API sends it to them only). API: GET /samples/:id (key ['sample', id]), PATCH /samples/:id (archive /
 * restore); every change invalidates ['samples'].
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ChevronLeft, Pencil, RotateCcw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { SampleResultPill, SampleStatusPill } from '@/components/samples/SamplePills';
import { Button, Card, ErrorNote, Spinner, useToast } from '@/components/ui';
import { DealHeader } from '@/components/record/DealHeader';
import { StepStrip, type Step } from '@/components/record/StepStrip';
import { DeleteForGood } from '@/components/record/DeleteForGood';
import { api, ApiError } from '@/lib/api';
import { date } from '@/lib/format';
import type { SampleDetail as SampleDetailData } from '@/lib/samples';
import { t } from '@/strings';

const s = t.samples;
const d = s.detail;
const card = 'p-4 md:px-5 md:py-[18px]';

/** One label / value row of a card; nothing when the value is empty. */
const Row = ({ label, children }: { label: string; children: React.ReactNode }) =>
  children ? <div className="flex justify-between gap-3 border-t border-line-soft py-[7px]"><dt className="shrink-0 text-ink-muted">{label}</dt><dd className="min-w-0 break-words text-right text-ink">{children}</dd></div> : null;

/** The strip: requested (always done), dispatched (sent), feedback received; the step after the last one done is "now". */
function sampleSteps(x: SampleDetailData): Step[] {
  const done = { requested: true, dispatched: x.status !== 'requested' || !!x.sent_at, feedback_received: x.status === 'feedback_received' };
  const at = { requested: x.requested_at, dispatched: x.sent_at, feedback_received: null };
  const keys = ['requested', 'dispatched', 'feedback_received'] as const;
  const next = keys.findIndex((k) => !done[k]);
  return keys.map((k, i) => ({ key: k, state: done[k] ? 'done' : i === next ? 'now' : 'next', at: done[k] ? at[k] : null }));
}

export default function SampleDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ['sample', id], queryFn: () => api.get<SampleDetailData>(`/samples/${id}`), enabled: !!id });
  const archive = useMutation({
    mutationFn: (archived: boolean) => api.patch(`/samples/${id}`, { archived }),
    onSuccess: async (_r, archived) => { await qc.invalidateQueries({ queryKey: ['samples'] }); await qc.invalidateQueries({ queryKey: ['sample', id] }); toast(archived ? s.form.archived : s.form.restored); },
  });
  const back = <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm text-ink-secondary"><Link to="/samples" className="inline-flex min-h-tap items-center gap-1 hover:underline"><ChevronLeft className="h-4 w-4" aria-hidden />{d.back}</Link></nav>;
  if (query.isPending) return <div className="space-y-4">{back}<Spinner /></div>;
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return <div className="space-y-4">{back}<ErrorNote error={notFound ? new Error(d.notFound) : query.error} onRetry={notFound ? undefined : () => void query.refetch()} /></div>;
  }
  const x = query.data;
  const title = <><Link to={`/buyers/${x.buyer_id}`} className="hover:underline">{x.buyer_name}</Link> <span className="font-normal opacity-80">· {x.sample_code}</span></>;
  const subline = [`${x.product_name}${x.grade ? ` · ${x.grade}` : ''}`, s.grams(x.weight_g), `${d.requested} ${date(x.requested_at)}`].join(' · ');
  const actions = (
    <>
      <Link to={`/samples/${x.id}/edit`} className="tap inline-flex items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-hover"><Pencil className="h-4 w-4" aria-hidden />{s.actions.edit}</Link>
      <Button variant="secondary" loading={archive.isPending} onClick={() => archive.mutate(!x.archived)}>{x.archived ? <><RotateCcw className="h-4 w-4" aria-hidden />{s.actions.restore}</> : <><Archive className="h-4 w-4" aria-hidden />{s.actions.archive}</>}</Button>
      <DeleteForGood kind="sample" id={x.id} label={x.sample_code} />
    </>
  );
  return (
    <div className="space-y-4 md:space-y-5">
      <DealHeader back={{ to: '/samples', label: d.back }} title={title} subline={subline} badges={<><SampleStatusPill status={x.status} /><SampleResultPill result={x.result} /></>} />
      <StepStrip steps={sampleSteps(x)} labels={d.steps} label={d.steps.label} />
      {x.archived && <p className="rounded-xl border border-line bg-surface-muted px-4 py-3 text-sm text-ink-muted">{d.archivedNote}</p>}
      {archive.isError && <ErrorNote error={archive.error} />}

      <div className="grid items-start gap-4 md:gap-[18px] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className="p-4 md:px-[22px] md:py-5" aria-label={d.sample}>
            <h2 className="mb-2 text-base font-bold text-ink md:text-[17px]">{d.sample}</h2>
            <dl className="text-sm">
              <Row label={s.cols.product}><Link to={`/products/${encodeURIComponent(x.product_name)}`} className="font-semibold text-paprika hover:underline">{x.product_name}</Link></Row>
              <Row label={s.form.grade}>{x.grade}</Row>
              <Row label={s.cols.weight}>{s.grams(x.weight_g)}</Row>
              {x.cost_inr !== undefined && <Row label={s.cols.cost}>{x.cost_inr ? `₹${Number(x.cost_inr).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : null}</Row>}
            </dl>
            <div className="mt-3.5 flex flex-wrap gap-2">{actions}</div>
          </Card>
          <Card className={card} aria-label={d.dispatch}>
            <h2 className="mb-2 text-base font-bold text-ink">{d.dispatch}</h2>
            <dl className="text-sm">
              <Row label={s.cols.sent}>{x.sent_at ? date(x.sent_at) : '—'}</Row>
              <Row label={s.form.courier}>{x.courier}</Row>
              <Row label={s.form.tracking}>{x.tracking_no}</Row>
            </dl>
          </Card>
        </div>

        <div className="min-w-0 space-y-4 md:space-y-[18px]">
          <Card className={card}>
            <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-base font-bold text-ink">{d.statusCard}</h2><SampleStatusPill status={x.status} /></div>
            <dl className="text-sm">
              <Row label={s.filters.buyer}><Link to={`/buyers/${x.buyer_id}`} className="font-semibold text-paprika hover:underline">{x.buyer_name}</Link></Row>
              <Row label={s.cols.result}><SampleResultPill result={x.result} /></Row>
              <Row label={s.cols.owner}>{x.assigned_name ?? s.unassigned}</Row>
              <Row label={d.requested}>{date(x.requested_at)}</Row>
            </dl>
          </Card>
          <Card className={card}>
            <h2 className="mb-2 text-base font-bold text-ink">{d.feedback}</h2>
            <p className="whitespace-pre-wrap text-sm text-ink-secondary">{x.feedback || d.noFeedback}</p>
            <h2 className="mb-2 mt-5 text-base font-bold text-ink">{d.notes}</h2>
            <p className="whitespace-pre-wrap text-sm text-ink-secondary">{x.notes || d.noNotes}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
