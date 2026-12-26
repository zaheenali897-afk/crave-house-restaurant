import { Link, useParams } from "react-router";
import { Input } from "@/components/Form";
import { post } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { useForm } from "./useForm";

export default function Reset() {
  const { uid, token } = useParams();
  const form = useForm({ password: "" }, (values) => post("auth/password-reset/confirm/", { uid, token, ...values }));
  return (
    <AuthShell title="Choose a new password">
      {form.saved ? <><p className="notice notice-good" role="status">Your password is changed.</p><Link to="/login" className="btn">Sign in</Link></> : (
        <form onSubmit={form.submit} className="grid gap-5">
          {form.message && <p role="alert" className="notice notice-bad">{form.message} <Link to="/forgot-password" className="link">Ask for a new link</Link></p>}
          <Input label="New password" type="password" autoComplete="new-password" required minLength={8} {...form.bind("password")} />
          <button className="btn" disabled={form.busy}>Save password</button>
        </form>
      )}
    </AuthShell>
  );
}
