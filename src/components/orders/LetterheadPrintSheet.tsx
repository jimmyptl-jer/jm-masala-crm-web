/**
 * "Print on letterhead" preview (Deal page: the issued PI and the tax invoice). Shows the page the API lays out for the pre-printed
 * letterhead paper (GET <docPath>?paper=letterhead), with the pre-printed header and footer shaded, and offers the PDF for printing
 * (GET <pdfPath>?paper=letterhead). That PDF is made fresh by the API and is never e-mailed; the margins come from Settings › Letterhead
 * printing. Nothing is worked out here.
 */
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorNote, Sheet, Spinner, errorMessage, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { t } from '@/strings';
import { ScaledPage } from './ScaledPage';

const s = t.letterhead;

export function LetterheadPrintSheet({ open, onClose, title, docPath, pdfPath, fileName }:
  { open: boolean; onClose: () => void; title: string; docPath: string; pdfPath: string; fileName: string }) {
  const toast = useToast();
  const doc = useQuery({
    queryKey: ['letterhead', docPath],
    enabled: open,
    staleTime: 0,
    queryFn: () => api.get<{ html: string }>(`${docPath}?paper=letterhead`),
  });
  const download = () => void api.download(`${pdfPath}?paper=letterhead`, `${fileName.replace(/[^A-Za-z0-9.-]+/g, '-')}-letterhead.pdf`).catch((e) => toast(errorMessage(e), 'error'));
  return (
    <Sheet open={open} onClose={onClose} title={title} wide
      footer={<div className="flex flex-wrap justify-end gap-2"><Button variant="secondary" onClick={onClose}>{s.close}</Button><Button onClick={download}>{s.download}</Button></div>}>
      <div className="space-y-3">
        <p className="text-sm text-fg-secondary">{s.intro}</p>
        <p className="rounded-lg bg-surface-muted px-3 py-2 text-sm text-ink-secondary">{s.howTo}</p>
        {doc.isPending ? <Spinner /> : doc.isError ? <ErrorNote error={doc.error} onRetry={() => void doc.refetch()} /> : <ScaledPage html={doc.data.html} title={title} />}
        <p className="text-xs text-fg-muted">{s.wrongPlace}</p>
      </div>
    </Sheet>
  );
}
