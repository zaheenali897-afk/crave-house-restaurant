import { Link } from "react-router";
import { Go } from "@/components/Go";
import { useSite } from "@/lib/queries";
import { gsap, MOVES, useMotion } from "@/lib/motion";
import css from "./Footer.module.css";

export function Footer() {
  const { site, restaurant, links } = useSite();
  const social = ([["Instagram", site.instagram_url], ["Facebook", site.facebook_url], ["TikTok", site.tiktok_url], ["YouTube", site.youtube_url], ["X", site.x_url]] as const).filter(([, url]) => url);
  const ref = useMotion<HTMLElement>((scope, media) => {
    media.add(MOVES, () => {
      gsap.fromTo(scope.querySelector("[data-name]"), { fontStretch: "62%", scaleY: 1.5 }, {
        fontStretch: "125%", scaleY: 1, ease: "none", scrollTrigger: { trigger: scope, start: "top bottom", end: "bottom bottom", scrub: true },
      });
    });
  }, [site.site_name]);
  return (
    <footer ref={ref} className="overflow-clip bg-ink text-cream">
      <div className="wrap grid gap-12 pt-20 pb-14 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          {site.footer_text && <p className="display display-md max-w-md">{site.footer_text}</p>}
          <Link to="/menu" className="btn mt-7">Order now</Link>
        </div>
        <ul className="grid content-start gap-1">
          {links.footer.map((link) => <li key={link.id}><Go to={link.url} className={css.link}>{link.label}</Go></li>)}
        </ul>
        <address className="grid content-start gap-1 not-italic">
          {restaurant.phone && <a className={css.link} href={`tel:${restaurant.phone.replace(/[^\d+]/g, "")}`}>{restaurant.phone}</a>}
          {restaurant.whatsapp && <a className={css.link} href={`https://wa.me/${restaurant.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>}
          {restaurant.email && <a className={css.link} href={`mailto:${restaurant.email}`}>{restaurant.email}</a>}
          {restaurant.address && <span className="py-1.5">{restaurant.address}{restaurant.city && `, ${restaurant.city}`}</span>}
          {social.map(([name, url]) => <a key={name} className={css.link} href={url} target="_blank" rel="noreferrer">{name}</a>)}
        </address>
      </div>
      {site.footer_note && <p className="wrap muted pb-8 text-sm">{site.footer_note}</p>}
      <p data-name aria-hidden className={css.name} style={{ "--n": Math.max(6, site.site_name.length) } as React.CSSProperties}>{site.site_name}</p>
    </footer>
  );
}
