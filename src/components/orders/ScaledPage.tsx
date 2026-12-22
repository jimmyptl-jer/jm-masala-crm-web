/**
 * The PI or tax invoice page(s) as the API made them (A4, 794 px wide), scaled down to the width of the box so they never slide sideways on a
 * phone. The frame grows to the document's full height, so a two-page invoice shows both pages; `onPages` gets the number of A4 pages
 * (the document height divided by one A4 page, 1123 px). Used on the Deal page, the Dispatch card and the print preview.
 */
import { useEffect, useRef, useState } from 'react';

const A4_W = 794;
const A4_H = 1123;

export function ScaledPage({ html, title, onPages }: { html: string; title: string; onPages?: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(A4_W);
  const [height, setHeight] = useState(A4_H);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setWidth(el.clientWidth || A4_W);
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // measure the document once it has loaded (same origin: srcDoc with allow-same-origin, no scripts)
  const measure = () => {
    const doc = frame.current?.contentDocument;
    const h = doc ? Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0) : A4_H;
    const pages = Math.max(1, Math.ceil((h - 4) / A4_H));
    setHeight(Math.max(A4_H, h));
    onPages?.(pages);
  };
  const scale = Math.min(1, width / A4_W);
  return (
    <div ref={box} className="overflow-hidden rounded-lg border border-line bg-surface" style={{ height: height * scale }}>
      <iframe ref={frame} title={title} srcDoc={html} sandbox="allow-same-origin" scrolling="no" onLoad={measure}
        style={{ width: A4_W, height, border: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
    </div>
  );
}
