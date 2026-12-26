import type { ReactNode } from "react";
import { messageOf } from "@/lib/api";

export const Failed = ({ error, retry }: { error: unknown; retry?: () => void }) => (
  <div className="wrap grid min-h-[50vh] place-content-center justify-items-center gap-5 py-20 text-center">
    <p className="display display-md max-w-xl">{messageOf(error)}</p>
    {retry && <button type="button" className="btn" onClick={retry}>Try again</button>}
  </div>
);

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="grid justify-items-start gap-4 py-12"><p className="display display-md max-w-xl">{title}</p>{children}</div>
);

export const Loading = ({ label = "Loading" }: { label?: string }) => (
  <div className="wrap min-h-[70vh] pt-[calc(var(--bar)+4rem)]" role="status" aria-label={label}>
    <div className="skeleton h-16 w-2/3 max-w-xl" /><div className="skeleton mt-6 h-5 w-1/2 max-w-md" /><div className="skeleton mt-12 h-72 w-full" />
  </div>
);
