import { useMemo } from "react";
import { Picture } from "@/components/Picture";
import { CALM, gsap, MOVES, ScrollTrigger, useMotion, WIDE } from "@/lib/motion";
import type { HomeSection } from "@/lib/types";
import { Film } from "./Film";
import css from "./Opening.module.css";
import { Copy, drawLabels, Headline, Info, LayerLabel, setHeadline, type Layer } from "./opening-parts";

/** The rendered film, or the owner's own pictures taken apart. The dashboard decides. */
export const Opening = ({ section }: { section: HomeSection }) => (section.content.film === false ? <Pictures section={section} /> : <Film section={section} />);

/**
 * Two timelines share this scene and never touch the same element:
 * the entrance (plays once, on [data-in]) and the camera move (tied to the scrollbar, on [data-cam]).
 */
function Pictures({ section }: { section: HomeSection }) {
  const c = section.content;
  const layers: Layer[] = (c.layers ?? []).filter((l: Layer) => l.image);
  const { lines, fit } = setHeadline(c.headline);
  const order = useMemo(() => layers.map((_, i) => i).reverse(), [layers.length]);

  const ref = useMotion<HTMLElement>((scope, media) => {
    const q = gsap.utils.selector(scope);

    media.add(MOVES, () => {
      // --- entrance ---------------------------------------------------------
      const nav = document.querySelector("[data-nav]");
      const enter = gsap.timeline({ defaults: { ease: "expo.out" } });
      enter
        .fromTo(q("[data-in=burger]"), { scale: 1.32, filter: "blur(16px) brightness(0.35)" }, { scale: 1, filter: "blur(0px) brightness(1)", duration: 1.7, ease: "power3.out", clearProps: "filter,willChange" }, 0)
        .fromTo(q("[data-in=pour]"), { clipPath: "circle(0% at var(--px) 54%)" }, { clipPath: "circle(125% at var(--px) 54%)", duration: 1.5, ease: "power3.inOut" }, 0.45)
        .from(q("[data-in=letter]"), { yPercent: 112, fontStretch: "62%", duration: 1.05, stagger: 0.035 }, 0.95)
        .from(q("[data-in=copy] > *"), { y: 28, autoAlpha: 0, duration: 0.9, stagger: 0.09 }, 1.35);
      if (nav && scrollY < 10) enter.from(nav, { y: -24, autoAlpha: 0, duration: 0.9, clearProps: "all" }, 1.15);
      if (scrollY > 10) enter.progress(1);
    });

    media.add({ moves: MOVES, wide: WIDE }, (context) => {
      const { moves, wide } = context.conditions as { moves: boolean; wide: boolean };
      if (!moves) return;
      // --- camera -----------------------------------------------------------
      const stage = q("[data-cam=stage]")[0], whole = q("[data-cam=whole]");
      const sheets = (q("[data-cam=layer]") as HTMLElement[]).sort((a, b) => Number(a.dataset.index) - Number(b.dataset.index)), labels = q("[data-cam=label]");
      const open = wide ? 0.6 : 0.68;
      const across = (part: number) => () => stage.parentElement!.clientWidth * part - stage.offsetLeft - stage.offsetWidth / 2;
      const centre = across(0.5), aside = across(wide ? 0.5 : 0.35); // phones need room for the names beside the stack
      const toMiddle = () => scope.offsetHeight * (wide ? 0.5 : 0.41) - stage.offsetTop - stage.offsetHeight / 2;

      const film = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: scope, start: "top top", end: () => `+=${innerHeight * (wide ? 4.2 : 3.4)}`, pin: true, scrub: matchMedia("(pointer: fine)").matches ? true : 0.3,
          anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 10,
        },
      });

      // 1. The headline is pressed flat while the camera moves in.
      film
        .to(q("[data-cam=headline]"), { scaleY: 0, duration: 0.9, ease: "power2.in", stagger: 0.08 }, 0)
        .to(q("[data-cam=copy]"), { y: -60, autoAlpha: 0, duration: 0.5, ease: "power1.in" }, 0)
        .to(stage, { x: centre, y: toMiddle, scale: 1.28, duration: 1.25, ease: "power2.inOut" }, 0)
        .to(q("[data-cam=pour]"), { clipPath: "inset(0% 0% 100% 0%)", duration: 0.95, ease: "power2.inOut" }, 0.45);

      if (sheets.length) {
        // 2. The whole burger is swapped for its layers, which then come apart, bottom layers leading.
        film
          .set(sheets, { autoAlpha: 1 }, 1.25)
          .to(whole, { autoAlpha: 0, duration: 0.14 }, 1.28)
          .to(stage, { x: aside, scale: open, duration: 1.5, ease: "power2.inOut" }, 1.3);
        order.forEach((i, n) => film.to(sheets[i], { yPercent: layers[i].shift, duration: 1.25, ease: "power2.inOut" }, 1.3 + n * 0.035));
        // 3. Lines draw out, names follow.
        drawLabels(film, labels as HTMLElement[], 2.42);
        film
          .fromTo(q("[data-cam=info] > *"), { y: 50, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.55, stagger: 0.1, ease: "power2.out" }, 2.3)
          // 4. Everything returns and the burger is whole again.
          .to(labels, { autoAlpha: 0, duration: 0.3 }, 4.1)
          .to(q("[data-cam=info]"), { y: -50, autoAlpha: 0, duration: 0.4, ease: "power1.in" }, 4.1);
        order.forEach((i, n) => film.to(sheets[i], { yPercent: 0, duration: 0.95, ease: "power3.in" }, 4.25 + (order.length - n) * 0.03));
        film
          .to(stage, { x: centre, scale: wide ? 1.02 : 1, duration: 1.1, ease: "power2.inOut" }, 4.3)
          .to(whole, { autoAlpha: 1, duration: 0.1 }, 5.44)
          .set(sheets, { autoAlpha: 0 }, 5.55)
          // The stack lands: one short press, like the headline before it.
          .to(stage, { scaleY: 0.955, scaleX: 1.05, duration: 0.12, ease: "power2.out" }, 5.44)
          .to(stage, { scaleY: 1.02, scaleX: 1.02, duration: 0.2, ease: "power2.inOut" }, 5.56);
      }
      // 5. The dark comes up behind it and the page goes on from there.
      film
        .fromTo(q("[data-cam=table]"), { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.8, ease: "power2.inOut" }, 5.75)
        .to(stage, { scale: 0.8, y: () => scope.offsetHeight * 0.54 - stage.offsetTop - stage.offsetHeight / 2, duration: 0.8, ease: "power2.inOut" }, 5.75);

      const images = q("img") as HTMLImageElement[];
      const refresh = () => ScrollTrigger.refresh();
      const late = images.filter((img) => !img.complete);
      late.at(-1)?.addEventListener("load", refresh, { once: true });
      return () => { late.at(-1)?.removeEventListener("load", refresh); };
    });

    media.add(CALM, () => { scope.dataset.calm = "true"; return () => { delete scope.dataset.calm; }; });
  }, [section.id, section.content]);

  const size = "(min-width: 900px) 64vw, 110vw";
  return (
    <section ref={ref} data-opening className={css.scene} style={fit}>
      <div className={css.frame}>
        <div data-cam="pour" className={css.fill}><div data-in="pour" className={`${css.fill} bg-red`} /></div>
        <div data-cam="table" className={`${css.fill} ${css.table}`} />
        <Headline text={c.headline} lines={lines} />

        <div data-cam="stage" className={css.stage}>
          <div data-in="burger" className="absolute inset-0">
            <div data-cam="whole" className="absolute inset-0"><Picture image={c.burger} alt={c.burger?.alt || c.headline} sizes={size} priority className={css.sheet} /></div>
          </div>
          {/* Painted bottom layer first, so the crown lies on top */}
          {order.map((i) => <div key={i} data-cam="layer" data-index={i} className={css.layer}><Picture image={layers[i].image} alt="" sizes={size} className={css.sheet} /></div>)}
        </div>
        <Copy content={c} main="btn btn-light" />
        {layers.length > 0 && (
          <ul className={css.labels}>
            {layers.map((layer, i) => layer.name && <LayerLabel key={i} layer={layer} index={i} style={{ top: `${layer.anchor + layer.shift}%` }} />)}
          </ul>
        )}
        <Info content={c} />
      </div>
    </section>
  );
}
