import { readFile } from "node:fs/promises";
import { dishSchema, restaurantSchema } from "@twiggy/core";
import { getTableColumns, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Database } from "./client.ts";
import { dishes, restaurants } from "./schema/index.ts";

const BATCH_SIZE = 500;

/**
 * On a repeated seed, take the values from the file. The key stays out of it: writing a key locks
 * the row against carts that point at it, and a deploy must not stop somebody's order.
 */
function overwriteFromFile(table: PgTable) {
  return Object.fromEntries(
    Object.entries(getTableColumns(table))
      .filter(([, column]) => !column.primary)
      .map(([key, column]) => [key, sql.raw(`excluded."${column.name}"`)]),
  );
}

/** Loads the official dataset. Running it again updates rows instead of duplicating them. */
export async function seedCatalog(db: Database, folder: string): Promise<void> {
  const read = async (file: string) => JSON.parse(await readFile(`${folder}/${file}`, "utf8"));
  const restaurantRows = z.array(restaurantSchema).parse(await read("restaurants.json"));
  const dishRows = z.array(dishSchema).parse(await read("dishes.json"));

  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(restaurantRows)
      .onConflictDoUpdate({ target: restaurants.id, set: overwriteFromFile(restaurants) });
    for (let start = 0; start < dishRows.length; start += BATCH_SIZE) {
      await tx
        .insert(dishes)
        .values(dishRows.slice(start, start + BATCH_SIZE))
        .onConflictDoUpdate({ target: dishes.id, set: overwriteFromFile(dishes) });
    }
  });
}
