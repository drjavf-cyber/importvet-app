import "server-only";
import ExcelJS from "exceljs";
import type postgres from "postgres";
import { sql } from "./db";

type Row = (string | number | Date | null)[];

// ---------- Utilidades de lectura ----------
function cellValue(v: ExcelJS.CellValue): string | number | Date | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") {
    if (v instanceof Date) return v;
    if ("result" in v) return (v.result as never) ?? null; // fórmula
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    return null;
  }
  return v as string | number;
}

async function readSheets(buf: ArrayBuffer): Promise<Map<string, Row[]>> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const out = new Map<string, Row[]>();
  wb.eachSheet((ws) => {
    const rows: Row[] = [];
    ws.eachRow({ includeEmpty: true }, (row) => {
      const vals = (row.values as ExcelJS.CellValue[]).slice(1).map(cellValue);
      rows.push(vals);
    });
    out.set(ws.name, rows);
  });
  return out;
}

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

function findHeader(rows: Row[], must: string[], maxScan = 15) {
  for (let i = 0; i < Math.min(rows.length, maxScan); i++) {
    const h = rows[i].map(norm);
    if (must.every((m) => h.some((c) => c === m || c.startsWith(m)))) return i;
  }
  return -1;
}

function col(header: Row, ...names: string[]) {
  const h = header.map(norm);
  for (const n of names) {
    const i = h.findIndex((c) => c === n);
    if (i >= 0) return i;
  }
  for (const n of names) {
    const i = h.findIndex((c) => c.includes(n));
    if (i >= 0) return i;
  }
  return -1;
}

function toNum(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  const s = String(v).replace(/\$/g, "").replace(/\./g, "").replace(",", ".").trim();
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function toDate(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") {
    // Fecha serial de Excel
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    return d.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

const skuStr = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const s = typeof v === "number" ? String(Math.round(v)) : String(v).trim();
  return s.replace(/^0+/, "") || null; // los SKU vienen a veces con 0 inicial
};

export type ImportResult = { ok: boolean; mensaje: string; filas?: number };

// ---------- 1. Informe de ventas del software ----------
export async function importVentas(buf: ArrayBuffer): Promise<ImportResult> {
  const sheets = await readSheets(buf);
  let rows: Row[] | undefined;
  let hi = -1;
  for (const r of sheets.values()) {
    hi = findHeader(r, ["rut", "fecha", "producto"]);
    if (hi >= 0) {
      rows = r;
      break;
    }
  }
  if (!rows || hi < 0)
    return { ok: false, mensaje: "No encontré las columnas Rut, Fecha y Producto. ¿Es el informe de ventas del software?" };

  const H = rows[hi];
  const c = {
    rut: col(H, "rut"),
    razon: col(H, "razon social"),
    fecha: col(H, "fecha"),
    doc: col(H, "documento"),
    folio: col(H, "folio"),
    familia: col(H, "familia"),
    vendedor: col(H, "vendedor"),
    producto: col(H, "producto"),
    sku: col(H, "sku"),
    cantidad: col(H, "cantidad"),
    precio: col(H, "precio un"),
    total: col(H, "total linea", "total"),
    costo: col(H, "costo venta total"),
  };
  if (c.total < 0 || c.cantidad < 0) return { ok: false, mensaje: "Faltan las columnas Cantidad o Total Línea." };

  const clients = await sql`select cliente, rut from clients`;
  const byRut = new Map(clients.filter((x) => x.rut).map((x) => [x.rut as string, x.cliente as string]));

  type L = {
    fecha: string; documento: string | null; folio: number | null; rut: string | null; razon_social: string | null;
    cliente: string; familia: string | null; vendedor: string | null; producto: string | null; sku: string | null;
    cantidad: number; precio: number; total: number; costo: number;
  };
  const lines: L[] = [];
  for (const r of rows.slice(hi + 1)) {
    const fecha = toDate(r[c.fecha]);
    if (!fecha) continue;
    const rut = r[c.rut] ? String(r[c.rut]).trim() : null;
    const razon = c.razon >= 0 && r[c.razon] ? String(r[c.razon]).trim() : null;
    const doc = c.doc >= 0 && r[c.doc] ? String(r[c.doc]) : null;
    const esNC = norm(doc).includes("credito");
    let total = toNum(r[c.total]);
    let costo = c.costo >= 0 ? toNum(r[c.costo]) : 0;
    let cantidad = toNum(r[c.cantidad]);
    // Las notas de crédito restan
    if (esNC) {
      total = -Math.abs(total);
      costo = -Math.abs(costo);
      cantidad = -Math.abs(cantidad);
    }
    lines.push({
      fecha,
      documento: doc,
      folio: c.folio >= 0 ? toNum(r[c.folio]) || null : null,
      rut,
      razon_social: razon,
      cliente: (rut && byRut.get(rut)) || razon || rut || "SIN CLIENTE",
      familia: c.familia >= 0 && r[c.familia] ? String(r[c.familia]).trim() : null,
      vendedor: c.vendedor >= 0 && r[c.vendedor] ? String(r[c.vendedor]).trim() : null,
      producto: c.producto >= 0 && r[c.producto] ? String(r[c.producto]).trim() : null,
      sku: c.sku >= 0 ? skuStr(r[c.sku]) : null,
      cantidad,
      precio: c.precio >= 0 ? toNum(r[c.precio]) : 0,
      total,
      costo,
    });
  }
  if (!lines.length) return { ok: false, mensaje: "El archivo no trae líneas de venta con fecha." };

  const desde = lines.reduce((a, l) => (l.fecha < a ? l.fecha : a), lines[0].fecha);
  const hasta = lines.reduce((a, l) => (l.fecha > a ? l.fecha : a), lines[0].fecha);

  await sql.begin(async (tx) => {
    // Reemplaza el período que cubre el archivo
    await tx`delete from sales_lines where fecha between ${desde} and ${hasta}`;
    for (let i = 0; i < lines.length; i += 500) {
      await tx`insert into sales_lines ${tx(lines.slice(i, i + 500))}`;
    }
    // Clientes nuevos
    const nuevos = new Map<string, L>();
    for (const l of lines) if (!nuevos.has(l.cliente)) nuevos.set(l.cliente, l);
    for (const l of nuevos.values()) {
      await tx`insert into clients (cliente, rut, razon_social) values (${l.cliente}, ${l.rut}, ${l.razon_social})
               on conflict (cliente) do update set
                 rut = coalesce(clients.rut, excluded.rut),
                 razon_social = coalesce(excluded.razon_social, clients.razon_social)`;
    }
    // Productos: nombre unificado por SKU (BOX/BLISTER comparten código)
    const bySku = new Map<string, { nombres: Map<string, number>; familia: string | null; precio: number; fecha: string }>();
    for (const l of lines) {
      if (!l.sku || !l.producto) continue;
      const p = bySku.get(l.sku) ?? { nombres: new Map(), familia: l.familia, precio: 0, fecha: "" };
      p.nombres.set(l.producto, (p.nombres.get(l.producto) ?? 0) + Math.abs(l.cantidad));
      if (l.precio > 0 && l.total > 0 && l.fecha >= p.fecha) {
        p.precio = l.precio;
        p.fecha = l.fecha;
      }
      bySku.set(l.sku, p);
    }
    for (const [sku, p] of bySku) {
      const nombres = [...p.nombres.entries()].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
      let nombre = nombres[0];
      if (nombres.length > 1) nombre = nombre.replace(/\s+(BOX|BLISTER|FRASCO|SALCO)$/i, "");
      await tx`insert into products (sku, nombre, familia, precio_lista) values (${sku}, ${nombre}, ${p.familia}, ${p.precio || null})
               on conflict (sku) do update set
                 familia = coalesce(products.familia, excluded.familia),
                 precio_lista = coalesce(products.precio_lista, excluded.precio_lista)`;
    }
    // Presentaciones re-etiquetadas (ej. "... SALCO") se abastecen del stock del producto base
    await tx`update products c set stock_de = b.sku from products b
              where c.stock_de is null and c.nombre ~* '\\s+SALCO$' and b.sku <> c.sku
                and upper(b.nombre) = upper(regexp_replace(c.nombre, '\\s+SALCO$', '', 'i'))`;
    await assignReps(tx);
  });

  return { ok: true, mensaje: `Ventas cargadas: ${lines.length} líneas del ${desde} al ${hasta}.`, filas: lines.length };
}

// Asigna a cada cliente el vendedor con más venta en los últimos 12 meses (salvo asignación manual)
async function assignReps(tx: postgres.TransactionSql) {
  await tx`
    with v as (
      select s.cliente, u.username, sum(s.total) t,
             row_number() over (partition by s.cliente order by sum(s.total) desc) rn
      from sales_lines s join users u on lower(u.vendedor) = lower(s.vendedor)
      where s.fecha > (select max(fecha) from sales_lines) - interval '365 days'
      group by s.cliente, u.username
    )
    update clients c set rep_username = v.username
    from v where v.cliente = c.cliente and v.rn = 1 and not c.rep_manual`;
}

// ---------- 2. Cuadre: histórico, maestro de clientes y metas ----------
export async function importCuadre(buf: ArrayBuffer): Promise<ImportResult> {
  const sheets = await readSheets(buf);
  const msgs: string[] = [];
  let total = 0;
  const maestro = new Set<string>();

  await sql.begin(async (tx) => {
    // Maestro de clientes
    const m = sheets.get("Maestro clientes");
    if (m) {
      const hi = findHeader(m, ["cliente", "rut"]);
      const H = m[hi];
      const ci = col(H, "cliente (normalizado)", "cliente");
      const ri = col(H, "rut");
      const zi = col(H, "razon social");
      let n = 0;
      for (const r of m.slice(hi + 1)) {
        if (!r[ci]) continue;
        const cliente = String(r[ci]).trim();
        const rut = r[ri] ? String(r[ri]).trim() : null;
        if (!rut || cliente.length > 40 || cliente.includes(":")) continue; // notas al pie
        maestro.add(cliente);
        await tx`insert into clients (cliente, rut, razon_social) values (${cliente}, ${rut}, ${zi >= 0 && r[zi] ? String(r[zi]) : null})
                 on conflict (cliente) do update set rut = excluded.rut, razon_social = coalesce(excluded.razon_social, clients.razon_social)`;
        // Unifica nombres de cliente ya cargados con la razón social del software
        if (rut) {
          await tx`update sales_lines set cliente = ${cliente} where rut = ${rut} and cliente <> ${cliente}`;
          await tx`delete from clients where rut = ${rut} and cliente <> ${cliente} and not rep_manual`;
        }
        n++;
      }
      msgs.push(`${n} clientes`);
    }

    // Histórico 2024-2025 (factura a factura, agregado por mes)
    const b = sheets.get("Base unificada");
    if (b) {
      const hi = findHeader(b, ["ano", "mes"]);
      const H = b[hi];
      const ai = col(H, "ano");
      const mi = col(H, "mes");
      const ci = col(H, "cliente (normalizado)", "cliente");
      const ni = col(H, "neto $", "neto");
      const agg = new Map<string, number>();
      const excluidos = new Map<string, number>();
      for (const r of b.slice(hi + 1)) {
        const anio = toNum(r[ai]);
        if (!anio || anio >= 2026) continue; // 2026 viene del informe de ventas
        const cliente = String(r[ci] ?? "SIN CLIENTE").trim();
        // Solo clientes del maestro (deja fuera ventas que no son de producto, ej. venta de un vehículo)
        if (maestro.size && !maestro.has(cliente)) {
          excluidos.set(cliente, (excluidos.get(cliente) ?? 0) + toNum(r[ni]));
          continue;
        }
        const k = `${anio}|${toNum(r[mi])}|${cliente}`;
        agg.set(k, (agg.get(k) ?? 0) + toNum(r[ni]));
      }
      await tx`delete from sales_history where anio < 2026`;
      for (const [k, neto] of agg) {
        const [anio, mes, cliente] = k.split("|");
        await tx`insert into sales_history (anio, mes, cliente, neto) values (${+anio}, ${+mes}, ${cliente}, ${neto})`;
      }
      total += agg.size;
      msgs.push(`histórico ${agg.size} registros cliente-mes`);
      if (excluidos.size)
        msgs.push(`excluidos del histórico por no estar en el maestro: ${[...excluidos].map(([c, v]) => `${c} ($${Math.round(v).toLocaleString("es-CL")})`).join(", ")}`);
    }

    // Metas por cliente y trimestre
    const p = sheets.get("Programa avance 2026");
    if (p) {
      const hi = findHeader(p, ["cliente", "meta t1"], 10);
      const H = p[hi];
      const ci = col(H, "cliente");
      const qi = [col(H, "meta t1"), col(H, "meta t2"), col(H, "meta t3"), col(H, "meta t4")];
      let n = 0;
      await tx`delete from goals where anio = 2026`;
      for (const r of p.slice(hi + 1)) {
        const cliente = r[ci] ? String(r[ci]).trim() : "";
        if (!cliente || norm(cliente) === "total" || cliente.length > 40) continue;
        const q = qi.map((i) => toNum(r[i]));
        if (q.every((x) => !x)) continue;
        await tx`insert into goals (anio, cliente, q1, q2, q3, q4) values (2026, ${cliente}, ${q[0]}, ${q[1]}, ${q[2]}, ${q[3]})`;
        n++;
      }
      msgs.push(`metas de ${n} clientes`);
    }
    await assignReps(tx);
  });

  if (!msgs.length) return { ok: false, mensaje: "No encontré las hojas 'Base unificada', 'Maestro clientes' ni 'Programa avance 2026'." };
  return { ok: true, mensaje: `Cargado: ${msgs.join(", ")}.`, filas: total };
}

// ---------- 3. Stock por SKU ----------
export async function importStock(buf: ArrayBuffer): Promise<ImportResult> {
  const sheets = await readSheets(buf);
  for (const rows of sheets.values()) {
    for (let hi = 0; hi < Math.min(rows.length, 15); hi++) {
      const H = rows[hi];
      const si = col(H, "sku", "codigo", "código");
      const qi = col(H, "stock", "existencia", "saldo", "disponible", "cantidad");
      if (si < 0 || qi < 0 || si === qi) continue;
      const ni = col(H, "producto", "articulo", "descripcion", "nombre");
      const fi = col(H, "familia");
      const bi = col(H, "bodega");
      const ti = col(H, "transito", "en camino", "por llegar");
      const li = col(H, "llegada", "eta", "fecha estimada");

      const agg = new Map<string, { nombre: string | null; unidades: number; transito: number; llegada: string | null }>();
      let omitidas = 0;
      for (const r of rows.slice(hi + 1)) {
        const sku = skuStr(r[si]);
        if (!sku) continue;
        // El merchandising (folletos, lápices, etc.) no es producto de venta
        if ((fi >= 0 && norm(r[fi]) === "merchandising") || (bi >= 0 && norm(r[bi]) === "merchandising")) {
          omitidas++;
          continue;
        }
        const a = agg.get(sku) ?? { nombre: ni >= 0 && r[ni] ? String(r[ni]) : null, unidades: 0, transito: 0, llegada: null };
        a.unidades += toNum(r[qi]); // suma bodegas/presentaciones del mismo SKU
        if (ti >= 0) a.transito += toNum(r[ti]);
        if (li >= 0) a.llegada = toDate(r[li]) ?? a.llegada;
        agg.set(sku, a);
      }
      if (!agg.size) continue;
      const conocidos = new Set((await sql`select sku from products`).map((x) => x.sku as string));
      const nuevos = [...agg].filter(([sku]) => !conocidos.has(sku));
      let ceros = 0;
      await sql.begin(async (tx) => {
        await tx`delete from stock`;
        for (const [sku, a] of agg) {
          await tx`insert into stock (sku, nombre, unidades, en_transito, llegada) values (${sku}, ${a.nombre}, ${a.unidades}, ${a.transito}, ${a.llegada})`;
          if (a.nombre)
            await tx`insert into products (sku, nombre) values (${sku}, ${a.nombre}) on conflict (sku) do nothing`;
        }
        // Productos que se venden pero no aparecen en el informe: stock cero (quiebre)
        const r = await tx`insert into stock (sku, nombre, unidades)
                           select p.sku, p.nombre, 0 from products p
                           where p.activo and p.familia is not null and p.stock_de is null and not exists (select 1 from stock s where s.sku = p.sku)
                           returning sku`;
        ceros = r.length;
      });
      const partes = [`Stock cargado: ${agg.size} productos.`];
      if (ceros) partes.push(`${ceros} productos que se venden no aparecen en el informe y quedan con stock 0.`);
      if (nuevos.length) partes.push(`Códigos sin ventas registradas: ${nuevos.map(([sku, a]) => `${a.nombre ?? ""} (${sku})`).join(", ")}.`);
      if (omitidas) partes.push(`${omitidas} artículos de merchandising omitidos.`);
      return { ok: true, mensaje: partes.join(" "), filas: agg.size };
    }
  }
  return { ok: false, mensaje: "No encontré columnas de código/SKU y stock/existencia en el archivo." };
}
