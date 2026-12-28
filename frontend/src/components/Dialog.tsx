import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { holdScroll } from "@/lib/motion";
import css from "./Dialog.module.css";

type Props = {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode;
  kind?: "center" | "drawer" | "bare"; width?: string; hideTitle?: boolean;
};

/** Built on the browser's own <dialog>: focus stays inside, Escape closes, the page behind is inert. */
export function Dialog({ open, onClose, title, children, footer, kind = "center", width = "34rem", hideTitle }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    const release = holdScroll();
    return () => { release(); dialog.close(); };
  }, [open]);

  return (
    <dialog
      ref={ref} aria-label={title} className={`${css.dialog} ${css[kind]}`} style={{ "--w": width } as React.CSSProperties}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {open && (
        <div className={`${css.panel} ${kind === "bare" ? "" : "glass-dark"}`} data-lenis-prevent>
          <header className={hideTitle ? css.floating : css.head}>
            {!hideTitle && <h2 className="display display-sm">{title}</h2>}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
          </header>
          <div className={css.body}>{children}</div>
          {footer && <footer className={css.foot}>{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
