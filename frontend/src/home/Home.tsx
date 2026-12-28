import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, type ComponentType } from "react";
import { useLocation } from "react-router";
import { ScrollTrigger, scrollToElement } from "@/lib/motion";
import { Failed, Loading } from "@/components/States";
import { homeQuery, useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { HomeSection } from "@/lib/types";
import { Opening } from "./Opening";

export type SectionProps = { section: HomeSection };
const rest = () => import("./sections");
const pick = (name: keyof Awaited<ReturnType<typeof rest>>) => lazy(() => rest().then((m) => ({ default: m[name] as ComponentType<SectionProps> })));

const KINDS: Record<string, ComponentType<SectionProps>> = {
  hero: Opening,
  featured: pick("Featured"), bestsellers: pick("Bestsellers"), categories: pick("Categories"), combos: pick("Combos"),
  story: pick("Story"), ingredients: pick("Ingredients"), experience: pick("Experience"), offers: pick("Offers"),
  banners: pick("Banners"), reviews: pick("Reviews"), delivery: pick("Delivery"), visit: pick("Visit"), newsletter: pick("Newsletter"),
};

export default function Home() {
  const { data, error, refetch } = useQuery(homeQuery);
  const { site } = useSite();
  usePageMeta(site.seo_title || site.site_name, site.seo_description);
  const { hash, key } = useLocation();
  // Links such as /#story. On this page: glide there. Arriving from elsewhere: the sections are still
  // loading and pushing each other down, so stay on the target until it stands still or the visitor moves.
  useEffect(() => {
    if (!hash || !data) return;
    const id = decodeURIComponent(hash.slice(1));
    const here = document.getElementById(id);
    if (here && scrollY > 0) { scrollToElement(here); return; }
    let steady = 0;
    let tries = 0;
    const hold = setInterval(() => {
      const target = document.getElementById(id);
      steady = target && Math.abs(target.getBoundingClientRect().top) < 2 ? steady + 1 : 0;
      if (steady > 5 || ++tries > 50) return stop();
      if (target && !steady) scrollToElement(target, true);
    }, 100);
    const inputs = ["wheel", "touchstart", "keydown", "pointerdown"];
    const stop = () => { clearInterval(hold); inputs.forEach((name) => removeEventListener(name, stop)); };
    inputs.forEach((name) => addEventListener(name, stop, { passive: true }));
    return stop;
  }, [hash, key, !!data]);
  // A section that grows or shrinks (late data, an edit, a closed offer) moves every scroll scene below it.
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!page.current) return;
    let timer = 0;
    const heights = new Map<Element, number>();
    const watch = new ResizeObserver((entries) => {
      let changed = false;
      for (const { target } of entries) {
        const height = (target as HTMLElement).offsetHeight;
        if (Math.abs((heights.get(target) ?? 0) - height) > 1) { heights.set(target, height); changed = true; }
      }
      if (!changed) return;
      clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(true), 120);
    });
    const attach = () => page.current?.querySelectorAll(":scope > [data-block]").forEach((block) => watch.observe(block));
    attach();
    const added = new MutationObserver(attach);
    added.observe(page.current, { childList: true });
    return () => { clearTimeout(timer); watch.disconnect(); added.disconnect(); };
  }, [data]);
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <div className="min-h-screen bg-deep" role="status" aria-label="Loading" />;
  const [first, ...others] = data.sections;
  const draw = (section: HomeSection) => {
    const Section = KINDS[section.kind];
    return Section ? <div key={section.id} id={section.kind} data-block><Section section={section} /></div> : null;
  };
  return (
    <div ref={page} className={first?.kind === "hero" ? "" : "pt-[calc(var(--head)+2rem)]"}>
      {first && draw(first)}
      <Suspense fallback={<Loading />}>{others.map(draw)}</Suspense>
    </div>
  );
}
