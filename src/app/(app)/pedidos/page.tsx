import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { clp, fecha, num } from "@/lib/format";
import { Empty, EstadoPedido, Notice } from "@/components/ui";
import { cambiarEstado } from "./actions";

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ estado?: string; ok?: string }> }) {
  const s = await requireSession();
  const { estado = "pendiente", ok } = await searchParams;
  const orders = await sql`
    select o.id, o.cliente, o.estado, o.notas, o.created_at::text creado, o.updated_at::text actualizado, u.name autor,
           coalesce(json_agg(json_build_object('nombre', i.nombre, 'cantidad', i.cantidad, 'precio', i.precio) order by i.id) filter (where i.id is not null), '[]') items
    from orders o join users u on u.id = o.user_id left join order_items i on i.order_id = o.id
    where (${estado} = 'todos' or o.estado = ${estado}) and (${s.role !== "rep"} or o.user_id = ${s.uid})
    group by o.id, u.name order by o.created_at desc limit 200`;
  const tabs = ["pendiente", "despachado", "anulado", "todos"];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1>Pedidos</h1>
        {s.role !== "bodega" && <Link href="/pedidos/nuevo" className="btn">+ Nuevo pedido</Link>}
      </div>
      {ok && <Notice tone="ok">Pedido enviado. Bodega ya lo ve en su lista.</Notice>}
      <div className="flex gap-1">
        {tabs.map((t) => (
          <Link key={t} href={`/pedidos?estado=${t}`} className={`btn-ghost capitalize ${estado === t ? "border-brand-500 text-brand-700" : ""}`}>{t === "todos" ? "Todos" : t + "s"}</Link>
        ))}
      </div>
      {orders.length === 0 ? <Empty>No hay pedidos {estado !== "todos" ? `${estado}s` : ""}.</Empty> : (
        <div className="space-y-3">
          {orders.map((o) => {
            const items = o.items as { nombre: string; cantidad: number; precio: number }[];
            const total = items.reduce((a, i) => a + i.cantidad * Number(i.precio), 0);
            return (
              <div key={o.id} className="card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">#{o.id} · {o.cliente}</div>
                    <div className="text-xs text-slate-500">{o.autor} · {fecha(o.creado)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <EstadoPedido estado={o.estado} />
                    {s.role !== "rep" && o.estado === "pendiente" && (
                      <form action={cambiarEstado}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="estado" value="despachado" /><button className="btn px-2.5 py-1 text-xs">Marcar despachado</button></form>
                    )}
                    {o.estado === "pendiente" && (
                      <form action={cambiarEstado}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="estado" value="anulado" /><button className="btn-ghost px-2.5 py-1 text-xs">Anular</button></form>
                    )}
                    {s.role !== "rep" && o.estado !== "pendiente" && (
                      <form action={cambiarEstado}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="estado" value="pendiente" /><button className="btn-ghost px-2.5 py-1 text-xs">Volver a pendiente</button></form>
                    )}
                  </div>
                </div>
                <table className="tbl mt-2">
                  <tbody>
                    {items.map((i, k) => (
                      <tr key={k}><td>{i.nombre}</td><td className="r w-20">{num(i.cantidad)} u.</td><td className="r w-28 text-slate-500">{clp(i.cantidad * Number(i.precio))}</td></tr>
                    ))}
                    <tr><td className="font-medium">Total (precio lista, neto)</td><td /><td className="r font-medium">{clp(total)}</td></tr>
                  </tbody>
                </table>
                {o.notas && <p className="mt-2 text-sm text-slate-600">📝 {o.notas}</p>}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
