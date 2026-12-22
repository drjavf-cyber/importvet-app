import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { documentosDesdeJson, leerXmlDte, registrarFactura } from "@/lib/facturacion";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Recibe facturas leídas del correo (revisión diaria automática).
 * Cuerpo: el XML del SII tal cual, o JSON { documentos: [...] }.
 * Requiere Authorization: Bearer <CRON_SECRET>.
 */
export async function POST(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  const tipo = req.headers.get("content-type") ?? "";
  const buf = Buffer.from(await req.arrayBuffer());
  let docs;
  try {
    docs = tipo.includes("json") ? documentosDesdeJson(JSON.parse(buf.toString("utf8"))) : leerXmlDte(buf);
  } catch {
    return NextResponse.json({ ok: false, error: "No se pudo leer el contenido" }, { status: 400 });
  }
  if (!docs.length) return NextResponse.json({ ok: false, error: "No se encontraron documentos" }, { status: 400 });
  const resultados = [];
  for (const d of docs) {
    try { resultados.push(await registrarFactura(d, req.headers.get("x-origen") ?? "correo")); }
    catch (e) { resultados.push({ folio: d.folio, estado: "error", detalle: `Error: ${(e as Error).message}` }); }
  }
  const n = resultados.filter((r) => r.estado === "procesada").length;
  await sql`insert into imports (tipo, archivo, filas, detalle) values ('facturas', 'correo', ${n},
            ${resultados.map((r) => r.detalle).join(" | ").slice(0, 2000)})`;
  return NextResponse.json({ ok: true, resultados });
}
