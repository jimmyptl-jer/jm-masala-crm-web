/**
 * Partner profile: /partners/:id. Header with the role badges, status and call / WhatsApp / e-mail buttons; the company details; Contacts
 * (add, edit, remove, one primary); Services per role with their documents (amber within 30 days of expiry, red when expired) and, for
 * administrators only, the rate, minimum order and payment terms; the activity timeline with "Log activity". Archive and restore live here.
 * A commission agent also shows its agent terms (components/partners/AgentSheet.tsx; commission % and bank details for administrators
 * only), the buyers it introduced, and, for administrators, its commission per order with earned / paid / owed per currency (worked out by
 * the API).
 * Roles (lib/roles.ts): everyone reads the profile; every change (edit, contacts, services, agent terms, log activity, archive) is sales
 * work (canSell), so accounts and warehouse read only. The agent's % and payout bank and the commission rows for accounts and
 * administrators (canSeeCommission); service rates for administrators only. Commission amounts with moneyShort (no decimals).
 * API: GET /partners/:id (key ['partner', id]), PATCH /partners/:id (archive, restore, contacts, services), POST /partners/:id/activities.
 */
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Archive, ChevronLeft, Mail, MessageCircle, MessageSquarePlus, Pencil, Phone, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { ContactSheet } from '@/components/partners/ContactSheet';
import { PartnerForm } from '@/components/partners/PartnerForm';
import { ServiceSheet } from '@/components/partners/ServiceSheet';
import { AgentSheet } from '@/components/partners/AgentSheet';
import { LogActivitySheet, RoleBadges, StatusPill } from '@/components/partners/shared';
import { Button, EmptyState, ErrorNote, Sheet, Spinner, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { date, dateTime, money, moneyShort } from '@/lib/format';
import { usePartner } from '@/lib/hooks';
import { expiryTone, type PartnerContact, type PartnerService } from '@/lib/partners';
import { canReadBuyers, canSeeCommission, canSell } from '@/lib/roles';
import { t } from '@/strings';
import { DeleteForGood } from '@/components/record/DeleteForGood';

const s = t.partners;
const p = s.p;
const cm = t.commission;
const digits = (v: string) => v.replace(/[^\d]/g, '');

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return children ? <div><dt className="text-xs font-medium text-ink-muted">{label}</dt><dd className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{children}</dd></div> : null;
}

function ExpiryChip({ expiresAt }: { expiresAt: string | null }) {
  const tone = expiryTone(expiresAt);
  if (tone === 'none') return null;
  return <span className={clsx('rounded-full px-2 py-0.5 text-xs font-semibold', tone === 'expired' ? 'bg-danger-bg text-danger-ink' : tone === 'soon' ? 'bg-warning-bg text-warning-ink' : 'bg-surface-muted text-ink-secondary')}>
    {date(expiresAt)}{tone === 'expired' ? ` · ${p.sv.expired}` : tone === 'soon' ? ` · ${p.sv.soon}` : ''}</span>;
}

export default function PartnerDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();
  const { isAdmin, role } = useAuth();
  // changes are sales work (PATCH /partners, POST /partners/:id/activities); accounts pays commission, so it sees the agent terms
  const canEdit = canSell(role);
  const seeCommission = canSeeCommission(role);
  const query = usePartner(id);
  const [editing, setEditing] = useState(false);
  const [logging, setLogging] = useState(false);
  const [contact, setContact] = useState<PartnerContact | 'new' | null>(null);
  const [service, setService] = useState<PartnerService | 'new' | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);

  if (query.isPending) return <Spinner label={s.loading} />;
  if (query.isError) {
    return query.error instanceof ApiError && query.error.status === 404
      ? <EmptyState title={s.notFound}><Link to="/partners" className="mt-2 font-semibold text-paprika underline">{p.back}</Link></EmptyState>
      : <ErrorNote error={query.error} onRetry={() => void query.refetch()} />;
  }
  const partner = query.data;
  const main = partner.contacts.find((c) => c.is_primary) ?? partner.contacts[0];
  const phone = main?.phone || partner.phone;
  const whatsapp = main?.whatsapp || partner.whatsapp || phone;
  const email = main?.email || partner.email;
  const location = [partner.address, [partner.city, partner.state].filter(Boolean).join(', '), [partner.country, partner.postal_code].filter(Boolean).join(' ')].filter(Boolean).join('\n');

  async function setArchived(archived: boolean) {
    setBusy(true);
    setProblem(null);
    try {
      await api.patch(`/partners/${partner.id}`, { archived });
      void qc.invalidateQueries({ queryKey: ['partner', partner.id] });
      void qc.invalidateQueries({ queryKey: ['partners'] });
      toast(archived ? p.archivedToast : p.restoredToast);
    } catch (e) { setProblem(e); } finally { setBusy(false); }
  }

  const link = 'tap inline-flex items-center gap-2 rounded-lg border border-paprika bg-surface px-3 text-sm font-semibold text-paprika hover:bg-paprika-50';

  return <div className="space-y-4 md:space-y-5">
    <Link to="/partners" className="tap inline-flex items-center gap-1 text-sm font-semibold text-ink-secondary hover:text-ink"><ChevronLeft className="h-4 w-4" />{p.back}</Link>

    <header className="card p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="font-mono text-xs font-semibold text-ink-muted">{partner.partner_code}</div>
          <h1 className="mt-0.5 break-words text-[22px] font-bold tracking-tight text-ink md:text-[26px]">{partner.company_name}</h1>
          {partner.legal_name && <p className="text-sm text-ink-muted">{partner.legal_name}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2"><RoleBadges roles={partner.roles} /><StatusPill status={partner.status} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {phone && <a href={`tel:${phone}`} className={link}><Phone className="h-4 w-4" />{p.call}</a>}
          {whatsapp && <a href={`https://wa.me/${digits(whatsapp)}`} target="_blank" rel="noreferrer" className={link}><MessageCircle className="h-4 w-4" />{p.whatsapp}</a>}
          {email && <a href={`mailto:${email}`} className={link}><Mail className="h-4 w-4" />{p.email}</a>}
          {canEdit && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" />{p.edit}</Button>}
          {canEdit && <Button onClick={() => setLogging(true)}><MessageSquarePlus className="h-4 w-4" />{p.logActivity}</Button>}
          <DeleteForGood kind="partner" id={partner.id} label={partner.partner_code} />
        </div>
      </div>
      {partner.archived && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted px-4 py-3 text-sm text-ink-secondary"><span>{p.archived}</span>{canEdit && <Button variant="secondary" loading={busy} onClick={() => void setArchived(false)}><RotateCcw className="h-4 w-4" />{p.restore}</Button>}</div>}
      {problem !== null && <div className="mt-4"><ErrorNote error={problem} /></div>}
    </header>

    <div className="grid gap-4 md:gap-[18px] lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-4 md:space-y-[18px]">
        <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-services">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="pd-services" className="text-base font-bold text-ink">{p.services}</h2>{canEdit && <Button variant="secondary" onClick={() => setService('new')}><Plus className="h-4 w-4" />{p.addService}</Button>}</div>
          {partner.services.length === 0 ? <p className="text-sm text-ink-muted">{p.noServices}</p> : <ul className="space-y-3">{partner.services.map((x) => (
            <li key={x.id} className="rounded-lg border border-line p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0"><span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold text-ink-secondary">{s.roles[x.role]}</span><div className="mt-1 break-words font-semibold text-ink">{x.service_name || s.roles[x.role]}</div></div>
                {canEdit && <Button variant="ghost" aria-label={`${p.editService}: ${x.service_name || s.roles[x.role]}`} onClick={() => setService(x)}><Pencil className="h-4 w-4" /></Button>}
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                <Row label={p.sv.products}>{x.products_supplied.join(', ')}</Row>
                <Row label={p.sv.areas}>{x.service_areas.join(', ')}</Row>
                <Row label={p.sv.lead}>{x.lead_time_days == null ? '' : p.sv.leadDays(x.lead_time_days)}</Row>
                <Row label={p.sv.capacity}>{x.capacity_notes}</Row>
                {isAdmin && <Row label={p.sv.rate}>{x.rate_amount ? `${money(x.rate_amount, x.rate_currency)}${x.rate_unit ? ` ${p.units[x.rate_unit] ?? x.rate_unit}` : ''}` : ''}</Row>}
                {isAdmin && <Row label={p.sv.minimum}>{x.minimum_order_quantity}</Row>}
                {isAdmin && <Row label={p.sv.payment}>{x.payment_terms}</Row>}
                <Row label={p.sv.notes}>{x.notes}</Row>
              </dl>
              {x.documents.length > 0 && <div className="mt-3 border-t border-line pt-3"><div className="mb-1 text-xs font-medium text-ink-muted">{p.sv.documents}</div>
                <ul className="space-y-1.5">{x.documents.map((d, i) => <li key={i} className="flex flex-wrap items-center gap-2 text-sm text-ink"><span className="font-medium">{d.name}</span>{d.document_number && <span className="text-ink-muted">{d.document_number}</span>}<ExpiryChip expiresAt={d.expires_at} /></li>)}</ul></div>}
            </li>
          ))}</ul>}
          {!isAdmin && partner.services.length > 0 && <p className="mt-3 text-xs text-ink-muted">{p.sv.adminOnly}</p>}
        </section>

        {seeCommission && partner.roles.includes('commission_agent') && (
          <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-commission">
            <h2 id="pd-commission" className="mb-3 text-base font-bold text-ink">{cm.commissions}</h2>
            {(partner.commission_totals ?? []).length > 0 && (
              <dl className="mb-4 grid gap-3 sm:grid-cols-3">
                {(partner.commission_totals ?? []).map((x) => <div key={x.currency} className="contents">
                  <div className="rounded-lg bg-surface-muted p-3"><dt className="text-xs font-medium text-ink-muted">{cm.earned}</dt><dd className="break-words font-semibold tabular-nums text-ink">{moneyShort(x.earned, x.currency)}</dd></div>
                  <div className="rounded-lg bg-surface-muted p-3"><dt className="text-xs font-medium text-ink-muted">{cm.paid}</dt><dd className="break-words font-semibold tabular-nums text-ink">{moneyShort(x.paid, x.currency)}</dd></div>
                  <div className="rounded-lg bg-surface-muted p-3"><dt className="text-xs font-medium text-ink-muted">{cm.owed}</dt><dd className="break-words font-semibold tabular-nums text-ink">{moneyShort(x.owed, x.currency)}</dd></div>
                </div>)}
              </dl>
            )}
            {(partner.commissions ?? []).length === 0 ? <p className="text-sm text-ink-muted">{cm.noCommissions}</p> : (
              <ul className="divide-y divide-line">{(partner.commissions ?? []).map((r) => (
                <li key={r.order_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div className="min-w-0"><Link to={`/orders/${r.order_id}`} className="font-semibold text-paprika hover:underline">{r.pi_no ?? r.order_no}</Link><div className="text-ink-muted">{r.buyer_name} · {r.pct}%</div></div>
                  <div className="text-right"><div className="font-semibold tabular-nums text-ink">{moneyShort(r.amount, r.currency)}</div><div className="text-xs text-ink-muted">{cm.owed}: {moneyShort(r.owed, r.currency)}</div></div>
                </li>
              ))}</ul>
            )}
          </section>
        )}

        <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-activity">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="pd-activity" className="text-base font-bold text-ink">{p.activity}</h2>{canEdit && <Button variant="secondary" onClick={() => setLogging(true)}><MessageSquarePlus className="h-4 w-4" />{p.logActivity}</Button>}</div>
          {partner.activities.length === 0 ? <p className="text-sm text-ink-muted">{p.noActivity}</p> : <ol className="space-y-4">{partner.activities.map((a) => (
            <li key={a.id} className="border-l-2 border-line pl-4"><div className="flex flex-wrap items-center gap-2 text-xs text-ink-muted"><span className="font-semibold text-ink-secondary">{p.kind[a.kind]}</span><span>{dateTime(a.happened_at)}</span><span>{a.user_name}</span></div><p className="mt-1 whitespace-pre-line text-sm text-ink">{a.body}</p></li>
          ))}</ol>}
        </section>
      </div>

      <aside className="min-w-0 space-y-4 md:space-y-[18px]">
        {partner.roles.includes('commission_agent') && (
          <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-agent">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="pd-agent" className="text-base font-bold text-ink">{cm.terms}</h2>{canEdit && <Button variant="secondary" onClick={() => setAgentOpen(true)}><Pencil className="h-4 w-4" />{partner.agent ? p.edit : cm.addTerms}</Button>}</div>
            {!partner.agent ? <p className="text-sm text-ink-muted">{cm.noTerms}</p> : (
              <dl className="space-y-3">
                {seeCommission && <Row label={cm.pctShort}>{partner.agent.commission_pct ? `${partner.agent.commission_pct}%` : ''}</Row>}
                <Row label={cm.countries}>{partner.agent.countries.join(', ')}</Row>
                <Row label={cm.products}>{partner.agent.products.join(', ')}</Row>
                <Row label={cm.agreement}>{partner.agent.agreement_date ? date(partner.agent.agreement_date) : ''}</Row>
                {seeCommission && <Row label={cm.bank}>{[partner.agent.bank_account_name, partner.agent.bank_name, partner.agent.bank_account_number, partner.agent.bank_swift].filter(Boolean).join('\n')}</Row>}
              </dl>
            )}
            {!seeCommission && <p className="mt-3 text-xs text-ink-muted">{cm.adminOnly}</p>}
          </section>
        )}

        {partner.roles.includes('commission_agent') && (
          <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-introduced">
            <h2 id="pd-introduced" className="mb-3 text-base font-bold text-ink">{cm.introduced}</h2>
            {(partner.introduced_buyers ?? []).length === 0 ? <p className="text-sm text-ink-muted">{cm.noIntroduced}</p> : (
              <ul className="space-y-2">{(partner.introduced_buyers ?? []).map((b) => (
                <li key={b.id} className="text-sm">{canReadBuyers(role) ? <Link to={`/buyers/${b.id}`} className="font-semibold text-paprika hover:underline">{b.company_name}</Link> : <span className="font-semibold text-ink">{b.company_name}</span>}<span className="text-ink-muted"> · {[b.buyer_code, b.country].filter(Boolean).join(' · ')}</span></li>
              ))}</ul>
            )}
          </section>
        )}

        <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-contacts">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 id="pd-contacts" className="text-base font-bold text-ink">{p.contacts}</h2>{canEdit && <Button variant="secondary" onClick={() => setContact('new')}><Plus className="h-4 w-4" />{p.addContact}</Button>}</div>
          {partner.contacts.length === 0 ? <p className="text-sm text-ink-muted">{p.noContacts}</p> : <ul className="space-y-3">{partner.contacts.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-sm"><div className="font-semibold text-ink">{c.name}{c.is_primary && <span className="ml-2 rounded-full bg-paprika-50 px-2 py-0.5 text-xs font-semibold text-paprika-700">{p.primary}</span>}</div>
                <div className="text-ink-muted">{[c.designation, c.department].filter(Boolean).join(' · ')}</div>
                {c.phone && <div className="text-ink-secondary">{c.phone}</div>}{c.email && <div className="break-all text-ink-secondary">{c.email}</div>}</div>
              {canEdit && <Button variant="ghost" aria-label={`${p.editContact}: ${c.name}`} onClick={() => setContact(c)}><Pencil className="h-4 w-4" /></Button>}
            </li>
          ))}</ul>}
        </section>

        <section className="card p-4 md:px-5 md:py-[18px]" aria-labelledby="pd-details">
          <h2 id="pd-details" className="mb-3 text-base font-bold text-ink">{p.overview}</h2>
          <dl className="space-y-3">
            <Row label={p.address}>{location}</Row><Row label={p.gstin}>{partner.gstin}</Row><Row label={p.pan}>{partner.pan}</Row>
            <Row label={p.registration}>{partner.registration_details}</Row><Row label={p.notes}>{partner.notes}</Row>
            <Row label={s.f.website}>{partner.website}</Row>
          </dl>
          {!partner.archived && canEdit && <Button variant="ghost" className="mt-4" loading={busy} onClick={() => { if (window.confirm(`${p.archive} ${partner.company_name}?`)) void setArchived(true); }}><Archive className="h-4 w-4" />{p.archive}</Button>}
        </section>
      </aside>
    </div>

    <Sheet wide open={editing && canEdit} onClose={() => setEditing(false)} title={s.editTitle}><PartnerForm initial={partner} onCancel={() => setEditing(false)} onSaved={() => setEditing(false)} /></Sheet>
    <ContactSheet partner={partner} contact={contact} onClose={() => setContact(null)} />
    <ServiceSheet partner={partner} service={service} onClose={() => setService(null)} />
    <AgentSheet partner={agentOpen ? partner : null} isAdmin={isAdmin} onClose={() => setAgentOpen(false)} />
    <LogActivitySheet partner={logging ? partner : null} onClose={() => setLogging(false)} />
  </div>;
}
