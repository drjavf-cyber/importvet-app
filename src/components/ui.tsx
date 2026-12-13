import { pct } from "@/lib/format";

export function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: React.ReactNode; tone?: "good" | "bad" }) {
  return (
    <div className="card">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className={`mt-1 text-sm ${tone === "good" ? "text-green-700" : tone === "bad" ? "text-red-700" : "text-slate-500"}`}>{sub}</div>}
    </div>
  );
}

/** Barra de avance contra meta; el tick marca lo esperado a la fecha */
export function Progress({ value, expected, label }: { value: number; expected?: number; label?: string }) {
  const v = Math.max(0, Math.min(value, 1.5));
  const color = expected === undefined ? "bg-brand-500" : value >= expected ? "bg-[var(--good)]" : value >= expected * 0.85 ? "bg-[var(--warn)]" : "bg-[var(--critical)]";
  return (
    <div className="flex items-center gap-2" title={label}>
      <div className="relative h-2 w-full min-w-16 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${(Math.min(v, 1)) * 100}%` }} />
        {expected !== undefined && expected < 1 && (
          <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-700" style={{ left: `${expected * 100}%` }} />
        )}
      </div>
      <span className="w-12 shrink-0 text-right text-xs tabular-nums">{pct(value)}</span>
    </div>
  );
}

const ESTADOS = {
  quiebre: { t: "Quiebre", c: "bg-red-100 text-red-800", i: "⛔" },
  critico: { t: "Crítico", c: "bg-orange-100 text-orange-800", i: "▲" },
  reponer: { t: "Reponer", c: "bg-amber-100 text-amber-800", i: "●" },
  ok: { t: "OK", c: "bg-green-100 text-green-800", i: "✓" },
  sin_dato: { t: "Sin stock cargado", c: "bg-slate-100 text-slate-600", i: "?" },
  sin_venta: { t: "Sin ventas recientes", c: "bg-slate-100 text-slate-600", i: "–" },
} as const;

export function EstadoStock({ estado }: { estado: keyof typeof ESTADOS }) {
  const e = ESTADOS[estado];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${e.c}`}>
      <span aria-hidden>{e.i}</span>{e.t}
    </span>
  );
}

export function EstadoPedido({ estado }: { estado: string }) {
  const m: Record<string, string> = {
    pendiente: "bg-amber-100 text-amber-800", despachado: "bg-green-100 text-green-800", anulado: "bg-slate-100 text-slate-500",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${m[estado] ?? ""}`}>{estado}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="card text-center text-sm text-slate-500">{children}</div>;
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" | "ok" | "error" }) {
  const c = { info: "bg-blue-50 border-blue-200 text-blue-900", warn: "bg-amber-50 border-amber-200 text-amber-900", ok: "bg-green-50 border-green-200 text-green-900", error: "bg-red-50 border-red-200 text-red-900" }[tone];
  return <div className={`rounded-lg border px-3 py-2 text-sm ${c}`}>{children}</div>;
}
