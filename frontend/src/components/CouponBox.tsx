import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { messageOf } from "@/lib/api";
import { useCartChange } from "@/lib/queries";
import type { Cart } from "@/lib/types";
import { Input } from "./Form";

export function CouponBox({ cart }: { cart: Cart }) {
  const change = useCartChange();
  const [code, setCode] = useState("");
  if (cart.coupon) return (
    <div>
      <p className="flex items-center justify-between gap-3"><span>Code <strong>{cart.coupon.code}</strong>{!cart.coupon.issue && " applied"}</span>
        <button type="button" className="icon-btn" aria-label={`Remove code ${cart.coupon.code}`} disabled={change.isPending} onClick={() => change.mutate({ type: "drop-coupon" })}><X size={18} /></button></p>
      {cart.coupon.issue && <p className="field-error">{cart.coupon.issue}</p>}
    </div>
  );
  const apply = (e: FormEvent) => { e.preventDefault(); if (code.trim()) change.mutate({ type: "coupon", code }, { onSuccess: () => setCode("") }); };
  return (
    <form onSubmit={apply} className="grid grid-cols-[1fr_auto] items-end gap-2">
      <Input label="Offer code" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => { setCode(e.target.value); change.reset(); }} />
      <button className="btn btn-ink" disabled={change.isPending || !code.trim()}>Apply</button>
      {change.isError && <p className="field-error col-span-2" role="alert">{messageOf(change.error)}</p>}
    </form>
  );
}
