// Firma y verificación de la sesión (compatible con middleware edge)
import { SignJWT, jwtVerify } from "jose";

export type Role = "socio" | "rep" | "bodega";
export type Session = { uid: number; username: string; name: string; role: Role };

export const COOKIE = "iv_session";
const key = () => new TextEncoder().encode(process.env.AUTH_SECRET || "");

export async function signSession(s: Session) {
  return new SignJWT({ ...s })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(key());
}

export async function verifySession(token?: string): Promise<Session | null> {
  if (!token || !process.env.AUTH_SECRET) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}
