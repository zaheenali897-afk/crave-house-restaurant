import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Go } from "@/components/Go";
import { Picture } from "@/components/Picture";
import { ProductCard } from "@/components/ProductCard";
import { Rise } from "@/components/Rise";
import { Empty, Failed } from "@/components/States";
import { api } from "@/lib/api";
import { categoriesQuery, useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { Banner, Page, ProductCard as Card } from "@/lib/types";
import css from "./Menu.module.css";

const SORTS = [["", "Menu order"], ["bestselling", "Best sellers first"], ["price", "Price, low to high"], ["-price", "Price, high to low"], ["name", "Name"], ["newest", "Newest"]];
const FILTERS = [["available", "Available now"], ["bestseller", "Best sellers"], ["featured", "Featured"], ["sale", "On offer"]];
const GRID = "(min-width: 1280px) 23vw, (min-width: 768px) 31vw, 46vw";

export default function Menu() {
  const [params, setParams] = useSearchParams();
  const { site } = useSite();
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: top } = useQuery({ queryKey: ["menu-banner"], queryFn: () => api<{ banner: Banner | null }>("content/menu-banner/"), staleTime: 60_000 });
  const [text, setText] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);

  const category = params.get("category") ?? "";
  const query = new URLSearchParams([...params].filter(([k]) => ["q", "category", "sort", "page", "available", "bestseller", "featured", "sale"].includes(k)));
  query.set("page_size", "60");
  const { data, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ["products", query.toString()], queryFn: ({ signal }) => api<Page<Card>>(`catalog/products/?${query}`, { signal }), placeholderData: keepPreviousData,
  });

  // Two quick changes can land before the router has drawn the first, so build on the latest one asked for.
  const latest = useRef(params);
  useEffect(() => { latest.current = params; }, [params]);
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(latest.current);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    latest.current = next;
    setParams(next, { replace: key === "q", preventScrollReset: true });
  };

  useEffect(() => { setText(params.get("q") ?? ""); }, [params.get("q")]);
  useEffect(() => {
    if (text === (params.get("q") ?? "")) return;
    const wait = setTimeout(() => set("q", text.trim()), 250);
    return () => clearTimeout(wait);
  }, [text]);

  const current = categories.find((c) => c.slug === category);
  usePageMeta(current ? `${current.name} | ${site.site_name}` : site.menu_seo_title || `Menu | ${site.site_name}`, current?.description || site.menu_seo_description);

  const chosen = FILTERS.filter(([key]) => params.get(key) === "1");
  const plain = !category && !params.get("q") && !params.get("sort") && !chosen.length;
  const clear = () => { setText(""); latest.current = new URLSearchParams(); setParams({}, { preventScrollReset: true }); };
  const pickCategory = (slug: string) => {
    set("category", slug);
    if (bar.current && bar.current.getBoundingClientRect().top <= 80) window.scrollTo({ top: bar.current.offsetTop - 60, behavior: "smooth" });
  };

  const results = data?.results ?? [];
  const groups = plain ? categories.map((c) => ({ ...c, items: results.filter((p) => p.category.slug === c.slug) })).filter((g) => g.items.length) : [];

  return (
    <>
      {top?.banner && (
        <section className="relative mt-[var(--head)] overflow-hidden bg-deep text-fg">
          {top.banner.image && <Picture image={top.banner.image} alt="" sizes="100vw" priority className="absolute inset-0 h-full w-full object-cover opacity-55" />}
          <div className="wrap relative grid min-h-52 content-end gap-3 py-8">
            <p className="display display-md">{top.banner.title}</p>
            {top.banner.text && <p className="measure text-lg">{top.banner.text}</p>}
            {top.banner.link && top.banner.button_label && <Go to={top.banner.link} className="btn btn-light btn-sm justify-self-start">{top.banner.button_label}</Go>}
          </div>
        </section>
      )}
      <div className={`wrap grid gap-6 pb-8 lg:grid-cols-[1fr_24rem] lg:items-end ${top?.banner ? "pt-10" : "pt-[calc(var(--head)+3.5rem)]"}`}>
        <div>
          <Rise key={current?.slug ?? "all"} text={current?.name ?? "The menu"} as="h1" className="display display-xl" now />
          {current?.description && <p className="measure mt-4 text-lg">{current.description}</p>}
        </div>
        <label className="relative block">
          <span className="sr-only">Search the menu</span>
          <Search size={20} className="absolute top-1/2 left-4 -translate-y-1/2 opacity-60" />
          <input type="search" className="input !pl-12" placeholder="Search by name or ingredient" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </div>

      <div ref={bar} className={`${css.bar} glass-dark`}>
        <div className={css.tabs} role="group" aria-label="Categories">
          {[{ slug: "", name: "Everything" }, ...categories].map((c) => (
            <button key={c.slug} type="button" className={css.tab} aria-pressed={category === c.slug} onClick={() => pickCategory(c.slug)}>
              {c.name}{category === c.slug && <motion.span layoutId="menu-tab" className={css.mark} transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            </button>
          ))}
        </div>
        <button type="button" className={css.filter} aria-expanded={open} aria-controls="filters" onClick={() => setOpen(!open)}>
          {open ? <X size={20} /> : <SlidersHorizontal size={20} />}<span>Filter{chosen.length > 0 && ` (${chosen.length})`}</span>
        </button>
      </div>
      {open && (
        <div id="filters" className="wrap flex flex-wrap items-center gap-x-6 gap-y-4 border-b rule glass-dark py-5">
          {FILTERS.map(([key, label]) => (
            <label key={key} className="flex min-h-11 items-center gap-3 font-medium"><input type="checkbox" className="check" checked={params.get(key) === "1"} onChange={(e) => set(key, e.target.checked ? "1" : "")} />{label}</label>
          ))}
          <label className="flex items-center gap-3 font-medium sm:ml-auto">Sort
            <select className="input !w-auto" value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
        </div>
      )}

      <div className="wrap min-h-[60vh] pt-10 pb-[var(--section)]" aria-busy={isPlaceholderData}>
        <p className="sr-only" role="status">{data ? `${data.count} products` : "Loading products"}</p>
        {error && !data ? <Failed error={error} retry={refetch} />
          : !data ? <div className={css.grid}>{Array.from({ length: 8 }, (_, i) => <div key={i}><div className="skeleton aspect-square" /><div className="skeleton mt-4 h-5 w-2/3" /></div>)}</div>
          : !results.length ? <Empty title={params.get("q") ? `Nothing on the menu matches “${params.get("q")}”.` : "Nothing here with those filters."}><button type="button" className="btn" onClick={clear}>Show everything</button></Empty>
          : plain && groups.length ? groups.map((group) => (
            <section key={group.slug} className="mb-[calc(var(--section)*0.55)]" aria-labelledby={`c-${group.slug}`}>
              <h2 id={`c-${group.slug}`} className="display display-lg mb-6">{group.name}</h2>
              <div className={css.grid}>{group.items.map((p) => <ProductCard key={p.id} product={p} sizes={GRID} />)}</div>
            </section>
          ))
          : <div className={css.grid} style={{ opacity: isPlaceholderData ? 0.5 : 1, transition: "opacity 200ms" }}>{results.map((p) => <ProductCard key={p.id} product={p} sizes={GRID} />)}</div>}
        {data && data.pages > 1 && (
          <nav aria-label="Pages" className="mt-14 flex items-center justify-center gap-4">
            <button type="button" className="btn btn-line btn-sm" disabled={data.page <= 1} onClick={() => { set("page", String(data.page - 1)); window.scrollTo(0, 0); }}>Previous</button>
            <span className="figure">{data.page} of {data.pages}</span>
            <button type="button" className="btn btn-line btn-sm" disabled={data.page >= data.pages} onClick={() => { set("page", String(data.page + 1)); window.scrollTo(0, 0); }}>Next</button>
          </nav>
        )}
      </div>
    </>
  );
}
