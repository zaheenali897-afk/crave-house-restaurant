import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useForm } from "@/account/useForm";
import { Area, Input, Select } from "@/components/Form";
import { Dialog } from "@/components/Dialog";
import { api, patch, post, remove } from "@/lib/api";
import type { Picture } from "@/lib/types";
import { ImageField } from "./media";
import { adminCategories } from "./Products";
import { clearUnsaved, Confirm, Head, Panel, Problem, SaveBar, SortList, Switch, SwitchRow, useAct, useUnsaved, Wait } from "./ui";

type Field = { name: string; type: "text" | "textarea" | "link" | "image" | "number" | "list" | "category" | "switch"; label: string; help?: string; max?: number; min?: number; default?: number | boolean; required?: boolean; item_label?: string; fields?: Field[] };
type Kind = { kind: string; label: string; description: string; can_add: boolean; repeatable?: boolean; fields: Field[] };
type Section = { id: number; kind: string; label: string; content: Record<string, any>; is_visible: boolean };
type Types = { types: Kind[]; pictures: Record<string, Picture> };
const sections = { queryKey: ["admin", "sections"], queryFn: () => api<Section[]>("admin/sections/") };
const types = { queryKey: ["admin", "section-types"], queryFn: () => api<Types>("admin/section-types/") };

export default function Homepage() {
  const { data, error, refetch } = useQuery(sections);
  const { data: info } = useQuery(types);
  const { act, busy } = useAct();
  const go = useNavigate();
  const [adding, setAdding] = useState(false);
  const [drop, setDrop] = useState<Section | null>(null);
  if (error && !data) return <Problem error={error} retry={refetch} />;
  if (!data || !info) return <Wait />;
  const add = async (k: Kind) => {
    const content = Object.fromEntries(k.fields.map((f) => [f.name, f.required ? k.label : f.type === "list" ? [] : f.type === "number" ? f.default : ""]));
    let id = 0;
    if (await act(async () => { id = (await post<Section>("admin/sections/", { kind: k.kind, content, is_visible: false })).id; }, "Section added. It stays hidden until you switch it on.")) go(`/admin/homepage/${id}`);
  };
  return (
    <>
      <Head title="Homepage" note="Drag sections into the order visitors see them. Switched-off sections keep their content."><a href="/" target="_blank" rel="noreferrer" className="btn btn-line">See the homepage<ArrowUpRight size={16} /></a><button type="button" className="btn" onClick={() => setAdding(true)}>Add section</button></Head>
      <div className="adm-panel"><SortList label="Homepage sections" items={data} keyOf={(s) => s.id} onSort={(list) => act(() => post("admin/sections/reorder/", { ids: list.map((s) => s.id) }), "Order saved")} render={(s) => (
        <div className="flex items-center gap-3"><Link to={`/admin/homepage/${s.id}`} className="min-w-0 flex-1 py-1"><strong className="adm-main-link">{s.label}</strong><span className="muted block truncate text-sm">{s.content.title || s.content.headline || info.types.find((t) => t.kind === s.kind)?.description}</span></Link><Switch on={s.is_visible} label={`Show ${s.label}`} disabled={busy} onChange={(on) => act(() => patch(`admin/sections/${s.id}/`, { is_visible: on }), on ? `${s.label} is live` : `${s.label} is hidden`)} /><button type="button" className="icon-btn" aria-label={`Delete ${s.label}`} onClick={() => setDrop(s)}><Trash2 size={16} /></button></div>
      )} /></div>
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a section"><ul className="divide-y divide-fg/8 px-6 py-2">{info.types.filter((t) => t.can_add).map((t) => <li key={t.kind}><button type="button" className="w-full py-4 text-left hover:text-red-lit" disabled={busy} onClick={() => add(t)}><strong className="font-medium">{t.label}</strong><span className="muted block text-[0.9063rem]">{t.description}</span></button></li>)}{!info.types.some((t) => t.can_add) && <li className="py-6">Every section is already on the page.</li>}</ul></Dialog>
      <Confirm ask={drop ? `Delete ${drop.label}?` : null} busy={busy} onClose={() => setDrop(null)} onYes={async () => { if (await act(() => remove(`admin/sections/${drop!.id}/`), "Section deleted")) setDrop(null); }}>Its texts are lost. To take it off the page for a while, switch it off instead.</Confirm>
    </>
  );
}

export function EditSection() {
  const { id } = useParams();
  const { data, error, refetch } = useQuery(sections);
  const { data: info } = useQuery(types);
  if (error && !data) return <Problem error={error} retry={refetch} />;
  const section = data?.find((s) => s.id === Number(id));
  const kind = info?.types.find((t) => t.kind === section?.kind);
  if (!data || !info) return <Wait />;
  if (!section || !kind) return <Problem error={new Error("This section no longer exists.")} />;
  return <Editor key={section.id} section={section} kind={kind} pictures={info.pictures} />;
}

/* Stored content holds picture ids; the form holds whole pictures so it can show them. */
let made = 0;
const open = (fields: Field[], content: any, pictures: Record<string, Picture>): any => Object.fromEntries(fields.map((f) => [f.name, f.type === "image" ? pictures[content?.[f.name]] ?? null : f.type === "list" ? (content?.[f.name] ?? []).map((row: any) => ({ key: ++made, ...open(f.fields!, row, pictures) })) : content?.[f.name] ?? (f.type === "number" ? f.default : "")]));
const close = (fields: Field[], value: any): any => Object.fromEntries(fields.map((f) => [f.name, f.type === "image" ? value[f.name]?.id ?? null : f.type === "list" ? value[f.name].map((row: any) => close(f.fields!, row)) : value[f.name]]));

function Editor({ section, kind, pictures }: { section: Section; kind: Kind; pictures: Record<string, Picture> }) {
  const { act } = useAct();
  const [saved, setSaved] = useState(() => open(kind.fields, section.content, pictures));
  const form = useForm<any>(saved, async (v) => { await patch(`admin/sections/${section.id}/`, { content: close(kind.fields, v) }); setSaved(v); clearUnsaved(); await act(async () => {}, `${kind.label} saved`); });
  const dirty = useMemo(() => JSON.stringify(form.values) !== JSON.stringify(saved), [form.values, saved]);
  useUnsaved(dirty);
  const failed = Object.keys(form.errors).length > 0;
  return (
    <form onSubmit={form.submit}>
      <Head title={kind.label} back={{ to: "/admin/homepage", label: "Homepage" }} note={kind.description}>{!section.is_visible && <span className="muted">Hidden on the site</span>}<a href="/" target="_blank" rel="noreferrer" className="btn btn-line">See the homepage<ArrowUpRight size={16} /></a></Head>
      <div className="grid max-w-4xl gap-5">
        {kind.fields.some((f) => f.type !== "list") && <Panel><div className="grid gap-5 p-5 sm:grid-cols-2">{kind.fields.filter((f) => f.type !== "list").map((f) => <OneField key={f.name} field={f} value={form.values[f.name]} error={form.errors[`content.${f.name}`]} onChange={(x) => form.set(f.name, x)} />)}</div></Panel>}
        {kind.fields.filter((f) => f.type === "list").map((f) => <ListField key={f.name} field={f} value={form.values[f.name]} errors={form.errors} onChange={(x) => form.set(f.name, x)} />)}
        {!kind.fields.length && <Panel><p className="p-5">Nothing to write here. {kind.kind === "banners" && <>Manage them under <Link className="link" to="/admin/banners">Banners</Link>.</>}</p></Panel>}
      </div>
      <SaveBar dirty={dirty} busy={form.busy} onReset={() => form.setValues(saved)} message={failed ? "Please check the marked fields" : form.message} />
    </form>
  );
}
function OneField({ field: f, value, error, onChange }: { field: Field; value: any; error?: string; onChange: (value: any) => void }) {
  const { data: categories = [] } = useQuery({ ...adminCategories, enabled: f.type === "category" });
  const common = { label: f.label, help: f.help, error, required: f.required };
  if (f.type === "image") return <ImageField label={f.label} help={f.help} error={error} value={value} onChange={onChange} />;
  if (f.type === "textarea") return <Area {...common} wrap="sm:col-span-2" maxLength={f.max} rows={f.max! > 600 ? 9 : 3} value={value} onChange={(e) => onChange(e.target.value)} />;
  if (f.type === "switch") return <SwitchRow label={f.label} help={f.help} error={error} on={(value ?? f.default) as boolean} onChange={onChange} />;
  if (f.type === "category") return <Select {...common} value={value} onChange={(e) => onChange(e.target.value)}><option value="">Choose</option>{categories.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</Select>;
  return <Input {...common} type={f.type === "number" ? "number" : "text"} min={f.min} max={f.type === "number" ? f.max : undefined} maxLength={f.type === "number" ? undefined : f.max} value={value} onChange={(e) => onChange(f.type === "number" && e.target.value !== "" ? Number(e.target.value) : e.target.value)} />;
}
function ListField({ field: f, value, errors, onChange }: { field: Field; value: any[]; errors: Record<string, string>; onChange: (value: any[]) => void }) {
  const blank = () => ({ key: ++made, ...Object.fromEntries(f.fields!.map((x) => [x.name, x.type === "image" ? null : x.type === "number" ? x.default : ""])) });
  return (
    <Panel title={f.label} note={f.help}>
      <div className="mt-2 border-y border-fg/8">{value.length ? <SortList label={f.label} items={value} keyOf={(r) => r.key} onSort={onChange} render={(row) => { const n = value.findIndex((r) => r.key === row.key); return (
        <div className="grid gap-4 py-3 pr-2 sm:grid-cols-2">{f.fields!.map((x) => <OneField key={x.name} field={x} value={row[x.name]} error={errors[`content.${f.name}.${n}.${x.name}`]} onChange={(v) => onChange(value.map((r) => (r.key === row.key ? { ...r, [x.name]: v } : r)))} />)}<div className="sm:col-span-2"><button type="button" className="btn btn-line" onClick={() => onChange(value.filter((r) => r.key !== row.key))}><Trash2 size={16} />Remove</button></div></div>
      ); }} /> : <p className="muted px-5 py-6">Empty.</p>}</div>
      <div className="p-5"><button type="button" className="btn btn-line" disabled={value.length >= f.max!} onClick={() => onChange([...value, blank()])}>Add {f.item_label!.toLowerCase()}</button></div>
    </Panel>
  );
}
