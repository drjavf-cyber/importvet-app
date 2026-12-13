"use client";
import { useActionState } from "react";

export function ClaveForm({ action }: { action: (s: string | null, f: FormData) => Promise<string | null> }) {
  const [r, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="card max-w-md space-y-3">
      <h2>Cambiar contraseña</h2>
      <div><label className="label" htmlFor="a">Actual</label><input id="a" name="actual" type="password" className="input" autoComplete="current-password" required /></div>
      <div><label className="label" htmlFor="n">Nueva (mínimo 8)</label><input id="n" name="nueva" type="password" className="input" autoComplete="new-password" minLength={8} required /></div>
      <div><label className="label" htmlFor="r">Repetir nueva</label><input id="r" name="repetir" type="password" className="input" autoComplete="new-password" required /></div>
      <button className="btn" disabled={pending}>Guardar</button>
      {r && <p className={`text-sm ${r === "ok" ? "text-green-700" : "text-red-600"}`}>{r === "ok" ? "✓ Contraseña actualizada." : r}</p>}
    </form>
  );
}
