import { useEffect, useRef, useState } from "react";

type Point = { day: string; value: number };
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const long = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const nice = (max: number, whole: boolean) => {
  if (max <= 0) return [0, 1];
  const raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  if (whole) step = Math.max(1, Math.ceil(step));
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
};

/** One series, one hue. A line for money over time, bars for counted orders. */
export function Chart({ points, kind, show, label }: { points: Point[]; kind: "line" | "bar"; show: (value: number) => string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  const H = 220, left = 46, right = 8, top = 12, bottom = 26;
  const ticks = nice(Math.max(...points.map((p) => p.value)), kind === "bar");
  const high = ticks.at(-1)!;
  const step = (width - left - right) / Math.max(1, kind === "bar" ? points.length : points.length - 1);
  const x = (i: number) => left + step * (kind === "bar" ? i + 0.5 : i);
  const y = (v: number) => top + (H - top - bottom) * (1 - v / high);
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / 90)));
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  const bar = Math.max(2, Math.min(24, step - 2));
  const find = (clientX: number) => {
    const inside = clientX - box.current!.getBoundingClientRect().left - left;
    setAt(Math.max(0, Math.min(points.length - 1, kind === "bar" ? Math.floor(inside / step) : Math.round(inside / step))));
  };
  const key = (e: React.KeyboardEvent) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (way) { e.preventDefault(); setAt((n) => Math.max(0, Math.min(points.length - 1, (n ?? points.length) + way))); }
  };
  const point = at === null ? null : points[at];
  return (
    <figure>
      <div ref={box} className="relative h-[220px]" tabIndex={0} role="group" aria-label={`${label}. Use the arrow keys to read each day.`} onKeyDown={key} onBlur={() => setAt(null)} onPointerMove={(e) => find(e.clientX)} onPointerDown={(e) => find(e.clientX)} onPointerLeave={() => setAt(null)}>
        {width > 0 && (
          <svg width={width} height={H} aria-hidden>
            {ticks.map((t) => <g key={t}><line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--color-fg)" strokeOpacity={t === 0 ? 0.3 : 0.09} /><text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="var(--color-fg)" fillOpacity="0.66">{compact.format(t)}</text></g>)}
            {points.map((p, i) => i % every === 0 && <text key={p.day} x={x(i)} y={H - 6} fontSize="12" textAnchor={kind === "line" && i === 0 ? "start" : "middle"} fill="var(--color-fg)" fillOpacity="0.66">{short.format(new Date(p.day))}</text>)}
            {kind === "line" ? <><path d={`${line}L${x(points.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill="var(--color-red-lit)" fillOpacity="0.09" /><path d={line} fill="none" stroke="var(--color-red-lit)" strokeWidth="2" strokeLinejoin="round" /></>
              : points.map((p, i) => { const h = y(0) - y(p.value), r = Math.min(4, bar / 2, h); return h > 0 && <path key={p.day} d={`M${x(i) - bar / 2} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`} fill="var(--color-red-lit)" fillOpacity={at === null || at === i ? 1 : 0.45} />; })}
            {at !== null && kind === "line" && <><line x1={x(at)} x2={x(at)} y1={top} y2={y(0)} stroke="var(--color-fg)" strokeOpacity="0.35" /><circle cx={x(at)} cy={y(points[at].value)} r="5" fill="var(--color-red-lit)" stroke="var(--color-raised)" strokeWidth="2" /></>}
          </svg>
        )}
        {point && at !== null && <div aria-live="polite" className="pointer-events-none absolute top-0 rounded-control bg-fg px-3 py-2 text-sm whitespace-nowrap text-ground" style={{ left: Math.max(left, Math.min(width - 150, x(at) - 65)) }}><strong className="block text-base tabular-nums">{show(point.value)}</strong>{long.format(new Date(point.day))}</div>}
      </div>
      <details className="mt-2"><summary className="link inline-block cursor-pointer list-none py-1 text-sm">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto"><table className="w-full text-sm"><caption className="sr-only">{label}</caption><tbody>{points.map((p) => <tr key={p.day} className="border-t border-fg/8"><th scope="row" className="py-2 text-left font-normal">{long.format(new Date(p.day))}</th><td className="py-2 text-right tabular-nums">{show(p.value)}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
}
