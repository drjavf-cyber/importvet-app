"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth";
import { sql } from "@/lib/db";
import { importCuadre, importStock, importVentas, type ImportResult } from "@/lib/importers";

export async function subirArchivo(_: ImportResult | null, form: FormData): Promise<ImportResult> {
  const s = await requireSession(["socio"]);
  const tipo = String(form.get("tipo"));
  const file = form.get("archivo") as File | null;
  if (!file || !file.size) return { ok: false, mensaje: "Elige un archivo." };
  if (!/\.xlsx$/i.test(file.name)) return { ok: false, mensaje: "El archivo debe ser .xlsx (si es .xls, ábrelo en Excel y guárdalo como .xlsx)." };
  try {
    const buf = await file.arrayBuffer();
    const r = tipo === "ventas" ? await importVentas(buf) : tipo === "stock" ? await importStock(buf) : await importCuadre(buf);
    await sql`insert into imports (tipo, archivo, filas, detalle, user_id) values (${tipo}, ${file.name}, ${r.filas ?? 0}, ${r.mensaje}, ${s.uid})`;
    revalidatePath("/", "layout");
    return r;
  } catch (e) {
    console.error(e);
    return { ok: false, mensaje: "No se pudo leer el archivo. Revisa que sea el export correcto." };
  }
}

export async function guardarUsuario(_: string | null, form: FormData): Promise<string | null> {
  await requireSession(["socio"]);
  const id = Number(form.get("id")) || null;
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const role = String(form.get("role"));
  const vendedor = String(form.get("vendedor") ?? "").trim() || null;
  const password = String(form.get("password") ?? "");
  const active = form.get("active") === "on";
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return "Usuario: 3 a 30 letras minúsculas, números, punto o guion.";
  if (!name) return "Falta el nombre.";
  if (!["socio", "rep", "bodega"].includes(role)) return "Rol inválido.";
  if (password && password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (!id && !password) return "Asigna una contraseña al usuario nuevo.";
  const hash = password ? await bcrypt.hash(password, 10) : null;
  try {
    if (id) {
      await sql`update users set username = ${username}, name = ${name}, role = ${role}, vendedor = ${vendedor}, active = ${active},
                password_hash = coalesce(${hash}, password_hash) where id = ${id}`;
    } else {
      await sql`insert into users (username, name, role, vendedor, password_hash, active) values (${username}, ${name}, ${role}, ${vendedor}, ${hash}, ${active})`;
    }
  } catch {
    return "Ese nombre de usuario ya existe.";
  }
  revalidatePath("/admin");
  return "ok";
}

export async function asignarCliente(form: FormData) {
  await requireSession(["socio"]);
  const cliente = String(form.get("cliente"));
  const rep = String(form.get("rep") ?? "") || null;
  await sql`update clients set rep_username = ${rep}, rep_manual = true where cliente = ${cliente}`;
  revalidatePath("/admin");
}

export async function sincronizarKameAccion(_: ImportResult | null, form: FormData): Promise<ImportResult> {
  await requireSession(["socio"]);
  const { sincronizarKame } = await import("@/lib/kame");
  const desde = String(form.get("desde") ?? "");
  const hasta = String(form.get("hasta") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde) || !/^\d{4}-\d{2}-\d{2}$/.test(hasta) || desde > hasta) return { ok: false, mensaje: "Revisa las fechas." };
  const r = await sincronizarKame(desde, hasta, form.get("stock") === "on");
  revalidatePath("/", "layout");
  return r;
}

export async function diagnosticoKameAccion(): Promise<{ ok: boolean; texto: string }> {
  await requireSession(["socio"]);
  const { diagnosticoKame } = await import("@/lib/kame");
  return diagnosticoKame();
}
