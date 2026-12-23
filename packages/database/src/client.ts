import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema/index.ts";

/** Any Postgres driver. A transaction has this type too. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

export interface DatabaseConnection {
  db: Database;
  migrate: (folder: string) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * `postgres://…` connects to a server. `pglite:memory` and `pglite:<folder>` run Postgres inside
 * this process, so local work and tests need no database server.
 */
export async function connectDatabase(url: string): Promise<DatabaseConnection> {
  if (url.startsWith("pglite:")) {
    const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
      import("@electric-sql/pglite"),
      import("drizzle-orm/pglite"),
      import("drizzle-orm/pglite/migrator"),
    ]);
    const location = url.slice("pglite:".length);
    const client = new PGlite(location === "memory" ? "memory://" : location);
    const db = drizzle(client, { schema });
    return {
      db,
      migrate: (folder) => migrate(db, { migrationsFolder: folder }),
      close: () => client.close(),
    };
  }

  const [{ default: pg }, { drizzle }, { migrate }] = await Promise.all([
    import("pg"),
    import("drizzle-orm/node-postgres"),
    import("drizzle-orm/node-postgres/migrator"),
  ]);
  // Small on purpose: each serverless instance has its own pool.
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000 });
  // Without a listener, a dropped idle connection would crash the process.
  pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  const db = drizzle(pool, { schema });
  return {
    db,
    migrate: (folder) => migrate(db, { migrationsFolder: folder }),
    close: () => pool.end(),
  };
}
