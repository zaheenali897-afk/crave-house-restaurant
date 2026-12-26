import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Download, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useForm } from "@/account/useForm";
import { Dialog } from "@/components/Dialog";
import { Area, Input, Select } from "@/components/Form";
import { Picture } from "@/components/Picture";
import { api, apiUrl, patch, post, remove } from "@/lib/api";
import { showDate } from "@/lib/format";
import { useMoney, useSite } from "@/lib/queries";
import type { Page, Picture as Image } from "@/lib/types";
import { ImageField } from "./media";
import { adminCategories, type CategoryRow, type ProductRow } from "./Products";
import { Badge, Confirm, fromLocal, Head, Nothing, orNull, Pager, Problem, SortList, Switch, toLocal, useAct, Wait } from "./ui";

type Form<T extends Record<string, any>> = ReturnType<typeof useForm<T>>;
type Props<T extends { id: number }> = {
  title: string; note?: ReactNode; one: string; path: string; blank: Omit<T, "id">; name: (row: T) => string; row: (row: T) => ReactNode; fields: (form: Form<any>) => ReactNode;
  body?: (values: any) => object; toggle?: keyof T & string; sortable?: boolean; empty: string; group?: { of: (row: T) => string; titles: [string, string][] }; warn?: string;
};

/** One screen for every short list: rows, a switch, reordering and a form in a dialog. */
function Crud<T extends { id: number }>({ title, note, one, path, blank, name, row, fields, body = (v) => v, toggle, sortable, empty, group, warn }: Props<T>) {
  const { act, busy } = useAct();
  const { data, error, refetch } = useQuery({ queryKey: ["admin", path], queryFn: () => api<T[]>(`admin/${path}/`) });
  const [editing, setEditing] = useState<Partial<T> | null>(null);
  const [drop, setDrop] = useState<T | null>(null);
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data) return <Wait />;
  const line = (r: T) => (
    <div className="flex items-center gap-3">
      <button type="button" className="min-w-0 flex-1 py-1 text-left" onClick={() => setEditing(r)}>{row(r)}</button>
      {toggle && <Switch on={!!r[toggle]} label={`Show ${name(r)}`} disabled={busy} onChange={(on) => act(() => patch(`admin/${path}/${r.id}/`, { [toggle]: on }))} />}
      <button type="button" className="icon-btn" onClick={() => setDrop(r)} aria-label={`Delete ${name(r)}`}><Trash2 size={16} /></button>
    </div>
  );
  const list = (rows: T[]) => !rows.length ? <Nothing>{empty}</Nothing> : sortable
    ? <SortList label={title} items={rows} keyOf={(r) => r.id} render={line} onSort={(next) => act(() => post(`admin/${path}/reorder/`, { ids: next.map((r) => r.id) }), "Order saved")} />
    : <ul className="divide-y divide-ink/8">{rows.map((r) => <li key={r.id} className="px-5 py-2.5">{line(r)}</li>)}</ul>;
  return (
    <>
      <Head title={title} note={note}><button type="button" className="btn" onClick={() => setEditing(blank as unknown as Partial<T>)}>Add {one}</button></Head>
      {group ? <div className="grid gap-5 xl:grid-cols-2">{group.titles.map(([key, label]) => <section key={key} className="adm-panel"><h2 className="adm-title px-5 pt-4 pb-2">{label}</h2>{list(data.filter((r) => group.of(r) === key))}</section>)}</div> : <div className="adm-panel">{list(data)}</div>}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? name(editing as T) : `New ${one}`} width="42rem">
        {editing && <Editor start={editing} fields={fields} save={async (v) => { await (editing.id ? patch(`admin/${path}/${editing.id}/`, body(v)) : post(`admin/${path}/`, body(v))); await act(async () => {}, "Saved"); setEditing(null); }} />}
      </Dialog>
      <Confirm ask={drop ? `Delete ${name(drop)}?` : null} busy={busy} onClose={() => setDrop(null)} onYes={async () => { await act(() => remove(`admin/${path}/${drop!.id}/`), "Deleted"); setDrop(null); }}>{warn}</Confirm>
    </>
  );
}
function Editor({ start, fields, save }: { start: any; fields: (form: Form<any>) => ReactNode; save: (values: any) => Promise<void> }) {
  const form = useForm<any>(start, save);
  return <form onSubmit={form.submit} className="grid gap-5 p-6 sm:grid-cols-2">{form.message && <p role="alert" className="notice notice-bad sm:col-span-2">{form.message}</p>}{fields(form)}<div className="sm:col-span-2"><button className="btn" disabled={form.busy}>{form.busy ? "Saving" : "Save"}</button></div></form>;
}
const Thumb = ({ image }: { image: Image | null }) => <Picture image={image} alt="" sizes="48px" className="h-12 w-12 flex-none object-cover" />;
const pictureId = (v: any) => ({ ...v, image: v.image?.id ?? null });

export const Categories = () => <Crud<CategoryRow> title="Categories" one="category" path="categories" sortable toggle="is_active" empty="No categories yet." warn="A category can only be deleted when it holds no products."
  blank={{ name: "", slug: "", description: "", image: null, is_active: true, seo_title: "", seo_description: "", product_count: 0 }} name={(c) => c.name} body={pictureId}
  row={(c) => <span className="flex items-center gap-3"><Thumb image={c.image} /><span><strong className="adm-main-link">{c.name}</strong><span className="muted block text-sm">{c.product_count} {c.product_count === 1 ? "product" : "products"}</span></span></span>}
  fields={(f) => <><Input label="Name" required maxLength={80} {...f.bind("name")} /><Input label="Web address" optional help="Made from the name when empty." {...f.bind("slug")} /><Area label="Description" wrap="sm:col-span-2" {...f.bind("description")} /><ImageField label="Picture" wrap="sm:col-span-2" value={f.values.image} onChange={(i) => f.set("image", i)} error={f.errors.image} /><Input label="Page title for search" maxLength={70} {...f.bind("seo_title")} /><Input label="Page description for search" maxLength={170} {...f.bind("seo_description")} /></>} />;

export type AddonGroupRow = { id: number; name: string; help_text: string; min_select: number; max_select: number; is_active: boolean; addons: { id?: number | null; name: string; price: string; is_available: boolean }[]; product_count: number };
export function Addons() {
  const money = useMoney();
  const { restaurant } = useSite();
  return <Crud<AddonGroupRow> title="Add-ons" note="Groups of choices, such as a meal upgrade or extra toppings. Attach them to a dish on its own page." one="group" path="addon-groups" sortable toggle="is_active" empty="No add-on groups yet."
    blank={{ name: "", help_text: "", min_select: 0, max_select: 1, is_active: true, addons: [{ name: "", price: "0", is_available: true }], product_count: 0 }} name={(g) => g.name}
    row={(g) => <><strong className="adm-main-link">{g.name}</strong><span className="muted block text-sm">{g.addons.map((a) => (Number(a.price) ? `${a.name} ${money(a.price)}` : a.name)).join(", ")}. Used by {g.product_count} {g.product_count === 1 ? "product" : "products"}</span></>}
    fields={(f) => { const rows: AddonGroupRow["addons"] = f.values.addons; const set = (n: number, change: object) => f.set("addons", rows.map((a, i) => (i === n ? { ...a, ...change } : a))); return <>
      <Input label="Name" required maxLength={80} {...f.bind("name")} /><Input label="Hint" optional maxLength={160} {...f.bind("help_text")} />
      <Input label="Customers must choose at least" type="number" min={0} max={20} help="0 makes it optional." {...f.bind("min_select")} /><Input label="And at most" type="number" min={1} max={20} {...f.bind("max_select")} />
      <fieldset className="sm:col-span-2"><legend className="field-label mb-2">Options</legend>{f.errors.addons && <p className="field-error mb-2">{f.errors.addons}</p>}
        <div className="grid gap-2">{rows.map((a, n) => <div key={n} className="flex items-center gap-2"><input className="input flex-1" aria-label={`Option ${n + 1} name`} placeholder="Name" required value={a.name} onChange={(e) => set(n, { name: e.target.value })} /><input className="input !w-28" aria-label={`Option ${n + 1} price in ${restaurant.currency_symbol}`} type="number" min={0} step={restaurant.currency_decimals ? 0.01 : 1} required value={a.price} onChange={(e) => set(n, { price: e.target.value })} /><Switch on={a.is_available} label={`${a.name || "Option"} available`} onChange={(on) => set(n, { is_available: on })} /><button type="button" className="icon-btn" aria-label={`Remove option ${n + 1}`} onClick={() => f.set("addons", rows.filter((_, i) => i !== n))}><Trash2 size={16} /></button></div>)}</div>
        <button type="button" className="btn btn-line mt-3" onClick={() => f.set("addons", [...rows, { name: "", price: "0", is_available: true }])}>Add an option</button></fieldset>
    </>; }} />;
}

const When = ({ f, from, to }: { f: Form<any>; from: string; to: string }) => <><Input label="Starts" optional type="datetime-local" value={toLocal(f.values[from])} error={f.errors[from]} onChange={(e) => f.set(from, fromLocal(e.target.value))} /><Input label="Ends" optional type="datetime-local" value={toLocal(f.values[to])} error={f.errors[to]} onChange={(e) => f.set(to, fromLocal(e.target.value))} /></>;
const Span = ({ from, to }: { from: string | null; to: string | null }) => { const now = Date.now(); return from && Date.parse(from) > now ? <Badge tone="warn">Starts {showDate(from)}</Badge> : to && Date.parse(to) <= now ? <Badge tone="quiet">Ended {showDate(to)}</Badge> : <Badge tone="good">{to ? `Until ${showDate(to)}` : "Running"}</Badge>; };

type CouponRow = { id: number; code: string; description: string; kind: "percent" | "fixed"; value: string; minimum_order: string; starts_at: string | null; expires_at: string | null; usage_limit: number | null; used_count: number; is_active: boolean; products: number[]; categories: number[]; problem: string };
const coupons = { queryKey: ["admin", "coupons"], queryFn: () => api<CouponRow[]>("admin/coupons/") };
function Picks({ label, options, value, onChange }: { label: string; options: { id: number; name: string }[]; value: number[]; onChange: (ids: number[]) => void }) {
  return <fieldset className="min-w-0"><legend className="field-label mb-1.5">{label}</legend><div className="max-h-44 overflow-y-auto rounded-control border border-ink/20 px-3 py-1.5">{options.map((o) => <label key={o.id} className="flex items-center gap-2.5 py-1"><input type="checkbox" className="check" checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />{o.name}</label>)}</div></fieldset>;
}
export function Coupons() {
  const money = useMoney();
  const { data: categories = [] } = useQuery(adminCategories);
  const { data: products } = useQuery({ queryKey: ["admin", "products", "names"], queryFn: () => api<Page<ProductRow>>("admin/products/?page_size=100") });
  return <Crud<CouponRow> title="Coupons" one="coupon" path="coupons" toggle="is_active" empty="No coupons yet." warn="Past orders keep the discount they were given."
    blank={{ code: "", description: "", kind: "percent", value: "", minimum_order: "0", starts_at: null, expires_at: null, usage_limit: null, used_count: 0, is_active: true, products: [], categories: [], problem: "" }} name={(c) => c.code}
    body={({ problem: _p, used_count: _u, ...v }) => ({ ...v, usage_limit: orNull(v.usage_limit), minimum_order: v.minimum_order || 0 })}
    row={(c) => <span className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><span><strong className="adm-main-link">{c.code}</strong><span className="muted block text-sm">{c.kind === "percent" ? `${Number(c.value)}%` : money(c.value)} off{Number(c.minimum_order) > 0 && `, orders from ${money(c.minimum_order)}`}{(c.products.length > 0 || c.categories.length > 0) && ", selected dishes"}</span></span><span className="sm:text-right"><Badge tone={c.problem ? "quiet" : "good"}>{c.problem || "Works now"}</Badge><span className="muted block text-sm">Used {c.used_count}{c.usage_limit !== null && ` of ${c.usage_limit}`}</span></span></span>}
    fields={(f) => <><Input label="Code" required maxLength={30} {...f.bind("code")} onChange={(e) => f.set("code", e.target.value.toUpperCase())} /><Input label="Your own note" optional maxLength={160} {...f.bind("description")} /><Select label="Discount" {...f.bind("kind")}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></Select><Input label={f.values.kind === "percent" ? "Percent off" : "Amount off"} type="number" min={0} step="any" required {...f.bind("value")} /><Input label="Smallest order" type="number" min={0} {...f.bind("minimum_order")} /><Input label="How often it can be used" type="number" min={1} help="Empty means no limit." {...f.bind("usage_limit")} /><When f={f} from="starts_at" to="expires_at" />
      <p className="field-help sm:col-span-2">Leave both lists empty to discount the whole basket.</p><Picks label="Only these categories" options={categories} value={f.values.categories} onChange={(ids) => f.set("categories", ids)} /><Picks label="Only these products" options={products?.results ?? []} value={f.values.products} onChange={(ids) => f.set("products", ids)} /></>} />;
}

type PromotionRow = { id: number; title: string; text: string; image: Image | null; coupon: number | null; button_label: string; link: string; is_active: boolean; starts_at: string | null; ends_at: string | null };
const linkHelp = "A page like /menu, or a full https:// address.";
export function Promotions() {
  const { data: codes = [] } = useQuery(coupons);
  return <Crud<PromotionRow> title="Promotions" note="Offers shown in the Offers section of the homepage. Link a coupon and customers can copy its code." one="promotion" path="promotions" sortable toggle="is_active" empty="No promotions. The homepage hides its Offers section until there is one."
    blank={{ title: "", text: "", image: null, coupon: null, button_label: "", link: "/menu", is_active: true, starts_at: null, ends_at: null }} name={(p) => p.title} body={(v) => ({ ...pictureId(v), coupon: orNull(v.coupon) })}
    row={(p) => <span className="flex flex-wrap items-center gap-x-3 gap-y-1"><Thumb image={p.image} /><span className="min-w-32 flex-1"><strong className="adm-main-link">{p.title}</strong><span className="muted block text-sm">{codes.find((c) => c.id === p.coupon)?.code}</span></span><Span from={p.starts_at} to={p.ends_at} /></span>}
    fields={(f) => <><Input label="Title" required maxLength={100} wrap="sm:col-span-2" {...f.bind("title")} /><Area label="Text" wrap="sm:col-span-2" {...f.bind("text")} /><Select label="Coupon" {...f.bind("coupon")}><option value="">None</option>{codes.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</Select><ImageField label="Picture" value={f.values.image} onChange={(i) => f.set("image", i)} /><Input label="Button" optional maxLength={30} {...f.bind("button_label")} /><Input label="Button goes to" help={linkHelp} {...f.bind("link")} /><When f={f} from="starts_at" to="ends_at" /></>} />;
}
type BannerRow = PromotionRow & { placement: "announcement" | "home" | "menu" };
const PLACES: [string, string][] = [["announcement", "Strip above the navigation"], ["home", "Homepage, wide picture"], ["menu", "Top of the menu page"]];
export const Banners = () => <Crud<BannerRow> title="Banners" one="banner" path="banners" toggle="is_active" empty="Nothing here." group={{ of: (b) => b.placement, titles: PLACES }}
  blank={{ placement: "announcement", title: "", text: "", image: null, coupon: null, button_label: "", link: "", is_active: true, starts_at: null, ends_at: null }} name={(b) => b.title} body={({ coupon: _c, ...v }) => pictureId(v)}
  row={(b) => <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{b.image && <Thumb image={b.image} />}<span className="min-w-32 flex-1"><strong className="adm-main-link">{b.title}</strong><span className="muted block text-sm">{b.text}</span></span><Span from={b.starts_at} to={b.ends_at} /></span>}
  fields={(f) => <><Select label="Where" wrap="sm:col-span-2" {...f.bind("placement")}>{PLACES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select><Input label="Title" required maxLength={100} {...f.bind("title")} /><Input label="Text" optional maxLength={200} {...f.bind("text")} />{f.values.placement !== "announcement" && <ImageField label="Picture" wrap="sm:col-span-2" value={f.values.image} onChange={(i) => f.set("image", i)} />}<Input label="Button" optional maxLength={30} {...f.bind("button_label")} /><Input label="Button goes to" optional help={linkHelp} {...f.bind("link")} /><When f={f} from="starts_at" to="ends_at" /></>} />;

type LinkRow = { id: number; location: "header" | "footer"; label: string; url: string; is_visible: boolean };
export const Navigation = () => <Crud<LinkRow> title="Links" note="The menus at the top and bottom of every page." one="link" path="nav-links" sortable toggle="is_visible" empty="No links here." group={{ of: (l) => l.location, titles: [["header", "Top of the page"], ["footer", "Bottom of the page"]] }}
  blank={{ location: "header", label: "", url: "", is_visible: true }} name={(l) => l.label} row={(l) => <><strong className="adm-main-link">{l.label}</strong><span className="muted block text-sm break-all">{l.url}</span></>}
  fields={(f) => <><Input label="Text" required maxLength={40} {...f.bind("label")} /><Input label="Goes to" required help={linkHelp} {...f.bind("url")} /><Select label="Where" {...f.bind("location")}><option value="header">Top of the page</option><option value="footer">Bottom of the page</option></Select></>} />;

export function Subscribers() {
  const [page, setPage] = useState(1);
  const { act, busy } = useAct();
  const [drop, setDrop] = useState<{ id: number; email: string } | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "subscribers", page], queryFn: () => api<Page<{ id: number; email: string; created_at: string }>>(`admin/subscribers/?page=${page}`), placeholderData: keepPreviousData });
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data) return <Wait />;
  return (
    <>
      <Head title="Subscribers" note="People who left their email on the homepage.">{data.count > 0 && <a className="btn btn-line" href={apiUrl("admin/subscribers/export/")} download><Download size={16} />Download CSV</a>}</Head>
      <div className="adm-panel">{!data.count ? <Nothing>Nobody has signed up yet.</Nothing> : <table className="adm-table"><thead><tr><th>Email</th><th>Joined</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{data.results.map((s) => <tr key={s.id}><td data-lead className="font-medium">{s.email}</td><td data-label="Joined">{showDate(s.created_at)}</td><td className="adm-num"><button type="button" className="icon-btn" aria-label={`Delete ${s.email}`} onClick={() => setDrop(s)}><Trash2 size={16} /></button></td></tr>)}</tbody></table>}<Pager page={data} set={setPage} /></div>
      <Confirm ask={drop ? `Remove ${drop.email}?` : null} yes="Remove" busy={busy} onClose={() => setDrop(null)} onYes={async () => { await act(() => remove(`admin/subscribers/${drop!.id}/`), "Removed"); setDrop(null); }} />
    </>
  );
}
