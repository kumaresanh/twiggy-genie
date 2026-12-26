import type { Database } from "@twiggy/database";
import type { CatalogCache } from "./catalog/cache.ts";

/** What every use case needs. The clock is passed in so tests can move time. */
export interface Context {
  db: Database;
  catalog: CatalogCache;
  now: () => Date;
  /** The website's address, for links. */
  site: string;
}
