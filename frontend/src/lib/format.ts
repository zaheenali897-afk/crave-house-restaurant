type Currency = { currency_symbol: string; currency_decimals: number };

export function money(value: string | number, { currency_symbol: symbol, currency_decimals: decimals }: Currency) {
  const amount = Number(value).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${symbol}${/[a-z.]$/i.test(symbol) ? "\u00a0" : ""}${amount}`;
}

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const showDate = (iso: string) => date.format(new Date(iso));
export const showDateTime = (iso: string) => dateTime.format(new Date(iso));

export function ago(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return showDate(iso);
}

export const clock = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
};

export const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]] as const;

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pending", confirmed: "Confirmed", preparing: "Preparing", ready: "Ready", out_for_delivery: "Out for delivery",
  completed: "Completed", cancelled: "Cancelled", unpaid: "Unpaid", paid: "Paid", failed: "Payment failed", refunded: "Refunded",
};
