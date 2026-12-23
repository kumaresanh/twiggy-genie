import { startDemo } from "@/server/demo";
import { respond } from "@/server/http";
import { services } from "@/server/services";

export const POST = (request: Request) =>
  respond(async () => {
    const { db, auth } = await services();
    return startDemo(request, db, auth);
  });
