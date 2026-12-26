import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Picture } from "@/components/Picture";
import { api } from "@/lib/api";
import { ago, money } from "@/lib/format";
import { useMoney } from "@/lib/queries";
import type { OrderStatus, Page, PaymentStatus, Picture as Image } from "@/lib/types";
import { Chart } from "./Chart";
import { Badge, Head, Nothing, Panel, Problem, Wait } from "./ui";

export type AdminOrderRow = { id: number; number: string; status: OrderStatus; fulfilment: "delivery" | "pickup"; customer_name: string; phone: string; city: string; total: string; currency_symbol: string; currency_decimals: number; payment_method: "cash" | "online"; payment_status: PaymentStatus; created_at: string; item_count: number };
type Totals = { revenue: string; orders: number; paid: number; pending: number; completed: number; cancelled: number; average_order: string };
type Data = {
  days: number; totals: Totals; previous: Totals; all_time: Totals; customers: number; new_customers: number; waiting_reviews: number;
  series: { day: string; orders: number; revenue: string }[]; best_sellers: { product_id: number | null; product_name: string; sold: number; revenue: string; image: Image | null }[];
  alerts: { id: number; name: string; is_available: boolean; track_stock: boolean; stock: number }[]; activity: { id: number; message: string; link: string; actor: string; at: string }[];
  setup: { label: string; done: boolean; link: string }[];
};

function Change({ now, before, days }: { now: number; before: number; days: number }) {
  if (!before) return <span className="muted text-sm">No sales in the {days} days before</span>;
  const part = Math.round(((now - before) / before) * 100);
  return <span className="text-sm"><strong className={part < 0 ? "text-tomato-deep" : "text-herb"}>{part > 0 ? "+" : ""}{part}%</strong> <span className="muted">on the {days} days before</span></span>;
}

export default function Dashboard() {
  const [days, setDays] = useState(30);
  const show = useMoney();
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "dashboard", days], queryFn: () => api<Data>(`admin/dashboard/?days=${days}`), refetchInterval: 60_000, placeholderData: keepPreviousData });
  const { data: recent } = useQuery({ queryKey: ["admin", "orders", "recent"], queryFn: () => api<Page<AdminOrderRow>>("admin/orders/?page_size=7"), refetchInterval: 30_000 });
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data) return <Wait />;
  const { totals: t, previous: p } = data;
  const todo = data.setup.filter((s) => !s.done);
  const counts: [string, number, string][] = [["Orders", t.orders, "/admin/orders"], ["Pending", t.pending, "/admin/orders?status=pending"], ["Completed", t.completed, "/admin/orders?status=completed"], ["Cancelled", t.cancelled, "/admin/orders?status=cancelled"], ["New customers", data.new_customers, "/admin/customers"]];
  return (
    <>
      <Head title="Overview"><div className="adm-tabs" role="group" aria-label="Period">{[7, 30, 90].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</button>)}</div></Head>
      {todo.length > 0 && (
        <Panel className="mb-5" title="Before you open"><ul className="grid gap-x-8 px-5 pt-1 pb-4 sm:grid-cols-2">{data.setup.map((s) => <li key={s.label} className="flex items-center gap-2.5 py-1.5"><CircleCheck size={18} className={s.done ? "text-herb" : "opacity-25"} />{s.done ? <span className="muted">{s.label}</span> : <Link to={s.link} className="link font-medium">{s.label}</Link>}</li>)}</ul></Panel>
      )}
      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <Panel>
          <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-5">
            <div><p className="font-semibold">Revenue, last {data.days} days</p><p className="mt-1 text-[2.5rem] leading-none font-[820] tracking-[-0.03em] tabular-nums">{show(t.revenue)}</p><p className="mt-2"><Change now={Number(t.revenue)} before={Number(p.revenue)} days={data.days} /></p></div>
            <dl className="flex gap-8 sm:text-right"><div><dt className="muted text-sm">Average order</dt><dd className="text-lg font-bold tabular-nums">{show(t.average_order)}</dd></div><div><dt className="muted text-sm">All time</dt><dd className="text-lg font-bold tabular-nums">{show(data.all_time.revenue)}</dd></div></dl>
          </div>
          <div className="p-5">{Number(t.revenue) > 0 ? <Chart kind="line" label="Revenue per day" show={(v) => show(v)} points={data.series.map((d) => ({ day: d.day, value: Number(d.revenue) }))} /> : <Nothing>No paid orders in this period. Each one is counted here once its payment is confirmed.</Nothing>}</div>
        </Panel>
        <Panel className="flex flex-col">
          <dl className="grid grid-cols-3 gap-y-4 px-5 pt-5 sm:grid-cols-5 xl:grid-cols-3">{counts.map(([name, value, link]) => <div key={name}><dt className="muted text-sm">{name}</dt><dd className="text-2xl font-[780] tabular-nums"><Link to={link} className="hover:underline">{value}</Link></dd></div>)}<div><dt className="muted text-sm">All customers</dt><dd className="text-2xl font-[780] tabular-nums">{data.customers}</dd></div></dl>
          <div className="mt-auto p-5"><p className="mb-2 font-semibold">Orders per day</p>{t.orders > 0 ? <Chart kind="bar" label="Orders per day" show={(v) => `${v} ${v === 1 ? "order" : "orders"}`} points={data.series.map((d) => ({ day: d.day, value: d.orders }))} /> : <p className="muted">No orders in this period.</p>}</div>
        </Panel>
        <Panel title="Latest orders" action={<Link to="/admin/orders" className="link font-medium">All orders</Link>}>
          {recent && !recent.count ? <Nothing>No orders yet. They will appear here the moment they come in.</Nothing> : <div className="pt-2"><OrderTable rows={recent?.results ?? []} /></div>}
        </Panel>
        <div className="grid content-start gap-5">
          <Panel title="Best sellers">{!data.best_sellers.length ? <Nothing>Nothing sold in this period.</Nothing> : <ol className="px-5 pt-2 pb-4">{data.best_sellers.map((b) => <li key={`${b.product_id}${b.product_name}`} className="flex items-center gap-3 border-t border-ink/8 py-2.5 first:border-0"><Picture image={b.image} alt="" sizes="40px" className="h-10 w-10 object-cover" /><span className="min-w-0 flex-1 truncate font-medium">{b.product_name}</span><span className="muted tabular-nums">{b.sold} sold</span><span className="w-24 text-right font-medium tabular-nums">{show(b.revenue)}</span></li>)}</ol>}</Panel>
          {data.alerts.length > 0 && <Panel title="Running low or off the menu"><ul className="px-5 pt-1 pb-4">{data.alerts.map((a) => <li key={a.id} className="flex justify-between gap-3 border-t border-ink/8 py-2.5 first:border-0"><Link className="adm-main-link" to={`/admin/products/${a.id}`}>{a.name}</Link>{!a.is_available ? <Badge tone="quiet">Switched off</Badge> : <Badge tone={a.stock ? "warn" : "bad"}>{a.stock ? `${a.stock} left` : "Out of stock"}</Badge>}</li>)}</ul></Panel>}
          <Panel title="Recent activity">{!data.activity.length ? <Nothing>Changes made by your team are listed here.</Nothing> : <ul className="px-5 pt-1 pb-4">{data.activity.map((a) => <li key={a.id} className="border-t border-ink/8 py-2.5 leading-snug first:border-0">{a.link ? <Link to={a.link} className="hover:underline">{a.message}</Link> : a.message}<span className="muted block text-sm">{a.actor && `${a.actor}, `}{ago(a.at)}</span></li>)}</ul>}</Panel>
        </div>
      </div>
    </>
  );
}

export const OrderTable = ({ rows }: { rows: AdminOrderRow[] }) => (
  <table className="adm-table">
    <thead><tr><th>Order</th><th>Customer</th><th>Status</th><th>Payment</th><th className="adm-num">Total</th><th className="adm-num">Placed</th></tr></thead>
    <tbody>{rows.map((o) => (
      <tr key={o.id}>
        <td data-lead><Link to={`/admin/orders/${o.id}`} className="adm-main-link tabular-nums">{o.number}</Link></td>
        <td data-label="Customer"><span>{o.customer_name}<span className="muted block text-sm">{o.fulfilment === "pickup" ? "Pickup" : o.city}, {o.item_count} {o.item_count === 1 ? "item" : "items"}</span></span></td>
        <td data-label="Status"><Badge tone={o.status} /></td>
        <td data-label="Payment"><Badge tone={o.payment_status}>{o.payment_status === "unpaid" && o.payment_method === "cash" ? "Cash due" : undefined}</Badge></td>
        <td data-label="Total" className="adm-num font-semibold">{money(o.total, o)}</td>
        <td data-label="Placed" className="adm-num muted">{ago(o.created_at)}</td>
      </tr>
    ))}</tbody>
  </table>
);
