"use client";
import { useActionState } from "react";

export function LoginForm({ action }: { action: (s: string | null, f: FormData) => Promise<string | null> }) {
  const [error, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="card space-y-4">
      <div>
        <label className="label" htmlFor="u">Usuario</label>
        <input id="u" name="username" className="input" autoComplete="username" autoCapitalize="none" required />
      </div>
      <div>
        <label className="label" htmlFor="p">Contraseña</label>
        <input id="p" name="password" type="password" className="input" autoComplete="current-password" required />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button className="btn w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
