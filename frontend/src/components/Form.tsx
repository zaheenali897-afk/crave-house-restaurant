import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

type Base = { label: string; help?: ReactNode; error?: string; wrap?: string };

function Shell({ id, label, help, error, wrap = "", optional, children }: Base & { id: string; optional?: boolean; children: ReactNode }) {
  return (
    <div className={`field ${wrap}`}>
      <label htmlFor={id} className="field-label">{label}{optional && <span className="font-normal opacity-65"> (optional)</span>}</label>
      {children}
      {error ? <p id={`${id}-note`} className="field-error" role="alert">{error}</p> : help ? <p id={`${id}-note`} className="field-help">{help}</p> : null}
    </div>
  );
}
const noted = (id: string, { error, help }: Base) => ({ "aria-invalid": error ? true : undefined, "aria-describedby": error || help ? `${id}-note` : undefined });

export function Input({ label, help, error, wrap, optional, className = "", ...rest }: Base & { optional?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <Shell {...{ id, label, help, error, wrap, optional }}><input id={id} className={`input ${className}`} {...noted(id, { label, error, help })} {...rest} /></Shell>;
}
export function Area({ label, help, error, wrap, optional, className = "", ...rest }: Base & { optional?: boolean } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Shell {...{ id, label, help, error, wrap, optional }}><textarea id={id} className={`input ${className}`} {...noted(id, { label, error, help })} {...rest} /></Shell>;
}
export function Select({ label, help, error, wrap, className = "", children, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return <Shell {...{ id, label, help, error, wrap }}><select id={id} className={`input ${className}`} {...noted(id, { label, error, help })} {...rest}>{children}</select></Shell>;
}
export function Check({ label, help, className = "", ...rest }: { label: ReactNode; help?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`flex items-start gap-3 ${className}`}>
      <input type="checkbox" className="check mt-0.5" {...rest} />
      <span><span className="font-medium">{label}</span>{help && <span className="field-help block">{help}</span>}</span>
    </label>
  );
}
