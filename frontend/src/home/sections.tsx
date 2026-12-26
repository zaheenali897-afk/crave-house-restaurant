import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Copy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Go } from "@/components/Go";
import { Input } from "@/components/Form";
import { Picture } from "@/components/Picture";
import { Price } from "@/components/Price";
import { AddButton, ProductCard } from "@/components/ProductCard";
import { Rise } from "@/components/Rise";
import { Stars } from "@/components/Stars";
import { messageOf, post } from "@/lib/api";
import { clock, DAYS, showDate } from "@/lib/format";
import { gsap, MOVES, ScrollTrigger, useMotion, WIDE } from "@/lib/motion";
import { categoriesQuery, useMoney, useSite } from "@/lib/queries";
import type { Banner, Picture as Image, ProductCard as Card, Review } from "@/lib/types";
import type { SectionProps } from "./Home";
import css from "./sections.module.css";

/** Pictures open like a shutter and drift slower than the page. */
function Reveal({ image, sizes, className = "", from = "bottom", drift = 6 }: { image: Image | null; sizes: string; className?: string; from?: "bottom" | "left"; drift?: number }) {
  const ref = useMotion<HTMLDivElement>((scope, media) => {
    media.add(MOVES, () => {
      gsap.fromTo(scope, { clipPath: from === "bottom" ? "inset(100% 0% 0% 0%)" : "inset(0% 100% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: 1.2, ease: "expo.inOut", scrollTrigger: { trigger: scope.parentElement, start: "top 78%", once: true } });
      gsap.fromTo(scope.firstElementChild, { yPercent: -drift, scale: 1 + (drift * 2) / 100 }, { yPercent: drift, ease: "none", scrollTrigger: { trigger: scope.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
    });
  }, [image?.id]);
  return <div className={`overflow-hidden ${className}`}><div ref={ref} className="h-full overflow-hidden"><Picture image={image} sizes={sizes} className="h-full w-full object-cover" /></div></div>;
}

export function Featured({ section }: SectionProps) {
  const [lead, ...rest] = section.records as Card[];
  return (
    <section className="wrap overflow-clip pt-[calc(var(--section)*0.6)] pb-[var(--section)]">
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-end">
        <Rise text={section.content.title} className="display display-xl" />
        {section.content.text && <p className="measure text-xl leading-snug lg:pb-3">{section.content.text}</p>}
      </div>
      <div className={css.featured}>
        <article className={css.lead}>
          <Reveal image={lead.image} sizes="(min-width: 900px) 58vw, 100vw" className="aspect-[4/5] sm:aspect-[5/4]" />
          <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
            <div className="max-w-xl">
              <h3 className="display display-lg"><Link to={`/menu/${lead.slug}`}>{lead.name}</Link></h3>
              <p className="mt-3 text-lg">{lead.summary}</p>
            </div>
            <div className="flex items-center gap-5"><Price now={lead.from_price} was={lead.compare_price} from={lead.has_range} className="text-2xl" /><AddButton product={lead} wide /></div>
          </div>
        </article>
        {rest.map((product) => <ProductCard key={product.id} product={product} sizes="(min-width: 900px) 34vw, 50vw" tall />)}
      </div>
    </section>
  );
}

export function Categories({ section }: SectionProps) {
  const { data = [] } = useQuery(categoriesQuery);
  const [active, setActive] = useState(0);
  const shown = data.filter((c) => c.product_count > 0);
  if (!shown.length) return null;
  return (
    <section className={css.categories}>
      {shown.map((c, i) => <div key={c.id} aria-hidden className={css.backdrop} data-on={i === active}><Picture image={c.image} alt="" sizes="100vw" className="h-full w-full object-cover" /></div>)}
      <div className="wrap relative py-[calc(var(--section)*0.8)]">
        <Rise text={section.content.title} className="mb-8 text-xl font-bold" by="word" />
        <ul>
          {shown.map((c, i) => (
            <li key={c.id}>
              <Link to={`/menu?category=${c.slug}`} className={css.category} data-on={i === active} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)}>
                <Picture image={c.image} alt="" sizes="72px" className={css.thumb} />
                <span className={css.categoryName}>{c.name}</span>
                <span className={css.categoryNote}>{c.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Bestsellers({ section }: SectionProps) {
  const rail = useRef<HTMLUListElement>(null);
  const move = (way: 1 | -1) => rail.current?.scrollBy({ left: way * rail.current.clientWidth * 0.7, behavior: "smooth" });
  return (
    <section className="py-[var(--section)]">
      <div className="wrap flex flex-wrap items-end justify-between gap-6">
        <div>
          <Rise text={section.content.title} className="display display-lg" />
          {section.content.text && <p className="measure mt-4 text-lg">{section.content.text}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className="icon-btn border-[1.5px] border-ink/25" onClick={() => move(-1)} aria-label="Previous products"><ArrowLeft size={20} /></button>
          <button type="button" className="icon-btn border-[1.5px] border-ink/25" onClick={() => move(1)} aria-label="More products"><ArrowRight size={20} /></button>
        </div>
      </div>
      <ul ref={rail} className={css.rail} tabIndex={0} aria-label={section.content.title}>
        {(section.records as Card[]).map((product) => <li key={product.id}><ProductCard product={product} sizes="(min-width: 900px) 26vw, 74vw" /></li>)}
      </ul>
    </section>
  );
}

/** Each meal is a sheet laid over the one before, the way a burger is built. */
export function Combos({ section }: SectionProps) {
  const ref = useMotion<HTMLElement>((scope, media) => {
    media.add(`${MOVES} and ${WIDE}`, () => {
      const sheets = gsap.utils.toArray<HTMLElement>("[data-sheet]", scope);
      sheets.slice(0, -1).forEach((sheet, i) => {
        gsap.to(sheet.firstElementChild, { scale: 0.94, yPercent: -3, ease: "none", scrollTrigger: { trigger: sheets[i + 1], start: "top bottom", end: "top 15%", scrub: true } });
      });
    });
  }, [section.records.length]);
  return (
    <section ref={ref} className="bg-tomato py-[calc(var(--section)*0.8)] text-paper">
      <div className="wrap mb-12 grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <Rise text={section.content.title} className="display display-xl" />
        {section.content.text && <p className="measure text-xl leading-snug">{section.content.text}</p>}
      </div>
      <div className="wrap">
        {(section.records as Card[]).map((product, i) => (
          <div key={product.id} data-sheet className={css.sheet} style={{ "--i": i } as React.CSSProperties}>
            <article className={css.meal}>
              <Picture image={product.image} alt={product.name} sizes="(min-width: 900px) 55vw, 100vw" className="h-full w-full object-cover" />
              <div className="flex flex-col justify-between gap-8 p-6 sm:p-9 lg:p-12">
                <div>
                  <h3 className="display display-lg"><Link to={`/menu/${product.slug}`}>{product.name}</Link></h3>
                  <p className="mt-4 max-w-md text-lg">{product.summary}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-5"><Price now={product.from_price} was={product.compare_price} from={product.has_range} className="text-[clamp(2rem,4vw,3.75rem)] leading-none" /><AddButton product={product} wide /></div>
              </div>
            </article>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Banners({ section }: SectionProps) {
  return (section.records as Banner[]).map((banner) => (
    <section key={banner.id} className="relative overflow-hidden bg-ink text-cream">
      {banner.image && <Reveal image={banner.image} sizes="100vw" className="h-[clamp(26rem,82vh,56rem)]" drift={8} />}
      <div className={banner.image ? css.bannerText : "wrap grid gap-6 py-24"}>
        <Rise text={banner.title} className="display display-lg max-w-4xl" by="word" />
        {(banner.text || banner.button_label) && <div className="mt-6 flex flex-wrap items-center gap-6">{banner.text && <p className="measure text-lg">{banner.text}</p>}{banner.button_label && banner.link && <Go to={banner.link} className="btn btn-cream">{banner.button_label}</Go>}</div>}
      </div>
    </section>
  ));
}

export function Story({ section }: SectionProps) {
  const { title, text = "", image, detail_image, caption } = section.content;
  const [first, ...others] = text.split(/\n\s*\n/).filter(Boolean) as string[];
  const ref = useMotion<HTMLElement>((scope, media) => {
    media.add(MOVES, () => {
      gsap.fromTo(scope.querySelectorAll("[data-word]"), { opacity: 0.16 }, { opacity: 1, stagger: 0.1, ease: "none", scrollTrigger: { trigger: scope.querySelector("[data-lead]"), start: "top 82%", end: "bottom 48%", scrub: true } });
    });
  }, [text]);
  return (
    <section ref={ref} className="wrap py-[var(--section)]">
      <Rise text={title} className="mb-8 text-xl font-bold text-tomato" by="word" />
      {first && (
        <p data-lead className={css.lede}>
          <span className="sr-only">{first}</span>
          <span aria-hidden>{first.split(" ").map((w, i) => <span key={i} data-word>{w} </span>)}</span>
        </p>
      )}
      <div className={css.story}>
        {image && <Reveal image={image} sizes="(min-width: 900px) 58vw, 100vw" className="aspect-[4/3] lg:aspect-[5/4]" from="left" />}
        <div className="grid content-end gap-6">
          {others.map((p, i) => <p key={i} className="measure text-lg">{p}</p>)}
          {detail_image && <figure className="mt-4 w-3/4 sm:w-1/2 lg:w-4/5"><Reveal image={detail_image} sizes="(min-width: 900px) 26vw, 60vw" className="aspect-[4/5]" />{caption && <figcaption className="muted mt-3 text-[0.9688rem]">{caption}</figcaption>}</figure>}
        </div>
      </div>
    </section>
  );
}

type Item = { name: string; note: string; image: Image | null };
export function Ingredients({ section }: SectionProps) {
  const list: Item[] = section.content.items ?? [];
  const [active, setActive] = useState(0);
  const ref = useMotion<HTMLElement>((scope) => {
    gsap.utils.toArray<HTMLElement>("[data-step]", scope).forEach((step, i) => {
      ScrollTrigger.create({ trigger: step, start: "top 62%", end: "bottom 62%", onToggle: (self) => { if (self.isActive) setActive(i); } });
    });
  }, [list.length]);
  return (
    <section ref={ref} className="bg-ink text-cream">
      <div className={css.ingredients}>
        <div className={css.window}>
          {list.map((item, i) => <div key={i} className={css.pane} data-state={i === active ? "on" : i < active ? "past" : "next"}><Picture image={item.image} alt={item.image?.alt || item.name} sizes="(min-width: 900px) 50vw, 100vw" className="h-full w-full object-cover" /></div>)}
        </div>
        <div className="px-[var(--gutter)] py-[calc(var(--section)*0.7)] lg:pl-[6vw]">
          <Rise text={section.content.title} className="display display-lg" />
          {section.content.text && <p className="measure mt-5 text-lg">{section.content.text}</p>}
          <ol className="mt-10 lg:mt-[16vh]">
            {list.map((item, i) => (
              <li key={i} data-step className={css.step} data-on={i === active}>
                <h3 className="display display-lg">{item.name}</h3>
                {item.note && <p className="mt-3 max-w-md text-lg">{item.note}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export function Experience({ section }: SectionProps) {
  const list: { image: Image | null; caption: string }[] = section.content.items ?? [];
  const ref = useMotion<HTMLElement>((scope, media) => {
    media.add(`${MOVES} and ${WIDE} and (pointer: fine)`, () => {
      const strip = scope.querySelector<HTMLElement>("[data-strip]")!;
      const travel = () => Math.max(0, strip.scrollWidth - innerWidth);
      const run = gsap.to(strip, { x: () => -travel(), ease: "none", scrollTrigger: { trigger: scope, start: "top top", end: () => `+=${travel()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1 } });
      strip.querySelectorAll("img").forEach((img) => gsap.fromTo(img, { xPercent: -5 }, { xPercent: 5, ease: "none", scrollTrigger: { trigger: img.parentElement, containerAnimation: run, start: "left right", end: "right left", scrub: true } }));
    });
  }, [list.length]);
  return (
    <section ref={ref} className="overflow-hidden bg-cream-2">
      <div data-strip className={css.strip} tabIndex={0} role="group" aria-label={section.content.title}>
        <div className={css.stripIntro}>
          <Rise text={section.content.title} className="display display-xl" by="word" />
          {section.content.text && <p className="measure mt-6 text-lg">{section.content.text}</p>}
        </div>
        {list.map((item, i) => <figure key={i} className={css.shot} data-odd={i % 2 === 1}><div className="h-full min-h-0 overflow-hidden"><Picture image={item.image} sizes="(min-width: 900px) 55vw, 82vw" className="h-full w-full scale-[1.11] object-cover" /></div>{item.caption && <figcaption className="mt-3 text-[0.9688rem] font-medium">{item.caption}</figcaption>}</figure>)}
      </div>
    </section>
  );
}

type Offer = { id: number; title: string; text: string; image: Image | null; button_label: string; link: string; code: string; ends_at: string | null };
function Code({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return (
    <button type="button" onClick={copy} className={css.code} aria-label={`Copy code ${code}`}>
      <span className="figure select-all">{code}</span>{copied ? <Check size={18} /> : <Copy size={18} />}<span className="sr-only" aria-live="polite">{copied && "Copied"}</span>
    </button>
  );
}
export function Offers({ section }: SectionProps) {
  return (
    <section className="wrap py-[var(--section)]">
      <Rise text={section.content.title} className="display display-lg mb-10" />
      <ul className="grid gap-5">
        {(section.records as Offer[]).map((offer) => (
          <li key={offer.id} className={css.ticket} data-plain={!offer.image}>
            {offer.image && <Picture image={offer.image} alt="" sizes="(min-width: 900px) 22rem, 100vw" className="h-full max-h-64 w-full object-cover lg:max-h-none" />}
            <div className="p-6 sm:p-9">
              <h3 className="display display-md">{offer.title}</h3>
              {offer.text && <p className="measure mt-3 text-lg">{offer.text}</p>}
              {offer.ends_at && <p className="muted mt-3">Until {showDate(offer.ends_at)}</p>}
            </div>
            <div className={css.stub}>
              {offer.code && <Code code={offer.code} />}
              {offer.link && <Go to={offer.link} className="btn">{offer.button_label || "Order now"}</Go>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Reviews({ section }: SectionProps) {
  const list = section.records as Review[];
  const [at, setAt] = useState(0);
  const review = list[at % list.length];
  const step = (way: number) => setAt((n) => (n + way + list.length) % list.length);
  return (
    <section className="wrap py-[var(--section)]" aria-live="polite">
      <div className="mb-10 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-tomato">{section.content.title}</h2>
        {list.length > 1 && <div className="flex gap-2"><button type="button" className="icon-btn border-[1.5px] border-ink/25" onClick={() => step(-1)} aria-label="Previous review"><ArrowLeft size={20} /></button><button type="button" className="icon-btn border-[1.5px] border-ink/25" onClick={() => step(1)} aria-label="Next review"><ArrowRight size={20} /></button></div>}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.blockquote key={review.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.35 }}>
          <Stars value={review.rating} size={24} />
          <p className={`${css.quote} mt-5`} data-long={review.body.length > 180}>{review.body}</p>
          <footer className="mt-7 text-lg"><strong>{review.name}</strong><span className="muted">{review.product_name && `, on the ${review.product_name}`}{review.is_verified && ". Verified order"}</span></footer>
        </motion.blockquote>
      </AnimatePresence>
    </section>
  );
}

export function Delivery({ section }: SectionProps) {
  const { delivery, restaurant } = useSite();
  const money = useMoney();
  const facts = [
    delivery.delivery_enabled && ["Delivery", `${delivery.delivery_minutes} min`, Number(delivery.delivery_fee) > 0 ? `${money(delivery.delivery_fee)} fee${delivery.free_delivery_threshold ? `, free over ${money(delivery.free_delivery_threshold)}` : ""}` : "No delivery fee"],
    delivery.pickup_enabled && ["Pickup", `${delivery.pickup_minutes} min`, "Collect at the counter, no fee"],
  ].filter(Boolean) as string[][];
  return (
    <section className="bg-ink py-[var(--section)] text-cream">
      <div className="wrap grid gap-14 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
        <div>
          <Rise text={section.content.title} className="display display-lg" />
          <div className="mt-12 grid gap-10 sm:grid-cols-2">
            {facts.map(([name, figure, note]) => <div key={name}><p className="font-semibold">{name}</p><p className="figure mt-1 text-[clamp(3rem,6vw,5.5rem)] leading-none">{figure}</p><p className="muted mt-3">{note}</p></div>)}
          </div>
          {(Number(delivery.minimum_order_amount) > 0 && delivery.delivery_enabled || delivery.area_note || delivery.cities.length > 0) && (
            <p className="muted mt-8 max-w-md">{Number(delivery.minimum_order_amount) > 0 && delivery.delivery_enabled && `Delivery orders start at ${money(delivery.minimum_order_amount)}. `}{delivery.area_note || (delivery.cities.length > 0 && `We deliver in ${delivery.cities.join(", ")}.`)}</p>
          )}
          {restaurant.phone && <p className="mt-3">Order by phone: <a className="link font-semibold" href={`tel:${restaurant.phone.replace(/[^\d+]/g, "")}`}>{restaurant.phone}</a></p>}
        </div>
        <ol className="self-end">
          {(section.content.steps ?? []).map((s: { title: string; text: string }, i: number) => <li key={i} className="border-t rule py-6"><h3 className="display display-sm">{s.title}</h3>{s.text && <p className="muted mt-2 max-w-md">{s.text}</p>}</li>)}
        </ol>
      </div>
    </section>
  );
}

export function Visit({ section }: SectionProps) {
  const { restaurant, is_open } = useSite();
  const today = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: restaurant.timezone }).format(new Date()).toLowerCase();
  return (
    <section className="grid bg-paper lg:grid-cols-2">
      <Reveal image={section.content.image} sizes="(min-width: 1024px) 50vw, 100vw" className="min-h-[22rem] lg:min-h-[44rem]" />
      <div className="px-[var(--gutter)] py-[calc(var(--section)*0.7)] lg:px-[6vw]">
        <Rise text={section.content.title} className="display display-lg" />
        {section.content.text && <p className="measure mt-5 text-lg">{section.content.text}</p>}
        {(restaurant.address || restaurant.phone || restaurant.email) && (
          <address className="mt-8 grid justify-items-start gap-1 text-lg not-italic">
            {restaurant.address && <span className="font-semibold">{restaurant.address}{restaurant.city && `, ${restaurant.city}`}</span>}
            {restaurant.phone && <a className="link py-1" href={`tel:${restaurant.phone.replace(/[^\d+]/g, "")}`}>{restaurant.phone}</a>}
            {restaurant.email && <a className="link py-1" href={`mailto:${restaurant.email}`}>{restaurant.email}</a>}
            {restaurant.map_url && <a className="btn btn-ink mt-3" href={restaurant.map_url} target="_blank" rel="noreferrer">Get directions</a>}
          </address>
        )}
        <table className="figure mt-9 w-full max-w-md text-lg">
          <caption className="mb-3 text-left font-sans font-bold" style={{ fontStretch: "100%" }}>{is_open ? "Open now" : "Closed now"}</caption>
          <tbody>{DAYS.map(([key, name]) => { const h = restaurant.opening_hours[key]; return <tr key={key} className={`border-t rule ${key === today ? "text-tomato-deep" : ""}`}><th scope="row" className="py-2.5 text-left font-semibold">{name}</th><td className="py-2.5 text-right font-medium">{!h || h.closed ? "Closed" : `${clock(h.open)} to ${clock(h.close)}`}</td></tr>; })}</tbody>
        </table>
      </div>
    </section>
  );
}

export function Newsletter({ section }: SectionProps) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ busy?: boolean; done?: string; error?: string }>({});
  const send = async (e: FormEvent) => {
    e.preventDefault();
    setState({ busy: true });
    try { const r = await post<{ message: string }>("content/newsletter/", { email }); setState({ done: r.message }); setEmail(""); }
    catch (error) { setState({ error: messageOf(error) }); }
  };
  return (
    <section className="bg-tomato text-paper">
      <div className="wrap grid gap-8 py-[calc(var(--section)*0.6)] lg:grid-cols-[1.3fr_1fr] lg:items-end">
        <div><Rise text={section.content.title} className="display display-lg" />{section.content.text && <p className="measure mt-4 text-lg">{section.content.text}</p>}</div>
        {state.done ? <p className="display display-sm" role="status">{state.done}</p> : (
          <form onSubmit={send} className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
            <Input label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn btn-ink" disabled={state.busy}>{section.content.button_label || "Sign up"}</button>
            {state.error && <p role="alert" className="notice notice-bad sm:col-span-2">{state.error}</p>}
          </form>
        )}
      </div>
    </section>
  );
}
