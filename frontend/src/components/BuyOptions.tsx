import type { Product } from "@/lib/types";
import { useMoney } from "@/lib/queries";
import { Price } from "./Price";
import { Quantity } from "./Quantity";
import type { Buy } from "./useBuy";
import css from "./BuyOptions.module.css";

export function SizePicker({ product, buy }: { product: Product; buy: Buy }) {
  if (!product.variations.length) return null;
  return (
    <fieldset>
      <legend className="field-label mb-2.5">{product.variation_label || "Size"}</legend>
      <div className={css.sizes}>
        {product.variations.map((size) => (
          <label key={size.id} className={css.size} data-on={buy.variationId === size.id} data-off={!size.is_available}>
            <input type="radio" name={`size-${product.id}`} className="sr-only" disabled={!size.is_available}
              checked={buy.variationId === size.id} onChange={() => buy.setVariationId(size.id)} />
            <span className="font-bold">{size.name}</span>
            {size.detail && <span className="text-[0.875rem] leading-snug opacity-75">{size.detail}</span>}
            <span className="mt-auto pt-1.5">{size.is_available ? <Price now={size.current_price} was={size.sale_price ? size.price : null} /> : "Sold out"}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AddonPicker({ product, buy }: { product: Product; buy: Buy }) {
  const money = useMoney();
  return product.addon_groups.map((group) => {
    const full = group.max_select > 1 && buy.pickedIn(group.id) >= group.max_select;
    const rule = group.min_select > 0 ? (group.max_select === 1 ? "Choose one" : `Choose at least ${group.min_select}`) : group.max_select > 1 ? `Up to ${group.max_select}` : "";
    return (
      <fieldset key={group.id} id={`group-${group.id}`}>
        <legend className="field-label flex w-full items-baseline justify-between gap-4">{group.name}{rule && <span className="field-help font-normal">{rule}</span>}</legend>
        {group.help_text && <p className="field-help">{group.help_text}</p>}
        <ul className={css.addons}>
          {group.addons.map((addon) => {
            const on = buy.addons.includes(addon.id);
            const off = !addon.is_available || (full && !on);
            return (
              <li key={addon.id}>
                <label className={css.addon} data-off={off}>
                  <input type="checkbox" className="check" checked={on} disabled={off} onChange={() => buy.toggle(group.id, addon.id)} />
                  <span className="flex-1">{addon.name}</span>
                  <span className="figure text-[0.95rem] opacity-80">{addon.is_available ? (Number(addon.price) > 0 ? `+${money(addon.price)}` : "Included") : "Sold out"}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
    );
  });
}

export function BuyBar({ product, buy }: { product: Product; buy: Buy }) {
  const money = useMoney();
  return (
    <div className="grid gap-3">
      {buy.error && <p className="notice notice-bad" role="alert">{buy.error}</p>}
      <div className="flex gap-2.5 sm:gap-3">
        <Quantity value={buy.quantity} onChange={buy.setQuantity} label={`How many ${product.name}`} disabled={!product.orderable} />
        <button type="button" className="btn flex-1 !min-h-[3.4rem] !px-3 whitespace-nowrap" onClick={buy.add} disabled={!product.orderable || buy.adding}>
          {product.orderable ? <><span>{buy.adding ? "Adding" : "Add to basket"}</span><span className="figure">{money(buy.total)}</span></> : "Not available today"}
        </button>
      </div>
    </div>
  );
}
