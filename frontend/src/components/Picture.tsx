import type { CSSProperties } from "react";
import { fileUrl } from "@/lib/api";
import type { Picture as Data } from "@/lib/types";

type Props = {
  image: Data | null | undefined;
  /** How wide the picture is shown, in CSS terms, so the browser fetches no more than it needs. */
  sizes: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  priority?: boolean;
};

export const srcSet = (image: Data) => image.sources.map((s) => `${fileUrl(s.url)} ${s.w}w`).join(", ");

export function Picture({ image, sizes, alt, className = "", style, priority = false }: Props) {
  if (!image) return <span aria-hidden className={`block bg-cream-2 ${className}`} style={style} />;
  return (
    <img
      src={fileUrl(image.src)} srcSet={srcSet(image)} sizes={sizes} width={image.width} height={image.height}
      alt={alt ?? image.alt} className={className} style={style}
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async"
    />
  );
}
