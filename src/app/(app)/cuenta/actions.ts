"use server";
import bcrypt from "bcryptjs";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";

export async function cambiarClave(_: string | null, form: FormData): Promise<string | null> {
  const s = await requireSession();
  const actual = String(form.get("actual") ?? "");
  const nueva = String(form.get("nueva") ?? "");
  if (nueva.length < 8) return "La nueva contraseña debe tener al menos 8 caracteres.";
  if (nueva !== String(form.get("repetir"))) return "Las contraseñas nuevas no coinciden.";
  const [u] = await sql`select password_hash from users where id = ${s.uid}`;
  if (!u?.password_hash || !(await bcrypt.compare(actual, u.password_hash))) return "La contraseña actual no es correcta.";
  await sql`update users set password_hash = ${await bcrypt.hash(nueva, 10)} where id = ${s.uid}`;
  return "ok";
}
