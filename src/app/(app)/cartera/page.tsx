import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { cartera } from "@/lib/data";
import { fecha, mm, num } from "@/lib/format";
import { Empty } from "@/components/ui";

function Atraso({ a }: { a: number | null }) {
  if (a === null) return <span className="text-xs text-slate-400">pocas compras</span>;
  const [t, c, i] = a >= 2 ? ["Inactivo", "bg-red-100 text-red-800", "⛔"] : a >= 1.2 ? ["Atrasado", "bg-orange-100 text-orange-800", "▲"] : a >= 0.8 ? ["Le toca", "bg-amber-100 text-amber-800", "●"] : ["Al día", "bg-green-100 text-green-800", "✓"];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${c}`}><span aria-hidden>{i}</span>{t}</span>;
}

export default async function Cartera({ searchParams }: { searchParams: Promise<{ rep?: string }> }) {
  const s = await requireSession(["socio", "rep"]);
  const { rep } = await searchParams;
  const { rows, hasta } = await cartera(s.role === "rep" ? s.username : rep || undefined);
  const reps = s.role === "socio" ? await sql`select username, name from users where role in ('rep','socio') and active order by role desc, name` : [];
  const contactar = rows.filter((r) => (r.atraso ?? 0) >= 0.8);
  const cruzada = rows.filter((r) => r.faltan.length > 0).sort((a, b) => b.venta12m - a.venta12m);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>{s.role === "rep" ? "Mi cartera" : "Cartera de clientes"}</h1>
          <p className="text-sm text-slate-500">Según ventas al {fecha(hasta)}. El ciclo es cada cuántos días compra normalmente el cliente.</p>
        </div>
        {s.role === "socio" && (
          <div className="flex flex-wrap gap-1 text-sm">
            <Link href="/cartera" className={`btn-ghost ${!rep ? "border-brand-500 text-brand-700" : ""}`}>Todos</Link>
            {reps.map((r) => <Link key={r.username} href={`/cartera?rep=${r.username}`} className={`btn-ghost ${rep === r.username ? "border-brand-500 text-brand-700" : ""}`}>{r.name.split(" ")[0]}</Link>)}
          </div>
        )}
      </div>

      <section className="card">
        <h2>Clientes por contactar ({contactar.length})</h2>
        <p className="mb-3 text-sm text-slate-500">Ya pasó (o está por pasar) el tiempo en que normalmente vuelven a comprar.</p>
        {contactar.length === 0 ? <p className="text-sm text-green-700">✓ Todos los clientes están dentro de su ciclo.</p> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Cliente</th><th>Estado</th><th className="r">Última compra</th><th className="r">Días sin comprar</th><th className="r">Ciclo normal</th><th className="r">Compra típica</th>{s.role === "socio" && <th>Rep.</th>}<th /></tr></thead>
              <tbody>
                {contactar.map((r) => (
                  <tr key={r.cliente}>
                    <td className="font-medium">{r.cliente}</td>
                    <td><Atraso a={r.atraso} /></td>
                    <td className="r">{fecha(r.ultima)}</td>
                    <td className="r">{num(r.dias)}</td>
                    <td className="r">{r.ciclo ? `cada ${num(r.ciclo)} días` : "—"}</td>
                    <td className="r">{mm(r.ticket)}</td>
                    {s.role === "socio" && <td className="text-slate-600">{r.rep?.split(" ")[0] ?? "—"}</td>}
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/pedidos/nuevo?cliente=${encodeURIComponent(r.cliente)}`} className="text-sm text-brand-600 hover:underline">Pedido</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Venta cruzada: productos que no compran</h2>
        <p className="mb-3 text-sm text-slate-500">Productos que compra la mayoría de los clientes (60% o más) y que este cliente no ha comprado en los últimos 12 meses.</p>
        {cruzada.length === 0 ? <Empty>Todos los clientes compran la línea principal.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {cruzada.map((r) => (
              <li key={r.cliente} className="py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">{r.cliente}</span>
                  <span className="text-xs text-slate-500">{mm(r.venta12m)} últimos 12 meses{s.role === "socio" && r.rep ? ` · ${r.rep.split(" ")[0]}` : ""}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {r.faltan.map((p) => <span key={p} className="rounded-full border border-brand-100 bg-brand-50 px-2 py-0.5 text-xs text-brand-700">{p}</span>)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="mb-3">Todos los clientes</h2>
        <table className="tbl">
          <thead><tr><th>Cliente</th><th>Estado</th><th className="r">Últ. compra</th><th className="r">Ciclo</th><th className="r">Compras (18 m)</th><th className="r">Venta 12 m</th></tr></thead>
          <tbody>
            {[...rows].sort((a, b) => b.venta12m - a.venta12m).map((r) => (
              <tr key={r.cliente}><td>{r.cliente}</td><td><Atraso a={r.atraso} /></td><td className="r">{fecha(r.ultima)}</td>
                <td className="r">{r.ciclo ? `${num(r.ciclo)} d` : "—"}</td><td className="r">{r.compras}</td><td className="r">{mm(r.venta12m)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
