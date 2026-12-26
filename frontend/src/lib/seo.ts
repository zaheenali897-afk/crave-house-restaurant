import { useEffect } from "react";

/** Django writes these tags on the first load; this keeps them right while moving between pages. */
export function usePageMeta(title: string, description = "") {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    const set = (selector: string, make: () => HTMLElement, attribute: string, value: string) => {
      let tag = document.head.querySelector<HTMLElement>(selector);
      if (!tag) document.head.append((tag = make()));
      tag.setAttribute(attribute, value);
    };
    const meta = () => Object.assign(document.createElement("meta"), { name: "description" });
    const link = () => Object.assign(document.createElement("link"), { rel: "canonical" });
    set('meta[name="description"]', meta, "content", description);
    set('link[rel="canonical"]', link, "href", location.origin + location.pathname);
  }, [title, description]);
}
