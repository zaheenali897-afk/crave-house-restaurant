import type { Live } from "./live";

export type { Live };
export const TALL = "(max-aspect-ratio: 1/1)";
/** The part of the opening in which the layers stand apart and are named, and how many there are. */
export const NAMED = [0.4, 0.62] as const;
export const NAMES = 9;
/** Up to this part of the delivery scene only the lid moves. */
export const OPENED = 0.3;

type Run = (typeof import("./live"))["live"];
/** The 3D code is large, so it is fetched on its own, after the page. Until then the scene only remembers where it should be. */
export function live(...[host, make, options]: Parameters<Run>): ReturnType<Run> {
  let at = 0, gone = false, running: ReturnType<Run> | undefined;
  void import("./live").then((m) => {
    if (gone) return;
    running = m.live(host, make, options);
    running.seek(at);
  }, (error) => console.warn("The 3D scene could not be loaded, its picture is shown instead.", error));
  return {
    seek(to) { at = to; running?.seek(to); },
    destroy() { gone = true; running?.destroy(); },
  };
}
