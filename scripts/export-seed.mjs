// Solo desarrollo: exporta la base local a seed/importvet-seed.json para precargar la app en producción
import postgres from "postgres";
import fs from "node:fs";
const sql = postgres(process.env.DATABASE_URL, { onnotice: () => {} });
const q = async (s) => (await sql.unsafe(s)).map((r) => ({ ...r }));
const seed = {
  generado: new Date().toISOString(),
  clients: await q("select cliente, rut, razon_social, rep_username, rep_manual from clients order by cliente"),
  products: await q("select sku, nombre, familia, precio_lista::float8 precio_lista, ficha, lead_time_dias, seguridad_dias, activo, stock_de from products order by sku"),
  sales_history: await q("select anio, mes, cliente, neto::float8 neto from sales_history order by 1,2,3"),
  goals: await q("select anio, cliente, q1::float8 q1, q2::float8 q2, q3::float8 q3, q4::float8 q4 from goals order by 1,2"),
  sales_lines: await q(`select fecha::text fecha, documento, folio, rut, razon_social, cliente, familia, vendedor, producto, sku,
                         cantidad::float8 cantidad, precio::float8 precio, total::float8 total, costo::float8 costo from sales_lines order by fecha, id`),
  stock: await q("select sku, nombre, unidades::float8 unidades, en_transito::float8 en_transito, llegada::text llegada, updated_at::text updated_at from stock order by sku"),
};
fs.writeFileSync("seed/importvet-seed.json", JSON.stringify(seed));
console.log(Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])));
await sql.end();
