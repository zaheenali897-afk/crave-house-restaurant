import { useMoney } from "@/lib/queries";

export function Price({ now, was, from, stacked, className = "" }: { now: string | number; was?: string | null; from?: boolean; stacked?: boolean; className?: string }) {
  const money = useMoney();
  return (
    <span className={`figure whitespace-nowrap ${stacked ? "flex flex-col-reverse" : ""} ${className}`}>
      {from && <span className="mr-1 text-[0.8em] font-medium opacity-70">from</span>}
      {was && <><span className="sr-only">Now </span></>}{money(now)}
      {was && <><span className="sr-only">, was </span><s className={stacked ? "mb-2 block text-[0.45em] font-medium opacity-60" : "ml-2 text-[0.82em] font-medium opacity-60"}>{money(was)}</s></>}
    </span>
  );
}
