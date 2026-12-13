import { requireSession } from "@/lib/auth";
import { clientesDe } from "@/lib/data";
import { crearVisita } from "../actions";
import { VisitaForm } from "./form";

export default async function NuevaVisita() {
  const s = await requireSession(["socio", "rep"]);
  const clientes = await clientesDe(s.role === "rep" ? s.username : undefined);
  return (<><h1>Registrar visita</h1><VisitaForm action={crearVisita} clientes={clientes} hoy={new Date().toISOString().slice(0, 10)} /></>);
}
