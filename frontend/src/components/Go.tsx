import type { ReactNode } from "react";
import { Link } from "react-router";

type Props = { to: string; className?: string; children: ReactNode; onClick?: () => void; tabIndex?: number };

/** A link typed in the dashboard may point inside the site or out of it. */
export function Go({ to, ...rest }: Props) {
  if (to.startsWith("/")) return <Link to={to} {...rest} />;
  const outside = /^https?:/.test(to);
  return <a href={to} target={outside ? "_blank" : undefined} rel={outside ? "noreferrer" : undefined} {...rest} />;
}
