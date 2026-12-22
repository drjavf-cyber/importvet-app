import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { cartera, metasClientes, rangoDatos, resumen, stockEstado } from "@/lib/data";
import { fecha, mm, num, pct } from "@/lib/format";
import { EstadoStock, Kpi, Notice, Progress } from "@/components/ui";

export default async function Home() {
  const s = await requireSession();
  const [r, st, rango, cart] = await Promise.all([
    resumen(), stockEstado(), rangoDatos(), s.role === "bodega" ? null : cartera(s.role === "rep" ? s.username : undefined),
  ]);
  const porContactar = cart?.rows.filter((x) => (x.atraso ?? 0) >= 1.2) ?? [];
  const alertas = st.rows.filter((x) => ["quiebre", "critico", "reponer"].includes(x.estado));
  const [ped] = await sql`select count(*)::int n from orders where estado = 'pendiente'
                          and (${s.role !== "rep"} or user_id = ${s.uid})`;
  const [fac] = await sql`select coalesce(sum(pendiente),0)::int u, count(distinct rut)::int e,
                          coalesce(max(extract(day from now() - created_at)),0)::int d
                          from billing_pending where estado = 'pendiente'`;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1>Hola, {s.name.split(" ")[0]}</h1>
          <p className="text-sm text-slate-500">
            Ventas al {fecha(rango.hasta)}{st.stockAl ? ` · stock al ${fecha(st.stockAl)}` : " · stock aún no cargado"}
          </p>
        </div>
        {s.role === "rep" && (
          <div className="flex gap-2">
            <Link href="/visitas/nueva" className="btn">+ Visita</Link>
            <Link href="/pedidos/nuevo" className="btn">+ Pedido</Link>
          </div>
        )}
      </div>

      {!r && <Notice tone="warn">Aún no hay ventas cargadas. {s.role === "socio" ? <Link className="underline" href="/admin">Sube los archivos en Administración.</Link> : "Un socio debe cargarlas."}</Notice>}

      {r && s.role === "socio" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label={`Venta ${r.anio} (acumulada)`} value={mm(r.ytd, 0)}
            sub={r.varYtd !== null ? `${r.varYtd >= 0 ? "▲" : "▼"} ${pct(Math.abs(r.varYtd))} vs mismo período ${r.anio - 1}` : undefined}
            tone={r.varYtd !== null && r.varYtd >= 0 ? "good" : "bad"} />
          <Kpi label={`Meta ${r.anio}`} value={pct(r.avance)} sub={`${mm(r.ytd, 0)} de ${mm(r.meta, 0)} · faltan ${mm(r.falta, 0)}`} />
          <Kpi label="Proyección cierre de año" value={mm(r.proyeccion, 0)}
            sub={r.proyeccion >= r.meta ? `Supera la meta en ${mm(r.proyeccion - r.meta, 0)}` : `Quedaría ${mm(r.meta - r.proyeccion, 0)} bajo la meta`}
            tone={r.proyeccion >= r.meta ? "good" : "bad"} />
          <Kpi label="Margen bruto" value={pct(r.margen, 1)} sub={`${r.clientes} clientes · ${num(r.facturas)} facturas`} />
        </div>
      )}

      {r && s.role === "rep" && <RepResumen anio={r.anio} username={s.username} hasta={r.hasta!} />}

      {cart && porContactar.length > 0 && (
        <div className="card">
          <div className="mb-2 flex items-center justify-between">
            <h2>Clientes atrasados en su compra ({porContactar.length})</h2>
            <Link href="/cartera" className="text-sm text-brand-600 hover:underline">Ver cartera</Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {porContactar.slice(0, 12).map((c) => (
              <span key={c.cliente} className="rounded-full bg-orange-50 px-2 py-0.5 text-xs text-orange-800">
                {c.cliente} · {num(c.dias)} días
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2>Alertas de stock</h2>
            <Link href="/stock" className="text-sm text-brand-600 hover:underline">Ver todo</Link>
          </div>
          {!st.stockAl ? (
            <p className="text-sm text-slate-500">Falta cargar el stock desde el software para calcular quiebres.</p>
          ) : alertas.length === 0 ? (
            <p className="text-sm text-green-700">✓ Sin productos en riesgo de quiebre.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {alertas.slice(0, 8).map((a) => (
                <li key={a.sku} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span>{a.nombre}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 tabular-nums">{a.cobertura !== null ? `${num(a.cobertura)} días` : ""}</span>
                    <EstadoStock estado={a.estado} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2>{s.role === "rep" ? "Mis pedidos pendientes" : "Pedidos por despachar"}</h2>
            <Link href="/pedidos" className="text-sm text-brand-600 hover:underline">Ver pedidos</Link>
          </div>
          <div className="text-3xl font-semibold tabular-nums">{ped.n}</div>
          <p className="text-sm text-slate-500">pendientes</p>
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2>Facturación pendiente</h2>
            <Link href="/facturacion" className="text-sm text-brand-600 hover:underline">Ver detalle</Link>
          </div>
          <div className="text-3xl font-semibold tabular-nums">{num(fac.u)}</div>
          <p className="text-sm text-slate-500">
            unidades por facturar{fac.u ? ` · ${fac.e} empresa${fac.e === 1 ? "" : "s"} · la más antigua lleva ${fac.d} días` : ""}
          </p>
        </div>
      </div>
    </>
  );
}

async function RepResumen({ anio, username, hasta }: { anio: number; username: string; hasta: string }) {
  const metas = await metasClientes(anio, username);
  const meta = metas.reduce((a, m) => a + m.metaAnual, 0);
  const real = metas.reduce((a, m) => a + m.realAnual, 0);
  const d = new Date(hasta + "T00:00:00Z");
  const esperado = (d.getTime() - Date.UTC(anio, 0, 1)) / (365 * 864e5);
  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between">
        <h2>Mis clientes: avance meta {anio}</h2>
        <Link href="/metas" className="text-sm text-brand-600 hover:underline">Detalle</Link>
      </div>
      <div className="mb-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div><div className="text-slate-500">Vendido</div><div className="text-lg font-semibold">{mm(real, 0)}</div></div>
        <div><div className="text-slate-500">Meta anual</div><div className="text-lg font-semibold">{mm(meta, 0)}</div></div>
        <div><div className="text-slate-500">Clientes</div><div className="text-lg font-semibold">{metas.length}</div></div>
      </div>
      <Progress value={meta ? real / meta : 0} expected={esperado} label="La marca negra indica lo esperado a la fecha" />
      <p className="mt-1 text-xs text-slate-500">La marca negra indica cuánto debería llevar a esta fecha.</p>
    </div>
  );
}
