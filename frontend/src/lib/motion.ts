import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect, useLayoutEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: "power3.out", duration: 0.9 });
ScrollTrigger.config({ ignoreMobileResize: true });
export { gsap, ScrollTrigger };

export const CALM = "(prefers-reduced-motion: reduce)";
export const MOVES = "(prefers-reduced-motion: no-preference)";
export const WIDE = "(min-width: 900px)";
export const isCalm = () => matchMedia(CALM).matches;

/** Runs GSAP code inside a scope and undoes all of it (tweens, pins, inline styles) on unmount. */
export function useMotion<T extends HTMLElement>(
  build: (scope: T, media: gsap.MatchMedia) => void,
  deps: unknown[] = [],
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const media = gsap.matchMedia(ref.current);
    build(ref.current, media);
    return () => media.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/* One smooth scroller for the shop. Dialogs pause it, the dashboard never starts it. */
let lenis: Lenis | null = null;
let holds = 0;

export function useSmoothScroll() {
  useEffect(() => {
    if (isCalm() || !matchMedia("(pointer: fine)").matches) return;
    const scroller = new Lenis({ lerp: 0.12 });
    lenis = scroller;
    const tick = (seconds: number) => scroller.raf(seconds * 1000);
    scroller.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      scroller.destroy();
      lenis = null;
    };
  }, []);
}

export function jumpToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

export function scrollToElement(target: HTMLElement, now = false) {
  if (now) {
    const top = target.getBoundingClientRect().top + scrollY;
    if (lenis) { lenis.resize(); lenis.scrollTo(top, { immediate: true, force: true }); }
    else window.scrollTo({ top, behavior: "instant" });
    return;
  }
  ScrollTrigger.refresh();
  if (lenis) lenis.scrollTo(target, { duration: 1.2 });
  else target.scrollIntoView({ behavior: isCalm() ? "auto" : "smooth" });
}

export function holdScroll() {
  holds += 1;
  lenis?.stop();
  document.documentElement.style.overflow = "hidden";
  return () => {
    holds -= 1;
    if (holds > 0) return;
    lenis?.start();
    document.documentElement.style.overflow = "";
  };
}
