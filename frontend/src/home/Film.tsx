import { useRef } from "react";
import { CALM, gsap, keepPlace, MOVES, useMotion, WIDE } from "@/lib/motion";
import type { HomeSection } from "@/lib/types";
import css from "./Opening.module.css";
import { live, NAMED, NAMES, type Live } from "./live";
import still from "./live/stills/dome.webp";
import { Copy, drawLabels, Headline, Info, LayerLabel, setHeadline, type Layer } from "./opening-parts";

/**
 * The burger under a glass dome, drawn live in 3D and tied to the scrollbar. The dome lifts, the layers part and are
 * named, everything closes again. Without motion or without 3D it is a still, and the names follow as a list.
 */
export function Film({ section }: { section: HomeSection }) {
  const c = section.content;
  const layers: Layer[] = (c.layers ?? []).slice(0, NAMES);
  const { lines, fit } = setHeadline(c.headline);
  const left = useRef<{ at: number | null }>({ at: null });

  const ref = useMotion<HTMLElement>((scope, media) => {
    const q = gsap.utils.selector(scope);

    media.add(MOVES, () => {
      const nav = document.querySelector("[data-nav]");
      const enter = gsap.timeline({ defaults: { ease: "expo.out" } });
      enter
        .from(q("[data-in=film]"), { scale: 1.14, duration: 2.2, ease: "power3.out" }, 0)
        .from(q("[data-in=film]"), { opacity: 0, duration: 1.5, ease: "power2.inOut" }, 0)
        .from(q("[data-in=letter]"), { yPercent: 112, fontStretch: "62%", duration: 1.05, stagger: 0.035 }, 0.55)
        .from(q("[data-in=copy] > *"), { y: 28, autoAlpha: 0, duration: 0.9, stagger: 0.09 }, 0.95);
      if (nav && scrollY < 10) enter.from(nav, { y: -24, autoAlpha: 0, duration: 0.9, clearProps: "all" }, 0.8);
      if (scrollY > 10) enter.progress(1);
    });

    media.add({ moves: MOVES, wide: WIDE, touch: "(pointer: coarse)" }, (context) => {
      const { moves, wide, touch } = context.conditions as { moves: boolean; wide: boolean; touch: boolean };
      if (!moves) return;
      const labels = q("[data-cam=label]") as HTMLElement[];
      // The layers keep moving while they are named, so the names travel with them.
      const follow = (scene: Live, _at: number, width: number, height: number) => {
        for (const label of labels) {
          const [x, y] = scene.anchor!(Number(label.dataset.index), width, height);
          label.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        }
      };
      const show = live(q("[data-live]")[0] as HTMLElement, async (kitchen) => (await import("./live/hero")).hero(kitchen), { onDraw: follow, follow: touch ? 0.05 : 0 });

      const film = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: scope, start: "top top", end: () => `+=${innerHeight * (wide ? 4.4 : 3.6)}`, pin: true, scrub: true,
          anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 10, onUpdate: (self) => show.seek(self.progress), onRefresh: (self) => show.seek(self.progress),
        },
      });
      const [open, shut] = NAMED.map((part) => part * 10);
      film
        .to(q("[data-cam=headline]"), { scaleY: 0, duration: 1.5, ease: "power2.in", stagger: 0.12 }, 0)
        .to(q("[data-cam=copy]"), { y: -60, autoAlpha: 0, duration: 0.9, ease: "power1.in" }, 0);
      drawLabels(film, labels, open, 0.05);
      film
        .fromTo(q("[data-cam=info] > *"), { y: 50, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.1, ease: "power2.out" }, open - 0.1)
        .to(labels, { autoAlpha: 0, duration: 0.25 }, shut)
        .to(q("[data-cam=info]"), { y: -50, autoAlpha: 0, duration: 0.45, ease: "power1.in" }, shut)
        .set({}, {}, 10);
      const letGo = keepPlace(film.scrollTrigger!, left.current);
      return () => { letGo(); show.destroy(); labels.forEach((label) => { label.style.transform = ""; }); };
    });

    media.add(CALM, () => { scope.dataset.calm = "true"; return () => { delete scope.dataset.calm; }; });
  }, [section.id, section.content]);

  return (
    <section ref={ref} data-opening className={`${css.scene} ${css.film}`} style={fit}>
      <div className={css.frame}>
        <div data-in="film" className={css.fill}>
          <div className={css.stillBox}><img src={still} alt={c.burger?.alt || c.headline} className={css.still} fetchPriority="high" /></div>
          <div data-live aria-hidden className={css.canvas} />
        </div>
        <Headline text={c.headline} lines={lines} />
        <Copy content={c} />
        {layers.length > 0 && <ul data-names className={css.names}>{layers.map((layer, i) => layer.name && <LayerLabel key={i} layer={layer} index={i} />)}</ul>}
        <Info content={c} />
      </div>
    </section>
  );
}
