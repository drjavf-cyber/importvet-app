"use client";
import { useId, useState } from "react";

export type Opcion = { value: string; label: string; sub?: string; buscar: string[] };

const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.\-\s]/g, "");

/** Campo de texto que sugiere opciones que empiezan con lo escrito (o alguna de sus palabras) */
export function Combo({ label, name, value, onChange, onPick, opciones, placeholder, required, inputMode }: {
  label: string; name: string; value: string; onChange: (v: string) => void; onPick: (o: Opcion) => void;
  opciones: Opcion[]; placeholder?: string; required?: boolean; inputMode?: "numeric" | "text";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const q = clave(value);
  const lista = q
    ? opciones.filter((o) => o.buscar.some((b) => clave(b).startsWith(q) || b.split(/\s+/).some((w) => clave(w).startsWith(q)))).slice(0, 8)
    : [];
  const pick = (o: Opcion) => { onPick(o); setOpen(false); };
  return (
    <div className="relative">
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} name={name} className="input" value={value} placeholder={placeholder} required={required} inputMode={inputMode}
        autoComplete="off" role="combobox" aria-expanded={open && lista.length > 0} aria-controls={`${id}-l`}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setI(0); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !lista.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setI((i + 1) % lista.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setI((i - 1 + lista.length) % lista.length); }
          else if (e.key === "Enter") { e.preventDefault(); pick(lista[i]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      {open && lista.length > 0 && (
        <ul id={`${id}-l`} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-slate-200 bg-white shadow-lg">
          {lista.map((o, k) => (
            <li key={o.value} role="option" aria-selected={k === i}
              className={`cursor-pointer px-3 py-2 text-sm ${k === i ? "bg-brand-50" : ""}`}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setI(k)}>
              <div className="font-medium">{o.label}</div>
              {o.sub && <div className="text-xs text-slate-500">{o.sub}</div>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
