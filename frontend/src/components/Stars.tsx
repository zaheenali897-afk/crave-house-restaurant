import { Star } from "lucide-react";

export const Stars = ({ value, size = 20 }: { value: number; size?: number }) => (
  <span className="inline-flex gap-0.5 text-red-lit" role="img" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} strokeWidth={1.5} fill={n <= Math.round(value) ? "currentColor" : "none"} />)}
  </span>
);

export const StarInput = ({ value, onChange }: { value: number; onChange: (value: number) => void }) => (
  <fieldset className="flex gap-1 text-red-lit">
    <legend className="field-label mb-1 text-fg">Rating</legend>
    {[1, 2, 3, 4, 5].map((n) => (
      <label key={n} className="p-1 has-focus-visible:outline-3 has-focus-visible:outline-fg">
        <input type="radio" name="rating" className="sr-only" checked={value === n} onChange={() => onChange(n)} aria-label={`${n} out of 5`} />
        <Star size={24} strokeWidth={1.5} fill={n <= value ? "currentColor" : "none"} />
      </label>
    ))}
  </fieldset>
);
