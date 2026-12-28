/**
 * Print preview of every printed document (PIPrint board): the issued PI (Deal page), the tax invoice and the delivery challan (Dispatch
 * card), the payment receipt (Payments card), the buyer's statement of account (Buyer page) and the quotation.
 * A full-screen view with a dark toolbar: the paper (colour letterhead, black and white, or the business's pre-printed letterhead paper,
 * offered on every document whose route takes `paper=letterhead`), the copy (Original / Duplicate / Triplicate), the page count, and
 * Download PDF, Email to buyer (the caller's existing send flow, with its confirm), Print from browser and Print. Below it the page(s)
 * exactly as the API lays them out: since 28 Dec 2026 the REAL PDF (components/PdfViewer.tsx: GET <pdfPath>?<query>&purpose=preview, the
 * stored file of an issued document), drawn once the page HTML has loaded (the challan and receipt are numbered by that first load); the
 * HTML page in a frame when the role may not open the PDF route or no PDF can be had (sample data, the server could not make it).
 * The preview is GET <docPath>?<query> and the PDF GET <pdfPath>?<query> with the SAME query, so the PDF and the printout are the page shown:
 *   variant=colour|bw & copy=original|duplicate|triplicate (when the API offers them; until then only the paper choice is shown), and
 *   paper=letterhead for the pre-printed paper (margins from Settings › Letterhead printing; that PDF is never e-mailed).
 * A path may carry its own query (the statement's ?from&to): the preview's options are then added with '&'.
 * onFirstLoad runs once per opening when the page first arrives (the challan and receipt are numbered on first print, so the caller
 * refreshes the order to show the new number).
 * Print opens the PDF in a new tab (with the sign-in token), where the browser prints it. When the server cannot make the PDF (502
 * `pdf_failed`, or the network fails), Download PDF and Print fall back to printing the SAME page HTML through the browser (lib/browserPrint.ts:
 * a hidden frame, then the print window, where "Save as PDF" makes the file), with a toast saying so. "Print from browser" does that directly.
 * The page HTML carries its own A4 size and margins (the pre-printed paper's too), so the browser printout matches. Nothing is worked out here.
 */
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ChevronLeft, Download, Mail, MonitorDown, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorNote, Spinner, errorMessage, useDialogFocus, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { isPdfFailure, printHtml } from '@/lib/browserPrint';
import { hasRoute } from '@/lib/config';
import { t } from '@/strings';
import { printPreview as p } from '@/strings/printPreview';
import { PdfViewer } from '@/components/PdfViewer';
import { ScaledPage } from './ScaledPage';

const s = t.letterhead;
type Paper = 'colour' | 'bw' | 'letterhead';
type Copy = 'original' | 'duplicate' | 'triplicate';

/** The options shared by the preview and the PDF, in a fixed order (variant, copy, paper), without the leading '?'. */
function query(paper: Paper, copy: Copy, variants: boolean): string {
  const parts: string[] = [];
  if (variants && paper !== 'letterhead') parts.push(`variant=${paper}`);
  if (variants) parts.push(`copy=${copy}`);
  if (paper === 'letterhead') parts.push('paper=letterhead');
  return parts.join('&');
}

/** `path` with the options added: after '&' when the path already has its own query, after '?' otherwise. */
const withQuery = (path: string, q: string): string => (q ? `${path}${path.includes('?') ? '&' : '?'}${q}` : path);
/** `path` without its own query (for hasRoute). */
const bare = (path: string): string => path.split('?')[0]!;

/** A two- or three-way toggle on the dark toolbar (radio group). */
function Toggle<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full flex-wrap overflow-hidden rounded-lg border border-ink-muted">
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={clsx('min-h-11 px-3 text-[13px]', value === v ? 'bg-surface font-bold text-ink' : 'text-line hover:bg-ink-secondary')}>{text}</button>
      ))}
    </div>
  );
}

/**
 * @param props.open — shown or not. @param props.onClose — Back / Escape. @param props.title — the document's number (for the heading).
 * @param props.docPath — document route (HTML). @param props.pdfPath — PDF route. @param props.fileName — base name of the downloaded file.
 * @param props.onEmail — when given, "Email to buyer" closes the preview and runs it (the caller's send confirm).
 * @param props.prePrinted — offer the pre-printed paper when the route takes it (default true: every document since 22 Dec 2026).
 * @param props.onFirstLoad — runs once per opening when the page first loads.
 */
export function LetterheadPrintSheet({ open, onClose, title, docPath, pdfPath, fileName, onEmail, prePrinted = true, onFirstLoad }:
  { open: boolean; onClose: () => void; title: string; docPath: string; pdfPath: string; fileName: string; onEmail?: () => void; prePrinted?: boolean; onFirstLoad?: () => void }) {
  const toast = useToast();
  const panel = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<Paper>('colour');
  const [copy, setCopy] = useState<Copy>('original');
  const [pages, setPages] = useState(1);
  // the colour / black-and-white and copy choices are offered once the API (and the app's route list) take them
  const variants = hasRoute('GET', `${bare(docPath)}?variant=bw&copy=duplicate`) && hasRoute('GET', `${bare(pdfPath)}?variant=bw&copy=duplicate`);
  const letterheadPaper = prePrinted && hasRoute('GET', `${bare(docPath)}?paper=letterhead`);
  // the preview is the real PDF whenever this role may open the PDF route
  const pdfPreview = hasRoute('GET', bare(pdfPath));
  const q = query(paper, copy, variants);
  const doc = useQuery({ queryKey: ['print-preview', docPath, q], enabled: open, staleTime: 0, queryFn: () => api.get<{ html: string }>(withQuery(docPath, q)) });
  // onFirstLoad once per opening
  const loadedOnce = useRef(false);
  const loaded = !!doc.data;
  useEffect(() => {
    if (!open) { loadedOnce.current = false; return; }
    if (loaded && !loadedOnce.current) { loadedOnce.current = true; onFirstLoad?.(); }
  }, [open, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useDialogFocus(panel, open);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;

  const suffix = [paper === 'letterhead' ? 'letterhead' : variants && paper === 'bw' ? 'bw' : '', variants && copy !== 'original' ? copy : ''].filter(Boolean).join('-');
  const name = `${fileName.replace(/[^A-Za-z0-9.-]+/g, '-')}${suffix ? `-${suffix}` : ''}.pdf`;
  // the page shown, printed by the browser: the HTML already loaded for this query (or fetched again with the same query)
  const browserPrint = async () => {
    try {
      const html = doc.data?.html ?? (await api.get<{ html: string }>(withQuery(docPath, q))).html;
      await printHtml(html, name.replace(/\.pdf$/, ''));
    } catch (e) { toast(errorMessage(e) || p.browserFailed, 'error'); }
  };
  // the server's PDF; when the server cannot make it, the browser prints the same page instead
  const orBrowser = (e: unknown) => {
    if (isPdfFailure(e)) { toast(p.fallback); void browserPrint(); } else toast(errorMessage(e), 'error');
  };
  // purpose= tells the audit log a download from a print (owner's print rules, 23 Dec 2026: every print and PDF is logged)
  const download = () => void api.download(withQuery(pdfPath, `${q}${q ? '&' : ''}purpose=download`), name).catch(orBrowser);
  const print = () => void api.openFile(withQuery(pdfPath, `${q}${q ? '&' : ''}purpose=print`)).catch(orBrowser);
  const papers: [Paper, string][] = [...(variants ? [['colour', p.paper.colour], ['bw', p.paper.bw]] as [Paper, string][] : [['colour', p.paper.colour]] as [Paper, string][]), ...(letterheadPaper ? [['letterhead', p.paper.letterhead]] as [Paper, string][] : [])];
  const btn = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3.5 text-sm font-bold';

  return (
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={p.title(title)} className="fixed inset-0 z-50 flex flex-col bg-ink-secondary text-onpaprika focus:outline-none">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-muted bg-ink px-4 py-3 pt-[calc(0.75rem+env(safe-area-inset-top))] md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={onClose} className="tap -ml-2 inline-flex items-center gap-1 rounded-lg px-2 text-sm hover:bg-ink-secondary"><ChevronLeft className="h-5 w-5" aria-hidden />{p.back}</button>
          <h2 className="min-w-0 break-words text-[15px] font-bold">{p.title(title)}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] md:gap-3">
          {papers.length > 1 && <Toggle label={p.paperLabel} value={paper} options={papers} onChange={setPaper} />}
          {variants && <Toggle label={p.copyLabel} value={copy} options={[['original', p.copy.original], ['duplicate', p.copy.duplicate], ['triplicate', p.copy.triplicate]]} onChange={setCopy} />}
          {doc.data && <span className="text-line" aria-live="polite">{p.pages(pages)}</span>}
          <button type="button" onClick={download} className={clsx(btn, 'border border-onpaprika hover:bg-ink-secondary')}><Download className="h-4 w-4" aria-hidden />{p.download}</button>
          {onEmail && paper !== 'letterhead' && <button type="button" onClick={() => { onClose(); onEmail(); }} className={clsx(btn, 'border border-onpaprika hover:bg-ink-secondary')}><Mail className="h-4 w-4" aria-hidden />{p.email}</button>}
          <button type="button" onClick={() => void browserPrint()} disabled={!doc.data} title={p.browserHint} className={clsx(btn, 'border border-onpaprika hover:bg-ink-secondary disabled:opacity-60')}><MonitorDown className="h-4 w-4" aria-hidden />{p.browserPrint}</button>
          <button type="button" onClick={print} title={p.printHint} className={clsx(btn, 'bg-paprika px-5 hover:bg-paprika-700')}><Printer className="h-4 w-4" aria-hidden />{p.print}</button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-6 md:py-7">
        <div className="mx-auto w-full max-w-[794px] space-y-3">
          {paper === 'letterhead' && (
            <div className="space-y-1 rounded-lg bg-surface px-3 py-2.5 text-sm text-ink-secondary">
              <p>{s.intro}</p><p className="text-ink">{s.howTo}</p><p className="text-xs text-ink-muted">{s.wrongPlace}</p>
            </div>
          )}
          {doc.isPending ? <div className="rounded-lg bg-surface"><Spinner /></div> : doc.isError ? <ErrorNote error={doc.error} onRetry={() => void doc.refetch()} /> : (
            pdfPreview
              ? <PdfViewer key={q} path={withQuery(pdfPath, `${q}${q ? '&' : ''}purpose=preview`)} title={p.title(title)} onPages={setPages}
                  fallback={<div className="shadow-pop"><ScaledPage key={q} html={doc.data.html} title={p.title(title)} onPages={setPages} /></div>} />
              : <div className="shadow-pop"><ScaledPage key={q} html={doc.data.html} title={p.title(title)} onPages={setPages} /></div>
          )}
          <p className="text-center text-xs text-line">{p.same} {p.printHint} {p.browserHint}</p>
        </div>
      </div>
    </div>
  );
}
