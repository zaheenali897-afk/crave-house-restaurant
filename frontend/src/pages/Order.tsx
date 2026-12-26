import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { OrderView } from "@/components/OrderView";
import { Failed, Loading } from "@/components/States";
import { api, ApiError, messageOf, post } from "@/lib/api";
import { useSite, useUser } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";
import type { Order } from "@/lib/types";
import NotFound from "./NotFound";

export default function OrderPage() {
  const { token = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const { site } = useSite();
  const user = useUser();
  const back = params.get("payment");
  const { data: order, error, refetch } = useQuery({
    queryKey: ["order", token, back],
    queryFn: () => api<Order>(`orders/${token}/${back === "return" ? "?payment=return" : ""}`),
    refetchInterval: (q) => (q.state.data && ["completed", "cancelled"].includes(q.state.data.status) ? false : 20_000),
  });
  const pay = useMutation({ mutationFn: () => post<{ payment_url: string }>(`orders/${token}/pay/`), onSuccess: (r) => location.assign(r.payment_url), onError: () => refetch() });
  usePageMeta(order ? `Order ${order.number} | ${site.site_name}` : `Order | ${site.site_name}`);
  useEffect(() => { if (back === "return" && order?.payment_status === "paid") setParams({}, { replace: true }); }, [back, order?.payment_status]);

  if (error instanceof ApiError && error.status === 404) return <NotFound what="order" />;
  if (error && !order) return <Failed error={error} retry={refetch} />;
  if (!order) return <Loading />;

  const owes = order.payment_method === "online" && order.payment_status !== "paid" && order.payment_status !== "refunded" && order.status !== "cancelled";
  const title = order.status === "cancelled" ? "This order was cancelled." : order.status === "completed" ? "Hope it hit the spot." : owes ? "One step left: payment." : `Thank you, ${order.customer_name.split(" ")[0]}.`;
  return (
    <div className="wrap pt-[calc(var(--head)+3rem)] pb-[var(--section)]">
      <h1 className="display display-xl max-w-5xl">{title}</h1>
      {owes && (
        <div className="notice notice-warn mt-8 flex max-w-2xl flex-wrap items-center justify-between gap-4 !p-5 text-lg">
          <p>{back === "cancelled" ? "The payment was not finished. " : back === "return" ? "The payment is not confirmed yet. If you have paid, this page updates by itself. " : ""}The kitchen starts once your payment is confirmed.</p>
          <button type="button" className="btn" onClick={() => pay.mutate()} disabled={pay.isPending}>{pay.isPending ? "Opening" : "Pay now"}</button>
          {pay.isError && <p role="alert" className="w-full">{messageOf(pay.error)}</p>}
        </div>
      )}
      <div className="mt-10"><OrderView order={order} /></div>
      <div className="mt-12 flex flex-wrap gap-3">
        <Link to="/menu" className="btn">Order something else</Link>
        {!user && order.status !== "cancelled" && <Link to="/signup" className="btn btn-line">Create an account</Link>}
      </div>
    </div>
  );
}
