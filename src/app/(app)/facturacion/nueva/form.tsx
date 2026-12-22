"use client";
import { useActionState, useState } from "react";
import { Combo, type Opcion } from "@/components/Combo";
import { num } from "@/lib/format";

type Cliente = { rut: string; empresa: string };
type Producto = { sku: string; nombre: string; unidades: number | null };
type Linea = { texto: string; sku: string; cantidad: string };

export function SolicitudForm({ action, clientes, productos }: {
  action: (s: string | null, f: FormData) => Promise<string | null>; clientes: Cliente[]; productos: Producto[];
}) {
  const [error, run, pending] = useActionState(action, null);
  const [rut, setRut] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([{ texto: "", sku: "", cantidad: "" }]);

  const optRut: Opcion[] = clientes.map((c) => ({ value: c.rut, label: c.rut, sub: c.empresa, buscar: [c.rut] }));
  const optEmp: Opcion[] = clientes.map((c) => ({ value: c.rut, label: c.empresa, sub: c.rut, buscar: [c.empresa] }));
  const optProd: Opcion[] = productos.map((p) => ({
    value: p.sku, label: p.nombre, buscar: [p.nombre, p.sku],
    sub: p.unidades === null ? "Sin stock cargado" : p.unidades > 0 ? `${num(p.unidades)} en bodega` : "Sin stock",
  }));
  const elegirCliente = (o: Opcion) => { const c = clientes.find((x) => x.rut === o.value)!; setRut(c.rut); setEmpresa(c.empresa); };
  const set = (k: number, v: Partial<Linea>) => setLineas(lineas.map((l, j) => (j === k ? { ...l, ...v } : l)));
  const listas = lineas.filter((l) => l.sku && Number(l.cantidad) > 0).length;

  return (
    <form action={run} className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <Combo label="RUT" name="rut" value={rut} onChange={setRut} onPick={elegirCliente} opciones={optRut}
          placeholder="Ej: 76.080.982-9" required />
        <Combo label="Empresa" name="empresa" value={empresa} onChange={setEmpresa} onPick={elegirCliente} opciones={optEmp}
          placeholder="Escribe las primeras letras" required />
      </div>

      <div className="card space-y-3">
        {lineas.map((l, k) => (
          <div key={k} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
            <Combo label={k === 0 ? "Producto" : `Producto ${k + 1}`} name="producto_txt" value={l.texto}
              onChange={(v) => set(k, { texto: v, sku: "" })} onPick={(o) => set(k, { texto: o.label, sku: o.value })}
              opciones={optProd} placeholder="Primeras letras del producto" />
            <input type="hidden" name="sku" value={l.sku} />
            <div>
              <label className="label" htmlFor={`c${k}`}>Cantidad</label>
              <input id={`c${k}`} name="cantidad" type="number" min={1} step={1} inputMode="numeric" className="input text-right"
                value={l.cantidad} onChange={(e) => set(k, { cantidad: e.target.value })} />
            </div>
            <button type="button" className="btn-ghost mb-0.5 px-2" aria-label="Quitar producto" disabled={lineas.length === 1}
              onClick={() => setLineas(lineas.filter((_, j) => j !== k))}>✕</button>
            {l.texto && !l.sku && <p className="col-span-3 -mt-1 text-xs text-amber-700">Elige el producto de la lista.</p>}
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => setLineas([...lineas, { texto: "", sku: "", cantidad: "" }])}>
          + Agregar otro producto
        </button>
      </div>

      <div className="card">
        <label className="label" htmlFor="notas">Notas (opcional)</label>
        <input id="notas" name="notas" className="input" placeholder="Ej: entregado con guía 1234" />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button className="btn" disabled={pending || !listas}>{pending ? "Guardando…" : "Guardar solicitud"}</button>
      </div>
    </form>
  );
}
