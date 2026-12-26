import { useSite } from "@/lib/queries";
import { Picture } from "./Picture";

/** The house symbol: a roof over two layers. */
export const Symbol = ({ className = "" }: { className?: string }) => (
  <svg viewBox="8 10 48 46" className={className} aria-hidden fill="currentColor">
    <path d="M10 31 32 12l22 19v3H10zM10 38h44v5H10zM10 47h44v7H10z" />
  </svg>
);

/** Uploaded logo when there is one, otherwise the drawn mark with the restaurant's name. */
export function Mark({ className = "", tone = "text-tomato" }: { className?: string; tone?: string }) {
  const { site } = useSite();
  if (site.logo) return <Picture image={site.logo} alt={site.site_name} sizes="200px" priority className={`h-10 w-auto ${className}`} />;
  return (
    <span className={`inline-flex items-center gap-2 sm:gap-2.5 ${className}`}>
      <Symbol className={`h-6 w-auto sm:h-7 ${tone}`} />
      <span className="text-[1.15rem] leading-none whitespace-nowrap sm:text-[1.3rem] tracking-[-0.045em]" style={{ fontWeight: 900, fontStretch: "122%" }}>{site.site_name}</span>
    </span>
  );
}
