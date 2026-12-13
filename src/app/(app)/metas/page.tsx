import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { metasClientes, rangoDatos } from "@/lib/data";
import { fecha, mm, pct } from "@/lib/format";
import { Empty, Progress } from "@/components/ui";

export default async function Metas({ searchParams }: { searchParams: Promise<{ rep?: string }> }) {
  const s = await requireSession(["socio", "rep"]);
  const { rep } = await searchParams;
  const { anio, hasta } = await rangoDatos();
  const filtro = s.role === "rep" ? s.username : rep || undefined;
  const metas = await metasClientes(anio, filtro);
  const reps = s.role === "socio" ? await sql`select username, name from users where role in ('rep','socio') and active order by role desc, name` : [];

  // Avance esperado a la fecha: del año y del trimestre en curso
  const d = hasta ? new Date(hasta + "T00:00:00Z") : new Date();
  const q = Math.floor(d.getUTCMonth() / 3);
  const qIni = Date.UTC(anio, q * 3, 1), qFin = Date.UTC(anio, q * 3 + 3, 1);
  const espQ = (d.getTime() - qIni + 864e5) / (qFin - qIni);
  const espAnio = (d.getTime() - Date.UTC(anio, 0, 1) + 864e5) / (Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1));
  const tot = metas.reduce((a, m) => ({ meta: a.meta + m.metaAnual, real: a.real + m.realAnual }), { meta: 0, real: 0 });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1>Metas por cliente {anio}</h1>
          <p className="text-sm text-slate-500">Datos al {fecha(hasta)} · la marca negra es lo que debería llevar a la fecha (año: {pct(espAnio)}, T{q + 1}: {pct(espQ)})</p>
        </div>
        {s.role === "socio" && (
          <div className="flex flex-wrap gap-1 text-sm">
            <Link href="/metas" className={`btn-ghost ${!rep ? "border-brand-500 text-brand-700" : ""}`}>Todos</Link>
            {reps.map((r) => (
              <Link key={r.username} href={`/metas?rep=${r.username}`} className={`btn-ghost ${rep === r.username ? "border-brand-500 text-brand-700" : ""}`}>{r.name.split(" ")[0]}</Link>
            ))}
          </div>
        )}
      </div>

      <div className="card grid gap-3 sm:grid-cols-3">
        <div><div className="text-sm text-slate-500">Vendido {anio}</div><div className="text-xl font-semibold">{mm(tot.real, 0)}</div></div>
        <div><div className="text-sm text-slate-500">Meta anual</div><div className="text-xl font-semibold">{mm(tot.meta, 0)}</div></div>
        <div><div className="text-sm text-slate-500">Avance</div><Progress value={tot.meta ? tot.real / tot.meta : 0} expected={espAnio} /></div>
      </div>

      {metas.length === 0 ? <Empty>No hay clientes asignados{s.role === "rep" ? " a tu nombre todavía" : ""}.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead><tr>
              <th>Cliente</th>{s.role === "socio" && <th>Rep.</th>}
              {[1, 2, 3, 4].map((t) => <th key={t} className="r">T{t} real / meta</th>)}
              <th className="min-w-40">Año</th><th className="r">Falta</th>
            </tr></thead>
            <tbody>
              {metas.map((m) => (
                <tr key={m.cliente}>
                  <td className="font-medium">{m.cliente}</td>
                  {s.role === "socio" && <td className="text-slate-600">{m.rep?.split(" ")[0] ?? "—"}</td>}
                  {m.meta.map((mt, i) => {
                    const c = mt ? m.real[i] / mt : null;
                    const futuro = i > q;
                    return (
                      <td key={i} className="r">
                        <div className={futuro ? "text-slate-400" : ""}>{mm(m.real[i])}</div>
                        <div className="text-xs text-slate-400">{mt ? mm(mt) : "—"}</div>
                        {c !== null && !futuro && (
                          <div className={`text-xs font-medium ${c >= (i === q ? espQ : 1) ? "text-green-700" : "text-red-700"}`}>{pct(c)}</div>
                        )}
                      </td>
                    );
                  })}
                  <td>{m.metaAnual ? <Progress value={m.realAnual / m.metaAnual} expected={espAnio} /> : <span className="text-xs text-slate-400">sin meta · {mm(m.realAnual)}</span>}</td>
                  <td className="r">{m.metaAnual > m.realAnual ? mm(m.metaAnual - m.realAnual) : <span className="text-green-700">✓ cumplida</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
