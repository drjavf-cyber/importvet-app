// Crea/actualiza las tablas y el equipo inicial. Se ejecuta en cada build.
import postgres from "postgres";
import bcrypt from "bcryptjs";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) {
  console.log("[migrate] Sin DATABASE_URL: se omite la migración.");
  process.exit(0);
}
const local = /localhost|127\.0\.0\.1/.test(url);
const sql = postgres(url, { ssl: local ? false : "require", max: 1, onnotice: () => {} });

const schema = `
create table if not exists users (
  id serial primary key,
  username text unique not null,
  name text not null,
  role text not null check (role in ('socio','rep','bodega')),
  vendedor text,
  password_hash text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists clients (
  cliente text primary key,
  rut text,
  razon_social text,
  rep_username text references users(username) on update cascade on delete set null,
  rep_manual boolean not null default false
);
create index if not exists clients_rut on clients(rut);

create table if not exists sales_lines (
  id bigserial primary key,
  fecha date not null,
  documento text,
  folio integer,
  rut text,
  razon_social text,
  cliente text,
  familia text,
  vendedor text,
  producto text,
  sku text,
  cantidad numeric,
  precio numeric,
  total numeric,
  costo numeric
);
create index if not exists sales_lines_fecha on sales_lines(fecha);
create index if not exists sales_lines_cliente on sales_lines(cliente);

create table if not exists sales_history (
  anio integer not null,
  mes integer not null,
  cliente text not null,
  neto numeric not null,
  primary key (anio, mes, cliente)
);

create table if not exists goals (
  anio integer not null,
  cliente text not null,
  q1 numeric not null default 0,
  q2 numeric not null default 0,
  q3 numeric not null default 0,
  q4 numeric not null default 0,
  primary key (anio, cliente)
);

create table if not exists products (
  sku text primary key,
  nombre text not null,
  familia text,
  precio_lista numeric,
  ficha text,
  lead_time_dias integer not null default 105,
  seguridad_dias integer not null default 30,
  activo boolean not null default true
);

-- Plazo real: 3 meses de fabricación + ~15 días de avión y liberación
alter table products alter column lead_time_dias set default 105;
-- Producto que se abastece del stock de otro (ej. Fibrinopet Salco = Fibrinopet re-etiquetado)
alter table products add column if not exists stock_de text;

create table if not exists stock (
  sku text primary key,
  nombre text,
  unidades numeric not null default 0,
  en_transito numeric not null default 0,
  llegada date,
  updated_at timestamptz not null default now()
);

create table if not exists visits (
  id bigserial primary key,
  user_id integer not null references users(id),
  cliente text not null,
  fecha date not null,
  tipo text not null,
  contacto text,
  notas text,
  proximo_paso text,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id bigserial primary key,
  user_id integer not null references users(id),
  cliente text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','despachado','anulado')),
  notas text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by integer references users(id)
);

create table if not exists order_items (
  id bigserial primary key,
  order_id bigint not null references orders(id) on delete cascade,
  sku text not null,
  nombre text not null,
  cantidad integer not null check (cantidad > 0),
  precio numeric not null
);

create table if not exists imports (
  id bigserial primary key,
  tipo text not null,
  archivo text,
  filas integer,
  detalle text,
  user_id integer references users(id),
  created_at timestamptz not null default now()
);
`;

// Equipo inicial (sin clave: un socio les asigna la clave en Administración)
const team = [
  { username: "jorge", name: "Jorge Vidal", role: "socio", vendedor: "Jorge Vidal" },
  { username: "matias", name: "Matías Dikenstein", role: "socio", vendedor: "Matias Dikenstein" },
  { username: "hector", name: "Héctor", role: "socio", vendedor: null },
  { username: "carolina", name: "Carolina Madariaga", role: "rep", vendedor: "Carolina Madariaga" },
  { username: "rafael", name: "Rafael Gallardo", role: "rep", vendedor: "Rafael Gallardo" },
  { username: "nicolas", name: "Nicolás", role: "bodega", vendedor: null },
];

try {
  await sql.unsafe(schema);
  for (const u of team) {
    await sql`insert into users (username, name, role, vendedor)
              values (${u.username}, ${u.name}, ${u.role}, ${u.vendedor})
              on conflict (username) do nothing`;
  }
  const adminUser = process.env.ADMIN_USER;
  const adminPass = process.env.ADMIN_PASSWORD;
  if (adminUser && adminPass) {
    const hash = await bcrypt.hash(adminPass, 10);
    // Solo fija la clave si el socio aún no tiene una (no pisa cambios hechos en la app)
    await sql`insert into users (username, name, role, password_hash)
              values (${adminUser}, ${adminUser}, 'socio', ${hash})
              on conflict (username) do update set
                password_hash = coalesce(users.password_hash, excluded.password_hash),
                role = 'socio', active = true`;
  }
  console.log("[migrate] OK");
} catch (e) {
  console.error("[migrate] Error:", e);
  process.exitCode = 1;
} finally {
  await sql.end();
}
