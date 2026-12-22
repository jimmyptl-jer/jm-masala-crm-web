/**
 * Settings box for the daily database backups and the link to the audit log (administrators). Shows when the last backup ran and how many
 * records it held, any error, and "Back up now". API: GET /backups/status, POST /backups/run.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button, Card, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { hasRoute } from '@/lib/config';
import { dateTime } from '@/lib/format';
import type { BackupStatus } from '@/lib/types';
import { t } from '@/strings';

const s = t.audit;

export function BackupsCard() {
  const qc = useQueryClient();
  const toast = useToast();
  const on = hasRoute('GET', '/backups/status');
  const q = useQuery({ queryKey: ['backups'], queryFn: () => api.get<BackupStatus>('/backups/status'), enabled: on });
  const run = useMutation({
    mutationFn: () => api.post('/backups/run'),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['backups'] }); toast(s.backupDone); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!on) return null;
  const b = q.data;
  return (
    <Card className="space-y-2 p-4 md:px-5 md:py-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-ink">{s.backupsTitle}</h2>
        {hasRoute('GET', '/audit') && <Link to="/settings/audit" className="inline-flex min-h-tap items-center text-sm font-semibold text-paprika hover:underline">{s.openAudit} →</Link>}
      </div>
      {b && !b.enabled ? <p className="text-sm text-warning-ink">{s.backupsOff}</p> : (
        <>
          <p className="text-sm text-ink-secondary">{b?.last_run_at ? s.backupLast(dateTime(b.last_run_at), b.documents) : s.backupNever}</p>
          {b?.last_error && <p className="text-sm text-danger-ink">{s.backupError(b.last_error)}</p>}
          <p className="text-xs text-ink-muted">{s.backupNote}</p>
          {hasRoute('POST', '/backups/run') && <Button variant="secondary" loading={run.isPending} onClick={() => run.mutate()}>{s.backupNow}</Button>}
        </>
      )}
    </Card>
  );
}
