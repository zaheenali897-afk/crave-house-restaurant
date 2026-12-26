import { useMoney } from "@/lib/queries";

export function Price({ now, was, from, className = "" }: { now: string | number; was?: string | null; from?: boolean; className?: string }) {
  const money = useMoney();
  return (
    <span className={`figure whitespace-nowrap ${className}`}>
      {from && <span className="mr-1 text-[0.8em] font-medium opacity-70">from</span>}
      {was && <><span className="sr-only">Now </span></>}{money(now)}
      {was && <><span className="sr-only">, was </span><s className="ml-2 text-[0.82em] font-medium opacity-60">{money(was)}</s></>}
    </span>
  );
}
