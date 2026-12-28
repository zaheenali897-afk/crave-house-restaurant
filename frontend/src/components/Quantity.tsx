import { Minus, Plus } from "lucide-react";

type Props = { value: number; onChange: (value: number) => void; label: string; min?: number; max?: number; small?: boolean; disabled?: boolean };

export function Quantity({ value, onChange, label, min = 1, max = 30, small, disabled }: Props) {
  const size = small ? "h-11 w-10" : "h-13 w-11 sm:w-12";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-control border-[1.5px] border-current/25">
      <button type="button" className={`${size} grid place-items-center disabled:opacity-35`} onClick={() => onChange(value - 1)} disabled={disabled || value <= min} aria-label="One less"><Minus size={16} /></button>
      <output className="figure w-7 text-center text-lg" aria-live="polite">{value}</output>
      <button type="button" className={`${size} grid place-items-center disabled:opacity-35`} onClick={() => onChange(value + 1)} disabled={disabled || value >= max} aria-label="One more"><Plus size={16} /></button>
    </div>
  );
}
