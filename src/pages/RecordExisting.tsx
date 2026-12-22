/**
 * Record an existing quotation (`/quotes/record`) or PI (`/orders/record`) that was made outside the CRM, keeping its printed number
 * (owner's request, 22 Dec 2026). Administrators only (router.tsx RequireAdmin; the API checks too). The form is
 * components/record/RecordExistingForm.tsx.
 */
import { RecordExistingForm, type RecordKind } from '@/components/record/RecordExistingForm';

export default function RecordExisting({ kind }: { kind: RecordKind }) {
  return <RecordExistingForm key={kind} kind={kind} />;
}
