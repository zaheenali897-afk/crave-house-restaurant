export type Picture = { id: number; src: string; width: number; height: number; alt: string; sources: { w: number; url: string }[] };
export type Role = "customer" | "kitchen" | "manager" | "owner";
export type User = { id: number; email: string; name: string; role: Role; phone: string; marketing_opt_in: boolean };
export type Session = { csrf: string; user: User | null };

export type DayHours = { closed: boolean; open: string; close: string };
export type Banner = { id: number; title: string; text: string; image: Picture | null; button_label: string; link: string };
export type SiteData = {
  site: {
    site_name: string; tagline: string; logo: Picture | null; footer_text: string; footer_note: string;
    instagram_url: string; facebook_url: string; tiktok_url: string; youtube_url: string; x_url: string;
    seo_title: string; seo_description: string; menu_seo_title: string; menu_seo_description: string;
    maintenance_mode: boolean; maintenance_message: string;
  };
  restaurant: {
    phone: string; whatsapp: string; email: string; address: string; city: string; map_url: string;
    opening_hours: Record<string, DayHours>; timezone: string; accept_orders: boolean;
    currency_code: string; currency_symbol: string; currency_decimals: number;
    tax_enabled: boolean; tax_label: string; tax_rate: string; tax_inclusive: boolean;
  };
  delivery: {
    delivery_enabled: boolean; pickup_enabled: boolean; delivery_fee: string; free_delivery_threshold: string | null;
    minimum_order_amount: string; delivery_minutes: number; pickup_minutes: number; area_note: string; cities: string[];
  };
  links: { header: NavItem[]; footer: NavItem[] };
  announcement: Banner | null;
  is_open: boolean;
  taking_orders: boolean;
  payment_methods: { cash: boolean; online: boolean };
};
export type NavItem = { id: number; label: string; url: string };

export type Category = { id: number; name: string; slug: string; description: string; image: Picture | null; product_count: number };
export type ProductCard = {
  id: number; name: string; slug: string; summary: string; label: string; image: Picture | null; hover_image: Picture | null;
  category: { name: string; slug: string }; from_price: string; compare_price: string | null; has_options: boolean; has_range: boolean;
  orderable: boolean; is_featured: boolean; is_bestseller: boolean;
};
export type Variation = {
  id: number; name: string; detail: string; price: string; sale_price: string | null; current_price: string;
  image: Picture | null; is_available: boolean; is_default: boolean;
};
export type AddonGroup = {
  id: number; name: string; help_text: string; min_select: number; max_select: number;
  addons: { id: number; name: string; price: string; is_available: boolean }[];
};
export type Product = ProductCard & {
  description: string; ingredients: string; allergens: string; gallery: Picture[]; price: string; sale_price: string | null;
  current_price: string; variation_label: string; variations: Variation[]; addon_groups: AddonGroup[];
  prep_minutes: number | null; stock_left: number | null; seo_title: string; seo_description: string;
};
export type Review = { id: number; name: string; rating: number; body: string; is_verified: boolean; product_name: string; created_at: string };
export type ProductPage = { product: Product; related: ProductCard[]; reviews: Review[]; rating: { average: number | null; count: number } };
export type Page<T> = { count: number; page: number; pages: number; results: T[] };

export type Fulfilment = "delivery" | "pickup";
export type CartLine = {
  id: number; product: { id: number; name: string; slug: string; variation_label: string }; image: Picture | null;
  variation: { id: number; name: string } | null; variations: Variation[]; addons: { id: number; name: string; price: string }[];
  quantity: number; unit_price: string; total: string; issue: string;
};
export type Cart = {
  fulfilment: Fulfilment; lines: CartLine[]; count: number; subtotal: string; discount: string;
  coupon: { code: string; issue: string } | null; delivery_fee: string; free_delivery_gap: string | null; minimum_gap: string;
  tax: string; tax_label: string; tax_inclusive: boolean; total: string;
};

export type OrderStatus = "pending" | "confirmed" | "preparing" | "ready" | "out_for_delivery" | "completed" | "cancelled";
export type PaymentStatus = "unpaid" | "paid" | "failed" | "refunded";
export type OrderItem = {
  product_id: number | null; product_slug: string; product_name: string; variation_name: string; sku: string;
  addons: { name: string; price: string }[]; image: Picture | null; unit_price: string; quantity: number; line_total: string;
};
export type Order = {
  number: string; token: string; status: OrderStatus; fulfilment: Fulfilment; customer_name: string; email: string; phone: string;
  address: string; city: string; delivery_instructions: string; notes: string; subtotal: string; discount: string;
  coupon_code: string; delivery_fee: string; tax: string; tax_label: string; tax_inclusive: boolean; total: string;
  currency_code: string; currency_symbol: string; currency_decimals: number; payment_method: "cash" | "online";
  payment_status: PaymentStatus; estimated_minutes: number; created_at: string; items: OrderItem[];
  timeline: { status: OrderStatus; at: string }[];
};
export type OrderRow = Pick<Order, "number" | "token" | "status" | "fulfilment" | "total" | "currency_symbol" | "currency_decimals" | "payment_status" | "created_at"> & { summary: string };
export type Address = { id: number; label: string; line: string; city: string; instructions: string; is_default: boolean };

export type HomeSection = { id: number; kind: string; content: Record<string, any>; records: any[] };
