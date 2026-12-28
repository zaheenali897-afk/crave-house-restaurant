import type { Cut } from "./index";

const lean = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * Draws one moment of the film into a canvas, filling it like object-fit: cover.
 * Frames arrive coarse to fine (every 16th, then every 8th, and so on), so an early scroll already has something to show.
 */
export function player(canvas: HTMLCanvasElement, cut: Cut, focus: (at: number) => number) {
  const pen = canvas.getContext("2d", { alpha: false });
  const last = cut.frames.length - 1;
  const ready: (HTMLImageElement | undefined)[] = [];
  let wanted = 0, drawn = -1, seen = -1, gone = false;

  const queue: number[] = [];
  const finest = lean() ? 4 : 1;
  for (let step = 16; step >= finest; step /= 2) for (let i = 0; i <= last; i += step) if (!queue.includes(i)) queue.push(i);
  if (!queue.includes(last)) queue.splice(1, 0, last);

  const next = () => {
    const i = queue.shift();
    if (gone || i === undefined) return;
    const image = new Image();
    image.decoding = "async";
    image.onload = () => { if (gone) return; ready[i] = image; drawn = -1; next(); };
    image.onerror = next; // a missing frame is skipped: its neighbour stands in
    image.src = cut.frames[i];
  };
  for (let i = 0; i < 6; i++) next();

  const near = (at: number, way: 1 | -1) => {
    for (let i = way > 0 ? Math.ceil(at) : Math.floor(at); i >= 0 && i <= last; i += way) if (ready[i]) return i;
    return -1;
  };
  const put = (i: number, share: number) => {
    const { width: w, height: h } = canvas;
    const scale = Math.max(w / cut.width, h / cut.height), iw = cut.width * scale, ih = cut.height * scale;
    pen!.globalAlpha = share;
    pen!.drawImage(ready[i]!, (w - iw) * focus(wanted), (h - ih) / 2, iw, ih);
  };
  const size = () => {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    drawn = -1;
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);
  size();

  return {
    /** at runs from 0 to 1 */
    seek(at: number) { wanted = at; },
    /** Between two frames both are mixed, so slow scrolling stays smooth. At rest it settles on the sharp one. */
    tick() {
      if (!pen || !canvas.width) return;
      const exact = wanted * last;
      const resting = Math.abs(exact - seen) < 0.002;
      seen = exact;
      const goal = resting ? Math.round(exact) : exact;
      if (Math.abs(goal - drawn) < 0.01) return;
      const at = drawn < 0 || !resting ? goal : drawn + (goal - drawn) * 0.3;
      const low = near(at, -1), high = near(at, 1);
      const base = low >= 0 ? low : high;
      if (base < 0) return;
      drawn = at;
      put(base, 1);
      if (high > low && low >= 0) { const share = (at - low) / (high - low); if (share > 0.02) put(high, share); }
      canvas.dataset.on = "true";
    },
    destroy() { gone = true; watch.disconnect(); delete canvas.dataset.on; },
  };
}
