import { login } from "./actions";
import { LoginForm } from "./form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-bold text-brand-700">Importvet</div>
          <div className="text-sm text-slate-500">Ventas · Metas · Stock · Terreno</div>
        </div>
        <LoginForm action={login} />
      </div>
    </main>
  );
}
