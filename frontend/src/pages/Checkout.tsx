import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Area, Input, Select } from "@/components/Form";
import { CouponBox } from "@/components/CouponBox";
import { FulfilmentPick } from "@/components/FulfilmentPick";
import { Picture } from "@/components/Picture";
import { Failed, Loading } from "@/components/States";
import { Totals } from "@/components/Totals";
import { api, ApiError, messageOf, post } from "@/lib/api";
import { useCart, useMoney, useSite, useUser } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { Address } from "@/lib/types";

const DRAFT = "checkout-draft";
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}"); } catch { return {}; } };

export default function Checkout() {
  const { data: cart, error, refetch } = useCart();
  const { site, delivery, payment_methods: pay, taking_orders } = useSite();
  const user = useUser();
  const money = useMoney();
  const go = useNavigate();
  const client = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const { data: addresses } = useQuery({ queryKey: ["addresses"], queryFn: () => api<Address[]>("auth/addresses/"), enabled: !!user });
  const [form, setForm] = useState<Record<string, string>>(() => ({ name: user?.name ?? "", email: user?.email ?? "", phone: user?.phone ?? "", address: "", city: "", delivery_instructions: "", notes: "", ...readDraft() }));
  const [method, setMethod] = useState<"cash" | "online">(pay.cash ? "cash" : "online");
  const [problem, setProblem] = useState<{ message: string; errors: Record<string, string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const done = useRef(false);
  usePageMeta(`Checkout | ${site.site_name}`);

  useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify(form)); } catch { /* private mode */ } }, [form]);
  useEffect(() => {
    const first = addresses?.[0];
    if (first && !form.address) setForm((f) => ({ ...f, address: first.line, city: first.city, delivery_instructions: first.instructions }));
  }, [addresses]);

  if (error && !cart) return <Failed error={error} retry={refetch} />;
  if (!cart || done.current) return <Loading />;
  if (!cart.lines.length) return (
    <div className="wrap grid min-h-[75vh] content-center justify-items-start gap-6 pt-[var(--bar)]"><h1 className="display display-xl">Nothing to check out yet.</h1><Link to="/menu" className="btn">Open the menu</Link></div>
  );

  const isDelivery = cart.fulfilment === "delivery";
  const bind = (key: string) => ({
    name: key, value: form[key], error: problem?.errors[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !cart) return;
    setBusy(true);
    setProblem(null);
    try {
      const order = await post<{ token: string; payment_url: string | null }>("orders/checkout/", { ...form, fulfilment: cart.fulfilment, payment_method: method, expected_total: cart.total });
      done.current = true;
      sessionStorage.removeItem(DRAFT);
      client.invalidateQueries({ queryKey: ["cart"] });
      client.invalidateQueries({ queryKey: ["my-orders"] });
      if (order.payment_url) location.assign(order.payment_url);
      else go(`/order/${order.token}`, { replace: true });
    } catch (failure) {
      setProblem({ message: messageOf(failure), errors: failure instanceof ApiError ? failure.errors : {} });
      if (failure instanceof ApiError && failure.status === 409) refetch();
      setBusy(false);
      requestAnimationFrame(() => (formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? formRef.current?.querySelector<HTMLElement>("[data-problem]"))?.focus());
    }
  }

  const cities = delivery.cities;
  return (
    <form ref={formRef} onSubmit={submit} className="wrap grid gap-12 pt-[calc(var(--bar)+3rem)] pb-[var(--section)] lg:grid-cols-[1.4fr_1fr] lg:gap-20">
      <div className="grid content-start gap-11">
        <h1 className="display display-lg">Checkout</h1>
        {!user && <p className="-mt-6">Ordering as a guest. <Link className="link font-semibold" to="/login?next=/checkout">Sign in</Link> to use a saved address.</p>}
        <FulfilmentPick value={cart.fulfilment} />

        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="display display-sm mb-5">Who is it for?</legend>
          <Input label="Name" autoComplete="name" required maxLength={120} wrap="sm:col-span-2" {...bind("name")} />
          <Input label="Email" type="email" autoComplete="email" required {...bind("email")} />
          <Input label="Phone" type="tel" autoComplete="tel" required {...bind("phone")} />
        </fieldset>

        {isDelivery && (
          <fieldset className="grid gap-5 sm:grid-cols-2">
            <legend className="display display-sm mb-5">Where to?</legend>
            {addresses && addresses.length > 0 && (
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                {addresses.map((a) => <button key={a.id} type="button" className={`btn btn-sm ${form.address === a.line && form.city === a.city ? "btn-ink" : "btn-line"}`} onClick={() => setForm({ ...form, address: a.line, city: a.city, delivery_instructions: a.instructions })}>{a.label}</button>)}
              </div>
            )}
            <Input label="Address" autoComplete="street-address" required maxLength={240} wrap="sm:col-span-2" {...bind("address")} />
            {cities.length ? <Select label="City" required autoComplete="address-level2" {...bind("city")}><option value="">Choose</option>{cities.map((c) => <option key={c}>{c}</option>)}</Select>
              : <Input label="City" autoComplete="address-level2" required maxLength={80} {...bind("city")} />}
            <Input label="Delivery instructions" optional maxLength={240} placeholder="Gate code, floor, landmark" {...bind("delivery_instructions")} />
          </fieldset>
        )}
        <Area label="Note for the kitchen" optional maxLength={500} {...bind("notes")} />

        <fieldset className="grid gap-3">
          <legend className="display display-sm mb-5">How would you like to pay?</legend>
          {([["cash", isDelivery ? "Cash on delivery" : "Cash at pickup", "Pay when you get your food."], ["online", "Card", "You finish on our payment partner's secure page."]] as const).filter(([key]) => pay[key]).map(([key, label, note]) => (
            <label key={key} className={`flex items-start gap-3.5 rounded-control p-4 ${method === key ? "bg-paper shadow-[inset_0_0_0_2px_var(--color-ink)]" : "shadow-[inset_0_0_0_1.5px_rgb(23_18_14/0.22)]"}`}>
              <input type="radio" name="payment" className="check" checked={method === key} onChange={() => setMethod(key)} /><span><strong className="font-bold">{label}</strong><span className="muted block text-[0.9688rem]">{note}</span></span>
            </label>
          ))}
          {problem?.errors.payment_method && <p className="field-error">{problem.errors.payment_method}</p>}
        </fieldset>
      </div>

      <aside className="grid h-fit gap-6 bg-paper p-6 sm:p-8 lg:sticky lg:top-24" aria-label="Order summary">
        <ul className="grid max-h-[38vh] gap-4 overflow-y-auto" data-lenis-prevent>
          {cart.lines.map((l) => (
            <li key={l.id} className="grid grid-cols-[3.5rem_1fr_auto] gap-3.5 leading-snug">
              <Picture image={l.image} alt="" sizes="56px" className="aspect-square w-full object-cover" />
              <div><p className="font-bold">{l.quantity} × {l.product.name}</p><p className="muted text-[0.9063rem]">{[l.variation?.name, ...l.addons.map((a) => a.name)].filter(Boolean).join(", ")}</p>{l.issue && <p className="field-error">{l.issue}</p>}</div>
              <span className="figure">{money(l.total)}</span>
            </li>
          ))}
        </ul>
        <Link to="/cart" className="link justify-self-start text-[0.9688rem]">Change the basket</Link>
        <CouponSlot><CouponBox cart={cart} /></CouponSlot>
        <Totals sums={cart} fulfilment={cart.fulfilment} code={cart.coupon?.code} />
        {Number(cart.minimum_gap) > 0 && <p className="notice notice-warn">Add {money(cart.minimum_gap)} more to reach the minimum for delivery.</p>}
        {!taking_orders && <p className="notice notice-warn">We are not taking orders right now.</p>}
        {problem && <p data-problem tabIndex={-1} className="notice notice-bad" role="alert">{problem.message}</p>}
        <button type="submit" className="btn !min-h-14 text-lg" disabled={busy || !taking_orders || Number(cart.minimum_gap) > 0}>{busy ? "Sending your order" : method === "online" ? `Pay ${money(cart.total)}` : `Place order, ${money(cart.total)}`}</button>
      </aside>
    </form>
  );
}

/** The code box is a form of its own and HTML forbids nested forms, so its submit is kept from bubbling. */
function CouponSlot({ children }: { children: React.ReactNode }) { return <div onSubmit={(e) => e.stopPropagation()}>{children}</div>; }
