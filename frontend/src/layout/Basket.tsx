import { Link, useNavigate } from "react-router";
import { CartLines } from "@/components/CartLines";
import { Dialog } from "@/components/Dialog";
import { BurgerBox } from "@/components/BurgerBox";
import { FreeDelivery } from "@/components/Totals";
import { useCart, useMoney } from "@/lib/queries";
import { closeOverlays, useOverlay } from "./basket-state";

export function Basket() {
  const { basket } = useOverlay();
  const { data: cart } = useCart();
  const money = useMoney();
  const go = useNavigate();
  const filled = !!cart?.lines.length;
  return (
    <Dialog open={basket} onClose={closeOverlays} title="Your basket" kind="drawer"
      footer={filled && (
        <div className="grid gap-4">
          <FreeDelivery cart={cart} />
          <div className="flex items-baseline justify-between text-xl font-bold"><span>Subtotal</span><span className="figure">{money(cart.subtotal)}</span></div>
          <button type="button" className="btn" onClick={() => go("/checkout")}>Check out</button>
          <Link to="/cart" className="link justify-self-center py-1 text-[0.9688rem]">Open the full basket</Link>
        </div>
      )}>
      <div className="px-6 py-3">
        {filled ? <CartLines cart={cart} /> : (
          <div className="grid justify-items-start gap-5 py-12">
            <BurgerBox className="-ml-16 w-full max-w-80" ground="#140a0d" />
            <p className="display display-md">Nothing in here yet</p>
            <button type="button" className="btn" onClick={() => { closeOverlays(); go("/menu"); }}>Open the menu</button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
