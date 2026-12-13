"use client";
import { useActionState, useState, useTransition } from "react";
import type { ImportResult } from "@/lib/importers";
import { Notice } from "@/components/ui";

export function KameForm({ sync, diag, configurado, desdeSugerido, hoy }: {
  sync: (s: ImportResult | null, f: FormData) => Promise<ImportResult>;
  diag: () => Promise<{ ok: boolean; texto: string }>;
  configurado: boolean; desdeSugerido: string; hoy: string;
}) {
  const [r, run, pending] = useActionState(sync, null);
  const [d, setD] = useState<{ ok: boolean; texto: string } | null>(null);
  const [diagPending, start] = useTransition();
  if (!configurado)
    return <Notice tone="warn">Falta conectar Kame: agrega <b>KAME_CLIENT_ID</b>, <b>KAME_CLIENT_SECRET</b> y <b>CRON_SECRET</b> en Vercel (Configuración → Variables de entorno) y vuelve a desplegar.</Notice>;
  return (
    <div className="space-y-3">
      <form action={run} className="flex flex-wrap items-end gap-2">
        <div><label className="label">Desde</label><input name="desde" type="date" defaultValue={desdeSugerido} className="input" /></div>
        <div><label className="label">Hasta</label><input name="hasta" type="date" defaultValue={hoy} className="input" /></div>
        <label className="flex items-center gap-1.5 pb-2 text-sm"><input type="checkbox" name="stock" defaultChecked /> Actualizar stock</label>
        <button className="btn" disabled={pending}>{pending ? "Sincronizando… (puede tardar)" : "Sincronizar ahora"}</button>
        <button type="button" className="btn-ghost" disabled={diagPending} onClick={() => start(async () => setD(await diag()))}>
          {diagPending ? "Probando…" : "Probar conexión"}
        </button>
      </form>
      {r && <Notice tone={r.ok ? "ok" : "error"}>{r.mensaje}</Notice>}
      {d && <pre className={`max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border p-3 text-xs ${d.ok ? "border-slate-200 bg-slate-50" : "border-red-200 bg-red-50 text-red-900"}`}>{d.texto}</pre>}
    </div>
  );
}
