import { Star } from "lucide-react";

export const Stars = ({ value, size = 18 }: { value: number; size?: number }) => (
  <span className="inline-flex gap-0.5 text-cheddar" role="img" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={1.5} fill={n <= Math.round(value) ? "currentColor" : "none"} />)}
  </span>
);

export const StarInput = ({ value, onChange }: { value: number; onChange: (value: number) => void }) => (
  <fieldset className="flex gap-1 text-cheddar">
    <legend className="field-label mb-1 text-ink">Rating</legend>
    {[1, 2, 3, 4, 5].map((n) => (
      <label key={n} className="p-1 has-focus-visible:outline-3 has-focus-visible:outline-cheddar">
        <input type="radio" name="rating" className="sr-only" checked={value === n} onChange={() => onChange(n)} aria-label={`${n} out of 5`} />
        <Star size={30} strokeWidth={1.5} fill={n <= value ? "currentColor" : "none"} />
      </label>
    ))}
  </fieldset>
);
