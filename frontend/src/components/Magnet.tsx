import { useEffect, useRef, type ReactNode } from "react";
import { gsap, isCalm } from "@/lib/motion";

/** Pulls its child a little towards the mouse. For the one or two main buttons of a scene. */
export function Magnet({ children, pull = 0.22 }: { children: ReactNode; pull?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || isCalm() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const x = gsap.quickTo(el, "x", { duration: 0.5, ease: "power3" });
    const y = gsap.quickTo(el, "y", { duration: 0.5, ease: "power3" });
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      x((e.clientX - box.left - box.width / 2) * pull);
      y((e.clientY - box.top - box.height / 2) * pull);
    };
    const rest = () => { x(0); y(0); };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", rest);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", rest); gsap.killTweensOf(el); };
  }, [pull]);
  return <span ref={ref} className="inline-flex">{children}</span>;
}
