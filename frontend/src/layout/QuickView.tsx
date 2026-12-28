import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { AddonPicker, BuyBar, SizePicker } from "@/components/BuyOptions";
import { Dialog } from "@/components/Dialog";
import { Picture } from "@/components/Picture";
import { useBuy } from "@/components/useBuy";
import { api, messageOf } from "@/lib/api";
import type { Product, ProductPage } from "@/lib/types";
import { closeOverlays, useOverlay } from "./basket-state";

export const productQuery = (slug: string) => ({ queryKey: ["product", slug], queryFn: () => api<ProductPage>(`catalog/products/${slug}/`) });

export function QuickView() {
  const { quickView: slug } = useOverlay();
  const { data, error } = useQuery({ ...productQuery(slug ?? ""), enabled: !!slug });
  return (
    <Dialog open={!!slug} onClose={closeOverlays} title={data?.product.name ?? "Product"} width="60rem" hideTitle>
      {data ? <Content key={data.product.id} product={data.product} /> : <p className="p-10 text-center" role="status">{error ? messageOf(error) : "Loading"}</p>}
    </Dialog>
  );
}

function Content({ product }: { product: Product }) {
  const buy = useBuy(product);
  return (
    <div className="grid md:grid-cols-[1fr_1.1fr]">
      <Picture image={buy.variation?.image ?? product.image} alt={product.name} sizes="(min-width: 768px) 27rem, 100vw" priority className="aspect-[4/3] h-full w-full object-cover md:aspect-auto" />
      <div className="grid content-start gap-6 p-6 md:max-h-[85dvh] md:overflow-y-auto md:p-8">
        <div>
          <h2 className="display display-md pr-10">{product.name}</h2>
          <p className="muted mt-2">{product.summary}</p>
          <Link to={`/menu/${product.slug}`} className="link mt-1 inline-block py-1 text-[0.9688rem]">Full details</Link>
        </div>
        <SizePicker product={product} buy={buy} />
        <AddonPicker product={product} buy={buy} />
        <div className="sticky -bottom-6 -mx-6 -mb-6 bg-raised px-6 pt-3 pb-6 md:-bottom-8 md:-mx-8 md:-mb-8 md:px-8 md:pb-7"><BuyBar product={product} buy={buy} /></div>
      </div>
    </div>
  );
}
