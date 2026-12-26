import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Area } from "@/components/Form";
import { Totals } from "@/components/Totals";
import { api, post } from "@/lib/api";
import { money, showDateTime, STATUS_LABEL } from "@/lib/format";
import { useUser } from "@/lib/queries";
import type { Order, OrderStatus } from "@/lib/types";
import { Badge, Confirm, Head, Panel, Problem, useAct, Wait } from "./ui";

type Full = Order & { id: number; customer_id: number | null; next_statuses: OrderStatus[]; waiting_for_payment: boolean; events: { id: number; kind: string; status: string; message: string; at: string; actor: string }[]; payments: { id: number; provider: string; status: string; amount: string; transaction_id: string; at: string }[] };
const DO: Partial<Record<OrderStatus, string>> = { confirmed: "Confirm order", preparing: "Start preparing", ready: "Mark ready", out_for_delivery: "Send out for delivery", completed: "Mark completed" };

export default function OrderDetail() {
  const { id } = useParams();
  const manager = useUser()!.role !== "kitchen";
  const { act, busy } = useAct();
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<"cancel" | "refund" | "cash" | "finish" | null>(null);
  const [reason, setReason] = useState("");
  const { data: o, error, refetch } = useQuery({ queryKey: ["admin", "order", id], queryFn: () => api<Full>(`admin/orders/${id}/`), refetchInterval: 20_000 });
  if (error && !o) return <Problem error={error} retry={refetch} />;
  if (!o) return <Wait />;
  const go = (path: string, body: object, done: string) => act(() => post(`admin/orders/${o.id}/${path}/`, body), done);
  const forward = o.next_statuses.filter((s) => s !== "cancelled");
  const cashDue = o.payment_method === "cash" && o.payment_status === "unpaid" && o.status !== "cancelled";
  return (
    <>
      <Head title={o.number} back={{ to: "/admin/orders", label: "Orders" }} note={showDateTime(o.created_at)}>
        <button type="button" className="btn btn-line" onClick={() => window.print()}><Printer size={16} />Print</button>
        {o.next_statuses.includes("cancelled") && <button type="button" className="btn btn-line" onClick={() => setAsk("cancel")}>Cancel order</button>}
        {forward.map((s) => <button key={s} type="button" className="btn" disabled={busy} onClick={() => s === "completed" && cashDue ? setAsk("finish") : go("status", { status: s }, `${o.number}: ${STATUS_LABEL[s].toLowerCase()}`)}>{DO[s]}</button>)}
      </Head>
      {o.waiting_for_payment && o.status !== "cancelled" && <div className="notice notice-warn no-print mb-5 flex flex-wrap items-center justify-between gap-3">The online payment is not confirmed yet, so this order cannot move on.<button type="button" className="btn btn-line" disabled={busy} onClick={() => go("check-payment", {}, "Payment checked")}>Check with the gateway</button></div>}
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="grid content-start gap-5">
          <Panel>
            <div className="flex flex-wrap gap-6 px-5 pt-4"><Badge tone={o.status} /><Badge tone={o.payment_status}>{cashDue ? "Cash due" : undefined}</Badge><span className="font-semibold">{o.fulfilment === "delivery" ? "Delivery" : "Pickup"}</span></div>
            <ul className="px-5 py-3">{o.items.map((i, n) => <li key={n} className="flex justify-between gap-5 border-t border-ink/8 py-3 first:border-0"><div><p className="font-semibold"><span className="mr-2 inline-block min-w-7 text-lg font-[820]">{i.quantity}×</span>{i.product_name}{i.variation_name && `, ${i.variation_name}`}</p>{i.addons.length > 0 && <p className="mt-0.5 pl-9">{i.addons.map((a) => a.name).join(", ")}</p>}</div><span className="text-right tabular-nums"><strong className="font-semibold">{money(i.line_total, o)}</strong>{i.quantity > 1 && <span className="muted block text-sm">{money(i.unit_price, o)} each</span>}</span></li>)}</ul>
            {o.notes && <p className="notice notice-warn mx-5 mb-4"><strong>Note: </strong>{o.notes}</p>}
            <div className="ml-auto max-w-sm px-5 pb-5"><Totals sums={o} fulfilment={o.fulfilment} code={o.coupon_code} currency={o} /></div>
          </Panel>
          <Panel title="History" className="no-print">
            <form className="grid gap-2 px-5 pt-2" onSubmit={async (e) => { e.preventDefault(); if (note.trim() && (await go("note", { message: note }, "Note added"))) setNote(""); }}>
              <Area label="Add a note for the team" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} rows={2} className="!min-h-16" />
              <button className="btn btn-ink justify-self-start" disabled={busy || !note.trim()}>Add note</button>
            </form>
            <ol className="px-5 py-3">{o.events.map((e) => <li key={e.id} className="border-t border-ink/8 py-2.5 first:border-0"><p>{e.kind === "status" ? <strong className="font-semibold">{STATUS_LABEL[e.status]}</strong> : null}{e.message && <span className="whitespace-pre-line">{e.kind === "status" ? `: ${e.message}` : e.message}</span>}</p><p className="muted text-sm">{e.actor && `${e.actor}, `}{showDateTime(e.at)}</p></li>)}</ol>
          </Panel>
        </div>
        <div className="grid content-start gap-5">
          <Panel title="Customer"><div className="grid gap-1 px-5 pt-1 pb-5">
            {o.customer_id && manager ? <Link className="adm-main-link link" to={`/admin/customers/${o.customer_id}`}>{o.customer_name}</Link> : <span className="font-semibold">{o.customer_name}{!o.customer_id && <span className="muted font-normal"> (guest)</span>}</span>}
            <a className="link py-0.5" href={`tel:${o.phone.replace(/[^\d+]/g, "")}`}>{o.phone}</a><a className="link py-0.5 break-all" href={`mailto:${o.email}`}>{o.email}</a>
            {o.fulfilment === "delivery" && <><p className="mt-3">{o.address}, {o.city}</p>{o.delivery_instructions && <p className="muted">{o.delivery_instructions}</p>}<a className="link no-print py-0.5" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.address}, ${o.city}`)}`}>Open in maps</a></>}
          </div></Panel>
          <Panel title="Payment"><div className="grid gap-3 px-5 pt-1 pb-5">
            <p>{o.payment_method === "cash" ? "Cash" : "Online"}, {STATUS_LABEL[o.payment_status].toLowerCase()}</p>
            {o.payments.map((p) => <div key={p.id} className="border-t border-ink/8 pt-3"><p className="flex justify-between gap-3"><span className="capitalize">{p.provider}, {p.status}</span><strong className="tabular-nums">{money(p.amount, o)}</strong></p><p className="muted text-sm break-all">{p.transaction_id && `${p.transaction_id}, `}{showDateTime(p.at)}</p></div>)}
            {cashDue && <button type="button" className="btn btn-ink no-print" onClick={() => setAsk("cash")}>Record cash received</button>}
            {manager && o.payment_status === "paid" && <button type="button" className="btn btn-line no-print" onClick={() => setAsk("refund")}>Refund</button>}
          </div></Panel>
        </div>
      </div>
      <Confirm ask={ask === "cancel" ? `Cancel ${o.number}?` : null} yes="Cancel order" busy={busy} onClose={() => setAsk(null)} onYes={async () => { if (await go("status", { status: "cancelled", message: reason }, "Order cancelled")) { setAsk(null); setReason(""); } }}>
        <p className="mb-4">The customer is told by email.{o.payment_status === "paid" && " The money is not returned by cancelling; use Refund for that."}</p><Area label="Reason" optional value={reason} onChange={(e) => setReason(e.target.value)} />
      </Confirm>
      <Confirm ask={ask === "refund" ? `Refund ${money(o.total, o)}?` : null} yes="Refund" busy={busy} onClose={() => setAsk(null)} onYes={async () => { if (await go("refund", {}, "Refund recorded")) setAsk(null); }}>{o.payment_method === "online" ? "The full amount goes back to the customer's card through the payment gateway." : "This records that the cash was given back."}</Confirm>
      <Confirm ask={ask === "cash" || ask === "finish" ? `Received ${money(o.total, o)} in cash?` : null} yes={ask === "finish" ? "Record cash and complete" : "Record cash"} busy={busy} onClose={() => setAsk(null)} onYes={async () => {
        const finish = ask === "finish";
        if (!(await go("record-cash", {}, "Cash recorded"))) return;
        setAsk(null);
        if (finish) await go("status", { status: "completed" }, `${o.number}: completed`);
      }}>{ask === "finish" ? "A cash order is complete once it is paid. " : ""}The order is marked as paid under your name.</Confirm>
    </>
  );
}
