import { respond } from "@/server/http";
import { services } from "@/server/services";

const handle = (request: Request) => respond(async () => (await services()).mcp.handle(request));

export { handle as DELETE, handle as GET, handle as POST };
