import { Nav } from "@/components/Nav";
import { requireSession, ROLE_LABEL } from "@/lib/auth";
import { logout } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  return (
    <>
      <Nav role={s.role} name={s.name} roleLabel={ROLE_LABEL[s.role]} logout={logout} />
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5">{children}</main>
    </>
  );
}
