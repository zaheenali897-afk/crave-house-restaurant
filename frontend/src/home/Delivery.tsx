import { useRef } from "react";
import { Rise } from "@/components/Rise";
import { CALM, gsap, keepPlace, MOVES, ScrollTrigger, useMotion } from "@/lib/motion";
import { useMoney, useSite } from "@/lib/queries";
import type { SectionProps } from "./Home";
import { live, OPENED, TALL } from "./live";
import still from "./live/stills/box.webp";
import css from "./Delivery.module.css";

/**
 * The takeaway box. Its lid opens as the section arrives and answers to the pointer once it is there. Then the
 * section holds still while the burger rises out of it, grows, and is cut through the middle: all by scroll.
 */
export function Delivery({ section }: SectionProps) {
  const { delivery, restaurant } = useSite();
  const money = useMoney();
  const left = useRef<{ at: number | null }>({ at: null });
  const ref = useMotion<HTMLElement>((scope, media) => {
    const stage = scope.querySelector<HTMLElement>("[data-stage]")!, scene = scope.querySelector<HTMLElement>("[data-scene]")!;
    media.add({ moves: MOVES, tall: TALL, touch: "(pointer: coarse)" }, (context) => {
      const { moves, tall, touch } = context.conditions as { moves: boolean; tall: boolean; touch: boolean };
      if (!moves) return;
      const show = live(scope.querySelector<HTMLElement>("[data-live]")!, async (kitchen) => (await import("./live/delivery")).delivery(kitchen), { follow: touch ? 0.05 : 0 });
      let lid = 0, cut = 0, hand: number | null = null, at = 0;
      // The lid is let go of gently when the pointer takes or leaves it; scrolling itself is followed at once.
      const goal = () => (cut > 0 ? OPENED + (1 - OPENED) * cut : OPENED * (hand ?? lid));
      let soft = 0;
      const aim = () => { if (!soft) { at = goal(); show.seek(at); } };
      const settle = (_time: number, passed: number) => {
        if (!soft) return;
        soft = Math.max(0, soft - passed / 1000);
        at += (goal() - at) * (1 - Math.exp(-passed / 110));
        show.seek(at);
        if (!soft) aim();
      };
      gsap.ticker.add(settle);

      // The page's own position counts, never both at once: the lid is done where the pin begins.
      const start = () => (stage.offsetHeight > innerHeight + 1 ? "bottom bottom" : "top top");
      const arrive = ScrollTrigger.create({ trigger: stage, start: "top 80%", end: "top 12%", onUpdate: (self) => { lid = self.progress; hand = null; aim(); }, onRefresh: (self) => { lid = self.progress; aim(); } });
      const pin = ScrollTrigger.create({
        trigger: stage, start, end: () => `+=${innerHeight * (tall ? 2.2 : 2.8)}`, pin: true, anticipatePin: 1, invalidateOnRefresh: true,
        onUpdate: (self) => { cut = self.progress; hand = null; aim(); }, onRefresh: (self) => { cut = self.progress; aim(); },
      });
      const letGo = keepPlace(pin, left.current);

      // The hand on the lid: high opens it, low shuts it. Scrolling takes over again.
      const move = (e: PointerEvent) => {
        if (e.pointerType !== "mouse" || cut > 0 || (!e.movementX && !e.movementY)) return;
        const box = scene.getBoundingClientRect();
        soft = 0.9;
        hand = 1 - Math.min(1, Math.max(0, ((e.clientY - box.top) / box.height - 0.25) / 0.5));
      };
      const leave = () => { if (hand !== null) { hand = null; soft = 0.9; } };
      scene.addEventListener("pointermove", move);
      scene.addEventListener("pointerleave", leave);
      return () => {
        scene.removeEventListener("pointermove", move);
        scene.removeEventListener("pointerleave", leave);
        letGo();
        arrive.kill();
        gsap.ticker.remove(settle);
        show.destroy();
      };
    });
    media.add(CALM, () => { scope.dataset.calm = "true"; return () => { delete scope.dataset.calm; }; });
  }, [section.id]);

  const facts = [
    delivery.delivery_enabled && ["Delivery", `${delivery.delivery_minutes} min`, Number(delivery.delivery_fee) > 0 ? `${money(delivery.delivery_fee)} fee${delivery.free_delivery_threshold ? `, free over ${money(delivery.free_delivery_threshold)}` : ""}` : "No delivery fee"],
    delivery.pickup_enabled && ["Pickup", `${delivery.pickup_minutes} min`, "Collect at the counter, no fee"],
  ].filter(Boolean) as string[][];
  const steps = (section.content.steps ?? []) as { title: string; text: string }[];
  return (
    <section ref={ref} className={`text-fg ${css.section}`}>
      <div data-stage className={css.stage}>
        <div data-scene role="img" aria-label="A burger in an open takeaway box" className={css.scene}>
          <div className={css.stillBox}><img src={still} alt="" loading="lazy" decoding="async" className={css.still} /></div>
          <div data-live aria-hidden className={css.canvas} />
        </div>
        <div className={css.words}>
          <Rise text={section.content.title} className="display display-lg" />
          <div className={css.facts}>
            {facts.map(([name, figure, note]) => <div key={name}><p className="font-medium">{name}</p><p className={`figure mt-1 leading-none ${css.figure}`}>{figure}</p><p className="muted mt-3">{note}</p></div>)}
          </div>
          {(Number(delivery.minimum_order_amount) > 0 && delivery.delivery_enabled || delivery.area_note || delivery.cities.length > 0) && (
            <p className="muted mt-6 max-w-md lg:mt-8">{Number(delivery.minimum_order_amount) > 0 && delivery.delivery_enabled && `Delivery orders start at ${money(delivery.minimum_order_amount)}. `}{delivery.area_note || (delivery.cities.length > 0 && `We deliver in ${delivery.cities.join(", ")}.`)}</p>
          )}
          {restaurant.phone && <p className="mt-3">Order by phone: <a className="link font-medium" href={`tel:${restaurant.phone.replace(/[^\d+]/g, "")}`}>{restaurant.phone}</a></p>}
        </div>
      </div>
      {steps.length > 0 && (
        <ol className="wrap grid gap-x-10 pt-10 pb-[var(--section)] lg:grid-cols-3">
          {steps.map((s, i) => <li key={i} className="border-t rule py-6"><h3 className="display display-sm">{s.title}</h3>{s.text && <p className="muted mt-2 max-w-md">{s.text}</p>}</li>)}
        </ol>
      )}
    </section>
  );
}
