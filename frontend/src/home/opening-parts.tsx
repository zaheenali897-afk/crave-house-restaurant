import type { CSSProperties } from "react";
import { Go } from "@/components/Go";
import { Magnet } from "@/components/Magnet";
import type { Picture as Image } from "@/lib/types";
import css from "./Opening.module.css";

export type Layer = { name: string; note: string; image: Image | null; shift: number; anchor: number };
type Content = Record<string, any>;

/** Up to three words stand one under the other; longer headlines break in the middle. */
export function setHeadline(text: string) {
  const words = text.split(/\s+/);
  const half = Math.ceil(words.length / 2);
  const lines = words.length <= 3 ? words : [words.slice(0, half).join(" "), words.slice(half).join(" ")];
  return { lines, fit: { "--len": Math.max(...lines.map((l) => l.length)), "--lines": lines.length } as CSSProperties };
}

export const Headline = ({ text, lines }: { text: string; lines: string[] }) => (
  <h1 className={css.headline}>
    <span className="sr-only">{text}</span>
    {lines.map((line, i) => (
      <span key={i} data-cam="headline" aria-hidden className={css.line}>
        {Array.from(line).map((letter, n) => <span key={n} className="rise"><span data-in="letter">{letter === " " ? "\u00a0" : letter}</span></span>)}
      </span>
    ))}
  </h1>
);

export const Copy = ({ content: c, main = "btn" }: { content: Content; main?: string }) => (
  <div data-cam="copy" className={css.copyWrap}>
    <div data-in="copy" className={css.copy}>
      {c.description && <p>{c.description}</p>}
      <div className="flex flex-wrap gap-3">
        {c.primary_label && <Magnet><Go to={c.primary_link || "/menu"} className={main}>{c.primary_label}</Go></Magnet>}
        {c.secondary_label && <Magnet><Go to={c.secondary_link || "/menu"} className="btn btn-line">{c.secondary_label}</Go></Magnet>}
      </div>
    </div>
  </div>
);

export const Info = ({ content: c }: { content: Content }) => (
  <div data-cam="info" className={css.info}>
    {c.scene_title && <h2 className="display">{c.scene_title}</h2>}
    {c.scene_text && <p>{c.scene_text}</p>}
    {c.scene_link_label && <div><Go to={c.scene_link || "/menu"} className="btn">{c.scene_link_label}</Go></div>}
  </div>
);

export const LayerLabel = ({ layer, index, style }: { layer: Layer; index: number; style?: CSSProperties }) => (
  <li data-cam="label" data-index={index} style={style}>
    <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden><path d="M2 6H100" pathLength={1} vectorEffect="non-scaling-stroke" /></svg>
    <svg viewBox="0 0 10 10" aria-hidden className={css.dot}><circle cx="5" cy="5" r="4" /></svg>
    <span data-name><strong>{layer.name}</strong>{layer.note && <small>{layer.note}</small>}</span>
  </li>
);

/** Lines draw out from the layers, names follow. Shared by both openings. */
export function drawLabels(film: gsap.core.Timeline, labels: HTMLElement[], at: number, gap = 0.07) {
  labels.forEach((label, n) => {
    film
      .set(label, { autoAlpha: 1 }, at + n * gap)
      .fromTo(label.querySelector("circle"), { scale: 0, transformOrigin: "center" }, { scale: 1, duration: 0.2 }, at + n * gap)
      .fromTo(label.querySelector("path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4, ease: "power1.out" }, at + 0.03 + n * gap)
      .fromTo(label.querySelector("[data-name]"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.35, ease: "power1.out" }, at + 0.2 + n * gap);
  });
}
