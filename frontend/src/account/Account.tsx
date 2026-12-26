import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router";
import { Dialog } from "@/components/Dialog";
import { Area, Check, Input } from "@/components/Form";
import { StarInput, Stars } from "@/components/Stars";
import { Empty, Failed } from "@/components/States";
import { api, messageOf, patch, post, remove, setCsrf } from "@/lib/api";
import { money, showDate, STATUS_LABEL } from "@/lib/format";
import { sessionQuery, useSessionChange, useSite, useUser } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { Address, OrderRow, Page, Session, User } from "@/lib/types";
import NotFound from "@/pages/NotFound";
import { useForm } from "./useForm";

const TABS = [["", "Orders"], ["addresses", "Addresses"], ["reviews", "Reviews"], ["details", "Your details"]];

export default function Account() {
  const user = useUser()!;
  const { site } = useSite();
  const change = useSessionChange();
  const go = useNavigate();
  usePageMeta(`Your account | ${site.site_name}`);
  const leave = async () => { const session = await post<Session>("auth/logout/"); go("/", { replace: true }); await change(session); };
  return (
    <div className="wrap min-h-screen pt-[calc(var(--head)+3rem)] pb-[var(--section)]">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <h1 className="display display-xl">Hello, {user.name.split(" ")[0]}</h1>
        <div className="flex gap-2">{user.role !== "customer" && <Link to="/admin" className="btn btn-ink btn-sm">Dashboard</Link>}<button type="button" className="btn btn-line btn-sm" onClick={leave}>Sign out</button></div>
      </div>
      <nav aria-label="Account" className="mt-10 flex gap-7 overflow-x-auto border-b rule [scrollbar-width:none]">
        {TABS.map(([path, label]) => <NavLink key={path} to={`/account${path && `/${path}`}`} end className={({ isActive }) => `-mb-px flex-none border-b-4 py-3.5 font-bold ${isActive ? "border-tomato" : "border-transparent opacity-65 hover:opacity-100"}`}>{label}</NavLink>)}
      </nav>
      <div className="pt-10">
        <Routes><Route index element={<Orders />} /><Route path="addresses" element={<Addresses />} /><Route path="reviews" element={<MyReviews />} /><Route path="details" element={<Details />} /><Route path="*" element={<NotFound />} /></Routes>
      </div>
    </div>
  );
}

function Orders() {
  const [page, setPage] = useState(1);
  const { data, error, refetch } = useQuery({ queryKey: ["my-orders", page], queryFn: () => api<Page<OrderRow>>(`orders/mine/?page=${page}&page_size=12`), placeholderData: (p) => p });
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <div className="skeleton h-40" />;
  if (!data.count) return <Empty title="No orders yet."><Link to="/menu" className="btn">Open the menu</Link></Empty>;
  return (
    <>
      <ul className="divide-y divide-ink/14 border-b rule">
        {data.results.map((o) => (
          <li key={o.number}><Link to={`/order/${o.token}`} className="grid gap-x-6 gap-y-1 py-5 hover:bg-cream-2/60 sm:grid-cols-[9rem_1fr_9rem_8rem] sm:items-center">
            <span className="figure text-lg">{o.number}</span><span className="truncate">{o.summary}<span className="muted block text-[0.9375rem]">{showDate(o.created_at)}</span></span>
            <span className="font-semibold">{STATUS_LABEL[o.status]}</span><span className="figure text-lg sm:text-right">{money(o.total, o)}</span>
          </Link></li>
        ))}
      </ul>
      {data.pages > 1 && <div className="mt-6 flex items-center gap-4"><button className="btn btn-line btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</button><span className="figure">{page} of {data.pages}</span><button className="btn btn-line btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older</button></div>}
    </>
  );
}

const BLANK = { label: "Home", line: "", city: "", instructions: "", is_default: false };
function Addresses() {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["addresses"], queryFn: () => api<Address[]>("auth/addresses/") });
  const [editing, setEditing] = useState<(Partial<Address> & typeof BLANK) | null>(null);
  const again = () => client.invalidateQueries({ queryKey: ["addresses"] });
  const drop = useMutation({ mutationFn: (id: number) => remove(`auth/addresses/${id}/`), onSuccess: again });
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <div className="skeleton h-40" />;
  return (
    <>
      {drop.isError && <p className="notice notice-bad mb-5" role="alert">{messageOf(drop.error)}</p>}
      {!data.length ? <Empty title="No saved addresses." /> : (
        <ul className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((a) => (
            <li key={a.id} className="grid content-between gap-5 bg-paper p-6">
              <div><p className="text-lg font-bold">{a.label}{a.is_default && <span className="muted font-normal">, used first</span>}</p><p className="mt-1">{a.line}<br />{a.city}</p>{a.instructions && <p className="muted mt-1">{a.instructions}</p>}</div>
              <div className="flex gap-5"><button type="button" className="link py-2 font-semibold" onClick={() => setEditing(a)}>Edit</button><button type="button" className="link py-2" disabled={drop.isPending} onClick={() => drop.mutate(a.id)}>Remove</button></div>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn" onClick={() => setEditing(BLANK)}>Add an address</button>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Edit address" : "New address"}>{editing && <AddressForm start={editing} done={() => { setEditing(null); again(); }} />}</Dialog>
    </>
  );
}
function AddressForm({ start, done }: { start: Partial<Address> & typeof BLANK; done: () => void }) {
  const form = useForm(start, async (v) => { await (start.id ? patch(`auth/addresses/${start.id}/`, v) : post("auth/addresses/", v)); done(); });
  return (
    <form onSubmit={form.submit} className="grid gap-5 p-6">
      {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
      <Input label="Name" required maxLength={40} help="Home, Work, Mum's place" {...form.bind("label")} />
      <Input label="Address" autoComplete="street-address" required maxLength={240} {...form.bind("line")} />
      <Input label="City" autoComplete="address-level2" required maxLength={80} {...form.bind("city")} />
      <Input label="Delivery instructions" optional maxLength={240} {...form.bind("instructions")} />
      <Check label="Use this one first" checked={form.values.is_default} onChange={(e) => form.set("is_default", e.target.checked)} />
      <button className="btn" disabled={form.busy}>Save address</button>
    </form>
  );
}

type Mine = { reviews: { id: number; product_name: string; rating: number; body: string; status: string; created_at: string }[]; to_review: { id: number; name: string; slug: string }[] };
const REVIEW_STATE: Record<string, string> = { pending: "Waiting to be read by our team", approved: "Published", rejected: "Not published" };
function MyReviews() {
  const client = useQueryClient();
  const { data, error, refetch } = useQuery({ queryKey: ["my-reviews"], queryFn: () => api<Mine>("reviews/mine/") });
  const [target, setTarget] = useState<Mine["to_review"][number] | null>(null);
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <div className="skeleton h-40" />;
  return (
    <div className="grid gap-12">
      {data.to_review.length > 0 && <section><h2 className="display display-sm mb-4">Tell us about</h2><ul className="flex flex-wrap gap-3">{data.to_review.map((p) => <li key={p.id}><button type="button" className="btn btn-line" onClick={() => setTarget(p)}>{p.name}</button></li>)}</ul></section>}
      {data.reviews.length > 0 ? <ul className="grid gap-8 md:grid-cols-2">{data.reviews.map((r) => <li key={r.id}><p className="font-bold">{r.product_name}</p><Stars value={r.rating} /><p className="mt-2">{r.body}</p><p className="muted mt-1 text-[0.9375rem]">{REVIEW_STATE[r.status]}</p></li>)}</ul>
        : !data.to_review.length && <Empty title="You can review a dish once your order is completed." />}
      <Dialog open={!!target} onClose={() => setTarget(null)} title={target ? `Your review: ${target.name}` : ""}>{target && <ReviewForm product={target.id} done={() => { setTarget(null); client.invalidateQueries({ queryKey: ["my-reviews"] }); }} />}</Dialog>
    </div>
  );
}
function ReviewForm({ product, done }: { product: number; done: () => void }) {
  const form = useForm({ rating: 0, body: "" }, async (v) => { if (!v.rating) throw new Error("Choose a rating first."); await post("reviews/mine/", { product_id: product, ...v }); done(); });
  return (
    <form onSubmit={form.submit} className="grid gap-5 p-6">
      {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
      <StarInput value={form.values.rating} onChange={(n) => form.set("rating", n)} />
      <Area label="Your review" required minLength={10} maxLength={1200} {...form.bind("body")} />
      <button className="btn" disabled={form.busy}>Send review</button>
    </form>
  );
}

function Details() {
  const user = useUser()!;
  const client = useQueryClient();
  const profile = useForm({ name: user.name, phone: user.phone, marketing_opt_in: user.marketing_opt_in }, async (v) => {
    const next = await patch<User>("auth/profile/", v);
    client.setQueryData(sessionQuery.queryKey, (s) => s && { ...s, user: next });
  });
  const password = useForm({ current_password: "", password: "" }, async (v) => { const r = await post<{ csrf: string }>("auth/password/", v); setCsrf(r.csrf); password.setValues({ current_password: "", password: "" }); });
  return (
    <div className="grid gap-14 lg:grid-cols-2 lg:gap-24">
      <form onSubmit={profile.submit} className="grid content-start gap-5">
        <h2 className="display display-sm">Your details</h2>
        {profile.message && <p role="alert" className="notice notice-bad">{profile.message}</p>}
        <Input label="Email" value={user.email} disabled readOnly className="opacity-70" />
        <Input label="Name" autoComplete="name" required maxLength={120} {...profile.bind("name")} />
        <Input label="Phone" type="tel" autoComplete="tel" optional {...profile.bind("phone")} />
        <Check label="Email me about new dishes and offers" checked={profile.values.marketing_opt_in} onChange={(e) => profile.set("marketing_opt_in", e.target.checked)} />
        <div className="flex items-center gap-4"><button className="btn" disabled={profile.busy}>Save details</button>{profile.saved && <span role="status" className="font-semibold text-herb">Saved</span>}</div>
      </form>
      <form onSubmit={password.submit} className="grid content-start gap-5">
        <h2 className="display display-sm">Change password</h2>
        {password.message && <p role="alert" className="notice notice-bad">{password.message}</p>}
        <Input label="Current password" type="password" autoComplete="current-password" required {...password.bind("current_password")} />
        <Input label="New password" type="password" autoComplete="new-password" required minLength={8} {...password.bind("password")} />
        <div className="flex items-center gap-4"><button className="btn" disabled={password.busy}>Change password</button>{password.saved && <span role="status" className="font-semibold text-herb">Password changed</span>}</div>
      </form>
    </div>
  );
}
