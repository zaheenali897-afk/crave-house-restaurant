import { Link } from "react-router";
import { useSite } from "@/lib/queries";
import { usePageMeta } from "@/lib/seo";

export default function NotFound({ what = "page" }: { what?: string }) {
  const { site } = useSite();
  usePageMeta(`Not found | ${site.site_name}`);
  return (
    <div className="wrap grid min-h-[80vh] content-center justify-items-start gap-6 pt-[var(--head)]">
      <h1 className="display display-xl">That {what} is off the menu.</h1>
      <Link to="/menu" className="btn">See what we have</Link>
    </div>
  );
}
