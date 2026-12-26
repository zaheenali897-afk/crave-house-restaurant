import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useForm } from "@/account/useForm";
import { Area, Input, Select } from "@/components/Form";
import { api, patch, post } from "@/lib/api";
import { useSite } from "@/lib/queries";
import type { Picture } from "@/lib/types";
import type { AddonGroupRow } from "./Lists";
import { GalleryField, ImageField } from "./media";
import { adminCategories } from "./Products";
import { clearUnsaved, FormPanel, Head, orNull, Problem, SaveBar, SortList, SwitchRow, useAct, useUnsaved, Wait } from "./ui";

type Size = { key: string; id?: number | null; name: string; detail: string; sku: string; price: string; sale_price: string | null; image: Picture | null; is_available: boolean; is_default: boolean };
type Data = {
  id?: number; name: string; slug: string; sku: string; category: number | ""; summary: string; description: string; ingredients: string; allergens: string; label: string;
  image: Picture | null; gallery: Picture[]; price: string; sale_price: string | null; is_published: boolean; is_available: boolean; is_featured: boolean; is_bestseller: boolean;
  prep_minutes: number | null; variation_label: string; variations: Size[]; addon_groups: number[]; track_stock: boolean; stock_quantity: number; low_stock_threshold: number; seo_title: string; seo_description: string;
};
const BLANK: Data = { name: "", slug: "", sku: "", category: "", summary: "", description: "", ingredients: "", allergens: "", label: "", image: null, gallery: [], price: "", sale_price: null, is_published: true, is_available: true, is_featured: false, is_bestseller: false, prep_minutes: null, variation_label: "Size", variations: [], addon_groups: [], track_stock: false, stock_quantity: 0, low_stock_threshold: 5, seo_title: "", seo_description: "" };
let made = 0;
const newKey = () => `new-${++made}`;
const load = (d: Data): Data => ({ ...d, variations: d.variations.map((v) => ({ ...v, key: v.id ? `s-${v.id}` : newKey() })) });

export default function ProductForm() {
  const { id } = useParams();
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "product", id], queryFn: () => api<Data>(`admin/products/${id}/`), enabled: !!id, staleTime: 0, refetchOnWindowFocus: false });
  if (error) return <Problem error={error} retry={refetch} />;
  if (id && !data) return <Wait />;
  return <Editor key={id ?? "new"} start={data ?? BLANK} />;
}

function Editor({ start }: { start: Data }) {
  const go = useNavigate();
  const { act } = useAct();
  const { restaurant } = useSite();
  const { data: categories = [] } = useQuery(adminCategories);
  const { data: groups = [] } = useQuery({ queryKey: ["admin", "addon-groups"], queryFn: () => api<AddonGroupRow[]>("admin/addon-groups/") });
  const [saved, setSaved] = useState(() => load(start));
  const form = useForm<Data>(saved, async (v) => {
    const body = { ...v, sku: v.sku || null, image: v.image?.id ?? null, gallery: v.gallery.map((g) => g.id), sale_price: orNull(v.sale_price), prep_minutes: orNull(v.prep_minutes),
      price: v.variations.length ? String(Math.min(...v.variations.map((s) => Number(s.price) || 0))) : v.price, stock_quantity: v.stock_quantity || 0, low_stock_threshold: v.low_stock_threshold || 0,
      variations: v.variations.map(({ key: _key, ...s }) => ({ ...s, image: s.image?.id ?? null, sale_price: orNull(s.sale_price) })) };
    if (v.variations.length) body.sale_price = null;
    const result = await (start.id ? patch<Data>(`admin/products/${start.id}/`, body) : post<Data>("admin/products/", body));
    const next = load(result);
    setSaved(next); form.setValues(next); clearUnsaved();
    await act(async () => {}, `${result.name} saved`);
    if (!start.id) go(`/admin/products/${result.id}`, { replace: true });
  });
  const v = form.values;
  const dirty = useMemo(() => JSON.stringify(v) !== JSON.stringify(saved), [v, saved]);
  useUnsaved(dirty);
  useEffect(() => { if (v.category || !categories[0] || start.id) return; setSaved((d) => ({ ...d, category: categories[0].id })); form.set("category", categories[0].id); }, [categories]);
  const size = (key: string, change: Partial<Size>) => form.set("variations", v.variations.map((s) => (s.key === key ? { ...s, ...change } : change.is_default ? { ...s, is_default: false } : s)));
  const addSize = () => form.set("variations", [...v.variations, { key: newKey(), name: "", detail: "", sku: "", price: v.variations.at(-1)?.price ?? v.price, sale_price: null, image: null, is_available: true, is_default: !v.variations.length }]);
  const money = { inputMode: "decimal" as const, type: "number", min: 0, step: restaurant.currency_decimals ? 0.01 : 1 };
  const sum = restaurant.currency_symbol;

  return (
    <form onSubmit={form.submit}>
      <Head title={start.id ? saved.name : "New product"} back={{ to: "/admin/products", label: "Products" }}>{start.id && saved.is_published && <a className="btn btn-line" href={`/menu/${saved.slug}`} target="_blank" rel="noreferrer">See it on the site<ArrowUpRight size={16} /></a>}{!start.id && <button className="btn" disabled={form.busy}>Save product</button>}</Head>
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="grid content-start gap-5">
          <FormPanel title="Dish">
            <Input label="Name" required maxLength={120} {...form.bind("name")} />
            <Select label="Category" required {...form.bind("category")} onChange={(e) => form.set("category", Number(e.target.value))}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <Input label="Short description" maxLength={200} wrap="sm:col-span-2" help="One line, shown on cards." {...form.bind("summary")} />
            <Area label="Full description" wrap="sm:col-span-2" {...form.bind("description")} />
            <Area label="Ingredients" {...form.bind("ingredients")} /><Area label="Allergens" {...form.bind("allergens")} />
          </FormPanel>
          <FormPanel title="Pictures"><ImageField label="Main picture" wrap="sm:col-span-2" value={v.image} onChange={(i) => form.set("image", i)} help="Square, at least 1200 px. The first of the pictures below shows when someone hovers a card." /><GalleryField value={v.gallery} onChange={(g) => form.set("gallery", g)} /></FormPanel>
          <FormPanel title="Price and sizes" note={v.variations.length ? "Each size has its own price." : "One price, or add sizes such as Single and Double."}>
            {!v.variations.length ? <><Input label={`Price (${sum})`} required {...money} {...form.bind("price")} /><Input label={`Sale price (${sum})`} optional {...money} {...form.bind("sale_price")} /></> : (
              <div className="sm:col-span-2">
                <Input label="What the choice is called" maxLength={30} wrap="mb-4 max-w-60" {...form.bind("variation_label")} />
                <div className="rounded-panel border border-ink/12"><SortList label="Sizes" items={v.variations} keyOf={(s) => s.key} onSort={(list) => form.set("variations", list)} render={(s) => { const n = v.variations.findIndex((x) => x.key === s.key); const wrong = (f: string) => form.errors[`variations.${n}.${f}`]; return (
                  <div className="grid gap-3 py-1 sm:grid-cols-2 lg:grid-cols-4">
                    <Input label="Name" required value={s.name} error={wrong("name")} onChange={(e) => size(s.key, { name: e.target.value })} />
                    <Input label="Detail" value={s.detail} error={wrong("detail")} placeholder="Two patties" onChange={(e) => size(s.key, { detail: e.target.value })} />
                    <Input label={`Price (${sum})`} required {...money} value={s.price} error={wrong("price")} onChange={(e) => size(s.key, { price: e.target.value })} />
                    <Input label={`Sale price (${sum})`} {...money} value={s.sale_price ?? ""} error={wrong("sale_price")} onChange={(e) => size(s.key, { sale_price: e.target.value })} />
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2 lg:col-span-4">
                      <label className="flex items-center gap-2"><input type="radio" name="default-size" className="check" checked={s.is_default} onChange={() => size(s.key, { is_default: true })} />Chosen first</label>
                      <label className="flex items-center gap-2"><input type="checkbox" className="check" checked={s.is_available} onChange={(e) => size(s.key, { is_available: e.target.checked })} />Available</label>
                      <ImageField label="Own picture" value={s.image} onChange={(image) => size(s.key, { image })} />
                      <button type="button" className="btn btn-line ml-auto" onClick={() => form.set("variations", v.variations.filter((x) => x.key !== s.key))}><Trash2 size={15} />Remove</button>
                    </div>
                  </div>
                ); }} /></div>
              </div>
            )}
            <div className="sm:col-span-2"><button type="button" className="btn btn-line" onClick={addSize}>Add a size</button></div>
          </FormPanel>
          <FormPanel title="Search engines" note="Leave empty to use the name and short description."><Input label="Page title" maxLength={70} {...form.bind("seo_title")} /><Input label="Web address" maxLength={140} help={`/menu/${v.slug || "made-from-the-name"}`} {...form.bind("slug")} /><Area label="Page description" maxLength={170} wrap="sm:col-span-2" {...form.bind("seo_description")} /></FormPanel>
        </div>
        <div className="grid content-start gap-5">
          <FormPanel title="Visibility">
            <SwitchRow label="Published" help="Shown on the menu." on={v.is_published} onChange={(x) => form.set("is_published", x)} /><SwitchRow label="Available" help="Switch off when it runs out for the day." on={v.is_available} onChange={(x) => form.set("is_available", x)} />
            <SwitchRow label="Featured" on={v.is_featured} onChange={(x) => form.set("is_featured", x)} /><SwitchRow label="Best seller" on={v.is_bestseller} onChange={(x) => form.set("is_bestseller", x)} />
            <Input label="Label on the picture" maxLength={24} optional placeholder="New" wrap="sm:col-span-2" {...form.bind("label")} />
          </FormPanel>
          <FormPanel title="Add-ons" note="Which choices customers get with this dish."><div className="grid gap-3 sm:col-span-2">{groups.map((g) => <label key={g.id} className="flex items-start gap-3"><input type="checkbox" className="check mt-0.5" checked={v.addon_groups.includes(g.id)} onChange={(e) => form.set("addon_groups", e.target.checked ? [...v.addon_groups, g.id] : v.addon_groups.filter((x) => x !== g.id))} /><span>{g.name}<span className="muted block text-sm">{g.addons.map((a) => a.name).join(", ")}</span></span></label>)}{!groups.length && <p className="muted">Create groups under Add-ons first.</p>}</div></FormPanel>
          <FormPanel title="Kitchen">
            <SwitchRow label="Count stock" help="Sales lower the number. At zero the dish shows as sold out." on={v.track_stock} onChange={(x) => form.set("track_stock", x)} />
            {v.track_stock && <><Input label="In stock" type="number" min={0} {...form.bind("stock_quantity")} /><Input label="Warn me at" type="number" min={0} {...form.bind("low_stock_threshold")} /></>}
            <Input label="Minutes to prepare" type="number" min={0} max={600} optional {...form.bind("prep_minutes")} /><Input label="SKU" optional maxLength={40} {...form.bind("sku")} />
          </FormPanel>
        </div>
      </div>
      <SaveBar dirty={dirty} busy={form.busy} onReset={() => form.setValues(saved)} message={form.message || (Object.keys(form.errors).length ? "Please check the marked fields" : "")} />
    </form>
  );
}
