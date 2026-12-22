/**
 * Printing a document page through the browser, for when the server cannot make the PDF (Chrome on the server fails: 502 `pdf_failed`)
 * and as a plain "Print from browser" choice. The page is the SAME HTML the print preview shows (GET <document route>?<same query>), which
 * already carries its A4 `@page` size and margins (the pre-printed paper's margins too) and hides the preview-only shading in print.
 * The HTML goes into a hidden iframe (srcdoc); once its images and fonts have loaded the browser's print dialog opens on it, where the
 * person prints or chooses "Save as PDF". `print-color-adjust: exact` is added so the letterhead picture and coloured boxes print.
 * Used by components/orders/LetterheadPrintSheet.tsx and the Settings letterhead test page; the quote page can call it the same way.
 * Nothing is worked out here: the page is the API's.
 */
import { ApiError } from '@/lib/api';

/** Keeps backgrounds (the letterhead picture, shaded boxes) when printing; added to the head of the page. */
const PRINT_CSS = '<style data-browser-print>html,body,*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}</style>';

/** Whether a failed PDF request should fall back to the browser: the server could not make it (502 / pdf_failed / 503 / 504) or the network failed. */
export function isPdfFailure(e: unknown): boolean {
  if (e instanceof ApiError) return e.code === 'pdf_failed' || e.status === 502 || e.status === 503 || e.status === 504 || e.status === 0;
  // fetch() rejects with a TypeError when the network or CORS fails
  return e instanceof TypeError;
}

/** Waits until every image of the page has loaded (or failed) and its fonts are ready, at most `ms`. */
async function settled(doc: Document, ms = 8000): Promise<void> {
  const images = Array.from(doc.images).map((img) => (img.complete ? Promise.resolve() : new Promise<void>((done) => { img.addEventListener('load', () => done(), { once: true }); img.addEventListener('error', () => done(), { once: true }); })));
  const fonts = (doc as Document & { fonts?: { ready: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
  await Promise.race([Promise.all([...images, fonts]), new Promise((done) => setTimeout(done, ms))]);
  // background images in CSS (the letterhead on @page / .sheet) have no load event: give them a moment
  await new Promise((done) => setTimeout(done, 300));
}

/**
 * Opens the browser's print dialog on this page. @param html — a whole HTML document from a document route. @param title — the document's
 * name, used as the suggested PDF file name. Resolves once the dialog has been opened; the frame is removed after printing.
 */
export async function printHtml(html: string, title?: string): Promise<void> {
  const withCss = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${PRINT_CSS}${title ? `<title>${title.replace(/[<&]/g, '')}</title>` : ''}`) : `${PRINT_CSS}${html}`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  // off-screen but laid out at A4 width, so the page breaks are the real ones
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '794px', height: '1123px', border: '0', opacity: '0', pointerEvents: 'none', zIndex: '-1' });
  const loaded = new Promise<void>((done) => frame.addEventListener('load', () => done(), { once: true }));
  frame.srcdoc = withCss;
  document.body.appendChild(frame);
  await loaded;
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) { frame.remove(); throw new Error('The page could not be prepared for printing.'); }
  await settled(doc);
  // the browser's own title becomes the suggested file name of "Save as PDF"
  const before = document.title;
  if (title) document.title = title;
  const cleanup = () => { document.title = before; setTimeout(() => frame.remove(), 1000); };
  win.addEventListener('afterprint', cleanup, { once: true });
  // a browser without afterprint: tidy up after a minute
  setTimeout(() => { if (frame.isConnected) cleanup(); }, 60_000);
  win.focus();
  win.print();
}
