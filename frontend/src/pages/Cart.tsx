import { Link } from "react-router";
import { BurgerBox } from "@/components/BurgerBox";
import { CartLines } from "@/components/CartLines";
import { CouponBox } from "@/components/CouponBox";
import { FulfilmentPick } from "@/components/FulfilmentPick";
import { Rise } from "@/components/Rise";
import { Failed, Loading } from "@/components/States";
import { FreeDelivery, Totals } from "@/components/Totals";
import { useCart, useMoney, useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";

export default function CartPage() {
  const { data: cart, error, refetch } = useCart();
  const { site, taking_orders } = useSite();
  const money = useMoney();
  usePageMeta(`Basket | ${site.site_name}`);
  if (error && !cart) return <Failed error={error} retry={refetch} />;
  if (!cart) return <Loading />;
  const short = Number(cart.minimum_gap) > 0;
  const blocked = short || !taking_orders || cart.lines.some((l) => l.issue) || !!cart.coupon?.issue;
  return (
    <div className="wrap pt-[calc(var(--head)+3rem)] pb-[var(--section)]">
      <Rise text={cart.lines.length ? "Your basket" : "Your basket is empty"} as="h1" className="display display-xl" now />
      {!cart.lines.length ? <><BurgerBox className="-ml-[20%] w-full max-w-lg sm:-ml-28" /><Link to="/menu" className="btn mt-4">Open the menu</Link></> : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[1.6fr_1fr] lg:gap-20">
          <div>
            <CartLines cart={cart} roomy />
            <Link to="/menu" className="link mt-6 inline-block py-2 font-medium">Add something else</Link>
          </div>
          <aside className="grid h-fit gap-6 glass p-6 sm:p-8 lg:sticky lg:top-24" aria-label="Summary">
            <FulfilmentPick value={cart.fulfilment} />
            <FreeDelivery cart={cart} />
            <CouponBox cart={cart} />
            <Totals sums={cart} fulfilment={cart.fulfilment} code={cart.coupon?.code} />
            {short && <p className="notice notice-warn">Add {money(cart.minimum_gap)} more to reach the minimum for delivery.</p>}
            {!taking_orders && <p className="notice notice-warn">We are not taking orders right now. Your basket will wait for you.</p>}
            {blocked ? <button type="button" className="btn" disabled>Check out</button> : <Link to="/checkout" className="btn">Check out</Link>}
          </aside>
        </div>
      )}
    </div>
  );
}
