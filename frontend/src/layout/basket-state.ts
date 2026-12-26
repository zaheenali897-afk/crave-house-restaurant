import { useSyncExternalStore } from "react";

/** Which overlay is open: the basket, or the quick view of one product. */
type Overlay = { basket: boolean; quickView: string | null };
let state: Overlay = { basket: false, quickView: null };
const listeners = new Set<() => void>();
const set = (next: Partial<Overlay>) => { state = { ...state, ...next }; listeners.forEach((run) => run()); };

export const openBasket = () => set({ basket: true, quickView: null });
export const openQuickView = (slug: string) => set({ quickView: slug });
export const closeOverlays = () => { if (state.basket || state.quickView) set({ basket: false, quickView: null }); };
export const useOverlay = () => useSyncExternalStore((run) => { listeners.add(run); return () => listeners.delete(run); }, () => state);
