import { requireSession } from "@/lib/auth";
import { stockEstado } from "@/lib/data";
import { fecha, num } from "@/lib/format";
import { EstadoStock, Notice } from "@/components/ui";
import { guardarParametros } from "./actions";

export default async function Stock() {
  const s = await requireSession();
  const { rows: todos, hasta, stockAl } = await stockEstado();
  const rows = todos.filter((r) => !r.de);
  const gestion = s.role !== "rep"; // socios y bodega ven sugerencias y parámetros
  const cuenta = (e: string) => rows.filter((r) => r.estado === e).length;

  return (
    <>
      <div>
        <h1>Stock y reposición</h1>
        <p className="text-sm text-slate-500">
          {stockAl ? `Stock al ${fecha(stockAl)}` : "Stock no cargado"} · velocidad de venta: la mayor entre los últimos 90 y 180 días, con ventas hasta el {fecha(hasta)}
        </p>
      </div>
      {!stockAl && <Notice tone="warn">Falta cargar el stock por SKU desde el software (Administración → Cargar archivos). Mientras tanto se muestra solo la velocidad de venta.</Notice>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["quiebre", "critico", "reponer", "ok"] as const).map((e) => (
          <div key={e} className="card flex items-center justify-between">
            <EstadoStock estado={e} /><span className="text-2xl font-semibold tabular-nums">{cuenta(e)}</span>
          </div>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th>Producto</th><th>Estado</th><th className="r">Stock</th><th className="r">En tránsito</th>
            <th className="r">Venta/mes</th><th className="r">Cobertura</th>
            {gestion && <><th className="r">Punto reorden</th><th className="r">Pedir</th><th className="r">Plazo import. / seguridad (días)</th></>}
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.sku}>
                <td>{r.nombre}<div className="text-xs text-slate-400">{r.sku}{r.incluye && ` · incluye ${r.incluye.toLowerCase()}`}</div></td>
                <td><EstadoStock estado={r.estado} /></td>
                <td className="r">{r.unidades === null ? "—" : num(r.unidades)}</td>
                <td className="r">{r.transito ? <>{num(r.transito)}{r.llegada && <div className="text-xs text-slate-400">{fecha(r.llegada)}</div>}</> : "—"}</td>
                <td className="r">{num(r.diario * 30)}</td>
                <td className="r">{r.cobertura === null ? "—" : r.cobertura > 999 ? "+999 días" : `${num(r.cobertura)} días`}</td>
                {gestion && (
                  <>
                    <td className="r">{num(r.puntoReorden)}</td>
                    <td className={`r ${r.sugerido ? "font-semibold text-brand-700" : "text-slate-400"}`}>{r.sugerido ? num(r.sugerido) : "—"}</td>
                    <td className="r">
                      <form action={guardarParametros} className="flex justify-end gap-1">
                        <input type="hidden" name="sku" value={r.sku} />
                        <input name="lead" type="number" min={0} max={720} defaultValue={r.leadTime} className="input w-16 px-1.5 py-1 text-right" aria-label="Plazo de importación en días" />
                        <input name="seg" type="number" min={0} max={365} defaultValue={r.seguridad} className="input w-14 px-1.5 py-1 text-right" aria-label="Días de seguridad" />
                        <button className="btn-ghost px-2 py-1 text-xs">OK</button>
                      </form>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card text-sm text-slate-600">
        <h2 className="mb-2 text-slate-900">Cómo se calcula</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Cobertura</b> = (stock + en tránsito) ÷ venta diaria. La venta diaria es la mayor entre el promedio de los últimos 90 y de los últimos 180 días, para que un quiebre reciente no haga parecer que se vende menos.</li>
          <li><b>Crítico</b>: la cobertura es menor que el plazo de importación. Si no se pide hoy, habrá quiebre antes de que llegue la compra.</li>
          <li><b>Reponer</b>: el stock bajó del punto de reorden = venta diaria × (plazo de importación + días de seguridad).</li>
          {gestion && <li><b>Pedir</b>: cantidad para cubrir el plazo de importación, la seguridad y 90 días más de venta.</li>}
        </ul>
      </div>
    </>
  );
}
