import type { ReactNode } from "react";
import { Rise } from "@/components/Rise";
import { useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";

export function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  const { site } = useSite();
  usePageMeta(`${title} | ${site.site_name}`);
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.15fr_1fr]">
      <div className="flex items-end bg-tomato px-[var(--gutter)] pt-[calc(var(--head)+3rem)] pb-10 text-paper lg:pb-16"><Rise text={title} as="h1" className="display display-xl" now by="word" /></div>
      <div className="grid content-center px-[var(--gutter)] py-12 lg:px-[6vw] lg:pt-[calc(var(--head)+2rem)]"><div className="grid w-full max-w-md gap-6">{intro && <p className="text-lg">{intro}</p>}{children}</div></div>
    </div>
  );
}
