export const clp = (n: number) =>
  (n < 0 ? "-$" : "$") + Math.round(Math.abs(n)).toLocaleString("es-CL");

export const mm = (n: number, dec = 1) =>
  (n < 0 ? "-$" : "$") + (Math.abs(n) / 1e6).toLocaleString("es-CL", { maximumFractionDigits: dec, minimumFractionDigits: dec }) + " MM";

export const pct = (n: number | null | undefined, dec = 0) =>
  n === null || n === undefined || !Number.isFinite(n) ? "—" : (n * 100).toLocaleString("es-CL", { maximumFractionDigits: dec, minimumFractionDigits: dec }) + "%";

export const num = (n: number, dec = 0) => n.toLocaleString("es-CL", { maximumFractionDigits: dec, minimumFractionDigits: dec });

export const fecha = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  const s = typeof d === "string" ? d : d.toISOString();
  const [y, m, dd] = s.slice(0, 10).split("-");
  return `${dd}-${m}-${y}`;
};

export const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
