import { useMemo, type CSSProperties } from "react";
import { Go } from "@/components/Go";
import { Magnet } from "@/components/Magnet";
import { Picture } from "@/components/Picture";
import { CALM, gsap, MOVES, ScrollTrigger, useMotion, WIDE } from "@/lib/motion";
import type { HomeSection, Picture as Image } from "@/lib/types";
import css from "./Opening.module.css";

type Layer = { name: string; note: string; image: Image | null; shift: number; anchor: number };

/**
 * Two timelines share this scene and never touch the same element:
 * the entrance (plays once, on [data-in]) and the camera move (tied to the scrollbar, on [data-cam]).
 */
export function Opening({ section }: { section: HomeSection }) {
  const c = section.content;
  const layers: Layer[] = (c.layers ?? []).filter((l: Layer) => l.image);
  const words: string[] = c.headline.split(/\s+/);
  const lines = words.length <= 3 ? words : [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")];
  const fit = { "--len": Math.max(...lines.map((l) => l.length)), "--lines": lines.length } as CSSProperties;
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
          trigger: scope, start: "top top", end: () => `+=${innerHeight * (wide ? 4.2 : 3.4)}`, pin: true, scrub: wide ? 0.7 : 0.4,
          anticipatePin: 1, invalidateOnRefresh: true, refreshPriority: 10,
          onUpdate: (self) => { scope.dataset.tone = self.progress > 0.93 ? "light" : "dark"; },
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
        labels.forEach((label, n) => {
          film
            .set(label, { autoAlpha: 1 }, 2.42 + n * 0.07)
            .fromTo(label.querySelector("path"), { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4, ease: "power1.out" }, 2.45 + n * 0.07)
            .fromTo(label.querySelector("circle"), { scale: 0, transformOrigin: "center" }, { scale: 1, duration: 0.2 }, 2.42 + n * 0.07)
            .fromTo(label.querySelector("[data-name]"), { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.35, ease: "power1.out" }, 2.62 + n * 0.07);
        });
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
      // 5. The table comes up under it and the page goes on from there.
      film
        .fromTo(q("[data-cam=table]"), { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.8, ease: "power2.inOut" }, 5.75)
        .to(stage, { scale: 0.8, y: () => scope.offsetHeight * 0.54 - stage.offsetTop - stage.offsetHeight / 2, duration: 0.8, ease: "power2.inOut" }, 5.75);

      const images = q("img") as HTMLImageElement[];
      const refresh = () => ScrollTrigger.refresh();
      const late = images.filter((img) => !img.complete);
      late.at(-1)?.addEventListener("load", refresh, { once: true });
      return () => { late.at(-1)?.removeEventListener("load", refresh); delete scope.dataset.tone; };
    });

    media.add(CALM, () => { scope.dataset.calm = "true"; return () => { delete scope.dataset.calm; }; });
  }, [section.id, section.content]);

  const size = "(min-width: 900px) 64vw, 110vw";
  return (
    <section ref={ref} data-opening className={css.scene} style={fit}>
      <div className={css.frame}>
        <div data-cam="pour" className={css.fill}><div data-in="pour" className={`${css.fill} bg-tomato`} /></div>
        <div data-cam="table" className={`${css.fill} ${css.table}`} />
        <h1 className={css.headline}>
          <span className="sr-only">{c.headline}</span>
          {lines.map((line, i) => (
            <span key={i} data-cam="headline" aria-hidden className={css.line}>
              {Array.from(line).map((letter, n) => <span key={n} className="rise"><span data-in="letter">{letter === " " ? "\u00a0" : letter}</span></span>)}
            </span>
          ))}
        </h1>

        <div data-cam="stage" className={css.stage}>
          <div data-in="burger" className="absolute inset-0">
            <div data-cam="whole" className="absolute inset-0"><Picture image={c.burger} alt={c.burger?.alt || c.headline} sizes={size} priority className={css.sheet} /></div>
          </div>
          {/* Painted bottom layer first, so the crown lies on top */}
          {order.map((i) => <div key={i} data-cam="layer" data-index={i} className={css.layer}><Picture image={layers[i].image} alt="" sizes={size} className={css.sheet} /></div>)}
        </div>
        <div data-cam="copy" className={css.copyWrap}>
          <div data-in="copy" className={css.copy}>
            {c.description && <p>{c.description}</p>}
            <div className="flex flex-wrap gap-3">
              {c.primary_label && <Magnet><Go to={c.primary_link || "/menu"} className="btn btn-ink">{c.primary_label}</Go></Magnet>}
              {c.secondary_label && <Magnet><Go to={c.secondary_link || "/menu"} className="btn btn-line-light">{c.secondary_label}</Go></Magnet>}
            </div>
          </div>
        </div>

        {layers.length > 0 && (
          <ul className={css.labels}>
            {layers.map((layer, i) => layer.name && (
              <li key={i} data-cam="label" style={{ top: `${layer.anchor + layer.shift}%` }}>
                <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden><path d="M2 6H100" pathLength={1} vectorEffect="non-scaling-stroke" /></svg>
                <svg viewBox="0 0 10 10" aria-hidden className={css.dot}><circle cx="5" cy="5" r="4" /></svg>
                <span data-name><strong>{layer.name}</strong>{layer.note && <small>{layer.note}</small>}</span>
              </li>
            ))}
          </ul>
        )}
        <div data-cam="info" className={css.info}>
          {c.scene_title && <h2 className="display">{c.scene_title}</h2>}
          {c.scene_text && <p>{c.scene_text}</p>}
          {c.scene_link_label && <div><Go to={c.scene_link || "/menu"} className="btn">{c.scene_link_label}</Go></div>}
        </div>
      </div>
    </section>
  );
}
