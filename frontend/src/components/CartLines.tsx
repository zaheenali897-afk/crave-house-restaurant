import { Trash2 } from "lucide-react";
import { Link } from "react-router";
import { useCartChange, useMoney } from "@/lib/queries";
import type { Cart } from "@/lib/types";
import { messageOf } from "@/lib/api";
import { Picture } from "./Picture";
import { Quantity } from "./Quantity";

/** The basket's lines, shared by the drawer and the basket page. */
export function CartLines({ cart, roomy = false }: { cart: Cart; roomy?: boolean }) {
  const change = useCartChange();
  const money = useMoney();
  return (
    <>
      {change.isError && <p className="notice notice-bad mb-4" role="alert">{messageOf(change.error)}</p>}
      <ul className="divide-y divide-ink/12">
        {cart.lines.map((line) => (
          <li key={line.id} className={`grid gap-x-4 ${roomy ? "grid-cols-[5.5rem_1fr] py-6 sm:grid-cols-[8.5rem_1fr] sm:gap-x-6" : "grid-cols-[4.75rem_1fr] py-4"}`}>
            <Picture image={line.image} alt="" sizes={roomy ? "136px" : "76px"} className="aspect-square w-full object-cover" />
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-3">
                <Link to={`/menu/${line.product.slug}`} className={`font-bold leading-tight ${roomy ? "text-xl" : ""}`}>{line.product.name}</Link>
                <span className="figure text-lg leading-tight">{money(line.total)}</span>
              </div>
              {line.variation && (roomy && line.variations.length > 1 ? (
                <label className="mt-2 flex items-center gap-2 text-[0.9375rem]">
                  <span className="muted">{line.product.variation_label || "Size"}</span>
                  <select className="input !min-h-11 !w-auto !py-1.5" value={line.variation.id} disabled={change.isPending}
                    onChange={(e) => change.mutate({ type: "update", id: line.id, change: { variation_id: Number(e.target.value) } })}>
                    {line.variations.map((v) => <option key={v.id} value={v.id} disabled={!v.is_available}>{v.name}, {money(v.current_price)}</option>)}
                  </select>
                </label>
              ) : <p className="muted text-[0.9375rem]">{line.variation.name}</p>)}
              {line.addons.length > 0 && <p className="muted text-[0.9375rem] leading-snug">{line.addons.map((a) => a.name).join(", ")}</p>}
              {line.issue && <p className="field-error mt-1">{line.issue}</p>}
              <div className="mt-2.5 flex items-center justify-between">
                <Quantity small value={line.quantity} label={`How many ${line.product.name}`} disabled={change.isPending}
                  onChange={(quantity) => change.mutate({ type: "update", id: line.id, change: { quantity } })} />
                <button type="button" className="icon-btn" aria-label={`Remove ${line.product.name}`} disabled={change.isPending}
                  onClick={() => change.mutate({ type: "remove", id: line.id })}><Trash2 size={19} /></button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
