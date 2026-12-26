import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router";
import { useForm } from "@/account/useForm";
import { Area, Input, Select } from "@/components/Form";
import { api, patch, post } from "@/lib/api";
import { DAYS, showDate } from "@/lib/format";
import { useUser } from "@/lib/queries";
import type { DayHours, Role } from "@/lib/types";
import { ImageField } from "./media";
import { clearUnsaved, FormPanel, Head, orNull, Panel, Problem, SaveBar, SwitchRow, useAct, useUnsaved, Wait } from "./ui";

export default function Settings() {
  return (
    <>
      <Head title="Settings" />
      <nav className="adm-tabs mb-5" aria-label="Settings">{[["website", "Website"], ["restaurant", "Restaurant"], ["delivery", "Delivery and payment"], ["team", "Team"]].map(([to, l]) => <NavLink key={to} to={`/admin/settings/${to}`}>{l}</NavLink>)}</nav>
      <Routes><Route path="website" element={<Website />} /><Route path="restaurant" element={<Restaurant />} /><Route path="delivery" element={<Delivery />} /><Route path="team" element={<Team />} /><Route path="*" element={<Navigate to="/admin/settings/website" replace />} /></Routes>
    </>
  );
}

type Form = ReturnType<typeof useForm<any>>;
function Record({ path, body = (v) => v, children }: { path: string; body?: (values: any) => object; children: (form: Form, extra: any) => ReactNode }) {
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "settings", path], queryFn: () => api<any>(`admin/settings/${path}/`), refetchOnWindowFocus: false });
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data) return <Wait />;
  return <RecordForm path={path} body={body} data={data}>{children}</RecordForm>;
}
function RecordForm({ path, body, data, children }: { path: string; body: (values: any) => object; data: any; children: (form: Form, extra: any) => ReactNode }) {
  const { act } = useAct();
  const [saved, setSaved] = useState(data.values);
  const form = useForm<any>(saved, async (v) => { const next = await patch<any>(`admin/settings/${path}/`, body(v)); setSaved(next.values); form.setValues(next.values); clearUnsaved(); await act(async () => {}, "Settings saved"); });
  const dirty = useMemo(() => JSON.stringify(form.values) !== JSON.stringify(saved), [form.values, saved]);
  useUnsaved(dirty);
  return <form onSubmit={form.submit}><div className="grid max-w-5xl gap-5">{children(form, data)}</div><SaveBar dirty={dirty} busy={form.busy} onReset={() => form.setValues(saved)} message={form.message || (Object.keys(form.errors).length ? "Please check the marked fields" : "")} /></form>;
}
const on = (f: Form, key: string) => ({ on: !!f.values[key], onChange: (x: boolean) => f.set(key, x), error: f.errors[key] });

const Website = () => <Record path="site" body={(v) => ({ ...v, logo: v.logo?.id ?? null, share_image: v.share_image?.id ?? null })}>{(f) => <>
  <FormPanel title="Name and logo"><Input label="Website name" required maxLength={80} {...f.bind("site_name")} /><Input label="Tagline" maxLength={160} {...f.bind("tagline")} /><ImageField label="Logo" value={f.values.logo} onChange={(i) => f.set("logo", i)} help="Transparent and wide works best. Without one, the site draws the name." /></FormPanel>
  <FormPanel title="Footer and social media"><Area label="Footer text" maxLength={300} wrap="sm:col-span-2" {...f.bind("footer_text")} /><Input label="Small print" maxLength={200} wrap="sm:col-span-2" help="Copyright line or company number." {...f.bind("footer_note")} />{[["instagram_url", "Instagram"], ["facebook_url", "Facebook"], ["tiktok_url", "TikTok"], ["youtube_url", "YouTube"], ["x_url", "X"]].map(([k, l]) => <Input key={k} label={l} type="url" placeholder="https://" {...f.bind(k)} />)}</FormPanel>
  <FormPanel title="Search engines and sharing"><Input label="Homepage title" maxLength={70} {...f.bind("seo_title")} /><Input label="Menu page title" maxLength={70} {...f.bind("menu_seo_title")} /><Area label="Homepage description" maxLength={170} {...f.bind("seo_description")} /><Area label="Menu page description" maxLength={170} {...f.bind("menu_seo_description")} /><ImageField label="Picture for shared links" value={f.values.share_image} onChange={(i) => f.set("share_image", i)} help="1200 × 630 px." /><SwitchRow label="Let search engines list the site" {...on(f, "allow_indexing")} /></FormPanel>
  <FormPanel title="Maintenance"><SwitchRow label="Close the website for visitors" help="Your team can still sign in and see it." {...on(f, "maintenance_mode")} /><Area label="Message for visitors" maxLength={300} wrap="sm:col-span-2" {...f.bind("maintenance_message")} /></FormPanel>
</>}</Record>;

const Restaurant = () => <Record path="restaurant">{(f, { timezones }) => <>
  <FormPanel title="Contact" note="Empty fields are not shown on the site."><Input label="Phone" type="tel" {...f.bind("phone")} /><Input label="WhatsApp" type="tel" help="With country code." {...f.bind("whatsapp")} /><Input label="Email" type="email" {...f.bind("email")} /><Input label="Send new orders to" type="email" help="Not public." {...f.bind("order_email")} /><Input label="Address" maxLength={240} {...f.bind("address")} /><Input label="City" maxLength={80} {...f.bind("city")} /><Input label="Map link" type="url" wrap="sm:col-span-2" help="The share link from Google Maps." {...f.bind("map_url")} /></FormPanel>
  <Panel title="Opening hours"><div className="grid gap-4 p-5 pt-3">
    <SwitchRow label="Take orders" help="Switch off when the kitchen is overloaded. Visitors can still read the menu." {...on(f, "accept_orders")} /><SwitchRow label="Only take orders during opening hours" {...on(f, "enforce_opening_hours")} />
    {f.errors.opening_hours && <p className="field-error">{f.errors.opening_hours}</p>}
    <ul className="border-t border-ink/8">{DAYS.map(([key, name]) => { const h: DayHours = f.values.opening_hours[key]; const set = (c: Partial<DayHours>) => f.set("opening_hours", { ...f.values.opening_hours, [key]: { ...h, ...c } }); return <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-ink/8 py-2.5"><span className="w-28 font-medium">{name}</span><label className="flex w-24 items-center gap-2"><input type="checkbox" className="check" checked={!h.closed} onChange={(e) => set({ closed: !e.target.checked })} />Open</label>{!h.closed && <span className="flex items-center gap-2"><input type="time" className="input !w-32" aria-label={`${name} opens`} value={h.open} onChange={(e) => set({ open: e.target.value })} />to<input type="time" className="input !w-32" aria-label={`${name} closes`} value={h.close} onChange={(e) => set({ close: e.target.value })} /></span>}</li>; })}</ul>
    <p className="field-help">A closing time before the opening time means after midnight.</p>
    <Input label="Time zone" list="zones" wrap="max-w-80" {...f.bind("timezone")} /><datalist id="zones">{timezones.map((z: string) => <option key={z} value={z} />)}</datalist>
  </div></Panel>
  <FormPanel title="Currency and tax" note="Past orders keep the currency they were placed in."><Input label="Currency code" required maxLength={3} {...f.bind("currency_code")} /><Input label="Symbol" required maxLength={6} {...f.bind("currency_symbol")} /><Select label="Decimals" {...f.bind("currency_decimals")} onChange={(e) => f.set("currency_decimals", Number(e.target.value))}><option value={0}>None (1,250)</option><option value={2}>Two (12.50)</option></Select><span className="hidden sm:block" /><SwitchRow label="Charge tax" {...on(f, "tax_enabled")} />{f.values.tax_enabled && <><Input label="Name on the bill" maxLength={30} {...f.bind("tax_label")} /><Input label="Rate (%)" type="number" min={0} max={100} step="0.01" {...f.bind("tax_rate")} /><SwitchRow label="Menu prices already include tax" {...on(f, "tax_inclusive")} /></>}</FormPanel>
</>}</Record>;

const Delivery = () => <Record path="delivery" body={(v) => ({ ...v, free_delivery_threshold: orNull(v.free_delivery_threshold), cities: v.cities.map((c: string) => c.trim()).filter(Boolean) })}>{(f, { gateway }) => <>
  <FormPanel title="Delivery"><SwitchRow label="Offer delivery" {...on(f, "delivery_enabled")} /><Input label="Fee" type="number" min={0} step="any" {...f.bind("delivery_fee")} /><Input label="Free from" type="number" min={0} step="any" help="Empty means never free." {...f.bind("free_delivery_threshold")} /><Input label="Smallest delivery order" type="number" min={0} step="any" {...f.bind("minimum_order_amount")} /><Input label="Usual minutes" type="number" min={1} max={600} {...f.bind("delivery_minutes")} /><Input label="Area, in words" maxLength={240} wrap="sm:col-span-2" placeholder="Within 8 km of the restaurant" {...f.bind("area_note")} /><Area label="Cities you deliver to" wrap="sm:col-span-2" help="One per line. Empty means any city." value={f.values.cities.join("\n")} error={f.errors.cities} onChange={(e) => f.set("cities", e.target.value ? e.target.value.split("\n") : [])} /></FormPanel>
  <FormPanel title="Pickup"><SwitchRow label="Offer pickup" {...on(f, "pickup_enabled")} /><Input label="Usual minutes" type="number" min={1} max={600} {...f.bind("pickup_minutes")} /></FormPanel>
  <FormPanel title="Payment"><SwitchRow label="Cash" help="On delivery or at pickup." {...on(f, "cash_enabled")} /><SwitchRow label="Card, online" help={gateway.configured ? `Ready through ${gateway.name}.` : `Needs your ${gateway.name} secret key on the server. Customers do not see this option until it is there.`} {...on(f, "online_enabled")} />{gateway.configured && !gateway.webhook && <p className="notice notice-warn sm:col-span-2">Payments are confirmed when the customer returns, but there is no webhook secret yet. Add this address in your {gateway.name} dashboard: <span className="break-all">{gateway.webhook_url}</span></p>}</FormPanel>
</>}</Record>;

type Person = { id: number; name: string; email: string; role: Role; last_login: string | null };
const ROLES: [Role, string, string][] = [["owner", "Owner", "Everything, including settings and team"], ["manager", "Manager", "Everything except settings and team"], ["kitchen", "Kitchen", "Only orders"]];
function Team() {
  const me = useUser()!;
  const { act, busy } = useAct();
  const { data, error, refetch } = useQuery({ queryKey: ["admin", "team"], queryFn: () => api<Person[]>("admin/team/") });
  const form = useForm({ email: "", role: "kitchen" }, async (v) => { await post("admin/team/", v); await act(async () => {}, "Added to the team"); form.setValues({ email: "", role: "kitchen" }); });
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data) return <Wait />;
  return (
    <div className="grid max-w-5xl gap-5">
      <Panel title="People"><table className="adm-table"><thead><tr><th>Name</th><th>Last signed in</th><th>Role</th></tr></thead><tbody>{data.map((p) => <tr key={p.id}><td data-lead><span><strong className="font-semibold">{p.name}</strong><span className="muted block text-sm break-all">{p.email}</span></span></td><td data-label="Last signed in">{p.last_login ? showDate(p.last_login) : "Never"}</td><td data-label="Role">{p.id === me.id ? "Owner, you" : <select className="input !w-auto" aria-label={`Role of ${p.name}`} disabled={busy} value={p.role} onChange={(e) => act(() => patch(`admin/team/${p.id}/`, { role: e.target.value }), "Role changed")}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="customer">Remove from team</option></select>}</td></tr>)}</tbody></table></Panel>
      <Panel title="Add someone" note="They sign up on the website first. Then give them a role here."><form onSubmit={form.submit} className="grid items-start gap-4 p-5 pt-3 sm:grid-cols-[1fr_12rem_auto]">{form.message && <p role="alert" className="notice notice-bad sm:col-span-3">{form.message}</p>}<Input label="Email" type="email" required {...form.bind("email")} /><Select label="Role" {...form.bind("role")}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select><button className="btn sm:mt-[1.8rem]" disabled={form.busy}>Add</button><dl className="muted text-sm sm:col-span-3">{ROLES.map(([v, l, d]) => <div key={v}><dt className="inline font-semibold">{l}: </dt><dd className="inline">{d}</dd></div>)}</dl></form></Panel>
    </div>
  );
}
