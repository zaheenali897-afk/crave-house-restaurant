import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { api, patch, post, remove, setCsrf } from "./api";
import type { Cart, Category, Fulfilment, HomeSection, Session, SiteData } from "./types";
import { money } from "./format";

export const sessionQuery = queryOptions({
  queryKey: ["session"],
  queryFn: async () => {
    const session = await api<Session>("session/");
    setCsrf(session.csrf);
    return session;
  },
  staleTime: Infinity,
});
export const siteQuery = queryOptions({ queryKey: ["site"], queryFn: () => api<SiteData>("site/"), staleTime: 60_000, refetchInterval: 300_000 });
export const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => api<{ sections: HomeSection[] }>("content/home/"), staleTime: 60_000 });
export const categoriesQuery = queryOptions({ queryKey: ["categories"], queryFn: () => api<Category[]>("catalog/categories/"), staleTime: 60_000 });

export const useSession = () => useQuery(sessionQuery);
export const useUser = () => useSession().data?.user ?? null;
/** Only used below the app gate, where the site data is already loaded. */
export const useSite = () => useQuery(siteQuery).data!;

export function useMoney() {
  const { restaurant } = useSite();
  return (value: string | number) => money(value, restaurant);
}

/** Signing in or out changes the token, the basket and everything personal. */
export function useSessionChange() {
  const client = useQueryClient();
  return (session: Session) => {
    setCsrf(session.csrf);
    client.setQueryData(sessionQuery.queryKey, session);
    client.removeQueries({ predicate: (q) => ["my-orders", "addresses", "my-reviews", "admin"].includes(String(q.queryKey[0])) });
    return client.invalidateQueries({ queryKey: ["cart"] });
  };
}

/* Delivery or pickup is remembered on this device, because it changes the price. */
const listeners = new Set<() => void>();
const readChoice = (): Fulfilment => { try { return localStorage.getItem("fulfilment") === "pickup" ? "pickup" : "delivery"; } catch { return "delivery"; } };
let choice: Fulfilment = readChoice();
export function setFulfilment(value: Fulfilment) {
  choice = value;
  try { localStorage.setItem("fulfilment", value); } catch { /* private mode: lasts for this visit */ }
  listeners.forEach((run) => run());
}
export const useFulfilment = () => useSyncExternalStore((run) => { listeners.add(run); return () => listeners.delete(run); }, () => choice);

export function useCart() {
  const fulfilment = useFulfilment();
  return useQuery({ queryKey: ["cart", fulfilment], queryFn: () => api<Cart>(`cart/?fulfilment=${fulfilment}`), placeholderData: (previous) => previous });
}

export type NewLine = { product_id: number; variation_id?: number | null; addon_ids?: number[]; quantity?: number };
type CartChange =
  | { type: "add"; line: NewLine }
  | { type: "update"; id: number; change: { quantity?: number; variation_id?: number; addon_ids?: number[] } }
  | { type: "remove"; id: number }
  | { type: "coupon"; code: string }
  | { type: "drop-coupon" };

export function useCartChange() {
  const client = useQueryClient();
  const fulfilment = useFulfilment();
  return useMutation({
    scope: { id: "cart" }, // one change at a time, in order
    mutationFn: (change: CartChange) => {
      const q = `?fulfilment=${fulfilment}`;
      switch (change.type) {
        case "add": return post<Cart>(`cart/items/${q}`, change.line);
        case "update": return patch<Cart>(`cart/items/${change.id}/${q}`, change.change);
        case "remove": return remove<Cart>(`cart/items/${change.id}/${q}`);
        case "coupon": return post<Cart>(`cart/coupon/${q}`, { code: change.code });
        case "drop-coupon": return remove<Cart>(`cart/coupon/${q}`);
      }
    },
    onSuccess: (cart) => client.setQueryData(["cart", fulfilment], cart),
  });
}
