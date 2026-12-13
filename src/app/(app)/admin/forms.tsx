"use client";
import { useActionState } from "react";
import type { ImportResult } from "@/lib/importers";
import { Notice } from "@/components/ui";

export function UploadForm({ action, tipo, titulo, ayuda }: {
  action: (s: ImportResult | null, f: FormData) => Promise<ImportResult>; tipo: string; titulo: string; ayuda: string;
}) {
  const [r, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="card space-y-2">
      <h2>{titulo}</h2>
      <p className="text-sm text-slate-500">{ayuda}</p>
      <input type="hidden" name="tipo" value={tipo} />
      <input type="file" name="archivo" accept=".xlsx" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-brand-700" required />
      <button className="btn" disabled={pending}>{pending ? "Procesando…" : "Cargar"}</button>
      {r && <Notice tone={r.ok ? "ok" : "error"}>{r.mensaje}</Notice>}
    </form>
  );
}

type U = { id: number; username: string; name: string; role: string; vendedor: string | null; active: boolean; tiene_clave: boolean };

export function UserForm({ action, u }: { action: (s: string | null, f: FormData) => Promise<string | null>; u?: U }) {
  const [r, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="grid items-end gap-2 border-b border-slate-100 py-3 sm:grid-cols-[1fr_1fr_8rem_1fr_1fr_auto_auto]">
      {u && <input type="hidden" name="id" value={u.id} />}
      <div><label className="label">Usuario</label><input name="username" className="input" defaultValue={u?.username} required /></div>
      <div><label className="label">Nombre</label><input name="name" className="input" defaultValue={u?.name} required /></div>
      <div><label className="label">Rol</label>
        <select name="role" className="input" defaultValue={u?.role ?? "rep"}>
          <option value="socio">Socio</option><option value="rep">Representante</option><option value="bodega">Bodega</option>
        </select>
      </div>
      <div><label className="label">Nombre en el software</label><input name="vendedor" className="input" defaultValue={u?.vendedor ?? ""} placeholder="Como aparece en 'Vendedor'" /></div>
      <div><label className="label">{u ? (u.tiene_clave ? "Nueva clave (opcional)" : "⚠ Asignar clave") : "Clave"}</label>
        <input name="password" type="password" className="input" autoComplete="new-password" minLength={8} /></div>
      <label className="flex items-center gap-1.5 pb-2 text-sm"><input type="checkbox" name="active" defaultChecked={u?.active ?? true} /> Activo</label>
      <div className="flex items-center gap-2 pb-0.5">
        <button className="btn" disabled={pending}>{u ? "Guardar" : "Crear"}</button>
        {r && <span className={`text-xs ${r === "ok" ? "text-green-700" : "text-red-600"}`}>{r === "ok" ? "✓" : r}</span>}
      </div>
    </form>
  );
}
