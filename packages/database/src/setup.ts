import { fileURLToPath } from "node:url";
import { connectDatabase } from "./client.ts";
import { seedCatalog } from "./seed.ts";

const fromHere = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export const MIGRATIONS_FOLDER = fromHere("../migrations");
export const DATASET_FOLDER = fromHere("../../../data/twiggy_genie_v1");

/** `npm run db:setup`: applies migrations and loads the dataset. Safe to repeat. */
if (import.meta.main) {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL first. See .env.example.");
  const connection = await connectDatabase(url);
  await connection.migrate(MIGRATIONS_FOLDER);
  await seedCatalog(connection.db, DATASET_FOLDER);
  await connection.close();
  console.log("Database is ready.");
}
