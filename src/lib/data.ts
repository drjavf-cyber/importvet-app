import "server-only";
import { sql } from "./db";

export async function rangoDatos() {
  const [r] = await sql`select min(fecha)::text desde, max(fecha)::text hasta, count(*)::int n from sales_lines`;
  const hasta: string | null = r.hasta;
  const anio = hasta ? +hasta.slice(0, 4) : new Date().getFullYear();
  return { desde: r.desde as string | null, hasta, anio, n: r.n as number };
}

/** Fracción del año transcurrida hasta la fecha de corte, por mes (mes parcial prorrateado) */
function corte(hasta: string) {
  const d = new Date(hasta + "T00:00:00Z");
  const mes = d.getUTCMonth() + 1;
  const dia = d.getUTCDate();
  const diasMes = new Date(Date.UTC(d.getUTCFullYear(), mes, 0)).getUTCDate();
  return { mes, frac: dia / diasMes };
}

export async function ventasMensuales(anio: number) {
  const hist = await sql`select anio, mes, sum(neto)::float8 v from sales_history where anio >= ${anio - 2} and anio < ${anio} group by 1,2`;
  const act = await sql`select extract(month from fecha)::int mes, sum(total)::float8 v, sum(costo)::float8 c
                        from sales_lines where extract(year from fecha) = ${anio} group by 1`;
  const serie = (y: number) => Array.from({ length: 12 }, (_, i) => hist.find((h) => h.anio === y && h.mes === i + 1)?.v ?? 0);
  const actual = Array.from({ length: 12 }, (_, i) => act.find((h) => h.mes === i + 1)?.v ?? 0);
  const costo = Array.from({ length: 12 }, (_, i) => act.find((h) => h.mes === i + 1)?.c ?? 0);
  return { [anio - 2]: serie(anio - 2), [anio - 1]: serie(anio - 1), [anio]: actual, costo } as Record<number, number[]> & { costo: number[] };
}

export async function resumen() {
  const r = await rangoDatos();
  if (!r.hasta) return null;
  const { anio, hasta } = r;
  const m = await ventasMensuales(anio);
  const { mes, frac } = corte(hasta);
  const ytd = m[anio].reduce((a, b) => a + b, 0);
  const costo = m.costo.reduce((a, b) => a + b, 0);
  const prev = m[anio - 1];
  const prevTotal = prev.reduce((a, b) => a + b, 0);
  const prevYtd = prev.slice(0, mes - 1).reduce((a, b) => a + b, 0) + prev[mes - 1] * frac;
  const [g] = await sql`select coalesce(sum(q1+q2+q3+q4),0)::float8 meta from goals where anio = ${anio}`;
  const meta = g.meta || prevTotal * 1.25;
  // Proyección: lo que falta del año según la estacionalidad del año anterior, escalado por el crecimiento actual
  // Proyección conservadora: lo que falta del año repite lo vendido en ese mismo período del año anterior
  const restoPrev = prevTotal - prevYtd;
  const proyeccion = ytd + restoPrev;
  const [d] = await sql`select count(distinct cliente)::int clientes, count(distinct folio) filter (where documento ilike 'factura%')::int facturas
                        from sales_lines where extract(year from fecha) = ${anio}`;
  return {
    ...r, mes, ytd, costo, margen: ytd ? (ytd - costo) / ytd : 0, prevYtd, prevTotal,
    varYtd: prevYtd ? ytd / prevYtd - 1 : null, meta, avance: meta ? ytd / meta : 0,
    falta: Math.max(0, meta - ytd), proyeccion, restoPrev, clientes: d.clientes, facturas: d.facturas,
  };
}

export async function clientesRanking(anio: number, hasta: string) {
  const { mes, frac } = corte(hasta);
  const rows = await sql`
    with act as (select cliente, sum(total)::float8 v, sum(costo)::float8 c from sales_lines where extract(year from fecha) = ${anio} group by 1),
    prev as (select cliente, sum(neto)::float8 total,
               sum(case when mes < ${mes} then neto when mes = ${mes} then neto * ${frac} else 0 end)::float8 ytd
             from sales_history where anio = ${anio - 1} group by 1),
    g as (select cliente, (q1+q2+q3+q4)::float8 meta from goals where anio = ${anio})
    select coalesce(act.cliente, prev.cliente) cliente, coalesce(act.v,0) v, coalesce(act.c,0) c,
           coalesce(prev.total,0) prev_total, coalesce(prev.ytd,0) prev_ytd, coalesce(g.meta,0) meta,
           cl.rep_username, u.name rep
    from act full join prev on prev.cliente = act.cliente
    left join g on g.cliente = coalesce(act.cliente, prev.cliente)
    left join clients cl on cl.cliente = coalesce(act.cliente, prev.cliente)
    left join users u on u.username = cl.rep_username
    order by v desc`;
  return rows.map((r) => ({
    cliente: r.cliente as string, v: r.v as number, margen: r.v ? (r.v - r.c) / r.v : null,
    prevTotal: r.prev_total as number, prevYtd: r.prev_ytd as number,
    varYtd: r.prev_ytd > 0 ? r.v / r.prev_ytd - 1 : null, meta: r.meta as number,
    rep: (r.rep as string) ?? null,
  }));
}

export async function productosRanking(anio: number) {
  return sql`
    select coalesce(p.nombre, s.producto, 'Otros') nombre, s.sku, max(s.familia) familia,
           sum(s.cantidad)::float8 unidades, sum(s.total)::float8 venta, sum(s.costo)::float8 costo,
           sum(case when s.total = 0 and s.cantidad > 0 then s.cantidad else 0 end)::float8 bonificadas
    from sales_lines s left join products p on p.sku = s.sku
    where extract(year from s.fecha) = ${anio}
    group by 1, 2 order by venta desc` as unknown as Promise<
    { nombre: string; sku: string | null; familia: string; unidades: number; venta: number; costo: number; bonificadas: number }[]
  >;
}

export async function porVendedor(anio: number) {
  return sql`
    select coalesce(u.name, s.vendedor, 'Sin vendedor asignado') vendedor, u.role,
           sum(s.total)::float8 venta, count(distinct s.cliente)::int clientes
    from sales_lines s left join users u on lower(u.vendedor) = lower(s.vendedor)
    where extract(year from s.fecha) = ${anio}
    group by 1, 2 order by venta desc` as unknown as Promise<{ vendedor: string; role: string | null; venta: number; clientes: number }[]>;
}

export type MetaCliente = {
  cliente: string; rep: string | null; repUser: string | null;
  meta: number[]; real: number[]; metaAnual: number; realAnual: number;
};

export async function metasClientes(anio: number, repUsername?: string) {
  const rows = await sql`
    with r as (
      select cliente, extract(quarter from fecha)::int q, sum(total)::float8 v
      from sales_lines where extract(year from fecha) = ${anio} group by 1,2
    ), base as (
      select cliente from goals where anio = ${anio}
      union select cliente from r
    )
    select b.cliente, cl.rep_username, u.name rep,
           coalesce(g.q1,0)::float8 m1, coalesce(g.q2,0)::float8 m2, coalesce(g.q3,0)::float8 m3, coalesce(g.q4,0)::float8 m4,
           coalesce((select v from r where r.cliente=b.cliente and q=1),0) r1,
           coalesce((select v from r where r.cliente=b.cliente and q=2),0) r2,
           coalesce((select v from r where r.cliente=b.cliente and q=3),0) r3,
           coalesce((select v from r where r.cliente=b.cliente and q=4),0) r4
    from base b
    left join goals g on g.cliente = b.cliente and g.anio = ${anio}
    left join clients cl on cl.cliente = b.cliente
    left join users u on u.username = cl.rep_username
    where ${repUsername ? sql`cl.rep_username = ${repUsername}` : sql`true`}`;
  const out: MetaCliente[] = rows.map((r) => {
    const meta = [r.m1, r.m2, r.m3, r.m4];
    const real = [r.r1, r.r2, r.r3, r.r4];
    return {
      cliente: r.cliente, rep: r.rep, repUser: r.rep_username, meta, real,
      metaAnual: meta.reduce((a, b) => a + b, 0), realAnual: real.reduce((a, b) => a + b, 0),
    };
  });
  return out.sort((a, b) => b.metaAnual - a.metaAnual || b.realAnual - a.realAnual);
}

export type StockRow = {
  sku: string; nombre: string; familia: string | null; unidades: number | null; transito: number; llegada: string | null;
  diario: number; cobertura: number | null; leadTime: number; seguridad: number; puntoReorden: number;
  sugerido: number; estado: "quiebre" | "critico" | "reponer" | "ok" | "sin_dato" | "sin_venta"; precio: number | null;
  stockUpdated: string | null;
  incluye: string | null; // presentaciones que salen de este stock
  de: string | null; // SKU del producto base, si esta presentación sale de otro stock
};

const VENTANA = 90; // días para calcular velocidad de venta
const CICLO = 90; // días de cobertura extra que debe dejar cada compra

export async function stockEstado(): Promise<{ rows: StockRow[]; hasta: string | null; stockAl: string | null }> {
  const { hasta } = await rangoDatos();
  const rows = await sql`
    with v as (
      -- Mayor velocidad entre 90 y 180 días: evita subestimar la demanda después de un quiebre.
      -- La venta de presentaciones re-etiquetadas se suma al producto del que salen.
      select coalesce(p.stock_de, l.sku) sku, greatest(
               sum(l.cantidad) filter (where l.fecha > (select max(fecha) from sales_lines) - ${VENTANA}::int),
               sum(l.cantidad) filter (where l.fecha > (select max(fecha) from sales_lines) - ${VENTANA * 2}::int) / 2.0
             )::float8 u
      from sales_lines l left join products p on p.sku = l.sku
      where l.sku is not null group by 1
    )
    select p.sku, coalesce(p.nombre, s.nombre) nombre, p.familia, p.precio_lista::float8 precio,
           p.lead_time_dias, p.seguridad_dias, s.unidades::float8 unidades, coalesce(s.en_transito,0)::float8 transito,
           s.llegada::text llegada, s.updated_at::text stock_updated, coalesce(v.u,0) u,
           (select string_agg(c.nombre, ', ') from products c where c.stock_de = p.sku) incluye
    from products p
    left join stock s on s.sku = p.sku
    left join v on v.sku = p.sku
    where p.activo and p.stock_de is null
    order by coalesce(v.u,0) desc`;
  const out: StockRow[] = rows.map((r) => {
    const diario = Math.max(0, (r.u ?? 0) / VENTANA);
    const unidades: number | null = r.unidades;
    const disponible = (unidades ?? 0) + r.transito;
    const cobertura = diario > 0 && unidades !== null ? disponible / diario : null;
    const puntoReorden = Math.ceil(diario * (r.lead_time_dias + r.seguridad_dias));
    const objetivo = diario * (r.lead_time_dias + r.seguridad_dias + CICLO);
    const sugerido = unidades === null ? 0 : Math.max(0, Math.ceil(objetivo - disponible));
    let estado: StockRow["estado"];
    if (unidades === null) estado = "sin_dato";
    else if (unidades <= 0 && diario > 0) estado = "quiebre";
    else if (diario === 0) estado = "sin_venta";
    else if (cobertura! < r.lead_time_dias) estado = "critico";
    else if (disponible <= puntoReorden) estado = "reponer";
    else estado = "ok";
    const pedir = ["quiebre", "critico", "reponer"].includes(estado) ? sugerido : 0;
    return {
      sku: r.sku, nombre: r.nombre, familia: r.familia, unidades, transito: r.transito, llegada: r.llegada,
      diario, cobertura, leadTime: r.lead_time_dias, seguridad: r.seguridad_dias, puntoReorden, sugerido: pedir, estado,
      precio: r.precio, stockUpdated: r.stock_updated, incluye: r.incluye ?? null, de: null,
    };
  });
  // Las presentaciones re-etiquetadas muestran el stock y estado de su producto base (para tomar pedidos)
  const hijos = await sql`select sku, nombre, familia, precio_lista::float8 precio, stock_de from products where activo and stock_de is not null`;
  for (const h of hijos) {
    const base = out.find((o) => o.sku === h.stock_de);
    if (base) out.push({ ...base, sku: h.sku, nombre: h.nombre, familia: h.familia, precio: h.precio, de: base.sku, incluye: null });
  }
  const orden = { quiebre: 0, critico: 1, reponer: 2, sin_dato: 3, ok: 4, sin_venta: 5 };
  out.sort((a, b) => orden[a.estado] - orden[b.estado] || b.diario - a.diario);
  const stockAl = out.map((r) => r.stockUpdated).filter(Boolean).sort().pop() ?? null;
  return { rows: out, hasta, stockAl };
}

export async function clientesDe(repUsername?: string) {
  const rows = repUsername
    ? await sql`select cliente from clients where rep_username = ${repUsername} order by cliente`
    : await sql`select cliente from clients order by cliente`;
  return rows.map((r) => r.cliente as string);
}

export type CarteraRow = {
  cliente: string; rep: string | null; ultima: string; dias: number; ciclo: number | null; atraso: number | null;
  compras: number; ticket: number; venta12m: number; faltan: string[];
};

/** Ciclo de compra de cada cliente y productos de la línea que no compra */
export async function cartera(repUsername?: string): Promise<{ rows: CarteraRow[]; hasta: string | null }> {
  const { hasta } = await rangoDatos();
  if (!hasta) return { rows: [], hasta };
  const ventas = await sql`
    select s.cliente, s.fecha::text f, sum(s.total)::float8 v
    from sales_lines s left join clients c on c.cliente = s.cliente
    where s.total > 0 and s.documento ilike 'factura%' and s.fecha > ${hasta}::date - 540
      and (${!repUsername} or c.rep_username = ${repUsername ?? ""})
    group by 1, 2 order by 1, 2`;
  const mix = await sql`
    with base as (
      select s.cliente, coalesce(p.nombre, s.producto) prod, s.familia
      from sales_lines s left join products p on p.sku = s.sku
      where s.total > 0 and s.sku is not null and s.fecha > ${hasta}::date - 365
    ), pen as (
      select prod, familia, count(distinct cliente)::float8 / (select count(distinct cliente) from base) pen
      from base group by 1, 2
    )
    select b.cliente, array_agg(distinct b.prod) compra,
           (select array_agg(prod order by pen desc) from pen where pen >= 0.6) linea
    from base b group by b.cliente`;
  const reps = await sql`select c.cliente, u.name from clients c left join users u on u.username = c.rep_username`;
  const corte = new Date(hasta + "T00:00:00Z").getTime();
  const porCliente = new Map<string, { f: string; v: number }[]>();
  for (const r of ventas) {
    const a = porCliente.get(r.cliente) ?? [];
    a.push({ f: r.f, v: r.v });
    porCliente.set(r.cliente, a);
  }
  const rows: CarteraRow[] = [];
  for (const [cliente, fs] of porCliente) {
    // Facturas con menos de 8 días de diferencia cuentan como una sola compra
    const eventos: number[] = [];
    for (const x of fs) {
      const t = new Date(x.f + "T00:00:00Z").getTime();
      if (!eventos.length || t - eventos[eventos.length - 1] > 7 * 864e5) eventos.push(t);
    }
    const gaps = eventos.slice(1).map((t, i) => (t - eventos[i]) / 864e5).sort((a, b) => a - b);
    const ciclo = gaps.length >= 2 ? gaps[Math.floor(gaps.length / 2)] : null;
    const ultimaT = eventos[eventos.length - 1];
    const dias = Math.round((corte - ultimaT) / 864e5);
    const m = mix.find((x) => x.cliente === cliente);
    const compra = new Set<string>(m?.compra ?? []);
    const faltan = ((m?.linea ?? []) as string[]).filter((p) => !compra.has(p));
    const venta12m = fs.filter((x) => new Date(x.f + "T00:00:00Z").getTime() > corte - 365 * 864e5).reduce((a, x) => a + x.v, 0);
    rows.push({
      cliente, rep: reps.find((r) => r.cliente === cliente)?.name ?? null,
      ultima: new Date(ultimaT).toISOString().slice(0, 10), dias, ciclo,
      atraso: ciclo ? dias / ciclo : null, compras: eventos.length,
      ticket: fs.reduce((a, x) => a + x.v, 0) / eventos.length, venta12m, faltan,
    });
  }
  rows.sort((a, b) => (b.atraso ?? 0) - (a.atraso ?? 0));
  return { rows, hasta };
}
