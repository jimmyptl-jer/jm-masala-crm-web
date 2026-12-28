/**
 * "Delete several" on a list page (administrators; owner, 28 Dec 2026, while testing): a sheet listing the rows the page shows with a tick
 * box each and Select all; Delete selected asks once more, then deletes them one by one through the same route as the record page's
 * Delete permanently (DELETE /<kind>s/:id/permanent), so every rule still applies record by record. Refused ones stay listed with the API's
 * reason; the rest are gone. The caches are refreshed when it ends. Shown only when the route is open to the signed-in person.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { hasRoute, PROBE_ID } from '@/lib/config';
import { Button, Sheet, errorMessage, useToast } from '@/components/ui';
import { PURGE_BASE } from '@/components/record/DeleteForGood';
import { t } from '@/strings';
import { purge as p, purgeMany as m, type PurgeKind } from '@/strings/purge';

export interface BulkItem { id: string; label: string; sub?: string }
type Outcome = { ok: true } | { ok: false; reason: string };

/** @param kind the record type. @param items the rows the list shows now (label = number or code, sub = buyer and the like). */
export function BulkDelete({ kind, items }: { kind: PurgeKind; items: BulkItem[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState(false);
  const [running, setRunning] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [outcome, setOutcome] = useState<Record<string, Outcome>>({});
  const qc = useQueryClient();
  const toast = useToast();
  const base = PURGE_BASE[kind];
  if (!hasRoute('DELETE', `${base}/${PROBE_ID}/permanent`)) return null;

  const busy = running !== null;
  const rows = items.filter((i) => !outcome[i.id]?.ok);
  const finished = Object.keys(outcome).length > 0 && !busy;
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const close = () => { if (busy) return; setOpen(false); setAsking(false); setPicked(new Set()); setOutcome({}); };

  async function run() {
    const ids = items.filter((i) => picked.has(i.id)).map((i) => i.id);
    setAsking(false);
    setTotal(ids.length);
    const result: Record<string, Outcome> = {};
    for (const [n, id] of ids.entries()) {
      setRunning(n);
      try { await api.del(`${base}/${id}/permanent`); result[id] = { ok: true }; }
      catch (e) { result[id] = { ok: false, reason: errorMessage(e) }; }
      setOutcome({ ...result });
    }
    setRunning(null);
    setPicked(new Set());
    void qc.invalidateQueries();
    const ok = Object.values(result).filter((r) => r.ok).length;
    toast(m.result(ok, ids.length - ok), ok === ids.length ? undefined : 'error');
  }

  const count = picked.size;
  const footer = asking ? (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" onClick={() => setAsking(false)}>{m.back}</Button>
      <Button variant="danger" onClick={() => void run()}>{m.confirm}</Button>
    </div>
  ) : (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {busy && <span className="mr-auto text-sm text-ink-muted">{m.working(running + 1, total)}</span>}
      <Button variant="ghost" onClick={close} disabled={busy}>{finished ? m.close : t.common.cancel}</Button>
      <Button variant="danger" disabled={!count || busy} loading={busy} onClick={() => setAsking(true)}>{m.deleteN(count)}</Button>
    </div>
  );

  return (
    <>
      <Button variant="secondary" className="text-danger-ink" onClick={() => setOpen(true)}><Trash2 className="h-4 w-4" aria-hidden />{m.button}</Button>
      <Sheet open={open} onClose={close} title={asking ? m.confirmTitle(count) : m.title} footer={footer}>
        {asking ? (
          <div className="space-y-2 text-[15px] text-ink-secondary">
            <p>{p.what[kind]}</p><p>{p.number}</p><p className="font-bold text-danger">{p.cannotUndo}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-ink-secondary">{m.hint}</p>
            {!rows.length && !finished ? <p className="text-sm text-ink-muted">{m.empty}</p> : (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-ink-muted">{m.shown(rows.length)}</span>
                  <Button variant="ghost" className="ml-auto" disabled={busy} onClick={() => setPicked(new Set(rows.map((r) => r.id)))}>{m.selectAll}</Button>
                  <Button variant="ghost" disabled={busy || !count} onClick={() => setPicked(new Set())}>{m.selectNone}</Button>
                </div>
                <ul className="divide-y divide-line rounded-lg border border-line">
                  {items.map((i) => {
                    const o = outcome[i.id];
                    return (
                      <li key={i.id}>
                        <label className="flex min-h-11 cursor-pointer items-start gap-3 px-3 py-2.5">
                          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-paprika" disabled={busy || o?.ok} checked={picked.has(i.id)} onChange={() => toggle(i.id)} />
                          <span className="min-w-0 flex-1">
                            <span className={o?.ok ? 'font-semibold text-ink-muted line-through' : 'font-semibold text-ink'}>{i.label}</span>
                            {i.sub && <span className="block truncate text-sm text-ink-muted">{i.sub}</span>}
                            {o && (o.ok ? <span className="block text-sm text-ink-muted">{m.deleted}</span> : <span className="block text-sm text-danger">{o.reason}</span>)}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        )}
      </Sheet>
    </>
  );
}
