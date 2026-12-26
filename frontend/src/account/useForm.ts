import { useState, type FormEvent } from "react";
import { ApiError, messageOf } from "@/lib/api";

/** Values, busy state and the server's own messages for a simple form. */
export function useForm<T extends Record<string, any>>(start: T, send: (values: T) => Promise<unknown>) {
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const set = (key: keyof T, value: unknown) => { setSaved(false); setValues((now) => ({ ...now, [key]: value })); };
  const bind = (key: keyof T & string) => ({ name: key as string, value: String(values[key] ?? ""), error: errors[key], onChange: (e: { target: { value: string } }) => set(key, e.target.value) });
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true); setErrors({}); setMessage(""); setSaved(false);
    try { await send(values); setSaved(true); }
    catch (error) {
      const fields = error instanceof ApiError ? error.errors : {};
      setErrors(fields);
      if (!Object.keys(fields).some((k) => k in values)) setMessage(messageOf(error));
    } finally { setBusy(false); }
  };
  return { values, setValues, set, bind, errors, message, busy, saved, submit };
}
