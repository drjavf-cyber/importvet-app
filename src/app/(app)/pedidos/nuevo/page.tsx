import { requireSession } from "@/lib/auth";
import { clientesDe, stockEstado } from "@/lib/data";
import { crearPedido } from "../actions";
import { PedidoForm } from "./form";

export default async function NuevoPedido({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const s = await requireSession(["socio", "rep"]);
  const { cliente } = await searchParams;
  const [clientes, st] = await Promise.all([clientesDe(s.role === "rep" ? s.username : undefined), stockEstado()]);
  const productos = st.rows.filter((r) => r.precio).map((r) => ({ sku: r.sku, nombre: r.nombre, precio: r.precio!, estado: r.estado, unidades: r.unidades }));
  return (
    <>
      <h1>Nuevo pedido</h1>
      <PedidoForm action={crearPedido} clientes={clientes} productos={productos} cliente={cliente} />
    </>
  );
}
