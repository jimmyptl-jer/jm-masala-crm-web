/**
 * "Delete permanently" (owner, 28 Dec 2026, while testing): a red button for administrators and the sheet that asks first, saying what
 * goes and that it cannot be undone. DELETE /<kind>s/:id/permanent -> 204; on success the caches are refreshed and the list opens. The
 * API refuses (409) while something still depends on the record and says what: that message is shown as a toast.
 * Shown only when the route is open to the signed-in person (hasRoute: administrators, live API).
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { Button, ConfirmDialog, errorMessage, useToast } from '@/components/ui';
import { purge as p, type PurgeKind } from '@/strings/purge';

/** The API path of each record type, which is also its list page. */
export const PURGE_BASE: Record<PurgeKind, string> = {
  quote: '/quotes', order: '/orders', inquiry: '/inquiries', sample: '/samples', buyer: '/buyers', partner: '/partners', supplier: '/accounting/suppliers',
};

/** @param kind the record type. @param id its id. @param label its number or code, for the question and the toast. @param className extra button classes. */
export function DeleteForGood({ kind, id, label, className }: { kind: PurgeKind; id: string; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const nav = useNavigate();
  const toast = useToast();
  const base = PURGE_BASE[kind];
  const remove = useMutation({
    mutationFn: () => api.del(`${base}/${id}/permanent`),
    onSuccess: () => { setOpen(false); toast(p.done(label)); nav(base); void qc.invalidateQueries(); },
    onError: (e) => { setOpen(false); toast(errorMessage(e), 'error'); },
  });
  if (!hasRoute('DELETE', `${base}/${PROBE_ID}/permanent`)) return null;
  return (
    <>
      <Button variant="danger" className={className} onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" aria-hidden />{p.button}</Button>
      <ConfirmDialog
        open={open} danger busy={remove.isPending} title={p.title(label)} confirmLabel={p.confirm}
        message={<div className="space-y-2"><p>{p.what[kind]}</p><p>{p.number}</p><p className="font-bold text-danger">{p.cannotUndo}</p></div>}
        onConfirm={() => remove.mutate()} onClose={() => setOpen(false)}
      />
    </>
  );
}
