/**
 * Tally export (route `/accounting/tally`; admin, accounts, auditor): downloads the ledger masters and vouchers of a period as a Tally XML
 * file for the CA (owner, 23 Dec 2026: the CRM is the ledger, Tally gets an export). API: GET /accounting/export/tally?from&to.
 */
import { Download } from 'lucide-react';
import { useState } from 'react';
import { PeriodFilter } from '@/components/finreports/parts';
import { Button, Card, PageHeader, errorMessage, useToast } from '@/components/ui';
import { api, qs } from '@/lib/api';
import { periodOf } from '@/lib/analytics';
import { fin } from '@/strings/finreports';

const T = fin.tally;

export default function TallyExport() {
  const toast = useToast();
  const [period, setPeriod] = useState(() => periodOf('fy'));
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try { await api.download(`/accounting/export/tally${qs({ from: period.from, to: period.to })}`, `tally-${period.from}-to-${period.to}.xml`); }
    catch (e) { toast(`${fin.downloadFailed} ${errorMessage(e)}`, 'error'); }
    finally { setBusy(false); }
  };
  return (
    <div className="space-y-4 md:space-y-5">
      <PageHeader title={T.title} subtitle={T.subtitle} action={<Button loading={busy} disabled={busy} onClick={() => void download()}><Download className="h-4 w-4" aria-hidden />{busy ? T.downloading : T.download}</Button>} />
      <PeriodFilter from={period.from} to={period.to} onFrom={(from) => setPeriod((p) => ({ ...p, from }))} onTo={(to) => setPeriod((p) => ({ ...p, to }))} />
      <Card className="space-y-2 p-4 text-sm text-ink-secondary md:p-5">
        <p>{T.note}</p>
        <p>{T.mapping}</p>
      </Card>
    </div>
  );
}
