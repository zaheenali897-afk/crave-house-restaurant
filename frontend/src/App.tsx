import { useQuery } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router";
import { Failed, Loading } from "./components/States";
import { ShopLayout } from "./layout/ShopLayout";
import { Maintenance } from "./layout/Maintenance";
import { sessionQuery, siteQuery, useUser } from "./lib/queries";

const Home = lazy(() => import("./home/Home"));
const Menu = lazy(() => import("./pages/Menu"));
const ProductPage = lazy(() => import("./pages/Product"));
const CartPage = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const OrderPage = lazy(() => import("./pages/Order"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Login = lazy(() => import("./account/Login"));
const Signup = lazy(() => import("./account/Signup"));
const Forgot = lazy(() => import("./account/Forgot"));
const Reset = lazy(() => import("./account/Reset"));
const Account = lazy(() => import("./account/Account"));
const Admin = lazy(() => import("./admin/Admin"));

function SignedIn({ children }: { children: ReactNode }) {
  const location = useLocation();
  return useUser() ? children : <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
}

export function App() {
  const session = useQuery(sessionQuery);
  const site = useQuery(siteQuery);
  const { pathname } = useLocation();
  const failure = (!session.data && session.error) || (!site.data && site.error);
  if (failure) return <Failed error={failure} retry={() => { session.refetch(); site.refetch(); }} />;
  if (!session.data || !site.data) return <div className="min-h-screen bg-deep" role="status" aria-label="Loading" />;

  const user = session.data.user;
  const isTeam = !!user && user.role !== "customer";
  if (site.data.site.maintenance_mode && !isTeam && !/^\/(admin|login)/.test(pathname)) return <Maintenance />;

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/admin/*" element={isTeam ? <Admin /> : user ? <Navigate to="/account" replace /> : <SignedIn>{null}</SignedIn>} />
          <Route element={<ShopLayout />}>
            <Route index element={<Home />} />
            <Route path="menu" element={<Menu />} />
            <Route path="menu/:slug" element={<ProductPage />} />
            <Route path="cart" element={<CartPage />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="order/:token" element={<OrderPage />} />
            <Route path="login" element={<Login />} />
            <Route path="signup" element={<Signup />} />
            <Route path="forgot-password" element={<Forgot />} />
            <Route path="reset-password/:uid/:token" element={<Reset />} />
            <Route path="account/*" element={<SignedIn><Account /></SignedIn>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </MotionConfig>
  );
}
