import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { clp } from "@/lib/format";
import { Empty } from "@/components/ui";
import { guardarProducto } from "./actions";

export default async function Productos() {
  const s = await requireSession();
  const rows = await sql`select sku, nombre, familia, precio_lista::float8 precio, ficha, activo from products
                         where ${s.role === "socio"} or activo order by familia nulls last, nombre`;
  return (
    <>
      <div>
        <h1>Productos y fichas técnicas</h1>
        <p className="text-sm text-slate-500">{s.role === "socio" ? "Edita la ficha y el precio de lista que ven los representantes al tomar pedidos." : "Información para presentar cada producto."}</p>
      </div>
      {rows.length === 0 ? <Empty>No hay productos cargados.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((p) => (
            <details key={p.sku} className="card group">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{p.nombre}{!p.activo && <span className="ml-2 text-xs text-slate-400">(inactivo)</span>}</div>
                  <div className="text-xs text-slate-500">{p.familia ?? "—"} · SKU {p.sku}</div>
                </div>
                <div className="text-right text-sm">
                  <div className="tabular-nums">{p.precio ? clp(p.precio) : "—"}</div>
                  <div className="text-xs text-brand-600 group-open:hidden">{p.ficha ? "Ver ficha" : s.role === "socio" ? "Editar" : ""}</div>
                </div>
              </summary>
              <div className="mt-3 border-t border-slate-100 pt-3">
                {s.role === "socio" ? (
                  <form action={guardarProducto} className="space-y-2">
                    <input type="hidden" name="sku" value={p.sku} />
                    <div className="flex gap-2">
                      <div className="flex-1"><label className="label">Precio lista neto</label><input name="precio" className="input" defaultValue={p.precio ?? ""} inputMode="numeric" /></div>
                      <label className="mt-5 flex items-center gap-1.5 text-sm"><input type="checkbox" name="activo" defaultChecked={p.activo} /> Activo</label>
                    </div>
                    <div>
                      <label className="label">Ficha técnica</label>
                      <textarea name="ficha" rows={8} className="input" defaultValue={p.ficha ?? ""}
                        placeholder={"Composición:\nIndicaciones:\nDosis:\nPresentación:\nArgumentos de venta:"} />
                    </div>
                    <button className="btn">Guardar</button>
                  </form>
                ) : p.ficha ? (
                  <p className="whitespace-pre-line text-sm">{p.ficha}</p>
                ) : (
                  <p className="text-sm text-slate-400">Ficha técnica aún no cargada.</p>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}
