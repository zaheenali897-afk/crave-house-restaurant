import type { CSSProperties } from "react";
import { CALM, gsap, MOVES, useMotion, WIDE } from "@/lib/motion";
import type { HomeSection } from "@/lib/types";
import css from "./Opening.module.css";
import { TALL, TALL_CUT, WIDE_CUT } from "./film";
import { player } from "./film/player";
import { Copy, drawLabels, Headline, Info, LayerLabel, setHeadline, type Layer } from "./opening-parts";

/**
 * The burger under a glass dome: one rendered shot, tied to the scrollbar. The dome lifts, the layers part
 * and are named, everything closes again. Without motion it is a still, and the names follow as a list.
 */
export function Film({ section }: { section: HomeSection }) {
  const c = section.content;
  const layers: Layer[] = (c.layers ?? []).slice(0, WIDE_CUT.marks.length);
  const { lines, fit } = setHeadline(c.headline);

  const ref = useMotion<HTMLElement>((scope, media) => {
    const q = gsap.utils.selector(scope);
    const canvas = q("canvas")[0] as HTMLCanvasElement;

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

    media.add({ moves: MOVES, wide: WIDE, tall: TALL }, (context) => {
      const { moves, wide, tall } = context.conditions as { moves: boolean; wide: boolean; tall: boolean };
      if (!moves) return;
      const cut = tall ? TALL_CUT : WIDE_CUT;
      // The shot starts with the dome to the right of the headline; narrow windows keep that side, then centre.
      const ease = gsap.parseEase("power2.inOut");
      const reel = player(canvas, cut, (at) => (tall ? 0.5 : 1 - 0.5 * ease(gsap.utils.clamp(0, 1, (at - 0.04) / 0.3))));
      gsap.ticker.add(reel.tick);

      const time = { at: 0 };
      const film = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: scope, start: "top top", end: () => `+=${innerHeight * (wide ? 4.4 : 3.6)}`, pin: true, scrub: wide ? 0.6 : 0.3,
          anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 10,
        },
      });
      const labels = q("[data-cam=label]") as HTMLElement[];
      film
        .to(time, { at: 1, duration: 10, onUpdate: () => reel.seek(time.at) }, 0)
        .to(q("[data-cam=headline]"), { scaleY: 0, duration: 1.5, ease: "power2.in", stagger: 0.12 }, 0)
        .to(q("[data-cam=copy]"), { y: -60, autoAlpha: 0, duration: 0.9, ease: "power1.in" }, 0);
      drawLabels(film, labels, 5.1);
      film
        .fromTo(q("[data-cam=info] > *"), { y: 50, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.1, ease: "power2.out" }, 4.9)
        .to(labels, { autoAlpha: 0, duration: 0.3 }, 7)
        .to(q("[data-cam=info]"), { y: -50, autoAlpha: 0, duration: 0.45, ease: "power1.in" }, 7);
      return () => { gsap.ticker.remove(reel.tick); reel.destroy(); };
    });

    media.add(CALM, () => { scope.dataset.calm = "true"; return () => { delete scope.dataset.calm; }; });
  }, [section.id, section.content]);

  const place = (n: number) => ({ "--wx": WIDE_CUT.marks[n][0], "--wy": WIDE_CUT.marks[n][1], "--tx": TALL_CUT.marks[n][0], "--ty": TALL_CUT.marks[n][1] }) as CSSProperties;
  return (
    <section ref={ref} data-opening className={`${css.scene} ${css.film}`} style={fit}>
      <div className={css.frame}>
        <div data-in="film" className={css.fill}>
          <picture>
            <source media={TALL} srcSet={TALL_CUT.frames[0]} />
            <img src={WIDE_CUT.frames[0]} alt={c.burger?.alt || c.headline} className={css.still} fetchPriority="high" />
          </picture>
          <canvas aria-hidden className={css.canvas} />
        </div>
        <Headline text={c.headline} lines={lines} />
        <Copy content={c} />
        {layers.length > 0 && <ul className={css.names}>{layers.map((layer, i) => layer.name && <LayerLabel key={i} layer={layer} style={place(i)} />)}</ul>}
        <Info content={c} />
      </div>
    </section>
  );
}
