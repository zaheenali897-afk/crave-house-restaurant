import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, BadgePercent, ClipboardList, House, Image, LayoutDashboard, Link2, LogOut, Mail, Megaphone, Menu, MessageSquareText, Settings, Shapes, SquarePlus, TicketPercent, UsersRound, UtensilsCrossed, X, type LucideIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router";
import { Symbol } from "@/components/Mark";
import { api, post } from "@/lib/api";
import { useSessionChange, useSite, useUser } from "@/lib/queries";
import type { Session } from "@/lib/types";
import { clearUnsaved, hasUnsaved, say, Toasts, Wait } from "./ui";
import "./admin.css";

const Dashboard = lazy(() => import("./Dashboard"));
const Orders = lazy(() => import("./Orders"));
const OrderDetail = lazy(() => import("./OrderDetail"));
const Products = lazy(() => import("./Products"));
const ProductForm = lazy(() => import("./ProductForm"));
const People = lazy(() => import("./Customers"));
const Person = lazy(() => import("./Customers").then((m) => ({ default: m.Customer })));
const Reviews = lazy(() => import("./Reviews"));
const Homepage = lazy(() => import("./Homepage"));
const Section = lazy(() => import("./Homepage").then((m) => ({ default: m.EditSection })));
const Media = lazy(() => import("./media"));
const lists = () => import("./Lists");
const Categories = lazy(() => lists().then((m) => ({ default: m.Categories })));
const Addons = lazy(() => lists().then((m) => ({ default: m.Addons })));
const Coupons = lazy(() => lists().then((m) => ({ default: m.Coupons })));
const Promotions = lazy(() => lists().then((m) => ({ default: m.Promotions })));
const Banners = lazy(() => lists().then((m) => ({ default: m.Banners })));
const Navigation = lazy(() => lists().then((m) => ({ default: m.Navigation })));
const Subscribers = lazy(() => lists().then((m) => ({ default: m.Subscribers })));
const Setup = lazy(() => import("./Settings"));

type Item = { to: string; label: string; icon: LucideIcon; count?: "pending_orders" | "pending_reviews"; end?: boolean };
const GROUPS: Item[][] = [
  [{ to: "/admin", label: "Overview", icon: LayoutDashboard, end: true }, { to: "/admin/orders", label: "Orders", icon: ClipboardList, count: "pending_orders" }, { to: "/admin/customers", label: "Customers", icon: UsersRound }, { to: "/admin/reviews", label: "Reviews", icon: MessageSquareText, count: "pending_reviews" }],
  [{ to: "/admin/products", label: "Products", icon: UtensilsCrossed }, { to: "/admin/categories", label: "Categories", icon: Shapes }, { to: "/admin/addons", label: "Add-ons", icon: SquarePlus }],
  [{ to: "/admin/homepage", label: "Homepage", icon: House }, { to: "/admin/navigation", label: "Links", icon: Link2 }, { to: "/admin/banners", label: "Banners", icon: Megaphone }, { to: "/admin/media", label: "Pictures", icon: Image }],
  [{ to: "/admin/coupons", label: "Coupons", icon: TicketPercent }, { to: "/admin/promotions", label: "Promotions", icon: BadgePercent }, { to: "/admin/subscribers", label: "Subscribers", icon: Mail }],
];

function chime() {
  try {
    const audio = new AudioContext();
    [660, 880].forEach((pitch, i) => {
      const tone = audio.createOscillator(), level = audio.createGain();
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(0.0001, audio.currentTime + i * 0.18);
      level.gain.exponentialRampToValueAtTime(0.2, audio.currentTime + i * 0.18 + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + i * 0.18 + 0.4);
      tone.connect(level).connect(audio.destination);
      tone.start(audio.currentTime + i * 0.18);
      tone.stop(audio.currentTime + i * 0.18 + 0.45);
      tone.onended = () => { if (i === 1) audio.close(); };
    });
  } catch { /* The browser blocks sound until the page has been clicked; the message still shows. */ }
}

export default function Admin() {
  const user = useUser()!;
  const { site } = useSite();
  const change = useSessionChange();
  const go = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const kitchen = user.role === "kitchen";
  const { data: queue } = useQuery({ queryKey: ["admin", "queue"], queryFn: () => api<{ pending_orders: number; pending_reviews: number; newest_order: number }>("admin/queue/"), refetchInterval: 15_000 });

  const newest = useRef<number | null>(null);
  useEffect(() => {
    if (!queue) return;
    if (newest.current !== null && queue.newest_order > newest.current) {
      say("A new order came in", { link: `/admin/orders/${queue.newest_order}` });
      if (localStorage.getItem("order-sound") === "on") chime();
    }
    newest.current = queue.newest_order;
  }, [queue]);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const guard = (e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a");
    if (!link || link.target === "_blank" || !hasUnsaved()) return;
    if (window.confirm("Leave without saving your changes?")) clearUnsaved(); else { e.preventDefault(); e.stopPropagation(); }
  };
  const leave = async () => { const session = await post<Session>("auth/logout/"); go("/login", { replace: true }); await change(session); };
  const groups = kitchen ? [[GROUPS[0][1]]] : GROUPS;

  return (
    <div className="adm lg:pl-60" onClickCapture={guard}>
      <header className="adm-top adm-side sticky top-0 z-30 flex h-14 items-center justify-between px-4 lg:hidden">
        <span className="flex items-center gap-2.5 font-bold"><Symbol className="h-5 text-[#f0623f]" />{site.site_name}</span>
        <button type="button" className="icon-btn" aria-expanded={open} aria-controls="adm-side" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>{open ? <X size={21} /> : <Menu size={21} />}</button>
      </header>
      {open && <div className="fixed inset-0 z-30 bg-ink/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside id="adm-side" className={`adm-side fixed inset-y-0 left-0 z-40 flex w-60 flex-col overflow-y-auto transition-[translate,visibility] duration-200 lg:visible lg:translate-x-0 ${open ? "" : "invisible -translate-x-full"}`}>
        <Link to="/admin" className="flex items-center gap-2.5 px-5 pt-5 pb-4 text-[1.0625rem] font-[850] tracking-[-0.03em]" style={{ fontStretch: "112%" }}><Symbol className="h-6 text-[#f0623f]" />{site.site_name}</Link>
        <nav className="adm-nav grid gap-4 px-3" aria-label="Dashboard">
          {groups.map((group, i) => <ul key={i} className="grid gap-0.5">{group.map(({ to, label, icon: Icon, count, end }) => <li key={to}><NavLink to={to} end={end}><Icon size={18} strokeWidth={1.9} />{label}{count && !!queue?.[count] && <span className="adm-count" aria-label={`${queue[count]} waiting`}>{queue[count]}</span>}</NavLink></li>)}</ul>)}
        </nav>
        <div className="adm-nav mt-auto grid gap-0.5 border-t border-cream/12 px-3 py-3">
          {user.role === "owner" && <NavLink to="/admin/settings"><Settings size={18} strokeWidth={1.9} />Settings</NavLink>}
          <a href="/" target="_blank" rel="noreferrer"><ArrowUpRight size={18} strokeWidth={1.9} />View site</a>
          <button type="button" onClick={leave} className="flex min-h-[2.6rem] items-center gap-3 rounded-control px-[0.8rem] font-medium text-cream/75 hover:bg-cream/7 hover:text-cream"><LogOut size={18} strokeWidth={1.9} />Sign out<span className="ml-auto max-w-20 truncate text-sm opacity-70">{user.name.split(" ")[0]}</span></button>
        </div>
      </aside>
      <main className="mx-auto max-w-[88rem] px-4 py-7 sm:px-7 lg:px-9 lg:py-9">
        <Suspense fallback={<Wait />}>
          <Routes>
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            {kitchen ? <Route path="*" element={<Navigate to="/admin/orders" replace />} /> : (
              <>
                <Route index element={<Dashboard />} />
                <Route path="products" element={<Products />} /><Route path="products/new" element={<ProductForm key="new" />} /><Route path="products/:id" element={<ProductForm />} />
                <Route path="categories" element={<Categories />} /><Route path="addons" element={<Addons />} />
                <Route path="customers" element={<People />} /><Route path="customers/:id" element={<Person />} />
                <Route path="reviews" element={<Reviews />} />
                <Route path="coupons" element={<Coupons />} /><Route path="promotions" element={<Promotions />} /><Route path="banners" element={<Banners />} /><Route path="subscribers" element={<Subscribers />} />
                <Route path="homepage" element={<Homepage />} /><Route path="homepage/:id" element={<Section />} />
                <Route path="navigation" element={<Navigation />} /><Route path="media" element={<Media />} />
                {user.role === "owner" && <Route path="settings/*" element={<Setup />} />}
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </>
            )}
          </Routes>
        </Suspense>
      </main>
      <Toasts />
    </div>
  );
}
