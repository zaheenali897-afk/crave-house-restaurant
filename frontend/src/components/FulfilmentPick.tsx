import { setFulfilment, useFulfilment, useSite } from "@/lib/queries";
import type { Fulfilment } from "@/lib/types";

/** Asked in the basket and at checkout. What the kitchen has switched off is not offered. */
export function FulfilmentPick({ value }: { value: Fulfilment }) {
  const { delivery } = useSite();
  useFulfilment();
  const options = ([["delivery", "Delivery", delivery.delivery_enabled, delivery.delivery_minutes], ["pickup", "Pickup", delivery.pickup_enabled, delivery.pickup_minutes]] as const).filter((o) => o[2]);
  return (
    <fieldset>
      <legend className="sr-only">Delivery or pickup</legend>
      <div className="grid auto-cols-fr grid-flow-col rounded-control bg-ink/8 p-1">
        {options.map(([key, label, , minutes]) => (
          <label key={key} className={`grid place-items-center rounded-control px-3 py-2.5 text-center transition-colors has-focus-visible:outline-3 has-focus-visible:outline-cheddar ${value === key ? "bg-ink text-cream" : ""}`}>
            <input type="radio" name="fulfilment" className="sr-only" checked={value === key} onChange={() => setFulfilment(key)} />
            <span className="font-bold">{label}</span><span className="text-sm opacity-75">about {minutes} min</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
