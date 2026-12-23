import { sql } from "drizzle-orm";
import { respond } from "@/server/http";
import { services } from "@/server/services";

export const dynamic = "force-dynamic";

export const GET = () =>
  respond(async () => {
    await (await services()).db.execute(sql`select 1`);
  });
