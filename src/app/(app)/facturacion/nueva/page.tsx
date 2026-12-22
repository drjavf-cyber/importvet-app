import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { stockEstado } from "@/lib/data";
import { normRut } from "@/lib/facturacion";
import { crearSolicitud } from "../actions";
import { SolicitudForm } from "./form";

export default async function NuevaSolicitud() {
  await requireSession();
  const [filas, st] = await Promise.all([
    sql`select rut, razon_social empresa from clients where rut is not null
        union select rut, max(razon_social) from sales_lines where rut is not null group by rut
        union select rut, max(empresa) from billing_pending group by rut`,
    stockEstado(),
  ]);
  const porRut = new Map<string, { rut: string; empresa: string }>();
  for (const f of filas) {
    const r = normRut(String(f.rut));
    if (r && f.empresa && !porRut.has(r)) porRut.set(r, { rut: r, empresa: String(f.empresa) });
  }
  const clientes = [...porRut.values()].sort((a, b) => a.empresa.localeCompare(b.empresa));
  const productos = st.rows.filter((r) => !r.de)
    .map((r) => ({ sku: r.sku, nombre: r.nombre, unidades: r.unidades }))
    .sort((a, b) => Number((b.unidades ?? 0) > 0) - Number((a.unidades ?? 0) > 0) || a.nombre.localeCompare(b.nombre));
  return (
    <>
      <h1>Nueva solicitud de facturación</h1>
      <p className="text-sm text-slate-500">Registra lo que falta facturar. Se rebaja solo cuando llega la factura de Importvet a ese RUT.</p>
      <SolicitudForm action={crearSolicitud} clientes={clientes} productos={productos} />
    </>
  );
}
