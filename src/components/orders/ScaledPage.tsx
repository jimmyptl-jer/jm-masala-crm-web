/** The PI or tax invoice page as the API made it (A4, 794 px wide), scaled down to the width of its box so it never slides sideways on a phone. Used on the Deal page and in the letterhead print preview. */
import { useEffect, useRef, useState } from 'react';

export function ScaledPage({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(794);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const fit = () => setWidth(el.clientWidth || 794);
    fit();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(1, width / 794);
  return (
    <div ref={box} className="overflow-hidden rounded-lg border border-line bg-white" style={{ height: 1123 * scale }}>
      <iframe title={title} srcDoc={html} sandbox="allow-same-origin" scrolling="no" style={{ width: 794, height: 1123, border: 0, transform: `scale(${scale})`, transformOrigin: 'top left' }} />
    </div>
  );
}
