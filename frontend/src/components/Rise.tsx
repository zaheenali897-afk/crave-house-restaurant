import { useMotion, gsap, MOVES } from "@/lib/motion";

type Props = { text: string; as?: "h1" | "h2" | "h3" | "p" | "span"; className?: string; by?: "char" | "word"; now?: boolean };

/** Splits text into letters or words that rise out of their line. Screen readers get the plain sentence. */
export function Split({ text, by = "char" }: { text: string; by?: "char" | "word" }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.split(/\s+/).map((word, w) => (
          <span key={w}>
            {w > 0 && " "}
            <span className="inline-block whitespace-nowrap">
              {by === "word"
                ? <span className="rise"><span data-rise>{word}</span></span>
                : Array.from(word).map((letter, i) => <span key={i} className="rise"><span data-rise>{letter}</span></span>)}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}

export function Rise({ text, as: Tag = "h2", className = "", by = "char", now = false }: Props) {
  const ref = useMotion<HTMLHeadingElement>((scope, media) => {
    media.add(MOVES, () => {
      gsap.from(scope.querySelectorAll("[data-rise]"), {
        yPercent: 115, duration: 0.9, ease: "expo.out", stagger: { amount: Math.min(0.45, text.length * 0.02) },
        scrollTrigger: now ? undefined : { trigger: scope, start: "top 88%", once: true },
      });
    });
  }, [text]);
  return <Tag ref={ref} className={className}><Split text={text} by={by} /></Tag>;
}
