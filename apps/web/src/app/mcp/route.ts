import { respond } from "@/server/http";
import { CHANGES, withinLimit } from "@/server/rate-limit";
import { services } from "@/server/services";

const handle = (request: Request) =>
  respond(async () => {
    const { db, mcp } = await services();
    return mcp.handle(request, (userId, messages) =>
      withinLimit(db, `changes:${userId}`, CHANGES, messages),
    );
  });

export { handle as DELETE, handle as GET, handle as POST };
