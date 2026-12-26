import { Link } from "react-router";
import { Input } from "@/components/Form";
import { post } from "@/lib/api";
import { AuthShell } from "./AuthShell";
import { useForm } from "./useForm";

export default function Forgot() {
  const form = useForm({ email: "" }, (values) => post("auth/password-reset/", values));
  return (
    <AuthShell title="Reset your password" intro={form.saved ? undefined : "We will email you a link to choose a new one."}>
      {form.saved ? <p className="notice notice-good" role="status">If there is an account for that address, a reset link is on its way.</p> : (
        <form onSubmit={form.submit} className="grid gap-5">
          {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
          <Input label="Email" type="email" autoComplete="email" required {...form.bind("email")} />
          <button className="btn" disabled={form.busy}>Send the link</button>
        </form>
      )}
      <Link to="/login" className="link justify-self-start py-1">Back to sign in</Link>
    </AuthShell>
  );
}
