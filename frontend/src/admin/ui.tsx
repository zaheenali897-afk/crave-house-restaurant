import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link } from "react-router";
import { Dialog } from "@/components/Dialog";
import { messageOf } from "@/lib/api";
import { STATUS_LABEL } from "@/lib/format";
import type { Page } from "@/lib/types";

/* ---- messages in the corner ---- */
type Toast = { id: number; text: string; bad?: boolean; link?: string };
let toasts: Toast[] = [];
let nextId = 1;
const watchers = new Set<() => void>();
const publish = (list: Toast[]) => { toasts = list; watchers.forEach((run) => run()); };
const dismiss = (id: number) => publish(toasts.filter((t) => t.id !== id));
export function say(text: string, more: { bad?: boolean; link?: string } = {}) {
  const id = nextId++;
  publish([...toasts.slice(-2), { id, text, ...more }]);
  setTimeout(() => dismiss(id), more.bad || more.link ? 9000 : 3500);
}
export function Toasts() {
  const list = useSyncExternalStore((run) => { watchers.add(run); return () => watchers.delete(run); }, () => toasts);
  return (
    <div className="no-print pointer-events-none fixed inset-x-4 bottom-4 z-[80] grid justify-items-end gap-2" role="status" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-control py-2 pr-2 pl-4 font-medium shadow-lift ${t.bad ? "bg-tomato-deep text-white" : "bg-ink text-cream"}`}>
            {t.link ? <Link to={t.link} className="link py-1">{t.text}</Link> : <span className="py-1">{t.text}</span>}
            <button type="button" className="icon-btn" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={16} /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Runs one change, says how it went and refreshes everything that may show it, the public site included. */
export function useAct() {
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const refresh = () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "session" && q.queryKey[0] !== "cart" });
  const act = async (work: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try { await work(); await refresh(); if (done) say(done); return true; }
    catch (error) { say(messageOf(error), { bad: true }); return false; }
    finally { setBusy(false); }
  };
  return { act, busy, refresh };
}

/* ---- leaving with unsaved work ---- */
let unsaved = false;
export const hasUnsaved = () => unsaved;
export const clearUnsaved = () => { unsaved = false; };
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    unsaved = dirty;
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", stop);
    return () => { unsaved = false; removeEventListener("beforeunload", stop); };
  }, [dirty]);
}

/* ---- building blocks ---- */
export function Head({ title, back, children, note }: { title: string; back?: { to: string; label: string }; children?: ReactNode; note?: ReactNode }) {
  useEffect(() => { document.title = `${title} | Dashboard`; }, [title]);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {back && <Link to={back.to} className="link no-print inline-block pb-1 font-medium">{back.label}</Link>}
        <h1 className="text-[1.75rem] leading-tight font-[820] tracking-[-0.03em]" style={{ fontStretch: "108%" }}>{title}</h1>
        {note && <p className="muted mt-1 max-w-2xl">{note}</p>}
      </div>
      {children && <div className="no-print flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
export const Panel = ({ title, note, children, className = "", action }: { title?: string; note?: ReactNode; children: ReactNode; className?: string; action?: ReactNode }) => (
  <section className={`adm-panel ${className}`}>
    {(title || action) && <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-1"><div>{title && <h2 className="adm-title">{title}</h2>}{note && <p className="muted text-[0.9063rem]">{note}</p>}</div>{action}</div>}
    {children}
  </section>
);
export const FormPanel = ({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) => <Panel title={title} note={note}><div className="grid gap-5 p-5 pt-3 sm:grid-cols-2">{children}</div></Panel>;

const TONES: Record<string, string> = { pending: "#d98a12", confirmed: "#35607d", preparing: "#35607d", ready: "#6b2a4c", out_for_delivery: "#6b2a4c", completed: "#3f6d33", cancelled: "#a5230f", unpaid: "#d98a12", paid: "#3f6d33", failed: "#a5230f", refunded: "#6d6459", approved: "#3f6d33", rejected: "#a5230f", good: "#3f6d33", bad: "#a5230f", quiet: "#8a7f72", warn: "#d98a12" };
export const Badge = ({ tone, children }: { tone: string; children?: ReactNode }) => <span className="adm-badge" style={{ "--tone": TONES[tone] } as React.CSSProperties}>{children ?? STATUS_LABEL[tone] ?? tone}</span>;

export const Switch = ({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) => <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={disabled} className="adm-switch" onClick={() => onChange(!on)} />;
export const SwitchRow = ({ on, onChange, label, help, error }: { on: boolean; onChange: (on: boolean) => void; label: string; help?: ReactNode; error?: string }) => (
  <div className="flex items-start justify-between gap-5 sm:col-span-2"><div><p className="font-medium">{label}</p>{help && <p className="field-help">{help}</p>}{error && <p className="field-error">{error}</p>}</div><Switch on={on} onChange={onChange} label={label} /></div>
);

export const Pager = ({ page, set }: { page?: Page<unknown>; set: (page: number) => void }) => !page || page.pages < 2 ? null : (
  <nav aria-label="Pages" className="flex items-center justify-between gap-4 border-t border-ink/10 px-5 py-3">
    <span className="muted">{page.count} in total</span>
    <span className="flex items-center gap-3"><button type="button" className="btn btn-line" disabled={page.page <= 1} onClick={() => set(page.page - 1)}>Previous</button><span className="tabular-nums">{page.page} of {page.pages}</span><button type="button" className="btn btn-line" disabled={page.page >= page.pages} onClick={() => set(page.page + 1)}>Next</button></span>
  </nav>
);
export const Nothing = ({ children }: { children: ReactNode }) => <p className="muted px-5 py-12 text-center">{children}</p>;
export const Problem = ({ error, retry }: { error: unknown; retry?: () => void }) => <div className="notice notice-bad flex flex-wrap items-center justify-between gap-3" role="alert">{messageOf(error)}{retry && <button type="button" className="btn btn-line" onClick={retry}>Try again</button>}</div>;
export const Wait = () => <div className="grid gap-4" role="status" aria-label="Loading"><div className="skeleton h-9 w-56" /><div className="skeleton h-72" /></div>;

/** A question before something that cannot be taken back. */
export function Confirm({ ask, onClose, onYes, yes = "Delete", busy, children }: { ask: string | null; onClose: () => void; onYes: () => void; yes?: string; busy?: boolean; children?: ReactNode }) {
  return (
    <Dialog open={!!ask} onClose={onClose} title={ask ?? ""} width="28rem"
      footer={<div className="flex justify-end gap-2"><button type="button" className="btn btn-line" onClick={onClose}>Keep it</button><button type="button" className="btn" onClick={onYes} disabled={busy}>{yes}</button></div>}>
      <div className="p-6">{children ?? "This cannot be undone."}</div>
    </Dialog>
  );
}

/** Sticks to the bottom while a long form has changes. */
export const SaveBar = ({ dirty, busy, onReset, message }: { dirty: boolean; busy: boolean; onReset: () => void; message?: string }) => (
  <AnimatePresence>
    {(dirty || message) && (
      <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ duration: 0.2 }} className="sticky bottom-3 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-panel bg-ink px-5 py-3 text-cream shadow-lift">
        <span role={message ? "alert" : undefined} className="font-medium">{message || "You have unsaved changes"}</span>
        <span className="flex gap-2"><button type="button" className="btn btn-line" onClick={onReset} disabled={busy}>Undo changes</button><button type="submit" className="btn" disabled={busy}>{busy ? "Saving" : "Save"}</button></span>
      </motion.div>
    )}
  </AnimatePresence>
);

/** Drag by the handle, or use the arrows. Calls back once, when the row is dropped. */
export function SortList<T>({ items, keyOf, onSort, render, label }: { items: T[]; keyOf: (item: T) => string | number; onSort: (items: T[]) => void; render: (item: T, index: number) => ReactNode; label: string }) {
  const [list, setList] = useState(items);
  const latest = useRef(items);
  useEffect(() => { setList(items); latest.current = items; }, [items]);
  const move = (from: number, to: number) => { const next = [...list]; next.splice(to, 0, next.splice(from, 1)[0]); setList(next); latest.current = next; onSort(next); };
  return (
    <Reorder.Group axis="y" values={list} onReorder={(next) => { setList(next); latest.current = next; }} aria-label={label} className="divide-y divide-ink/8">
      {list.map((item, i) => <Row key={keyOf(item)} item={item} drop={() => { if (latest.current.some((x, n) => keyOf(x) !== keyOf(items[n]))) onSort(latest.current); }}
        up={i > 0 ? () => move(i, i - 1) : undefined} down={i < list.length - 1 ? () => move(i, i + 1) : undefined}>{render(item, i)}</Row>)}
    </Reorder.Group>
  );
}
function Row<T>({ item, children, up, down, drop }: { item: T; children: ReactNode; up?: () => void; down?: () => void; drop: () => void }) {
  const drag = useDragControls();
  return (
    <Reorder.Item value={item} dragListener={false} dragControls={drag} onDragEnd={drop} className="relative flex items-center gap-2 bg-paper px-3 py-2.5 first:rounded-t-panel last:rounded-b-panel">
      <span className="flex flex-none items-center">
        <span className="hidden cursor-grab touch-none p-2 opacity-50 hover:opacity-100 sm:block" onPointerDown={(e) => drag.start(e)} aria-hidden><GripVertical size={17} /></span>
        <span className="grid"><button type="button" className="grid h-6 w-8 place-items-center disabled:opacity-25" disabled={!up} onClick={up} aria-label="Move up"><ArrowUp size={14} /></button><button type="button" className="grid h-6 w-8 place-items-center disabled:opacity-25" disabled={!down} onClick={down} aria-label="Move down"><ArrowDown size={14} /></button></span>
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </Reorder.Item>
  );
}

/* datetime-local fields speak local time without a zone */
export const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const fromLocal = (value: string) => (value ? new Date(value).toISOString() : null);
export const orNull = (value: unknown) => (value === "" || value === undefined ? null : value);
