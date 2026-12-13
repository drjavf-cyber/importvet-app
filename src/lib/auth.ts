import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, verifySession, type Role, type Session } from "./session";
import { sql } from "./db";

export async function getSession(): Promise<Session | null> {
  const s = await verifySession((await cookies()).get(COOKIE)?.value);
  if (!s) return null;
  // Verifica que el usuario siga activo y con el mismo rol
  const [u] = await sql`select id, username, name, role, active from users where id = ${s.uid}`;
  if (!u || !u.active) return null;
  return { uid: u.id, username: u.username, name: u.name, role: u.role };
}

export async function requireSession(roles?: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (roles && !roles.includes(s.role)) redirect("/");
  return s;
}

export const ROLE_LABEL: Record<Role, string> = {
  socio: "Socio",
  rep: "Representante técnico",
  bodega: "Bodega",
};
