"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function crearVisita(_: string | null, form: FormData): Promise<string | null> {
  const s = await requireSession(["socio", "rep"]);
  const v = (k: string) => String(form.get(k) ?? "").trim();
  const cliente = v("cliente"), fecha = v("fecha"), tipo = v("tipo");
  if (!cliente || !fecha || !tipo) return "Completa cliente, fecha y tipo.";
  await sql`insert into visits (user_id, cliente, fecha, tipo, contacto, notas, proximo_paso)
            values (${s.uid}, ${cliente}, ${fecha}, ${tipo}, ${v("contacto") || null}, ${v("notas") || null}, ${v("proximo") || null})`;
  revalidatePath("/visitas");
  redirect("/visitas?ok=1");
}
