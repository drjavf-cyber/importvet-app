import "server-only";
import { sql } from "./db";

/** RUT chileno normalizado: "76.080.982-9" → "76080982-9" */
export function normRut(r: string | null | undefined): string {
  const s = String(r ?? "").toUpperCase().replace(/[^0-9K]/g, "");
  if (s.length < 2) return "";
  return `${s.slice(0, -1).replace(/^0+/, "")}-${s.slice(-1)}`;
}

/** Verifica el dígito verificador (módulo 11) */
export function rutValido(r: string): boolean {
  const n = normRut(r);
  const m = n.match(/^(\d{6,8})-([\dK])$/);
  if (!m) return false;
  let suma = 0, mul = 2;
  for (const d of m[1].split("").reverse()) { suma += Number(d) * mul; mul = mul === 7 ? 2 : mul + 1; }
  const dv = 11 - (suma % 11);
  return (dv === 11 ? "0" : dv === 10 ? "K" : String(dv)) === m[2];
}

const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const skuStr = (s: string) => s.trim().replace(/^0+(?=\d)/, "");

export type DocFactura = {
  tipo: number; folio: number; fecha: string | null;
  emisorRut: string; emisorNombre: string;
  receptorRut: string; receptorNombre: string; total: number | null;
  lineas: { codigo: string | null; nombre: string; cantidad: number }[];
};

// ---------- Lectura del XML del SII (EnvioDTE / DTE) ----------
function decodificar(buf: Buffer | string): string {
  if (typeof buf === "string") return buf;
  const cabeza = buf.subarray(0, 200).toString("latin1");
  return /encoding=["']ISO-8859-1["']/i.test(cabeza) ? buf.toString("latin1") : buf.toString("utf8");
}
const ent = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, "&").trim();
const tag = (xml: string, t: string) => { const m = xml.match(new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`)); return m ? ent(m[1]) : null; };
const bloques = (xml: string, t: string) => [...xml.matchAll(new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`, "g"))].map((m) => m[1]);

export function leerXmlDte(buf: Buffer | string): DocFactura[] {
  const xml = decodificar(buf);
  const docs = bloques(xml, "Documento");
  return docs.map((d) => {
    const enc = tag(d, "Encabezado") !== null ? bloques(d, "Encabezado")[0] : d;
    const emisor = bloques(enc, "Emisor")[0] ?? "";
    const receptor = bloques(enc, "Receptor")[0] ?? "";
    return {
      tipo: Number(tag(enc, "TipoDTE")), folio: Number(tag(enc, "Folio")), fecha: tag(enc, "FchEmis"),
      emisorRut: normRut(tag(emisor, "RUTEmisor")), emisorNombre: tag(emisor, "RznSoc") ?? tag(emisor, "RznSocEmisor") ?? "",
      receptorRut: normRut(tag(receptor, "RUTRecep")), receptorNombre: tag(receptor, "RznSocRecep") ?? "",
      total: tag(enc, "MntTotal") ? Number(tag(enc, "MntTotal")) : null,
      lineas: bloques(d, "Detalle").map((l) => ({
        codigo: bloques(l, "CdgItem").map((c) => tag(c, "VlrCodigo")).find(Boolean) ?? null,
        nombre: tag(l, "NmbItem") ?? "",
        cantidad: Number(tag(l, "QtyItem") ?? 0),
      })),
    };
  }).filter((d) => d.tipo && d.folio);
}

// ---------- Verificación y cruce ----------
const TIPOS_FACTURA = new Set([33, 34]); // factura afecta / exenta electrónica

export function esDeImportvet(d: DocFactura): boolean {
  const rut = normRut(process.env.IMPORTVET_RUT);
  if (rut) return d.emisorRut === rut;
  return /importvet/i.test(d.emisorNombre);
}

export type ResultadoFactura = { folio: number; estado: "procesada" | "ya_procesada" | "rechazada"; detalle: string };

/** Registra una factura y rebaja lo pendiente de esa empresa, de la solicitud más antigua a la más nueva */
export async function registrarFactura(d: DocFactura, origen: string): Promise<ResultadoFactura> {
  if (!TIPOS_FACTURA.has(d.tipo)) return { folio: d.folio, estado: "rechazada", detalle: `Documento tipo ${d.tipo}: no es factura.` };
  if (!esDeImportvet(d)) return { folio: d.folio, estado: "rechazada", detalle: `Emitida por ${d.emisorNombre || "?"} (${d.emisorRut}), no por Importvet.` };
  if (!d.receptorRut) return { folio: d.folio, estado: "rechazada", detalle: "La factura no trae RUT del cliente." };

  const prods = await sql`select sku, nombre, coalesce(stock_de, sku) base from products`;
  const porSku = new Map(prods.map((p) => [String(p.sku), String(p.base)]));
  const porNombre = new Map(prods.map((p) => [clave(String(p.nombre)), String(p.base)]));
  const base = (l: DocFactura["lineas"][number]) =>
    (l.codigo && porSku.get(skuStr(l.codigo))) || porNombre.get(clave(l.nombre)) || null;

  return sql.begin(async (tx) => {
    const [inv] = await tx`
      insert into invoices (emisor_rut, tipo, folio, fecha, receptor_rut, receptor_nombre, total, origen)
      values (${d.emisorRut}, ${d.tipo}, ${d.folio}, ${d.fecha}, ${d.receptorRut}, ${d.receptorNombre}, ${d.total}, ${origen})
      on conflict (emisor_rut, tipo, folio) do nothing returning id`;
    if (!inv) return { folio: d.folio, estado: "ya_procesada" as const, detalle: "Esta factura ya se había procesado." };

    let rebajado = 0, sinMatch = 0;
    for (const l of d.lineas) {
      const sku = base(l);
      let resta = Math.round(l.cantidad);
      if (sku && resta > 0) {
        const pend = await tx`
          select bp.id, bp.pendiente from billing_pending bp
          left join products p on p.sku = bp.sku
          where bp.rut = ${d.receptorRut} and bp.estado = 'pendiente' and coalesce(p.stock_de, bp.sku) = ${sku}
          order by bp.created_at, bp.id for update of bp`;
        for (const p of pend) {
          if (resta <= 0) break;
          const q = Math.min(resta, Number(p.pendiente));
          await tx`update billing_pending set pendiente = pendiente - ${q},
                     estado = case when pendiente - ${q} = 0 then 'facturado' else estado end,
                     closed_at = case when pendiente - ${q} = 0 then now() else closed_at end
                   where id = ${p.id}`;
          await tx`insert into billing_matches (pending_id, invoice_id, cantidad) values (${p.id}, ${inv.id}, ${q})`;
          resta -= q; rebajado += q;
        }
      }
      if (!sku) sinMatch++;
      await tx`insert into invoice_lines (invoice_id, codigo, nombre, sku, cantidad, rebajado)
               values (${inv.id}, ${l.codigo}, ${l.nombre}, ${sku}, ${l.cantidad}, ${Math.round(l.cantidad) - Math.max(resta, 0)})`;
    }
    const partes = [`Factura ${d.folio} a ${d.receptorNombre || d.receptorRut}: ${rebajado} unidades rebajadas de lo pendiente.`];
    if (sinMatch) partes.push(`${sinMatch} línea(s) con producto no reconocido.`);
    return { folio: d.folio, estado: "procesada" as const, detalle: partes.join(" ") };
  });
}

/** Acepta el XML del SII o un JSON ya leído (por ejemplo, desde el PDF) */
export function documentosDesdeJson(body: unknown): DocFactura[] {
  const arr = Array.isArray(body) ? body : (body as { documentos?: unknown[] })?.documentos ?? [body];
  return arr.map((x) => {
    const o = x as Record<string, unknown>;
    return {
      tipo: Number(o.tipo ?? 33), folio: Number(o.folio), fecha: o.fecha ? String(o.fecha).slice(0, 10) : null,
      emisorRut: normRut(String(o.emisor_rut ?? "")), emisorNombre: String(o.emisor_nombre ?? ""),
      receptorRut: normRut(String(o.receptor_rut ?? "")), receptorNombre: String(o.receptor_nombre ?? ""),
      total: o.total != null ? Number(o.total) : null,
      lineas: ((o.lineas as Record<string, unknown>[]) ?? []).map((l) => ({
        codigo: l.codigo ? String(l.codigo) : null, nombre: String(l.nombre ?? ""), cantidad: Number(l.cantidad ?? 0),
      })),
    };
  }).filter((d) => d.folio);
}

// ---------- Consultas para el panel ----------
export async function resumenPendiente() {
  return sql`
    select rut, max(empresa) empresa, sku, max(producto) producto, sum(pendiente)::int pendiente, count(*)::int solicitudes,
           min(created_at) desde, extract(day from now() - min(created_at))::int dias
    from billing_pending where estado = 'pendiente'
    group by rut, sku order by dias desc, empresa`;
}

export async function historialFacturado(limite = 200) {
  return sql`
    select i.fecha, i.folio, max(bp.empresa) empresa, bp.rut, bp.sku, max(bp.producto) producto, sum(m.cantidad)::int cantidad,
           max(extract(day from i.created_at - bp.created_at))::int dias
    from billing_matches m join invoices i on i.id = m.invoice_id join billing_pending bp on bp.id = m.pending_id
    group by i.id, i.fecha, i.folio, bp.rut, bp.sku
    order by i.fecha desc nulls last, i.id desc limit ${limite}`;
}
