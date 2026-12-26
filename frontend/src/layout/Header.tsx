import { Menu as MenuIcon, ShoppingBag, UserRound, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Go } from "@/components/Go";
import { Mark } from "@/components/Mark";
import { holdScroll } from "@/lib/motion";
import { useCart, useSite, useUser } from "@/lib/queries";
import { openBasket } from "./basket-state";
import css from "./Header.module.css";

export function Header() {
  const { links, announcement, taking_orders } = useSite();
  const user = useUser();
  const { data: cart } = useCart();
  const { pathname } = useLocation();
  const [solid, setSolid] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const onHome = pathname === "/";
  const current = links.header.find((l) => l.url !== "/" && pathname.startsWith(l.url.split(/[?#]/)[0]) && l.url.startsWith("/") && !/[?#]/.test(l.url))?.id ?? null;
  const count = cart?.count ?? 0;
  const strip = taking_orders ? announcement : null;

  useEffect(() => {
    let last = scrollY;
    const read = () => {
      const now = scrollY;
      // On the homepage the bar stays clear until the opening scene has ended.
      const scene = document.querySelector<HTMLElement>("[data-opening]");
      setSolid(scene ? scene.dataset.tone === "light" || scene.getBoundingClientRect().bottom < 80 : now > 12);
      if (Math.abs(now - last) > 6) { setHidden(now > last && now > 400); last = now; }
    };
    read();
    addEventListener("scroll", read, { passive: true });
    return () => removeEventListener("scroll", read);
  }, [pathname]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const release = holdScroll();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    addEventListener("keydown", key);
    return () => { release(); removeEventListener("keydown", key); };
  }, [open]);

  return (
    <header className={css.header} data-solid={solid || !onHome} data-hidden={hidden && !open} data-open={open} data-nav>
      {!taking_orders
        ? <p data-notice className={css.strip}>We are not taking orders right now. You can still look through the menu.</p>
        : strip && <p data-notice className={css.strip}>{strip.title}{strip.text && <span className="hidden font-normal sm:inline"> {strip.text}</span>} {strip.link && <Go to={strip.link} className="link">{strip.button_label || "See more"}</Go>}</p>}
      <div className={css.bar}>
        <Link to="/" aria-label="Home" className="relative z-10"><Mark tone={(solid || !onHome) && !open ? "text-tomato" : ""} /></Link>
        <nav aria-label="Main" className={css.links} onMouseLeave={() => setHovered(null)}>
          {links.header.map((link) => (
            <span key={link.id} className="relative" onMouseEnter={() => setHovered(link.id)}>
              <Go to={link.url} className={css.link}>{link.label}</Go>
              {(hovered ?? current) === link.id && <motion.span layoutId="nav-line" className={css.line} transition={{ type: "spring", stiffness: 480, damping: 38 }} />}
            </span>
          ))}
        </nav>
        <div className="relative z-10 flex items-center gap-1">
          <Link to={user ? "/account" : "/login"} className="icon-btn" aria-label={user ? "Your account" : "Sign in"}><UserRound size={22} /></Link>
          <button type="button" className={css.basket} onClick={openBasket} aria-label={`Basket, ${count} ${count === 1 ? "item" : "items"}`}>
            <ShoppingBag size={21} />
            {count > 0 && <motion.span key={count} initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="figure text-lg leading-none">{count}</motion.span>}
          </button>
          <button type="button" className="icon-btn lg:!hidden" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>{open ? <X size={24} /> : <MenuIcon size={24} />}</button>
        </div>
      </div>
      <nav id="mobile-menu" aria-label="Mobile" className={css.sheet} inert={!open} data-lenis-prevent>
        <ul>
          {links.header.map((link, i) => <li key={link.id} style={{ "--i": i } as React.CSSProperties}><Go to={link.url} onClick={() => setOpen(false)}>{link.label}</Go></li>)}
        </ul>
        <Link to="/menu" className="btn btn-cream w-full" onClick={() => setOpen(false)}>Order now</Link>
      </nav>
    </header>
  );
}
