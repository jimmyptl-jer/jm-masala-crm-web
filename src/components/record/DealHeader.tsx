/**
 * The header of a record page in the PI deal page's style (owner, 28 Dec 2026): phones a paprika card (back link, title, subline,
 * contact and quick buttons); desktop the paprika "← back" link, the big title, the subline, and on the right the badges, contacts and
 * actions. Used by the inquiry and sample pages (the quotation and deal pages draw the same header themselves).
 */
import { ChevronLeft, MessageCircle, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { digits, waLink } from '@/lib/format';
import { t } from '@/strings';

/** The white pill buttons of the header (on the paprika phone card and on the desktop header). */
export const pill = 'tap inline-flex items-center justify-center gap-1.5 rounded-lg border border-paprika bg-surface px-3 text-sm font-semibold text-paprika hover:bg-paprika-50';

/** WhatsApp and Call buttons for a buyer's numbers (nothing for a missing one). */
export function contactPills(whatsapp?: string | null, phone?: string | null): ReactNode[] {
  const d = t.quoteDetail;
  return [
    whatsapp && <a key="wa" href={waLink(whatsapp)} target="_blank" rel="noreferrer" className={pill}><MessageCircle className="h-4 w-4" aria-hidden />{d.whatsapp}</a>,
    phone && <a key="call" href={`tel:+${digits(phone)}`} className={pill}><Phone className="h-4 w-4" aria-hidden />{d.call}</a>,
  ].filter(Boolean);
}

/**
 * @param props.back - the list it belongs to ({ to, label }). @param props.title - the big title. @param props.subline - under it.
 * @param props.phoneSubline - the subline on the paprika phone card (links in white), defaults to `subline`.
 * @param props.badges - status badges (desktop right; phones under the title). @param props.contact - WhatsApp / Call pills.
 * @param props.actions - buttons (desktop right; phones a row under the header card).
 */
export function DealHeader({ back, title, subline, phoneSubline, badges, contact = [], actions }:
  { back: { to: string; label: string }; title: ReactNode; subline?: ReactNode; phoneSubline?: ReactNode; badges?: ReactNode; contact?: ReactNode[]; actions?: ReactNode }) {
  return (
    <>
      <div className="rounded-2xl bg-paprika px-4 pb-4 pt-3 text-onpaprika md:hidden">
        <Link to={back.to} className="tap -ml-1 inline-flex items-center gap-1 text-sm font-semibold text-onpaprika"><ChevronLeft className="h-5 w-5" aria-hidden />{back.label}</Link>
        <h1 className="mt-1 break-words text-[22px] font-black leading-tight">{title}</h1>
        {(phoneSubline ?? subline) && <p className="mt-1 break-words text-[13px] text-onpaprika-soft">{phoneSubline ?? subline}</p>}
        {badges && <div className="mt-2 flex flex-wrap gap-1.5">{badges}</div>}
        {contact.length > 0 && <div className="mt-3 flex gap-2 [&>*]:flex-1">{contact}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 md:hidden">{actions}</div>}
      <div className="hidden flex-wrap items-end justify-between gap-3 md:flex">
        <div className="min-w-0">
          <Link to={back.to} className="text-[13px] font-semibold text-paprika hover:underline">← {back.label}</Link>
          <h1 className="mt-1.5 break-words text-[26px] font-bold leading-tight tracking-tight text-ink">{title}</h1>
          {subline && <p className="mt-1 text-[13.5px] text-ink-muted">{subline}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">{badges}{contact}{actions}</div>
      </div>
    </>
  );
}
