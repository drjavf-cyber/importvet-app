import "server-only";
import { sql } from "./db";
import { guardarStock, guardarVentas, lineasDesdeRegistros, stockDesdeRegistros, type ImportResult } from "./importers";

// API de Kame ERP: autenticación OAuth (client credentials) y endpoints REST.
// KAME_API_URL solo se usa para pruebas locales con una API simulada
const BASE = process.env.KAME_API_URL ? `${process.env.KAME_API_URL}/api` : "https://api.kameone.cl/api";
const AUTH = process.env.KAME_API_URL ? `${process.env.KAME_API_URL}/oauth/token` : "https://api.kameone.cl/oauth/token";
const AUDIENCE = "https://api.kameone.cl/api";

export const kameConfigurado = () => Boolean(process.env.KAME_CLIENT_ID && process.env.KAME_CLIENT_SECRET);

let cache: { token: string; vence: number } | null = null;

async function token() {
  if (cache && Date.now() < cache.vence) return cache.token;
  const r = await fetch(AUTH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: process.env.KAME_CLIENT_ID,
      client_secret: process.env.KAME_CLIENT_SECRET,
      audience: AUDIENCE,
      grant_type: "client_credentials",
    }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Kame rechazó las credenciales (HTTP ${r.status}). Revisa KAME_CLIENT_ID y KAME_CLIENT_SECRET.`);
  const d = await r.json();
  cache = { token: d.access_token, vence: Date.now() + ((d.expires_in ?? 86400) - 300) * 1000 };
  return cache.token;
}

async function get(path: string, params?: Record<string, string | number>) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`Kame respondió HTTP ${r.status} en ${path}.`);
  return r.json();
}

/** Extrae la lista de ítems de una respuesta (la API a veces envuelve en { items } o { data }) */
function items(d: unknown): Record<string, unknown>[] {
  if (Array.isArray(d)) return d;
  if (d && typeof d === "object") {
    for (const k of ["items", "data", "Items", "Data", "result", "resultado"]) {
      const v = (d as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

async function todasLasPaginas(path: string, params: Record<string, string>, max = 60) {
  const out: Record<string, unknown>[] = [];
  for (let page = 1; page <= max; page++) {
    const lote = items(await get(path, { ...params, page, per_page: 100 }));
    out.push(...lote);
    if (lote.length < 100) break;
  }
  return out;
}

const clave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Aplana documentos con detalle anidado: una fila por línea, con los datos del encabezado */
function aplanar(docs: Record<string, unknown>[]) {
  const out: Record<string, unknown>[] = [];
  for (const doc of docs) {
    const cab: Record<string, unknown> = {};
    let detalle: Record<string, unknown>[] | null = null;
    for (const [k, v] of Object.entries(doc)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object") detalle ??= v as Record<string, unknown>[];
      else if (v && typeof v === "object" && !Array.isArray(v)) {
        for (const [k2, v2] of Object.entries(v as Record<string, unknown>)) if (typeof v2 !== "object") cab[clave(k2)] ??= v2;
      } else cab[clave(k)] = v;
    }
    if (!detalle) out.push(cab);
    else for (const d of detalle) out.push({ ...cab, ...Object.fromEntries(Object.entries(d).map(([k, v]) => [clave(k), v])) });
  }
  return out;
}

const tieneProducto = (r: Record<string, unknown>) =>
  ["sku", "codigoarticulo", "codarticulo", "codigo", "producto", "articulo", "nombrearticulo"].some((k) => r[k]);

/** Fecha de hoy en Chile (YYYY-MM-DD) */
export function hoyChile(offsetDias = 0) {
  const d = new Date(Date.now() + offsetDias * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(d);
}

/** Baja las ventas de un rango, con detalle por producto */
async function ventasKame(desde: string, hasta: string) {
  const docs = await todasLasPaginas("/Documento/getInformeVentas", { fechaDesde: desde, fechaHasta: hasta });
  let filas = aplanar(docs);
  // Si el informe viene solo a nivel de documento, se pide el detalle de cada uno
  if (filas.length && !filas.some(tieneProducto)) {
    const conDetalle: Record<string, unknown>[] = [];
    for (const f of filas.slice(0, 400)) {
      const tipo = f.tipodocumento ?? f.documento ?? f.tipodoc;
      const folio = f.folio ?? f.numero;
      if (!tipo || !folio) continue;
      const det = await get(`/Documento/getVenta/${encodeURIComponent(String(tipo))}/${folio}`);
      const lineas = aplanar(Array.isArray(det) ? det : [det]);
      // Conserva la fecha, rut y tipo del informe si el detalle no los trae
      conDetalle.push(...lineas.map((l) => ({ ...f, ...l })));
    }
    filas = conDetalle;
  }
  return { docs, filas };
}

async function registrar(tipo: string, r: ImportResult, detalle?: string) {
  await sql`insert into imports (tipo, archivo, filas, detalle) values (${tipo}, 'Kame API', ${r.filas ?? 0}, ${(r.ok ? "" : "ERROR: ") + (detalle ?? r.mensaje)})`;
}

/** Sincroniza ventas [desde, hasta] por meses y el stock actual. Reemplaza solo el período consultado. */
export async function sincronizarKame(desde: string, hasta: string, conStock = true): Promise<ImportResult> {
  if (!kameConfigurado()) return { ok: false, mensaje: "Faltan KAME_CLIENT_ID y KAME_CLIENT_SECRET en Vercel." };
  const msgs: string[] = [];
  let total = 0;
  try {
    // Por meses, como lo pide la API
    let ini = desde;
    while (ini <= hasta) {
      const finMes = new Date(Date.UTC(+ini.slice(0, 4), +ini.slice(5, 7), 0)).toISOString().slice(0, 10);
      const fin = finMes < hasta ? finMes : hasta;
      const { filas } = await ventasKame(ini, fin);
      const { lines, encontrados } = await lineasDesdeRegistros(filas);
      if (filas.length && !lines.length) {
        throw new Error(`Kame devolvió ${filas.length} registros pero no reconocí la fecha. Campos recibidos: ${Object.keys(filas[0]).join(", ")}`);
      }
      const faltan = (["total", "cantidad", "sku"] as const).filter((c) => !encontrados.has(c));
      if (lines.length && faltan.length) {
        throw new Error(`No reconocí los campos ${faltan.join(", ")} en la respuesta de Kame. Campos recibidos: ${Object.keys(filas[0]).join(", ")}`);
      }
      if (lines.length) {
        const r = await guardarVentas(lines, { desde: ini, hasta: fin });
        total += lines.length;
        msgs.push(`${ini} a ${fin}: ${lines.length} líneas`);
        void r;
      } else msgs.push(`${ini} a ${fin}: sin ventas`);
      const sig = new Date(Date.UTC(+fin.slice(0, 4), +fin.slice(5, 7) - 1, +fin.slice(8, 10) + 1));
      ini = sig.toISOString().slice(0, 10);
    }
    let rs: ImportResult | null = null;
    if (conStock) {
      const st = aplanar(items(await get("/Inventario/getStock")));
      const { agg, omitidas } = stockDesdeRegistros(st);
      rs = agg.size ? await guardarStock(agg, omitidas) : { ok: false, mensaje: `Stock: Kame no devolvió productos reconocibles${st[0] ? ` (campos: ${Object.keys(st[0]).join(", ")})` : ""}.` };
      msgs.push(rs.mensaje);
    }
    const res = { ok: rs ? rs.ok : true, mensaje: `Kame → ventas: ${msgs.join("; ")}`, filas: total };
    await registrar("kame", res);
    return res;
  } catch (e) {
    const res = { ok: false, mensaje: e instanceof Error ? e.message : String(e), filas: total };
    await registrar("kame", res);
    return res;
  }
}

/** Muestra qué campos devuelve Kame, para ajustar la lectura si hiciera falta */
export async function diagnosticoKame() {
  if (!kameConfigurado()) return { ok: false, texto: "Faltan KAME_CLIENT_ID y KAME_CLIENT_SECRET en Vercel." };
  try {
    const hasta = hoyChile();
    const desde = hoyChile(-10);
    const { docs, filas } = await ventasKame(desde, hasta);
    const st = items(await get("/Inventario/getStock"));
    const muestra = (o: unknown) => JSON.stringify(o, null, 1).slice(0, 1500);
    return {
      ok: true,
      texto: [
        `Conexión OK. Ventas del ${desde} al ${hasta}: ${docs.length} documentos, ${filas.length} líneas.`,
        docs[0] ? `Ejemplo de documento:\n${muestra(docs[0])}` : "Sin documentos en el período.",
        filas[0] ? `Ejemplo de línea (normalizada):\n${muestra(filas[0])}` : "",
        `Stock: ${st.length} registros.`,
        st[0] ? `Ejemplo de stock:\n${muestra(st[0])}` : "",
      ].filter(Boolean).join("\n\n"),
    };
  } catch (e) {
    return { ok: false, texto: e instanceof Error ? e.message : String(e) };
  }
}
