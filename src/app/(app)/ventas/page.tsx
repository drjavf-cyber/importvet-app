import { requireSession } from "@/lib/auth";
import { clientesRanking, porVendedor, productosRanking, resumen, ventasMensuales } from "@/lib/data";
import { fecha, mm, MESES, num, pct } from "@/lib/format";
import { Kpi, Notice, Progress } from "@/components/ui";
import { LineChart } from "@/components/LineChart";

export default async function Ventas() {
  await requireSession(["socio"]);
  const r = await resumen();
  if (!r) return <Notice tone="warn">Aún no hay ventas cargadas.</Notice>;
  const { anio, hasta } = r;
  const [m, clientes, productos, vendedores] = await Promise.all([
    ventasMensuales(anio), clientesRanking(anio, hasta!), productosRanking(anio), porVendedor(anio),
  ]);
  const actual = m[anio].map((v, i) => (i < r.mes ? v : null));
  const margenMes = m[anio].map((v, i) => (i < r.mes && v ? (v - m.costo[i]) / v : null));
  const totalProd = productos.reduce((a, p) => a + p.venta, 0);
  const caen = clientes.filter((c) => c.prevYtd > 3e6 && c.varYtd !== null && c.varYtd < -0.1);

  return (
    <>
      <div>
        <h1>Análisis de ventas {anio}</h1>
        <p className="text-sm text-slate-500">Datos al {fecha(hasta)}. Montos netos. El año anterior se compara al mismo día.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Venta acumulada" value={mm(r.ytd, 0)} sub={`${anio - 1} a la misma fecha: ${mm(r.prevYtd, 0)}`} />
        <Kpi label="Crecimiento" value={r.varYtd === null ? "—" : `${r.varYtd >= 0 ? "+" : ""}${pct(r.varYtd, 1)}`}
          sub={`${anio - 1} cerró en ${mm(r.prevTotal, 0)}`} tone={(r.varYtd ?? 0) >= 0 ? "good" : "bad"} />
        <Kpi label="Avance meta" value={pct(r.avance, 1)} sub={`Meta ${mm(r.meta, 0)} · faltan ${mm(r.falta, 0)}`} />
        <Kpi label="Proyección año" value={mm(r.proyeccion, 0)}
          sub={`${pct(r.proyeccion / r.meta)} de la meta · supone que el resto del año repite ${anio - 1} (${mm(r.restoPrev, 0)})`} tone={r.proyeccion >= r.meta ? "good" : "bad"} />
      </div>

      <div className="card">
        <h2 className="mb-2">Venta mensual</h2>
        <LineChart labels={MESES} series={[
          { name: String(anio), color: "var(--s1)", data: actual },
          { name: String(anio - 1), color: "var(--s2)", data: m[anio - 1] },
          { name: String(anio - 2), color: "var(--s3)", data: m[anio - 2] },
        ]} />
        <p className="mt-2 text-xs text-slate-500">{MESES[r.mes - 1]} {anio} es un mes parcial (hasta el {fecha(hasta)}).</p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-brand-600">Ver tabla</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Mes</th><th className="r">{anio - 2}</th><th className="r">{anio - 1}</th><th className="r">{anio}</th><th className="r">Var %</th><th className="r">Margen {anio}</th></tr></thead>
              <tbody>
                {MESES.map((mes, i) => (
                  <tr key={mes}>
                    <td>{mes}</td>
                    <td className="r">{mm(m[anio - 2][i])}</td>
                    <td className="r">{mm(m[anio - 1][i])}</td>
                    <td className="r">{actual[i] === null ? "—" : mm(actual[i]!)}</td>
                    <td className="r">{actual[i] !== null && m[anio - 1][i] ? pct(actual[i]! / m[anio - 1][i] - 1) : "—"}</td>
                    <td className="r">{pct(margenMes[i], 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      {caen.length > 0 && (
        <Notice tone="warn">
          <b>Clientes que compran menos que el año pasado:</b>{" "}
          {caen.map((c) => `${c.cliente} (${pct(c.varYtd)})`).join(", ")}.
        </Notice>
      )}

      <div className="card">
        <h2 className="mb-3">Clientes</h2>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>
              <th>Cliente</th><th>Representante</th><th className="r">{anio}</th><th className="r">{anio - 1} misma fecha</th>
              <th className="r">Var %</th><th className="r">Part. %</th><th className="r">Margen</th><th className="min-w-36">Avance meta</th>
            </tr></thead>
            <tbody>
              {clientes.filter((c) => c.v || c.prevTotal).map((c) => (
                <tr key={c.cliente}>
                  <td className="font-medium">{c.cliente}</td>
                  <td className="text-slate-600">{c.rep ?? "—"}</td>
                  <td className="r">{mm(c.v)}</td>
                  <td className="r">{mm(c.prevYtd)}</td>
                  <td className={`r ${c.varYtd === null ? "" : c.varYtd >= 0 ? "text-green-700" : "text-red-700"}`}>
                    {c.varYtd === null ? (c.v ? "nuevo" : "—") : `${c.varYtd >= 0 ? "+" : ""}${pct(c.varYtd)}`}
                  </td>
                  <td className="r">{pct(c.v / r.ytd, 1)}</td>
                  <td className="r">{pct(c.margen, 1)}</td>
                  <td>{c.meta ? <Progress value={c.v / c.meta} /> : <span className="text-xs text-slate-400">sin meta</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <h2 className="mb-3">Productos</h2>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Producto</th><th className="r">Unidades</th><th className="r">Bonif.</th><th className="r">Venta</th><th className="r">Part. %</th><th className="r">Margen</th></tr></thead>
              <tbody>
                {productos.filter((p) => p.venta || p.unidades).map((p) => {
                  const mg = p.venta ? (p.venta - p.costo) / p.venta : null;
                  return (
                    <tr key={(p.sku ?? "") + p.nombre}>
                      <td>{p.nombre}<div className="text-xs text-slate-400">{p.familia}</div></td>
                      <td className="r">{num(p.unidades)}</td>
                      <td className="r">{p.bonificadas ? num(p.bonificadas) : "—"}</td>
                      <td className="r">{mm(p.venta)}</td>
                      <td className="r">{pct(p.venta / totalProd, 1)}</td>
                      <td className={`r ${mg !== null && (mg > 0.85 || mg < 0.55) ? "font-medium text-amber-700" : ""}`}
                        title={mg !== null && mg > 0.85 ? "Margen inusualmente alto: revisar costo cargado" : undefined}>
                        {pct(mg, 1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">Margen en ámbar: fuera de lo normal (sobre 85% o bajo 55%). Suele indicar un costo mal cargado en el software o un precio a revisar.</p>
        </div>
        <div className="card">
          <h2 className="mb-3">Por vendedor</h2>
          <ul className="space-y-3">
            {vendedores.map((v) => (
              <li key={v.vendedor}>
                <div className="flex justify-between text-sm">
                  <span>{v.vendedor}{v.role === "socio" && <span className="ml-1 text-xs text-slate-400">(socio)</span>}</span>
                  <span className="tabular-nums">{mm(v.venta)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-brand-500" style={{ width: `${(v.venta / vendedores[0].venta) * 100}%` }} />
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{v.clientes} clientes · {pct(v.venta / r.ytd, 1)} del total</div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
