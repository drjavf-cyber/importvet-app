# Importvet: ventas, metas, stock y terreno

App web interna de Importvet. Cada persona entra con su usuario y contraseña y ve lo que le corresponde a su rol.

| Rol | Personas | Ve |
|---|---|---|
| Socio | Jorge, Matías, Héctor | Todo: análisis de ventas, márgenes, metas, stock, pedidos, visitas, administración |
| Representante | Carolina, Rafael | Sus clientes y metas, stock y quiebres, sus pedidos y visitas, fichas técnicas (sin costos ni márgenes) |
| Bodega | Nicolás | Stock, sugerencias de reposición, pedidos por despachar, productos |

## Publicar en Vercel (una sola vez)

1. **GitHub**: sube este proyecto a un repositorio **privado** (contiene la lógica del negocio).
2. **Vercel** → *Add New… → Project* → importa ese repositorio. Framework: Next.js (se detecta solo).
3. **Base de datos**: en el proyecto de Vercel → *Storage → Create Database → Neon (Postgres)* → conéctala al proyecto. Vercel crea la variable `DATABASE_URL` sola.
4. **Variables de entorno** (*Settings → Environment Variables*):
   - `AUTH_SECRET`: una clave larga y aleatoria (por ejemplo, el resultado de `openssl rand -base64 32`).
   - `ADMIN_USER`: `jorge` (o el usuario del socio que hará la primera carga).
   - `ADMIN_PASSWORD`: la clave inicial de ese socio (mínimo 8 caracteres; cámbiala después en *Mi cuenta*).
5. **Deploy**. Al construir, la app crea las tablas y el equipo inicial.
6. Entra con `ADMIN_USER` / `ADMIN_PASSWORD` → **Administración**:
   1. Carga *Histórico y metas* (`Importvet_Cuadre_Ventas_2024-2026.xlsx`).
   2. Carga *Informe de ventas* (export del software, .xlsx).
   3. Carga *Stock por SKU* (export de existencias).
   4. Asigna una contraseña a cada persona y compártela por un canal privado.

Cada vez que se sube un cambio al repositorio, Vercel publica la nueva versión sola.

## Uso semanal

- Un socio sube el **informe de ventas** y el **stock** actualizados en *Administración*. Las ventas reemplazan solo el período que trae el archivo.
- En *Stock*, socios y bodega ajustan por producto el **plazo de importación** (por defecto 105 días: 3 meses de fabricación + ~15 días de avión y liberación) y los **días de seguridad** (30).

## Desarrollo local

```bash
cp .env.example .env.local   # completar DATABASE_URL de un Postgres local
npm install
npm run migrate
npm run dev
```

## Facturación pendiente

- Menú **Facturación pendiente** (todos los perfiles): se ingresa RUT, empresa, producto y cantidad pendiente.
- Las facturas se reciben en `POST /api/facturas` con `Authorization: Bearer <CRON_SECRET>`: el XML del SII tal cual, o JSON `{ documentos: [{ tipo, folio, fecha, emisor_rut, emisor_nombre, receptor_rut, receptor_nombre, lineas: [{ codigo, nombre, cantidad }] }] }`.
- Solo se aceptan facturas (tipo 33/34) emitidas por Importvet: si existe la variable `IMPORTVET_RUT`, se compara el RUT del emisor; si no, que el nombre del emisor contenga "Importvet".
- Cada factura rebaja lo pendiente del mismo RUT y producto, partiendo por la solicitud más antigua. Las presentaciones Salco rebajan el producto base. Cada folio se procesa una sola vez.
- La lectura diaria del correo se hace con `scripts/gmail-facturas.gs` (Google Apps Script en la cuenta que recibe las facturas); las instrucciones están al inicio del archivo.
