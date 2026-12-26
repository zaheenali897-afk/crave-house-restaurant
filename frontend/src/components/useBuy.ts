import { useMemo, useState } from "react";
import { messageOf } from "@/lib/api";
import { useCartChange } from "@/lib/queries";
import type { Product } from "@/lib/types";
import { openBasket } from "@/layout/basket-state";

/** Size, extras and quantity for one product. The sum shown here is a preview; Django prices the real line. */
export function useBuy(product: Product, onAdded?: () => void) {
  const change = useCartChange();
  const sizes = product.variations;
  const [variationId, setVariationId] = useState<number | null>(() => {
    const open = sizes.filter((v) => v.is_available);
    return (open.find((v) => v.is_default) ?? open[0])?.id ?? null;
  });
  const [addons, setAddons] = useState<number[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const variation = sizes.find((v) => v.id === variationId) ?? null;

  const unit = useMemo(() => {
    const extras = product.addon_groups.flatMap((g) => g.addons).filter((a) => addons.includes(a.id));
    return Number(variation?.current_price ?? product.current_price) + extras.reduce((sum, a) => sum + Number(a.price), 0);
  }, [product, variation, addons]);

  function toggle(groupId: number, addonId: number) {
    const group = product.addon_groups.find((g) => g.id === groupId)!;
    const mine = group.addons.map((a) => a.id);
    setError("");
    setAddons((now) => {
      if (now.includes(addonId)) return now.filter((id) => id !== addonId);
      const picked = now.filter((id) => mine.includes(id));
      if (group.max_select === 1) return [...now.filter((id) => !mine.includes(id)), addonId];
      return picked.length >= group.max_select ? now : [...now, addonId];
    });
  }
  const pickedIn = (groupId: number) => {
    const group = product.addon_groups.find((g) => g.id === groupId)!;
    return group.addons.filter((a) => addons.includes(a.id)).length;
  };

  async function add() {
    const missing = product.addon_groups.find((g) => pickedIn(g.id) < g.min_select);
    if (missing) {
      setError(`${missing.name.replace(/[ ?!.:]+$/, "")}: choose ${missing.min_select === 1 ? "one" : `at least ${missing.min_select}`}.`);
      document.getElementById(`group-${missing.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    setError("");
    try {
      await change.mutateAsync({ type: "add", line: { product_id: product.id, variation_id: variationId, addon_ids: addons, quantity } });
      onAdded?.();
      openBasket();
    } catch (problem) {
      setError(messageOf(problem));
    }
  }

  return { variation, variationId, setVariationId, addons, toggle, pickedIn, quantity, setQuantity, unit, total: unit * quantity, add, adding: change.isPending, error };
}
export type Buy = ReturnType<typeof useBuy>;
