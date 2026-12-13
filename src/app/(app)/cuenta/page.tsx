import { requireSession, ROLE_LABEL } from "@/lib/auth";
import { cambiarClave } from "./actions";
import { ClaveForm } from "./form";

export default async function Cuenta() {
  const s = await requireSession();
  return (
    <>
      <h1>Mi cuenta</h1>
      <div className="card max-w-md text-sm">
        <div><b>{s.name}</b> · {ROLE_LABEL[s.role]}</div>
        <div className="text-slate-500">Usuario: {s.username}</div>
      </div>
      <ClaveForm action={cambiarClave} />
    </>
  );
}
