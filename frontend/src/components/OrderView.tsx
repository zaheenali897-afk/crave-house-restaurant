import { Check } from "lucide-react";
import { showDateTime, STATUS_LABEL, money } from "@/lib/format";
import type { Order, OrderStatus } from "@/lib/types";
import { Picture } from "./Picture";
import { Totals } from "./Totals";

/** Progress, contents and totals of one order, for the confirmation page and the account. */
export function OrderView({ order }: { order: Order }) {
  const steps: OrderStatus[] = order.fulfilment === "delivery" ? ["pending", "confirmed", "preparing", "ready", "out_for_delivery", "completed"] : ["pending", "confirmed", "preparing", "ready", "completed"];
  const at = steps.indexOf(order.status);
  const when = (s: OrderStatus) => order.timeline.findLast((e) => e.status === s)?.at;
  const paid = order.payment_status === "paid" ? "Paid" : order.payment_status === "refunded" ? "Refunded" : order.payment_method === "cash" ? (order.status === "cancelled" ? "Not paid" : `Pay in cash ${order.fulfilment === "delivery" ? "on delivery" : "at pickup"}`) : order.payment_status === "failed" ? "Payment failed" : "Waiting for payment";
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
      <div>
        <dl className="grid grid-cols-2 gap-6">
          <div><dt className="muted">Order</dt><dd className="figure text-2xl">{order.number}</dd></div>
          {!["completed", "cancelled"].includes(order.status) && <div><dt className="muted">{order.fulfilment === "delivery" ? "Delivery time" : "Ready in"}</dt><dd className="figure text-2xl">about {order.estimated_minutes} min</dd></div>}
          <div><dt className="muted">Payment</dt><dd className="font-semibold">{paid}</dd></div>
          <div><dt className="muted">{order.fulfilment === "delivery" ? "Deliver to" : "Collect"}</dt><dd className="font-semibold">{order.fulfilment === "delivery" ? `${order.address}, ${order.city}` : "At the restaurant"}</dd></div>
        </dl>
        {order.status === "cancelled" ? <p className="notice notice-bad mt-8">Cancelled {when("cancelled") && showDateTime(when("cancelled")!)}</p> : (
          <ol className="mt-10" aria-label="Progress">
            {steps.map((step, i) => {
              const done = i <= at;
              return (
                <li key={step} aria-current={i === at ? "step" : undefined} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden className={`absolute top-6 left-[0.6875rem] h-full w-0.5 ${i < at ? "bg-tomato" : "bg-ink/15"}`} />}
                  <span aria-hidden className={`relative grid h-6 w-6 flex-none place-items-center rounded-full ${done ? "bg-tomato text-paper" : "bg-cream-2"}`}>{done && <Check size={14} strokeWidth={3} />}</span>
                  <span className={`leading-6 ${i === at ? "font-bold" : done ? "" : "muted"}`}>{step === "pending" ? "Order received" : STATUS_LABEL[step]}{when(step) && done && <span className="muted ml-2 text-sm font-normal">{showDateTime(when(step)!)}</span>}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <div className="grid h-fit gap-6 bg-paper p-6 sm:p-8">
        <ul className="grid gap-4">
          {order.items.map((item, i) => (
            <li key={i} className="grid grid-cols-[3.75rem_1fr_auto] gap-4 leading-snug">
              <Picture image={item.image} alt="" sizes="60px" className="aspect-square w-full object-cover" />
              <div><p className="font-bold">{item.quantity} × {item.product_name}</p><p className="muted text-[0.9375rem]">{[item.variation_name, ...item.addons.map((a) => a.name)].filter(Boolean).join(", ")}</p></div>
              <span className="figure">{money(item.line_total, order)}</span>
            </li>
          ))}
        </ul>
        <Totals sums={order} fulfilment={order.fulfilment} code={order.coupon_code} currency={order} />
        {order.notes && <p><span className="muted">Your note: </span>{order.notes}</p>}
      </div>
    </div>
  );
}
