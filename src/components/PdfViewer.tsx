/**
 * The in-app PDF viewer (owner, 28 Dec 2026: "an actual PDF should match the preview"): shows a document's REAL PDF, every page, inside
 * the CRM. The PDF is fetched with the sign-in token (api.arrayBuffer) and drawn with pdf.js (components/pdf/PdfPages.tsx, loaded with
 * React.lazy only when a PDF is first shown, so pdf.js stays out of the main bundle). The pages fill the width of the box.
 * States: loading (fetching the file, then loading pdf.js and opening it), and an error with the API's own message and a Retry button.
 * `fallback`: when given, it is shown INSTEAD of the error when no PDF can be had here: the route is not live (sample data: 501), the API
 * does not know it yet (404) or refuses it to this role (403), or the server could not make the PDF (502 / 503 / 504 / network, lib/browserPrint.ts isPdfFailure). Callers
 * pass the HTML page they showed before, so a preview never goes blank.
 * The bytes are cached by react-query under ['pdf-bytes', path, reloadKey]: a new `path` or `reloadKey` fetches again. Without a reloadKey
 * the file is fetched again each time the viewer opens; with one it is kept until the key changes (the caller changes it when the document
 * changes, e.g. a saved draft). Used by the quote form preview, the Deal page PI, the Dispatch page invoice, the print preview
 * (components/orders/LetterheadPrintSheet.tsx) and the Documents page.
 */
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { ErrorState, LoadingState } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { isPdfFailure } from '@/lib/browserPrint';
import { documents as s } from '@/strings/documents';

const PdfPages = lazy(() => import('./pdf/PdfPages'));

/** No PDF can be had here (not live, not known to this API, not allowed to this role, or the server could not make it): the caller's fallback is shown. */
const unavailable = (e: unknown): boolean => (e instanceof ApiError && (e.status === 501 || e.status === 404 || e.status === 403)) || isPdfFailure(e);

/**
 * @param props.path — the PDF route, query included (e.g. `/documents/${id}/pdf`, `/quotes/${id}/revisions/${rev}/preview-pdf`).
 * @param props.title — the document's name (accessible name of the pages). @param props.reloadKey — changes when the document changes.
 * @param props.onPages — gets the number of pages once the PDF is open. @param props.fallback — shown instead of the error when no PDF can be had.
 * @param props.note — shown under the pages, only while the PDF itself is shown (not with the fallback).
 */
export function PdfViewer({ path, title, reloadKey, onPages, fallback, note }:
  { path: string; title: string; reloadKey?: string | number; onPages?: (n: number) => void; fallback?: ReactNode; note?: ReactNode }) {
  const bytes = useQuery({
    queryKey: ['pdf-bytes', path, reloadKey ?? null],
    queryFn: () => api.arrayBuffer(path),
    staleTime: reloadKey === undefined ? 0 : Infinity,
    gcTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
  // a file that arrived but could not be opened or drawn (kept with the bytes it belongs to, so new bytes clear it)
  const [drawError, setDrawError] = useState<{ data: ArrayBuffer; error: unknown } | null>(null);
  const error = bytes.error ?? (drawError && drawError.data === bytes.data ? drawError.error : null);
  const retry = () => { setDrawError(null); void bytes.refetch(); };

  if (error && !bytes.isFetching) {
    if (fallback !== undefined && unavailable(error)) return <>{fallback}</>;
    return <ErrorState title={s.pdfError} error={error} onRetry={retry} />;
  }
  const data = bytes.data;
  if (!data || (bytes.isFetching && error)) return <LoadingState label={s.loadingPdf} className="rounded-lg bg-surface" />;
  return (
    <Suspense fallback={<LoadingState label={s.loadingPdf} className="rounded-lg bg-surface" />}>
      <PdfPages data={data} title={title} onPages={onPages} onError={(e) => setDrawError({ data, error: e })} />
      {note}
    </Suspense>
  );
}
