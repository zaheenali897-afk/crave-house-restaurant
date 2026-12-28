import { Suspense, useEffect, useLayoutEffect } from "react";
import { Outlet, useLocation, useNavigationType } from "react-router";
import room from "@/assets/room.webp";
import { Loading } from "@/components/States";
import { jumpToTop, ScrollTrigger, useSmoothScroll } from "@/lib/motion";
import { closeOverlays } from "./basket-state";
import { Basket } from "./Basket";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { QuickView } from "./QuickView";

export function ShopLayout() {
  const { pathname } = useLocation();
  const how = useNavigationType();
  useSmoothScroll();
  useLayoutEffect(() => {
    closeOverlays();
    if (how !== "POP") jumpToTop();
  }, [pathname, how]);
  useEffect(() => {
    // Late fonts change text heights, which moves every trigger below them.
    document.fonts?.ready.then(() => ScrollTrigger.refresh(true));
  }, [pathname]);
  return (
    <>
      <a href="#main" className="btn fixed top-2 left-2 z-[60] -translate-y-20 focus:translate-y-0">Skip to content</a>
      {/* Behind every page: folds of black glass in red light. The glass panels blur this. */}
      <img src={room} alt="" aria-hidden className="pointer-events-none fixed inset-0 -z-10 h-full w-full max-w-none object-cover opacity-45" />
      <Header />
      <main id="main" tabIndex={-1} className="outline-none"><Suspense fallback={<Loading />}><Outlet /></Suspense></main>
      <Footer />
      <Basket />
      <QuickView />
    </>
  );
}
