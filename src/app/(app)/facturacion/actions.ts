"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { leerXmlDte, normRut, registrarFactura, rutValido } from "@/lib/facturacion";

export async function crearSolicitud(_: string | null, form: FormData): Promise<string | null> {
  const s = await requireSession();
  const rut = normRut(String(form.get("rut") ?? ""));
  const empresa = String(form.get("empresa") ?? "").trim();
  const notas = String(form.get("notas") ?? "").trim() || null;
  if (!rutValido(rut)) return "El RUT no es válido. Revisa el número y el dígito verificador.";
  if (!empresa) return "Escribe el nombre de la empresa.";
  const skus = form.getAll("sku").map(String);
  const cants = form.getAll("cantidad").map((v) => Math.round(Number(v)));
  const items = skus.map((sku, i) => ({ sku, cantidad: cants[i] })).filter((i) => i.sku && i.cantidad > 0);
  if (!items.length) return "Agrega al menos un producto de la lista con su cantidad.";
  const prods = await sql`select sku, nombre from products where sku in ${sql(items.map((i) => i.sku))}`;
  if (prods.length !== new Set(items.map((i) => i.sku)).size) return "Uno de los productos no existe. Elígelo de la lista.";
  await sql.begin(async (tx) => {
    for (const it of items) {
      const p = prods.find((x) => x.sku === it.sku)!;
      await tx`insert into billing_pending (rut, empresa, sku, producto, cantidad, pendiente, notas, user_id)
               values (${rut}, ${empresa}, ${p.sku}, ${p.nombre}, ${it.cantidad}, ${it.cantidad}, ${notas}, ${s.uid})`;
    }
  });
  revalidatePath("/facturacion");
  redirect("/facturacion?ok=1");
}

export async function anularSolicitud(form: FormData) {
  const s = await requireSession();
  const id = Number(form.get("id"));
  await sql`update billing_pending set estado = 'anulado', closed_at = now()
            where id = ${id} and estado = 'pendiente' and (${s.role === "socio"} or user_id = ${s.uid})`;
  revalidatePath("/facturacion");
}

/** Carga manual del XML de una factura (respaldo de la revisión automática del correo) */
export async function subirFacturaXml(_: string | null, form: FormData): Promise<string | null> {
  await requireSession(["socio", "bodega"]);
  const files = form.getAll("archivo").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return "Elige el archivo XML de la factura.";
  const msgs: string[] = [];
  for (const f of files) {
    const docs = leerXmlDte(Buffer.from(await f.arrayBuffer()));
    if (!docs.length) { msgs.push(`${f.name}: no se encontró una factura electrónica en el archivo.`); continue; }
    for (const d of docs) msgs.push((await registrarFactura(d, `manual: ${f.name}`)).detalle);
  }
  revalidatePath("/facturacion");
  return msgs.join("\n");
}
