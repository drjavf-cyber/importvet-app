"use server";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { COOKIE, signSession } from "@/lib/session";

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const [u] = await sql`select id, username, name, role, password_hash, active from users where lower(username) = ${username}`;
  const ok = u && u.active && u.password_hash && (await bcrypt.compare(password, u.password_hash));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600)); // frena intentos repetidos
    return "Usuario o contraseña incorrectos.";
  }
  const token = await signSession({ uid: u.id, username: u.username, name: u.name, role: u.role });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
