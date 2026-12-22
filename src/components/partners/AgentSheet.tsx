/**
 * Sheet to add or edit a commission agent's terms on the partner profile: commission % of the PI value before GST, countries, products,
 * agreement date and payout bank details. The commission and bank details are for administrators only: a sales user does not see or send
 * them (the API keeps them). API: PATCH /partners/:id { agent }, which refreshes ['partner', id] and ['partners'].
 */
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ErrorNote, Input, Sheet, errorMessage, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import type { Partner } from '@/lib/partners';
import { t } from '@/strings';

const c = t.commission;
const list = (v: string) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];

/** Closed while `partner` is null. @param props.isAdmin may see and enter the commission and bank details. */
export function AgentSheet({ partner, isAdmin, onClose }: { partner: Partner | null; isAdmin: boolean; onClose: () => void }) {
  return <Sheet open={!!partner} onClose={onClose} title={partner?.agent ? c.editTerms : c.addTerms}>{partner && <AgentForm key={partner.id} partner={partner} isAdmin={isAdmin} onClose={onClose} />}</Sheet>;
}

function AgentForm({ partner, isAdmin, onClose }: { partner: Partner; isAdmin: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const a = partner.agent;
  const [f, setF] = useState({
    commission_pct: a?.commission_pct ?? '', countries: (a?.countries ?? []).join(', '), products: (a?.products ?? []).join(', '), agreement_date: a?.agreement_date ?? '',
    bank_account_name: a?.bank_account_name ?? '', bank_name: a?.bank_name ?? '', bank_account_number: a?.bank_account_number ?? '', bank_swift: a?.bank_swift ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fatal, setFatal] = useState<unknown>(null);
  const field = (k: keyof typeof f) => ({ value: f[k], error: errors[`agent.${k}`], onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })) });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFatal(null);
    setErrors({});
    const agent: Record<string, unknown> = { countries: list(f.countries), products: list(f.products), agreement_date: f.agreement_date || null };
    if (isAdmin) {
      agent.commission_pct = f.commission_pct.trim() || null;
      agent.bank_account_name = f.bank_account_name.trim() || null;
      agent.bank_name = f.bank_name.trim() || null;
      agent.bank_account_number = f.bank_account_number.trim() || null;
      agent.bank_swift = f.bank_swift.trim().toUpperCase() || null;
    }
    try {
      await api.patch(`/partners/${partner.id}`, { agent });
      void qc.invalidateQueries({ queryKey: ['partner', partner.id] });
      void qc.invalidateQueries({ queryKey: ['partners'] });
      toast(c.saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields && Object.keys(err.fields).length) { setErrors(err.fields); toast(t.common.fixFields, 'error'); }
      else { setFatal(err); toast(errorMessage(err) || t.common.saveFailed, 'error'); }
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="space-y-4">
      {isAdmin && <Input label={c.pct} inputMode="decimal" hint={c.pctHint} {...field('commission_pct')} />}
      <Input label={c.countries} optional hint={c.listHint} {...field('countries')} />
      <Input label={c.products} optional hint={c.listHint} {...field('products')} />
      <Input label={c.agreement} optional type="date" {...field('agreement_date')} />
      {isAdmin ? (
        <fieldset className="space-y-4">
          <legend className="mb-1 text-sm font-bold uppercase tracking-wide text-ink-muted">{c.bank}</legend>
          <Input label={c.accountName} optional {...field('bank_account_name')} />
          <Input label={c.bankName} optional {...field('bank_name')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={c.accountNumber} optional {...field('bank_account_number')} />
            <Input label={c.swift} optional {...field('bank_swift')} />
          </div>
        </fieldset>
      ) : <p className="text-xs text-ink-muted">{c.adminOnly}</p>}
      {errors.agent && <p role="alert" className="text-xs text-danger-ink">{errors.agent}</p>}
      {fatal !== null && <ErrorNote error={fatal} />}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{c.cancel}</Button>
        <Button type="submit" loading={busy}>{c.save}</Button>
      </div>
    </form>
  );
}
