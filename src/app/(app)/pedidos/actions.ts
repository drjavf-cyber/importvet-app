"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function crearPedido(_: string | null, form: FormData): Promise<string | null> {
  const s = await requireSession(["socio", "rep"]);
  const cliente = String(form.get("cliente") ?? "").trim();
  const notas = String(form.get("notas") ?? "").trim() || null;
  if (!cliente) return "Elige un cliente.";
  if (s.role === "rep") {
    const [c] = await sql`select 1 from clients where cliente = ${cliente} and rep_username = ${s.username}`;
    if (!c) return "Ese cliente no está asignado a ti.";
  }
  const skus = form.getAll("sku").map(String);
  const cants = form.getAll("cantidad").map((v) => Math.round(Number(v)));
  const items = skus.map((sku, i) => ({ sku, cantidad: cants[i] })).filter((i) => i.sku && i.cantidad > 0);
  if (!items.length) return "Agrega al menos un producto con cantidad.";
  const prods = await sql`select sku, nombre, coalesce(precio_lista,0)::float8 precio from products where sku in ${sql(items.map((i) => i.sku))}`;
  await sql.begin(async (tx) => {
    const [o] = await tx`insert into orders (user_id, cliente, notas) values (${s.uid}, ${cliente}, ${notas}) returning id`;
    for (const it of items) {
      const p = prods.find((x) => x.sku === it.sku);
      if (!p) continue;
      await tx`insert into order_items (order_id, sku, nombre, cantidad, precio) values (${o.id}, ${p.sku}, ${p.nombre}, ${it.cantidad}, ${p.precio})`;
    }
  });
  revalidatePath("/pedidos");
  redirect("/pedidos?ok=1");
}

export async function cambiarEstado(form: FormData) {
  const s = await requireSession();
  const id = Number(form.get("id"));
  const estado = String(form.get("estado"));
  if (!["pendiente", "despachado", "anulado"].includes(estado)) return;
  if (s.role === "rep") {
    // El representante solo puede anular sus propios pedidos pendientes
    if (estado !== "anulado") return;
    await sql`update orders set estado = 'anulado', updated_at = now(), updated_by = ${s.uid}
              where id = ${id} and user_id = ${s.uid} and estado = 'pendiente'`;
  } else {
    await sql`update orders set estado = ${estado}, updated_at = now(), updated_by = ${s.uid} where id = ${id}`;
  }
  revalidatePath("/pedidos");
}
