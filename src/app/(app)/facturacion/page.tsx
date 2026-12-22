import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { historialFacturado, resumenPendiente } from "@/lib/facturacion";
import { fecha, num } from "@/lib/format";
import { Empty, Kpi, Notice } from "@/components/ui";
import { anularSolicitud, subirFacturaXml } from "./actions";
import { SubirFactura } from "./subir";

function Dias({ d }: { d: number }) {
  const c = d >= 15 ? "bg-red-100 text-red-800" : d >= 7 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${c}`}>{d} {d === 1 ? "día" : "días"}</span>;
}

export default async function Facturacion({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const s = await requireSession();
  const { ok } = await searchParams;
  const [resumen, hist, solicitudes, ultima] = await Promise.all([
    resumenPendiente(),
    historialFacturado(),
    sql`select bp.id, bp.created_at, bp.empresa, bp.rut, bp.producto, bp.cantidad, bp.pendiente, bp.notas, bp.user_id, u.name usuario,
               extract(day from now() - bp.created_at)::int dias
        from billing_pending bp left join users u on u.id = bp.user_id
        where bp.estado = 'pendiente' order by bp.created_at`,
    sql`select max(created_at) t from invoices`,
  ]);
  const unidades = resumen.reduce((a, r) => a + Number(r.pendiente), 0);
  const empresas = new Set(resumen.map((r) => r.rut)).size;
  const masAntigua = resumen.reduce((a, r) => Math.max(a, Number(r.dias)), 0);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1>Facturación pendiente</h1>
          <p className="text-sm text-slate-500">
            Se rebaja automáticamente cuando llega al correo la factura de Importvet.
            {ultima[0]?.t ? ` Última factura leída: ${fecha(ultima[0].t)}.` : " Aún no se ha leído ninguna factura."}
          </p>
        </div>
        <Link href="/facturacion/nueva" className="btn">+ Nueva solicitud</Link>
      </div>
      {ok && <Notice tone="ok">Solicitud guardada.</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Unidades por facturar" value={num(unidades)} />
        <Kpi label="Empresas" value={num(empresas)} />
        <Kpi label="Solicitudes abiertas" value={num(solicitudes.length)} />
        <Kpi label="Más antigua" value={resumen.length ? `${masAntigua} días` : "—"} tone={masAntigua >= 15 ? "bad" : undefined}
          sub={masAntigua >= 15 ? "Revisar con urgencia" : undefined} />
      </div>

      <section className="space-y-2">
        <h2>Pendiente por empresa y producto</h2>
        {resumen.length === 0 ? <Empty>No hay nada pendiente de facturar.</Empty> : (<>
          <ul className="card divide-y divide-slate-100 p-0 sm:hidden">
            {resumen.map((r) => (
              <li key={`${r.rut}-${r.sku}`} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{r.empresa}</div>
                  <div className="text-sm text-slate-600">{r.producto}</div>
                  <div className="mt-1"><Dias d={Number(r.dias)} /></div>
                </div>
                <div className="text-right"><div className="text-xl font-semibold tabular-nums">{num(r.pendiente)}</div><div className="text-xs text-slate-500">pendientes</div></div>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto p-0 sm:block sm:p-0">
            <table className="tbl">
              <thead><tr><th>Empresa</th><th>Producto</th><th className="r">Cantidad pendiente</th><th className="r">Días</th></tr></thead>
              <tbody>
                {resumen.map((r) => (
                  <tr key={`${r.rut}-${r.sku}`}>
                    <td><div className="font-medium">{r.empresa}</div><div className="text-xs text-slate-500">{r.rut}</div></td>
                    <td>{r.producto}{r.solicitudes > 1 && <span className="text-xs text-slate-500"> · {r.solicitudes} solicitudes</span>}</td>
                    <td className="r font-semibold">{num(r.pendiente)}</td>
                    <td className="r"><Dias d={Number(r.dias)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>)}
      </section>

      {solicitudes.length > 0 && (
        <section className="space-y-2">
          <h2>Solicitudes abiertas</h2>
          <div className="card overflow-x-auto p-0 sm:p-0">
            <table className="tbl">
              <thead><tr><th>Ingresada</th><th>Empresa</th><th>Producto</th><th className="r">Pedido</th><th className="r">Falta</th><th>Por</th><th></th></tr></thead>
              <tbody>
                {solicitudes.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{fecha(r.created_at)} <Dias d={Number(r.dias)} /></td>
                    <td>{r.empresa}</td>
                    <td>{r.producto}{r.notas && <div className="text-xs text-slate-500">{r.notas}</div>}</td>
                    <td className="r">{num(r.cantidad)}</td>
                    <td className="r font-semibold">{num(r.pendiente)}</td>
                    <td className="text-sm text-slate-600">{r.usuario}</td>
                    <td>
                      {(s.role === "socio" || r.user_id === s.uid) && (
                        <form action={anularSolicitud}><input type="hidden" name="id" value={r.id} />
                          <button className="text-xs text-slate-500 underline hover:text-red-700">Anular</button></form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2>Historial facturado</h2>
        {hist.length === 0 ? <Empty>Todavía no se ha rebajado ninguna factura.</Empty> : (<>
          <ul className="card divide-y divide-slate-100 p-0 sm:hidden">
            {hist.map((r, k) => (
              <li key={k} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{r.empresa}</div>
                  <div className="text-sm text-slate-600">{r.producto}</div>
                  <div className="text-xs text-slate-500">Factura {r.folio} · {fecha(r.fecha)}</div>
                </div>
                <div className="text-lg font-semibold tabular-nums">{num(r.cantidad)}</div>
              </li>
            ))}
          </ul>
          <div className="card hidden overflow-x-auto p-0 sm:block sm:p-0">
            <table className="tbl">
              <thead><tr><th>Fecha factura</th><th className="r">Folio</th><th>Empresa</th><th>Producto</th><th className="r">Cantidad</th><th className="r">Tardó</th></tr></thead>
              <tbody>
                {hist.map((r, k) => (
                  <tr key={k}>
                    <td>{fecha(r.fecha)}</td><td className="r">{r.folio}</td>
                    <td><div>{r.empresa}</div><div className="text-xs text-slate-500">{r.rut}</div></td>
                    <td>{r.producto}</td><td className="r font-semibold">{num(r.cantidad)}</td>
                    <td className="r text-sm">{r.dias} días</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>)}
      </section>

      {s.role !== "rep" && (
        <section className="card space-y-2">
          <h2>Cargar una factura a mano</h2>
          <p className="text-sm text-slate-500">Solo si una factura no se leyó sola desde el correo. Se aceptan únicamente facturas emitidas por Importvet, y cada folio se procesa una sola vez.</p>
          <SubirFactura action={subirFacturaXml} />
        </section>
      )}
    </>
  );
}
