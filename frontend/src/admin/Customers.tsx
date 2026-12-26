import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Area } from "@/components/Form";
import { api, patch } from "@/lib/api";
import { showDate } from "@/lib/format";
import { useMoney } from "@/lib/queries";
import type { Address, Page } from "@/lib/types";
import { OrderTable, type AdminOrderRow } from "./Dashboard";
import { useFilters } from "./Orders";
import { Badge, Confirm, Head, Nothing, Pager, Panel, Problem, useAct, Wait } from "./ui";

type Row = { id: number; name: string; email: string; phone: string; is_active: boolean; created_at: string; last_login: string | null; order_count: number; spent: string | null };

export default function Customers() {
  const { params, set, get } = useFilters();
  const money = useMoney();
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "customers", params.toString()], queryFn: () => api<Page<Row>>(`admin/customers/?${params}`), placeholderData: keepPreviousData });
  return (
    <>
      <Head title="Customers" note="People with an account. Guests appear on their orders." />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_12rem]"><input type="search" className="input" placeholder="Name, email or phone" aria-label="Search customers" defaultValue={get("q")} onChange={(e) => set("q", e.target.value)} /><select className="input" aria-label="State" value={get("state")} onChange={(e) => set("state", e.target.value)}><option value="">Everyone</option><option value="active">Active</option><option value="blocked">Blocked</option></select></div>
      {error && !data ? <Problem error={error} retry={refetch} /> : !data ? <Wait /> : <div className="adm-panel overflow-x-auto">{!data.count ? <Nothing>{params.size ? "Nobody matches this." : "No customers yet."}</Nothing> : <table className="adm-table"><thead><tr><th>Name</th><th>Phone</th><th className="adm-num">Orders</th><th className="adm-num">Spent</th><th>Joined</th><th>State</th></tr></thead><tbody>{data.results.map((c) => <tr key={c.id}><td data-lead><span><Link to={`/admin/customers/${c.id}`} className="adm-main-link">{c.name}</Link><span className="muted block text-sm break-all">{c.email}</span></span></td><td data-label="Phone">{c.phone || <span className="muted">None</span>}</td><td data-label="Orders" className="adm-num">{c.order_count}</td><td data-label="Spent" className="adm-num font-semibold">{money(c.spent ?? 0)}</td><td data-label="Joined">{showDate(c.created_at)}</td><td data-label="State"><Badge tone={c.is_active ? "good" : "bad"}>{c.is_active ? "Active" : "Blocked"}</Badge></td></tr>)}</tbody></table>}<Pager page={data} set={(n) => set("page", String(n))} /></div>}
    </>
  );
}

type Full = Row & { addresses: Address[]; internal_note: string; marketing_opt_in: boolean; orders: AdminOrderRow[] };
export function Customer() {
  const { id } = useParams();
  const { act, busy } = useAct();
  const money = useMoney();
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState(false);
  const { data: c, error, refetch } = useQuery({ queryKey: ["admin", "customer", id], queryFn: () => api<Full>(`admin/customers/${id}/`), refetchOnWindowFocus: false });
  useEffect(() => { if (c) setNote(c.internal_note); }, [c?.internal_note]);
  if (error && !c) return <Problem error={error} retry={refetch} />;
  if (!c) return <Wait />;
  const save = (body: object, done: string) => act(() => patch(`admin/customers/${c.id}/`, body), done);
  return (
    <>
      <Head title={c.name} back={{ to: "/admin/customers", label: "Customers" }} note={`Joined ${showDate(c.created_at)}`}>{c.is_active ? <button type="button" className="btn btn-line" onClick={() => setAsk(true)}>Block account</button> : <button type="button" className="btn" disabled={busy} onClick={() => save({ is_active: true }, "Account unblocked")}>Unblock account</button>}</Head>
      {!c.is_active && <p className="notice notice-bad mb-5">This account is blocked and cannot sign in.</p>}
      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <Panel title={`Orders (${c.order_count})`} className="overflow-x-auto">{c.orders.length ? <OrderTable rows={c.orders} /> : <Nothing>No orders yet.</Nothing>}</Panel>
        <div className="grid content-start gap-5">
          <Panel title="Contact"><div className="grid gap-1 px-5 pt-1 pb-5"><a className="link break-all" href={`mailto:${c.email}`}>{c.email}</a>{c.phone && <a className="link" href={`tel:${c.phone}`}>{c.phone}</a>}<p className="mt-2">Spent <strong className="tabular-nums">{money(c.spent ?? 0)}</strong></p><p className="muted">{c.marketing_opt_in ? "Agreed to marketing emails" : "Has not agreed to marketing emails"}</p>{c.addresses.map((a) => <p key={a.id} className="mt-2 border-t border-ink/8 pt-2"><strong className="font-semibold">{a.label}</strong><br />{a.line}, {a.city}</p>)}</div></Panel>
          <Panel title="Note for the team"><div className="grid gap-3 px-5 pt-1 pb-5"><Area label="The customer never sees this" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /><button type="button" className="btn btn-ink justify-self-start" disabled={busy || note === c.internal_note} onClick={() => save({ internal_note: note }, "Note saved")}>Save note</button></div></Panel>
        </div>
      </div>
      <Confirm ask={ask ? `Block ${c.name}?` : null} yes="Block account" busy={busy} onClose={() => setAsk(false)} onYes={async () => { if (await save({ is_active: false }, "Account blocked")) setAsk(false); }}>They are signed out and cannot sign in until you unblock them. Their orders stay.</Confirm>
    </>
  );
}
