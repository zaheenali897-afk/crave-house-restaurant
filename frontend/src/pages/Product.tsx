import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Expand } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { AddonPicker, BuyBar, SizePicker } from "@/components/BuyOptions";
import { Dialog } from "@/components/Dialog";
import { Picture } from "@/components/Picture";
import { Price } from "@/components/Price";
import { ProductCard } from "@/components/ProductCard";
import { Rise } from "@/components/Rise";
import { Stars } from "@/components/Stars";
import { Failed, Loading } from "@/components/States";
import { useBuy } from "@/components/useBuy";
import { productQuery } from "@/layout/QuickView";
import { ApiError } from "@/lib/api";
import { showDate } from "@/lib/format";
import { useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { Picture as Image, ProductPage as Data } from "@/lib/types";
import NotFound from "./NotFound";

export default function ProductPage() {
  const { slug = "" } = useParams();
  const { data, error, refetch } = useQuery(productQuery(slug));
  if (error instanceof ApiError && error.status === 404) return <NotFound what="dish" />;
  if (error && !data) return <Failed error={error} retry={refetch} />;
  if (!data) return <Loading />;
  return <View key={data.product.id} data={data} />;
}

function View({ data: { product, related, reviews, rating } }: { data: Data }) {
  const { site, delivery } = useSite();
  const buy = useBuy(product);
  const own = buy.variation?.image;
  const images = [own, product.image, ...product.gallery].filter((p, i, all): p is Image => !!p && all.findIndex((q) => q?.id === p.id) === i);
  const [shown, setShown] = useState(0);
  const [zoom, setZoom] = useState(false);
  const index = Math.min(shown, Math.max(0, images.length - 1));
  usePageMeta(product.seo_title || `${product.name} | ${site.site_name}`, product.seo_description || product.summary);
  // A size with its own photo brings that photo to the front.
  useEffect(() => setShown(0), [own?.id]);
  const now = buy.variation ?? product;
  const minutes = Math.max(product.prep_minutes ?? 0, delivery.delivery_enabled ? delivery.delivery_minutes : delivery.pickup_minutes);

  return (
    <article>
      <div className="grid lg:grid-cols-[1.25fr_1fr]">
        <div className="lg:sticky lg:top-0 lg:h-screen lg:self-start">
          <div className="relative h-[62svh] overflow-hidden bg-cream-2 lg:h-full">
            {images.map((image, i) => (
              <div key={image.id} className="absolute inset-0 transition-[clip-path] duration-700 ease-cut" style={{ clipPath: i <= index ? "inset(0)" : "inset(0 0 0 100%)" }} aria-hidden={i !== index}>
                <Picture image={image} alt={image.alt || product.name} sizes="(min-width: 1024px) 56vw, 100vw" priority={i === 0} className="h-full w-full object-cover" />
              </div>
            ))}
            {images.length > 0 && <button type="button" className="icon-btn absolute right-4 bottom-4 !bg-paper" onClick={() => setZoom(true)} aria-label="See the photo in full"><Expand size={20} /></button>}
            {images.length > 1 && (
              <ul className="absolute bottom-4 left-4 flex gap-2" aria-label="Photos">
                {images.map((image, i) => <li key={image.id}><button type="button" onClick={() => setShown(i)} aria-label={`Photo ${i + 1}`} aria-current={i === index} className={`block border-2 ${i === index ? "border-paper" : "border-transparent opacity-80 hover:opacity-100"}`}><Picture image={image} alt="" sizes="64px" className="h-14 w-14 object-cover sm:h-16 sm:w-16" /></button></li>)}
              </ul>
            )}
          </div>
        </div>
        <div className="grid content-start gap-8 px-[var(--gutter)] pt-9 pb-16 lg:px-[4.5vw] lg:pt-[calc(var(--head)+3rem)]">
          <div>
            <Link to={`/menu?category=${product.category.slug}`} className="link inline-block py-1 font-semibold">{product.category.name}</Link>
            <Rise text={product.name} as="h1" className="display display-lg mt-3" now by="word" />
            {product.summary && <p className="mt-4 text-xl leading-snug">{product.summary}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
              <Price now={now.current_price} was={now.sale_price ? now.price : null} className="text-3xl" />
              {rating.count > 0 && <a href="#reviews" className="inline-flex items-center gap-2"><Stars value={rating.average ?? 0} /><span className="link">{rating.count} {rating.count === 1 ? "review" : "reviews"}</span></a>}
            </div>
            {!product.orderable ? <p className="notice notice-warn mt-5">Not available today.</p>
              : product.stock_left !== null && <p className="notice notice-warn mt-5">Only {product.stock_left} left today.</p>}
          </div>
          <SizePicker product={product} buy={buy} />
          <AddonPicker product={product} buy={buy} />
          <div className="sticky bottom-0 z-20 -mx-[var(--gutter)] bg-cream px-[var(--gutter)] py-3 lg:static lg:mx-0 lg:p-0"><BuyBar product={product} buy={buy} /></div>
          <p className="muted -mt-3">{delivery.delivery_enabled ? "Usually at your door" : "Usually ready to collect"} in about {minutes} minutes.</p>
          <div className="border-t rule">
            {product.description && <Fold title="About this dish" open>{product.description}</Fold>}
            {product.ingredients && <Fold title="Ingredients">{product.ingredients}</Fold>}
            {product.allergens && <Fold title="Allergens">{product.allergens}</Fold>}
          </div>
        </div>
      </div>

      {reviews.length > 0 && (
        <section id="reviews" className="wrap border-t rule py-[calc(var(--section)*0.7)]">
          <h2 className="display display-lg mb-10">Reviews</h2>
          <ul className="columns-1 gap-10 md:columns-2 xl:columns-3">
            {reviews.map((r) => <li key={r.id} className="mb-10 break-inside-avoid"><Stars value={r.rating} /><p className="mt-3 text-lg">{r.body}</p><p className="muted mt-3 text-[0.9688rem]"><strong className="font-bold">{r.name}</strong>, {showDate(r.created_at)}{r.is_verified && ". Verified order"}</p></li>)}
          </ul>
        </section>
      )}
      {related.length > 0 && (
        <section className="wrap border-t rule py-[calc(var(--section)*0.7)]">
          <h2 className="display display-lg mb-8">Goes well with it</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-9 lg:grid-cols-4 lg:gap-x-7">{related.map((p) => <ProductCard key={p.id} product={p} sizes="(min-width: 1024px) 23vw, 46vw" />)}</div>
        </section>
      )}

      <Dialog open={zoom} onClose={() => setZoom(false)} title={`Photos of ${product.name}`} kind="bare" hideTitle>
        <div className="grid h-full place-items-center p-4"
          onKeyDown={(e) => { if (e.key === "ArrowRight") setShown((index + 1) % images.length); if (e.key === "ArrowLeft") setShown((index - 1 + images.length) % images.length); }}>
          <Picture image={images[index]} alt={images[index]?.alt || product.name} sizes="100vw" priority className="max-h-[calc(100dvh-2rem)] w-auto max-w-full object-contain" />
          {images.length > 1 && <div className="absolute inset-x-4 bottom-4 flex justify-center gap-2">
            <button type="button" className="icon-btn !bg-paper !text-ink" onClick={() => setShown((index - 1 + images.length) % images.length)} aria-label="Previous photo"><ArrowLeft size={20} /></button>
            <button type="button" className="icon-btn !bg-paper !text-ink" onClick={() => setShown((index + 1) % images.length)} aria-label="Next photo"><ArrowRight size={20} /></button>
          </div>}
        </div>
      </Dialog>
    </article>
  );
}

function Fold({ title, children, open }: { title: string; children: string; open?: boolean }) {
  return (
    <details open={open} className="group border-b rule">
      <summary className="flex min-h-14 list-none items-center justify-between text-lg font-bold [&::-webkit-details-marker]:hidden">{title}<span aria-hidden className="relative h-4 w-4 before:absolute before:top-1/2 before:h-0.5 before:w-4 before:bg-current after:absolute after:left-1/2 after:h-4 after:w-0.5 after:-translate-x-1/2 after:bg-current after:transition-transform group-open:after:scale-y-0" /></summary>
      <p className="max-w-prose pb-6 whitespace-pre-line">{children}</p>
    </details>
  );
}
