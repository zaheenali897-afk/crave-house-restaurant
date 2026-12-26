import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, type ComponentType } from "react";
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
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <div className="min-h-screen bg-ink" role="status" aria-label="Loading" />;
  const [first, ...others] = data.sections;
  const draw = (section: HomeSection) => {
    const Section = KINDS[section.kind];
    return Section ? <Section key={section.id} section={section} /> : null;
  };
  return (
    <div className={first?.kind === "hero" ? "" : "pt-[calc(var(--bar)+2rem)]"}>
      {first && draw(first)}
      <Suspense fallback={<Loading />}>{others.map(draw)}</Suspense>
    </div>
  );
}
