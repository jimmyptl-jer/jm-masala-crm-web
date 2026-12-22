/**
 * The marker of a quotation or PI recorded from an existing document with its own printed number (owner's request, 22 Dec 2026):
 * a small chip "Recorded from an existing document" next to the number. The CRM renders, prints, shares and sends such a document from
 * its stored data like any other, so the chip is the only difference. Used by pages/QuoteDetail.tsx and OrderDetail.tsx.
 */
import { Chip } from '@/components/ui';
import { t } from '@/strings';

/** The "Recorded from an existing document" chip. */
export const ExternalChip = () => <Chip tone="info">{t.recordExisting.externalChip}</Chip>;
