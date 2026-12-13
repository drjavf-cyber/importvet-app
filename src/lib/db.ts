import postgres from "postgres";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const local = /localhost|127\.0\.0\.1/.test(url);

declare global {
  // eslint-disable-next-line no-var
  var __sql: ReturnType<typeof postgres> | undefined;
}

export const sql =
  globalThis.__sql ??
  postgres(url, {
    ssl: local ? false : "require",
    max: 5,
    idle_timeout: 20,
    prepare: false,
    onnotice: () => {},
    types: { numeric: { to: 1700, from: [1700], serialize: (x: unknown) => String(x), parse: (x: string) => Number(x) } },
  });

if (process.env.NODE_ENV !== "production") globalThis.__sql = sql;
