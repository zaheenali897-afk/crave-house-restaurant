import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { Input } from "@/components/Form";
import { post } from "@/lib/api";
import { useSessionChange, useUser } from "@/lib/queries";
import type { Session } from "@/lib/types";
import { AuthShell } from "./AuthShell";
import { safeNext } from "./Login";
import { useForm } from "./useForm";

export default function Signup() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const user = useUser();
  const change = useSessionChange();
  const next = safeNext(params.get("next")) || "/account";
  const form = useForm({ name: "", email: "", phone: "", password: "" }, async (values) => {
    await change(await post<Session>("auth/signup/", values));
    go(next, { replace: true });
  });
  if (user && !form.busy) return <Navigate to={next} replace />;
  return (
    <AuthShell title="Join the house" intro="Save your address, follow your orders and review what you ate.">
      <form onSubmit={form.submit} className="grid gap-5">
        {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
        <Input label="Name" autoComplete="name" required maxLength={120} {...form.bind("name")} />
        <Input label="Email" type="email" autoComplete="email" required {...form.bind("email")} />
        <Input label="Phone" type="tel" autoComplete="tel" optional {...form.bind("phone")} />
        <Input label="Password" type="password" autoComplete="new-password" required minLength={8} help="At least 8 characters, and not a common one." {...form.bind("password")} />
        <button className="btn" disabled={form.busy}>Create account</button>
      </form>
      <p>Already have an account? <Link to="/login" className="link font-semibold">Sign in</Link></p>
    </AuthShell>
  );
}
