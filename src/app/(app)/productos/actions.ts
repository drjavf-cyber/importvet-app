"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function guardarProducto(form: FormData) {
  await requireSession(["socio"]);
  const sku = String(form.get("sku"));
  const precio = Number(String(form.get("precio") ?? "").replace(/\./g, "")) || null;
  const ficha = String(form.get("ficha") ?? "").trim() || null;
  const activo = form.get("activo") === "on";
  await sql`update products set precio_lista = ${precio}, ficha = ${ficha}, activo = ${activo} where sku = ${sku}`;
  revalidatePath("/productos");
}
