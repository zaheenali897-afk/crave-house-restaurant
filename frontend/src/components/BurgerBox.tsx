import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import type { BoxHandle } from "@/hairline/burger-box";

export type { BoxHandle };
type Props = { filled?: boolean; label?: string; className?: string; handle?: RefObject<BoxHandle | null>; /** The colour it stands on. Its plates are filled with it, so it has to match. */ ground?: string };

/** The takeaway box in line. Its lid follows the pointer. Colours come from the page's text and ground. */
export function BurgerBox({ filled = false, label, className = "", handle, ground = "var(--color-ground)" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let box: BoxHandle | undefined;
    let gone = false;
    void import("@/hairline/burger-box").then(({ burgerBox }) => {
      if (gone || !ref.current) return;
      box = burgerBox(ref.current, filled);
      if (handle) handle.current = box;
    });
    return () => { gone = true; box?.destroy(); if (handle) handle.current = null; };
  }, [filled, handle]);
  const tone = (part: number) => `color-mix(in srgb, currentColor ${part}%, ${ground})`;
  const paint = { "--hairline-plate": ground, "--hairline-hi": "var(--box-hi, currentColor)", "--hairline-edge": tone(66), "--hairline-mid": tone(46), "--hairline-lo": tone(26), "--hairline-stroke": 1.5 } as CSSProperties;
  return <div ref={ref} data-hairline="burger-box" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} className={`aspect-[5/4] ${className}`} style={paint} />;
}
