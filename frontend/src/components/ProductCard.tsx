import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { messageOf } from "@/lib/api";
import { useCartChange } from "@/lib/queries";
import type { ProductCard as Card } from "@/lib/types";
import { openBasket, openQuickView } from "@/layout/basket-state";
import { Picture } from "./Picture";
import { Price } from "./Price";
import css from "./ProductCard.module.css";

/** Adds straight away when there is nothing to choose, otherwise opens the options. */
export function AddButton({ product, wide }: { product: Card; wide?: boolean }) {
  const change = useCartChange();
  const [error, setError] = useState("");
  if (!product.orderable) return <span className="text-[0.9375rem] font-medium opacity-65">Sold out</span>;
  const act = async () => {
    if (product.has_options) return openQuickView(product.slug);
    try {
      setError("");
      await change.mutateAsync({ type: "add", line: { product_id: product.id } });
      openBasket();
    } catch (problem) { setError(messageOf(problem)); }
  };
  const label = product.has_options ? `Choose options for ${product.name}` : `Add ${product.name} to basket`;
  return (
    <>
      {wide
        ? <button type="button" className="btn btn-sm" onClick={act} disabled={change.isPending} aria-label={label}>{product.has_options ? "Choose" : "Add"}</button>
        : <button type="button" className={`${css.add} glass`} onClick={act} disabled={change.isPending} aria-label={label}><Plus size={20} strokeWidth={2.4} /></button>}
      {error && <p role="alert" className="field-error">{error}</p>}
    </>
  );
}

export function ProductCard({ product, sizes, className = "", tall }: { product: Card; sizes: string; className?: string; tall?: boolean }) {
  return (
    <article className={`${css.card} ${className}`} data-off={!product.orderable}>
      <div className={css.photo} data-tall={tall}>
        <Picture image={product.image} alt={product.image?.alt || product.name} sizes={sizes} className={css.img} />
        {product.hover_image && <Picture image={product.hover_image} alt="" sizes={sizes} className={css.second} />}
        {product.label && <span className={css.label}>{product.label}</span>}
        <div className={css.action}><AddButton product={product} /></div>
      </div>
      <div className="mt-4 grid justify-items-start gap-1">
        <h3 className="display display-sm"><Link to={`/menu/${product.slug}`} className={css.cover}>{product.name}</Link></h3>
        <Price now={product.from_price} was={product.compare_price} from={product.has_range} className="text-lg" />
      </div>
      {product.summary && <p className="muted mt-2 text-[0.9688rem] leading-snug">{product.summary}</p>}
    </article>
  );
}
