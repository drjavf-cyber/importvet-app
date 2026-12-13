"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function guardarParametros(form: FormData) {
  await requireSession(["socio", "bodega"]);
  const sku = String(form.get("sku"));
  const lead = Math.max(0, Math.min(720, Math.round(Number(form.get("lead")) || 0)));
  const seg = Math.max(0, Math.min(365, Math.round(Number(form.get("seg")) || 0)));
  await sql`update products set lead_time_dias = ${lead}, seguridad_dias = ${seg} where sku = ${sku}`;
  revalidatePath("/stock");
}
