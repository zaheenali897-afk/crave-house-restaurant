import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2, Upload, X } from "lucide-react";
import { useRef, useState, type DragEvent } from "react";
import { Dialog } from "@/components/Dialog";
import { Input } from "@/components/Form";
import { Picture } from "@/components/Picture";
import { useForm } from "@/account/useForm";
import { api, messageOf, patch, remove } from "@/lib/api";
import type { Page, Picture as Image } from "@/lib/types";
import { Confirm, Head, Nothing, Pager, Problem, say, useAct, Wait } from "./ui";

export type Asset = Image & { title: string; credit: string; created_at: string };

export function useUpload() {
  const { refresh } = useAct();
  const [busy, setBusy] = useState(0);
  const upload = async (files: Iterable<File>) => {
    const added: Asset[] = [];
    const list = [...files];
    setBusy(list.length);
    for (const file of list) {
      const body = new FormData();
      body.append("file", file);
      try { added.push(await api<Asset>("admin/media/", { method: "POST", body })); }
      catch (error) { say(`${file.name}: ${messageOf(error)}`, { bad: true }); }
      setBusy((n) => n - 1);
    }
    setBusy(0);
    if (added.length) await refresh();
    return added;
  };
  return { upload, busy };
}

function DropZone({ onFiles, busy }: { onFiles: (files: FileList) => void; busy: number }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); };
  return (
    <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} disabled={busy > 0}
      className={`flex w-full items-center justify-center gap-3 rounded-control border-2 border-dashed px-4 py-5 font-medium transition-colors ${over ? "border-red bg-red/8" : "border-fg/25 hover:border-fg/50"}`}>
      <Upload size={20} /> {busy ? `Uploading, ${busy} to go` : <span>Drop pictures here or <span className="link">choose files</span></span>}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => { if (e.target.files?.length) onFiles(e.target.files); e.target.value = ""; }} />
    </button>
  );
}

function useLibrary(enabled = true) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["admin", "media", q, page], queryFn: () => api<Page<Asset>>(`admin/media/?q=${encodeURIComponent(q)}&page=${page}&page_size=24`), placeholderData: keepPreviousData, enabled });
  return { q, setQ: (v: string) => { setQ(v); setPage(1); }, setPage, ...query };
}

export function MediaPicker({ open, onClose, onPick, many }: { open: boolean; onClose: () => void; onPick: (assets: Asset[]) => void; many?: boolean }) {
  const lib = useLibrary(open);
  const { upload, busy } = useUpload();
  const [picked, setPicked] = useState<Asset[]>([]);
  const close = () => { setPicked([]); onClose(); };
  const choose = (a: Asset) => { if (!many) { onPick([a]); close(); } else setPicked((now) => (now.some((x) => x.id === a.id) ? now.filter((x) => x.id !== a.id) : [...now, a])); };
  return (
    <Dialog open={open} onClose={close} title="Choose a picture" width="62rem"
      footer={many && <div className="flex items-center justify-end gap-3"><button type="button" className="btn" disabled={!picked.length} onClick={() => { onPick(picked); close(); }}>Add {picked.length || ""} {picked.length === 1 ? "picture" : "pictures"}</button></div>}>
      <div className="grid gap-4 p-5">
        <DropZone busy={busy} onFiles={async (files) => { const added = await upload(files); if (!added.length) return; if (many) setPicked((now) => [...now, ...added]); else { onPick([added[0]]); close(); } }} />
        <input type="search" className="input" placeholder="Search by name or description" aria-label="Search pictures" value={lib.q} onChange={(e) => lib.setQ(e.target.value)} />
        {lib.data && !lib.data.count && <Nothing>No pictures found.</Nothing>}
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
          {lib.data?.results.map((a) => { const at = picked.findIndex((x) => x.id === a.id); return (
            <li key={a.id}><button type="button" onClick={() => choose(a)} aria-pressed={at >= 0} aria-label={a.title} title={a.title} className={`relative block w-full bg-raised ${at >= 0 ? "outline-3 outline-red" : "hover:opacity-85"}`}>
              <Picture image={a} alt="" sizes="150px" className="aspect-square w-full object-contain" />{at >= 0 && <span className="adm-count absolute top-1 right-1">{at + 1}</span>}
            </button></li>
          ); })}
        </ul>
        <Pager page={lib.data} set={lib.setPage} />
      </div>
    </Dialog>
  );
}

export function ImageField({ label, value, onChange, help, error, wrap = "" }: { label: string; value: Image | null | undefined; onChange: (image: Image | null) => void; help?: string; error?: string; wrap?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`field ${wrap}`}>
      <span className="field-label">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} className="grid h-24 w-24 flex-none place-items-center overflow-hidden rounded-control bg-raised hover:opacity-85" aria-label={value ? `Change ${label.toLowerCase()}` : `Choose ${label.toLowerCase()}`}>
          {value ? <Picture image={value} alt="" sizes="96px" className="h-full w-full object-contain" /> : <ImagePlus size={20} className="opacity-60" />}
        </button>
        <div className="grid justify-items-start gap-1"><button type="button" className="link py-1 font-medium" onClick={() => setOpen(true)}>{value ? "Change" : "Choose a picture"}</button>{value && <button type="button" className="link py-1" onClick={() => onChange(null)}>Remove</button>}</div>
      </div>
      {error ? <p className="field-error">{error}</p> : help && <p className="field-help">{help}</p>}
      <MediaPicker open={open} onClose={() => setOpen(false)} onPick={([a]) => onChange(a)} />
    </div>
  );
}

/** A product's extra photos: add many, drag order through arrows, remove. */
export function GalleryField({ value, onChange }: { value: Image[]; onChange: (images: Image[]) => void }) {
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  const move = (from: number, to: number) => { if (to < 0 || to >= value.length || from === to) return; const next = [...value]; next.splice(to, 0, next.splice(from, 1)[0]); onChange(next); };
  return (
    <div className="field sm:col-span-2">
      <span className="field-label">More pictures</span>
      <ul className="flex flex-wrap gap-3">
        {value.map((image, i) => (
          <li key={image.id} draggable onDragStart={() => setHeld(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (held !== null) move(held, i); setHeld(null); }} className={`w-28 ${held === i ? "opacity-40" : ""}`}>
            <div className="relative cursor-grab bg-raised"><Picture image={image} alt={image.alt} sizes="112px" className="pointer-events-none aspect-square w-full object-cover" /><button type="button" className="icon-btn absolute top-1 right-1 !h-8 !w-8 !bg-raised" onClick={() => onChange(value.filter((x) => x.id !== image.id))} aria-label="Remove picture"><X size={16} /></button></div>
            <div className="flex justify-between"><button type="button" className="px-2 py-2 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move earlier"><ArrowLeft size={16} /></button><button type="button" className="px-2 py-2 disabled:opacity-30" disabled={i === value.length - 1} onClick={() => move(i, i + 1)} aria-label="Move later"><ArrowRight size={16} /></button></div>
          </li>
        ))}
        <li><button type="button" onClick={() => setOpen(true)} className="grid h-28 w-28 place-items-center rounded-control border-2 border-dashed border-fg/25 font-medium hover:border-fg/50"><span className="grid justify-items-center gap-1"><ImagePlus size={20} />Add</span></button></li>
      </ul>
      <MediaPicker many open={open} onClose={() => setOpen(false)} onPick={(added) => onChange([...value, ...added.filter((a) => !value.some((v) => v.id === a.id))].slice(0, 20))} />
    </div>
  );
}

export default function MediaPage() {
  const lib = useLibrary();
  const { upload, busy } = useUpload();
  const [editing, setEditing] = useState<Asset | null>(null);
  return (
    <>
      <Head title="Pictures" note="Every upload is checked, stripped of location data and saved in the sizes the site needs." />
      <div className="mb-4 grid gap-3 lg:grid-cols-[1fr_20rem]"><DropZone busy={busy} onFiles={upload} /><input type="search" className="input self-center" placeholder="Search pictures" aria-label="Search pictures" value={lib.q} onChange={(e) => lib.setQ(e.target.value)} /></div>
      {lib.error ? <Problem error={lib.error} retry={lib.refetch} /> : !lib.data ? <Wait /> : (
        <div className="adm-panel"><ul className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 xl:grid-cols-6">
          {lib.data.results.map((a) => <li key={a.id}><button type="button" className="block w-full text-left" onClick={() => setEditing(a)}><Picture image={a} alt="" sizes="220px" className="aspect-square w-full bg-raised object-contain" /><span className="mt-2 block truncate font-medium">{a.title}</span><span className="muted block text-sm">{a.width} × {a.height}</span></button></li>)}
        </ul>{!lib.data.count && <Nothing>No pictures here yet.</Nothing>}<Pager page={lib.data} set={lib.setPage} /></div>
      )}
      <Dialog open={!!editing} onClose={() => setEditing(null)} title="Picture" width="44rem">{editing && <EditAsset asset={editing} done={() => setEditing(null)} />}</Dialog>
    </>
  );
}
function EditAsset({ asset, done }: { asset: Asset; done: () => void }) {
  const { act, busy } = useAct();
  const [ask, setAsk] = useState(false);
  const form = useForm({ title: asset.title, alt: asset.alt, credit: asset.credit }, async (v) => { if (await act(() => patch(`admin/media/${asset.id}/`, v), "Picture saved")) done(); });
  return (
    <form onSubmit={form.submit} className="grid gap-5 p-6 sm:grid-cols-[14rem_1fr]">
      <Picture image={asset} alt="" sizes="224px" className="w-full self-start bg-raised" />
      <div className="grid content-start gap-4">
        <Input label="Name" required {...form.bind("title")} /><Input label="Description" help="Read aloud to people who cannot see the picture, and by search engines." {...form.bind("alt")} /><Input label="Credit" optional help="Photographer or source, for your own records." {...form.bind("credit")} />
        <div className="flex justify-between"><button className="btn" disabled={busy}>Save</button><button type="button" className="btn btn-line" onClick={() => setAsk(true)}><Trash2 size={16} />Delete</button></div>
      </div>
      <Confirm ask={ask ? "Delete this picture?" : null} busy={busy} onClose={() => setAsk(false)} onYes={async () => { const ok = await act(() => remove(`admin/media/${asset.id}/`), "Picture deleted"); setAsk(false); if (ok) done(); }} />
    </form>
  );
}
