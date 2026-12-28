import { PerspectiveCamera, Scene } from "three";
import { gsap } from "@/lib/motion";
import { enter, type Kitchen } from "./kitchen";
import { meter } from "./meter";

export type Live = {
  scene: Scene;
  camera: PerspectiveCamera;
  pose(at: number, time: number, width: number, height: number): void;
  /** Where the name of a layer belongs, in pixels. */
  anchor?(index: number, width: number, height: number): [number, number];
  dispose(): void;
};
type Options = {
  onDraw?: (scene: Live, at: number, width: number, height: number) => void;
  /** Seconds the picture takes to catch up with the page. The page itself already glides with a mouse, so only touch needs a little. */
  follow?: number;
};

/**
 * Runs a 3D scene inside a box on the page. Every refresh of the screen gets its own drawing at the exact moment the
 * page is scrolled to, plus a slow turn that goes by the clock, so nothing ever stands between two pictures.
 * Out of sight nothing is drawn; three screens away nothing is even loaded.
 */
export function live(host: HTMLElement, make: (kitchen: Kitchen) => Promise<Live>, { onDraw, follow = 0 }: Options = {}) {
  let kitchen: Kitchen | undefined, scene: Live | undefined;
  let wanted = 0, shown = 0, seen = false, gone = false, lost = false, time = 0, width = 0, height = 0;
  let visit: ReturnType<typeof enter> | undefined;

  const start = async () => {
    visit = enter();
    try {
      const k = await visit.ready;
      if (gone) return;
      const made = await make(k);
      if (gone) { made.dispose(); return; }
      kitchen = k;
      // Everything the graphics card has to prepare, it prepares now, in the background, not in the middle of a scroll.
      made.pose(shown, 0, Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
      await k.renderer.compileAsync(made.scene, made.camera);
      if (gone) { made.dispose(); return; }
      scene = made;
      k.renderer.domElement.addEventListener("webglcontextlost", lose);
      k.renderer.domElement.addEventListener("webglcontextrestored", regain);
      if (seen) take();
    } catch (error) {
      // No 3D on this device: the still picture stays.
      console.warn("The 3D scene could not start, its picture is shown instead.", error);
    }
  };
  const lose = (e: Event) => { e.preventDefault(); lost = true; delete host.dataset.on; };
  const regain = () => { lost = false; };

  /** The one canvas moves to whichever scene is on screen. */
  const take = () => {
    if (!kitchen || !scene) return;
    const { domElement } = kitchen.renderer;
    if (domElement.parentElement !== host) {
      if (domElement.parentElement) delete domElement.parentElement.dataset.on;
      host.append(domElement);
    }
    size();
  };
  let detail = Math.min(devicePixelRatio || 1, 2);
  const size = () => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!kitchen || !width || !height || kitchen.renderer.domElement.parentElement !== host) return;
    kitchen.renderer.setPixelRatio(detail);
    kitchen.renderer.setSize(width, height);
    if (scene) draw(); // resizing empties a canvas; filling it at once keeps it from flashing
  };
  const draw = () => {
    if (!kitchen || !scene || lost || !width || !height) return;
    scene.pose(shown, time, width, height);
    kitchen.renderer.render(scene.scene, scene.camera);
    onDraw?.(scene, shown, width, height);
    host.dataset.on = "true";
  };

  // A machine that cannot keep up gets slightly fewer pixels instead of a stutter.
  let slow = 0, counted = 0;
  const pace = (passed: number) => {
    counted += 1;
    if (passed > 1 / 40) slow += 1;
    if (counted < 90) return;
    if (slow > 40 && detail > 0.8) { detail = Math.max(0.75, detail * 0.82); size(); }
    slow = counted = 0;
  };

  let before = 0;
  const tick = (now: number) => {
    const passed = now - before;
    before = now;
    if (!seen || !scene || !kitchen) return;
    const step = Math.min(passed, 0.05);
    time += step;
    const gap = wanted - shown;
    shown = follow && Math.abs(gap) > 1e-5 ? shown + gap * (1 - Math.exp(-step / follow)) : wanted;
    draw();
    if (passed < 0.25) pace(passed);
    meter?.(passed, kitchen.renderer);
  };
  gsap.ticker.add(tick);

  const shape = new ResizeObserver(size);
  shape.observe(host);
  const near = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { near.disconnect(); void start(); } }, { rootMargin: "300% 0px" });
  near.observe(host);
  const eye = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen) take(); });
  eye.observe(host);

  return {
    /** at runs from 0 to 1 */
    seek(at: number) { wanted = at; if (!seen) shown = at; },
    destroy() {
      gone = true;
      gsap.ticker.remove(tick);
      shape.disconnect();
      near.disconnect();
      eye.disconnect();
      const canvas = kitchen?.renderer.domElement;
      canvas?.removeEventListener("webglcontextlost", lose);
      canvas?.removeEventListener("webglcontextrestored", regain);
      if (canvas?.parentElement === host) canvas.remove();
      scene?.dispose();
      visit?.leave();
      delete host.dataset.on;
    },
  };
}
