import { Symbol } from "@/components/Mark";
import { useSite } from "@/lib/queries";

export function Maintenance() {
  const { site, restaurant } = useSite();
  return (
    <main className="wrap flex min-h-dvh flex-col justify-between bg-tomato py-10 text-cream">
      <Symbol className="h-12 w-auto self-start" />
      <div>
        <h1 className="display display-xl">{site.site_name}</h1>
        <p className="measure mt-6 text-xl">{site.maintenance_message || "We will be back shortly."}</p>
        {restaurant.phone && <a className="link mt-4 inline-block text-xl" href={`tel:${restaurant.phone}`}>{restaurant.phone}</a>}
      </div>
    </main>
  );
}
