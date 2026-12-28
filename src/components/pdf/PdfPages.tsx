/**
 * The pdf.js part of the in-app PDF viewer (components/PdfViewer.tsx), in its own file so it is loaded only when a PDF is first shown
 * (PdfViewer imports it with React.lazy): pdf.js and its worker never enter the main bundle.
 * Draws EVERY page of the PDF bytes it is given onto its own canvas, as wide as the box (ResizeObserver, re-drawn after the width settles)
 * and sharp on high-density screens (the canvas has devicePixelRatio times the pixels, capped at 2). The page is the API's PDF exactly as it
 * will print: nothing is laid out or calculated here.
 * The worker is the copy Vite ships with the build (`?url`). The document is destroyed when the bytes change or the viewer closes; a page's
 * drawing is cancelled when its width changes or it goes away. Errors (a file that is not a PDF, a page that cannot be drawn) go to onError.
 */
import { getDocument, GlobalWorkerOptions, RenderingCancelledException, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui';
import { documents as s } from '@/strings/documents';

GlobalWorkerOptions.workerSrc = workerUrl;

/** A4 portrait, the shape of every page until its real size is known. */
const A4_RATIO = 297 / 210;

/**
 * One page on its own canvas. @param props.doc — the open document. @param props.n — page number from 1. @param props.width — CSS pixels.
 * @param props.label — the canvas's accessible name ("Page 1 of 2"). @param props.onError — a page that cannot be drawn.
 */
function PdfPage({ doc, n, width, label, onError }: { doc: PDFDocumentProxy; n: number; width: number; label: string; onError: (e: unknown) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(A4_RATIO);
  const err = useRef(onError);
  err.current = onError;

  useEffect(() => {
    let live = true;
    let task: RenderTask | null = null;
    doc.getPage(n).then((page) => {
      const c = canvas.current;
      if (!live || !c) return undefined;
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.floor(viewport.width * dpr);
      c.height = Math.floor(viewport.height * dpr);
      setRatio(viewport.height / viewport.width);
      task = page.render({ canvas: c, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      return task.promise;
    }).catch((e: unknown) => {
      if (live && !(e instanceof RenderingCancelledException)) err.current(e);
    });
    return () => { live = false; task?.cancel(); };
  }, [doc, n, width]);

  return <canvas ref={canvas} role="img" aria-label={label} className="block h-auto w-full rounded-md border border-line bg-surface" style={{ aspectRatio: `${1} / ${ratio}` }} />;
}

/**
 * @param props.data — the PDF file's bytes (a copy is handed to pdf.js, which moves it to its worker).
 * @param props.title — accessible name of the whole document. @param props.onPages — gets the page count once the PDF is open.
 * @param props.onError — the PDF could not be opened or a page could not be drawn.
 */
export default function PdfPages({ data, title, onPages, onError }: { data: ArrayBuffer; title: string; onPages?: (n: number) => void; onError: (e: unknown) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const cb = useRef({ onPages, onError });
  cb.current = { onPages, onError };

  // open the document; destroy it (and its worker task) when the bytes change or the viewer goes away
  useEffect(() => {
    let live = true;
    const task = getDocument({ data: new Uint8Array(data.slice(0)), disableWorkerRendering: true });
    task.promise.then((d) => {
      if (!live) return;
      setDoc(d);
      cb.current.onPages?.(d.numPages);
    }, (e: unknown) => { if (live) cb.current.onError(e); });
    return () => { live = false; setDoc(null); void task.destroy(); };
  }, [data]);

  // follow the width of the box; while it is being resized, re-draw only once it has settled
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setWidth(Math.floor(el.clientWidth));
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(fit, 150); });
    ro.observe(el);
    return () => { clearTimeout(timer); ro.disconnect(); };
  }, []);

  const pages = doc?.numPages ?? 0;
  return (
    <div ref={box} role="document" aria-label={title} className="w-full space-y-3">
      {!doc && <Spinner label={s.loadingPdf} />}
      {doc && width > 0 && Array.from({ length: pages }, (_, i) => (
        <PdfPage key={i} doc={doc} n={i + 1} width={width} label={s.page(i + 1, pages)} onError={(e) => cb.current.onError(e)} />
      ))}
    </div>
  );
}
