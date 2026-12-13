import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { fecha } from "@/lib/format";
import { asignarCliente, diagnosticoKameAccion, guardarUsuario, sincronizarKameAccion, subirArchivo } from "./actions";
import { KameForm } from "./kame";
import { hoyChile, kameConfigurado } from "@/lib/kame";
import { UploadForm, UserForm } from "./forms";

export const maxDuration = 60;

export default async function Admin() {
  await requireSession(["socio"]);
  const [users, clients, imports] = await Promise.all([
    sql`select id, username, name, role, vendedor, active, password_hash is not null tiene_clave from users order by role, name`,
    sql`select c.cliente, c.rep_username, c.rep_manual, coalesce(sum(s.total),0)::float8 v
        from clients c left join sales_lines s on s.cliente = c.cliente and s.fecha > now() - interval '18 months'
        group by c.cliente order by v desc`,
    sql`select i.*, i.created_at::text creado, u.name from imports i left join users u on u.id = i.user_id order by i.id desc limit 10`,
  ]);
  const asignables = users.filter((u) => u.active && u.role !== "bodega");
  const [ult] = await sql`select max(fecha)::text f from sales_lines`;
  const [kame] = await sql`select detalle, created_at::text creado from imports where tipo = 'kame' order by id desc limit 1`;
  // Sugerencia: desde el día siguiente a la última venta cargada
  const desdeSug = ult?.f ? new Date(new Date(ult.f + "T00:00:00Z").getTime() + 864e5).toISOString().slice(0, 10) : hoyChile(-30);

  return (
    <>
      <h1>Administración</h1>

      <section className="card space-y-2">
        <h2 className="text-lg">Conexión con Kame ERP</h2>
        <p className="text-sm text-slate-500">
          Todos los días a las 7:00 la app baja de Kame las ventas de los últimos 7 días y el stock actual.
          Última venta cargada: <b>{ult?.f ? fecha(ult.f) : "—"}</b>.
          {kame && <> Última sincronización: {fecha(kame.creado)} · {kame.detalle}</>}
        </p>
        <KameForm sync={sincronizarKameAccion} diag={diagnosticoKameAccion} configurado={kameConfigurado()} desdeSugerido={desdeSug} hoy={hoyChile()} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg">1. Cargar archivos</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          <UploadForm action={subirArchivo} tipo="ventas" titulo="Informe de ventas"
            ayuda="Export 'informe de ventas' del software (.xlsx). Reemplaza las ventas del período que trae el archivo. Súbelo cada semana o cada mes." />
          <UploadForm action={subirArchivo} tipo="stock" titulo="Stock por SKU"
            ayuda="Export de existencias con columnas de código/SKU y stock. Opcional: 'En tránsito' y 'Llegada' para importaciones en camino." />
          <UploadForm action={subirArchivo} tipo="cuadre" titulo="Histórico y metas"
            ayuda="Archivo 'Importvet_Cuadre_Ventas' con hojas Base unificada, Maestro clientes y Programa avance. Solo se carga una vez o al cambiar las metas." />
        </div>
        {imports.length > 0 && (
          <div className="card overflow-x-auto">
            <table className="tbl"><thead><tr><th>Fecha</th><th>Tipo</th><th>Archivo</th><th>Resultado</th><th>Por</th></tr></thead>
              <tbody>{imports.map((i) => <tr key={i.id}><td>{fecha(i.creado)}</td><td>{i.tipo}</td><td>{i.archivo}</td><td>{i.detalle}</td><td>{i.name}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="text-lg">2. Usuarios y contraseñas</h2>
        <p className="text-sm text-slate-500">Asigna una clave de al menos 8 caracteres y compártela con cada persona por un canal privado. Después cada uno puede cambiarla en su perfil.</p>
        {users.map((u) => <UserForm key={u.id} action={guardarUsuario} u={u as never} />)}
        <div className="mt-3 text-sm font-medium">Nuevo usuario</div>
        <UserForm action={guardarUsuario} />
      </section>

      <section className="card">
        <h2 className="text-lg">3. Cartera: cliente → representante</h2>
        <p className="mb-2 text-sm text-slate-500">Se asigna sola según quién le vendió más en el último año. Si la cambias a mano, queda fija.</p>
        <div className="overflow-x-auto">
          <table className="tbl"><thead><tr><th>Cliente</th><th>Responsable</th><th /></tr></thead>
            <tbody>
              {clients.map((c) => (
                <tr key={c.cliente}>
                  <td>{c.cliente}</td>
                  <td>
                    <form action={asignarCliente} className="flex gap-2">
                      <input type="hidden" name="cliente" value={c.cliente} />
                      <select name="rep" defaultValue={c.rep_username ?? ""} className="input max-w-56 py-1">
                        <option value="">— Sin asignar —</option>
                        {asignables.map((u) => <option key={u.username} value={u.username}>{u.name}</option>)}
                      </select>
                      <button className="btn-ghost px-2 py-1 text-xs">Guardar</button>
                    </form>
                  </td>
                  <td className="text-xs text-slate-400">{c.rep_manual ? "manual" : "automático"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
