"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { Role } from "@/lib/session";

const ITEMS: { href: string; label: string; roles: Role[] }[] = [
  { href: "/", label: "Inicio", roles: ["socio", "rep", "bodega"] },
  { href: "/ventas", label: "Ventas", roles: ["socio"] },
  { href: "/metas", label: "Metas clientes", roles: ["socio", "rep"] },
  { href: "/cartera", label: "Cartera", roles: ["socio", "rep"] },
  { href: "/stock", label: "Stock", roles: ["socio", "rep", "bodega"] },
  { href: "/pedidos", label: "Pedidos", roles: ["socio", "rep", "bodega"] },
  { href: "/facturacion", label: "Facturación pendiente", roles: ["socio", "rep", "bodega"] },
  { href: "/visitas", label: "Visitas", roles: ["socio", "rep"] },
  { href: "/productos", label: "Productos", roles: ["socio", "rep", "bodega"] },
  { href: "/admin", label: "Administración", roles: ["socio"] },
];

export function Nav({ role, name, roleLabel, logout }: { role: Role; name: string; roleLabel: string; logout: () => Promise<void> }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const items = ITEMS.filter((i) => i.roles.includes(role));
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-2.5">
        <Link href="/" className="font-bold text-brand-700">Importvet</Link>
        <nav className="hidden flex-1 gap-1 lg:flex">
          {items.map((i) => (
            <Link key={i.href} href={i.href}
              className={`rounded-md px-2.5 py-1.5 text-sm ${active(i.href) ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100"}`}>
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-3 text-sm lg:flex">
          <Link href="/cuenta" className="text-right leading-tight hover:underline">
            <div className="font-medium">{name}</div>
            <div className="text-xs text-slate-500">{roleLabel}</div>
          </Link>
          <form action={logout}><button className="btn-ghost">Salir</button></form>
        </div>
        <button className="btn-ghost ml-auto lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open}>Menú</button>
      </div>
      {open && (
        <nav className="border-t border-slate-200 px-4 py-2 lg:hidden">
          {items.map((i) => (
            <Link key={i.href} href={i.href} onClick={() => setOpen(false)}
              className={`block rounded-md px-2 py-2 text-sm ${active(i.href) ? "bg-brand-50 font-medium text-brand-700" : "text-slate-700"}`}>
              {i.label}
            </Link>
          ))}
          <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-sm">
            <Link href="/cuenta" onClick={() => setOpen(false)}>{name} · <span className="text-slate-500">{roleLabel}</span></Link>
            <form action={logout}><button className="btn-ghost">Salir</button></form>
          </div>
        </nav>
      )}
    </header>
  );
}
