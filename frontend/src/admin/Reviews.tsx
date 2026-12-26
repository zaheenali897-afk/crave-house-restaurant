import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "@/account/useForm";
import { Dialog } from "@/components/Dialog";
import { Area, Input, Select } from "@/components/Form";
import { StarInput, Stars } from "@/components/Stars";
import { api, patch, post, remove } from "@/lib/api";
import { showDate } from "@/lib/format";
import type { Page } from "@/lib/types";
import { useFilters } from "./Orders";
import type { ProductRow } from "./Products";
import { Badge, Confirm, Head, Nothing, orNull, Pager, Problem, Switch, useAct, Wait } from "./ui";

type Row = { id: number; product: number | null; product_name: string; name: string; rating: number; body: string; status: "pending" | "approved" | "rejected"; is_featured: boolean; is_verified: boolean; from_customer: boolean; created_at: string };
const BLANK = { product: null, name: "", rating: 5, body: "", status: "approved", is_featured: false };

export default function Reviews() {
  const { params, set, get } = useFilters();
  const { act, busy } = useAct();
  const [editing, setEditing] = useState<any>(null);
  const [drop, setDrop] = useState<Row | null>(null);
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "reviews", params.toString()], queryFn: () => api<Page<Row>>(`admin/reviews/?${params}`), placeholderData: keepPreviousData });
  const change = (r: Row, body: object, done: string) => act(() => patch(`admin/reviews/${r.id}/`, body), done);
  return (
    <>
      <Head title="Reviews" note="Customers can review a dish after their order is completed. Nothing is public until you approve it."><button type="button" className="btn btn-line" onClick={() => setEditing(BLANK)}>Add a review</button></Head>
      <div className="adm-tabs mb-4" role="group" aria-label="Status">{[["", "All"], ["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([v, l]) => <button key={v} type="button" aria-pressed={get("status") === v} onClick={() => set("status", v)}>{l}</button>)}</div>
      {error && !data ? <Problem error={error} retry={refetch} /> : !data ? <Wait /> : (
        <div className="adm-panel">
          {!data.count && <Nothing>No reviews here.</Nothing>}
          <ul className="divide-y divide-ink/8">{data.results.map((r) => (
            <li key={r.id} className="grid gap-4 px-5 py-5 lg:grid-cols-[1fr_auto]">
              <div><div className="flex flex-wrap items-center gap-x-4 gap-y-1"><Stars value={r.rating} size={16} /><Badge tone={r.status}>{{ pending: "Waiting", approved: "Approved", rejected: "Rejected" }[r.status]}</Badge></div><p className="mt-2 max-w-3xl">{r.body}</p><p className="muted mt-1.5 text-sm">{r.name}{r.product_name && `, on ${r.product_name}`}, {showDate(r.created_at)}. {r.is_verified ? "Verified order" : r.from_customer ? "Customer" : "Added by your team"}</p></div>
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                {r.status === "approved" && <label className="mr-2 flex items-center gap-2">On the homepage<Switch on={r.is_featured} label="Show on the homepage" disabled={busy} onChange={(on) => change(r, { is_featured: on }, on ? "Shown on the homepage" : "Taken off the homepage")} /></label>}
                {r.status !== "approved" && <button type="button" className="btn" disabled={busy} onClick={() => change(r, { status: "approved" }, "Review approved")}>Approve</button>}
                {r.status !== "rejected" && <button type="button" className="btn btn-line" disabled={busy} onClick={() => change(r, { status: "rejected", is_featured: false }, "Review rejected")}>Reject</button>}
                <button type="button" className="btn btn-line" onClick={() => setEditing(r)}>Edit</button><button type="button" className="btn btn-line" onClick={() => setDrop(r)}>Delete</button>
              </div>
            </li>
          ))}</ul>
          <Pager page={data} set={(n) => set("page", String(n))} />
        </div>
      )}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit review" : "Add a review"}>{editing && <Editor start={editing} done={() => setEditing(null)} />}</Dialog>
      <Confirm ask={drop ? "Delete this review?" : null} busy={busy} onClose={() => setDrop(null)} onYes={async () => { if (await act(() => remove(`admin/reviews/${drop!.id}/`), "Review deleted")) setDrop(null); }} />
    </>
  );
}
function Editor({ start, done }: { start: any; done: () => void }) {
  const { act } = useAct();
  const { data: products } = useQuery({ queryKey: ["admin", "products", "names"], queryFn: () => api<Page<ProductRow>>("admin/products/?page_size=100") });
  const form = useForm<any>(start, async (v) => { const body = { product: orNull(v.product), name: v.name, rating: v.rating, body: v.body, status: v.status, is_featured: v.is_featured }; await (start.id ? patch(`admin/reviews/${start.id}/`, body) : post("admin/reviews/", body)); await act(async () => {}, "Review saved"); done(); });
  return (
    <form onSubmit={form.submit} className="grid gap-5 p-6">
      {!start.id && <p className="notice notice-warn">Only add words a real customer gave you, for example on paper or by message. It is never shown as a verified order.</p>}
      {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
      <StarInput value={form.values.rating} onChange={(n) => form.set("rating", n)} /><Input label="Customer's name" required maxLength={80} {...form.bind("name")} /><Select label="Dish" {...form.bind("product")}><option value="">The restaurant in general</option>{products?.results.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><Area label="Review" required maxLength={1200} {...form.bind("body")} />
      <button className="btn justify-self-start" disabled={form.busy}>Save</button>
    </form>
  );
}
