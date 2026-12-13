"use client";
import { useActionState, useState } from "react";
import { clp, num } from "@/lib/format";

type P = { sku: string; nombre: string; precio: number; estado: string; unidades: number | null };

export function PedidoForm({ action, clientes, productos, cliente }: {
  action: (s: string | null, f: FormData) => Promise<string | null>; clientes: string[]; productos: P[]; cliente?: string;
}) {
  const [error, run, pending] = useActionState(action, null);
  const [cant, setCant] = useState<Record<string, number>>({});
  const total = productos.reduce((a, p) => a + (cant[p.sku] ?? 0) * p.precio, 0);
  return (
    <form action={run} className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="cliente">Cliente</label>
          <select id="cliente" name="cliente" className="input" defaultValue={cliente ?? ""} required>
            <option value="" disabled>Elegir…</option>
            {clientes.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="notas">Notas (opcional)</label>
          <input id="notas" name="notas" className="input" placeholder="Ej: despachar antes del viernes" />
        </div>
      </div>
      <div className="card divide-y divide-slate-100 p-0 sm:p-0">
        {productos.map((p) => (
          <div key={p.sku} className="flex items-center gap-3 px-4 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium">{p.nombre}</div>
              <div className="flex flex-wrap gap-x-3 text-xs text-slate-500">
                <span className="tabular-nums">{clp(p.precio)}</span>
                {p.estado === "quiebre" ? <span className="text-red-700">⛔ Sin stock</span>
                  : p.estado === "critico" ? <span className="text-orange-700">▲ Stock bajo</span>
                  : p.unidades !== null ? <span className="text-green-700">✓ {num(p.unidades)} en bodega</span> : null}
                {cant[p.sku] ? <span className="font-medium text-slate-700">= {clp(cant[p.sku] * p.precio)}</span> : null}
              </div>
            </div>
            <input type="hidden" name="sku" value={p.sku} />
            <input name="cantidad" type="number" min={0} step={1} inputMode="numeric" className="input w-20 shrink-0 text-right" placeholder="0"
              value={cant[p.sku] || ""} onChange={(e) => setCant({ ...cant, [p.sku]: Number(e.target.value) })} aria-label={`Cantidad ${p.nombre}`} />
          </div>
        ))}
      </div>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
        <div className="text-lg">Total neto: <b className="tabular-nums">{clp(total)}</b></div>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button className="btn" disabled={pending || total === 0}>{pending ? "Enviando…" : "Enviar pedido a bodega"}</button>
      </div>
    </form>
  );
}
