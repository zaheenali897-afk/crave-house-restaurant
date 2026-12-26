import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Copy, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Dialog } from "@/components/Dialog";
import { Picture } from "@/components/Picture";
import { api, post, remove } from "@/lib/api";
import { useMoney } from "@/lib/queries";
import type { Page, Picture as Image } from "@/lib/types";
import { useFilters } from "./Orders";
import { Badge, Confirm, Head, Nothing, Pager, Problem, SortList, Switch, useAct, Wait } from "./ui";

export type ProductRow = { id: number; name: string; slug: string; sku: string | null; category: number; category_name: string; image: Image | null; from_price: string; sizes: number; is_published: boolean; is_available: boolean; is_featured: boolean; is_bestseller: boolean; track_stock: boolean; stock_quantity: number; low_stock_threshold: number };
export type CategoryRow = { id: number; name: string; slug: string; description: string; image: Image | null; is_active: boolean; seo_title: string; seo_description: string; product_count: number };
export const adminCategories = { queryKey: ["admin", "categories"], queryFn: () => api<CategoryRow[]>("admin/categories/") };
const STATES = [["", "All"], ["published", "Published"], ["hidden", "Hidden"], ["unavailable", "Unavailable"], ["low", "Low stock"], ["featured", "Featured"], ["bestseller", "Best sellers"]];

export default function Products() {
  const { params, set, get } = useFilters();
  const { act, busy } = useAct();
  const money = useMoney();
  const go = useNavigate();
  const [drop, setDrop] = useState<ProductRow | null>(null);
  const [sorting, setSorting] = useState(false);
  const { data: categories = [] } = useQuery(adminCategories);
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "products", params.toString()], queryFn: () => api<Page<ProductRow>>(`admin/products/?${params}`), placeholderData: keepPreviousData });
  const flag = (p: ProductRow, name: string, value: boolean) => act(() => post(`admin/products/${p.id}/flag/`, { name, value }));
  const copy = async (p: ProductRow) => { let id = 0; if (await act(async () => { id = (await post<{ id: number }>(`admin/products/${p.id}/duplicate/`)).id; }, "Copied. It stays hidden until you publish it.")) go(`/admin/products/${id}`); };
  return (
    <>
      <Head title="Products"><button type="button" className="btn btn-line" onClick={() => setSorting(true)}>Change order</button><Link to="/admin/products/new" className="btn">Add product</Link></Head>
      <div className="adm-tabs mb-3" role="group" aria-label="Show">{STATES.map(([v, l]) => <button key={v} type="button" aria-pressed={get("state") === v} onClick={() => set("state", v)}>{l}</button>)}</div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_14rem]"><input type="search" className="input" placeholder="Name or SKU" aria-label="Search products" defaultValue={get("q")} onChange={(e) => set("q", e.target.value)} /><select className="input" aria-label="Category" value={get("category")} onChange={(e) => set("category", e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      {error && !data ? <Problem error={error} retry={refetch} /> : !data ? <Wait /> : (
        <div className="adm-panel overflow-x-auto">
          {!data.count ? <Nothing>{params.size ? "No products match this." : "No products yet."}</Nothing> : (
            <table className="adm-table">
              <thead><tr><th>Product</th><th className="adm-num">Price</th><th>Stock</th><th>Published</th><th>Available</th><th>Featured</th><th>Best seller</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{data.results.map((p) => (
                <tr key={p.id}>
                  <td data-lead><span className="flex items-center gap-3"><Picture image={p.image} alt="" sizes="48px" className="h-12 w-12 flex-none object-cover" /><span><Link to={`/admin/products/${p.id}`} className="adm-main-link">{p.name}</Link><span className="muted block text-sm">{p.category_name}{p.sku && `, ${p.sku}`}</span></span></span></td>
                  <td data-label="Price" className="adm-num font-semibold"><span>{p.sizes > 1 && <span className="muted mr-1 text-sm font-normal">from</span>}{money(p.from_price)}</span></td>
                  <td data-label="Stock">{!p.track_stock ? <span className="muted">Not counted</span> : <Badge tone={!p.stock_quantity ? "bad" : p.stock_quantity <= p.low_stock_threshold ? "warn" : "good"}>{p.stock_quantity} left</Badge>}</td>
                  {([["is_published", "Published"], ["is_available", "Available"], ["is_featured", "Featured"], ["is_bestseller", "Best seller"]] as const).map(([key, label]) => <td key={key} data-label={label}><Switch on={p[key]} label={`${label}: ${p.name}`} onChange={(v) => flag(p, key, v)} disabled={busy} /></td>)}
                  <td className="adm-num whitespace-nowrap"><button type="button" className="icon-btn" aria-label={`Copy ${p.name}`} onClick={() => copy(p)}><Copy size={16} /></button><button type="button" className="icon-btn" aria-label={`Delete ${p.name}`} onClick={() => setDrop(p)}><Trash2 size={16} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <Pager page={data} set={(n) => set("page", String(n))} />
        </div>
      )}
      <Confirm ask={drop ? `Delete ${drop.name}?` : null} busy={busy} onClose={() => setDrop(null)} onYes={async () => { if (await act(() => remove(`admin/products/${drop!.id}/`), `${drop!.name} deleted`)) setDrop(null); }}>Past orders keep their record of it. To take it off the menu for a while, switch off Published instead.</Confirm>
      <Dialog open={sorting} onClose={() => setSorting(false)} title="Order on the menu" width="36rem">{sorting && <Sorter categories={categories} />}</Dialog>
    </>
  );
}

function Sorter({ categories }: { categories: CategoryRow[] }) {
  const [category, setCategory] = useState(categories[0]?.id ?? 0);
  const { act } = useAct();
  const { data } = useQuery({ queryKey: ["admin", "products", "sort", category], queryFn: () => api<Page<ProductRow>>(`admin/products/?category=${category}&page_size=100`), enabled: !!category });
  return (
    <div className="grid gap-3 p-5">
      <select className="input" aria-label="Category" value={category} onChange={(e) => setCategory(Number(e.target.value))}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      {data && (data.count ? <SortList label="Products" items={data.results} keyOf={(p) => p.id} onSort={(list) => act(() => post("admin/products/reorder/", { ids: list.map((p) => p.id) }), "Order saved")} render={(p) => <span className="flex items-center gap-3"><Picture image={p.image} alt="" sizes="40px" className="h-10 w-10 object-cover" />{p.name}</span>} /> : <Nothing>No products in this category.</Nothing>)}
    </div>
  );
}
