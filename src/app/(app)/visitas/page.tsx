import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { fecha } from "@/lib/format";
import { Empty, Notice } from "@/components/ui";

export default async function Visitas({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const s = await requireSession(["socio", "rep"]);
  const { ok } = await searchParams;
  const rows = await sql`
    select v.*, v.fecha::text f, u.name autor from visits v join users u on u.id = v.user_id
    where (${s.role === "socio"} or v.user_id = ${s.uid}) order by v.fecha desc, v.id desc limit 300`;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h1>Visitas</h1>
        <Link href="/visitas/nueva" className="btn">+ Registrar visita</Link>
      </div>
      {ok && <Notice tone="ok">Visita registrada.</Notice>}
      {rows.length === 0 ? <Empty>Aún no hay visitas registradas.</Empty> : (
        <div className="space-y-3">
          {rows.map((v) => (
            <div key={v.id} className="card">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-medium">{v.cliente} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-normal text-slate-600">{v.tipo}</span></div>
                <div className="text-xs text-slate-500">{fecha(v.f)}{s.role === "socio" && ` · ${v.autor}`}</div>
              </div>
              {v.contacto && <div className="text-sm text-slate-600">Contacto: {v.contacto}</div>}
              {v.notas && <p className="mt-1 whitespace-pre-line text-sm">{v.notas}</p>}
              {v.proximo_paso && <p className="mt-1 text-sm text-brand-700">→ {v.proximo_paso}</p>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
