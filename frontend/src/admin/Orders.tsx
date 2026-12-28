import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bell, BellOff } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { api } from "@/lib/api";
import type { Page } from "@/lib/types";
import { OrderTable, type AdminOrderRow } from "./Dashboard";
import { Head, Nothing, Pager, Problem, Wait } from "./ui";

const STATES = [["", "All"], ["active", "In progress"], ["pending", "Pending"], ["confirmed", "Confirmed"], ["preparing", "Preparing"], ["ready", "Ready"], ["out_for_delivery", "Out for delivery"], ["completed", "Completed"], ["cancelled", "Cancelled"]];

export function useFilters() {
  const [params, setParams] = useSearchParams();
  const set = (key: string, value: string) => setParams((now) => { const next = new URLSearchParams(now); if (value) next.set(key, value); else next.delete(key); if (key !== "page") next.delete("page"); return next; }, { replace: true });
  return { params, set, get: (key: string) => params.get(key) ?? "" };
}

export default function Orders() {
  const { params, set, get } = useFilters();
  const [sound, setSound] = useState(() => localStorage.getItem("order-sound") === "on");
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "orders", params.toString()], queryFn: () => api<Page<AdminOrderRow>>(`admin/orders/?${params}`), refetchInterval: 15_000, placeholderData: keepPreviousData });
  const flip = () => { localStorage.setItem("order-sound", sound ? "off" : "on"); setSound(!sound); };
  return (
    <>
      <Head title="Orders"><button type="button" className="btn btn-line" aria-pressed={sound} onClick={flip}>{sound ? <Bell size={16} /> : <BellOff size={16} />}{sound ? "Sound on" : "Sound off"}</button></Head>
      <div className="adm-tabs mb-3" role="group" aria-label="Status">{STATES.map(([v, l]) => <button key={v} type="button" aria-pressed={get("status") === v} onClick={() => set("status", v)}>{l}</button>)}</div>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-[1fr_10rem_10rem_10rem_10rem]">
        <input type="search" className="input col-span-2 lg:col-span-1" placeholder="Number, name, phone or email" aria-label="Search orders" defaultValue={get("q")} onChange={(e) => set("q", e.target.value)} />
        <select className="input" aria-label="Payment" value={get("payment")} onChange={(e) => set("payment", e.target.value)}><option value="">Any payment</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="refunded">Refunded</option></select>
        <select className="input" aria-label="Delivery or pickup" value={get("fulfilment")} onChange={(e) => set("fulfilment", e.target.value)}><option value="">Delivery or pickup</option><option value="delivery">Delivery</option><option value="pickup">Pickup</option></select>
        <input type="date" className="input" aria-label="From" value={get("from")} max={get("to") || undefined} onChange={(e) => set("from", e.target.value)} />
        <input type="date" className="input" aria-label="Until" value={get("to")} min={get("from") || undefined} onChange={(e) => set("to", e.target.value)} />
      </div>
      {error && !data ? <Problem error={error} retry={refetch} /> : !data ? <Wait /> : <div className="adm-panel overflow-x-auto">{data.count ? <OrderTable rows={data.results} /> : <Nothing>{params.size ? "No orders match this." : "No orders yet."}</Nothing>}<Pager page={data} set={(n) => set("page", String(n))} /></div>}
    </>
  );
}
