import { Link, useNavigate, useSearchParams, Navigate } from "react-router";
import { Input } from "@/components/Form";
import { post } from "@/lib/api";
import { useSessionChange, useUser } from "@/lib/queries";
import type { Session } from "@/lib/types";
import { AuthShell } from "./AuthShell";
import { useForm } from "./useForm";

/** Only addresses on this site are followed after signing in. */
export const safeNext = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : "");

export default function Login() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const user = useUser();
  const change = useSessionChange();
  const next = safeNext(params.get("next"));
  const landing = (role: string) => next || (role === "customer" ? "/account" : "/admin");
  const form = useForm({ email: "", password: "" }, async (values) => {
    const session = await post<Session>("auth/login/", values);
    await change(session);
    go(landing(session.user!.role), { replace: true });
  });
  if (user && !form.busy) return <Navigate to={landing(user.role)} replace />;
  return (
    <AuthShell title="Welcome back">
      <form onSubmit={form.submit} className="grid gap-5">
        {form.message && <p role="alert" className="notice notice-bad">{form.message}</p>}
        <Input label="Email" type="email" autoComplete="email" required {...form.bind("email")} />
        <Input label="Password" type="password" autoComplete="current-password" required {...form.bind("password")} />
        <button className="btn" disabled={form.busy}>Sign in</button>
      </form>
      <p className="flex flex-wrap justify-between gap-3"><Link to="/forgot-password" className="link py-1">Forgot your password?</Link><Link to={`/signup${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="link py-1 font-semibold">Create an account</Link></p>
    </AuthShell>
  );
}
