"use client";
import { useActionState } from "react";

const TIPOS = ["Visita a distribuidor", "Visita a clínica veterinaria", "Capacitación técnica", "Llamada / videollamada", "Evento o congreso", "Otro"];

export function VisitaForm({ action, clientes, hoy }: { action: (s: string | null, f: FormData) => Promise<string | null>; clientes: string[]; hoy: string }) {
  const [error, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="card grid gap-3 sm:grid-cols-2">
      <div>
        <label className="label" htmlFor="cliente">Cliente / distribuidor</label>
        <input id="cliente" name="cliente" list="clientes" className="input" required placeholder="Escribe o elige" />
        <datalist id="clientes">{clientes.map((c) => <option key={c} value={c} />)}</datalist>
        <p className="mt-1 text-xs text-slate-500">Puedes escribir una clínica que no esté en la lista.</p>
      </div>
      <div>
        <label className="label" htmlFor="fecha">Fecha</label>
        <input id="fecha" name="fecha" type="date" defaultValue={hoy} className="input" required />
      </div>
      <div>
        <label className="label" htmlFor="tipo">Tipo</label>
        <select id="tipo" name="tipo" className="input" required>{TIPOS.map((t) => <option key={t}>{t}</option>)}</select>
      </div>
      <div>
        <label className="label" htmlFor="contacto">Contacto</label>
        <input id="contacto" name="contacto" className="input" placeholder="Nombre y cargo" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="notas">Qué se conversó</label>
        <textarea id="notas" name="notas" rows={4} className="input" placeholder="Productos presentados, objeciones, interés, competencia…" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor="proximo">Próximo paso</label>
        <input id="proximo" name="proximo" className="input" placeholder="Ej: enviar muestras de Fibrinopet, volver en 2 semanas" />
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar visita"}</button>
        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      </div>
    </form>
  );
}
