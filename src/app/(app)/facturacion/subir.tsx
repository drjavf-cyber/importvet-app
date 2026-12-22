"use client";
import { useActionState } from "react";

export function SubirFactura({ action }: { action: (s: string | null, f: FormData) => Promise<string | null> }) {
  const [msg, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <div>
        <label className="label" htmlFor="xml">XML de la factura (del correo)</label>
        <input id="xml" name="archivo" type="file" accept=".xml,text/xml" multiple className="text-sm" />
      </div>
      <button className="btn-ghost" disabled={pending}>{pending ? "Leyendo…" : "Procesar"}</button>
      {msg && <p className="w-full whitespace-pre-line text-sm text-slate-700" role="status">{msg}</p>}
    </form>
  );
}
