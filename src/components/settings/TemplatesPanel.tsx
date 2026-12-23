/**
 * Settings > Terms templates (admin): the Terms & Conditions of each kind of deal (for example "CIF - TT staged"), chosen on the quote
 * form. A clause may use {incoterm}, {port}, {payment}, {delivery} and {validity_days}, which the API fills from the quote; a locked
 * clause cannot be changed on a quote. API: GET/POST /terms-templates, PATCH /terms-templates/:id (key ['terms-templates']).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, ErrorNote, Input, Select, Sheet, Spinner, Textarea, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import type { TermsTemplate } from '@/lib/types';
import { t } from '@/strings';

const s = t.settings;
type Form = Omit<TermsTemplate, 'id' | 'updated_at'>;
const blank = (): Form => ({ name: '', type: 'export', incoterm: 'CIF', payment_text: '', delivery_text: '', clauses: [{ label: 'Payment', text: '{payment}', locked: false }], is_default: false, active: true, for_pi: false });

export function TemplatesPanel() {
  const [editing, setEditing] = useState<TermsTemplate | 'new' | null>(null);
  const q = useQuery({ queryKey: ['terms-templates'], queryFn: () => api.get<{ data: TermsTemplate[] }>('/terms-templates') });
  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-secondary">{s.templatesHelp}</p>
      {q.isPending ? <Spinner /> : q.isError ? <ErrorNote error={q.error} onRetry={() => void q.refetch()} /> : q.data.data.map((x) => (
        <button key={x.id} type="button" onClick={() => setEditing(x)} className="block w-full rounded-lg border border-line p-3 text-left">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold text-fg">{x.name}</span>
            <span className="text-xs text-fg-muted">{[x.type === 'domestic' ? t.common.type.domestic : x.incoterm, x.for_pi ? s.templateForPi : s.templateForQuote, x.is_default ? s.templateDefault : '', x.active ? '' : s.templateOff].filter(Boolean).join(' · ')}</span>
          </div>
          <div className="text-xs text-fg-muted">{x.clauses.map((c) => c.label).join(', ')}</div>
        </button>
      ))}
      <Button variant="secondary" className="w-full" onClick={() => setEditing('new')}><Plus className="h-5 w-5" aria-hidden />{s.addTemplate}</Button>
      {editing && <TemplateSheet existing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TemplateSheet({ existing, onClose }: { existing: TermsTemplate | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(existing ? { name: existing.name, type: existing.type, incoterm: existing.incoterm, payment_text: existing.payment_text, delivery_text: existing.delivery_text, clauses: existing.clauses.map((c) => ({ ...c })), is_default: existing.is_default, active: existing.active, for_pi: existing.for_pi === true } : blank());
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => (existing ? api.patch<TermsTemplate>(`/terms-templates/${existing.id}`, f) : api.post<TermsTemplate>('/terms-templates', f)),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['terms-templates'] }); toast(s.templateSaved); onClose(); },
    onError: (e) => { setError(errorMessage(e)); setFields((e as { fields?: Record<string, string> }).fields ?? {}); },
  });
  const setClause = (i: number, p: Partial<Form['clauses'][number]>) => setF((x) => ({ ...x, clauses: x.clauses.map((c, j) => (j === i ? { ...c, ...p } : c)) }));
  return (
    <Sheet open onClose={onClose} title={existing ? s.templateEdit : s.templateNew} wide footer={<Button className="w-full" loading={save.isPending} onClick={() => { setError(null); setFields({}); save.mutate(); }}>{s.save}</Button>}>
      <div className="space-y-3">
        <Input label={s.templateName} value={f.name} maxLength={100} error={fields.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Select label={s.templateType} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Form['type'], incoterm: e.target.value === 'domestic' ? null : f.incoterm ?? 'CIF' })}>
            <option value="export">{t.common.type.export}</option><option value="domestic">{t.common.type.domestic}</option>
          </Select>
          {f.type === 'export' && (
            <Select label={s.templateIncoterm} value={f.incoterm ?? ''} error={fields.incoterm} onChange={(e) => setF({ ...f, incoterm: e.target.value })}>
              {['FOB', 'CIF', 'CFR', 'EXW'].map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          )}
        </div>
        <Textarea label={s.templatePayment} hint={s.templatePaymentHint} rows={2} value={f.payment_text} error={fields.payment_text} onChange={(e) => setF({ ...f, payment_text: e.target.value })} />
        <Textarea label={s.templateDelivery} rows={2} value={f.delivery_text} error={fields.delivery_text} onChange={(e) => setF({ ...f, delivery_text: e.target.value })} />
        <fieldset className="space-y-3 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm font-semibold">{s.templateClauses}</legend>
          <p className="text-xs text-fg-muted">{s.templatePlaceholders}</p>
          {fields.clauses && <p role="alert" className="text-sm text-red-700">{fields.clauses}</p>}
          {f.clauses.map((c, i) => (
            <div key={i} className="space-y-1 rounded-lg border border-line p-2">
              <Input label={s.clauseTitle} value={c.label} maxLength={60} error={fields[`clauses.${i}.label`]} onChange={(e) => setClause(i, { label: e.target.value })} />
              <Textarea label={s.clauseText} rows={3} value={c.text} error={fields[`clauses.${i}.text`]} onChange={(e) => setClause(i, { text: e.target.value })} />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.locked} onChange={(e) => setClause(i, { locked: e.target.checked })} />{s.clauseLocked}</label>
                <Button variant="secondary" className="px-3 text-red-700" aria-label={s.clauseRemove} onClick={() => setF((x) => ({ ...x, clauses: x.clauses.filter((_, j) => j !== i) }))}><Trash2 className="h-5 w-5" aria-hidden /></Button>
              </div>
            </div>
          ))}
          <Button variant="secondary" className="w-full" onClick={() => setF((x) => ({ ...x, clauses: [...x.clauses, { label: '', text: '', locked: false }] }))}><Plus className="h-5 w-5" aria-hidden />{s.clauseAdd}</Button>
        </fieldset>
        <label className="flex min-h-tap items-center gap-2 text-sm"><input type="checkbox" checked={f.for_pi === true} onChange={(e) => setF({ ...f, for_pi: e.target.checked })} />{s.templateIsPi}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_default} onChange={(e) => setF({ ...f, is_default: e.target.checked })} />{s.templateIsDefault}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />{s.templateActive}</label>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>
    </Sheet>
  );
}
