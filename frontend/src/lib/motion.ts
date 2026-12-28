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

/**
 * Keeps a visitor at the same moment of a pinned scene when the window changes size. The length of a pinned scene follows
 * the window, so the same number of pixels scrolled would otherwise land them somewhere else in it.
 * memory outlives a rebuild of the scene (crossing a breakpoint); give each scene its own.
 */
export function keepPlace(scene: ScrollTrigger, memory: { at: number | null }) {
  let timer = 0;
  const track = () => { if (!timer) memory.at = scene.isActive ? scene.progress : null; };
  const back = () => {
    const at = memory.at;
    if (at === null) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      timer = 0;
      const y = scene.start + at * (scene.end - scene.start);
      if (Math.abs(y - scrollY) < 2) return;
      if (lenis) { lenis.resize(); lenis.scrollTo(y, { immediate: true, force: true }); } else window.scrollTo({ top: y, behavior: "instant" });
    }, 0);
  };
  let width = innerWidth, height = innerHeight;
  const refreshed = () => { if (innerWidth !== width || innerHeight !== height) { width = innerWidth; height = innerHeight; back(); } };
  const hold = () => { if (innerWidth !== width || innerHeight !== height) timer ||= window.setTimeout(() => { timer = 0; }, 600); };
  addEventListener("resize", hold);
  ScrollTrigger.addEventListener("refresh", refreshed);
  gsap.ticker.add(track);
  if (memory.at !== null) back();
  return () => {
    clearTimeout(timer);
    removeEventListener("resize", hold);
    ScrollTrigger.removeEventListener("refresh", refreshed);
    gsap.ticker.remove(track);
  };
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
