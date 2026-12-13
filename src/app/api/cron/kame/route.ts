import { NextResponse, type NextRequest } from "next/server";
import { hoyChile, sincronizarKame } from "@/lib/kame";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Lo llama Vercel Cron todos los días (vercel.json). Vercel envía "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: "No autorizado" }, { status: 401 });
  }
  // Últimos 7 días: recoge ventas nuevas, notas de crédito y correcciones recientes
  const r = await sincronizarKame(hoyChile(-7), hoyChile(), true);
  return NextResponse.json(r, { status: r.ok ? 200 : 500 });
}
