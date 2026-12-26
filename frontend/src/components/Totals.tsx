import type { ReactNode } from "react";
import { money as format } from "@/lib/format";
import { useMoney, useSite } from "@/lib/queries";
import type { Cart, Fulfilment } from "@/lib/types";

type Sums = Pick<Cart, "subtotal" | "discount" | "delivery_fee" | "tax" | "tax_label" | "tax_inclusive" | "total">;
type Props = { sums: Sums; fulfilment: Fulfilment; code?: string; currency?: { currency_symbol: string; currency_decimals: number } };

export function Totals({ sums, fulfilment, code, currency }: Props) {
  const { restaurant } = useSite();
  const money = (v: string) => format(v, currency ?? restaurant);
  const row = (label: ReactNode, value: string, strong = false) => (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "border-t rule pt-3 text-xl font-bold" : ""}`}><dt>{label}</dt><dd className="figure">{value}</dd></div>
  );
  return (
    <dl className="grid gap-2">
      {row("Subtotal", money(sums.subtotal))}
      {Number(sums.discount) > 0 && row(<>Discount{code && <span className="muted"> {code}</span>}</>, `−${money(sums.discount)}`)}
      {fulfilment === "delivery" && row("Delivery", Number(sums.delivery_fee) > 0 ? money(sums.delivery_fee) : "Free")}
      {Number(sums.tax) > 0 && !sums.tax_inclusive && row(sums.tax_label || "Tax", money(sums.tax))}
      {row("Total", money(sums.total), true)}
      {Number(sums.tax) > 0 && sums.tax_inclusive && <p className="muted text-sm">Includes {money(sums.tax)} {sums.tax_label || "tax"}</p>}
    </dl>
  );
}

export function FreeDelivery({ cart }: { cart: Cart }) {
  const money = useMoney();
  const { delivery } = useSite();
  if (cart.fulfilment !== "delivery" || !delivery.free_delivery_threshold || !cart.lines.length) return null;
  const goal = Number(delivery.free_delivery_threshold), gap = Number(cart.free_delivery_gap ?? 0);
  return (
    <div>
      <p className="text-[0.9375rem] font-medium">{gap > 0 ? <>{money(gap)} more for free delivery</> : "Delivery is free on this order"}</p>
      <div className="mt-2 h-1.5 overflow-hidden bg-ink/12"><div className="h-full origin-left bg-tomato transition-transform duration-500" style={{ transform: `scaleX(${Math.min(1, 1 - gap / goal)})` }} /></div>
    </div>
  );
}
